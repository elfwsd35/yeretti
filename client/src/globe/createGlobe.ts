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
import { createAtmosphere } from './atmosphere';
import { createCityLights } from './cityLights';
import { createEarth } from './earth';
import { GlobeCamera } from './GlobeCamera';
import { GlobeControls } from './GlobeControls';
import { pickQuality } from './quality';
import { createStars } from './stars';

// Written as raw numbers because Three.js would convert a CSS color string.
const SPACE_COLOR = new Color(4 / 255, 6 / 255, 11 / 255);

export interface Globe {
  view: GlobeCamera;
  moveTo: GlobeControls['moveTo'];
  dispose: () => void;
}

interface GlobeOptions {
  signal: AbortSignal;
  onViewChange: (view: GlobeCamera) => void;
}

/** Loads the data, builds the scene and keeps it on screen until `dispose` is called. */
export async function createGlobe(
  canvas: HTMLCanvasElement,
  { signal, onViewChange }: GlobeOptions,
): Promise<Globe> {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  // Colors are the exact values of the reference, so Three.js must not convert them.
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setClearColor(SPACE_COLOR);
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

  const view = new GlobeCamera();
  const scene = new Scene();
  view.spin.add(createEarth(coast), createCityLights(cities, pixelScale, quality.keepEveryLight));
  scene.add(createStars(resolution, pixelRatio, disc), view.tilt, createAtmosphere());

  // Frames are only drawn while something moves, so an idle page does not drain the battery.
  let frame = 0;
  let previousTime = 0;
  const requestFrame = () => {
    if (!frame && !document.hidden) frame = requestAnimationFrame(render);
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const controls = new GlobeControls(canvas, view, requestFrame, reducedMotion);

  function render(time: number): void {
    frame = 0;
    // After a pause the gap is long. Pretend it was one normal frame to avoid a jump.
    const elapsed = (time - previousTime) / 1000;
    const seconds = elapsed > 0.25 ? 1 / 60 : elapsed;
    previousTime = time;

    const moving = controls.update(seconds);
    view.getDisc(disc.value);
    renderer.render(scene, view.camera);
    onViewChange(view);
    if (moving) requestFrame();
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
    // Resizing clears the canvas, so draw in the same frame to avoid a black flash.
    cancelAnimationFrame(frame);
    render(performance.now());
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  document.addEventListener('visibilitychange', requestFrame, { signal });
  canvas.addEventListener('webglcontextrestored', requestFrame, { signal });
  resize();

  return {
    view,
    moveTo: controls.moveTo.bind(controls),
    dispose: () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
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
