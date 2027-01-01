// Shared cabinet DOM, engine services, HD-2D handle, and app session state.

import { RetroAudio } from './engine/audio.js';
import { InputManager } from './engine/input.js';
import { ParticleSystem } from './engine/particles.js';
import { Camera } from './engine/camera.js';
import { NetplaySession } from './engine/netplay.js';
import { HD2DDioramaRenderer } from './engine/hd2dDiorama.js';
import { STAGES, StageController } from './stages/stages.js';

export const webglCanvas = document.getElementById('hd2d-webgl-canvas');
export const canvas = document.getElementById('game-canvas');
export const ctx = canvas.getContext('2d');
export const glowCanvas = document.getElementById('glow-canvas');
export const glowCtx = glowCanvas.getContext('2d');
export const screenFrame = document.getElementById('screen-frame');
export const uiOverlay = document.getElementById('ui-overlay');
export const gamepadStatus = document.getElementById('gamepad-status');
export const perfDebugEl = document.getElementById('perf-debug');

ctx.imageSmoothingEnabled = false;
glowCtx.imageSmoothingEnabled = false;

export let hd2d = null;
export let hd2dInitError = '';
export let lastHd2dStageKey = '';
try {
  if (webglCanvas) {
    hd2d = new HD2DDioramaRenderer(webglCanvas);
  }
} catch (err) {
  console.warn('HD2DDioramaRenderer init failed, falling back to 2D:', err);
  hd2dInitError = err?.message || 'WebGL context unavailable';
  hd2d = null;
}

export function syncHd2dStage(stageCtrl) {
  if (!hd2d?.ready || !stageCtrl?.def) return;
  const key = `${stageCtrl.def.id}:${stageCtrl.layerIndex ?? 0}`;
  if (key !== lastHd2dStageKey) {
    lastHd2dStageKey = key;
    hd2d.setStage(stageCtrl.def, stageCtrl.layerIndex ?? 0);
  }
}

export const audio = new RetroAudio();
export const input = new InputManager();
export const particles = new ParticleSystem();
export const camera = new Camera();
export const netplay = new NetplaySession();

export const appState = {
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

export const perfState = { lastDrawPath: 'boot' };
