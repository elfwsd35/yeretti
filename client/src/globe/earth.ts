import { Mesh, ShaderMaterial, SphereGeometry, type Texture } from 'three';

/**
 * Night side of the planet: almost black land and sea with a faint blue rim.
 * The coast texture stores the distance to the shore, so the edge is computed
 * per screen pixel and stays sharp when the camera is close.
 * `opacity` lets the street map below show through.
 */
export function createEarth(coast: Texture, opacity: { value: number }): Mesh {
  const material = new ShaderMaterial({
    uniforms: { coast: { value: coast }, opacity },
    transparent: true,
    depthWrite: true, // Still hides the lights on the far side while fading out.
    premultipliedAlpha: true,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vPosition;

      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        vPosition = viewPosition.xyz;
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D coast;
      uniform float opacity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vPosition;

      const vec3 SEA = vec3(4.0, 7.0, 14.0) / 255.0;    // #04070e
      const vec3 LAND = vec3(12.0, 17.0, 27.0) / 255.0; // #0c111b
      const vec3 RIM = vec3(0.05, 0.12, 0.25);

      void main() {
        float shore = texture2D(coast, vUv).r - 0.5;
        float edge = max(fwidth(shore) * 0.7, 0.002);
        vec3 color = mix(SEA, LAND, smoothstep(-edge, edge, shore));

        float rim = 1.0 - max(0.0, dot(normalize(vNormal), normalize(-vPosition)));
        gl_FragColor = vec4(color + RIM * pow(rim, 3.0), 1.0) * opacity;
      }
    `,
  });

  return new Mesh(new SphereGeometry(1, 192, 96), material);
}
