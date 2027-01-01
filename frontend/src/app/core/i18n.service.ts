import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { TRANSLATIONS, type TranslationDict } from './translations';

export type { TranslationDict } from './translations';
export type TranslationParams = Record<string, string | number>;

export interface LanguageOption {
  code: string;
  nativeName: string;
  englishName: string;
  rtl: boolean;
}

const STORAGE_KEY = 'shiro-sekai-lang';

/**
 * Every ISO 639-1 language code, plus the two written forms of Chinese.
 * Names are resolved natively through Intl.DisplayNames so the dropdown can
 * offer every language without shipping a hardcoded label table.
 */
const LANGUAGE_CODES = [
  'aa', 'ab', 'ae', 'af', 'ak', 'am', 'an', 'as', 'av', 'ay', 'az',
  'ba', 'be', 'bg', 'bh', 'bi', 'bm', 'bn', 'bo', 'br', 'bs', 'ca', 'ce',
  'ch', 'co', 'cr', 'cs', 'cu', 'cv', 'cy', 'da', 'de', 'dv', 'dz', 'ee',
  'el', 'en', 'eo', 'es', 'et', 'eu', 'fa', 'ff', 'fi', 'fj', 'fo', 'fr',
  'fy', 'ga', 'gd', 'gl', 'gn', 'gu', 'gv', 'ha', 'he', 'hi', 'ho', 'hr',
  'ht', 'hu', 'hy', 'hz', 'ia', 'id', 'ie', 'ig', 'ii', 'ik', 'io', 'is',
  'it', 'iu', 'ja', 'jv', 'ka', 'kg', 'ki', 'kj', 'kk', 'kl', 'km', 'kn',
  'ko', 'kr', 'ks', 'ku', 'kv', 'kw', 'ky', 'la', 'lb', 'lg', 'li', 'ln',
  'lo', 'lt', 'lu', 'lv', 'mg', 'mh', 'mi', 'mk', 'ml', 'mn', 'mr', 'ms',
  'mt', 'my', 'na', 'nb', 'nd', 'ne', 'ng', 'nl', 'nn', 'no', 'nr', 'nv',
  'ny', 'oc', 'oj', 'om', 'or', 'os', 'pa', 'pi', 'pl', 'ps', 'pt', 'qu',
  'rm', 'rn', 'ro', 'ru', 'rw', 'sa', 'sc', 'sd', 'se', 'sg', 'si', 'sk',
  'sl', 'sm', 'sn', 'so', 'sq', 'sr', 'ss', 'st', 'su', 'sv', 'sw', 'ta',
  'te', 'tg', 'th', 'ti', 'tk', 'tl', 'tn', 'to', 'tr', 'ts', 'tt', 'tw',
  'ty', 'ug', 'uk', 'ur', 'uz', 've', 'vi', 'vo', 'wa', 'wo', 'xh', 'yi',
  'yo', 'za', 'zh-CN', 'zh-TW', 'zu'
];

const RTL_CODES = new Set([
  'dv', 'fa', 'he', 'ks', 'ps', 'sd', 'ug', 'ur', 'yi'
]);

/**
 * Top most spoken languages in the world,
 * followed by the additionally requested Thai, Lao, Burmese and Japanese.
 */
const TOP_LANGUAGE_CODES = [
  'en', 'zh-CN', 'hi', 'es', 'fr', 'bn', 'pt', 'ru', 'id',
  'th', 'lo', 'my', 'ja'
];

function displayName(code: string, locale: string): string {
  try {
    const dn = new Intl.DisplayNames([locale], {
      type: 'language',
      languageDisplay: 'standard'
    });
    return dn.of(code) ?? code;
  } catch {
    return code;
  }
}

function buildLanguages(): LanguageOption[] {
  const options = LANGUAGE_CODES.map(code => {
    const nativeName = displayName(code, code);
    return {
      code,
      nativeName: nativeName.charAt(0).toUpperCase() + nativeName.slice(1),
      englishName: displayName(code, 'en'),
      rtl: RTL_CODES.has(code.split('-')[0])
    };
  });
  return options.sort((a, b) => a.englishName.localeCompare(b.englishName, 'en'));
}

function interpolate(text: string, params?: TranslationParams): string {
  if (!params) return text;
  return text.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
    params[key] !== undefined ? String(params[key]) : match
  );
}

/** Only the 13 featured languages are auto-detected from the device locale. */
const FEATURED_CODES = new Map(TOP_LANGUAGE_CODES.map(code => [code.toLowerCase(), code]));

function readStoredLanguage(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    // localStorage may be unavailable (private mode, restricted iframe)
    return null;
  }
}

function matchLocale(raw: string): string | null {
  const lower = raw.trim().toLowerCase();
  const exact = FEATURED_CODES.get(lower);
  if (exact) return exact;

  const base = lower.split('-')[0];
  if (base === 'zh') {
    return /hant|tw|hk|mo/.test(lower) ? 'zh-TW' : 'zh-CN';
  }
  return FEATURED_CODES.get(base) ?? null;
}

function detectLanguage(): string {
  const stored = readStoredLanguage();
  if (stored) {
    const hit = matchLocale(stored);
    if (hit) return hit;
  }

  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const code of prefs) {
    if (!code) continue;
    const hit = matchLocale(code);
    if (hit) return hit;
  }
  return 'en';
}

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly doc = inject(DOCUMENT);

  readonly languages = signal<LanguageOption[]>(buildLanguages());
  private readonly dictionaries = signal<Record<string, TranslationDict>>({ ...TRANSLATIONS });

  readonly topLanguages = computed<LanguageOption[]>(() =>
    TOP_LANGUAGE_CODES.map(code => this.languages().find(item => item.code === code)!)
  );

  /** Languages that actually have a translation dictionary — the language dropdown source. */
  readonly translatedLanguages = computed<LanguageOption[]>(() =>
    Object.keys(TRANSLATIONS)
      .map(code => this.languages().find(item => item.code === code))
      .filter((item): item is LanguageOption => !!item)
  );

  readonly current = signal<string>(detectLanguage());
  readonly currentOption = computed(() =>
    this.languages().find(lang => lang.code === this.current()) ??
    this.languages().find(lang => lang.code === 'en')!
  );
  readonly dir = computed<'ltr' | 'rtl'>(() => this.currentOption().rtl ? 'rtl' : 'ltr');

  constructor() {
    // First visit: remember the language resolved from the device locale.
    if (readStoredLanguage() !== this.current()) {
      try {
        localStorage.setItem(STORAGE_KEY, this.current());
      } catch {
        // ignore storage errors
      }
    }
    this.syncDocument();
  }

  private syncDocument(): void {
    this.doc.documentElement.lang = this.current();
    this.doc.documentElement.dir = this.dir();
    this.doc.title = this.t('app.title');
  }

  /** Translate a key with optional {{param}} interpolation and language fallback. */
  t(key: string, params?: TranslationParams): string {
    const code = this.current();
    const dicts = this.dictionaries();
    const candidates = [code];
    const base = code.split('-')[0];
    if (base !== code) candidates.push(base);
    if (!candidates.includes('en')) candidates.push('en');

    for (const candidate of candidates) {
      const value = dicts[candidate]?.[key];
      if (value !== undefined) return interpolate(value, params);
    }
    return key;
  }

  /** Switch the active language. Unknown codes fall back to the closest match. */
  setLanguage(code: string): void {
    const normalized = code.trim().toLowerCase();
    const found = this.languages().find(lang => lang.code.toLowerCase() === normalized);
    if (!found) return;

    this.current.set(found.code);
    this.syncDocument();
    try {
      localStorage.setItem(STORAGE_KEY, found.code);
    } catch {
      // ignore storage errors
    }
  }

  /** Register or extend translations for any language at runtime. */
  registerTranslations(code: string, dict: TranslationDict): void {
    const normalized = code.trim().toLowerCase();
    const key = this.languages().find(lang => lang.code.toLowerCase() === normalized)?.code ?? normalized;
    this.dictionaries.update(all => ({
      ...all,
      [key]: { ...all[key], ...dict }
    }));
    if (key === this.current()) this.syncDocument();
  }

  /** Intl-backed locale formatting that works for every language. */
  formatDate(value: Date | string | number, options: Intl.DateTimeFormatOptions = {
    dateStyle: 'short',
    timeStyle: 'short'
  }): string {
    try {
      return new Intl.DateTimeFormat(this.current(), options).format(new Date(value));
    } catch {
      return new Intl.DateTimeFormat('en', options).format(new Date(value));
    }
  }

  formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
    try {
      return new Intl.NumberFormat(this.current(), options).format(value);
    } catch {
      return new Intl.NumberFormat('en', options).format(value);
    }
  }

  /** Full page refresh so the whole app re-initialises in the newly selected language. */
  reload(): void {
    this.doc.defaultView?.location.reload();
  }
}
