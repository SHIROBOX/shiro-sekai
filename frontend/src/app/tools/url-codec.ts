import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CopyButton } from '../shared/copy-button';
import { SaveSnippet } from '../shared/save-snippet';

@Component({
  selector: 'app-url-codec',
  imports: [FormsModule, CopyButton, SaveSnippet],
  template: `
    <header class="tool-head">
      <h1>URL Encode / Decode</h1>
      <p>เข้ารหัสข้อความให้ใช้ใน query string ได้อย่างปลอดภัย หรือถอดรหัสกลับ</p>
    </header>

    <div class="row">
      <div class="seg" role="group" aria-label="ทิศทาง">
        <button type="button" [attr.aria-pressed]="direction() === 'encode'" (click)="direction.set('encode')">Encode</button>
        <button type="button" [attr.aria-pressed]="direction() === 'decode'" (click)="direction.set('decode')">Decode</button>
      </div>
    </div>

    <label class="field">
      <span>Input</span>
      <textarea spellcheck="false" [ngModel]="input()" (ngModelChange)="input.set($event)"></textarea>
    </label>

    @if (result().error) {
      <p class="err" role="alert">{{ result().error }}</p>
    }

    <div class="row">
      <span class="label" style="margin:0">Output</span>
      <app-copy-button [text]="result().out" />
    </div>
    <pre class="out">{{ result().out }}</pre>

    <app-save-snippet toolSlug="url-codec" [content]="result().out" />
  `
})
export class UrlCodecTool {
  protected readonly input = signal('');
  protected readonly direction = signal<'encode' | 'decode'>('encode');

  protected readonly result = computed(() => {
    const text = this.input();
    if (!text) return { out: '', error: '' };
    try {
      return {
        out: this.direction() === 'encode' ? encodeURIComponent(text) : decodeURIComponent(text),
        error: ''
      };
    } catch {
      return { out: '', error: 'ข้อความมี % ที่ไม่สมบูรณ์ จึงถอดรหัสไม่ได้' };
    }
  });
}
