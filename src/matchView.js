// Match and attract render path: HD-2D diorama, 2D fallback, combat overlays, super cut-in.

import {
  GAME_W, GAME_H, GROUND_Y, VISUAL_MODES,
} from './engine/constants.js';
import {
  drawFighter, drawFighterCombatEffects, drawProjectile, getFighterPortraitCanvas,
  renderFighterPixelCanvas,
} from './fighters/spriteRenderer.js';
import {
  appState, hd2d, canvas, ctx, glowCanvas, glowCtx, webglCanvas,
  camera, particles, audio, syncHd2dStage, perfState,
} from './runtime.js';

export function applyHd2dOverlayTransform(targetCtx) {
  if (hd2d && typeof hd2d.projectToScreen === 'function') {
    const refY = GROUND_Y - 60;
    const p0 = hd2d.projectToScreen(camera.x, refY);
    const px = hd2d.projectToScreen(camera.x + 100, refY);
    const py = hd2d.projectToScreen(camera.x, refY - 100);
    if (
      p0 && px && py &&
      Number.isFinite(p0.x) && Number.isFinite(p0.y) &&
      Number.isFinite(px.x) && Number.isFinite(py.y)
    ) {
      const sx = (px.x - p0.x) / 100;
      const sy = (p0.y - py.y) / 100;
      if (Math.abs(sx) > 0.05 && Math.abs(sy) > 0.05) {
        targetCtx.translate(p0.x, p0.y);
        targetCtx.scale(sx, sy);
        targetCtx.translate(-camera.x, -refY);
        return;
      }
    }
  }
  camera.applyTransform(targetCtx);
}

// === Main 60FPS Render & Game Loop ===
export function glowPassActive() {
  return VISUAL_MODES[appState.visualModeIdx] === 'crt';
}

export function renderFrame() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const visualMode = VISUAL_MODES[appState.visualModeIdx];
  const isHD2D = visualMode === 'hd2d';
  const useWebGL = isHD2D && !!(hd2d && hd2d.ready);
  const useGlow = glowPassActive();
  const gctx = useGlow ? glowCtx : null;

  if (webglCanvas) {
    webglCanvas.style.display = useWebGL ? 'block' : 'none';
  }
  glowCanvas.style.display = useGlow ? 'block' : 'none';
  if (useGlow) {
    glowCtx.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
  }

  if (useWebGL) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  } else {
    ctx.imageSmoothingEnabled = false;
  }
  if (gctx) {
    gctx.imageSmoothingEnabled = visualMode !== 'raw';
    if (visualMode !== 'raw') {
      gctx.imageSmoothingQuality = 'high';
    }
  }

  perfState.lastDrawPath = useWebGL ? 'hd2d-webgl' : (isHD2D ? 'hd2d-2d-fallback' : (visualMode === 'crt' ? 'crt-2d' : 'raw-2d'));

  ctx.save();
  if (gctx) gctx.save();
  ctx.scale(2, 2);
  if (gctx) gctx.scale(2, 2);

  if ((appState.screen === 'match' || appState.screen === 'demo') && appState.match) {
    const m = appState.match;
    const [f1, f2] = m.fighters;

    if (useWebGL) {
      syncHd2dStage(m.stage);
      hd2d.render({
        camera,
        fighters: m.fighters,
        projectiles: m.projectiles,
        stageCtrl: m.stage,
        frame: appState.globalFrame,
        superFreeze: camera.superFreeze,
        superOwner: camera.superOwner,
        getFighterCanvas: renderFighterPixelCanvas,
      });

      // Super Freeze concentric SF3 rings centered on the 3D super owner
      if (camera.superFreeze > 0 && camera.superOwner) {
        const so = camera.superOwner;
        const prog = 1 - camera.superFreeze / 34;
        let ringX = so.x;
        let ringY = so.y - 58;
        let ringScale = 1;
        if (typeof hd2d.projectToScreen === 'function') {
          const sp = hd2d.projectToScreen(so.x, so.y - 58);
          const spR = hd2d.projectToScreen(so.x + 50, so.y - 58);
          if (sp && Number.isFinite(sp.x) && Number.isFinite(sp.y)) {
            ringX = sp.x;
            ringY = sp.y;
            if (spR && Number.isFinite(spR.x)) {
              ringScale = Math.max(0.5, Math.min(2.0, Math.hypot(spR.x - sp.x, spR.y - sp.y) / 50));
            }
          }
        }
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let r = 0; r < 4; r++) {
          const rad = (18 + ((prog * 220 + r * 46) % 210)) * ringScale;
          ctx.strokeStyle = r % 2 === 0 ? '#38bdf8' : '#fde047';
          ctx.lineWidth = r === 0 ? 5 : 2.5;
          ctx.globalAlpha = Math.max(0, 1 - rad / (215 * ringScale));
          ctx.beginPath();
          ctx.arc(ringX, ringY, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2D Combat Overlays ONLY: Projectiles & Particles aligned to 3D perspective
      for (const p of m.projectiles) {
        if (typeof hd2d.projectToScreen === 'function') {
          const sp = hd2d.projectToScreen(p.x, p.y);
          const spR = hd2d.projectToScreen(p.x + 50, p.y);
          if (sp && Number.isFinite(sp.x) && Number.isFinite(sp.y)) {
            const sc = spR && Number.isFinite(spR.x)
              ? Math.max(0.5, Math.min(2.0, Math.hypot(spR.x - sp.x, spR.y - sp.y) / 50))
              : camera.zoom;
            ctx.save();
            if (gctx) gctx.save();
            ctx.translate(sp.x, sp.y);
            ctx.scale(sc, sc);
            if (gctx) {
              gctx.translate(sp.x, sp.y);
              gctx.scale(sc, sc);
            }
            drawProjectile(ctx, gctx, { ...p, x: 0, y: 0 }, appState.globalFrame);
            ctx.restore();
            if (gctx) gctx.restore();
            continue;
          }
        }
        ctx.save();
        if (gctx) gctx.save();
        applyHd2dOverlayTransform(ctx);
        if (gctx) applyHd2dOverlayTransform(gctx);
        drawProjectile(ctx, gctx, p, appState.globalFrame);
        ctx.restore();
        if (gctx) gctx.restore();
      }

      ctx.save();
      if (gctx) gctx.save();
      applyHd2dOverlayTransform(ctx);
      if (gctx) applyHd2dOverlayTransform(gctx);
      drawFighterCombatEffects(ctx, gctx, f1, appState.globalFrame);
      drawFighterCombatEffects(ctx, gctx, f2, appState.globalFrame);
      ctx.restore();
      if (gctx) gctx.restore();

      if (camera.superFreeze <= 0) {
        ctx.save();
        if (gctx) gctx.save();
        applyHd2dOverlayTransform(ctx);
        if (gctx) applyHd2dOverlayTransform(gctx);
        particles.render(ctx, gctx);
        ctx.restore();
        if (gctx) gctx.restore();
      }
    } else {
      ctx.save();
      if (gctx) gctx.save();
      camera.applyTransform(ctx);
      if (gctx) camera.applyTransform(gctx);

      m.stage.renderBackground(ctx, gctx, camera.x, appState.globalFrame, isHD2D);

      if (camera.superFreeze > 0) {
        ctx.fillStyle = 'rgba(4, 8, 28, 0.80)';
        ctx.fillRect(-40, -60, 1020, 460);
        // ICONIC STREET FIGHTER III: 3RD STRIKE CONCENTRIC SUPER ART RINGS!
        if (camera.superOwner) {
          const so = camera.superOwner;
          const prog = 1 - camera.superFreeze / 34;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (let r = 0; r < 4; r++) {
            const rad = 18 + ((prog * 220 + r * 46) % 210);
            ctx.strokeStyle = r % 2 === 0 ? '#38bdf8' : '#fde047';
            ctx.lineWidth = r === 0 ? 5 : 2.5;
            ctx.globalAlpha = Math.max(0, 1 - rad / 215);
            ctx.beginPath();
            ctx.arc(so.x, so.y - 58, rad, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      m.stage.renderReflections?.(ctx, m.fighters, appState.globalFrame, isHD2D);

      drawFighter(ctx, gctx, f1, appState.globalFrame);
      drawFighter(ctx, gctx, f2, appState.globalFrame);

      for (const p of m.projectiles) {
        drawProjectile(ctx, gctx, p, appState.globalFrame);
      }

      if (camera.superFreeze <= 0) {
        particles.render(ctx, gctx);
      }

      ctx.restore();
      if (gctx) gctx.restore();

      m.stage.renderForeground?.(ctx, gctx, camera.x, appState.globalFrame, isHD2D);
    }

    // PIXEL-ART SUPER ART CUT-IN SLASH BANNER (Silkscreen & Pixelify Sans, crisp pixel rendering)
    if (camera.superFreeze > 0 && camera.superOwner) {
      const so = camera.superOwner;
      const t = 1 - camera.superFreeze / 34;
      const slide = Math.min(1, t * 4.6);
      const isLeft = so.playerIdx === 0;
      const acc = so.palette?.accent || '#38bdf8';
      const pCanvas = getFighterPortraitCanvas(so.def);

      ctx.save();
      ctx.imageSmoothingEnabled = false;

      const bandY = 100;
      const bandH = 76;
      const tilt = isLeft ? 8 : -8;

      ctx.beginPath();
      ctx.moveTo(0, bandY + tilt);
      ctx.lineTo(GAME_W, bandY - tilt);
      ctx.lineTo(GAME_W, bandY + bandH - tilt);
      ctx.lineTo(0, bandY + bandH + tilt);
      ctx.closePath();
      ctx.save();
      ctx.clip();

      const grad = ctx.createLinearGradient(0, bandY, GAME_W, bandY);
      grad.addColorStop(0, 'rgba(5, 9, 24, 0.98)');
      grad.addColorStop(isLeft ? 0.28 : 0.72, acc + 'd8');
      grad.addColorStop(1, 'rgba(5, 9, 24, 0.98)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, bandY - 12, GAME_W, bandH + 24);

      // Subtle CRT scanline hatch inside the cut-in band
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      for (let sy = bandY - 10; sy < bandY + bandH + 10; sy += 4) {
        ctx.fillRect(0, sy, GAME_W, 2);
      }

      // Stepped pixel speedbars streaming across the cut-in
      for (let i = 0; i < 10; i++) {
        const dir = isLeft ? 1 : -1;
        const speed = 26 + (i % 3) * 10;
        const rawX = ((appState.globalFrame * speed * dir + i * 113) % (GAME_W + 180) + (GAME_W + 180)) % (GAME_W + 180) - 90;
        const lx = Math.round(rawX / 2) * 2;
        const ly = bandY + 6 + (i % 6) * 11;
        const lw = 38 + (i % 4) * 18;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 224, 71, 0.34)' : 'rgba(255, 255, 255, 0.24)';
        ctx.fillRect(lx, ly, lw, 2);
      }

      // Crisp zoomed 16-bit Pixel Fighter Portrait with pixel backing plate
      const px = Math.round(isLeft ? -84 + slide * 124 : GAME_W + 84 - slide * 208);
      const py = bandY - 4;
      ctx.fillStyle = 'rgba(4, 7, 18, 0.72)';
      ctx.fillRect(px - 4, py - 2, 92, 86);
      ctx.fillStyle = acc;
      ctx.fillRect(isLeft ? px + 88 : px - 6, py - 2, 2, 86);

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (!isLeft) {
        ctx.translate(px + 84, py);
        ctx.scale(-1, 1);
        ctx.drawImage(pCanvas, 0, 0, 84, 84);
      } else {
        ctx.drawImage(pCanvas, px, py, 84, 84);
      }
      ctx.restore();
      ctx.restore(); // end clip

      // Double-rail pixel-sharp slash borders (accent inner + bright white outer)
      ctx.strokeStyle = acc;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, bandY + tilt); ctx.lineTo(GAME_W, bandY - tilt);
      ctx.moveTo(0, bandY + bandH + tilt); ctx.lineTo(GAME_W, bandY + bandH - tilt);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, bandY + tilt); ctx.lineTo(GAME_W, bandY - tilt);
      ctx.moveTo(0, bandY + bandH + tilt); ctx.lineTo(GAME_W, bandY + bandH - tilt);
      ctx.stroke();

      // Pixel-Art SUPER ART Typography (Silkscreen + Pixelify Sans — no Impact/Arial)
      const tx = Math.round(isLeft ? 138 : GAME_W - 138);
      const moveTitle = (so.currentMove?.name || 'OVERCLOCK!').toUpperCase();
      const taunt = so.def.tauntText ? `"${so.def.tauntText}"` : '';

      ctx.textAlign = isLeft ? 'left' : 'right';
      ctx.textBaseline = 'alphabetic';

      ctx.font = '700 10px "Silkscreen", monospace';
      ctx.fillStyle = '#060a18';
      ctx.fillText('★ SUPER ART ★', tx + 2, bandY + 23);
      ctx.fillStyle = '#5eead4';
      ctx.fillText('★ SUPER ART ★', tx, bandY + 21);

      ctx.font = '700 22px "Pixelify Sans", "Silkscreen", monospace';
      ctx.lineJoin = 'miter';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#060a18';
      ctx.strokeText(moveTitle, tx, bandY + 46);
      ctx.fillStyle = '#060a18';
      ctx.fillText(moveTitle, tx + 2, bandY + 48);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(moveTitle, tx, bandY + 46);

      if (taunt) {
        ctx.font = '400 9px "Silkscreen", monospace';
        ctx.fillStyle = '#060a18';
        ctx.fillText(taunt, tx + 1, bandY + 64);
        ctx.fillStyle = '#fde047';
        ctx.fillText(taunt, tx, bandY + 63);
      }

      ctx.restore();
    }

    // Fallback 2D HD-2D atmosphere pass only when WebGL HD-2D is inactive
    if (isHD2D && !useWebGL) {
      if (gctx) gctx.save();
      for (let r = 0; r < 3; r++) {
        const rx = 110 + r * 210 + Math.sin(appState.globalFrame * 0.008 + r) * 35;
        if (gctx) {
          const grad = gctx.createLinearGradient(rx, 0, rx - 95, GAME_H);
          grad.addColorStop(0, 'rgba(255, 224, 145, 0.24)');
          grad.addColorStop(0.65, 'rgba(255, 200, 110, 0.08)');
          grad.addColorStop(1, 'rgba(255, 200, 110, 0)');
          gctx.fillStyle = grad;
          gctx.beginPath();
          gctx.moveTo(rx - 28, 0);
          gctx.lineTo(rx + 46, 0);
          gctx.lineTo(rx - 52, GAME_H);
          gctx.lineTo(rx - 130, GAME_H);
          gctx.closePath();
          gctx.fill();
        }
      }
      for (const m of appState.hd2dMotes) {
        m.x = (m.x + m.vx + GAME_W) % GAME_W;
        m.y = (m.y + m.vy + GAME_H) % GAME_H;
        const alpha = 0.28 + 0.24 * Math.sin(appState.globalFrame * 0.05 + m.phase);
        ctx.fillStyle = `rgba(255, 244, 200, ${alpha})`;
        ctx.fillRect(Math.round(m.x), Math.round(m.y), Math.ceil(m.size), Math.ceil(m.size));
        if (gctx) {
          gctx.fillStyle = `rgba(255, 220, 130, ${alpha * 0.9})`;
          gctx.beginPath();
          gctx.arc(m.x, m.y, m.size * 2.2, 0, Math.PI * 2);
          gctx.fill();
        }
      }
      if (gctx) gctx.restore();
    }

    if (camera.flashAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = camera.flashAlpha;
      ctx.fillStyle = camera.flashColor;
      ctx.fillRect(0, 0, GAME_W, GAME_H);
      ctx.restore();
    }
  } else {
    const panX = 430 + Math.sin(appState.globalFrame * 0.007) * 95;
    if (useWebGL) {
      syncHd2dStage(appState.bgStagePreview);
      hd2d.render({
        camera: { x: panX, y: GROUND_Y - 102, zoom: 1.0, shakeTime: 0, shakeMag: 0 },
        fighters: [],
        projectiles: [],
        stageCtrl: appState.bgStagePreview,
        frame: appState.globalFrame,
        superFreeze: 0,
        superOwner: null,
        getFighterCanvas: renderFighterPixelCanvas,
      });
    } else {
      ctx.save();
      if (gctx) gctx.save();
      ctx.translate(GAME_W / 2 - panX, 0);
      if (gctx) gctx.translate(GAME_W / 2 - panX, 0);
      appState.bgStagePreview.renderBackground(ctx, gctx, panX, appState.globalFrame, isHD2D);
      appState.bgStagePreview.renderForeground?.(ctx, gctx, panX, appState.globalFrame, isHD2D);
      ctx.restore();
      if (gctx) gctx.restore();
    }
  }

  ctx.restore();
  if (gctx) gctx.restore();
}
