// Shared 16-bit color helpers and energy palettes for pixel fighters and combat VFX.

const rgbCache = new Map();
export function parseHex(hex) {
  if (!hex) return [136, 136, 136];
  if (rgbCache.has(hex)) return rgbCache.get(hex);
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  const rgb = Number.isNaN(n) ? [136, 136, 136] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  rgbCache.set(hex, rgb);
  return rgb;
}

export function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

export function shadeRgb(rgb, factor) {
  return [
    clampByte(Math.round(rgb[0] * factor)),
    clampByte(Math.round(rgb[1] * factor)),
    clampByte(Math.round(rgb[2] * factor)),
  ];
}

export function shadeHex(hex, factor) {
  const [r, g, b] = shadeRgb(parseHex(hex), factor);
  return `rgb(${r},${g},${b})`;
}

export function mixRgb(a, b, t) {
  return [
    clampByte(Math.round(a[0] + (b[0] - a[0]) * t)),
    clampByte(Math.round(a[1] + (b[1] - a[1]) * t)),
    clampByte(Math.round(a[2] + (b[2] - a[2]) * t)),
  ];
}

// ============================================================================
// HARMONIC MULTI-HUE SPECTRAL PALETTE ENGINE & FEATHERED BEAM BUFFERS
// ============================================================================
export function rgbToHex(rgb) {
  const r = clampByte(rgb[0]).toString(16).padStart(2, '0');
  const g = clampByte(rgb[1]).toString(16).padStart(2, '0');
  const b = clampByte(rgb[2]).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

export function rgbaOf(rgb, a) {
  return `rgba(${clampByte(rgb[0])},${clampByte(rgb[1])},${clampByte(rgb[2])},${a <= 0 ? 0 : a >= 1 ? 1 : +a.toFixed(3)})`;
}

export function parseAnyColor(col) {
  if (!col || typeof col !== 'string') return [56, 189, 248];
  const s = col.trim();
  if (s.startsWith('#')) return parseHex(s);
  const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (m) return [clampByte(Number(m[1])), clampByte(Number(m[2])), clampByte(Number(m[3]))];
  return parseHex(s);
}

export function rgbToHsl(r, g, b) {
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

export function hue2rgb(p, q, t) {
  let tn = t;
  if (tn < 0) tn += 1;
  if (tn > 1) tn -= 1;
  if (tn < 1 / 6) return p + (q - p) * 6 * tn;
  if (tn < 1 / 2) return q;
  if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
  return p;
}

export function hslToRgb(h, s, l) {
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

export function buildEnergyPalette(baseHex) {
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
