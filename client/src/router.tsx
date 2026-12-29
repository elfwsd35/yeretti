import { createBrowserRouter, Navigate, useLocation } from 'react-router';
import { LanguageLayout } from './components/LanguageLayout';
import { getPreferredLanguage, isLanguage } from './i18n/language';
import { HomePage } from './pages/HomePage';

/** Unknown addresses go home, staying in the language of the URL when it has one. */
function RedirectHome() {
  const languageInUrl = useLocation().pathname.split('/')[1];
  const language = isLanguage(languageInUrl) ? languageInUrl : getPreferredLanguage();
  return <Navigate to={`/${language}`} replace />;
}

export const router = createBrowserRouter([
  {
    path: '/:language',
    element: <LanguageLayout />,
    children: [{ index: true, element: <HomePage /> }],
  },
  { path: '*', element: <RedirectHome /> },
]);
