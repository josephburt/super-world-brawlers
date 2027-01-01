// Melee/projectile overlap, projectile stepping, and hit/block/parry impact.

import { STAGE_W, GROUND_Y, FIGHTER_STATES } from './constants.js';
import { contactPoint, impactStyle } from './combatMoves.js';

export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function _findMeleeHit(att, def) {
    const hb = att.activeHitbox;
    if (!hb || def.invulnTimer > 0 || def.state === FIGHTER_STATES.KNOCKDOWN) return null;
    return rectsOverlap(hb, def.hurtbox) ? att.currentMove : null;
  }

function _applyMeleeHit(att, def, move) {
    att.moveHitApplied = true;
    const dir = Math.sign(def.x - att.x) || att.facing;
    const at = contactPoint(att, def, move, dir);
    this._applyImpact(att, def, move, at.x, at.y, false);
  }

function _updateProjectiles(f1, f2) {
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
        this.particles.spawnBlockSparks(p.x, p.y, -p.dir);
        this.particles.addCallout('REFLECT!', def.x, def.y - 78, '#10e8b8', 0.9, 36);
        this.audio.sfx('block');
        continue;
      }

      // Hit defender!
      if (def.invulnTimer === 0 && def.state !== FIGHTER_STATES.KNOCKDOWN && rectsOverlap(pBox, def.hurtbox)) {
        if (!p.isSuperBeam || !p.hitApplied) {
          p.hitApplied = true;
          const hitY = Math.max(def.y - 100, Math.min(def.y - 20, p.y));
          this._applyImpact(att, def, p, def.x - p.dir * 16, hitY, true);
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

function _applyImpact(att, def, move, hitX, hitY, isProj) {
    const pan = Math.max(-0.7, Math.min(0.7, (hitX - STAGE_W * 0.5) / (STAGE_W * 0.45)));
    const dir = (isProj ? move.dir : Math.sign(def.x - att.x)) || att.facing;
    // 0. ICONIC STREET FIGHTER III: 3RD STRIKE PARRY!! (Tap Forward right on impact, or rare high-level AI hype Parry!)
    const aiHypeParry = def.playerIdx === 1 && this.mode !== 'versus_2p' && !def.isBusy && def.dizzyTimer <= 0 && Math.random() < (this.aiLevel >= 3 ? 0.08 : 0.03);
    if ((def.parryWindow > 0 || aiHypeParry) && !def.isBusy && def.dizzyTimer <= 0) {
      def.parryWindow = 0;
      def.parryFlash = 14;
      def.invulnTimer = 10;
      def.state = FIGHTER_STATES.IDLE;
      def.vx = 0;
      def.addMeter(18);
      this.particles.spawnHitSparks(hitX, hitY, true, '#38bdf8', 'parry', def.facing);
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
      def.vx = dir * (move.pushX || 4) * 0.65;
      def.currentMove = null;
      att.addMeter(4);
      def.addMeter(6);
      this.particles.spawnBlockSparks(hitX, hitY, dir);
      this.audio.sfx('block', pan);
      this.camera.triggerHitStop(move.heavy ? 8 : 5);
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

    const ko = def.hp <= 0 && this.mode !== 'training';
    def.lastHitDir = dir;
    if (!isArmored || ko) {
      att.comboCount++;
      att.comboResetTimer = 54;

      const airborne = !def.onGround;
      const vx = (airborne && move.airX) || move.pushX;
      const vy = (airborne && move.airY) || move.pushY;
      const launches = ko || airborne || move.launch || move.knockdown || (move.pushY && move.pushY <= -5.2) || move.isSuperBeam;
      def.currentMove = null;
      def.stateTime = 0;
      if (ko) {
        // A killing blow always carries the body off in the direction it was struck.
        def.state = FIGHTER_STATES.LAUNCHED;
        def.koLaunch = true;
        def.vx = dir * Math.max(vx || 0, 6);
        def.vy = Math.min(vy || 0, -7);
      } else if (launches) {
        def.state = FIGHTER_STATES.LAUNCHED;
        def.vx = dir * (vx || 6.0);
        def.vy = vy || -7.5;
      } else {
        def.state = FIGHTER_STATES.HITSTUN;
        def.stunTimer = move.hitstun || 16;
        def.vx = dir * (vx || 4.5);
      }
    } else {
      this.particles.addCallout('ARMOR!', def.x, def.y - 76, '#c7d3e0', 0.82, 30);
    }

    const heavy = !!(move.heavy || move.isSuperBeam || (move.damage || 0) >= 72);
    const style = impactStyle(move, isProj);
    const onGround = style === 'slam';
    this.particles.spawnHitSparks(
      onGround ? def.x : hitX,
      onGround ? Math.min(GROUND_Y, def.y) : hitY,
      heavy,
      move.fxColor || move.color || att.palette.accent,
      style,
      dir,
    );
    this.audio.sfx(heavy ? 'heavyHit' : 'lightHit', pan);
    const hitStop = move.hitStop || (move.isSuperBeam ? 14 : isProj ? 8 : heavy ? 11 : 7);
    this.camera.triggerHitStop(hitStop);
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
      this.camera.triggerHitStop(Math.max(11, hitStop + 3));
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

export function attachCombatHits(MatchEngine) {
  Object.assign(MatchEngine.prototype, {
    _findMeleeHit,
    _applyMeleeHit,
    _updateProjectiles,
    _applyImpact,
  });
}
