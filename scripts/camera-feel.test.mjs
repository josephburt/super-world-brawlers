// Stream G: damped camera, directed shake, freeze zoom, 12-frame pose playback.
import assert from 'node:assert/strict';
import { Camera } from '../src/engine/camera.js';
import { FIGHTER_STATES } from '../src/engine/constants.js';

if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    createElement() {
      return {
        width: 0,
        height: 0,
        getContext() {
          return { imageSmoothingEnabled: false, clearRect() {}, drawImage() {} };
        },
      };
    },
  };
}

const { SHEET_FRAMES, selectSheetFrameIndex } = await import('../src/fighters/spriteRenderer.js');

function fighter(x, y, extra = {}) {
  return { x, y, vx: 0, vy: 0, state: FIGHTER_STATES.IDLE, facing: 1, playerIdx: 0, ...extra };
}

function step(cam, f1, f2, n = 1, trans = null) {
  for (let i = 0; i < n; i++) cam.update(f1, f2, trans);
}

{
  const src = await (await import('node:fs/promises')).readFile(new URL('../src/engine/camera.js', import.meta.url), 'utf8');
  assert.equal(src.includes('Math.random('), false, 'camera.js must not use Math.random shake');
}

{
  const cam = new Camera();
  const f1 = fighter(200, 300);
  const f2 = fighter(700, 300);
  step(cam, f1, f2, 1);
  const after1 = cam.x;
  assert.notEqual(after1, cam.targetX, 'damped follow must not snap in one frame');
  step(cam, f1, f2, 24);
  assert.ok(Math.abs(cam.x - cam.targetX) < Math.abs(after1 - cam.targetX), 'follow closes the gap over time');
}

{
  const close = new Camera();
  step(close, fighter(400, 300), fighter(430, 300), 80);
  const far = new Camera();
  step(far, fighter(80, 300), fighter(780, 300), 80);
  assert.ok(close.zoom > 1.08, `close zoom ${close.zoom} should punch past the old 1.08 cap`);
  assert.ok(far.zoom < 0.95, `far zoom ${far.zoom} should pull wider than the old 0.95 floor`);
}

{
  const cam = new Camera();
  const f1 = fighter(380, 300);
  const f2 = fighter(460, 300);
  cam.triggerHitStop(7);
  const before = cam.zoom;
  step(cam, f1, f2, 8);
  assert.ok(cam.punchIn >= 0.1, 'heavy hitstop punches in');
  assert.ok(cam.freezeZoom > 0, 'hitstop holds freeze-frame zoom');
  assert.ok(cam.targetZoom > before, 'heavy punch-in raises target zoom');
}

{
  const cam = new Camera();
  const owner = fighter(220, 300, { palette: { accent: '#fde047' } });
  const other = fighter(520, 300);
  cam.triggerSuperFreeze(34, owner);
  step(cam, owner, other, 18);
  assert.ok(cam.zoom > 1.18, `super freeze zoom ${cam.zoom} should punch in on the owner`);
  assert.ok(Math.abs(cam.x - owner.x) < Math.abs(cam.x - other.x), 'super freeze follows the owner');
}

{
  const a = new Camera();
  const b = new Camera();
  const f1 = fighter(400, 300, { state: FIGHTER_STATES.HITSTUN });
  const f2 = fighter(500, 300, { facing: -1 });
  a.shake(6, 9);
  b.shake(6, 9);
  a.update(f1, f2);
  b.update(f1, f2);
  assert.equal(a.shakeX, b.shakeX);
  assert.equal(a.shakeY, b.shakeY);
  assert.ok(Math.abs(a.shakeX) > 0.01 || Math.abs(a.shakeY) > 0.01, 'directed shake produces offset');
  a.update(f1, f2);
  assert.notEqual(a.shakeX, b.shakeX, 'shake evolves along a directed sinusoid, not random');
}

{
  const cam = new Camera();
  cam.shake(8, 12, 1, 0);
  const f1 = fighter(400, 300);
  const f2 = fighter(480, 300);
  cam.update(f1, f2);
  const ops = [];
  const ctx = {
    translate(x, y) { ops.push(['t', x, y]); },
    scale() { ops.push(['s']); },
  };
  cam.applyTransform(ctx);
  assert.equal(ops[0][1], 320 + cam.shakeX);
  assert.equal(ops[0][2], 180 + cam.shakeY);
}

{
  assert.deepEqual(SHEET_FRAMES, {
    idle: 0, walk: [1, 2, 3, 4], punch: 5, kick: 6,
    special: 7, block: 8, hit: 9, victory: 10, crouch: 11,
  });
}

{
  const idle = { state: FIGHTER_STATES.IDLE, playerIdx: 0 };
  const frames = new Set([0, 14, 28, 42].map((t) => selectSheetFrameIndex(idle, t, 12)));
  assert.ok(frames.has(SHEET_FRAMES.idle));
  assert.ok(frames.has(SHEET_FRAMES.walk[1]) || frames.has(SHEET_FRAMES.walk[3]), 'idle breath cycles onto passing walk cells');
  assert.equal(frames.has(SHEET_FRAMES.walk[0]), false, 'idle breath must skip walk contact');
  assert.equal(selectSheetFrameIndex(idle, 0, 12) !== selectSheetFrameIndex(idle, 14, 12)
    || selectSheetFrameIndex(idle, 0, 12) !== selectSheetFrameIndex(idle, 42, 12), true);
}

{
  const rise = { state: FIGHTER_STATES.JUMP, vy: -8 };
  const hang = { state: FIGHTER_STATES.JUMP, vy: 0 };
  const fall = { state: FIGHTER_STATES.JUMP, vy: 6 };
  assert.equal(selectSheetFrameIndex(rise, 0, 12), SHEET_FRAMES.walk[0]);
  assert.equal(selectSheetFrameIndex(hang, 0, 12), SHEET_FRAMES.walk[1]);
  assert.equal(selectSheetFrameIndex(fall, 0, 12), SHEET_FRAMES.walk[2]);
  const layer = { state: FIGHTER_STATES.FALLING_LAYER, stateTime: 22 };
  assert.equal(selectSheetFrameIndex(layer, 0, 12), SHEET_FRAMES.walk[2]);
}

{
  const lp = { startup: 4, active: 5, recovery: 8, anim: 'punch' };
  const hk = { startup: 9, active: 7, recovery: 15, anim: 'kick' };
  assert.equal(selectSheetFrameIndex({ state: FIGHTER_STATES.ATTACK, currentMove: lp, stateTime: 1 }, 0, 12), SHEET_FRAMES.idle);
  assert.equal(selectSheetFrameIndex({ state: FIGHTER_STATES.ATTACK, currentMove: lp, stateTime: 6 }, 0, 12), SHEET_FRAMES.punch);
  assert.equal(selectSheetFrameIndex({ state: FIGHTER_STATES.ATTACK, currentMove: lp, stateTime: 12 }, 0, 12), SHEET_FRAMES.idle);
  assert.equal(selectSheetFrameIndex({ state: FIGHTER_STATES.ATTACK, currentMove: hk, stateTime: 10 }, 0, 12), SHEET_FRAMES.kick);
  const superMove = { startup: 8, active: 12, recovery: 16 };
  assert.equal(selectSheetFrameIndex({ state: FIGHTER_STATES.SUPER, currentMove: superMove, stateTime: 10 }, 0, 12), SHEET_FRAMES.special);
}

{
  const walk = { state: FIGHTER_STATES.WALK_F };
  assert.equal(selectSheetFrameIndex(walk, 0, 12), SHEET_FRAMES.walk[0]);
  assert.equal(selectSheetFrameIndex(walk, 6, 12), SHEET_FRAMES.walk[1]);
  assert.equal(selectSheetFrameIndex(walk, 18, 12), SHEET_FRAMES.walk[3]);
}

console.log('camera-feel.test.mjs ok');
