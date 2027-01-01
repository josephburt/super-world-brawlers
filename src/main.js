// ALL-STAR BRAWL: U.S.A. — Main Game Orchestrator, SNES Attract Mode, 44-Fighter Roster, 18 U.S. Stages, Online 1v1 Room Codes & In-Game Guide

import './style.css';
import {
  GAME_W, GAME_H, GROUND_Y, VISUAL_MODES, VISUAL_MODE_LABELS, MAX_HP, MAX_SUPER,
} from './engine/constants.js';
import { preloadAllAssets } from './engine/assets.js';
import { RetroAudio, STAGE_TRACKS } from './engine/audio.js';
import { InputManager } from './engine/input.js';
import { ParticleSystem } from './engine/particles.js';
import { Camera } from './engine/camera.js';
import { MatchEngine } from './engine/combat.js';
import { NetplaySession } from './engine/netplay.js';
import { HD2DDioramaRenderer } from './engine/hd2dDiorama.js';
import { ROSTER, ROSTER_CATEGORIES } from './fighters/roster.js';
import {
  drawFighter, drawFighterCombatEffects, drawProjectile, drawFighterPortrait, getFighterPortraitDataUrl, getFighterPortraitCanvas,
  renderFighterPixelCanvas,
} from './fighters/spriteRenderer.js';
import { STAGES, STAGE_REGIONS, STAGE_MAP_COORDS, StageController } from './stages/stages.js';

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
let lastHd2dStageKey = '';
try {
  if (webglCanvas) {
    hd2d = new HD2DDioramaRenderer(webglCanvas);
  }
} catch (err) {
  console.warn('HD2DDioramaRenderer init failed, falling back to 2D:', err);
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
  screen: 'demo', // 'demo' | 'title' | 'char_select' | 'stage_select' | 'online_lobby' | 'match'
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

  stageIdx: 0, // Dallas High Five!
  stageRegion: 'ALL',
  stageViewMode: 'map', // 'map' (Street Fighter II Interactive World Map!) | 'grid'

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
  survivalStreak: 0,
  bestSurvival: Number(localStorage.getItem('ww_best_survival') || '0'),
  survivalCarryHp: null,

  // Floating HD-2D atmospheric light motes / bokeh dust
  hd2dMotes: Array.from({ length: 28 }, (_, i) => ({
    x: (i * 47) % 640,
    y: (i * 29) % 320,
    vx: 0.14 + (i % 4) * 0.06,
    vy: -0.08 - (i % 3) * 0.05,
    size: 1.5 + (i % 3) * 1.1,
    phase: i * 0.7,
  })),

  onlineMsg: 'Create a 1v1 Room Code and send it to a friend, or paste their code to join!',
  onlineGeneratedCode: '',

  match: null,
  bgStagePreview: new StageController(STAGES[0]),
  globalFrame: 0,
  showPerfDebug: true,
};

// Wire WebRTC Online 1v1 connection callbacks
netplay.onConnected = () => {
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
  document.getElementById('btn-visual').textContent = VISUAL_MODE_LABELS[m];
});

document.getElementById('btn-audio').addEventListener('click', () => {
  audio.unlock();
  const on = audio.toggle();
  document.getElementById('btn-audio').textContent = on ? 'AUDIO: ON' : 'AUDIO: OFF';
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
  document.getElementById('btn-pad-vis').textContent = appState.showPadOverlay ? 'SNES PAD: ON' : 'SNES PAD: OFF';
});

document.getElementById('btn-guide')?.addEventListener('click', () => {
  audio.unlock();
  audio.sfx('menuConfirm');
  appState.showGuideModal = !appState.showGuideModal;
  appState.showControlsModal = false;
  if (appState.screen === 'match') appState.paused = appState.showGuideModal;
  renderStaticUI();
});

document.getElementById('btn-movelist').addEventListener('click', () => {
  audio.unlock();
  audio.sfx('menuConfirm');
  appState.showControlsModal = !appState.showControlsModal;
  appState.showGuideModal = false;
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
  uiOverlay.className = 'interactive';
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
  appState.screen = 'match';
  if (appState.mode === 'training') {
    appState.showPadOverlay = true;
    document.getElementById('btn-pad-vis').textContent = 'SNES PAD: ON';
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
  uiOverlay.className = '';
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

// === Menu Navigation via SNES Controller / Keyboard ===
function handleMenuInputs() {
  const ch = input.getChannel(0);
  const jp = ch.justPressed;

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
    const curGlobal = isP1Turn ? appState.p1Idx : appState.p2Idx;
    let curLocal = Math.max(0, filtered.findIndex((item) => item.idx === curGlobal));
    let nextLocal = curLocal;

    if (jp.LEFT) nextLocal = (curLocal - 1 + filtered.length) % filtered.length;
    if (jp.RIGHT) nextLocal = (curLocal + 1) % filtered.length;
    if (jp.UP) nextLocal = (curLocal - 4 + filtered.length) % filtered.length;
    if (jp.DOWN) nextLocal = (curLocal + 4) % filtered.length;

    if (nextLocal !== curLocal && filtered[nextLocal]) {
      if (isP1Turn) appState.p1Idx = filtered[nextLocal].idx;
      else appState.p2Idx = filtered[nextLocal].idx;
      audio.sfx('menuMove');
      renderStaticUI();
    }

    if (jp.SELECT) {
      if (isP1Turn) appState.p1Alt = !appState.p1Alt;
      else appState.p2Alt = !appState.p2Alt;
      audio.sfx('menuMove');
      renderStaticUI();
    }

    if (jp.A || jp.START || jp.X) {
      audio.sfx('menuConfirm');
      if (appState.mode === 'arcade') startArcadeLadder();
      else if (appState.mode === 'survival') startSurvivalGauntlet();
      else if (isP1Turn) { appState.selectingPlayer = 1; renderStaticUI(); }
      else { appState.screen = 'stage_select'; renderStaticUI(); }
    } else if (jp.B) {
      audio.sfx('menuBack');
      if (!isP1Turn) { appState.selectingPlayer = 0; renderStaticUI(); }
      else { appState.screen = 'title'; renderStaticUI(); }
    }
    return;
  }

  if (appState.screen === 'stage_select') {
    const filtered = getFilteredStages();
    let curLocal = Math.max(0, filtered.findIndex((item) => item.idx === appState.stageIdx));
    let nextLocal = curLocal;
    if (jp.LEFT) nextLocal = (curLocal - 1 + filtered.length) % filtered.length;
    if (jp.RIGHT) nextLocal = (curLocal + 1) % filtered.length;
    if (jp.UP) nextLocal = (curLocal - 3 + filtered.length) % filtered.length;
    if (jp.DOWN) nextLocal = (curLocal + 3) % filtered.length;

    if (nextLocal !== curLocal && filtered[nextLocal]) {
      appState.stageIdx = filtered[nextLocal].idx;
      appState.bgStagePreview = new StageController(STAGES[appState.stageIdx]);
      audio.sfx('menuMove');
      renderStaticUI();
    }

    if (jp.A || jp.START || jp.X) {
      audio.sfx('menuConfirm');
      startMatch();
    } else if (jp.B) {
      audio.sfx('menuBack');
      appState.screen = 'char_select';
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

function getFilteredRoster() {
  return ROSTER.map((f, idx) => ({ f, idx })).filter(
    ({ f }) => appState.charCategory === 'ALL' || f.category === appState.charCategory
  );
}

function getFilteredStages() {
  return STAGES.map((s, idx) => ({ s, idx })).filter(
    ({ s }) => appState.stageRegion === 'ALL' || s.region === appState.stageRegion
  );
}

// === Render Full In-Game Official Strategy Guide Modal ===
function renderGuideModal() {
  uiOverlay.className = 'interactive';
  const tab = appState.guideTab;
  let bodyHtml = '';

  if (tab === 'controls') {
    bodyHtml = `
      <div class="modal-grid">
        <div>
          <div class="modal-section-title">SNES 12-INPUT CONTROLLER</div>
          <div><b>D-PAD:</b> Move, Crouch, Jump, Back-to-Block, Double-Tap Dash</div>
          <div><b>Y / X:</b> Light Punch / Heavy Punch (↓+X = Anti-Air Launcher)</div>
          <div><b>B / A:</b> Light Kick / Heavy Kick (↓+A = Sweep Knockdown)</div>
          <div><b>L:</b> Close Throw • <b>↓+L:</b> DECK BREAKER SLAM! • Block+L: Guard Push</div>
          <div><b>R:</b> Quick Dash • <b>→/↑/↓ + R:</b> Easy Special Shortcuts!</div>
          <div><b>L + R (100%):</b> OVERCLOCK SUPER (Guaranteed Deck Break!)</div>
          <div><b>START / SELECT:</b> Pause / Meme Taunt (+12% Super Meter)</div>
        </div>
        <div>
          <div class="modal-section-title">CLASSIC MOTIONS & COMBOS</div>
          <div><b>Special 1 (Projectile/Meme):</b> ↓ ↘ → + Y/X (or → + R)</div>
          <div><b>Special 2 (Rising Anti-Air):</b> → ↓ ↘ + Y/X (or ↑ + R)</div>
          <div><b>Special 3 (Rush/Slam/Warp):</b> ↓ ↙ ← + B/A (or ↓ + R)</div>
          <div style="margin-top:6px;color:#ffdd33"><b>PRO TIP — BREAKING HIGHWAYS:</b></div>
          <div>Chain <b>Y → X → ↓+L</b> or land an <b>Overclock Super (L+R)</b> to shatter concrete decks and drop through all 6 layers of Dallas I-635!</div>
        </div>
      </div>
    `;
  } else if (tab === 'roster') {
    const list = ROSTER.filter((f) => appState.guideRosterFilter === 'ALL' || f.category === appState.guideRosterFilter);
    bodyHtml = `
      <div class="filter-tabs">
        ${ROSTER_CATEGORIES.map((c) => `
          <button class="tab-btn ${appState.guideRosterFilter === c ? 'active' : ''}" data-gcat="${c}">${c}</button>
        `).join('')}
      </div>
      <div class="guide-list">
        ${list.map((f) => `
          <div class="guide-card">
            <div style="display:flex;justify-content:space-between;color:#ffdd33;font-weight:bold">
              <span>${f.fullName}</span><span style="color:#22f2ff">${f.category}</span>
            </div>
            <div style="color:#94a3b8;margin:2px 0">${f.title} • ${f.archetype}</div>
            <div style="margin:3px 0;color:#e2e8f0">${f.memeBio}</div>
            <div>• <b>${f.moves.qcf.name}:</b> ${f.moves.qcf.desc}</div>
            <div>• <b>${f.moves.dp.name}:</b> ${f.moves.dp.desc}</div>
            <div>• <b>${f.moves.qcb.name}:</b> ${f.moves.qcb.desc}</div>
            <div style="color:#ffdd33">★ <b>${f.moves.super.name}:</b> ${f.moves.super.desc}</div>
          </div>
        `).join('')}
      </div>
    `;
  } else if (tab === 'stages') {
    bodyHtml = `
      <div class="guide-list">
        ${STAGES.map((s) => `
          <div class="guide-card">
            <div style="display:flex;justify-content:space-between;color:#ffdd33;font-weight:bold">
              <span>${s.name}</span><span style="color:#22e584">${s.badge}</span>
            </div>
            <div style="color:#94a3b8;margin:2px 0">${s.subtitle}</div>
            <div>Layers: ${s.layers.map((l) => l.name).join(' → ')}</div>
          </div>
        `).join('')}
      </div>
    `;
  } else {
    bodyHtml = `
      <div style="font-family:var(--font-ui);font-size:9px;line-height:1.6;color:#cbd5e1">
        <div class="modal-section-title">1v1 ONLINE INTERNET PLAY VIA ROOM CODE</div>
        <div>1. Both players open the game and click <b>ONLINE 1v1 (CODE)</b> from the Main Menu.</div>
        <div>2. <b>Player 1 (Host)</b> picks fighter/stage and clicks <b>GENERATE 1v1 CODE</b>, then texts or DMs the code to Player 2.</div>
        <div>3. <b>Player 2 (Guest)</b> pastes the code and clicks <b>JOIN & CREATE REPLY CODE</b>, sending their short reply code back to Player 1.</div>
        <div>4. <b>Player 1</b> pastes the reply code and clicks <b>CONNECT 1v1</b> — direct low-latency WebRTC peer-to-peer fighting starts immediately (2-byte SNES input packets per frame!).</div>
        <div style="margin-top:6px;color:#ffdd33"><b>SHORT 6-LETTER ROOM CODES:</b> Deploy the included <code>server/signaling.js</code> relay to connect with a single 6-letter code like <code>X7K9P2</code>!</div>
      </div>
    `;
  }

  uiOverlay.innerHTML = `
    <div class="menu-screen" style="justify-content:center">
      <div class="modal-box" style="width:min(620px,95%)">
        <div class="select-header">
          <span class="select-title">STRATEGY GUIDE · ${ROSTER.length} FIGHTERS · ${STAGES.length} STAGES</span>
          <button id="close-guide-btn" class="bar-btn">CLOSE</button>
        </div>
        <div class="filter-tabs">
          <button class="tab-btn ${tab === 'roster' ? 'active' : ''}" data-gtab="roster">FIGHTER ROSTER (${ROSTER.length})</button>
          <button class="tab-btn ${tab === 'stages' ? 'active' : ''}" data-gtab="stages">U.S. STAGES (${STAGES.length})</button>
          <button class="tab-btn ${tab === 'controls' ? 'active' : ''}" data-gtab="controls">SNES CONTROLS & COMBOS</button>
          <button class="tab-btn ${tab === 'online' ? 'active' : ''}" data-gtab="online">1v1 ONLINE CODES</button>
        </div>
        ${bodyHtml}
      </div>
    </div>
  `;

  document.getElementById('close-guide-btn')?.addEventListener('click', () => {
    appState.showGuideModal = false;
    appState.paused = false;
    renderStaticUI();
  });
  uiOverlay.querySelectorAll('[data-gtab]').forEach((b) => {
    b.addEventListener('click', () => {
      appState.guideTab = b.dataset.gtab;
      audio.sfx('menuMove');
      renderStaticUI();
    });
  });
  uiOverlay.querySelectorAll('[data-gcat]').forEach((b) => {
    b.addEventListener('click', () => {
      appState.guideRosterFilter = b.dataset.gcat;
      audio.sfx('menuMove');
      renderStaticUI();
    });
  });
}

// === Render Online 1v1 Room Code Lobby ===
function renderOnlineLobby() {
  uiOverlay.className = 'interactive';
  uiOverlay.innerHTML = `
    <div class="menu-screen" style="justify-content:center">
      <div class="modal-box" style="width:min(580px,94%)">
        <div class="select-header">
          <span class="select-title">ONLINE 1v1 — SEND A CODE TO FIGHT</span>
          <button id="online-back" class="bar-btn">BACK</button>
        </div>
        <div style="font-family:var(--font-ui);font-size:9px;color:#22f2ff">${appState.onlineMsg}</div>
        <div class="modal-grid">
          <div>
            <div class="modal-section-title">HOST A 1v1 MATCH (P1)</div>
            <button id="btn-create-code" class="action-btn" style="width:100%;margin-bottom:6px">1. GENERATE INVITE CODE</button>
            <textarea id="host-out-code" class="code-box" readonly placeholder="Your invite code will appear here...">${appState.onlineGeneratedCode}</textarea>
            <button id="btn-copy-code" class="bar-btn" style="margin-top:4px;width:100%">COPY CODE TO CLIPBOARD</button>
            <div style="margin:6px 0 4px;font-size:8px;color:#94a3b8">2. Paste friend's Reply Code below:</div>
            <textarea id="host-in-answer" class="code-box" placeholder="Paste friend's reply code here..."></textarea>
            <button id="btn-accept-answer" class="action-btn" style="width:100%;margin-top:4px;white-space:nowrap">3. CONNECT & FIGHT ▶</button>
          </div>
          <div>
            <div class="modal-section-title">JOIN A FRIEND'S CODE (P2)</div>
            <div style="font-size:8px;color:#94a3b8;margin-bottom:4px">1. Paste Host's Invite Code:</div>
            <textarea id="guest-in-offer" class="code-box" placeholder="Paste BRAWL1-... invite code here..."></textarea>
            <button id="btn-join-code" class="action-btn" style="width:100%;margin:6px 0">2. GENERATE REPLY CODE</button>
            <div style="font-size:8px;color:#94a3b8;margin-bottom:4px">3. Send this Reply Code back to Host:</div>
            <textarea id="guest-out-answer" class="code-box" readonly placeholder="Your reply code appears here...">${netplay.role === 'guest' ? appState.onlineGeneratedCode : ''}</textarea>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('online-back')?.addEventListener('click', () => {
    netplay.close();
    appState.screen = 'title';
    renderStaticUI();
  });

  document.getElementById('btn-create-code')?.addEventListener('click', async () => {
    appState.onlineMsg = 'Gathering WebRTC P2P ICE candidates...';
    renderStaticUI();
    try {
      const code = await netplay.createHostCode();
      appState.onlineGeneratedCode = code;
      appState.onlineMsg = 'Invite Code Ready! Copy and send it to your opponent.';
    } catch (e) {
      appState.onlineMsg = 'WebRTC error: ' + e.message;
    }
    renderStaticUI();
  });

  document.getElementById('btn-copy-code')?.addEventListener('click', () => {
    if (appState.onlineGeneratedCode) {
      navigator.clipboard?.writeText(appState.onlineGeneratedCode).catch(() => {});
      appState.onlineMsg = 'Code copied to clipboard! Send it to your opponent.';
      renderStaticUI();
    }
  });

  document.getElementById('btn-accept-answer')?.addEventListener('click', async () => {
    const val = document.getElementById('host-in-answer')?.value || '';
    if (!val.trim()) return;
    try {
      await netplay.acceptGuestAnswer(val);
      appState.onlineMsg = 'Connecting peer-to-peer...';
    } catch (e) {
      appState.onlineMsg = 'Invalid reply code: ' + e.message;
    }
    renderStaticUI();
  });

  document.getElementById('btn-join-code')?.addEventListener('click', async () => {
    const val = document.getElementById('guest-in-offer')?.value || '';
    if (!val.trim()) return;
    appState.onlineMsg = 'Generating Guest Reply Code...';
    renderStaticUI();
    try {
      const reply = await netplay.joinWithHostCode(val);
      appState.onlineGeneratedCode = reply;
      appState.onlineMsg = 'Reply Code Ready! Send it back to Host to launch 1v1.';
    } catch (e) {
      appState.onlineMsg = 'Invalid invite code: ' + e.message;
    }
    renderStaticUI();
  });
}

// === Interactive 16-Bit SNES SOUND TEST Studio ===
function renderSoundTestModal() {
  uiOverlay.className = 'interactive';
  const sfxList = [
    ['lightHit', 'LIGHT HIT'], ['heavyHit', 'HEAVY SMASH'], ['parry', 'SF3 PARRY CHIME!'], ['block', 'GUARD BLOCK'],
    ['throwGrab', 'SLAM THROW'], ['specialCast', 'SPECIAL CAST'], ['superFlash', 'SUPER ART FLASH'],
    ['superBlast', 'SUPER HYPER-BEAM'], ['deckCrack', 'CONCRETE CRACK'], ['deckBreak', 'HIGHWAY BREAK!'],
    ['koBoom', 'K.O. BOOM!'], ['victoryFanfare', 'VICTORY FANFARE'],
  ];
  const voices = [
    ['ann_round1', 'ANNOUNCER: ROUND 1 FIGHT!'],
    ['ann_ko', 'ANNOUNCER: K.O.!!'],
    ['trump', 'TRUMP: MAKE AMERICA GREAT!'],
    ['therock', 'THE ROCK: SMELL WHAT I COOK!'],
    ['ramsay', 'GORDON RAMSAY: IT\'S RAW!'],
    ['snoop', 'SNOOP: FO SHIZZLE!'],
    ['santa', 'SANTA: NAUGHTY LIST!'],
    ['putin', 'PUTIN: SIBERIAN JUDO!'],
    ['jensen', 'JENSEN: THE MORE YOU BUY!'],
    ['ronaldo', 'RONALDO: SIUUUUU!'],
    ['mcgregor', 'MCGREGOR: PRECISION!'],
    ['taylor', 'TAYLOR: SHAKE IT OFF!'],
  ];

  uiOverlay.innerHTML = `
    <div class="menu-screen" style="justify-content:center">
      <div class="modal-box" style="width:min(600px,95%)">
        <div class="select-header">
          <span class="select-title">16-BIT ARCADE SOUND TEST STUDIO</span>
          <button id="close-st-btn" class="bar-btn">CLOSE</button>
        </div>
        <div style="font-family:var(--font-ui);font-size:8px;color:#22e584">
          AUDIO ENGINE: ${audio.isUnlocked ? 'LIVE & UNLOCKED' : 'CLICK ANY BUTTON BELOW TO UNLOCK BROWSER AUDIO'}
        </div>
        <div class="modal-section-title">16-BIT COMBAT & STAGE SFX</div>
        <div class="filter-tabs" style="justify-content:flex-start">
          ${sfxList.map(([id, label]) => `<button class="tab-btn" data-sfx="${id}">▶ ${label}</button>`).join('')}
        </div>
        <div class="modal-section-title">16-BIT CHIPTUNE STAGE MUSIC (BGM)</div>
        <div class="filter-tabs" style="justify-content:flex-start">
          ${Object.entries(STAGE_TRACKS).map(([id, t]) => `<button class="tab-btn ${audio.currentTrack === id ? 'active' : ''}" data-bgm="${id}">♪ ${t.name}</button>`).join('')}
        </div>
        <div class="modal-section-title">ARCADE ANNOUNCER & FIGHTER VOICE LINES</div>
        <div class="filter-tabs" style="justify-content:flex-start">
          ${voices.map(([line, label]) => `<button class="tab-btn" data-voice="${line.replace(/"/g, '&quot;')}">🔊 ${label}</button>`).join('')}
        </div>
      </div>
    </div>
  `;

  document.getElementById('close-st-btn')?.addEventListener('click', () => {
    appState.showSoundTest = false;
    appState.paused = false;
    renderStaticUI();
  });
  uiOverlay.querySelectorAll('[data-sfx]').forEach((b) => {
    b.addEventListener('click', () => {
      audio.unlock();
      audio.sfx(b.dataset.sfx);
    });
  });
  uiOverlay.querySelectorAll('[data-bgm]').forEach((b) => {
    b.addEventListener('click', () => {
      audio.unlock();
      audio.playBGM(b.dataset.bgm, 1.0);
      renderStaticUI();
    });
  });
  uiOverlay.querySelectorAll('[data-voice]').forEach((b) => {
    b.addEventListener('click', () => {
      audio.unlock();
      audio.playVoice(b.dataset.voice, { force: true, vol: 1.05 });
    });
  });
}

// === Render Static Menu Overlays (DOM) ===
function renderStaticUI() {
  if (appState.showSoundTest) {
    renderSoundTestModal();
    return;
  }
  if (appState.showGuideModal) {
    renderGuideModal();
    return;
  }

  if (appState.showControlsModal) {
    uiOverlay.className = 'interactive';
    const curFighter = appState.match ? appState.match.fighters[0].def : ROSTER[appState.p1Idx];
    uiOverlay.innerHTML = `
      <div class="menu-screen" style="justify-content:center">
        <div class="modal-box">
          <div class="select-header">
            <span class="select-title">SNES 12-INPUT CONTROLLER & MOVES</span>
            <button id="close-modal-btn" class="bar-btn">CLOSE (ESC)</button>
          </div>
          <div class="modal-grid">
            <div>
              <div class="modal-section-title">SNES PAD / GAMEPAD</div>
              <div><b>D-PAD:</b> Move, Crouch, Jump, Back-Block</div>
              <div><b>Y / X:</b> Light Punch / Heavy Punch (↓+X Launch)</div>
              <div><b>B / A:</b> Light Kick / Heavy Kick (↓+A Sweep)</div>
              <div><b>L:</b> Throw (Close) / <b>↓+L:</b> DECK BREAKER SLAM!</div>
              <div><b>R:</b> Dash • <b>Dir+R:</b> Easy Special!</div>
              <div><b>L + R (100%):</b> OVERCLOCK SUPER!</div>
              <div><b>START / SELECT:</b> Pause / Taunt (+12% Meter)</div>
            </div>
            <div>
              <div class="modal-section-title">KEYBOARD (P1 SOLO / 2P)</div>
              <div><b>Move:</b> WASD (or Arrows in 1P)</div>
              <div><b>Y / X:</b> U / I &nbsp;(or Z / X)</div>
              <div><b>B / A:</b> J / K &nbsp;(or C / V)</div>
              <div><b>L / R:</b> O or Q / L, E, or Space</div>
              <div><b>Taunt / Pause:</b> Tab or T / Enter or Esc</div>
              <div style="margin-top:6px;color:#ffdd33"><b>2P KB:</b> Arrows + N/M/,/./Slash/RShift</div>
            </div>
          </div>
          <div style="border-top:1px solid #2a345c;padding-top:8px;font-family:var(--font-ui);font-size:9px;color:#e2e8f0;line-height:1.55">
            <div class="modal-section-title">${curFighter.fullName} — MEME MOVESET</div>
            <div><b>${curFighter.moves.qcf.name}:</b> ${curFighter.moves.qcf.input}</div>
            <div><b>${curFighter.moves.dp.name}:</b> ${curFighter.moves.dp.input}</div>
            <div><b>${curFighter.moves.qcb.name}:</b> ${curFighter.moves.qcb.input}</div>
            <div style="color:#ffdd33"><b>${curFighter.moves.super.name}:</b> ${curFighter.moves.super.input}</div>
          </div>
        </div>
      </div>
    `;
    document.getElementById('close-modal-btn')?.addEventListener('click', () => {
      appState.showControlsModal = false;
      appState.paused = false;
      renderStaticUI();
    });
    return;
  }

  if (appState.screen === 'online_lobby') {
    renderOnlineLobby();
    return;
  }

  if (appState.screen === 'title') {
    uiOverlay.className = 'interactive';
    uiOverlay.innerHTML = `
      <div class="menu-screen">
        <div class="title-logo-wrap">
          <div class="title-super">HD-2D / 16-BIT GLOBAL ARCADE EDITION</div>
          <h1 class="title-main">SUPER WORLD<br/>BRAWLERS</h1>
          <div class="title-sub">${ROSTER.length} WORLDWIDE FIGHTERS • ${STAGES.length} GLOBAL BATTLEGROUNDS • CLICKABLE WORLD MAP</div>
        </div>

        <div class="menu-list">
          ${TITLE_OPTIONS.map((opt, idx) => `
            <button class="menu-item ${idx === appState.menuIdx ? 'selected' : ''}" data-mode="${opt.id}">
              <span>${idx === appState.menuIdx ? '▶ ' : ''}${opt.label}</span>
              <span class="menu-tag">${opt.tag}</span>
            </button>
          `).join('')}
        </div>

        <div class="menu-footer">
          SNES USB / ANY GAMEPAD READY • MAX 12 SNES INPUTS • IDLE 8s FOR DEMO MODE
        </div>
      </div>
    `;
    uiOverlay.querySelectorAll('.menu-item').forEach((btn, idx) => {
      btn.addEventListener('mouseenter', () => {
        appState.titleIdleFrames = 0;
        if (appState.menuIdx !== idx) {
          appState.menuIdx = idx;
          audio.sfx('menuMove');
          renderStaticUI();
        }
      });
      btn.addEventListener('click', () => selectTitleMode(btn.dataset.mode));
    });
    return;
  }

  if (appState.screen === 'char_select') {
    uiOverlay.className = 'interactive';
    const p1 = ROSTER[appState.p1Idx];
    const p2 = ROSTER[appState.p2Idx];
    const filtered = getFilteredRoster();

    const renderCard = (f, side, label, isAlt) => `
      <div class="fighter-card ${side}">
        <div class="card-top">
          <canvas class="portrait-box" data-portrait="${f.id}" data-alt="${isAlt ? 1 : 0}" data-flip="${side === 'p2' ? 1 : 0}" width="64" height="64"></canvas>
          <div>
            <div style="font-family:var(--font-ui);font-size:8px;color:${side === 'p1' ? '#38bdf8' : '#ff477e'}">${label} • ${f.category}</div>
            <div class="card-name">${f.name}</div>
            <div class="card-sub">${f.title}</div>
            <div class="card-arch">${f.archetype}</div>
          </div>
        </div>
        <div>
          ${[['PWR', f.stats.power], ['SPD', f.stats.speed], ['TCH', f.stats.tech], ['DEF', f.stats.defense]].map(([k, v]) => `
            <div class="stat-row">
              <span class="stat-label">${k}</span>
              <div class="stat-track"><div class="stat-fill" style="width:${v * 10}%"></div></div>
            </div>
          `).join('')}
        </div>
        <div class="moves-mini">
          <div>• ${f.moves.qcf.name}</div>
          <div>• ${f.moves.dp.name}</div>
          <div>• ${f.moves.qcb.name}</div>
          <div style="color:#ffdd33">★ ${f.moves.super.name}</div>
        </div>
      </div>
    `;

    uiOverlay.innerHTML = `
      <div class="menu-screen" style="padding:10px 14px">
        <div class="select-header">
          <span class="select-title">SELECT FIGHTER (${ROSTER.length}) — ${appState.mode === 'arcade' ? 'ARCADE' : appState.selectingPlayer === 0 ? 'P1 PICK' : (appState.mode === 'versus_2p' ? 'P2 PICK' : 'CPU PICK')}</span>
          <div class="btn-row">
            <button id="btn-swap-color" class="bar-btn">ALT COLOR</button>
            <button id="btn-back-title" class="bar-btn">BACK</button>
          </div>
        </div>

        <div class="filter-tabs" style="margin-top:4px">
          ${ROSTER_CATEGORIES.map((c) => `
            <button class="tab-btn ${appState.charCategory === c ? 'active' : ''}" data-cat="${c}">${c}</button>
          `).join('')}
        </div>

        <div class="select-body" style="margin:2px 0">
          ${renderCard(p1, 'p1', 'P1', appState.p1Alt)}
          <div class="roster-grid">
            ${filtered.map(({ f, idx }) => `
              <div class="roster-cell ${idx === appState.p1Idx ? 'p1-sel' : ''} ${idx === appState.p2Idx ? 'p2-sel' : ''}" data-idx="${idx}">
                ${idx === appState.p1Idx ? '<span class="badge-p badge-p1">P1</span>' : ''}
                ${idx === appState.p2Idx ? `<span class="badge-p badge-p2">${appState.mode === 'versus_2p' ? 'P2' : 'CPU'}</span>` : ''}
                <canvas data-portrait="${f.id}" data-alt="0" data-flip="0" width="46" height="46"></canvas>
                <span>${f.name}</span>
              </div>
            `).join('')}
          </div>
          ${renderCard(p2, 'p2', appState.mode === 'versus_2p' ? 'P2' : 'CPU', appState.p2Alt)}
        </div>

        <div class="btn-row">
          <button id="btn-confirm-char" class="action-btn">
            ${appState.mode === 'arcade' ? 'START 10-STAGE WORLD TOUR ▶' : appState.mode === 'survival' ? 'START ENDLESS SURVIVAL ▶' : appState.selectingPlayer === 0 ? 'LOCK IN P1 ▶' : 'CHOOSE BATTLEGROUND ▶'}
          </button>
        </div>
      </div>
    `;

    uiOverlay.querySelectorAll('canvas[data-portrait]').forEach((c) => {
      const f = ROSTER.find((r) => r.id === c.dataset.portrait);
      if (f) {
        const pctx = c.getContext('2d');
        pctx.imageSmoothingEnabled = false;
        drawFighterPortrait(pctx, f, 0, 0, c.width, c.dataset.alt === '1', c.dataset.flip === '1');
      }
    });

    uiOverlay.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.charCategory = btn.dataset.cat;
        audio.sfx('menuMove');
        renderStaticUI();
      });
    });

    uiOverlay.querySelectorAll('.roster-cell').forEach((cell) => {
      cell.addEventListener('click', () => {
        const idx = Number(cell.dataset.idx);
        if (appState.selectingPlayer === 0) appState.p1Idx = idx;
        else appState.p2Idx = idx;
        audio.sfx('menuMove');
        renderStaticUI();
      });
    });

    document.getElementById('btn-swap-color')?.addEventListener('click', () => {
      if (appState.selectingPlayer === 0) appState.p1Alt = !appState.p1Alt;
      else appState.p2Alt = !appState.p2Alt;
      audio.sfx('menuMove');
      renderStaticUI();
    });
    document.getElementById('btn-back-title')?.addEventListener('click', () => {
      audio.sfx('menuBack');
      if (appState.selectingPlayer === 1) appState.selectingPlayer = 0;
      else appState.screen = 'title';
      renderStaticUI();
    });
    document.getElementById('btn-confirm-char')?.addEventListener('click', () => {
      audio.sfx('menuConfirm');
      if (appState.mode === 'arcade') startArcadeLadder();
      else if (appState.mode === 'survival') startSurvivalGauntlet();
      else if (appState.selectingPlayer === 0) { appState.selectingPlayer = 1; renderStaticUI(); }
      else { appState.screen = 'stage_select'; renderStaticUI(); }
    });
    return;
  }

  if (appState.screen === 'stage_select') {
    uiOverlay.className = 'interactive';
    const filtered = getFilteredStages();
    const curStage = STAGES[appState.stageIdx] || STAGES[0];
    const isMap = appState.stageViewMode === 'map';

    const mapHtml = `
      <div class="world-map-wrap">
        <svg class="world-map-svg" viewBox="0 0 1000 500" preserveAspectRatio="none">
          <!-- Glowing 16-bit Lat/Lon Arcade Grid -->
          <g stroke="rgba(56,189,248,0.16)" stroke-width="1">
            ${[100,200,300,400,500,600,700,800,900].map((x) => `<line x1="${x}" y1="0" x2="${x}" y2="500"/>`).join('')}
            ${[80,165,250,335,420].map((y) => `<line x1="0" y1="${y}" x2="1000" y2="${y}"/>`).join('')}
          </g>
          <!-- Arctic North Pole Ice Cap -->
          <path d="M220,22 Q500,52 780,22 L780,0 L220,0 Z" fill="#bfefff" fill-opacity="0.65" stroke="#ffffff" stroke-width="1.5"/>
          <text x="500" y="30" fill="#ffffff" font-size="13" font-family="monospace" text-anchor="middle" font-weight="bold">★ NORTH POLE (SANTA) ★</text>
          <!-- North America -->
          <path d="M75,85 L220,75 L340,120 L310,185 L255,220 L215,245 L180,210 L125,180 L90,140 Z" fill="#1e5c45" stroke="#38f8b0" stroke-width="1.5"/>
          <!-- South America -->
          <path d="M245,258 L325,270 L395,335 L350,415 L295,435 L270,350 L240,295 Z" fill="#1e5c45" stroke="#38f8b0" stroke-width="1.5"/>
          <!-- Europe -->
          <path d="M445,95 L575,85 L595,155 L545,175 L475,165 L445,135 Z" fill="#235c50" stroke="#38f8b0" stroke-width="1.5"/>
          <!-- Africa -->
          <path d="M455,185 L575,185 L620,255 L580,385 L515,390 L465,295 L445,235 Z" fill="#285845" stroke="#38f8b0" stroke-width="1.5"/>
          <!-- Asia -->
          <path d="M585,80 L875,90 L915,185 L845,245 L750,255 L650,225 L595,165 Z" fill="#1e544b" stroke="#38f8b0" stroke-width="1.5"/>
          <!-- Australia -->
          <path d="M815,325 L930,320 L945,395 L865,410 L815,375 Z" fill="#2a5a4a" stroke="#38f8b0" stroke-width="1.5"/>
          <!-- Antarctica Ice Continent -->
          <path d="M180,468 Q500,442 840,468 L840,500 L180,500 Z" fill="#d4f6ff" fill-opacity="0.72" stroke="#ffffff" stroke-width="1.5"/>
          <text x="510" y="492" fill="#0b2239" font-size="13" font-family="monospace" text-anchor="middle" font-weight="bold">ANTARCTICA ICE SHELF</text>
        </svg>
        ${filtered.map(({ s, idx }) => {
          const pt = STAGE_MAP_COORDS[s.id] || { x: 50, y: 50 };
          const cls = s.region === 'POLAR' ? 'polar' : s.region === 'HIGHWAYS' ? 'highway' : s.region === 'BATTLEGROUNDS' ? 'battle' : '';
          return `<button class="map-pin ${cls} ${idx === appState.stageIdx ? 'selected' : ''}" data-sidx="${idx}" style="left:${pt.x}%;top:${pt.y}%" title="${s.name} — ${s.subtitle}"></button>`;
        }).join('')}
      </div>
      <div class="map-preview-bar">
        <div class="map-preview-thumb" style="background-image:url('${curStage.thumb}');filter:${curStage.thumbFilter || 'none'}"></div>
        <div style="flex:1;min-width:0">
          <div class="stage-name">${curStage.name} <span class="stage-badge" style="margin-left:6px">${curStage.badge}</span></div>
          <div class="stage-sub" style="margin-top:3px">${curStage.subtitle}</div>
        </div>
        <button id="btn-fight-now" class="action-btn">FIGHT! ▶</button>
      </div>
    `;

    const gridHtml = `
      <div class="stage-grid">
        ${filtered.map(({ s, idx }) => `
          <div class="stage-card ${idx === appState.stageIdx ? 'selected' : ''}" data-sidx="${idx}">
            <div class="stage-swatch" style="background-image:url('${s.thumb}');filter:${s.thumbFilter || 'none'}">
              <span class="stage-badge">${s.badge}</span>
            </div>
            <div class="stage-name">${s.name}</div>
            <div class="stage-sub">${s.subtitle}</div>
          </div>
        `).join('')}
      </div>
      <div class="btn-row">
        <button id="btn-fight-now" class="action-btn">FIGHT! ▶</button>
      </div>
    `;

    uiOverlay.innerHTML = `
      <div class="menu-screen" style="padding:10px 14px">
        <div class="select-header">
          <span class="select-title">${isMap ? 'WORLD MAP' : 'STAGE SELECT'} (${STAGES.length} LOCATIONS)</span>
          <div class="btn-row">
            <button id="btn-toggle-map" class="bar-btn" style="border-color:#ffdd33;color:#ffdd33">${isMap ? '▦ GRID VIEW' : '🗺 WORLD MAP'}</button>
            ${appState.mode === 'versus_cpu' ? `
              <button id="btn-ai-lvl" class="bar-btn">AI LV.${appState.aiLevel}: ${['ROOKIE', 'CHALLENGER', 'ARCADE', 'TOURNAMENT', 'GRANDMASTER', 'WORLD BOSS'][appState.aiLevel - 1]}</button>
            ` : ''}
            <button id="btn-back-char" class="bar-btn">BACK</button>
          </div>
        </div>

        <div class="filter-tabs" style="margin:3px 0">
          ${STAGE_REGIONS.map((r) => `
            <button class="tab-btn ${appState.stageRegion === r ? 'active' : ''}" data-reg="${r}">${r}</button>
          `).join('')}
        </div>

        ${isMap ? mapHtml : gridHtml}
      </div>
    `;

    document.getElementById('btn-toggle-map')?.addEventListener('click', () => {
      appState.stageViewMode = isMap ? 'grid' : 'map';
      audio.sfx('menuMove');
      renderStaticUI();
    });

    uiOverlay.querySelectorAll('[data-reg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.stageRegion = btn.dataset.reg;
        const first = getFilteredStages()[0];
        if (first) {
          appState.stageIdx = first.idx;
          appState.bgStagePreview = new StageController(STAGES[first.idx]);
        }
        audio.sfx('menuMove');
        renderStaticUI();
      });
    });

    uiOverlay.querySelectorAll('[data-sidx]').forEach((el) => {
      el.addEventListener('click', () => {
        appState.stageIdx = Number(el.dataset.sidx);
        appState.bgStagePreview = new StageController(STAGES[appState.stageIdx]);
        audio.sfx('menuMove');
        renderStaticUI();
      });
      el.addEventListener('dblclick', () => {
        appState.stageIdx = Number(el.dataset.sidx);
        audio.sfx('menuConfirm');
        startMatch();
      });
    });

    document.getElementById('btn-ai-lvl')?.addEventListener('click', () => {
      appState.aiLevel = (appState.aiLevel % 6) + 1;
      audio.sfx('menuMove');
      renderStaticUI();
    });
    document.getElementById('btn-back-char')?.addEventListener('click', () => {
      audio.sfx('menuBack');
      appState.screen = 'char_select';
      renderStaticUI();
    });
    document.getElementById('btn-fight-now')?.addEventListener('click', () => {
      audio.sfx('menuConfirm');
      startMatch();
    });
    return;
  }

  // Pause Menu or Match Over Victory Modal
  if (appState.screen === 'match' && appState.match) {
    if (appState.paused) {
      uiOverlay.className = 'interactive';
      uiOverlay.innerHTML = `
        <div class="menu-screen" style="justify-content:center">
          <div class="modal-box" style="text-align:center">
            <div class="select-title">PAUSED</div>
            <div class="btn-row" style="margin-top:6px">
              <button id="pm-resume" class="action-btn">RESUME</button>
              <button id="pm-guide" class="action-btn secondary">GAME GUIDE</button>
              <button id="pm-moves" class="action-btn secondary">MOVES</button>
              ${appState.mode === 'training' && appState.match.stage.canBreakDeck ? `<button id="pm-break" class="action-btn secondary">TEST DECK BREAK!</button>` : ''}
              <button id="pm-rematch" class="action-btn secondary">RESTART</button>
              <button id="pm-menu" class="action-btn secondary">MAIN MENU</button>
            </div>
          </div>
        </div>
      `;
      document.getElementById('pm-resume')?.addEventListener('click', () => { appState.paused = false; renderStaticUI(); });
      document.getElementById('pm-guide')?.addEventListener('click', () => { appState.showGuideModal = true; renderStaticUI(); });
      document.getElementById('pm-moves')?.addEventListener('click', () => { appState.showControlsModal = true; renderStaticUI(); });
      document.getElementById('pm-break')?.addEventListener('click', () => {
        appState.paused = false;
        renderStaticUI();
        appState.match.stage.triggerLayerBreak(430, particles, audio, camera);
      });
      document.getElementById('pm-rematch')?.addEventListener('click', () => startMatch());
      document.getElementById('pm-menu')?.addEventListener('click', () => {
        appState.paused = false;
        appState.screen = 'title';
        audio.playBGM('menu', 1.0);
        renderStaticUI();
      });
      return;
    }

    if (appState.match.phase === 'match_over') {
      const winF = appState.match.fighters[appState.match.winnerIdx];
      const isArcadeWin = appState.mode === 'arcade' && appState.match.winnerIdx === 0;
      const hasMoreArcade = isArcadeWin && appState.arcadeStageIdx < appState.arcadeQueue.length - 1;
      const isSurvivalWin = appState.mode === 'survival' && appState.match.winnerIdx === 0;
      if (isSurvivalWin) {
        appState.survivalStreak++;
        appState.survivalCarryHp = appState.match.fighters[0].hp;
        if (appState.survivalStreak > appState.bestSurvival) {
          appState.bestSurvival = appState.survivalStreak;
          localStorage.setItem('ww_best_survival', String(appState.bestSurvival));
          TITLE_OPTIONS[1].tag = `BEST STREAK: ${appState.bestSurvival}`;
        }
      }
      if (winF.def.id === 'trump') {
        audio.speak("I'm going to make America great!", { pitch: 0.82, rate: 1.05, force: true });
      }

      uiOverlay.className = 'interactive';
      uiOverlay.innerHTML = `
        <div class="menu-screen" style="justify-content:center">
          <div class="modal-box" style="text-align:center">
            <div style="font-family:var(--font-ui);font-size:10px;color:#22f2ff">
              ${isArcadeWin && !hasMoreArcade ? '★ GLOBAL WORLD CHAMPION CROWNED! ★' :
                isSurvivalWin ? `SURVIVAL STREAK: ${appState.survivalStreak} (BEST: ${appState.bestSurvival}) • +35% HP RESTORED!` :
                appState.mode === 'arcade' ? `WORLD TOUR STAGE ${appState.arcadeStageIdx + 1} / ${appState.arcadeQueue.length}` : 'MATCH COMPLETE'}
            </div>
            <div class="select-title" style="font-size:18px">${winF.def.fullName} WINS!</div>
            <div style="display:flex;justify-content:center">
              <canvas id="win-portrait" width="76" height="76" style="image-rendering:pixelated"></canvas>
            </div>
            <div style="font-family:var(--font-ui);font-size:11px;color:#f8fafc;line-height:1.5">${winF.def.winQuote}</div>
            <div class="btn-row" style="margin-top:6px">
              ${hasMoreArcade ? `<button id="vo-next" class="action-btn">NEXT WORLD STAGE (AI LV.${appState.arcadeQueue[appState.arcadeStageIdx + 1].aiLevel}) ▶</button>` :
                isSurvivalWin ? `<button id="vo-surv" class="action-btn">NEXT CHALLENGER (STREAK ${appState.survivalStreak + 1}) ▶</button>` :
                `<button id="vo-rematch" class="action-btn">REMATCH ▶</button>`}
              <button id="vo-chars" class="action-btn secondary">FIGHTER SELECT</button>
              <button id="vo-title" class="action-btn secondary">MAIN MENU</button>
            </div>
          </div>
        </div>
      `;
      const wp = document.getElementById('win-portrait');
      if (wp) {
        const wctx = wp.getContext('2d');
        wctx.imageSmoothingEnabled = false;
        drawFighterPortrait(wctx, winF.def, 0, 0, 76, winF.palette === winF.def.altPalette, false);
      }
      document.getElementById('vo-next')?.addEventListener('click', () => {
        appState.arcadeStageIdx++;
        launchArcadeBout();
      });
      document.getElementById('vo-surv')?.addEventListener('click', () => {
        launchNextSurvivalBout();
      });
      document.getElementById('vo-rematch')?.addEventListener('click', () => startMatch());
      document.getElementById('vo-chars')?.addEventListener('click', () => {
        appState.screen = 'char_select';
        appState.selectingPlayer = 0;
        audio.playBGM('menu', 1.0);
        renderStaticUI();
      });
      document.getElementById('vo-title')?.addEventListener('click', () => {
        appState.screen = 'title';
        audio.playBGM('menu', 1.0);
        renderStaticUI();
      });
      return;
    }

    uiOverlay.className = '';
  }
}

function hudEl(id) {
  return document.getElementById(id);
}

function setHudText(id, text) {
  const el = hudEl(id);
  if (el && el.textContent !== text) el.textContent = text;
}

function setHudWidth(id, pct) {
  const el = hudEl(id);
  if (!el) return;
  const next = `${pct}%`;
  if (el.style.width !== next) el.style.width = next;
}

function setHudClass(id, className, on) {
  const el = hudEl(id);
  if (el) el.classList.toggle(className, !!on);
}

function ensureMatchHud() {
  if (hudEl('match-hud')) return;
  uiOverlay.className = appState.screen === 'demo' ? 'interactive' : '';
  uiOverlay.innerHTML = `
    <div id="match-hud">
      <div class="hud-top">
        <img id="hud-p1-portrait" class="hud-portrait" alt="" />
        <div class="hud-side left">
          <div class="hud-name-row">
            <span id="hud-p1-name" class="hud-name"></span>
            <div class="round-dots">
              <span id="hud-p1-dot-1" class="round-dot"></span>
              <span id="hud-p1-dot-2" class="round-dot"></span>
            </div>
          </div>
          <div class="hp-bar-outer">
            <div id="hud-p1-drain" class="hp-drain"></div>
            <div id="hud-p1-fill" class="hp-fill"></div>
          </div>
          <div class="stun-bar-outer"><div id="hud-p1-stun" class="stun-fill"></div></div>
        </div>
        <div id="hud-timer" class="hud-timer"></div>
        <div class="hud-side right">
          <div class="hud-name-row">
            <span id="hud-p2-name" class="hud-name"></span>
            <div class="round-dots">
              <span id="hud-p2-dot-1" class="round-dot"></span>
              <span id="hud-p2-dot-2" class="round-dot"></span>
            </div>
          </div>
          <div class="hp-bar-outer">
            <div id="hud-p2-drain" class="hp-drain"></div>
            <div id="hud-p2-fill" class="hp-fill"></div>
          </div>
          <div class="stun-bar-outer right"><div id="hud-p2-stun" class="stun-fill"></div></div>
        </div>
        <img id="hud-p2-portrait" class="hud-portrait flip" alt="" />
      </div>
      <div class="hud-sub-bar">
        <div class="super-wrap left">
          <div class="super-outer"><div id="hud-p1-super" class="super-fill"></div></div>
          <div id="hud-p1-super-label" class="super-label"></div>
        </div>
        <div class="deck-hud">
          <div id="hud-deck-title" class="deck-hud-title"></div>
          <div id="hud-deck-meter" class="deck-meter"><div id="hud-deck-fill" class="deck-meter-fill"></div></div>
        </div>
        <div class="super-wrap right" style="align-items:flex-end">
          <div class="super-outer" style="width:100%"><div id="hud-p2-super" class="super-fill" style="margin-left:auto"></div></div>
          <div id="hud-p2-super-label" class="super-label"></div>
        </div>
      </div>
      <div id="hud-feed-left" class="battle-feed-left"></div>
      <div id="hud-feed-right" class="battle-feed-right"></div>
      <div id="hud-banner" class="center-banner" hidden>
        <div id="hud-banner-big" class="banner-big"></div>
        <div id="hud-banner-sub" class="banner-sub" hidden></div>
      </div>
      <div id="hud-pad" class="snes-pad-vis" hidden>
        <div class="snes-dpad">
          <div class="dpad-cell blank"></div><div id="pad-UP" class="dpad-cell"></div><div class="dpad-cell blank"></div>
          <div id="pad-LEFT" class="dpad-cell"></div><div class="dpad-cell"></div><div id="pad-RIGHT" class="dpad-cell"></div>
          <div class="dpad-cell blank"></div><div id="pad-DOWN" class="dpad-cell"></div><div class="dpad-cell blank"></div>
        </div>
        <div class="snes-mid">
          <div class="snes-shoulders">
            <span id="pad-L" class="snes-pill">L: THROW/SLAM</span>
            <span id="pad-R" class="snes-pill">R: DASH/SP</span>
          </div>
          <div class="snes-shoulders">
            <span id="pad-SELECT" class="snes-pill">SEL</span>
            <span id="pad-START" class="snes-pill">START</span>
          </div>
        </div>
        <div class="snes-face">
          <div></div><div id="pad-X" class="face-btn fb-x">X</div><div></div>
          <div id="pad-Y" class="face-btn fb-y">Y</div><div></div><div id="pad-A" class="face-btn fb-a">A</div>
          <div></div><div id="pad-B" class="face-btn fb-b">B</div><div></div>
        </div>
      </div>
      <div id="demo-press-start" hidden style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;padding-bottom:16px;cursor:pointer;pointer-events:auto">
        <div class="demo-blink" style="font-size:11px;color:#ffdd33;background:rgba(8,10,20,0.84);border:2px solid #ffdd33;padding:7px 14px;border-radius:4px;text-shadow:2px 2px 0 #140924">
          DEMO PLAY — PRESS START OR CLICK TO PLAY
        </div>
      </div>
      <button id="btn-unlock-audio" hidden style="position:absolute;bottom:14px;right:14px;z-index:20;pointer-events:auto;font-family:var(--font-pixel);font-size:8px;padding:6px 10px;background:#ef4444;color:#fff;border:2px solid #ffdd33;border-radius:4px;cursor:pointer">
        🔊 ENABLE AUDIO
      </button>
    </div>
  `;
  hudEl('demo-press-start')?.addEventListener('click', exitDemoToTitle);
  hudEl('btn-unlock-audio')?.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.unlock();
    audio.sfx('menuConfirm');
    const bgm = appState.match?.stage?.def?.bgm;
    if (bgm) audio.playBGM(bgm, 1.0);
  });
}

function syncBattleFeed(containerId, items = []) {
  const root = hudEl(containerId);
  if (!root) return;
  while (root.children.length > items.length) root.removeChild(root.lastChild);
  while (root.children.length < items.length) {
    const node = document.createElement('div');
    node.className = 'battle-feed-item';
    root.appendChild(node);
  }
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const node = root.children[i];
    if (node.textContent !== item.text) node.textContent = item.text;
    if (node.style.color !== item.color) node.style.color = item.color;
    const op = Math.max(0, Math.min(1, item.life / 18)).toFixed(2);
    if (node.style.opacity !== op) node.style.opacity = op;
  }
}

function syncPadOverlay() {
  const pad = hudEl('hud-pad');
  if (!pad) return;
  pad.hidden = !appState.showPadOverlay;
  if (!appState.showPadOverlay) return;
  const c = input.getChannel(0).curr;
  for (const btn of ['UP', 'DOWN', 'LEFT', 'RIGHT', 'Y', 'X', 'B', 'A', 'L', 'R', 'START', 'SELECT']) {
    hudEl(`pad-${btn}`)?.classList.toggle('on', !!c[btn]);
  }
}

// Live Match HUD + Optional Live Visual SNES Controller
function updateMatchHUD() {
  const m = appState.match;
  if (!m || appState.paused || appState.showControlsModal || appState.showGuideModal || m.phase === 'match_over') return;

  ensureMatchHud();

  const [f1, f2] = m.fighters;
  const p1Pct = Math.max(0, (f1.hp / f1.maxHp) * 100);
  const p1Drain = Math.max(0, (f1.displayHp / f1.maxHp) * 100);
  const p2Pct = Math.max(0, (f2.hp / f2.maxHp) * 100);
  const p2Drain = Math.max(0, (f2.displayHp / f2.maxHp) * 100);
  const s1Pct = (f1.superMeter / MAX_SUPER) * 100;
  const s2Pct = (f2.superMeter / MAX_SUPER) * 100;
  const p1StunPct = Math.max(0, Math.min(100, (f1.stun / (f1.maxStun || 100)) * 100));
  const p2StunPct = Math.max(0, Math.min(100, (f2.stun / (f2.maxStun || 100)) * 100));

  const p1Portrait = hudEl('hud-p1-portrait');
  const p2Portrait = hudEl('hud-p2-portrait');
  const p1Src = getFighterPortraitDataUrl(f1.def);
  const p2Src = getFighterPortraitDataUrl(f2.def);
  if (p1Portrait && p1Portrait.getAttribute('src') !== p1Src) {
    p1Portrait.src = p1Src;
    p1Portrait.alt = f1.def.name;
  }
  if (p2Portrait && p2Portrait.getAttribute('src') !== p2Src) {
    p2Portrait.src = p2Src;
    p2Portrait.alt = f2.def.name;
  }

  setHudText('hud-p1-name', f1.def.name);
  setHudText('hud-p2-name', f2.def.name);
  setHudClass('hud-p1-dot-1', 'won', f1.roundsWon >= 1);
  setHudClass('hud-p1-dot-2', 'won', f1.roundsWon >= 2);
  setHudClass('hud-p2-dot-1', 'won', f2.roundsWon >= 1);
  setHudClass('hud-p2-dot-2', 'won', f2.roundsWon >= 2);
  setHudWidth('hud-p1-drain', p1Drain);
  setHudWidth('hud-p1-fill', p1Pct);
  setHudWidth('hud-p2-drain', p2Drain);
  setHudWidth('hud-p2-fill', p2Pct);
  setHudClass('hud-p1-fill', 'danger', p1Pct < 25);
  setHudClass('hud-p2-fill', 'danger', p2Pct < 25);
  setHudWidth('hud-p1-stun', p1StunPct);
  setHudWidth('hud-p2-stun', p2StunPct);
  setHudClass('hud-p1-stun', 'dizzy', f1.dizzyTimer > 0);
  setHudClass('hud-p2-stun', 'dizzy', f2.dizzyTimer > 0);
  setHudText('hud-timer', m.mode === 'training' ? '∞' : String(m.timer).padStart(2, '0'));

  setHudWidth('hud-p1-super', s1Pct);
  setHudWidth('hud-p2-super', s2Pct);
  setHudClass('hud-p1-super', 'max', s1Pct >= 100);
  setHudClass('hud-p2-super', 'max', s2Pct >= 100);
  setHudText('hud-p1-super-label', s1Pct >= 100 ? 'OVERCLOCK READY! (L + R)' : `SUPER ${Math.floor(s1Pct)}%`);
  setHudText('hud-p2-super-label', s2Pct >= 100 ? 'OVERCLOCK READY!' : `SUPER ${Math.floor(s2Pct)}%`);

  const modeBadge = appState.mode === 'arcade' && appState.screen === 'match'
    ? ` • STG ${appState.arcadeStageIdx + 1}/10 (AI LV.${appState.aiLevel})`
    : appState.mode === 'survival' && appState.screen === 'match'
      ? ` • SURVIVAL #${appState.survivalStreak + 1} (AI LV.${appState.aiLevel})`
      : '';
  const pingBadge = (netplay.status === 'connected' ? ` • P2P ${netplay.pingMs}ms` : '') + modeBadge;
  setHudText('hud-deck-title', `${m.stage.currentLayer.name}${pingBadge}`);
  const deckMeter = hudEl('hud-deck-meter');
  if (deckMeter) deckMeter.hidden = !m.stage.canBreakDeck;
  if (m.stage.canBreakDeck) setHudWidth('hud-deck-fill', Math.round(m.stage.deckIntegrityRatio * 100));

  syncBattleFeed('hud-feed-left', m.battleFeed?.left);
  syncBattleFeed('hud-feed-right', m.battleFeed?.right);

  const banner = hudEl('hud-banner');
  const bannerSub = hudEl('hud-banner-sub');
  if (banner) {
    banner.hidden = !m.bannerText;
    if (m.bannerText) {
      setHudText('hud-banner-big', m.bannerText);
      if (bannerSub) {
        bannerSub.hidden = !m.bannerSub;
        if (m.bannerSub) setHudText('hud-banner-sub', m.bannerSub);
      }
    }
  }

  syncPadOverlay();

  const demoBanner = hudEl('demo-press-start');
  if (demoBanner) demoBanner.hidden = appState.screen !== 'demo';
  const audioBtn = hudEl('btn-unlock-audio');
  if (audioBtn) audioBtn.hidden = !(!audio.isUnlocked && audio.enabled);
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

    // STREET FIGHTER III: 3RD STRIKE DRAMATIC SUPER ART PORTRAIT CUT-IN SLASH BANNER!
    if (camera.superFreeze > 0 && camera.superOwner) {
      const so = camera.superOwner;
      const t = 1 - camera.superFreeze / 34;
      const slide = Math.min(1, t * 4.5);
      const isLeft = so.playerIdx === 0;
      const acc = so.palette?.accent || '#38bdf8';
      const pCanvas = getFighterPortraitCanvas(so.def);

      ctx.save();
      // Diagonal electric speed-band across upper mid-screen
      const bandY = 102;
      const bandH = 74;
      ctx.beginPath();
      ctx.moveTo(0, bandY + 8);
      ctx.lineTo(GAME_W, bandY - 8);
      ctx.lineTo(GAME_W, bandY + bandH - 8);
      ctx.lineTo(0, bandY + bandH + 8);
      ctx.closePath();
      ctx.save();
      ctx.clip();

      const grad = ctx.createLinearGradient(0, bandY, GAME_W, bandY);
      grad.addColorStop(0, 'rgba(6, 10, 28, 0.96)');
      grad.addColorStop(0.5, acc + 'cc');
      grad.addColorStop(1, 'rgba(6, 10, 28, 0.96)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, bandY - 12, GAME_W, bandH + 24);

      // High-speed diagonal anime speed-lines inside cut-in
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 8; i++) {
        const lx = ((appState.globalFrame * 28 + i * 95) % (GAME_W + 120)) - 60;
        const ly = bandY + 10 + (i % 5) * 13;
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 70, ly - 3); ctx.stroke();
      }

      // Huge crisp zoomed 16-bit Pixel Fighter Cut-In Portrait cleanly clipped inside slash band!
      const px = isLeft ? -80 + slide * 124 : GAME_W + 80 - slide * 204;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (!isLeft) {
        ctx.translate(px + 82, bandY - 6);
        ctx.scale(-1, 1);
        ctx.drawImage(pCanvas, 0, 0, 82, 82);
      } else {
        ctx.drawImage(pCanvas, px, bandY - 6, 82, 82);
      }
      ctx.restore();
      ctx.restore(); // end clip

      // White & cyan crisp slash border rails
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, bandY + 8); ctx.lineTo(GAME_W, bandY - 8);
      ctx.moveTo(0, bandY + bandH + 8); ctx.lineTo(GAME_W, bandY + bandH - 8);
      ctx.stroke();

      // Bold SF3 SUPER ART typography
      const tx = isLeft ? 142 : GAME_W - 142;
      ctx.textAlign = isLeft ? 'left' : 'right';
      ctx.font = 'italic 900 12px "Impact", "Arial Black", sans-serif';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('★ SUPER ART ★', tx, bandY + 23);
      ctx.font = 'italic 900 22px "Impact", "Arial Black", sans-serif';
      ctx.fillStyle = '#090b14';
      ctx.fillText((so.currentMove?.name || 'OVERCLOCK!').toUpperCase(), tx + 2, bandY + 48);
      ctx.fillStyle = '#ffffff';
      ctx.fillText((so.currentMove?.name || 'OVERCLOCK!').toUpperCase(), tx, bandY + 46);
      ctx.font = 'italic 700 11px "Arial", sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText(`"${so.def.tauntText || ''}"`, tx, bandY + 64);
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

preloadAllAssets().then(() => {
  if (!isUnloading) startAttractDemo();
});
rafId = requestAnimationFrame(tick);
