import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createGlobe, type Globe } from './createGlobe';
import type { GlobeCamera } from './GlobeCamera';
import { smootherStep } from './math';

type Status = 'loading' | 'ready' | 'error';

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

  useEffect(() => {
    const parent = container.current;
    if (!parent) return;

    // A canvas can only be used by one renderer, so every attempt gets a new one.
    const canvas = document.createElement('canvas');
    canvas.className = 'globe-canvas';
    parent.append(canvas);

    const abort = new AbortController();
    let globe: Globe | undefined;

    createGlobe(canvas, { signal: abort.signal, onViewChange: fadeTitle })
      .then((created) => {
        if (abort.signal.aborted) {
          created.dispose();
          return;
        }
        globe = created;
        setStatus('ready');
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
      canvas.remove();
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
    </div>
  );
}
