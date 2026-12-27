import { Component, signal } from '@angular/core';
import { TranslatePipe } from '../../core/translate.pipe';

const SHOW_AFTER_PX = 240;

@Component({
  selector: 'app-top-to-page',
  imports: [TranslatePipe],
  templateUrl: './top-to-page.html',
  styleUrl: './top-to-page.scss',
  host: {
    '(window:scroll)': 'onScroll()'
  }
})
export class TopToPage {
  protected readonly visible = signal(false);

  constructor() {
    this.onScroll();
  }

  protected onScroll(): void {
    const y = window.scrollY || document.documentElement.scrollTop;
    this.visible.set(y > SHOW_AFTER_PX);
  }

  protected scrollToTop(): void {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
}
