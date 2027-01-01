import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, NgZone, afterRenderEffect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogStore } from '../../core/catalog.store';
import { TranslatePipe } from '../../core/translate.pipe';
import { FullLoading } from '../../shared/full-loading/full-loading';
import { LanguageSelector } from '../../shared/language-selector/language-selector';
import { NewsBanner } from '../../shared/news-banner/news-banner';

interface ToolCardDef {
  route: string;
  icon: string;
  titleKey: string;
  descKey: string;
}

interface ToolGroupDef {
  key: string;
  icon: string;
  labelKey: string;
  cards: readonly ToolCardDef[];
}

@Component({
  selector: 'app-home',
  imports: [RouterLink, TranslatePipe, LanguageSelector, NewsBanner, FullLoading],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class HomePage {
  protected readonly catalog = inject(CatalogStore);
  protected readonly toolsVisible = signal(false);

  protected readonly toolGroups: readonly ToolGroupDef[] = [
    {
      key: 'code',
      icon: '</>',
      labelKey: 'home.group.code',
      cards: [
        {
          route: '/tools/json-formatter',
          icon: '{}',
          titleKey: 'tools.jsonFormatter.title',
          descKey: 'tools.jsonFormatter.desc'
        },
        {
          route: '/tools/image-base64',
          icon: '🖼',
          titleKey: 'tools.imageBase64.title',
          descKey: 'tools.imageBase64.desc'
        },
        {
          route: '/tools/jwt',
          icon: 'JWT',
          titleKey: 'tools.jwt.title',
          descKey: 'tools.jwt.desc'
        }
      ]
    },
    {
      key: 'text',
      icon: '≡',
      labelKey: 'home.group.text',
      cards: [
        {
          route: '/tools/diff',
          icon: '±',
          titleKey: 'home.tool.diff.name',
          descKey: 'home.tool.diff.desc'
        }
      ]
    },
    {
      key: 'tech',
      icon: '⚙',
      labelKey: 'home.group.tech',
      cards: [
        {
          route: '/tools/qr-code',
          icon: '▦',
          titleKey: 'tools.qrCode.title',
          descKey: 'tools.qrCode.desc'
        }
      ]
    },
    {
      key: 'tournament',
      icon: '🏆',
      labelKey: 'home.group.tournament',
      cards: [
        {
          route: '/tools/swiss-round',
          icon: '⇄',
          titleKey: 'home.tool.swissRound.name',
          descKey: 'home.tool.swissRound.desc'
        }
      ]
    }
  ];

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
