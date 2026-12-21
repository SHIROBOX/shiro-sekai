import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { SaveSnippet } from '../../shared/save-snippet/save-snippet';

@Component({
  selector: 'app-url-codec',
  imports: [FormsModule, CopyButton, SaveSnippet],
  templateUrl: './url-codec.html',
  styleUrl: './url-codec.scss'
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
