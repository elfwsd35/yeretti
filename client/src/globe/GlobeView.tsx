import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Credits } from '../components/Credits';
import { createGlobe, type Globe } from './createGlobe';
import type { GlobeCamera } from './GlobeCamera';
import { smootherStep } from './math';

type Status = 'loading' | 'ready' | 'error';
type SceneName = 'globe' | 'map';

/** The title fades while the camera leaves the opening view, as in the reference. */
function fadeTitle(view: GlobeCamera): void {
  const opacity = smootherStep(1.35, 2.45, view.distance);
  const root = document.documentElement;
  root.style.setProperty('--hero-opacity', opacity.toFixed(3));
  root.style.setProperty('--hero-visibility', opacity > 0 ? 'visible' : 'hidden');
}

export default function GlobeView() {
  const { t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [attempt, setAttempt] = useState(0);
  const [scene, setScene] = useState<SceneName>('globe');
  const [streetsFailed, setStreetsFailed] = useState(false);
  const globeRef = useRef<Globe>(undefined);

  useEffect(() => {
    const parent = container.current;
    if (!parent) return;

    // A canvas can only be used by one renderer, so every attempt gets a new one.
    const canvas = document.createElement('canvas');
    canvas.className = 'globe-canvas';
    const mapContainer = document.createElement('div');
    mapContainer.className = 'street-map';
    parent.append(mapContainer, canvas);

    const abort = new AbortController();
    let globe: Globe | undefined;

    createGlobe({
      canvas,
      mapContainer,
      signal: abort.signal,
      onViewChange: (view, current) => {
        fadeTitle(view);
        setScene(current); // React ignores this when nothing changed.
      },
      onStreetsError: () => setStreetsFailed(true),
    })
      .then((created) => {
        if (abort.signal.aborted) {
          created.dispose();
          return;
        }
        globe = created;
        globeRef.current = created;
        setStatus('ready');
        void created.loadStreets();
        if (import.meta.env.DEV) Object.assign(window, { globe });
      })
      .catch((error: unknown) => {
        if (abort.signal.aborted) return;
        console.error('The globe could not start.', error);
        setStatus('error');
      });

    return () => {
      abort.abort();
      globe?.dispose();
      globeRef.current = undefined;
      parent.replaceChildren();
    };
  }, [attempt]);

  // The canvas is created outside React, so its label is kept up to date here.
  useEffect(() => {
    const canvas = container.current?.querySelector('canvas');
    if (!canvas) return;
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', t('globe.label'));
  }, [t, attempt]);

  return (
    <div className="globe" data-status={status}>
      <div ref={container} className="globe-stage" />
      {status === 'loading' && (
        <p className="globe-status" role="status">
          {t('globe.loading')}
        </p>
      )}
      {status === 'error' && (
        <div className="globe-status globe-error" role="alert">
          <p>{t('globe.error')}</p>
          <button
            type="button"
            onClick={() => {
              setStatus('loading');
              setAttempt((count) => count + 1);
            }}
          >
            {t('globe.retry')}
          </button>
        </div>
      )}
      {status === 'ready' && streetsFailed && (
        <div className="streets-notice" role="alert">
          <p>{t('streets.error')}</p>
          <button
            type="button"
            onClick={() => {
              setStreetsFailed(false);
              void globeRef.current?.loadStreets();
            }}
          >
            {t('globe.retry')}
          </button>
        </div>
      )}
      <Credits scene={scene} />
    </div>
  );
}
