// SUPER WORLD BRAWLERS — Main Game Orchestrator, 60 Hz Sim Loop & UI Integration

import '@fontsource/pixelify-sans/latin-600.css';
import '@fontsource/pixelify-sans/latin-700.css';
import '@fontsource/silkscreen/latin-400.css';
import '@fontsource/silkscreen/latin-700.css';
import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import '@fontsource/chakra-petch/latin-700-italic.css';
import './style.css';
import {
  GAME_W, GAME_H, GROUND_Y, VISUAL_MODES, VISUAL_MODE_LABELS,
} from './engine/constants.js';
import { ASSETS, preloadAllAssets } from './engine/assets.js';
import { RetroAudio } from './engine/audio.js';
import { InputManager } from './engine/input.js';
import { ParticleSystem } from './engine/particles.js';
import { Camera } from './engine/camera.js';
import { MatchEngine } from './engine/combat.js';
import { NetplaySession } from './engine/netplay.js';
import { HD2DDioramaRenderer } from './engine/hd2dDiorama.js';
import { ROSTER } from './fighters/roster.js';
import {
  drawFighter, drawFighterCombatEffects, drawProjectile, getFighterPortraitCanvas,
  renderFighterPixelCanvas,
} from './fighters/spriteRenderer.js';
import { STAGES, StageController } from './stages/stages.js';
import { MatchHudController } from './ui/hud.js';
import { MenuUIController } from './ui/menus.js';

const webglCanvas = document.getElementById('hd2d-webgl-canvas');
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const glowCanvas = document.getElementById('glow-canvas');
const glowCtx = glowCanvas.getContext('2d');
const screenFrame = document.getElementById('screen-frame');
const uiOverlay = document.getElementById('ui-overlay');
const gamepadStatus = document.getElementById('gamepad-status');
const perfDebugEl = document.getElementById('perf-debug');

ctx.imageSmoothingEnabled = false;
glowCtx.imageSmoothingEnabled = false;

let hd2d = null;
let hd2dInitError = '';
let lastHd2dStageKey = '';
try {
  if (webglCanvas) {
    hd2d = new HD2DDioramaRenderer(webglCanvas);
  }
} catch (err) {
  console.warn('HD2DDioramaRenderer init failed, falling back to 2D:', err);
  hd2dInitError = err?.message || 'WebGL context unavailable';
  hd2d = null;
}

function syncHd2dStage(stageCtrl) {
  if (!hd2d?.ready || !stageCtrl?.def) return;
  const key = `${stageCtrl.def.id}:${stageCtrl.layerIndex ?? 0}`;
  if (key !== lastHd2dStageKey) {
    lastHd2dStageKey = key;
    hd2d.setStage(stageCtrl.def, stageCtrl.layerIndex ?? 0);
  }
}

const audio = new RetroAudio();
const input = new InputManager();
const particles = new ParticleSystem();
const camera = new Camera();
const netplay = new NetplaySession();

const appState = {
  screen: 'loading', // 'loading' | 'demo' | 'title' | 'char_select' | 'stage_select' | 'online_lobby' | 'match'
  mode: 'arcade', // 'arcade' | 'versus_cpu' | 'versus_2p' | 'training' | 'online_host' | 'online_guest'
  aiLevel: 2,
  menuIdx: 0,
  demoTimer: 0,
  titleIdleFrames: 0,
  demoCycleIdx: 0,

  p1Idx: 0, // Elon
  p2Idx: 34, // LeBron
  p1Alt: false,
  p2Alt: false,
  selectingPlayer: 0,
  charCategory: 'ALL',
  charSearch: '',

  stageIdx: 0, // Dallas High Five!
  stageRegion: 'ALL',
  stageViewMode: 'map', // 'map' (Interactive World Map) | 'grid'

  arcadeQueue: [],
  arcadeStageIdx: 0,

  visualModeIdx: 0, // 0 = hd2d (HIGH), 1 = crt (SD 16-BIT), 2 = raw (LOW)
  showPadOverlay: false,
  paused: false,
  showControlsModal: false,
  showGuideModal: false,
  showSoundTest: false,
  guideTab: 'roster',
  guideRosterFilter: 'ALL',
  guideSearch: '',
  survivalStreak: 0,
  bestSurvival: Number(localStorage.getItem('ww_best_survival') || '0'),
  survivalCarryHp: null,

  bootProgress: { loaded: 0, total: 55, failed: 0 },
  bootError: '',
  systemNotice: hd2dInitError ? { kind: 'warn', text: `HD-2D WebGL unavailable (${hd2dInitError}) — 2D fallback active.` } : null,

  // Floating HD-2D atmospheric light motes / bokeh dust
  hd2dMotes: Array.from({ length: 28 }, (_, i) => ({
    x: (i * 47) % 640,
    y: (i * 29) % 320,
    vx: 0.14 + (i % 4) * 0.06,
    vy: -0.08 - (i % 3) * 0.05,
    size: 1.5 + (i % 3) * 1.1,
    phase: i * 0.7,
  })),

  onlineMsg: 'Generate a 1v1 invite code and send it to a friend, or paste their code to join.',
  onlineGeneratedCode: '',
  onlineBusy: false,
  onlineKind: 'idle',

  match: null,
  bgStagePreview: new StageController(STAGES[0]),
  globalFrame: 0,
  showPerfDebug: true,
};

// Wire WebRTC Online 1v1 connection callbacks
netplay.onConnected = () => {
  appState.onlineBusy = false;
  appState.onlineKind = 'connected';
  appState.onlineMsg = `CONNECTED! P2P 1v1 LINK ACTIVE (${netplay.role.toUpperCase()})`;
  audio.sfx('victoryFanfare');
  if (netplay.role === 'host') {
    appState.mode = 'online_host';
    netplay.sendMatchConfig(appState.p1Idx, appState.p2Idx, appState.stageIdx);
    startMatch();
  } else {
    appState.mode = 'online_guest';
    renderStaticUI();
  }
};

netplay.onMatchConfig = (cfg) => {
  appState.p1Idx = cfg.p1Idx ?? 0;
  appState.p2Idx = cfg.p2Idx ?? 1;
  appState.stageIdx = cfg.stageIdx ?? 0;
  appState.mode = 'online_guest';
  startMatch();
};

// === Bottom Cabinet Toolbar Controls ===
document.getElementById('btn-visual').addEventListener('click', () => {
  audio.unlock();
  audio.sfx('menuMove');
  appState.visualModeIdx = (appState.visualModeIdx + 1) % VISUAL_MODES.length;
  const m = VISUAL_MODES[appState.visualModeIdx];
  screenFrame.className = `mode-${m}`;
  hd2d?.setQuality(m);
  document.getElementById('btn-visual').textContent = VISUAL_MODE_LABELS[m];
});

document.getElementById('btn-audio').addEventListener('click', () => {
  audio.unlock();
  const on = audio.toggle();
  const btn = document.getElementById('btn-audio');
  btn.textContent = on ? 'AUDIO: ON' : 'AUDIO: OFF';
  btn.classList.toggle('is-on', on);
  btn.classList.toggle('is-off', !on);
  if (appState.showSoundTest) renderStaticUI();
});

document.getElementById('btn-soundtest')?.addEventListener('click', () => {
  audio.unlock();
  audio.sfx('menuConfirm');
  appState.showSoundTest = !appState.showSoundTest;
  appState.showGuideModal = false;
  appState.showControlsModal = false;
  if (appState.screen === 'match') appState.paused = appState.showSoundTest;
  renderStaticUI();
});

document.getElementById('btn-pad-vis').addEventListener('click', () => {
  audio.unlock();
  audio.sfx('menuMove');
  appState.showPadOverlay = !appState.showPadOverlay;
  const btn = document.getElementById('btn-pad-vis');
  btn.textContent = appState.showPadOverlay ? 'SNES PAD: ON' : 'SNES PAD: OFF';
  btn.classList.toggle('is-on', appState.showPadOverlay);
  if (appState.screen === 'match' || appState.screen === 'demo') updateMatchHUD();
});

document.getElementById('btn-guide')?.addEventListener('click', () => {
  audio.unlock();
  audio.sfx('menuConfirm');
  appState.showGuideModal = !appState.showGuideModal;
  appState.showControlsModal = false;
  appState.showSoundTest = false;
  if (appState.screen === 'match') appState.paused = appState.showGuideModal;
  renderStaticUI();
});

document.getElementById('btn-movelist').addEventListener('click', () => {
  audio.unlock();
  audio.sfx('menuConfirm');
  appState.showControlsModal = !appState.showControlsModal;
  appState.showGuideModal = false;
  appState.showSoundTest = false;
  if (appState.screen === 'match') appState.paused = appState.showControlsModal;
  renderStaticUI();
});

document.getElementById('btn-fullscreen').addEventListener('click', () => {
  const el = document.getElementById('cabinet');
  if (!document.fullscreenElement) el.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
});

window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', (e) => {
  if (e.code === 'F3' || e.code === 'Backquote') {
    e.preventDefault();
    appState.showPerfDebug = !appState.showPerfDebug;
    if (perfDebugEl) perfDebugEl.hidden = !appState.showPerfDebug;
  }
});

// === Mode & Match Launchers ===
const TITLE_OPTIONS = [
  { id: 'arcade', label: 'WORLD TOUR (1P LADDER)', tag: '10 STAGES • AI LV.1→6' },
  { id: 'survival', label: 'ENDLESS SURVIVAL', tag: `BEST STREAK: ${Number(localStorage.getItem('ww_best_survival') || '0')}` },
  { id: 'versus_cpu', label: 'VERSUS CPU', tag: `${ROSTER.length} FIGHTERS • ${STAGES.length} STAGES` },
  { id: 'versus_2p', label: '2P LOCAL VERSUS', tag: '2 PADS OR KB' },
  { id: 'online', label: 'ONLINE 1v1 (CODE)', tag: 'P2P ROOM CODE' },
  { id: 'training', label: 'TRAINING DOJO', tag: 'SNES PAD + DECK TEST' },
];

function findIdxById(id) {
  const i = ROSTER.findIndex((f) => f.id === id);
  return i >= 0 ? i : 0;
}

function findStageIdx(id) {
  const i = STAGES.findIndex((s) => s.id === id);
  return i >= 0 ? i : 0;
}

function startAttractDemo() {
  const demos = [
    { p1: findIdxById('therock'), p2: findIdxById('ramsay'), stage: findStageIdx('dallas635') },
    { p1: findIdxById('trump'), p2: findIdxById('snoop'), stage: findStageIdx('dc_lincoln') },
    { p1: findIdxById('santa'), p2: findIdxById('putin'), stage: findStageIdx('north_pole') },
    { p1: findIdxById('jensen'), p2: findIdxById('elon'), stage: findStageIdx('hoover_dam') },
    { p1: findIdxById('messi'), p2: findIdxById('ronaldo'), stage: findStageIdx('antarctica') },
    { p1: findIdxById('lebron'), p2: findIdxById('taylor'), stage: findStageIdx('tokyo_shibuya') },
  ];
  const pick = demos[appState.demoCycleIdx % demos.length];
  appState.demoCycleIdx++;
  appState.screen = 'demo';
  appState.demoTimer = 0;
  appState.paused = false;
  appState.showControlsModal = false;
  appState.showGuideModal = false;
  appState.showSoundTest = false;

  const stageDef = STAGES[pick.stage];
  appState.match = new MatchEngine({
    p1Def: ROSTER[pick.p1],
    p2Def: ROSTER[pick.p2],
    p1Alt: false,
    p2Alt: false,
    stageCtrl: new StageController(stageDef),
    mode: 'demo',
    aiLevel: 4,
    audio,
    particles,
    camera,
  });
  appState.match.fighters[0].superMeter = 65;
  appState.match.fighters[1].superMeter = 65;
  syncHd2dStage(appState.match.stage);
  audio.playBGM(stageDef.bgm, 1.0);
  renderStaticUI();
}

function exitDemoToTitle() {
  audio.unlock();
  audio.sfx('menuConfirm');
  appState.screen = 'title';
  appState.titleIdleFrames = 0;
  appState.match = null;
  syncHd2dStage(appState.bgStagePreview);
  audio.playBGM('menu', 1.0);
  renderStaticUI();
}

function selectTitleMode(modeId) {
  audio.unlock();
  audio.sfx('menuConfirm');
  if (modeId === 'guide') {
    appState.showGuideModal = true;
    renderStaticUI();
    return;
  }
  if (modeId === 'online') {
    appState.screen = 'online_lobby';
    renderStaticUI();
    return;
  }
  appState.mode = modeId;
  appState.selectingPlayer = 0;
  input.setTwoPlayerMode(modeId === 'versus_2p');
  appState.screen = 'char_select';
  audio.playBGM('menu', 1.0);
  renderStaticUI();
}

function startMatch() {
  const p1Def = ROSTER[appState.p1Idx];
  const p2Def = ROSTER[appState.p2Idx];
  const sameChar = p1Def.id === p2Def.id;
  const stageDef = STAGES[appState.stageIdx];
  const stageCtrl = new StageController(stageDef);

  appState.paused = false;
  appState.showControlsModal = false;
  appState.showGuideModal = false;
  appState.showSoundTest = false;
  appState.screen = 'match';
  if (appState.mode === 'training') {
    appState.showPadOverlay = true;
    const padBtn = document.getElementById('btn-pad-vis');
    if (padBtn) {
      padBtn.textContent = 'SNES PAD: ON';
      padBtn.classList.add('is-on');
    }
  }

  appState.match = new MatchEngine({
    p1Def,
    p2Def,
    p1Alt: appState.p1Alt,
    p2Alt: sameChar ? !appState.p1Alt : appState.p2Alt,
    stageCtrl,
    mode: appState.mode,
    aiLevel: appState.aiLevel,
    audio,
    particles,
    camera,
  });

  audio.playBGM(stageDef.bgm, 1.0);
  audio.sfx('roundBell');
  syncHd2dStage(stageCtrl);
  renderStaticUI();
}

function startArcadeLadder() {
  // 10-Stage Global Progressive World Tour! Steps up AI from Lv.1 ROOKIE -> Lv.6 WORLD BOSS!
  const others = ROSTER.map((_, i) => i).filter((i) => i !== appState.p1Idx);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const tourStages = [
    'dc_lincoln', 'yellowstone', 'paris_eiffel', 'rome_colosseum',
    'times_square', 'tokyo_shibuya', 'giza_pyramids', 'hoover_dam',
    'dubai_burj', 'dallas635', // Stage 10 Final Boss on the 6-Layer Dallas High Five!
  ];
  const aiCurve = [1, 1, 2, 2, 3, 3, 4, 4, 5, 6];
  appState.arcadeQueue = tourStages.map((sid, i) => ({
    oppIdx: others[i % others.length],
    stageIdx: findStageIdx(sid),
    aiLevel: aiCurve[i],
  }));
  appState.arcadeStageIdx = 0;
  launchArcadeBout();
}

function launchArcadeBout() {
  const bout = appState.arcadeQueue[appState.arcadeStageIdx];
  appState.p2Idx = bout.oppIdx;
  appState.stageIdx = bout.stageIdx;
  appState.aiLevel = bout.aiLevel;
  startMatch();
}

function startSurvivalGauntlet() {
  appState.survivalStreak = 0;
  appState.survivalCarryHp = null;
  launchNextSurvivalBout();
}

function launchNextSurvivalBout() {
  const others = ROSTER.map((_, i) => i).filter((i) => i !== appState.p1Idx);
  appState.p2Idx = others[Math.floor(Math.random() * others.length)];
  appState.stageIdx = Math.floor(Math.random() * STAGES.length);
  // Every win steps AI difficulty smoothly up from Lv.1 -> Lv.6!
  appState.aiLevel = Math.min(6, 1 + Math.floor(appState.survivalStreak / 2));
  startMatch();
  if (appState.survivalCarryHp !== null && appState.match) {
    const p1 = appState.match.fighters[0];
    // Heal +35% HP between Survival bouts!
    p1.hp = Math.min(p1.maxHp, appState.survivalCarryHp + Math.round(p1.maxHp * 0.35));
    p1.displayHp = p1.hp;
  }
}

function getFilteredRoster() {
  const q = (appState.charSearch || '').trim().toLowerCase();
  return ROSTER.map((f, idx) => ({ f, idx })).filter(({ f }) => {
    if (appState.charCategory !== 'ALL' && f.category !== appState.charCategory) return false;
    if (!q) return true;
    return (
      f.name.toLowerCase().includes(q)
      || f.fullName.toLowerCase().includes(q)
      || (f.title || '').toLowerCase().includes(q)
      || f.archetype.toLowerCase().includes(q)
      || (f.tagline || '').toLowerCase().includes(q)
      || f.category.toLowerCase().includes(q)
    );
  });
}

function getFilteredStages() {
  return STAGES.map((s, idx) => ({ s, idx })).filter(
    ({ s }) => appState.stageRegion === 'ALL' || s.region === appState.stageRegion
  );
}

function confirmCharSelection() {
  const isP1Turn = appState.selectingPlayer === 0;
  if (appState.mode === 'arcade') startArcadeLadder();
  else if (appState.mode === 'survival') startSurvivalGauntlet();
  else if (isP1Turn) {
    appState.selectingPlayer = 1;
    renderStaticUI();
  } else {
    appState.screen = 'stage_select';
    renderStaticUI();
  }
}

function previewStageByIdx(idx) {
  if (!STAGES[idx]) return;
  appState.stageIdx = idx;
  appState.bgStagePreview = new StageController(STAGES[idx]);
  syncHd2dStage(appState.bgStagePreview);
}

// === Retained-DOM UI Controllers (Zero innerHTML Dumps) ===
const matchHud = new MatchHudController({
  uiOverlay,
  onExitDemo: exitDemoToTitle,
  onUnlockAudio: () => {
    audio.unlock();
    audio.sfx('menuConfirm');
    const bgm = appState.match?.stage?.def?.bgm;
    if (bgm) audio.playBGM(bgm, 1.0);
  },
});

const menuUI = new MenuUIController({
  uiOverlay,
  appState,
  audio,
  netplay,
  titleOptions: TITLE_OPTIONS,
  actions: {
    retryBoot: () => bootAssets(),
    continueAfterBootError: () => {
      appState.bootError = '';
      appState.systemNotice = {
        kind: 'warn',
        text: 'Running with procedural fallback art — some assets did not load.',
      };
      startAttractDemo();
    },
    selectTitleMode,
    confirmCharSelect: confirmCharSelection,
    getFilteredRoster,
    getFilteredStages,
    previewStage: previewStageByIdx,
    startMatch,
    onModalClosed: () => renderStaticUI(),
    triggerTrainingDeckBreak: () => {
      if (appState.match?.stage.canBreakDeck) {
        appState.match.stage.triggerDeckBreak(appState.match.fighters, particles, audio, camera);
      }
      appState.paused = false;
      renderStaticUI();
    },
    returnToTitle: () => {
      appState.paused = false;
      appState.screen = 'title';
      appState.match = null;
      syncHd2dStage(appState.bgStagePreview);
      audio.playBGM('menu', 1.0);
      renderStaticUI();
    },
    goToCharSelect: () => {
      appState.screen = 'char_select';
      appState.selectingPlayer = 0;
      appState.match = null;
      syncHd2dStage(appState.bgStagePreview);
      audio.playBGM('menu', 1.0);
      renderStaticUI();
    },
    nextArcadeBout: () => {
      appState.arcadeStageIdx++;
      if (appState.arcadeStageIdx >= appState.arcadeQueue.length) {
        appState.screen = 'title';
        appState.match = null;
        audio.playBGM('menu', 1.0);
        renderStaticUI();
      } else {
        launchArcadeBout();
      }
    },
    nextSurvivalBout: () => {
      appState.survivalStreak++;
      if (appState.survivalStreak > appState.bestSurvival) {
        appState.bestSurvival = appState.survivalStreak;
        localStorage.setItem('ww_best_survival', String(appState.bestSurvival));
      }
      appState.survivalCarryHp = appState.match?.fighters?.[0]?.hp ?? null;
      launchNextSurvivalBout();
    },
  },
});

function renderStaticUI() {
  const handled = menuUI.sync();
  if (!handled && (appState.screen === 'match' || appState.screen === 'demo')) {
    updateMatchHUD();
  }
}

function updateMatchHUD() {
  matchHud.update({ appState, input, netplay, audio });
}

// === Menu Navigation via SNES Controller / Keyboard ===
function handleMenuInputs() {
  const activeTag = document.activeElement?.tagName;
  if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

  const ch = input.getChannel(0);
  const jp = ch.justPressed;

  if (appState.screen === 'loading') return;

  if (appState.showControlsModal || appState.showGuideModal || appState.showSoundTest) {
    if (jp.START || jp.B) {
      audio.sfx('menuBack');
      appState.showControlsModal = false;
      appState.showGuideModal = false;
      appState.showSoundTest = false;
      appState.paused = false;
      renderStaticUI();
    }
    return;
  }

  if (appState.screen === 'demo') {
    if (jp.START || jp.A || jp.B || jp.X || jp.Y || jp.L || jp.R || jp.SELECT) {
      exitDemoToTitle();
    }
    return;
  }

  if (appState.screen === 'title') {
    if (jp.UP) {
      appState.titleIdleFrames = 0;
      appState.menuIdx = (appState.menuIdx - 1 + TITLE_OPTIONS.length) % TITLE_OPTIONS.length;
      audio.sfx('menuMove');
      renderStaticUI();
    } else if (jp.DOWN) {
      appState.titleIdleFrames = 0;
      appState.menuIdx = (appState.menuIdx + 1) % TITLE_OPTIONS.length;
      audio.sfx('menuMove');
      renderStaticUI();
    } else if (jp.A || jp.START || jp.X || jp.Y) {
      selectTitleMode(TITLE_OPTIONS[appState.menuIdx].id);
    }
    return;
  }

  if (appState.screen === 'char_select') {
    const filtered = getFilteredRoster();
    const isP1Turn = appState.selectingPlayer === 0;

    if (filtered.length > 0) {
      const curGlobal = isP1Turn ? appState.p1Idx : appState.p2Idx;
      const found = filtered.findIndex((item) => item.idx === curGlobal);
      const curLocal = found >= 0 ? found : 0;
      let nextLocal = curLocal;

      if (jp.LEFT) nextLocal = (curLocal - 1 + filtered.length) % filtered.length;
      if (jp.RIGHT) nextLocal = (curLocal + 1) % filtered.length;
      if (jp.UP) nextLocal = (curLocal - 5 + filtered.length) % filtered.length;
      if (jp.DOWN) nextLocal = (curLocal + 5) % filtered.length;

      if (nextLocal !== curLocal && filtered[nextLocal]) {
        if (isP1Turn) appState.p1Idx = filtered[nextLocal].idx;
        else appState.p2Idx = filtered[nextLocal].idx;
        audio.sfx('menuMove');
        renderStaticUI();
      }
    }

    if (jp.SELECT) {
      if (isP1Turn) appState.p1Alt = !appState.p1Alt;
      else appState.p2Alt = !appState.p2Alt;
      audio.sfx('menuMove');
      renderStaticUI();
    }

    if (jp.A || jp.START || jp.X) {
      audio.sfx('menuConfirm');
      confirmCharSelection();
    } else if (jp.B) {
      audio.sfx('menuBack');
      if (!isP1Turn) {
        appState.selectingPlayer = 0;
        renderStaticUI();
      } else {
        appState.screen = 'title';
        renderStaticUI();
      }
    }
    return;
  }

  if (appState.screen === 'stage_select') {
    const filtered = getFilteredStages();
    if (filtered.length > 0) {
      const found = filtered.findIndex((item) => item.idx === appState.stageIdx);
      const curLocal = found >= 0 ? found : 0;
      let nextLocal = curLocal;
      if (jp.LEFT) nextLocal = (curLocal - 1 + filtered.length) % filtered.length;
      if (jp.RIGHT) nextLocal = (curLocal + 1) % filtered.length;
      if (jp.UP) nextLocal = (curLocal - 3 + filtered.length) % filtered.length;
      if (jp.DOWN) nextLocal = (curLocal + 3) % filtered.length;

      if (nextLocal !== curLocal && filtered[nextLocal]) {
        previewStageByIdx(filtered[nextLocal].idx);
        audio.sfx('menuMove');
        renderStaticUI();
      }
    }

    if (jp.SELECT) {
      audio.sfx('menuMove');
      appState.stageViewMode = appState.stageViewMode === 'map' ? 'grid' : 'map';
      renderStaticUI();
    } else if (jp.A || jp.START || jp.X) {
      audio.sfx('menuConfirm');
      startMatch();
    } else if (jp.B) {
      audio.sfx('menuBack');
      appState.screen = 'char_select';
      renderStaticUI();
    }
    return;
  }

  if (appState.screen === 'online_lobby') {
    if (jp.B) {
      audio.sfx('menuBack');
      appState.screen = 'title';
      renderStaticUI();
    }
    return;
  }

  if (appState.screen === 'match') {
    if (jp.START) {
      audio.sfx('menuMove');
      appState.paused = !appState.paused;
      renderStaticUI();
    }
  }
}

// Helper: apply calibrated 3D->2D combat plane transform using hd2d.projectToScreen
function applyHd2dOverlayTransform(targetCtx) {
  if (hd2d && typeof hd2d.projectToScreen === 'function') {
    const refY = GROUND_Y - 60;
    const p0 = hd2d.projectToScreen(camera.x, refY);
    const px = hd2d.projectToScreen(camera.x + 100, refY);
    const py = hd2d.projectToScreen(camera.x, refY - 100);
    if (
      p0 && px && py &&
      Number.isFinite(p0.x) && Number.isFinite(p0.y) &&
      Number.isFinite(px.x) && Number.isFinite(py.y)
    ) {
      const sx = (px.x - p0.x) / 100;
      const sy = (p0.y - py.y) / 100;
      if (Math.abs(sx) > 0.05 && Math.abs(sy) > 0.05) {
        targetCtx.translate(p0.x, p0.y);
        targetCtx.scale(sx, sy);
        targetCtx.translate(-camera.x, -refY);
        return;
      }
    }
  }
  camera.applyTransform(targetCtx);
}

// === Main 60FPS Render & Game Loop ===
function glowPassActive() {
  return VISUAL_MODES[appState.visualModeIdx] === 'crt';
}

function renderFrame() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const visualMode = VISUAL_MODES[appState.visualModeIdx];
  const isHD2D = visualMode === 'hd2d';
  const useWebGL = isHD2D && !!(hd2d && hd2d.ready);
  const useGlow = glowPassActive();
  const gctx = useGlow ? glowCtx : null;

  if (webglCanvas) {
    webglCanvas.style.display = useWebGL ? 'block' : 'none';
  }
  glowCanvas.style.display = useGlow ? 'block' : 'none';
  if (useGlow) {
    glowCtx.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
  }

  if (useWebGL) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  } else {
    ctx.imageSmoothingEnabled = false;
  }
  if (gctx) {
    gctx.imageSmoothingEnabled = visualMode !== 'raw';
    if (visualMode !== 'raw') {
      gctx.imageSmoothingQuality = 'high';
    }
  }

  lastDrawPath = useWebGL ? 'hd2d-webgl' : (isHD2D ? 'hd2d-2d-fallback' : (visualMode === 'crt' ? 'crt-2d' : 'raw-2d'));

  ctx.save();
  if (gctx) gctx.save();
  ctx.scale(2, 2);
  if (gctx) gctx.scale(2, 2);

  if ((appState.screen === 'match' || appState.screen === 'demo') && appState.match) {
    const m = appState.match;
    const [f1, f2] = m.fighters;

    if (useWebGL) {
      syncHd2dStage(m.stage);
      hd2d.render({
        camera,
        fighters: m.fighters,
        projectiles: m.projectiles,
        stageCtrl: m.stage,
        frame: appState.globalFrame,
        superFreeze: camera.superFreeze,
        superOwner: camera.superOwner,
        getFighterCanvas: renderFighterPixelCanvas,
      });

      // Super Freeze concentric SF3 rings centered on the 3D super owner
      if (camera.superFreeze > 0 && camera.superOwner) {
        const so = camera.superOwner;
        const prog = 1 - camera.superFreeze / 34;
        let ringX = so.x;
        let ringY = so.y - 58;
        let ringScale = 1;
        if (typeof hd2d.projectToScreen === 'function') {
          const sp = hd2d.projectToScreen(so.x, so.y - 58);
          const spR = hd2d.projectToScreen(so.x + 50, so.y - 58);
          if (sp && Number.isFinite(sp.x) && Number.isFinite(sp.y)) {
            ringX = sp.x;
            ringY = sp.y;
            if (spR && Number.isFinite(spR.x)) {
              ringScale = Math.max(0.5, Math.min(2.0, Math.hypot(spR.x - sp.x, spR.y - sp.y) / 50));
            }
          }
        }
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let r = 0; r < 4; r++) {
          const rad = (18 + ((prog * 220 + r * 46) % 210)) * ringScale;
          ctx.strokeStyle = r % 2 === 0 ? '#38bdf8' : '#fde047';
          ctx.lineWidth = r === 0 ? 5 : 2.5;
          ctx.globalAlpha = Math.max(0, 1 - rad / (215 * ringScale));
          ctx.beginPath();
          ctx.arc(ringX, ringY, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2D Combat Overlays ONLY: Projectiles & Particles aligned to 3D perspective
      for (const p of m.projectiles) {
        if (typeof hd2d.projectToScreen === 'function') {
          const sp = hd2d.projectToScreen(p.x, p.y);
          const spR = hd2d.projectToScreen(p.x + 50, p.y);
          if (sp && Number.isFinite(sp.x) && Number.isFinite(sp.y)) {
            const sc = spR && Number.isFinite(spR.x)
              ? Math.max(0.5, Math.min(2.0, Math.hypot(spR.x - sp.x, spR.y - sp.y) / 50))
              : camera.zoom;
            ctx.save();
            if (gctx) gctx.save();
            ctx.translate(sp.x, sp.y);
            ctx.scale(sc, sc);
            if (gctx) {
              gctx.translate(sp.x, sp.y);
              gctx.scale(sc, sc);
            }
            drawProjectile(ctx, gctx, { ...p, x: 0, y: 0 }, appState.globalFrame);
            ctx.restore();
            if (gctx) gctx.restore();
            continue;
          }
        }
        ctx.save();
        if (gctx) gctx.save();
        applyHd2dOverlayTransform(ctx);
        if (gctx) applyHd2dOverlayTransform(gctx);
        drawProjectile(ctx, gctx, p, appState.globalFrame);
        ctx.restore();
        if (gctx) gctx.restore();
      }

      ctx.save();
      if (gctx) gctx.save();
      applyHd2dOverlayTransform(ctx);
      if (gctx) applyHd2dOverlayTransform(gctx);
      drawFighterCombatEffects(ctx, gctx, f1, appState.globalFrame);
      drawFighterCombatEffects(ctx, gctx, f2, appState.globalFrame);
      ctx.restore();
      if (gctx) gctx.restore();

      if (camera.superFreeze <= 0) {
        ctx.save();
        if (gctx) gctx.save();
        applyHd2dOverlayTransform(ctx);
        if (gctx) applyHd2dOverlayTransform(gctx);
        particles.render(ctx, gctx);
        ctx.restore();
        if (gctx) gctx.restore();
      }
    } else {
      ctx.save();
      if (gctx) gctx.save();
      camera.applyTransform(ctx);
      if (gctx) camera.applyTransform(gctx);

      m.stage.renderBackground(ctx, gctx, camera.x, appState.globalFrame, isHD2D);

      if (camera.superFreeze > 0) {
        ctx.fillStyle = 'rgba(4, 8, 28, 0.80)';
        ctx.fillRect(-40, -60, 1020, 460);
        // ICONIC STREET FIGHTER III: 3RD STRIKE CONCENTRIC SUPER ART RINGS!
        if (camera.superOwner) {
          const so = camera.superOwner;
          const prog = 1 - camera.superFreeze / 34;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (let r = 0; r < 4; r++) {
            const rad = 18 + ((prog * 220 + r * 46) % 210);
            ctx.strokeStyle = r % 2 === 0 ? '#38bdf8' : '#fde047';
            ctx.lineWidth = r === 0 ? 5 : 2.5;
            ctx.globalAlpha = Math.max(0, 1 - rad / 215);
            ctx.beginPath();
            ctx.arc(so.x, so.y - 58, rad, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      m.stage.renderReflections?.(ctx, m.fighters, appState.globalFrame, isHD2D);

      drawFighter(ctx, gctx, f1, appState.globalFrame);
      drawFighter(ctx, gctx, f2, appState.globalFrame);

      for (const p of m.projectiles) {
        drawProjectile(ctx, gctx, p, appState.globalFrame);
      }

      if (camera.superFreeze <= 0) {
        particles.render(ctx, gctx);
      }

      ctx.restore();
      if (gctx) gctx.restore();

      m.stage.renderForeground?.(ctx, gctx, camera.x, appState.globalFrame, isHD2D);
    }

    // PIXEL-ART SUPER ART CUT-IN SLASH BANNER (Silkscreen & Pixelify Sans, crisp pixel rendering)
    if (camera.superFreeze > 0 && camera.superOwner) {
      const so = camera.superOwner;
      const t = 1 - camera.superFreeze / 34;
      const slide = Math.min(1, t * 4.6);
      const isLeft = so.playerIdx === 0;
      const acc = so.palette?.accent || '#38bdf8';
      const pCanvas = getFighterPortraitCanvas(so.def);

      ctx.save();
      ctx.imageSmoothingEnabled = false;

      const bandY = 100;
      const bandH = 76;
      const tilt = isLeft ? 8 : -8;

      ctx.beginPath();
      ctx.moveTo(0, bandY + tilt);
      ctx.lineTo(GAME_W, bandY - tilt);
      ctx.lineTo(GAME_W, bandY + bandH - tilt);
      ctx.lineTo(0, bandY + bandH + tilt);
      ctx.closePath();
      ctx.save();
      ctx.clip();

      const grad = ctx.createLinearGradient(0, bandY, GAME_W, bandY);
      grad.addColorStop(0, 'rgba(5, 9, 24, 0.98)');
      grad.addColorStop(isLeft ? 0.28 : 0.72, acc + 'd8');
      grad.addColorStop(1, 'rgba(5, 9, 24, 0.98)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, bandY - 12, GAME_W, bandH + 24);

      // Subtle CRT scanline hatch inside the cut-in band
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      for (let sy = bandY - 10; sy < bandY + bandH + 10; sy += 4) {
        ctx.fillRect(0, sy, GAME_W, 2);
      }

      // Stepped pixel speedbars streaming across the cut-in
      for (let i = 0; i < 10; i++) {
        const dir = isLeft ? 1 : -1;
        const speed = 26 + (i % 3) * 10;
        const rawX = ((appState.globalFrame * speed * dir + i * 113) % (GAME_W + 180) + (GAME_W + 180)) % (GAME_W + 180) - 90;
        const lx = Math.round(rawX / 2) * 2;
        const ly = bandY + 6 + (i % 6) * 11;
        const lw = 38 + (i % 4) * 18;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 224, 71, 0.34)' : 'rgba(255, 255, 255, 0.24)';
        ctx.fillRect(lx, ly, lw, 2);
      }

      // Crisp zoomed 16-bit Pixel Fighter Portrait with pixel backing plate
      const px = Math.round(isLeft ? -84 + slide * 124 : GAME_W + 84 - slide * 208);
      const py = bandY - 4;
      ctx.fillStyle = 'rgba(4, 7, 18, 0.72)';
      ctx.fillRect(px - 4, py - 2, 92, 86);
      ctx.fillStyle = acc;
      ctx.fillRect(isLeft ? px + 88 : px - 6, py - 2, 2, 86);

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (!isLeft) {
        ctx.translate(px + 84, py);
        ctx.scale(-1, 1);
        ctx.drawImage(pCanvas, 0, 0, 84, 84);
      } else {
        ctx.drawImage(pCanvas, px, py, 84, 84);
      }
      ctx.restore();
      ctx.restore(); // end clip

      // Double-rail pixel-sharp slash borders (accent inner + bright white outer)
      ctx.strokeStyle = acc;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, bandY + tilt); ctx.lineTo(GAME_W, bandY - tilt);
      ctx.moveTo(0, bandY + bandH + tilt); ctx.lineTo(GAME_W, bandY + bandH - tilt);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, bandY + tilt); ctx.lineTo(GAME_W, bandY - tilt);
      ctx.moveTo(0, bandY + bandH + tilt); ctx.lineTo(GAME_W, bandY + bandH - tilt);
      ctx.stroke();

      // Pixel-Art SUPER ART Typography (Silkscreen + Pixelify Sans — no Impact/Arial)
      const tx = Math.round(isLeft ? 138 : GAME_W - 138);
      const moveTitle = (so.currentMove?.name || 'OVERCLOCK!').toUpperCase();
      const taunt = so.def.tauntText ? `"${so.def.tauntText}"` : '';

      ctx.textAlign = isLeft ? 'left' : 'right';
      ctx.textBaseline = 'alphabetic';

      ctx.font = '700 10px "Silkscreen", monospace';
      ctx.fillStyle = '#060a18';
      ctx.fillText('★ SUPER ART ★', tx + 2, bandY + 23);
      ctx.fillStyle = '#5eead4';
      ctx.fillText('★ SUPER ART ★', tx, bandY + 21);

      ctx.font = '700 22px "Pixelify Sans", "Silkscreen", monospace';
      ctx.lineJoin = 'miter';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#060a18';
      ctx.strokeText(moveTitle, tx, bandY + 46);
      ctx.fillStyle = '#060a18';
      ctx.fillText(moveTitle, tx + 2, bandY + 48);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(moveTitle, tx, bandY + 46);

      if (taunt) {
        ctx.font = '400 9px "Silkscreen", monospace';
        ctx.fillStyle = '#060a18';
        ctx.fillText(taunt, tx + 1, bandY + 64);
        ctx.fillStyle = '#fde047';
        ctx.fillText(taunt, tx, bandY + 63);
      }

      ctx.restore();
    }

    // Fallback 2D HD-2D atmosphere pass only when WebGL HD-2D is inactive
    if (isHD2D && !useWebGL) {
      if (gctx) gctx.save();
      for (let r = 0; r < 3; r++) {
        const rx = 110 + r * 210 + Math.sin(appState.globalFrame * 0.008 + r) * 35;
        if (gctx) {
          const grad = gctx.createLinearGradient(rx, 0, rx - 95, GAME_H);
          grad.addColorStop(0, 'rgba(255, 224, 145, 0.24)');
          grad.addColorStop(0.65, 'rgba(255, 200, 110, 0.08)');
          grad.addColorStop(1, 'rgba(255, 200, 110, 0)');
          gctx.fillStyle = grad;
          gctx.beginPath();
          gctx.moveTo(rx - 28, 0);
          gctx.lineTo(rx + 46, 0);
          gctx.lineTo(rx - 52, GAME_H);
          gctx.lineTo(rx - 130, GAME_H);
          gctx.closePath();
          gctx.fill();
        }
      }
      for (const m of appState.hd2dMotes) {
        m.x = (m.x + m.vx + GAME_W) % GAME_W;
        m.y = (m.y + m.vy + GAME_H) % GAME_H;
        const alpha = 0.28 + 0.24 * Math.sin(appState.globalFrame * 0.05 + m.phase);
        ctx.fillStyle = `rgba(255, 244, 200, ${alpha})`;
        ctx.fillRect(Math.round(m.x), Math.round(m.y), Math.ceil(m.size), Math.ceil(m.size));
        if (gctx) {
          gctx.fillStyle = `rgba(255, 220, 130, ${alpha * 0.9})`;
          gctx.beginPath();
          gctx.arc(m.x, m.y, m.size * 2.2, 0, Math.PI * 2);
          gctx.fill();
        }
      }
      if (gctx) gctx.restore();
    }

    if (camera.flashAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = camera.flashAlpha;
      ctx.fillStyle = camera.flashColor;
      ctx.fillRect(0, 0, GAME_W, GAME_H);
      ctx.restore();
    }
  } else {
    const panX = 430 + Math.sin(appState.globalFrame * 0.007) * 95;
    if (useWebGL) {
      syncHd2dStage(appState.bgStagePreview);
      hd2d.render({
        camera: { x: panX, y: GROUND_Y - 102, zoom: 1.0, shakeTime: 0, shakeMag: 0 },
        fighters: [],
        projectiles: [],
        stageCtrl: appState.bgStagePreview,
        frame: appState.globalFrame,
        superFreeze: 0,
        superOwner: null,
        getFighterCanvas: renderFighterPixelCanvas,
      });
    } else {
      ctx.save();
      if (gctx) gctx.save();
      ctx.translate(GAME_W / 2 - panX, 0);
      if (gctx) gctx.translate(GAME_W / 2 - panX, 0);
      appState.bgStagePreview.renderBackground(ctx, gctx, panX, appState.globalFrame, isHD2D);
      appState.bgStagePreview.renderForeground?.(ctx, gctx, panX, appState.globalFrame, isHD2D);
      ctx.restore();
      if (gctx) gctx.restore();
    }
  }

  ctx.restore();
  if (gctx) gctx.restore();
}

let prevMatchPhase = '';
let rafId = 0;
let isUnloading = false;
let lastDrawPath = 'boot';
let lastRafTs = 0;
let simAccumulatorMs = 0;
let perfMsEma = 16.7;
let lastSimSteps = 0;

const SIM_STEP_MS = 1000 / 60;
const MAX_SIM_STEPS = 4;

function cleanupBeforeUnload() {
  if (isUnloading) return;
  isUnloading = true;
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  try { netplay.close(); } catch {}
  try { hd2d?.dispose(); } catch {}
  audio.dispose();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audio.suspendForBackground();
  } else if (!isUnloading) {
    audio.resumeFromBackground();
    lastRafTs = 0;
    simAccumulatorMs = 0;
  }
});

window.addEventListener('pagehide', cleanupBeforeUnload);
window.addEventListener('beforeunload', cleanupBeforeUnload);

function simulateOneFrame() {
  appState.globalFrame++;

  const facings = appState.match ? [appState.match.fighters[0].facing, appState.match.fighters[1].facing] : [1, -1];
  input.poll(appState.globalFrame, facings);

  // Sync P2P SNES inputs when connected online!
  if (netplay.status === 'connected' && appState.screen === 'match') {
    netplay.sendLocalInput(input.getChannel(0).curr);
    const remoteFacing = netplay.role === 'host' ? facings[1] : facings[0];
    input.getChannel(1).update(netplay.getRemoteSNESState(), remoteFacing, appState.globalFrame);
  }

  if (appState.globalFrame % 20 === 0) {
    const gs = input.getGamepadSummary();
    gamepadStatus.textContent = gs.text;
    gamepadStatus.className = gs.connected ? 'pill pill-on' : 'pill';
  }

  handleMenuInputs();

  if (appState.screen === 'demo' && appState.match && !appState.showControlsModal && !appState.showGuideModal && !appState.showSoundTest) {
    appState.demoTimer++;
    appState.match.update(input);
    updateMatchHUD();
    if (appState.demoTimer > 1080 || appState.match.phase === 'match_over') {
      startAttractDemo();
    }
  } else if (appState.screen === 'title' && !appState.showControlsModal && !appState.showGuideModal && !appState.showSoundTest) {
    appState.titleIdleFrames++;
    menuUI.updateTitleIdleBar();
    if (appState.titleIdleFrames > 480) {
      startAttractDemo();
    }
  } else if (appState.screen === 'match' && appState.match && !appState.paused && !appState.showControlsModal && !appState.showGuideModal && !appState.showSoundTest) {
    appState.match.update(input);
    if (appState.match.phase === 'match_over' && prevMatchPhase !== 'match_over') {
      renderStaticUI();
    } else {
      updateMatchHUD();
    }
    prevMatchPhase = appState.match.phase;
  }

  if (appState.screen !== 'match' && appState.screen !== 'demo') {
    appState.bgStagePreview.update(appState.globalFrame, [], particles, audio, camera);
  }
}

function updatePerfDebug(frameMs) {
  if (!perfDebugEl) return;
  perfDebugEl.hidden = !appState.showPerfDebug;
  if (!appState.showPerfDebug) return;
  perfMsEma = perfMsEma * 0.85 + frameMs * 0.15;
  const particleCount = particles.particles.length;
  perfDebugEl.textContent =
    `${perfMsEma.toFixed(1)} ms/frame\n` +
    `sim ${lastSimSteps}× @ 60Hz\n` +
    `draw ${lastDrawPath}\n` +
    `particles ${particleCount}\n` +
    `F3 / \` toggle`;
}

function tick(ts = 0) {
  if (isUnloading) return;
  if (!lastRafTs) lastRafTs = ts || performance.now();
  const now = ts || performance.now();
  let dt = now - lastRafTs;
  lastRafTs = now;
  if (dt > 250) dt = 250;
  if (dt < 0) dt = 0;
  simAccumulatorMs += dt;

  lastSimSteps = 0;
  while (simAccumulatorMs >= SIM_STEP_MS && lastSimSteps < MAX_SIM_STEPS) {
    simulateOneFrame();
    simAccumulatorMs -= SIM_STEP_MS;
    lastSimSteps++;
  }
  if (lastSimSteps === MAX_SIM_STEPS) simAccumulatorMs = 0;

  renderFrame();
  updatePerfDebug(dt);
  if (!isUnloading) {
    rafId = requestAnimationFrame(tick);
  }
}

function bootAssets() {
  appState.screen = 'loading';
  appState.bootError = '';
  appState.bootProgress = { loaded: 0, total: Math.max(1, ASSETS.total || 55), failed: 0 };
  renderStaticUI();

  preloadAllAssets((progress) => {
    if (isUnloading) return;
    appState.bootProgress = progress;
    if (appState.screen === 'loading') renderStaticUI();
  }).then(() => {
    if (isUnloading) return;
    if (ASSETS.total > 0 && ASSETS.failed === ASSETS.total) {
      appState.bootError = `All ${ASSETS.total} visual assets failed to load. Retry or continue with procedural fallback.`;
      renderStaticUI();
      return;
    }
    if (ASSETS.failed > 0 && !appState.systemNotice) {
      appState.systemNotice = {
        kind: 'warn',
        text: `${ASSETS.failed} of ${ASSETS.total} art assets fell back to procedural rendering.`,
      };
    }
    startAttractDemo();
  }).catch((err) => {
    if (isUnloading) return;
    appState.bootError = err?.message || 'Unexpected error while preloading game assets.';
    renderStaticUI();
  });
}

bootAssets();
rafId = requestAnimationFrame(tick);
