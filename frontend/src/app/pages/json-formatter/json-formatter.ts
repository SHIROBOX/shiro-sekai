import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { SaveSnippet } from '../../shared/save-snippet/save-snippet';

@Component({
  selector: 'app-json-formatter',
  imports: [FormsModule, TranslatePipe, CopyButton, SaveSnippet],
  templateUrl: './json-formatter.html',
  styleUrl: './json-formatter.scss'
})
export class JsonFormatterTool {
  private readonly i18n = inject(I18nService);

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
      return { out: '', error: this.i18n.t('tools.jsonFormatter.invalid', { error: (e as Error).message }) };
    }
  });
}
