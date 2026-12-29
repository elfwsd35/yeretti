import { Group, PerspectiveCamera, Raycaster, Sphere, Vector2, Vector3 } from 'three';
import { clamp, degToRad, radToDeg, smootherStep, vectorToGeo, type GeoPoint } from './math';

/** Distances are measured from the ground, in globe radii. */
export const FARTHEST = 2.75;
/** As close as the globe alone looks good. Closer needs the street map. */
const NEAREST_WITHOUT_STREETS = 0.12;
const CLOSEST_ZOOM = 16.5;
const MAX_LATITUDE = 85;

/** Seen from above at first, tilted once the streets open up. Degrees and map zoom levels. */
const TILT = { angle: 37, fromZoom: 8, toZoom: 14 };

/** The reference was drawn at this size. Everything else is scaled from it. */
const REFERENCE = { width: 1280, height: 720, fov: 35, globeRadius: 316 };
const REFERENCE_FOCAL = REFERENCE.height / 2 / Math.tan(degToRad(REFERENCE.fov / 2));

/** MapLibre: the whole world is this many pixels wide at zoom 0. */
const MAP_WORLD_SIZE = 512;

const UNIT_SPHERE = new Sphere(new Vector3(), 1);

/**
 * The single source of truth for where we look: a place (lon, lat) and a distance.
 * It drives the Three.js camera and also translates itself for the street map.
 */
export class GlobeCamera {
  readonly camera = new PerspectiveCamera(REFERENCE.fov, 1, 0.01, 10);
  /** Tilts by latitude. */
  readonly tilt = new Group();
  /** Spins by longitude. Everything on the ground goes in here. */
  readonly spin = new Group();

  lon = -22;
  lat = 24;
  distance = FARTHEST;
  streetsAvailable = false;

  /** Size of the picture compared to the reference. */
  scale = 1;
  /** How far the globe is moved right and down from the screen center, in pixels. */
  readonly offset = { x: 0, y: 0 };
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

  /**
   * The map zoom that shows the ground at the same size as this camera.
   * A map gets larger towards the poles, the cosine takes that into account.
   */
  distanceToZoom(distance: number, lat = this.lat): number {
    const pixelsPerRadian = this.focalLength / distance;
    const worldSize = 2 * Math.PI * Math.cos(degToRad(lat)) * pixelsPerRadian;
    return Math.log2(worldSize / MAP_WORLD_SIZE);
  }

  zoomToDistance(zoom: number, lat = this.lat): number {
    const worldSize = MAP_WORLD_SIZE * 2 ** zoom;
    return (2 * Math.PI * Math.cos(degToRad(lat)) * this.focalLength) / worldSize;
  }

  get zoom(): number {
    return this.distanceToZoom(this.distance);
  }

  /** Degrees between looking straight down and where the camera looks. */
  get pitch(): number {
    return TILT.angle * smootherStep(TILT.fromZoom, TILT.toZoom, this.zoom);
  }

  /** The end of the way down, once the streets are there. */
  get closest(): number {
    return this.zoomToDistance(CLOSEST_ZOOM);
  }

  /** As far down as we can go right now. */
  get nearest(): number {
    return this.streetsAvailable ? this.closest : NEAREST_WITHOUT_STREETS;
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
    this.distance = clamp(this.distance, this.nearest, FARTHEST);

    this.spin.rotation.y = -degToRad(this.lon + 90);
    this.tilt.rotation.x = degToRad(this.lat);
    this.tilt.updateMatrixWorld(true);

    // From afar the globe leaves room for the title. Up close it moves to the center.
    const { width, height, camera, offset } = this;
    const away = smootherStep(0.5, 2, this.distance);
    offset.x = this.isPortrait ? 0 : (225 / REFERENCE.width) * width * away;
    offset.y = (this.isPortrait ? -0.09 : 14 / REFERENCE.height) * height * away;

    // The place we look at is always at (0, 0, 1). The camera circles around it.
    const pitch = degToRad(this.pitch);
    camera.position.set(
      0,
      -this.distance * Math.sin(pitch),
      1 + this.distance * Math.cos(pitch),
    );
    camera.rotation.set(pitch, 0, 0);
    camera.near = Math.min(0.01, this.distance * 0.3);
    camera.setViewOffset(width, height, -offset.x, -offset.y, width, height);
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

  /** The globe on screen: center x, center y and radius in CSS pixels. Only valid from afar. */
  getDisc(target: Vector3): Vector3 {
    const radius = this.focalLength * Math.tan(Math.asin(1 / (1 + this.distance)));
    return target.set(this.width / 2 + this.offset.x, this.height / 2 + this.offset.y, radius);
  }
}
