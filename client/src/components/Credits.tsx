import { useTranslation } from 'react-i18next';

export function Credits() {
  const { t } = useTranslation();

  return (
    <p className="credits">
      {t('credits.cities')}{' '}
      <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">
        GeoNames
      </a>{' '}
      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
        CC BY 4.0
      </a>
    </p>
  );
}
