// SUPER WORLD BRAWLERS — Main Game Orchestrator, 60 Hz Sim Loop & UI Integration
// Screens live in screens.js (plus ui/menus.js); HUD in ui/hud.js; draw path in matchView.js.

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
  VISUAL_MODES, VISUAL_MODE_LABELS,
} from './engine/constants.js';
import { ASSETS, preloadAllAssets } from './engine/assets.js';
import {
  appState, audio, input, netplay, hd2d, screenFrame, gamepadStatus, perfDebugEl,
  particles, camera, perfState,
} from './runtime.js';
import {
  startAttractDemo, startMatch, handleMenuInputs, renderStaticUI, updateMatchHUD, menuUI,
  setBootAssets,
} from './screens.js';
import { renderFrame } from './matchView.js';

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

let prevMatchPhase = '';
let rafId = 0;
let isUnloading = false;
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
    `draw ${perfState.lastDrawPath}\n` +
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

setBootAssets(bootAssets);
bootAssets();
rafId = requestAnimationFrame(tick);
