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

  // 6 DISTINCT ATTACK-SPECIFIC HIT VFX ARCHETYPES (Zero repetitive identical starbursts!)
  // style: 'jab_cross' | 'kick_crescent' | 'heavy_shatter' | 'uppercut_flare' | 'slam_crater' | 'energy_burst'
  spawnHitSparks(x, y, heavy = false, color = '#ffdd55', style = null, dir = 1) {
    const fxType = style || (heavy ? ['heavy_shatter', 'kick_crescent', 'uppercut_flare'][Math.floor(Math.random() * 3)] : 'jab_cross');
    const isSpecialImpact = heavy || (style !== null && style !== 'jab_cross');
    const rim = getHueShiftedRim(color);
    const count = heavy ? 20 : 9;

    for (let i = 0; i < count; i++) {
      let ang, spd;
      if (fxType === 'uppercut_flare') {
        ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.1; // flames shooting skyward!
        spd = 3.5 + Math.random() * 6.0;
      } else if (fxType === 'slam_crater') {
        ang = -Math.PI + Math.random() * Math.PI; // ground-eruption outward!
        spd = 2.8 + Math.random() * 5.8;
      } else if (fxType === 'jab_cross') {
        ang = (dir === 1 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.3; // directional forward spray!
        spd = 2.5 + Math.random() * 4.2;
      } else {
        ang = Math.random() * Math.PI * 2;
        spd = (heavy ? 3.2 : 2.0) + Math.random() * (heavy ? 5.6 : 3.0);
      }

      const sparkCol = isSpecialImpact
        ? (i % 4 === 0 ? '#ffffff' : i % 4 === 1 ? color : i % 4 === 2 ? rim.mid : rim.outer)
        : (i % 3 === 0 ? '#ffffff' : color);

      this.particles.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (fxType === 'uppercut_flare' ? 1.5 : 0.4),
        size: fxType === 'slam_crater' ? 4 + Math.random() * 3.5 : heavy ? (Math.random() < 0.4 ? 4 : 3) : 2.2,
        color: sparkCol,
        glow: fxType !== 'slam_crater' || i % 2 === 0,
        life: 10 + Math.floor(Math.random() * (heavy ? 15 : 8)),
        maxLife: 25,
        gravity: fxType === 'uppercut_flare' ? -0.08 : fxType === 'slam_crater' ? 0.22 : 0.12,
        shape: fxType === 'slam_crater' && i % 2 === 1 ? 'puff' : 'spark',
        rot: Math.random() * 6.28,
        vrot: (Math.random() - 0.5) * 0.3,
      });
    }

    this.shockwaves.push({
      x, y, dir,
      radius: 5,
      maxRadius: heavy ? 52 : 30,
      color: heavy ? '#ffffff' : color,
      glowColor: color,
      midColor: rim.mid,
      rimColor: rim.outer,
      isSpecialImpact,
      life: heavy ? 13 : 9,
      maxLife: heavy ? 13 : 9,
      fxType,
      angle: Math.random() * Math.PI,
    });
  }

  spawnBlockSparks(x, y) {
    for (let i = 0; i < 14; i++) {
      const ang = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.35;
      const spd = 2.4 + Math.random() * 4.2;
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.2 + Math.random() * 1.4,
        color: i % 2 === 0 ? '#7ce8ff' : '#ffffff',
        glow: true,
        life: 10 + Math.floor(Math.random() * 8),
        maxLife: 18,
        gravity: 0.03,
        shape: 'spark',
      });
    }
    this.shockwaves.push({
      x, y,
      radius: 6,
      maxRadius: 34,
      color: '#e0f7ff',
      glowColor: '#00ccff',
      life: 11,
      maxLife: 11,
      fxType: 'block_shield',
      angle: Math.random() * Math.PI,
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

  spawnSuperAura(x, y, color = '#00f0ff') {
    for (let i = 0; i < 28; i++) {
      const ang = (Math.PI * 2 * i) / 28;
      const spd = 3 + Math.random() * 5.5;
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.floor(Math.random() * 3),
        color: i % 2 === 0 ? color : '#ffffff',
        glow: true,
        life: 20 + Math.floor(Math.random() * 12),
        maxLife: 32,
        gravity: 0,
        shape: 'spark',
      });
    }
    this.shockwaves.push({
      x, y,
      radius: 8,
      maxRadius: 120,
      color: '#ffffff',
      glowColor: color,
      life: 18,
      maxLife: 18,
    });
  }

  spawnKoBurst(x, y, color = '#ffdd33') {
    const accent = color || '#ffdd33';
    for (let i = 0; i < 36; i++) {
      const ang = (Math.PI * 2 * i) / 36 + (Math.random() - 0.5) * 0.08;
      const spd = 5.5 + Math.random() * 10.5;
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.floor(Math.random() * 3),
        color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? accent : '#ffdd33',
        glow: true,
        life: 24 + Math.floor(Math.random() * 18),
        maxLife: 42,
        gravity: 0.02,
        shape: 'spark',
      });
    }
    this.shockwaves.push({
      x, y,
      radius: 12,
      maxRadius: 245,
      color: '#ffffff',
      glowColor: accent,
      life: 28,
      maxLife: 28,
      fxType: 'ko_burst',
      angle: Math.random() * Math.PI,
    });
    this.shockwaves.push({
      x, y,
      radius: 8,
      maxRadius: 140,
      color: '#ffffff',
      glowColor: '#ffdd33',
      life: 18,
      maxLife: 18,
    });
  }

  addCallout(text, x, y, color = '#ffea4a', scale = 1.0, duration = 48) {
    this.callouts.push({
      text, x, y, color, scale,
      life: duration,
      maxLife: duration,
      vy: -0.65,
    });
  }

  update() {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      if (p.rot !== undefined) p.rot += p.vrot;
      p.life--;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life--;
      const t = 1 - s.life / s.maxLife;
      s.radius = s.maxRadius * (1 - (1 - t) * (1 - t));
      if (s.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.y += c.vy;
      c.vy *= 0.94;
      c.life--;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  render(ctx, glowCtx) {
    // 6 Distinct Attack-Specific Impact VFX (Jab Cross, Kick Crescent, Heavy Shatter, Uppercut Flare, Slam Crater, Energy Burst!)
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

      if (s.fxType === 'jab_cross') {
        // Sharp asymmetrical 4-point martial-arts snap cross!
        ctx.rotate(s.angle * 0.4);
        const r = s.radius;
        ctx.fillStyle = s.glowColor;
        ctx.beginPath();
        ctx.moveTo(-r * 1.4, 0); ctx.lineTo(0, -r * 0.25); ctx.lineTo(r * 1.4, 0); ctx.lineTo(0, r * 0.25); ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.9); ctx.lineTo(r * 0.2, 0); ctx.lineTo(0, r * 0.9); ctx.lineTo(-r * 0.2, 0); ctx.closePath();
        ctx.fill();
      } else if (s.fxType === 'kick_crescent') {
        // Sweeping tapered crescent kick wave with chromatic outer rim!
        ctx.scale(s.dir || 1, 1);
        const r = s.radius * 1.05;
        if (s.rimColor) {
          ctx.fillStyle = s.rimColor;
          ctx.beginPath();
          ctx.arc(-2, 0, r * 1.08, -Math.PI * 0.58, Math.PI * 0.48);
          ctx.arc(-r * 0.38, 0, r * 0.88, Math.PI * 0.48, -Math.PI * 0.58, true);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = s.midColor || s.glowColor;
        ctx.beginPath();
        ctx.arc(0, 0, r, -Math.PI * 0.55, Math.PI * 0.45);
        ctx.arc(-r * 0.34, 0, r * 0.85, Math.PI * 0.45, -Math.PI * 0.55, true);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(2, 0, r * 0.72, -Math.PI * 0.4, Math.PI * 0.35);
        ctx.arc(-r * 0.2, 0, r * 0.62, Math.PI * 0.35, -Math.PI * 0.4, true);
        ctx.closePath();
        ctx.fill();
      } else if (s.fxType === 'heavy_shatter') {
        // Jagged kinetic impact shards exploding radially with spectral rim!
        ctx.rotate(s.angle);
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + (k % 2) * 0.22;
          const dist = s.radius * (0.45 + (k % 3) * 0.22);
          ctx.save();
          ctx.rotate(a);
          ctx.fillStyle = k % 3 === 0 ? '#ffffff' : k % 3 === 1 ? (s.midColor || s.glowColor) : (s.rimColor || s.glowColor);
          ctx.beginPath();
          ctx.moveTo(dist * 0.3, -3.2);
          ctx.lineTo(dist * 1.38, 0);
          ctx.lineTo(dist * 0.3, 3.2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        // Bright impact core flash with chromatic outer edge
        const cg = ctx.createRadialGradient(0, 0, 1, 0, 0, s.radius * 0.54);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.45, s.glowColor);
        cg.addColorStop(0.78, s.rimColor || s.glowColor);
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(0, 0, s.radius * 0.54, 0, Math.PI * 2); ctx.fill();
      } else if (s.fxType === 'uppercut_flare') {
        // Vertical rising multi-hue flame-vortex ribbons!
        const h = s.radius * 1.5;
        const w = s.radius * 0.48;
        const g = ctx.createLinearGradient(0, h * 0.4, 0, -h);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.42, s.glowColor);
        g.addColorStop(0.76, s.midColor || s.glowColor);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-w, h * 0.3);
        ctx.quadraticCurveTo(-w * 0.4, -h * 0.4, 0, -h);
        ctx.quadraticCurveTo(w * 0.4, -h * 0.4, w, h * 0.3);
        ctx.closePath();
        ctx.fill();
      } else if (s.fxType === 'slam_crater') {
        // Horizontal seismic ground-shockwave oval!
        ctx.strokeStyle = s.rimColor || s.glowColor;
        ctx.lineWidth = Math.max(1.5, alpha * 5.5);
        ctx.beginPath();
        ctx.ellipse(0, 8, s.radius * 1.38, s.radius * 0.37, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = s.midColor || s.glowColor;
        ctx.lineWidth = Math.max(1.2, alpha * 3.2);
        ctx.beginPath();
        ctx.ellipse(0, 8, s.radius * 1.12, s.radius * 0.29, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 8, s.radius * 0.82, s.radius * 0.21, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (s.fxType === 'energy_burst') {
        // Crackling multi-hue electric plasma flare!
        const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, s.radius * 0.96);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.38, s.glowColor);
        cg.addColorStop(0.72, rgbaHex(s.rimColor || s.glowColor, 0.55));
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(0, 0, s.radius * 0.96, 0, Math.PI * 2); ctx.fill();
        for (let b = 0; b < 4; b++) {
          const a = s.angle + b * 1.57 + t * 2;
          ctx.strokeStyle = b % 2 === 0 ? '#ffffff' : (s.midColor || s.glowColor);
          ctx.lineWidth = b % 2 === 0 ? 1.8 : 2.2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * s.radius * 0.55 + 4, Math.sin(a) * s.radius * 0.55 - 4);
          ctx.lineTo(Math.cos(a) * s.radius * 1.12, Math.sin(a) * s.radius * 1.12);
          ctx.stroke();
        }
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

        const rays = 24;
        for (let b = 0; b < rays; b++) {
          const a = s.angle + (b * Math.PI * 2) / rays;
          const innerR = s.radius * (b % 2 === 0 ? 0.14 : 0.28);
          const outerR = s.radius * (b % 3 === 0 ? 1.55 : b % 2 === 0 ? 1.25 : 0.92);
          const halfW = b % 2 === 0 ? 0.055 : 0.025;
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
        ctx.beginPath();
        ctx.arc(0, 0, r, s.angle, s.angle + Math.PI * 1.25);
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
          glowCtx.strokeStyle = '#ffffff';
          glowCtx.lineWidth = 3;
          for (let b = 0; b < 12; b++) {
            const a = s.angle + (b * Math.PI * 2) / 12;
            glowCtx.beginPath();
            glowCtx.moveTo(Math.cos(a) * s.radius * 0.2, Math.sin(a) * s.radius * 0.2);
            glowCtx.lineTo(Math.cos(a) * s.radius * 1.4, Math.sin(a) * s.radius * 1.4);
            glowCtx.stroke();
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
