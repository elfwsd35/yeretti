import { lazy, Suspense, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Outlet, useParams } from 'react-router';
import { getPreferredLanguage, isLanguage } from '../i18n/language';
import { Credits } from './Credits';
import { TopBar } from './TopBar';

// Three.js is large. Loading it separately lets the text appear first.
const GlobeView = lazy(() => import('../globe/GlobeView'));

/**
 * The URL decides the language. This component stays mounted when /tr becomes /en,
 * so the globe keeps its position.
 */
export function LanguageLayout() {
  const { language } = useParams();
  const { t, i18n } = useTranslation();
  const valid = isLanguage(language);

  useEffect(() => {
    if (valid && i18n.language !== language) void i18n.changeLanguage(language);
  }, [valid, language, i18n]);

  useEffect(() => {
    document.documentElement.lang = i18n.language;
    document.title = `${t('site.name')} | ${t('site.tagline')}`;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', t('site.description'));
  }, [t, i18n.language]);

  if (!valid) return <Navigate to={`/${getPreferredLanguage()}`} replace />;

  return (
    <>
      <Suspense>
        <GlobeView />
      </Suspense>
      <TopBar />
      <Outlet />
      <Credits />
    </>
  );
}
