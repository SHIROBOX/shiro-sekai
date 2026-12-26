import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CatalogStore } from '../../core/catalog.store';
import { I18nService } from '../../core/i18n.service';
import { HomePage } from './home';

describe('HomePage topbar', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('places the language selector in the same topbar as icon-primary', () => {
    const catalog = TestBed.inject(CatalogStore);
    TestBed.inject(HttpTestingController).expectOne('/api/tools').flush([]);
    catalog.status.set('ready');

    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();

    const topbar: HTMLElement = fixture.nativeElement.querySelector('.topbar');
    expect(topbar).toBeTruthy();
    expect(topbar.querySelector('img[alt="icon-primary"]')).toBeTruthy();
    expect(topbar.querySelector('app-language-selector .lang-trigger svg.globe')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-language-selector')).toBe(topbar.querySelector('app-language-selector'));
  });

  it('renders the home page in Thai when Thai is selected', () => {
    const catalog = TestBed.inject(CatalogStore);
    TestBed.inject(HttpTestingController).expectOne('/api/tools').flush([]);
    TestBed.inject(I18nService).setLanguage('th');
    catalog.status.set('ready');

    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const home: HTMLElement = fixture.nativeElement;

    expect(home.querySelector('.hero app-news-banner .speech-bubble')).toBeTruthy();
    expect(home.querySelector('.hero app-news-banner .bubble-kicker')?.textContent).toContain('ชิโร่แนะนำ');
    expect(home.querySelector('.hero app-news-banner .bubble-title')?.textContent).toContain('JSON Formatter พร้อมใช้งาน!');
    expect(home.querySelector('.hero app-news-banner .bubble-desc')?.textContent).toContain('จัดรูปแบบ');
    expect(home.querySelectorAll('.hero app-news-banner .slide-image')).toHaveLength(5);
    expect(home.querySelector('.section-heading h2')?.textContent).toContain('เครื่องมือยอดนิยม');
    expect(home.querySelector('.tool-card[href="/tools/diff"] h3')?.textContent).toContain('เปรียบเทียบข้อความ');
    expect(home.querySelector('.about')).toBeNull();
  });

  it('updates the news speech bubble when the language changes', () => {
    const catalog = TestBed.inject(CatalogStore);
    TestBed.inject(HttpTestingController).expectOne('/api/tools').flush([]);
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('en');
    catalog.status.set('ready');

    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const home: HTMLElement = fixture.nativeElement;
    expect(home.querySelector('.bubble-title')?.textContent).toContain('JSON Formatter is here!');
    expect(home.querySelector('.bubble-desc')?.textContent).toContain('Format, minify and validate JSON');

    i18n.setLanguage('th');
    fixture.detectChanges();
    expect(home.querySelector('.bubble-kicker')?.textContent).toContain('ชิโร่แนะนำ');
    expect(home.querySelector('.bubble-title')?.textContent).toContain('JSON Formatter พร้อมใช้งาน!');
    expect(home.querySelector('.bubble-desc')?.textContent).toContain('จัดรูปแบบ');
  });
});
