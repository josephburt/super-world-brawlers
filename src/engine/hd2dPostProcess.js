// HD-2D WebGL post-processing.
// 'half' mode: scene -> half-res tilt-shift blur + quarter-res-and-below bloom -> one full-res composite
//              (DoF mix, bloom, ACES, sRGB, golden-hour grade, vignette).
// 'skip' mode: the scene renders straight to the canvas and no offscreen targets are kept.

import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const MAX_BLUR_PX = 5.2;

// Each level is 4x smaller than the one above. Weights are the summed UnrealBloom mip factors
// (radius 0.38) that each level stands in for, so theme bloomStrength values keep their meaning.
const BLOOM_LEVELS = [
  { divisor: 4, weight: 4.03 },
  { divisor: 16, weight: 1.8 },
  { divisor: 64, weight: 3.17 },
];

const VERTEX_SHADER = /* glsl */ `
  precision highp float;
  attribute vec3 position;
  attribute vec2 uv;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Circle of confusion for a horizontal in-focus band around the fighting lane
const COC_GLSL = /* glsl */ `
  uniform float uBlurStrength;
  uniform float uSuperFreeze;

  float computeCoC(vec2 uv) {
    float minY = mix(0.28, 0.42, uSuperFreeze * 0.65);
    float maxY = mix(0.72, 0.68, uSuperFreeze * 0.65);

    float topDist = max(0.0, (uv.y - maxY) / max(0.001, 1.0 - maxY));
    float botDist = max(0.0, (minY - uv.y) / max(0.001, minY));
    float topBlur = smoothstep(0.0, 0.88, topDist);
    float botBlur = smoothstep(0.0, 0.92, botDist) * 0.85;

    // Side-edge boost while a super freeze is focused on its owner
    float edgeX = abs(uv.x - 0.5) * 2.0;
    float freezeEdge = uSuperFreeze * smoothstep(0.35, 1.0, edgeX) * 0.45;

    return clamp(max(max(topBlur, botBlur), freezeEdge), 0.0, 1.0) * uBlurStrength;
  }
`;

// 9-tap Gaussian (sigma ~1.7 steps) in 5 bilinear fetches
const GAUSS_GLSL = /* glsl */ `
  vec3 gauss9(sampler2D tex, vec2 uv, vec2 stepUv) {
    vec2 o1 = stepUv * 1.3846153846;
    vec2 o2 = stepUv * 3.2307692308;
    return texture2D(tex, uv).rgb * 0.2270270270
      + (texture2D(tex, uv + o1).rgb + texture2D(tex, uv - o1).rgb) * 0.3162162162
      + (texture2D(tex, uv + o2).rgb + texture2D(tex, uv - o2).rgb) * 0.0702702703;
  }
`;

const DOF_BLUR_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uStep;
  varying vec2 vUv;
  ${COC_GLSL}
  ${GAUSS_GLSL}
  void main() {
    float coc = computeCoC(vUv);
    gl_FragColor = coc < 0.025
      ? texture2D(tDiffuse, vUv)
      : vec4(gauss9(tDiffuse, vUv, uStep * coc), 1.0);
  }
`;

const DOWNSAMPLE_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uStep;
  uniform float uThreshold;
  varying vec2 vUv;

  vec3 fetch(vec2 uv) {
    vec3 col = texture2D(tDiffuse, uv).rgb;
    #ifdef BRIGHT_PASS
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col *= smoothstep(uThreshold, uThreshold + 0.01, luma);
    #endif
    return col;
  }

  void main() {
    vec3 col = fetch(vUv + uStep * vec2(-1.0, -1.0))
      + fetch(vUv + uStep * vec2(1.0, -1.0))
      + fetch(vUv + uStep * vec2(-1.0, 1.0))
      + fetch(vUv + uStep * vec2(1.0, 1.0));
    gl_FragColor = vec4(col * 0.25, 1.0);
  }
`;

// 13-tap Gaussian (sigma ~2.45 texels) in 7 bilinear fetches: lamp cores are small and very bright, so
// a sparser kernel leaves visible square steps in their halos
const BLOOM_BLUR_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uStep;
  varying vec2 vUv;

  vec3 pair(float offset) {
    return texture2D(tDiffuse, vUv + uStep * offset).rgb + texture2D(tDiffuse, vUv - uStep * offset).rgb;
  }

  void main() {
    vec3 col = texture2D(tDiffuse, vUv).rgb * 0.16407232
      + pair(1.43784913) * 0.26853833
      + pair(3.35822181) * 0.12079950
      + pair(5.28571548) * 0.02862600;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const COMPOSITE_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D tScene;
  uniform sampler2D tBlur;
  uniform sampler2D tBloom0;
  uniform sampler2D tBloom1;
  uniform sampler2D tBloom2;
  uniform vec3 uBloomWeights;
  uniform vec3 uShadowTint;
  uniform vec3 uHighlightTint;
  uniform float uWarmth;
  uniform float uContrast;
  uniform float uSaturation;
  uniform float uVignetteStrength;
  varying vec2 vUv;
  #include <tonemapping_pars_fragment>
  #include <colorspace_pars_fragment>
  ${COC_GLSL}

  void main() {
    vec3 col = texture2D(tScene, vUv).rgb;

    float blend = smoothstep(0.025, 0.3, computeCoC(vUv));
    if (blend > 0.0) col = mix(col, texture2D(tBlur, vUv).rgb, blend);

    col += texture2D(tBloom0, vUv).rgb * uBloomWeights.x
      + texture2D(tBloom1, vUv).rgb * uBloomWeights.y
      + texture2D(tBloom2, vUv).rgb * uBloomWeights.z;

    col = ACESFilmicToneMapping(col);
    col = sRGBTransferOETF(vec4(col, 1.0)).rgb;

    // Subtle S-curve contrast around perceptual midpoint
    col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(luma), col, uSaturation);

    // Deep plum-brown shadow lift + golden-hour highlight warmth
    float shadowMask = pow(1.0 - clamp(luma, 0.0, 1.0), 2.2);
    col = mix(col, max(col, uShadowTint), shadowMask * 0.52);
    float hiMask = smoothstep(0.45, 1.0, luma);
    col = mix(col, col * uHighlightTint * 1.06, hiMask * uWarmth);

    // Soft cinematic vignette, deepened slightly on super freeze
    vec2 d = (vUv - 0.5) * vec2(1.0, 0.88);
    float vig = 1.0 - smoothstep(0.16, 0.72, dot(d, d)) * (uVignetteStrength + uSuperFreeze * 0.22);
    col = mix(uShadowTint * 0.75, col, clamp(vig, 0.0, 1.0));

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

function createTarget(depthBuffer = false) {
  return new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthBuffer,
  });
}

export class HD2DPostProcessComposer {
  constructor(renderer, scene, camera, width = 1280, height = 720) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.mode = 'half';

    this.sceneTarget = createTarget(true);
    this.blurTargets = [createTarget(), createTarget()];
    this.bloomTargets = BLOOM_LEVELS.map(() => [createTarget(), createTarget()]);

    // Shared uniform objects keep the blur radius and the composite mix in agreement
    this._cocUniforms = {
      uBlurStrength: { value: 1.0 },
      uSuperFreeze: { value: 0.0 },
    };

    const makeMaterial = (name, fragmentShader, uniforms, defines = {}) => new THREE.RawShaderMaterial({
      name,
      defines,
      uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    });

    this.dofMaterial = makeMaterial('HD2DTiltShiftBlur', DOF_BLUR_FRAGMENT, {
      tDiffuse: { value: null },
      uStep: { value: new THREE.Vector2() },
      ...this._cocUniforms,
    });
    this.brightMaterial = makeMaterial('HD2DBloomBright', DOWNSAMPLE_FRAGMENT, {
      tDiffuse: { value: null },
      uStep: { value: new THREE.Vector2() },
      uThreshold: { value: 0.84 },
    }, { BRIGHT_PASS: '' });
    this.downsampleMaterial = makeMaterial('HD2DBloomDownsample', DOWNSAMPLE_FRAGMENT, {
      tDiffuse: { value: null },
      uStep: { value: new THREE.Vector2() },
      uThreshold: { value: 0 },
    });
    this.bloomBlurMaterial = makeMaterial('HD2DBloomBlur', BLOOM_BLUR_FRAGMENT, {
      tDiffuse: { value: null },
      uStep: { value: new THREE.Vector2() },
    });
    this.compositeMaterial = makeMaterial('HD2DComposite', COMPOSITE_FRAGMENT, {
      tScene: { value: this.sceneTarget.texture },
      tBlur: { value: this.blurTargets[1].texture },
      tBloom0: { value: this.bloomTargets[0][0].texture },
      tBloom1: { value: this.bloomTargets[1][0].texture },
      tBloom2: { value: this.bloomTargets[2][0].texture },
      uBloomWeights: { value: new THREE.Vector3() },
      toneMappingExposure: { value: 1 },
      uShadowTint: { value: new THREE.Color('#12080e') },
      uHighlightTint: { value: new THREE.Color('#ffe9be') },
      uWarmth: { value: 0.22 },
      uContrast: { value: 1.06 },
      uSaturation: { value: 1.10 },
      uVignetteStrength: { value: 0.36 },
      ...this._cocUniforms,
    });

    this._quad = new FullScreenQuad(this.dofMaterial);
    this.setSize(width, height);
    this.setTheme();
  }

  get _targets() {
    return [this.sceneTarget, ...this.blurTargets, ...this.bloomTargets.flat()];
  }

  setMode(mode) {
    this.mode = mode;
    // Three.js reallocates a disposed target the next time it is rendered to
    if (mode === 'skip') for (const t of this._targets) t.dispose();
  }

  setSize(width, height) {
    this._width = Math.max(1, Math.round(width));
    this._height = Math.max(1, Math.round(height));
    const ratio = this.renderer.getPixelRatio();
    const w = this._width * ratio;
    const h = this._height * ratio;
    const resize = (target, divisor) => target.setSize(
      Math.max(1, Math.round(w / divisor)),
      Math.max(1, Math.round(h / divisor)),
    );

    resize(this.sceneTarget, 1);
    for (const t of this.blurTargets) resize(t, 2);
    this.bloomTargets.forEach((pair, i) => {
      for (const t of pair) resize(t, BLOOM_LEVELS[i].divisor);
    });
  }

  setTheme({
    shadowTint = '#12080e',
    highlightTint = '#ffe9be',
    warmth = 0.22,
    saturation = 1.10,
    bloomStrength = 0.26,
    bloomThreshold = 0.84,
    vignette = 0.36,
    blurStrength = 1.0,
  } = {}) {
    const u = this.compositeMaterial.uniforms;
    u.uShadowTint.value.set(shadowTint);
    u.uHighlightTint.value.set(highlightTint);
    u.uWarmth.value = warmth;
    u.uSaturation.value = saturation;
    u.uVignetteStrength.value = vignette;
    u.uBloomWeights.value.fromArray(BLOOM_LEVELS.map((l) => l.weight * bloomStrength));
    this.brightMaterial.uniforms.uThreshold.value = bloomThreshold;
    this._cocUniforms.uBlurStrength.value = blurStrength;
  }

  setSuperFreeze(amount) {
    this._cocUniforms.uSuperFreeze.value = Math.max(0, Math.min(1, amount));
  }

  _pass(material, source, target, stepX, stepY) {
    material.uniforms.tDiffuse.value = source.texture;
    material.uniforms.uStep.value.set(stepX, stepY);
    this._quad.material = material;
    this.renderer.setRenderTarget(target);
    this._quad.render(this.renderer);
  }

  render() {
    const { renderer, sceneTarget } = this;

    if (this.mode === 'skip') {
      renderer.setRenderTarget(null);
      renderer.render(this.scene, this.camera);
      return;
    }

    renderer.setRenderTarget(sceneTarget);
    renderer.render(this.scene, this.camera);

    // Matches the old bokeh disc's spread once the half-res resample's own softening is included
    const blurPx = MAX_BLUR_PX * 0.24;
    const [blurA, blurB] = this.blurTargets;
    this._pass(this.dofMaterial, sceneTarget, blurA, blurPx / this._width, 0);
    this._pass(this.dofMaterial, blurA, blurB, 0, blurPx / this._height);

    let source = sceneTarget;
    this.bloomTargets.forEach(([a, b], i) => {
      const down = i === 0 ? this.brightMaterial : this.downsampleMaterial;
      this._pass(down, source, a, 1 / source.width, 1 / source.height);
      this._pass(this.bloomBlurMaterial, a, b, 1 / a.width, 0);
      this._pass(this.bloomBlurMaterial, b, a, 0, 1 / a.height);
      source = a;
    });

    this.compositeMaterial.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    this._quad.material = this.compositeMaterial;
    renderer.setRenderTarget(null);
    this._quad.render(renderer);
  }

  dispose() {
    for (const t of this._targets) t.dispose();
    for (const m of [
      this.dofMaterial, this.brightMaterial, this.downsampleMaterial, this.bloomBlurMaterial, this.compositeMaterial,
    ]) m.dispose();
  }
}
