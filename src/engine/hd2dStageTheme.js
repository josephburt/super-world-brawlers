// HD-2D stage scale, archetype lookup, theme colors, and backdrop/sky textures.

import * as THREE from 'three';
import { STAGE_W, GROUND_Y } from './constants.js';

export const SCALE = 0.02;

const MONUMENT_IDS = new Set([
  'dc_lincoln', 'liberty_ny', 'rome_colosseum', 'athens_acropolis',
  'paris_eiffel', 'london_bridge', 'new_orleans', 'red_square',
  'gateway_arch', 'vegas_strip', 'waterloo', 'gettysburg',
  'sydney_harbour', 'golden_gate',
]);

const HIGHWAY_IDS = new Set([
  'dallas635', 'la_pregerson', 'atl_spaghetti', 'miami_glades',
  'chicago_byrne', 'tokyo_shibuya', 'seoul_gangnam', 'cdmx_periferico',
  'times_square', 'seattle_needle', 'toronto_cn', 'dubai_burj',
  'pyongyang_spire', 'swiss_alps',
]);

export function toWorldX(lx) {
  return (lx - STAGE_W * 0.5) * SCALE;
}

export function toWorldY(ly) {
  return (GROUND_Y - ly) * SCALE;
}

export function parseFilterHints(filterStr = '') {
  const hints = { hueDeg: 0, saturate: 1, brightness: 1, sepia: 0 };
  if (!filterStr) return hints;
  const hueM = filterStr.match(/hue-rotate\(([-\d.]+)deg\)/);
  if (hueM) hints.hueDeg = parseFloat(hueM[1]) || 0;
  const satM = filterStr.match(/saturate\(([-\d.]+)\)/);
  if (satM) hints.saturate = parseFloat(satM[1]) || 1;
  const brM = filterStr.match(/brightness\(([-\d.]+)\)/);
  if (brM) hints.brightness = parseFloat(brM[1]) || 1;
  const sepM = filterStr.match(/sepia\(([-\d.]+)\)/);
  if (sepM) hints.sepia = parseFloat(sepM[1]) || 0;
  return hints;
}

export function resolveStageArchetype(stageDef) {
  if (!stageDef) return 'monument';
  if (stageDef.isPolar || stageDef.id === 'north_pole' || stageDef.id === 'antarctica') {
    return 'polar';
  }
  if (HIGHWAY_IDS.has(stageDef.id) || stageDef.region === 'HIGHWAYS') {
    return 'highway';
  }
  if (MONUMENT_IDS.has(stageDef.id) || stageDef.region === 'MONUMENTS') {
    return 'monument';
  }
  return 'canyon';
}

export function getStageTheme(stageDef, layer) {
  const id = stageDef?.id || 'dc_lincoln';
  const archetype = resolveStageArchetype(stageDef);
  const hints = parseFilterHints(layer?.filter || '');

  // Base warm Octopath golden-hour profile
  const theme = {
    archetype,
    skyTop: '#243b6b',
    skyHorizon: '#f4a261',
    fogColor: '#3a2433',
    fogDensity: 0.017,
    sunColor: '#ffd796',
    sunIntensity: 2.35,
    sunPos: [-9, 13, 8],
    hemiSky: '#9bb8e8',
    hemiGround: '#4a2b22',
    hemiIntensity: 0.85,
    rimColor: '#ffad5c',
    rimIntensity: 0.95,
    lanternColor: '#ffaa38',
    lanternIntensity: 3.4,
    waterColor: '#4c7b8b',
    waterEmissive: '#3d2412',
    shadowTint: '#12080e',
    highlightTint: '#ffe8bc',
    warmth: 0.24,
    saturation: 1.12,
    bloomStrength: 0.26,
    bloomThreshold: 0.84,
    accentGlow: '#ff9d2e',
  };

  if (archetype === 'polar') {
    const isNorth = stageDef?.isPolar === 'north' || id === 'north_pole';
    theme.skyTop = '#07142b';
    theme.skyHorizon = '#1c4d7a';
    theme.fogColor = '#102442';
    theme.fogDensity = 0.018;
    theme.sunColor = '#b9e2ff';
    theme.sunIntensity = 1.65;
    theme.hemiSky = '#67b8f7';
    theme.hemiGround = '#1b2b4a';
    theme.hemiIntensity = 0.9;
    theme.rimColor = isNorth ? '#4ade80' : '#38bdf8';
    theme.rimIntensity = 1.05;
    theme.lanternColor = '#ffb340';
    theme.lanternIntensity = 4.0;
    theme.waterColor = '#1e5b88';
    theme.waterEmissive = '#0a223a';
    theme.shadowTint = '#0b1024';
    theme.highlightTint = '#e4f2ff';
    theme.warmth = 0.14;
    theme.bloomStrength = 0.30;
    theme.bloomThreshold = 0.80;
    theme.accentGlow = isNorth ? '#34d399' : '#38bdf8';
  } else if (archetype === 'highway') {
    const isNeon = id === 'tokyo_shibuya' || id === 'miami_glades' || id === 'seoul_gangnam' || id === 'times_square' || id === 'vegas_strip';
    const isLow = (layer?.level ?? 0) === 0;
    theme.skyTop = isNeon ? '#140c2e' : '#1b2444';
    theme.skyHorizon = isNeon ? '#9333ea' : '#e07a5f';
    theme.fogColor = isLow ? '#181422' : '#241c33';
    theme.fogDensity = isLow ? 0.021 : 0.016;
    theme.sunColor = isNeon ? '#e9b8ff' : '#ffcf87';
    theme.sunIntensity = isLow ? 1.35 : 2.1;
    theme.hemiSky = isNeon ? '#818cf8' : '#8da9d4';
    theme.hemiGround = '#2a1d24';
    theme.hemiIntensity = 0.8;
    theme.rimColor = isNeon ? '#22d3ee' : '#fb923c';
    theme.rimIntensity = 1.1;
    theme.lanternColor = isNeon ? '#ff55aa' : '#ffae42';
    theme.lanternIntensity = 3.6;
    theme.shadowTint = '#100816';
    theme.highlightTint = isNeon ? '#f7dcff' : '#ffe5b4';
    theme.warmth = isNeon ? 0.14 : 0.22;
    theme.saturation = isNeon ? 1.18 : 1.10;
    theme.bloomStrength = isNeon ? 0.32 : 0.26;
    theme.accentGlow = isNeon ? '#f43f5e' : '#f59e0b';
  } else if (archetype === 'canyon') {
    const isTurbine = layer?.imgKey === 'hoover_turbine';
    const isYellowstone = id === 'yellowstone' || id === 'mt_fuji';
    theme.skyTop = isTurbine ? '#0c1d24' : '#1e3a5f';
    theme.skyHorizon = isTurbine ? '#115e59' : '#f59e56';
    theme.fogColor = isTurbine ? '#0d2229' : '#3d241c';
    theme.fogDensity = isTurbine ? 0.020 : 0.015;
    theme.sunColor = isTurbine ? '#99f6e4' : '#ffd28a';
    theme.sunIntensity = isTurbine ? 1.45 : 2.5;
    theme.hemiSky = isTurbine ? '#5eead4' : '#f6c38d';
    theme.hemiGround = '#472518';
    theme.lanternColor = isTurbine ? '#2dd4bf' : '#ffa938';
    theme.lanternIntensity = 3.5;
    theme.waterColor = isYellowstone ? '#0ea5e9' : '#2a8090';
    theme.waterEmissive = isYellowstone ? '#0c4a6e' : '#0f2933';
    theme.shadowTint = isTurbine ? '#071419' : '#160908';
    theme.highlightTint = isTurbine ? '#ccfbf1' : '#ffebc2';
    theme.warmth = isTurbine ? 0.10 : 0.26;
    theme.accentGlow = isTurbine ? '#14b8a6' : '#fb923c';
  } else {
    // Monument / Bridge Golden Hour or Twilight
    const isNightish = id === 'red_square' || id === 'new_orleans' || id === 'vegas_strip' || id === 'london_bridge';
    if (isNightish) {
      theme.skyTop = '#141b3a';
      theme.skyHorizon = '#6d3b5e';
      theme.fogColor = '#21152b';
      theme.sunColor = '#ffcf8c';
      theme.sunIntensity = 1.65;
      theme.hemiSky = '#7c8cc4';
      theme.lanternIntensity = 4.2;
      theme.waterColor = '#284566';
    }
  }

  // Subtle hue nudge from layer.filter when present
  if (Math.abs(hints.hueDeg) > 10 && archetype !== 'polar') {
    const col = new THREE.Color(theme.skyHorizon);
    col.offsetHSL((hints.hueDeg / 360) * 0.25, 0, 0);
    theme.skyHorizon = '#' + col.getHexString();
  }

  return theme;
}

export function createGradientSkyTexture(topHex, horizonHex) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, topHex);
  g.addColorStop(0.62, horizonHex);
  g.addColorStop(1, '#1a0f18');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createBackdropTextureFromImage(img, filterStr = '') {
  if (typeof document === 'undefined' || !img) return null;
  const w = img.naturalWidth || img.width || 1536;
  const h = img.naturalHeight || img.height || 864;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  if (filterStr) ctx.filter = filterStr;
  ctx.drawImage(img, 0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createAuroraShaderMaterial(isNorth = true) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(isNorth ? '#10f5a5' : '#38bdf8') },
      uColB: { value: new THREE.Color(isNorth ? '#38bdf8' : '#a855f7') },
      uColC: { value: new THREE.Color(isNorth ? '#a855f7' : '#34d399') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        pos.z += sin(pos.x * 0.45 + uTime * 0.9) * 0.55;
        pos.y += cos(pos.x * 0.35 - uTime * 0.7) * 0.25;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColA;
      uniform vec3 uColB;
      uniform vec3 uColC;
      varying vec2 vUv;
      void main() {
        float curtain = sin(vUv.x * 18.0 + uTime * 1.4) * 0.5 + 0.5;
        float shimmer = sin(vUv.x * 42.0 - uTime * 2.3) * 0.5 + 0.5;
        float vFade = smoothstep(0.0, 0.25, vUv.y) * pow(1.0 - vUv.y, 1.5);
        float hFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        vec3 col = mix(uColA, uColB, curtain);
        col = mix(col, uColC, shimmer * 0.45);
        float alpha = vFade * hFade * (0.32 + 0.42 * curtain);
        gl_FragColor = vec4(col * 1.75, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export function getHighwayRouteLabels(stageDef) {
  const id = stageDef?.id || 'dallas635';
  const map = {
    dallas635: ['I-635 WEST / US-75', 'EXIT 1/2 MI'],
    la_pregerson: ['I-105 / I-110 HARBOR', 'EXIT 1/4 MI'],
    atl_spaghetti: ['I-85 NORTH / I-285', 'EXIT 3/4 MI'],
    miami_glades: ['I-95 SOUTH / SR-836', 'EXIT 1/2 MI'],
    chicago_byrne: ['I-90 / I-290 LOOP', 'EXIT 1/2 MI'],
    tokyo_shibuya: ['C1 SHUTO EXPWY', 'SHIBUYA EXIT'],
    seoul_gangnam: ['OLYMPIC BLVD 88', 'GANGNAM EXIT'],
    cdmx_periferico: ['ANILLO PERIFERICO', 'SALIDA 500M'],
    times_square: ['RT 9A / 42ND ST', 'MIDTOWN EXIT'],
  };
  return map[id] || ['I-635 / US-75', 'EXIT 1/2 MI'];
}
