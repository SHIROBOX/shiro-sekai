import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CopyButton } from '../shared/copy-button';
import { SaveSnippet } from '../shared/save-snippet';

@Component({
  selector: 'app-json-formatter',
  imports: [FormsModule, CopyButton, SaveSnippet],
  template: `
    <header class="tool-head">
      <h1>JSON Formatter</h1>
      <p>วาง JSON เพื่อจัดรูปแบบ ย่อให้เหลือบรรทัดเดียว หรือตรวจว่าถูกต้องหรือไม่</p>
    </header>

    <label class="field">
      <span>Input</span>
      <textarea spellcheck="false" [ngModel]="input()" (ngModelChange)="input.set($event)" placeholder='{"name":"shiro"}'></textarea>
    </label>

    <div class="row">
      <div class="seg" role="group" aria-label="รูปแบบ">
        <button type="button" [attr.aria-pressed]="mode() === '2'" (click)="mode.set('2')">เยื้อง 2</button>
        <button type="button" [attr.aria-pressed]="mode() === '4'" (click)="mode.set('4')">เยื้อง 4</button>
        <button type="button" [attr.aria-pressed]="mode() === 'min'" (click)="mode.set('min')">ย่อ</button>
      </div>
      <app-copy-button [text]="result().out" />
    </div>

    @if (result().error) {
      <p class="err" role="alert">JSON ไม่ถูกต้อง: {{ result().error }}</p>
    }

    <span class="label">Output</span>
    <pre class="out">{{ result().out }}</pre>

    <app-save-snippet toolSlug="json-formatter" [content]="result().out" />
  `
})
export class JsonFormatterTool {
  protected readonly input = signal('');
  protected readonly mode = signal<'2' | '4' | 'min'>('2');

  protected readonly result = computed(() => {
    const text = this.input().trim();
    if (!text) return { out: '', error: '' };
    try {
      const value = JSON.parse(text);
      const mode = this.mode();
      const out = mode === 'min' ? JSON.stringify(value) : JSON.stringify(value, null, Number(mode));
      return { out, error: '' };
    } catch (e) {
      return { out: '', error: (e as Error).message };
    }
  });
}
