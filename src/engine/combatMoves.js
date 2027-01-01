// Shared normals, per-archetype adjustments, and contact/VFX helpers.

import { ASSETS } from './assets.js';

export const NORMAL_MOVES = {
  LP: { id: 'LP', name: 'LIGHT PUNCH', anim: 'punch', startup: 4, active: 5, recovery: 8, damage: 42, chip: 0, reach: 68, yOff: -82, h: 30, pushX: 3.4, pushY: 0, hitstun: 12, blockstun: 8, meter: 6, heavy: false, low: false, deckDamage: 4, hitStop: 6, cancel: 4, vfx: 'jab', airX: 3.4, airY: -6 },
  HP: { id: 'HP', name: 'HEAVY PUNCH', anim: 'heavyPunch', startup: 8, active: 7, recovery: 14, damage: 82, chip: 5, reach: 82, yOff: -82, h: 36, pushX: 6.8, pushY: -2.5, hitstun: 20, blockstun: 13, meter: 10, heavy: true, low: false, deckDamage: 16, hitStop: 10, cancel: 3, vfx: 'cross', airX: 6.8, airY: -4 },
  CR_HP: { id: 'CR_HP', name: 'LAUNCHER UPPER', anim: 'heavyPunch', startup: 7, active: 7, recovery: 16, damage: 78, chip: 4, reach: 72, yOff: -102, h: 58, pushX: 1.6, pushY: -11.4, hitstun: 24, blockstun: 12, meter: 10, heavy: true, low: false, launch: true, deckDamage: 14, hitStop: 11, cancel: 3, vfx: 'uppercut', airX: 1.6, airY: -9 },
  LK: { id: 'LK', name: 'LIGHT KICK', anim: 'kick', startup: 5, active: 6, recovery: 9, damage: 48, chip: 0, reach: 74, yOff: -56, h: 30, pushX: 4.0, pushY: 0, hitstun: 13, blockstun: 9, meter: 6, heavy: false, low: false, deckDamage: 5, hitStop: 7, cancel: 4, vfx: 'snap_kick', airX: 4.0, airY: -6 },
  CR_LK: { id: 'CR_LK', name: 'LOW KICK', anim: 'sweep', startup: 5, active: 6, recovery: 9, damage: 44, chip: 0, reach: 76, yOff: -28, h: 24, pushX: 3.4, pushY: 0, hitstun: 12, blockstun: 8, meter: 6, heavy: false, low: true, deckDamage: 5, hitStop: 6, cancel: 4, vfx: 'low_kick', airX: 3.0, airY: -5 },
  HK: { id: 'HK', name: 'HEAVY KICK', anim: 'kick', startup: 9, active: 7, recovery: 15, damage: 88, chip: 6, reach: 90, yOff: -66, h: 34, pushX: 8.6, pushY: -4.2, hitstun: 21, blockstun: 14, meter: 11, heavy: true, low: false, deckDamage: 20, hitStop: 11, cancel: 3, vfx: 'roundhouse', airX: 8.6, airY: -6 },
  SWEEP: { id: 'SWEEP', name: 'SWEEP KNOCKDOWN', anim: 'sweep', startup: 8, active: 8, recovery: 17, damage: 76, chip: 5, reach: 92, yOff: -28, h: 24, pushX: 3.2, pushY: -5.8, hitstun: 24, blockstun: 13, meter: 10, heavy: true, low: true, knockdown: true, deckDamage: 26, hitStop: 9, cancel: 3, vfx: 'sweep', airX: 3.2, airY: -5 },
  AIR_K: { id: 'AIR_K', name: 'JUMPING STRIKE', anim: 'kick', startup: 5, active: 12, recovery: 8, damage: 64, chip: 4, reach: 74, yOff: -52, h: 40, pushX: 4.8, pushY: 0, hitstun: 18, blockstun: 12, meter: 8, heavy: true, overhead: true, deckDamage: 12, hitStop: 9, cancel: 3, vfx: 'air_spike', airX: 4.8, airY: 7 },
  DECK_SLAM: { id: 'DECK_SLAM', name: 'DECK BREAKER SLAM', anim: 'heavyPunch', startup: 12, active: 8, recovery: 18, damage: 96, chip: 14, reach: 84, yOff: -72, h: 52, pushX: 6.8, pushY: -7.2, hitstun: 24, blockstun: 16, meter: 12, heavy: true, overhead: true, knockdown: true, deckDamage: 56, hitStop: 13, vfx: 'slam', airX: 3.0, airY: 9 },
};

// Per-archetype adjustments to the shared normals, as [light, heavy] where they differ.
// `id` and `anim` stay untouched because the sprite renderer picks poses from them.
const NORMAL_CLASSES = {
  balanced: {},
  rushdown: { startup: [-1, -1], recovery: -2, damage: [0.92, 0.92], reach: -4, push: 0.85, hitStop: -1, cancel: 1 },
  bruiser: { startup: [1, 2], recovery: 2, damage: [1.12, 1.12], reach: 2, push: 1.18, hitstun: 2, blockstun: 1, hitStop: 1 },
  grappler: { startup: [0, 1], damage: [0.95, 1.1], reach: -6, push: 0.72, hitstun: 1, hitStop: 1 },
  zoner: { startup: [0, 1], recovery: 1, damage: [0.93, 0.93], reach: 10, push: 1.22 },
  counter: { recovery: -2, damage: [0.96, 0.96], hitstun: 1, blockstun: 1 },
};

// First match wins, so "HEAVY ZONER" is a zoner and "POWER COUNTER" is a counter.
const ARCHETYPE_RULES = [
  ['grappler', /GRAPPL|WRESTL|JUDO/],
  ['zoner', /ZONER|TRAP|LONG-REACH/],
  ['rushdown', /RUSHDOWN|SPEED|MIXUP|COMBO|TELEPORT/],
  ['counter', /COUNTER|DEFENSIVE/],
  ['bruiser', /HEAVY|POWER|BOSS|TANK|RESILIENT|BRAWLER|GLASS CANNON/],
];

export function normalClassFor(archetype = '') {
  const rule = ARCHETYPE_RULES.find(([, re]) => re.test(archetype));
  return rule ? rule[0] : 'balanced';
}

function buildNormals(mods) {
  const out = {};
  for (const [key, base] of Object.entries(NORMAL_MOVES)) {
    const weight = base.heavy ? 1 : 0;
    const push = mods.push || 1;
    out[key] = Object.freeze({
      ...base,
      startup: Math.max(3, base.startup + (mods.startup?.[weight] || 0)),
      recovery: base.recovery + (mods.recovery || 0),
      damage: Math.round(base.damage * (mods.damage?.[weight] || 1)),
      reach: base.reach + (mods.reach || 0),
      pushX: +(base.pushX * push).toFixed(2),
      airX: +(base.airX * push).toFixed(2),
      hitstun: base.hitstun + (mods.hitstun || 0),
      blockstun: base.blockstun + (mods.blockstun || 0),
      hitStop: base.hitStop + (mods.hitStop || 0),
      cancel: base.cancel && base.cancel + (mods.cancel || 0),
    });
  }
  return out;
}

export const NORMALS_BY_CLASS = Object.fromEntries(
  Object.entries(NORMAL_CLASSES).map(([name, mods]) => [name, buildNormals(mods)]),
);

// Frames past the active window in which a special can still be cancelled into a super.
export const SPECIAL_CANCEL_TAIL = 6;

// Where the drawn fist or foot sits on the HD-2D billboard, as [forward, up] from the fighter's feet.
const SHEET_TIPS = { punch: [52, 83], lightKick: [53, 94], heavyKick: [53, 94], uppercut: [52, 83], rush: [52, 83], low: [56, 8] };
const DRAWN_TIPS = { punch: [62, 78], lightKick: [59, 51], heavyKick: [62, 83], uppercut: [18, 116], rush: [58, 72], low: [59, 6] };

function poseKind(m) {
  if (m.type === 'rising' || m.id === 'CR_HP') return 'uppercut';
  if (m.anim === 'sweep' || m.low) return 'low';
  if (m.anim === 'kick') return m.heavy ? 'heavyKick' : 'lightKick';
  if (m.type === 'rush' || m.type === 'superRush' || m.type === 'slam') return 'rush';
  return 'punch';
}

export function impactStyle(m, isProj) {
  if (m.vfx) return m.vfx;
  if (isProj || m.isSuperBeam) return m.style === 'orbitalDrop' || m.style === 'giantGavel' ? 'slam' : 'energy';
  if (m.type === 'rising' || m.launch) return 'uppercut';
  if (m.type === 'slam' || m.knockdown) return 'slam';
  if (m.type === 'rush' || m.type === 'superRush') return 'rush';
  if (m.anim === 'sweep') return 'sweep';
  if (m.anim === 'kick') return 'roundhouse';
  return 'cross';
}

export function contactPoint(att, def, m, dir) {
  const tips = ASSETS.fighters?.[att.def.id] ? SHEET_TIPS : DRAWN_TIPS;
  const [tipX, tipY] = tips[poseKind(m)];
  const gap = Math.abs(def.x - att.x);
  return {
    x: att.x + dir * Math.max(14, Math.min(tipX, gap - 14)),
    y: Math.max(def.y - 118, Math.min(def.y - 6, att.y - tipY)),
  };
}
