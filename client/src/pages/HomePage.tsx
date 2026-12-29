import { useTranslation } from 'react-i18next';

export function HomePage() {
  const { t } = useTranslation();

  return (
    <main>
      <section className="hero">
        <h1>{t('hero.title')}</h1>
        <p>{t('hero.body')}</p>
      </section>
    </main>
  );
}
