import { useTranslation } from 'react-i18next';

type Source = [name: string, url: string];

const GEONAMES: Source[] = [
  ['GeoNames', 'https://www.geonames.org/'],
  ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
];

const STREETS: Source[] = [
  ['OpenFreeMap', 'https://openfreemap.org/'],
  ['© OpenMapTiles', 'https://openmaptiles.org/'],
  ['© OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
];

/** The licenses ask for these names. Each view shows the sources it uses. */
export function Credits({ scene }: { scene: 'globe' | 'map' }) {
  const { t } = useTranslation();
  const sources = scene === 'globe' ? GEONAMES : STREETS;

  return (
    <p className="credits">
      {scene === 'globe' && t('credits.cities')}
      {sources.map(([name, url]) => (
        <a key={name} href={url} target="_blank" rel="noreferrer">
          {name}
        </a>
      ))}
    </p>
  );
}
