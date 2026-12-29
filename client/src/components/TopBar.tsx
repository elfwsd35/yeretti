import { useTranslation } from 'react-i18next';
import { LanguageSwitch } from './LanguageSwitch';

export function TopBar() {
  const { t } = useTranslation();

  return (
    <header className="top-bar">
      <p className="site-name">
        {t('site.name')} <span className="site-tagline">{t('site.tagline')}</span>
      </p>
      <LanguageSwitch />
    </header>
  );
}
