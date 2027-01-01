// Hi-Bit 16-Bit Particle, Debris, Impact Spark, Glow, & Arcade Callout Engine

const rimColorCache = new Map();

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function parseHexRgb(hex) {
  if (!hex || typeof hex !== 'string') return [255, 221, 85];
  const s = hex.trim();
  if (!s.startsWith('#')) return [255, 221, 85];
  const h = s.slice(1);
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const n = parseInt(full, 16);
  return Number.isNaN(n) ? [255, 221, 85] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbHex(rgb) {
  return `#${clampByte(rgb[0]).toString(16).padStart(2, '0')}${clampByte(rgb[1]).toString(16).padStart(2, '0')}${clampByte(rgb[2]).toString(16).padStart(2, '0')}`;
}

function rgbaHex(hex, a) {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r},${g},${b},${a <= 0 ? 0 : a >= 1 ? 1 : +a.toFixed(3)})`;
}

function shadeHexColor(hex, factor) {
  const [r, g, b] = parseHexRgb(hex);
  return rgbHex([
    clampByte(Math.round(r * factor)),
    clampByte(Math.round(g * factor)),
    clampByte(Math.round(b * factor)),
  ]);
}

function tintHighlightHex(hex, amount = 0.45) {
  const [r, g, b] = parseHexRgb(hex);
  return rgbHex([
    clampByte(Math.round(r + (255 - r) * amount)),
    clampByte(Math.round(g + (255 - g) * amount)),
    clampByte(Math.round(b + (255 - b) * amount)),
  ]);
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

function getHueShiftedRim(hex) {
  const key = (hex && typeof hex === 'string' ? hex.trim().toLowerCase() : '#ffdd55') || '#ffdd55';
  if (rimColorCache.has(key)) return rimColorCache.get(key);
  const [r, g, b] = parseHexRgb(key);
  let [h, s, l] = rgbToHsl(r, g, b);
  if (s < 0.08) {
    h = 202;
    s = 0.85;
    l = 0.6;
  }
  let midShift = 35;
  let outerShift = 65;
  if (h >= 36 && h < 78) {
    midShift = -29;
    outerShift = -50;
  } else if (h >= 275 && h < 345) {
    midShift = -38;
    outerShift = -92;
  } else if (h >= 78 && h < 275) {
    midShift = 35;
    outerShift = 65;
  } else {
    midShift = 36;
    outerShift = -32;
  }
  const mid = rgbHex(hslToRgb(h + midShift, Math.max(0.86, s), Math.min(0.62, Math.max(0.47, l))));
  const outer = rgbHex(hslToRgb(h + outerShift, Math.max(0.90, s), 0.39));
  const res = { mid, outer };
  rimColorCache.set(key, res);
  return res;
}

// How many hit-stop frames a fresh impact keeps animating before it holds with the pose.
const BLOOM_FRAMES = 3;

// Each spark is [angle, speed, size, life]. Angles are degrees from the attack's forward
// direction (positive is up), so every move throws debris the way it was swung.
const IMPACT_STYLES = {
  jab: { radius: 22, life: 9, sparks: [[0, 7.5, 2.6, 9], [12, 5.5, 2.2, 8], [-12, 5.5, 2.2, 8]] },
  cross: { radius: 44, life: 13, sparks: [[0, 9, 3.6, 14], [18, 7, 3, 12], [-18, 7, 3, 12], [34, 5, 2.4, 10], [-34, 5, 2.4, 10]] },
  uppercut: { radius: 40, life: 14, gravity: -0.06, sparks: [[90, 9, 3.8, 18], [76, 7, 3, 16], [104, 7, 3, 16], [64, 5.5, 2.6, 13], [84, 11, 2.4, 14]] },
  snap_kick: { radius: 24, life: 9, sparks: [[32, 6.5, 2.4, 9], [14, 7, 2.4, 9], [-4, 5, 2.2, 8]] },
  roundhouse: { radius: 48, life: 14, sparks: [[58, 8, 3.4, 13], [40, 9, 3.6, 14], [22, 8.5, 3.2, 13], [6, 7, 2.8, 11], [72, 6, 2.4, 10]] },
  low_kick: { radius: 24, life: 9, dust: 3, sparks: [[6, 6.5, 2.4, 9], [20, 4.5, 2.2, 8]] },
  sweep: { radius: 46, life: 14, dust: 8, sparks: [[4, 8.5, 3.2, 12], [16, 7, 2.8, 11], [30, 5.5, 2.4, 10]] },
  air_spike: { radius: 36, life: 12, sparks: [[-34, 8, 3, 12], [-50, 10, 3.4, 13], [-66, 7.5, 2.8, 11]] },
  slam: { radius: 58, life: 16, dust: 10, gravity: 0.22, sparks: [[14, 6.5, 4, 16], [166, 6.5, 4, 16], [46, 7.5, 3.6, 18], [134, 7.5, 3.6, 18], [78, 8.5, 3.2, 17], [102, 8.5, 3.2, 17]] },
  rush: { radius: 46, life: 12, sparks: [[0, 11, 3.2, 12], [6, 8.5, 2.6, 11], [-6, 8.5, 2.6, 11], [22, 5, 2.2, 9], [-22, 5, 2.2, 9]] },
  energy: { radius: 46, life: 14, sparks: [[0, 8.5, 3.2, 14], [24, 7, 2.8, 13], [-24, 7, 2.8, 13], [52, 5, 2.4, 11], [-52, 5, 2.4, 11]] },
  parry: { radius: 40, life: 13, gravity: 0, sparks: [[62, 6, 2.6, 12], [-62, 6, 2.6, 12], [90, 4.5, 2.2, 10], [-90, 4.5, 2.2, 10]] },
  throw: { radius: 48, life: 15, dust: 8, gravity: 0.2, sparks: [[30, 7, 3.4, 15], [150, 7, 3.4, 15], [70, 8, 3, 16], [110, 8, 3, 16]] },
};

const GROUND_STYLES = new Set(['slam', 'sweep', 'low_kick']);

// Keeps an effect attached to a fighter's billboard instead of the spot where it spawned.
function anchorTo(effect, anchor) {
  if (anchor) Object.assign(effect, { anchor, ax: anchor.x, ay: anchor.y });
  return effect;
}

function followAnchor(e) {
  if (!e.anchor) return;
  e.x += e.anchor.x - e.ax;
  e.y += e.anchor.y - e.ay;
  e.ax = e.anchor.x;
  e.ay = e.anchor.y;
}

function polygon(ctx, fill, points) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

function crescent(ctx, fill, r, thickness, from, to) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(0, 0, r, from, to);
  ctx.arc(-r * thickness, 0, r * (1 - thickness * 0.5), to, from, true);
  ctx.closePath();
  ctx.fill();
}

function oval(ctx, stroke, width, x, y, rx, ry, from = 0, to = Math.PI * 2) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, from, to);
  ctx.stroke();
}

// One silhouette per attack. Origin is the contact point and +x is the attack direction.
function drawImpact(ctx, style, r, t, color, mid, rim) {
  const fade = 1 - t;
  switch (style) {
    case 'jab':
      polygon(ctx, color, [[-r * 1.1, 0], [r * 0.2, -r * 0.28], [r * 1.5, 0], [r * 0.2, r * 0.28]]);
      polygon(ctx, '#ffffff', [[-r * 0.16, -r * 0.8], [r * 0.16, 0], [-r * 0.16, r * 0.8], [-r * 0.34, 0]]);
      break;
    case 'cross':
      oval(ctx, rim, 2 + fade * 4, r * 0.16, 0, r * 0.3, r * 0.95);
      oval(ctx, '#ffffff', 1 + fade * 2, 0, 0, r * 0.18, r * 0.62);
      for (const [y, len] of [[-0.46, 1.05], [0, 1.5], [0.46, 1.05]]) {
        polygon(ctx, y ? mid : '#ffffff', [[r * 0.1, r * y - 3.4], [r * len, r * y * 1.5], [r * 0.1, r * y + 3.4]]);
      }
      polygon(ctx, color, [[-r * 0.5, 0], [0, -r * 0.3], [r * 0.6, 0], [0, r * 0.3]]);
      break;
    case 'uppercut':
      for (const [w, h, fill] of [[0.52, 1.7, rim], [0.36, 1.45, color], [0.17, 1.1, '#ffffff']]) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(-r * w, r * 0.35);
        ctx.quadraticCurveTo(-r * w * 0.9, -r * h * 0.45, r * 0.18, -r * h);
        ctx.quadraticCurveTo(r * w * 0.8, -r * h * 0.4, r * w, r * 0.35);
        ctx.quadraticCurveTo(0, r * 0.1, -r * w, r * 0.35);
        ctx.fill();
      }
      break;
    case 'snap_kick':
    case 'roundhouse': {
      const heavy = style === 'roundhouse';
      ctx.rotate(heavy ? -0.55 : -0.2);
      crescent(ctx, rim, r * 1.14, 0.34, -Math.PI * 0.58, Math.PI * 0.48);
      crescent(ctx, mid, r, 0.3, -Math.PI * 0.54, Math.PI * 0.44);
      crescent(ctx, '#ffffff', r * 0.72, 0.22, -Math.PI * 0.42, Math.PI * 0.34);
      if (heavy) polygon(ctx, '#ffffff', [[r * 0.5, -3], [r * 1.7, 0], [r * 0.5, 3]]);
      break;
    }
    case 'low_kick':
      polygon(ctx, mid, [[-r * 1.2, 2], [r * 0.2, -r * 0.34], [r * 1.5, -r * 0.08], [r * 0.2, r * 0.12]]);
      polygon(ctx, '#ffffff', [[-r * 0.7, 1], [r * 0.3, -r * 0.16], [r * 1.2, -r * 0.06], [r * 0.2, 2]]);
      break;
    case 'sweep':
      oval(ctx, rim, 2 + fade * 6, -r * 0.2, 2, r * 1.35, r * 0.34, -Math.PI * 0.45, Math.PI * 0.8);
      oval(ctx, mid, 1.5 + fade * 4, -r * 0.2, 2, r * 1.05, r * 0.26, -Math.PI * 0.4, Math.PI * 0.75);
      oval(ctx, '#ffffff', 1 + fade * 2, -r * 0.2, 2, r * 0.76, r * 0.18, -Math.PI * 0.3, Math.PI * 0.6);
      break;
    case 'air_spike':
      ctx.rotate(0.72);
      polygon(ctx, rim, [[-r * 1.3, 0], [0, -r * 0.46], [r * 1.5, 0], [0, r * 0.46]]);
      polygon(ctx, color, [[-r * 0.9, 0], [0, -r * 0.28], [r * 1.25, 0], [0, r * 0.28]]);
      polygon(ctx, '#ffffff', [[-r * 0.4, 0], [0, -r * 0.13], [r, 0], [0, r * 0.13]]);
      break;
    case 'slam':
    case 'throw':
      oval(ctx, rim, Math.max(1.5, fade * 5.5), 0, 0, r * 1.38, r * 0.37);
      oval(ctx, mid, Math.max(1.2, fade * 3.2), 0, 0, r * 1.12, r * 0.29);
      oval(ctx, '#ffffff', 2, 0, 0, r * 0.82, r * 0.21);
      for (const [x, h] of [[-0.9, 0.5], [-0.45, 0.85], [0, style === 'slam' ? 1.15 : 0.7], [0.45, 0.85], [0.9, 0.5]]) {
        polygon(ctx, x ? mid : '#ffffff', [[r * x - 5, 0], [r * x * 1.15, -r * h * (0.4 + t * 0.6)], [r * x + 5, 0]]);
      }
      break;
    case 'rush':
      for (const [y, from, to] of [[-0.5, -1.4, 0.5], [-0.24, -1.9, 0.9], [0, -1.6, 1.4], [0.24, -1.9, 0.9], [0.5, -1.4, 0.5]]) {
        polygon(ctx, y ? mid : '#ffffff', [[r * from, r * y], [r * to * 0.4, r * y - 2.6], [r * to, r * y], [r * to * 0.4, r * y + 2.6]]);
      }
      oval(ctx, rim, 2 + fade * 4, r * 0.5, 0, r * 0.24, r * 0.75, -Math.PI * 0.5, Math.PI * 0.5);
      break;
    case 'energy':
      polygon(ctx, rim, [[-r * 0.5, 0], [-r * 0.05, -r * 0.7], [r * 1.35, 0], [-r * 0.05, r * 0.7]]);
      polygon(ctx, color, [[-r * 0.35, 0], [0, -r * 0.46], [r, 0], [0, r * 0.46]]);
      polygon(ctx, '#ffffff', [[-r * 0.2, 0], [0, -r * 0.24], [r * 0.62, 0], [0, r * 0.24]]);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, side * r * 0.2);
        ctx.lineTo(r * 0.5, side * r * 0.75);
        ctx.lineTo(r * 0.45, side * r * 0.55);
        ctx.lineTo(r * 1.1, side * r);
        ctx.stroke();
      }
      break;
    case 'parry':
      oval(ctx, '#ffffff', 1 + fade * 3, 0, 0, r * 0.4, r * 1.05);
      oval(ctx, color, 1 + fade * 3, 0, 0, r * 0.62, r * 1.3);
      polygon(ctx, '#ffffff', [[-r, 0], [0, -3], [r, 0], [0, 3]]);
      break;
    default:
      break;
  }
}

export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.callouts = [];
    this.shockwaves = [];
  }

  clear() {
    this.particles.length = 0;
    this.callouts.length = 0;
    this.shockwaves.length = 0;
  }

  spawnHitSparks(x, y, heavy = false, color = '#ffdd55', style = 'cross', dir = 1) {
    const fxType = IMPACT_STYLES[style] ? style : 'cross';
    const spec = IMPACT_STYLES[fxType];
    const power = heavy ? 1.15 : 1;
    const rim = getHueShiftedRim(color);
    const sparkColors = [color, '#ffffff', rim.mid, rim.outer];

    spec.sparks.forEach(([deg, spd, size, life], i) => {
      const ang = (deg * Math.PI) / 180;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd * power * dir,
        vy: -Math.sin(ang) * spd * power,
        size: size * power,
        color: sparkColors[i % sparkColors.length],
        glow: true,
        life,
        maxLife: life + 6,
        gravity: spec.gravity ?? 0.12,
        shape: 'spark',
        bloom: BLOOM_FRAMES,
      });
    });

    for (let i = 0; i < (spec.dust || 0); i++) {
      const side = fxType === 'slam' || fxType === 'throw' ? (i % 2 === 0 ? 1 : -1) : dir;
      this.particles.push({
        x: x + side * (6 + i * 3),
        y: y - 2,
        vx: side * (1 + (i % 4) * 0.7),
        vy: -0.5 - (i % 3) * 0.5,
        size: 3.4 + (i % 3) * 1.4,
        color: '#d9ccb4',
        glow: false,
        life: 16 + (i % 4) * 2,
        maxLife: 24,
        gravity: -0.02,
        shape: 'puff',
        bloom: BLOOM_FRAMES,
      });
    }

    const life = spec.life + (heavy ? 2 : 0);
    this.shockwaves.push({
      x, y, dir,
      radius: spec.radius * power * 0.35,
      maxRadius: spec.radius * power,
      color: '#ffffff',
      glowColor: color,
      midColor: rim.mid,
      rimColor: rim.outer,
      life,
      maxLife: life,
      fxType,
      bloom: BLOOM_FRAMES,
    });
  }

  // `dir` is the direction the blocked attack was travelling.
  spawnBlockSparks(x, y, dir = 1) {
    [-70, -48, -28, -10, 10, 28, 48, 70].forEach((deg, i) => {
      const ang = (deg * Math.PI) / 180;
      const spd = i % 2 === 0 ? 5.4 : 3.8;
      this.particles.push({
        x, y,
        vx: -Math.cos(ang) * spd * dir,
        vy: Math.sin(ang) * spd,
        size: i % 2 === 0 ? 3 : 2.2,
        color: i % 2 === 0 ? '#7ce8ff' : '#ffffff',
        glow: true,
        life: 11 + (i % 3) * 2,
        maxLife: 18,
        gravity: 0.03,
        shape: 'spark',
        bloom: BLOOM_FRAMES,
      });
    });
    this.shockwaves.push({
      x, y, dir,
      radius: 14,
      maxRadius: 34,
      color: '#e0f7ff',
      glowColor: '#00ccff',
      life: 11,
      maxLife: 11,
      fxType: 'block_shield',
      bloom: BLOOM_FRAMES,
    });
  }

  spawnDust(x, y, dir = 0, count = 6, color = '#d9ccb4') {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y - Math.random() * 4,
        vx: -dir * (1.2 + Math.random() * 1.8) + (Math.random() - 0.5) * 1.4,
        vy: -0.6 - Math.random() * 1.6,
        size: 3.2 + Math.random() * 3.2,
        color,
        glow: false,
        life: 14 + Math.floor(Math.random() * 10),
        maxLife: 24,
        gravity: -0.02,
        shape: 'puff',
      });
    }
  }

  spawnWaterSplash(x, y, count = 14) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 26,
        y,
        vx: (Math.random() - 0.5) * 4.5,
        vy: -2.5 - Math.random() * 4.2,
        size: 2.2 + Math.random() * 1.8,
        color: i % 2 === 0 ? '#b8f2ff' : '#55c4ff',
        glow: true,
        life: 18 + Math.floor(Math.random() * 14),
        maxLife: 32,
        gravity: 0.24,
        shape: 'droplet',
      });
    }
  }

  spawnDeckBreakDebris(x, y, material = 'concrete') {
    const palette = material === 'glass'
      ? ['#d8f8ff', '#8be4ff', '#ffffff', '#4ab9e6']
      : material === 'steel'
        ? ['#c6392d', '#8e231c', '#ffcc44', '#555b66']
        : ['#9ea3ab', '#69707a', '#4a5058', '#f5b841', '#c75b39']; // asphalt, concrete, yellow lane paint, rebar!

    for (let i = 0; i < 65; i++) {
      const ang = -Math.PI + Math.random() * Math.PI * 1.15;
      const spd = 2.5 + Math.random() * 8.5;
      const size = 5 + Math.floor(Math.random() * 8);
      const h = 3.5 + Math.floor(Math.random() * 5.5);
      const col = palette[Math.floor(Math.random() * palette.length)];

      // Pre-generate 5-vertex irregular polygonal rock/asphalt chunk offsets
      const rx = size * 0.68;
      const ry = h * 0.72;
      const baseTheta = Math.random() * Math.PI * 2;
      const verts = [];
      for (let v = 0; v < 5; v++) {
        const va = baseTheta + (v * Math.PI * 2) / 5 + (Math.random() - 0.5) * 0.42;
        const radScale = 0.62 + Math.random() * 0.52;
        verts.push({
          x: Math.cos(va) * rx * radScale,
          y: Math.sin(va) * ry * radScale,
        });
      }

      this.particles.push({
        x: x + (Math.random() - 0.5) * 130,
        y: y + (Math.random() - 0.5) * 16,
        vx: Math.cos(ang) * spd * 1.1,
        vy: -Math.abs(Math.sin(ang)) * spd - 1.5,
        size,
        h,
        color: col,
        litColor: tintHighlightHex(col, material === 'glass' ? 0.62 : 0.34),
        shadowColor: shadeHexColor(col, material === 'glass' ? 0.65 : 0.52),
        edgeColor: tintHighlightHex(col, material === 'glass' ? 0.85 : 0.62),
        verts,
        ridge: { x: (Math.random() - 0.5) * rx * 0.35, y: (Math.random() - 0.5) * ry * 0.35 },
        glow: material === 'glass' || i % 7 === 0,
        life: 40 + Math.floor(Math.random() * 35),
        maxLife: 75,
        gravity: 0.28,
        shape: 'slab',
        rot: Math.random() * 6.28,
        vrot: (Math.random() - 0.5) * 0.35,
      });
    }
    this.shockwaves.push({
      x, y,
      radius: 10,
      maxRadius: 150,
      color: '#ffe680',
      glowColor: '#ff7722',
      midColor: '#ffaa33',
      rimColor: '#cc2914',
      isSpecialImpact: true,
      life: 22,
      maxLife: 22,
    });
  }

  spawnGeyserColumn(x, y) {
    for (let i = 0; i < 18; i++) {
      const isMist = i % 3 === 1;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 32,
        y: y - Math.random() * 14,
        vx: (Math.random() - 0.5) * (isMist ? 3.0 : 2.2),
        vy: -7.2 - Math.random() * 7.0,
        size: isMist ? 5.5 + Math.random() * 5.0 : 2.6 + Math.random() * 2.2,
        color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ccf7ff' : '#5eead4',
        glow: true,
        life: 22 + Math.floor(Math.random() * 18),
        maxLife: 40,
        gravity: isMist ? 0.08 : 0.16,
        shape: isMist ? 'puff' : 'droplet',
      });
    }
  }

  spawnSuperAura(x, y, color = '#00f0ff', anchor = null) {
    for (let i = 0; i < 28; i++) {
      const column = (i % 7) - 3;
      this.particles.push(anchorTo({
        x: x + column * 9,
        y: y + 34 - Math.floor(i / 7) * 14 + Math.abs(column) * 3,
        vx: column * 0.18,
        vy: -(3.2 + (i % 4) * 1.3),
        size: 3 + (i % 3),
        color: i % 2 === 0 ? color : '#ffffff',
        glow: true,
        life: 20 + (i % 5) * 3,
        maxLife: 32,
        gravity: -0.04,
        shape: 'spark',
      }, anchor));
    }
    this.shockwaves.push(anchorTo({
      x, y,
      radius: 8,
      maxRadius: 120,
      color: '#ffffff',
      glowColor: color,
      life: 18,
      maxLife: 18,
    }, anchor));
  }

  // The blast cone points the way the killing blow travelled.
  spawnKoBurst(x, y, color = '#ffdd33', dir = 1, anchor = null) {
    const accent = color || '#ffdd33';
    const forward = dir || 1;
    for (let i = 0; i < 30; i++) {
      const ang = ((-40 + (i % 15) * 6.4 + (i < 15 ? 0 : 3.2)) * Math.PI) / 180;
      const spd = 6 + (i % 5) * 2.4;
      this.particles.push(anchorTo({
        x, y,
        vx: Math.cos(ang) * spd * forward,
        vy: -Math.sin(ang) * spd,
        size: 3 + (i % 3),
        color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? accent : '#ffdd33',
        glow: true,
        life: 24 + (i % 6) * 3,
        maxLife: 42,
        gravity: 0.02,
        shape: 'spark',
        bloom: BLOOM_FRAMES,
      }, anchor));
    }
    this.shockwaves.push(anchorTo({
      x, y, dir: forward,
      radius: 40,
      maxRadius: 245,
      color: '#ffffff',
      glowColor: accent,
      life: 28,
      maxLife: 28,
      fxType: 'ko_burst',
      bloom: BLOOM_FRAMES,
    }, anchor));
  }

  addCallout(text, x, y, color = '#ffea4a', scale = 1.0, duration = 48, anchor = null) {
    this.callouts.push(anchorTo({
      text, x, y, color, scale,
      life: duration,
      maxLife: duration,
      vy: -0.65,
      bloom: BLOOM_FRAMES,
    }, anchor));
  }

  // Advance one world tick. Callers skip this while the world is frozen.
  update() {
    this._advance(false);
  }

  // Hit-stop tick: only brand-new effects bloom into view, everything else holds.
  holdContact() {
    this._advance(true);
  }

  _advance(held) {
    const holds = (e) => {
      if (!held) return false;
      if (!e.bloom) return true;
      e.bloom--;
      return false;
    };

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (holds(p)) continue;
      followAnchor(p);
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      if (p.rot !== undefined) p.rot += p.vrot;
      p.life--;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      if (holds(s)) continue;
      followAnchor(s);
      s.life--;
      const t = 1 - s.life / s.maxLife;
      s.radius = s.maxRadius * (1 - (1 - t) * (1 - t));
      if (s.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      if (holds(c)) continue;
      followAnchor(c);
      c.y += c.vy;
      c.vy *= 0.94;
      c.life--;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  render(ctx, glowCtx) {
    // Impact silhouettes, KO blast, block shield and charge rings
    for (const s of this.shockwaves) {
      const alpha = Math.max(0, s.life / s.maxLife);
      const t = 1 - alpha;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(s.x, s.y);

      // Subtle secondary hue-shifted spectral accent rim behind heavy/special impacts
      if (s.isSpecialImpact && s.rimColor) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const rimR = Math.max(6, s.radius * 1.24);
        const rimG = ctx.createRadialGradient(0, 0, Math.max(2, rimR * 0.35), 0, 0, rimR);
        rimG.addColorStop(0.0, 'rgba(0,0,0,0)');
        rimG.addColorStop(0.55, rgbaHex(s.midColor || s.glowColor, 0.26 * alpha));
        rimG.addColorStop(0.84, rgbaHex(s.rimColor, 0.34 * alpha));
        rimG.addColorStop(1.0, 'rgba(0,0,0,0)');
        ctx.fillStyle = rimG;
        ctx.beginPath();
        ctx.arc(0, 0, rimR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const mid = s.midColor || s.glowColor;
      const rim = s.rimColor || s.glowColor;

      if (s.fxType && IMPACT_STYLES[s.fxType]) {
        // Shapes are authored facing right and mirrored to follow the attack.
        ctx.scale(s.dir || 1, 1);
        drawImpact(ctx, s.fxType, s.radius, t, s.glowColor, mid, rim);
      } else if (s.fxType === 'ko_burst') {
        // Dramatic radial Capcom K.O. speed-lines & blazing flash rays!
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const coreR = s.radius * 0.55;
        const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, Math.max(4, coreR));
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.42, s.glowColor);
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, coreR, 0, Math.PI * 2);
        ctx.fill();

        ctx.scale(s.dir || 1, 1);
        const rays = 18;
        for (let b = 0; b < rays; b++) {
          const a = -0.85 + (b * 1.7) / (rays - 1);
          const innerR = s.radius * (b % 2 === 0 ? 0.14 : 0.28);
          const outerR = s.radius * (b % 3 === 0 ? 1.55 : b % 2 === 0 ? 1.25 : 0.92);
          const halfW = b % 2 === 0 ? 0.045 : 0.02;
          ctx.fillStyle = b % 2 === 0 ? '#ffffff' : s.glowColor;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a - halfW) * innerR, Math.sin(a - halfW) * innerR);
          ctx.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
          ctx.lineTo(Math.cos(a + halfW) * innerR, Math.sin(a + halfW) * innerR);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (s.fxType === 'block_shield') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const r = Math.max(4, s.radius);
        const bg = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r);
        bg.addColorStop(0, 'rgba(124, 232, 255, 0)');
        bg.addColorStop(0.65, 'rgba(56, 189, 248, 0.38)');
        bg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.2, alpha * 2.6);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = s.glowColor || '#38bdf8';
        ctx.lineWidth = Math.max(1.4, alpha * 3.5);
        const face = s.dir === -1 ? 0 : Math.PI;
        ctx.beginPath();
        ctx.arc(0, 0, r, face - Math.PI * 0.45, face + Math.PI * 0.45);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const r = Math.max(2, s.radius);
        const rg = ctx.createRadialGradient(0, 0, Math.max(1, r * 0.55), 0, 0, r * 1.15);
        rg.addColorStop(0, 'rgba(0,0,0,0)');
        rg.addColorStop(0.65, rgbaHex(s.midColor || s.glowColor || s.color, 0.35));
        rg.addColorStop(0.88, rgbaHex(s.rimColor || s.glowColor || s.color, 0.28));
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = s.glowColor || s.color;
        ctx.lineWidth = Math.max(1.2, alpha * 4);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(0.8, alpha * 1.8);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      if (glowCtx) {
        glowCtx.save();
        glowCtx.globalAlpha = alpha * (s.fxType === 'ko_burst' ? 0.9 : 0.7);
        if (GROUND_STYLES.has(s.fxType)) {
          glowCtx.strokeStyle = s.glowColor;
          glowCtx.lineWidth = 6;
          glowCtx.beginPath();
          glowCtx.ellipse(s.x, s.y, s.radius * 1.2, s.radius * 0.3, 0, 0, Math.PI * 2);
          glowCtx.stroke();
        } else if (IMPACT_STYLES[s.fxType]) {
          glowCtx.translate(s.x, s.y);
          glowCtx.scale(s.dir || 1, 1);
          drawImpact(glowCtx, s.fxType, s.radius, t, s.glowColor, s.midColor || s.glowColor, s.rimColor || s.glowColor);
        } else {
          if (s.isSpecialImpact && s.rimColor) {
            glowCtx.strokeStyle = s.rimColor;
            glowCtx.lineWidth = 10;
            glowCtx.beginPath();
            glowCtx.arc(s.x, s.y, s.radius * 1.12, 0, Math.PI * 2);
            glowCtx.stroke();
          }
          glowCtx.strokeStyle = s.glowColor || s.color;
          glowCtx.lineWidth = s.fxType === 'ko_burst' ? 9 : 6;
          glowCtx.beginPath();
          glowCtx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
          glowCtx.stroke();
          if (s.fxType === 'ko_burst') {
            glowCtx.translate(s.x, s.y);
            glowCtx.scale(s.dir || 1, 1);
            glowCtx.strokeStyle = '#ffffff';
            glowCtx.lineWidth = 3;
            for (let b = 0; b < 7; b++) {
              const a = -0.75 + b * 0.25;
              glowCtx.beginPath();
              glowCtx.moveTo(Math.cos(a) * s.radius * 0.2, Math.sin(a) * s.radius * 0.2);
              glowCtx.lineTo(Math.cos(a) * s.radius * 1.4, Math.sin(a) * s.radius * 1.4);
              glowCtx.stroke();
            }
          }
        }
        glowCtx.restore();
      }
    }

    // Sleek velocity-stretched directional sparks, fluid droplets, radial puffs & sculpted deck-break debris
    for (const p of this.particles) {
      const alpha = Math.min(1, p.life / (p.maxLife * 0.45));
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.shape === 'slab') {
        const verts = p.verts;
        ctx.translate(Math.round(p.x), Math.round(p.y));
        ctx.rotate(p.rot);
        if (verts && verts.length >= 3) {
          const ridge = p.ridge || { x: 0, y: 0 };
          const cosR = Math.cos(p.rot);
          const sinR = Math.sin(p.rot);
          const n = verts.length;

          // Multi-faceted rock/asphalt shading: sunlit top facets, base middle, shadowed bottom facets
          for (let k = 0; k < n; k++) {
            const v0 = verts[k];
            const v1 = verts[(k + 1) % n];
            const mx = (v0.x + v1.x) * 0.5;
            const my = (v0.y + v1.y) * 0.5;
            const wx = mx * cosR - my * sinR;
            const wy = mx * sinR + my * cosR;
            const lightDot = -wy * 0.86 - wx * 0.44;
            ctx.fillStyle = lightDot > 0.8 ? p.litColor : lightDot < -0.8 ? p.shadowColor : p.color;
            ctx.beginPath();
            ctx.moveTo(ridge.x, ridge.y);
            ctx.lineTo(v0.x, v0.y);
            ctx.lineTo(v1.x, v1.y);
            ctx.closePath();
            ctx.fill();
          }

          // Crisp sunlit edge highlight on top-facing fracture bevels
          ctx.lineWidth = 1.1;
          ctx.lineJoin = 'round';
          for (let k = 0; k < n; k++) {
            const v0 = verts[k];
            const v1 = verts[(k + 1) % n];
            const mx = (v0.x + v1.x) * 0.5;
            const my = (v0.y + v1.y) * 0.5;
            const wx = mx * cosR - my * sinR;
            const wy = mx * sinR + my * cosR;
            if (-wy * 0.86 - wx * 0.44 > 0.9) {
              ctx.strokeStyle = p.edgeColor;
              ctx.beginPath();
              ctx.moveTo(v0.x, v0.y);
              ctx.lineTo(v1.x, v1.y);
              ctx.stroke();
            }
          }

          // Subtle dark rock outline for crisp silhouette readability
          ctx.strokeStyle = 'rgba(16, 12, 24, 0.55)';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(verts[0].x, verts[0].y);
          for (let k = 1; k < n; k++) ctx.lineTo(verts[k].x, verts[k].y);
          ctx.closePath();
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -(p.h || p.size) / 2, p.size, p.h || p.size);
        }
      } else if (p.shape === 'spark') {
        // Razor-sharp velocity-stretched kinetic energy streak!
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.4, p.size * 0.72);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 2.1, p.y - p.vy * 2.1);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1.0, p.size * 0.42), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'droplet') {
        // Smooth tapered fluid/geyser droplet aligned to velocity
        const spd = Math.hypot(p.vx, p.vy) || 1;
        const nx = p.vx / spd;
        const ny = p.vy / spd;
        const tail = Math.min(18, spd * 2.1);
        const r = Math.max(1.4, p.size * 0.62);
        ctx.globalCompositeOperation = 'lighter';
        const dg = ctx.createLinearGradient(p.x - nx * tail, p.y - ny * tail, p.x, p.y);
        dg.addColorStop(0, 'rgba(0,0,0,0)');
        dg.addColorStop(0.65, p.color);
        dg.addColorStop(1, '#ffffff');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.moveTo(p.x - nx * tail, p.y - ny * tail);
        ctx.quadraticCurveTo(p.x - ny * r, p.y + nx * r, p.x + nx * r, p.y + ny * r);
        ctx.quadraticCurveTo(p.x + ny * r, p.y - nx * r, p.x - nx * tail, p.y - ny * tail);
        ctx.closePath();
        ctx.fill();
      } else {
        // Soft round glowing dust/mist puff
        const pr = Math.max(2, p.size * 1.25);
        const gr = ctx.createRadialGradient(p.x, p.y, 0.4, p.x, p.y, pr);
        gr.addColorStop(0, p.color);
        gr.addColorStop(0.55, p.color + '88');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (glowCtx && p.glow) {
        glowCtx.save();
        glowCtx.globalAlpha = alpha * 0.55;
        glowCtx.strokeStyle = p.color;
        glowCtx.lineWidth = p.size * 1.6;
        glowCtx.lineCap = 'round';
        glowCtx.beginPath();
        glowCtx.moveTo(p.x, p.y);
        glowCtx.lineTo(p.x - p.vx * 1.6, p.y - p.vy * 1.6);
        glowCtx.stroke();
        glowCtx.restore();
      }
    }

    // Smooth High-Craft SF3 Metallic Arcade Callouts (italic bold display typography + clean dark bevel!)
    for (const c of this.callouts) {
      const alpha = Math.min(1, c.life / 12);
      const age = c.maxLife - c.life;
      const pop = age < 6 ? 1.32 - (age / 6) * 0.32 : 1.0;
      const fs = Math.round(14 * c.scale * pop);
      const cx = Math.round(c.x);
      const cy = Math.round(c.y);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `italic 900 ${fs}px "Impact", "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3.8;
      ctx.strokeStyle = '#090914';
      ctx.strokeText(c.text, cx, cy);

      const tGrad = ctx.createLinearGradient(0, cy - fs, 0, cy + 2);
      tGrad.addColorStop(0, '#ffffff');
      tGrad.addColorStop(0.5, c.color);
      tGrad.addColorStop(1, '#d97706');
      ctx.fillStyle = tGrad;
      ctx.fillText(c.text, cx, cy);
      ctx.restore();
    }
  }
}
