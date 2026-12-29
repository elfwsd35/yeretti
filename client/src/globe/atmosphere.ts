import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';

/** A slightly larger sphere seen from the inside. It fades out towards its own edge. */
export function createAtmosphere(): Mesh {
  const material = new ShaderMaterial({
    side: BackSide,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vPosition;

      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        vPosition = viewPosition.xyz;
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vPosition;

      const vec3 GLOW = vec3(0.16, 0.32, 0.62);

      void main() {
        float facing = max(0.0, dot(-vNormal, normalize(-vPosition)));
        float strength = pow(clamp(facing / 0.48, 0.0, 1.0), 2.4);
        gl_FragColor = vec4(GLOW, strength * 0.55);
      }
    `,
  });

  return new Mesh(new SphereGeometry(1.14, 96, 64), material);
}
