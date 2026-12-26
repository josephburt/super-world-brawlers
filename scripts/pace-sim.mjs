// Headless CPU-vs-CPU pacing simulation: measures round & match length in real seconds.
import { MatchEngine } from '../src/engine/combat.js';
import { Camera } from '../src/engine/camera.js';
import { ParticleSystem } from '../src/engine/particles.js';
import { ROSTER } from '../src/fighters/roster.js';

const noop = () => {};
const audio = new Proxy({}, { get: () => noop });
const stage = {
  def: { id: 'sim', name: 'SIM', layers: [{ name: 'L', hp: 1e9 }] },
  layerIndex: 0,
  currentLayer: { name: 'L', hp: 1e9 },
  deckHp: 1e9, maxDeckHp: 1e9, crackPoints: [],
  transition: { active: false, timer: 0, duration: 54 },
  update: noop, damageDeck: noop, applyDeckDamage: noop,
};
const stageProxy = new Proxy(stage, { get: (t, k) => (k in t ? t[k] : noop) });
const input = { getChannel: () => ({ held: {}, pressed: {}, isDown: () => false, wasPressed: () => false }) };

const N = Number(process.argv[2] || 30);
const results = [];
for (let i = 0; i < N; i++) {
  const a = ROSTER[Math.floor(Math.random() * ROSTER.length)];
  const b = ROSTER[Math.floor(Math.random() * ROSTER.length)];
  const MODE = process.argv[3] || 'versus_cpu';
  const m = new MatchEngine({ p1Def: a, p2Def: b, stageCtrl: stageProxy, mode: 'demo', aiLevel: Number(process.argv[4] || 2), audio, particles: new ParticleSystem(), camera: new Camera() });
  let roundStart = 0, rounds = [], timeOvers = 0, lastRound = 1, fightFrames = 0;
  for (let f = 0; f < 60 * 60 * 8; f++) {
    m.update(input);
    if (m.phase === 'fight') fightFrames++;
    if (m.phase === 'ko' && roundStart >= 0) { rounds.push(fightFrames / 60); if (m.timer === 0) timeOvers++; fightFrames = 0; roundStart = -1; }
    if (m.phase === 'intro') roundStart = 0;
    if (m.round !== lastRound) { lastRound = m.round; }
    if (m.phase === 'match_over') {
      results.push({ total: f / 60, rounds, timeOvers });
      break;
    }
    if (f === 60 * 60 * 8 - 1) results.push({ total: f / 60, rounds, timeOvers, stuck: true });
  }
}
const allRounds = results.flatMap((r) => r.rounds);
const avg = (xs) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
console.log(JSON.stringify({
  matches: results.length,
  avgMatchSec: avg(results.map((r) => r.total)).toFixed(1),
  avgRoundFightSec: avg(allRounds).toFixed(1),
  maxRoundFightSec: Math.max(...allRounds).toFixed(1),
  timeOverRounds: results.reduce((s, r) => s + r.timeOvers, 0),
  totalRounds: allRounds.length,
  stuck: results.filter((r) => r.stuck).length,
}));
