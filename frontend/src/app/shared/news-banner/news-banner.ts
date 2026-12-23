import { Component, DestroyRef, NgZone, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogStore } from '../../core/catalog.store';
import type { ToolInfo } from '../../core/api.service';
import { TranslatePipe } from '../../core/translate.pipe';

interface NewsSlide {
  image: string;
  altKey: string;
  titleKey: string;
  descKey: string;
  toolSlug: string;
  date: string;
}

@Component({
  selector: 'app-news-banner',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './news-banner.html',
  styleUrl: './news-banner.scss',
})
export class NewsBanner {
  private readonly catalog = inject(CatalogStore);
  private readonly zone = inject(NgZone);

  protected readonly newsDir = '/news';
  protected readonly position = signal(0);
  protected readonly animate = signal(true);

  protected readonly slides: readonly NewsSlide[] = [
    {
      image: 'json_formater_v2.jpeg',
      altKey: 'home.news.slide1Title',
      titleKey: 'home.news.slide1Title',
      descKey: 'home.news.slide1Desc',
      toolSlug: 'json-formatter',
      date: '2026.12.23',
    },
    {
      image: 'news-02.png',
      altKey: 'home.news.slide2Title',
      titleKey: 'home.news.slide2Title',
      descKey: 'home.news.slide2Desc',
      toolSlug: 'base64',
      date: '2026.12.20',
    },
    {
      image: 'news-03.png',
      altKey: 'home.news.slide3Title',
      titleKey: 'home.news.slide3Title',
      descKey: 'home.news.slide3Desc',
      toolSlug: 'uuid',
      date: '2026.12.18',
    },
  ];

  // Clone of the first slide appended so every advance slides left, including the wrap-around
  protected readonly trackSlides = [...this.slides, this.slides[0]];

  protected readonly activeIndex = computed(() => this.position() % this.slides.length);
  protected readonly current = computed(() => this.slides[this.activeIndex()]);
  protected readonly featuredTool = computed<ToolInfo | null>(
    () => this.catalog.tools().find((tool) => tool.slug === this.current().toolSlug) ?? null,
  );

  constructor() {
    const timer = setInterval(() => this.next(), 5000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected next(): void {
    this.animate.set(true);
    this.position.update((p) => Math.min(p + 1, this.slides.length));
  }

  protected prev(): void {
    if (this.position() === 0) {
      this.jumpWithoutAnimation(this.slides.length, () => {
        this.animate.set(true);
        this.position.set(this.slides.length - 1);
      });
      return;
    }
    this.animate.set(true);
    this.position.update((p) => p - 1);
  }

  protected goTo(i: number): void {
    this.animate.set(true);
    this.position.set(i);
  }

  protected onTrackEnd(event: TransitionEvent): void {
    if (event.propertyName !== 'transform') return;
    if (this.position() === this.slides.length) {
      this.jumpWithoutAnimation(0, () => this.animate.set(true));
    }
  }

  private jumpWithoutAnimation(target: number, after: () => void): void {
    this.animate.set(false);
    this.position.set(target);
    requestAnimationFrame(() => requestAnimationFrame(() => this.zone.run(after)));
  }
}
