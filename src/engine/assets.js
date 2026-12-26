// Asset Preloader for 16-Bit SNES Stages, Fighter Sprite Strips & Portraits

const STAGE_KEYS = [
  'dallas_l5', 'dallas_l4', 'dallas_l3', 'dallas_l2', 'dallas_l1', 'dallas_l0',
  'dc_lincoln',
  'hoover_crest', 'hoover_spillway', 'hoover_turbine',
  'yellowstone',
  'grand_canyon', 'grand_canyon_floor',
  'golden_gate', 'golden_gate_fog',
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
};

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function preloadAllAssets() {
  const jobs = [];

  for (const key of STAGE_KEYS) {
    jobs.push(
      loadImage(`./assets/stages/${key}.png`).then((img) => {
        if (img) ASSETS.stages[key] = img;
      })
    );
  }

  for (const id of FIGHTER_IDS) {
    jobs.push(
      loadImage(`./assets/fighters/${id}.png`).then((img) => {
        if (img) ASSETS.fighters[id] = img;
      })
    );
    jobs.push(
      loadImage(`./assets/fighters/${id}_portrait.png`).then((img) => {
        if (img) ASSETS.portraits[id] = img;
      })
    );
  }

  await Promise.all(jobs);
  ASSETS.ready = true;
  return ASSETS;
}
