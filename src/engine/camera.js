// Dynamic Fighting Game Camera (Pan, Zoom, Screen Shake, Hit-Stop, Super-Freeze, Vertical Layer Drop)

import { GAME_W, GAME_H, STAGE_W, GROUND_Y } from './constants.js';

export class Camera {
  constructor() {
    this.x = STAGE_W / 2;
    this.y = GROUND_Y - 100;
    this.zoom = 1.05;
    this.targetX = this.x;
    this.targetY = this.y;
    this.targetZoom = 1.05;

    this.shakeTime = 0;
    this.shakeMag = 0;
    this.hitStop = 0;
    this.superFreeze = 0;
    this.superOwner = null;
    this.flashAlpha = 0;
    this.flashColor = '#ffffff';
    this.slowMoFrames = 0;
    this.slowMoTick = 0;
  }

  reset() {
    this.x = STAGE_W / 2;
    this.y = GROUND_Y - 102;
    this.zoom = 1.06;
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.hitStop = 0;
    this.superFreeze = 0;
    this.superOwner = null;
    this.flashAlpha = 0;
    this.slowMoFrames = 0;
  }

  shake(mag, frames = 10) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTime = Math.max(this.shakeTime, frames);
  }

  flash(color = '#ffffff', alpha = 0.7) {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  triggerHitStop(frames) {
    this.hitStop = Math.max(this.hitStop, frames);
  }

  triggerSuperFreeze(frames, fighter) {
    this.superFreeze = frames;
    this.superOwner = fighter;
    this.flash(fighter.palette.accent, 0.55);
  }

  triggerSlowMo(frames) {
    this.slowMoFrames = Math.max(this.slowMoFrames, frames);
  }

  update(f1, f2, stageTransition = null) {
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - 0.045);
    }
    if (this.shakeTime > 0) {
      this.shakeTime--;
      if (this.shakeTime === 0) this.shakeMag = 0;
    }

    // Track midpoint & distance between fighters
    const midX = (f1.x + f2.x) * 0.5;
    const minY = Math.min(f1.y, f2.y);
    const dist = Math.abs(f1.x - f2.x);

    if (this.superFreeze > 0 && this.superOwner) {
      this.targetX = this.superOwner.x;
      this.targetY = this.superOwner.y - 72;
      this.targetZoom = 1.24;
    } else if (stageTransition && stageTransition.active) {
      this.targetX = midX;
      this.targetY = GAME_H / 2;
      this.targetZoom = 1.0;
    } else {
      this.targetX = midX;
      this.targetY = Math.min(GAME_H / 2, minY - 96);
      const desiredZoom = dist < 240 ? 1.06 : dist > 460 ? 0.96 : 1.06 - ((dist - 240) / 220) * 0.1;
      this.targetZoom = Math.max(0.95, Math.min(1.08, desiredZoom));
    }

    this.x += (this.targetX - this.x) * 0.14;
    this.y += (this.targetY - this.y) * 0.14;
    this.zoom += (this.targetZoom - this.zoom) * 0.1;

    // Clamp camera strictly inside stage artwork bounds!
    const halfViewW = (GAME_W / 2) / this.zoom;
    const minX = halfViewW;
    const maxX = STAGE_W - halfViewW;
    if (minX < maxX) {
      this.x = Math.max(minX, Math.min(maxX, this.x));
    } else {
      this.x = STAGE_W / 2;
    }

    const halfViewH = (GAME_H / 2) / this.zoom;
    this.y = Math.min(GAME_H - halfViewH, Math.max(halfViewH, this.y));
  }

  applyTransform(ctx) {
    const sx = this.shakeTime > 0 ? (Math.random() - 0.5) * 2 * this.shakeMag : 0;
    const sy = this.shakeTime > 0 ? (Math.random() - 0.5) * 2 * this.shakeMag : 0;

    ctx.translate(GAME_W / 2 + sx, GAME_H / 2 + sy);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-Math.round(this.x), -Math.round(this.y));
  }
}
