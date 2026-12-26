// Core 2D Fighting Game Combat Engine, Hitboxes, Combos, Stage Breakers & AI

import {
  STAGE_W, STAGE_LEFT, STAGE_RIGHT, GROUND_Y, GRAVITY, FRICTION,
  MAX_HP, MAX_SUPER, FIGHTER_STATES, ROUND_TIME,
} from './constants.js';
import { getNumpadDir } from './input.js';

const NORMAL_MOVES = {
  LP: { id: 'LP', name: 'LIGHT PUNCH', anim: 'punch', startup: 4, active: 5, recovery: 8, damage: 42, chip: 0, reach: 68, yOff: -82, h: 30, pushX: 3.4, pushY: 0, hitstun: 12, blockstun: 8, meter: 6, heavy: false, low: false, deckDamage: 4 },
  HP: { id: 'HP', name: 'HEAVY PUNCH', anim: 'heavyPunch', startup: 8, active: 7, recovery: 14, damage: 82, chip: 5, reach: 82, yOff: -82, h: 36, pushX: 6.8, pushY: -2.5, hitstun: 20, blockstun: 13, meter: 10, heavy: true, low: false, deckDamage: 16 },
  CR_HP: { id: 'CR_HP', name: 'LAUNCHER UPPER', anim: 'heavyPunch', startup: 7, active: 7, recovery: 16, damage: 78, chip: 4, reach: 72, yOff: -102, h: 58, pushX: 3.6, pushY: -11.4, hitstun: 24, blockstun: 12, meter: 10, heavy: true, low: false, launch: true, deckDamage: 14 },
  LK: { id: 'LK', name: 'LIGHT KICK', anim: 'kick', startup: 5, active: 6, recovery: 9, damage: 48, chip: 0, reach: 74, yOff: -56, h: 30, pushX: 4.0, pushY: 0, hitstun: 13, blockstun: 9, meter: 6, heavy: false, low: false, deckDamage: 5 },
  CR_LK: { id: 'CR_LK', name: 'LOW KICK', anim: 'sweep', startup: 5, active: 6, recovery: 9, damage: 44, chip: 0, reach: 76, yOff: -28, h: 24, pushX: 3.4, pushY: 0, hitstun: 12, blockstun: 8, meter: 6, heavy: false, low: true, deckDamage: 5 },
  HK: { id: 'HK', name: 'HEAVY KICK', anim: 'kick', startup: 9, active: 7, recovery: 15, damage: 88, chip: 6, reach: 90, yOff: -66, h: 34, pushX: 8.6, pushY: -4.2, hitstun: 21, blockstun: 14, meter: 11, heavy: true, low: false, deckDamage: 20 },
  SWEEP: { id: 'SWEEP', name: 'SWEEP KNOCKDOWN', anim: 'sweep', startup: 8, active: 8, recovery: 17, damage: 76, chip: 5, reach: 92, yOff: -28, h: 24, pushX: 4.8, pushY: -5.8, hitstun: 24, blockstun: 13, meter: 10, heavy: true, low: true, knockdown: true, deckDamage: 26 },
  AIR_K: { id: 'AIR_K', name: 'JUMPING STRIKE', anim: 'kick', startup: 5, active: 12, recovery: 8, damage: 64, chip: 4, reach: 74, yOff: -52, h: 40, pushX: 4.8, pushY: 0, hitstun: 18, blockstun: 12, meter: 8, heavy: true, overhead: true, deckDamage: 12 },
  DECK_SLAM: { id: 'DECK_SLAM', name: 'DECK BREAKER SLAM', anim: 'heavyPunch', startup: 12, active: 8, recovery: 18, damage: 96, chip: 14, reach: 84, yOff: -72, h: 52, pushX: 6.8, pushY: -7.2, hitstun: 24, blockstun: 16, meter: 12, heavy: true, overhead: true, knockdown: true, deckDamage: 56 },
};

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

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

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
      if (f.comboResetTimer > 0) {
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
        this.particles.update();
        return;
      }
    }

    // Super-freeze cinematic pause!
    if (this.camera.superFreeze > 0) {
      this.camera.superFreeze--;
      this.camera.update(f1, f2, this.stage.transition);
      this.particles.update();
      return;
    }

    // Impact Hit-Stop freeze frames!
    if (this.camera.hitStop > 0) {
      this.camera.hitStop--;
      this.camera.update(f1, f2, this.stage.transition);
      this.particles.update();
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
    this._checkMeleeHit(f1, f2);
    this._checkMeleeHit(f2, f1);

    // Check K.O.
    if (this.mode !== 'training' && (f1.hp <= 0 || f2.hp <= 0)) {
      if (f1.hp <= 0) this.particles.spawnKoBurst?.(f1.x, f1.y - 52, f2.palette.accent);
      if (f2.hp <= 0) this.particles.spawnKoBurst?.(f2.x, f2.y - 52, f1.palette.accent);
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
      if (jp.L && holdingDown) return { kind: 'normal', move: NORMAL_MOVES.DECK_SLAM, air: false, ttl: 3 };
      if (jp.Y) return { kind: 'normal', move: NORMAL_MOVES.LP, air: false, ttl: 3 };
      if (jp.X) return { kind: 'normal', move: holdingDown ? NORMAL_MOVES.CR_HP : NORMAL_MOVES.HP, air: false, ttl: 3 };
      if (jp.B) return { kind: 'normal', move: holdingDown ? NORMAL_MOVES.CR_LK : NORMAL_MOVES.LK, air: false, ttl: 3 };
      if (jp.A) return { kind: 'normal', move: holdingDown ? NORMAL_MOVES.SWEEP : NORMAL_MOVES.HK, air: false, ttl: 3 };
    } else if (anyPunch || anyKick) {
      return { kind: 'normal', move: NORMAL_MOVES.AIR_K, air: true, ttl: 3 };
    }
    return null;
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
    // Special Cancel: cancel any normal (except DECK_SLAM) during active/recovery after hit or block into qcf/dp/qcb/super
    const canSpecialCancel =
      f.state === FIGHTER_STATES.ATTACK &&
      m &&
      m.id !== 'DECK_SLAM' &&
      f.stateTime >= m.startup &&
      (f.moveHitApplied || f.moveHit || f.moveBlocked);
    // Super Cancel: cancel any Special Move on hit directly into Overclock Super Art (L + R)
    const canSuperCancel =
      f.state === FIGHTER_STATES.SPECIAL &&
      m &&
      f.stateTime >= m.startup &&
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
      this.particles.spawnBlockSparks((f.x + opp.x) / 2, f.y - 40);
      this.particles.addCallout('GUARD PUSH!', f.x, f.y - 78, '#7ce8ff', 0.85, 34);
      this.audio.sfx('block');
      f.bufferedAction = null;
      return;
    }

    // Consume 3-frame buffered input as soon as fighter exits recovery/hitstun/wakeup!
    if (!f.isBusy && f.bufferedAction) {
      if (this._tryExecuteBufferedAction(f, opp)) return;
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
        this._startNormal(f, NORMAL_MOVES.DECK_SLAM);
        return;
      }
      const dist = Math.abs(f.x - opp.x);
      if (dist < 62 && opp.onGround && opp.invulnTimer === 0 && opp.state !== FIGHTER_STATES.KNOCKDOWN) {
        this._executeThrow(f, opp);
        return;
      } else {
        this._startNormal(f, NORMAL_MOVES.DECK_SLAM);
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
        this._startNormal(f, NORMAL_MOVES.AIR_K);
        return;
      }
      return;
    }

    if (jp.Y) { this._startNormal(f, NORMAL_MOVES.LP); return; }
    if (jp.X) { this._startNormal(f, holdingDown ? NORMAL_MOVES.CR_HP : NORMAL_MOVES.HP); return; }
    if (jp.B) { this._startNormal(f, holdingDown ? NORMAL_MOVES.CR_LK : NORMAL_MOVES.LK); return; }
    if (jp.A) { this._startNormal(f, holdingDown ? NORMAL_MOVES.SWEEP : NORMAL_MOVES.HK); return; }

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
      this.particles.spawnSuperAura(f.x, f.y - 36, move.fxColor || f.palette.accent);
      this.particles.addCallout(move.name + '!', f.x, f.y - 102, '#ffffff', 1.05, 62);
      if (sigPhrase && sigPhrase.toUpperCase() !== move.name.toUpperCase()) {
        this.particles.addCallout(`"${sigPhrase}"`, f.x, f.y - 122, '#fde047', 0.76, 66);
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

    this.particles.spawnHitSparks(opp.x, opp.y - 36, true, '#ffdd44');
    this.particles.addCallout('SLAM THROW!', opp.x, opp.y - 74, '#ffdd44', 0.95, 42);
    this.audio.sfx('throwGrab');
    this.camera.shake(7, 10);
    this.camera.triggerHitStop(7);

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
        this.stage.damageDeck(22, f.x, this.particles, this.audio, this.camera);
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

  _checkMeleeHit(att, def) {
    const hb = att.activeHitbox;
    if (!hb || def.invulnTimer > 0 || def.state === FIGHTER_STATES.KNOCKDOWN) return;
    if (!rectsOverlap(hb, def.hurtbox)) return;

    att.moveHitApplied = true;
    const m = att.currentMove;
    this._applyImpact(att, def, m, (hb.x + hb.w / 2 + def.x) * 0.5, hb.y + hb.h / 2, false);
  }

  _updateProjectiles(f1, f2) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx;
      p.life--;

      const att = this.fighters[p.ownerIdx];
      const def = this.fighters[1 - p.ownerIdx];

      // Build projectile hitbox
      let pBox;
      if (p.isSuperBeam) {
        const isDrop = p.style === 'orbitalDrop' || p.style === 'giantGavel';
        pBox = isDrop
          ? { x: p.x - 58, y: p.y - 160, w: 116, h: 190 }
          : { x: p.dir === 1 ? p.x : p.x - p.beamLen, y: p.y - p.beamH / 2, w: p.beamLen, h: p.beamH };
      } else {
        pBox = { x: p.x - p.radius, y: p.y - p.radius, w: p.radius * 2, h: p.radius * 2 };
      }

      // Sam's Context Barrier reflects enemy projectiles!
      if (!p.isSuperBeam && def.state === FIGHTER_STATES.SPECIAL && def.currentMove?.reflect && rectsOverlap(pBox, def.hurtbox)) {
        p.ownerIdx = def.playerIdx;
        p.vx = -p.vx * 1.25;
        p.dir = -p.dir;
        p.color = def.palette.accent;
        this.particles.spawnBlockSparks(p.x, p.y);
        this.particles.addCallout('REFLECT!', def.x, def.y - 78, '#10e8b8', 0.9, 36);
        this.audio.sfx('block');
        continue;
      }

      // Hit defender!
      if (def.invulnTimer === 0 && def.state !== FIGHTER_STATES.KNOCKDOWN && rectsOverlap(pBox, def.hurtbox)) {
        if (!p.isSuperBeam || !p.hitApplied) {
          p.hitApplied = true;
          this._applyImpact(att, def, p, def.x, def.y - 38, true);
          if (!p.isSuperBeam) {
            this.projectiles.splice(i, 1);
            continue;
          }
        }
      }

      if (p.life <= 0 || p.x < -60 || p.x > STAGE_W + 60) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  _applyImpact(att, def, move, hitX, hitY, isProj) {
    const pan = Math.max(-0.7, Math.min(0.7, (hitX - STAGE_W * 0.5) / (STAGE_W * 0.45)));
    // 0. ICONIC STREET FIGHTER III: 3RD STRIKE PARRY!! (Tap Forward right on impact, or rare high-level AI hype Parry!)
    const aiHypeParry = def.playerIdx === 1 && this.mode !== 'versus_2p' && !def.isBusy && def.dizzyTimer <= 0 && Math.random() < (this.aiLevel >= 3 ? 0.08 : 0.03);
    if ((def.parryWindow > 0 || aiHypeParry) && !def.isBusy && def.dizzyTimer <= 0) {
      def.parryWindow = 0;
      def.parryFlash = 14;
      def.invulnTimer = 10;
      def.state = FIGHTER_STATES.IDLE;
      def.vx = 0;
      def.addMeter(18);
      this.particles.spawnHitSparks(hitX, hitY, true, '#38bdf8', 'energy_burst', def.facing);
      this.particles.addCallout('PARRY!', def.x, def.y - 102, '#38bdf8', 1.12, 44);
      this.addFeed(def.playerIdx, 'PARRY!', '#38bdf8');
      this.audio.sfx('parry', pan);
      this.audio.playVoice('ann_parry', { force: false, vol: 0.92 });
      this.camera.triggerHitStop(10);
      this.camera.flash('#38bdf8', 0.25);
      return;
    }

    // Check if defender is blocking (holding back relative to attacker)
    const isBlockingState =
      def.state === FIGHTER_STATES.WALK_B ||
      def.state === FIGHTER_STATES.BLOCK_HIGH ||
      def.state === FIGHTER_STATES.BLOCK_LOW ||
      (def.state === FIGHTER_STATES.CROUCH && def.playerIdx === 1 && this.mode !== 'versus_2p' && Math.random() < 0.35);

    let blocked = false;
    if (isBlockingState && def.onGround && !def.isBusy) {
      if (move.low && def.state !== FIGHTER_STATES.CROUCH && def.state !== FIGHTER_STATES.BLOCK_LOW) {
        blocked = false; // Low hits standing!
      } else if (move.overhead && (def.state === FIGHTER_STATES.CROUCH || def.state === FIGHTER_STATES.BLOCK_LOW)) {
        blocked = false; // Overhead breaks crouch!
      } else {
        blocked = true;
      }
    }

    if (blocked) {
      if (!isProj || (att.state === FIGHTER_STATES.SPECIAL && att.currentMove?.type === 'projectile')) {
        att.moveBlocked = true;
      }
      def.bufferedAction = null;
      const chip = move.chip || 0;
      def.hp = Math.max(1, def.hp - chip); // Chip doesn't kill on normals
      def.state = def.state === FIGHTER_STATES.CROUCH ? FIGHTER_STATES.BLOCK_LOW : FIGHTER_STATES.BLOCK_HIGH;
      def.stateTime = 0;
      def.stunTimer = move.blockstun || 11;
      def.vx = att.facing * (move.pushX || 4) * 0.65;
      att.addMeter(4);
      def.addMeter(6);
      this.particles.spawnBlockSparks(hitX, hitY);
      this.audio.sfx('block', pan);
      this.camera.triggerHitStop(4);
      // Heavy deck-breaker slams still crack the highway even on block!
      if ((move.deckDamage || 0) >= 40) {
        this.stage.damageDeck(Math.round(move.deckDamage * 0.45), def.x, this.particles, this.audio, this.camera);
      }
      return;
    }

    // Counter hit check!
    const isCounter = def.state === FIGHTER_STATES.ATTACK || def.state === FIGHTER_STATES.SPECIAL;
    const dmgScale = Math.max(0.45, 1 - att.comboCount * 0.1);
    const dmg = Math.round((move.damage || 60) * (isCounter ? 1.15 : 1.0) * dmgScale);

    // Armored move absorbs hitstun but still takes reduced damage
    const isArmored = def.state === FIGHTER_STATES.SPECIAL && def.currentMove?.armored && !move.isSuperBeam;

    if (!isProj || (att.state === FIGHTER_STATES.SPECIAL && att.currentMove?.type === 'projectile')) {
      att.moveHit = true;
    }
    def.bufferedAction = null;

    const prevHp = def.hp;
    def.hp = Math.max(0, def.hp - dmg);
    def.hitFlash = move.heavy || isProj ? 12 : 7;
    def.lastHitFrame = this.frame;
    att.addMeter(move.meter || 8);
    def.addMeter(Math.round((move.meter || 8) * 0.7));

    // Street Fighter III Stun Gauge buildup!
    if (def.dizzyTimer > 0) {
      def.dizzyTimer = 0; // Getting hit wakes defender out of dizzy
      def.stun = 0;
    } else if (def.hp > 0) {
      const stunAdd = move.isSuperBeam ? 28 : (move.heavy ? 22 : isProj ? 14 : 10);
      def.stun = Math.min(def.maxStun, def.stun + stunAdd);
      if (def.stun >= def.maxStun) {
        def.dizzyTimer = 75;
        def.stunTimer = 75;
        def.state = FIGHTER_STATES.HITSTUN;
        this.particles.addCallout('STUNNED!', def.x, def.y - 108, '#fde047', 1.02, 55);
        this.addFeed(def.playerIdx, 'STUNNED!', '#fde047');
      }
    }

    if (!isArmored) {
      att.comboCount++;
      att.comboResetTimer = 54;

      const launches = move.launch || move.knockdown || (move.pushY && move.pushY <= -5.2) || !def.onGround || move.isSuperBeam;
      if (launches) {
        def.state = FIGHTER_STATES.LAUNCHED;
        def.stateTime = 0;
        def.vx = att.facing * (move.pushX || 6.0);
        def.vy = move.pushY || -7.5;
      } else {
        def.state = FIGHTER_STATES.HITSTUN;
        def.stateTime = 0;
        def.stunTimer = move.hitstun || 16;
        def.vx = att.facing * (move.pushX || 4.5);
      }
    } else {
      this.particles.addCallout('ARMOR!', def.x, def.y - 76, '#c7d3e0', 0.82, 30);
    }

    const heavy = !!(move.heavy || move.isSuperBeam || (move.damage || 0) >= 72);
    // Pick distinct attack-specific impact VFX style (NEVER the same recycled starburst!)
    let hitFx = 'jab_cross';
    if (isProj || move.isSuperBeam) hitFx = 'energy_burst';
    else if (move.type === 'rising' || move.launch) hitFx = 'uppercut_flare';
    else if (move.type === 'slam' || move.knockdown || move.id === 'DECK_SLAM') hitFx = 'slam_crater';
    else if (move.anim === 'kick' || move.anim === 'sweep') hitFx = 'kick_crescent';
    else if (heavy) hitFx = 'heavy_shatter';

    this.particles.spawnHitSparks(hitX, hitY, heavy, move.fxColor || move.color || att.palette.accent, hitFx, att.facing);
    this.audio.sfx(heavy ? 'heavyHit' : 'lightHit', pan);
    this.camera.triggerHitStop(move.isSuperBeam ? 12 : heavy ? 7 : 3);
    this.camera.shake(move.isSuperBeam ? 10 : heavy ? 6 : 2, heavy ? 9 : 4);

    if (!this.firstAttackDone) {
      this.firstAttackDone = true;
      att.addMeter(10);
      this.particles.addCallout('FIRST ATTACK!', att.x, att.y - 84, '#38f8ff', 0.85, 42);
      this.addFeed(att.playerIdx, 'FIRST ATTACK!', '#38f8ff');
    }
    if (isCounter) {
      this.particles.addCallout('COUNTER!', hitX, hitY - 34, '#ff5555', 0.9, 36);
      this.addFeed(att.playerIdx, 'COUNTER!', '#ff5555');
      this.audio.sfx('counterHit', pan);
      this.camera.triggerHitStop(11);
    }
    if (att.comboCount >= 3) {
      if (!isCounter) {
        this.particles.addCallout(`${att.comboCount} HIT COMBO!`, hitX, hitY - 36, '#ffdd33', 0.95, 42);
      }
      this.addFeed(att.playerIdx, `${att.comboCount} HITS!`, '#ffdd33');
    }
    if (prevHp > 0 && def.hp <= 0 && (move.isSuperBeam || att.state === FIGHTER_STATES.SUPER)) {
      this.superArtFinish = true;
      this.addFeed(att.playerIdx, 'SUPER ART FINISH!', '#ffdd33');
    }

    // Apply highway/dam/skywalk deck damage on heavy slams, specials & supers!
    const deckDmg = move.deckDamage || 0;
    if (deckDmg > 0) {
      this.stage.damageDeck(deckDmg, def.x, this.particles, this.audio, this.camera);
    }
  }

  // Progressive 6-Tier Escalating Fighting Game AI (Lv 1 ROOKIE -> Lv 6 WORLD BOSS!)
  _processAI(ai, player) {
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
      if (r < 0.34) { this._startNormal(ai, NORMAL_MOVES.LP); return; }
      if (r < 0.52) { this._startNormal(ai, NORMAL_MOVES.HP); return; }
      if (r < 0.68) { this._startNormal(ai, NORMAL_MOVES.SWEEP); return; }
      if (r < 0.84 && lvl >= 3) { this._startNormal(ai, NORMAL_MOVES.DECK_SLAM); return; }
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
}
