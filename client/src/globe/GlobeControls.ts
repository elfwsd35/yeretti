import { FARTHEST, NEAREST, type GlobeCamera } from './GlobeCamera';
import { clamp, wrapLongitude, type GeoPoint } from './math';

const IDLE_SPIN = 2; // Degrees per second, until the visitor touches the globe.
const INERTIA = 4.5; // Higher stops sooner.
const ZOOM_SPEED = 7; // Higher reaches the target sooner.
const KEY_STEP = 90; // Pixels one arrow key press is worth.
const KEY_ZOOM = 1.35;
const MAX_CORRECTION = 4; // Degrees per frame, keeps zooming near the horizon calm.

interface Pointer {
  x: number;
  y: number;
}

/** Turns drag, wheel, pinch and keyboard input into movement of the GlobeCamera. */
export class GlobeControls {
  private readonly pointers = new Map<number, Pointer>();
  private readonly listeners = new AbortController();
  private velocity = { lon: 0, lat: 0 };
  private targetDistance: number;
  private pinchGap = 0;
  private lastMove = 0;
  private spinning: boolean;
  /** While zooming in, this place stays under the cursor. */
  private anchor: { screen: Pointer; geo: GeoPoint } | null = null;

  constructor(
    private readonly element: HTMLElement,
    private readonly view: GlobeCamera,
    private readonly requestFrame: () => void,
    private readonly reducedMotion: boolean,
  ) {
    this.targetDistance = view.distance;
    this.spinning = !reducedMotion;

    const { signal } = this.listeners;
    element.addEventListener('pointerdown', this.onPointerDown, { signal });
    element.addEventListener('pointermove', this.onPointerMove, { signal });
    element.addEventListener('pointerup', this.onPointerEnd, { signal });
    element.addEventListener('pointercancel', this.onPointerEnd, { signal });
    element.addEventListener('wheel', this.onWheel, { signal, passive: false });
    element.addEventListener('keydown', this.onKeyDown, { signal });
  }

  dispose(): void {
    this.listeners.abort();
  }

  /** Jumps straight to a place, dropping any movement in progress. */
  moveTo({ lon, lat }: GeoPoint, distance: number): void {
    this.spinning = false;
    this.velocity = { lon: 0, lat: 0 };
    this.anchor = null;
    this.targetDistance = clamp(distance, NEAREST, FARTHEST);
    Object.assign(this.view, { lon, lat, distance: this.targetDistance });
    this.requestFrame();
  }

  /** Advances the movement. Returns true while something is still moving. */
  update(seconds: number): boolean {
    const { view, velocity } = this;
    if (this.spinning) view.lon += IDLE_SPIN * seconds;

    if (this.pointers.size === 0) {
      view.lon += velocity.lon * seconds;
      view.lat += velocity.lat * seconds;
      const slowdown = Math.exp(-INERTIA * seconds);
      velocity.lon *= slowdown;
      velocity.lat *= slowdown;
    }

    const zooming = this.updateZoom(seconds);
    view.lon = wrapLongitude(view.lon);
    view.update();

    const speed = Math.hypot(velocity.lon, velocity.lat) / view.degreesPerPixel;
    if (speed < 3) this.velocity = { lon: 0, lat: 0 };
    return this.spinning || zooming || speed >= 3;
  }

  private updateZoom(seconds: number): boolean {
    const { view, targetDistance } = this;
    const remaining = Math.log(targetDistance / view.distance);
    if (Math.abs(remaining) < 0.001) {
      view.distance = targetDistance;
      this.anchor = null;
      return false;
    }

    const step = this.reducedMotion ? 1 : 1 - Math.exp(-ZOOM_SPEED * seconds);
    view.distance *= Math.exp(remaining * step);
    view.update();
    this.keepAnchorInPlace();
    return true;
  }

  private keepAnchorInPlace(): void {
    if (!this.anchor) return;
    const { screen, geo } = this.anchor;
    const now = this.view.screenToGeo(screen.x, screen.y);
    if (!now) return;
    const limit = (value: number) => clamp(value, -MAX_CORRECTION, MAX_CORRECTION);
    this.view.lon += limit(wrapLongitude(geo.lon - now.lon));
    this.view.lat += limit(geo.lat - now.lat);
  }

  private zoomBy(factor: number, screen: Pointer | null): void {
    this.spinning = false;
    this.velocity = { lon: 0, lat: 0 };
    this.targetDistance = clamp(this.targetDistance * factor, NEAREST, FARTHEST);

    const zoomingIn = this.targetDistance < this.view.distance;
    const geo = screen && zoomingIn ? this.view.screenToGeo(screen.x, screen.y) : null;
    this.anchor = screen && geo ? { screen, geo } : null;
    this.requestFrame();
  }

  private rotateByPixels(dx: number, dy: number): GeoPoint {
    const { view } = this;
    const perPixel = view.degreesPerPixel;
    // Meridians get closer near the poles, so the same drag has to turn the globe further.
    const lon = (-dx * perPixel) / Math.max(0.3, Math.cos((view.lat * Math.PI) / 180));
    const lat = dy * perPixel;
    view.lon += lon;
    view.lat += lat;
    this.requestFrame();
    return { lon, lat };
  }

  private toLocal(event: MouseEvent): Pointer {
    const box = this.element.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  private readonly onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || this.pointers.size === 2) return;
    this.element.setPointerCapture(event.pointerId);
    this.pointers.set(event.pointerId, this.toLocal(event));
    this.lastMove = event.timeStamp;
    this.spinning = false;
    this.velocity = { lon: 0, lat: 0 };
    this.anchor = null;
    this.targetDistance = this.view.distance;
    this.pinchGap = this.measurePinch().gap;
  };

  private readonly onPointerMove = (event: PointerEvent) => {
    const previous = this.pointers.get(event.pointerId);
    if (!previous) return;

    const current = this.toLocal(event);
    const share = this.pointers.size; // Two fingers each contribute half of the movement.
    const moved = this.rotateByPixels(
      (current.x - previous.x) / share,
      (current.y - previous.y) / share,
    );
    this.pointers.set(event.pointerId, current);

    if (share === 2) {
      const { gap, center } = this.measurePinch();
      if (this.pinchGap > 0 && gap > 0) this.zoomBy(this.pinchGap / gap, center);
      this.pinchGap = gap;
      return;
    }

    const seconds = Math.max(0.008, (event.timeStamp - this.lastMove) / 1000);
    this.lastMove = event.timeStamp;
    if (!this.reducedMotion && seconds < 0.1) {
      this.velocity.lon += (moved.lon / seconds - this.velocity.lon) * 0.4;
      this.velocity.lat += (moved.lat / seconds - this.velocity.lat) * 0.4;
    }
  };

  private readonly onPointerEnd = (event: PointerEvent) => {
    if (!this.pointers.delete(event.pointerId)) return;
    // Holding still before letting go means "stop here", not "throw".
    if (event.timeStamp - this.lastMove > 80) this.velocity = { lon: 0, lat: 0 };
    this.requestFrame();
  };

  private measurePinch(): { gap: number; center: Pointer } {
    const [a, b] = [...this.pointers.values()];
    if (!a || !b) return { gap: 0, center: { x: 0, y: 0 } };
    return {
      gap: Math.hypot(a.x - b.x, a.y - b.y),
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  }

  private readonly onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 33 : event.deltaY;
    const strength = event.ctrlKey ? 0.01 : 0.002; // Trackpad pinches arrive as ctrl + wheel.
    this.zoomBy(Math.exp(clamp(pixels, -150, 150) * strength), this.toLocal(event));
  };

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => this.turnWithKeys(KEY_STEP, 0),
      ArrowRight: () => this.turnWithKeys(-KEY_STEP, 0),
      ArrowUp: () => this.turnWithKeys(0, KEY_STEP),
      ArrowDown: () => this.turnWithKeys(0, -KEY_STEP),
      '+': () => this.zoomBy(1 / KEY_ZOOM, null),
      '=': () => this.zoomBy(1 / KEY_ZOOM, null),
      '-': () => this.zoomBy(KEY_ZOOM, null),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  private turnWithKeys(dx: number, dy: number): void {
    this.spinning = false;
    this.anchor = null;
    if (this.reducedMotion) {
      this.rotateByPixels(dx, dy);
      return;
    }
    // A push that inertia turns into the same distance, but smoothly.
    const perPixel = this.view.degreesPerPixel;
    const stretch = Math.max(0.3, Math.cos((this.view.lat * Math.PI) / 180));
    this.velocity = {
      lon: (-dx * perPixel * INERTIA) / stretch,
      lat: dy * perPixel * INERTIA,
    };
    this.requestFrame();
  }
}
