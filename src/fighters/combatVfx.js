// Silky additive combat VFX, fighter draw call, and projectiles.
// Split from spriteRenderer.js so pixel raster stays separate from VFX.

import { FIGHTER_STATES } from '../engine/constants.js';
import { buildEnergyPalette } from './pixelColor.js';
import {
  computePose,
  renderFighterPixelCanvas,
  OUT_W,
  OUT_H,
  FOOT_X,
  FOOT_Y,
} from './spriteRenderer.js';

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
