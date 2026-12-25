import { Injectable, signal } from '@angular/core';

/**
 * Global full-screen loader shown on initial page load (direct URL entry),
 * every route change and every language switch for a minimum of 1.5 seconds.
 */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  static readonly DURATION_MS = 1500;

  /** Visible immediately on bootstrap so direct URL entry is covered. */
  readonly visible = signal(true);

  private timer: ReturnType<typeof setTimeout> | null = null;
  private navigationPending = false;

  constructor() {
    // Direct URL entry: start the 1.5s timer at bootstrap.
    this.show();
  }

  /** Called on Router NavigationStart. */
  beginNavigation(): void {
    this.navigationPending = true;
    this.show();
  }

  /** Called on NavigationEnd / Cancel / Error; hides once the 1.5s minimum elapses. */
  endNavigation(): void {
    this.navigationPending = false;
    if (!this.timer) this.visible.set(false);
  }

  /** Called on language switch (no route change). */
  trigger(): void {
    this.navigationPending = false;
    this.show();
  }

  private show(): void {
    this.visible.set(true);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.navigationPending) this.visible.set(false);
    }, LoadingService.DURATION_MS);
  }
}
