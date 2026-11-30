// Shared shader materials: layered ground fog (two texture taps per pixel — cheap even on software GL).
import { Color, ShaderMaterial, type Texture } from 'three';

export const FOG_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const FOG_FRAG = /* glsl */ `
  uniform sampler2D uNoise;
  uniform float uTime, uDensity, uSpeed, uScale;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vec2 p = (vWorld.xz + vWorld.xy * 0.35) * uScale;
    float a = texture2D(uNoise, p * 0.05 + vec2(uTime * 0.006 * uSpeed, uTime * 0.002)).r;
    float b = texture2D(uNoise, p * 0.11 - vec2(uTime * 0.01 * uSpeed, -uTime * 0.004)).g;
    float n = smoothstep(0.25, 0.85, a * 0.65 + b * 0.55);
    float edge = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x)) * smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
    gl_FragColor = vec4(uColor, n * edge * uDensity);
  }
`;

export function fogMaterial(noise: Texture, density: number, speed: number, color: string, scale = 1): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: FOG_VERT,
    fragmentShader: FOG_FRAG,
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uNoise: { value: noise },
      uTime: { value: 0 },
      uDensity: { value: density },
      uSpeed: { value: speed },
      uScale: { value: scale },
      uColor: { value: new Color(color) },
    },
  });
}
