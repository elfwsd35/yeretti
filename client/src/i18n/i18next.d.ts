import 'i18next';
import type tr from './locales/tr.json';

// Makes t('hero.titel') a compile error instead of a missing text on screen.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof tr };
  }
}
