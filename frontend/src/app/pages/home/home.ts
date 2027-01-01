import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, NgZone, afterRenderEffect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogStore } from '../../core/catalog.store';
import { TOOL_GROUPS } from '../../core/tool-catalog';
import { TranslatePipe } from '../../core/translate.pipe';
import { FullLoading } from '../../shared/full-loading/full-loading';
import { LanguageSelector } from '../../shared/language-selector/language-selector';
import { NewsBanner } from '../../shared/news-banner/news-banner';

@Component({
  selector: 'app-home',
  imports: [RouterLink, TranslatePipe, LanguageSelector, NewsBanner, FullLoading],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class HomePage {
  protected readonly catalog = inject(CatalogStore);
  protected readonly toolsVisible = signal(false);

  protected readonly toolGroups = TOOL_GROUPS;

  private readonly doc = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private observer: IntersectionObserver | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.observer?.disconnect());

    afterRenderEffect(() => {
      if (this.catalog.status() !== 'ready' || this.toolsVisible() || this.observer) return;

      const grid = this.doc.querySelector('#tools .tool-grid');
      if (!grid) return;

      if (typeof IntersectionObserver === 'undefined') {
        this.toolsVisible.set(true);
        return;
      }

      this.observer = new IntersectionObserver(
        entries => {
          if (entries.some(entry => entry.isIntersecting)) {
            this.zone.run(() => this.toolsVisible.set(true));
            this.observer?.disconnect();
            this.observer = null;
          }
        },
        { threshold: 0.2, rootMargin: '0px 0px -40px 0px' }
      );
      this.observer.observe(grid);
    });
  }
}
