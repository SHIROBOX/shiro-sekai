import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';

@Component({
  selector: 'app-save-snippet',
  imports: [FormsModule, TranslatePipe],
  templateUrl: './save-snippet.html',
  styleUrl: './save-snippet.scss'
})
export class SaveSnippet {
  private readonly api = inject(ApiService);
  private readonly i18n = inject(I18nService);

  readonly toolSlug = input.required<string>();
  readonly content = input.required<string>();

  protected readonly title = signal('');
  protected readonly busy = signal(false);
  protected readonly message = signal('');

  save() {
    const title = this.title().trim() || `${this.toolSlug()} ${new Date().toLocaleString(this.i18n.current())}`;
    this.busy.set(true);
    this.message.set('');
    this.api.createSnippet({ toolSlug: this.toolSlug(), title, content: this.content() }).subscribe({
      next: () => {
        this.busy.set(false);
        this.title.set('');
        this.message.set(this.i18n.t('common.saved'));
      },
      error: () => {
        this.busy.set(false);
        this.message.set(this.i18n.t('common.saveFailed'));
      }
    });
  }
}
