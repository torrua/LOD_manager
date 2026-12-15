import { en } from './en';
import type { TranslationDict, TranslationKey } from './en';
import { ru } from './ru';

export type { TranslationKey, TranslationDict };
export type Locale = 'en' | 'ru';

export interface LocaleOption {
  code: Locale;
  name: string;
  nativeName: string;
}

export const LOCALES: LocaleOption[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский' },
];

const DICTIONARIES: Record<Locale, TranslationDict> = {
  en,
  ru,
};

const STORAGE_KEY = 'lod-lang';

function normalizeLocale(raw: string | null | undefined): Locale | null {
  if (!raw) return null;
  const base = raw.toLowerCase().split(/[-_]/)[0];
  if (base === 'ru') return 'ru';
  if (base === 'en') return 'en';
  return null;
}

function detectInitialLocale(): Locale {
  if (typeof window !== 'undefined') {
    try {
      const saved = normalizeLocale(localStorage.getItem(STORAGE_KEY));
      if (saved) return saved;
    } catch {
      // Ignore storage access errors
    }

    const tgLang = normalizeLocale(window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code);
    if (tgLang) return tgLang;

    if (typeof navigator !== 'undefined') {
      const navLang = normalizeLocale(navigator.language);
      if (navLang) return navLang;
    }
  }
  return 'en';
}

function syncHtmlLang(locale: Locale) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale;
  }
}

const initialLocale = detectInitialLocale();
syncHtmlLang(initialLocale);

export const i18n = $state<{ locale: Locale }>({
  locale: initialLocale,
});

export function setLocale(locale: Locale): void {
  i18n.locale = locale;
  syncHtmlLang(locale);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // Ignore storage access errors
    }
  }
}

export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  const dict = DICTIONARIES[i18n.locale] ?? en;
  let text = dict[key] ?? en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.split(`{${k}}`).join(String(v));
    }
  }
  return text;
}

export function getPluralSuffix(
  count: number,
  locale: Locale = i18n.locale
): 'one' | 'few' | 'many' {
  const abs = Math.abs(count);
  if (locale === 'ru') {
    const mod10 = abs % 10;
    const mod100 = abs % 100;
    if (mod10 === 1 && mod100 !== 11) return 'one';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
    return 'many';
  }
  return abs === 1 ? 'one' : 'many';
}

export function tUnit(
  prefix: 'sidebar.word' | 'tools.db.key' | 'tools.imp.file',
  count: number
): string {
  const suffix = getPluralSuffix(count, i18n.locale);
  return t(`${prefix}.${suffix}` as TranslationKey);
}
