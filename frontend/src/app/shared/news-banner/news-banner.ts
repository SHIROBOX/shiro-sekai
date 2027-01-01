import { Component, DestroyRef, NgZone, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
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
  private readonly zone = inject(NgZone);

  protected readonly newsDir = '/news';
  protected readonly position = signal(0);
  protected readonly animate = signal(true);

  protected readonly slides: readonly NewsSlide[] = [
    {
      image: 'news_json_formatter.jpeg',
      altKey: 'home.news.slide1Title',
      titleKey: 'home.news.slide1Title',
      descKey: 'home.news.slide1Desc',
      toolSlug: 'json-formatter',
      date: '2026.12.23',
    },
    {
      image: 'news_diff.jpeg',
      altKey: 'home.news.slide4Title',
      titleKey: 'home.news.slide4Title',
      descKey: 'home.news.slide4Desc',
      toolSlug: 'diff',
      date: '2026.12.26',
    },
    {
      image: 'news_pic_to_base64.jpeg',
      altKey: 'home.news.slide5Title',
      titleKey: 'home.news.slide5Title',
      descKey: 'home.news.slide5Desc',
      toolSlug: 'image-base64',
      date: '2026.12.27',
    },
    {
      image: 'news_qrcode.jpeg',
      altKey: 'home.news.slide6Title',
      titleKey: 'home.news.slide6Title',
      descKey: 'home.news.slide6Desc',
      toolSlug: 'qr-code',
      date: '2026.12.27',
    },
    {
      image: 'news_jwt.jpeg',
      altKey: 'home.news.slide7Title',
      titleKey: 'home.news.slide7Title',
      descKey: 'home.news.slide7Desc',
      toolSlug: 'jwt',
      date: '2027.01.01',
    },
    {
      image: 'news_swiss_round.jpeg',
      altKey: 'home.news.slide8Title',
      titleKey: 'home.news.slide8Title',
      descKey: 'home.news.slide8Desc',
      toolSlug: 'swiss-round',
      date: '2027.01.01',
    },
  ];

  // Clone of the first slide appended so every advance slides left, including the wrap-around
  protected readonly trackSlides = [...this.slides, this.slides[0]];

  protected readonly activeIndex = computed(() => this.position() % this.slides.length);
  protected readonly current = computed(() => this.slides[this.activeIndex()]);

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
