import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import tr from './locales/tr.json';
import { getPreferredLanguage, isLanguage, LANGUAGES } from './language';

const languageInUrl = window.location.pathname.split('/')[1];

// Both files ship with the bundle, so switching never waits for the network.
void i18next.use(initReactI18next).init({
  resources: { tr: { translation: tr }, en: { translation: en } },
  lng: isLanguage(languageInUrl) ? languageInUrl : getPreferredLanguage(),
  supportedLngs: LANGUAGES,
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React already escapes text.
});

export default i18next;
