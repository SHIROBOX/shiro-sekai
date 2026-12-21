import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { SaveSnippet } from '../../shared/save-snippet/save-snippet';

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
  templateUrl: './base64.html',
  styleUrl: './base64.scss'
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
