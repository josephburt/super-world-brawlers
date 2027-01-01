// Core 2D Fighting Game Combat Engine, Hitboxes, Combos, Stage Breakers & AI
// Fighter state lives in fighter.js; hits in combatHits.js; AI in combatAi.js.

import {
  STAGE_W, STAGE_LEFT, STAGE_RIGHT, GROUND_Y, GRAVITY, FRICTION,
  MAX_HP, MAX_SUPER, FIGHTER_STATES, ROUND_TIME,
} from './constants.js';
import { getNumpadDir } from './input.js';
import { Fighter } from './fighter.js';
import { NORMALS_BY_CLASS, normalClassFor, SPECIAL_CANCEL_TAIL } from './combatMoves.js';
import { attachCombatHits } from './combatHits.js';
import { attachCombatAi } from './combatAi.js';

export { Fighter };
export { NORMALS_BY_CLASS, normalClassFor };

export class MatchEngine {
  constructor({ p1Def, p2Def, p1Alt = false, p2Alt = false, stageCtrl, mode = 'versus_cpu', aiLevel = 2, audio, particles, camera }) {
    this.fighters = [
      new Fighter(p1Def, 0, 280, 1, p1Alt),
      new Fighter(p2Def, 1, 580, -1, p2Alt),
    ];
    this.stage = stageCtrl;
    this.mode = mode; // 'arcade' | 'versus_cpu' | 'versus_2p' | 'training'
    this.aiLevel = aiLevel; // 1=Chill, 2=Arcade, 3=Turbo
    this.audio = audio;
    this.particles = particles;
    this.camera = camera;

    this.projectiles = [];
    this.frame = 0;
    this.round = 1;
    this.timer = ROUND_TIME;
    this.timerTick = 0;
    this.phase = mode === 'demo' ? 'fight' : 'intro'; // Attract Mode starts fighting immediately!
    this.phaseTimer = mode === 'demo' ? 0 : 95;
    this.bannerText = mode === 'demo' ? '' : 'ROUND 1';
    this.bannerSub = mode === 'demo' ? '' : this.stage.def.name;
    this.winnerIdx = -1;
    this.firstAttackDone = false;
    this.superArtFinish = false;
    this.showHitboxes = false;
    this.battleFeed = { left: [], right: [] };

    this.camera.reset();
    this.particles.clear();

    // Preload real neural studio voice clips for both fighters & SF3 announcer!
    this.audio.preloadVoice(p1Def.id);
    this.audio.preloadVoice(p2Def.id);
    ['ann_round1', 'ann_round2', 'ann_final', 'ann_fight', 'ann_ko', 'ann_perfect', 'ann_parry', 'ann_break'].forEach((k) => {
      this.audio.preloadVoice(k);
    });
  }

  addFeed(playerIdx, text, color = '#38bdf8') {
    const side = playerIdx === 0 ? this.battleFeed.left : this.battleFeed.right;
    if (text.endsWith(' HITS!') && side.length > 0 && side[0].text.endsWith(' HITS!')) {
      side[0].text = text;
      side[0].color = color;
      side[0].life = 110;
      return;
    }
    side.unshift({ text, color, life: 110 });
    if (side.length > 3) side.length = 3;
  }

  startNextRound() {
    this.round++;
    this.timer = ROUND_TIME;
    this.timerTick = 0;
    this.projectiles.length = 0;
    this.fighters[0].resetForRound(280, 1, true);
    this.fighters[1].resetForRound(580, -1, true);
    this.phase = 'intro';
    this.phaseTimer = 85;
    this.bannerText = `ROUND ${this.round}`;
    this.bannerSub = this.stage.currentLayer.name;
    this.firstAttackDone = false;
    this.superArtFinish = false;
    this.battleFeed = { left: [], right: [] };
    this.audio.sfx('roundBell');
  }

  update(inputManager) {
    this.frame++;
    const [f1, f2] = this.fighters;

    // Tick down SF3 Left/Right Battle Feed entries
    for (const side of [this.battleFeed.left, this.battleFeed.right]) {
      for (let i = side.length - 1; i >= 0; i--) {
        side[i].life--;
        if (side[i].life <= 0) side.splice(i, 1);
      }
    }

    const frozen = this.camera.superFreeze > 0 || this.camera.hitStop > 0;

    // Smooth red damage-bar drain
    for (const f of this.fighters) {
      if (f.displayHp > f.hp) {
        f.displayHp = Math.max(f.hp, f.displayHp - 4.5);
      } else {
        f.displayHp = f.hp;
      }
      if (f.hitFlash > 0) f.hitFlash--;
      if (f.invulnTimer > 0) f.invulnTimer--;
      if (f.parryWindow > 0) f.parryWindow--;
      if (f.parryFlash > 0) f.parryFlash--;
      if (f.dizzyTimer > 0) {
        f.dizzyTimer--;
        f.stun = Math.max(0, Math.round((f.dizzyTimer / 75) * f.maxStun));
      } else if (f.stun > 0 && this.frame - f.lastHitFrame > 65) {
        f.stun = Math.max(0, f.stun - 0.35);
      }
      if (f.comboResetTimer > 0 && !frozen) {
        f.comboResetTimer--;
        if (f.comboResetTimer === 0) f.comboCount = 0;
      }
    }

    // Slow-motion filter (for K.O. & Highway Deck Breaks)
    if (this.camera.slowMoFrames > 0) {
      this.camera.slowMoFrames--;
      this.camera.slowMoTick++;
      if (this.camera.slowMoTick % 2 === 1) {
        this.camera.update(f1, f2, this.stage.transition);
        return;
      }
    }

    // Super-freeze cinematic pause!
    if (this.camera.superFreeze > 0) {
      this.camera.superFreeze--;
      this._bufferDuringFreeze(inputManager);
      this.camera.update(f1, f2, this.stage.transition);
      return;
    }

    // Impact Hit-Stop freeze frames!
    if (this.camera.hitStop > 0) {
      this.camera.hitStop--;
      this._bufferDuringFreeze(inputManager);
      this.camera.update(f1, f2, this.stage.transition);
      this.particles.holdContact();
      return;
    }

    // Update stage parallax, traffic, geyser, and multi-layer deck break fall!
    const wasStageTransition = this.stage.transition.active;
    this.stage.update(this.frame, this.fighters, this.particles, this.audio, this.camera);
    if (!wasStageTransition && this.stage.transition.active) {
      this.audio.sfx('crowdCheer');
    }
    if (this.stage.transition.active) {
      for (const f of this.fighters) {
        f.state = FIGHTER_STATES.FALLING_LAYER;
        f.y = GROUND_Y - Math.sin((this.stage.transition.timer / this.stage.transition.duration) * Math.PI) * 95;
        f.vx = 0;
        f.vy = 0;
      }
      this.camera.update(f1, f2, this.stage.transition);
      this.particles.update();
      return;
    } else {
      for (const f of this.fighters) {
        if (f.state === FIGHTER_STATES.FALLING_LAYER) {
          f.state = FIGHTER_STATES.IDLE;
          f.y = GROUND_Y;
        }
      }
    }

    // Phase Flow
    if (this.phase === 'intro') {
      this.phaseTimer--;
      if (this.phaseTimer === 88) {
        this.audio.speak(`Round ${this.round}!`, { pitch: 0.78, rate: 1.05 });
      }
      if (this.phaseTimer === 30) {
        this.bannerText = 'FIGHT!';
        this.bannerSub = '';
        this.audio.sfx('roundBell');
        this.audio.speak('Fight!', { pitch: 0.72, rate: 1.25, force: true });
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'fight';
        this.bannerText = '';
      }
      this.camera.update(f1, f2);
      this.particles.update();
      return;
    }

    if (this.phase === 'ko' || this.phase === 'round_over') {
      this.phaseTimer--;
      this._stepFighterPhysics(f1, f2);
      this._stepFighterPhysics(f2, f1);
      if (this.phase === 'ko' && this.phaseTimer <= 0) {
        // Award round
        const roundWinner = f1.hp > f2.hp ? 0 : f2.hp > f1.hp ? 1 : -1;
        if (roundWinner >= 0) {
          this.fighters[roundWinner].roundsWon++;
          this.fighters[roundWinner].state = FIGHTER_STATES.VICTORY;
          this.fighters[1 - roundWinner].state = FIGHTER_STATES.DEFEAT;
          this.bannerText = `${this.fighters[roundWinner].def.name} WINS!`;
        } else {
          this.bannerText = 'DOUBLE K.O.!';
        }
        this.audio.sfx('victoryFanfare');
        this.phase = 'round_over';
        this.phaseTimer = 90;
      } else if (this.phase === 'round_over' && this.phaseTimer <= 0) {
        if (f1.roundsWon >= 2 || f2.roundsWon >= 2) {
          this.phase = 'match_over';
          this.winnerIdx = f1.roundsWon >= 2 ? 0 : 1;
        } else {
          this.startNextRound();
        }
      }
      this.camera.update(f1, f2);
      this.particles.update();
      return;
    }

    if (this.phase === 'match_over') {
      this.camera.update(f1, f2);
      this.particles.update();
      return;
    }

    // === ACTIVE FIGHTING PHASE ===
    // Countdown Timer (infinite in Training Mode)
    if (this.mode !== 'training') {
      this.timerTick++;
      if (this.timerTick >= 60) {
        this.timerTick = 0;
        if (this.timer > 0) this.timer--;
        if (this.timer === 0) {
          this._triggerKO('TIME OVER!');
        }
      }
    } else {
      // Training Dojo auto-regen HP & Super meter after 2 seconds of neutral
      for (const f of this.fighters) {
        if (f.state === FIGHTER_STATES.IDLE && f.hp < MAX_HP && this.frame - f.lastHitFrame > 110) {
          f.hp = Math.min(MAX_HP, f.hp + 12);
        }
        if (f.playerIdx === 0 && f.superMeter < MAX_SUPER) {
          f.superMeter = Math.min(MAX_SUPER, f.superMeter + 0.25);
        }
      }
    }

    // Handle Player 1 input (AI in Attract Demo mode, Remote in Online Guest, Local otherwise)
    if (this.mode === 'demo') {
      this._processAI(f1, f2);
    } else if (this.mode === 'online_guest') {
      this._processPlayerInput(f1, f2, inputManager.getChannel(1));
    } else {
      this._processPlayerInput(f1, f2, inputManager.getChannel(0));
    }

    // Handle Player 2 input (Human in 2P Local / Online, Dummy in Training, AI in Arcade/VS CPU/Demo)
    if (this.mode === 'versus_2p' || this.mode === 'online_host') {
      this._processPlayerInput(f2, f1, inputManager.getChannel(1));
    } else if (this.mode === 'online_guest') {
      this._processPlayerInput(f2, f1, inputManager.getChannel(0));
    } else if (this.mode === 'training') {
      // Passive dummy that auto-faces & recovers
      if (!f2.isBusy) {
        f2.facing = f1.x < f2.x ? -1 : 1;
        f2.state = FIGHTER_STATES.IDLE;
      }
    } else {
      this._processAI(f2, f1);
    }

    // Step fighter state machines & physics
    this._stepFighterState(f1, f2);
    this._stepFighterState(f2, f1);
    this._stepFighterPhysics(f1, f2);
    this._stepFighterPhysics(f2, f1);

    // Pushbox separation (fighters can't walk right through each other on the ground)
    this._resolvePushboxes(f1, f2);

    // Update projectiles & check projectile/melee collisions
    this._updateProjectiles(f1, f2);
    // Both contacts are read before either is applied so that trades still land.
    const hit1 = this._findMeleeHit(f1, f2);
    const hit2 = this._findMeleeHit(f2, f1);
    if (hit1) this._applyMeleeHit(f1, f2, hit1);
    if (hit2) this._applyMeleeHit(f2, f1, hit2);

    // Check K.O.
    if (this.mode !== 'training' && (f1.hp <= 0 || f2.hp <= 0)) {
      if (f1.hp <= 0) this.particles.spawnKoBurst?.(f1.x, f1.y - 62, f2.palette.accent, f1.lastHitDir, f1);
      if (f2.hp <= 0) this.particles.spawnKoBurst?.(f2.x, f2.y - 62, f1.palette.accent, f2.lastHitDir, f2);
      this._triggerKO(f1.hp <= 0 && f2.hp <= 0 ? 'DOUBLE K.O.!' : 'K.O.!');
    }

    this.camera.update(f1, f2);
    this.particles.update();
  }

  _triggerKO(text) {
    this.phase = 'ko';
    this.phaseTimer = 78;
    this.bannerText = text;
    this.bannerSub = this.superArtFinish ? '★ SUPER ART FINISH! ★' : '';
    this.audio.sfx('koBoom');
    if (text !== 'TIME OVER!') this.audio.sfx('crowdCheer');
    this.audio.speak(text === 'TIME OVER!' ? 'Time over!' : 'K.O.!', { pitch: 0.7, rate: 1.0, force: true });
    this.camera.shake(12, 18);
    this.camera.flash('#ffffff', 0.75);
    this.camera.triggerSlowMo(36);
  }

  _detectBufferableAction(f, ch, holdingUp, holdingDown, holdingForward) {
    const jp = ch.justPressed;
    const anyPunch = jp.Y || jp.X;
    const anyKick = jp.B || jp.A;

    if (f.superMeter >= MAX_SUPER && ((ch.curr.L && jp.R) || (ch.curr.R && jp.L))) {
      return { kind: 'super', move: f.def.moves.super, ttl: 3 };
    }
    if (f.onGround) {
      if ((anyPunch && ch.hasMotion([6, 2, 3], this.frame)) || (jp.R && holdingUp)) {
        return { kind: 'special', move: f.def.moves.dp, ttl: 3 };
      }
      if ((anyPunch && ch.hasMotion([2, 3, 6], this.frame)) || (jp.R && holdingForward)) {
        return { kind: 'special', move: f.def.moves.qcf, ttl: 3 };
      }
      if ((anyKick && ch.hasMotion([2, 1, 4], this.frame)) || (jp.R && holdingDown)) {
        return { kind: 'special', move: f.def.moves.qcb, ttl: 3 };
      }
      if (jp.L && holdingDown) return { kind: 'normal', move: f.normals.DECK_SLAM, air: false, ttl: 3 };
      if (jp.Y) return { kind: 'normal', move: f.normals.LP, air: false, ttl: 3 };
      if (jp.X) return { kind: 'normal', move: holdingDown ? f.normals.CR_HP : f.normals.HP, air: false, ttl: 3 };
      if (jp.B) return { kind: 'normal', move: holdingDown ? f.normals.CR_LK : f.normals.LK, air: false, ttl: 3 };
      if (jp.A) return { kind: 'normal', move: holdingDown ? f.normals.SWEEP : f.normals.HK, air: false, ttl: 3 };
    } else if (anyPunch || anyKick) {
      return { kind: 'normal', move: f.normals.AIR_K, air: true, ttl: 3 };
    }
    return null;
  }

  // Presses made during hit-stop or super freeze would otherwise be lost before a cancel window.
  _bufferDuringFreeze(inputManager) {
    if (this.phase !== 'fight' || this.mode === 'demo') return;
    const [f1, f2] = this.fighters;
    const seats = [[f1, this.mode === 'online_guest' ? 1 : 0]];
    if (this.mode === 'versus_2p' || this.mode === 'online_host') seats.push([f2, 1]);
    else if (this.mode === 'online_guest') seats.push([f2, 0]);
    for (const [f, idx] of seats) {
      const ch = inputManager.getChannel(idx);
      const dir = getNumpadDir(ch.curr, f.facing);
      const act = this._detectBufferableAction(f, ch, dir >= 7, dir <= 3, dir === 6 || dir === 3 || dir === 9);
      if (act) f.bufferedAction = act;
    }
  }

  _tryExecuteBufferedAction(f, opp) {
    const act = f.bufferedAction;
    if (!act) return false;
    f.bufferedAction = null;
    if (act.kind === 'super') {
      if (f.superMeter >= MAX_SUPER) {
        this._startSpecial(f, opp, act.move, true);
        return true;
      }
      return false;
    }
    if (act.kind === 'special') {
      if (f.onGround) {
        this._startSpecial(f, opp, act.move, false);
        return true;
      }
      return false;
    }
    if (act.kind === 'normal') {
      if (!!act.air === !f.onGround) {
        this._startNormal(f, act.move);
        return true;
      }
      return false;
    }
    return false;
  }

  _bufferOrTickInput(f, ch, holdingUp, holdingDown, holdingForward, allowBuffer = true) {
    if (allowBuffer) {
      const fresh = this._detectBufferableAction(f, ch, holdingUp, holdingDown, holdingForward);
      if (fresh) {
        f.bufferedAction = fresh;
        return;
      }
    }
    if (f.bufferedAction) {
      f.bufferedAction.ttl--;
      if (f.bufferedAction.ttl <= 0) f.bufferedAction = null;
    }
  }

  _processPlayerInput(f, opp, ch) {
    const m = f.currentMove;
    // Special Cancel: a normal that connected can cancel while its pose is still extended.
    const canSpecialCancel =
      f.state === FIGHTER_STATES.ATTACK &&
      m &&
      m.cancel > 0 &&
      f.stateTime >= m.startup &&
      f.stateTime < m.startup + m.active + m.cancel &&
      (f.moveHitApplied || f.moveHit || f.moveBlocked);
    // Super Cancel: projectiles hold their thrust pose through recovery, other specials only briefly.
    const canSuperCancel =
      f.state === FIGHTER_STATES.SPECIAL &&
      m &&
      f.stateTime >= m.startup &&
      f.stateTime < m.startup + m.active + (m.type === 'projectile' ? m.recovery : SPECIAL_CANCEL_TAIL) &&
      f.moveHit;

    // Update facing when idle/walking/crouching
    if (!f.isBusy && f.onGround) {
      f.facing = opp.x >= f.x ? 1 : -1;
    }

    const dir = getNumpadDir(ch.curr, f.facing);
    const holdingBack = dir === 4 || dir === 1;
    const holdingDown = dir === 1 || dir === 2 || dir === 3;
    const holdingUp = dir === 7 || dir === 8 || dir === 9;
    const holdingForward = dir === 6 || dir === 3 || dir === 9;

    // Guard Push (L while blocking!)
    if ((f.state === FIGHTER_STATES.BLOCK_HIGH || f.state === FIGHTER_STATES.BLOCK_LOW) && ch.justPressed.L) {
      opp.vx = f.facing * 9.5;
      this.particles.spawnBlockSparks((f.x + opp.x) / 2, f.y - 40, -f.facing);
      this.particles.addCallout('GUARD PUSH!', f.x, f.y - 78, '#7ce8ff', 0.85, 34);
      this.audio.sfx('block');
      f.bufferedAction = null;
      return;
    }

    // Consume 3-frame buffered input as soon as fighter exits recovery/hitstun/wakeup!
    if (!f.isBusy && f.bufferedAction) {
      if (this._tryExecuteBufferedAction(f, opp)) return;
    }

    const queued = f.bufferedAction;
    if (queued && ((canSpecialCancel && queued.kind !== 'normal') || (canSuperCancel && queued.kind === 'super'))) {
      const meterReady = queued.kind !== 'super' || f.superMeter >= MAX_SUPER;
      if (meterReady && (f.onGround || queued.kind === 'super')) {
        this.addFeed(f.playerIdx, queued.kind === 'super' && canSuperCancel ? 'SUPER CANCEL!' : 'SPECIAL CANCEL!', '#38f8ff');
        this._tryExecuteBufferedAction(f, opp);
        return;
      }
    }

    const bufferableState = [
      FIGHTER_STATES.ATTACK, FIGHTER_STATES.SPECIAL, FIGHTER_STATES.SUPER,
      FIGHTER_STATES.THROW, FIGHTER_STATES.DASH_F, FIGHTER_STATES.DASH_B,
      FIGHTER_STATES.HITSTUN, FIGHTER_STATES.BLOCK_HIGH, FIGHTER_STATES.BLOCK_LOW,
      FIGHTER_STATES.WAKEUP,
    ].includes(f.state);

    if (f.isBusy && !canSpecialCancel && !canSuperCancel) {
      this._bufferOrTickInput(f, ch, holdingUp, holdingDown, holdingForward, bufferableState);
      return;
    }

    const jp = ch.justPressed;
    const anyPunch = jp.Y || jp.X;
    const anyKick = jp.B || jp.A;

    // 1. OVERCLOCK SUPER: L + R together (or while holding one & pressing other) at 100% meter!
    if (f.superMeter >= MAX_SUPER && ((ch.curr.L && jp.R) || (ch.curr.R && jp.L))) {
      if (canSuperCancel) {
        this.addFeed(f.playerIdx, 'SUPER CANCEL!', '#ff3b7b');
        this.particles.addCallout('SUPER CANCEL!', f.x, f.y - 118, '#ff3b7b', 0.92, 42);
      } else if (canSpecialCancel) {
        this.addFeed(f.playerIdx, 'SPECIAL CANCEL!', '#38f8ff');
      }
      f.bufferedAction = null;
      this._startSpecial(f, opp, f.def.moves.super, true);
      return;
    }

    if (canSuperCancel && !canSpecialCancel) {
      this._bufferOrTickInput(f, ch, holdingUp, holdingDown, holdingForward, true);
      return;
    }

    // 2. Motion-Input Specials (Classic SNES Street Fighter II feel!) OR R-Button Easy Special Shortcuts!
    if (f.onGround) {
      // Dragon Punch (→ ↓ ↘ + Punch) OR ↑ + R
      if ((anyPunch && ch.hasMotion([6, 2, 3], this.frame)) || (jp.R && holdingUp)) {
        if (canSpecialCancel) this.addFeed(f.playerIdx, 'SPECIAL CANCEL!', '#38f8ff');
        f.bufferedAction = null;
        this._startSpecial(f, opp, f.def.moves.dp, false);
        return;
      }
      // Quarter-Circle Forward (↓ ↘ → + Punch) OR → + R
      if ((anyPunch && ch.hasMotion([2, 3, 6], this.frame)) || (jp.R && holdingForward)) {
        if (canSpecialCancel) this.addFeed(f.playerIdx, 'SPECIAL CANCEL!', '#38f8ff');
        f.bufferedAction = null;
        this._startSpecial(f, opp, f.def.moves.qcf, false);
        return;
      }
      // Quarter-Circle Back (↓ ↙ ← + Kick) OR ↓ + R
      if ((anyKick && ch.hasMotion([2, 1, 4], this.frame)) || (jp.R && holdingDown)) {
        if (canSpecialCancel) this.addFeed(f.playerIdx, 'SPECIAL CANCEL!', '#38f8ff');
        f.bufferedAction = null;
        this._startSpecial(f, opp, f.def.moves.qcb, false);
        return;
      }
    }

    if (canSpecialCancel) {
      this._bufferOrTickInput(f, ch, holdingUp, holdingDown, holdingForward, true);
      return;
    }

    // 3. L Shoulder Button: Throw (close) OR Down+L = STAGE BREAKER SLAM!
    if (jp.L && f.onGround) {
      if (holdingDown) {
        this._startNormal(f, f.normals.DECK_SLAM);
        return;
      }
      const dist = Math.abs(f.x - opp.x);
      if (dist < 62 && opp.onGround && opp.invulnTimer === 0 && opp.state !== FIGHTER_STATES.KNOCKDOWN) {
        this._executeThrow(f, opp);
        return;
      } else {
        this._startNormal(f, f.normals.DECK_SLAM);
        return;
      }
    }

    // 4. R Shoulder Button (Neutral or Back): Fast Dash / Backdash!
    if (jp.R && f.onGround) {
      this._startDash(f, holdingBack ? -1 : 1);
      return;
    }

    // 5. Select Button: Signature Arcade Taunt (+12% Super Meter!)
    if (jp.SELECT && f.onGround) {
      f.state = FIGHTER_STATES.TAUNT;
      f.stateTime = 0;
      f.vx = 0;
      f.addMeter(12);
      this.audio.sfx('taunt');
      this.audio.playVoice(f.def.id, { force: true });
      return;
    }

    // 6. Standard SNES 4-Face-Button Attacks (Y=LP, X=HP, B=LK, A=HK)
    if (!f.onGround) {
      if (anyPunch || anyKick) {
        this._startNormal(f, f.normals.AIR_K);
        return;
      }
      return;
    }

    if (jp.Y) { this._startNormal(f, f.normals.LP); return; }
    if (jp.X) { this._startNormal(f, holdingDown ? f.normals.CR_HP : f.normals.HP); return; }
    if (jp.B) { this._startNormal(f, holdingDown ? f.normals.CR_LK : f.normals.LK); return; }
    if (jp.A) { this._startNormal(f, holdingDown ? f.normals.SWEEP : f.normals.HK); return; }

    // 7. Street Fighter III PARRY (tap Forward opens 9-frame Parry window!) + Double-Tap Dash
    const tappedForward = (f.facing === 1 && jp.RIGHT) || (f.facing === -1 && jp.LEFT);
    if (tappedForward && !holdingDown) {
      f.parryWindow = 9;
    }
    if (ch.hasDoubleTap(6, this.frame)) { this._startDash(f, 1); return; }
    if (ch.hasDoubleTap(4, this.frame)) { this._startDash(f, -1); return; }

    // 8. Jump / Crouch / Walk / Idle
    if (holdingUp) {
      f.state = FIGHTER_STATES.JUMP;
      f.stateTime = 0;
      f.vy = f.def.physics.jumpVel;
      f.vx = holdingForward ? f.def.physics.walkSpeed * 1.15 * f.facing : holdingBack ? -f.def.physics.walkSpeed * 1.0 * f.facing : 0;
      this.particles.spawnDust(f.x, GROUND_Y, 0, 5);
      return;
    }

    if (holdingDown) {
      f.state = FIGHTER_STATES.CROUCH;
      f.vx *= 0.6;
      return;
    }

    if (holdingForward) {
      f.state = FIGHTER_STATES.WALK_F;
      f.vx = f.def.physics.walkSpeed * f.facing;
    } else if (holdingBack) {
      f.state = FIGHTER_STATES.WALK_B;
      f.vx = -f.def.physics.walkSpeed * 0.85 * f.facing;
    } else {
      f.state = FIGHTER_STATES.IDLE;
      f.vx *= 0.7;
    }
  }

  _startDash(f, relDir) {
    f.state = relDir === 1 ? FIGHTER_STATES.DASH_F : FIGHTER_STATES.DASH_B;
    f.stateTime = 0;
    f.vx = f.def.physics.dashSpeed * relDir * f.facing;
    if (relDir === -1) f.invulnTimer = 8; // Backdash i-frames!
    this.particles.spawnDust(f.x, GROUND_Y, relDir * f.facing, 7);
    this.audio.sfx('lightWhoosh');
  }

  _startNormal(f, move) {
    f.state = FIGHTER_STATES.ATTACK;
    f.stateTime = 0;
    f.currentMove = move;
    f.moveHitApplied = false;
    f.moveHit = false;
    f.moveBlocked = false;
    if (f.onGround) f.vx *= 0.35;
    this.audio.sfx(move.heavy ? 'heavyWhoosh' : 'lightWhoosh');
  }

  _startSpecial(f, opp, move, isSuper) {
    f.state = isSuper ? FIGHTER_STATES.SUPER : FIGHTER_STATES.SPECIAL;
    f.stateTime = 0;
    f.currentMove = move;
    f.moveHitApplied = false;
    f.moveHit = false;
    f.moveBlocked = false;
    f.facing = opp.x >= f.x ? 1 : -1;

    const isFemale = f.def.spriteId === 'aoc' || f.def.spriteId === 'taylor' || f.def.spriteId === 'lina';
    const voicePitch = isFemale ? 1.14 : (f.def.id === 'santa' || f.def.id === 'trump' || f.def.id === 'shaq' ? 0.78 : 0.88);
    const sigPhrase = f.def.id === 'trump'
      ? "I'm going to make America great!"
      : f.def.id === 'santa'
        ? "Ho ho ho! You're on the naughty list!"
        : (f.def.tauntText || move.name);

    if (isSuper) {
      f.superMeter = 0;
      f.invulnTimer = 28;
      this.camera.triggerSuperFreeze(34, f);
      this.particles.spawnSuperAura(f.x, f.y - 36, move.fxColor || f.palette.accent, f);
      this.particles.addCallout(move.name + '!', f.x, f.y - 102, '#ffffff', 1.05, 62, f);
      if (sigPhrase && sigPhrase.toUpperCase() !== move.name.toUpperCase()) {
        this.particles.addCallout(`"${sigPhrase}"`, f.x, f.y - 122, '#fde047', 0.76, 66, f);
      }
      this.audio.sfx('superFlash');
      this.audio.sfx('crowdCheer');
      // REAL NEURAL STUDIO VOICE ACTING ON EVERY OVERCLOCK SUPER ART!!
      this.audio.playVoice(f.def.id, { force: true, vol: 1.05 });
    } else {
      if (move.invulnFrames) f.invulnTimer = move.invulnFrames;
      this.particles.addCallout(move.name, f.x, f.y - 86, move.fxColor || f.palette.accent, 0.78, 36);
      this.audio.sfx('specialCast');
      // Studio voice acting catchphrase on Specials (cleanly non-overlapping!)
      const shouldSpeak = this.mode !== 'demo' || Math.random() < 0.72;
      if (shouldSpeak) {
        if (sigPhrase && sigPhrase.toUpperCase() !== move.name.toUpperCase()) {
          this.particles.addCallout(`"${sigPhrase}"`, f.x, f.y - 104, '#fde047', 0.66, 40);
        }
        this.audio.playVoice(f.def.id, { force: false, vol: 0.96 });
      }
    }

    if (move.type === 'rising') {
      f.vx = (move.vx || 3.2) * f.facing;
      f.vy = move.vy || -12.0;
    } else if (move.type === 'rush' || move.type === 'superRush') {
      f.vx = (move.vx || 7.8) * f.facing;
    } else if (move.type === 'slam') {
      f.vx = (move.vx || 5.0) * f.facing;
      f.vy = move.vy || -7.2;
    } else if (move.type === 'teleport') {
      // Sam's Compute Warp: teleport behind opponent!
      this.particles.spawnSuperAura(f.x, f.y - 36, move.fxColor);
      const targetX = Math.max(STAGE_LEFT + 20, Math.min(STAGE_RIGHT - 20, opp.x + opp.facing * 56));
      f.x = targetX;
      f.facing = opp.x >= f.x ? 1 : -1;
      this.particles.spawnSuperAura(f.x, f.y - 36, move.fxColor);
    } else {
      f.vx = 0;
    }
  }

  _executeThrow(f, opp) {
    f.state = FIGHTER_STATES.THROW;
    f.stateTime = 0;
    f.currentMove = { startup: 4, active: 12, recovery: 12 };
    f.moveHitApplied = true;
    f.vx = 0;

    opp.state = FIGHTER_STATES.LAUNCHED;
    opp.stateTime = 0;
    opp.hp = Math.max(0, opp.hp - 95);
    opp.vx = f.facing * 7.5;
    opp.vy = -8.5;
    opp.hitFlash = 14;
    opp.lastHitFrame = this.frame;
    f.addMeter(14);
    opp.addMeter(8);

    opp.currentMove = null;
    opp.lastHitDir = f.facing;
    this.particles.spawnHitSparks(opp.x, opp.y - 36, true, '#ffdd44', 'throw', f.facing);
    this.particles.addCallout('SLAM THROW!', opp.x, opp.y - 74, '#ffdd44', 0.95, 42);
    this.audio.sfx('throwGrab');
    this.camera.shake(7, 10);
    this.camera.triggerHitStop(9);

    // Throws slam the deck hard!
    this.stage.damageDeck(38, opp.x, this.particles, this.audio, this.camera);
  }

  _stepFighterState(f, opp) {
    f.stateTime++;

    if (f.state === FIGHTER_STATES.DASH_F || f.state === FIGHTER_STATES.DASH_B) {
      if (f.stateTime >= 11) {
        f.state = FIGHTER_STATES.IDLE;
        f.vx *= 0.4;
      }
      return;
    }

    if (f.state === FIGHTER_STATES.TAUNT) {
      if (f.stateTime >= 36) f.state = FIGHTER_STATES.IDLE;
      return;
    }

    if (f.state === FIGHTER_STATES.HITSTUN || f.state === FIGHTER_STATES.BLOCK_HIGH || f.state === FIGHTER_STATES.BLOCK_LOW) {
      f.stunTimer--;
      if (f.stunTimer <= 0) {
        f.state = FIGHTER_STATES.IDLE;
      }
      return;
    }

    if (f.state === FIGHTER_STATES.KNOCKDOWN) {
      if (f.stateTime >= 34) {
        f.state = FIGHTER_STATES.WAKEUP;
        f.stateTime = 0;
        f.invulnTimer = 14;
      }
      return;
    }

    if (f.state === FIGHTER_STATES.WAKEUP) {
      if (f.stateTime >= 12) f.state = FIGHTER_STATES.IDLE;
      return;
    }

    if (f.state === FIGHTER_STATES.ATTACK || f.state === FIGHTER_STATES.SPECIAL || f.state === FIGHTER_STATES.SUPER || f.state === FIGHTER_STATES.THROW) {
      const m = f.currentMove;
      if (!m) { f.state = FIGHTER_STATES.IDLE; return; }

      // Spawn projectile or super beam at end of startup!
      if (f.stateTime === m.startup && (m.type === 'projectile' || m.type === 'superBeam')) {
        if (m.type === 'projectile') {
          this.projectiles.push({
            ownerIdx: f.playerIdx,
            x: f.x + f.facing * 40,
            y: f.y - 68,
            vx: m.projSpeed * f.facing,
            dir: f.facing,
            radius: m.projSize || 16,
            style: m.projStyle,
            color: m.projColor || f.palette.accent,
            damage: m.damage,
            chip: m.chip,
            pushX: m.pushX,
            pushY: m.pushY,
            deckDamage: m.deckDamage || 10,
            life: 110,
            isSuperBeam: false,
          });
        } else if (m.type === 'superBeam') {
          this.audio.sfx('superBlast');
          this.camera.shake(11, 20);
          const isDrop = m.fxStyle === 'orbitalDrop' || m.fxStyle === 'giantGavel';
          this.projectiles.push({
            ownerIdx: f.playerIdx,
            x: isDrop ? opp.x : f.x + f.facing * 32,
            y: isDrop ? GROUND_Y - 40 : f.y - 68,
            vx: 0,
            dir: f.facing,
            beamLen: isDrop ? 120 : 420,
            beamH: isDrop ? 160 : 54,
            style: m.fxStyle,
            color: m.fxColor || f.palette.accent,
            damage: m.damage,
            chip: m.chip,
            pushX: m.pushX,
            pushY: m.pushY,
            deckDamage: m.deckDamage || 100,
            life: m.active,
            hitApplied: false,
            isSuperBeam: true,
          });
        }
      }

      const total = m.startup + m.active + m.recovery;
      if (f.stateTime >= total) {
        f.state = f.onGround ? FIGHTER_STATES.IDLE : FIGHTER_STATES.JUMP;
        f.currentMove = null;
        f.moveHitApplied = false;
        f.moveHit = false;
        f.moveBlocked = false;
      }
    }
  }

  _stepFighterPhysics(f, opp) {
    f.x += f.vx;
    f.y += f.vy;

    if (!f.onGround) {
      f.vy += GRAVITY;
    } else if (f.vy > 0) {
      f.y = GROUND_Y;
      const impactVy = f.vy;
      f.vy = 0;

      // Washington D.C. Reflecting Pool splash when landing!
      if (this.stage.def.hasWaterFloor && impactVy > 4) {
        this.particles.spawnWaterSplash(f.x, GROUND_Y, 10);
        this.audio.sfx('waterSplash');
      }

      if (f.state === FIGHTER_STATES.LAUNCHED) {
        f.state = FIGHTER_STATES.KNOCKDOWN;
        f.stateTime = 0;
        f.vx *= 0.4;
        this.particles.spawnDust(f.x, GROUND_Y, 0, 10);
        this.camera.shake(5, 7);
        // Hard knockdown landing damages breakable highway/dam decks!
        if (!f.koLaunch) this.stage.damageDeck(22, f.x, this.particles, this.audio, this.camera);
      } else if (f.state === FIGHTER_STATES.JUMP || (f.state === FIGHTER_STATES.ATTACK && f.currentMove?.id === 'AIR_K')) {
        f.state = FIGHTER_STATES.IDLE;
        f.currentMove = null;
        this.particles.spawnDust(f.x, GROUND_Y, 0, 4);
      }
    }

    // Ground friction
    if (f.onGround && ![FIGHTER_STATES.WALK_F, FIGHTER_STATES.WALK_B, FIGHTER_STATES.DASH_F, FIGHTER_STATES.DASH_B].includes(f.state)) {
      if (!(f.state === FIGHTER_STATES.SPECIAL && (f.currentMove?.type === 'rush' || f.currentMove?.type === 'superRush'))) {
        f.vx *= FRICTION;
        if (Math.abs(f.vx) < 0.1) f.vx = 0;
      }
    }

    // Arena boundary clamp
    if (f.x < STAGE_LEFT) { f.x = STAGE_LEFT; f.vx = Math.max(0, f.vx); }
    if (f.x > STAGE_RIGHT) { f.x = STAGE_RIGHT; f.vx = Math.min(0, f.vx); }
  }

  _resolvePushboxes(f1, f2) {
    if (Math.abs(f1.y - f2.y) > 74) return;
    const minDist = 48;
    const dx = f2.x - f1.x;
    const dist = Math.abs(dx);
    if (dist < minDist) {
      const push = (minDist - dist) * 0.5;
      const dir = dx >= 0 ? 1 : -1;
      f1.x = Math.max(STAGE_LEFT, f1.x - dir * push);
      f2.x = Math.min(STAGE_RIGHT, f2.x + dir * push);
    }
  }
}

attachCombatHits(MatchEngine);
attachCombatAi(MatchEngine);
