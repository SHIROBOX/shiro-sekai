import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { SaveSnippet } from '../../shared/save-snippet/save-snippet';
import { LanguageSelector } from '../../shared/language-selector/language-selector';

@Component({
  selector: 'app-json-formatter',
  imports: [FormsModule, RouterLink, TranslatePipe, CopyButton, SaveSnippet, LanguageSelector],
  templateUrl: './json-formatter.html',
  styleUrl: './json-formatter.scss'
})
export class JsonFormatterTool {
  private readonly i18n = inject(I18nService);

  protected readonly input = signal<string>('{\n  "name": "shiro-sekai",\n  "version": "1.0.0",\n  "active": true,\n  "features": ["json", "format", "validate"]\n}');
  protected readonly indentMode = signal<'2' | '4'>('2');
  protected readonly validationStatus = signal<{ valid: boolean; message: string } | null>(null);

  protected readonly inputLines = computed(() => {
    const text = this.input();
    const lines = text.split('\n');
    return lines.length > 0 ? lines : [''];
  });

  protected readonly lineNumbers = computed(() => {
    const count = this.inputLines().length;
    return Array.from({ length: Math.max(1, count) }, (_, i) => i + 1);
  });

  protected readonly formattedResult = computed(() => {
    const text = this.input().trim();
    if (!text) return { out: '', error: '' };
    try {
      const parsed = JSON.parse(text);
      const spaces = Number(this.indentMode());
      const out = JSON.stringify(parsed, null, spaces);
      return { out, error: '' };
    } catch (e) {
      return { out: '', error: (e as Error).message };
    }
  });

  protected readonly minifiedResult = computed(() => {
    const text = this.input().trim();
    if (!text) return { out: '', error: '' };
    try {
      const parsed = JSON.parse(text);
      const out = JSON.stringify(parsed);
      return { out, error: '' };
    } catch (e) {
      return { out: '', error: (e as Error).message };
    }
  });

  protected readonly xmlResult = computed(() => {
    const text = this.input().trim();
    if (!text) return '';
    try {
      const parsed = JSON.parse(text);
      return this.jsonToXml(parsed, 'root');
    } catch {
      return '';
    }
  });

  protected readonly csvResult = computed(() => {
    const text = this.input().trim();
    if (!text) return '';
    try {
      const parsed = JSON.parse(text);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      if (arr.length === 0) return '';
      const keys = Array.from(
        arr.reduce((set: Set<string>, item: any) => {
          if (item && typeof item === 'object') {
            Object.keys(item).forEach(k => set.add(k));
          }
          return set;
        }, new Set<string>())
      );
      if (keys.length === 0) return '';
      const header = keys.join(',');
      const rows = arr.map((item: any) =>
        keys
          .map(k => {
            const val = item && typeof item === 'object' ? item[k] : '';
            const str = val !== undefined && val !== null ? String(val) : '';
            return `"${str.replace(/"/g, '""')}"`;
          })
          .join(',')
      );
      return [header, ...rows].join('\n');
    } catch {
      return '';
    }
  });

  protected readonly yamlResult = computed(() => {
    const text = this.input().trim();
    if (!text) return '';
    try {
      const parsed = JSON.parse(text);
      return this.toYaml(parsed, 0);
    } catch {
      return '';
    }
  });

  protected formatJson() {
    const res = this.formattedResult();
    if (!res.error && res.out) {
      this.input.set(res.out);
      this.validationStatus.set({ valid: true, message: 'JSON formatted successfully!' });
    } else {
      this.validationStatus.set({ valid: false, message: `Format error: ${res.error}` });
    }
  }

  protected minifyJson() {
    const res = this.minifiedResult();
    if (!res.error && res.out) {
      this.input.set(res.out);
      this.validationStatus.set({ valid: true, message: 'JSON minified successfully!' });
    } else {
      this.validationStatus.set({ valid: false, message: `Minify error: ${res.error}` });
    }
  }

  protected validateJson() {
    const text = this.input().trim();
    if (!text) {
      this.validationStatus.set({ valid: false, message: 'Input is empty.' });
      return;
    }
    try {
      JSON.parse(text);
      this.validationStatus.set({ valid: true, message: 'Valid JSON! ✨' });
    } catch (e) {
      this.validationStatus.set({ valid: false, message: `Invalid JSON: ${(e as Error).message}` });
    }
  }

  protected uploadData(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        this.input.set(reader.result);
        this.validateJson();
      }
    };
    reader.readAsText(file);
    (event.target as HTMLInputElement).value = '';
  }

  protected downloadFile(content: string, filename: string, mimeType: string) {
    if (!content) return;
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  protected loadSample() {
    this.input.set(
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

  private jsonToXml(obj: any, rootName: string): string {
    let xml = '';
    const tag = /^[a-zA-Z_][\w.-]*$/.test(rootName) ? rootName : 'item';
    if (obj === null || obj === undefined) {
      return `<${tag} xsi:nil="true"/>`;
    }
    if (typeof obj !== 'object') {
      return `<${tag}>${this.escapeXml(String(obj))}</${tag}>`;
    }
    if (Array.isArray(obj)) {
      for (const item of obj) {
        xml += this.jsonToXml(item, tag);
      }
      return xml;
    }
    xml += `<${tag}>`;
    for (const [key, value] of Object.entries(obj)) {
      const childTag = /^[a-zA-Z_][\w.-]*$/.test(key) ? key : 'item';
      xml += this.jsonToXml(value, childTag);
    }
    xml += `</${tag}>`;
    return xml;
  }

  private escapeXml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  private toYaml(obj: any, indent: number): string {
    const pad = '  '.repeat(indent);
    if (obj === null || obj === undefined) return 'null\n';
    if (typeof obj !== 'object') {
      if (typeof obj === 'string') {
        if (obj.includes('\n') || obj.includes(':') || obj.startsWith(' ') || obj.endsWith(' ')) {
          return `"${obj.replace(/"/g, '\\"')}"\n`;
        }
        return `${obj}\n`;
      }
      return `${obj}\n`;
    }
    if (Array.isArray(obj)) {
      if (obj.length === 0) return '[]\n';
      let res = '\n';
      for (const item of obj) {
        const valYaml = this.toYaml(item, indent + 1);
        if (typeof item === 'object' && item !== null) {
          const lines = valYaml.trim().split('\n');
          res += `${pad}- ${lines[0]}\n`;
          for (let i = 1; i < lines.length; i++) {
            res += `${pad}  ${lines[i]}\n`;
          }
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
      const val = obj[key];
      const safeKey = /^[a-zA-Z_][\w.-]*$/.test(key) ? key : `"${key}"`;
      if (typeof val === 'object' && val !== null) {
        const valYaml = this.toYaml(val, indent + 1);
        if (Array.isArray(val) && val.length === 0) {
          res += `${pad}${safeKey}: []\n`;
        } else if (!Array.isArray(val) && Object.keys(val).length === 0) {
          res += `${pad}${safeKey}: {}\n`;
        } else {
          res += `${pad}${safeKey}:${valYaml}`;
        }
      } else {
        res += `${pad}${safeKey}: ${this.toYaml(val, indent + 1)}`;
      }
    }
    return res;
  }
}
