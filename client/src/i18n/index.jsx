/* Translation provider. Interface text lives in JSON files; Arabic switches the page to right to left. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import en from './locales/en.json';
import ar from './locales/ar.json';

const MESSAGES = { en, ar };
const LANG_KEY = 'gelabor.lang';

export const LANGUAGES = [
  { code: 'en', label: 'English', enabled: true },
  { code: 'ar', label: 'العربية', enabled: true },
  // Planned (proposal section 3.10). Files exist in ./locales but are not enabled yet.
  { code: 'din', label: 'Dinka', enabled: false },
  { code: 'nus', label: 'Nuer', enabled: false },
];

export const RTL = new Set(['ar']);

function lookup(messages, key) {
  return key.split('.').reduce((o, k) => (o && o[k] !== undefined ? o[k] : undefined), messages);
}

function interpolate(s, vars) {
  if (!vars || typeof s !== 'string') return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
}

function initialLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && MESSAGES[saved]) return saved;
  } catch {
    // ignore
  }
  return 'en';
}

const I18nContext = createContext(null);

export function applyDocumentLanguage(lang) {
  document.documentElement.lang = lang;
  document.documentElement.dir = RTL.has(lang) ? 'rtl' : 'ltr';
}

export function I18nProvider({ children, lang: forced }) {
  const [lang, setLangState] = useState(forced || initialLang);

  const setLang = useCallback((code) => {
    if (!MESSAGES[code]) return;
    setLangState(code);
    try {
      localStorage.setItem(LANG_KEY, code);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    applyDocumentLanguage(lang);
  }, [lang]);

  const value = useMemo(() => {
    const t = (key, vars) => {
      const v = lookup(MESSAGES[lang], key) ?? lookup(MESSAGES.en, key);
      if (v === undefined) return key;
      return interpolate(v, vars);
    };
    return { lang, setLang, t, dir: RTL.has(lang) ? 'rtl' : 'ltr' };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
