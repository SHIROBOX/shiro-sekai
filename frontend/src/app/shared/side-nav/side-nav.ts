import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { NEWS_NAV_ICON, TOOL_GROUPS } from '../../core/tool-catalog';
import { TranslatePipe } from '../../core/translate.pipe';
import { registerSideNavTranslations } from './side-nav.i18n';

const STORAGE_KEY = 'shirosekai.sideNavOpen';

@Component({
  selector: 'app-side-nav',
  imports: [RouterLink, RouterLinkActive, TranslatePipe],
  templateUrl: './side-nav.html',
  styleUrl: './side-nav.scss',
  host: {
    '(document:keydown.escape)': 'onEscapeKey()'
  }
})
export class SideNav {
  private readonly doc = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly newsIcon = NEWS_NAV_ICON;
  protected readonly toolGroups = TOOL_GROUPS;

  protected readonly currentUrl = signal(this.router.url || '/');
  protected readonly isOpen = signal(this.readInitialOpenState());
  protected readonly expandedGroups = signal<Record<string, boolean>>(
    Object.fromEntries(TOOL_GROUPS.map(g => [g.key, true]))
  );

  protected readonly hiddenRoute = computed(() => {
    const cleanUrl = this.currentUrl().split('?')[0].split('#')[0];
    return cleanUrl.startsWith('/tools/swiss-round/timer')
      || cleanUrl.startsWith('/tools/swiss-round/board');
  });

  readonly dockVisible = computed(() => !this.hiddenRoute() && this.isOpen());

  protected readonly isNewsActive = computed(() => {
    const clean = this.currentUrl().split('?')[0].split('#')[0];
    return clean === '' || clean === '/';
  });

  constructor() {
    registerSideNavTranslations(this.i18n);

    const sub = this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) {
        this.currentUrl.set(event.urlAfterRedirects || event.url);
      }
    });
    this.destroyRef.onDestroy(() => sub.unsubscribe());
  }

  open(): void {
    this.isOpen.set(true);
    this.saveOpenState(true);
  }

  close(): void {
    this.isOpen.set(false);
    this.saveOpenState(false);
  }

  isGroupExpanded(key: string): boolean {
    return this.expandedGroups()[key] !== false;
  }

  toggleGroup(key: string): void {
    this.expandedGroups.update(prev => ({
      ...prev,
      [key]: !(prev[key] !== false)
    }));
  }

  onNewsClick(event: Event): void {
    event.preventDefault();
    this.closeOnSmallViewport();

    const scrollNews = () => {
      const el = this.doc.getElementById('news');
      if (el?.scrollIntoView) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        this.doc.defaultView?.scrollTo?.({ top: 0, behavior: 'smooth' });
      }
    };

    if (this.isNewsActive()) {
      scrollNews();
      return;
    }

    this.router.navigateByUrl('/').then(() => {
      setTimeout(scrollNews, 60);
    });
  }

  onSubItemClick(): void {
    this.closeOnSmallViewport();
  }

  onEscapeKey(): void {
    if (this.isOpen() && this.isCompactViewport()) {
      this.close();
    }
  }

  private isCompactViewport(): boolean {
    const w = this.doc.defaultView?.innerWidth;
    return typeof w === 'number' && w <= 1024;
  }

  private closeOnSmallViewport(): void {
    if (this.isCompactViewport()) {
      this.close();
    }
  }

  private readInitialOpenState(): boolean {
    if (this.isCompactViewport()) {
      return false;
    }
    try {
      const stored = this.doc.defaultView?.localStorage?.getItem(STORAGE_KEY);
      if (stored === '1') return true;
      if (stored === '0') return false;
    } catch {
      // Ignore storage access failures.
    }
    return true;
  }

  private saveOpenState(value: boolean): void {
    try {
      this.doc.defaultView?.localStorage?.setItem(STORAGE_KEY, value ? '1' : '0');
    } catch {
      // Ignore storage write failures.
    }
  }
}
