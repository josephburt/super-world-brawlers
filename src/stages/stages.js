// 18 Iconic U.S. Battlegrounds across Highways, Monuments, Cities & National Parks!
// Every stage renders genuine 16-bit Capcom/SNK artwork + custom atmospheric grading + live hazards & multi-layer deck breaks!

import { STAGE_W, GROUND_Y, GAME_W, GAME_H, FIGHTER_STATES } from '../engine/constants.js';
import { ASSETS } from '../engine/assets.js';
import { GLOBAL_STAGES } from './globalStages.js';
import { drawFighter } from '../fighters/spriteRenderer.js';

const REF_BUF_SIZE = 160;
const refCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
if (refCanvas) {
  refCanvas.width = REF_BUF_SIZE;
  refCanvas.height = REF_BUF_SIZE;
}
const refCtx = refCanvas ? refCanvas.getContext('2d') : null;

export const STAGE_REGIONS = [
  'ALL',
  'POLAR',
  'HIGHWAYS',
  'MONUMENTS',
  'CITIES',
  'PARKS',
  'ASIA',
  'EUROPE',
  'WORLD',
  'BATTLEGROUNDS',
];

// Geographic World Map pin coordinates (percentage x: 0..100, y: 0..100 on equirectangular world map)
export const STAGE_MAP_COORDS = {
  north_pole:      { x: 35, y: 8 },
  antarctica:      { x: 35, y: 92 },
  dallas635:       { x: 22, y: 37 },
  la_pregerson:    { x: 15, y: 36 },
  atl_spaghetti:   { x: 26, y: 37 },
  miami_glades:    { x: 27, y: 42 },
  chicago_byrne:   { x: 25, y: 31 },
  dc_lincoln:      { x: 29, y: 34 },
  hoover_dam:      { x: 17, y: 35 },
  golden_gate:     { x: 14, y: 33 },
  mt_rushmore:     { x: 20, y: 29 },
  liberty_ny:      { x: 30, y: 32 },
  gateway_arch:    { x: 24, y: 34 },
  times_square:    { x: 31, y: 31 },
  vegas_strip:     { x: 16, y: 34 },
  new_orleans:     { x: 24, y: 40 },
  seattle_needle:  { x: 14, y: 26 },
  yellowstone:     { x: 18, y: 28 },
  grand_canyon:    { x: 18, y: 36 },
  niagara_falls:   { x: 28, y: 29 },
  gettysburg:      { x: 28, y: 33 },
  toronto_cn:      { x: 28, y: 27 },
  cdmx_periferico: { x: 21, y: 46 },
  machu_picchu:    { x: 28, y: 64 },
  rio_corcovado:   { x: 38, y: 68 },
  london_bridge:   { x: 48, y: 24 },
  paris_eiffel:    { x: 50, y: 27 },
  normandy_cliffs: { x: 48, y: 26 },
  waterloo:        { x: 51, y: 25 },
  swiss_alps:      { x: 52, y: 28 },
  rome_colosseum:  { x: 53, y: 31 },
  athens_acropolis:{ x: 56, y: 33 },
  thermopylae:     { x: 55, y: 32 },
  red_square:      { x: 60, y: 21 },
  giza_pyramids:   { x: 58, y: 40 },
  dubai_burj:      { x: 65, y: 42 },
  great_wall:      { x: 80, y: 31 },
  pyongyang_spire: { x: 84, y: 32 },
  seoul_gangnam:   { x: 85, y: 34 },
  tokyo_shibuya:   { x: 89, y: 35 },
  mt_fuji:         { x: 88, y: 36 },
  sydney_harbour:  { x: 91, y: 74 },
};

export const STAGES = [
  // ==================== MULTI-LAYER U.S. HIGHWAY INTERCHANGES (5) ====================
  {
    id: 'dallas635', name: 'DALLAS HIGH FIVE', region: 'HIGHWAYS',
    subtitle: 'I-635 / US-75 INTERCHANGE • DALLAS, TX',
    badge: '6 BREAKABLE LAYERS!', bgm: 'dallas635', material: 'concrete',
    thumb: './assets/stages/dallas_l5.png', thumbFilter: '',
    layers: [
      { level: 5, name: 'L5: SKYWAY RAMP (120 FT)', imgKey: 'dallas_l5', hp: 110, filter: '' },
      { level: 4, name: 'L4: EXPRESS FLYOVER (95 FT)', imgKey: 'dallas_l4', hp: 110, filter: '' },
      { level: 3, name: 'L3: SPAGHETTI STACK (70 FT)', imgKey: 'dallas_l3', hp: 110, filter: '' },
      { level: 2, name: 'L2: COMMUTER DECK (45 FT)', imgKey: 'dallas_l2', hp: 110, filter: '' },
      { level: 1, name: 'L1: UNDERPASS PILLARS (20 FT)', imgKey: 'dallas_l1', hp: 110, filter: '' },
      { level: 0, name: 'L0: STORM DRAIN VAULT (BASE)', imgKey: 'dallas_l0', hp: 0, filter: '' },
    ],
  },
  {
    id: 'la_pregerson', name: 'L.A. 4-LEVEL STACK', region: 'HIGHWAYS',
    subtitle: 'JUDGE PREGERSON I-105 / I-110 • LOS ANGELES, CA',
    badge: '4 BREAKABLE LAYERS!', bgm: 'dallas635', material: 'concrete',
    thumb: './assets/stages/dallas_l4.png', thumbFilter: 'hue-rotate(-14deg) saturate(1.25)',
    layers: [
      { level: 3, name: 'L3: HOV SKY EXPRESS (130 FT)', imgKey: 'dallas_l5', hp: 115, filter: 'hue-rotate(-14deg) saturate(1.25)' },
      { level: 2, name: 'L2: PALM SUNSET FLYOVER', imgKey: 'dallas_l3', hp: 115, filter: 'hue-rotate(-20deg) saturate(1.2)' },
      { level: 1, name: 'L1: METRO GREEN LINE DECK', imgKey: 'dallas_l2', hp: 115, filter: 'hue-rotate(15deg) saturate(1.15)' },
      { level: 0, name: 'L0: HARBOR FREEWAY UNDERPASS', imgKey: 'dallas_l0', hp: 0, filter: 'hue-rotate(-10deg) brightness(1.08)' },
    ],
  },
  {
    id: 'atl_spaghetti', name: 'SPAGHETTI JUNCTION', region: 'HIGHWAYS',
    subtitle: 'TOM MORELAND I-285 / I-85 • ATLANTA, GA',
    badge: '5 BREAKABLE LAYERS!', bgm: 'dallas635', material: 'concrete',
    thumb: './assets/stages/dallas_l3.png', thumbFilter: 'hue-rotate(24deg) saturate(1.15)',
    layers: [
      { level: 4, name: 'L4: PERIMETER SKY RAMP', imgKey: 'dallas_l5', hp: 110, filter: 'hue-rotate(18deg) saturate(1.15)' },
      { level: 3, name: 'L3: PEACHTREE CURVE', imgKey: 'dallas_l4', hp: 110, filter: 'hue-rotate(25deg)' },
      { level: 2, name: 'L2: 5-STORY INTERCHANGE STACK', imgKey: 'dallas_l3', hp: 110, filter: 'hue-rotate(20deg) saturate(1.18)' },
      { level: 1, name: 'L1: DEKALB PILLAR DECK', imgKey: 'dallas_l1', hp: 110, filter: 'hue-rotate(12deg)' },
      { level: 0, name: 'L0: ATLANTA STORM TUNNEL', imgKey: 'dallas_l0', hp: 0, filter: 'hue-rotate(22deg)' },
    ],
  },
  {
    id: 'miami_glades', name: 'GOLDEN GLADES', region: 'HIGHWAYS',
    subtitle: 'I-95 / TURNPIKE INTERCHANGE • MIAMI, FL',
    badge: '3 BREAKABLE LAYERS!', bgm: 'golden_gate', material: 'concrete',
    thumb: './assets/stages/dallas_l3.png', thumbFilter: 'hue-rotate(-38deg) saturate(1.45)',
    layers: [
      { level: 2, name: 'L2: VICE NEON FLYOVER', imgKey: 'dallas_l5', hp: 115, filter: 'hue-rotate(-35deg) saturate(1.4)' },
      { level: 1, name: 'L1: I-95 EXPRESS LANES', imgKey: 'dallas_l3', hp: 115, filter: 'hue-rotate(-40deg) saturate(1.45)' },
      { level: 0, name: 'L0: BISCAYNE RAIN UNDERPASS', imgKey: 'dallas_l0', hp: 0, filter: 'hue-rotate(-30deg) saturate(1.3)' },
    ],
  },
  {
    id: 'chicago_byrne', name: 'LOWER WACKER / BYRNE', region: 'HIGHWAYS',
    subtitle: 'I-90 / I-290 & LOWER WACKER • CHICAGO, IL',
    badge: '3 BREAKABLE LAYERS!', bgm: 'hoover_dam', material: 'concrete',
    thumb: './assets/stages/dallas_l0.png', thumbFilter: 'hue-rotate(16deg) contrast(1.12)',
    layers: [
      { level: 2, name: 'L2: WINDY CITY SKYWAY', imgKey: 'dallas_l5', hp: 115, filter: 'hue-rotate(165deg) saturate(0.85)' },
      { level: 1, name: 'L1: L-TRAIN OVERPASS', imgKey: 'dallas_l2', hp: 115, filter: 'hue-rotate(12deg) contrast(1.1)' },
      { level: 0, name: 'L0: LOWER WACKER DRIVE', imgKey: 'dallas_l0', hp: 0, filter: 'contrast(1.15) brightness(0.95)' },
    ],
  },

  // ==================== U.S. MONUMENTS & BRIDGES (6) ====================
  {
    id: 'dc_lincoln', name: 'LINCOLN MEMORIAL', region: 'MONUMENTS',
    subtitle: 'REFLECTING POOL & FOUNTAIN • WASHINGTON, D.C.',
    badge: 'WATER + CHERRY BLOSSOMS', bgm: 'dc_lincoln', material: 'concrete',
    hasWaterFloor: true, thumb: './assets/stages/dc_lincoln.png', thumbFilter: '',
    layers: [
      { level: 0, name: 'LINCOLN STEPS & REFLECTING POOL', imgKey: 'dc_lincoln', hp: 0, filter: '' },
    ],
  },
  {
    id: 'hoover_dam', name: 'HOOVER DAM', region: 'MONUMENTS',
    subtitle: 'BLACK CANYON • NEVADA / ARIZONA BORDER',
    badge: '3 BREAKABLE LAYERS!', bgm: 'hoover_dam', material: 'concrete',
    thumb: './assets/stages/hoover_crest.png', thumbFilter: '',
    layers: [
      { level: 2, name: 'L2: ART DECO DAM CREST', imgKey: 'hoover_crest', hp: 120, filter: '' },
      { level: 1, name: 'L1: SPILLWAY CHUTE', imgKey: 'hoover_spillway', hp: 120, filter: '' },
      { level: 0, name: 'L0: HYDRO TURBINE HALL', imgKey: 'hoover_turbine', hp: 0, filter: '' },
    ],
  },
  {
    id: 'golden_gate', name: 'GOLDEN GATE BRIDGE', region: 'MONUMENTS',
    subtitle: 'SUSPENSION BRIDGE • SAN FRANCISCO, CA',
    badge: '2 BREAKABLE LAYERS!', bgm: 'golden_gate', material: 'steel',
    thumb: './assets/stages/golden_gate.png', thumbFilter: '',
    layers: [
      { level: 1, name: 'L1: UPPER SUSPENSION DECK', imgKey: 'golden_gate', hp: 125, filter: '' },
      { level: 0, name: 'L0: KARL THE FOG CATWALK', imgKey: 'golden_gate_fog', hp: 0, filter: '' },
    ],
  },
  {
    id: 'mt_rushmore', name: 'MOUNT RUSHMORE', region: 'MONUMENTS',
    subtitle: 'BLACK HILLS GRANITE OVERLOOK • SOUTH DAKOTA',
    badge: 'SUNSET GRANITE PLAZA', bgm: 'dc_lincoln', material: 'concrete',
    thumb: './assets/stages/grand_canyon.png', thumbFilter: 'hue-rotate(15deg) saturate(0.88)',
    layers: [
      { level: 0, name: 'PRESIDENTIAL OVERLOOK DECK', imgKey: 'grand_canyon_floor', hp: 0, filter: 'hue-rotate(18deg) saturate(0.82) brightness(1.08)' },
    ],
  },
  {
    id: 'liberty_ny', name: 'STATUE OF LIBERTY', region: 'MONUMENTS',
    subtitle: 'LIBERTY ISLAND TORCH & HARBOR • NEW YORK, NY',
    badge: '2 BREAKABLE LAYERS!', bgm: 'dc_lincoln', material: 'steel',
    thumb: './assets/stages/dc_lincoln.png', thumbFilter: 'hue-rotate(140deg) saturate(1.1)',
    layers: [
      { level: 1, name: 'L1: COPPER CROWN BALCONY', imgKey: 'golden_gate', hp: 120, filter: 'hue-rotate(155deg) saturate(1.15)' },
      { level: 0, name: 'L0: LIBERTY HARBOR PLAZA', imgKey: 'dc_lincoln', hp: 0, filter: 'hue-rotate(145deg) saturate(1.05)' },
    ],
  },
  {
    id: 'gateway_arch', name: 'GATEWAY ARCH', region: 'MONUMENTS',
    subtitle: 'MISSISSIPPI RIVERFRONT • ST. LOUIS, MO',
    badge: '2 BREAKABLE LAYERS!', bgm: 'hoover_dam', material: 'glass',
    thumb: './assets/stages/grand_canyon.png', thumbFilter: 'hue-rotate(175deg) saturate(0.85)',
    layers: [
      { level: 1, name: 'L1: 630-FT OBSERVATION DECK', imgKey: 'grand_canyon', hp: 115, filter: 'hue-rotate(175deg) saturate(0.85)' },
      { level: 0, name: 'L0: MISSISSIPPI RIVER STEPS', imgKey: 'dc_lincoln', hp: 0, filter: 'hue-rotate(-12deg) contrast(1.06)' },
    ],
  },

  // ==================== FAMOUS U.S. CITIES (4) ====================
  {
    id: 'times_square', name: 'TIMES SQUARE NYC', region: 'CITIES',
    subtitle: 'BROADWAY NEON SKYBRIDGE • NEW YORK, NY',
    badge: '2 BREAKABLE LAYERS!', bgm: 'times_square', material: 'glass',
    thumb: './assets/stages/dallas_l3.png', thumbFilter: 'hue-rotate(-55deg) saturate(1.55)',
    layers: [
      { level: 1, name: 'L1: BILLBOARD SKYBRIDGE', imgKey: 'dallas_l5', hp: 115, filter: 'hue-rotate(-58deg) saturate(1.55) contrast(1.1)' },
      { level: 0, name: 'L0: MIDNIGHT BROADWAY DECK', imgKey: 'dallas_l0', hp: 0, filter: 'hue-rotate(-45deg) saturate(1.45) brightness(1.1)' },
    ],
  },
  {
    id: 'vegas_strip', name: 'LAS VEGAS STRIP', region: 'CITIES',
    subtitle: 'BELLAGIO FOUNTAINS & SPHERE • LAS VEGAS, NV',
    badge: 'LIVE FOUNTAIN JETS!', bgm: 'golden_gate', material: 'concrete',
    hasGeyser: true, thumb: './assets/stages/dc_lincoln.png', thumbFilter: 'hue-rotate(-42deg) saturate(1.5)',
    layers: [
      { level: 0, name: 'NEON STRIP FOUNTAIN PLAZA', imgKey: 'dc_lincoln', hp: 0, filter: 'hue-rotate(-42deg) saturate(1.5) brightness(0.95)' },
    ],
  },
  {
    id: 'new_orleans', name: 'FRENCH QUARTER', region: 'CITIES',
    subtitle: 'BOURBON STREET TWILIGHT • NEW ORLEANS, LA',
    badge: 'RAIN REFLECTIONS', bgm: 'yellowstone', material: 'concrete',
    hasWaterFloor: true, thumb: './assets/stages/dallas_l0.png', thumbFilter: 'hue-rotate(255deg) saturate(1.35)',
    layers: [
      { level: 0, name: 'MARDI GRAS COBBLESTONE STREET', imgKey: 'dallas_l0', hp: 0, filter: 'hue-rotate(255deg) saturate(1.35) brightness(1.08)' },
    ],
  },
  {
    id: 'seattle_needle', name: 'SPACE NEEDLE DECK', region: 'CITIES',
    subtitle: '605-FT GLASS SKY DECK • SEATTLE, WA',
    badge: 'SHATTER GLASS DECK!', bgm: 'golden_gate', material: 'glass',
    thumb: './assets/stages/grand_canyon.png', thumbFilter: 'hue-rotate(155deg) saturate(1.1)',
    layers: [
      { level: 1, name: 'L1: 605-FT GLASS OBSERVATION', imgKey: 'grand_canyon', hp: 115, filter: 'hue-rotate(155deg) saturate(1.1)' },
      { level: 0, name: 'L0: EMERALD CITY PLAZA', imgKey: 'hoover_turbine', hp: 0, filter: 'hue-rotate(20deg) brightness(1.06)' },
    ],
  },

  // ==================== NATIONAL PARKS & NATURAL WONDERS (3) ====================
  {
    id: 'yellowstone', name: 'YELLOWSTONE', region: 'PARKS',
    subtitle: 'OLD FAITHFUL & PRISMATIC BASIN • WYOMING',
    badge: 'LIVE GEYSER HAZARD!', bgm: 'yellowstone', material: 'concrete',
    hasGeyser: true, thumb: './assets/stages/yellowstone.png', thumbFilter: '',
    layers: [
      { level: 0, name: 'OLD FAITHFUL BOARDWALK', imgKey: 'yellowstone', hp: 0, filter: '' },
    ],
  },
  {
    id: 'grand_canyon', name: 'GRAND CANYON', region: 'PARKS',
    subtitle: 'GLASS SKYWALK OVERLOOK • ARIZONA',
    badge: 'SHATTER GLASS DECK!', bgm: 'grand_canyon', material: 'glass',
    thumb: './assets/stages/grand_canyon.png', thumbFilter: '',
    layers: [
      { level: 1, name: 'L1: GLASS SKYWALK (4000 FT)', imgKey: 'grand_canyon', hp: 115, filter: '' },
      { level: 0, name: 'L0: COLORADO RIVER FLOOR', imgKey: 'grand_canyon_floor', hp: 0, filter: '' },
    ],
  },
  {
    id: 'niagara_falls', name: 'NIAGARA FALLS', region: 'PARKS',
    subtitle: 'HORSESHOE FALLS OVERLOOK • NEW YORK',
    badge: 'LIVE SPRAY LAUNCH!', bgm: 'yellowstone', material: 'concrete',
    hasGeyser: true, hasWaterFloor: true,
    thumb: './assets/stages/hoover_crest.png', thumbFilter: 'hue-rotate(18deg) saturate(1.25)',
    layers: [
      { level: 0, name: 'THUNDERING FALLS BOARDWALK', imgKey: 'hoover_spillway', hp: 0, filter: 'hue-rotate(15deg) saturate(1.25) brightness(1.06)' },
    ],
  },
  ...GLOBAL_STAGES,
];

export function getStageById(id) {
  return STAGES.find((s) => s.id === id) || STAGES[0];
}

export class StageController {
  constructor(stageDef) {
    this.def = stageDef;
    this.layerIndex = 0;
    this.deckHp = this.currentLayer.hp;
    this.maxDeckHp = this.currentLayer.hp;
    this.crackPoints = [];

    this.transition = {
      active: false,
      timer: 0,
      duration: 54,
      fromLayer: 0,
      toLayer: 0,
      scrollY: 0,
    };

    this.geyser = {
      x: STAGE_W * 0.5,
      cooldown: 240,
      state: 'idle',
      timer: 0,
    };

    this.petals = [];
    for (let i = 0; i < 36; i++) {
      this.petals.push({
        x: Math.random() * STAGE_W,
        y: Math.random() * GROUND_Y,
        vx: -0.45 - Math.random() * 0.7,
        vy: 0.35 + Math.random() * 0.5,
        phase: Math.random() * 6.28,
      });
    }
  }

  get currentLayer() {
    return this.def.layers[this.layerIndex];
  }

  get canBreakDeck() {
    return this.layerIndex < this.def.layers.length - 1;
  }

  get deckIntegrityRatio() {
    if (!this.canBreakDeck || this.maxDeckHp <= 0) return 1;
    return Math.max(0, this.deckHp / this.maxDeckHp);
  }

  damageDeck(amount, impactX, particles, audio, camera) {
    if (!this.canBreakDeck || this.transition.active) return false;
    this.deckHp = Math.max(0, this.deckHp - amount);
    this.crackPoints.push({ x: impactX, size: 16 + Math.random() * 28 });
    if (this.crackPoints.length > 12) this.crackPoints.shift();

    if (this.deckHp <= 0) {
      this.triggerLayerBreak(impactX, particles, audio, camera);
      return true;
    } else if (amount >= 18) {
      audio.sfx('deckCrack');
      camera.shake(4, 6);
    }
    return false;
  }

  triggerLayerBreak(impactX, particles, audio, camera) {
    if (!this.canBreakDeck || this.transition.active) return;
    this.transition.active = true;
    this.transition.timer = 0;
    this.transition.fromLayer = this.layerIndex;
    this.transition.toLayer = this.layerIndex + 1;
    this.transition.scrollY = 0;

    particles.spawnDeckBreakDebris(impactX, GROUND_Y, this.def.material);
    const nextLvl = this.def.layers[this.layerIndex + 1].level;
    particles.addCallout(
      this.def.region === 'HIGHWAYS' ? `HIGHWAY BREAK! → L${nextLvl}` :
      this.def.material === 'glass' ? 'GLASS SHATTERED!' : 'STAGE BREAKER!',
      impactX, GROUND_Y - 108, '#ffdd33', 1.2, 68
    );
    audio.sfx('deckBreak');
    camera.shake(14, 24);
    camera.flash('#ffaa33', 0.65);
    camera.triggerSlowMo(14);
  }

  update(frame, fighters, particles, audio, camera) {
    if (this.def.id === 'dc_lincoln') {
      for (const p of this.petals) {
        p.x += p.vx + Math.sin(frame * 0.04 + p.phase) * 0.4;
        p.y += p.vy;
        if (p.y > GROUND_Y) { p.y = -10; p.x = Math.random() * STAGE_W; }
        if (p.x < -20) p.x = STAGE_W + 20;
      }
    }

    if (this.transition.active) {
      this.transition.timer++;
      this.transition.scrollY += 16;
      if (this.transition.timer === Math.floor(this.transition.duration * 0.5)) {
        this.layerIndex = this.transition.toLayer;
        this.deckHp = this.currentLayer.hp;
        this.maxDeckHp = this.currentLayer.hp;
        this.crackPoints = [];
        audio.setIntensity(1.0 + this.layerIndex * 0.045);
      }
      if (this.transition.timer >= this.transition.duration) {
        this.transition.active = false;
        camera.shake(10, 12);
        audio.sfx('heavyHit');
        for (const f of fighters) {
          particles.spawnDust(f.x, GROUND_Y, 0, 12, '#cbd5e1');
        }
      }
    }

    if (this.def.hasGeyser && !this.transition.active) {
      const g = this.geyser;
      if (g.state === 'idle') {
        g.cooldown--;
        if (g.cooldown <= 0) {
          g.state = 'rumble';
          g.timer = 75;
          g.x = 240 + Math.random() * (STAGE_W - 480);
          const label = this.def.id === 'vegas_strip' ? 'BELLAGIO JET!' :
            this.def.id === 'niagara_falls' ? 'FALLS SURGE!' : 'OLD FAITHFUL!';
          particles.addCallout(label, g.x, GROUND_Y - 76, '#67e8f9', 0.9, 55);
        }
      } else if (g.state === 'rumble') {
        g.timer--;
        if (g.timer % 5 === 0) particles.spawnDust(g.x, GROUND_Y, 0, 3, '#e0f7ff');
        if (g.timer <= 0) {
          g.state = 'erupt';
          g.timer = 46;
          audio.sfx('geyserErupt');
          camera.shake(7, 18);
        }
      } else if (g.state === 'erupt') {
        g.timer--;
        if (g.timer % 2 === 0) particles.spawnGeyserColumn(g.x, GROUND_Y);
        for (const f of fighters) {
          if (Math.abs(f.x - g.x) < 42 && f.y > GROUND_Y - 140) {
            f.vy = -13.8;
            f.y = Math.min(f.y, GROUND_Y - 6);
            if (g.timer % 14 === 0) particles.spawnWaterSplash(f.x, f.y - 24, 8);
          }
        }
        if (g.timer <= 0) {
          g.state = 'idle';
          g.cooldown = 320 + Math.floor(Math.random() * 140);
        }
      }
    }
  }

  renderBackground(ctx, glowCtx, camX, frame, isHD2D = true) {
    const layer = this.currentLayer;
    const img = ASSETS.stages[layer.imgKey];
    const drawW = STAGE_W + 40;
    const drawH = Math.round(drawW * (9 / 16));
    const drawX = -20;
    const drawY = GAME_H - drawH + 34;

    const isHighway = this.def.region === 'HIGHWAYS' || layer.imgKey.startsWith('dallas_');

    if (img) {
      ctx.save();
      ctx.imageSmoothingEnabled = isHD2D;
      if (isHD2D) ctx.imageSmoothingQuality = 'high';
      if (layer.filter) ctx.filter = layer.filter;
      // During a Stage Layer Break, render real-time SHOCK-WAVE HORIZONTAL DISTORTION instead of ugly straight lines!
      if (this.transition.active) {
        const intensity = Math.sin((this.transition.timer / this.transition.duration) * Math.PI);
        const stripH = 12;
        const srcRatioY = img.height / drawH;
        for (let sy = 0; sy < drawH; sy += stripH) {
          const wave = Math.sin(sy * 0.08 + frame * 0.9) * 18 * intensity;
          const vShift = Math.sin(frame * 0.35) * 8 * intensity;
          ctx.drawImage(
            img,
            0, Math.floor(sy * srcRatioY), img.width, Math.ceil(stripH * srcRatioY),
            drawX + wave, drawY + sy + vShift, drawW, stripH + 1
          );
        }
      } else {
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
      }
      ctx.restore();

      // === HD-2D MULTI-PLANE ATMOSPHERIC DEPTH & LIVING BACKGROUND ENGINE (unfiltered true color!) ===
      if (isHD2D && !this.transition.active) {
        this._renderHD2DAtmosphere(ctx, camX, frame, isHighway);
        this._renderHD2DLivingEffects(ctx, glowCtx, img, drawX, drawY, drawW, drawH, layer, frame);
      }
    } else {
      ctx.fillStyle = '#15182e';
      ctx.fillRect(0, 0, STAGE_W, GAME_H);
    }

    // Cherry blossoms for Lincoln Memorial (in HD-2D high mode)
    if (isHD2D && this.def.id === 'dc_lincoln') {
      ctx.fillStyle = '#fbcfe8';
      for (const p of this.petals) {
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 2);
      }
    }

    // Rolling fog wisps on Golden Gate lower catwalk
    if (isHD2D && this.def.id === 'golden_gate' && layer.level === 0) {
      ctx.fillStyle = 'rgba(226, 238, 250, 0.22)';
      for (let i = 0; i < 6; i++) {
        const fx = ((i * 180 + frame * 0.7) % (STAGE_W + 240)) - 120;
        ctx.beginPath();
        ctx.ellipse(fx, GROUND_Y - 22 - (i % 3) * 28, 130, 24, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Organic Heat-Shimmer Distortion & Billowing Steam for Yellowstone / Vegas / Niagara Geyser (NO ugly straight white rectangle!)
    if (this.def.hasGeyser) {
      const g = this.geyser;
      if (g.state === 'rumble' || g.state === 'erupt') {
        const gGrad = ctx.createRadialGradient(g.x, GROUND_Y - 4, 4, g.x, GROUND_Y - 4, 44);
        gGrad.addColorStop(0, g.state === 'erupt' ? 'rgba(224,250,255,0.9)' : 'rgba(255,190,80,0.75)');
        gGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.ellipse(g.x, GROUND_Y - 4, 44, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        if (g.state === 'erupt' && img) {
          // Real-time heat-wave refraction distortion column + soft volumetric rising steam puffs!
          const colX = Math.round(g.x - 30);
          const colW = 60;
          const srcScaleX = img.width / drawW;
          const srcScaleY = img.height / drawH;
          for (let sy = 0; sy < GROUND_Y; sy += 6) {
            const warp = Math.sin(sy * 0.14 - frame * 0.85) * 6;
            const srcX = Math.max(0, Math.min(img.width - 10, (colX - drawX) * srcScaleX));
            const srcY = Math.max(0, Math.min(img.height - 6, (sy - drawY) * srcScaleY));
            ctx.save();
            ctx.globalAlpha = 0.75;
            ctx.drawImage(img, srcX, srcY, colW * srcScaleX, 6 * srcScaleY, colX + warp, sy, colW, 6);
            ctx.restore();
          }
          // Soft billowing mist cloud puffs rising smoothly
          for (let b = 0; b < 9; b++) {
            const py = GROUND_Y - ((frame * 11 + b * 38) % (GROUND_Y + 20));
            const pr = 16 + (1 - py / GROUND_Y) * 24;
            const pGrad = ctx.createRadialGradient(g.x + Math.sin(frame * 0.2 + b) * 8, py, 2, g.x, py, pr);
            pGrad.addColorStop(0, 'rgba(255,255,255,0.72)');
            pGrad.addColorStop(0.55, 'rgba(165,243,252,0.34)');
            pGrad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = pGrad;
            ctx.beginPath();
            ctx.arc(g.x + Math.sin(frame * 0.2 + b) * 8, py, pr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // Progressive CRACK DECALS directly on breakable floors
    if (this.canBreakDeck && this.deckHp < this.maxDeckHp) {
      const dmgRatio = 1 - this.deckIntegrityRatio;
      ctx.save();
      ctx.strokeStyle = this.def.material === 'glass' ? '#e0faff' : '#0b0e14';
      ctx.lineWidth = dmgRatio > 0.65 ? 3 : 2;
      for (const cp of this.crackPoints) {
        ctx.beginPath();
        ctx.moveTo(cp.x - cp.size, GROUND_Y - 2);
        ctx.lineTo(cp.x - cp.size * 0.35, GROUND_Y + 9);
        ctx.lineTo(cp.x, GROUND_Y + 1);
        ctx.lineTo(cp.x + cp.size * 0.4, GROUND_Y + 14);
        ctx.lineTo(cp.x + cp.size, GROUND_Y + 3);
        ctx.stroke();
      }
      if (dmgRatio > 0.65 && frame % 16 < 8) {
        ctx.fillStyle = 'rgba(255, 190, 40, 0.32)';
        ctx.fillRect(0, GROUND_Y - 4, STAGE_W, 10);
        if (glowCtx) {
          glowCtx.fillStyle = 'rgba(255, 140, 20, 0.42)';
          glowCtx.fillRect(0, GROUND_Y - 6, STAGE_W, 16);
        }
      }
      ctx.restore();
    }
  }

  // Real-Time HD-2D Living World Effects: Water Ripples, Swaying Trees, Spinning Hoover Turbines, Highway Light Trails & Specular Floor Sheen!
  _renderHD2DLivingEffects(ctx, glowCtx, img, drawX, drawY, drawW, drawH, layer, frame) {
    const srcXRatio = img.width / drawW;
    const srcYRatio = img.height / drawH;

    // Helper: real-time horizontal sine-ripple pixel displacement on a rectangular region of the artwork!
    const rippleRegion = (rx, ry, rw, rh, amp, freqY, speed, stripH = 3) => {
      ctx.save();
      if (layer.filter) ctx.filter = layer.filter;
      for (let y = ry; y < ry + rh; y += stripH) {
        const dx = Math.sin(y * freqY + frame * speed) * amp;
        const sx = Math.max(0, (rx - drawX) * srcXRatio);
        const sy = Math.max(0, (y - drawY) * srcYRatio);
        const sw = Math.min(img.width - sx, rw * srcXRatio);
        const sh = Math.min(img.height - sy, stripH * srcYRatio);
        if (sw > 1 && sh > 1) {
          ctx.drawImage(img, sx, sy, sw, sh, rx + dx, y, rw, stripH + 0.5);
        }
      }
      ctx.restore();
    };

    // 1. LINCOLN MEMORIAL: Animated Reflecting Pool Water Ripples + Gently Swaying Cherry Blossom Trees + Fountain Glints!
    if (layer.imgKey === 'dc_lincoln') {
      // Shimmering water ripples across Reflecting Pool (y: 230..280)
      rippleRegion(60, 232, STAGE_W - 120, 48, 2.4, 0.22, 0.08, 3);
      // Golden sunlight sparkles dancing on the water
      ctx.fillStyle = 'rgba(255, 240, 185, 0.55)';
      for (let i = 0; i < 16; i++) {
        const wx = 190 + ((i * 53 + Math.sin(frame * 0.04 + i) * 18) % 500);
        const wy = 238 + (i % 5) * 8;
        const ww = 6 + Math.sin(frame * 0.14 + i * 2) * 5;
        if (ww > 2) ctx.fillRect(Math.round(wx), wy, Math.round(ww), 1.5);
      }
      // Subtle organic breeze swaying the left & right cherry blossom canopies!
      rippleRegion(0, 72, 220, 148, 2.2, 0.045, 0.045, 6);
      rippleRegion(STAGE_W - 220, 72, 220, 148, 2.2, 0.045, 0.042, 6);
    }

    // 2. HOOVER DAM CREST / SPILLWAY: Shimmering Lake Mead Turquoise Reservoir Ripples & Sun Caustics!
    if (layer.imgKey === 'hoover_crest' || layer.imgKey === 'hoover_spillway') {
      rippleRegion(90, 155, 420, 115, 2.0, 0.18, 0.075, 3);
      ctx.fillStyle = 'rgba(186, 244, 255, 0.45)';
      for (let i = 0; i < 14; i++) {
        const wx = 120 + (i * 31) % 360;
        const wy = 165 + (i % 6) * 14;
        const ww = 5 + Math.sin(frame * 0.12 + i * 1.7) * 4;
        if (ww > 1.5) ctx.fillRect(wx, wy, ww, 1.5);
      }
    }

    // 3. HOOVER DAM INTERIOR TURBINE HALL: LIVE SPINNING GENERATOR ROTORS & CRACKLING ELECTROMAGNETIC COILS!!
    if (layer.imgKey === 'hoover_turbine') {
      // Exact aligned perspective positions of the 4 colossal turbine rotors in hoover_turbine.png!
      const turbines = [
        { x: 256, y: 204, rx: 32, ry: 50, spd: 0.14 },
        { x: 486, y: 214, rx: 22, ry: 34, spd: 0.16 },
        { x: 644, y: 220, rx: 15, ry: 24, spd: 0.18 },
        { x: 750, y: 224, rx: 10, ry: 16, spd: 0.20 },
      ];
      for (const tb of turbines) {
        const ang = frame * tb.spd;
        ctx.save();
        ctx.translate(tb.x, tb.y);
        // Spinning glowing cyan-emerald turbine rotor spokes!
        for (let k = 0; k < 6; k++) {
          const a = ang + (k * Math.PI) / 3;
          const x2 = Math.cos(a) * tb.rx;
          const y2 = Math.sin(a) * tb.ry;
          ctx.strokeStyle = k % 2 === 0 ? 'rgba(110, 255, 220, 0.78)' : 'rgba(56, 220, 255, 0.55)';
          ctx.lineWidth = Math.max(1.5, tb.rx * 0.12);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
        // Pulsing core rotor hub
        const pulse = 0.45 + 0.35 * Math.sin(frame * 0.2 + tb.x);
        ctx.fillStyle = `rgba(180, 255, 240, ${pulse})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, tb.rx * 0.34, tb.ry * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (glowCtx) {
          glowCtx.save();
          glowCtx.globalAlpha = 0.38 + 0.18 * Math.sin(frame * 0.18 + tb.x);
          glowCtx.fillStyle = '#22f2c4';
          glowCtx.beginPath();
          glowCtx.ellipse(tb.x, tb.y, tb.rx * 1.3, tb.ry * 1.3, 0, 0, Math.PI * 2);
          glowCtx.fill();
          glowCtx.restore();
        }
      }
    }

    // 4. GOLDEN GATE BRIDGE / SYDNEY / RIO / LIBERTY: Live Shimmering Ocean Bay Water!
    if (layer.imgKey === 'golden_gate' || layer.imgKey === 'golden_gate_fog') {
      rippleRegion(0, 182, STAGE_W, 84, 2.3, 0.2, 0.065, 3);
      ctx.fillStyle = 'rgba(255, 224, 150, 0.45)';
      for (let i = 0; i < 18; i++) {
        const wx = (i * 51 + Math.sin(frame * 0.03 + i) * 20) % STAGE_W;
        const wy = 192 + (i % 6) * 11;
        const ww = 7 + Math.sin(frame * 0.11 + i * 2) * 5;
        if (ww > 2) ctx.fillRect(Math.round(wx), wy, Math.round(ww), 1.5);
      }
    }

    // 5. YELLOWSTONE / MT FUJI / MACHU PICCHU: Live Shimmering Hot Spring + Heat-Haze Steam Distortion + Swaying Pines!
    if (layer.imgKey === 'yellowstone') {
      rippleRegion(60, 200, 440, 74, 2.2, 0.2, 0.07, 3); // Grand Prismatic rippling pool!
      rippleRegion(580, 40, 175, 195, 2.8, 0.1, 0.12, 4); // Background Old Faithful shimmering heat distortion!
      rippleRegion(0, 115, 180, 95, 1.4, 0.06, 0.04, 6); // Pine trees gently swaying!
    }

    // 6. DALLAS HIGH FIVE / TOKYO SHIBUYA / L.A. STACK / HIGHWAYS: Multi-Lane Glowing Traffic Streaks & Asphalt Reflections!
    if (layer.imgKey.startsWith('dallas_')) {
      const lanes = [
        { y: 204, dir: 1, spd: 2.2, count: 3, len: 10, h: 1.5, alpha: 0.72 },
        { y: 218, dir: -1, spd: 3.1, count: 3, len: 14, h: 2.0, alpha: 0.85 },
        { y: 232, dir: 1, spd: 4.0, count: 4, len: 18, h: 2.2, alpha: 0.92 },
        { y: 246, dir: -1, spd: 4.8, count: 3, len: 22, h: 2.5, alpha: 0.95 },
      ];
      ctx.save();
      for (let li = 0; li < lanes.length; li++) {
        const lane = lanes[li];
        for (let i = 0; i < lane.count; i++) {
          const tx = ((frame * lane.spd * lane.dir + i * (STAGE_W / lane.count) + li * 73) % STAGE_W + STAGE_W) % STAGE_W;
          const isTail = lane.dir === -1;
          const coreCol = isTail ? 'rgba(255, 70, 95, ' : 'rgba(255, 248, 210, ';
          const tailX = isTail ? tx + lane.len : tx - lane.len;

          // Tapered glowing motion trail
          const tGrad = ctx.createLinearGradient(tx, lane.y, tailX, lane.y);
          tGrad.addColorStop(0, `${coreCol}${lane.alpha})`);
          tGrad.addColorStop(0.35, isTail ? 'rgba(239, 68, 68, 0.55)' : 'rgba(253, 224, 71, 0.55)');
          tGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = tGrad;
          ctx.fillRect(Math.round(Math.min(tx, tailX)), lane.y, lane.len, lane.h);

          // Bright pinpoint headlight/taillight core
          ctx.fillStyle = isTail ? '#ff99aa' : '#ffffff';
          ctx.fillRect(Math.round(tx - 1), lane.y, 3, lane.h);

          // Subtle glossy guardrail / road surface reflection directly underneath
          ctx.fillStyle = `${coreCol}0.16)`;
          ctx.fillRect(Math.round(Math.min(tx, tailX) + 2), lane.y + 4, lane.len * 0.75, 1.5);

          if (glowCtx) {
            glowCtx.fillStyle = isTail ? 'rgba(255, 45, 75, 0.45)' : 'rgba(255, 235, 175, 0.42)';
            glowCtx.fillRect(Math.round(Math.min(tx, tailX) - 4), lane.y - 2, lane.len + 8, lane.h + 4);
          }
        }
      }
      ctx.restore();
    }

    // 7. POLAR HD-2D MAGIC: NORTH POLE (Aurora Borealis + SANTA'S FLYING REINDEER SLEIGH + Snow!) & ANTARCTICA (Southern Lights + Emperor Penguins!)
    if (this.def.isPolar) {
      // Dancing Aurora Borealis / Australis ribbons across the polar sky!
      const aurGrad = ctx.createLinearGradient(0, 18, STAGE_W, 130);
      aurGrad.addColorStop(0, 'rgba(16, 245, 165, 0.0)');
      aurGrad.addColorStop(0.3, 'rgba(16, 245, 165, 0.30)');
      aurGrad.addColorStop(0.6, 'rgba(56, 210, 255, 0.28)');
      aurGrad.addColorStop(0.85, 'rgba(168, 85, 247, 0.24)');
      aurGrad.addColorStop(1, 'rgba(16, 245, 165, 0.0)');
      ctx.save();
      ctx.fillStyle = aurGrad;
      ctx.beginPath();
      ctx.moveTo(0, 80);
      for (let x = 0; x <= STAGE_W; x += 40) {
        const y = 52 + Math.sin(x * 0.014 + frame * 0.03) * 20;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(STAGE_W, 132);
      ctx.lineTo(0, 132);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (this.def.isPolar === 'north') {
        // SLEEK SILHOUETTED MAGICAL SANTA SLEIGH & REINDEER TEAM soaring through the Northern Lights!
        const sx = ((frame * 1.45) % (STAGE_W + 240)) - 120;
        const sy = 68 + Math.sin(frame * 0.045) * 10;
        ctx.save();
        ctx.translate(Math.round(sx), Math.round(sy));
        // Shimmering golden magic stardust ribbon wake
        const wakeGrad = ctx.createLinearGradient(-90, 0, 8, 0);
        wakeGrad.addColorStop(0, 'rgba(255, 224, 120, 0)');
        wakeGrad.addColorStop(1, 'rgba(255, 232, 140, 0.72)');
        ctx.strokeStyle = wakeGrad;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-90, Math.sin(frame * 0.12) * 5);
        ctx.quadraticCurveTo(-40, -6, 6, 0);
        ctx.stroke();

        // Crisp dark silhouetted sleigh with curved golden runners
        ctx.fillStyle = '#1a0c18';
        ctx.beginPath();
        ctx.moveTo(-16, -2); ctx.quadraticCurveTo(-18, -11, -10, -10);
        ctx.lineTo(4, -5); ctx.quadraticCurveTo(10, -4, 12, -9);
        ctx.lineTo(10, 2); ctx.lineTo(-14, 2); ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-17, 4); ctx.lineTo(13, 4); ctx.quadraticCurveTo(17, 4, 18, 0); ctx.stroke();
        // Reins & sleek silhouetted leaping reindeer team
        ctx.strokeStyle = 'rgba(255,220,130,0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(10, -5); ctx.lineTo(64, -5); ctx.stroke();
        ctx.fillStyle = '#1a0c18';
        for (let r = 0; r < 4; r++) {
          const rx = 20 + r * 12;
          const ry = -5 + Math.sin(frame * 0.22 + r * 1.1) * 2.5;
          ctx.beginPath();
          ctx.ellipse(rx, ry, 5, 2.3, -0.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(rx + 3, ry - 4, 2, 4);
        }
        // Glowing red Rudolph lead beacon!
        const rudY = -8 + Math.sin(frame * 0.22 + 3.3) * 2.5;
        ctx.fillStyle = '#ff2233';
        ctx.beginPath(); ctx.arc(64, rudY, 2.5, 0, Math.PI * 2); ctx.fill();
        if (glowCtx) {
          glowCtx.fillStyle = 'rgba(255, 50, 60, 0.85)';
          glowCtx.beginPath(); glowCtx.arc(sx + 64, sy + rudY, 11, 0, Math.PI * 2); glowCtx.fill();
        }
        ctx.restore();
      } else {
        // ANTARCTICA: Waddling 16-bit Emperor Penguins along the ice ridge!
        for (let p = 0; p < 5; p++) {
          const px = 110 + p * 155 + Math.sin(frame * 0.02 + p * 2) * 26;
          const wobble = Math.sin(frame * 0.14 + p) * 1.5;
          const py = GROUND_Y - 26 + wobble;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(Math.round(px), Math.round(py), 9, 15);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(Math.round(px + 2), Math.round(py + 4), 5, 10);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(Math.round(px + 8), Math.round(py + 2), 3, 2); // beak
        }
      }

      // Gently drifting HD-2D snow flurries!
      ctx.fillStyle = 'rgba(240, 250, 255, 0.85)';
      for (let i = 0; i < 40; i++) {
        const fx = ((i * 53 + frame * (0.6 + (i % 3) * 0.3)) % STAGE_W);
        const fy = ((i * 37 + frame * (1.1 + (i % 4) * 0.25)) % GROUND_Y);
        ctx.fillRect(Math.round(fx), Math.round(fy), i % 3 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2);
      }
    }

    // 8. HD-2D SPECULAR FLOOR GLOSS & RIM LIGHT SHEEN across the active fighting deck!
    const sheen = ctx.createLinearGradient(0, GROUND_Y - 20, 0, GROUND_Y + 34);
    sheen.addColorStop(0, 'rgba(255, 235, 185, 0.0)');
    sheen.addColorStop(0.45, 'rgba(255, 238, 195, 0.13)');
    sheen.addColorStop(1, 'rgba(12, 16, 32, 0.22)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, GROUND_Y - 20, STAGE_W, 54);
  }

  // Warm-to-cool atmospheric perspective glaze + slow 0.78x parallax drifting volumetric cloud/haze bands
  _renderHD2DAtmosphere(ctx, camX, frame, isHighway) {
    const cx = Number.isFinite(camX) ? camX : STAGE_W * 0.5;
    // Slight counter-shift inside world transform so distant clouds pan at ~0.78x relative to stage
    const farShift = (cx - STAGE_W * 0.5) * 0.22;

    ctx.save();
    // 1. Rich warm-to-cool atmospheric perspective gradient
    const atmoGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    if (this.def.isPolar) {
      atmoGrad.addColorStop(0.0, 'rgba(14, 30, 68, 0.20)');
      atmoGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.05)');
      atmoGrad.addColorStop(1.0, 'rgba(224, 242, 254, 0.14)');
    } else if (isHighway) {
      atmoGrad.addColorStop(0.0, 'rgba(15, 23, 54, 0.18)');
      atmoGrad.addColorStop(0.62, 'rgba(88, 28, 135, 0.04)');
      atmoGrad.addColorStop(1.0, 'rgba(251, 146, 60, 0.11)');
    } else {
      atmoGrad.addColorStop(0.0, 'rgba(24, 48, 92, 0.14)');
      atmoGrad.addColorStop(0.58, 'rgba(255, 210, 150, 0.04)');
      atmoGrad.addColorStop(1.0, 'rgba(255, 224, 170, 0.12)');
    }
    ctx.fillStyle = atmoGrad;
    ctx.fillRect(0, 0, STAGE_W, GROUND_Y);

    // 2. Drifting volumetric cloud & horizon haze bands
    const cloudCol = this.def.isPolar
      ? 'rgba(210, 242, 255, 0.11)'
      : isHighway
        ? 'rgba(205, 218, 250, 0.09)'
        : 'rgba(255, 244, 222, 0.11)';
    for (let i = 0; i < 5; i++) {
      const span = STAGE_W + 320;
      const baseX = ((i * 230 + frame * (0.18 + (i % 3) * 0.07) + farShift) % span + span) % span - 160;
      const by = 28 + (i % 3) * 30;
      const rw = 140 + (i % 2) * 55;
      const rh = 18 + (i % 3) * 6;
      const cGrad = ctx.createRadialGradient(baseX, by, 6, baseX, by, rw);
      cGrad.addColorStop(0, cloudCol);
      cGrad.addColorStop(0.6, cloudCol.replace(/[\d.]+\)$/, '0.04)'));
      cGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.ellipse(baseX, by, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Inverted translucent rippled water reflections beneath fighters (called inside camera transform before drawFighter)
  renderReflections(ctx, fighters, frame, isHD2D = true) {
    if (!this.def.hasWaterFloor || !fighters || !fighters.length || !refCtx) return;

    for (const f of fighters) {
      if (!f) continue;
      refCtx.clearRect(0, 0, REF_BUF_SIZE, REF_BUF_SIZE);
      const proxyFighter = {
        ...f,
        x: 80,
        y: 144,
        groundY: 999,
        dizzyTimer: 0,
        def: f.def ? { ...f.def, tauntText: null } : f.def,
      };
      drawFighter(refCtx, null, proxyFighter, frame);

      const gY = f.groundY || GROUND_Y;
      const lift = Math.max(0, gY - f.y);
      const airFade = Math.max(0.22, 1 - lift / 170);
      const anchorY = gY + 2 + lift * 0.22;
      const drawX = Math.round(f.x) - 80;

      ctx.save();
      // Clip strictly to the water surface plane so airborne reflections don't float in the sky
      ctx.beginPath();
      ctx.rect(-40, gY - 3, STAGE_W + 80, GAME_H - gY + 60);
      ctx.clip();

      if (isHD2D) {
        const refH = 54;
        const scaleY = 0.48;
        const stripH = 2;
        for (let dy = 0; dy < refH; dy += stripH) {
          const sy = 144 - (dy + stripH) / scaleY;
          const sh = stripH / scaleY;
          if (sy < 0 || sy + sh > REF_BUF_SIZE) continue;
          const t = dy / refH;
          const ripple = Math.sin(dy * 0.42 + frame * 0.16 + f.x * 0.05) * (0.9 + t * 2.6);
          ctx.globalAlpha = 0.34 * (1 - t * 0.85) * airFade;
          ctx.drawImage(
            refCanvas,
            0, sy, REF_BUF_SIZE, sh,
            drawX + ripple, anchorY + dy, REF_BUF_SIZE, stripH + 0.5
          );
        }
        // Subtle animated water caustic glints across the reflection base
        ctx.fillStyle = 'rgba(224, 247, 255, 0.32)';
        for (let r = 0; r < 3; r++) {
          const ry = anchorY + 5 + r * 11;
          const rx = f.x - 16 + Math.sin(frame * 0.11 + r * 2.1 + f.x * 0.03) * 8;
          const rw = 18 + Math.cos(frame * 0.15 + r) * 8;
          ctx.fillRect(Math.round(rx), Math.round(ry), Math.round(rw), 1.5);
        }
      } else {
        // Subtle static reflection in SD CRT / LOW RAW modes (no animated ripple loop)
        ctx.globalAlpha = 0.20 * airFade;
        ctx.translate(Math.round(f.x), anchorY);
        ctx.scale(1, -0.42);
        ctx.drawImage(refCanvas, -80, -144, REF_BUF_SIZE, REF_BUF_SIZE);
      }

      ctx.restore();
    }
  }

  // Foreground 1.25x-parallax atmospheric depth elements (screen-space 0..GAME_W x 0..GAME_H)
  renderForeground(ctx, glowCtx, cameraX, frame, isHD2D = true) {
    const camX = Number.isFinite(cameraX) ? cameraX : STAGE_W * 0.5;
    const parallaxX = -(camX - STAGE_W * 0.5) * 1.25;
    const layer = this.currentLayer;
    const isHighway = this.def.region === 'HIGHWAYS' || (layer && layer.imgKey.startsWith('dallas_'));

    // 1. HIGHWAY STAGES: Silhouetted overhead steel bridge truss canopy, bottom deck girder rail & overhead lamp flares at 1.25x parallax (ZERO vertical bars obstructing fighters!)
    if (isHighway) {
      ctx.save();
      const span = 220;
      const offset = ((parallaxX % span) + span) % span;

      // Silhouetted foreground bottom bridge I-beam curb rail
      ctx.fillStyle = 'rgba(8, 10, 18, 0.72)';
      ctx.fillRect(0, GAME_H - 7, GAME_W, 7);
      for (let x = offset - span; x < GAME_W + span; x += 55) {
        ctx.fillRect(Math.round(x), GAME_H - 12, 6, 12);
      }

      // Silhouetted overhead steel bridge truss canopy along top edge (frames the arena like CPS-3!)
      ctx.fillStyle = 'rgba(8, 10, 18, 0.45)';
      ctx.fillRect(0, 0, GAME_W, 5);
      ctx.strokeStyle = 'rgba(8, 10, 18, 0.42)';
      ctx.lineWidth = 2.5;
      for (let x = offset - span; x < GAME_W + span; x += 110) {
        const bx = Math.round(x);
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + 26, 14);
        ctx.lineTo(bx + 54, 0);
        ctx.stroke();

        // Warm sodium-vapor overhead highway light flares gated to HD-2D
        if (isHD2D && (Math.round(x / 110) % 2 === 0)) {
          const pulse = 0.78 + 0.22 * Math.sin(frame * 0.08 + x * 0.02);
          const lx = bx + 26;
          const ly = 14;
          const fGrad = ctx.createRadialGradient(lx, ly, 1, lx, ly, 30);
          fGrad.addColorStop(0, `rgba(255, 248, 210, ${0.48 * pulse})`);
          fGrad.addColorStop(0.4, `rgba(251, 191, 36, ${0.18 * pulse})`);
          fGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.arc(lx, ly, 30, 0, Math.PI * 2);
          ctx.fill();

          if (glowCtx) {
            glowCtx.save();
            glowCtx.globalAlpha = 0.35 * pulse;
            const gGrad = glowCtx.createRadialGradient(lx, ly, 2, lx, ly, 38);
            gGrad.addColorStop(0, '#fffbeb');
            gGrad.addColorStop(0.4, '#f59e0b');
            gGrad.addColorStop(1, 'rgba(0,0,0,0)');
            glowCtx.fillStyle = gGrad;
            glowCtx.beginPath();
            glowCtx.arc(lx, ly, 38, 0, Math.PI * 2);
            glowCtx.fill();
            glowCtx.restore();
          }
        }
      }
      ctx.restore();
      return;
    }

    // Remaining foreground live depth effects are strictly gated to HD-2D
    if (!isHD2D) return;

    // 2. LINCOLN MEMORIAL: Soft dark cherry-blossom framing branches at corners & drifting sunlit petals
    if (this.def.id === 'dc_lincoln') {
      ctx.save();
      const sway = Math.sin(frame * 0.03) * 2.8;
      const cornerShift = parallaxX * 0.18;

      const drawBlossomCorner = (isRight) => {
        ctx.save();
        if (isRight) {
          ctx.translate(GAME_W, 0);
          ctx.scale(-1, 1);
        }
        const bx = (isRight ? -cornerShift : cornerShift) * 0.6;
        // Soft blurred dark framing branch silhouette
        ctx.strokeStyle = 'rgba(28, 16, 26, 0.58)';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-12 + bx, 18);
        ctx.quadraticCurveTo(46 + bx, 28 + sway * 0.5, 108 + bx + sway, 56 + sway);
        ctx.moveTo(42 + bx, 26);
        ctx.quadraticCurveTo(64 + bx, 56 + sway * 0.4, 86 + bx + sway, 84 + sway * 0.8);
        ctx.stroke();

        // Soft defocused foreground blossom clusters
        const clusters = [
          [26, 20, 20], [64, 34, 18], [104, 54, 16], [82, 82, 14], [48, 52, 15],
        ];
        for (let i = 0; i < clusters.length; i++) {
          const [cx, cy, cr] = clusters[i];
          const px = cx + bx + sway * (0.4 + i * 0.12);
          const py = cy + sway * 0.5;
          const bGrad = ctx.createRadialGradient(px, py, 2, px, py, cr);
          bGrad.addColorStop(0, 'rgba(255, 228, 238, 0.52)');
          bGrad.addColorStop(0.55, 'rgba(244, 114, 182, 0.28)');
          bGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(px, py, cr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      };

      drawBlossomCorner(false);
      drawBlossomCorner(true);

      // Sunlit drifting foreground petals scrolling at 1.25x parallax
      for (let i = 0; i < 14; i++) {
        const px = (((i * 89 - frame * (0.95 + (i % 3) * 0.35) + parallaxX) % (GAME_W + 60)) + (GAME_W + 60)) % (GAME_W + 60) - 30;
        const py = ((i * 53 + frame * (0.65 + (i % 4) * 0.22)) % (GAME_H + 40)) - 20;
        const rot = frame * 0.08 + i * 1.3;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 236, 245, 0.78)' : 'rgba(251, 182, 206, 0.72)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.2, 2.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    // 3. HOOVER DAM / GRAND CANYON / YELLOWSTONE: Rising canyon mist & warm sunlit dust rays
    if (this.def.id === 'hoover_dam' || this.def.id === 'grand_canyon' || this.def.id === 'yellowstone') {
      ctx.save();
      // Warm diagonal sunlit dust rays sweeping across foreground
      ctx.globalCompositeOperation = 'lighter';
      for (let r = 0; r < 3; r++) {
        const rx = 60 + r * 195 + parallaxX * 0.35 + Math.sin(frame * 0.015 + r) * 14;
        const rayGrad = ctx.createLinearGradient(rx, 0, rx + 110, GAME_H);
        rayGrad.addColorStop(0, 'rgba(255, 232, 175, 0.11)');
        rayGrad.addColorStop(0.6, 'rgba(253, 186, 116, 0.05)');
        rayGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(rx - 28, 0);
        ctx.lineTo(rx + 42, 0);
        ctx.lineTo(rx + 185, GAME_H);
        ctx.lineTo(rx + 75, GAME_H);
        ctx.closePath();
        ctx.fill();
      }

      // Soft rising canyon mist plumes along foreground lower corners
      ctx.globalCompositeOperation = 'source-over';
      for (let m = 0; m < 6; m++) {
        const mx = (((m * 145 + frame * 0.42 + parallaxX) % (GAME_W + 220)) + (GAME_W + 220)) % (GAME_W + 220) - 110;
        const rise = (frame * 0.35 + m * 24) % 46;
        const my = GAME_H - 12 - rise;
        const mr = 72 + (m % 3) * 22;
        const mGrad = ctx.createRadialGradient(mx, my, 4, mx, my, mr);
        mGrad.addColorStop(0, `rgba(255, 245, 228, ${0.14 * (1 - rise / 48)})`);
        mGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = mGrad;
        ctx.beginPath();
        ctx.ellipse(mx, my, mr, mr * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Warm sunlit foreground dust motes
      for (let d = 0; d < 16; d++) {
        const dx = (((d * 67 + frame * 0.38 + parallaxX) % GAME_W) + GAME_W) % GAME_W;
        const dy = ((d * 41 - frame * 0.28) % GAME_H + GAME_H) % GAME_H;
        const alpha = 0.25 + 0.20 * Math.sin(frame * 0.06 + d);
        ctx.fillStyle = `rgba(255, 236, 185, ${alpha})`;
        ctx.beginPath();
        ctx.arc(dx, dy, 1.8 + (d % 3) * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    // 4. POLAR STAGES: Drifting foreground soft snow bokeh orbs at 1.25x parallax
    if (this.def.isPolar) {
      ctx.save();
      for (let i = 0; i < 18; i++) {
        const speedX = 0.7 + (i % 4) * 0.25;
        const speedY = 0.9 + (i % 3) * 0.32;
        const bx = (((i * 79 + frame * speedX + parallaxX) % (GAME_W + 80)) + (GAME_W + 80)) % (GAME_W + 80) - 40;
        const by = ((i * 59 + frame * speedY) % (GAME_H + 60)) - 30;
        const r = 5 + (i % 4) * 3.5;
        const bGrad = ctx.createRadialGradient(bx, by, 0, bx, by, r);
        bGrad.addColorStop(0, 'rgba(240, 250, 255, 0.34)');
        bGrad.addColorStop(0.55, 'rgba(186, 230, 253, 0.14)');
        bGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.fill();

        if (glowCtx && i % 3 === 0) {
          glowCtx.fillStyle = 'rgba(186, 230, 253, 0.18)';
          glowCtx.beginPath();
          glowCtx.arc(bx, by, r * 1.15, 0, Math.PI * 2);
          glowCtx.fill();
        }
      }
      ctx.restore();
    }
  }
}
