import { ComponentFixture, TestBed } from '@angular/core/testing';
import { I18nService } from '../../core/i18n.service';
import { LanguageSelector } from './language-selector';

describe('LanguageSelector', () => {
  let fixture: ComponentFixture<LanguageSelector>;
  let i18n: I18nService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    i18n = TestBed.inject(I18nService);
    fixture = TestBed.createComponent(LanguageSelector);
    fixture.detectChanges();
  });

  function open(): HTMLElement {
    const host: HTMLElement = fixture.nativeElement;
    host.querySelector<HTMLButtonElement>('.lang-trigger')!.click();
    fixture.detectChanges();
    return host;
  }

  function search(query: string): HTMLButtonElement[] {
    const host = open();
    const input = host.querySelector<HTMLInputElement>('.lang-search input')!;
    input.value = query;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    return [...host.querySelectorAll<HTMLButtonElement>('.lang-option')];
  }

  it('shows the globe icon and the featured languages including Thai, Lao, Burmese and Japanese', () => {
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('svg.globe')).toBeTruthy();
    expect(host.querySelector('.lang-menu')).toBeNull();

    open();
    const options = [...host.querySelectorAll<HTMLButtonElement>('.lang-option')];
    expect(options.length).toBe(13);
    expect(host.querySelector('.lang-rank')).toBeNull();
    expect(options.map(o => o.querySelector('.lang-native')?.textContent?.trim())).toEqual([
      'English', '中文（中国）', 'हिन्दी', 'Español',
      'Français', 'বাংলা', 'Português', 'Русский', 'Indonesia',
      'ไทย', 'ລາວ', 'မြန်မာ', '日本語'
    ]);
  });

  it('saves the selected language without reloading or leaving the current page', () => {
    const reloadSpy = vi.spyOn(i18n, 'reload').mockImplementation(() => {});
    const [japanese] = search('日本語');
    expect(japanese).toBeTruthy();

    japanese.click();
    fixture.detectChanges();

    expect(i18n.current()).toBe('ja');
    expect(localStorage.getItem('shiro-sekai-lang')).toBe('ja');
    expect(document.documentElement.lang).toBe('ja');
    expect(reloadSpy).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.lang-menu')).toBeNull();
  });

  it('still lets users search and select any other language', () => {
    const options = search('한국어');
    expect(options.length).toBe(1);
    expect(options[0].textContent).toContain('한국어');
  });
});
