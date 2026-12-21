import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { SaveSnippet } from '../../shared/save-snippet/save-snippet';

@Component({
  selector: 'app-json-formatter',
  imports: [FormsModule, CopyButton, SaveSnippet],
  templateUrl: './json-formatter.html',
  styleUrl: './json-formatter.scss'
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
