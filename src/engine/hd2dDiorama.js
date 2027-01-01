// Octopath Traveler II Style 3D Miniature Diorama Renderer (Three.js)
// Supports all 42 stages across 4 architectural diorama archetypes, dynamic combat PointLights,
// lit 16-bit sprite billboards with real shadow maps, and half-res tilt-shift + bloom post-processing.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GAME_W, GAME_H, STAGE_W, GROUND_Y, FIGHTER_STATES } from './constants.js';
import { ASSETS } from './assets.js';
import {
  getCobblestoneTexture,
  getTerracottaBrickTexture,
  getMarbleTravertineTexture,
  getFlutedColumnTexture,
  getHighwayAsphaltTexture,
  getConcreteBarrierTexture,
  getTerracottaRoofTexture,
  getLanternGlassTexture,
  getTimberPlankTexture,
  getSnowIceTexture,
  getSteelTrussTexture,
  getWaterNormalTexture,
  getFoliageTexture,
  getGlassDeckTexture,
  getHighwayGantrySignTexture,
  getCityFacadeTexture,
  getHeadlightConeTexture,
  disposeAllHD2DTextures,
} from './hd2dTextures.js';
import { HD2DPostProcessComposer } from './hd2dPostProcess.js';

export const SCALE = 0.02;

// GPU budget per visual mode (keys match VISUAL_MODES, which the GFX button cycles).
// `live: false` means the game draws that mode on the 2D canvas, so stages are not built until a render needs one.
export const GFX_PRESETS = {
  hd2d: { live: true, maxPixelRatio: 1.5, shadowMapSize: [1024, 512], lanternLights: 3, post: 'half' },
  crt: { live: false, maxPixelRatio: 1, shadowMapSize: [512, 512], lanternLights: 2, post: 'skip' },
  raw: { live: false, maxPixelRatio: 1, shadowMapSize: null, lanternLights: 0, post: 'skip' },
};

// Distance over which a lantern fades before the next-nearest one takes over its light
const LANTERN_FADE = 1.6;

// Extra glass emissive for a lantern without a light, standing in for the hot core its own light gives the glass
const UNLIT_GLASS_BOOST = 9;

// A breathing or held pose may be up to this many frames old before it is redrawn
const HELD_POSE_REFRESH_FRAMES = 3;

// The stride and wave are driven by the frame counter, so these poses really do change every frame
const CONTINUOUS_POSES = new Set([
  FIGHTER_STATES.WALK_F, FIGHTER_STATES.WALK_B, FIGHTER_STATES.DASH_F, FIGHTER_STATES.DASH_B,
  FIGHTER_STATES.TAUNT, FIGHTER_STATES.VICTORY,
]);

// Everything except the frame counter that the sprite renderer reads. stateTime only counts for moves,
// where it selects startup/active/recovery; it freezes with the pose during hitstop and super freeze.
function getPoseSignature(f) {
  const moveTime = f.currentMove ? f.stateTime : 0;
  const flash = f.hitFlash > 0 ? 1 + (Math.floor(f.hitFlash / 2) % 2) : 0;
  const parry = (f.parryFlash || 0) > 0 ? 1 : 0;
  return `${f.state}|${f.currentMove?.id || ''}|${moveTime}|${flash}|${parry}|${f.facing}|${f.palette === f.def?.altPalette ? 1 : 0}`;
}

// Bake [geometry, x, y, z, rx, ry, rz, scale] parts into one geometry so they draw in a single call
function mergeParts(parts) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const baked = parts.map(([geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, scale = 1]) => geo.clone().applyMatrix4(
    m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new THREE.Vector3(scale, scale, scale)),
  ));
  const merged = mergeGeometries(baked);
  for (const geo of new Set([...baked, ...parts.map((p) => p[0])])) geo.dispose();
  return merged;
}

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

function toWorldX(lx) {
  return (lx - STAGE_W * 0.5) * SCALE;
}

function toWorldY(ly) {
  return (GROUND_Y - ly) * SCALE;
}

function parseFilterHints(filterStr = '') {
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

function resolveStageArchetype(stageDef) {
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

function getStageTheme(stageDef, layer) {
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

function createGradientSkyTexture(topHex, horizonHex) {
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

function createBackdropTextureFromImage(img, filterStr = '') {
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

function createAuroraShaderMaterial(isNorth = true) {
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

function getHighwayRouteLabels(stageDef) {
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

export class HD2DDioramaRenderer {
  constructor(canvasElement) {
    this.canvas = canvasElement;
    this.ready = false;
    this._disposed = false;

    this._projVec = new THREE.Vector3();
    this._tmpColor = new THREE.Color();

    this._preset = GFX_PRESETS.hd2d;
    this._pendingStage = null;

    this._stageId = null;
    this._layerIndex = -1;
    this._stageDef = null;
    this._layerDef = null;
    this._theme = null;
    this._sun = null;
    this._lanternPool = [];

    this._stageGroup = null;
    this._stageResources = []; // track per-stage geometries, materials, textures for clean disposal
    this._backdropMesh = null;
    this._backdropImgKey = null;
    this._backdropBound = false;
    this._backdropFilter = '';

    // Animated stage elements
    this._lanterns = [];
    this._trees = [];
    this._waterMeshes = [];
    this._trafficCars = [];
    this._trafficMatrices = null;
    this._turbines = [];
    this._auroraMaterials = [];
    this._moteSystem = null;
    this._moteSeeds = [];
    this._driftingOrbs = [];
    this._geyserGroup = null;
    this._crackOverlays = [];
    this._crackLight = null;

    // Camera smoothing state (zoomed-out Octopath framing)
    this._camPos = new THREE.Vector3(0, 3.45, 12.4);
    this._camTarget = new THREE.Vector3(0, 1.28, 0);
    this._superFreezeSmooth = 0;

    if (typeof document === 'undefined' || !canvasElement) {
      return;
    }

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: canvasElement,
        antialias: false, // the scene renders into a post-processing target, so canvas MSAA would only cost memory
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch (_err) {
      this.ready = false;
      return;
    }

    if (!this.renderer || !this.renderer.getContext()) {
      this.ready = false;
      return;
    }

    try {
      const w = canvasElement.width || 1280;
      const h = canvasElement.height || 720;

      this.renderer.setPixelRatio(this._getPixelRatio());
      this.renderer.setSize(w, h, false);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.12;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color('#12080e');
      this.scene.fog = new THREE.FogExp2('#3a2433', 0.017);

      this.camera = new THREE.PerspectiveCamera(40, w / Math.max(1, h), 0.2, 120);
      this.camera.position.copy(this._camPos);
      this.camera.lookAt(this._camTarget);

      // Persistent dynamic combat PointLights (pool of 4 to avoid shader recompilation)
      this._combatLights = [];
      for (let i = 0; i < 4; i++) {
        const pl = new THREE.PointLight('#ffffff', 0, 7.5, 2);
        pl.position.set(0, -50, 0);
        this.scene.add(pl);
        this._combatLights.push(pl);
      }
      this._resizeLanternPool();

      // Persistent P1 & P2 lit 16-bit sprite billboards (isolated offscreen canvas buffers)
      this._fighterSlots = [this._createFighterSlot(0), this._createFighterSlot(1)];

      this.postProcess = new HD2DPostProcessComposer(this.renderer, this.scene, this.camera, w, h);
      this.ready = true;
    } catch (_err) {
      this.ready = false;
    }
  }

  _getPixelRatio() {
    return Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, this._preset.maxPixelRatio);
  }

  // Switch GPU budget. `mode` is a VISUAL_MODES key.
  setQuality(mode) {
    const preset = GFX_PRESETS[mode] || GFX_PRESETS.hd2d;
    if (preset === this._preset) return;
    this._preset = preset;
    if (!this.ready || this._disposed) return;

    this.renderer.setPixelRatio(this._getPixelRatio());
    this.postProcess.setMode(preset.post);
    const size = this.renderer.getSize(new THREE.Vector2());
    this.postProcess.setSize(size.x, size.y);
    this._resizeLanternPool();
    this._applyShadowPreset();
  }

  // The pool size is the same on every stage, so changing stage never changes the light count shaders compile for
  _resizeLanternPool() {
    const count = this._preset.lanternLights;
    while (this._lanternPool.length > count) this.scene.remove(this._lanternPool.pop());
    while (this._lanternPool.length < count) {
      const pl = new THREE.PointLight('#ffffff', 0, 7.6, 2);
      this.scene.add(pl);
      this._lanternPool.push(pl);
    }
  }

  _applyShadowPreset() {
    const sun = this._sun;
    if (!sun) return;
    const size = this._preset.shadowMapSize;
    sun.castShadow = !!size;
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    if (size) sun.shadow.mapSize.set(size[0], size[1]);
  }

  _createFighterSlot(idx) {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;

    // Plane is 3.2 x 3.2 world units (160px * 0.02); feet at y = 145/160 sit right at y = 0
    const geo = new THREE.PlaneGeometry(3.2, 3.2);
    geo.translate(0, 1.30, 0);

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      shadowSide: THREE.DoubleSide,
      roughness: 0.76,
      metalness: 0.04,
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.renderOrder = 20;
    mesh.position.set(0, 0, idx === 0 ? 0.03 : -0.01);
    mesh.visible = false;
    this.scene.add(mesh);

    return { canvas, ctx, tex, geo, mat, mesh, fighter: null, signature: '', drawnFrame: 0 };
  }

  _track(res) {
    if (res) this._stageResources.push(res);
    return res;
  }

  _makeBox(w, h, d, mat) {
    const geo = this._track(new THREE.BoxGeometry(w, h, d));
    return new THREE.Mesh(geo, mat);
  }

  _clearStage() {
    if (this._stageGroup) {
      this.scene.remove(this._stageGroup);
      this._stageGroup = null;
    }
    for (const r of this._stageResources) {
      r?.dispose?.();
    }
    this._stageResources = [];
    this._lanterns = [];
    this._trees = [];
    this._waterMeshes = [];
    this._trafficCars = [];
    this._trafficMatrices = null;
    this._turbines = [];
    this._auroraMaterials = [];
    this._moteSystem = null;
    this._moteSeeds = [];
    this._driftingOrbs = [];
    this._geyserGroup = null;
    this._crackOverlays = [];
    this._crackLight = null;
    this._backdropMesh = null;
    this._backdropBound = false;
    this._sun = null;
  }

  setStage(stageDef, layerIndex = 0) {
    if (!this.ready || this._disposed) return;
    if (this._preset.live) {
      this._buildStage(stageDef, layerIndex);
    } else {
      this._clearStage();
      this._stageId = null;
      this._pendingStage = [stageDef, layerIndex];
    }
  }

  _buildStage(stageDef, layerIndex) {
    this._pendingStage = null;
    const safeDef = stageDef || { id: 'dc_lincoln', region: 'MONUMENTS', material: 'concrete', layers: [{ level: 0, imgKey: 'dc_lincoln', filter: '' }] };
    const layers = safeDef.layers && safeDef.layers.length ? safeDef.layers : [{ level: 0, imgKey: 'dc_lincoln', filter: '' }];
    const clampedIdx = Math.max(0, Math.min(layers.length - 1, layerIndex | 0));
    const layer = layers[clampedIdx];

    this._clearStage();
    this._stageDef = safeDef;
    this._stageId = safeDef.id;
    this._layerIndex = clampedIdx;
    this._layerDef = layer;
    this._backdropImgKey = layer.imgKey || 'dc_lincoln';
    this._backdropFilter = layer.filter || '';

    const theme = getStageTheme(safeDef, layer);
    this._theme = theme;

    this.scene.background = new THREE.Color(theme.shadowTint);
    this.scene.fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity);
    this.postProcess.setTheme(theme);

    const group = new THREE.Group();
    this._stageGroup = group;
    this.scene.add(group);

    // --- 1. CORE OCTOPATH LIGHTING RIG ---
    const hemi = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.hemiIntensity);
    group.add(hemi);

    const sun = new THREE.DirectionalLight(theme.sunColor, theme.sunIntensity);
    sun.position.set(theme.sunPos[0], theme.sunPos[1], theme.sunPos[2]);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 48;
    sun.shadow.camera.left = -19;
    sun.shadow.camera.right = 19;
    sun.shadow.camera.top = 9;
    sun.shadow.camera.bottom = -6;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.035;
    group.add(sun);
    this._sun = this._track(sun);
    this._applyShadowPreset();

    const rim = new THREE.DirectionalLight(theme.rimColor, theme.rimIntensity);
    rim.position.set(7, 6.5, -10);
    group.add(rim);

    // --- 2. DISTANT SKY GRADIENT + CURVED LANDMARK SKYLINE BACKDROP ---
    this._buildBackdrop(group, theme);

    // --- 3. ARCHETYPE MINIATURE 3D DIORAMA ---
    if (theme.archetype === 'highway') {
      this._buildHighwayDiorama(group, safeDef, layer, clampedIdx, theme);
    } else if (theme.archetype === 'canyon') {
      this._buildCanyonDiorama(group, safeDef, layer, clampedIdx, theme);
    } else if (theme.archetype === 'polar') {
      this._buildPolarDiorama(group, safeDef, layer, clampedIdx, theme);
    } else {
      this._buildMonumentDiorama(group, safeDef, layer, clampedIdx, theme);
    }
    this._buildTreeInstances(group);

    // --- 4. GEYSER PLUME RIG (IF STAGE HAS GEYSER) ---
    if (safeDef.hasGeyser) {
      this._buildGeyserRig(group);
    }

    // --- 5. CRACK / DECK DAMAGE PULSE LIGHT ---
    this._crackLight = new THREE.PointLight('#ff8c1a', 0, 6.5, 2);
    this._crackLight.position.set(0, 0.3, 0.4);
    group.add(this._crackLight);

    // --- 6. 3D ATMOSPHERIC PARTICLES & DRIFTING LANTERNS/FIREFLIES ---
    this._buildAtmosphericMotes(group, safeDef, theme);
    this._buildDriftingLanterns(group, safeDef, theme);
  }

  _buildBackdrop(group, theme) {
    // Wide far gradient sky plane so corner pans never reveal empty void
    const skyTex = this._track(createGradientSkyTexture(theme.skyTop, theme.skyHorizon));
    const skyGeo = this._track(new THREE.PlaneGeometry(86, 44));
    const skyMat = this._track(new THREE.MeshBasicMaterial({
      map: skyTex,
      fog: false,
      depthWrite: false,
    }));
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.position.set(0, 5.4, -24.5);
    group.add(skyMesh);

    // Widened curved cylindrical panorama backdrop (48.5 units wide x 27.28 tall = exact 16:9)
    const radius = 25.5;
    const thetaLength = 1.90;
    const arcWidth = radius * thetaLength; // 48.45 units
    const arcHeight = arcWidth * (9 / 16); // 27.25 units (exact 16:9 aspect)
    const arcGeo = this._track(new THREE.CylinderGeometry(
      radius,
      radius,
      arcHeight,
      44,
      1,
      true,
      Math.PI - thetaLength * 0.5,
      thetaLength
    ));
    // Invert cylinder horizontally so inner face displays artwork left-to-right
    arcGeo.scale(-1, 1, 1);

    const img = ASSETS?.stages?.[this._backdropImgKey];
    let tex = null;
    if (img) {
      tex = this._track(createBackdropTextureFromImage(img, this._backdropFilter));
      this._backdropBound = true;
    }

    const arcMat = this._track(new THREE.MeshBasicMaterial({
      map: tex,
      color: tex ? '#ffffff' : theme.skyHorizon,
      transparent: true,
      opacity: tex ? 0.92 : 0.25,
      side: THREE.DoubleSide,
      fog: true,
    }));

    const arcMesh = new THREE.Mesh(arcGeo, arcMat);
    arcMesh.position.set(0, 2.0, 4.5);
    group.add(arcMesh);
    this._backdropMesh = arcMesh;
  }

  // Shared sculpted beveled front/rear curbstone trim moldings & recessed fascia panels
  _buildDeckCurbAndFascia(group, width, depth, trimMat, fasciaMat, {
    bayStep = 3.0,
    hasRearCurb = true,
    panelColorMat = null,
  } = {}) {
    const frontZ = depth * 0.5 + 0.15;
    const rearZ = -depth * 0.5 + 0.15;

    // Upper beveled front lip molding
    const upperLip = this._makeBox(width + 0.16, 0.10, 0.24, trimMat);
    upperLip.position.set(0, -0.05, frontZ + 0.04);
    upperLip.receiveShadow = true;
    group.add(upperLip);

    // Lower stepped front cornice molding
    const lowerLip = this._makeBox(width + 0.24, 0.12, 0.28, trimMat);
    lowerLip.position.set(0, -0.42, frontZ + 0.06);
    lowerLip.receiveShadow = true;
    group.add(lowerLip);

    // Subtle rear curbstone molding behind the fighting lane
    if (hasRearCurb) {
      const rearCurb = this._makeBox(width + 0.08, 0.12, 0.26, trimMat);
      rearCurb.position.set(0, 0.04, rearZ + 0.04);
      rearCurb.receiveShadow = true;
      group.add(rearCurb);
    }

    // Recessed fascia panels & raised pilasters along front lip facing camera
    const insetMat = panelColorMat || fasciaMat;
    const halfSpan = width * 0.5 - bayStep * 0.5;
    for (let x = -halfSpan; x <= halfSpan + 0.01; x += bayStep) {
      const pilaster = this._makeBox(0.32, 0.34, 0.12, trimMat);
      pilaster.position.set(x, -0.24, frontZ + 0.04);
      pilaster.castShadow = true;
      group.add(pilaster);

      if (x + bayStep <= halfSpan + 0.05) {
        const panel = this._makeBox(bayStep - 0.52, 0.22, 0.06, insetMat);
        panel.position.set(x + bayStep * 0.5, -0.24, frontZ - 0.01);
        panel.receiveShadow = true;
        group.add(panel);
      }
    }
  }

  _buildStreetLantern(group, x, z, y = 0, theme, addPointLight = true, postHeight = 1.65) {
    const ironMat = this._track(new THREE.MeshStandardMaterial({
      color: '#1e1b22',
      roughness: 0.45,
      metalness: 0.75,
    }));
    const glassSet = getLanternGlassTexture();
    const glassMat = this._track(new THREE.MeshStandardMaterial({
      map: glassSet.map,
      emissive: new THREE.Color(theme.lanternColor),
      emissiveMap: glassSet.emissiveMap,
      emissiveIntensity: 3.1,
      roughness: 0.25,
    }));

    const base = this._makeBox(0.24, 0.22, 0.24, ironMat);
    base.position.set(x, y + 0.11, z);
    base.castShadow = true;
    group.add(base);

    const poleGeo = this._track(new THREE.CylinderGeometry(0.04, 0.065, postHeight, 6));
    const pole = new THREE.Mesh(poleGeo, ironMat);
    pole.position.set(x, y + postHeight * 0.5 + 0.1, z);
    pole.castShadow = true;
    group.add(pole);

    const cap = this._makeBox(0.34, 0.07, 0.34, ironMat);
    cap.position.set(x, y + postHeight + 0.30, z);
    group.add(cap);

    const finialGeo = this._track(new THREE.ConeGeometry(0.11, 0.16, 4));
    const finial = new THREE.Mesh(finialGeo, ironMat);
    finial.position.set(x, y + postHeight + 0.41, z);
    finial.rotation.y = Math.PI * 0.25;
    group.add(finial);

    const glass = this._makeBox(0.22, 0.26, 0.22, glassMat);
    glass.position.set(x, y + postHeight + 0.16, z);
    group.add(glass);

    if (addPointLight) {
      this._lanterns.push({
        position: new THREE.Vector3(x, y + postHeight + 0.14, z + 0.25),
        range: 7.6,
        baseIntensity: theme.lanternIntensity,
        phase: x * 0.7 + z * 1.3,
        mat: glassMat,
      });
    }
  }

  _buildStonePlanter(group, x, y, z, stoneMat, paletteKey = 'cypress') {
    const box = this._makeBox(0.95, 0.36, 0.46, stoneMat);
    box.position.set(x, y + 0.18, z);
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);

    const rim = this._makeBox(1.06, 0.08, 0.54, stoneMat);
    rim.position.set(x, y + 0.38, z);
    group.add(rim);

    const folTex = getFoliageTexture(paletteKey);
    const folMat = this._track(new THREE.MeshStandardMaterial({
      map: folTex,
      alphaTest: 0.45,
      transparent: true,
      side: THREE.DoubleSide,
      roughness: 0.85,
    }));
    const shrubGeo = this._track(new THREE.PlaneGeometry(0.86, 0.62));
    for (const rotY of [0.15, -0.45, 0.85]) {
      const card = new THREE.Mesh(shrubGeo, folMat);
      card.position.set(x, y + 0.56, z);
      card.rotation.y = rotY;
      card.castShadow = true;
      group.add(card);
    }
  }

  _buildPixelTree(x, y, z, paletteKey = 'blossom', scale = 1.0) {
    this._trees.push({ x, y, z, paletteKey, scale });
  }

  // Multi-layered pixel-art trees (tapered trunk, angled branches, multi-tiered canopy cards),
  // drawn as one bark and one foliage InstancedMesh per palette
  _buildTreeInstances(group) {
    if (!this._trees.length) return;

    const trunkGeo = this._track(mergeParts([
      [new THREE.CylinderGeometry(0.16, 0.25, 0.32, 7), 0, 0.16, 0],
      [new THREE.CylinderGeometry(0.10, 0.16, 1.38, 7), 0, 0.92, 0],
      [new THREE.CylinderGeometry(0.045, 0.08, 0.82, 6), -0.24, 1.28, 0.05, 0.15, 0, 0.62],
      [new THREE.CylinderGeometry(0.045, 0.08, 0.82, 6), 0.24, 1.34, -0.04, -0.15, 0, -0.58],
      [new THREE.CylinderGeometry(0.045, 0.08, 0.82, 6), 0.02, 1.48, 0.18, 0.48, 0, 0.12],
    ]));
    const cardGeo = new THREE.PlaneGeometry(1.85, 1.65);
    // Lower skirt, mid-tier clusters, and upper sunlit crown, ordered back to front for alpha blending
    const foliageGeo = this._track(mergeParts([
      [cardGeo, 0.58, 1.56, -0.18, 0, -0.38, 0, 0.88],
      [cardGeo, -0.28, 2.08, -0.12, 0, -0.22, 0, 0.78],
      [cardGeo, 0, 1.85, 0, 0, 0.05, 0, 1.0],
      [cardGeo, 0, 2.28, 0, 0, 0.12, 0, 0.68],
      [cardGeo, 0.32, 2.04, 0.12, 0, 0.62, 0, 0.76],
      [cardGeo, 0, 1.72, 0.14, 0, Math.PI * 0.38, 0, 0.94],
      [cardGeo, -0.58, 1.52, 0.22, 0, 0.38, 0, 0.88],
    ]));
    const barkMat = this._track(new THREE.MeshStandardMaterial({
      color: '#3c261c',
      roughness: 0.92,
    }));

    for (const paletteKey of new Set(this._trees.map((t) => t.paletteKey))) {
      const trees = this._trees.filter((t) => t.paletteKey === paletteKey).sort((a, b) => a.z - b.z);
      const foliageMat = this._track(new THREE.MeshStandardMaterial({
        map: getFoliageTexture(paletteKey),
        alphaTest: 0.45,
        transparent: true,
        side: THREE.DoubleSide,
        shadowSide: THREE.DoubleSide,
        roughness: 0.85,
      }));
      const bark = this._track(new THREE.InstancedMesh(trunkGeo, barkMat, trees.length));
      const foliage = this._track(new THREE.InstancedMesh(foliageGeo, foliageMat, trees.length));
      const m = new THREE.Matrix4();
      trees.forEach((t, i) => {
        m.makeScale(t.scale, t.scale, t.scale).setPosition(t.x, t.y, t.z);
        bark.setMatrixAt(i, m);
        foliage.setMatrixAt(i, m);
      });
      bark.castShadow = true;
      foliage.castShadow = true;
      foliage.receiveShadow = true;
      group.add(bark, foliage);
    }
  }

  _makeGlassSkywalkMaterial(glassTex) {
    return this._track(new THREE.MeshPhysicalMaterial({
      map: glassTex.map,
      alphaMap: glassTex.alphaMap,
      bumpMap: glassTex.bumpMap,
      bumpScale: 0.025,
      roughnessMap: glassTex.roughnessMap,
      transparent: true,
      opacity: 0.96,
      roughness: 0.08,
      metalness: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
      color: '#c8e8f8',
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
    }));
  }

  // Open architectural steel I-beam & diagonal spider-truss subframe under translucent glass skywalk
  _buildGlassSkywalkStructure(group, width, depth, steelMat, theme) {
    const frontZ = depth * 0.5 + 0.15;
    const rearZ = -depth * 0.5 + 0.15;
    const centerZ = 0.15;
    const bayStep = 3.2;

    const addFrameMesh = (mesh) => {
      mesh.renderOrder = 5;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };

    // Longitudinal I-beam top & bottom chords along front, center, and rear lines
    for (const cz of [frontZ, centerZ, rearZ]) {
      const topFlange = this._makeBox(width + 0.12, 0.06, 0.18, steelMat);
      topFlange.position.set(0, -0.18, cz);
      addFrameMesh(topFlange);

      const botChord = this._makeBox(width + 0.08, 0.08, 0.16, steelMat);
      botChord.position.set(0, -0.72, cz);
      addFrameMesh(botChord);
    }

    // Open-bay transverse I-beams, vertical web posts & diagonal spider-truss bracing
    const halfSpan = width * 0.5 - 0.6;
    const diagHorizLen = Math.hypot(bayStep, depth * 0.82);
    const diagHorizAngle = Math.atan2(depth * 0.82, bayStep);
    const diagHorizGeo = this._track(new THREE.BoxGeometry(diagHorizLen, 0.06, 0.08));

    const diagVertLen = Math.hypot(bayStep, 0.52);
    const diagVertAngle = Math.atan2(0.52, bayStep);
    const diagVertGeo = this._track(new THREE.BoxGeometry(diagVertLen, 0.06, 0.08));

    const crossTopGeo = this._track(new THREE.BoxGeometry(0.14, 0.12, depth + 0.16));
    const crossBotGeo = this._track(new THREE.BoxGeometry(0.12, 0.09, depth - 0.15));
    const webPostGeo = this._track(new THREE.BoxGeometry(0.10, 0.50, 0.10));

    for (let x = -halfSpan; x <= halfSpan + 0.05; x += bayStep) {
      const crossTop = new THREE.Mesh(crossTopGeo, steelMat);
      crossTop.position.set(x, -0.19, centerZ);
      addFrameMesh(crossTop);

      const crossBot = new THREE.Mesh(crossBotGeo, steelMat);
      crossBot.position.set(x, -0.72, centerZ);
      addFrameMesh(crossBot);

      for (const pz of [frontZ, rearZ]) {
        const post = new THREE.Mesh(webPostGeo, steelMat);
        post.position.set(x, -0.45, pz);
        addFrameMesh(post);
      }

      if (x + bayStep <= halfSpan + 0.1) {
        const midX = x + bayStep * 0.5;
        // Horizontal spider-truss X-brace directly visible through glass floor
        for (const sign of [-1, 1]) {
          const brace = new THREE.Mesh(diagHorizGeo, steelMat);
          brace.position.set(midX, -0.24, centerZ);
          brace.rotation.y = sign * diagHorizAngle;
          addFrameMesh(brace);
        }

        // Front & rear side elevation diagonal truss struts
        const sideSign = Math.round(x / bayStep) % 2 === 0 ? 1 : -1;
        for (const pz of [frontZ, rearZ]) {
          const vDiag = new THREE.Mesh(diagVertGeo, steelMat);
          vDiag.position.set(midX, -0.45, pz);
          vDiag.rotation.z = sideSign * diagVertAngle;
          addFrameMesh(vDiag);
        }
      }
    }

    // Subtle glowing architectural LED edge-strip accent bars along perimeter rim
    const ledColor = theme?.accentGlow || '#38bdf8';
    const ledMat = this._track(new THREE.MeshStandardMaterial({
      color: ledColor,
      emissive: new THREE.Color(ledColor),
      emissiveIntensity: 1.35,
      roughness: 0.25,
      metalness: 0.2,
    }));
    for (const lz of [frontZ + 0.05, rearZ - 0.05]) {
      const ledStrip = this._makeBox(width + 0.14, 0.032, 0.045, ledMat);
      ledStrip.position.set(0, -0.075, lz);
      ledStrip.renderOrder = 6;
      group.add(ledStrip);
    }
  }

  _buildWaterPlane(group, y, z, width, depth, theme, opacity = 0.88) {
    const waterSet = getWaterNormalTexture(Math.max(6, Math.round(width / 3)), Math.max(2, Math.round(depth / 3)));
    const waterGeo = this._track(new THREE.PlaneGeometry(width, depth));
    waterGeo.rotateX(-Math.PI / 2);

    const waterMat = this._track(new THREE.MeshStandardMaterial({
      map: waterSet.map,
      normalMap: waterSet.normalMap,
      normalScale: new THREE.Vector2(0.42, 0.42),
      color: theme.waterColor,
      emissive: new THREE.Color(theme.waterEmissive),
      emissiveIntensity: 0.24,
      roughness: 0.28,
      metalness: 0.42,
      transparent: opacity < 1,
      opacity,
    }));

    const mesh = new THREE.Mesh(waterGeo, waterMat);
    mesh.position.set(0, y, z);
    mesh.receiveShadow = true;
    group.add(mesh);
    this._waterMeshes.push({ mesh, normalMap: waterSet.normalMap, map: waterSet.map });
    return mesh;
  }

  // ==================== ARCHETYPE 1: MONUMENT / STONE BRIDGE & REFLECTING POOL ====================
  _buildMonumentDiorama(group, stageDef, _layer, _layerIdx, theme) {
    const id = stageDef.id;
    const isMarble = id === 'dc_lincoln' || id === 'athens_acropolis' || id === 'liberty_ny' || id === 'gateway_arch';
    const isSteelBridge = id === 'golden_gate' || id === 'paris_eiffel' || id === 'sydney_harbour';

    const W = 36;
    const D = 4.4;

    const cobble = getCobblestoneTexture(11, 2);
    const marble = getMarbleTravertineTexture(9, 2);
    const brick = getTerracottaBrickTexture(10, 2);
    const fluted = getFlutedColumnTexture(2, 2);
    const roofSet = getTerracottaRoofTexture(4, 2);
    const steel = getSteelTrussTexture(6, 1);

    const deckSet = isMarble ? marble : cobble;
    const deckMat = this._track(new THREE.MeshStandardMaterial({
      map: deckSet.map,
      bumpMap: deckSet.bumpMap,
      bumpScale: 0.105,
      roughnessMap: deckSet.roughnessMap,
      roughness: 0.84,
      metalness: 0.08,
    }));

    // Main fighting bridge/plaza deck (top surface at y = 0)
    const deck = this._makeBox(W, 0.42, D, deckMat);
    deck.position.set(0, -0.21, 0.15);
    deck.receiveShadow = true;
    group.add(deck);

    // Optional wet reflecting-pool sheen across fighting floor (dc_lincoln, new_orleans, etc.)
    if (stageDef.hasWaterFloor) {
      this._buildWaterPlane(group, 0.008, 0.15, W - 0.8, D - 0.55, theme, 0.34);
    }

    // Subtle flush inlaid stone & bronze floor medallions / border inlays
    const inlayMat = this._track(new THREE.MeshStandardMaterial({
      color: isMarble ? '#d4b475' : '#8b7355',
      roughness: 0.42,
      metalness: 0.35,
    }));
    for (const mx of [-7.2, 0, 7.2]) {
      const ringGeo = this._track(new THREE.RingGeometry(0.72, 0.88, 16));
      ringGeo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, inlayMat);
      ring.position.set(mx, 0.005, 0.15);
      ring.receiveShadow = true;
      group.add(ring);
    }

    const wallMat = this._track(new THREE.MeshStandardMaterial({
      map: brick.map,
      bumpMap: brick.bumpMap,
      bumpScale: 0.095,
      roughness: 0.9,
      color: isMarble ? '#cfc3b4' : '#ffffff',
    }));

    const pierMat = this._track(new THREE.MeshStandardMaterial({
      map: marble.map,
      bumpMap: marble.bumpMap,
      bumpScale: 0.095,
      roughness: 0.80,
    }));

    const darkRecessMat = this._track(new THREE.MeshStandardMaterial({
      color: '#1b1418',
      roughness: 0.96,
    }));

    // Sculpted beveled curbstone trim & recessed carved fascia panels along front lip
    this._buildDeckCurbAndFascia(group, W, D, pierMat, wallMat, { bayStep: 3.0 });

    // Recessed brick/stone masonry bridge arches directly under the fighting deck
    const archBack = this._makeBox(W - 0.4, 1.45, 2.8, darkRecessMat);
    archBack.position.set(0, -1.18, -0.15);
    group.add(archBack);

    const archSpan = 3.0;
    for (let px = -15.0; px <= 15.0; px += archSpan) {
      // Buttress pier & stepped base
      const pier = this._makeBox(0.76, 1.85, 1.15, pierMat);
      pier.position.set(px, -1.12, 1.88);
      pier.castShadow = true;
      pier.receiveShadow = true;
      group.add(pier);

      const pierCap = this._makeBox(0.90, 0.16, 1.28, pierMat);
      pierCap.position.set(px, -0.42, 1.90);
      group.add(pierCap);

      // Stepped stone arch spandrels spanning between piers
      if (px < 15.0) {
        const midX = px + archSpan * 0.5;
        const lintel = this._makeBox(archSpan - 0.68, 0.28, 0.68, wallMat);
        lintel.position.set(midX, -0.56, 1.92);
        lintel.castShadow = true;
        lintel.receiveShadow = true;
        group.add(lintel);

        // Stepped haunch blocks forming recessed arch curve
        for (const side of [-1, 1]) {
          const haunchA = this._makeBox(0.58, 0.32, 0.64, wallMat);
          haunchA.position.set(midX + side * 0.86, -0.78, 1.90);
          group.add(haunchA);
          const haunchB = this._makeBox(0.38, 0.34, 0.62, wallMat);
          haunchB.position.set(midX + side * 0.96, -1.04, 1.88);
          group.add(haunchB);
        }

        // Recessed masonry arch backwall visible inside the opening
        const innerBrick = this._makeBox(archSpan - 0.9, 1.15, 0.4, wallMat);
        innerBrick.position.set(midX, -1.12, 1.32);
        innerBrick.receiveShadow = true;
        group.add(innerBrick);
      }
    }

    // Carved stone side steps descending toward the water on outer flanks
    for (const sx of [-12.6, 12.6]) {
      for (let st = 0; st < 4; st++) {
        const step = this._makeBox(2.4, 0.22, 0.36, pierMat);
        step.position.set(sx, -0.18 - st * 0.22, 2.52 + st * 0.30);
        step.castShadow = true;
        step.receiveShadow = true;
        group.add(step);
      }
      for (const side of [-1.25, 1.25]) {
        const cheek = this._makeBox(0.24, 0.78, 1.28, pierMat);
        cheek.position.set(sx + side, -0.45, 2.95);
        cheek.castShadow = true;
        group.add(cheek);
      }
    }

    // Ornate iron railing balusters between carved stone pillars with warm glowing lanterns on top
    const ironMat = this._track(new THREE.MeshStandardMaterial({
      color: '#1e1c24',
      roughness: 0.42,
      metalness: 0.78,
    }));
    const rearRailZ = -1.88;
    const topIronRail = this._makeBox(W, 0.08, 0.14, ironMat);
    topIronRail.position.set(0, 0.76, rearRailZ);
    topIronRail.castShadow = true;
    group.add(topIronRail);

    const midIronRail = this._makeBox(W, 0.05, 0.10, ironMat);
    midIronRail.position.set(0, 0.42, rearRailZ);
    group.add(midIronRail);

    for (let bx = -16.8; bx <= 16.8; bx += 0.45) {
      const baluster = this._makeBox(0.06, 0.72, 0.06, ironMat);
      baluster.position.set(bx, 0.38, rearRailZ);
      baluster.castShadow = true;
      group.add(baluster);
    }

    const pillarXs = [-14.4, -10.8, -7.2, -3.6, 0, 3.6, 7.2, 10.8, 14.4];
    for (let i = 0; i < pillarXs.length; i++) {
      const px = pillarXs[i];
      const pillar = this._makeBox(0.36, 0.94, 0.36, pierMat);
      pillar.position.set(px, 0.47, rearRailZ);
      pillar.castShadow = true;
      group.add(pillar);

      const cap = this._makeBox(0.46, 0.10, 0.46, pierMat);
      cap.position.set(px, 0.96, rearRailZ);
      group.add(cap);

      // Mount warm glowing lanterns on alternating stone pillars (lighted on key positions)
      if (i % 2 === 0 || Math.abs(px) <= 4) {
        const addLight = i % 2 === 0;
        this._buildStreetLantern(group, px, rearRailZ, 0.98, theme, addLight, 0.95);
      }
    }

    // Carved stone flower planters flanking the plaza
    const treePal = id === 'dc_lincoln' || id === 'mt_fuji' ? 'blossom' : id === 'gettysburg' ? 'autumn' : 'cypress';
    for (const px of [-12.6, -5.4, 5.4, 12.6]) {
      this._buildStonePlanter(group, px, 0, -1.52, pierMat, treePal);
    }

    // Low foreground corner stone bollards (blur into creamy Octopath foreground bokeh)
    for (const bx of [-13.5, -8.5, -3.5, 3.5, 8.5, 13.5]) {
      const bollard = this._makeBox(0.34, 0.42, 0.34, pierMat);
      bollard.position.set(bx, 0.16, 2.22);
      bollard.castShadow = true;
      group.add(bollard);
    }

    // Wide shimmering water canal / reflecting pool in foreground & behind the bridge (58 units wide)
    this._buildWaterPlane(group, -0.88, 6.2, 58, 9.0, theme, 0.92);
    this._buildWaterPlane(group, -0.90, -6.6, 58, 10.5, theme, 0.90);

    // Stage-specific iconic 3D miniature mid-ground architecture (cleanly at z < -3.0)
    if (id === 'dc_lincoln' || id === 'athens_acropolis') {
      const colMat = this._track(new THREE.MeshStandardMaterial({
        map: fluted.map,
        bumpMap: fluted.bumpMap,
        bumpScale: 0.08,
        roughness: 0.72,
      }));
      const colGeo = this._track(new THREE.CylinderGeometry(0.26, 0.30, 3.9, 12));
      const plinth = this._makeBox(16.8, 0.85, 3.2, pierMat);
      plinth.position.set(0, 0.32, -6.6);
      plinth.receiveShadow = true;
      group.add(plinth);

      for (let cx = -7.2; cx <= 7.2; cx += 1.44) {
        const cMesh = new THREE.Mesh(colGeo, colMat);
        cMesh.position.set(cx, 2.7, -5.5);
        cMesh.castShadow = true;
        group.add(cMesh);
      }

      const entab = this._makeBox(17.2, 0.84, 3.4, pierMat);
      entab.position.set(0, 5.05, -6.5);
      entab.castShadow = true;
      group.add(entab);

      // Stepped classical pediment cap
      const pedA = this._makeBox(13.0, 0.42, 3.0, pierMat);
      pedA.position.set(0, 5.68, -6.5);
      group.add(pedA);
      const pedB = this._makeBox(7.8, 0.38, 2.8, pierMat);
      pedB.position.set(0, 6.06, -6.5);
      group.add(pedB);

      // Warm golden uplight strip along colonnade base
      const uplightMat = this._track(new THREE.MeshBasicMaterial({ color: theme.lanternColor }));
      const uplight = this._makeBox(14.8, 0.08, 0.14, uplightMat);
      uplight.position.set(0, 0.78, -5.05);
      group.add(uplight);

      // Flanking classical terrace wings spread outward (±12.2, ±15.2)
      for (const wx of [-12.6, 12.6]) {
        const wing = this._makeBox(4.4, 2.8, 2.6, wallMat);
        wing.position.set(wx, 1.0, -7.8);
        wing.castShadow = true;
        group.add(wing);
        const wingCap = this._makeBox(4.8, 0.36, 2.9, pierMat);
        wingCap.position.set(wx, 2.55, -7.8);
        group.add(wingCap);
      }
    } else if (isSteelBridge) {
      const towerColor = id === 'golden_gate' ? '#c2412d' : id === 'paris_eiffel' ? '#8c6a4a' : '#64748b';
      const steelMat = this._track(new THREE.MeshStandardMaterial({
        map: steel.map,
        bumpMap: steel.bumpMap,
        bumpScale: 0.08,
        color: towerColor,
        roughness: 0.52,
        metalness: 0.65,
      }));
      const beaconMat = this._track(new THREE.MeshBasicMaterial({ color: '#ff5533' }));
      for (const tx of [-9.6, 9.6]) {
        const legL = this._makeBox(0.60, 7.2, 0.60, steelMat);
        legL.position.set(tx - 0.95, 3.1, -4.2);
        legL.castShadow = true;
        group.add(legL);
        const legR = this._makeBox(0.60, 7.2, 0.60, steelMat);
        legR.position.set(tx + 0.95, 3.1, -4.2);
        legR.castShadow = true;
        group.add(legR);
        const braceTop = this._makeBox(2.5, 0.52, 0.65, steelMat);
        braceTop.position.set(tx, 5.7, -4.2);
        group.add(braceTop);
        const midBrace = this._makeBox(2.4, 0.40, 0.55, steelMat);
        midBrace.position.set(tx, 3.1, -4.2);
        group.add(midBrace);

        // Aviation beacon lights atop bridge towers
        const beacon = this._makeBox(0.22, 0.22, 0.22, beaconMat);
        beacon.position.set(tx, 6.85, -4.2);
        group.add(beacon);
      }
      // Suspension main cable span across towers
      const cable = this._makeBox(34, 0.14, 0.14, steelMat);
      cable.position.set(0, 6.2, -4.2);
      group.add(cable);
    } else {
      // Octopath-style warm brick/travertine townhouses, colonnade arches, hanging iron signs & roofs
      const glassSet = getLanternGlassTexture();
      const winMat = this._track(new THREE.MeshStandardMaterial({
        map: glassSet.map,
        emissive: new THREE.Color('#ffaa33'),
        emissiveMap: glassSet.emissiveMap,
        emissiveIntensity: 2.3,
        roughness: 0.3,
      }));
      const roofMat = this._track(new THREE.MeshStandardMaterial({
        map: roofSet.map,
        bumpMap: roofSet.bumpMap,
        bumpScale: 0.09,
        roughness: 0.84,
      }));
      const bldgs = [
        { x: -14.8, w: 3.8, h: 4.2, z: -6.4 },
        { x: -10.2, w: 3.6, h: 3.9, z: -5.8 },
        { x: -5.4, w: 4.0, h: 4.8, z: -6.4 },
        { x: 0.0, w: 4.4, h: 4.3, z: -6.8 },
        { x: 5.4, w: 4.0, h: 5.0, z: -6.2 },
        { x: 10.4, w: 3.7, h: 4.1, z: -5.9 },
        { x: 14.9, w: 3.8, h: 4.5, z: -6.5 },
      ];
      for (let bi = 0; bi < bldgs.length; bi++) {
        const b = bldgs[bi];
        const body = this._makeBox(b.w, b.h, 2.8, wallMat);
        body.position.set(b.x, b.h * 0.5 - 0.3, b.z);
        body.castShadow = true;
        body.receiveShadow = true;
        group.add(body);

        // Terraced pitched terracotta roof layers
        const roof = this._makeBox(b.w + 0.45, 0.58, 3.1, roofMat);
        roof.position.set(b.x, b.h - 0.02, b.z);
        roof.castShadow = true;
        group.add(roof);
        const ridge = this._makeBox(b.w * 0.72, 0.42, 2.2, roofMat);
        ridge.position.set(b.x, b.h + 0.44, b.z);
        group.add(ridge);

        // Glowing warm mullioned windows across building facade
        for (let wy = 1.05; wy < b.h - 0.55; wy += 1.25) {
          for (let wx = -b.w * 0.28; wx <= b.w * 0.28 + 0.01; wx += b.w * 0.28) {
            const win = this._makeBox(0.55, 0.72, 0.08, winMat);
            win.position.set(b.x + wx, wy, b.z + 1.41);
            group.add(win);
          }
        }

        // Hanging wrought-iron tavern/guild sign on alternating facades
        if (bi % 2 === 0) {
          const bracket = this._makeBox(0.55, 0.06, 0.06, ironMat);
          bracket.position.set(b.x + b.w * 0.42, 2.1, b.z + 1.55);
          group.add(bracket);
          const sign = this._makeBox(0.46, 0.36, 0.06, winMat);
          sign.position.set(b.x + b.w * 0.48, 1.85, b.z + 1.55);
          group.add(sign);
        }
      }
    }

    // Spread multi-layered pixel trees cleanly outward behind rear railing (z < -3.0)
    this._buildPixelTree(-15.6, -0.2, -3.6, treePal, 1.22);
    this._buildPixelTree(-12.2, 0, -3.1, treePal, 1.15);
    this._buildPixelTree(-8.8, -0.25, -4.4, treePal, 1.32);
    this._buildPixelTree(8.8, -0.25, -4.4, treePal, 1.30);
    this._buildPixelTree(12.2, 0, -3.1, treePal, 1.15);
    this._buildPixelTree(15.6, -0.2, -3.6, treePal, 1.22);
  }

  // ==================== ARCHETYPE 2: HIGHWAY MULTI-LAYER DIORAMA ====================
  _buildHighwayDiorama(group, stageDef, layer, layerIdx, theme) {
    const isGlass = stageDef.material === 'glass' || /GLASS/i.test(layer?.name || '');
    const W = 38;
    const D = 4.6;

    const asphalt = getHighwayAsphaltTexture(9, 1);
    const concrete = getConcreteBarrierTexture(8, 1);
    const steel = getSteelTrussTexture(8, 1);
    const glassTex = getGlassDeckTexture(9, 2);

    const asphaltMat = this._track(new THREE.MeshStandardMaterial({
      map: asphalt.map,
      bumpMap: asphalt.bumpMap,
      bumpScale: 0.095,
      roughnessMap: asphalt.roughnessMap,
      roughness: 0.86,
      metalness: 0.08,
    }));

    const deckMat = isGlass
      ? this._makeGlassSkywalkMaterial(glassTex)
      : asphaltMat;

    const concreteMat = this._track(new THREE.MeshStandardMaterial({
      map: concrete.map,
      bumpMap: concrete.bumpMap,
      bumpScale: 0.085,
      roughness: 0.9,
    }));

    const steelMat = this._track(new THREE.MeshStandardMaterial({
      map: steel.map,
      bumpMap: steel.bumpMap,
      bumpScale: 0.075,
      color: '#475569',
      roughness: 0.52,
      metalness: 0.70,
    }));

    // Main highway overpass / skywalk deck (top surface at y = 0)
    const deck = this._makeBox(W, isGlass ? 0.08 : 0.38, D, deckMat);
    deck.position.set(0, isGlass ? -0.04 : -0.19, 0.15);
    deck.receiveShadow = true;
    if (isGlass) {
      deck.renderOrder = 10;
    }
    group.add(deck);

    if (isGlass) {
      // Open architectural steel I-beam & diagonal spider-truss frame underneath clear glass
      this._buildGlassSkywalkStructure(group, W, D, steelMat, theme);
    } else {
      // Sculpted curb & concrete box-girder fascia underneath
      this._buildDeckCurbAndFascia(group, W, D, concreteMat, steelMat, {
        bayStep: 3.8,
        hasRearCurb: false,
      });

      // Trapezoidal stepped concrete support box-girder spine underneath deck
      const boxGirderUpper = this._makeBox(W, 0.44, 3.6, concreteMat);
      boxGirderUpper.position.set(0, -0.60, 0.15);
      group.add(boxGirderUpper);
      const boxGirderLower = this._makeBox(W, 0.42, 2.6, steelMat);
      boxGirderLower.position.set(0, -1.02, 0.15);
      group.add(boxGirderLower);

      // Transverse steel bridge expansion joints flush across road surface
      const jointMat = this._track(new THREE.MeshStandardMaterial({
        color: '#2b3240',
        roughness: 0.35,
        metalness: 0.82,
      }));
      for (const jx of [-13.5, -4.5, 4.5, 13.5]) {
        const joint = this._makeBox(0.18, 0.014, D - 0.25, jointMat);
        joint.position.set(jx, 0.004, 0.15);
        joint.receiveShadow = true;
        group.add(joint);
      }

      // Glowing amber & white road reflector studs ("cat's eyes") along lane markings
      const amberStudMat = this._track(new THREE.MeshBasicMaterial({ color: '#fbbf24' }));
      const whiteStudMat = this._track(new THREE.MeshBasicMaterial({ color: '#f8fafc' }));
      for (let sx = -16.2; sx <= 16.2; sx += 1.8) {
        // Center double-yellow amber cat's eyes
        const aStud = this._makeBox(0.10, 0.025, 0.08, amberStudMat);
        aStud.position.set(sx, 0.012, 0.15);
        group.add(aStud);
        // Flanking lane-divider white cat's eyes
        for (const lz of [-0.95, 1.25]) {
          const wStud = this._makeBox(0.09, 0.022, 0.07, whiteStudMat);
          wStud.position.set(sx + 0.9, 0.011, lz);
          group.add(wStud);
        }
      }
    }

    // Sculpted 2-tier sloped concrete Jersey barrier along rear (z = -1.96) + hazard reflectors
    const jerseyBase = this._makeBox(W, 0.26, 0.56, concreteMat);
    jerseyBase.position.set(0, 0.13, -1.96);
    jerseyBase.castShadow = true;
    jerseyBase.receiveShadow = true;
    group.add(jerseyBase);

    const jerseyWall = this._makeBox(W, 0.48, 0.28, concreteMat);
    jerseyWall.position.set(0, 0.46, -1.96);
    jerseyWall.castShadow = true;
    jerseyWall.receiveShadow = true;
    group.add(jerseyWall);

    const hazardAmberMat = this._track(new THREE.MeshBasicMaterial({ color: '#ff9500' }));
    const hazardRedMat = this._track(new THREE.MeshBasicMaterial({ color: '#ff3b30' }));
    for (let rx = -17.0; rx <= 17.0; rx += 2.0) {
      const refMat = Math.abs(Math.round(rx / 2)) % 2 === 0 ? hazardAmberMat : hazardRedMat;
      const ref = this._makeBox(0.16, 0.10, 0.06, refMat);
      ref.position.set(rx, 0.52, -1.80);
      group.add(ref);
    }

    // Low foreground concrete & steel curb barrier (skipped on transparent glass skywalk)
    if (!isGlass) {
      const fgCurb = this._makeBox(W, 0.20, 0.24, concreteMat);
      fgCurb.position.set(0, 0.08, 2.38);
      group.add(fgCurb);
      const fgSteel = this._makeBox(W, 0.08, 0.14, steelMat);
      fgSteel.position.set(0, 0.21, 2.38);
      group.add(fgSteel);
    }

    // Crisp glowing cantilevered highway light poles along rear barrier
    const lampXs = [-14.5, -8.5, -2.8, 2.8, 8.5, 14.5];
    for (const lx of lampXs) {
      const poleGeo = this._track(new THREE.CylinderGeometry(0.06, 0.09, 3.2, 8));
      const pole = new THREE.Mesh(poleGeo, steelMat);
      pole.position.set(lx, 1.85, -2.18);
      pole.castShadow = true;
      group.add(pole);

      const arm = this._makeBox(0.09, 0.09, 0.95, steelMat);
      arm.position.set(lx, 3.42, -1.75);
      arm.rotation.x = -0.18;
      group.add(arm);

      const head = this._makeBox(0.32, 0.10, 0.44, steelMat);
      head.position.set(lx, 3.50, -1.32);
      group.add(head);

      const bulbMat = this._track(new THREE.MeshBasicMaterial({ color: theme.lanternColor }));
      const bulb = this._makeBox(0.24, 0.05, 0.34, bulbMat);
      bulb.position.set(lx, 3.44, -1.32);
      group.add(bulb);

      if (Math.abs(lx) < 10) {
        this._lanterns.push({
          position: new THREE.Vector3(lx, 3.2, -1.2),
          range: 8.5,
          baseIntensity: theme.lanternIntensity * 0.95,
          phase: lx * 0.5,
          mat: null,
        });
      }
    }

    // Overhead green freeway gantry signs with open steel truss (recessed at y = 3.75, z = -4.8)
    const [routeLabel, exitLabel] = getHighwayRouteLabels(stageDef);
    const gantrySignSet = getHighwayGantrySignTexture(routeLabel, exitLabel);
    const gantryMat = this._track(new THREE.MeshStandardMaterial({
      map: gantrySignSet.map,
      emissive: new THREE.Color('#34d399'),
      emissiveMap: gantrySignSet.emissiveMap,
      emissiveIntensity: 0.56,
      roughness: 0.4,
      metalness: 0.25,
    }));

    const gantryY = 3.75;
    const gantryZ = -4.8;
    for (const gx of [-11.5, 11.5]) {
      const upright = this._makeBox(0.32, 4.9, 0.32, steelMat);
      upright.position.set(gx, 1.85, gantryZ);
      upright.castShadow = true;
      group.add(upright);
      const foot = this._makeBox(0.68, 0.45, 0.68, concreteMat);
      foot.position.set(gx, -0.55, gantryZ);
      group.add(foot);
    }

    // Open steel Warren-truss bridge frame (top & bottom horizontal rails + diagonal cross-braces)
    const trussSpanLen = 23.4;
    const trussHalfH = 0.34;
    for (const railY of [gantryY + trussHalfH, gantryY - trussHalfH]) {
      const rail = this._makeBox(trussSpanLen, 0.10, 0.32, steelMat);
      rail.position.set(0, railY, gantryZ);
      rail.castShadow = true;
      group.add(rail);
    }
    const trussBay = 1.65;
    const trussDiagLen = Math.hypot(trussBay, trussHalfH * 2);
    const trussDiagAngle = Math.atan2(trussHalfH * 2, trussBay);
    const trussDiagGeo = this._track(new THREE.BoxGeometry(trussDiagLen, 0.065, 0.22));
    const trussPostGeo = this._track(new THREE.BoxGeometry(0.075, trussHalfH * 2, 0.24));
    for (let tx = -11.55, ti = 0; tx < 11.5; tx += trussBay, ti++) {
      const post = new THREE.Mesh(trussPostGeo, steelMat);
      post.position.set(tx, gantryY, gantryZ);
      group.add(post);

      const diag = new THREE.Mesh(trussDiagGeo, steelMat);
      diag.position.set(tx + trussBay * 0.5, gantryY, gantryZ);
      diag.rotation.z = (ti % 2 === 0 ? 1 : -1) * trussDiagAngle;
      group.add(diag);
    }

    // Realistic-proportion highway signs (3.4 x 1.25) cleanly below top HUD HP bars
    for (const sx of [-3.8, 3.8]) {
      const signBack = this._makeBox(3.4, 1.25, 0.12, steelMat);
      signBack.position.set(sx, gantryY, gantryZ + 0.22);
      group.add(signBack);
      const signFaceGeo = this._track(new THREE.PlaneGeometry(3.26, 1.14));
      const signFace = new THREE.Mesh(signFaceGeo, gantryMat);
      signFace.position.set(sx, gantryY, gantryZ + 0.29);
      group.add(signFace);
    }

    // Cylindrical concrete viaduct piers & flared hammerhead pier caps underneath
    const cylPierGeo = this._track(new THREE.CylinderGeometry(0.60, 0.72, 7.6, 12));
    for (const px of [-14.0, -7.0, 0, 7.0, 14.0]) {
      const pier = new THREE.Mesh(cylPierGeo, concreteMat);
      pier.position.set(px, -4.75, -0.2);
      pier.castShadow = true;
      pier.receiveShadow = true;
      group.add(pier);

      const pierCap = this._makeBox(1.85, 0.52, 2.6, concreteMat);
      pierCap.position.set(px, -1.32, 0.05);
      group.add(pierCap);
    }

    // If on a lower layer (L1 / L0 underpass), add wider overhead highway deck slab casting shadow
    if ((layer?.level ?? 0) <= 1 && (stageDef.layers?.length || 1) > 1) {
      const upperDeck = this._makeBox(W + 2, 0.65, 5.4, concreteMat);
      upperDeck.position.set(0, 5.8, -4.4);
      upperDeck.castShadow = true;
      group.add(upperDeck);
    }

    // Multi-level mid/background highway flyover decks (56 units wide) + Sculpted 3D Traffic Cars!
    // (Close-up foreground lane removed so blurry cars never cross the camera lens)
    const totalLayers = stageDef.layers?.length || 1;
    const remainingBelow = Math.max(1, totalLayers - 1 - layerIdx);
    const laneConfigs = [
      { y: -1.35, z: -4.2, dir: 1, spd: 0.085 },
      { y: -2.05, z: -6.4, dir: -1, spd: 0.11 },
      { y: -2.75, z: -8.8, dir: 1, spd: 0.095 },
    ];
    if (remainingBelow >= 2) {
      laneConfigs.push({ y: -3.45, z: -11.0, dir: -1, spd: 0.078 });
    }

    for (const lc of laneConfigs) {
      const roadSlab = this._makeBox(56, 0.28, 1.65, asphaltMat);
      roadSlab.position.set(0, lc.y - 0.14, lc.z);
      roadSlab.receiveShadow = true;
      group.add(roadSlab);
    }
    this._buildTraffic(group, laneConfigs);

    // Stepped multi-tier architectural city skyscrapers with curtain-wall facade textures
    const isNeonCity = stageDef.id === 'tokyo_shibuya'
      || stageDef.id === 'times_square'
      || stageDef.id === 'vegas_strip'
      || stageDef.id === 'seoul_gangnam'
      || stageDef.id === 'miami_glades';
    const facadeSet = getCityFacadeTexture(isNeonCity ? 'neon' : 'classic');
    const towerMat = this._track(new THREE.MeshStandardMaterial({
      map: facadeSet.map,
      bumpMap: facadeSet.bumpMap,
      bumpScale: 0.08,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: facadeSet.emissiveMap,
      emissiveIntensity: isNeonCity ? 1.15 : 0.88,
      roughness: 0.45,
      metalness: 0.38,
    }));
    const parapetMat = this._track(new THREE.MeshStandardMaterial({
      color: isNeonCity ? '#1f2937' : '#334155',
      roughness: 0.72,
      metalness: 0.35,
    }));
    const neonStripColors = ['#ec4899', '#22d3ee', '#f59e0b', '#a855f7'];
    const neonMats = neonStripColors.map((col) => this._track(new THREE.MeshStandardMaterial({
      color: col,
      emissive: new THREE.Color(col),
      emissiveIntensity: 1.55,
      roughness: 0.25,
    })));

    const towers = [
      [-16.4, 8.8, -12.6, 2.7], [-13.1, 7.6, -11.6, 2.4], [-9.7, 9.2, -13.2, 2.5],
      [9.7, 9.0, -13.2, 2.5], [13.1, 7.9, -11.6, 2.4], [16.4, 8.6, -12.6, 2.7],
    ];
    for (let ti = 0; ti < towers.length; ti++) {
      const [tx, th, tz, tw] = towers[ti];
      const baseTopY = th - 3.8;
      // Main tower shaft
      const shaft = this._makeBox(tw, th, 2.4, towerMat);
      shaft.position.set(tx, th * 0.5 - 3.8, tz);
      group.add(shaft);

      // Lower parapet crown around main shaft setback
      const shaftParapet = this._makeBox(tw + 0.14, 0.18, 2.52, parapetMat);
      shaftParapet.position.set(tx, baseTopY + 0.08, tz);
      group.add(shaftParapet);

      // Recessed upper penthouse setback tier
      const phH = 1.85 + (ti % 3) * 0.45;
      const phW = tw * 0.68;
      const phD = 1.65;
      const penthouse = this._makeBox(phW, phH, phD, towerMat);
      penthouse.position.set(tx, baseTopY + phH * 0.5 + 0.12, tz);
      group.add(penthouse);

      const roofY = baseTopY + phH + 0.12;
      const roofParapet = this._makeBox(phW + 0.12, 0.16, phD + 0.12, parapetMat);
      roofParapet.position.set(tx, roofY + 0.06, tz);
      group.add(roofParapet);

      // Rooftop HVAC mechanical units
      for (const hx of [-phW * 0.24, phW * 0.22]) {
        const hvac = this._makeBox(0.38, 0.26, 0.42, parapetMat);
        hvac.position.set(tx + hx, roofY + 0.22, tz + 0.15);
        group.add(hvac);
      }

      // Twin slender rooftop spires + subtle aviation beacons
      for (const sx of [-phW * 0.28, phW * 0.28]) {
        const spireH = sx < 0 ? 1.15 : 0.85;
        const spire = this._makeBox(0.07, spireH, 0.07, steelMat);
        spire.position.set(tx + sx, roofY + spireH * 0.5 + 0.12, tz - 0.15);
        group.add(spire);
        const beacon = this._makeBox(0.11, 0.11, 0.11, hazardRedMat);
        beacon.position.set(tx + sx, roofY + spireH + 0.16, tz - 0.15);
        group.add(beacon);
      }

      // Crisp glowing neon signage strips on Shibuya / Times Square / Vegas / Seoul / Miami stages
      if (isNeonCity) {
        const signMat = neonMats[ti % neonMats.length];
        const lowerSign = this._makeBox(tw * 0.84, 0.16, 0.08, signMat);
        lowerSign.position.set(tx, baseTopY - 0.55, tz + 1.24);
        group.add(lowerSign);

        const upperSign = this._makeBox(phW * 0.82, 0.14, 0.08, neonMats[(ti + 1) % neonMats.length]);
        upperSign.position.set(tx, roofY - 0.35, tz + phD * 0.5 + 0.04);
        group.add(upperSign);
      }
    }
  }

  // Sculpted animated 3D miniature cars, 6 per lane across a wide 52-unit span. Every car shares one
  // InstancedMesh per material, all driven by a single instance matrix buffer.
  _buildTraffic(group, laneConfigs) {
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const wheelXZ = [[-0.35, -0.22], [-0.35, 0.22], [0.35, -0.22], [0.35, 0.22]];
    const lampZ = [-0.15, 0.15];
    const tireGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.07, 10).rotateX(Math.PI / 2);
    const wheelWellGeo = box(0.24, 0.12, 0.10);
    const headGeo = box(0.05, 0.06, 0.10);
    const tailGeo = box(0.05, 0.06, 0.12);

    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.56 });
    const layers = [
      // Lower chassis, sloped hood & trunk, roof cap (tinted per car)
      [bodyMat, [
        [box(1.10, 0.16, 0.48), 0, 0.19, 0],
        [box(0.36, 0.11, 0.44), 0.35, 0.23, 0, 0, 0, -0.14],
        [box(0.24, 0.12, 0.44), -0.40, 0.24, 0, 0, 0, 0.09],
        [box(0.36, 0.035, 0.39), -0.05, 0.425, 0],
      ]],
      // Undercarriage & wheel-arch recesses
      [new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72, metalness: 0.35 }), [
        [box(1.16, 0.07, 0.48), 0, 0.09, 0],
        ...wheelXZ.map(([x, z]) => [wheelWellGeo, x, 0.14, z * 0.92]),
      ]],
      // Tinted glass greenhouse: cabin, windshield, rear glass
      [new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.12, metalness: 0.85 }), [
        [box(0.46, 0.16, 0.40), -0.04, 0.34, 0],
        [box(0.22, 0.15, 0.38), 0.18, 0.32, 0, 0, 0, -0.58],
        [box(0.20, 0.15, 0.38), -0.26, 0.32, 0, 0, 0, 0.52],
      ]],
      // Side metallic beltline trim
      [new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.25, metalness: 0.88 }), [
        [box(0.94, 0.024, 0.50), 0, 0.18, 0],
      ]],
      [new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.88, metalness: 0.08 }),
        wheelXZ.map(([x, z]) => [tireGeo, x, 0.105, z])],
      [new THREE.MeshBasicMaterial({ color: '#fff7cc' }), lampZ.map((z) => [headGeo, 0.56, 0.19, z])],
      [new THREE.MeshBasicMaterial({ color: '#ff3355' }), lampZ.map((z) => [tailGeo, -0.57, 0.21, z])],
      // Soft additive headlight cone
      [new THREE.MeshBasicMaterial({
        map: getHeadlightConeTexture(),
        color: '#fff4cc',
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }), [
        [new THREE.PlaneGeometry(1.15, 0.46).rotateX(-Math.PI / 2), 1.16, 0.055, 0],
      ]],
    ];

    const carsPerLane = 6;
    const count = laneConfigs.length * carsPerLane;
    const matrices = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16);
    matrices.setUsage(THREE.DynamicDrawUsage);
    this._trafficMatrices = matrices;

    const bodyColors = ['#e2e8f0', '#94a3b8', '#ef4444', '#3b82f6', '#f59e0b'].map((c) => new THREE.Color(c));
    const carColors = [];
    const m = new THREE.Matrix4();
    laneConfigs.forEach((lc, li) => {
      for (let c = 0; c < carsPerLane; c++) {
        const x = -24 + c * 8.6 + li * 2.3;
        m.makeRotationY(lc.dir < 0 ? Math.PI : 0).setPosition(x, lc.y, lc.z);
        m.toArray(matrices.array, this._trafficCars.length * 16);
        carColors.push(bodyColors[(li + c) % bodyColors.length]);
        this._trafficCars.push({ x, dir: lc.dir, speed: lc.spd, span: 26 });
      }
    });

    for (const [mat, parts] of layers) {
      const mesh = this._track(new THREE.InstancedMesh(this._track(mergeParts(parts)), this._track(mat), count));
      mesh.instanceMatrix = matrices;
      mesh.frustumCulled = false; // three caches instance bounds, and the cars move
      if (mat === bodyMat) carColors.forEach((col, i) => mesh.setColorAt(i, col));
      group.add(mesh);
    }
  }

  // ==================== ARCHETYPE 3: CANYON / DAM / NATURAL PARK DIORAMA ====================
  _buildCanyonDiorama(group, stageDef, layer, _layerIdx, theme) {
    const id = stageDef.id;
    const isTurbine = layer?.imgKey === 'hoover_turbine';
    const isGlass = stageDef.material === 'glass' || /GLASS/i.test(layer?.name || '');
    const isBoardwalk = id === 'yellowstone' || id === 'mt_fuji' || id === 'niagara_falls';

    const W = 36;
    const D = 4.4;

    const concrete = getConcreteBarrierTexture(8, 2);
    const timber = getTimberPlankTexture(10, 2);
    const glassTex = getGlassDeckTexture(9, 2);
    const cobble = getCobblestoneTexture(10, 2);
    const steel = getSteelTrussTexture(7, 1);

    const deckSet = isBoardwalk ? timber : (id === 'great_wall' || id === 'machu_picchu') ? cobble : concrete;
    const deckMat = isGlass
      ? this._makeGlassSkywalkMaterial(glassTex)
      : this._track(new THREE.MeshStandardMaterial({
          map: deckSet.map,
          bumpMap: deckSet.bumpMap,
          bumpScale: 0.10,
          roughnessMap: deckSet.roughnessMap,
          roughness: 0.85,
          metalness: 0.08,
          color: id === 'giza_pyramids' ? '#e7c288' : id === 'grand_canyon' ? '#c86d49' : '#ffffff',
        }));

    const deck = this._makeBox(W, isGlass ? 0.08 : 0.42, D, deckMat);
    deck.position.set(0, isGlass ? -0.04 : -0.21, 0.15);
    deck.receiveShadow = true;
    if (isGlass) {
      deck.renderOrder = 10;
    }
    group.add(deck);

    if (stageDef.hasWaterFloor) {
      this._buildWaterPlane(group, 0.008, 0.15, W - 0.8, D - 0.55, theme, 0.34);
    }

    const cliffColor = id === 'grand_canyon' ? '#a64d32' : id === 'giza_pyramids' ? '#c99b5b' : '#574a44';
    const cliffMat = this._track(new THREE.MeshStandardMaterial({
      map: concrete.map,
      bumpMap: concrete.bumpMap,
      bumpScale: 0.095,
      color: cliffColor,
      roughness: 0.94,
    }));
    const timberMat = this._track(new THREE.MeshStandardMaterial({
      map: timber.map,
      bumpMap: timber.bumpMap,
      bumpScale: 0.09,
      roughness: 0.88,
    }));
    const ironMat = this._track(new THREE.MeshStandardMaterial({
      color: '#27272a',
      roughness: 0.45,
      metalness: 0.78,
    }));
    const steelMat = this._track(new THREE.MeshStandardMaterial({
      map: steel.map,
      bumpMap: steel.bumpMap,
      bumpScale: 0.08,
      color: '#475569',
      roughness: 0.48,
      metalness: 0.72,
    }));

    if (isGlass) {
      // Open architectural steel I-beam & diagonal spider-truss frame under clear canyon skywalk
      this._buildGlassSkywalkStructure(group, W, D, steelMat, theme);
    } else {
      const trimMat = isTurbine ? steelMat : isBoardwalk ? timberMat : cliffMat;
      this._buildDeckCurbAndFascia(group, W, D, trimMat, cliffMat, { bayStep: 3.6 });

      // Canyon / dam cliff apron below deck
      const apron = this._makeBox(W - 0.3, 1.95, 3.8, cliffMat);
      apron.position.set(0, -1.38, 0.1);
      group.add(apron);

      // Timber cross-beams with iron bolt heads underneath OR mossy stone cliff buttresses
      for (let bx = -16.2; bx <= 16.2; bx += 1.8) {
        const beam = this._makeBox(0.24, 0.24, D + 0.34, isTurbine ? steelMat : timberMat);
        beam.position.set(bx, -0.34, 0.15);
        beam.castShadow = true;
        group.add(beam);

        const bolt = this._makeBox(0.10, 0.10, 0.08, ironMat);
        bolt.position.set(bx, -0.34, D * 0.5 + 0.33);
        group.add(bolt);
      }

      // Weathered mossy rocks along cliff ledges & flanking deck edges
      const mossMat = this._track(new THREE.MeshStandardMaterial({
        color: '#4f6d3a',
        roughness: 0.92,
      }));
      if (!isTurbine) {
        for (const rx of [-15.2, -11.4, -7.8, 7.8, 11.4, 15.2]) {
          const rock = this._makeBox(1.4, 0.65, 0.85, cliffMat);
          rock.position.set(rx, -0.45, 2.38);
          rock.rotation.y = rx * 0.12;
          group.add(rock);
          const mossCap = this._makeBox(1.15, 0.16, 0.68, mossMat);
          mossCap.position.set(rx, -0.10, 2.38);
          group.add(mossCap);
        }
      }
    }

    // Wooden rope-post railings (or steel catwalk safety railing in Hoover Turbine Hall)
    const ropeMat = this._track(new THREE.MeshStandardMaterial({
      color: isTurbine ? '#eab308' : '#b48a5a',
      roughness: isTurbine ? 0.45 : 0.92,
      metalness: isTurbine ? 0.45 : 0.02,
    }));
    const rearZ = -1.86;
    for (let px = -16.2; px <= 16.2; px += 1.8) {
      const post = this._makeBox(0.20, 0.80, 0.20, isTurbine ? steelMat : timberMat);
      post.position.set(px, 0.40, rearZ);
      post.castShadow = true;
      group.add(post);

      if (px < 16.2) {
        // Upper & lower sagged rope/safety rails
        const upperSpan = this._makeBox(1.82, 0.07, 0.07, ropeMat);
        upperSpan.position.set(px + 0.9, 0.68, rearZ);
        group.add(upperSpan);
        const lowerSpan = this._makeBox(1.82, 0.06, 0.06, ropeMat);
        lowerSpan.position.set(px + 0.9, 0.36, rearZ);
        group.add(lowerSpan);
      }
    }

    for (const lx of [-13.2, -7.8, -2.6, 2.6, 7.8, 13.2]) {
      this._buildStreetLantern(group, lx, -1.72, 0, theme, Math.abs(lx) < 10, 1.58);
    }

    if (isTurbine) {
      // Steel turbine catwalk grating apron & 5 spinning Hoover Dam hydro-turbines + rotating brass/steel dynamo rings!
      const brassMat = this._track(new THREE.MeshStandardMaterial({
        color: '#d97706',
        roughness: 0.32,
        metalness: 0.85,
      }));
      const housingMat = this._track(new THREE.MeshStandardMaterial({
        color: '#223842',
        roughness: 0.45,
        metalness: 0.75,
      }));
      const glowBladeMat = this._track(new THREE.MeshStandardMaterial({
        color: '#34f5c5',
        emissive: new THREE.Color('#14b8a6'),
        emissiveIntensity: 2.8,
        roughness: 0.2,
      }));

      for (let i = 0; i < 5; i++) {
        const tx = -10.8 + i * 5.4;
        const housingGeo = this._track(new THREE.CylinderGeometry(1.22, 1.32, 1.25, 16));
        const housing = new THREE.Mesh(housingGeo, housingMat);
        housing.position.set(tx, 0.62, -4.2);
        housing.castShadow = true;
        group.add(housing);

        // Rotating inner glowing turbine rotor
        const rotorGroup = new THREE.Group();
        rotorGroup.position.set(tx, 1.42, -3.65);
        for (let k = 0; k < 6; k++) {
          const spoke = this._makeBox(1.55, 0.14, 0.12, glowBladeMat);
          spoke.rotation.z = (k * Math.PI) / 3;
          rotorGroup.add(spoke);
        }
        group.add(rotorGroup);
        this._turbines.push({ group: rotorGroup, speed: 0.08 + i * 0.014 });

        // Outer counter-rotating brass/steel dynamo stator ring
        const ringGroup = new THREE.Group();
        ringGroup.position.set(tx, 1.42, -3.82);
        const dynamoRingGeo = this._track(new THREE.TorusGeometry(0.98, 0.085, 8, 20));
        const dynamoRing = new THREE.Mesh(dynamoRingGeo, brassMat);
        ringGroup.add(dynamoRing);
        for (let b = 0; b < 8; b++) {
          const ang = (b * Math.PI) / 4;
          const lug = this._makeBox(0.16, 0.16, 0.14, steelMat);
          lug.position.set(Math.cos(ang) * 0.98, Math.sin(ang) * 0.98, 0);
          ringGroup.add(lug);
        }
        group.add(ringGroup);
        this._turbines.push({ group: ringGroup, speed: -(0.045 + i * 0.008) });
      }
    } else if (id === 'yellowstone' || id === 'hoover_dam' || id === 'niagara_falls') {
      // Wide shimmering Prismatic hot-spring pool / reservoir / waterfall plunge pool (56 units)
      this._buildWaterPlane(group, -0.48, -6.2, 56, 9.0, theme, 0.92);
      this._buildWaterPlane(group, -0.78, 5.8, 56, 8.2, theme, 0.90);
    }

    // Flanking stepped rocky canyon terraces / sandstone monoliths spread outward (±8.5 to ±16.5)
    const terraces = [
      [-15.8, 3.6, -5.2, 4.4, 3.6],
      [-11.2, 2.7, -7.0, 4.4, 3.2],
      [-7.6, 2.1, -9.2, 4.6, 3.0],
      [7.6, 2.2, -9.0, 4.5, 3.0],
      [11.4, 2.9, -6.8, 4.4, 3.2],
      [15.8, 3.8, -5.2, 4.4, 3.6],
    ];
    for (const [tx, th, tz, tw, td] of terraces) {
      const slab = this._makeBox(tw, th, td, cliffMat);
      slab.position.set(tx, th * 0.5 - 0.5, tz);
      slab.castShadow = true;
      slab.receiveShadow = true;
      group.add(slab);
    }

    if (id === 'mt_fuji' || id === 'yellowstone' || id === 'machu_picchu' || id === 'rio_corcovado') {
      const folKey = id === 'mt_fuji' ? 'blossom' : 'cypress';
      this._buildPixelTree(-15.0, 0, -3.4, folKey, 1.25);
      this._buildPixelTree(-11.4, 0, -3.0, folKey, 1.18);
      this._buildPixelTree(11.4, 0, -3.0, folKey, 1.18);
      this._buildPixelTree(15.0, 0, -3.4, folKey, 1.25);
    }
  }

  // ==================== ARCHETYPE 4: POLAR VILLAGE DIORAMA ====================
  _buildPolarDiorama(group, stageDef, layer, _layerIdx, theme) {
    const isNorth = stageDef?.isPolar === 'north' || stageDef?.id === 'north_pole';
    const isTurbine = layer?.imgKey === 'hoover_turbine';

    if (isTurbine) {
      // Santa's Toy Factory Turbine Hall (L0)
      this._buildCanyonDiorama(group, stageDef, layer, 1, theme);
      return;
    }

    const W = 36;
    const D = 4.4;

    const snow = getSnowIceTexture(10, 2);
    const timber = getTimberPlankTexture(10, 2);
    const roofSet = getTerracottaRoofTexture(4, 2);
    const glassSet = getLanternGlassTexture();

    const deckSet = isNorth ? timber : snow;
    const deckMat = this._track(new THREE.MeshStandardMaterial({
      map: deckSet.map,
      bumpMap: deckSet.bumpMap,
      bumpScale: 0.095,
      roughnessMap: deckSet.roughnessMap,
      roughness: isNorth ? 0.78 : 0.42,
      metalness: isNorth ? 0.06 : 0.22,
    }));

    const deck = this._makeBox(W, 0.44, D, deckMat);
    deck.position.set(0, -0.22, 0.15);
    deck.receiveShadow = true;
    group.add(deck);

    const snowMat = this._track(new THREE.MeshStandardMaterial({
      map: snow.map,
      bumpMap: snow.bumpMap,
      bumpScale: 0.085,
      roughness: 0.55,
      metalness: 0.12,
    }));
    const timberMat = this._track(new THREE.MeshStandardMaterial({
      map: timber.map,
      bumpMap: timber.bumpMap,
      bumpScale: 0.09,
      roughness: 0.85,
    }));

    this._buildDeckCurbAndFascia(group, W, D, isNorth ? timberMat : snowMat, snowMat, { bayStep: 3.6 });

    // Snowdrifts & glacial ice shelf edge along front apron
    const apron = this._makeBox(W - 0.2, 1.85, 3.8, snowMat);
    apron.position.set(0, -1.35, 0.15);
    group.add(apron);

    // Hanging translucent glacial icicles along the front overhang lip
    const icicleMat = this._track(new THREE.MeshStandardMaterial({
      color: '#cfefff',
      emissive: new THREE.Color('#0c4a6e'),
      emissiveIntensity: 0.25,
      roughness: 0.18,
      metalness: 0.15,
    }));
    for (let ix = -16.5; ix <= 16.5; ix += 1.1) {
      const len = 0.34 + (Math.abs(Math.sin(ix * 2.3)) * 0.45);
      const icicleGeo = this._track(new THREE.ConeGeometry(0.11, len, 5));
      const icicle = new THREE.Mesh(icicleGeo, icicleMat);
      icicle.rotation.x = Math.PI;
      icicle.position.set(ix, -0.48 - len * 0.5, D * 0.5 + 0.18);
      group.add(icicle);
    }

    // Wooden rope-post railings along rear edge (z = -1.86)
    const ropeMat = this._track(new THREE.MeshStandardMaterial({
      color: isNorth ? '#c28d53' : '#7dd3fc',
      roughness: 0.85,
    }));
    for (let px = -16.2; px <= 16.2; px += 1.8) {
      const post = this._makeBox(0.20, 0.78, 0.20, isNorth ? timberMat : snowMat);
      post.position.set(px, 0.39, -1.86);
      post.castShadow = true;
      group.add(post);
      if (px < 16.2) {
        const rail = this._makeBox(1.82, 0.07, 0.07, ropeMat);
        rail.position.set(px + 0.9, 0.65, -1.86);
        group.add(rail);
      }
    }

    // Wide shimmering icy polar sea below (58 units wide)
    this._buildWaterPlane(group, -0.98, 6.2, 58, 9.0, theme, 0.92);
    this._buildWaterPlane(group, -0.98, -6.6, 58, 10.5, theme, 0.90);

    // Warm festive lanterns contrasting amber gold against twilight ice blue
    for (const lx of [-13.5, -8.0, -2.7, 2.7, 8.0, 13.5]) {
      this._buildStreetLantern(group, lx, -1.68, 0, theme, Math.abs(lx) < 10, 1.68);
    }

    // Wide Aurora Borealis / Australis animated shader ribbons across the polar sky
    const auroraMat = this._track(createAuroraShaderMaterial(isNorth));
    this._auroraMaterials.push(auroraMat);
    for (let r = 0; r < 2; r++) {
      const ribbonGeo = this._track(new THREE.PlaneGeometry(48, 5.4, 36, 4));
      const ribbon = new THREE.Mesh(ribbonGeo, auroraMat);
      ribbon.position.set(r === 0 ? -1.5 : 1.5, 5.2 + r * 1.2, -11.5 - r * 2.2);
      ribbon.rotation.x = 0.25;
      group.add(ribbon);
    }

    if (isNorth) {
      // Cozy timber Santa workshop lodges with glowing warm amber windows & snow-capped roofs
      const winMat = this._track(new THREE.MeshStandardMaterial({
        map: glassSet.map,
        emissive: new THREE.Color('#ffaa33'),
        emissiveMap: glassSet.emissiveMap,
        emissiveIntensity: 3.0,
      }));
      const snowRoofMat = this._track(new THREE.MeshStandardMaterial({
        map: snow.map,
        roughness: 0.6,
      }));
      const trimRoofMat = this._track(new THREE.MeshStandardMaterial({
        map: roofSet.map,
        color: '#b91c1c',
        roughness: 0.8,
      }));

      for (const [cx, cw, ch, cz] of [
        [-13.8, 3.4, 2.7, -5.6],
        [-7.2, 3.2, 2.6, -5.2],
        [0, 4.0, 3.2, -6.6],
        [7.2, 3.4, 2.8, -5.2],
        [13.8, 3.4, 2.7, -5.6],
      ]) {
        const body = this._makeBox(cw, ch, 2.4, timberMat);
        body.position.set(cx, ch * 0.5 - 0.1, cz);
        body.castShadow = true;
        group.add(body);

        const roof = this._makeBox(cw + 0.45, 0.55, 2.75, trimRoofMat);
        roof.position.set(cx, ch + 0.15, cz);
        group.add(roof);

        const cap = this._makeBox(cw + 0.5, 0.22, 2.8, snowRoofMat);
        cap.position.set(cx, ch + 0.48, cz);
        group.add(cap);

        for (const wx of [-cw * 0.25, cw * 0.25]) {
          const win = this._makeBox(0.65, 0.72, 0.1, winMat);
          win.position.set(cx + wx, 1.15, cz + 1.22);
          group.add(win);
        }
      }
    } else {
      // Antarctica jagged glacial ice spires spread wide across horizon
      const iceMat = this._track(new THREE.MeshStandardMaterial({
        map: snow.map,
        color: '#bae6fd',
        emissive: new THREE.Color('#0c4a6e'),
        emissiveIntensity: 0.35,
        roughness: 0.24,
        metalness: 0.18,
      }));
      const spireGeo = this._track(new THREE.ConeGeometry(1.15, 4.6, 5));
      for (const [ix, ih, iz] of [
        [-15.2, 1.15, -5.2], [-10.8, 1.35, -6.4], [-6.2, 1.1, -5.4],
        [6.2, 1.15, -5.6], [10.8, 1.3, -6.4], [15.2, 1.1, -5.2],
      ]) {
        const s = new THREE.Mesh(spireGeo, iceMat);
        s.scale.set(1, ih, 1);
        s.position.set(ix, 1.6 * ih, iz);
        s.castShadow = true;
        group.add(s);
      }
    }

    // Snow-laden multi-layered 3D pixel pine trees spread outward
    this._buildPixelTree(-15.6, -0.1, -3.4, 'snowPine', 1.22);
    this._buildPixelTree(-11.4, 0, -3.1, 'snowPine', 1.15);
    this._buildPixelTree(-4.6, -0.2, -4.2, 'snowPine', 0.98);
    this._buildPixelTree(4.6, -0.2, -4.2, 'snowPine', 0.98);
    this._buildPixelTree(11.4, 0, -3.1, 'snowPine', 1.15);
    this._buildPixelTree(15.6, -0.1, -3.4, 'snowPine', 1.22);
  }

  _buildGeyserRig(group) {
    const gGroup = new THREE.Group();
    gGroup.visible = false;
    const plumeMat = this._track(new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    const colGeo = this._track(new THREE.CylinderGeometry(0.32, 0.58, 5.2, 10, 1, true));
    const col = new THREE.Mesh(colGeo, plumeMat);
    col.position.y = 2.6;
    gGroup.add(col);
    group.add(gGroup);
    this._geyserGroup = gGroup;
  }

  _buildAtmosphericMotes(group, stageDef, theme) {
    const isPolar = !!stageDef.isPolar;
    const isBlossom = stageDef.id === 'dc_lincoln' || stageDef.id === 'mt_fuji';
    const count = isPolar ? 210 : 110;

    const positions = new Float32Array(count * 3);
    this._moteSeeds = [];
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 36;
      const y = Math.random() * 6.0 + 0.2;
      const z = (Math.random() - 0.5) * 11.0 - 1.5;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this._moteSeeds.push({
        vx: (isPolar ? 0.012 : isBlossom ? -0.018 : 0.006) + (Math.random() - 0.5) * 0.008,
        vy: isPolar ? -0.024 - Math.random() * 0.016 : isBlossom ? -0.012 - Math.random() * 0.01 : 0.005 + Math.random() * 0.008,
        phase: Math.random() * 6.28,
      });
    }

    const geo = this._track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const color = isPolar ? '#e0f2fe' : isBlossom ? '#fbcfe8' : theme.sunColor;
    const mat = this._track(new THREE.PointsMaterial({
      color,
      size: isPolar ? 0.12 : isBlossom ? 0.14 : 0.10,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));

    const pts = new THREE.Points(geo, mat);
    group.add(pts);
    this._moteSystem = pts;
  }

  // Drifting warm lanterns / fireflies positioned cleanly behind fighting plane (z < -3.2)
  _buildDriftingLanterns(group, _stageDef, theme) {
    const orbMat = this._track(new THREE.MeshBasicMaterial({
      color: theme.lanternColor,
      transparent: true,
      opacity: 0.85,
    }));
    const orbGeo = this._track(new THREE.BoxGeometry(0.11, 0.14, 0.11));

    for (let i = 0; i < 14; i++) {
      const orb = new THREE.Mesh(orbGeo, orbMat);
      const baseX = -15.5 + (i / 13) * 31.0;
      const baseY = 1.2 + (i % 4) * 0.85;
      const baseZ = -3.4 - (i % 5) * 1.1;
      orb.position.set(baseX, baseY, baseZ);
      group.add(orb);
      this._driftingOrbs.push({
        mesh: orb,
        baseX,
        baseY,
        phase: i * 1.37,
        ampX: 0.35 + (i % 3) * 0.12,
        ampY: 0.22 + (i % 2) * 0.10,
      });
    }
  }

  _updateCamera(camera, stageCtrl, superFreeze, superOwner) {
    const camX = Number.isFinite(camera?.x) ? camera.x : STAGE_W * 0.5;
    const camY = Number.isFinite(camera?.y) ? camera.y : GAME_H * 0.5;
    const zoom = Math.max(0.85, Math.min(1.45, camera?.zoom || 1.04));

    const freezeActive = (superFreeze > 0 || (camera?.superFreeze || 0) > 0) && (superOwner || camera?.superOwner);
    const owner = superOwner || camera?.superOwner;
    this._superFreezeSmooth += ((freezeActive ? 1 : 0) - this._superFreezeSmooth) * 0.24;
    this.postProcess.setSuperFreeze(this._superFreezeSmooth);

    let targetX = toWorldX(camX);
    let targetY = 1.28 + ((GAME_H * 0.5) - camY) * SCALE * 0.38;
    let camWorldZ = 12.4 / zoom;
    let camWorldY = 3.45 + ((GAME_H * 0.5) - camY) * SCALE * 0.35;

    if (freezeActive && owner) {
      targetX = toWorldX(owner.x);
      targetY = Math.max(0.85, toWorldY(owner.y - 54));
      camWorldZ = 8.8;
      camWorldY = targetY + 1.15;
    }

    // Subtle downward plunge during deck layer-break transitions
    if (stageCtrl?.transition?.active) {
      const prog = stageCtrl.transition.timer / Math.max(1, stageCtrl.transition.duration);
      const plunge = Math.sin(prog * Math.PI) * 0.9;
      targetY -= plunge * 0.4;
      camWorldY += plunge * 0.3;
    }

    // Screen shake support (handles either explicit shakeX/shakeY or Camera.shakeTime/shakeMag)
    let sx = 0;
    let sy = 0;
    if (Number.isFinite(camera?.shakeX) || Number.isFinite(camera?.shakeY)) {
      sx = (camera.shakeX || 0) * SCALE;
      sy = (camera.shakeY || 0) * SCALE;
    } else if ((camera?.shakeTime || 0) > 0 && (camera?.shakeMag || 0) > 0) {
      sx = (Math.random() - 0.5) * 2 * camera.shakeMag * SCALE;
      sy = (Math.random() - 0.5) * 2 * camera.shakeMag * SCALE;
    }

    const lerpRate = freezeActive ? 0.28 : 0.18;
    this._camPos.lerp(new THREE.Vector3(targetX, camWorldY, camWorldZ), lerpRate);
    this._camTarget.lerp(new THREE.Vector3(targetX, targetY, 0), lerpRate);

    this.camera.position.set(this._camPos.x + sx, this._camPos.y + sy, this._camPos.z);
    this.camera.lookAt(this._camTarget.x + sx * 0.5, this._camTarget.y + sy * 0.5, 0);
    this.camera.updateMatrixWorld();
  }

  // Redraw and re-upload a fighter's sprite only when its pose has changed. Returns false if there is no sprite.
  _refreshFighterTexture(slot, f, frame, getFighterCanvas) {
    const signature = getPoseSignature(f);
    const age = Math.abs(frame - slot.drawnFrame);
    const maxAge = CONTINUOUS_POSES.has(f.state) ? 1 : HELD_POSE_REFRESH_FRAMES;
    if (slot.fighter === f && slot.signature === signature && age < maxAge) return true;

    const srcCanvas = getFighterCanvas(f, frame);
    if (!srcCanvas) return false;

    if (slot.canvas.width !== srcCanvas.width || slot.canvas.height !== srcCanvas.height) {
      slot.canvas.width = srcCanvas.width || 160;
      slot.canvas.height = srcCanvas.height || 160;
      slot.ctx.imageSmoothingEnabled = false;
    }
    slot.ctx.clearRect(0, 0, slot.canvas.width, slot.canvas.height);
    slot.ctx.drawImage(srcCanvas, 0, 0);
    slot.tex.needsUpdate = true;
    slot.fighter = f;
    slot.signature = signature;
    slot.drawnFrame = frame;
    return true;
  }

  _updateFighterBillboards(fighters, frame, getFighterCanvas) {
    for (let i = 0; i < 2; i++) {
      const slot = this._fighterSlots[i];
      const f = fighters?.[i];
      if (!f || typeof getFighterCanvas !== 'function') {
        slot.mesh.visible = false;
        continue;
      }

      if (!this._refreshFighterTexture(slot, f, frame, getFighterCanvas)) {
        slot.mesh.visible = false;
        continue;
      }

      const fx = toWorldX(f.x);
      const fy = toWorldY(f.y);
      const zOff = i === 0 ? 0.03 : -0.01;
      slot.mesh.position.set(fx, fy, zOff);
      slot.mesh.scale.x = (f.facing || 1) >= 0 ? 1 : -1;

      // Dynamic lighting flash on parry, hit, or super art (kept below bloom threshold so sprites stay legible)
      const isParry = (f.parryFlash || 0) > 0;
      const isHit = (f.hitFlash || 0) > 0;
      const isSuper = f.state === FIGHTER_STATES.SUPER;
      if (isParry) {
        slot.mat.emissive.set('#60a5fa');
        slot.mat.emissiveIntensity = 0.42;
      } else if (isHit) {
        slot.mat.emissive.set('#ffd4a3');
        slot.mat.emissiveIntensity = 0.24 * Math.min(1, f.hitFlash / 6);
      } else if (isSuper) {
        slot.mat.emissive.set(f.palette?.accent || '#fbbf24');
        slot.mat.emissiveIntensity = 0.22;
      } else {
        slot.mat.emissive.set('#000000');
        slot.mat.emissiveIntensity = 0;
      }

      slot.mesh.visible = true;
    }
  }

  _updateCombatLights(projectiles, fighters, superFreeze, superOwner) {
    const list = projectiles || [];
    for (let i = 0; i < 3; i++) {
      const pl = this._combatLights[i];
      const p = list[i];
      if (!p) {
        pl.intensity = 0;
        continue;
      }
      const px = toWorldX(p.x + (p.isSuperBeam ? (p.dir || 1) * (p.beamLen || 200) * 0.35 : 0));
      const py = Math.max(0.35, toWorldY(p.y));
      pl.position.set(px, py, 0.55);
      pl.color.set(p.color || '#38bdf8');
      pl.distance = p.isSuperBeam ? 12.0 : 6.5;
      pl.intensity = p.isSuperBeam ? 7.5 : 4.2;
    }

    const fxLight = this._combatLights[3];
    const parrying = fighters?.find((f) => (f?.parryFlash || 0) > 0);
    if (parrying) {
      fxLight.position.set(toWorldX(parrying.x), toWorldY(parrying.y - 54), 0.7);
      fxLight.color.set('#38bdf8');
      fxLight.distance = 7.0;
      fxLight.intensity = 6.0;
    } else if (superFreeze > 0 && superOwner) {
      fxLight.position.set(toWorldX(superOwner.x), toWorldY(superOwner.y - 58), 0.9);
      fxLight.color.set(superOwner.palette?.accent || '#fde047');
      fxLight.distance = 8.5;
      fxLight.intensity = 5.2;
    } else {
      fxLight.intensity = 0;
    }
  }

  // Point the capped light pool at the lanterns nearest the camera. Each light fades to zero as the first
  // unlit lantern draws level with it, so handing the light over never pops.
  _assignLanternLights() {
    const lanterns = this._lanterns;
    const pool = this._lanternPool;
    for (const l of lanterns) l.distance = Math.abs(l.position.x - this._camPos.x);
    lanterns.sort((a, b) => a.distance - b.distance);
    const cutoff = lanterns[pool.length]?.distance ?? Infinity;
    for (let i = pool.length; i < lanterns.length; i++) lanterns[i].lit = 0;
    for (let i = 0; i < pool.length; i++) {
      const light = pool[i];
      const l = lanterns[i];
      if (!l) {
        light.intensity = 0;
        continue;
      }
      light.position.copy(l.position);
      light.color.set(this._theme.lanternColor);
      light.distance = l.range;
      l.lit = Math.min(1, (cutoff - l.distance) / LANTERN_FADE);
      light.intensity = l.baseIntensity * l.flicker * l.lit;
    }
  }

  _animateDiorama(stageCtrl, frame) {
    const t = frame * 0.01667;

    // 1. Flickering warm amber lanterns
    for (const l of this._lanterns) {
      l.flicker = 0.88 + 0.12 * Math.sin(t * 7.3 + l.phase) * Math.cos(t * 3.1 + l.phase * 1.7);
    }
    this._assignLanternLights();
    for (const l of this._lanterns) {
      if (l.mat) l.mat.emissiveIntensity = (2.6 + (1 - l.lit) * UNLIT_GLASS_BOOST) * l.flicker;
    }

    // 2. Gently rippling reflective water planes
    for (let i = 0; i < this._waterMeshes.length; i++) {
      const w = this._waterMeshes[i];
      if (w.normalMap) {
        w.normalMap.offset.x = (t * 0.045 + i * 0.15) % 1;
        w.normalMap.offset.y = (t * 0.028) % 1;
      }
      if (w.map) {
        w.map.offset.x = (t * 0.025) % 1;
      }
    }

    // 3. Multi-lane animated highway traffic cars
    for (let i = 0; i < this._trafficCars.length; i++) {
      const car = this._trafficCars[i];
      car.x += car.dir * car.speed;
      if (Math.abs(car.x) > car.span && car.x * car.dir > 0) car.x = -car.dir * car.span;
      this._trafficMatrices.array[i * 16 + 12] = car.x;
    }
    if (this._trafficMatrices) this._trafficMatrices.needsUpdate = true;

    // 4. Spinning Hoover Dam / Santa Workshop hydro-turbines & dynamo rings
    for (const tb of this._turbines) {
      tb.group.rotation.z += tb.speed;
    }

    // 5. Shimmering Aurora ribbons on Polar stages
    for (const am of this._auroraMaterials) {
      am.uniforms.uTime.value = t;
    }

    // 6. Floating 3D dust motes / cherry petals / snow flurries
    if (this._moteSystem && this._moteSeeds.length) {
      const posAttr = this._moteSystem.geometry.getAttribute('position');
      const arr = posAttr.array;
      for (let i = 0; i < this._moteSeeds.length; i++) {
        const s = this._moteSeeds[i];
        const idx = i * 3;
        arr[idx] += s.vx + Math.sin(t * 1.6 + s.phase) * 0.005;
        arr[idx + 1] += s.vy;
        if (arr[idx] > 18.5) arr[idx] = -18.5;
        if (arr[idx] < -18.5) arr[idx] = 18.5;
        if (arr[idx + 1] > 6.2) arr[idx + 1] = 0.2;
        if (arr[idx + 1] < 0.1) arr[idx + 1] = 6.0;
      }
      posAttr.needsUpdate = true;
    }

    // 7. Drifting background lanterns / fireflies
    for (const orb of this._driftingOrbs) {
      orb.mesh.position.x = orb.baseX + Math.sin(t * 0.75 + orb.phase) * orb.ampX;
      orb.mesh.position.y = orb.baseY + Math.cos(t * 1.15 + orb.phase) * orb.ampY;
    }

    // 8. Geyser eruption plume
    if (this._geyserGroup && stageCtrl?.geyser) {
      const g = stageCtrl.geyser;
      const active = g.state === 'erupt' || g.state === 'rumble';
      this._geyserGroup.visible = active;
      if (active) {
        this._geyserGroup.position.set(toWorldX(g.x), 0, -0.2);
        const sy = g.state === 'erupt' ? 0.9 + Math.sin(t * 18) * 0.15 : 0.22;
        this._geyserGroup.scale.set(g.state === 'erupt' ? 1.0 : 0.55, sy, g.state === 'erupt' ? 1.0 : 0.55);
      }
    }

    // 9. Deck integrity warning glow near break
    if (this._crackLight && stageCtrl) {
      const ratio = stageCtrl.deckIntegrityRatio ?? 1;
      if (stageCtrl.canBreakDeck && ratio < 0.35) {
        this._crackLight.intensity = (Math.sin(t * 14) * 0.5 + 0.5) * 2.4;
      } else {
        this._crackLight.intensity = 0;
      }
    }
  }

  render({
    camera,
    fighters,
    projectiles,
    stageCtrl,
    frame = 0,
    superFreeze = 0,
    superOwner = null,
    getFighterCanvas = null,
  } = {}) {
    if (!this.ready || this._disposed) return;

    // Auto-sync stage/layer if StageController transitioned layers or changed stage
    if (stageCtrl?.def) {
      const wantId = stageCtrl.def.id;
      const wantLayer = stageCtrl.layerIndex ?? 0;
      if (wantId !== this._stageId || wantLayer !== this._layerIndex) {
        this._buildStage(stageCtrl.def, wantLayer);
      }
    } else if (this._pendingStage) {
      this._buildStage(...this._pendingStage);
    }

    // Late-bind backdrop texture if ASSETS.stages finished loading after setStage()
    if (!this._backdropBound && this._backdropMesh && this._backdropImgKey) {
      const img = ASSETS?.stages?.[this._backdropImgKey];
      if (img) {
        const tex = this._track(createBackdropTextureFromImage(img, this._backdropFilter));
        this._backdropMesh.material.map = tex;
        this._backdropMesh.material.color.set('#ffffff');
        this._backdropMesh.material.opacity = 0.92;
        this._backdropMesh.material.needsUpdate = true;
        this._backdropBound = true;
      }
    }

    this._updateCamera(camera, stageCtrl, superFreeze, superOwner);
    this._updateFighterBillboards(fighters, frame, getFighterCanvas);
    this._updateCombatLights(projectiles, fighters, superFreeze, superOwner);
    this._animateDiorama(stageCtrl, frame);

    this.postProcess.render();
  }

  projectToScreen(logicalX, logicalY) {
    if (!this.ready || this._disposed || !this.camera) {
      return { x: logicalX, y: logicalY };
    }
    this._projVec.set(toWorldX(logicalX), toWorldY(logicalY), 0);
    this._projVec.project(this.camera);
    return {
      x: (this._projVec.x * 0.5 + 0.5) * GAME_W,
      y: (-this._projVec.y * 0.5 + 0.5) * GAME_H,
    };
  }

  resize(w, h) {
    if (!this.ready || this._disposed) return;
    const width = Math.max(1, Math.round(w));
    const height = Math.max(1, Math.round(h));
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.postProcess.setSize(width, height);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._clearStage();

    if (this._fighterSlots) {
      for (const slot of this._fighterSlots) {
        this.scene?.remove(slot.mesh);
        slot.geo?.dispose?.();
        slot.mat?.dispose?.();
        slot.tex?.dispose?.();
      }
      this._fighterSlots = [];
    }

    this.postProcess?.dispose?.();
    this.renderer?.dispose?.();
    disposeAllHD2DTextures();
    this.ready = false;
  }
}
