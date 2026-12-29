import type { GlobeCamera } from './GlobeCamera';
import { lerp, smootherStep, wrapLongitude, type GeoPoint } from './math';

/** The descent from space to a city takes this long in the reference. */
export const DESCENT_SECONDS = 4;

/** A camera move from the current view to a place, seen from `distance`. */
export class Flight {
  private progress = 0;
  private readonly from: GeoPoint & { distance: number };

  constructor(
    view: GlobeCamera,
    readonly target: GeoPoint,
    readonly distance: number,
    private readonly seconds = DESCENT_SECONDS,
  ) {
    this.from = { lon: view.lon, lat: view.lat, distance: view.distance };
  }

  /** Moves the camera and returns true while there is still some way to go. */
  update(view: GlobeCamera, seconds: number): boolean {
    this.progress = Math.min(1, this.progress + seconds / this.seconds);
    const { from, target, progress } = this;

    // Halving the distance should always take the same time, hence the logarithm.
    const depth = smootherStep(0, 1, progress);
    view.distance = Math.exp(lerp(Math.log(from.distance), Math.log(this.distance), depth));

    // The remaining way shrinks together with the distance. Otherwise the ground
    // would race by sideways once the camera is low.
    const closeness = Math.min(1, view.distance / from.distance);
    const remaining = (1 - smootherStep(0, 0.7, progress)) * closeness;
    view.lon = target.lon - wrapLongitude(target.lon - from.lon) * remaining;
    view.lat = lerp(target.lat, from.lat, remaining);
    return progress < 1;
  }
}
