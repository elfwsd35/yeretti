import {
  Color,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  Points,
  RedFormat,
  Scene,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
  type Texture,
} from 'three';
import type { StreetMap } from '../map/createStreetMap';
import { createAtmosphere } from './atmosphere';
import { createCityLights } from './cityLights';
import { createEarth } from './earth';
import { GlobeCamera } from './GlobeCamera';
import { GlobeControls } from './GlobeControls';
import { Handover } from './Handover';
import { smootherStep } from './math';
import { pickQuality } from './quality';
import { createStars } from './stars';

// Written as raw numbers because Three.js would convert a CSS color string.
const SPACE_COLOR = new Color(4 / 255, 6 / 255, 11 / 255);

/** City lights stay on top of the map until its own streets are bright enough. */
const LIGHTS_FADE = { fromZoom: 7, toZoom: 10.5 };

export interface Globe {
  view: GlobeCamera;
  handover: Handover;
  moveTo: GlobeControls['moveTo'];
  flyTo: GlobeControls['flyTo'];
  loadStreets: () => Promise<void>;
  dispose: () => void;
}

interface GlobeOptions {
  canvas: HTMLCanvasElement;
  /** Holds the street map. Has to lie behind the canvas. */
  mapContainer: HTMLElement;
  signal: AbortSignal;
  onViewChange: (view: GlobeCamera, scene: 'globe' | 'map') => void;
  onStreetsError: () => void;
}

/** Loads the data, builds the scene and keeps it on screen until `dispose` is called. */
export async function createGlobe({
  canvas,
  mapContainer,
  signal,
  onViewChange,
  onStreetsError,
}: GlobeOptions): Promise<Globe> {
  // `alpha` makes the canvas see-through, so the street map can appear behind it.
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  // Colors are the exact values of the reference, so Three.js must not convert them.
  renderer.outputColorSpace = LinearSRGBColorSpace;
  const quality = pickQuality(renderer.capabilities.maxTextureSize);

  let cities: number[];
  let coast: Texture;
  try {
    [cities, coast] = await Promise.all([
      loadCities(signal),
      new TextureLoader().loadAsync(quality.coastTexture),
    ]);
    signal.throwIfAborted();
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  coast.format = RedFormat; // One channel is enough and takes a quarter of the memory.
  coast.minFilter = LinearMipmapLinearFilter;
  coast.anisotropy = 8;

  const pixelRatio = { value: 1 };
  const pixelScale = { value: 1 };
  const resolution = { value: new Vector2(1, 1) };
  const disc = { value: new Vector3() };
  const earthOpacity = { value: 1 };
  const lightIntensity = { value: 1 };

  const view = new GlobeCamera();
  const scene = new Scene();
  const stars = createStars(resolution, pixelRatio, disc);
  const atmosphere = createAtmosphere();
  const earth = createEarth(coast, earthOpacity);
  const lights = createCityLights(cities, pixelScale, lightIntensity, quality.keepEveryLight);
  view.spin.add(earth, lights);
  scene.add(stars, atmosphere, view.tilt);
  // The atmosphere comes last: the globe then hides the part behind it, even while
  // the globe itself is fading out.
  [stars, earth, lights, atmosphere].forEach((object, order) => (object.renderOrder = order));

  // Frames are only drawn while something moves, so an idle page does not drain the battery.
  let frame = 0;
  let previousTime = 0;
  const requestFrame = () => {
    if (!frame && !document.hidden) frame = requestAnimationFrame(render);
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const controls = new GlobeControls(canvas, view, requestFrame, reducedMotion);
  const handover = new Handover(view);
  let streets: StreetMap | null = null;

  function render(time: number): void {
    frame = 0;
    // After a pause or a slow frame, continue where we were instead of jumping ahead.
    const seconds = Math.min((time - previousTime) / 1000, 1 / 20);
    previousTime = time;

    const moving = controls.update(seconds, handover.isWaiting);
    const blending = handover.update(seconds, streets, controls.destination);

    earthOpacity.value = 1 - handover.blend;
    lightIntensity.value =
      1 - handover.blend * smootherStep(LIGHTS_FADE.fromZoom, LIGHTS_FADE.toZoom, view.zoom);
    stars.visible = atmosphere.visible = handover.blend < 1;
    lights.visible = lightIntensity.value > 0;
    earth.visible = lights.visible;
    mapContainer.style.visibility = handover.blend > 0 ? 'visible' : 'hidden';

    renderer.setClearColor(SPACE_COLOR, earthOpacity.value);
    view.getDisc(disc.value);
    renderer.render(scene, view.camera);
    onViewChange(view, handover.blend > 0.5 ? 'map' : 'globe');
    if (moving || blending) requestFrame();
  }

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    pixelRatio.value = Math.min(window.devicePixelRatio, quality.maxPixelRatio);
    renderer.setPixelRatio(pixelRatio.value);
    renderer.setSize(width, height, false);
    resolution.value.set(width, height);
    view.resize(width, height);
    pixelScale.value = view.scale * pixelRatio.value;
    streets?.resize(view);
    // Resizing clears the canvas, so draw in the same frame to avoid a black flash.
    cancelAnimationFrame(frame);
    render(performance.now());
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  document.addEventListener('visibilitychange', requestFrame, { signal });
  canvas.addEventListener('webglcontextrestored', requestFrame, { signal });
  resize();

  /** Loaded after the globe is on screen, because the first view does not need it. */
  async function loadStreets(): Promise<void> {
    removeStreets();
    try {
      const { createStreetMap } = await import('../map/createStreetMap');
      if (signal.aborted) return;
      streets = createStreetMap(mapContainer, {
        pixelRatio: pixelRatio.value,
        onProgress: requestFrame,
        onError: failStreets,
      });
      streets.resize(view);
      requestFrame();
    } catch (error) {
      if (!signal.aborted) failStreets(error);
    }
  }

  function failStreets(error: unknown): void {
    console.error('The street map could not load.', error);
    // MapLibre is still working when it reports an error. Remove it afterwards.
    setTimeout(removeStreets);
    onStreetsError();
  }

  function removeStreets(): void {
    streets?.dispose();
    streets = null;
    handover.reset();
    requestFrame();
  }

  return {
    view,
    handover,
    moveTo: controls.moveTo.bind(controls),
    flyTo: controls.flyTo.bind(controls),
    loadStreets,
    dispose: () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      streets?.dispose();
      coast.dispose();
      scene.traverse((object) => {
        if (!(object instanceof Mesh || object instanceof Points)) return;
        object.geometry.dispose();
        (object.material as Material).dispose();
      });
      renderer.dispose();
    },
  };
}

async function loadCities(signal: AbortSignal): Promise<number[]> {
  const response = await fetch('/data/cities.json', { signal });
  if (!response.ok) throw new Error(`cities.json answered with ${response.status}`);
  return response.json();
}
