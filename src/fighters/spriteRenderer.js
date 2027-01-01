// ============================================================================
// SUPER WORLD BRAWLERS — 16-BIT SNES / OCTOPATH TRAVELER HD-2D PIXEL ENGINE
// ============================================================================
// Authentic 16-Bit Pixel-Art Fighter Pipeline:
//  - Genuine 1088x136 8-frame pixel sheets used directly by exact fighter.def.id
//    (NEVER falls back to spriteId clones like Jensen/Elon!)
//  - All remaining 70+ roster fighters rendered on a 64x80 virtual pixel grid
//    scaled ~1.7x (imageSmoothingEnabled = false) into 136x136 with:
//      * Integer pixel plotting & 4-tone 2x2 Bayer ordered dithering
//      * Automatic 1px dark plum-black (#18101c) pixel outline pass
//      * Warm Octopath Traveler top-left sunlit rim pixel highlights
//      * Pixel-snapped SF3 idle breathing split & hit/parry per-pixel flashes
//  - Crisp 64x64 16-bit pixel-art portraits (imageSmoothingEnabled = false)
//  - Silky multi-layered additive 2D combat VFX & projectiles (ZERO fillRect VFX!)

import { FIGHTER_STATES } from '../engine/constants.js';
import { ASSETS } from '../engine/assets.js';
import { getAppearance, SKIN_TONES, BUILDS } from './appearanceProfiles.js';

const OUT_W = 136;
const OUT_H = 136;
const FOOT_X = 68;
const FOOT_Y = 132;

// 64x80 virtual pixel grid scaled into 108x136 centered at x=14 (center x=68, feet y=77 -> outline y=78 -> ~132.6px)
const VW = 64;
const VH = 80;
const V_CENTER_X = 32;
const V_GROUND_Y = 77;
const V_SCALE = 1 / 1.75;

const OUTLINE_HEX = '#18101c';
const BAYER_2X2 = [
  [0, 2],
  [3, 1],
];

const fighterCanvasCache = new WeakMap();
let ephemeralFighterEntry = null;
const portraitCache = new Map();
const portraitCanvasCache = new Map();

// Pose-keyed raster cache: skip PixelGrid + putImageData when the visible pose is unchanged.
const PROCEDURAL_RASTER_CACHE_LIMIT = 48;
const proceduralRasterCache = new WeakMap();
const sheetRasterCache = new WeakMap();

// Reusable virtual-grid canvas for blitting 44x56 -> 136x136
const vCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
if (vCanvas) {
  vCanvas.width = VW;
  vCanvas.height = VH;
}
const vCtx = vCanvas ? vCanvas.getContext('2d') : null;

// Reusable 32x32 virtual-grid canvas for procedural 64x64 pixel portraits
const PVW = 32;
const PVH = 32;
const pvCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
if (pvCanvas) {
  pvCanvas.width = PVW;
  pvCanvas.height = PVH;
}
const pvCtx = pvCanvas ? pvCanvas.getContext('2d') : null;

// ============================================================================
// COLOR & 16-BIT PIXEL GRID HELPERS
// ============================================================================
const rgbCache = new Map();
function parseHex(hex) {
  if (!hex) return [136, 136, 136];
  if (rgbCache.has(hex)) return rgbCache.get(hex);
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  const rgb = Number.isNaN(n) ? [136, 136, 136] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  rgbCache.set(hex, rgb);
  return rgb;
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function shadeRgb(rgb, factor) {
  return [
    clampByte(Math.round(rgb[0] * factor)),
    clampByte(Math.round(rgb[1] * factor)),
    clampByte(Math.round(rgb[2] * factor)),
  ];
}

function shadeHex(hex, factor) {
  const [r, g, b] = shadeRgb(parseHex(hex), factor);
  return `rgb(${r},${g},${b})`;
}

function mixRgb(a, b, t) {
  return [
    clampByte(Math.round(a[0] + (b[0] - a[0]) * t)),
    clampByte(Math.round(a[1] + (b[1] - a[1]) * t)),
    clampByte(Math.round(a[2] + (b[2] - a[2]) * t)),
  ];
}

// ============================================================================
// HARMONIC MULTI-HUE SPECTRAL PALETTE ENGINE & FEATHERED BEAM BUFFERS
// ============================================================================
function rgbToHex(rgb) {
  const r = clampByte(rgb[0]).toString(16).padStart(2, '0');
  const g = clampByte(rgb[1]).toString(16).padStart(2, '0');
  const b = clampByte(rgb[2]).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

function rgbaOf(rgb, a) {
  return `rgba(${clampByte(rgb[0])},${clampByte(rgb[1])},${clampByte(rgb[2])},${a <= 0 ? 0 : a >= 1 ? 1 : +a.toFixed(3)})`;
}

function parseAnyColor(col) {
  if (!col || typeof col !== 'string') return [56, 189, 248];
  const s = col.trim();
  if (s.startsWith('#')) return parseHex(s);
  const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (m) return [clampByte(Number(m[1])), clampByte(Number(m[2])), clampByte(Number(m[3]))];
  return parseHex(s);
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

function hue2rgb(p, q, t) {
  let tn = t;
  if (tn < 0) tn += 1;
  if (tn > 1) tn -= 1;
  if (tn < 1 / 6) return p + (q - p) * 6 * tn;
  if (tn < 1 / 2) return q;
  if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
  return p;
}

function hslToRgb(h, s, l) {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = Math.max(0, Math.min(1, s));
  const ln = Math.max(0, Math.min(1, l));
  if (sn === 0) {
    const v = clampByte(Math.round(ln * 255));
    return [v, v, v];
  }
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return [
    clampByte(Math.round(hue2rgb(p, q, hn + 1 / 3) * 255)),
    clampByte(Math.round(hue2rgb(p, q, hn) * 255)),
    clampByte(Math.round(hue2rgb(p, q, hn - 1 / 3) * 255)),
  ];
}

const energyPaletteCache = new Map();

function buildEnergyPalette(baseHex) {
  const key = (baseHex && typeof baseHex === 'string' ? baseHex.trim().toLowerCase() : '#38bdf8') || '#38bdf8';
  if (energyPaletteCache.has(key)) return energyPaletteCache.get(key);

  const rawRgb = parseAnyColor(key);
  let [h, s, l] = rgbToHsl(rawRgb[0], rawRgb[1], rawRgb[2]);
  const isNeutral = s < 0.08;
  if (isNeutral) {
    // Give near-white/gray bases an electric ice-cyan harmonic spectrum
    h = 202;
    s = 0.82;
    l = 0.62;
  }

  const innerLum = isNeutral ? 0.82 : Math.min(0.70, Math.max(0.50, l));
  const innerSat = isNeutral ? 0.35 : Math.max(s, 0.78);
  const innerRgb = isNeutral ? mixRgb(rawRgb, hslToRgb(h, 0.85, 0.68), 0.35) : hslToRgb(h, innerSat, innerLum);
  const coreRgb = mixRgb([255, 253, 242], innerRgb, 0.16);

  // Harmonic hue shifts so every fighter's primary fxColor yields a cinematic multi-hue plasma spectrum:
  // Gold -> Solar Orange / Crimson, Pink -> Electric Violet / Cobalt,
  // Cyan -> Cobalt Sapphire / Deep Violet, Red -> Molten Gold / Deep Ruby, Green -> Emerald-Cyan / Deep Sapphire
  let midShift = 35;
  let outerShift = 65;
  if (h >= 36 && h < 78) {
    midShift = -29;
    outerShift = -50;
  } else if (h >= 275 && h < 345) {
    midShift = -38;
    outerShift = -92;
  } else if (h >= 78 && h < 168) {
    midShift = 36;
    outerShift = 65;
  } else if (h >= 168 && h < 275) {
    midShift = 34;
    outerShift = 65;
  } else {
    midShift = 36;
    outerShift = -32;
  }

  const midRgb = hslToRgb(h + midShift, Math.max(0.86, s), Math.min(0.62, Math.max(0.47, innerLum - 0.04)));
  const outerRgb = hslToRgb(h + outerShift, Math.max(0.90, s), 0.37);

  const pal = {
    core: rgbToHex(coreRgb),
    inner: rgbToHex(innerRgb),
    mid: rgbToHex(midRgb),
    outer: rgbToHex(outerRgb),
    coreRgb,
    innerRgb,
    midRgb,
    outerRgb,
    coreA: (a) => rgbaOf(coreRgb, a),
    innerA: (a) => rgbaOf(innerRgb, a),
    midA: (a) => rgbaOf(midRgb, a),
    outerA: (a) => rgbaOf(outerRgb, a),
  };
  energyPaletteCache.set(key, pal);
  return pal;
}

// Reusable offscreen buffers for feathered spectral beam cross-sections (zero hard cone edges!)
const BEAM_BUF_W = 560;
const BEAM_BUF_H = 360;
const beamCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
if (beamCanvas) {
  beamCanvas.width = BEAM_BUF_W;
  beamCanvas.height = BEAM_BUF_H;
}
const beamCtx = beamCanvas ? beamCanvas.getContext('2d') : null;

const hStripCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
if (hStripCanvas) {
  hStripCanvas.width = 256;
  hStripCanvas.height = 4;
}
const hStripCtx = hStripCanvas ? hStripCanvas.getContext('2d') : null;

const vStripCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
if (vStripCanvas) {
  vStripCanvas.width = 4;
  vStripCanvas.height = 256;
}
const vStripCtx = vStripCanvas ? vStripCanvas.getContext('2d') : null;

function fillSpectralStrip(stripCtx, w, h, horizontal, pal) {
  stripCtx.clearRect(0, 0, w, h);
  const g = horizontal
    ? stripCtx.createLinearGradient(0, 0, w, 0)
    : stripCtx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.00, pal.outerA(0));
  g.addColorStop(0.11, pal.outerA(0.46));
  g.addColorStop(0.24, pal.midA(0.80));
  g.addColorStop(0.37, pal.innerA(0.95));
  g.addColorStop(0.50, pal.core);
  g.addColorStop(0.63, pal.innerA(0.95));
  g.addColorStop(0.76, pal.midA(0.80));
  g.addColorStop(0.89, pal.outerA(0.46));
  g.addColorStop(1.00, pal.outerA(0));
  stripCtx.fillStyle = g;
  stripCtx.fillRect(0, 0, w, h);
}

function drawSmoothCurvePoints(ctx, pts) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) * 0.5;
    const my = (pts[i][1] + pts[i + 1][1]) * 0.5;
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
}

class PixelGrid {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
    // Track pixel tags: 0 = empty, 1 = body/garment, 2 = outline, 3 = eye/detail (skip rim)
    this.tags = new Uint8Array(w * h);
  }

  clear() {
    this.data.fill(0);
    this.tags.fill(0);
  }

  px(x, y, col, tag = 1) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const rgb = Array.isArray(col) ? col : parseHex(col);
    const p = iy * this.w + ix;
    const i = p * 4;
    this.data[i] = rgb[0];
    this.data[i + 1] = rgb[1];
    this.data[i + 2] = rgb[2];
    this.data[i + 3] = 255;
    this.tags[p] = tag;
  }

  fillRect(x, y, w, h, col, tag = 1) {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = Math.round(x + w);
    const y1 = Math.round(y + h);
    const rgb = Array.isArray(col) ? col : parseHex(col);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.px(px, py, rgb, tag);
      }
    }
  }

  // Ordered 2x2 Bayer dithered rectangle fill (ratio 0..1 of colB mixed into colA)
  ditherRect(x, y, w, h, colA, colB, ratio = 0.5, mode = 'flat', tag = 1) {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = Math.round(x + w);
    const y1 = Math.round(y + h);
    const rgbA = Array.isArray(colA) ? colA : parseHex(colA);
    const rgbB = Array.isArray(colB) ? colB : parseHex(colB);
    const spanW = Math.max(1, x1 - x0);
    const spanH = Math.max(1, y1 - y0);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        let t = ratio;
        if (mode === 'gradX') t = (px - x0) / spanW;
        else if (mode === 'gradY') t = (py - y0) / spanH;
        else if (mode === 'diag') t = ((px - x0) / spanW + (py - y0) / spanH) * 0.5;
        const bayer = (BAYER_2X2[py & 1][px & 1] + 0.5) / 4;
        this.px(px, py, t > bayer ? rgbB : rgbA, tag);
      }
    }
  }

  // Shaded pixel ellipse with 4-tone directional top-left lighting & Bayer 2x2 transition
  ditherEllipse(cx, cy, rx, ry, colHi, colMid, colSh, tag = 1, colDeep = null) {
    const rxi = Math.max(1, rx);
    const ryi = Math.max(1, ry);
    const x0 = Math.floor(cx - rxi);
    const x1 = Math.ceil(cx + rxi);
    const y0 = Math.floor(cy - ryi);
    const y1 = Math.ceil(cy + ryi);
    const cHi = Array.isArray(colHi) ? colHi : parseHex(colHi);
    const cMid = Array.isArray(colMid) ? colMid : parseHex(colMid);
    const cSh = Array.isArray(colSh) ? colSh : parseHex(colSh);
    const cDeep = colDeep ? (Array.isArray(colDeep) ? colDeep : parseHex(colDeep)) : shadeRgb(cSh, 0.72);

    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const nx = (px - cx) / rxi;
        const ny = (py - cy) / ryi;
        if (nx * nx + ny * ny <= 1.03) {
          // Light comes from top-left (+front right for facing-right fighter = x*0.45 - y*0.65)
          const lit = (nx * 0.45 - ny * 0.65);
          const bayer = (BAYER_2X2[py & 1][px & 1] - 1.5) * 0.17;
          const v = lit + bayer;
          const col = v > 0.28 ? cHi : v > -0.14 ? cMid : v > -0.48 ? cSh : cDeep;
          this.px(px, py, col, tag);
        }
      }
    }
  }

  // Integer Bresenham limb segment with 4-tone directional pixel shading & Bayer dithering
  drawLimb(x0, y0, x1, y1, rStart, rEnd, colHi, colMid, colSh, tag = 1, colDeep = null) {
    const ix0 = Math.round(x0);
    const iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = ix1 - ix0;
    const dy = iy1 - iy0;
    const steps = Math.max(1, Math.abs(dx), Math.abs(dy));
    const cHi = Array.isArray(colHi) ? colHi : parseHex(colHi);
    const cMid = Array.isArray(colMid) ? colMid : parseHex(colMid);
    const cSh = Array.isArray(colSh) ? colSh : parseHex(colSh);
    const cDeep = colDeep ? (Array.isArray(colDeep) ? colDeep : parseHex(colDeep)) : shadeRgb(cSh, 0.74);
    const len = Math.hypot(dx, dy) || 1;
    // Normal pointing up/front
    const nx = -dy / len;
    const ny = dx / len;

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = Math.round(ix0 + dx * t);
      const cy = Math.round(iy0 + dy * t);
      const r = rStart + (rEnd - rStart) * t;
      const ri = Math.max(0, Math.round(r));
      for (let oy = -ri; oy <= ri; oy++) {
        for (let ox = -ri; ox <= ri; ox++) {
          if (ox * ox + oy * oy <= r * r + 0.35) {
            const px = cx + ox;
            const py = cy + oy;
            const side = (ox * nx + oy * ny - oy * 0.35) / Math.max(1, r * 0.75);
            const bayer = (BAYER_2X2[py & 1][px & 1] - 1.5) * 0.24;
            const v = side + bayer;
            const col = v > 0.36 ? cHi : v > -0.18 ? cMid : v > -0.58 ? cSh : cDeep;
            this.px(px, py, col, tag);
          }
        }
      }
    }
  }

  // 1px dark plum-black (#18101c) pixel outline around every non-transparent pixel
  applyOutline(outlineCol = OUTLINE_HEX) {
    const rgb = parseHex(outlineCol);
    const w = this.w;
    const h = this.h;
    const snapshot = new Uint8Array(this.tags);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (snapshot[p] !== 0) continue;
        const hasNeighbor =
          (x > 0 && snapshot[p - 1] !== 0) ||
          (x < w - 1 && snapshot[p + 1] !== 0) ||
          (y > 0 && snapshot[p - w] !== 0) ||
          (y < h - 1 && snapshot[p + w] !== 0);
        if (hasNeighbor) {
          this.px(x, y, rgb, 2);
        }
      }
    }
  }

  // Warm Octopath Traveler directional sunlit top-left rim pixel highlights
  applyOctopathRim(maxY = this.h) {
    const w = this.w;
    const h = Math.min(this.h, maxY);
    const snapshot = new Uint8Array(this.tags);
    const warm = [255, 240, 200];
    for (let y = 1; y < h; y++) {
      for (let x = 1; x < w; x++) {
        const p = y * w + x;
        if (snapshot[p] !== 1) continue;
        const topEdge = snapshot[p - w] === 2 || snapshot[p - w] === 0;
        const leftEdge = snapshot[p - 1] === 2 || snapshot[p - 1] === 0;
        if (topEdge && leftEdge) {
          const i = p * 4;
          const mixed = mixRgb([this.data[i], this.data[i + 1], this.data[i + 2]], warm, 0.38);
          this.data[i] = mixed[0];
          this.data[i + 1] = mixed[1];
          this.data[i + 2] = mixed[2];
        } else if (topEdge && (x & 1) === 0) {
          const i = p * 4;
          const mixed = mixRgb([this.data[i], this.data[i + 1], this.data[i + 2]], warm, 0.24);
          this.data[i] = mixed[0];
          this.data[i + 1] = mixed[1];
          this.data[i + 2] = mixed[2];
        }
      }
    }
  }

  // Clean per-pixel hit-flash / SF3 parry flash
  applyFlash(hitFlash, parryFlash) {
    if (!hitFlash && !parryFlash) return;
    const len = this.w * this.h;
    for (let p = 0; p < len; p++) {
      const i = p * 4;
      if (this.data[i + 3] === 0) continue;
      if (hitFlash) {
        if (this.tags[p] === 2) {
          // Keep crisp bright tinted edge so silhouette stays sharp
          this.data[i] = 248;
          this.data[i + 1] = 224;
          this.data[i + 2] = 184;
        } else {
          this.data[i] = 255;
          this.data[i + 1] = 255;
          this.data[i + 2] = 255;
        }
      } else if (parryFlash) {
        if (this.tags[p] === 2) {
          this.data[i] = 14;
          this.data[i + 1] = 116;
          this.data[i + 2] = 144;
        } else {
          this.data[i] = clampByte(Math.round(this.data[i] * 0.3 + 56 * 0.7));
          this.data[i + 1] = clampByte(Math.round(this.data[i + 1] * 0.3 + 210 * 0.7));
          this.data[i + 2] = 255;
        }
      }
    }
  }

  flushToContext(ctx) {
    const img = ctx.createImageData(this.w, this.h);
    img.data.set(this.data);
    ctx.putImageData(img, 0, 0);
  }
}

const fighterGrid = new PixelGrid(VW, VH);
const portraitGrid = new PixelGrid(PVW, PVH);

// ============================================================================
// FIGHTING STANCE KEYFRAME CHOREOGRAPHY (ALL 15+ COMBAT & MOVEMENT POSES!)
// ============================================================================
function computePose(fighter, frame) {
  const s = fighter.state;
  const m = fighter.currentMove;
  const st = fighter.stateTime || 0;
  const phase = frame * 0.15 + (fighter.playerIdx || 0) * 1.9;

  // Classic balanced SF3 fighting stance (feet grounded at y=0, heroic height ~104px)
  const p = {
    pelvisX: 0, pelvisY: -49,
    torsoLean: 0.08,
    headTilt: 0,
    bHipX: -7, bHipY: -47, bKneeX: -14, bKneeY: -24, bFootX: -18, bFootY: -2,
    fHipX: 7,  fHipY: -47, fKneeX: 16,  fKneeY: -23, fFootX: 17,  fFootY: -2,
    bShX: -11, bShY: -78, bElbX: -15, bElbY: -60, bHandX: 5,   bHandY: -68,
    fShX: 10,  fShY: -77, fElbX: 15,  fElbY: -60, fHandX: 25,  fHandY: -72,
    expr: 'focused',
    smear: null,
    breathY: 0,
  };

  if (s === FIGHTER_STATES.IDLE) {
    // Pixel-snapped SF3 idle breathing split bounce
    const breath = Math.round(Math.sin(phase) * 1.15);
    const sway = Math.round(Math.cos(phase * 0.5) * 1.4);
    const guard = Math.round(Math.sin(phase + 0.5) * 1.4);
    p.breathY = breath;
    p.pelvisX += sway * 0.5;
    p.pelvisY += breath * 1.5;
    p.torsoLean = 0.09 + Math.sin(phase * 0.5) * 0.03;
    p.bKneeX -= breath * 0.4; p.bKneeY += breath * 0.8;
    p.fKneeX += breath * 0.4; p.fKneeY += breath * 0.8;
    p.bShX += sway; p.bShY += breath * 2;
    p.fShX += sway; p.fShY += breath * 2;
    p.bElbX += sway; p.bElbY += breath * 2 + guard;
    p.bHandX += sway + guard * 0.5; p.bHandY += breath * 2 - guard;
    p.fElbX += sway; p.fElbY += breath * 2 - guard * 0.5;
    p.fHandX += sway - guard * 0.5; p.fHandY += breath * 2 + guard;
  } else if (s === FIGHTER_STATES.WALK_F || s === FIGHTER_STATES.WALK_B) {
    const dir = s === FIGHTER_STATES.WALK_F ? 1 : -1;
    const w = frame * 0.27 * dir;
    const stride = Math.sin(w) * 16;
    const liftF = Math.max(0, Math.cos(w)) * 7;
    const liftB = Math.max(0, -Math.cos(w)) * 7;
    const bob = Math.abs(Math.sin(w)) * -2.4;
    p.pelvisY = -49 + bob;
    p.torsoLean = dir > 0 ? 0.14 : 0.03;
    p.fFootX = 4 + stride; p.fFootY = -2 - liftF;
    p.fKneeX = 8 + stride * 0.65; p.fKneeY = -24 - liftF * 0.5;
    p.bFootX = -4 - stride; p.bFootY = -2 - liftB;
    p.bKneeX = -6 - stride * 0.65; p.bKneeY = -24 - liftB * 0.5;
    p.fHandX = 24 - stride * 0.25; p.fHandY = -72 + bob;
    p.bHandX = 6 + stride * 0.25; p.bHandY = -68 + bob;
  } else if (s === FIGHTER_STATES.DASH_F || s === FIGHTER_STATES.DASH_B) {
    const fwd = s === FIGHTER_STATES.DASH_F;
    p.pelvisY = -44;
    p.torsoLean = fwd ? 0.30 : -0.15;
    p.fFootX = fwd ? 22 : 12; p.fFootY = -7;
    p.bFootX = fwd ? -25 : -21; p.bFootY = -5;
    p.fKneeX = fwd ? 16 : 10; p.fKneeY = -24;
    p.bKneeX = fwd ? -16 : -14; p.bKneeY = -22;
    p.fHandX = fwd ? 28 : 16; p.fHandY = -64;
    p.bHandX = fwd ? -16 : 22; p.bHandY = -60;
  } else if (s === FIGHTER_STATES.CROUCH) {
    p.pelvisY = -30;
    p.torsoLean = 0.20;
    p.bKneeX = -18; p.bKneeY = -13; p.bFootX = -20; p.bFootY = -2;
    p.fKneeX = 18;  p.fKneeY = -16; p.fFootX = 14;  p.fFootY = -2;
    p.bShX = -6; p.bShY = -58; p.bElbX = -10; p.bElbY = -44; p.bHandX = 8; p.bHandY = -51;
    p.fShX = 10; p.fShY = -57; p.fElbX = 16; p.fElbY = -44; p.fHandX = 26; p.fHandY = -52;
  } else if (s === FIGHTER_STATES.JUMP || s === FIGHTER_STATES.FALLING_LAYER) {
    p.pelvisY = -53;
    p.torsoLean = 0.14;
    p.bKneeX = -12; p.bKneeY = -33; p.bFootX = -20; p.bFootY = -19;
    p.fKneeX = 18;  p.fKneeY = -35; p.fFootX = 12;  p.fFootY = -17;
    p.fHandX = 26; p.fHandY = -80;
    p.bHandX = -14; p.bHandY = -76;
  } else if (s === FIGHTER_STATES.BLOCK_HIGH || s === FIGHTER_STATES.BLOCK_LOW || s === FIGHTER_STATES.WAKEUP) {
    const low = s === FIGHTER_STATES.BLOCK_LOW;
    p.pelvisY = low ? -32 : -46;
    p.torsoLean = -0.07;
    if (low) { p.bKneeX = -18; p.bKneeY = -13; p.fKneeX = 16; p.fKneeY = -16; }
    const gy = low ? -54 : -75;
    p.bShX = -9; p.bShY = gy - 2; p.bElbX = 4; p.bElbY = gy + 12; p.bHandX = 16; p.bHandY = gy - 4;
    p.fShX = 6;  p.fShY = gy;     p.fElbX = 14; p.fElbY = gy + 10; p.fHandX = 21; p.fHandY = gy - 8;
    p.expr = 'grit';
  } else if (s === FIGHTER_STATES.HITSTUN) {
    p.pelvisY = -48;
    p.torsoLean = -0.28;
    p.headTilt = -0.32;
    p.bShX = -16; p.bShY = -76; p.bElbX = -24; p.bElbY = -63; p.bHandX = -18; p.bHandY = -51;
    p.fShX = 2;   p.fShY = -76; p.fElbX = 10;  p.fElbY = -63; p.fHandX = 16;  p.fHandY = -53;
    p.expr = 'pain';
  } else if (s === FIGHTER_STATES.LAUNCHED || s === FIGHTER_STATES.THROWN) {
    p.pelvisY = -54;
    p.torsoLean = -0.58;
    p.headTilt = -0.40;
    p.bKneeX = -12; p.bKneeY = -36; p.bFootX = 6; p.bFootY = -28;
    p.fKneeX = 14; p.fKneeY = -40; p.fFootX = 28; p.fFootY = -30;
    p.fHandX = -14; p.fHandY = -84; p.bHandX = -24; p.bHandY = -70;
    p.expr = 'pain';
  } else if (s === FIGHTER_STATES.KNOCKDOWN || s === FIGHTER_STATES.DEFEAT) {
    p.pelvisX = -4; p.pelvisY = -12;
    p.torsoLean = -1.46;
    p.headTilt = -0.2;
    p.bHipX = -2; p.bHipY = -11; p.bKneeX = 16; p.bKneeY = -10; p.bFootX = 32; p.bFootY = -5;
    p.fHipX = 0;  p.fHipY = -13; p.fKneeX = 15; p.fKneeY = -18; p.fFootX = 30; p.fFootY = -7;
    p.bShX = -24; p.bShY = -12; p.bElbX = -30; p.bElbY = -6; p.bHandX = -22; p.bHandY = -3;
    p.fShX = -22; p.fShY = -16; p.fElbX = -14; p.fElbY = -8; p.fHandX = -6; p.fHandY = -4;
    p.expr = 'pain';
  } else if (s === FIGHTER_STATES.TAUNT || s === FIGHTER_STATES.VICTORY) {
    const wave = Math.sin(frame * 0.2) * 2.5;
    p.torsoLean = -0.04;
    p.bShX = -11; p.bShY = -78; p.bElbX = -19; p.bElbY = -62; p.bHandX = -15; p.bHandY = -48;
    p.fShX = 10;  p.fShY = -78; p.fElbX = 18;  p.fElbY = -94; p.fHandX = 15;  p.fHandY = -112 + wave;
    p.expr = 'shout';
  } else if (s === FIGHTER_STATES.THROW) {
    p.torsoLean = 0.28;
    p.fHandX = 38; p.fHandY = -78; p.fElbX = 24; p.fElbY = -70;
    p.bHandX = 32; p.bHandY = -66; p.bElbX = 14; p.bElbY = -62;
    p.expr = 'shout';
  } else if ((s === FIGHTER_STATES.ATTACK || s === FIGHTER_STATES.SPECIAL || s === FIGHTER_STATES.SUPER) && m) {
    const isStartup = st < m.startup;
    const isActive = st >= m.startup && st < m.startup + m.active;
    const isSuper = s === FIGHTER_STATES.SUPER;
    p.expr = isActive || isSuper ? 'shout' : 'focused';

    if (m.type === 'rising' || m.id === 'CR_HP') {
      p.pelvisY = -54;
      p.torsoLean = 0.06;
      p.fKneeX = 16; p.fKneeY = -35; p.fFootX = 10; p.fFootY = -16;
      p.bKneeX = -12; p.bKneeY = -25; p.bFootX = -16; p.bFootY = -4;
      p.fShX = 10; p.fShY = -80; p.fElbX = 14; p.fElbY = -98; p.fHandX = 12; p.fHandY = -115;
      p.bShX = -10; p.bShY = -76; p.bElbX = -21; p.bElbY = -63; p.bHandX = -15; p.bHandY = -49;
      if (isActive) p.smear = { type: 'uppercut', x: 14, y: -94 };
    } else if (m.anim === 'sweep') {
      p.pelvisY = -23;
      p.torsoLean = -0.30;
      p.bKneeX = -16; p.bKneeY = -11; p.bFootX = -18; p.bFootY = -2;
      p.fHipX = 6; p.fHipY = -23; p.fKneeX = 24; p.fKneeY = -15; p.fFootX = 44; p.fFootY = -6;
      p.bShX = -12; p.bShY = -48; p.bElbX = -20; p.bElbY = -29; p.bHandX = -19; p.bHandY = -6;
      p.fShX = 6; p.fShY = -48; p.fElbX = 16; p.fElbY = -39; p.fHandX = 24; p.fHandY = -44;
      if (isActive) p.smear = { type: 'sweep', x: 34, y: -12 };
    } else if (m.anim === 'kick') {
      const ext = isStartup ? 0.35 : (isActive ? 1.0 : 0.55);
      const high = !!m.heavy;
      p.pelvisY = -49;
      p.torsoLean = -0.20 * ext;
      p.bHipX = -8; p.bHipY = -47; p.bKneeX = -12; p.bKneeY = -24; p.bFootX = -14; p.bFootY = -2;
      p.fHipX = 6; p.fHipY = -49;
      p.fKneeX = 10 + 17 * ext; p.fKneeY = high ? -53 - 11 * ext : -43;
      p.fFootX = 14 + (high ? 35 : 28) * ext; p.fFootY = high ? -57 - 22 * ext : -43 - 8 * ext;
      p.bHandX = -17; p.bHandY = -68; p.fHandX = 14; p.fHandY = -74;
      if (isActive) p.smear = { type: high ? 'highKick' : 'lowKick', x: p.fFootX - 6, y: p.fFootY };
    } else if (m.type === 'projectile' || m.type === 'superBeam') {
      const thrust = isStartup ? 0 : 1;
      p.pelvisY = -45;
      p.torsoLean = thrust ? 0.25 : -0.15;
      p.bKneeX = -20; p.bKneeY = -23; p.bFootX = -24; p.bFootY = -2;
      p.fKneeX = 20; p.fKneeY = -23; p.fFootX = 22; p.fFootY = -2;
      if (!thrust) {
        p.bShX = -10; p.bShY = -74; p.bElbX = -23; p.bElbY = -62; p.bHandX = -11; p.bHandY = -58;
        p.fShX = 6;   p.fShY = -74; p.fElbX = -7;  p.fElbY = -58; p.fHandX = -5;  p.fHandY = -54;
      } else {
        p.bShX = -4; p.bShY = -74; p.bElbX = 14; p.bElbY = -70; p.bHandX = 34; p.bHandY = -70;
        p.fShX = 12; p.fShY = -74; p.fElbX = 26; p.fElbY = -68; p.fHandX = 40; p.fHandY = -68;
      }
    } else if (m.type === 'rush' || m.type === 'superRush' || m.type === 'slam') {
      p.pelvisY = -45;
      p.torsoLean = 0.36;
      p.fKneeX = 22; p.fKneeY = -26; p.fFootX = 18; p.fFootY = -6;
      p.bKneeX = -18; p.bKneeY = -24; p.bFootX = -24; p.bFootY = -8;
      p.fShX = 16; p.fShY = -72; p.fElbX = 28; p.fElbY = -70; p.fHandX = 43; p.fHandY = -70;
      p.bShX = -6; p.bShY = -72; p.bElbX = -19; p.bElbY = -62; p.bHandX = -22; p.bHandY = -54;
      if (isActive) p.smear = { type: 'heavyPunch', x: 42, y: -70 };
    } else {
      const ext = isStartup ? -0.25 : (isActive ? 1.0 : 0.4);
      const heavy = !!m.heavy;
      p.torsoLean = 0.11 + ext * (heavy ? 0.21 : 0.12);
      p.pelvisY = -48;
      if (heavy) {
        p.bShX = -4 + ext * 14; p.bShY = -76;
        p.bElbX = 6 + ext * 18; p.bElbY = -74;
        p.bHandX = 16 + ext * 30; p.bHandY = -75;
        p.fShX = 6 - ext * 8; p.fShY = -76;
        p.fElbX = 2 - ext * 10; p.fElbY = -62;
        p.fHandX = 10 - ext * 8; p.fHandY = -66;
      } else {
        p.fShX = 10 + ext * 6; p.fShY = -76;
        p.fElbX = 18 + ext * 12; p.fElbY = -74;
        p.fHandX = 22 + ext * 24; p.fHandY = -76;
        p.bHandX = 4; p.bHandY = -70;
      }
      if (isActive) p.smear = { type: heavy ? 'heavyPunch' : 'jab', x: heavy ? p.bHandX : p.fHandX, y: -75 };
    }
  }

  return p;
}

// ============================================================================
// 16-BIT PIXEL HEAD, HAIR, FACIAL HAIR, EYEWEAR & HEADWEAR RENDERER
// ============================================================================
function drawPixelHead(grid, cx, cy, rx, ry, app, skin, expr = 'focused', frame = 0, facing = 1, isPortrait = false) {
  const sHi = parseHex(skin.hi);
  const sMid = parseHex(skin.mid);
  const sSh = parseHex(skin.sh);
  const sDeep = shadeRgb(sSh, 0.72);
  const hCol = parseHex(app.hairColor || '#27272a');
  const hHi = shadeRgb(hCol, 1.38);
  const hSh = shadeRgb(hCol, 0.56);
  const hDeep = shadeRgb(hCol, 0.36);
  const dark = parseHex(OUTLINE_HEX);

  // --- Back Hair Layers ---
  if (app.hair === 'longDark' || app.hair === 'longBrown' || app.hair === 'blondeBangs' || app.hair === 'wavyBlonde') {
    const sway = Math.round(Math.sin(frame * 0.14) * 0.9);
    grid.ditherRect(cx - rx - 3 + sway, cy - 2, Math.max(4, Math.round(rx * 0.85)), ry * 2 + 4, hHi, hCol, 0.5, 'diag');
    grid.ditherRect(cx - rx - 3 + sway, cy + ry, Math.max(4, Math.round(rx * 0.8)), ry + 4, hCol, hSh, 0.5, 'gradY');
    grid.px(cx - rx - 2 + sway, cy + 2, hHi);
    grid.px(cx - rx - 1 + sway, cy + 5, hSh);
  } else if (app.hair === 'bobDark') {
    grid.ditherRect(cx - rx - 2, cy - 2, Math.max(4, Math.round(rx * 0.75)), ry + 4, hHi, hCol, 0.45, 'gradY');
    grid.ditherRect(cx + rx - 1, cy - 1, 2, ry + 1, hCol, hSh, 0.5);
  } else if (app.hair === 'braids') {
    // Snoop Dogg & KBJ: crisp pixel cornrow braids with highlights & gold/cyan beads!
    for (let b = 0; b < 4; b++) {
      const bx = cx - rx - 2 + b * 2;
      const sway = Math.round(Math.sin(frame * 0.16 + b * 0.7) * 0.9);
      const len = ry + 6 + (b % 2) * 2;
      for (let py = 0; py < len; py++) {
        grid.px(bx + (py > 3 ? sway : 0), cy - 1 + py, py % 2 === 0 ? hCol : hHi);
      }
      grid.px(bx + sway, cy - 1 + len, b % 2 === 0 ? '#facc15' : '#38bdf8');
    }
  } else if (app.hair === 'ponytail') {
    const sway = Math.round(Math.sin(frame * 0.18) * 1.1);
    grid.drawLimb(cx - rx, cy - 2, cx - rx - 4 + sway, cy + ry + 3, 1.8, 0.9, hHi, hCol, hSh, 1, hDeep);
    grid.px(cx - rx, cy - 2, app.topAccent || '#facc15', 3);
  } else if (app.headwear === 'ghutra') {
    // MBS crisp white & red-checked desert ghutra drape
    grid.ditherRect(cx - rx - 3, cy - ry - 1, rx * 2 + 3, ry * 2 + 5, '#f8fafc', '#e2e8f0', 0.25, 'gradY');
    for (let gy = cy - ry + 1; gy <= cy + ry + 3; gy += 2) {
      grid.px(cx - rx - 2, gy, '#dc2626');
      grid.px(cx - rx, gy + 1, '#dc2626');
      grid.px(cx - rx + 1, gy, '#dc2626');
    }
  }

  // --- Sculpted Pixel Skull, Cheekbone & Jawline (4-tone Bayer dithered) ---
  grid.ditherEllipse(cx, cy, rx, ry, sHi, sMid, sSh, 1, sDeep);
  // Subtle cheekbone / temple highlight
  grid.px(cx + 1, cy - 1, sHi);
  grid.px(cx + 2, cy + 1, sHi);
  // Ear on rear side
  const earX = cx - rx + 1;
  grid.px(earX, cy - 1, sMid);
  grid.px(earX, cy, sHi);
  grid.px(earX, cy + 1, sSh);
  if (app.accessory === 'goldHoops') {
    grid.px(earX, cy + 2, '#facc15', 3);
    grid.px(earX + 1, cy + 3, '#fde047', 3);
  }

  // Defined Nose Bridge + Tip + Nostril Shadow
  const noseX = Math.round(cx + rx * 0.65);
  grid.px(noseX - 1, cy - 1, sHi);
  grid.px(noseX, cy, sHi);
  grid.px(noseX + 1, cy + 1, sMid);
  grid.px(noseX, cy + 1, sSh);
  grid.px(noseX - 1, cy + 2, sSh);

  // --- Expressive Eyes, Brows & Eyewear ---
  const eyeY = Math.round(cy - ry * 0.14);
  const eyeX1 = Math.round(cx + rx * 0.08);
  const eyeX2 = Math.round(cx + rx * 0.64);
  const irisCol = app.eyewear === 'glasses' ? '#1e293b' : '#18101c';

  if (app.eyewear === 'shades') {
    // Glossy wraparound dark sunglasses with crisp diagonal reflection!
    grid.fillRect(cx - 2, eyeY - 1, rx + 3, 3, '#18181b', 3);
    grid.fillRect(cx - rx + 1, eyeY, rx, 1, '#27272a', 3); // temple arm
    grid.px(eyeX1, eyeY - 1, '#52525b', 3);
    grid.px(eyeX1 + 1, eyeY, '#3f3f46', 3);
    grid.px(eyeX2 - 1, eyeY - 1, '#f8fafc', 3);
    grid.px(eyeX2, eyeY, '#cbd5e1', 3);
  } else {
    // Expressive SNES/CPS-3 multi-pixel eyes (sclera + iris + upper lid shadow)
    // Rear eye (left-of-front in 3/4 view)
    grid.px(eyeX1, eyeY, '#ffffff', 3);
    grid.px(eyeX1 + 1, eyeY, irisCol, 3);
    grid.px(eyeX1, eyeY - 1, sSh);
    grid.px(eyeX1 + 1, eyeY - 1, dark, 3);
    // Front eye
    grid.px(eyeX2 - 1, eyeY, '#ffffff', 3);
    grid.px(eyeX2, eyeY, irisCol, 3);
    grid.px(eyeX2 - 1, eyeY - 1, dark, 3);
    if (isPortrait) {
      grid.px(eyeX1 + 1, eyeY + 1, sSh);
      grid.px(eyeX2, eyeY + 1, sSh);
    }

    // Eyebrows
    const browCol = app.hair === 'bald' ? [45, 32, 24] : hSh;
    const browY = eyeY - 2;
    if (app.browStyle === 'rockEyebrow') {
      // The Rock's iconic arched People's Eyebrow!
      grid.px(eyeX1, browY, browCol, 3);
      grid.px(eyeX1 + 1, browY - 1, browCol, 3);
      grid.px(eyeX1 + 2, browY - 1, browCol, 3);
      grid.px(eyeX2 - 1, browY, browCol, 3);
      grid.px(eyeX2, browY, browCol, 3);
    } else if (app.browStyle === 'angry' || expr === 'shout') {
      grid.px(eyeX1, browY - 1, browCol, 3);
      grid.px(eyeX1 + 1, browY, browCol, 3);
      grid.px(eyeX2 - 1, browY, browCol, 3);
      grid.px(eyeX2, browY - 1, browCol, 3);
    } else if (app.browStyle === 'stern') {
      grid.px(eyeX1, browY, browCol, 3);
      grid.px(eyeX1 + 1, browY, browCol, 3);
      grid.px(eyeX2 - 1, browY, browCol, 3);
      grid.px(eyeX2, browY, browCol, 3);
    } else {
      grid.px(eyeX1, browY, browCol, 3);
      grid.px(eyeX1 + 1, browY, browCol, 3);
      grid.px(eyeX2 - 1, browY, browCol, 3);
      grid.px(eyeX2, browY, browCol, 3);
    }

    if (app.eyewear === 'glasses') {
      // Sleek dark-rimmed frames around both eyes
      grid.px(eyeX1 - 1, eyeY - 1, '#27272a', 3);
      grid.px(eyeX1 - 1, eyeY, '#27272a', 3);
      grid.px(eyeX1, eyeY + 1, '#52525b', 3);
      grid.px(eyeX1 + 1, eyeY + 1, '#52525b', 3);
      grid.px(eyeX1 + 2, eyeY, '#27272a', 3); // bridge
      grid.px(eyeX2 - 1, eyeY + 1, '#52525b', 3);
      grid.px(eyeX2, eyeY + 1, '#52525b', 3);
      grid.px(eyeX2 + 1, eyeY - 1, '#27272a', 3);
      grid.px(cx - rx + 1, eyeY - 1, '#3f3f46', 3); // temple arm
      grid.px(eyeX1 - 2, eyeY - 1, '#3f3f46', 3);
    }
  }

  // --- Facial Hair (Bayer dithered stubble / beards / Santa beard) ---
  const my = Math.round(cy + ry * 0.48);
  if (app.facialHair === 'santaBeard') {
    grid.ditherEllipse(cx + 1, cy + ry + 1, rx, ry * 0.9, '#ffffff', '#e2e8f0', '#94a3b8');
    grid.fillRect(cx, my - 1, rx + 2, 2, '#ffffff');
    grid.px(cx + 2, my + 1, '#cbd5e1');
  } else if (app.facialHair === 'fullBeard') {
    grid.ditherRect(cx - rx + 2, cy + 2, rx * 2 - 2, ry - 1, hCol, hSh, 0.45, 'gradY');
    grid.px(cx + rx - 1, my + 1, hSh);
  } else if (app.facialHair === 'goatee') {
    grid.ditherRect(cx + 1, my, Math.max(3, rx - 2), Math.max(2, ry - 2), hCol, hSh, 0.4);
  } else if (app.facialHair === 'mustache') {
    grid.fillRect(cx + 1, my - 1, Math.max(3, rx - 1), 1, hCol);
    grid.px(cx + rx - 1, my, hSh);
  } else if (app.facialHair === 'stubble') {
    grid.ditherRect(cx - 1, my, rx + 1, 3, sMid, hSh, 0.42);
  }

  // --- Expressive Mouth ---
  if (app.facialHair !== 'santaBeard') {
    const mx = cx + 2;
    if (expr === 'shout' || expr === 'pain') {
      grid.fillRect(mx, my, 3, 2, '#7f1d1d', 3);
      grid.px(mx, my, '#ffffff', 3);
      grid.px(mx + 1, my, '#ffffff', 3);
      grid.px(mx + 2, my + 1, '#dc2626', 3);
    } else if (expr === 'grit') {
      grid.fillRect(mx - 1, my, 4, 1, '#ffffff', 3);
      grid.px(mx + 1, my, '#cbd5e1', 3);
    } else if (app.lipstick) {
      grid.px(mx, my, app.lipstick, 3);
      grid.px(mx + 1, my, app.lipstick, 3);
      grid.px(mx + 2, my, shadeRgb(parseHex(app.lipstick), 0.78), 3);
    } else {
      grid.px(mx, my, sSh, 3);
      grid.px(mx + 1, my, dark, 3);
      grid.px(mx + 2, my, sSh, 3);
      grid.px(mx + 1, my + 1, sSh);
    }
  }

  // --- Hairstyles (with strand highlights & sculpted volume) ---
  if (app.hair === 'bald') {
    grid.px(cx - 1, cy - ry + 2, sHi);
    grid.px(cx, cy - ry + 1, '#ffffff');
    grid.px(cx + 1, cy - ry + 1, sHi);
  } else if (app.hair === 'spikyBlonde' || app.hair === 'spikyDark') {
    grid.ditherRect(cx - rx, cy - ry - 2, rx * 2, 4, hHi, hCol, 0.35, 'gradY');
    grid.px(cx - 4, cy - ry - 3, hHi);
    grid.px(cx - 2, cy - ry - 4, hHi);
    grid.px(cx, cy - ry - 3, hCol);
    grid.px(cx + 2, cy - ry - 4, hHi);
    grid.px(cx + 4, cy - ry - 3, hCol);
    grid.px(cx - rx, cy - 1, hSh);
    grid.px(cx - rx + 1, cy - 2, hCol);
  } else if (app.hair === 'trumpHair') {
    grid.ditherRect(cx - rx - 1, cy - 2, 4, 5, hHi, hCol, 0.4);
    grid.px(cx - rx, cy - 1, hHi);
  } else if (app.hair === 'flatTop') {
    grid.ditherRect(cx - rx - 1, cy - ry - 3, rx * 2 + 2, 5, hHi, hCol, 0.45, 'gradY');
    grid.fillRect(cx - rx, cy - ry - 3, rx * 2, 1, hHi);
  } else if (app.hair === 'wildWhite' || app.hair === 'wildMane') {
    grid.ditherEllipse(cx - 1, cy - ry + 1, rx + 2, 4, hHi, hCol, hSh, 1, hDeep);
    grid.px(cx - rx - 2, cy - 1, hCol);
    grid.px(cx - rx - 2, cy - 3, hHi);
    grid.px(cx + rx, cy - 3, hHi);
  } else if (app.hair === 'highPompadour' || app.hair === 'swept' || app.hair === 'slicked') {
    const lift = app.hair === 'highPompadour' ? 4 : 3;
    grid.ditherRect(cx - rx, cy - ry - lift, rx * 2 + 2, lift + 2, hHi, hCol, 0.4, 'gradX');
    grid.px(cx + rx, cy - ry - lift + 1, hHi);
    grid.px(cx + rx + 1, cy - ry - lift + 2, hHi);
    grid.px(cx - rx, cy - 2, hSh);
  } else if (app.hair === 'kpopPart') {
    grid.ditherRect(cx - rx - 1, cy - ry - 2, rx * 2 + 2, 4, hHi, hCol, 0.45, 'gradY');
    grid.px(cx + 2, cy - ry + 2, hCol);
    grid.px(cx + 3, cy - ry + 2, hSh);
    grid.px(cx - 1, cy - ry + 2, hHi);
  } else if (app.hair === 'blondeBangs' || app.hair === 'shortBlonde') {
    grid.ditherRect(cx - rx, cy - ry - 2, rx * 2 + 1, 4, hHi, hCol, 0.4, 'gradY');
    grid.px(cx + 1, cy - ry + 2, hCol);
    grid.px(cx + 3, cy - ry + 2, hHi);
  } else if (app.hair === 'curlyShort' || app.hair === 'fluffyCurly' || app.hair === 'curlyTop') {
    grid.ditherEllipse(cx, cy - ry, rx + 1, 3.2, hHi, hCol, hSh, 1, hDeep);
    grid.px(cx - 3, cy - ry - 3, hHi);
    grid.px(cx, cy - ry - 3, hCol);
    grid.px(cx + 3, cy - ry - 3, hHi);
  } else if (app.hair === 'receding') {
    grid.ditherRect(cx - rx, cy - ry + 1, rx + 2, 2, hCol, hSh, 0.45);
    grid.px(cx - rx, cy - 1, hSh);
  } else if (app.hair === 'blondeBun') {
    grid.ditherRect(cx - rx, cy - ry - 1, rx * 2 + 1, 3, hHi, hCol, 0.4);
    grid.ditherEllipse(cx - rx - 2, cy - ry, 2.5, 2.5, hHi, hCol, hSh);
  } else if (app.hair === 'shortFade') {
    grid.ditherRect(cx - rx, cy - ry - 1, rx * 2, 3, hHi, hCol, 0.35, 'gradY');
    grid.ditherRect(cx - rx, cy - ry + 2, 2, 3, hCol, sMid, 0.5, 'gradY');
  } else if (app.hair !== 'santa' && app.hair !== 'braids') {
    grid.ditherRect(cx - rx, cy - ry - 2, rx * 2 + 1, 4, hHi, hCol, 0.45, 'gradY');
    grid.px(cx - rx, cy - 1, hSh);
    grid.px(cx - rx, cy, hSh);
    grid.px(cx + 1, cy - ry - 1, hHi);
  }

  // --- Structured Pixel Headwear ---
  if (app.headwear === 'magaCap' || app.headwear === 'baseballCap' || app.headwear === 'mathCap' || app.headwear === 'backwardsCap') {
    const capCol = app.headwear === 'magaCap' ? '#dc2626' : (app.headwear === 'backwardsCap' ? '#18181b' : '#1d4ed8');
    const cHi = shadeRgb(parseHex(capCol), 1.34);
    const cSh = shadeRgb(parseHex(capCol), 0.60);
    const capTop = cy - ry - 2;
    grid.ditherRect(cx - rx - 1, capTop, rx * 2 + 2, 5, cHi, parseHex(capCol), 0.4, 'gradX');
    grid.px(cx, capTop - 1, cSh); // top button
    const dir = app.headwear === 'backwardsCap' ? -1 : 1;
    if (dir > 0) {
      grid.fillRect(cx + 1, capTop + 4, rx + 5, 2, cSh);
      grid.fillRect(cx + 2, capTop + 4, rx + 3, 1, parseHex(capCol));
    } else {
      grid.fillRect(cx - rx - 5, capTop + 4, rx + 4, 2, cSh);
      grid.fillRect(cx - rx - 4, capTop + 4, rx + 3, 1, parseHex(capCol));
    }
    if (app.headwear === 'magaCap' || app.headwear === 'mathCap') {
      grid.fillRect(cx + 1, capTop + 1, 5, 2, '#ffffff', 3);
      grid.px(cx + 2, capTop + 1, '#fecaca', 3);
    }
  } else if (app.headwear === 'santaHat') {
    const flop = Math.round(Math.sin(frame * 0.14) * 1.2);
    grid.ditherRect(cx - rx, cy - ry - 4, rx * 2, 4, '#ef4444', '#b91c1c', 0.45, 'gradX');
    grid.fillRect(cx - rx - 3, cy - ry - 2 + flop, 4, 3, '#dc2626');
    grid.ditherEllipse(cx - rx - 4, cy - ry + 1 + flop, 1.8, 1.8, '#ffffff', '#e2e8f0', '#cbd5e1');
    grid.ditherRect(cx - rx - 1, cy - ry - 1, rx * 2 + 2, 3, '#ffffff', '#cbd5e1', 0.25, 'gradY');
  } else if (app.headwear === 'headband') {
    grid.fillRect(cx - rx, cy - ry + 1, rx * 2 + 1, 2, app.topAccent || '#7e22ce', 3);
    const tail = Math.round(Math.sin(frame * 0.2) * 1);
    grid.px(cx - rx - 2, cy - ry + 2 + tail, app.topAccent || '#7e22ce');
    grid.px(cx - rx - 3, cy - ry + 3 + tail, app.topAccent || '#7e22ce');
  } else if (app.headwear === 'ghutra') {
    grid.fillRect(cx - rx - 1, cy - ry - 1, rx * 2 + 2, 2, '#111115', 3);
    grid.px(cx, cy - ry - 1, '#3f3f46', 3);
  } else if (app.headwear === 'generalCap') {
    grid.ditherRect(cx - rx - 1, cy - ry - 3, rx * 2 + 2, 4, '#5c6f4b', '#3f4f36', 0.4);
    grid.fillRect(cx + 1, cy - ry + 1, rx + 4, 1, '#111115');
    grid.fillRect(cx + 2, cy - ry - 2, 2, 2, '#facc15', 3);
  }

  void facing;
}

// ============================================================================
// PROCEDURAL 64x80 VIRTUAL PIXEL-ART FIGHTER RENDERER
// ============================================================================
function renderProceduralFighterToGrid(grid, fighter, frame) {
  grid.clear();

  const app = getAppearance(fighter.def);
  const build = BUILDS[app.build] || BUILDS.athletic;
  const skin = SKIN_TONES[app.skin] || SKIN_TONES.fair;
  const isAlt = fighter.palette === fighter.def.altPalette;
  const pose = computePose(fighter, frame);

  const accCol = isAlt ? (fighter.def.altPalette?.accent || app.topAccent) : app.topAccent;
  const rawTop = isAlt ? (fighter.def.altPalette?.primary || fighter.def.altPalette?.accent || app.topColor) : app.topColor;
  const topCol = isAlt && rawTop === app.topColor ? shadeHex(app.topColor, 0.72) : rawTop;
  const topHi = shadeRgb(parseHex(topCol), 1.36);
  const topMid = parseHex(topCol);
  const topSh = shadeRgb(parseHex(topCol), 0.56);
  const topDeep = shadeRgb(parseHex(topCol), 0.36);

  const pantsCol = app.pantsColor || '#1e293b';
  const pantsHi = shadeRgb(parseHex(pantsCol), 1.30);
  const pantsMid = parseHex(pantsCol);
  const pantsSh = shadeRgb(parseHex(pantsCol), 0.54);
  const pantsDeep = shadeRgb(parseHex(pantsCol), 0.36);

  const shoeCol = app.shoesColor || '#111318';
  const shoeHi = shadeRgb(parseHex(shoeCol), 1.36);
  const shoeMid = parseHex(shoeCol);
  const shoeSh = shadeRgb(parseHex(shoeCol), 0.52);

  const sHi = parseHex(skin.hi);
  const sMid = parseHex(skin.mid);
  const sSh = parseHex(skin.sh);
  const sDeep = shadeRgb(sSh, 0.72);

  const bareArms = app.outfit === 'sleevelessMuscle' || app.outfit === 'basketballKit' || app.outfit === 'trackKit' || app.outfit === 'stageGlam';
  const shortSleeves = app.outfit === 'soccerKit' || app.outfit === 'baseballKit' || app.outfit === 'tennisKit' || app.outfit === 'chefCoat' || app.outfit === 'paisleyJersey';
  const shorts = app.outfit === 'basketballKit' || app.outfit === 'soccerKit' || app.outfit === 'tennisKit' || app.outfit === 'trackKit';
  const isRobe = app.outfit === 'judgeRobe' || app.outfit === 'thobe';
  const isDressShoe = app.outfit === 'suitTie' || app.outfit === 'maoSuit' || app.outfit === 'judgeRobe' || app.outfit === 'blazerFemale';

  const sw = build.shoulderW;
  const ww = build.waistW;
  const armR = Math.max(1.6, 1.95 * build.armW);
  const legR = Math.max(1.9, 2.4 * build.legW);

  const toVX = (lx, scaleX = 1) => V_CENTER_X + lx * scaleX * V_SCALE;
  const toVY = (ly) => Math.max(2, Math.min(V_GROUND_Y, V_GROUND_Y + ly * build.h * V_SCALE));

  // Helper to draw crisp pixel footwear (sneakers with midsole & toe cap, or polished dress shoes/boots)
  const drawPixelShoe = (fx, fy, cHi, cMid, cSh) => {
    const sx = Math.round(fx);
    const sy = Math.round(fy);
    grid.ditherRect(sx - 3, sy - 3, 7, 3, cHi, cMid, 0.35, 'gradY');
    grid.fillRect(sx + 3, sy - 2, 2, 2, cMid);
    if (isDressShoe) {
      grid.px(sx + 2, sy - 3, cHi); // polished toe sheen
      grid.fillRect(sx - 3, sy, 8, 1, cSh);
      grid.px(sx - 3, sy, shadeRgb(cSh, 0.7)); // heel
    } else {
      grid.px(sx + 1, sy - 3, '#f8fafc'); // laces/tongue accent
      grid.fillRect(sx - 3, sy, 8, 1, parseHex('#f1f5f9')); // white midsole
      grid.px(sx + 4, sy - 1, '#f8fafc'); // toe cap
    }
  };

  // Helper to draw crisp sculpted pixel fighting fist (thumb + knuckle highlight)
  const drawPixelFist = (hx, hy, gloveCol = null) => {
    const fx = Math.round(hx);
    const fy = Math.round(hy);
    const cHi = gloveCol ? shadeRgb(parseHex(gloveCol), 1.32) : sHi;
    const cMid = gloveCol ? parseHex(gloveCol) : sMid;
    const cSh = gloveCol ? shadeRgb(parseHex(gloveCol), 0.62) : sSh;
    grid.fillRect(fx - 2, fy - 2, 4, 4, cMid);
    grid.px(fx + 1, fy - 2, cHi);
    grid.px(fx + 2, fy - 1, cHi);
    grid.px(fx - 2, fy + 1, cSh);
    grid.px(fx - 1, fy + 1, cSh);
    grid.px(fx, fy - 2, cHi); // thumb knuckle
  };

  // --- 1. BACK ARM (shaded for pixel depth separation) ---
  const bArmTopM = bareArms ? sSh : topSh;
  const bArmTopH = bareArms ? sMid : topMid;
  const bArmTopS = shadeRgb(bArmTopM, 0.74);
  const bArmLowM = (bareArms || shortSleeves) ? sSh : topSh;
  const bArmLowH = (bareArms || shortSleeves) ? sMid : topMid;
  const bArmLowS = shadeRgb(bArmLowM, 0.74);

  grid.drawLimb(toVX(pose.bShX, sw), toVY(pose.bShY), toVX(pose.bElbX, sw), toVY(pose.bElbY), armR, armR * 0.88, bArmTopH, bArmTopM, bArmTopS);
  grid.drawLimb(toVX(pose.bElbX, sw), toVY(pose.bElbY), toVX(pose.bHandX, sw), toVY(pose.bHandY), armR * 0.88, armR * 0.74, bArmLowH, bArmLowM, bArmLowS);
  drawPixelFist(toVX(pose.bHandX, sw), toVY(pose.bHandY), app.outfit === 'racingSuit' ? accCol : null);

  // --- 2. BACK LEG (depth shaded) ---
  const bThighS = shadeRgb(pantsSh, 0.74);
  const bCalfH = shorts ? sMid : pantsMid;
  const bCalfM = shorts ? sSh : pantsSh;
  const bCalfS = shorts ? sDeep : bThighS;
  grid.drawLimb(toVX(pose.bHipX, ww), toVY(pose.bHipY), toVX(pose.bKneeX), toVY(pose.bKneeY), legR, legR * 0.85, pantsMid, pantsSh, bThighS);
  grid.drawLimb(toVX(pose.bKneeX), toVY(pose.bKneeY), toVX(pose.bFootX), toVY(pose.bFootY) - 1, legR * 0.85, legR * 0.7, bCalfH, bCalfM, bCalfS);
  drawPixelShoe(toVX(pose.bFootX), toVY(pose.bFootY), shoeMid, shoeSh, shadeRgb(shoeSh, 0.75));

  // --- 3. FRONT LEG ---
  const fCalfH = shorts ? sHi : pantsHi;
  const fCalfM = shorts ? sMid : pantsMid;
  const fCalfS = shorts ? sSh : pantsSh;
  grid.drawLimb(toVX(pose.fHipX, ww), toVY(pose.fHipY), toVX(pose.fKneeX), toVY(pose.fKneeY), legR, legR * 0.85, pantsHi, pantsMid, pantsSh, 1, pantsDeep);
  grid.drawLimb(toVX(pose.fKneeX), toVY(pose.fKneeY), toVX(pose.fFootX), toVY(pose.fFootY) - 1, legR * 0.85, legR * 0.7, fCalfH, fCalfM, fCalfS, 1, shorts ? sDeep : pantsDeep);
  drawPixelShoe(toVX(pose.fFootX), toVY(pose.fFootY), shoeHi, shoeMid, shoeSh);

  // Pelvis / Shorts / Belt bridge
  const pelVX = Math.round(toVX(pose.pelvisX));
  const pelVY = Math.round(toVY(pose.pelvisY));
  const halfWaist = Math.max(5, Math.round(6.6 * ww));
  grid.ditherRect(pelVX - halfWaist, pelVY - 2, halfWaist * 2, 6, pantsHi, pantsSh, 0.5, 'gradX');

  // --- 4. TORSO & TAILORED 16-BIT COSTUMES ---
  const chestHalf = Math.max(6, Math.round(9.0 * sw));
  const torsoH = Math.max(15, Math.round(21.0 * build.h));
  const leanShift = Math.sin(pose.torsoLean) * torsoH * 0.55;
  const isFlat = Math.abs(pose.torsoLean) > 1.0;

  let neckVX, neckVY, torsoMidX, torsoTopY;
  if (isFlat) {
    grid.ditherRect(pelVX - 19, pelVY - 4, 20, 7, topHi, topSh, 0.45, 'gradY');
    neckVX = pelVX - 20;
    neckVY = pelVY - 2;
    torsoMidX = pelVX - 10;
    torsoTopY = pelVY - 4;
  } else {
    torsoTopY = Math.max(10, pelVY - torsoH);
    for (let row = 0; row <= torsoH; row++) {
      const t = row / torsoH;
      const cx = Math.round(pelVX + leanShift * (1 - t));
      const hw = Math.round(chestHalf * (1 - t) + halfWaist * t);
      const y = torsoTopY + row;
      grid.ditherRect(cx - hw, y, hw * 2, 1, topHi, topSh, 0.42, 'gradX');
    }
    torsoMidX = Math.round(pelVX + leanShift * 0.65);
    neckVX = Math.round(pelVX + leanShift);
    neckVY = torsoTopY - 1;

    // --- Tailored Outfit Pixel Details (64x80 fidelity!) ---
    if (app.outfit === 'suitTie' || app.outfit === 'blazerFemale') {
      // Crisp V-neck white dress shirt, angled suit lapels, knotted tie & pocket square!
      for (let r = 0; r < 9; r++) {
        const w = Math.max(1, Math.round(4 - r * 0.35));
        grid.fillRect(torsoMidX - Math.floor(w / 2) + 1, torsoTopY + r, w, 1, '#f8fafc');
        // Suit lapels
        grid.px(torsoMidX - Math.floor(w / 2), torsoTopY + r, topSh);
        grid.px(torsoMidX + Math.ceil(w / 2) + 1, torsoTopY + r, topHi);
      }
      if (app.tieColor) {
        const tieSway = Math.round(Math.sin(frame * 0.2) * 0.9);
        const tieLen = app.tieLong ? torsoH - 1 : Math.round(torsoH * 0.68);
        const tCol = parseHex(app.tieColor);
        const tHi = shadeRgb(tCol, 1.3);
        grid.fillRect(torsoMidX + 1, torsoTopY + 1, 2, 2, tHi); // knot
        for (let ty = 3; ty < tieLen; ty++) {
          const tx = torsoMidX + 1 + (ty > 6 ? tieSway : 0);
          grid.px(tx, torsoTopY + ty, tCol);
          if (ty > 4 && ty < tieLen - 2) grid.px(tx + 1, torsoTopY + ty, shadeRgb(tCol, 0.72));
        }
      }
      grid.fillRect(torsoMidX - 4, torsoTopY + 5, 2, 1, '#ffffff'); // pocket square
      // Belt & metallic buckle
      grid.fillRect(pelVX - halfWaist, pelVY - 2, halfWaist * 2, 2, '#111115');
      grid.fillRect(pelVX, pelVY - 2, 2, 2, '#cbd5e1');
      grid.px(torsoMidX + 1, torsoTopY + 13, '#1e293b'); // suit button
    } else if (app.outfit === 'chefCoat') {
      // Double-breasted white chef jacket, red neckerchief knot, 2x3 buttons, waist apron!
      grid.fillRect(torsoMidX - 2, torsoTopY, 6, 4, '#dc2626');
      grid.px(torsoMidX + 1, torsoTopY + 4, '#b91c1c');
      for (let r = 0; r < 3; r++) {
        grid.px(torsoMidX - 2, torsoTopY + 5 + r * 4, '#111827');
        grid.px(torsoMidX + 3, torsoTopY + 5 + r * 4, '#111827');
      }
      grid.ditherRect(pelVX - halfWaist, pelVY - 3, halfWaist * 2, 8, '#1f2937', '#111827', 0.4, 'gradY');
      grid.fillRect(pelVX - halfWaist, pelVY - 4, halfWaist * 2, 1, '#f8fafc');
    } else if (app.outfit === 'sleevelessMuscle') {
      // Pectoral contours, bare collar V-neck, gold chain, Samoan/chest tattoo!
      grid.fillRect(torsoMidX - 2, torsoTopY, 6, 3, sMid);
      grid.px(torsoMidX - 1, torsoTopY + 6, topSh);
      grid.px(torsoMidX + 2, torsoTopY + 6, topSh);
      if (app.accessory === 'goldChain') {
        grid.px(torsoMidX - 2, torsoTopY + 2, '#facc15');
        grid.px(torsoMidX - 1, torsoTopY + 3, '#fde047');
        grid.px(torsoMidX, torsoTopY + 4, '#facc15');
        grid.px(torsoMidX + 1, torsoTopY + 4, '#fde047');
        grid.px(torsoMidX + 2, torsoTopY + 3, '#facc15');
        grid.px(torsoMidX + 3, torsoTopY + 2, '#facc15');
      }
      if (app.tattoo === 'samoan' || app.tattoo === 'chest') {
        grid.px(torsoMidX + 2, torsoTopY + 1, '#18181b');
        grid.px(torsoMidX + 3, torsoTopY + 2, '#18181b');
        grid.px(torsoMidX + 4, torsoTopY + 3, '#18181b');
      }
      grid.fillRect(pelVX - halfWaist, pelVY - 2, halfWaist * 2, 2, '#18181b');
    } else if (app.outfit === 'judoGi') {
      // Crossed V-lapels + black belt knot + dual swaying belt tails!
      grid.fillRect(torsoMidX, torsoTopY, 4, 5, sMid);
      grid.fillRect(torsoMidX - 2, torsoTopY + 2, 2, 4, '#cbd5e1');
      grid.fillRect(torsoMidX + 3, torsoTopY + 2, 2, 4, '#e2e8f0');
      grid.fillRect(pelVX - halfWaist, pelVY - 3, halfWaist * 2, 3, accCol || '#111115');
      grid.fillRect(pelVX, pelVY - 3, 2, 3, '#3f3f46'); // knot highlight
      const bSway = Math.round(Math.sin(frame * 0.22) * 1.4);
      grid.fillRect(pelVX, pelVY, 2, 6, accCol || '#111115');
      grid.px(pelVX + bSway, pelVY + 5, accCol || '#111115');
      grid.px(pelVX + 3 + bSway, pelVY + 6, accCol || '#111115');
    } else if (app.outfit === 'santaSuit') {
      // Plush fur collar, vertical fur placket, fur hem, black belt & gold buckle frame
      grid.ditherRect(torsoMidX, torsoTopY, 3, torsoH, '#ffffff', '#e2e8f0', 0.2, 'gradX');
      grid.ditherRect(neckVX - chestHalf + 1, torsoTopY, chestHalf * 2 - 2, 3, '#ffffff', '#e2e8f0', 0.25, 'gradY');
      grid.ditherRect(pelVX - halfWaist - 1, pelVY, halfWaist * 2 + 2, 3, '#ffffff', '#cbd5e1', 0.25, 'gradY');
      grid.fillRect(pelVX - halfWaist, pelVY - 4, halfWaist * 2, 3, '#111115');
      grid.fillRect(pelVX - 1, pelVY - 4, 4, 3, '#facc15');
      grid.px(pelVX, pelVY - 3, '#111115');
    } else if (app.outfit === 'basketballKit' || app.outfit === 'soccerKit' || app.outfit === 'baseballKit' || app.outfit === 'paisleyJersey' || app.outfit === 'tennisKit' || app.outfit === 'trackKit') {
      grid.fillRect(torsoMidX - 2, torsoTopY, 6, 3, accCol);
      grid.fillRect(neckVX - chestHalf + 1, torsoTopY + 2, 2, torsoH - 5, accCol);
      grid.fillRect(neckVX + chestHalf - 3, torsoTopY + 2, 2, torsoH - 5, accCol);
      if (app.jerseyNum) {
        grid.fillRect(torsoMidX - 1, torsoTopY + 6, 4, 5, accCol);
        grid.px(torsoMidX, torsoTopY + 8, topMid);
      }
      if (app.accessory === 'goldMedallion') {
        grid.px(torsoMidX - 1, torsoTopY + 2, '#facc15');
        grid.px(torsoMidX + 4, torsoTopY + 2, '#facc15');
        grid.fillRect(torsoMidX + 1, torsoTopY + 4, 2, 2, '#fde047');
        grid.px(torsoMidX, torsoTopY + 3, '#facc15');
        grid.px(torsoMidX + 3, torsoTopY + 3, '#facc15');
      }
    } else if (isRobe) {
      // Flowing SCOTUS Judicial Robe / MBS Thobe with vertical pleats & collar!
      grid.ditherRect(pelVX - halfWaist - 3, pelVY, halfWaist * 2 + 6, 15, topMid, topSh, 0.45, 'gradX');
      grid.fillRect(pelVX - 2, pelVY + 2, 1, 12, topDeep);
      grid.fillRect(pelVX + 3, pelVY + 2, 1, 12, topDeep);
      grid.fillRect(torsoMidX, torsoTopY, 4, 5, accCol);
    } else if (app.outfit === 'leatherJacket' || app.outfit === 'bomberTech' || app.outfit === 'hoodieTech') {
      // Structured collar, diagonal/vertical metallic zipper teeth, ribbed hem!
      grid.fillRect(torsoMidX - 2, torsoTopY, 5, 2, topDeep);
      const isDiag = app.outfit === 'leatherJacket';
      for (let z = 0; z < torsoH - 3; z += 2) {
        grid.px(torsoMidX + (isDiag ? Math.round(z * 0.18) : 1), torsoTopY + 1 + z, '#e2e8f0');
      }
      grid.fillRect(pelVX - halfWaist, pelVY - 3, halfWaist * 2, 2, accCol);
    } else {
      grid.fillRect(torsoMidX, torsoTopY + 1, 3, torsoH - 4, accCol);
      grid.fillRect(pelVX - halfWaist, pelVY - 3, halfWaist * 2, 2, accCol);
      grid.fillRect(pelVX, pelVY - 3, 2, 2, '#facc15');
    }
  }

  // Neck + Sculpted Pixel Head
  grid.ditherRect(neckVX - 2, neckVY - 3, 4, 5, sMid, sSh, 0.45, 'gradX');
  const headRX = Math.max(5, Math.round(6.6 * build.headScale));
  const headRY = Math.max(6, Math.round(7.2 * build.headScale));
  const headCX = Math.round(neckVX + (isFlat ? -3 : 1));
  const headCY = Math.round(neckVY - headRY - (isFlat ? 1 : 0));
  drawPixelHead(grid, headCX, headCY, headRX, headRY, app, skin, pose.expr, frame, fighter.facing, false);

  // --- 5. FRONT ARM (closest to camera + Samoan tattoo + white shirt cuffs + pixel fist!) ---
  const fArmTopH = bareArms ? sHi : topHi;
  const fArmTopM = bareArms ? sMid : topMid;
  const fArmTopS = bareArms ? sSh : topSh;
  const fArmLowH = (bareArms || shortSleeves) ? sHi : topHi;
  const fArmLowM = (bareArms || shortSleeves) ? sMid : topMid;
  const fArmLowS = (bareArms || shortSleeves) ? sSh : topSh;

  const fShVX = toVX(pose.fShX, sw);
  const fShVY = toVY(pose.fShY);
  const fElbVX = toVX(pose.fElbX, sw);
  const fElbVY = toVY(pose.fElbY);
  const fHandVX = toVX(pose.fHandX, sw);
  const fHandVY = toVY(pose.fHandY);

  grid.drawLimb(fShVX, fShVY, fElbVX, fElbVY, armR, armR * 0.88, fArmTopH, fArmTopM, fArmTopS);
  if (app.tattoo === 'samoan' && bareArms) {
    const tx = Math.round((fShVX + fElbVX) * 0.5);
    const ty = Math.round((fShVY + fElbVY) * 0.5);
    grid.px(tx, ty - 2, '#18181b');
    grid.px(tx + 1, ty - 1, '#18181b');
    grid.px(tx - 1, ty, '#18181b');
    grid.px(tx, ty + 1, '#18181b');
  }
  grid.drawLimb(fElbVX, fElbVY, fHandVX, fHandVY, armR * 0.88, armR * 0.74, fArmLowH, fArmLowM, fArmLowS);

  // Crisp cuffs on suitTie / santaSuit / racingSuit
  if (app.outfit === 'suitTie' || app.outfit === 'santaSuit' || app.outfit === 'blazerFemale') {
    const cx = Math.round(fElbVX * 0.25 + fHandVX * 0.75);
    const cy = Math.round(fElbVY * 0.25 + fHandVY * 0.75);
    grid.fillRect(cx - 1, cy - 1, 3, 3, '#ffffff');
  }
  drawPixelFist(fHandVX, fHandVY, app.outfit === 'racingSuit' ? accCol : null);

  // --- 6. AUTOMATIC 1PX DARK PLUM-BLACK OUTLINE + OCTOPATH RIM + PER-PIXEL FLASH ---
  grid.applyOutline(OUTLINE_HEX);
  grid.applyOctopathRim(VH - 5);

  const hitFlash = fighter.hitFlash > 0 && Math.floor(fighter.hitFlash / 2) % 2 === 0;
  const parryFlash = (fighter.parryFlash || 0) > 0;
  grid.applyFlash(hitFlash, parryFlash);

  return pose;
}

// ============================================================================
// GENUINE SPRITE SHEET POSE SELECTOR + PIXEL-SNAPPED IDLE BREATHING SPLIT
// ============================================================================
function selectSheetFrameIndex(fighter) {
  const s = fighter.state;
  const m = fighter.currentMove;
  if (s === FIGHTER_STATES.VICTORY) return 7;
  if (s === FIGHTER_STATES.HITSTUN || s === FIGHTER_STATES.LAUNCHED || s === FIGHTER_STATES.KNOCKDOWN || s === FIGHTER_STATES.DEFEAT || s === FIGHTER_STATES.THROWN) return 6;
  if (s === FIGHTER_STATES.BLOCK_HIGH || s === FIGHTER_STATES.BLOCK_LOW || s === FIGHTER_STATES.WAKEUP || s === FIGHTER_STATES.CROUCH) return 5;
  if (s === FIGHTER_STATES.SPECIAL || s === FIGHTER_STATES.SUPER || s === FIGHTER_STATES.TAUNT) return 4;
  if (s === FIGHTER_STATES.ATTACK) {
    if (m && (m.anim === 'kick' || m.anim === 'sweep')) return 3;
    return 2;
  }
  if (s === FIGHTER_STATES.THROW) return 2;
  if (s === FIGHTER_STATES.WALK_F || s === FIGHTER_STATES.WALK_B || s === FIGHTER_STATES.DASH_F || s === FIGHTER_STATES.DASH_B || s === FIGHTER_STATES.JUMP || s === FIGHTER_STATES.FALLING_LAYER) return 1;
  return 0;
}

function getOrCreateFighterCanvas(fighter) {
  if (fighter && fighter.groundY === 999) {
    if (!ephemeralFighterEntry) {
      const c = document.createElement('canvas');
      c.width = OUT_W;
      c.height = OUT_H;
      const cCtx = c.getContext('2d');
      cCtx.imageSmoothingEnabled = false;
      ephemeralFighterEntry = { canvas: c, ctx: cCtx };
    }
    return ephemeralFighterEntry;
  }
  if (fighter && typeof fighter === 'object' && fighterCanvasCache.has(fighter)) {
    return fighterCanvasCache.get(fighter);
  }
  const c = document.createElement('canvas');
  c.width = OUT_W;
  c.height = OUT_H;
  const cCtx = c.getContext('2d');
  cCtx.imageSmoothingEnabled = false;
  const entry = { canvas: c, ctx: cCtx };
  if (fighter && typeof fighter === 'object') {
    fighterCanvasCache.set(fighter, entry);
  }
  return entry;
}

function fighterFlashFlags(fighter) {
  const hitFlash = fighter.hitFlash > 0 && Math.floor(fighter.hitFlash / 2) % 2 === 0 ? 1 : 0;
  const parryFlash = (fighter.parryFlash || 0) > 0 ? 1 : 0;
  return { hitFlash, parryFlash };
}

function accessoryAnimTicks(frame) {
  return [
    Math.round(Math.sin(frame * 0.14) * 0.9),
    Math.round(Math.sin(frame * 0.16) * 0.9),
    Math.round(Math.sin(frame * 0.18) * 1.1),
    Math.round(Math.sin(frame * 0.2) * 0.9),
    Math.round(Math.sin(frame * 0.22) * 1.4),
    Math.round(Math.sin(frame * 0.14) * 1.2),
    Math.round(Math.sin(frame * 0.2)),
  ].join(',');
}

function poseRasterKey(fighter, frame) {
  const pose = computePose(fighter, frame);
  const { hitFlash, parryFlash } = fighterFlashFlags(fighter);
  const isAlt = fighter.palette === fighter.def?.altPalette ? 1 : 0;
  const parts = [
    fighter.def?.id || '',
    isAlt,
    fighter.state || '',
    (fighter.state === FIGHTER_STATES.ATTACK || fighter.state === FIGHTER_STATES.SPECIAL || fighter.state === FIGHTER_STATES.SUPER)
      ? (fighter.stateTime || 0)
      : 0,
    fighter.currentMove?.id || fighter.currentMove?.type || fighter.currentMove?.anim || '',
    hitFlash,
    parryFlash,
    fighter.facing || 1,
    accessoryAnimTicks(frame),
  ];
  for (const key of Object.keys(pose)) {
    const value = pose[key];
    if (value && typeof value === 'object') parts.push(JSON.stringify(value));
    else if (typeof value === 'number') {
      parts.push(key === 'torsoLean' || key === 'headTilt' ? Math.round(value * 20) / 20 : Math.round(value));
    } else parts.push(value);
  }
  return parts.join('|');
}

function sheetRasterKey(fighter, frame) {
  const { hitFlash, parryFlash } = fighterFlashFlags(fighter);
  const isAlt = fighter.palette === fighter.def?.altPalette ? 1 : 0;
  const frameIdx = selectSheetFrameIndex(fighter);
  let idleBreath = 0;
  if (fighter.state === FIGHTER_STATES.IDLE) {
    idleBreath = Math.round(Math.sin(frame * 0.14 + (fighter.playerIdx || 0) * 1.9));
  }
  const crouch = fighter.state === FIGHTER_STATES.CROUCH ? 1 : 0;
  return `${fighter.def?.id || ''}|${isAlt}|${frameIdx}|${idleBreath}|${crouch}|${hitFlash}|${parryFlash}`;
}

function getRasterCache(map, fighter) {
  let cache = map.get(fighter);
  if (!cache) {
    cache = new Map();
    map.set(fighter, cache);
  }
  return cache;
}

function lookupRasterCache(map, fighter, key) {
  if (!fighter || typeof fighter !== 'object' || fighter.groundY === 999) return null;
  const cache = map.get(fighter);
  if (!cache || !cache.has(key)) return null;
  const canvas = cache.get(key);
  cache.delete(key);
  cache.set(key, canvas);
  return canvas;
}

function storeRasterCache(map, fighter, key, srcCanvas) {
  if (!fighter || typeof fighter !== 'object' || fighter.groundY === 999) return;
  const cache = getRasterCache(map, fighter);
  if (cache.has(key)) cache.delete(key);
  const copy = document.createElement('canvas');
  copy.width = OUT_W;
  copy.height = OUT_H;
  const copyCtx = copy.getContext('2d');
  copyCtx.imageSmoothingEnabled = false;
  copyCtx.drawImage(srcCanvas, 0, 0);
  cache.set(key, copy);
  while (cache.size > PROCEDURAL_RASTER_CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
}

function blitCachedRaster(outCtx, cached) {
  outCtx.clearRect(0, 0, OUT_W, OUT_H);
  outCtx.imageSmoothingEnabled = false;
  outCtx.drawImage(cached, 0, 0);
}

// ============================================================================
// PUBLIC CONTRACT: renderFighterPixelCanvas(fighter, frame) -> 136x136 <canvas>
// ============================================================================
export function renderFighterPixelCanvas(fighter, frame = 0) {
  const { canvas: outCanvas, ctx: outCtx } = getOrCreateFighterCanvas(fighter);

  // NEVER fall back to fighter.def.spriteId! Only use genuine sheets matching fighter.def.id directly!
  const sheet = ASSETS.fighters?.[fighter.def.id];
  const hitFlash = fighter.hitFlash > 0 && Math.floor(fighter.hitFlash / 2) % 2 === 0;
  const parryFlash = (fighter.parryFlash || 0) > 0;
  const isAlt = fighter.palette === fighter.def.altPalette;

  if (sheet && sheet.width >= 136) {
    const sheetKey = sheetRasterKey(fighter, frame);
    const cachedSheet = lookupRasterCache(sheetRasterCache, fighter, sheetKey);
    if (cachedSheet) {
      blitCachedRaster(outCtx, cachedSheet);
      return outCanvas;
    }
    outCtx.clearRect(0, 0, OUT_W, OUT_H);
    outCtx.imageSmoothingEnabled = false;
    const numFrames = Math.max(1, Math.floor(sheet.width / 136));
    const frameIdx = Math.min(numFrames - 1, selectSheetFrameIndex(fighter));
    const fw = Math.floor(sheet.width / numFrames);
    const fh = sheet.height;
    const sx = frameIdx * fw;

    outCtx.save();
    outCtx.imageSmoothingEnabled = false;
    if (isAlt) {
      outCtx.filter = 'hue-rotate(155deg) saturate(1.15)';
    }

    if (fighter.state === FIGHTER_STATES.IDLE) {
      // Crisp pixel-snapped SF3 idle breathing split (legs planted at y=132, upper torso breathes!)
      const breathDy = Math.round(Math.sin(frame * 0.14 + (fighter.playerIdx || 0) * 1.9));
      const splitY = Math.round(fh * 0.62);
      const outSplitY = Math.round(OUT_H * 0.62);
      // Upper body
      outCtx.drawImage(sheet, sx, 0, fw, splitY, 0, breathDy, OUT_W, outSplitY);
      // Lower body planted
      outCtx.drawImage(sheet, sx, splitY, fw, fh - splitY, 0, outSplitY, OUT_W, OUT_H - outSplitY);
    } else if (fighter.state === FIGHTER_STATES.CROUCH) {
      // Crouch squash anchored at feet
      const crouchOff = 14;
      outCtx.drawImage(sheet, sx, 0, fw, fh, 0, crouchOff, OUT_W, OUT_H - crouchOff);
    } else {
      outCtx.drawImage(sheet, sx, 0, fw, fh, 0, 0, OUT_W, OUT_H);
    }
    outCtx.restore();

    // Per-pixel crisp hit-flash / SF3 parry flash
    if (hitFlash || parryFlash) {
      outCtx.save();
      outCtx.globalCompositeOperation = 'source-atop';
      outCtx.fillStyle = hitFlash ? 'rgba(255, 255, 255, 0.88)' : 'rgba(56, 189, 248, 0.74)';
      outCtx.fillRect(0, 0, OUT_W, OUT_H);
      outCtx.restore();
    }
    storeRasterCache(sheetRasterCache, fighter, sheetKey, outCanvas);
    return outCanvas;
  }

  const procKey = poseRasterKey(fighter, frame);
  const cachedProc = lookupRasterCache(proceduralRasterCache, fighter, procKey);
  if (cachedProc) {
    blitCachedRaster(outCtx, cachedProc);
    return outCanvas;
  }

  outCtx.clearRect(0, 0, OUT_W, OUT_H);
  outCtx.imageSmoothingEnabled = false;

  // Procedural 64x80 16-bit SNES / Octopath Traveler pixel-art fighter -> scaled ~1.7x into 136x136
  renderProceduralFighterToGrid(fighterGrid, fighter, frame);
  if (vCtx && vCanvas) {
    vCtx.clearRect(0, 0, VW, VH);
    fighterGrid.flushToContext(vCtx);
    outCtx.imageSmoothingEnabled = false;
    // 64x80 scaled into 108x136 centered at x=14 (center x=68); outline y=78 -> ~132.6px
    outCtx.drawImage(vCanvas, 14, 0, 108, 136);
  }
  storeRasterCache(proceduralRasterCache, fighter, procKey, outCanvas);
  return outCanvas;
}

// ============================================================================
// CRISP 64x64 16-BIT PIXEL-ART PORTRAITS (CHARACTER SELECT, HUD & CUT-INS)
// ============================================================================
function buildFighterPortraitCanvas(fighterDef) {
  const customImg = ASSETS.portraits?.[fighterDef.id];
  const cacheKey = `${fighterDef.id}:${customImg ? 'img' : 'proc'}`;
  if (portraitCanvasCache.has(cacheKey)) return portraitCanvasCache.get(cacheKey);

  const S = 64;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  if (customImg) {
    ctx.drawImage(customImg, 0, 0, S, S);
    portraitCanvasCache.set(cacheKey, c);
    return c;
  }

  // Render crisp 32x32 virtual pixel portrait -> scale 2x into 64x64 (ZERO smoothing!)
  const app = getAppearance(fighterDef);
  const skin = SKIN_TONES[app.skin] || SKIN_TONES.fair;
  const accent = fighterDef.palette?.accent || app.topAccent || '#facc15';
  const accRgb = parseHex(accent);
  const bgDark = parseHex('#0d1224');
  const bgMid = mixRgb(bgDark, accRgb, 0.32);
  const bgStripe = mixRgb(bgMid, [255, 255, 255], 0.16);

  portraitGrid.clear();
  // Bayer 2x2 dithered dark studio backdrop (tag 3 skips foreground outline pass)
  portraitGrid.ditherRect(0, 0, PVW, PVH, bgDark, bgMid, 0.5, 'diag', 3);
  // Dramatic diagonal speed stripe
  for (let y = 0; y < PVH; y++) {
    const sx = Math.round(PVW - y * 0.9);
    for (let dx = 0; dx < 5; dx++) {
      portraitGrid.px(sx + dx, y, bgStripe, 3);
    }
  }

  // Foreground character pixel grid layer (outlined separately on a clean pass!)
  const fg = new PixelGrid(PVW, PVH);
  const shCol = app.outfit === 'sleevelessMuscle' ? parseHex(skin.mid) : parseHex(app.topColor);
  const shHi = shadeRgb(shCol, 1.3);
  const shSh = shadeRgb(shCol, 0.58);

  // Broad shoulders & collar
  fg.ditherEllipse(16, 32, 13, 8, shHi, shCol, shSh);
  if (app.outfit === 'sleevelessMuscle') {
    fg.ditherRect(10, 25, 12, 7, parseHex(app.topColor), shadeRgb(parseHex(app.topColor), 0.6), 0.4, 'gradX');
    if (app.tattoo === 'samoan') {
      fg.px(6, 27, '#18181b'); fg.px(7, 28, '#18181b'); fg.px(6, 29, '#18181b');
    }
    if (app.accessory === 'goldChain') {
      fg.fillRect(12, 25, 8, 1, '#facc15');
      fg.fillRect(13, 26, 6, 1, '#fde047');
    }
  } else if (app.outfit === 'suitTie') {
    fg.fillRect(13, 25, 6, 7, '#f8fafc');
    if (app.tieColor) {
      fg.fillRect(15, 25, 2, 7, app.tieColor);
    }
  } else if (app.outfit === 'chefCoat') {
    fg.fillRect(13, 25, 6, 3, '#dc2626');
    fg.px(13, 29, '#111827'); fg.px(18, 29, '#111827');
  } else if (app.outfit === 'santaSuit') {
    fg.fillRect(8, 25, 16, 3, '#ffffff');
  } else if (app.outfit === 'judoGi') {
    fg.fillRect(14, 25, 4, 4, skin.mid);
  } else if (app.accessory === 'goldMedallion') {
    fg.px(13, 25, '#facc15'); fg.px(18, 25, '#facc15');
    fg.fillRect(15, 27, 2, 2, '#fde047');
  }

  // Neck + Pixel Close-up Head
  fg.ditherRect(13, 21, 6, 5, skin.hi, skin.sh, 0.45, 'gradX');
  drawPixelHead(fg, 16, 15, 7, 8, app, skin, 'focused', 0, 1, true);

  fg.applyOutline(OUTLINE_HEX);
  fg.applyOctopathRim(28);

  // Composite fg onto portraitGrid
  for (let p = 0; p < PVW * PVH; p++) {
    const i = p * 4;
    if (fg.data[i + 3] > 0) {
      portraitGrid.data[i] = fg.data[i];
      portraitGrid.data[i + 1] = fg.data[i + 1];
      portraitGrid.data[i + 2] = fg.data[i + 2];
      portraitGrid.data[i + 3] = 255;
    }
  }

  if (pvCtx && pvCanvas) {
    pvCtx.clearRect(0, 0, PVW, PVH);
    portraitGrid.flushToContext(pvCtx);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pvCanvas, 0, 0, S, S);
  }

  portraitCanvasCache.set(cacheKey, c);
  return c;
}

export function getFighterPortraitDataUrl(fighterDef) {
  if (!fighterDef) return '';
  const hasImg = !!ASSETS.portraits?.[fighterDef.id];
  const cacheKey = `${fighterDef.id}:${hasImg ? 'img' : 'proc'}`;
  if (portraitCache.has(cacheKey)) return portraitCache.get(cacheKey);
  const url = buildFighterPortraitCanvas(fighterDef).toDataURL('image/png');
  portraitCache.set(cacheKey, url);
  return url;
}

export function getFighterPortraitCanvas(fighterDef) {
  return buildFighterPortraitCanvas(fighterDef);
}

export function drawFighterPortrait(ctx, fighterDef, x, y, size, _isAlt = false, flip = false) {
  if (!fighterDef) return;
  const pCanvas = buildFighterPortraitCanvas(fighterDef);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (flip) {
    ctx.translate(Math.round(x + size), Math.round(y));
    ctx.scale(-1, 1);
    ctx.drawImage(pCanvas, 0, 0, Math.round(size), Math.round(size));
  } else {
    ctx.drawImage(pCanvas, Math.round(x), Math.round(y), Math.round(size), Math.round(size));
  }
  ctx.restore();
}

// ============================================================================
// SILKY ADDITIVE COMBAT VFX & MARTIAL-ARTS SMEAR ARCS (ZERO fillRect!)
// ============================================================================
function drawStarGlint(ctx, x, y, r, color = '#ffffff', rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = r * 0.22;
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(inner * 0.6, -inner * 0.6, r, 0);
  ctx.quadraticCurveTo(inner * 0.6, inner * 0.6, 0, r);
  ctx.quadraticCurveTo(-inner * 0.6, inner * 0.6, -r, 0);
  ctx.quadraticCurveTo(-inner * 0.6, -inner * 0.6, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRoundedCapsule(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

function drawTaperedCrescentArc(ctx, cx, cy, rOuter, rInner, startAng, endAng, accentCol, alpha = 1) {
  const pal = buildEnergyPalette(accentCol);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  const xStart = cx + Math.cos(startAng) * ((rOuter + rInner) * 0.5);
  const yStart = cy + Math.sin(startAng) * ((rOuter + rInner) * 0.5);
  const xEnd = cx + Math.cos(endAng) * rOuter;
  const yEnd = cy + Math.sin(endAng) * rOuter;

  // Layer 1: Feathered deep chromatic outer bloom trail
  const outerGrad = ctx.createLinearGradient(xStart, yStart, xEnd, yEnd);
  outerGrad.addColorStop(0, pal.outerA(0));
  outerGrad.addColorStop(0.32, pal.outerA(0.55));
  outerGrad.addColorStop(0.7, pal.midA(0.65));
  outerGrad.addColorStop(1, pal.innerA(0.45));
  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.arc(cx - 2, cy, rOuter + 4, startAng - 0.08, endAng + 0.03, false);
  ctx.arc(cx - (rOuter - rInner) * 0.55 - 4, cy, Math.max(2, rInner - 3), endAng + 0.03, startAng - 0.08, true);
  ctx.closePath();
  ctx.fill();

  // Layer 2: Multi-hue spectral crescent body (outer -> mid -> inner -> core)
  const grad = ctx.createLinearGradient(xStart, yStart, xEnd, yEnd);
  grad.addColorStop(0, pal.outerA(0));
  grad.addColorStop(0.28, pal.outerA(0.85));
  grad.addColorStop(0.56, pal.mid);
  grad.addColorStop(0.82, pal.inner);
  grad.addColorStop(1, pal.core);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter, startAng, endAng, false);
  ctx.arc(cx - (rOuter - rInner) * 0.45, cy, rInner, endAng, startAng, true);
  ctx.closePath();
  ctx.fill();

  // Layer 3: Incandescent razor-bright leading edge + trailing ember streaks
  const coreGrad = ctx.createLinearGradient(xStart, yStart, xEnd, yEnd);
  coreGrad.addColorStop(0, pal.midA(0));
  coreGrad.addColorStop(0.45, pal.inner);
  coreGrad.addColorStop(0.82, pal.core);
  coreGrad.addColorStop(1, '#ffffff');
  ctx.strokeStyle = coreGrad;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter - 1.5, startAng + 0.14, endAng, false);
  ctx.stroke();

  const span = endAng - startAng;
  for (let e = 0; e < 3; e++) {
    const ang = startAng + span * (0.18 + e * 0.24);
    const rr = rInner + (rOuter - rInner) * (0.25 + e * 0.25);
    const ex = cx + Math.cos(ang) * rr;
    const ey = cy + Math.sin(ang) * rr;
    const tx = cx + Math.cos(ang - 0.18) * (rr - 3);
    const ty = cy + Math.sin(ang - 0.18) * (rr - 3);
    ctx.strokeStyle = e === 0 ? pal.outer : e === 1 ? pal.mid : pal.core;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFighterCombatEffects(ctx, glowCtx, fighter, frame = 0) {
  if (!fighter) return;
  const pal = fighter.palette || { accent: '#38bdf8', accentGlow: '#38bdf8' };
  const state = fighter.state;
  const isSuper = state === FIGHTER_STATES.SUPER;
  const isSpecial = state === FIGHTER_STATES.SPECIAL;
  const isParry = (fighter.parryFlash || 0) > 0;
  const isBlockFlash = (state === FIGHTER_STATES.BLOCK_HIGH || state === FIGHTER_STATES.BLOCK_LOW) && (fighter.hitFlash || 0) > 0;
  const pose = computePose(fighter, frame);
  const fxColor = fighter.currentMove?.fxColor || pal.accent || '#38bdf8';
  const fxPal = buildEnergyPalette(fxColor);

  // 1. Volumetric Super Art / Parry / Full Meter glow aura on glowCtx
  if ((isSuper || isParry || (fighter.superMeter || 0) >= 100) && glowCtx) {
    const auraPal = isParry ? buildEnergyPalette('#38bdf8') : fxPal;
    glowCtx.save();
    glowCtx.translate(fighter.x, fighter.y - 54);
    const pulse = 0.16 + Math.sin(frame * 0.24) * 0.08;
    glowCtx.globalAlpha = isParry ? 0.82 : (isSuper ? 0.72 : pulse);
    const gRad = isSuper || isParry ? 82 : 46;
    const rad = glowCtx.createRadialGradient(0, 0, 5, 0, 0, gRad);
    rad.addColorStop(0, auraPal.core);
    rad.addColorStop(0.35, auraPal.inner);
    rad.addColorStop(0.68, auraPal.midA(0.55));
    rad.addColorStop(0.88, auraPal.outerA(0.28));
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    glowCtx.fillStyle = rad;
    glowCtx.beginPath();
    glowCtx.arc(0, 0, gRad, 0, Math.PI * 2);
    glowCtx.fill();
    glowCtx.restore();
  }

  ctx.save();
  ctx.translate(fighter.x, fighter.y);

  // Facing-aligned combat smears, rush cones, guard shields & parry rings
  ctx.save();
  ctx.scale(fighter.facing || 1, 1);

  // 2. Silky tapered martial-arts motion smear arcs on active strikes
  if (pose.smear) {
    const sm = pose.smear;
    if (sm.type === 'highKick' || sm.type === 'lowKick' || sm.type === 'sweep') {
      const cy = sm.type === 'sweep' ? -16 : -50;
      const rOut = sm.type === 'highKick' ? 54 : sm.type === 'sweep' ? 48 : 44;
      const rIn = sm.type === 'highKick' ? 35 : 28;
      drawTaperedCrescentArc(ctx, 8, cy, rOut, rIn, -1.18, 0.58, fxColor, 0.94);
      drawTaperedCrescentArc(ctx, 11, cy, rOut + 7, rOut + 1, -0.88, 0.48, fxPal.mid, 0.55);
      if (glowCtx) {
        glowCtx.save();
        glowCtx.translate(fighter.x, fighter.y);
        glowCtx.scale(fighter.facing || 1, 1);
        drawTaperedCrescentArc(glowCtx, 8, cy, rOut + 5, rIn - 2, -1.12, 0.58, fxColor, 0.72);
        glowCtx.restore();
      }
    } else if (sm.type === 'uppercut') {
      // Multi-hue rising uppercut flame plume (deep chromatic outer trail -> hue-shifted mid-flame -> bright primary -> hot core + embers)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const uOuter = ctx.createLinearGradient(sm.x - 16, -30, sm.x + 14, -138);
      uOuter.addColorStop(0, fxPal.outerA(0));
      uOuter.addColorStop(0.25, fxPal.outerA(0.75));
      uOuter.addColorStop(0.55, fxPal.midA(0.88));
      uOuter.addColorStop(0.84, fxPal.inner);
      uOuter.addColorStop(1, fxPal.core);
      ctx.fillStyle = uOuter;
      ctx.beginPath();
      ctx.moveTo(sm.x - 17, -34);
      ctx.bezierCurveTo(sm.x + 22, -58, sm.x + 28, -100, sm.x + 3, -138);
      ctx.bezierCurveTo(sm.x + 6, -98, sm.x - 2, -62, sm.x - 24, -36);
      ctx.closePath();
      ctx.fill();

      const uInner = ctx.createLinearGradient(sm.x - 10, -36, sm.x + 8, -130);
      uInner.addColorStop(0, fxPal.midA(0));
      uInner.addColorStop(0.35, fxPal.mid);
      uInner.addColorStop(0.72, fxPal.inner);
      uInner.addColorStop(1, fxPal.core);
      ctx.fillStyle = uInner;
      ctx.beginPath();
      ctx.moveTo(sm.x - 10, -38);
      ctx.bezierCurveTo(sm.x + 14, -60, sm.x + 18, -96, sm.x + 2, -130);
      ctx.bezierCurveTo(sm.x + 5, -96, sm.x + 1, -64, sm.x - 15, -40);
      ctx.closePath();
      ctx.fill();

      // Incandescent core filament + trailing rising ember streaks
      ctx.strokeStyle = fxPal.core;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sm.x - 5, -48);
      ctx.quadraticCurveTo(sm.x + 13, -86, sm.x + 2, -126);
      ctx.stroke();
      for (let e = 0; e < 4; e++) {
        const ep = (frame * 0.14 + e * 0.25) % 1;
        const ex = sm.x + Math.sin(e * 2.4 + frame * 0.2) * 11;
        const ey = -44 - ep * 82;
        ctx.strokeStyle = e % 2 === 0 ? fxPal.outer : fxPal.mid;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(ex - 2, ey + 9);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
      drawStarGlint(ctx, sm.x + 2, -124, 10, fxPal.core, frame * 0.25);
      ctx.restore();

      if (glowCtx) {
        glowCtx.save();
        glowCtx.translate(fighter.x, fighter.y);
        glowCtx.scale(fighter.facing || 1, 1);
        const ug = glowCtx.createLinearGradient(sm.x - 8, -36, sm.x + 6, -132);
        ug.addColorStop(0, fxPal.outerA(0.2));
        ug.addColorStop(0.45, fxPal.mid);
        ug.addColorStop(1, fxPal.core);
        glowCtx.strokeStyle = ug;
        glowCtx.lineWidth = 13;
        glowCtx.lineCap = 'round';
        glowCtx.globalAlpha = 0.68;
        glowCtx.beginPath();
        glowCtx.moveTo(sm.x - 8, -44);
        glowCtx.quadraticCurveTo(sm.x + 14, -84, sm.x + 2, -128);
        glowCtx.stroke();
        glowCtx.restore();
      }
    } else {
      // Multi-hue tapered punch thrust lance + crescent shock tip + trailing ember streaks
      const isHvy = sm.type === 'heavyPunch';
      const tailLen = isHvy ? 54 : 38;
      const tipX = sm.x + (isHvy ? 15 : 10);
      const halfW = isHvy ? 11.5 : 7.5;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // Tier 1: Deep chromatic outer trail -> mid flame
      const pOuter = ctx.createLinearGradient(tipX - tailLen * 1.15, sm.y, tipX, sm.y);
      pOuter.addColorStop(0, fxPal.outerA(0));
      pOuter.addColorStop(0.35, fxPal.outerA(0.68));
      pOuter.addColorStop(0.75, fxPal.midA(0.88));
      pOuter.addColorStop(1, fxPal.inner);
      ctx.fillStyle = pOuter;
      ctx.beginPath();
      ctx.moveTo(tipX - tailLen * 1.15, sm.y);
      ctx.quadraticCurveTo(tipX - tailLen * 0.34, sm.y - halfW * 1.28, tipX + 2, sm.y);
      ctx.quadraticCurveTo(tipX - tailLen * 0.34, sm.y + halfW * 1.28, tipX - tailLen * 1.15, sm.y);
      ctx.closePath();
      ctx.fill();

      // Tier 2: Vibrant mid -> primary lance
      const pGrad = ctx.createLinearGradient(tipX - tailLen, sm.y, tipX, sm.y);
      pGrad.addColorStop(0, fxPal.midA(0));
      pGrad.addColorStop(0.38, fxPal.mid);
      pGrad.addColorStop(0.78, fxPal.inner);
      pGrad.addColorStop(1, fxPal.core);
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.moveTo(tipX - tailLen, sm.y);
      ctx.quadraticCurveTo(tipX - tailLen * 0.28, sm.y - halfW * 0.85, tipX, sm.y);
      ctx.quadraticCurveTo(tipX - tailLen * 0.28, sm.y + halfW * 0.85, tipX - tailLen, sm.y);
      ctx.closePath();
      ctx.fill();

      // Tier 3: Hot incandescent core edge
      ctx.fillStyle = fxPal.core;
      ctx.beginPath();
      ctx.moveTo(tipX - tailLen * 0.68, sm.y);
      ctx.quadraticCurveTo(tipX - tailLen * 0.2, sm.y - halfW * 0.38, tipX - 1, sm.y);
      ctx.quadraticCurveTo(tipX - tailLen * 0.2, sm.y + halfW * 0.38, tipX - tailLen * 0.68, sm.y);
      ctx.closePath();
      ctx.fill();

      // Tier 4: Trailing ember streaks peeling backward off the fist
      for (let s = -1; s <= 1; s += 2) {
        ctx.strokeStyle = s < 0 ? fxPal.outer : fxPal.mid;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tipX - tailLen * 0.95, sm.y + s * halfW * 0.9);
        ctx.quadraticCurveTo(tipX - tailLen * 0.45, sm.y + s * halfW * 0.65, tipX - 6, sm.y + s * 3);
        ctx.stroke();
      }

      drawTaperedCrescentArc(ctx, tipX - 8, sm.y, isHvy ? 19 : 14, isHvy ? 13 : 9, -1.08, 1.08, fxColor, 0.9);
      ctx.restore();

      if (glowCtx) {
        glowCtx.save();
        glowCtx.translate(fighter.x, fighter.y);
        glowCtx.scale(fighter.facing || 1, 1);
        const pg = glowCtx.createLinearGradient(tipX - tailLen, sm.y, tipX, sm.y);
        pg.addColorStop(0, fxPal.outerA(0.2));
        pg.addColorStop(0.55, fxPal.mid);
        pg.addColorStop(1, fxPal.core);
        glowCtx.strokeStyle = pg;
        glowCtx.lineWidth = isHvy ? 12 : 8;
        glowCtx.lineCap = 'round';
        glowCtx.globalAlpha = 0.65;
        glowCtx.beginPath();
        glowCtx.moveTo(tipX - tailLen * 0.9, sm.y);
        glowCtx.lineTo(tipX, sm.y);
        glowCtx.stroke();
        glowCtx.restore();
      }
    }
  }

  // 3. Iconic SF3 Parry Shimmering Concentric Cyan Rings & Starburst
  if (isParry) {
    const prog = (14 - fighter.parryFlash) / 14;
    const pRad = 18 + (14 - fighter.parryFlash) * 3.4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pGlow = ctx.createRadialGradient(18, -62, 2, 18, -62, pRad * 1.15);
    pGlow.addColorStop(0, 'rgba(255,255,255,0.55)');
    pGlow.addColorStop(0.55, 'rgba(56,189,248,0.28)');
    pGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pGlow;
    ctx.beginPath();
    ctx.arc(18, -62, pRad * 1.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, 3.2 * (1 - prog * 0.5));
    ctx.beginPath();
    ctx.arc(18, -62, pRad, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.6;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(18, -62, pRad * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    drawStarGlint(ctx, 18, -62, 14 + prog * 8, '#ffffff', frame * 0.18);
    ctx.restore();
  }

  // 4. Guard / Hex Energy Shield & Mach Rush Wind Cones
  if (isBlockFlash) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const sg = ctx.createRadialGradient(20, -58, 6, 20, -58, 42);
    sg.addColorStop(0, 'rgba(124,232,255,0)');
    sg.addColorStop(0.7, 'rgba(56,189,248,0.45)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(20, -58, 42, -Math.PI * 0.55, Math.PI * 0.55);
    ctx.fill();
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(18, -58, 38, -Math.PI * 0.48, Math.PI * 0.48);
    ctx.stroke();
    ctx.restore();
  }

  if ((isSpecial || isSuper) && fighter.currentMove) {
    const m = fighter.currentMove;
    const isActive = fighter.stateTime >= m.startup && fighter.stateTime < m.startup + m.active;
    if (isActive) {
      if (m.reflect) {
        // Luminous Prismatic Holographic Dome with soft radially-fading honeycomb weave & counter-rotating arcs
        const sx = 10;
        const sy = -56;
        const domeR = 52;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // 1. Multi-stop iridescent spherical energy dome gradient
        const domeGrad = ctx.createRadialGradient(sx, sy, 4, sx, sy, domeR + 4);
        domeGrad.addColorStop(0.00, 'rgba(0,0,0,0)');
        domeGrad.addColorStop(0.35, fxPal.midA(0.18));
        domeGrad.addColorStop(0.68, fxPal.innerA(0.42));
        domeGrad.addColorStop(0.86, fxPal.outerA(0.50));
        domeGrad.addColorStop(1.00, fxPal.outerA(0));
        ctx.fillStyle = domeGrad;
        ctx.beginPath();
        ctx.arc(sx, sy, domeR + 4, 0, Math.PI * 2);
        ctx.fill();

        // 2. Soft radially-fading inner hexagonal honeycomb weave
        ctx.save();
        ctx.beginPath();
        ctx.arc(sx, sy, domeR - 3, 0, Math.PI * 2);
        ctx.clip();
        const hexR = 11;
        const dx = hexR * 1.5;
        const dy = hexR * Math.sqrt(3);
        const rotAng = frame * 0.018;
        ctx.translate(sx, sy);
        ctx.rotate(rotAng);
        for (let row = -3; row <= 3; row++) {
          for (let col = -3; col <= 3; col++) {
            const hx = col * dx;
            const hy = row * dy + (Math.abs(col) % 2 === 1 ? dy * 0.5 : 0);
            const dist = Math.hypot(hx, hy);
            if (dist > domeR + 6) continue;
            const radialFade = Math.max(0, 1 - dist / (domeR + 2));
            const shimmer = 0.55 + 0.45 * Math.sin(frame * 0.16 - dist * 0.11 + col);
            ctx.strokeStyle = (row + col) % 2 === 0 ? fxPal.innerA(radialFade * shimmer * 0.52) : fxPal.midA(radialFade * shimmer * 0.48);
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            for (let v = 0; v <= 6; v++) {
              const va = (v * Math.PI) / 3;
              const vx = hx + Math.cos(va) * (hexR - 1);
              const vy = hy + Math.sin(va) * (hexR - 1);
              if (v === 0) ctx.moveTo(vx, vy);
              else ctx.lineTo(vx, vy);
            }
            ctx.stroke();
          }
        }
        ctx.restore();

        // 3. Dual counter-rotating feathered chromatic energy arcs + glowing star-glint vertex nodes
        const a1 = frame * 0.095;
        const a2 = -frame * 0.072;
        const arcG1 = ctx.createLinearGradient(
          sx + Math.cos(a1) * 46, sy + Math.sin(a1) * 46,
          sx + Math.cos(a1 + Math.PI * 1.25) * 46, sy + Math.sin(a1 + Math.PI * 1.25) * 46
        );
        arcG1.addColorStop(0, fxPal.innerA(0));
        arcG1.addColorStop(0.35, fxPal.inner);
        arcG1.addColorStop(0.75, fxPal.core);
        arcG1.addColorStop(1, fxPal.innerA(0));
        ctx.strokeStyle = arcG1;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(sx, sy, 46, a1, a1 + Math.PI * 1.35);
        ctx.stroke();

        const arcG2 = ctx.createLinearGradient(
          sx + Math.cos(a2) * 50, sy + Math.sin(a2) * 50,
          sx + Math.cos(a2 + Math.PI * 1.3) * 50, sy + Math.sin(a2 + Math.PI * 1.3) * 50
        );
        arcG2.addColorStop(0, fxPal.outerA(0));
        arcG2.addColorStop(0.4, fxPal.outer);
        arcG2.addColorStop(0.75, fxPal.mid);
        arcG2.addColorStop(1, fxPal.outerA(0));
        ctx.strokeStyle = arcG2;
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(sx, sy, 50, a2, a2 + Math.PI * 1.3);
        ctx.stroke();

        for (let k = 0; k < 6; k++) {
          const va = frame * 0.055 + (k * Math.PI) / 3;
          const vx = sx + Math.cos(va) * 46;
          const vy = sy + Math.sin(va) * 46;
          drawStarGlint(ctx, vx, vy, k % 2 === 0 ? 5.8 : 4.2, k % 2 === 0 ? fxPal.core : fxPal.mid, va);
        }
        ctx.restore();

        if (glowCtx) {
          glowCtx.save();
          glowCtx.translate(fighter.x, fighter.y);
          glowCtx.scale(fighter.facing || 1, 1);
          const gg = glowCtx.createRadialGradient(sx, sy, 14, sx, sy, domeR + 14);
          gg.addColorStop(0, 'rgba(0,0,0,0)');
          gg.addColorStop(0.6, fxPal.midA(0.42));
          gg.addColorStop(0.85, fxPal.outerA(0.35));
          gg.addColorStop(1, 'rgba(0,0,0,0)');
          glowCtx.fillStyle = gg;
          glowCtx.beginPath();
          glowCtx.arc(sx, sy, domeR + 14, 0, Math.PI * 2);
          glowCtx.fill();
          glowCtx.restore();
        }
      } else if (m.type === 'rush' || m.type === 'superRush') {
        // Multi-layered spectral Mach shockwave cone + twin chromatic slipstream ribbons + trailing embers!
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        const outerCone = ctx.createLinearGradient(-46, -56, 62, -56);
        outerCone.addColorStop(0, fxPal.outerA(0));
        outerCone.addColorStop(0.35, fxPal.outerA(0.65));
        outerCone.addColorStop(0.75, fxPal.midA(0.85));
        outerCone.addColorStop(1, fxPal.inner);
        ctx.fillStyle = outerCone;
        ctx.beginPath();
        ctx.moveTo(62, -56);
        ctx.quadraticCurveTo(18, -94, -46, -100);
        ctx.quadraticCurveTo(-14, -56, -46, -12);
        ctx.quadraticCurveTo(18, -18, 62, -56);
        ctx.closePath();
        ctx.fill();

        const coneGrad = ctx.createLinearGradient(-32, -56, 58, -56);
        coneGrad.addColorStop(0, fxPal.midA(0));
        coneGrad.addColorStop(0.45, fxPal.midA(0.85));
        coneGrad.addColorStop(0.82, fxPal.inner);
        coneGrad.addColorStop(1, fxPal.core);
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(58, -56);
        ctx.quadraticCurveTo(18, -84, -32, -88);
        ctx.quadraticCurveTo(-10, -56, -32, -24);
        ctx.quadraticCurveTo(18, -28, 58, -56);
        ctx.closePath();
        ctx.fill();

        // Crisp incandescent nose shock arc
        ctx.strokeStyle = fxPal.core;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-18, -82);
        ctx.quadraticCurveTo(28, -74, 58, -56);
        ctx.quadraticCurveTo(28, -38, -18, -30);
        ctx.stroke();

        // Twin trailing wind/plasma ember streaks
        for (let s = -1; s <= 1; s += 2) {
          ctx.strokeStyle = s < 0 ? fxPal.outer : fxPal.mid;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(-48, -56 + s * 34 + Math.sin(frame * 0.4 + s) * 4);
          ctx.quadraticCurveTo(-6, -56 + s * 28, 34, -56 + s * 14);
          ctx.stroke();
        }
        ctx.restore();

        if (glowCtx) {
          glowCtx.save();
          glowCtx.translate(fighter.x, fighter.y);
          glowCtx.scale(fighter.facing || 1, 1);
          const mg = glowCtx.createRadialGradient(24, -56, 6, 16, -56, 60);
          mg.addColorStop(0, fxPal.core);
          mg.addColorStop(0.35, fxPal.inner);
          mg.addColorStop(0.68, fxPal.midA(0.55));
          mg.addColorStop(1, 'rgba(0,0,0,0)');
          glowCtx.fillStyle = mg;
          glowCtx.globalAlpha = 0.68;
          glowCtx.beginPath();
          glowCtx.arc(16, -56, 60, 0, Math.PI * 2);
          glowCtx.fill();
          glowCtx.restore();
        }
      }
    }
  }

  ctx.restore(); // end facing

  // 5. Dizzy / Stunned orbiting SF3 sparkle stars (4-point stars, zero fillRect!)
  if ((fighter.dizzyTimer || 0) > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4; k++) {
      const a = frame * 0.22 + (k * Math.PI) / 2;
      const sx = Math.cos(a) * 23;
      const sy = -116 + Math.sin(a) * 6;
      drawStarGlint(ctx, sx, sy, k % 2 === 0 ? 5.5 : 4.2, k % 2 === 0 ? '#fde047' : '#ffffff', a);
    }
    ctx.restore();
  }

  // 6. Taunt speech bubble (smooth rounded capsule, zero fillRect!)
  if (state === FIGHTER_STATES.TAUNT && fighter.def?.tauntText) {
    ctx.save();
    const text = fighter.def.tauntText;
    ctx.font = 'bold 7px "Press Start 2P", monospace';
    const tw = Math.round(ctx.measureText(text).width + 16);
    const bx = Math.round(-tw / 2);
    drawRoundedCapsule(ctx, bx - 1, -141, tw + 2, 18, 6);
    ctx.fillStyle = '#18101c';
    ctx.fill();
    drawRoundedCapsule(ctx, bx, -140, tw, 16, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.fillStyle = '#18101c';
    ctx.textAlign = 'center';
    ctx.fillText(text, 0, -129);
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// MAIN 2D FIGHTER DRAW CALL (CRT / RAW PIXEL MODES USING 16-BIT PIXEL CANVAS!)
// ============================================================================
export function drawFighter(ctx, glowCtx, fighter, frame) {
  const state = fighter.state;
  const isSuper = state === FIGHTER_STATES.SUPER;
  const isSpecial = state === FIGHTER_STATES.SPECIAL;
  const isDash = state === FIGHTER_STATES.DASH_F || state === FIGHTER_STATES.DASH_B;
  const isParry = (fighter.parryFlash || 0) > 0;

  const pixelCanvas = renderFighterPixelCanvas(fighter, frame);

  ctx.save();
  ctx.translate(Math.round(fighter.x), Math.round(fighter.y));

  // Smooth elliptical ground shadow (zero fillRect)
  const distFromGround = Math.max(0, fighter.groundY - fighter.y);
  const shadowScale = Math.max(0.35, 1 - distFromGround / 230);
  const sw = 34 * shadowScale;
  const sh = 7.5 * shadowScale;
  ctx.save();
  ctx.translate(0, Math.round(distFromGround));
  ctx.fillStyle = 'rgba(10, 6, 18, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 0, sw + 4, sh + 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(10, 6, 18, 0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 0, sw, sh, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Crisp SF3 pixel afterimage trails on Dash / Special / Super / Parry
  if (isDash || isSpecial || isSuper || isParry) {
    for (let g = 3; g >= 1; g--) {
      ctx.save();
      ctx.translate(Math.round(-(fighter.vx || fighter.facing * 2.5) * g * 1.8), 0);
      ctx.scale(fighter.facing, 1);
      ctx.globalAlpha = (isSuper || isParry ? 0.34 : 0.20) / g;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(pixelCanvas, -FOOT_X, -FOOT_Y, OUT_W, OUT_H);
      ctx.restore();
    }
  }

  // Main razor-sharp 16-bit pixel fighter draw (nearest-neighbor!)
  ctx.save();
  ctx.scale(fighter.facing, 1);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pixelCanvas, -FOOT_X, -FOOT_Y, OUT_W, OUT_H);
  ctx.restore();

  ctx.restore();

  // Combat smears, parry rings, shields, Mach cones, dizzy stars & taunt bubbles
  drawFighterCombatEffects(ctx, glowCtx, fighter, frame);
}

// ============================================================================
// SILKY CAPCOM / OCTOPATH II ENERGY BEAMS & CHARACTER-UNIQUE PROJECTILES
// ============================================================================
function drawLightningArc(ctx, x0, y0, x1, y1, jitter, color, width = 2) {
  const segs = 8;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    ctx.lineTo(
      x0 + (x1 - x0) * t + (Math.random() - 0.5) * jitter,
      y0 + (y1 - y0) * t + (Math.random() - 0.5) * jitter
    );
  }
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

export function drawProjectile(ctx, glowCtx, p, frame) {
  const pal = buildEnergyPalette(p.color || '#38bdf8');
  ctx.save();
  ctx.translate(p.x, p.y);

  if (p.isSuperBeam) {
    const dir = p.dir || 1;
    const isDrop = p.style === 'orbitalDrop' || p.style === 'giantGavel';
    const pulse = Math.sin(frame * 0.72) * 5;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (isDrop) {
      // VERTICAL ORBITAL SKY-LANCE: Feathered spectral columns (ZERO hard triangle walls!),
      // 3 helical quadratic plasma ribbons, turbulent multi-hue ground impact plumes & 12 spiraling embers!
      const topW = 16 + pulse * 0.45;
      const botW = 68 + pulse;

      // Pass 1: Soft feathered horizontal linear/radial alpha-faded columns
      if (beamCanvas && beamCtx && hStripCanvas && hStripCtx) {
        fillSpectralStrip(hStripCtx, 256, 4, true, pal);
        beamCtx.clearRect(0, 0, BEAM_BUF_W, BEAM_BUF_H);
        beamCtx.globalCompositeOperation = 'source-over';
        const cx = 180;
        const totalH = 340;
        for (let rowY = 0; rowY < totalH; rowY += 2) {
          const t = rowY / totalH;
          const baseW = topW * (1 - t) + botW * Math.pow(t, 1.15);
          const shimmer = 1 + 0.075 * Math.sin(t * 11 - frame * 0.34) + 0.035 * Math.cos(t * 19 + frame * 0.48);
          const halfW = Math.min(172, baseW * shimmer * 1.55);
          const swayX = Math.sin(t * 7.5 - frame * 0.28) * (2.5 + t * 4);
          const topFade = t < 0.24 ? Math.pow(t / 0.24, 1.35) : 1;
          const botFade = t > 0.89 ? Math.max(0, 1 - (t - 0.89) / 0.11) : 1;
          beamCtx.globalAlpha = topFade * botFade;
          beamCtx.drawImage(hStripCanvas, 0, 1, 256, 2, cx + swayX - halfW, rowY, halfW * 2, 2);
        }
        beamCtx.globalAlpha = 1;
        ctx.drawImage(beamCanvas, 0, 0, 360, totalH, -cx, -292, 360, totalH);
      } else {
        // Fallback feathered radial lobes for headless contexts
        for (let s = 0; s < 10; s++) {
          const t = s / 9;
          const yy = -260 + t * 280;
          const rw = (topW * (1 - t) + botW * t) * 1.5;
          ctx.save();
          ctx.translate(0, yy);
          ctx.scale(1, 2.2);
          const cg = ctx.createRadialGradient(0, 0, 1, 0, 0, rw);
          cg.addColorStop(0, pal.core);
          cg.addColorStop(0.28, pal.inner);
          cg.addColorStop(0.58, pal.midA(0.75));
          cg.addColorStop(0.84, pal.outerA(0.35));
          cg.addColorStop(1, pal.outerA(0));
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(0, 0, rw, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Pass 1b: Feathered inner incandescent vertical plume (soft radial stretch, zero hard walls)
      ctx.save();
      ctx.translate(0, -110);
      ctx.scale(1, 4.2);
      const coreCol = ctx.createRadialGradient(0, 0, 2, 0, 0, botW * 0.56);
      coreCol.addColorStop(0, pal.core);
      coreCol.addColorStop(0.35, pal.innerA(0.72));
      coreCol.addColorStop(0.72, pal.midA(0.25));
      coreCol.addColorStop(1, pal.outerA(0));
      ctx.fillStyle = coreCol;
      ctx.beginPath();
      ctx.arc(0, 0, botW * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Pass 2: 3 sinuous animated helical plasma ribbons (smooth quadraticCurveTo in outer, mid, core)
      const ribbonDefs = [
        { color: pal.outer, width: 5.5, glowW: 11, alpha: 0.78, phase: 0, freq: 9.5, spanMul: 0.92 },
        { color: pal.mid, width: 3.8, glowW: 8, alpha: 0.88, phase: (Math.PI * 2) / 3, freq: 11.0, spanMul: 0.76 },
        { color: pal.core, width: 2.3, glowW: 5, alpha: 0.95, phase: (Math.PI * 4) / 3, freq: 12.5, spanMul: 0.56 },
      ];
      for (let f = 0; f < ribbonDefs.length; f++) {
        const rd = ribbonDefs[f];
        const pts = [];
        for (let s = 0; s <= 18; s++) {
          const t = s / 18;
          const yy = -268 + t * 294;
          const halfSpan = (topW * (1 - t) + botW * Math.pow(t, 1.1)) * rd.spanMul;
          const wave = Math.sin(t * rd.freq - frame * 0.42 + rd.phase) * halfSpan;
          pts.push([wave, yy]);
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = pal.outerA(0.35);
        ctx.lineWidth = rd.glowW;
        drawSmoothCurvePoints(ctx, pts);
        ctx.stroke();

        ctx.globalAlpha = rd.alpha;
        ctx.strokeStyle = rd.color;
        ctx.lineWidth = rd.width;
        drawSmoothCurvePoints(ctx, pts);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Pass 3: Soft ground heat-scorch illumination
      const scorch = ctx.createRadialGradient(0, 32, 6, 0, 32, botW * 2.1);
      scorch.addColorStop(0, pal.innerA(0.75));
      scorch.addColorStop(0.35, pal.midA(0.55));
      scorch.addColorStop(0.72, pal.outerA(0.32));
      scorch.addColorStop(1, pal.outerA(0));
      ctx.fillStyle = scorch;
      ctx.beginPath();
      ctx.ellipse(0, 32, botW * 2.1, botW * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pass 4: Turbulent multi-hue ground impact energy plumes (overlapping billowing plasma lobes)
      const lobeOffsets = [
        { ox: -botW * 0.85, oy: 22, rx: botW * 0.72, ry: botW * 0.48, phase: 0.2 },
        { ox: botW * 0.85, oy: 22, rx: botW * 0.72, ry: botW * 0.48, phase: 1.7 },
        { ox: -botW * 0.42, oy: 12, rx: botW * 0.82, ry: botW * 0.62, phase: 3.1 },
        { ox: botW * 0.42, oy: 12, rx: botW * 0.82, ry: botW * 0.62, phase: 4.5 },
        { ox: 0, oy: 18, rx: botW * 1.15, ry: botW * 0.68, phase: 2.3 },
      ];
      for (let l = 0; l < lobeOffsets.length; l++) {
        const lb = lobeOffsets[l];
        const turb = 1 + 0.14 * Math.sin(frame * 0.38 + lb.phase);
        const lx = lb.ox + Math.sin(frame * 0.25 + l) * 5;
        const ly = lb.oy - Math.abs(Math.cos(frame * 0.31 + l)) * 6;
        const lr = Math.max(lb.rx, lb.ry) * turb;
        const lg = ctx.createRadialGradient(lx, ly + 4, 2, lx, ly, lr);
        lg.addColorStop(0.00, pal.core);
        lg.addColorStop(0.28, pal.inner);
        lg.addColorStop(0.58, pal.midA(0.75));
        lg.addColorStop(0.84, pal.outerA(0.42));
        lg.addColorStop(1.00, pal.outerA(0));
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.ellipse(lx, ly, lb.rx * turb, lb.ry * turb, 0, Math.PI * 0.9, Math.PI * 2.1);
        ctx.fill();
      }

      // Pass 5: Dual offset expanding chromatic shock rings (outer + mid/core)
      for (let ring = 0; ring < 2; ring++) {
        const rp = (frame * 0.13 + ring * 0.5) % 1;
        const rx = 22 + rp * (botW * 1.65);
        const ry = rx * 0.27;
        const fade = 1 - rp;

        ctx.strokeStyle = pal.outer;
        ctx.lineWidth = fade * 5.2 + 1.4;
        ctx.globalAlpha = fade * 0.72;
        ctx.beginPath();
        ctx.ellipse(-ring * 3, 27 + ring * 1.5, rx * 1.08, ry * 1.12, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = ring === 0 ? pal.core : pal.mid;
        ctx.lineWidth = fade * 3.2 + 1;
        ctx.globalAlpha = fade * 0.9;
        ctx.beginPath();
        ctx.ellipse(ring * 2, 25 - ring * 1.5, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Pass 6: 12 spiraling rising embers with luminous tails
      for (let e = 0; e < 12; e++) {
        const ep = (frame * 0.055 + e * (1 / 12)) % 1;
        const spiralAng = e * 1.57 + frame * 0.16 + ep * 7.5;
        const radius = botW * (0.95 - ep * 0.42);
        const ex = Math.cos(spiralAng) * radius;
        const ey = 26 - ep * 215;

        const prevEp = Math.max(0, ep - 0.06);
        const prevAng = e * 1.57 + frame * 0.16 + prevEp * 7.5;
        const prevRad = botW * (0.95 - prevEp * 0.42);
        const tx = Math.cos(prevAng) * prevRad;
        const ty = 26 - prevEp * 215;

        const emberCol = e % 3 === 0 ? pal.core : e % 3 === 1 ? pal.mid : pal.outer;
        const tg = ctx.createLinearGradient(tx, ty, ex, ey);
        tg.addColorStop(0, pal.outerA(0));
        tg.addColorStop(1, emberCol);
        ctx.strokeStyle = tg;
        ctx.lineWidth = (1 - ep) * 2.8 + 0.9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo((tx + ex) * 0.5 + Math.sin(spiralAng) * 4, (ty + ey) * 0.5, ex, ey);
        ctx.stroke();

        drawStarGlint(ctx, ex, ey, (1 - ep) * 5.2 + 1.4, e % 2 === 0 ? pal.core : pal.mid, frame * 0.18 + e);
      }

      // Pass 7: Crackling multi-hue lightning arcs
      drawLightningArc(ctx, -topW * 0.85, -240, -botW * 0.68, 24, 16, pal.outer, 2.8);
      drawLightningArc(ctx, topW * 0.85, -240, botW * 0.68, 24, 16, pal.mid, 2.2);
      drawLightningArc(ctx, 0, -210, (Math.sin(frame * 0.4) * botW) * 0.3, 22, 13, pal.core, 1.5);

      if (glowCtx) {
        glowCtx.save();
        glowCtx.translate(p.x, p.y);
        const g = glowCtx.createRadialGradient(0, 12, 8, 0, -32, 165);
        g.addColorStop(0.00, pal.core);
        g.addColorStop(0.28, pal.inner);
        g.addColorStop(0.58, pal.midA(0.65));
        g.addColorStop(0.84, pal.outerA(0.32));
        g.addColorStop(1.00, 'rgba(0,0,0,0)');
        glowCtx.fillStyle = g;
        glowCtx.beginPath();
        glowCtx.arc(0, -24, 165, 0, Math.PI * 2);
        glowCtx.fill();
        glowCtx.restore();
      }
    } else {
      // HORIZONTAL SUPER BEAM: Feathered horizontal + vertical volumetric spectral aura,
      // 3 undulating helical strands, chromatic muzzle shockwave rings, wisps & ground reflection
      const len = p.beamLen || 410;
      const maxH = (p.beamH || 48) + pulse;
      const halfH = maxH * 0.62;
      ctx.scale(dir, 1);

      // Soft multi-hue ground light reflection beneath beam
      const spill = ctx.createRadialGradient(len * 0.36, 62, 10, len * 0.36, 62, len * 0.58);
      spill.addColorStop(0.00, pal.innerA(0.35));
      spill.addColorStop(0.42, pal.midA(0.28));
      spill.addColorStop(0.76, pal.outerA(0.18));
      spill.addColorStop(1.00, pal.outerA(0));
      ctx.fillStyle = spill;
      ctx.beginPath();
      ctx.ellipse(len * 0.38, 62, len * 0.5, 28, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pass 1: Feathered volumetric aura via offscreen spectral strip (zero hard top/bottom edges!)
      if (beamCanvas && beamCtx && vStripCanvas && vStripCtx) {
        fillSpectralStrip(vStripCtx, 4, 256, false, pal);
        const drawLen = Math.min(BEAM_BUF_W - 12, Math.ceil(len + 24));
        const cy = BEAM_BUF_H * 0.5;
        beamCtx.clearRect(0, 0, BEAM_BUF_W, BEAM_BUF_H);
        beamCtx.globalCompositeOperation = 'source-over';
        for (let colX = 0; colX < drawLen; colX += 2) {
          const t = colX / drawLen;
          const muzzleFlare = Math.exp(-Math.pow((t - 0.08) / 0.11, 2)) * 0.44;
          const taper = Math.pow(Math.max(0, 1 - t * 0.86), 0.72);
          const waveH = 1 + 0.08 * Math.sin(t * 13 - frame * 0.44);
          const spanH = Math.min(cy - 4, halfH * (1.34 * taper + muzzleFlare) * waveH);
          const swayY = Math.sin(t * 9 - frame * 0.36) * (3.5 * Math.sin(t * Math.PI));
          const leftFade = t < 0.03 ? t / 0.03 : 1;
          const tipFade = t > 0.78 ? Math.max(0, 1 - (t - 0.78) / 0.22) : 1;
          beamCtx.globalAlpha = leftFade * tipFade;
          beamCtx.drawImage(vStripCanvas, 1, 0, 2, 256, colX, cy + swayY - spanH, 2, spanH * 2);
        }
        beamCtx.globalAlpha = 1;
        ctx.drawImage(beamCanvas, 0, 0, drawLen, BEAM_BUF_H, -8, -cy, drawLen, BEAM_BUF_H);
      } else {
        // Fallback feathered radial lobes
        for (let s = 0; s < 10; s++) {
          const t = s / 9;
          const bx = t * len * 0.92;
          const rh = halfH * (1.35 - t * 0.95);
          ctx.save();
          ctx.translate(bx, 0);
          ctx.scale(2.4, 1);
          const hg = ctx.createRadialGradient(0, 0, 1, 0, 0, rh);
          hg.addColorStop(0, pal.core);
          hg.addColorStop(0.32, pal.inner);
          hg.addColorStop(0.64, pal.midA(0.75));
          hg.addColorStop(0.88, pal.outerA(0.35));
          hg.addColorStop(1, pal.outerA(0));
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(0, 0, rh, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Feathered incandescent core stream along centerline
      ctx.save();
      ctx.translate(len * 0.42, 0);
      ctx.scale(len / Math.max(24, halfH * 1.1), 1);
      const coreStream = ctx.createRadialGradient(0, 0, 1, 0, 0, halfH * 0.56);
      coreStream.addColorStop(0, pal.core);
      coreStream.addColorStop(0.45, pal.innerA(0.85));
      coreStream.addColorStop(0.82, pal.midA(0.25));
      coreStream.addColorStop(1, pal.outerA(0));
      ctx.fillStyle = coreStream;
      ctx.beginPath();
      ctx.arc(0, 0, halfH * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Pass 2: 3 undulating helical energy strands (outer, mid, core)
      const hStrands = [
        { color: pal.outer, width: 5.0, alpha: 0.78, phase: 0, amp: 0.92 },
        { color: pal.mid, width: 3.4, alpha: 0.88, phase: (Math.PI * 2) / 3, amp: 0.74 },
        { color: pal.core, width: 2.0, alpha: 0.95, phase: (Math.PI * 4) / 3, amp: 0.52 },
      ];
      for (let w = 0; w < hStrands.length; w++) {
        const hs = hStrands[w];
        const pts = [];
        for (let s = 0; s <= 22; s++) {
          const t = s / 22;
          const bx = t * len * 0.94;
          const env = Math.sin(t * Math.PI) * halfH * hs.amp;
          const by = Math.sin(t * 13 - frame * 0.56 + hs.phase) * env;
          pts.push([bx, by]);
        }
        ctx.globalAlpha = hs.alpha;
        ctx.strokeStyle = hs.color;
        ctx.lineWidth = hs.width;
        ctx.lineCap = 'round';
        drawSmoothCurvePoints(ctx, pts);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Pass 3: Multi-hue radial muzzle burst + chromatic muzzle shockwave rings
      const muzzle = ctx.createRadialGradient(8, 0, 2, 12, 0, halfH * 1.65);
      muzzle.addColorStop(0.00, pal.core);
      muzzle.addColorStop(0.32, pal.inner);
      muzzle.addColorStop(0.62, pal.midA(0.68));
      muzzle.addColorStop(0.86, pal.outerA(0.35));
      muzzle.addColorStop(1.00, pal.outerA(0));
      ctx.fillStyle = muzzle;
      ctx.beginPath();
      ctx.arc(10, 0, halfH * 1.65, 0, Math.PI * 2);
      ctx.fill();

      for (let mr = 0; mr < 2; mr++) {
        const mp = (frame * 0.16 + mr * 0.5) % 1;
        const mrx = 8 + mp * halfH * 0.55;
        const mry = halfH * (0.55 + mp * 0.95);
        ctx.strokeStyle = mr === 0 ? pal.outer : pal.mid;
        ctx.lineWidth = (1 - mp) * 3.5 + 1.2;
        ctx.globalAlpha = (1 - mp) * 0.85;
        ctx.beginPath();
        ctx.ellipse(12 + mp * 24, 0, mrx, mry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      drawStarGlint(ctx, 8, 0, halfH * 1.2, pal.core, frame * 0.14);

      // Pass 4: Streaming supersonic chevrons, energy droplets & wisps
      for (let c = 0; c < 6; c++) {
        const cp = (frame * 0.075 + c * (1 / 6)) % 1;
        const cx = 24 + cp * (len * 0.84);
        const ch = halfH * (1.08 - cp * 0.48);
        ctx.strokeStyle = c % 3 === 0 ? pal.core : c % 3 === 1 ? pal.mid : pal.outer;
        ctx.lineWidth = 2.6 * (1 - cp * 0.4);
        ctx.lineCap = 'round';
        ctx.globalAlpha = (1 - cp) * 0.88;
        ctx.beginPath();
        ctx.moveTo(cx - 18, -ch);
        ctx.quadraticCurveTo(cx + 8, -ch * 0.25, cx + 16, 0);
        ctx.quadraticCurveTo(cx + 8, ch * 0.25, cx - 18, ch);
        ctx.stroke();

        const wy = Math.sin(cp * 12 + frame * 0.32 + c * 1.1) * halfH * 1.32;
        const wxPrev = cx - 14;
        const wyPrev = Math.sin((cp - 0.04) * 12 + frame * 0.32 + c * 1.1) * halfH * 1.32;
        ctx.strokeStyle = c % 2 === 0 ? pal.mid : pal.outer;
        ctx.lineWidth = 2.0 * (1 - cp * 0.4);
        ctx.beginPath();
        ctx.moveTo(wxPrev, wyPrev);
        ctx.lineTo(cx, wy);
        ctx.stroke();

        ctx.fillStyle = pal.core;
        ctx.beginPath();
        ctx.arc(cx, wy, 3.0 * (1 - cp * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      drawLightningArc(ctx, 18, -maxH * 0.22, len * 0.88, -maxH * 0.12, 14, pal.outer, 2.5);
      drawLightningArc(ctx, 18, maxH * 0.22, len * 0.88, maxH * 0.12, 14, pal.mid, 2.0);
      drawLightningArc(ctx, 22, 0, len * 0.84, 0, 10, pal.core, 1.4);

      if (glowCtx) {
        glowCtx.save();
        glowCtx.translate(p.x, p.y);
        glowCtx.scale(dir, 1);
        const g = glowCtx.createLinearGradient(0, 0, len, 0);
        g.addColorStop(0.00, pal.core);
        g.addColorStop(0.22, pal.inner);
        g.addColorStop(0.58, pal.midA(0.72));
        g.addColorStop(0.88, pal.outerA(0.38));
        g.addColorStop(1.00, 'rgba(0,0,0,0)');
        glowCtx.fillStyle = g;
        glowCtx.globalAlpha = 0.72;
        glowCtx.beginPath();
        glowCtx.moveTo(-8, 0);
        glowCtx.bezierCurveTo(24, -halfH * 1.65, len * 0.35, -halfH * 1.25, len, -halfH * 0.18);
        glowCtx.lineTo(len, halfH * 0.18);
        glowCtx.bezierCurveTo(len * 0.35, halfH * 1.25, 24, halfH * 1.65, -8, 0);
        glowCtx.closePath();
        glowCtx.fill();
        glowCtx.restore();
      }
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // SPECIAL PROJECTILES (ZERO fillRect!)
  const r = (p.radius || 16) * 1.12;
  ctx.scale(p.dir || 1, 1);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (p.style === 'sonicWave' || p.style === 'guitarChord' || p.style === 'eyebrowBeam' || p.style === 'gavelWave') {
    // Multi-hue layered elemental crescent wave: feathered outer bloom -> mid-inner gradient body ->
    // swirling turbulence wisps -> razor-thin incandescent leading edge -> 6 trailing micro-sparks!
    const bloomGrad = ctx.createRadialGradient(-r * 0.18, 0, r * 0.22, -r * 0.05, 0, r * 1.65);
    bloomGrad.addColorStop(0.00, pal.midA(0.42));
    bloomGrad.addColorStop(0.55, pal.outerA(0.58));
    bloomGrad.addColorStop(1.00, pal.outerA(0));
    ctx.fillStyle = bloomGrad;
    ctx.beginPath();
    ctx.arc(-r * 0.24, 0, r * 1.52, -Math.PI * 0.56, Math.PI * 0.56, false);
    ctx.arc(-r * 0.92, 0, r * 1.12, Math.PI * 0.56, -Math.PI * 0.56, true);
    ctx.closePath();
    ctx.fill();

    for (let k = 0; k < 2; k++) {
      const off = -k * 10;
      const rad = r * (1.28 - k * 0.24);
      const wg = ctx.createRadialGradient(off - rad * 0.35, 0, rad * 0.2, off + rad * 0.25, 0, rad * 1.25);
      wg.addColorStop(0.00, pal.outerA(0));
      wg.addColorStop(0.32, pal.outerA(0.75));
      wg.addColorStop(0.62, pal.mid);
      wg.addColorStop(0.86, pal.inner);
      wg.addColorStop(1.00, pal.core);
      ctx.fillStyle = wg;
      ctx.globalAlpha = k === 0 ? 0.94 : 0.65;
      ctx.beginPath();
      ctx.arc(off - rad * 0.15, 0, rad * 1.15, -Math.PI * 0.49, Math.PI * 0.49, false);
      ctx.arc(off - rad * 0.58, 0, rad * 0.98, Math.PI * 0.49, -Math.PI * 0.49, true);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Razor-thin incandescent leading edge
    const edgeGrad = ctx.createLinearGradient(0, -r * 1.25, 0, r * 1.25);
    edgeGrad.addColorStop(0.0, pal.midA(0));
    edgeGrad.addColorStop(0.2, pal.inner);
    edgeGrad.addColorStop(0.5, pal.core);
    edgeGrad.addColorStop(0.8, pal.inner);
    edgeGrad.addColorStop(1.0, pal.midA(0));
    ctx.strokeStyle = edgeGrad;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-r * 0.15, 0, r * 1.15, -Math.PI * 0.47, Math.PI * 0.47, false);
    ctx.stroke();

    // Translucent swirling turbulence wisps peeling off the trailing edge
    for (let w = 0; w < 4; w++) {
      const side = w < 2 ? -1 : 1;
      const tier = w % 2;
      const yAnchor = side * r * (0.45 + tier * 0.42);
      const waveY = Math.sin(frame * 0.34 + w * 1.6) * 4.5;
      const wg2 = ctx.createLinearGradient(-r * 2.4, yAnchor + waveY, r * 0.35, yAnchor);
      wg2.addColorStop(0, pal.outerA(0));
      wg2.addColorStop(0.5, tier === 0 ? pal.outerA(0.75) : pal.midA(0.78));
      wg2.addColorStop(1, pal.inner);
      ctx.strokeStyle = wg2;
      ctx.lineWidth = tier === 0 ? 2.4 : 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * (2.25 - tier * 0.35), yAnchor * 0.65 + waveY);
      ctx.quadraticCurveTo(-r * 0.75, yAnchor * 1.05 - waveY * 0.5, r * 0.28, yAnchor * 0.92);
      ctx.stroke();
    }

    // 6 trailing micro-sparks
    for (let sp = 0; sp < 6; sp++) {
      const sProg = (frame * 0.12 + sp * (1 / 6)) % 1;
      const sx = -r * (0.45 + sProg * 1.85);
      const sy = Math.sin(sp * 2.1 + frame * 0.22) * r * (0.95 - sProg * 0.2);
      const col = sp % 3 === 0 ? pal.core : sp % 3 === 1 ? pal.mid : pal.outer;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6 * (1 - sProg * 0.4);
      ctx.beginPath();
      ctx.moveTo(sx - 6, sy);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      drawStarGlint(ctx, sx, sy, 3.6 * (1 - sProg * 0.45), col, frame * 0.2 + sp);
    }

    if (p.style === 'guitarChord') {
      drawStarGlint(ctx, r * 0.48, -r * 0.48, 8, pal.core, frame * 0.2);
      drawStarGlint(ctx, -r * 0.42, r * 0.52, 6, pal.mid, -frame * 0.2);
      drawStarGlint(ctx, -r * 0.85, -r * 0.28, 4.5, pal.outer, frame * 0.15);
    }
  } else if (p.style === 'rayBeam' || p.style === 'speedBolt') {
    // Sleek needle-tapered spectral plasma lance with multi-hue wake & incandescent core
    const tip = r * 1.65;
    const tail = -r * 2.8;
    const lg = ctx.createLinearGradient(tail, 0, tip, 0);
    lg.addColorStop(0.00, pal.outerA(0));
    lg.addColorStop(0.30, pal.outerA(0.75));
    lg.addColorStop(0.60, pal.mid);
    lg.addColorStop(0.86, pal.inner);
    lg.addColorStop(1.00, pal.core);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(tail, 0);
    ctx.quadraticCurveTo(0, -r * 0.58, tip, 0);
    ctx.quadraticCurveTo(0, r * 0.58, tail, 0);
    ctx.closePath();
    ctx.fill();

    // Inner incandescent teardrop core
    ctx.fillStyle = pal.core;
    ctx.beginPath();
    ctx.moveTo(-r * 1.4, 0);
    ctx.quadraticCurveTo(r * 0.3, -r * 0.24, tip * 0.9, 0);
    ctx.quadraticCurveTo(r * 0.3, r * 0.24, -r * 1.4, 0);
    ctx.closePath();
    ctx.fill();

    drawLightningArc(ctx, -r * 2.0, 0, tip * 0.85, 0, 6, pal.mid, 1.8);
    drawLightningArc(ctx, -r * 1.4, 0, tip * 0.78, 0, 4, pal.core, 1.2);
    drawStarGlint(ctx, tip * 0.72, 0, r * 0.58, pal.core, frame * 0.25);
  } else if (p.style === 'smokeRing') {
    // Billowing soft multi-puff radial-gradient cloud vortex ring!
    const puffs = 9;
    for (let k = 0; k < puffs; k++) {
      const a = frame * 0.14 + (k * Math.PI * 2) / puffs;
      const ox = Math.cos(a) * r * 0.55;
      const oy = Math.sin(a) * r * 0.78;
      const pr = r * (0.58 + Math.sin(frame * 0.25 + k) * 0.12);
      const pg = ctx.createRadialGradient(ox, oy, 1, ox, oy, pr);
      pg.addColorStop(0, k % 3 === 0 ? '#ffffff' : p.color);
      pg.addColorStop(0.55, p.color + '88');
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(ox, oy, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Trailing soft smoke wake puffs
    for (let t = 1; t <= 3; t++) {
      const wx = -t * r * 0.75;
      const wy = Math.sin(frame * 0.28 + t * 1.5) * 4;
      const wr = r * (0.7 - t * 0.14);
      const wg = ctx.createRadialGradient(wx, wy, 1, wx, wy, wr);
      wg.addColorStop(0, p.color + '99');
      wg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(wx, wy, wr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (
    p.style === 'goldDisc' || p.style === 'neuralRing' ||
    p.style === 'basketball' || p.style === 'crispyTaco' || p.style === 'pizzaSlice' ||
    p.style === 'flyingSink' || p.style === 'primeBox' || p.style === 'bbqBottle'
  ) {
    // Smooth motion-blur crescent wake trail
    const tg = ctx.createLinearGradient(-r * 2.5, 0, r * 0.6, 0);
    tg.addColorStop(0, 'rgba(0,0,0,0)');
    tg.addColorStop(0.65, p.color + 'aa');
    tg.addColorStop(1, '#ffffff');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-r * 2.5, 0);
    ctx.quadraticCurveTo(-r * 0.5, -r * 0.55, r * 0.4, 0);
    ctx.quadraticCurveTo(-r * 0.5, r * 0.55, -r * 2.5, 0);
    ctx.closePath();
    ctx.fill();

    // Spinning outer energy halo ring
    drawTaperedCrescentArc(ctx, 0, 0, r * 1.18, r * 0.92, frame * 0.32, frame * 0.32 + Math.PI * 1.35, p.color, 0.9);
    ctx.restore();

    // Crisp sculpted silhouette core (zero fillRect!)
    ctx.save();
    ctx.rotate(frame * 0.34);
    const sz = r * 0.88;
    if (p.style === 'crispyTaco') {
      // Golden taco half-moon silhouette
      ctx.fillStyle = '#18101c';
      ctx.beginPath();
      ctx.arc(0, 2, sz + 2, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 2, sz, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 2, sz * 0.72, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else if (p.style === 'pizzaSlice') {
      // Crisp triangular pizza slice with rounded crust
      ctx.fillStyle = '#18101c';
      ctx.beginPath();
      ctx.moveTo(sz + 2, 0);
      ctx.lineTo(-sz - 1, -sz * 0.85);
      ctx.quadraticCurveTo(-sz - 4, 0, -sz - 1, sz * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(sz, 0);
      ctx.lineTo(-sz + 1, -sz * 0.7);
      ctx.quadraticCurveTo(-sz - 2, 0, -sz + 1, sz * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.arc(-sz * 0.25, -sz * 0.2, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(sz * 0.15, sz * 0.15, 2.2, 0, Math.PI * 2); ctx.fill();
    } else if (p.style === 'primeBox' || p.style === 'flyingSink' || p.style === 'bbqBottle') {
      // Rounded parcel / thrown prop silhouette with glowing specular corner
      drawRoundedCapsule(ctx, -sz - 1.5, -sz * 0.78 - 1.5, (sz + 1.5) * 2, (sz * 0.78 + 1.5) * 2, 4);
      ctx.fillStyle = '#18101c';
      ctx.fill();
      drawRoundedCapsule(ctx, -sz, -sz * 0.78, sz * 2, sz * 1.56, 3);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-sz * 0.6, -sz * 0.35);
      ctx.lineTo(sz * 0.6, -sz * 0.35);
      ctx.stroke();
    } else {
      // Spinning goldDisc / neuralRing / basketball
      const discGrad = ctx.createRadialGradient(-sz * 0.25, -sz * 0.25, 1, 0, 0, sz);
      discGrad.addColorStop(0, '#ffffff');
      discGrad.addColorStop(0.45, p.color);
      discGrad.addColorStop(1, '#18101c');
      ctx.fillStyle = discGrad;
      ctx.beginPath();
      ctx.arc(0, 0, sz, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, sz * 0.72, -0.8, 1.4);
      ctx.stroke();
      drawStarGlint(ctx, 0, 0, sz * 0.55, '#ffffff', 0);
    }
  } else {
    // Multi-hue spectral plasma orb / Hadouken fireball: swirling comet tails (outer + mid + core),
    // internal rotating plasma vortex rings, and trailing chromatic embers
    const aura = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r * 1.65);
    aura.addColorStop(0.00, pal.core);
    aura.addColorStop(0.32, pal.inner);
    aura.addColorStop(0.64, pal.midA(0.62));
    aura.addColorStop(0.86, pal.outerA(0.35));
    aura.addColorStop(1.00, pal.outerA(0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.65, 0, Math.PI * 2);
    ctx.fill();

    // Multi-hue swirling comet tails (outer deep wake, mid flame tongues, core jet)
    for (let f = -1; f <= 1; f++) {
      const wag = Math.sin(frame * 0.44 + f * 1.75) * r * 0.36;
      const tailSpan = r * (2.85 - Math.abs(f) * 0.35);
      const fg = ctx.createLinearGradient(-tailSpan, wag, r * 0.45, 0);
      fg.addColorStop(0.00, pal.outerA(0));
      fg.addColorStop(0.30, pal.outerA(0.75));
      fg.addColorStop(0.65, pal.mid);
      fg.addColorStop(0.88, pal.inner);
      fg.addColorStop(1.00, pal.core);
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-tailSpan, wag);
      ctx.quadraticCurveTo(-r * 0.65, -r * (0.78 - Math.abs(f) * 0.22) + wag * 0.45, r * 0.58, 0);
      ctx.quadraticCurveTo(-r * 0.65, r * (0.78 - Math.abs(f) * 0.22) + wag * 0.45, -tailSpan, wag);
      ctx.closePath();
      ctx.fill();
    }

    // Internal rotating plasma vortex rings
    for (let vr = 0; vr < 2; vr++) {
      ctx.save();
      ctx.rotate(frame * (vr === 0 ? 0.22 : -0.18) + vr * 1.1);
      ctx.strokeStyle = vr === 0 ? pal.mid : pal.outer;
      ctx.lineWidth = vr === 0 ? 2.2 : 1.8;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (0.86 - vr * 0.14), r * (0.44 + vr * 0.08), 0, 0, Math.PI * 1.65);
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // Incandescent multi-stop radial plasma core
    const core = ctx.createRadialGradient(r * 0.18, 0, 1, 0, 0, r * 0.9);
    core.addColorStop(0.00, '#ffffff');
    core.addColorStop(0.45, pal.core);
    core.addColorStop(0.78, pal.inner);
    core.addColorStop(1.00, pal.midA(0.85));
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Trailing chromatic embers & crackling multi-hue arcs
    for (let em = 0; em < 6; em++) {
      const ep = (frame * 0.11 + em * (1 / 6)) % 1;
      const ex = -r * (0.55 + ep * 2.15);
      const ey = Math.sin(ep * 9 + frame * 0.35 + em * 1.4) * r * (0.55 + ep * 0.35);
      const ecol = em % 3 === 0 ? pal.core : em % 3 === 1 ? pal.mid : pal.outer;
      ctx.fillStyle = ecol;
      ctx.globalAlpha = 1 - ep * 0.75;
      ctx.beginPath();
      ctx.arc(ex, ey, (1 - ep * 0.6) * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawLightningArc(ctx, -r * 1.6, Math.sin(frame * 0.9) * 5, r * 0.7, 0, 6, pal.mid, 1.8);
    drawLightningArc(ctx, -r * 1.2, Math.cos(frame * 0.8) * 4, r * 0.65, 0, 5, pal.core, 1.2);
  }
  ctx.restore();

  if (glowCtx) {
    glowCtx.save();
    glowCtx.translate(p.x, p.y);
    const gRad = glowCtx.createRadialGradient(0, 0, 2, 0, 0, r * 2.45);
    gRad.addColorStop(0.00, pal.core);
    gRad.addColorStop(0.32, pal.inner);
    gRad.addColorStop(0.64, pal.midA(0.58));
    gRad.addColorStop(0.88, pal.outerA(0.26));
    gRad.addColorStop(1.00, 'rgba(0,0,0,0)');
    glowCtx.fillStyle = gRad;
    glowCtx.beginPath();
    glowCtx.arc(0, 0, r * 2.45, 0, Math.PI * 2);
    glowCtx.fill();
    glowCtx.restore();
  }

  ctx.restore();
}
