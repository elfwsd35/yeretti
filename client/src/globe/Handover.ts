import type { MapPosition, StreetMap } from '../map/createStreetMap';
import type { GlobeCamera } from './GlobeCamera';
import { smootherStep, type GeoPoint } from './math';

const BLEND_SECONDS = 1.2; // From the reference.

/** Distances in globe radii. Leaving later than entering prevents flicker at the border. */
const PREPARE_AT = 0.8;
const ENTER_AT = 0.26;
const LEAVE_AT = 0.32;

/**
 * Switches between the globe and the street map.
 * 1. On the way down the map loads out of sight.
 * 2. Once it has something to show, both pictures blend for 1.2 seconds.
 * 3. Both follow the same camera all the time, so nothing jumps.
 */
export class Handover {
  private progress = 0;
  private waiting = false;

  constructor(private readonly view: GlobeCamera) {}

  /** 0 shows only the globe, 1 only the map. */
  get blend(): number {
    return smootherStep(0, 1, this.progress);
  }

  /** True when we are low enough for the map but it has not loaded yet. */
  get isWaiting(): boolean {
    return this.waiting;
  }

  reset(): void {
    this.progress = 0;
    this.waiting = false;
    this.view.streetsAvailable = false;
  }

  /** Returns true while blending. */
  update(seconds: number, map: StreetMap | null, destination: GeoPoint | null): boolean {
    const { view } = this;
    if (!map) return false;

    const isShown = this.progress > 0;
    if (!isShown && destination && view.distance > ENTER_AT) {
      // Load the place where the flight will arrive, not the ground passing by.
      map.moveTo(this.arrival(destination));
    } else if (isShown || view.distance < PREPARE_AT) {
      map.moveTo(this.position());
    }

    if (view.distance > LEAVE_AT) view.streetsAvailable = false;
    else if (view.distance < ENTER_AT && map.isReady()) view.streetsAvailable = true;
    this.waiting = view.distance < ENTER_AT && !view.streetsAvailable;

    const direction = view.streetsAvailable ? 1 : -1;
    const next = this.progress + (direction * seconds) / BLEND_SECONDS;
    const clamped = Math.min(1, Math.max(0, next));
    const blending = clamped !== this.progress;
    this.progress = clamped;
    return blending;
  }

  private position(): MapPosition {
    const { lon, lat, zoom, pitch, offset } = this.view;
    return { lon, lat, zoom, pitch, offset };
  }

  private arrival({ lon, lat }: GeoPoint): MapPosition {
    const zoom = this.view.distanceToZoom(ENTER_AT, lat);
    return { lon, lat, zoom, pitch: 0, offset: { x: 0, y: 0 } };
  }
}
