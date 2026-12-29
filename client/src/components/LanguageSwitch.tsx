import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { LANGUAGES, replaceLanguageInPath, saveLanguage } from '../i18n/language';

export function LanguageSwitch() {
  const { t, i18n } = useTranslation();
  const { pathname, search, hash } = useLocation();

  return (
    <nav className="language-switch" aria-label={t('language.label')}>
      {LANGUAGES.map((language) => (
        <Link
          key={language}
          to={{ pathname: replaceLanguageInPath(pathname, language), search, hash }}
          replace
          hrefLang={language}
          lang={language}
          aria-label={language === 'tr' ? 'Türkçe' : 'English'}
          aria-current={i18n.language === language ? 'true' : undefined}
          onClick={() => saveLanguage(language)}
        >
          {language.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
}
