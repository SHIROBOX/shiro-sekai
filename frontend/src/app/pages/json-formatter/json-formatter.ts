import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { TranslationParams } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { LanguageSelector } from '../../shared/language-selector/language-selector';

type SafeParse = { ok: true; value: any } | { ok: false; key: string; params?: TranslationParams };
type ConvertFormat = 'json' | 'xml' | 'csv' | 'yaml';

@Component({
  selector: 'app-json-formatter',
  imports: [FormsModule, RouterLink, TranslatePipe, CopyButton, LanguageSelector],
  templateUrl: './json-formatter.html',
  styleUrl: './json-formatter.scss'
})
export class JsonFormatterTool {
  /** Resource limits following OWASP JSON/DoS guidance (client-side defence in depth). */
  private static readonly MAX_INPUT_BYTES = 5 * 1024 * 1024; // 5 MB UTF-8
  private static readonly MAX_JSON_DEPTH = 64;
  private static readonly MAX_JSON_NODES = 100_000;

  protected readonly input = signal<string>('');
  protected readonly output = signal<string>('');
  protected readonly indentMode = signal<'2' | '4'>('2');
  protected readonly convertFormat = signal<ConvertFormat>('json');
  protected readonly validationStatus = signal<{ valid: boolean; key: string; params?: TranslationParams } | null>(null);

  protected readonly inputLines = computed(() => this.input().split('\n'));
  protected readonly inputLineNumbers = computed(() =>
    Array.from({ length: this.inputLines().length }, (_, i) => i + 1)
  );

  protected readonly outputLines = computed(() => this.output().split('\n'));
  protected readonly outputLineNumbers = computed(() => {
    const text = this.output();
    if (!text) return [];
    return Array.from({ length: this.outputLines().length }, (_, i) => i + 1);
  });

  /** Keep the input gutter aligned with the textarea while scrolling. */
  protected syncScroll(gutter: HTMLElement, area: HTMLTextAreaElement): void {
    gutter.scrollTop = area.scrollTop;
  }

  private status(valid: boolean, key: string, params?: TranslationParams): void {
    this.validationStatus.set({ valid, key, params });
  }

  /** Single validated parse shared by every operation — no eval, no scripting. */
  private readonly parsedSafe = computed<SafeParse>(() => this.parseSafe(this.input()));

  private parseSafe(text: string): SafeParse {
    const trimmed = text.trim();
    if (!trimmed) return { ok: false, key: 'tools.jsonFormatter.statusEmpty' };

    // Cap size in UTF-8 bytes before parsing to avoid browser lockups.
    const bytes = new TextEncoder().encode(trimmed).length;
    if (bytes > JsonFormatterTool.MAX_INPUT_BYTES) {
      return {
        ok: false,
        key: 'tools.jsonFormatter.statusSizeLimit',
        params: { size: JsonFormatterTool.MAX_INPUT_BYTES / 1024 / 1024 }
      };
    }

    let value: any;
    try {
      value = JSON.parse(trimmed);
    } catch (e) {
      return {
        ok: false,
        key: 'tools.jsonFormatter.invalid',
        params: { error: (e as Error).message }
      };
    }

    // Iterative depth / node check (stack-based so it cannot overflow on hostile input)
    // before any recursive conversion such as XML or YAML.
    let maxDepth = 0;
    let nodes = 0;
    const stack: Array<{ value: any; depth: number }> = [{ value, depth: 1 }];
    while (stack.length) {
      const current = stack.pop()!;
      if (current.depth > maxDepth) maxDepth = current.depth;
      if (maxDepth > JsonFormatterTool.MAX_JSON_DEPTH) {
        return {
          ok: false,
          key: 'tools.jsonFormatter.statusDepthLimit',
          params: { count: JsonFormatterTool.MAX_JSON_DEPTH }
        };
      }
      if (++nodes > JsonFormatterTool.MAX_JSON_NODES) {
        return {
          ok: false,
          key: 'tools.jsonFormatter.statusNodeLimit',
          params: { count: JsonFormatterTool.MAX_JSON_NODES }
        };
      }
      if (current.value && typeof current.value === 'object') {
        if (Array.isArray(current.value)) {
          for (const item of current.value) stack.push({ value: item, depth: current.depth + 1 });
        } else {
          for (const key of Object.keys(current.value)) {
            stack.push({ value: current.value[key], depth: current.depth + 1 });
          }
        }
      }
    }

    return { ok: true, value };
  }

  protected readonly formattedResult = computed(() => {
    const parsed = this.parsedSafe();
    if (!parsed.ok) return { out: '', key: parsed.key, params: parsed.params };
    try {
      return { out: JSON.stringify(parsed.value, null, Number(this.indentMode())), key: '', params: undefined };
    } catch (e) {
      return { out: '', key: 'tools.jsonFormatter.statusFormatError', params: { error: (e as Error).message } };
    }
  });

  protected readonly minifiedResult = computed(() => {
    const parsed = this.parsedSafe();
    if (!parsed.ok) return { out: '', key: parsed.key, params: parsed.params };
    try {
      return { out: JSON.stringify(parsed.value), key: '', params: undefined };
    } catch (e) {
      return { out: '', key: 'tools.jsonFormatter.statusMinifyError', params: { error: (e as Error).message } };
    }
  });

  protected readonly xmlResult = computed(() => {
    const parsed = this.parsedSafe();
    if (!parsed.ok) return '';
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + this.jsonToXml(parsed.value, 'root');
  });

  protected readonly csvResult = computed(() => {
    const parsed = this.parsedSafe();
    if (!parsed.ok) return '';
    const arr = Array.isArray(parsed.value) ? parsed.value : [parsed.value];
    if (arr.length === 0) return '';

    const keys: string[] = [];
    for (const item of arr) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        for (const key of Object.keys(item)) {
          if (!keys.includes(key)) keys.push(key);
        }
      }
    }
    if (keys.length === 0) return '';

    const header = keys.map(k => this.csvCell(k)).join(',');
    const rows = arr.map(item =>
      keys
        .map(k => this.csvCell(item && typeof item === 'object' ? item[k] : ''))
        .join(',')
    );
    return [header, ...rows].join('\r\n');
  });

  protected readonly yamlResult = computed(() => {
    const parsed = this.parsedSafe();
    if (!parsed.ok) return '';
    return this.toYaml(parsed.value, 0);
  });

  /** Convert Input to the chosen format and display it in Output (never auto-download). */
  protected onConvertFormatChange(format: ConvertFormat): void {
    this.convertFormat.set(format);
    const parsed = this.parsedSafe();
    if (!parsed.ok) {
      this.output.set('');
      this.status(false, parsed.key, parsed.params);
      return;
    }
    this.output.set(this.convertedText(format));
    this.validationStatus.set(null);
  }

  private convertedText(format: ConvertFormat): string {
    switch (format) {
      case 'xml': return this.xmlResult();
      case 'csv': return this.csvResult();
      case 'yaml': return this.yamlResult();
      default: return this.formattedResult().out;
    }
  }

  protected updateInput(value: string) {
    this.input.set(value);
    this.output.set('');
    this.convertFormat.set('json');
    const parsed = this.parsedSafe();
    this.validationStatus.set(parsed.ok ? null : { valid: false, key: parsed.key, params: parsed.params });
  }

  protected formatJson() {
    const res = this.formattedResult();
    if (!res.key && res.out) {
      this.convertFormat.set('json');
      this.output.set(res.out);
      this.status(true, 'tools.jsonFormatter.statusFormatted');
    } else {
      this.output.set('');
      this.status(false, res.key || 'tools.jsonFormatter.statusFormatError', res.params);
    }
  }

  protected minifyJson() {
    const res = this.minifiedResult();
    if (!res.key && res.out) {
      this.convertFormat.set('json');
      this.output.set(res.out);
      this.status(true, 'tools.jsonFormatter.statusMinified');
    } else {
      this.output.set('');
      this.status(false, res.key || 'tools.jsonFormatter.statusMinifyError', res.params);
    }
  }

  protected validateJson() {
    const parsed = this.parsedSafe();
    if (parsed.ok) {
      this.status(true, 'tools.jsonFormatter.statusValid');
    } else {
      this.status(false, parsed.key, parsed.params);
    }
  }

  protected uploadData(event: Event) {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) return;

    if (file.size > JsonFormatterTool.MAX_INPUT_BYTES) {
      this.status(false, 'tools.jsonFormatter.statusFileTooLarge', {
        size: JsonFormatterTool.MAX_INPUT_BYTES / 1024 / 1024
      });
      return;
    }

    // Read strictly as plain UTF-8 text; uploaded content is never executed or rendered as HTML.
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        this.updateInput(reader.result);
        this.validateJson();
      }
    };
    reader.onerror = () => {
      this.status(false, 'tools.jsonFormatter.statusFileReadError');
    };
    reader.readAsText(file, 'UTF-8');
  }

  protected downloadOutput() {
    const content = this.output();
    if (!content) {
      this.status(false, 'tools.jsonFormatter.statusDownloadFirst');
      return;
    }
    const format = this.convertFormat();
    const mimeTypes: Record<ConvertFormat, string> = {
      json: 'application/json;charset=utf-8',
      xml: 'application/xml;charset=utf-8',
      csv: 'text/csv;charset=utf-8',
      yaml: 'text/yaml;charset=utf-8'
    };
    this.downloadFile(content, `converted.${format}`, mimeTypes[format]);
  }

  protected downloadFile(content: string, filename: string, mimeType: string) {
    const parsed = this.parsedSafe();
    if (!parsed.ok) {
      this.status(false, parsed.key, parsed.params);
      return;
    }
    if (!content) {
      this.status(false, 'tools.jsonFormatter.statusNothingToDownload');
      return;
    }
    // Blob URL from generated text only, fixed safe filename, download attribute enforced.
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Clear both Input and Output, plus any status banner. */
  protected clearAll(): void {
    this.input.set('');
    this.output.set('');
    this.convertFormat.set('json');
    this.validationStatus.set(null);
  }

  /** OWASP CSV Injection mitigation: neutralise leading formula triggers. */
  private csvCell(value: any): string {
    let str = value !== undefined && value !== null ? String(value) : '';
    if (/^[\s\u0000-\u001F]*[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
  }

  private jsonToXml(obj: any, rootName: string): string {
    const tag = /^[a-zA-Z_][\w.-]*$/.test(rootName) ? rootName : 'item';
    if (obj === null || obj === undefined) {
      return `<${tag}/>`;
    }
    if (typeof obj !== 'object') {
      return `<${tag}>${this.escapeXml(String(obj))}</${tag}>`;
    }
    if (Array.isArray(obj)) {
      return obj.map(item => this.jsonToXml(item, tag)).join('');
    }
    const children = Object.entries(obj).map(([key, value]) => {
      const childTag = /^[a-zA-Z_][\w.-]*$/.test(key) ? key : 'item';
      return this.jsonToXml(value, childTag);
    });
    return `<${tag}>${children.join('')}</${tag}>`;
  }

  private escapeXml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  /** YAML scalars/keys are always JSON-quoted so no YAML directive, tag or alias can be injected. */
  private toYaml(obj: any, indent: number): string {
    const pad = '  '.repeat(indent);
    if (obj === null || obj === undefined) return 'null\n';
    if (typeof obj !== 'object') return `${JSON.stringify(obj)}\n`;

    if (Array.isArray(obj)) {
      if (obj.length === 0) return '[]\n';
      let res = '\n';
      for (const item of obj) {
        const valYaml = this.toYaml(item, indent + 1);
        if (valYaml.startsWith('\n')) {
          const lines = valYaml.slice(1).replace(/\n$/, '').split('\n');
          res += `${pad}- ${lines[0]}\n`;
          for (let i = 1; i < lines.length; i++) res += `${pad}  ${lines[i]}\n`;
        } else {
          res += `${pad}- ${valYaml}`;
        }
      }
      return res;
    }

    const keys = Object.keys(obj);
    if (keys.length === 0) return '{}\n';
    let res = '\n';
    for (const key of keys) {
      const safeKey = JSON.stringify(key);
      const val = obj[key];
      const valYaml = this.toYaml(val, indent + 1);
      if (valYaml.startsWith('\n')) {
        const body = valYaml.slice(1);
        res += body === '' ? `${pad}${safeKey}: {}\n` : `${pad}${safeKey}:${valYaml}`;
      } else {
        res += `${pad}${safeKey}: ${valYaml}`;
      }
    }
    return res;
  }
}
