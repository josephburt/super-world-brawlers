// Octopath Traveler II WebGL Post-Processing Pipeline
// EffectComposer -> RenderPass -> UnrealBloomPass -> Tilt-Shift Golden-Angle Bokeh -> OutputPass -> Golden-Hour Color Grade + Vignette

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export const OctopathTiltShiftShader = {
  name: 'OctopathTiltShiftShader',
  uniforms: {
    tDiffuse: { value: null },
    uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uFocusMinY: { value: 0.28 },
    uFocusMaxY: { value: 0.72 },
    uMaxBlurPx: { value: 5.2 },
    uBlurStrength: { value: 1.0 },
    uSuperFreeze: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexelSize;
    uniform float uFocusMinY;
    uniform float uFocusMaxY;
    uniform float uMaxBlurPx;
    uniform float uBlurStrength;
    uniform float uSuperFreeze;
    varying vec2 vUv;

    const float GOLDEN_ANGLE = 2.39996323;
    const int TAPS = 32;

    float computeCoC(vec2 uv) {
      float minY = mix(uFocusMinY, 0.42, uSuperFreeze * 0.65);
      float maxY = mix(uFocusMaxY, 0.68, uSuperFreeze * 0.65);

      float topDist = max(0.0, (uv.y - maxY) / max(0.001, 1.0 - maxY));
      float botDist = max(0.0, (minY - uv.y) / max(0.001, minY));

      float topBlur = smoothstep(0.0, 0.88, topDist);
      float botBlur = smoothstep(0.0, 0.92, botDist) * 0.85;

      // Subtle side-edge radial boost during superFreeze focus
      float edgeX = abs(uv.x - 0.5) * 2.0;
      float freezeEdge = uSuperFreeze * smoothstep(0.35, 1.0, edgeX) * 0.45;

      return clamp(max(max(topBlur, botBlur), freezeEdge), 0.0, 1.0);
    }

    void main() {
      vec4 center = texture2D(tDiffuse, vUv);
      float coc = computeCoC(vUv) * uBlurStrength;

      if (coc < 0.025) {
        gl_FragColor = center;
        return;
      }

      float radiusPx = coc * uMaxBlurPx;
      float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec3 acc = vec3(0.0);
      float weightSum = 0.0;

      for (int i = 0; i < TAPS; i++) {
        float fi = float(i);
        float angle = fi * GOLDEN_ANGLE + jitter * 6.2831853;
        float rNorm = sqrt((fi + 0.5) / float(TAPS));
        float radialSoftness = exp(-rNorm * rNorm * 1.1);
        float r = rNorm * radiusPx;
        vec2 offset = vec2(cos(angle), sin(angle)) * r * uTexelSize;
        vec2 sampleUv = clamp(vUv + offset, vec2(0.001), vec2(0.999));

        vec3 col = texture2D(tDiffuse, sampleUv).rgb;
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        // Cinema-lens firefly-clamped bokeh curve with Gaussian radial softness
        float clampedLuma = min(luma, 1.45);
        float w = (1.0 + smoothstep(0.65, 1.45, clampedLuma) * 0.75) * radialSoftness;
        acc += col * w;
        weightSum += w;
      }

      vec3 bokeh = acc / max(weightSum, 0.0001);
      float blend = smoothstep(0.025, 0.25, coc);
      gl_FragColor = vec4(mix(center.rgb, bokeh, blend), center.a);
    }
  `,
};

export const OctopathGradeVignetteShader = {
  name: 'OctopathGradeVignetteShader',
  uniforms: {
    tDiffuse: { value: null },
    uShadowTint: { value: new THREE.Color('#12080e') },
    uHighlightTint: { value: new THREE.Color('#ffe9be') },
    uWarmth: { value: 0.22 },
    uContrast: { value: 1.06 },
    uSaturation: { value: 1.10 },
    uVignetteStrength: { value: 0.36 },
    uSuperFreeze: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uWarmth;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignetteStrength;
    uniform float uSuperFreeze;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Subtle S-curve contrast around perceptual midpoint
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

      // Vibrance / saturation polish
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, uSaturation);

      // Deep plum-brown shadow lift (#12080e) + golden-hour highlight warmth
      float shadowMask = pow(1.0 - clamp(luma, 0.0, 1.0), 2.2);
      col = mix(col, max(col, uShadowTint), shadowMask * 0.52);

      float hiMask = smoothstep(0.45, 1.0, luma);
      col = mix(col, col * uHighlightTint * 1.06, hiMask * uWarmth);

      // Soft cinematic vignette (deepened slightly on superFreeze)
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.88);
      float dist = dot(d, d);
      float vigAmount = uVignetteStrength + uSuperFreeze * 0.22;
      float vig = 1.0 - smoothstep(0.16, 0.72, dist) * vigAmount;
      col = mix(uShadowTint * 0.75, col, clamp(vig, 0.0, 1.0));

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), texel.a);
    }
  `,
};

export class HD2DPostProcessComposer {
  constructor(renderer, scene, camera, width = 1280, height = 720) {
    this.renderer = renderer;
    this.composer = new EffectComposer(renderer);
    this.composer.setSize(width, height);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    // Subtle warm bloom tuned so lanterns & projectiles glow without washing out fighter sprites
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.26, // strength
      0.38, // radius
      0.84  // threshold
    );
    this.composer.addPass(this.bloomPass);

    // Tilt-shift circular bokeh in linear HDR space so bright lanterns blossom cleanly
    this.bokehPass = new ShaderPass(OctopathTiltShiftShader);
    this.bokehPass.uniforms.uTexelSize.value.set(1 / Math.max(1, width), 1 / Math.max(1, height));
    this.composer.addPass(this.bokehPass);

    // Three.js OutputPass applies ACESFilmicToneMapping + Linear->sRGB conversion
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Final golden-hour color grading & plum-brown vignette
    this.gradePass = new ShaderPass(OctopathGradeVignetteShader);
    this.composer.addPass(this.gradePass);
  }

  setSize(width, height) {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.bokehPass.uniforms.uTexelSize.value.set(1 / w, 1 / h);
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
    this.gradePass.uniforms.uShadowTint.value.set(shadowTint);
    this.gradePass.uniforms.uHighlightTint.value.set(highlightTint);
    this.gradePass.uniforms.uWarmth.value = warmth;
    this.gradePass.uniforms.uSaturation.value = saturation;
    this.gradePass.uniforms.uVignetteStrength.value = vignette;
    this.bloomPass.strength = bloomStrength;
    this.bloomPass.threshold = bloomThreshold;
    this.bokehPass.uniforms.uBlurStrength.value = blurStrength;
  }

  setSuperFreeze(amount) {
    const clamped = Math.max(0, Math.min(1, amount));
    this.bokehPass.uniforms.uSuperFreeze.value = clamped;
    this.gradePass.uniforms.uSuperFreeze.value = clamped;
  }

  render() {
    this.composer.render();
  }

  dispose() {
    this.bloomPass?.dispose?.();
    this.bokehPass?.dispose?.();
    this.outputPass?.dispose?.();
    this.gradePass?.dispose?.();
    this.composer?.dispose?.();
  }
}
