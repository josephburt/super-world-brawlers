// Dynamic Fighting Game Camera
// Damped midpoint follow, distance zoom, heavy/super punch-in, freeze-frame
// zoom, and directed decaying shake (no per-frame random jitter).

import { GAME_W, GAME_H, STAGE_W, GROUND_Y, FIGHTER_STATES } from './constants.js';

const FOLLOW_STIFF = 0.046;
const FOLLOW_DAMP = 0.84;
const ZOOM_STIFF = 0.038;
const ZOOM_DAMP = 0.86;

const FREEZE_STIFF = 0.16;
const FREEZE_DAMP = 0.72;
const FREEZE_ZOOM_STIFF = 0.14;
const FREEZE_ZOOM_DAMP = 0.74;

const ZOOM_CLOSE = 1.18;
const ZOOM_FAR = 0.86;
const DIST_CLOSE = 170;
const DIST_FAR = 540;

const SUPER_ZOOM = 1.34;
const HEAVY_PUNCH_IN = 0.12;
const SUPER_PUNCH_IN = 0.18;
const LIGHT_FREEZE_ZOOM = 0.035;
const HEAVY_FREEZE_ZOOM = 0.08;

const LOOKAHEAD = 7.5;
const SHAKE_FREQ = 1.15;

function smoothstep(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function hypot2(x, y) {
  const len = Math.hypot(x, y);
  if (len < 1e-6) return { x: 1, y: 0.22 };
  return { x: x / len, y: y / len };
}

export class Camera {
  constructor() {
    this.x = STAGE_W / 2;
    this.y = GROUND_Y - 100;
    this.zoom = 1.05;
    this.targetX = this.x;
    this.targetY = this.y;
    this.targetZoom = 1.05;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;

    this.shakeTime = 0;
    this.shakeMag = 0;
    this.shakeDuration = 0;
    this.shakeDirX = 1;
    this.shakeDirY = 0.22;
    this.shakeX = 0;
    this.shakeY = 0;

    this.hitStop = 0;
    this.superFreeze = 0;
    this.superOwner = null;
    this.flashAlpha = 0;
    this.flashColor = '#ffffff';
    this.slowMoFrames = 0;
    this.slowMoTick = 0;

    this.punchIn = 0;
    this.freezeZoom = 0;
  }

  reset() {
    this.x = STAGE_W / 2;
    this.y = GROUND_Y - 102;
    this.zoom = 1.06;
    this.targetX = this.x;
    this.targetY = this.y;
    this.targetZoom = 1.06;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.shakeDuration = 0;
    this.shakeDirX = 1;
    this.shakeDirY = 0.22;
    this.shakeX = 0;
    this.shakeY = 0;
    this.hitStop = 0;
    this.superFreeze = 0;
    this.superOwner = null;
    this.flashAlpha = 0;
    this.slowMoFrames = 0;
    this.slowMoTick = 0;
    this.punchIn = 0;
    this.freezeZoom = 0;
  }

  shake(mag, frames = 10, dirX = null, dirY = null) {
    if (dirX != null || dirY != null) {
      const n = hypot2(dirX || 0, dirY || 0);
      this.shakeDirX = n.x;
      this.shakeDirY = n.y;
    }
    if (mag >= this.shakeMag) {
      this.shakeMag = mag;
      this.shakeDuration = Math.max(frames, 1);
      this.shakeTime = Math.max(this.shakeTime, frames);
    } else {
      this.shakeTime = Math.max(this.shakeTime, frames);
    }
  }

  flash(color = '#ffffff', alpha = 0.7) {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  triggerHitStop(frames) {
    this.hitStop = Math.max(this.hitStop, frames);
    if (frames >= 10) {
      this.punchIn = Math.max(this.punchIn, SUPER_PUNCH_IN);
      this.freezeZoom = Math.max(this.freezeZoom, HEAVY_FREEZE_ZOOM);
    } else if (frames >= 7) {
      this.punchIn = Math.max(this.punchIn, HEAVY_PUNCH_IN);
      this.freezeZoom = Math.max(this.freezeZoom, HEAVY_FREEZE_ZOOM);
    } else if (frames >= 3) {
      this.freezeZoom = Math.max(this.freezeZoom, LIGHT_FREEZE_ZOOM);
    }
  }

  triggerSuperFreeze(frames, fighter) {
    this.superFreeze = frames;
    this.superOwner = fighter;
    this.punchIn = Math.max(this.punchIn, SUPER_PUNCH_IN);
    this.freezeZoom = Math.max(this.freezeZoom, HEAVY_FREEZE_ZOOM);
    this.flash(fighter.palette.accent, 0.55);
    if (fighter) {
      const facing = fighter.facing || 1;
      this.shakeDirX = facing;
      this.shakeDirY = -0.15;
    }
  }

  triggerSlowMo(frames) {
    this.slowMoFrames = Math.max(this.slowMoFrames, frames);
    this.punchIn = Math.max(this.punchIn, HEAVY_PUNCH_IN * 0.65);
  }

  _inferShakeDir(f1, f2, stageTransition) {
    if (stageTransition && stageTransition.active) {
      this.shakeDirX = 0.18;
      this.shakeDirY = 1;
      return;
    }
    const hitStates = [
      FIGHTER_STATES.HITSTUN,
      FIGHTER_STATES.LAUNCHED,
      FIGHTER_STATES.THROWN,
      FIGHTER_STATES.KNOCKDOWN,
    ];
    const hit = hitStates.includes(f1.state) ? f1 : hitStates.includes(f2.state) ? f2 : null;
    if (!hit) return;
    const other = hit === f1 ? f2 : f1;
    const dx = hit.x - other.x;
    const launched = hit.state === FIGHTER_STATES.LAUNCHED || hit.state === FIGHTER_STATES.THROWN;
    const n = hypot2(dx || (other.facing || 1), launched ? -0.45 : 0.22);
    this.shakeDirX = n.x;
    this.shakeDirY = n.y;
  }

  _stepShake() {
    if (this.shakeTime <= 0) {
      this.shakeX = 0;
      this.shakeY = 0;
      this.shakeMag = 0;
      return;
    }
    const total = Math.max(1, this.shakeDuration);
    const elapsed = total - this.shakeTime;
    const env = this.shakeTime / total;
    const along = Math.sin(elapsed * SHAKE_FREQ) * this.shakeMag * env;
    const perp = Math.sin(elapsed * SHAKE_FREQ * 2.15 + 0.7) * this.shakeMag * env * 0.28;
    const dx = this.shakeDirX;
    const dy = this.shakeDirY;
    this.shakeX = along * dx - perp * dy;
    this.shakeY = along * dy + perp * dx;
    this.shakeTime--;
    if (this.shakeTime === 0) this.shakeMag = 0;
  }

  _damp(posKey, velKey, target, stiff, damp) {
    let vel = this[velKey] + (target - this[posKey]) * stiff;
    vel *= damp;
    this[velKey] = vel;
    this[posKey] += vel;
  }

  update(f1, f2, stageTransition = null) {
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - 0.045);
    }

    this._inferShakeDir(f1, f2, stageTransition);
    this._stepShake();

    if (this.hitStop <= 0 && this.superFreeze <= 0) {
      this.punchIn *= 0.88;
      this.freezeZoom *= 0.82;
      if (this.punchIn < 0.002) this.punchIn = 0;
      if (this.freezeZoom < 0.002) this.freezeZoom = 0;
    }

    const midX = (f1.x + f2.x) * 0.5;
    const minY = Math.min(f1.y, f2.y);
    const dist = Math.abs(f1.x - f2.x);
    const midVx = ((f1.vx || 0) + (f2.vx || 0)) * 0.5;

    const freezeActive = this.superFreeze > 0 && this.superOwner;
    const hitStopActive = this.hitStop > 0;

    if (freezeActive) {
      this.targetX = this.superOwner.x;
      this.targetY = this.superOwner.y - 72;
      this.targetZoom = SUPER_ZOOM + this.freezeZoom;
    } else if (stageTransition && stageTransition.active) {
      this.targetX = midX;
      this.targetY = GAME_H / 2;
      this.targetZoom = 1.0;
    } else {
      let focusX = midX + midVx * LOOKAHEAD;
      const f1Hit = f1.state === FIGHTER_STATES.HITSTUN || f1.state === FIGHTER_STATES.LAUNCHED;
      const f2Hit = f2.state === FIGHTER_STATES.HITSTUN || f2.state === FIGHTER_STATES.LAUNCHED;
      if (hitStopActive && f1Hit !== f2Hit) {
        const victim = f1Hit ? f1 : f2;
        focusX = focusX * 0.55 + victim.x * 0.45;
      }
      this.targetX = focusX;
      this.targetY = Math.min(GAME_H / 2, minY - 96);
      const t = smoothstep((dist - DIST_CLOSE) / (DIST_FAR - DIST_CLOSE));
      const distZoom = ZOOM_CLOSE + (ZOOM_FAR - ZOOM_CLOSE) * t;
      const freezeKick = hitStopActive ? this.freezeZoom : this.freezeZoom * 0.4;
      this.targetZoom = distZoom + this.punchIn + freezeKick;
    }

    const posStiff = freezeActive || hitStopActive ? FREEZE_STIFF : FOLLOW_STIFF;
    const posDamp = freezeActive || hitStopActive ? FREEZE_DAMP : FOLLOW_DAMP;
    const zoomStiff = freezeActive ? FREEZE_ZOOM_STIFF : ZOOM_STIFF;
    const zoomDamp = freezeActive ? FREEZE_ZOOM_DAMP : ZOOM_DAMP;

    this._damp('x', 'vx', this.targetX, posStiff, posDamp);
    this._damp('y', 'vy', this.targetY, posStiff, posDamp);
    this._damp('zoom', 'vz', this.targetZoom, zoomStiff, zoomDamp);

    this.zoom = Math.max(0.84, Math.min(1.42, this.zoom));

    const halfViewW = (GAME_W / 2) / this.zoom;
    const minX = halfViewW;
    const maxX = STAGE_W - halfViewW;
    if (minX < maxX) {
      if (this.x < minX) {
        this.x = minX;
        this.vx *= 0.25;
      } else if (this.x > maxX) {
        this.x = maxX;
        this.vx *= 0.25;
      }
    } else {
      this.x = STAGE_W / 2;
      this.vx = 0;
    }

    const halfViewH = (GAME_H / 2) / this.zoom;
    const minYCam = halfViewH;
    const maxYCam = GAME_H - halfViewH;
    if (this.y < minYCam) {
      this.y = minYCam;
      this.vy *= 0.25;
    } else if (this.y > maxYCam) {
      this.y = maxYCam;
      this.vy *= 0.25;
    }
  }

  applyTransform(ctx) {
    const sx = this.shakeX;
    const sy = this.shakeY;

    ctx.translate(GAME_W / 2 + sx, GAME_H / 2 + sy);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-Math.round(this.x), -Math.round(this.y));
  }
}
