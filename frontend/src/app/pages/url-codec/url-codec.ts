import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { SaveSnippet } from '../../shared/save-snippet/save-snippet';

@Component({
  selector: 'app-url-codec',
  imports: [FormsModule, TranslatePipe, CopyButton, SaveSnippet],
  templateUrl: './url-codec.html',
  styleUrl: './url-codec.scss'
})
export class UrlCodecTool {
  private readonly i18n = inject(I18nService);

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
      return { out: '', error: this.i18n.t('tools.urlCodec.invalid') };
    }
  });
}
