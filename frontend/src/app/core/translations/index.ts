/**
 * One dictionary file per language, keyed by BCP 47 code.
 * Add a language by creating translation.<code>.ts and registering it below.
 * Missing keys automatically fall back to base language, then English.
 * You can also add/extend dictionaries at runtime with I18nService.registerTranslations().
 */
import type { TranslationDict } from './types';
import { en } from './translation.en';
import { th } from './translation.th';
import { ja } from './translation.ja';
import { zhCN } from './translation.zh-CN';
import { zhTW } from './translation.zh-TW';
import { ko } from './translation.ko';
import { fr } from './translation.fr';
import { de } from './translation.de';
import { es } from './translation.es';
import { pt } from './translation.pt';
import { ru } from './translation.ru';
import { id } from './translation.id';
import { vi } from './translation.vi';
import { hi } from './translation.hi';
import { bn } from './translation.bn';
import { lo } from './translation.lo';
import { my } from './translation.my';

export type { TranslationDict } from './types';

export const TRANSLATIONS: Record<string, TranslationDict> = {
  en,
  th,
  ja,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  ko,
  fr,
  de,
  es,
  pt,
  ru,
  id,
  vi,
  hi,
  bn,
  lo,
  my
};
