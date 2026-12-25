import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { LanguageSelector } from '../../shared/language-selector/language-selector';

type SafeParse = { ok: true; value: any } | { ok: false; error: string };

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

  private readonly i18n = inject(I18nService);

  protected readonly input = signal<string>('{\n  "name": "shiro-sekai",\n  "version": "1.0.0",\n  "active": true,\n  "features": ["json", "format", "validate"]\n}');
  protected readonly output = signal<string>('');
  protected readonly indentMode = signal<'2' | '4'>('2');
  protected readonly validationStatus = signal<{ valid: boolean; message: string } | null>(null);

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

  /** Single validated parse shared by every operation — no eval, no scripting. */
  private readonly parsedSafe = computed<SafeParse>(() => this.parseSafe(this.input()));

  private parseSafe(text: string): SafeParse {
    const trimmed = text.trim();
    if (!trimmed) return { ok: false, error: 'Input is empty.' };

    // Cap size in UTF-8 bytes before parsing to avoid browser lockups.
    const bytes = new TextEncoder().encode(trimmed).length;
    if (bytes > JsonFormatterTool.MAX_INPUT_BYTES) {
      return { ok: false, error: `Input exceeds the ${JsonFormatterTool.MAX_INPUT_BYTES / 1024 / 1024} MB limit.` };
    }

    let value: any;
    try {
      value = JSON.parse(trimmed);
    } catch (e) {
      return { ok: false, error: `Invalid JSON: ${(e as Error).message}` };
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
        return { ok: false, error: `JSON nesting exceeds ${JsonFormatterTool.MAX_JSON_DEPTH} levels.` };
      }
      if (++nodes > JsonFormatterTool.MAX_JSON_NODES) {
        return { ok: false, error: `JSON contains more than ${JsonFormatterTool.MAX_JSON_NODES} values.` };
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
    if (!parsed.ok) return { out: '', error: parsed.error };
    try {
      return { out: JSON.stringify(parsed.value, null, Number(this.indentMode())), error: '' };
    } catch (e) {
      return { out: '', error: `Format error: ${(e as Error).message}` };
    }
  });

  protected readonly minifiedResult = computed(() => {
    const parsed = this.parsedSafe();
    if (!parsed.ok) return { out: '', error: parsed.error };
    try {
      return { out: JSON.stringify(parsed.value), error: '' };
    } catch (e) {
      return { out: '', error: `Minify error: ${(e as Error).message}` };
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

  protected updateInput(value: string) {
    this.input.set(value);
    this.output.set('');
    const parsed = this.parsedSafe();
    this.validationStatus.set(parsed.ok ? null : { valid: false, message: parsed.error });
  }

  protected formatJson() {
    const res = this.formattedResult();
    if (!res.error && res.out) {
      this.output.set(res.out);
      this.validationStatus.set({ valid: true, message: 'JSON formatted successfully!' });
    } else {
      this.output.set('');
      this.validationStatus.set({ valid: false, message: `Format error: ${res.error}` });
    }
  }

  protected minifyJson() {
    const res = this.minifiedResult();
    if (!res.error && res.out) {
      this.output.set(res.out);
      this.validationStatus.set({ valid: true, message: 'JSON minified successfully!' });
    } else {
      this.output.set('');
      this.validationStatus.set({ valid: false, message: `Minify error: ${res.error}` });
    }
  }

  protected validateJson() {
    const parsed = this.parsedSafe();
    this.validationStatus.set(
      parsed.ok
        ? { valid: true, message: 'Valid JSON! ✨' }
        : { valid: false, message: parsed.error }
    );
  }

  protected uploadData(event: Event) {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) return;

    if (file.size > JsonFormatterTool.MAX_INPUT_BYTES) {
      this.validationStatus.set({
        valid: false,
        message: `File is too large (max ${JsonFormatterTool.MAX_INPUT_BYTES / 1024 / 1024} MB).`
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
      this.validationStatus.set({ valid: false, message: 'Could not read the selected file.' });
    };
    reader.readAsText(file, 'UTF-8');
  }

  protected downloadOutput() {
    const content = this.output();
    if (!content) {
      this.validationStatus.set({ valid: false, message: 'Please click Format / Beautify or Minify / Compact first.' });
      return;
    }
    this.downloadFile(content, 'formatted.json', 'application/json;charset=utf-8');
  }

  protected downloadFile(content: string, filename: string, mimeType: string) {
    const parsed = this.parsedSafe();
    if (!parsed.ok || !content) {
      this.validationStatus.set({ valid: false, message: parsed.ok ? 'Nothing to download.' : parsed.error });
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

  protected loadSample() {
    this.updateInput(
      JSON.stringify(
        {
          id: 101,
          name: 'Shiro Sekai',
          status: 'active',
          roles: ['admin', 'developer'],
          profile: {
            theme: 'mint',
            notifications: true
          }
        },
        null,
        2
      )
    );
    this.validateJson();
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
