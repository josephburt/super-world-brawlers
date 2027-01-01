// Asset Preloader for 16-Bit SNES Stages, Fighter Sprite Strips & Portraits

const STAGE_KEYS = [
  'dallas_l5', 'dallas_l4', 'dallas_l3', 'dallas_l2', 'dallas_l1', 'dallas_l0',
  'dc_lincoln',
  'hoover_crest', 'hoover_spillway', 'hoover_turbine',
  'yellowstone',
  'grand_canyon', 'grand_canyon_floor',
  'golden_gate', 'golden_gate_fog',
  // Stream D unique landmarks (World Tour + polar) — painted 1536x864, no hue-rotate clones
  'paris_l2', 'paris_l1', 'paris_l0',
  'rome_l1', 'rome_l0',
  'times_l1', 'times_l0',
  'tokyo_l3', 'tokyo_l2', 'tokyo_l1', 'tokyo_l0',
  'giza_l0',
  'dubai_l3', 'dubai_l2', 'dubai_l1', 'dubai_l0',
  'north_pole_l1', 'north_pole_l0',
  'antarctica_l1', 'antarctica_l0',
];

const FIGHTER_IDS = [
  'elon', 'sam', 'zuck', 'jensen',
  'aoc', 'vivek', 'andrew', 'lina',
  'lebron', 'snoop', 'therock', 'taylor', 'trump', 'santa',
  'ramsay', 'putin',
  'messi', 'ronaldo', 'kimjongun', 'xijinping',
];

export const ASSETS = {
  stages: {},
  fighters: {},
  portraits: {},
  ready: false,
  loaded: 0,
  total: 0,
  failed: 0,
  failedKeys: [],
};

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function preloadAllAssets(onProgress = null) {
  const jobs = [];
  const total = STAGE_KEYS.length + FIGHTER_IDS.length * 2;
  ASSETS.loaded = 0;
  ASSETS.total = total;
  ASSETS.failed = 0;
  ASSETS.failedKeys = [];

  const emitProgress = () => {
    if (typeof onProgress === 'function') {
      onProgress({
        loaded: ASSETS.loaded,
        total: ASSETS.total,
        failed: ASSETS.failed,
        failedKeys: ASSETS.failedKeys,
      });
    }
  };

  emitProgress();

  const track = (key, src, onSuccess) =>
    loadImage(src).then((img) => {
      if (img) {
        onSuccess(img);
      } else {
        ASSETS.failed += 1;
        ASSETS.failedKeys.push(key);
      }
      ASSETS.loaded += 1;
      emitProgress();
    });

  for (const key of STAGE_KEYS) {
    jobs.push(
      track(`stage:${key}`, `./assets/stages/${key}.png`, (img) => {
        ASSETS.stages[key] = img;
      })
    );
  }

  for (const id of FIGHTER_IDS) {
    jobs.push(
      track(`fighter:${id}`, `./assets/fighters/${id}.png`, (img) => {
        ASSETS.fighters[id] = img;
      })
    );
    jobs.push(
      track(`portrait:${id}`, `./assets/fighters/${id}_portrait.png`, (img) => {
        ASSETS.portraits[id] = img;
      })
    );
  }

  await Promise.all(jobs);
  ASSETS.ready = true;
  return ASSETS;
}
