import { Group, PerspectiveCamera, Raycaster, Sphere, Vector2, Vector3 } from 'three';
import { clamp, degToRad, radToDeg, smootherStep, vectorToGeo, type GeoPoint } from './math';

/** Distances are measured from the ground, in globe radii. */
export const FARTHEST = 2.75;
export const NEAREST = 0.22;
const MAX_LATITUDE = 85;

/** The reference was drawn at this size. Everything else is scaled from it. */
const REFERENCE = { width: 1280, height: 720, fov: 35, globeRadius: 316 };
const REFERENCE_FOCAL = REFERENCE.height / 2 / Math.tan(degToRad(REFERENCE.fov / 2));

const UNIT_SPHERE = new Sphere(new Vector3(), 1);

/**
 * Knows where we look (lon, lat, distance) and turns it into a Three.js camera.
 * The camera itself only moves in and out. The globe is what rotates.
 */
export class GlobeCamera {
  readonly camera = new PerspectiveCamera(REFERENCE.fov, 1, 0.01, 60);
  /** Tilts by latitude. */
  readonly tilt = new Group();
  /** Spins by longitude. Everything on the ground goes in here. */
  readonly spin = new Group();

  lon = -22;
  lat = 24;
  distance = FARTHEST;

  /** Size of the picture compared to the reference. */
  scale = 1;
  private width = 1;
  private height = 1;
  private readonly raycaster = new Raycaster();

  constructor() {
    this.tilt.add(this.spin);
  }

  private get isPortrait(): boolean {
    return this.width < this.height || this.width <= 640;
  }

  private get focalLength(): number {
    return REFERENCE_FOCAL * this.scale;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.scale = this.isPortrait
      ? Math.min(0.43 * width, 0.3 * height) / REFERENCE.globeRadius
      : Math.min(height / REFERENCE.height, width / REFERENCE.width);
    this.camera.aspect = width / height;
    this.camera.fov = radToDeg(2 * Math.atan(height / 2 / this.focalLength));
  }

  update(): void {
    this.lat = clamp(this.lat, -MAX_LATITUDE, MAX_LATITUDE);
    this.distance = clamp(this.distance, NEAREST, FARTHEST);

    this.spin.rotation.y = -degToRad(this.lon + 90);
    this.tilt.rotation.x = degToRad(this.lat);
    this.tilt.updateMatrixWorld(true);

    // From afar the globe leaves room for the title. Up close it moves to the center.
    const { width, height, camera } = this;
    const away = smootherStep(0.5, 2, this.distance);
    const shiftX = this.isPortrait ? 0 : (-225 / REFERENCE.width) * width * away;
    const shiftY = (this.isPortrait ? 0.09 : -14 / REFERENCE.height) * height * away;
    camera.position.z = 1 + this.distance;
    camera.setViewOffset(width, height, shiftX, shiftY, width, height);
    camera.updateMatrixWorld();
  }

  /** Degrees the ground moves under the pointer for one pixel, at the screen center. */
  get degreesPerPixel(): number {
    return radToDeg(this.distance / this.focalLength);
  }

  /** The place under a screen position, or null when it points at the sky. */
  screenToGeo(x: number, y: number): GeoPoint | null {
    const pointer = new Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2);
    this.raycaster.setFromCamera(pointer, this.camera);
    const hit = this.raycaster.ray.intersectSphere(UNIT_SPHERE, new Vector3());
    return hit && vectorToGeo(this.spin.worldToLocal(hit));
  }

  /** The globe on screen: center x, center y and radius in CSS pixels. */
  getDisc(target: Vector3): Vector3 {
    const center = new Vector3().project(this.camera);
    const radius = this.focalLength * Math.tan(Math.asin(1 / (1 + this.distance)));
    return target.set(
      ((center.x + 1) / 2) * this.width,
      ((1 - center.y) / 2) * this.height,
      radius,
    );
  }
}
