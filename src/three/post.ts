// Post-processing chain shared by the opaque scenes (backdrop, graveyard stage):
// render → UnrealBloom at reduced resolution → tone map + sRGB (OutputPass) → grade (vignette, film grain, séance dim).
import { UnsignedByteType, Vector2, type Camera, type Scene, type WebGLRenderer } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrain: { value: 0.045 },
    uVignette: { value: 0.55 },
    uDim: { value: 0 },
    uAspect: { value: 1.6 },
    uRes: { value: new Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uGrain, uVignette, uDim, uAspect;
    uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      // split tone: violet shadows (moonlight), warm highlights (candlelight)
      c.rgb = mix(c.rgb, c.rgb * vec3(0.9, 0.88, 1.12), (1.0 - l) * 0.3);
      c.rgb = mix(c.rgb, c.rgb * vec3(1.06, 1.0, 0.9), smoothstep(0.55, 1.0, l) * 0.35);
      vec2 d = vUv - 0.5;
      d.x *= uAspect;
      float v = (1.0 - smoothstep(0.2, 1.05, length(d)));
      c.rgb *= mix(1.0 - uVignette, 1.0, v);
      c.rgb *= 1.0 - uDim;
      float g = hash(floor(vUv * uRes) + fract(uTime * 7.0) * 113.0) - 0.5;
      c.rgb += g * uGrain * (0.6 + 0.4 * (1.0 - l));
      gl_FragColor = c;
    }
  `,
};

export interface Post {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  grade: ShaderPass;
  setSize(w: number, h: number): void;
  setBloomScale(k: number): void;
  setPixelRatio(r: number): void;
  render(timeSeconds: number): void;
  dispose(): void;
}

export function makePost(renderer: WebGLRenderer, scene: Scene, camera: Camera, opts: { bloomScale?: number; strength?: number; radius?: number; threshold?: number; grain?: number; vignette?: number } = {}): Post {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  let bloomScale = opts.bloomScale ?? 0.5;
  const bloom = new UnrealBloomPass(new Vector2(256, 256), opts.strength ?? 0.9, opts.radius ?? 0.6, opts.threshold ?? 0.72);
  // 8-bit mip chain: half-float targets are not linearly filterable everywhere (software GL showed blocky
  // nearest-sampled glows), and 8-bit is cheaper on weak GPUs. HDR above 1.0 is clamped only inside the glow.
  for (const rt of [bloom.renderTargetBright, ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical]) rt.texture.type = UnsignedByteType;
  // Reduced-resolution bloom: the pass sizes its mip chain from the size it is given.
  const bloomSetSize = bloom.setSize.bind(bloom);
  let last = { w: 1, h: 1 };
  bloom.setSize = (w: number, h: number) => {
    last = { w, h };
    bloomSetSize(Math.max(2, Math.round(w * bloomScale)), Math.max(2, Math.round(h * bloomScale)));
  };
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.uGrain.value = opts.grain ?? 0.045;
  grade.uniforms.uVignette.value = opts.vignette ?? 0.55;
  composer.addPass(grade);
  let pr = renderer.getPixelRatio();
  return {
    composer,
    bloom,
    grade,
    setSize(w, h) {
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      grade.uniforms.uAspect.value = w / Math.max(1, h);
      (grade.uniforms.uRes.value as Vector2).set(w * pr, h * pr);
    },
    setBloomScale(k) {
      bloomScale = k;
      bloom.setSize(last.w, last.h);
    },
    setPixelRatio(r) {
      pr = r;
      renderer.setPixelRatio(r);
    },
    render(t) {
      grade.uniforms.uTime.value = t;
      composer.render();
    },
    dispose() {
      bloom.dispose();
      composer.dispose();
    },
  };
}
