import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { I18nService, LanguageOption } from '../../core/i18n.service';
import { LoadingService } from '../../core/loading.service';
import { TranslatePipe } from '../../core/translate.pipe';

@Component({
  selector: 'app-language-selector',
  imports: [TranslatePipe],
  templateUrl: './language-selector.html',
  styleUrl: './language-selector.scss',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()'
  }
})
export class LanguageSelector {
  protected readonly i18n = inject(I18nService);
  private readonly loading = inject(LoadingService);
  private readonly hostEl = inject(ElementRef<HTMLElement>);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  protected readonly open = signal(false);
  protected readonly query = signal('');

  protected readonly searching = computed(() => this.query().trim().length > 0);

  protected readonly filtered = computed<LanguageOption[]>(() => {
    const q = this.query().trim().toLowerCase();
    const available = this.i18n.translatedLanguages();
    if (!q) return available;
    return available.filter(lang =>
      lang.nativeName.toLowerCase().includes(q) ||
      lang.englishName.toLowerCase().includes(q) ||
      lang.code.toLowerCase().includes(q)
    );
  });

  toggle(): void {
    if (this.open()) {
      this.close();
      return;
    }
    this.open.set(true);
    setTimeout(() => this.searchInput()?.nativeElement.focus());
  }

  close(): void {
    this.open.set(false);
    this.query.set('');
  }

  choose(code: string): void {
    // Signals + impure TranslatePipe update every label in place, so the user stays
    // on the current route (and keeps any unsaved editor content) without a reload.
    this.i18n.setLanguage(code);
    this.close();
    this.loading.trigger();
  }

  onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.hostEl.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  }
}
