export const LANGUAGES = ['tr', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

const STORAGE_KEY = 'yeretti.language';

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language === value);
}

// Storage can throw (private mode, blocked cookies). The site must still open.
function readSavedLanguage(): Language | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return isLanguage(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function saveLanguage(language: Language): void {
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Not remembering the choice is acceptable, crashing is not.
  }
}

/** Saved choice first, then the browser language: Turkish or, for anything else, English. */
export function getPreferredLanguage(): Language {
  const browserIsTurkish = /^tr\b/i.test(navigator.language);
  return readSavedLanguage() ?? (browserIsTurkish ? 'tr' : 'en');
}

/** Swaps only the language segment: "/tr/x" becomes "/en/x". */
export function replaceLanguageInPath(pathname: string, language: Language): string {
  return pathname.replace(/^\/[^/]+/, `/${language}`);
}
