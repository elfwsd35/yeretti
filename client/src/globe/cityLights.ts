import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three';
import { geoToVector } from './math';

/** Sits just above the ground so the lights are not swallowed by the sphere. */
const LIGHT_RADIUS = 1.0012;

/**
 * One glowing dot per entry of cities.json: [longitude, latitude, brightness, ...].
 * Everything is a single draw call, which is why 175,000 lights stay fast.
 * `keepEvery` skips lights on weaker devices.
 */
export function createCityLights(
  cities: number[],
  pixelScale: { value: number },
  intensity: { value: number },
  keepEvery = 1,
): Points<BufferGeometry, ShaderMaterial> {
  const stride = 3 * keepEvery;
  const count = Math.floor(cities.length / stride);
  const positions = new Float32Array(count * 3);
  const brightness = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const [lon, lat, light] = cities.slice(i * stride, i * stride + 3);
    geoToVector(lon, lat, LIGHT_RADIUS).toArray(positions, i * 3);
    brightness[i] = light;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('brightness', new BufferAttribute(brightness, 1));

  const material = new ShaderMaterial({
    uniforms: { pixelScale, intensity },
    premultipliedAlpha: true,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending, // Overlapping lights add up, like a real city glow.
    vertexShader: /* glsl */ `
      uniform float pixelScale;
      attribute float brightness;
      varying float vLight;

      void main() {
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewPosition;

        float closeness = clamp(1.7 / -viewPosition.z, 0.6, 4.0);
        gl_PointSize = (1.3 + brightness * 2.4) * closeness * pixelScale;
        vLight = brightness * clamp(0.42 + 0.2 * closeness, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float intensity;
      varying float vLight;

      const vec3 WARM = vec3(1.0, 0.74, 0.42); // rgb(255, 189, 107)

      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float glow = exp(-r * r * 3.0) * vLight * intensity * step(r, 1.0);
        // Alpha 0 means "only add light", also on top of the street map behind the canvas.
        gl_FragColor = vec4(WARM * glow, 0.0);
      }
    `,
  });

  const lights = new Points(geometry, material);
  lights.frustumCulled = false;
  return lights;
}
