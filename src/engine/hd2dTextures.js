// Procedural Crisp Pixel-Art Texture Suite for Octopath-Style HD-2D 3D Dioramas
// Generates cached 128x128 and 256x256 offscreen CanvasTextures with NearestFilter,
// anisotropy = 4, and RepeatWrapping plus matched Bump, Roughness, Emissive, and Normal maps.

import * as THREE from 'three';

const textureCache = new Map();

function makePRNG(seed) {
  let s = (seed >>> 0) || 1337;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function createCanvas(width, height = width) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

function wrapTexture(canvas, {
  repeatX = 1,
  repeatY = 1,
  isSRGB = true,
  wrapS = THREE.RepeatWrapping,
  wrapT = THREE.RepeatWrapping,
  anisotropy = 4,
  magFilter = THREE.NearestFilter,
  minFilter = THREE.NearestFilter,
  generateMipmaps = false,
} = {}) {
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = magFilter;
  tex.minFilter = minFilter;
  tex.generateMipmaps = generateMipmaps;
  tex.anisotropy = anisotropy;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

class PixelBuffer {
  constructor(ctx, width, height = width) {
    this.ctx = ctx;
    this.width = width;
    this.height = height;
    this.img = ctx.createImageData(width, height);
    this.data = this.img.data;
  }

  fill(r, g, b, a = 255) {
    const d = this.data;
    const rb = clampByte(r);
    const gb = clampByte(g);
    const bb = clampByte(b);
    const ab = clampByte(a);
    for (let i = 0; i < d.length; i += 4) {
      d[i] = rb;
      d[i + 1] = gb;
      d[i + 2] = bb;
      d[i + 3] = ab;
    }
  }

  set(x, y, r, g, b, a = 255) {
    const W = this.width;
    const H = this.height;
    const wx = ((x | 0) % W + W) % W;
    const wy = ((y | 0) % H + H) % H;
    const i = (wy * W + wx) * 4;
    const d = this.data;
    d[i] = clampByte(r);
    d[i + 1] = clampByte(g);
    d[i + 2] = clampByte(b);
    d[i + 3] = clampByte(a);
  }

  setGray(x, y, val) {
    const v = clampByte(val);
    this.set(x, y, v, v, v, 255);
  }

  get(x, y) {
    const W = this.width;
    const H = this.height;
    const wx = ((x | 0) % W + W) % W;
    const wy = ((y | 0) % H + H) % H;
    const i = (wy * W + wx) * 4;
    const d = this.data;
    return [d[i], d[i + 1], d[i + 2], d[i + 3]];
  }

  commit() {
    this.ctx.putImageData(this.img, 0, 0);
  }
}

function buildPixelSet(key, size, painter, repeat = [1, 1]) {
  if (textureCache.has(key)) return textureCache.get(key);
  const colorCanvas = createCanvas(size);
  const bumpCanvas = createCanvas(size);
  const roughCanvas = createCanvas(size);
  if (!colorCanvas || !bumpCanvas || !roughCanvas) {
    const empty = { map: null, bumpMap: null, roughnessMap: null };
    textureCache.set(key, empty);
    return empty;
  }

  const cCtx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  cCtx.imageSmoothingEnabled = false;
  bCtx.imageSmoothingEnabled = false;
  rCtx.imageSmoothingEnabled = false;

  const cBuf = new PixelBuffer(cCtx, size);
  const bBuf = new PixelBuffer(bCtx, size);
  const rBuf = new PixelBuffer(rCtx, size);

  painter(cBuf, bBuf, rBuf, size);

  cBuf.commit();
  bBuf.commit();
  rBuf.commit();

  const set = {
    map: wrapTexture(colorCanvas, { repeatX: repeat[0], repeatY: repeat[1], isSRGB: true }),
    bumpMap: wrapTexture(bumpCanvas, { repeatX: repeat[0], repeatY: repeat[1], isSRGB: false }),
    roughnessMap: wrapTexture(roughCanvas, { repeatX: repeat[0], repeatY: repeat[1], isSRGB: false }),
  };
  textureCache.set(key, set);
  return set;
}

// Shared wetness field for organic wet/dry specular patches across stone/asphalt tiles
function sampleWetness(x, y, S, seedOffset = 0) {
  const u = (x / S) * Math.PI * 2;
  const v = (y / S) * Math.PI * 2;
  const wave =
    Math.sin(u * 2 + v * 1 + seedOffset) * 0.45 +
    Math.cos(u * 3 - v * 2 + seedOffset * 1.7) * 0.35 +
    Math.sin(u * 5 + v * 4) * 0.20;
  return Math.max(0, Math.min(1, (wave - 0.32) * 2.2));
}

function drawDrainGrate(cBuf, bBuf, rBuf, gx, gy, gw, gh) {
  for (let dy = 0; dy < gh; dy++) {
    for (let dx = 0; dx < gw; dx++) {
      const border = dx <= 1 || dx >= gw - 2 || dy <= 1 || dy >= gh - 2;
      const slot = !border && (dx % 4 === 1 || dx % 4 === 2) && dy >= 3 && dy <= gh - 4;
      if (slot) {
        cBuf.set(gx + dx, gy + dy, 12, 13, 16);
        bBuf.setGray(gx + dx, gy + dy, 10);
        rBuf.setGray(gx + dx, gy + dy, 250);
      } else {
        const hi = dy === 0 || dx === 0 ? 22 : dy === gh - 1 || dx === gw - 1 ? -18 : 0;
        const rust = (dx + dy) % 7 === 0 ? 10 : 0;
        cBuf.set(gx + dx, gy + dy, 66 + hi + rust, 68 + hi, 74 + hi);
        bBuf.setGray(gx + dx, gy + dy, border ? 220 : 196 + hi);
        rBuf.setGray(gx + dx, gy + dy, 105);
      }
    }
  }
}

// 1. Weathered Octopath Cobblestone Plaza & Bridge Deck (256x256)
export function getCobblestoneTexture(repeatX = 6, repeatY = 2) {
  return buildPixelSet(`cobble_256_${repeatX}_${repeatY}`, 256, (cBuf, bBuf, rBuf, S) => {
    const rand = makePRNG(101);
    cBuf.fill(36, 28, 30);
    bBuf.fill(20);
    rBuf.fill(244);

    const rows = 12;
    const rowH = S / rows;
    const baseTones = [
      [142, 124, 108],
      [120, 108, 98],
      [156, 136, 114],
      [108, 102, 98],
      [146, 128, 102],
      [134, 114, 102],
    ];

    for (let r = 0; r < rows; r++) {
      const y0 = Math.round(r * rowH);
      const y1 = Math.round((r + 1) * rowH);

      // Inlaid decorative stone border strip along row 1
      if (r === 1) {
        for (let py = y0 + 1; py < y1 - 1; py++) {
          for (let pxIdx = 0; pxIdx < S; pxIdx++) {
            const isBorderEdge = py <= y0 + 2 || py >= y1 - 3;
            const tileIdx = Math.floor(pxIdx / 16);
            const inDiamond = Math.abs((pxIdx % 16) - 8) + Math.abs(py - (y0 + y1) * 0.5) < 5;
            const n = (rand() - 0.5) * 10;
            if (isBorderEdge) {
              cBuf.set(pxIdx, py, 74 + n, 68 + n, 66 + n);
              bBuf.setGray(pxIdx, py, 210);
              rBuf.setGray(pxIdx, py, 165);
            } else if (inDiamond) {
              cBuf.set(pxIdx, py, 178 + n, 148 + n, 102 + n);
              bBuf.setGray(pxIdx, py, 224);
              rBuf.setGray(pxIdx, py, 130);
            } else {
              const alt = tileIdx % 2 === 0 ? 12 : -8;
              cBuf.set(pxIdx, py, 132 + alt + n, 120 + alt + n, 110 + alt + n);
              bBuf.setGray(pxIdx, py, 195);
              rBuf.setGray(pxIdx, py, 160);
            }
          }
        }
        continue;
      }

      const offset = (r % 2) * 14;
      let x = -offset;
      while (x < S) {
        const w = 22 + Math.floor(rand() * 18);
        const tone = baseTones[Math.floor(rand() * baseTones.length)];
        const jitter = (rand() - 0.5) * 18;
        const br = tone[0] + jitter;
        const bg = tone[1] + jitter * 0.92;
        const bb = tone[2] + jitter * 0.8;
        const hasCrack = rand() > 0.68;
        const crackX = x + 5 + Math.floor(rand() * Math.max(4, w - 10));

        for (let py = y0 + 1; py < y1 - 1; py++) {
          for (let pxIdx = x + 1; pxIdx < x + w - 1; pxIdx++) {
            const dx0 = pxIdx - (x + 1);
            const dx1 = (x + w - 2) - pxIdx;
            const dy0 = py - (y0 + 1);
            const dy1 = (y1 - 2) - py;
            if ((dx0 === 0 || dx1 === 0) && (dy0 === 0 || dy1 === 0)) continue;

            const isTopBevel = dy0 <= 1 || dx0 === 0;
            const isBotShadow = dy1 <= 1 || dx1 === 0;
            const n = (rand() - 0.5) * 14;
            const wet = sampleWetness(pxIdx, py, S, 0.4);
            const wetDark = wet * 22;
            const boost = isTopBevel ? 24 : isBotShadow ? -26 : 0;

            let cr = br + boost + n - wetDark;
            let cg = bg + boost * 0.9 + n - wetDark;
            let cb = bb + boost * 0.75 + n - wetDark * 0.75;
            let bump = isTopBevel ? 236 : isBotShadow ? 105 : 184 + n * 1.8;
            let rough = 192 + n - wet * 128;

            if (hasCrack && Math.abs(pxIdx - crackX - Math.floor((py - y0) * 0.35)) === 0 && dy0 > 2 && dy1 > 2) {
              cr -= 42;
              cg -= 40;
              cb -= 36;
              bump = 54;
              rough = 232;
            }

            cBuf.set(pxIdx, py, cr, cg, cb);
            bBuf.setGray(pxIdx, py, bump);
            rBuf.setGray(pxIdx, py, rough);
          }
        }

        // Mossy crevices along mortar lines
        if (rand() > 0.55) {
          const mossCount = 3 + Math.floor(rand() * 5);
          const mx0 = x + 3 + Math.floor(rand() * Math.max(2, w - 8));
          for (let m = 0; m < mossCount; m++) {
            const mx = mx0 + m;
            const my = y1 - 1 + (rand() > 0.5 ? 0 : -1);
            cBuf.set(mx, my, 68 + rand() * 24, 96 + rand() * 28, 50 + rand() * 16);
            bBuf.setGray(mx, my, 132);
            rBuf.setGray(mx, my, 232);
          }
        }
        x += w;
      }
    }

    // Cast-iron drainage grates embedded in the gutter border
    drawDrainGrate(cBuf, bBuf, rBuf, 44, 4, 24, 16);
    drawDrainGrate(cBuf, bBuf, rBuf, 172, 4, 24, 16);
  }, [repeatX, repeatY]);
}

// 2. Weathered Warm Terracotta Brick & Masonry (256x256)
export function getTerracottaBrickTexture(repeatX = 2, repeatY = 2) {
  return buildPixelSet(`brick_256_${repeatX}_${repeatY}`, 256, (cBuf, bBuf, rBuf, S) => {
    const rand = makePRNG(202);
    cBuf.fill(46, 30, 28);
    bBuf.fill(26);
    rBuf.fill(244);

    const bricks = [
      [168, 84, 58],
      [186, 98, 68],
      [146, 68, 48],
      [198, 116, 76],
      [154, 74, 54],
      [136, 64, 50],
    ];

    const rowH = 16;
    const brickW = 32;
    for (let row = 0; row < S / rowH; row++) {
      const y0 = row * rowH;
      const shift = (row % 2) * (brickW / 2);
      for (let col = -1; col < S / brickW + 1; col++) {
        const x0 = col * brickW + shift;
        const c = bricks[Math.floor(rand() * bricks.length)];
        const d = (rand() - 0.5) * 20;
        const isCharred = rand() > 0.84;
        for (let py = y0 + 2; py < y0 + rowH - 1; py++) {
          for (let pxIdx = x0 + 2; pxIdx < x0 + brickW - 1; pxIdx++) {
            const isTop = py <= y0 + 3;
            const isBot = py >= y0 + rowH - 2;
            const isLeft = pxIdx === x0 + 2;
            const hi = isTop ? 22 : isBot ? -24 : isLeft ? 10 : 0;
            const grain = (rand() - 0.5) * 12;
            const char = isCharred ? -24 : 0;
            cBuf.set(
              pxIdx,
              py,
              c[0] + d + hi + grain + char,
              c[1] + d * 0.72 + hi * 0.8 + grain + char,
              c[2] + d * 0.55 + hi * 0.65 + grain + char
            );
            bBuf.setGray(pxIdx, py, (isTop ? 228 : isBot ? 108 : 186) + grain * 1.4);
            rBuf.setGray(pxIdx, py, 204 + grain);
          }
        }
        // Subtle moss / salt efflorescence in mortar crevices
        if (rand() > 0.65) {
          const mx = x0 + 4 + Math.floor(rand() * (brickW - 10));
          for (let k = 0; k < 4; k++) {
            cBuf.set(mx + k, y0 + 1, 74, 94, 56);
            bBuf.setGray(mx + k, y0 + 1, 118);
          }
        }
      }
    }
  }, [repeatX, repeatY]);
}

// 3. Carved Marble Travertine Stone Plaza Ashlar (256x256)
export function getMarbleTravertineTexture(repeatX = 2, repeatY = 2) {
  return buildPixelSet(`marble_256_${repeatX}_${repeatY}`, 256, (cBuf, bBuf, rBuf, S) => {
    const rand = makePRNG(303);
    cBuf.fill(118, 106, 92);
    bBuf.fill(28);
    rBuf.fill(185);

    const rowH = 32;
    const blockW = 64;
    for (let r = 0; r < S / rowH; r++) {
      const y0 = r * rowH;

      // Inlaid decorative classical border strip along row 0
      if (r === 0) {
        for (let py = y0 + 2; py < y0 + rowH - 2; py++) {
          for (let pxIdx = 0; pxIdx < S; pxIdx++) {
            const band = py < y0 + 6 || py >= y0 + rowH - 6;
            const stepPattern = ((Math.floor(pxIdx / 8) + Math.floor((py - y0) / 8)) % 2) === 0;
            const n = (rand() - 0.5) * 8;
            if (band) {
              cBuf.set(pxIdx, py, 92 + n, 84 + n, 78 + n);
              bBuf.setGray(pxIdx, py, 198);
              rBuf.setGray(pxIdx, py, 130);
            } else if (stepPattern) {
              cBuf.set(pxIdx, py, 196 + n, 166 + n, 112 + n);
              bBuf.setGray(pxIdx, py, 226);
              rBuf.setGray(pxIdx, py, 110);
            } else {
              cBuf.set(pxIdx, py, 226 + n, 216 + n, 198 + n);
              bBuf.setGray(pxIdx, py, 208);
              rBuf.setGray(pxIdx, py, 124);
            }
          }
        }
        continue;
      }

      const shift = (r % 2) * 32;
      for (let col = -1; col < S / blockW + 1; col++) {
        const x0 = col * blockW + shift;
        const toneShift = (rand() - 0.5) * 18;
        const hasCrack = rand() > 0.62;
        const crackStart = x0 + 12 + Math.floor(rand() * 36);

        for (let py = y0 + 2; py < y0 + rowH - 1; py++) {
          for (let pxIdx = x0 + 2; pxIdx < x0 + blockW - 1; pxIdx++) {
            const vein = Math.sin(pxIdx * 0.14 + py * 0.22 + r * 1.3) * 8 + Math.cos(pxIdx * 0.08 - py * 0.15) * 5;
            const isTop = py <= y0 + 3;
            const isBot = py >= y0 + rowH - 2;
            const isLeft = pxIdx <= x0 + 3;
            const isRight = pxIdx >= x0 + blockW - 2;
            const topBevel = isTop ? 18 : isBot ? -20 : 0;
            const leftBevel = isLeft ? 12 : isRight ? -14 : 0;

            const wet = sampleWetness(pxIdx, py, S, 1.9);
            const wetShade = wet * 20;
            const base = 222 + toneShift + vein + topBevel + leftBevel - wetShade;
            const n = (rand() - 0.5) * 8;

            let cr = base + 8 + n;
            let cg = base - 3 + n;
            let cb = base - 19 + n * 0.8;
            let bump = 202 + topBevel * 1.4 + leftBevel * 1.2 + n;
            let rough = 148 + n * 1.6 - wet * 102;

            if (hasCrack && Math.abs(pxIdx - crackStart - Math.round(Math.sin(py * 0.28) * 3)) === 0) {
              cr -= 46;
              cg -= 46;
              cb -= 44;
              bump = 56;
              rough = 220;
            }

            cBuf.set(pxIdx, py, cr, cg, cb);
            bBuf.setGray(pxIdx, py, bump);
            rBuf.setGray(pxIdx, py, rough);
          }
        }

        // Occasional mossy corner crevice
        if (rand() > 0.65) {
          for (let m = 0; m < 5; m++) {
            cBuf.set(x0 + 2 + m, y0 + 1, 78, 100, 62);
            bBuf.setGray(x0 + 2 + m, y0 + 1, 118);
          }
        }
      }
    }

    drawDrainGrate(cBuf, bBuf, rBuf, 116, 4, 24, 22);
  }, [repeatX, repeatY]);
}

// 4. Fluted Classical Marble Column Texture (128x128)
export function getFlutedColumnTexture(repeatX = 2, repeatY = 2) {
  return buildPixelSet(`fluted_128_${repeatX}_${repeatY}`, 128, (cBuf, bBuf, rBuf, S) => {
    const rand = makePRNG(404);
    for (let y = 0; y < S; y++) {
      const isDrumSeam = y % 32 === 0 || y % 32 === 1;
      for (let x = 0; x < S; x++) {
        const flutePhase = (x % 16) / 16;
        const depth = Math.sin(flutePhase * Math.PI);
        const shade = isDrumSeam ? -40 : (1 - depth) * 26 - 14 + (rand() - 0.5) * 7;
        cBuf.set(x, y, 234 + shade, 224 + shade, 206 + shade);
        bBuf.setGray(x, y, isDrumSeam ? 52 : 112 + (1 - depth) * 128);
        rBuf.setGray(x, y, isDrumSeam ? 215 : 118 + depth * 45);
      }
    }
  }, [repeatX, repeatY]);
}

// 5. Cracked Highway Asphalt with Tire Ruts, Expansion Joints & Specular Oil Patches (256x256)
export function getHighwayAsphaltTexture(repeatX = 5, repeatY = 1) {
  return buildPixelSet(`asphalt_256_${repeatX}_${repeatY}`, 256, (cBuf, bBuf, rBuf, S) => {
    const rand = makePRNG(505);

    for (let y = 0; y < S; y++) {
      // Tire-wear wheel ruts along 2-lane carriageways
      const rutA = Math.exp(-Math.pow((y - 46) / 11, 2));
      const rutB = Math.exp(-Math.pow((y - 92) / 11, 2));
      const rutC = Math.exp(-Math.pow((y - 164) / 11, 2));
      const rutD = Math.exp(-Math.pow((y - 210) / 11, 2));
      const tireRut = Math.max(rutA, rutB, rutC, rutD);

      for (let x = 0; x < S; x++) {
        const aggregate = (rand() - 0.5) * 22 + (rand() > 0.94 ? 14 : 0);
        const wetPatch = sampleWetness(x, y, S, 2.7);
        const oilSheen = Math.max(0, Math.sin((x / S) * Math.PI * 4 + 1.1) * Math.cos((y / S) * Math.PI * 2)) * tireRut;

        let r = 40 + aggregate - tireRut * 8 - wetPatch * 10;
        let g = 44 + aggregate - tireRut * 8 - wetPatch * 9 + oilSheen * 4;
        let b = 54 + aggregate - tireRut * 7 - wetPatch * 6 + oilSheen * 10;
        let bump = 138 + aggregate * 2.1 - tireRut * 22;
        let rough = 216 + aggregate * 0.8 - tireRut * 48 - wetPatch * 135 - oilSheen * 70;

        // Concrete expansion joint seams (transverse steel/tar joints)
        const isExpansionJoint = x === 127 || x === 128 || x === 255;
        if (isExpansionJoint) {
          r = 26;
          g = 28;
          b = 34;
          bump = 52;
          rough = 190;
        } else if (x === 125 || x === 130) {
          r += 14;
          g += 14;
          b += 15;
          bump = 176;
        }

        // Crisp white shoulder edges
        if ((y >= 10 && y <= 14) || (y >= S - 15 && y <= S - 11)) {
          const wear = rand() > 0.10 ? 1 : 0.45;
          r = 222 * wear + r * (1 - wear);
          g = 226 * wear + g * (1 - wear);
          b = 232 * wear + b * (1 - wear);
          bump = 178;
          rough = 158;
        }

        // Double yellow center lines
        if ((y >= 121 && y <= 125) || (y >= 130 && y <= 134)) {
          const wear = rand() > 0.08 ? 1 : 0.45;
          r = 238 * wear + r * (1 - wear);
          g = 180 * wear + g * (1 - wear);
          b = 28 * wear + b * (1 - wear);
          bump = 184;
          rough = 150;
        }

        // Crisp dashed white lane dividers
        if ((y >= 67 && y <= 70) || (y >= 186 && y <= 189)) {
          if ((x % 64) < 28) {
            const wear = rand() > 0.08 ? 1 : 0.5;
            r = 214 * wear + r * (1 - wear);
            g = 220 * wear + g * (1 - wear);
            b = 228 * wear + b * (1 - wear);
            bump = 180;
            rough = 156;
          }
        }

        cBuf.set(x, y, r, g, b);
        bBuf.setGray(x, y, bump);
        rBuf.setGray(x, y, rough);
      }
    }

    // Tar-sealed cracks across asphalt (glossy raised black tar beads)
    for (let c = 0; c < 7; c++) {
      let cx = Math.floor(rand() * S);
      let cy = Math.floor(rand() * S);
      const len = 34 + Math.floor(rand() * 32);
      for (let step = 0; step < len; step++) {
        for (let dy = 0; dy <= 1; dy++) {
          cBuf.set(cx, cy + dy, 16, 17, 21);
          bBuf.setGray(cx, cy + dy, 186);
          rBuf.setGray(cx, cy + dy, 66);
        }
        cx += 1;
        cy += rand() > 0.55 ? 1 : rand() > 0.5 ? -1 : 0;
      }
    }
  }, [repeatX, repeatY]);
}

// 6. Weathered Concrete Barriers & Piers (128x128)
export function getConcreteBarrierTexture(repeatX = 3, repeatY = 1) {
  return buildPixelSet(`concrete_128_${repeatX}_${repeatY}`, 128, (cBuf, bBuf, rBuf, S) => {
    const rand = makePRNG(606);
    for (let y = 0; y < S; y++) {
      const topWear = y < 8 ? 16 : y > S - 14 ? -24 : 0;
      for (let x = 0; x < S; x++) {
        const seam = x % 64 === 0 || x % 64 === 1;
        const tieHole = (y >= 40 && y <= 43 || y >= 86 && y <= 89) && (x % 32 >= 15 && x % 32 <= 17);
        const streak = Math.sin(x * 0.25) * 5 + (rand() - 0.5) * 14;
        const wet = sampleWetness(x, y, S, 0.8);
        const v = (seam ? 76 : tieHole ? 52 : 144) + topWear + streak - wet * 16;
        cBuf.set(x, y, v + 4, v, v - 5);
        bBuf.setGray(x, y, seam || tieHole ? 44 : 162 + streak * 2);
        rBuf.setGray(x, y, 224 + (rand() - 0.5) * 20 - wet * 90);
      }
    }
  }, [repeatX, repeatY]);
}

// 7. Terracotta Roof Tiles (256x256)
export function getTerracottaRoofTexture(repeatX = 3, repeatY = 2) {
  return buildPixelSet(`roof_256_${repeatX}_${repeatY}`, 256, (cBuf, bBuf, rBuf, S) => {
    const rand = makePRNG(707);
    for (let y = 0; y < S; y++) {
      const row = Math.floor(y / 16);
      const ry = y % 16;
      for (let x = 0; x < S; x++) {
        const sx = x + (row % 2) * 8;
        const col = Math.floor(sx / 16);
        const rx = sx % 16;
        const barrel = Math.sin((rx / 15) * Math.PI);
        const rowShadow = ry >= 14 ? -48 : ry <= 1 ? 20 : -ry * 2.2;
        const tileVar = ((col * 17 + row * 31) % 21) - 10;
        const d = (rand() - 0.5) * 10 + barrel * 26 + rowShadow + tileVar;
        const isMoss = ry >= 12 && ((col * 13 + row * 7) % 11 === 0) && rand() > 0.35;
        if (isMoss) {
          cBuf.set(x, y, 74 + rand() * 18, 98 + rand() * 22, 54);
          bBuf.setGray(x, y, 126);
          rBuf.setGray(x, y, 232);
        } else {
          cBuf.set(x, y, 178 + d, 80 + d * 0.65, 48 + d * 0.45);
          bBuf.setGray(x, y, 118 + barrel * 96 - ry * 4.5);
          rBuf.setGray(x, y, 192 - barrel * 28);
        }
      }
    }
  }, [repeatX, repeatY]);
}

// 8. Glowing Warm Amber Lantern / Window Glass (128x128)
export function getLanternGlassTexture() {
  const key = 'lantern_glass_128';
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 128;
  const cCanvas = createCanvas(S);
  const eCanvas = createCanvas(S);
  if (!cCanvas || !eCanvas) {
    const empty = { map: null, emissiveMap: null };
    textureCache.set(key, empty);
    return empty;
  }
  const cCtx = cCanvas.getContext('2d');
  const eCtx = eCanvas.getContext('2d');
  const cBuf = new PixelBuffer(cCtx, S);
  const eBuf = new PixelBuffer(eCtx, S);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const isFrame =
        x < 7 || x >= S - 7 || y < 7 || y >= S - 7 ||
        (x >= 60 && x <= 67) || (y >= 40 && y <= 45) || (y >= 82 && y <= 87);
      if (isFrame) {
        cBuf.set(x, y, 26, 20, 24);
        eBuf.set(x, y, 0, 0, 0);
      } else {
        const dx = (x - S * 0.5) / (S * 0.5);
        const dy = (y - S * 0.5) / (S * 0.5);
        const dist = Math.min(1, Math.hypot(dx, dy));
        const glow = Math.pow(1 - dist * 0.65, 1.35);
        const r = 216 + glow * 39;
        const g = 118 + glow * 130;
        const b = 24 + glow * 170;
        cBuf.set(x, y, r, g, b);
        eBuf.set(x, y, r, g * 0.96, b * 0.86);
      }
    }
  }
  cBuf.commit();
  eBuf.commit();

  const set = {
    map: wrapTexture(cCanvas, { isSRGB: true }),
    emissiveMap: wrapTexture(eCanvas, { isSRGB: true }),
  };
  textureCache.set(key, set);
  return set;
}

// 9. Timber Bridge & Boardwalk Planks (256x256)
export function getTimberPlankTexture(repeatX = 4, repeatY = 2) {
  return buildPixelSet(`timber_256_${repeatX}_${repeatY}`, 256, (cBuf, bBuf, rBuf, S) => {
    const rand = makePRNG(909);
    const plankH = 16;
    for (let row = 0; row < S / plankH; row++) {
      const y0 = row * plankH;
      const tone = (rand() - 0.5) * 20;
      const jointX = ((row * 73 + 32) % (S - 32)) + 16;
      const knotX = (jointX + 96) % S;
      const knotY = y0 + 7;

      for (let py = y0; py < y0 + plankH; py++) {
        const isGap = py === y0 || py === y0 + plankH - 1;
        const bevel = py === y0 + 1 ? 14 : py === y0 + plankH - 2 ? -16 : 0;
        for (let x = 0; x < S; x++) {
          const isCrossGap = Math.abs(x - jointX) <= 1;
          if (isGap || isCrossGap) {
            cBuf.set(x, py, 32, 20, 14);
            bBuf.setGray(x, py, 24);
            rBuf.setGray(x, py, 245);
          } else {
            const kDist = Math.hypot((x - knotX) * 0.55, py - knotY);
            const knotShade = kDist < 4.5 ? -22 : 0;
            const grain = Math.sin(x * 0.12 + py * 1.15 + row) * 7 + (rand() - 0.5) * 9;
            const isNail =
              (py === y0 + 4 || py === y0 + 5 || py === y0 + 10 || py === y0 + 11) &&
              (Math.abs(x - ((jointX + 6) % S)) <= 1 || Math.abs(x - ((jointX + S - 6) % S)) <= 1);
            if (isNail) {
              cBuf.set(x, py, 46, 46, 54);
              bBuf.setGray(x, py, 240);
              rBuf.setGray(x, py, 86);
            } else {
              const wet = sampleWetness(x, py, S, 3.1);
              cBuf.set(
                x,
                py,
                124 + tone + bevel + grain + knotShade - wet * 16,
                82 + tone * 0.72 + bevel + grain * 0.7 + knotShade * 0.7 - wet * 12,
                50 + tone * 0.52 + bevel + grain * 0.5 + knotShade * 0.5 - wet * 8
              );
              bBuf.setGray(x, py, 168 + bevel * 1.5 + grain * 2 + knotShade);
              rBuf.setGray(x, py, 204 + grain - wet * 105);
            }
          }
        }
      }
    }
  }, [repeatX, repeatY]);
}

// 10. Snowdrifts & Glacial Ice (256x256)
export function getSnowIceTexture(repeatX = 4, repeatY = 2) {
  return buildPixelSet(`snow_256_${repeatX}_${repeatY}`, 256, (cBuf, bBuf, rBuf, S) => {
    const rand = makePRNG(1010);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = (x / S) * Math.PI * 2;
        const v = (y / S) * Math.PI * 2;
        const drift = Math.sin(u * 3 + v * 2) * 16 + Math.cos(u * 2 - v * 4) * 10;
        const iceCrack = Math.abs(Math.sin(u * 4 + Math.cos(v * 3) * 1.4)) < 0.045;
        const sparkle = rand() > 0.965 ? 34 : (rand() - 0.5) * 10;
        if (iceCrack) {
          cBuf.set(x, y, 138, 198, 236);
          bBuf.setGray(x, y, 76);
          rBuf.setGray(x, y, 42);
        } else {
          const base = 216 + drift + sparkle;
          cBuf.set(x, y, base - 10, base + 4, base + 22);
          bBuf.setGray(x, y, 170 + drift * 3.2);
          rBuf.setGray(x, y, sparkle > 22 ? 42 : 162 - drift * 1.5);
        }
      }
    }
  }, [repeatX, repeatY]);
}

// 11. Structural Steel Truss (128x128)
export function getSteelTrussTexture(repeatX = 3, repeatY = 1) {
  return buildPixelSet(`steel_128_${repeatX}_${repeatY}`, 128, (cBuf, bBuf, rBuf, S) => {
    const rand = makePRNG(1111);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const isRail = y < 10 || y >= S - 10 || x < 6 || x >= S - 6;
        const diag1 = Math.abs((x % 64) - (y % 64)) < 5;
        const diag2 = Math.abs((x % 64) - (63 - (y % 64))) < 5;
        const isBeam = isRail || diag1 || diag2;
        const rivet = (y === 5 || y === S - 6) && (x % 16 === 8);
        const n = (rand() - 0.5) * 10;
        const v = isBeam ? (rivet ? 204 : 150 + (y < 10 ? 20 : 0)) + n : 42 + n;
        cBuf.set(x, y, v, v + 4, v + 10);
        bBuf.setGray(x, y, rivet ? 248 : isBeam ? 204 : 62);
        rBuf.setGray(x, y, isBeam ? 112 : 208);
      }
    }
  }, [repeatX, repeatY]);
}

// 12. Smooth Continuous Ripple Water Normal Map + Shimmer Color Map (256x256)
export function getWaterNormalTexture(repeatX = 6, repeatY = 3) {
  const key = `water_norm_256_${repeatX}_${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 256;
  const nCanvas = createCanvas(S);
  const cCanvas = createCanvas(S);
  if (!nCanvas || !cCanvas) {
    const empty = { normalMap: null, map: null };
    textureCache.set(key, empty);
    return empty;
  }
  const nCtx = nCanvas.getContext('2d');
  const cCtx = cCanvas.getContext('2d');
  const nBuf = new PixelBuffer(nCtx, S);
  const cBuf = new PixelBuffer(cCtx, S);

  const tau = Math.PI * 2;
  const hAt = (x, y) => {
    const u = (x / S) * tau;
    const v = (y / S) * tau;
    return (
      Math.sin(u * 2 + v * 1) * 0.36 +
      Math.cos(u * 3 - v * 3) * 0.26 +
      Math.sin(u * 5 + v * 4) * 0.16 +
      Math.cos(u * 1 + v * 6) * 0.14 +
      Math.sin(u * 8 - v * 5) * 0.08 +
      Math.cos(u * 6 + v * 9) * 0.06
    );
  };

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (hAt(x + 1, y) - hAt(x - 1, y)) * 1.85;
      const dy = (hAt(x, y + 1) - hAt(x, y - 1)) * 1.85;
      const len = Math.hypot(-dx, -dy, 1.0);
      const nx = (-dx / len) * 0.5 + 0.5;
      const ny = (-dy / len) * 0.5 + 0.5;
      const nz = (1.0 / len) * 0.5 + 0.5;
      nBuf.set(x, y, nx * 255, ny * 255, nz * 255);

      const crest = hAt(x, y);
      const t = Math.max(0, Math.min(1, (crest + 0.85) / 1.7));
      const smoothT = t * t * (3 - 2 * t);
      const shimmer = 114 + smoothT * 74;
      cBuf.set(x, y, shimmer * 0.72, shimmer * 0.88, shimmer);
    }
  }
  nBuf.commit();
  cBuf.commit();

  const smoothOpts = {
    repeatX,
    repeatY,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
  };
  const set = {
    normalMap: wrapTexture(nCanvas, { ...smoothOpts, isSRGB: false }),
    map: wrapTexture(cCanvas, { ...smoothOpts, isSRGB: true }),
  };
  textureCache.set(key, set);
  return set;
}

// 13. Pixel-Art Multi-Lobe Foliage Cluster Texture (128x128 alpha cutout card for trees)
export function getFoliageTexture(paletteKey = 'blossom') {
  const key = `foliage_128_${paletteKey}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 128;
  const cCanvas = createCanvas(S);
  if (!cCanvas) {
    textureCache.set(key, null);
    return null;
  }
  const ctx = cCanvas.getContext('2d');
  const buf = new PixelBuffer(ctx, S);
  const rand = makePRNG(paletteKey === 'blossom' ? 1301 : paletteKey === 'snowPine' ? 1302 : paletteKey === 'autumn' ? 1304 : 1303);

  const palettes = {
    blossom: [[255, 232, 242], [249, 168, 212], [232, 108, 170], [184, 64, 126]],
    cypress: [[124, 164, 90], [88, 128, 66], [58, 92, 48], [36, 60, 32]],
    snowPine: [[236, 246, 255], [164, 208, 228], [52, 106, 96], [28, 64, 60]],
    autumn: [[252, 198, 46], [234, 118, 42], [186, 68, 34], [118, 38, 24]],
  };
  const pal = palettes[paletteKey] || palettes.cypress;

  // Multi-lobe organic foliage clusters for crisp non-blobby pixel tree silhouettes
  const lobes = [
    [0.50, 0.42, 0.34],
    [0.30, 0.56, 0.25],
    [0.70, 0.56, 0.25],
    [0.36, 0.30, 0.23],
    [0.64, 0.32, 0.23],
    [0.50, 0.66, 0.26],
  ];

  for (let y = 0; y < S; y += 2) {
    for (let x = 0; x < S; x += 2) {
      const nx = x / S;
      const ny = y / S;
      let minRatio = 99;
      for (const [lx, ly, lr] of lobes) {
        const d = Math.hypot(nx - lx, ny - ly) / lr;
        if (d < minRatio) minRatio = d;
      }
      const jitter = (rand() - 0.5) * 0.32;
      if (minRatio + jitter < 0.98) {
        const shadeFloat = ny * 2.8 + minRatio * 0.9 + (rand() - 0.5) * 0.7;
        const shade = Math.min(3, Math.max(0, Math.floor(shadeFloat)));
        const col = pal[shade];
        for (let py = 0; py < 2; py++) {
          for (let pxIdx = 0; pxIdx < 2; pxIdx++) {
            buf.set(x + pxIdx, y + py, col[0], col[1], col[2], 255);
          }
        }
      }
    }
  }
  buf.commit();

  const tex = wrapTexture(cCanvas, {
    repeatX: 1,
    repeatY: 1,
    isSRGB: true,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
  });
  textureCache.set(key, tex);
  return tex;
}

// 14. Architectural Translucent Skywalk Tempered Glass Panel (256x256 + alphaMap + bumpMap + roughnessMap)
export function getGlassDeckTexture(repeatX = 5, repeatY = 2) {
  const key = `glass_256_${repeatX}_${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 256;
  const cCanvas = createCanvas(S);
  const aCanvas = createCanvas(S);
  const bCanvas = createCanvas(S);
  const rCanvas = createCanvas(S);
  if (!cCanvas || !aCanvas || !bCanvas || !rCanvas) {
    const empty = { map: null, alphaMap: null, bumpMap: null, roughnessMap: null };
    textureCache.set(key, empty);
    return empty;
  }

  const cBuf = new PixelBuffer(cCanvas.getContext('2d'), S);
  const aBuf = new PixelBuffer(aCanvas.getContext('2d'), S);
  const bBuf = new PixelBuffer(bCanvas.getContext('2d'), S);
  const rBuf = new PixelBuffer(rCanvas.getContext('2d'), S);
  const rand = makePRNG(1409);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dxEdge = Math.min(x, S - 1 - x);
      const dyEdge = Math.min(y, S - 1 - y);
      const edgeDist = Math.min(dxEdge, dyEdge);

      // 10px brushed anodized gunmetal/titanium structural mullion border
      if (edgeDist < 10) {
        const brush = (rand() - 0.5) * 10;
        if (edgeDist < 2) {
          // Outer panel seam shadow
          cBuf.set(x, y, 36 + brush, 43 + brush, 54 + brush, 255);
          bBuf.setGray(x, y, 168);
          rBuf.setGray(x, y, 148);
        } else if (edgeDist < 4) {
          // Crisp metallic bevel highlight
          cBuf.set(x, y, 154 + brush, 170 + brush, 190 + brush, 255);
          bBuf.setGray(x, y, 244);
          rBuf.setGray(x, y, 58);
        } else if (edgeDist < 8) {
          // Brushed gunmetal/titanium mullion body
          cBuf.set(x, y, 72 + brush, 84 + brush, 102 + brush, 255);
          bBuf.setGray(x, y, 218);
          rBuf.setGray(x, y, 92);
        } else {
          // Inner recessed EPDM gasket shadow
          cBuf.set(x, y, 24 + brush * 0.4, 30 + brush * 0.4, 40 + brush * 0.4, 255);
          bBuf.setGray(x, y, 138);
          rBuf.setGray(x, y, 185);
        }
        aBuf.setGray(x, y, 255);
        continue;
      }

      // 4 corner spider-clamp steel bolt brackets + recessed bolt heads
      const ix = dxEdge - 10;
      const iy = dyEdge - 10;
      if (ix < 24 && iy < 24 && (ix + iy) < 34) {
        const isClampEdge = ix === 23 || iy === 23 || (ix + iy) === 33;
        const boltDist = Math.hypot(ix - 10.5, iy - 10.5);
        const brush = (rand() - 0.5) * 8;
        if (boltDist < 4.2) {
          // Stainless bolt head with subtle center bevel
          const boltShade = boltDist < 2.1 ? 212 : 176;
          cBuf.set(x, y, boltShade, boltShade + 8, boltShade + 16, 255);
          bBuf.setGray(x, y, 252);
          rBuf.setGray(x, y, 42);
        } else if (boltDist < 6.0) {
          // Dark countersunk washer ring
          cBuf.set(x, y, 38, 46, 56, 255);
          bBuf.setGray(x, y, 174);
          rBuf.setGray(x, y, 132);
        } else if (isClampEdge) {
          // Chamfered steel bracket edge highlight
          cBuf.set(x, y, 166, 182, 200, 255);
          bBuf.setGray(x, y, 242);
          rBuf.setGray(x, y, 60);
        } else {
          // Brushed titanium spider-clamp gusset
          cBuf.set(x, y, 104 + brush, 118 + brush, 136 + brush, 255);
          bBuf.setGray(x, y, 228);
          rBuf.setGray(x, y, 76);
        }
        aBuf.setGray(x, y, 255);
        continue;
      }

      // Tempered glass center pane: cool edge-bevel sheen + anti-slip frosted micro-dots near border
      const isBevelEdge = edgeDist < 15;
      const inDotBand = edgeDist >= 14 && edgeDist < 40;
      const isFritDot = inDotBand && ((x % 10 === 4 || x % 10 === 5) && (y % 10 === 4 || y % 10 === 5));

      if (isFritDot) {
        cBuf.set(x, y, 214, 238, 250, 255);
        bBuf.setGray(x, y, 140);
        rBuf.setGray(x, y, 112);
        aBuf.setGray(x, y, 134);
      } else if (isBevelEdge) {
        const edgeFade = 1 - (edgeDist - 10) / 5;
        cBuf.set(
          x,
          y,
          164 + edgeFade * 34,
          216 + edgeFade * 26,
          240 + edgeFade * 14,
          255
        );
        bBuf.setGray(x, y, 132);
        rBuf.setGray(x, y, 24);
        aBuf.setGray(x, y, Math.round(78 + edgeFade * 36));
      } else {
        cBuf.set(x, y, 164, 218, 242, 255);
        bBuf.setGray(x, y, 128);
        rBuf.setGray(x, y, 18);
        aBuf.setGray(x, y, 78);
      }
    }
  }

  cBuf.commit();
  aBuf.commit();
  bBuf.commit();
  rBuf.commit();

  const filterOpts = {
    repeatX,
    repeatY,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
  };
  const set = {
    map: wrapTexture(cCanvas, { ...filterOpts, isSRGB: true }),
    alphaMap: wrapTexture(aCanvas, { ...filterOpts, isSRGB: false }),
    bumpMap: wrapTexture(bCanvas, { ...filterOpts, isSRGB: false }),
    roughnessMap: wrapTexture(rCanvas, { ...filterOpts, isSRGB: false }),
  };
  textureCache.set(key, set);
  return set;
}

// 15. Illuminated Green Highway Overhead Gantry Sign Texture (256x128)
export function getHighwayGantrySignTexture(routeLine = 'I-635 WEST  US-75', exitLine = 'EXIT 1/2 MI') {
  const key = `gantry_${routeLine}_${exitLine}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const W = 256;
  const H = 128;
  const cCanvas = createCanvas(W, H);
  const eCanvas = createCanvas(W, H);
  if (!cCanvas || !eCanvas) {
    const empty = { map: null, emissiveMap: null };
    textureCache.set(key, empty);
    return empty;
  }

  const paintSign = (ctx, isEmissive) => {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = isEmissive ? '#083a24' : '#0b5c38';
    ctx.fillRect(0, 0, W, H);

    // Subtle brushed aluminum panel seams
    ctx.fillStyle = isEmissive ? '#062c1b' : '#09492c';
    ctx.fillRect(0, 62, W, 3);

    // Crisp white retro-reflective highway border
    ctx.strokeStyle = isEmissive ? '#d8fff0' : '#f4f7f5';
    ctx.lineWidth = 5;
    ctx.strokeRect(7, 7, W - 14, H - 14);

    // Interstate shield badge on left
    ctx.fillStyle = isEmissive ? '#1d4ed8' : '#1e40af';
    ctx.fillRect(20, 22, 42, 34);
    ctx.fillStyle = isEmissive ? '#dc2626' : '#b91c1c';
    ctx.fillRect(20, 22, 42, 10);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 22, 42, 34);

    // Crisp bold sign text
    ctx.fillStyle = isEmissive ? '#e2fff2' : '#f8fafc';
    ctx.font = 'bold 20px monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(routeLine, 74, 40, W - 94);

    ctx.fillStyle = isEmissive ? '#fde047' : '#facc15';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(exitLine, 26, 92, W - 96);

    // Rightward downward exit arrow
    ctx.fillStyle = isEmissive ? '#e2fff2' : '#f8fafc';
    ctx.fillRect(W - 56, 78, 22, 8);
    ctx.beginPath();
    ctx.moveTo(W - 36, 70);
    ctx.lineTo(W - 18, 82);
    ctx.lineTo(W - 36, 94);
    ctx.closePath();
    ctx.fill();
  };

  paintSign(cCanvas.getContext('2d'), false);
  paintSign(eCanvas.getContext('2d'), true);

  const set = {
    map: wrapTexture(cCanvas, {
      isSRGB: true,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
    }),
    emissiveMap: wrapTexture(eCanvas, {
      isSRGB: true,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
    }),
  };
  textureCache.set(key, set);
  return set;
}

// 16. Architectural Skyscraper Curtain-Wall Facade Texture (256x256: map + bumpMap + emissiveMap)
export function getCityFacadeTexture(themeKey = 'classic') {
  const key = `city_facade_256_${themeKey}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 256;
  const cCanvas = createCanvas(S);
  const bCanvas = createCanvas(S);
  const eCanvas = createCanvas(S);
  if (!cCanvas || !bCanvas || !eCanvas) {
    const empty = { map: null, bumpMap: null, emissiveMap: null };
    textureCache.set(key, empty);
    return empty;
  }

  const cBuf = new PixelBuffer(cCanvas.getContext('2d'), S);
  const bBuf = new PixelBuffer(bCanvas.getContext('2d'), S);
  const eBuf = new PixelBuffer(eCanvas.getContext('2d'), S);
  const seedMap = { neon: 2601, golden: 2602, cool: 2603, classic: 2604 };
  const rand = makePRNG(seedMap[themeKey] || 2604);

  const isNeon = themeKey === 'neon';
  const spandrelBase = isNeon ? [30, 36, 56] : [54, 62, 78];
  const pilasterBase = isNeon ? [44, 52, 78] : [76, 86, 104];
  const mullionBase = isNeon ? [24, 30, 44] : [38, 46, 58];

  // 8 stories vertically (32px each), 8 window bays horizontally (32px each)
  const floors = 8;
  const bays = 8;
  const cellW = S / bays;   // 32
  const cellH = S / floors; // 32

  // Precompute per-office window lighting state & interior blind pattern
  const litPalettes = isNeon
    ? [
        [255, 224, 152],
        [152, 232, 255],
        [255, 168, 224],
        [236, 246, 255],
      ]
    : [
        [255, 218, 146],
        [252, 236, 188],
        [182, 226, 252],
        [244, 214, 168],
      ];

  const cells = [];
  for (let fy = 0; fy < floors; fy++) {
    for (let bx = 0; bx < bays; bx++) {
      const r = rand();
      const lit = r < (isNeon ? 0.56 : 0.46);
      const pal = litPalettes[Math.floor(rand() * litPalettes.length)];
      const brightness = lit ? 0.58 + rand() * 0.42 : 0.0;
      const hasBlinds = rand() < 0.65;
      const blindDrop = 0.25 + rand() * 0.55;
      const silhouetteX = rand() < 0.38 ? 0.25 + rand() * 0.5 : -1;
      cells.push({ lit, pal, brightness, hasBlinds, blindDrop, silhouetteX });
    }
  }

  for (let y = 0; y < S; y++) {
    const fy = Math.floor(y / cellH);
    const ly = y % cellH;
    const isSpandrel = ly < 7 || ly >= cellH - 2;
    for (let x = 0; x < S; x++) {
      const bx = Math.floor(x / cellW);
      const lx = x % cellW;
      const isPilaster = lx < 4 || lx >= cellW - 2;
      const isSubMullion = lx === 15 || lx === 16;
      const noise = (rand() - 0.5) * 10;

      if (isPilaster) {
        cBuf.set(x, y, pilasterBase[0] + noise, pilasterBase[1] + noise, pilasterBase[2] + noise);
        bBuf.setGray(x, y, 226);
        eBuf.set(x, y, 0, 0, 0);
      } else if (isSpandrel) {
        const seam = ly === 0 || ly === 6 ? -10 : 0;
        cBuf.set(x, y, spandrelBase[0] + noise + seam, spandrelBase[1] + noise + seam, spandrelBase[2] + noise + seam);
        bBuf.setGray(x, y, ly === 0 ? 150 : 196);
        eBuf.set(x, y, 0, 0, 0);
      } else if (isSubMullion) {
        cBuf.set(x, y, mullionBase[0], mullionBase[1], mullionBase[2]);
        bBuf.setGray(x, y, 174);
        eBuf.set(x, y, 0, 0, 0);
      } else {
        const cell = cells[fy * bays + bx];
        const u = (lx - 4) / (cellW - 6);
        const v = (ly - 7) / (cellH - 9);
        if (cell.lit) {
          let shade = cell.brightness;
          // Horizontal Venetian blinds near upper portion of lit office window
          if (cell.hasBlinds && v < cell.blindDrop && (ly % 3 === 0)) {
            shade *= 0.52;
          }
          // Subtle interior desk / monitor / person silhouette near bottom
          if (cell.silhouetteX >= 0 && v > 0.58 && Math.abs(u - cell.silhouetteX) < 0.14) {
            shade *= 0.35;
          }
          const rCol = cell.pal[0] * shade;
          const gCol = cell.pal[1] * shade;
          const bCol = cell.pal[2] * shade;
          cBuf.set(x, y, 28 + rCol * 0.85, 34 + gCol * 0.85, 48 + bCol * 0.85);
          bBuf.setGray(x, y, 92);
          eBuf.set(x, y, rCol * 0.88, gCol * 0.88, bCol * 0.88);
        } else {
          // Dark architectural sky-reflecting tinted curtain glass
          const skyGrad = (1 - v) * 18 + (u * 8);
          cBuf.set(x, y, 16 + skyGrad * 0.6 + noise * 0.3, 24 + skyGrad * 0.8 + noise * 0.3, 38 + skyGrad + noise * 0.3);
          bBuf.setGray(x, y, 96);
          eBuf.set(x, y, 0, 0, 0);
        }
      }
    }
  }

  cBuf.commit();
  bBuf.commit();
  eBuf.commit();

  const opts = {
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
  };
  const set = {
    map: wrapTexture(cCanvas, { ...opts, isSRGB: true }),
    bumpMap: wrapTexture(bCanvas, { ...opts, isSRGB: false }),
    emissiveMap: wrapTexture(eCanvas, { ...opts, isSRGB: true }),
  };
  textureCache.set(key, set);
  return set;
}

// 17. Soft Radial-Faded Headlight Cone Texture (64x64)
export function getHeadlightConeTexture() {
  const key = 'headlight_cone_64';
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 64;
  const cCanvas = createCanvas(S);
  if (!cCanvas) {
    textureCache.set(key, null);
    return null;
  }
  const ctx = cCanvas.getContext('2d');
  const buf = new PixelBuffer(ctx, S);
  for (let y = 0; y < S; y++) {
    const ny = (y / (S - 1)) * 2 - 1; // -1..1 across width
    for (let x = 0; x < S; x++) {
      const nx = x / (S - 1); // 0 at bumper -> 1 at far end
      const spread = 0.28 + nx * 0.72;
      const lat = Math.max(0, 1 - Math.abs(ny) / spread);
      const forward = Math.pow(1 - nx, 1.55);
      const alpha = Math.round(lat * lat * forward * 220);
      buf.set(x, y, 255, 244, 204, alpha);
    }
  }
  buf.commit();

  const tex = wrapTexture(cCanvas, {
    isSRGB: true,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearFilter,
    generateMipmaps: false,
  });
  textureCache.set(key, tex);
  return tex;
}

export function disposeAllHD2DTextures() {
  for (const entry of textureCache.values()) {
    if (!entry) continue;
    if (entry.isTexture) {
      entry.dispose();
    } else {
      entry.map?.dispose?.();
      entry.alphaMap?.dispose?.();
      entry.bumpMap?.dispose?.();
      entry.roughnessMap?.dispose?.();
      entry.normalMap?.dispose?.();
      entry.emissiveMap?.dispose?.();
    }
  }
  textureCache.clear();
}
