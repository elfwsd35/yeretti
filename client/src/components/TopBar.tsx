import { useTranslation } from 'react-i18next';
import { LanguageSwitch } from './LanguageSwitch';

export function TopBar() {
  const { t } = useTranslation();

  return (
    <header className="top-bar">
      <div className="brand">
        <p className="site-name">{t('site.name')}</p>
        <p className="site-tagline">{t('site.tagline')}</p>
      </div>
      <LanguageSwitch />
    </header>
  );
}
