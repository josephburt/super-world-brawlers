// Progressive 6-tier escalating fighting game AI (Lv 1 ROOKIE -> Lv 6 WORLD BOSS).

import { MAX_SUPER, FIGHTER_STATES } from './constants.js';

function _processAI(ai, player) {
    if (ai.isBusy) return;
    ai.facing = player.x >= ai.x ? 1 : -1;

    const lvl = Math.max(1, Math.min(6, this.aiLevel || 2));
    const dist = Math.abs(ai.x - player.x);
    const aggro = [0, 0.028, 0.052, 0.082, 0.115, 0.155, 0.21][lvl];
    const blockChance = [0, 0.18, 0.38, 0.58, 0.72, 0.84, 0.92][lvl];
    const antiAirChance = [0, 0.4, 0.9, 1.3, 1.7, 2.2, 2.8][lvl];

    const incomingProj = this.projectiles.find((p) => p.ownerIdx !== ai.playerIdx && Math.abs(p.x - ai.x) < 145);
    if (incomingProj && ai.onGround) {
      if (lvl >= 4 && ai.def.moves.dp.reflect && Math.random() < 0.25) {
        this._startSpecial(ai, player, ai.def.moves.dp, false);
        return;
      }
      if (Math.random() < 0.06 * lvl) {
        ai.state = FIGHTER_STATES.JUMP;
        ai.vy = ai.def.physics.jumpVel;
        ai.vx = ai.def.physics.walkSpeed * ai.facing;
        return;
      }
      if (Math.random() < blockChance) {
        ai.state = FIGHTER_STATES.WALK_B;
        ai.vx = -ai.def.physics.walkSpeed * 0.6 * ai.facing;
        return;
      }
    }

    if ((player.state === FIGHTER_STATES.ATTACK || player.state === FIGHTER_STATES.SPECIAL) && dist < 105 && ai.onGround) {
      if (Math.random() < blockChance) {
        ai.state = FIGHTER_STATES.WALK_B;
        ai.vx = -ai.def.physics.walkSpeed * 0.5 * ai.facing;
        return;
      }
    }

    if (ai.superMeter >= MAX_SUPER && dist < 310 && ai.onGround && Math.random() < aggro * 0.75) {
      this._startSpecial(ai, player, ai.def.moves.super, true);
      return;
    }

    if (!player.onGround && dist < 105 && ai.onGround && Math.random() < aggro * antiAirChance) {
      this._startSpecial(ai, player, ai.def.moves.dp, false);
      return;
    }

    if (dist < 82 && ai.onGround && Math.random() < aggro * 1.65) {
      const r = Math.random();
      if (r < 0.16 && dist < 60 && lvl >= 2) { this._executeThrow(ai, player); return; }
      if (r < 0.34) { this._startNormal(ai, ai.normals.LP); return; }
      if (r < 0.52) { this._startNormal(ai, ai.normals.HP); return; }
      if (r < 0.68) { this._startNormal(ai, ai.normals.SWEEP); return; }
      if (r < 0.84 && lvl >= 3) { this._startNormal(ai, ai.normals.DECK_SLAM); return; }
      this._startSpecial(ai, player, ai.def.moves.qcb, false);
      return;
    }

    if (dist >= 115 && ai.onGround && Math.random() < aggro * 0.92) {
      if (Math.random() < 0.55) {
        this._startSpecial(ai, player, ai.def.moves.qcf, false);
      } else {
        this._startSpecial(ai, player, ai.def.moves.qcb, false);
      }
      return;
    }

    ai.aiTimer--;
    if (ai.aiTimer <= 0) {
      ai.aiTimer = Math.max(8, 28 - lvl * 3) + Math.floor(Math.random() * 18);
      if (dist > 145) ai.aiAction = Math.random() < (0.65 + lvl * 0.05) ? 'approach' : 'dash';
      else if (dist < 58) ai.aiAction = Math.random() < 0.5 ? 'retreat' : 'crouch';
      else ai.aiAction = Math.random() < 0.65 ? 'approach' : 'idle';
    }

    if (ai.onGround) {
      if (ai.aiAction === 'dash' && dist > 130) {
        this._startDash(ai, 1);
        ai.aiAction = 'approach';
      } else if (ai.aiAction === 'approach') {
        ai.state = FIGHTER_STATES.WALK_F;
        ai.vx = ai.def.physics.walkSpeed * ai.facing;
      } else if (ai.aiAction === 'retreat') {
        ai.state = FIGHTER_STATES.WALK_B;
        ai.vx = -ai.def.physics.walkSpeed * 0.8 * ai.facing;
      } else if (ai.aiAction === 'crouch') {
        ai.state = FIGHTER_STATES.CROUCH;
        ai.vx = 0;
      } else {
        ai.state = FIGHTER_STATES.IDLE;
        ai.vx *= 0.7;
      }
    }
  }

export function attachCombatAi(MatchEngine) {
  MatchEngine.prototype._processAI = _processAI;
}
