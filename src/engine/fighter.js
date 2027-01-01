// Per-fighter combat state, hurtboxes, and hitboxes.

import { GROUND_Y, MAX_HP, MAX_SUPER, FIGHTER_STATES } from './constants.js';
import { NORMALS_BY_CLASS, normalClassFor } from './combatMoves.js';

export class Fighter {
  constructor(def, playerIdx, startX, facing, useAlt = false) {
    this.def = def;
    this.playerIdx = playerIdx;
    this.palette = useAlt ? def.altPalette : def.palette;
    this.x = startX;
    this.y = GROUND_Y;
    this.groundY = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;

    this.maxHp = Math.round(MAX_HP * (def.hpScale || 1.0));
    this.hp = this.maxHp;
    this.displayHp = this.maxHp;
    this.superMeter = 25; // Start with a spark of meter so action pops fast
    this.roundsWon = 0;

    this.state = FIGHTER_STATES.IDLE;
    this.stateTime = 0;
    this.stunTimer = 0;
    this.hitFlash = 0;
    this.invulnTimer = 0;
    this.parryWindow = 0;
    this.parryFlash = 0;
    this.stun = 0;
    this.maxStun = 100;
    this.dizzyTimer = 0;
    this.currentMove = null;
    this.moveHitApplied = false;
    this.moveHit = false;
    this.moveBlocked = false;
    this.bufferedAction = null;
    this.comboCount = 0;
    this.comboResetTimer = 0;
    this.lastHitFrame = -100;
    this.lastHitDir = 0;
    this.koLaunch = false;
    this.normals = NORMALS_BY_CLASS[normalClassFor(def.archetype)];

    // AI internal timers
    this.aiTimer = 0;
    this.aiAction = 'approach';
  }

  resetForRound(startX, facing, keepMeter = true, carryHp = null) {
    this.x = startX;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.hp = carryHp !== null ? Math.min(this.maxHp, carryHp) : this.maxHp;
    this.displayHp = this.hp;
    if (!keepMeter) this.superMeter = 25;
    this.state = FIGHTER_STATES.IDLE;
    this.stateTime = 0;
    this.stunTimer = 0;
    this.hitFlash = 0;
    this.invulnTimer = 0;
    this.parryWindow = 0;
    this.parryFlash = 0;
    this.stun = 0;
    this.maxStun = 100;
    this.dizzyTimer = 0;
    this.currentMove = null;
    this.moveHitApplied = false;
    this.moveHit = false;
    this.moveBlocked = false;
    this.bufferedAction = null;
    this.comboCount = 0;
    this.comboResetTimer = 0;
    this.lastHitDir = 0;
    this.koLaunch = false;
  }

  get onGround() {
    return this.y >= GROUND_Y - 0.5;
  }

  get isBusy() {
    return [
      FIGHTER_STATES.ATTACK, FIGHTER_STATES.SPECIAL, FIGHTER_STATES.SUPER,
      FIGHTER_STATES.THROW, FIGHTER_STATES.THROWN, FIGHTER_STATES.HITSTUN,
      FIGHTER_STATES.LAUNCHED, FIGHTER_STATES.KNOCKDOWN, FIGHTER_STATES.WAKEUP,
      FIGHTER_STATES.TAUNT, FIGHTER_STATES.VICTORY, FIGHTER_STATES.DEFEAT,
      FIGHTER_STATES.FALLING_LAYER, FIGHTER_STATES.DASH_F, FIGHTER_STATES.DASH_B,
    ].includes(this.state);
  }

  get hurtbox() {
    const crouch = this.state === FIGHTER_STATES.CROUCH || this.state === FIGHTER_STATES.BLOCK_LOW;
    const h = crouch ? 74 : 108;
    return {
      x: this.x - 26,
      y: this.y - h,
      w: 52,
      h,
    };
  }

  get activeHitbox() {
    if (!this.currentMove || this.moveHitApplied) return null;
    const attacking = this.state === FIGHTER_STATES.ATTACK
      || this.state === FIGHTER_STATES.SPECIAL
      || this.state === FIGHTER_STATES.SUPER;
    if (!attacking) return null;
    if (this.currentMove.type === 'projectile' || this.currentMove.type === 'superBeam') return null;
    const m = this.currentMove;
    if (this.stateTime < m.startup || this.stateTime >= m.startup + m.active) return null;

    const reach = m.reach || 84;
    const h = m.h || 48;
    const yOff = m.yOff || -78;
    const x = this.facing === 1 ? this.x + 8 : this.x - 8 - reach;
    return { x, y: this.y + yOff, w: reach, h };
  }

  addMeter(amount) {
    this.superMeter = Math.min(MAX_SUPER, this.superMeter + amount);
  }
}
