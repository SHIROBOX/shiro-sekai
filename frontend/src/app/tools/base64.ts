import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CopyButton } from '../shared/copy-button';
import { SaveSnippet } from '../shared/save-snippet';

function encode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function decode(text: string): string {
  const binary = atob(text.trim());
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

@Component({
  selector: 'app-base64',
  imports: [FormsModule, CopyButton, SaveSnippet],
  template: `
    <header class="tool-head">
      <h1>Base64</h1>
      <p>แปลงข้อความเป็น Base64 และแปลงกลับ รองรับภาษาไทยและ UTF-8</p>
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

    <app-save-snippet toolSlug="base64" [content]="result().out" />
  `
})
export class Base64Tool {
  protected readonly input = signal('');
  protected readonly direction = signal<'encode' | 'decode'>('encode');

  protected readonly result = computed(() => {
    const text = this.input();
    if (!text) return { out: '', error: '' };
    try {
      return { out: this.direction() === 'encode' ? encode(text) : decode(text), error: '' };
    } catch {
      return { out: '', error: 'ข้อมูลไม่ใช่ Base64 ที่ถูกต้อง หรือไม่ใช่ข้อความ UTF-8' };
    }
  });
}
