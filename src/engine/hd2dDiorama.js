// Octopath Traveler II Style 3D Miniature Diorama Renderer (Three.js)
// Supports all 42 stages across 4 architectural diorama archetypes, dynamic combat PointLights,
// lit 16-bit sprite billboards with real shadow maps, and half-res tilt-shift + bloom post-processing.
// Archetype construction lives in hd2dArchetypes.js; post-processing lives in hd2dPostProcess.js.

import * as THREE from 'three';
import { GAME_W, GAME_H, STAGE_W, GROUND_Y, FIGHTER_STATES } from './constants.js';
import { ASSETS } from './assets.js';
import { disposeAllHD2DTextures } from './hd2dTextures.js';
import { HD2DPostProcessComposer } from './hd2dPostProcess.js';
import {
  SCALE,
  toWorldX,
  toWorldY,
  getStageTheme,
  createBackdropTextureFromImage,
} from './hd2dStageTheme.js';
import { attachDioramaArchetypes } from './hd2dArchetypes.js';

export { SCALE };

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

attachDioramaArchetypes(HD2DDioramaRenderer);
