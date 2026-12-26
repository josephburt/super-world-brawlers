// BESPOKE STREET FIGHTER III (CPS-3) APPEARANCE PROFILES FOR ALL 81 FIGHTERS
// ZERO Jensen Huang clones! Every single fighter has their own authentic body build, skin tone,
// hairstyle, headwear, facial features, outfit silhouette, tie/belt/braids, and color palette!

export const SKIN_TONES = {
  pale:      { hi: '#ffe4cf', mid: '#f1c29b', sh: '#c58f69' },
  fair:      { hi: '#f8d2b4', mid: '#e2a97e', sh: '#b07850' },
  warmTan:   { hi: '#eab88f', mid: '#ce8f60', sh: '#9a6038' },
  olive:     { hi: '#e3b58c', mid: '#c48d5e', sh: '#8e5d38' },
  bronze:    { hi: '#d09464', mid: '#ad6e42', sh: '#784624' },
  brown:     { hi: '#a96e46', mid: '#824d2b', sh: '#542d16' },
  deepBrown: { hi: '#855032', mid: '#5f341d', sh: '#3a1d0d' },
  orangeTan: { hi: '#ffbd82', mid: '#e79552', sh: '#b0642c' },
};

// Builds determine authentic CPS-3 heroic martial-arts proportions:
// titan (Rock, Shaq, Trump, Santa, Barkley, Kim), tall (LeBron, Snoop, Wemby, Bolt, Kelce),
// athletic (Ramsay, Elon, Putin, Messi, Ronaldo, McGregor, Zuck), slimFemale (Taylor, AOC, Lina, Caitlin, Shakira)
export const BUILDS = {
  titan:      { h: 1.07, shoulderW: 1.24, waistW: 1.12, armW: 1.28, legW: 1.18, headScale: 1.02 },
  stocky:     { h: 0.96, shoulderW: 1.18, waistW: 1.18, armW: 1.14, legW: 1.14, headScale: 1.04 },
  tall:       { h: 1.10, shoulderW: 1.04, waistW: 0.92, armW: 0.96, legW: 0.98, headScale: 0.96 },
  lanky:      { h: 1.09, shoulderW: 0.92, waistW: 0.84, armW: 0.84, legW: 0.88, headScale: 0.95 },
  athletic:   { h: 1.00, shoulderW: 1.06, waistW: 0.94, armW: 1.04, legW: 1.04, headScale: 1.00 },
  slimFemale: { h: 0.95, shoulderW: 0.86, waistW: 0.78, armW: 0.82, legW: 0.92, headScale: 0.98 },
  compact:    { h: 0.93, shoulderW: 0.98, waistW: 0.96, armW: 0.94, legW: 0.96, headScale: 1.02 },
};

// outfit types:
// 'leatherJacket' | 'chefCoat' | 'sleevelessMuscle' | 'paisleyJersey' | 'suitTie' | 'judoGi'
// 'basketballKit' | 'soccerKit' | 'baseballKit' | 'bomberTech' | 'hoodieTech' | 'maoSuit'
// 'judgeRobe' | 'santaSuit' | 'stageGlam' | 'blazerFemale' | 'tactical' | 'thobe' | 'kurta' | 'racingSuit' | 'tennisKit' | 'trackKit'

export const APPEARANCE_PROFILES = {
  // === ICONIC HEADLINERS ===
  therock: {
    build: 'titan', skin: 'bronze', outfit: 'sleevelessMuscle',
    topColor: '#1f232c', topAccent: '#eab308', pantsColor: '#2c303a', shoesColor: '#111318',
    hair: 'bald', hairColor: '#18181b', browStyle: 'rockEyebrow',
    tattoo: 'samoan', accessory: 'goldChain',
  },
  snoop: {
    build: 'lanky', skin: 'deepBrown', outfit: 'paisleyJersey',
    topColor: '#1d4ed8', topAccent: '#facc15', pantsColor: '#1e3a8a', shoesColor: '#f8fafc',
    hair: 'braids', hairColor: '#111116', facialHair: 'goatee',
    eyewear: 'shades', accessory: 'goldMedallion',
  },
  ramsay: {
    build: 'athletic', skin: 'fair', outfit: 'chefCoat',
    topColor: '#f8fafc', topAccent: '#dc2626', pantsColor: '#1f2937', shoesColor: '#111827',
    hair: 'spikyBlonde', hairColor: '#f5d061', browStyle: 'angry',
    accessory: 'chefButtons',
  },
  trump: {
    build: 'titan', skin: 'orangeTan', outfit: 'suitTie',
    topColor: '#172554', topAccent: '#ffffff', tieColor: '#dc2626', tieLong: true,
    pantsColor: '#172554', shoesColor: '#111318',
    hair: 'trumpHair', hairColor: '#facc15', headwear: 'magaCap',
  },
  jensen: {
    build: 'athletic', skin: 'warmTan', outfit: 'leatherJacket',
    topColor: '#18181b', topAccent: '#76b900', pantsColor: '#1c1e24', shoesColor: '#111115',
    hair: 'swept', hairColor: '#cbd5e1', eyewear: 'glasses',
  },
  santa: {
    build: 'titan', skin: 'fair', outfit: 'santaSuit',
    topColor: '#dc2626', topAccent: '#f8fafc', pantsColor: '#b91c1c', shoesColor: '#111115',
    hair: 'santa', hairColor: '#f8fafc', headwear: 'santaHat', facialHair: 'santaBeard',
  },
  putin: {
    build: 'athletic', skin: 'pale', outfit: 'judoGi',
    topColor: '#f8fafc', topAccent: '#111115', pantsColor: '#f1f5f9', shoesColor: '#f8d2b4',
    hair: 'receding', hairColor: '#c4b59a', browStyle: 'stern',
  },
  taylor: {
    build: 'slimFemale', skin: 'pale', outfit: 'stageGlam',
    topColor: '#f43f5e', topAccent: '#fde047', pantsColor: '#db2777', shoesColor: '#e2e8f0',
    hair: 'blondeBangs', hairColor: '#f3d078', lipstick: '#e11d48',
  },
  aoc: {
    build: 'slimFemale', skin: 'olive', outfit: 'blazerFemale',
    topColor: '#f8fafc', topAccent: '#0ea5e9', pantsColor: '#e2e8f0', shoesColor: '#1e293b',
    hair: 'longDark', hairColor: '#1f1612', lipstick: '#dc2626', accessory: 'goldHoops',
  },
  lebron: {
    build: 'tall', skin: 'deepBrown', outfit: 'basketballKit',
    topColor: '#eab308', topAccent: '#7e22ce', jerseyNum: '23', pantsColor: '#eab308', shoesColor: '#7e22ce',
    hair: 'shortFade', hairColor: '#111115', facialHair: 'fullBeard', headwear: 'headband',
  },

  // === AI & TECH ===
  elon: {
    build: 'athletic', skin: 'pale', outfit: 'bomberTech',
    topColor: '#18181b', topAccent: '#f97316', pantsColor: '#1e293b', shoesColor: '#0f172a',
    hair: 'slicked', hairColor: '#4a3728',
  },
  sam: {
    build: 'athletic', skin: 'fair', outfit: 'hoodieTech',
    topColor: '#334155', topAccent: '#10b981', pantsColor: '#1e293b', shoesColor: '#e2e8f0',
    hair: 'curlyShort', hairColor: '#6b4c35',
  },
  dario: {
    build: 'athletic', skin: 'fair', outfit: 'bomberTech',
    topColor: '#292524', topAccent: '#d97706', pantsColor: '#1c1917', shoesColor: '#292524',
    hair: 'fluffyCurly', hairColor: '#2d221c',
  },
  demis: {
    build: 'athletic', skin: 'olive', outfit: 'suitTie',
    topColor: '#1e293b', topAccent: '#38bdf8', tieColor: '#0284c7', pantsColor: '#1e293b', shoesColor: '#0f172a',
    hair: 'shortPart', hairColor: '#27272a',
  },
  sundar: {
    build: 'athletic', skin: 'brown', outfit: 'bomberTech',
    topColor: '#1e3a8a', topAccent: '#facc15', pantsColor: '#1f2937', shoesColor: '#111827',
    hair: 'shortPart', hairColor: '#18181b', facialHair: 'stubble', eyewear: 'glasses',
  },
  zuck: {
    build: 'athletic', skin: 'pale', outfit: 'sleevelessMuscle',
    topColor: '#18181b', topAccent: '#3b82f6', pantsColor: '#1e293b', shoesColor: '#3b82f6',
    hair: 'curlyTop', hairColor: '#6d4c3d', accessory: 'goldChain',
  },
  satya: {
    build: 'athletic', skin: 'brown', outfit: 'hoodieTech',
    topColor: '#0f172a', topAccent: '#00a4ef', pantsColor: '#1e293b', shoesColor: '#111827',
    hair: 'bald', hairColor: '#18181b', eyewear: 'glasses',
  },
  timcook: {
    build: 'tall', skin: 'fair', outfit: 'bomberTech',
    topColor: '#334155', topAccent: '#e2e8f0', pantsColor: '#1e293b', shoesColor: '#0f172a',
    hair: 'shortPart', hairColor: '#e2e8f0', eyewear: 'glasses',
  },
  bezos: {
    build: 'athletic', skin: 'warmTan', outfit: 'sleevelessMuscle',
    topColor: '#1e293b', topAccent: '#ff9900', pantsColor: '#0f172a', shoesColor: '#1e293b',
    hair: 'bald', hairColor: '#18181b', eyewear: 'shades',
  },
  durov: {
    build: 'athletic', skin: 'pale', outfit: 'sleevelessMuscle',
    topColor: '#09090b', topAccent: '#38bdf8', pantsColor: '#09090b', shoesColor: '#18181b',
    hair: 'slicked', hairColor: '#1c1917',
  },
  mensch: {
    build: 'athletic', skin: 'fair', outfit: 'bomberTech',
    topColor: '#1e293b', topAccent: '#f97316', pantsColor: '#18181b', shoesColor: '#f8fafc',
    hair: 'shortPart', hairColor: '#4a3728', facialHair: 'stubble',
  },

  // === EXECUTIVE & CABINET ===
  vance: {
    build: 'athletic', skin: 'fair', outfit: 'suitTie',
    topColor: '#1e293b', topAccent: '#ffffff', tieColor: '#dc2626', pantsColor: '#1e293b', shoesColor: '#0f172a',
    hair: 'shortPart', hairColor: '#3f2a1d', facialHair: 'fullBeard',
  },
  rubio: {
    build: 'athletic', skin: 'olive', outfit: 'suitTie',
    topColor: '#1e3a8a', topAccent: '#ffffff', tieColor: '#2563eb', pantsColor: '#1e3a8a', shoesColor: '#111827',
    hair: 'shortPart', hairColor: '#1f1a17',
  },
  rfkjr: {
    build: 'titan', skin: 'warmTan', outfit: 'sleevelessMuscle',
    topColor: '#e2e8f0', topAccent: '#16a34a', pantsColor: '#2563eb', shoesColor: '#78350f',
    hair: 'swept', hairColor: '#d1d5db',
  },
  bessent: {
    build: 'tall', skin: 'fair', outfit: 'suitTie',
    topColor: '#1f2937', topAccent: '#ffffff', tieColor: '#10b981', pantsColor: '#1f2937', shoesColor: '#0f172a',
    hair: 'shortPart', hairColor: '#cbd5e1', eyewear: 'glasses',
  },
  hegseth: {
    build: 'athletic', skin: 'warmTan', outfit: 'tactical',
    topColor: '#1e293b', topAccent: '#dc2626', pantsColor: '#334155', shoesColor: '#111827',
    hair: 'slicked', hairColor: '#4a3525',
  },
  mcmahon: {
    build: 'slimFemale', skin: 'fair', outfit: 'blazerFemale',
    topColor: '#dc2626', topAccent: '#facc15', pantsColor: '#1e293b', shoesColor: '#0f172a',
    hair: 'shortBlonde', hairColor: '#f3d078', lipstick: '#e11d48',
  },
  lina: {
    build: 'slimFemale', skin: 'olive', outfit: 'blazerFemale',
    topColor: '#1d4ed8', topAccent: '#facc15', pantsColor: '#1e3a8a', shoesColor: '#0f172a',
    hair: 'longDark', hairColor: '#18181b',
  },

  // === CONGRESS ===
  bernie: {
    build: 'compact', skin: 'pale', outfit: 'bomberTech',
    topColor: '#57534e', topAccent: '#93c5fd', pantsColor: '#292524', shoesColor: '#1c1917',
    hair: 'wildWhite', hairColor: '#f1f5f9', eyewear: 'glasses',
  },
  johnson: {
    build: 'athletic', skin: 'fair', outfit: 'suitTie',
    topColor: '#172554', topAccent: '#ffffff', tieColor: '#dc2626', pantsColor: '#172554', shoesColor: '#0f172a',
    hair: 'shortPart', hairColor: '#5c4033', eyewear: 'glasses',
  },
  schumer: {
    build: 'compact', skin: 'fair', outfit: 'suitTie',
    topColor: '#334155', topAccent: '#ffffff', tieColor: '#3b82f6', pantsColor: '#334155', shoesColor: '#0f172a',
    hair: 'receding', hairColor: '#e2e8f0', eyewear: 'glasses',
  },
  jeffries: {
    build: 'tall', skin: 'deepBrown', outfit: 'suitTie',
    topColor: '#1e3a8a', topAccent: '#ffffff', tieColor: '#2563eb', pantsColor: '#1e3a8a', shoesColor: '#0f172a',
    hair: 'bald', hairColor: '#111115', facialHair: 'goatee',
  },
  vivek: {
    build: 'athletic', skin: 'brown', outfit: 'suitTie',
    topColor: '#0f172a', topAccent: '#ffffff', tieColor: '#f97316', pantsColor: '#0f172a', shoesColor: '#09090b',
    hair: 'highPompadour', hairColor: '#111115',
  },
  andrew: {
    build: 'athletic', skin: 'warmTan', outfit: 'suitTie',
    topColor: '#1e3a8a', topAccent: '#ffffff', tieColor: null, pantsColor: '#1e293b', shoesColor: '#0f172a',
    hair: 'shortPart', hairColor: '#18181b', headwear: 'mathCap',
  },

  // === SUPREME COURT (ALL 9 JUSTICES IN JUDICIAL ROBES!) ===
  roberts:   { build: 'athletic', skin: 'fair', outfit: 'judgeRobe', topColor: '#111318', topAccent: '#f8fafc', pantsColor: '#111318', shoesColor: '#09090b', hair: 'shortPart', hairColor: '#cbd5e1' },
  thomas:    { build: 'titan', skin: 'deepBrown', outfit: 'judgeRobe', topColor: '#111318', topAccent: '#f8fafc', pantsColor: '#111318', shoesColor: '#09090b', hair: 'shortFade', hairColor: '#94a3b8' },
  alito:     { build: 'compact', skin: 'fair', outfit: 'judgeRobe', topColor: '#111318', topAccent: '#f8fafc', pantsColor: '#111318', shoesColor: '#09090b', hair: 'shortPart', hairColor: '#cbd5e1' },
  sotomayor: { build: 'slimFemale', skin: 'olive', outfit: 'judgeRobe', topColor: '#111318', topAccent: '#f8fafc', pantsColor: '#111318', shoesColor: '#09090b', hair: 'bobDark', hairColor: '#271c19', accessory: 'goldHoops' },
  kagan:     { build: 'slimFemale', skin: 'fair', outfit: 'judgeRobe', topColor: '#111318', topAccent: '#f8fafc', pantsColor: '#111318', shoesColor: '#09090b', hair: 'bobDark', hairColor: '#4a3525' },
  gorsuch:   { build: 'tall', skin: 'fair', outfit: 'judgeRobe', topColor: '#111318', topAccent: '#f8fafc', pantsColor: '#111318', shoesColor: '#09090b', hair: 'shortPart', hairColor: '#e2e8f0' },
  kavanaugh: { build: 'athletic', skin: 'fair', outfit: 'judgeRobe', topColor: '#111318', topAccent: '#f8fafc', pantsColor: '#111318', shoesColor: '#09090b', hair: 'shortPart', hairColor: '#94a3b8' },
  barrett:   { build: 'slimFemale', skin: 'fair', outfit: 'judgeRobe', topColor: '#111318', topAccent: '#f8fafc', pantsColor: '#111318', shoesColor: '#09090b', hair: 'longBrown', hairColor: '#4a3525' },
  jackson:   { build: 'slimFemale', skin: 'deepBrown', outfit: 'judgeRobe', topColor: '#111318', topAccent: '#f8fafc', pantsColor: '#111318', shoesColor: '#09090b', hair: 'braids', hairColor: '#18181b', eyewear: 'glasses' },

  // === SPORTS & BARSTOOL ===
  portnoy: {
    build: 'athletic', skin: 'warmTan', outfit: 'hoodieTech',
    topColor: '#dc2626', topAccent: '#ffffff', pantsColor: '#1e293b', shoesColor: '#f8fafc',
    hair: 'shortPart', hairColor: '#5c4033', facialHair: 'stubble',
  },
  bigcat: {
    build: 'stocky', skin: 'fair', outfit: 'hoodieTech',
    topColor: '#1e3a8a', topAccent: '#f97316', pantsColor: '#1e293b', shoesColor: '#f8fafc',
    hair: 'shortPart', hairColor: '#3f2a1d', facialHair: 'mustache',
  },
  shaq: {
    build: 'titan', skin: 'deepBrown', outfit: 'basketballKit',
    topColor: '#7e22ce', topAccent: '#facc15', jerseyNum: '34', pantsColor: '#7e22ce', shoesColor: '#111827',
    hair: 'bald', hairColor: '#111115', facialHair: 'goatee',
  },
  barkley: {
    build: 'titan', skin: 'deepBrown', outfit: 'suitTie',
    topColor: '#334155', topAccent: '#ffffff', tieColor: '#f97316', pantsColor: '#1f2937', shoesColor: '#111827',
    hair: 'bald', hairColor: '#111115',
  },
  kelce: {
    build: 'tall', skin: 'fair', outfit: 'basketballKit',
    topColor: '#dc2626', topAccent: '#facc15', jerseyNum: '87', pantsColor: '#f8fafc', shoesColor: '#dc2626',
    hair: 'shortFade', hairColor: '#4a3525', facialHair: 'fullBeard',
  },
  haaland: {
    build: 'tall', skin: 'pale', outfit: 'soccerKit',
    topColor: '#38bdf8', topAccent: '#ffffff', jerseyNum: '9', pantsColor: '#f8fafc', shoesColor: '#38bdf8',
    hair: 'blondeBun', hairColor: '#fde047',
  },

  // === WORLD LEADERS ===
  xijinping: {
    build: 'stocky', skin: 'warmTan', outfit: 'maoSuit',
    topColor: '#1e293b', topAccent: '#ef4444', pantsColor: '#1e293b', shoesColor: '#0f172a',
    hair: 'slicked', hairColor: '#18181b',
  },
  kimjongun: {
    build: 'stocky', skin: 'fair', outfit: 'maoSuit',
    topColor: '#18181b', topAccent: '#ef4444', pantsColor: '#18181b', shoesColor: '#09090b',
    hair: 'flatTop', hairColor: '#111115',
  },
  soleimani: {
    build: 'compact', skin: 'olive', outfit: 'tactical',
    topColor: '#4d5d42', topAccent: '#dc2626', pantsColor: '#3b4733', shoesColor: '#1c1917',
    hair: 'shortPart', hairColor: '#cbd5e1', facialHair: 'fullBeard', headwear: 'generalCap',
  },
  netanyahu: {
    build: 'stocky', skin: 'fair', outfit: 'suitTie',
    topColor: '#172554', topAccent: '#ffffff', tieColor: '#2563eb', pantsColor: '#172554', shoesColor: '#0f172a',
    hair: 'swept', hairColor: '#cbd5e1',
  },
  mbs: {
    build: 'tall', skin: 'olive', outfit: 'thobe',
    topColor: '#f8fafc', topAccent: '#facc15', pantsColor: '#e2e8f0', shoesColor: '#78350f',
    hair: 'shortPart', hairColor: '#18181b', facialHair: 'fullBeard', headwear: 'ghutra',
  },
  erdogan: {
    build: 'tall', skin: 'olive', outfit: 'suitTie',
    topColor: '#1e293b', topAccent: '#ffffff', tieColor: '#dc2626', pantsColor: '#1e293b', shoesColor: '#0f172a',
    hair: 'shortPart', hairColor: '#cbd5e1', facialHair: 'mustache',
  },
  lula: {
    build: 'stocky', skin: 'warmTan', outfit: 'suitTie',
    topColor: '#1f2937', topAccent: '#ffffff', tieColor: '#16a34a', pantsColor: '#1f2937', shoesColor: '#0f172a',
    hair: 'shortPart', hairColor: '#e2e8f0', facialHair: 'fullBeard',
  },
  zelenskyy: {
    build: 'compact', skin: 'fair', outfit: 'tactical',
    topColor: '#3f5a36', topAccent: '#facc15', pantsColor: '#2d3b27', shoesColor: '#1c1917',
    hair: 'shortFade', hairColor: '#2d221c', facialHair: 'stubble',
  },
  macron: {
    build: 'athletic', skin: 'fair', outfit: 'suitTie',
    topColor: '#172554', topAccent: '#ffffff', tieColor: '#1e3a8a', pantsColor: '#172554', shoesColor: '#0f172a',
    hair: 'shortPart', hairColor: '#4a3525',
  },
  modi: {
    build: 'stocky', skin: 'brown', outfit: 'kurta',
    topColor: '#f97316', topAccent: '#f8fafc', pantsColor: '#f8fafc', shoesColor: '#78350f',
    hair: 'shortPart', hairColor: '#f1f5f9', facialHair: 'fullBeard', eyewear: 'glasses',
  },
  milei: {
    build: 'athletic', skin: 'fair', outfit: 'leatherJacket',
    topColor: '#18181b', topAccent: '#38bdf8', pantsColor: '#1e293b', shoesColor: '#0f172a',
    hair: 'wildMane', hairColor: '#3f2a1d',
  },
  starmer: {
    build: 'athletic', skin: 'fair', outfit: 'suitTie',
    topColor: '#1e293b', topAccent: '#ffffff', tieColor: '#dc2626', pantsColor: '#1e293b', shoesColor: '#0f172a',
    hair: 'swept', hairColor: '#cbd5e1',
  },
  meloni: {
    build: 'slimFemale', skin: 'fair', outfit: 'blazerFemale',
    topColor: '#1e3a8a', topAccent: '#f8fafc', pantsColor: '#1e3a8a', shoesColor: '#0f172a',
    hair: 'blondeBangs', hairColor: '#f3d078',
  },
  sheinbaum: {
    build: 'slimFemale', skin: 'olive', outfit: 'blazerFemale',
    topColor: '#881337', topAccent: '#f8fafc', pantsColor: '#1f2937', shoesColor: '#0f172a',
    hair: 'longDark', hairColor: '#18181b',
  },
  bukele: {
    build: 'athletic', skin: 'olive', outfit: 'bomberTech',
    topColor: '#111827', topAccent: '#f59e0b', pantsColor: '#1e293b', shoesColor: '#f8fafc',
    hair: 'shortFade', hairColor: '#18181b', facialHair: 'fullBeard', headwear: 'backwardsCap',
  },
  vonderleyen: {
    build: 'slimFemale', skin: 'pale', outfit: 'blazerFemale',
    topColor: '#1d4ed8', topAccent: '#facc15', pantsColor: '#1e3a8a', shoesColor: '#0f172a',
    hair: 'shortBlonde', hairColor: '#f3d078',
  },
  carney: {
    build: 'athletic', skin: 'fair', outfit: 'suitTie',
    topColor: '#1e293b', topAccent: '#ffffff', tieColor: '#dc2626', pantsColor: '#1e293b', shoesColor: '#0f172a',
    hair: 'shortPart', hairColor: '#cbd5e1',
  },

  // === WORLD SPORTS & GLOBAL CELEBRITIES ===
  messi: {
    build: 'compact', skin: 'olive', outfit: 'soccerKit',
    topColor: '#38bdf8', topAccent: '#ffffff', jerseyNum: '10', pantsColor: '#0f172a', shoesColor: '#facc15',
    hair: 'shortPart', hairColor: '#3f2a1d', facialHair: 'stubble',
  },
  ronaldo: {
    build: 'athletic', skin: 'warmTan', outfit: 'soccerKit',
    topColor: '#dc2626', topAccent: '#16a34a', jerseyNum: '7', pantsColor: '#166534', shoesColor: '#facc15',
    hair: 'spikyDark', hairColor: '#18181b',
  },
  ohtani: {
    build: 'tall', skin: 'fair', outfit: 'baseballKit',
    topColor: '#f8fafc', topAccent: '#1d4ed8', jerseyNum: '17', pantsColor: '#f8fafc', shoesColor: '#1d4ed8',
    hair: 'shortPart', hairColor: '#18181b', headwear: 'baseballCap',
  },
  mbappe: {
    build: 'athletic', skin: 'deepBrown', outfit: 'soccerKit',
    topColor: '#1d4ed8', topAccent: '#ef4444', jerseyNum: '10', pantsColor: '#1e3a8a', shoesColor: '#f8fafc',
    hair: 'shortFade', hairColor: '#111115',
  },
  djokovic: {
    build: 'tall', skin: 'olive', outfit: 'tennisKit',
    topColor: '#16a34a', topAccent: '#ffffff', pantsColor: '#f8fafc', shoesColor: '#16a34a',
    hair: 'shortFade', hairColor: '#18181b',
  },
  verstappen: {
    build: 'athletic', skin: 'pale', outfit: 'racingSuit',
    topColor: '#1e3a8a', topAccent: '#f97316', pantsColor: '#172554', shoesColor: '#f97316',
    hair: 'shortPart', hairColor: '#a16207',
  },
  wemby: {
    build: 'lanky', skin: 'deepBrown', outfit: 'basketballKit',
    topColor: '#18181b', topAccent: '#cbd5e1', jerseyNum: '1', pantsColor: '#18181b', shoesColor: '#f8fafc',
    hair: 'shortFade', hairColor: '#111115',
  },
  mcgregor: {
    build: 'athletic', skin: 'fair', outfit: 'sleevelessMuscle',
    topColor: '#166534', topAccent: '#facc15', pantsColor: '#14532d', shoesColor: '#f8d2b4',
    hair: 'shortFade', hairColor: '#92400e', facialHair: 'fullBeard', tattoo: 'chest',
  },
  bolt: {
    build: 'tall', skin: 'deepBrown', outfit: 'trackKit',
    topColor: '#facc15', topAccent: '#16a34a', pantsColor: '#166534', shoesColor: '#facc15',
    hair: 'shortFade', hairColor: '#111115',
  },
  caitlin: {
    build: 'slimFemale', skin: 'fair', outfit: 'basketballKit',
    topColor: '#dc2626', topAccent: '#facc15', jerseyNum: '22', pantsColor: '#dc2626', shoesColor: '#f8fafc',
    hair: 'ponytail', hairColor: '#5c4033',
  },
  mrbeast: {
    build: 'tall', skin: 'fair', outfit: 'hoodieTech',
    topColor: '#0284c7', topAccent: '#ec4899', pantsColor: '#1e293b', shoesColor: '#0284c7',
    hair: 'shortPart', hairColor: '#5c4033', facialHair: 'goatee',
  },
  jackie: {
    build: 'athletic', skin: 'warmTan', outfit: 'judoGi',
    topColor: '#dc2626', topAccent: '#facc15', pantsColor: '#18181b', shoesColor: '#111115',
    hair: 'shortPart', hairColor: '#18181b',
  },
  badbunny: {
    build: 'athletic', skin: 'olive', outfit: 'paisleyJersey',
    topColor: '#ec4899', topAccent: '#facc15', pantsColor: '#1e1b4b', shoesColor: '#f8fafc',
    hair: 'curlyShort', hairColor: '#18181b', eyewear: 'shades', facialHair: 'stubble',
  },
  jungkook: {
    build: 'athletic', skin: 'pale', outfit: 'bomberTech',
    topColor: '#312e81', topAccent: '#c084fc', pantsColor: '#18181b', shoesColor: '#09090b',
    hair: 'kpopPart', hairColor: '#18181b',
  },
  shakira: {
    build: 'slimFemale', skin: 'warmTan', outfit: 'stageGlam',
    topColor: '#eab308', topAccent: '#ef4444', pantsColor: '#b45309', shoesColor: '#facc15',
    hair: 'wavyBlonde', hairColor: '#eab308', lipstick: '#e11d48',
  },
};

export function getAppearance(fighterDef) {
  return APPEARANCE_PROFILES[fighterDef.id] || {
    build: 'athletic',
    skin: 'fair',
    outfit: 'suitTie',
    topColor: fighterDef.palette?.primary || '#1e293b',
    topAccent: fighterDef.palette?.accent || '#facc15',
    tieColor: fighterDef.palette?.accent || '#dc2626',
    pantsColor: fighterDef.palette?.secondary || '#111827',
    shoesColor: '#09090b',
    hair: 'shortPart',
    hairColor: '#3f2a1d',
  };
}
