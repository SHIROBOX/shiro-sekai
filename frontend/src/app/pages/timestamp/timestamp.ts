import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { LanguageSelector } from '../../shared/language-selector/language-selector';

@Component({
  selector: 'app-timestamp',
  imports: [FormsModule, RouterLink, TranslatePipe, CopyButton, LanguageSelector],
  templateUrl: './timestamp.html',
  styleUrl: './timestamp.scss'
})
export class TimestampTool {
  private readonly i18n = inject(I18nService);

  protected readonly input = signal('');

  private readonly date = computed<Date | null>(() => {
    const text = this.input().trim();
    if (!text) return null;
    if (/^-?\d+(\.\d+)?$/.test(text)) {
      const n = Number(text);
      // 13+ digits is treated as milliseconds
      return new Date(Math.abs(n) >= 1e12 ? n : n * 1000);
    }
    return new Date(text);
  });

  protected readonly error = computed(() => {
    const d = this.date();
    return d !== null && isNaN(d.getTime());
  });

  protected readonly rows = computed(() => {
    const d = this.date();
    if (!d || isNaN(d.getTime())) return [];
    return [
      { label: this.i18n.t('tools.timestamp.seconds'), value: String(Math.floor(d.getTime() / 1000)) },
      { label: this.i18n.t('tools.timestamp.millis'), value: String(d.getTime()) },
      { label: this.i18n.t('tools.timestamp.iso'), value: d.toISOString() },
      {
        label: this.i18n.t('tools.timestamp.local'),
        value: this.i18n.formatDate(d, { dateStyle: 'full', timeStyle: 'medium' })
      }
    ];
  });

  useNow() {
    this.input.set(String(Math.floor(Date.now() / 1000)));
  }
}
