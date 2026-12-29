import { Map as MapLibreMap, setWorkerUrl, type JumpToOptions } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { GlobeCamera } from '../globe/GlobeCamera';
import { nightStyle } from './nightStyle';

setWorkerUrl(workerUrl);

/**
 * The first drawing of every layer costs time, because the graphics card has to prepare
 * it: once for the flat city view and once for the curved view from further away.
 * Drawing a dense place out of sight right after loading keeps the first descent smooth.
 */
const WARM_UP: JumpToOptions[] = [
  { center: [28.98, 41.04], zoom: 15, pitch: 37 },
  { center: [28.98, 41.04], zoom: 11.5, pitch: 20 },
  { center: [28.98, 41.04], zoom: 5.5, pitch: 0 },
];

export interface MapPosition {
  lon: number;
  lat: number;
  zoom: number;
  pitch: number;
  /** How far the center is moved right and down, in pixels. */
  offset: { x: number; y: number };
}

export interface StreetMap {
  /** True once there is something to show at the current position. */
  isReady: () => boolean;
  moveTo: (position: MapPosition) => void;
  resize: (view: GlobeCamera) => void;
  dispose: () => void;
}

interface StreetMapOptions {
  pixelRatio: number;
  onError: (error: unknown) => void;
  /** Called when tiles arrive while nothing else is moving. */
  onProgress: () => void;
}

/**
 * The street map never listens to the mouse. The globe camera leads and this map
 * follows it, so the two can never disagree about where we are.
 */
export function createStreetMap(
  container: HTMLElement,
  { pixelRatio, onError, onProgress }: StreetMapOptions,
): StreetMap {
  const map = new MapLibreMap({
    container,
    style: nightStyle,
    interactive: false,
    attributionControl: false, // The site shows its own credits.
    trackResize: false,
    pixelRatio,
    fadeDuration: 0,
    maxPitch: 60,
  });

  if (import.meta.env.DEV) Object.assign(window, { streetMap: map });

  const warmUps = WARM_UP.values();
  const warmUpNext = () => {
    const next = warmUps.next();
    if (next.value) map.once('idle', warmUpNext).jumpTo(next.value);
  };
  warmUpNext();

  let hasTiles = false;
  map.on('sourcedata', (event) => {
    if (event.tile) hasTiles = true;
    onProgress();
  });
  map.on('error', ({ error }) => {
    // One missing tile is no problem. Without any tile there is no map.
    if (!hasTiles) onError(error);
  });

  return {
    isReady: () => hasTiles && map.areTilesLoaded(),
    moveTo: ({ lon, lat, zoom, pitch, offset }) => {
      map.off('idle', warmUpNext); // The visitor is on the way, stop preparing.
      map.jumpTo({
        center: [lon, lat],
        zoom,
        pitch,
        // Padding on one side moves the center by half of it to the other side.
        padding: {
          left: Math.max(0, 2 * offset.x),
          right: Math.max(0, -2 * offset.x),
          top: Math.max(0, 2 * offset.y),
          bottom: Math.max(0, -2 * offset.y),
        },
      });
      // Draw now instead of in the next frame, or the map would trail behind the globe.
      if (map.isStyleLoaded()) map.redraw();
    },
    resize: (view) => {
      map.resize();
      map.setVerticalFieldOfView(view.camera.fov);
    },
    dispose: () => map.remove(),
  };
}
