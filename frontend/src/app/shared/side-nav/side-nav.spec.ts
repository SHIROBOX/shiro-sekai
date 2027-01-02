import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Component } from '@angular/core';
import { I18nService } from '../../core/i18n.service';
import { TOOL_GROUPS } from '../../core/tool-catalog';
import { SideNav } from './side-nav';
import { SIDE_NAV_TRANSLATIONS } from './side-nav.i18n';

@Component({ standalone: true, template: '<section id="news">News</section>' })
class DummyPage {}

describe('SideNav', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true, writable: true });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: DummyPage },
          { path: 'tools/json-formatter', component: DummyPage },
          { path: 'tools/image-base64', component: DummyPage },
          { path: 'tools/jwt', component: DummyPage },
          { path: 'tools/diff', component: DummyPage },
          { path: 'tools/qr-code', component: DummyPage },
          { path: 'tools/swiss-round', component: DummyPage },
          { path: 'tools/swiss-round/timer', component: DummyPage },
          { path: 'tools/swiss-round/board', component: DummyPage },
          { path: 'feedback', component: DummyPage }
        ])
      ]
    });
  });

  it('renders News (non-collapsible) and all 4 collapsible tool groups with card-matching icons', () => {
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('th');

    const fixture = TestBed.createComponent(SideNav);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    const newsLink = host.querySelector('.nav-news-item') as HTMLAnchorElement | null;
    expect(newsLink).not.toBeNull();
    expect(newsLink?.textContent).toContain('ข่าว');
    expect(newsLink?.getAttribute('aria-expanded')).toBeNull();

    const groupToggles = host.querySelectorAll('.nav-group-toggle');
    expect(groupToggles.length).toBe(TOOL_GROUPS.length);

    for (const [idx, group] of TOOL_GROUPS.entries()) {
      const toggle = groupToggles[idx];
      expect(toggle.querySelector('.nav-group-badge')?.textContent?.trim()).toBe(group.icon);
      for (const card of group.cards) {
        const subLink = host.querySelector(`.nav-sub-item[href="${card.route}"]`);
        expect(subLink).not.toBeNull();
        expect(subLink?.querySelector('.nav-card-badge')?.textContent?.trim()).toBe(card.icon);
      }
    }

    const fbLink = host.querySelector('.nav-feedback-link[href="/feedback"]');
    expect(fbLink).not.toBeNull();
    expect(fbLink?.textContent).toContain('ข้อเสนอแนะ');
  });

  it('collapses and expands every tool group while keeping News always clickable', () => {
    const fixture = TestBed.createComponent(SideNav);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    const toggles = Array.from(host.querySelectorAll('.nav-group-toggle')) as HTMLButtonElement[];
    expect(host.querySelectorAll('.nav-sub-item').length).toBe(6);

    // Collapse all 4 groups
    for (const btn of toggles) {
      btn.click();
    }
    fixture.detectChanges();

    expect(host.querySelectorAll('.nav-sub-item').length).toBe(0);
    for (const btn of toggles) {
      expect(btn.getAttribute('aria-expanded')).toBe('false');
    }
    expect(host.querySelector('.nav-news-item')).not.toBeNull();

    // Expand again
    for (const btn of toggles) {
      btn.click();
    }
    fixture.detectChanges();

    expect(host.querySelectorAll('.nav-sub-item').length).toBe(6);
    for (const btn of toggles) {
      expect(btn.getAttribute('aria-expanded')).toBe('true');
    }
  });

  it('hides to a left-edge reopen button when closed and restores when reopened', () => {
    const fixture = TestBed.createComponent(SideNav);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('.side-nav-panel')).not.toBeNull();
    expect(host.querySelector('.side-nav-reopen')).toBeNull();

    (host.querySelector('.side-nav-close') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(host.querySelector('.side-nav-panel')).toBeNull();
    const reopen = host.querySelector('.side-nav-reopen') as HTMLButtonElement | null;
    expect(reopen).not.toBeNull();
    expect(reopen?.querySelector('img')?.getAttribute('src')).toBe('character/chibi_opennav.png');
    expect(reopen?.querySelector('source[media="(max-width: 1024px)"]')?.getAttribute('srcset')).toBe(
      'character/chibi_opennav_mobile.png'
    );
    expect(localStorage.getItem('shirosekai.sideNavOpen')).toBe('0');

    reopen!.click();
    fixture.detectChanges();

    expect(host.querySelector('.side-nav-panel')).not.toBeNull();
    expect(host.querySelector('.side-nav-reopen')).toBeNull();
    expect(localStorage.getItem('shirosekai.sideNavOpen')).toBe('1');
  });

  it('starts collapsed on mobile/tablet, opens as modal, and closes on backdrop or route tap', () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true, writable: true });
    const fixture = TestBed.createComponent(SideNav);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('.side-nav-panel')).toBeNull();
    const reopen = host.querySelector('.side-nav-reopen') as HTMLButtonElement | null;
    expect(reopen).not.toBeNull();
    expect(reopen?.querySelector('source[media="(max-width: 1024px)"]')?.getAttribute('srcset')).toBe(
      'character/chibi_opennav_mobile.png'
    );

    reopen!.click();
    fixture.detectChanges();
    expect(host.querySelector('.side-nav-panel')).not.toBeNull();
    expect(host.querySelector('.side-nav-backdrop')).not.toBeNull();

    (host.querySelector('.side-nav-backdrop') as HTMLElement).click();
    fixture.detectChanges();
    expect(host.querySelector('.side-nav-panel')).toBeNull();

    (host.querySelector('.side-nav-reopen') as HTMLButtonElement).click();
    fixture.detectChanges();
    (host.querySelector('.nav-sub-item[href="/tools/diff"]') as HTMLAnchorElement).click();
    fixture.detectChanges();
    expect(host.querySelector('.side-nav-panel')).toBeNull();
  });

  it('hides on spectator timer and board routes across desktop and mobile viewports', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(SideNav);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    await router.navigateByUrl('/tools/diff');
    fixture.detectChanges();
    const diffLink = host.querySelector('.nav-sub-item[href="/tools/diff"]');
    expect(diffLink?.classList.contains('is-active')).toBe(true);

    await router.navigateByUrl('/tools/swiss-round');
    fixture.detectChanges();
    expect(host.querySelector('.side-nav-panel')).not.toBeNull();
    expect(fixture.componentInstance.dockVisible()).toBe(true);

    await router.navigateByUrl('/tools/swiss-round/timer');
    fixture.detectChanges();
    expect(host.querySelector('.side-nav-panel')).toBeNull();
    expect(host.querySelector('.side-nav-reopen')).toBeNull();
    expect(fixture.componentInstance.dockVisible()).toBe(false);

    await router.navigateByUrl('/tools/swiss-round/board?session=abc123');
    fixture.detectChanges();
    expect(host.querySelector('.side-nav-panel')).toBeNull();
    expect(host.querySelector('.side-nav-reopen')).toBeNull();
    expect(fixture.componentInstance.dockVisible()).toBe(false);

    // Even when closed on compact mobile/tablet viewports, reopen chibi button stays hidden on board route
    fixture.componentInstance.close();
    fixture.detectChanges();
    expect(host.querySelector('.side-nav-panel')).toBeNull();
    expect(host.querySelector('.side-nav-reopen')).toBeNull();
  });

  it('provides SideNav translations across all 17 languages', () => {
    const referenceKeys = Object.keys(SIDE_NAV_TRANSLATIONS['en']);
    for (const [code, dict] of Object.entries(SIDE_NAV_TRANSLATIONS)) {
      const missing = referenceKeys.filter(k => !(k in dict));
      expect(missing, `${code} is missing keys`).toEqual([]);
    }
  });
});
