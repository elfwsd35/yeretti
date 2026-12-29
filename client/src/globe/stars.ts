import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3 } from 'three';

const STAR_COUNT = 420;

/**
 * A fixed backdrop: the stars live in screen space and do not turn with the globe.
 * `globeDisc` is the globe on screen (x, y, radius in CSS pixels). No star is drawn
 * inside it or inside the atmosphere around it.
 */
export function createStars(
  resolution: { value: { x: number; y: number } },
  devicePixelRatio: { value: number },
  globeDisc: { value: Vector3 },
): Points {
  const positions = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < positions.length; i++) positions[i] = Math.random();

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3)); // x, y, brightness

  const material = new ShaderMaterial({
    uniforms: { resolution, devicePixelRatio, globeDisc },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform vec2 resolution;
      uniform float devicePixelRatio;
      uniform vec3 globeDisc;
      varying float vAlpha;
      varying float vRadius;

      void main() {
        vec2 pixel = position.xy * resolution;
        bool hidden = distance(pixel, globeDisc.xy) < globeDisc.z * 1.13;

        vAlpha = 0.1 + position.z * 0.5;
        vRadius = (0.4 + position.z * 0.8) * devicePixelRatio;
        gl_PointSize = vRadius * 2.0 + 2.0;

        vec2 clip = vec2(position.x, 1.0 - position.y) * 2.0 - 1.0;
        gl_Position = hidden ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(clip, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vRadius;

      void main() {
        float r = length(gl_PointCoord - 0.5) * (vRadius * 2.0 + 2.0);
        float disc = clamp(vRadius - r + 0.5, 0.0, 1.0);
        gl_FragColor = vec4(vec3(215.0, 228.0, 255.0) / 255.0, vAlpha * disc);
      }
    `,
  });

  const stars = new Points(geometry, material);
  stars.frustumCulled = false;
  stars.renderOrder = -1;
  return stars;
}
