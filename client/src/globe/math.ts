import { MathUtils, Vector3 } from 'three';

export const { clamp, lerp, degToRad, radToDeg } = MathUtils;

/** The easing used everywhere in the visual reference: 0 before `from`, 1 after `to`. */
export function smootherStep(from: number, to: number, value: number): number {
  return MathUtils.smootherstep(value, from, to);
}

/** Longitude and latitude to a point on a sphere, matching the texture layout of SphereGeometry. */
export function geoToVector(lon: number, lat: number, radius = 1): Vector3 {
  const u = degToRad(lon + 180);
  const fromPole = degToRad(90 - lat);
  return new Vector3(
    -Math.cos(u) * Math.sin(fromPole) * radius,
    Math.cos(fromPole) * radius,
    Math.sin(u) * Math.sin(fromPole) * radius,
  );
}

export interface GeoPoint {
  lon: number;
  lat: number;
}

export function vectorToGeo({ x, y, z }: Vector3): GeoPoint {
  return {
    lon: wrapLongitude(radToDeg(Math.atan2(z, -x)) - 180),
    lat: radToDeg(Math.asin(clamp(y, -1, 1))),
  };
}

export function wrapLongitude(lon: number): number {
  return MathUtils.euclideanModulo(lon + 180, 360) - 180;
}
