import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { I18nService } from './i18n.service';
import { TranslatePipe } from './translate.pipe';

@Component({
  imports: [TranslatePipe],
  template: '<span>{{ "common.copy" | t }}</span>'
})
class LabelHost {}

describe('I18nService', () => {
  let i18n: I18nService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    i18n = TestBed.inject(I18nService);
  });

  it('offers every ISO 639-1 language with native and English names', () => {
    const languages = i18n.languages();
    expect(languages.length).toBeGreaterThan(180);
    expect(languages.find(l => l.code === 'th')?.nativeName).toBe('ไทย');
    expect(languages.find(l => l.code === 'ja')?.nativeName).toBe('日本語');
    expect(languages.find(l => l.code === 'fa')?.rtl).toBe(true);
    expect(languages.find(l => l.code === 'en')?.rtl).toBe(false);
    expect(languages.find(l => l.code === 'ar')).toBeUndefined();
  });

  it('ranks the featured languages with Thai, Lao, Burmese and Japanese', () => {
    expect(i18n.topLanguages().map(l => l.code)).toEqual([
      'en', 'zh-CN', 'hi', 'es', 'fr', 'bn', 'pt', 'ru', 'id',
      'th', 'lo', 'my', 'ja'
    ]);
    i18n.setLanguage('hi');
    expect(i18n.t('common.copy')).toBe('कॉपी करें');
    i18n.setLanguage('bn');
    expect(i18n.t('common.copy')).toBe('কপি করুন');
    i18n.setLanguage('lo');
    expect(i18n.t('common.copy')).toBe('ຄັດລອກ');
    i18n.setLanguage('my');
    expect(i18n.t('common.copy')).toBe('ကူးယူပါ');
    i18n.setLanguage('th');
    expect(i18n.t('common.copy')).toBe('คัดลอก');
    i18n.setLanguage('ja');
    expect(i18n.t('common.copy')).toBe('コピー');
  });

  it('switches language, updates document lang/dir and persists choice', () => {
    i18n.setLanguage('fa');
    expect(i18n.current()).toBe('fa');
    expect(document.documentElement.lang).toBe('fa');
    expect(document.documentElement.dir).toBe('rtl');
    expect(localStorage.getItem('shiro-sekai-lang')).toBe('fa');

    i18n.setLanguage('ja');
    expect(document.documentElement.dir).toBe('ltr');
    expect(localStorage.getItem('shiro-sekai-lang')).toBe('ja');
    expect(i18n.t('common.copy')).toBe('コピー');
  });

  it('interpolates params and falls back to English for untranslated keys/languages', () => {
    i18n.setLanguage('th');
    expect(i18n.t('tools.jsonFormatter.invalid', { error: 'oops' })).toContain('oops');
    expect(i18n.t('common.unknownKey')).toBe('common.unknownKey');

    // A language present in the dropdown but without a dictionary uses English fallback
    i18n.setLanguage('sw');
    expect(i18n.current()).toBe('sw');
    expect(i18n.t('common.copy')).toBe('Copy');
    expect(document.documentElement.lang).toBe('sw');
  });

  it('supports registering translations for any language at runtime', () => {
    i18n.registerTranslations('sw', { 'common.copy': 'Nakili' });
    i18n.setLanguage('sw');
    expect(i18n.t('common.copy')).toBe('Nakili');
    expect(i18n.t('common.delete')).toBe('Delete');
  });

  it('formats dates according to the active locale', () => {
    const date = new Date('2026-12-21T07:30:00Z');
    i18n.setLanguage('en');
    expect(i18n.formatDate(date, { timeZone: 'UTC', dateStyle: 'short' })).toBe('12/21/26');
    i18n.setLanguage('ja');
    expect(i18n.formatDate(date, { timeZone: 'UTC', dateStyle: 'short' })).toBe('2026/12/21');
  });
});

describe('first-visit device locale detection', () => {
  function stubLocale(languages: string[]) {
    Object.defineProperty(navigator, 'languages', { value: languages, configurable: true });
    Object.defineProperty(navigator, 'language', { value: languages[0], configurable: true });
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('selects the matching one of the featured languages and remembers it', () => {
    stubLocale(['ja-JP', 'en-US']);
    const i18n = TestBed.inject(I18nService);
    expect(i18n.current()).toBe('ja');
    expect(i18n.t('common.copy')).toBe('コピー');
    expect(localStorage.getItem('shiro-sekai-lang')).toBe('ja');
    expect(document.documentElement.lang).toBe('ja');
  });

  it('supports Thai, Lao, Burmese and Chinese script subtags', () => {
    const cases: Array<[string, string]> = [
      ['th-TH', 'th'],
      ['lo-LA', 'lo'],
      ['my-MM', 'my'],
      ['zh-Hant-TW', 'zh-TW']
    ];
    for (const [locale, expected] of cases) {
      localStorage.clear();
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({});
      stubLocale([locale]);
      expect(TestBed.inject(I18nService).current()).toBe(expected);
    }
  });

  it('falls back to English when the device locale is outside the featured languages', () => {
    stubLocale(['sw-KE', 'ko-KR']);
    const i18n = TestBed.inject(I18nService);
    expect(i18n.current()).toBe('en');
    expect(i18n.t('common.copy')).toBe('Copy');
    expect(localStorage.getItem('shiro-sekai-lang')).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('prefers a previously saved choice over the device locale', () => {
    localStorage.setItem('shiro-sekai-lang', 'fr');
    stubLocale(['th-TH']);
    expect(TestBed.inject(I18nService).current()).toBe('fr');
  });
});

describe('TranslatePipe', () => {
  it('reacts to language changes', () => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    const i18n = TestBed.inject(I18nService);
    const pipe = TestBed.runInInjectionContext(() => new TranslatePipe());
    i18n.setLanguage('th');
    expect(pipe.transform('common.copy')).toBe('คัดลอก');
    i18n.setLanguage('fr');
    expect(pipe.transform('common.copy')).toBe('Copier');
  });

  it('re-renders template bindings when language changes', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(LabelHost);
    fixture.detectChanges();
    const i18n = TestBed.inject(I18nService);

    i18n.setLanguage('th');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('คัดลอก');

    i18n.setLanguage('ja');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('コピー');
  });
});
