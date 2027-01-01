// Match launchers, SNES menu input, and retained-DOM screen/HUD controllers.
// Screen chrome lives in ui/menus.js; live HUD lives in ui/hud.js.

import { MatchEngine } from './engine/combat.js';
import { ROSTER } from './fighters/roster.js';
import { STAGES, StageController } from './stages/stages.js';
import { MatchHudController } from './ui/hud.js';
import { MenuUIController } from './ui/menus.js';
import {
  appState, audio, input, particles, camera, netplay, uiOverlay, syncHd2dStage,
} from './runtime.js';

export function setBootAssets(fn) {
  bootAssetsImpl = fn;
}
let bootAssetsImpl = () => {};
function bootAssets() {
  return bootAssetsImpl();
}

export const TITLE_OPTIONS = [
  { id: 'arcade', label: 'WORLD TOUR (1P LADDER)', tag: '10 STAGES • AI LV.1→6' },
  { id: 'survival', label: 'ENDLESS SURVIVAL', tag: `BEST STREAK: ${Number(localStorage.getItem('ww_best_survival') || '0')}` },
  { id: 'versus_cpu', label: 'VERSUS CPU', tag: `${ROSTER.length} FIGHTERS • ${STAGES.length} STAGES` },
  { id: 'versus_2p', label: '2P LOCAL VERSUS', tag: '2 PADS OR KB' },
  { id: 'online', label: 'ONLINE 1v1 (CODE)', tag: 'P2P ROOM CODE' },
  { id: 'training', label: 'TRAINING DOJO', tag: 'SNES PAD + DECK TEST' },
];

export function findIdxById(id) {
  const i = ROSTER.findIndex((f) => f.id === id);
  return i >= 0 ? i : 0;
}

export function findStageIdx(id) {
  const i = STAGES.findIndex((s) => s.id === id);
  return i >= 0 ? i : 0;
}

export function startAttractDemo() {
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

export function exitDemoToTitle() {
  audio.unlock();
  audio.sfx('menuConfirm');
  appState.screen = 'title';
  appState.titleIdleFrames = 0;
  appState.match = null;
  syncHd2dStage(appState.bgStagePreview);
  audio.playBGM('menu', 1.0);
  renderStaticUI();
}

export function selectTitleMode(modeId) {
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

export function startMatch() {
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

export function startArcadeLadder() {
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

export function launchArcadeBout() {
  const bout = appState.arcadeQueue[appState.arcadeStageIdx];
  appState.p2Idx = bout.oppIdx;
  appState.stageIdx = bout.stageIdx;
  appState.aiLevel = bout.aiLevel;
  startMatch();
}

export function startSurvivalGauntlet() {
  appState.survivalStreak = 0;
  appState.survivalCarryHp = null;
  launchNextSurvivalBout();
}

export function launchNextSurvivalBout() {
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

export function getFilteredRoster() {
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

export function getFilteredStages() {
  return STAGES.map((s, idx) => ({ s, idx })).filter(
    ({ s }) => appState.stageRegion === 'ALL' || s.region === appState.stageRegion
  );
}

export function confirmCharSelection() {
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

export function previewStageByIdx(idx) {
  if (!STAGES[idx]) return;
  appState.stageIdx = idx;
  appState.bgStagePreview = new StageController(STAGES[idx]);
  syncHd2dStage(appState.bgStagePreview);
}

// === Retained-DOM UI Controllers (Zero innerHTML Dumps) ===
export const matchHud = new MatchHudController({
  uiOverlay,
  onExitDemo: exitDemoToTitle,
  onUnlockAudio: () => {
    audio.unlock();
    audio.sfx('menuConfirm');
    const bgm = appState.match?.stage?.def?.bgm;
    if (bgm) audio.playBGM(bgm, 1.0);
  },
});

export const menuUI = new MenuUIController({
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

export function renderStaticUI() {
  const handled = menuUI.sync();
  if (!handled && (appState.screen === 'match' || appState.screen === 'demo')) {
    updateMatchHUD();
  }
}

export function updateMatchHUD() {
  matchHud.update({ appState, input, netplay, audio });
}

// === Menu Navigation via SNES Controller / Keyboard ===
export function handleMenuInputs() {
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
