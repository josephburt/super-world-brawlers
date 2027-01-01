// Retained-DOM Menus, Character Select, World Map, Loading/Error/Empty States & Modals
// Zero innerHTML dumps; char select never repaints 81 canvases on cursor moves.

import { ROSTER, ROSTER_CATEGORIES } from '../fighters/roster.js';
import { STAGES, STAGE_REGIONS, STAGE_MAP_COORDS } from '../stages/stages.js';
import { STAGE_TRACKS } from '../engine/audio.js';
import { getFighterPortraitDataUrl } from '../fighters/spriteRenderer.js';
import { el, svgEl, setText, setWidth, setClass, setHidden, stopInputBubble } from './dom.js';

const AI_LEVEL_NAMES = ['ROOKIE', 'CHALLENGER', 'ARCADE', 'TOURNAMENT', 'GRANDMASTER', 'WORLD BOSS'];

const MODE_DESCRIPTIONS = {
  arcade: {
    kicker: '10-STAGE GLOBAL LADDER',
    desc: 'Battle across 10 iconic world battlegrounds as AI scales from Lv.1 Rookie to the Lv.6 World Boss atop the 6-layer Dallas High Five.',
    bullets: ['10 curated world tour stops', 'Progressive AI Lv.1 → Lv.6', 'Final boss on 6-layer highway deck'],
  },
  survival: {
    kicker: 'ENDLESS GAUNTLET',
    desc: 'Face randomized challengers and stages non-stop. Recover 35% HP between wins while difficulty climbs every two victories.',
    bullets: ['+35% HP recovery after each win', 'AI scales smoothly up to Lv.6', 'Tracks your all-time best streak'],
  },
  versus_cpu: {
    kicker: 'SINGLE MATCH VS AI',
    desc: 'Pick both fighters, pick any of the 42 global stages on the interactive World Map, and tune AI difficulty from Rookie to World Boss.',
    bullets: ['Full 81-fighter roster access', '42 global arenas & polar ice stages', '6 selectable AI tiers'],
  },
  versus_2p: {
    kicker: 'LOCAL HEAD-TO-HEAD',
    desc: 'Classic couch versus with 2 USB/Bluetooth gamepads or split keyboard layouts strictly adhering to the 12-input SNES spec.',
    bullets: ['Dual Gamepad API auto-detect', 'Split keyboard support built in', 'Instant rematch & alt palettes'],
  },
  online: {
    kicker: 'DIRECT P2P WEBRTC',
    desc: 'Exchange a shareable BRAWL1 invite/reply code to fight directly peer-to-peer with 2-byte SNES input packets and live ping readout.',
    bullets: ['Zero-account WebRTC DataChannel', 'Live P2P latency readout in HUD', 'Copy/paste invite & reply codes'],
  },
  training: {
    kicker: 'COMBO & DECK LAB',
    desc: 'Infinite timer, live SNES 12-button controller visualizer, and on-demand multi-layer highway deck break testing.',
    bullets: ['Live SNES pad input display', 'Infinite round clock', 'Pause menu Deck Break trigger'],
  },
};

const SOUND_TEST_SFX = [
  ['lightHit', 'LIGHT HIT'],
  ['heavyHit', 'HEAVY SMASH'],
  ['parry', 'PARRY CHIME'],
  ['block', 'GUARD BLOCK'],
  ['throwGrab', 'SLAM THROW'],
  ['specialCast', 'SPECIAL CAST'],
  ['superFlash', 'SUPER FLASH'],
  ['superBlast', 'HYPER BEAM'],
  ['deckCrack', 'DECK CRACK'],
  ['deckBreak', 'HIGHWAY BREAK'],
  ['koBoom', 'K.O. BOOM'],
  ['victoryFanfare', 'VICTORY FANFARE'],
];

const SOUND_TEST_VOICES = [
  ['ann_round1', 'ANNOUNCER: ROUND 1'],
  ['ann_ko', 'ANNOUNCER: K.O.!!'],
  ['trump', 'TRUMP: MAKE AMERICA GREAT'],
  ['therock', 'THE ROCK: SMELL WHAT I COOK'],
  ['ramsay', "RAMSAY: IT'S RAW!"],
  ['snoop', 'SNOOP: FO SHIZZLE'],
  ['santa', 'SANTA: NAUGHTY LIST'],
  ['putin', 'PUTIN: SIBERIAN JUDO'],
  ['jensen', 'JENSEN: THE MORE YOU BUY'],
  ['ronaldo', 'RONALDO: SIUUUUU!'],
  ['mcgregor', 'MCGREGOR: PRECISION'],
  ['taylor', 'TAYLOR: SHAKE IT OFF'],
];

function createPortraitImg(fighter, className, flip = false) {
  const img = el('img', {
    className: flip ? `${className} flip` : className,
    src: getFighterPortraitDataUrl(fighter),
    alt: fighter.name,
    decoding: 'async',
  });
  img.addEventListener('error', () => img.classList.add('is-broken'));
  img.addEventListener('load', () => img.classList.remove('is-broken'));
  return img;
}

function createStageThumb(stage, className) {
  const fallback = el('div', { className: 'thumb-fallback', text: stage.region || 'STAGE', hidden: true });
  const img = el('img', {
    className: 'stage-thumb-img',
    src: stage.thumb,
    alt: stage.name,
    loading: 'lazy',
    decoding: 'async',
    style: stage.thumbFilter ? { filter: stage.thumbFilter } : null,
  });
  img.addEventListener('error', () => {
    img.hidden = true;
    fallback.hidden = false;
  });
  img.addEventListener('load', () => {
    img.hidden = false;
    fallback.hidden = true;
  });
  const wrap = el('div', { className }, img, fallback);
  return { wrap, img, fallback };
}

export class MenuUIController {
  constructor({ uiOverlay, appState, titleOptions, audio, netplay, actions }) {
    this.uiOverlay = uiOverlay;
    this.appState = appState;
    this.titleOptions = titleOptions;
    this.audio = audio;
    this.netplay = netplay;
    this.actions = actions;

    this.activeKey = '';
    this.views = {};
    this.noticeEl = null;
    this.noticeDismissed = false;
  }

  _getTargetViewKey() {
    const s = this.appState;
    if (s.screen === 'loading') return 'loading';
    if (s.showSoundTest) return 'sound_test';
    if (s.showGuideModal) return 'guide';
    if (s.showControlsModal) return 'controls';
    if (s.screen === 'online_lobby') return 'online_lobby';
    if (s.screen === 'title') return 'title';
    if (s.screen === 'char_select') return 'char_select';
    if (s.screen === 'stage_select') return 'stage_select';
    if (s.screen === 'match' && s.match) {
      if (s.paused) return 'pause';
      if (s.match.phase === 'match_over') return 'match_over';
    }
    return 'none';
  }

  sync() {
    const key = this._getTargetViewKey();
    if (key === 'none') {
      if (this.activeKey && this.activeKey !== 'none') {
        this.activeKey = 'none';
      }
      return false;
    }

    this.uiOverlay.className = 'interactive';

    const reusable = key === 'title' || key === 'char_select' || key === 'stage_select' || key === 'guide';
    const needsMount = this.activeKey !== key || !this.views[key]?.root?.isConnected;
    if (needsMount) {
      this.uiOverlay.replaceChildren();
      this.activeKey = key;
      const view = (reusable && this.views[key]) ? this.views[key] : this._mountView(key);
      this.views[key] = view;
      this.uiOverlay.appendChild(view.root);
      this._mountSystemNoticeIfNeeded();
    }

    this._updateView(key, this.views[key]);
    return true;
  }

  _mountSystemNoticeIfNeeded() {
    const notice = this.appState.systemNotice;
    if (!notice || this.noticeDismissed || this.activeKey === 'loading') return;
    const bar = el(
      'div',
      { className: `sys-notice sys-notice-${notice.kind || 'warn'}` },
      el('span', { className: 'sys-notice-badge', text: notice.kind === 'error' ? 'ERROR' : 'NOTICE' }),
      el('span', { className: 'sys-notice-text', text: notice.text }),
      el('button', {
        className: 'sys-notice-close',
        type: 'button',
        text: '×',
        title: 'Dismiss notice',
        onClick: () => {
          this.noticeDismissed = true;
          bar.remove();
        },
      })
    );
    this.uiOverlay.appendChild(bar);
    this.noticeEl = bar;
  }

  _mountView(key) {
    switch (key) {
      case 'loading': return this._buildLoadingView();
      case 'title': return this._buildTitleView();
      case 'char_select': return this._buildCharSelectView();
      case 'stage_select': return this._buildStageSelectView();
      case 'online_lobby': return this._buildOnlineLobbyView();
      case 'guide': return this._buildGuideModalView();
      case 'controls': return this._buildControlsModalView();
      case 'sound_test': return this._buildSoundTestView();
      case 'pause': return this._buildPauseView();
      case 'match_over': return this._buildMatchOverView();
      default: return { root: el('div') };
    }
  }

  _updateView(key, view) {
    if (!view) return;
    switch (key) {
      case 'loading': this._updateLoadingView(view); break;
      case 'title': this._updateTitleView(view); break;
      case 'char_select': this._updateCharSelectView(view); break;
      case 'stage_select': this._updateStageSelectView(view); break;
      case 'online_lobby': this._updateOnlineLobbyView(view); break;
      case 'guide': this._updateGuideModalView(view); break;
      case 'controls': this._updateControlsModalView(view); break;
      case 'sound_test': this._updateSoundTestView(view); break;
      case 'pause': this._updatePauseView(view); break;
      case 'match_over': this._updateMatchOverView(view); break;
    }
  }

  // ============================================================================
  // 1. BOOT LOADING & ERROR VIEW
  // ============================================================================
  _buildLoadingView() {
    const statusText = el('div', { className: 'boot-status', text: 'INITIALIZING ARCADE ASSETS...' });
    const countText = el('div', { className: 'boot-count', text: '0 / 0' });
    const fill = el('div', { className: 'boot-bar-fill' });
    const spinner = el('div', { className: 'ui-spinner', 'aria-hidden': 'true' });

    const errorTitle = el('div', { className: 'boot-error-title', text: 'ASSET LOAD INTERRUPTED' });
    const errorDetail = el('div', { className: 'boot-error-detail' });
    const errorBox = el(
      'div',
      { className: 'boot-error-box', hidden: true },
      errorTitle,
      errorDetail,
      el(
        'div',
        { className: 'btn-row' },
        el('button', {
          className: 'action-btn',
          type: 'button',
          text: 'RETRY LOAD',
          onClick: () => this.actions.retryBoot?.(),
        }),
        el('button', {
          className: 'action-btn secondary',
          type: 'button',
          text: 'CONTINUE WITH FALLBACK',
          onClick: () => this.actions.continueAfterBootError?.(),
        })
      )
    );

    const progressSection = el(
      'div',
      { className: 'boot-progress-wrap' },
      el('div', { className: 'boot-progress-head' }, spinner, statusText, countText),
      el('div', { className: 'boot-bar-track' }, fill)
    );

    const root = el(
      'div',
      { className: 'menu-screen boot-screen' },
      el(
        'div',
        { className: 'boot-card' },
        el('div', { className: 'title-kicker', text: 'HD-2D · 16-BIT GLOBAL ARCADE' }),
        el('h1', { className: 'boot-logo', text: 'SUPER WORLD BRAWLERS' }),
        el('div', { className: 'boot-meta', text: `${ROSTER.length} FIGHTERS · ${STAGES.length} ARENAS · 60 HZ FIXED SIM` }),
        progressSection,
        errorBox
      )
    );

    return { root, statusText, countText, fill, progressSection, errorBox, errorDetail };
  }

  _updateLoadingView(v) {
    const s = this.appState;
    const p = s.bootProgress || { loaded: 0, total: 1, failed: 0 };
    const pct = p.total > 0 ? Math.round((p.loaded / p.total) * 100) : 0;
    const hasErr = !!s.bootError;

    setHidden(v.progressSection, hasErr);
    setHidden(v.errorBox, !hasErr);

    if (hasErr) {
      setText(v.errorDetail, s.bootError);
    } else {
      setWidth(v.fill, pct);
      setText(v.countText, `${p.loaded} / ${p.total} (${pct}%)`);
      setText(
        v.statusText,
        p.failed > 0
          ? `LOADING STAGE & FIGHTER SHEETS (${p.failed} FALLBACK)...`
          : 'LOADING STAGE & FIGHTER SHEETS...'
      );
    }
  }

  // ============================================================================
  // 2. TITLE SCREEN (Retained DOM — cursor move toggles class + updates briefing)
  // ============================================================================
  _buildTitleView() {
    const optionBtns = this.titleOptions.map((opt, idx) => {
      const tagEl = el('span', { className: 'menu-tag', text: opt.tag });
      const btn = el(
        'button',
        {
          className: 'menu-item',
          type: 'button',
          dataset: { mode: opt.id },
          onMouseenter: () => {
            this.appState.titleIdleFrames = 0;
            if (this.appState.menuIdx !== idx) {
              this.appState.menuIdx = idx;
              this.audio.sfx('menuMove');
              this._updateTitleView(this.views.title);
            }
          },
          onClick: () => this.actions.selectTitleMode(opt.id),
        },
        el('span', { className: 'menu-item-caret', text: '▸' }),
        el('span', { className: 'menu-item-label', text: opt.label }),
        tagEl
      );
      return { btn, tagEl, id: opt.id };
    });

    const briefKicker = el('div', { className: 'brief-kicker' });
    const briefTitle = el('div', { className: 'brief-title' });
    const briefDesc = el('p', { className: 'brief-desc' });
    const briefBullets = el('ul', { className: 'brief-bullets' });
    const idleFill = el('div', { className: 'title-idle-fill' });

    const root = el(
      'div',
      { className: 'menu-screen title-screen' },
      el(
        'div',
        { className: 'title-topbar' },
        el('span', { className: 'title-chip accent', text: 'HD-2D / 16-BIT GLOBAL EDITION' }),
        el('span', { className: 'title-chip', text: `${ROSTER.length} FIGHTERS · ${STAGES.length} STAGES` }),
        el(
          'div',
          { className: 'title-idle-wrap', title: 'Returns to live attract demo when idle' },
          el('span', { className: 'title-idle-label', text: 'DEMO' }),
          el('div', { className: 'title-idle-track' }, idleFill)
        )
      ),
      el(
        'div',
        { className: 'title-grid' },
        el(
          'div',
          { className: 'title-left' },
          el(
            'div',
            { className: 'title-logo-wrap' },
            el('div', { className: 'title-kicker', text: 'WORLD CHAMPIONSHIP FIGHTER' }),
            el(
              'h1',
              { className: 'title-main' },
              el('span', { className: 'title-line-1', text: 'SUPER WORLD' }),
              el('span', { className: 'title-line-2', text: 'BRAWLERS' })
            )
          ),
          el('div', { className: 'menu-list' }, optionBtns.map((o) => o.btn))
        ),
        el(
          'div',
          { className: 'title-right' },
          el(
            'div',
            { className: 'mode-brief-card' },
            briefKicker,
            briefTitle,
            briefDesc,
            briefBullets,
            el(
              'div',
              { className: 'brief-actions' },
              el('button', {
                className: 'action-btn',
                type: 'button',
                text: 'LAUNCH MODE ▶',
                onClick: () => this.actions.selectTitleMode(this.titleOptions[this.appState.menuIdx].id),
              }),
              el('button', {
                className: 'action-btn secondary',
                type: 'button',
                text: 'STRATEGY GUIDE',
                onClick: () => this.actions.selectTitleMode('guide'),
              })
            )
          )
        )
      ),
      el(
        'div',
        { className: 'menu-footer title-footer' },
        el('span', { className: 'key-hint' }, el('kbd', { text: '↑↓' }), ' SELECT MODE'),
        el('span', { className: 'key-hint' }, el('kbd', { text: 'ENTER / A' }), ' CONFIRM'),
        el('span', { className: 'key-hint' }, el('kbd', { text: 'SNES 12-INPUT' }), ' GAMEPAD OR KEYBOARD'),
        el('span', { className: 'key-hint' }, el('kbd', { text: 'F3' }), ' PERF HUD')
      )
    );

    return { root, optionBtns, briefKicker, briefTitle, briefDesc, briefBullets, idleFill, lastModeId: '' };
  }

  _updateTitleView(v) {
    const s = this.appState;
    const activeOpt = this.titleOptions[s.menuIdx] || this.titleOptions[0];

    v.optionBtns.forEach((o, idx) => {
      setClass(o.btn, 'selected', idx === s.menuIdx);
      setText(o.tagEl, this.titleOptions[idx].tag);
    });

    if (v.lastModeId !== activeOpt.id) {
      v.lastModeId = activeOpt.id;
      const info = MODE_DESCRIPTIONS[activeOpt.id] || MODE_DESCRIPTIONS.arcade;
      setText(v.briefKicker, info.kicker);
      setText(v.briefTitle, activeOpt.label);
      setText(v.briefDesc, info.desc);
      v.briefBullets.replaceChildren(
        ...info.bullets.map((b) => el('li', { text: b }))
      );
    }

    const idlePct = Math.max(0, Math.min(100, (s.titleIdleFrames / 480) * 100));
    setWidth(v.idleFill, 100 - idlePct);
  }

  updateTitleIdleBar() {
    if (this.activeKey === 'title' && this.views.title) {
      const idlePct = Math.max(0, Math.min(100, (this.appState.titleIdleFrames / 480) * 100));
      setWidth(this.views.title.idleFill, 100 - idlePct);
    }
  }

  // ============================================================================
  // 3. CHARACTER SELECT (Built ONCE — 0 canvases painted on cursor moves!)
  // ============================================================================
  _buildFighterPreviewCard(side) {
    const portraitImg = el('img', {
      className: side === 'p2' ? 'portrait-img flip' : 'portrait-img',
      alt: '',
      decoding: 'async',
    });
    const portraitFrame = el('div', { className: `portrait-frame ${side}` }, portraitImg);
    const altPill = el('span', { className: 'alt-color-pill', text: 'ALT PALETTE', hidden: true });
    const roleTag = el('span', { className: `card-role-tag ${side}` });
    const catTag = el('span', { className: 'card-cat-tag' });
    const nameEl = el('div', { className: 'card-name' });
    const titleEl = el('div', { className: 'card-sub' });
    const archEl = el('div', { className: 'card-arch' });
    const homeEl = el('div', { className: 'card-home' });

    const statKeys = [
      ['PWR', 'power'],
      ['SPD', 'speed'],
      ['TCH', 'tech'],
      ['DEF', 'defense'],
    ];
    const statNodes = {};
    const statsWrap = el(
      'div',
      { className: 'card-stats' },
      statKeys.map(([label, key]) => {
        const fill = el('div', { className: 'stat-fill' });
        const val = el('span', { className: 'stat-val', text: '0' });
        statNodes[key] = { fill, val };
        return el(
          'div',
          { className: 'stat-row' },
          el('span', { className: 'stat-label', text: label }),
          el('div', { className: 'stat-track' }, fill),
          val
        );
      })
    );

    const moveQcf = el('div', { className: 'move-line' });
    const moveDp = el('div', { className: 'move-line' });
    const moveQcb = el('div', { className: 'move-line' });
    const moveSuper = el('div', { className: 'move-line is-super' });

    const root = el(
      'div',
      { className: `fighter-card ${side}` },
      el(
        'div',
        { className: 'card-top' },
        portraitFrame,
        el(
          'div',
          { className: 'card-meta' },
          el('div', { className: 'card-badge-row' }, roleTag, catTag, altPill),
          nameEl,
          titleEl,
          archEl,
          homeEl
        )
      ),
      statsWrap,
      el(
        'div',
        { className: 'moves-mini' },
        el('div', { className: 'moves-mini-head', text: 'SIGNATURE ARSENAL' }),
        moveQcf,
        moveDp,
        moveQcb,
        moveSuper
      )
    );

    return {
      root,
      portraitImg,
      portraitFrame,
      altPill,
      roleTag,
      catTag,
      nameEl,
      titleEl,
      archEl,
      homeEl,
      statNodes,
      moveQcf,
      moveDp,
      moveQcb,
      moveSuper,
      lastId: '',
      lastAlt: null,
    };
  }

  _updateFighterPreviewCard(card, fighter, roleLabel, isAlt, isActiveTurn) {
    setClass(card.root, 'is-active-turn', isActiveTurn);
    setText(card.roleTag, roleLabel);
    setHidden(card.altPill, !isAlt);
    setClass(card.portraitFrame, 'is-alt', isAlt);

    if (card.lastId === fighter.id && card.lastAlt === isAlt) return;
    card.lastId = fighter.id;
    card.lastAlt = isAlt;

    const accent = isAlt ? fighter.altPalette?.accent : fighter.palette?.accent;
    card.root.style.setProperty('--fighter-accent', accent || '#f5c842');
    card.portraitImg.src = getFighterPortraitDataUrl(fighter);
    card.portraitImg.alt = fighter.fullName;

    setText(card.catTag, fighter.category);
    setText(card.nameEl, fighter.name);
    setText(card.titleEl, fighter.title);
    setText(card.archEl, fighter.archetype);
    setText(card.homeEl, fighter.hometown || '');

    for (const [k, nodes] of Object.entries(card.statNodes)) {
      const v = fighter.stats?.[k] ?? 5;
      setWidth(nodes.fill, v * 10);
      setText(nodes.val, String(v));
    }

    setText(card.moveQcf, `↓↘→ ${fighter.moves.qcf.name}`);
    setText(card.moveDp, `→↓↘ ${fighter.moves.dp.name}`);
    setText(card.moveQcb, `↓↙← ${fighter.moves.qcb.name}`);
    setText(card.moveSuper, `★ ${fighter.moves.super.name}`);
  }

  _buildCharSelectView() {
    const titleEl = el('span', { className: 'select-title' });
    const turnPill = el('span', { className: 'turn-pill' });

    const categoryCounts = {};
    for (const c of ROSTER_CATEGORIES) {
      categoryCounts[c] = c === 'ALL' ? ROSTER.length : ROSTER.filter((f) => f.category === c).length;
    }

    const catButtons = ROSTER_CATEGORIES.map((c) => {
      const btn = el(
        'button',
        {
          className: 'tab-btn',
          type: 'button',
          dataset: { cat: c },
          onClick: () => {
            this.appState.charCategory = c;
            this.audio.sfx('menuMove');
            this._updateCharSelectView(this.views.char_select);
          },
        },
        el('span', { text: c }),
        el('span', { className: 'tab-count', text: String(categoryCounts[c]) })
      );
      return { cat: c, btn };
    });

    const searchInput = stopInputBubble(
      el('input', {
        className: 'ui-search-input',
        type: 'text',
        placeholder: 'Search fighter...',
        value: this.appState.charSearch || '',
        'aria-label': 'Search fighters',
        onInput: (e) => {
          this.appState.charSearch = e.target.value;
          this._updateCharSelectView(this.views.char_select);
        },
      })
    );
    const clearSearchBtn = el('button', {
      className: 'ui-search-clear',
      type: 'button',
      text: '×',
      title: 'Clear search',
      hidden: true,
      onClick: () => {
        this.appState.charSearch = '';
        searchInput.value = '';
        this._updateCharSelectView(this.views.char_select);
      },
    });

    // Build ALL 81 roster cells ONCE using cached <img> portrait URLs (zero canvases!)
    const cells = ROSTER.map((f, idx) => {
      const p1Badge = el('span', { className: 'badge-p badge-p1', text: 'P1', hidden: true });
      const p2Badge = el('span', { className: 'badge-p badge-p2', text: 'CPU', hidden: true });
      const img = createPortraitImg(f, 'roster-portrait', false);
      const cell = el(
        'button',
        {
          className: 'roster-cell',
          type: 'button',
          dataset: { idx },
          onClick: () => {
            if (this.appState.selectingPlayer === 0) this.appState.p1Idx = idx;
            else this.appState.p2Idx = idx;
            this.audio.sfx('menuMove');
            this._updateCharSelectView(this.views.char_select);
          },
          onDblclick: () => {
            if (this.appState.selectingPlayer === 0) this.appState.p1Idx = idx;
            else this.appState.p2Idx = idx;
            this.actions.confirmCharSelect();
          },
        },
        p1Badge,
        p2Badge,
        img,
        el('span', { className: 'roster-cell-name', text: f.name })
      );
      return { idx, fighter: f, cell, p1Badge, p2Badge };
    });

    const emptyStateText = el('div', { className: 'empty-state-sub' });
    const emptyState = el(
      'div',
      { className: 'empty-state-box', hidden: true },
      el('div', { className: 'empty-state-title', text: 'NO FIGHTERS FOUND' }),
      emptyStateText,
      el('button', {
        className: 'action-btn secondary',
        type: 'button',
        text: 'RESET FILTERS',
        onClick: () => {
          this.appState.charCategory = 'ALL';
          this.appState.charSearch = '';
          searchInput.value = '';
          this.audio.sfx('menuMove');
          this._updateCharSelectView(this.views.char_select);
        },
      })
    );

    const rosterGrid = el('div', { className: 'roster-grid' }, cells.map((c) => c.cell));
    const rosterStage = el('div', { className: 'roster-center-col' }, rosterGrid, emptyState);

    const p1Card = this._buildFighterPreviewCard('p1');
    const p2Card = this._buildFighterPreviewCard('p2');

    const confirmBtn = el('button', {
      id: 'btn-confirm-char',
      className: 'action-btn',
      type: 'button',
      onClick: () => this.actions.confirmCharSelect(),
    });

    const swapColorBtn = el('button', {
      id: 'btn-swap-color',
      className: 'bar-btn',
      type: 'button',
      text: 'ALT COLOR (SEL)',
      onClick: () => {
        if (this.appState.selectingPlayer === 0) this.appState.p1Alt = !this.appState.p1Alt;
        else this.appState.p2Alt = !this.appState.p2Alt;
        this.audio.sfx('menuMove');
        this._updateCharSelectView(this.views.char_select);
      },
    });

    const randomBtn = el('button', {
      className: 'bar-btn',
      type: 'button',
      text: 'RANDOM',
      onClick: () => {
        const list = this.actions.getFilteredRoster();
        if (!list.length) return;
        const pick = list[Math.floor(Math.random() * list.length)];
        if (this.appState.selectingPlayer === 0) this.appState.p1Idx = pick.idx;
        else this.appState.p2Idx = pick.idx;
        this.audio.sfx('menuMove');
        this._updateCharSelectView(this.views.char_select);
      },
    });

    const backBtn = el('button', {
      id: 'btn-back-title',
      className: 'bar-btn',
      type: 'button',
      text: 'BACK',
      onClick: () => {
        this.audio.sfx('menuBack');
        if (this.appState.selectingPlayer === 1) {
          this.appState.selectingPlayer = 0;
          this._updateCharSelectView(this.views.char_select);
        } else {
          this.appState.screen = 'title';
          this.sync();
        }
      },
    });

    const root = el(
      'div',
      { className: 'menu-screen char-select-screen' },
      el(
        'div',
        { className: 'select-header' },
        el('div', { className: 'select-header-left' }, titleEl, turnPill),
        el(
          'div',
          { className: 'btn-row' },
          el('div', { className: 'ui-search-wrap' }, searchInput, clearSearchBtn),
          randomBtn,
          swapColorBtn,
          backBtn
        )
      ),
      el('div', { className: 'filter-tabs' }, catButtons.map((b) => b.btn)),
      el('div', { className: 'select-body' }, p1Card.root, rosterStage, p2Card.root),
      el(
        'div',
        { className: 'select-footer' },
        el('span', { className: 'select-hint', text: 'D-PAD MOVE · A/ENTER LOCK IN · SELECT ALT PALETTE · B BACK' }),
        confirmBtn
      )
    );

    return {
      root,
      titleEl,
      turnPill,
      catButtons,
      searchInput,
      clearSearchBtn,
      cells,
      rosterGrid,
      emptyState,
      emptyStateText,
      p1Card,
      p2Card,
      confirmBtn,
      prevP1Idx: -1,
      prevP2Idx: -1,
      prevFilterKey: '',
    };
  }

  _updateCharSelectView(v) {
    const s = this.appState;
    const isP1Turn = s.selectingPlayer === 0;
    const p2Label = s.mode === 'versus_2p' ? 'P2' : 'CPU';

    setText(v.titleEl, `FIGHTER SELECT`);
    setText(
      v.turnPill,
      s.mode === 'arcade'
        ? 'WORLD TOUR · P1 PICK'
        : s.mode === 'survival'
          ? 'SURVIVAL · P1 PICK'
          : isP1Turn
            ? 'P1 PICKING'
            : `${p2Label} PICKING`
    );
    setClass(v.turnPill, 'is-p2', !isP1Turn && s.mode !== 'arcade' && s.mode !== 'survival');

    v.catButtons.forEach(({ cat, btn }) => {
      setClass(btn, 'active', s.charCategory === cat);
    });

    const query = (s.charSearch || '').trim().toLowerCase();
    if (v.searchInput && v.searchInput.value !== (s.charSearch || '')) {
      v.searchInput.value = s.charSearch || '';
    }
    setHidden(v.clearSearchBtn, !query);

    const filterKey = `${s.charCategory}|${query}`;
    if (filterKey !== v.prevFilterKey) {
      v.prevFilterKey = filterKey;
      let visibleCount = 0;
      for (const item of v.cells) {
        const f = item.fighter;
        const catOk = s.charCategory === 'ALL' || f.category === s.charCategory;
        const qOk = !query ||
          f.name.toLowerCase().includes(query) ||
          f.fullName.toLowerCase().includes(query) ||
          (f.title || '').toLowerCase().includes(query) ||
          (f.archetype || '').toLowerCase().includes(query) ||
          (f.tagline || '').toLowerCase().includes(query) ||
          f.category.toLowerCase().includes(query);
        const show = catOk && qOk;
        setHidden(item.cell, !show);
        if (show) visibleCount += 1;
      }
      setHidden(v.rosterGrid, visibleCount === 0);
      setHidden(v.emptyState, visibleCount > 0);
      if (visibleCount === 0) {
        setText(
          v.emptyStateText,
          query
            ? `No fighters match "${s.charSearch.trim()}" in ${s.charCategory}.`
            : `No fighters available in ${s.charCategory}.`
        );
      }
    }

    // Update only old & new P1/P2 selection cells (O(1), 0 canvas repaints!)
    const touched = new Set([v.prevP1Idx, v.prevP2Idx, s.p1Idx, s.p2Idx]);
    for (const idx of touched) {
      const item = v.cells[idx];
      if (!item) continue;
      const isP1 = idx === s.p1Idx;
      const isP2 = idx === s.p2Idx;
      setClass(item.cell, 'p1-sel', isP1);
      setClass(item.cell, 'p2-sel', isP2);
      setHidden(item.p1Badge, !isP1);
      setHidden(item.p2Badge, !isP2);
      if (isP2) setText(item.p2Badge, p2Label);
    }

    const activeIdx = isP1Turn ? s.p1Idx : s.p2Idx;
    if (v.prevP1Idx !== s.p1Idx || v.prevP2Idx !== s.p2Idx) {
      const activeItem = v.cells[activeIdx];
      if (activeItem && !activeItem.cell.hidden) {
        activeItem.cell.scrollIntoView({ block: 'nearest' });
      }
    }
    v.prevP1Idx = s.p1Idx;
    v.prevP2Idx = s.p2Idx;

    const p1 = ROSTER[s.p1Idx] || ROSTER[0];
    const p2 = ROSTER[s.p2Idx] || ROSTER[1];
    this._updateFighterPreviewCard(v.p1Card, p1, 'P1', s.p1Alt, isP1Turn);
    this._updateFighterPreviewCard(v.p2Card, p2, p2Label, s.p2Alt, !isP1Turn);

    const cta = s.mode === 'arcade'
      ? 'START 10-STAGE WORLD TOUR ▶'
      : s.mode === 'survival'
        ? 'START ENDLESS SURVIVAL ▶'
        : isP1Turn
          ? 'LOCK IN P1 ▶'
          : 'CHOOSE BATTLEGROUND ▶';
    setText(v.confirmBtn, cta);
  }

  // ============================================================================
  // 4. INTERACTIVE WORLD MAP & STAGE SELECT (Built ONCE, retained pins & cards)
  // ============================================================================
  _buildStageSelectView() {
    const titleEl = el('span', { className: 'select-title' });
    const countPill = el('span', { className: 'turn-pill', text: `${STAGES.length} ARENAS` });

    const toggleMapBtn = el('button', {
      id: 'btn-toggle-map',
      className: 'bar-btn bar-btn-accent',
      type: 'button',
      onClick: () => {
        this.appState.stageViewMode = this.appState.stageViewMode === 'map' ? 'grid' : 'map';
        this.audio.sfx('menuMove');
        this._updateStageSelectView(this.views.stage_select);
      },
    });

    const aiLvlBtn = el('button', {
      id: 'btn-ai-lvl',
      className: 'bar-btn',
      type: 'button',
      onClick: () => {
        this.appState.aiLevel = (this.appState.aiLevel % 6) + 1;
        this.audio.sfx('menuMove');
        this._updateStageSelectView(this.views.stage_select);
      },
    });

    const backBtn = el('button', {
      id: 'btn-back-char',
      className: 'bar-btn',
      type: 'button',
      text: 'BACK',
      onClick: () => {
        this.audio.sfx('menuBack');
        this.appState.screen = 'char_select';
        this.sync();
      },
    });

    const regionCounts = {};
    for (const r of STAGE_REGIONS) {
      regionCounts[r] = r === 'ALL' ? STAGES.length : STAGES.filter((st) => st.region === r).length;
    }

    const regButtons = STAGE_REGIONS.map((r) => {
      const btn = el(
        'button',
        {
          className: 'tab-btn',
          type: 'button',
          dataset: { reg: r },
          onClick: () => {
            this.appState.stageRegion = r;
            const first = this.actions.getFilteredStages()[0];
            if (first) this.actions.previewStage(first.idx);
            this.audio.sfx('menuMove');
            this._updateStageSelectView(this.views.stage_select);
          },
        },
        el('span', { text: r }),
        el('span', { className: 'tab-count', text: String(regionCounts[r]) })
      );
      return { reg: r, btn };
    });

    // Tactical World Map SVG (built once!)
    const flightPath = svgEl('path', {
      class: 'map-flight-arc',
      fill: 'none',
      stroke: '#f5c842',
      'stroke-width': '2',
      'stroke-dasharray': '5 4',
      opacity: '0.85',
    });
    const reticleOuter = svgEl('circle', {
      class: 'map-reticle-ring',
      cx: '500',
      cy: '250',
      r: '18',
      fill: 'none',
      stroke: '#ffdf6b',
      'stroke-width': '1.6',
    });
    const reticleCrossH = svgEl('line', { x1: '478', y1: '250', x2: '522', y2: '250', stroke: 'rgba(255,223,107,0.65)', 'stroke-width': '1' });
    const reticleCrossV = svgEl('line', { x1: '500', y1: '228', x2: '500', y2: '272', stroke: 'rgba(255,223,107,0.65)', 'stroke-width': '1' });
    const originDot = svgEl('circle', { cx: '220', cy: '185', r: '4', fill: '#38bdf8', stroke: '#ffffff', 'stroke-width': '1.2' });

    const gridLines = [];
    for (const x of [100, 200, 300, 400, 500, 600, 700, 800, 900]) {
      gridLines.push(svgEl('line', { x1: x, y1: 0, x2: x, y2: 500 }));
    }
    for (const y of [80, 165, 250, 335, 420]) {
      gridLines.push(svgEl('line', { x1: 0, y1: y, x2: 1000, y2: y }));
    }

    const mapSvg = svgEl(
      'svg',
      { class: 'world-map-svg', viewBox: '0 0 1000 500', preserveAspectRatio: 'none' },
      svgEl('g', { stroke: 'rgba(56, 189, 248, 0.14)', 'stroke-width': '1' }, ...gridLines),
      svgEl('line', { x1: 0, y1: 250, x2: 1000, y2: 250, stroke: 'rgba(245, 200, 66, 0.22)', 'stroke-width': '1', 'stroke-dasharray': '4 4' }),
      // Arctic North Pole
      svgEl('path', { d: 'M180,22 Q500,52 820,22 L820,0 L180,0 Z', fill: '#a5e8ff', 'fill-opacity': '0.32', stroke: 'rgba(186, 230, 253, 0.75)', 'stroke-width': '1.2' }),
      svgEl('text', { x: 500, y: 24, fill: '#bae6fd', 'font-size': '11', 'font-family': 'Silkscreen, monospace', 'text-anchor': 'middle', 'letter-spacing': '2' }, 'ARCTIC CIRCLE'),
      // North America
      svgEl('path', { d: 'M62,78 L155,66 L248,74 L334,116 L320,165 L284,198 L244,228 L216,248 L188,224 L152,196 L112,172 L76,128 Z', fill: '#153b42', stroke: '#2dd4bf', 'stroke-width': '1.4' }),
      // South America
      svgEl('path', { d: 'M248,258 L322,268 L392,332 L362,398 L314,438 L286,422 L268,354 L240,298 Z', fill: '#153b42', stroke: '#2dd4bf', 'stroke-width': '1.4' }),
      // Europe
      svgEl('path', { d: 'M442,96 L516,80 L578,88 L596,144 L554,174 L486,166 L448,138 Z', fill: '#183f49', stroke: '#2dd4bf', 'stroke-width': '1.4' }),
      // Africa
      svgEl('path', { d: 'M454,186 L568,184 L622,248 L590,342 L552,394 L512,388 L474,302 L444,234 Z', fill: '#193b3f', stroke: '#2dd4bf', 'stroke-width': '1.4' }),
      // Asia
      svgEl('path', { d: 'M586,82 L746,78 L884,96 L922,168 L878,228 L804,256 L724,252 L652,226 L596,168 Z', fill: '#163946', stroke: '#2dd4bf', 'stroke-width': '1.4' }),
      // Japan / Pacific Arc
      svgEl('path', { d: 'M882,158 L902,174 L892,196 L876,184 Z', fill: '#1c4a58', stroke: '#38bdf8', 'stroke-width': '1.2' }),
      // Australia
      svgEl('path', { d: 'M814,324 L924,316 L948,386 L876,414 L816,378 Z', fill: '#183c42', stroke: '#2dd4bf', 'stroke-width': '1.4' }),
      // Antarctica
      svgEl('path', { d: 'M160,468 Q500,444 840,468 L840,500 L160,500 Z', fill: '#bae6fd', 'fill-opacity': '0.35', stroke: 'rgba(186, 230, 253, 0.75)', 'stroke-width': '1.2' }),
      svgEl('text', { x: 500, y: 490, fill: '#e0f2fe', 'font-size': '11', 'font-family': 'Silkscreen, monospace', 'text-anchor': 'middle', 'letter-spacing': '2' }, 'ANTARCTICA ICE SHELF'),
      flightPath,
      originDot,
      reticleOuter,
      reticleCrossH,
      reticleCrossV
    );

    const pins = STAGES.map((st, idx) => {
      const pt = STAGE_MAP_COORDS[st.id] || { x: 50, y: 50 };
      const kind = st.region === 'POLAR'
        ? 'polar'
        : st.region === 'HIGHWAYS'
          ? 'highway'
          : st.region === 'BATTLEGROUNDS'
            ? 'battle'
            : '';
      const pin = el('button', {
        className: `map-pin ${kind}`.trim(),
        type: 'button',
        dataset: { sidx: idx },
        style: { left: `${pt.x}%`, top: `${pt.y}%` },
        title: `${st.name} — ${st.subtitle}`,
        'aria-label': st.name,
        onClick: () => {
          this.actions.previewStage(idx);
          this.audio.sfx('menuMove');
          this._updateStageSelectView(this.views.stage_select);
        },
        onDblclick: () => {
          this.actions.previewStage(idx);
          this.audio.sfx('menuConfirm');
          this.actions.startMatch();
        },
      });
      return { idx, stage: st, pt, pin };
    });

    const activeCalloutName = el('span', { className: 'map-callout-name' });
    const activeCalloutBadge = el('span', { className: 'map-callout-badge' });
    const activeCallout = el('div', { className: 'map-callout' }, activeCalloutName, activeCalloutBadge);

    const mapLegend = el(
      'div',
      { className: 'map-legend' },
      el('span', { className: 'legend-item' }, el('i', { className: 'legend-dot highway' }), 'HIGHWAYS'),
      el('span', { className: 'legend-item' }, el('i', { className: 'legend-dot polar' }), 'POLAR'),
      el('span', { className: 'legend-item' }, el('i', { className: 'legend-dot battle' }), 'BATTLEGROUNDS'),
      el('span', { className: 'legend-item' }, el('i', { className: 'legend-dot' }), 'WORLD')
    );

    const worldMapWrap = el('div', { className: 'world-map-wrap' }, mapSvg, ...pins.map((p) => p.pin), activeCallout, mapLegend);

    // Stage Grid (built once!)
    const cards = STAGES.map((st, idx) => {
      const thumb = createStageThumb(st, 'stage-swatch');
      thumb.wrap.appendChild(el('span', { className: 'stage-badge', text: st.badge }));
      const card = el(
        'button',
        {
          className: 'stage-card',
          type: 'button',
          dataset: { sidx: idx },
          onClick: () => {
            this.actions.previewStage(idx);
            this.audio.sfx('menuMove');
            this._updateStageSelectView(this.views.stage_select);
          },
          onDblclick: () => {
            this.actions.previewStage(idx);
            this.audio.sfx('menuConfirm');
            this.actions.startMatch();
          },
        },
        thumb.wrap,
        el('div', { className: 'stage-card-body' },
          el('div', { className: 'stage-name', text: st.name }),
          el('div', { className: 'stage-sub', text: st.subtitle })
        )
      );
      return { idx, stage: st, card };
    });

    const stageGrid = el('div', { className: 'stage-grid', hidden: true }, cards.map((c) => c.card));

    const emptyState = el(
      'div',
      { className: 'empty-state-box', hidden: true },
      el('div', { className: 'empty-state-title', text: 'NO ARENAS IN THIS REGION' }),
      el('div', { className: 'empty-state-sub', text: 'Reset the region filter to browse all 42 global battlegrounds.' }),
      el('button', {
        className: 'action-btn secondary',
        type: 'button',
        text: 'SHOW ALL ARENAS',
        onClick: () => {
          this.appState.stageRegion = 'ALL';
          this.audio.sfx('menuMove');
          this._updateStageSelectView(this.views.stage_select);
        },
      })
    );

    // Bottom stage preview strip (retained!)
    const previewThumb = createStageThumb(STAGES[0], 'map-preview-thumb');
    const previewName = el('div', { className: 'preview-stage-name' });
    const previewBadge = el('span', { className: 'stage-badge preview-stage-badge' });
    const previewRegion = el('span', { className: 'preview-region-pill' });
    const previewSub = el('div', { className: 'stage-sub preview-stage-sub' });
    const previewLayers = el('div', { className: 'preview-layers' });

    const fightBtn = el('button', {
      id: 'btn-fight-now',
      className: 'action-btn',
      type: 'button',
      text: 'FIGHT! ▶',
      onClick: () => {
        this.audio.sfx('menuConfirm');
        this.actions.startMatch();
      },
    });

    const previewBar = el(
      'div',
      { className: 'map-preview-bar' },
      previewThumb.wrap,
      el(
        'div',
        { className: 'preview-stage-info' },
        el('div', { className: 'preview-stage-head' }, previewName, previewRegion, previewBadge),
        previewSub,
        previewLayers
      ),
      fightBtn
    );

    const root = el(
      'div',
      { className: 'menu-screen stage-select-screen' },
      el(
        'div',
        { className: 'select-header' },
        el('div', { className: 'select-header-left' }, titleEl, countPill),
        el('div', { className: 'btn-row' }, toggleMapBtn, aiLvlBtn, backBtn)
      ),
      el('div', { className: 'filter-tabs' }, regButtons.map((b) => b.btn)),
      el('div', { className: 'stage-viewport' }, worldMapWrap, stageGrid, emptyState),
      previewBar
    );

    return {
      root,
      titleEl,
      toggleMapBtn,
      aiLvlBtn,
      regButtons,
      worldMapWrap,
      stageGrid,
      emptyState,
      pins,
      cards,
      flightPath,
      originDot,
      reticleOuter,
      reticleCrossH,
      reticleCrossV,
      activeCallout,
      activeCalloutName,
      activeCalloutBadge,
      previewThumb,
      previewName,
      previewBadge,
      previewRegion,
      previewSub,
      previewLayers,
      prevStageIdx: -1,
      prevRegion: '',
    };
  }

  _updateStageSelectView(v) {
    const s = this.appState;
    const isMap = s.stageViewMode === 'map';
    const curStage = STAGES[s.stageIdx] || STAGES[0];

    setText(v.titleEl, isMap ? 'WORLD MAP' : 'STAGE SELECT');
    setText(v.toggleMapBtn, isMap ? 'GRID VIEW' : 'WORLD MAP');
    setHidden(v.aiLvlBtn, s.mode !== 'versus_cpu');
    if (s.mode === 'versus_cpu') {
      setText(v.aiLvlBtn, `AI LV.${s.aiLevel}: ${AI_LEVEL_NAMES[s.aiLevel - 1]}`);
    }

    v.regButtons.forEach(({ reg, btn }) => {
      setClass(btn, 'active', s.stageRegion === reg);
    });

    let visibleCount = 0;
    if (v.prevRegion !== s.stageRegion) {
      v.prevRegion = s.stageRegion;
      for (let i = 0; i < STAGES.length; i++) {
        const show = s.stageRegion === 'ALL' || STAGES[i].region === s.stageRegion;
        setHidden(v.pins[i].pin, !show);
        setHidden(v.cards[i].card, !show);
        if (show) visibleCount += 1;
      }
    } else {
      visibleCount = STAGES.reduce((acc, st) => acc + (s.stageRegion === 'ALL' || st.region === s.stageRegion ? 1 : 0), 0);
    }

    setHidden(v.emptyState, visibleCount > 0);
    setHidden(v.worldMapWrap, !isMap || visibleCount === 0);
    setHidden(v.stageGrid, isMap || visibleCount === 0);

    // Update old/new selected pin & card (O(1))
    const touched = new Set([v.prevStageIdx, s.stageIdx]);
    for (const idx of touched) {
      if (v.pins[idx]) setClass(v.pins[idx].pin, 'selected', idx === s.stageIdx);
      if (v.cards[idx]) setClass(v.cards[idx].card, 'selected', idx === s.stageIdx);
    }
    if (!isMap && v.prevStageIdx !== s.stageIdx && v.cards[s.stageIdx] && !v.cards[s.stageIdx].card.hidden) {
      v.cards[s.stageIdx].card.scrollIntoView({ block: 'nearest' });
    }
    v.prevStageIdx = s.stageIdx;

    // Update reticle, callout & flight path from P1 home stage to active stage
    const destPt = STAGE_MAP_COORDS[curStage.id] || { x: 50, y: 50 };
    const destX = destPt.x * 10;
    const destY = destPt.y * 5;
    v.reticleOuter.setAttribute('cx', String(destX));
    v.reticleOuter.setAttribute('cy', String(destY));
    v.reticleCrossH.setAttribute('x1', String(destX - 22));
    v.reticleCrossH.setAttribute('x2', String(destX + 22));
    v.reticleCrossH.setAttribute('y1', String(destY));
    v.reticleCrossH.setAttribute('y2', String(destY));
    v.reticleCrossV.setAttribute('x1', String(destX));
    v.reticleCrossV.setAttribute('x2', String(destX));
    v.reticleCrossV.setAttribute('y1', String(destY - 22));
    v.reticleCrossV.setAttribute('y2', String(destY + 22));

    const p1HomeId = ROSTER[s.p1Idx]?.homeStage || 'dallas635';
    const origPt = STAGE_MAP_COORDS[p1HomeId] || { x: 22, y: 37 };
    const ox = origPt.x * 10;
    const oy = origPt.y * 5;
    v.originDot.setAttribute('cx', String(ox));
    v.originDot.setAttribute('cy', String(oy));
    const midX = (ox + destX) * 0.5;
    const dist = Math.hypot(destX - ox, destY - oy);
    const arcLift = Math.min(110, Math.max(24, dist * 0.28));
    const midY = Math.max(18, (oy + destY) * 0.5 - arcLift);
    v.flightPath.setAttribute('d', `M ${ox} ${oy} Q ${midX} ${midY} ${destX} ${destY}`);
    v.flightPath.style.display = dist < 8 ? 'none' : '';

    // Position floating callout cleanly inside bounds
    const calloutLeft = Math.max(14, Math.min(86, destPt.x));
    const calloutTop = destPt.y < 22 ? destPt.y + 8 : destPt.y - 8;
    v.activeCallout.style.left = `${calloutLeft}%`;
    v.activeCallout.style.top = `${calloutTop}%`;
    setClass(v.activeCallout, 'is-below', destPt.y < 22);
    setText(v.activeCalloutName, curStage.name);
    setText(v.activeCalloutBadge, curStage.badge);

    // Update bottom preview strip
    if (v.previewThumb.img.getAttribute('src') !== curStage.thumb) {
      v.previewThumb.img.hidden = false;
      v.previewThumb.fallback.hidden = true;
      v.previewThumb.img.src = curStage.thumb;
      v.previewThumb.img.alt = curStage.name;
    }
    v.previewThumb.img.style.filter = curStage.thumbFilter || 'none';
    setText(v.previewThumb.fallback, curStage.region);

    setText(v.previewName, curStage.name);
    setText(v.previewRegion, curStage.region);
    setText(v.previewBadge, curStage.badge);
    setText(v.previewSub, curStage.subtitle);
    const layerCount = curStage.layers?.length || 1;
    setText(
      v.previewLayers,
      layerCount > 1
        ? `DECKS: ${curStage.layers.map((l) => l.name.split(':')[0]).join(' → ')}`
        : `ARENA: ${curStage.layers?.[0]?.name || curStage.name}`
    );
  }

  // ============================================================================
  // 5. ONLINE 1v1 ROOM CODE LOBBY (Real loading, validation & error states!)
  // ============================================================================
  _buildOnlineLobbyView() {
    const statusDot = el('span', { className: 'status-dot' });
    const statusSpinner = el('span', { className: 'ui-spinner ui-spinner-sm', hidden: true });
    const statusText = el('span', { className: 'online-status-text' });
    const statusBanner = el('div', { className: 'online-status-banner' }, statusDot, statusSpinner, statusText);

    const hostOut = stopInputBubble(
      el('textarea', {
        id: 'host-out-code',
        className: 'code-box',
        readOnly: true,
        placeholder: 'Your invite code will appear here...',
      })
    );
    const hostIn = stopInputBubble(
      el('textarea', {
        id: 'host-in-answer',
        className: 'code-box',
        placeholder: "Paste friend's reply code here...",
      })
    );
    const guestIn = stopInputBubble(
      el('textarea', {
        id: 'guest-in-offer',
        className: 'code-box',
        placeholder: 'Paste BRAWL1-... invite code here...',
      })
    );
    const guestOut = stopInputBubble(
      el('textarea', {
        id: 'guest-out-answer',
        className: 'code-box',
        readOnly: true,
        placeholder: 'Your reply code will appear here...',
      })
    );

    const createBtn = el('button', {
      id: 'btn-create-code',
      className: 'action-btn full-width',
      type: 'button',
      text: '1. GENERATE INVITE CODE',
      onClick: async () => {
        this.appState.onlineBusy = true;
        this.appState.onlineKind = 'loading';
        this.appState.onlineMsg = 'Gathering WebRTC P2P ICE candidates...';
        this._updateOnlineLobbyView(this.views.online_lobby);
        try {
          const code = await this.netplay.createHostCode();
          this.appState.onlineGeneratedCode = code;
          this.appState.onlineKind = 'ready';
          this.appState.onlineMsg = 'Invite code ready. Copy and send it to your opponent.';
        } catch (e) {
          this.appState.onlineKind = 'error';
          this.appState.onlineMsg = `WebRTC host error: ${e?.message || 'Unable to generate code.'}`;
        } finally {
          this.appState.onlineBusy = false;
          this._updateOnlineLobbyView(this.views.online_lobby);
        }
      },
    });

    const copyHostBtn = el('button', {
      id: 'btn-copy-code',
      className: 'bar-btn full-width',
      type: 'button',
      text: 'COPY INVITE CODE',
      onClick: async () => {
        if (!this.appState.onlineGeneratedCode) {
          this.appState.onlineKind = 'error';
          this.appState.onlineMsg = 'Generate an invite code before copying.';
          this._updateOnlineLobbyView(this.views.online_lobby);
          return;
        }
        try {
          await navigator.clipboard.writeText(this.appState.onlineGeneratedCode);
          this.appState.onlineKind = 'ready';
          this.appState.onlineMsg = 'Invite code copied to clipboard.';
        } catch {
          hostOut.select();
          this.appState.onlineKind = 'warn';
          this.appState.onlineMsg = 'Clipboard blocked — code selected above, press Ctrl/Cmd+C.';
        }
        this._updateOnlineLobbyView(this.views.online_lobby);
      },
    });

    const acceptBtn = el('button', {
      id: 'btn-accept-answer',
      className: 'action-btn full-width',
      type: 'button',
      text: '3. CONNECT & FIGHT ▶',
      onClick: async () => {
        const val = hostIn.value.trim();
        if (!val) {
          this.appState.onlineKind = 'error';
          this.appState.onlineMsg = "Paste your opponent's reply code first.";
          this._updateOnlineLobbyView(this.views.online_lobby);
          return;
        }
        this.appState.onlineBusy = true;
        this.appState.onlineKind = 'loading';
        this.appState.onlineMsg = 'Establishing peer-to-peer connection...';
        this._updateOnlineLobbyView(this.views.online_lobby);
        try {
          await this.netplay.acceptGuestAnswer(val);
          this.appState.onlineKind = 'ready';
          this.appState.onlineMsg = 'Handshake sent — waiting for peer DataChannel...';
        } catch (e) {
          this.appState.onlineKind = 'error';
          this.appState.onlineMsg = `Invalid reply code: ${e?.message || 'Check the full code and retry.'}`;
        } finally {
          this.appState.onlineBusy = false;
          this._updateOnlineLobbyView(this.views.online_lobby);
        }
      },
    });

    const joinBtn = el('button', {
      id: 'btn-join-code',
      className: 'action-btn full-width',
      type: 'button',
      text: '2. GENERATE REPLY CODE',
      onClick: async () => {
        const val = guestIn.value.trim();
        if (!val) {
          this.appState.onlineKind = 'error';
          this.appState.onlineMsg = "Paste the host's BRAWL1 invite code first.";
          this._updateOnlineLobbyView(this.views.online_lobby);
          return;
        }
        this.appState.onlineBusy = true;
        this.appState.onlineKind = 'loading';
        this.appState.onlineMsg = 'Generating guest reply code...';
        this._updateOnlineLobbyView(this.views.online_lobby);
        try {
          const reply = await this.netplay.joinWithHostCode(val);
          this.appState.onlineGeneratedCode = reply;
          this.appState.onlineKind = 'ready';
          this.appState.onlineMsg = 'Reply code ready. Send it back to the host to start.';
        } catch (e) {
          this.appState.onlineKind = 'error';
          this.appState.onlineMsg = `Invalid invite code: ${e?.message || 'Make sure the full BRAWL1 code was pasted.'}`;
        } finally {
          this.appState.onlineBusy = false;
          this._updateOnlineLobbyView(this.views.online_lobby);
        }
      },
    });

    const copyGuestBtn = el('button', {
      className: 'bar-btn full-width',
      type: 'button',
      text: 'COPY REPLY CODE',
      onClick: async () => {
        const reply = this.netplay.role === 'guest' ? this.appState.onlineGeneratedCode : '';
        if (!reply) {
          this.appState.onlineKind = 'error';
          this.appState.onlineMsg = 'Generate a reply code before copying.';
          this._updateOnlineLobbyView(this.views.online_lobby);
          return;
        }
        try {
          await navigator.clipboard.writeText(reply);
          this.appState.onlineKind = 'ready';
          this.appState.onlineMsg = 'Reply code copied to clipboard.';
        } catch {
          guestOut.select();
          this.appState.onlineKind = 'warn';
          this.appState.onlineMsg = 'Clipboard blocked — reply code selected, press Ctrl/Cmd+C.';
        }
        this._updateOnlineLobbyView(this.views.online_lobby);
      },
    });

    const root = el(
      'div',
      { className: 'menu-screen modal-backdrop' },
      el(
        'div',
        { className: 'modal-box modal-wide' },
        el(
          'div',
          { className: 'select-header' },
          el('span', { className: 'select-title', text: 'ONLINE 1v1 · P2P ROOM CODES' }),
          el('button', {
            id: 'online-back',
            className: 'bar-btn',
            type: 'button',
            text: 'BACK',
            onClick: () => {
              this.netplay.close();
              this.appState.onlineBusy = false;
              this.appState.screen = 'title';
              this.sync();
            },
          })
        ),
        statusBanner,
        el(
          'div',
          { className: 'modal-grid' },
          el(
            'div',
            { className: 'lobby-col' },
            el('div', { className: 'modal-section-title', text: 'HOST A MATCH (P1)' }),
            createBtn,
            hostOut,
            copyHostBtn,
            el('div', { className: 'lobby-step-label', text: "2. Paste friend's reply code:" }),
            hostIn,
            acceptBtn
          ),
          el(
            'div',
            { className: 'lobby-col' },
            el('div', { className: 'modal-section-title', text: 'JOIN A MATCH (P2)' }),
            el('div', { className: 'lobby-step-label', text: "1. Paste host's BRAWL1 invite code:" }),
            guestIn,
            joinBtn,
            el('div', { className: 'lobby-step-label', text: '3. Send this reply code to host:' }),
            guestOut,
            copyGuestBtn
          )
        )
      )
    );

    return {
      root,
      statusBanner,
      statusDot,
      statusSpinner,
      statusText,
      hostOut,
      guestOut,
      createBtn,
      acceptBtn,
      joinBtn,
      copyHostBtn,
      copyGuestBtn,
    };
  }

  _updateOnlineLobbyView(v) {
    const s = this.appState;
    const busy = !!s.onlineBusy;
    const kind = s.onlineKind || (this.netplay.status === 'connected' ? 'connected' : 'idle');

    v.statusBanner.className = `online-status-banner is-${kind}`;
    setHidden(v.statusSpinner, !busy);
    setHidden(v.statusDot, busy);
    setText(v.statusText, s.onlineMsg);

    v.hostOut.value = this.netplay.role === 'host' ? (s.onlineGeneratedCode || '') : '';
    v.guestOut.value = this.netplay.role === 'guest' ? (s.onlineGeneratedCode || '') : '';

    v.createBtn.disabled = busy;
    v.acceptBtn.disabled = busy;
    v.joinBtn.disabled = busy;
    v.copyHostBtn.disabled = busy || !v.hostOut.value;
    v.copyGuestBtn.disabled = busy || !v.guestOut.value;
  }

  // ============================================================================
  // 6. STRATEGY GUIDE MODAL (Tabbed, Searchable + Empty State)
  // ============================================================================
  _buildGuideModalView() {
    const tabDefs = [
      ['roster', `ROSTER (${ROSTER.length})`],
      ['stages', `STAGES (${STAGES.length})`],
      ['controls', 'CONTROLS & COMBOS'],
      ['online', 'ONLINE 1v1'],
    ];
    const tabButtons = tabDefs.map(([id, label]) => {
      const btn = el('button', {
        className: 'tab-btn',
        type: 'button',
        dataset: { gtab: id },
        text: label,
        onClick: () => {
          this.appState.guideTab = id;
          this.audio.sfx('menuMove');
          this._updateGuideModalView(this.views.guide);
        },
      });
      return { id, btn };
    });

    // Roster sub-panel
    const rosterSearch = stopInputBubble(
      el('input', {
        className: 'ui-search-input',
        type: 'text',
        placeholder: 'Filter fighters by name or move...',
        value: this.appState.guideSearch || '',
        onInput: (e) => {
          this.appState.guideSearch = e.target.value;
          this._updateGuideModalView(this.views.guide);
        },
      })
    );
    const catButtons = ROSTER_CATEGORIES.map((c) => {
      const btn = el('button', {
        className: 'tab-btn',
        type: 'button',
        dataset: { gcat: c },
        text: c,
        onClick: () => {
          this.appState.guideRosterFilter = c;
          this.audio.sfx('menuMove');
          this._updateGuideModalView(this.views.guide);
        },
      });
      return { cat: c, btn };
    });

    const rosterCards = ROSTER.map((f) => {
      const card = el(
        'div',
        { className: 'guide-card' },
        el(
          'div',
          { className: 'guide-card-head' },
          el('span', { className: 'guide-card-title', text: f.fullName }),
          el('span', { className: 'guide-card-tag', text: f.category })
        ),
        el('div', { className: 'guide-card-sub', text: `${f.title} · ${f.archetype}` }),
        el('div', { className: 'guide-card-bio', text: f.memeBio }),
        el('div', { className: 'guide-move', text: `• ${f.moves.qcf.name}: ${f.moves.qcf.desc}` }),
        el('div', { className: 'guide-move', text: `• ${f.moves.dp.name}: ${f.moves.dp.desc}` }),
        el('div', { className: 'guide-move', text: `• ${f.moves.qcb.name}: ${f.moves.qcb.desc}` }),
        el('div', { className: 'guide-move is-super', text: `★ ${f.moves.super.name}: ${f.moves.super.desc}` })
      );
      const hay = `${f.fullName} ${f.name} ${f.title} ${f.category} ${f.moves.qcf.name} ${f.moves.dp.name} ${f.moves.qcb.name} ${f.moves.super.name}`.toLowerCase();
      return { f, hay, card };
    });

    const rosterList = el('div', { className: 'guide-list' }, rosterCards.map((r) => r.card));
    const rosterEmpty = el(
      'div',
      { className: 'empty-state-box', hidden: true },
      el('div', { className: 'empty-state-title', text: 'NO MATCHING FIGHTERS' }),
      el('div', { className: 'empty-state-sub', text: 'Try another keyword or switch category back to ALL.' }),
      el('button', {
        className: 'action-btn secondary',
        type: 'button',
        text: 'RESET SEARCH',
        onClick: () => {
          this.appState.guideRosterFilter = 'ALL';
          this.appState.guideSearch = '';
          rosterSearch.value = '';
          this._updateGuideModalView(this.views.guide);
        },
      })
    );

    const rosterPanel = el(
      'div',
      { className: 'guide-panel' },
      el('div', { className: 'guide-toolbar' }, el('div', { className: 'filter-tabs compact' }, catButtons.map((b) => b.btn)), rosterSearch),
      rosterList,
      rosterEmpty
    );

    // Stages panel
    const stagesPanel = el(
      'div',
      { className: 'guide-panel', hidden: true },
      el(
        'div',
        { className: 'guide-list' },
        STAGES.map((st) =>
          el(
            'div',
            { className: 'guide-card' },
            el(
              'div',
              { className: 'guide-card-head' },
              el('span', { className: 'guide-card-title', text: st.name }),
              el('span', { className: 'guide-card-tag is-green', text: st.badge })
            ),
            el('div', { className: 'guide-card-sub', text: `${st.region} · ${st.subtitle}` }),
            el('div', { className: 'guide-move', text: `Layers: ${st.layers.map((l) => l.name).join(' → ')}` })
          )
        )
      )
    );

    // Controls panel
    const controlsPanel = el(
      'div',
      { className: 'guide-panel', hidden: true },
      el(
        'div',
        { className: 'modal-grid' },
        el(
          'div',
          { className: 'guide-card' },
          el('div', { className: 'modal-section-title', text: 'SNES 12-INPUT CONTROLLER' }),
          el('div', { text: 'D-PAD: Move, Crouch, Jump, Back-to-Block, Double-Tap Dash' }),
          el('div', { text: 'Y / X: Light Punch / Heavy Punch (↓+X Anti-Air Launcher)' }),
          el('div', { text: 'B / A: Light Kick / Heavy Kick (↓+A Sweep Knockdown)' }),
          el('div', { text: 'L: Close Throw · ↓+L: Deck Breaker Slam · Block+L: Guard Push' }),
          el('div', { text: 'R: Quick Dash · →/↑/↓ + R: Easy Special Shortcuts' }),
          el('div', { text: 'L + R (100%): Overclock Super (Guaranteed Deck Break)' }),
          el('div', { text: 'START / SELECT: Pause / Taunt (+12% Super Meter)' })
        ),
        el(
          'div',
          { className: 'guide-card' },
          el('div', { className: 'modal-section-title', text: 'CLASSIC MOTIONS & COMBOS' }),
          el('div', { text: 'Special 1 (Projectile): ↓ ↘ → + Y/X (or → + R)' }),
          el('div', { text: 'Special 2 (Rising Anti-Air): → ↓ ↘ + Y/X (or ↑ + R)' }),
          el('div', { text: 'Special 3 (Rush/Slam/Warp): ↓ ↙ ← + B/A (or ↓ + R)' }),
          el('div', { className: 'guide-tip-head', text: 'BREAKING MULTI-LAYER HIGHWAYS' }),
          el('div', { text: 'Chain Y → X → ↓+L or land an Overclock Super (L+R) to shatter concrete decks and drop through all 6 layers of Dallas I-635.' })
        )
      )
    );

    // Online panel
    const onlinePanel = el(
      'div',
      { className: 'guide-panel', hidden: true },
      el(
        'div',
        { className: 'guide-card' },
        el('div', { className: 'modal-section-title', text: '1v1 ONLINE PLAY VIA ROOM CODE' }),
        el('div', { text: '1. Both players open ONLINE 1v1 from the Title Screen.' }),
        el('div', { text: '2. Host (P1) generates a BRAWL1 invite code and sends it to Guest (P2).' }),
        el('div', { text: '3. Guest pastes the invite code, generates a reply code, and sends it back.' }),
        el('div', { text: '4. Host pastes the reply code and clicks CONNECT & FIGHT for direct WebRTC P2P.' }),
        el('div', { className: 'guide-tip-head', text: 'OPTIONAL 6-LETTER RELAY' }),
        el('div', { text: 'Deploy server/signaling.js to connect with short 6-letter codes.' })
      )
    );

    const root = el(
      'div',
      { className: 'menu-screen modal-backdrop' },
      el(
        'div',
        { className: 'modal-box modal-xl' },
        el(
          'div',
          { className: 'select-header' },
          el('span', { className: 'select-title', text: `STRATEGY GUIDE · ${ROSTER.length} FIGHTERS · ${STAGES.length} STAGES` }),
          el('button', {
            id: 'close-guide-btn',
            className: 'bar-btn',
            type: 'button',
            text: 'CLOSE (ESC)',
            onClick: () => {
              this.appState.showGuideModal = false;
              this.appState.paused = false;
              this.actions.onModalClosed();
            },
          })
        ),
        el('div', { className: 'filter-tabs' }, tabButtons.map((t) => t.btn)),
        rosterPanel,
        stagesPanel,
        controlsPanel,
        onlinePanel
      )
    );

    return {
      root,
      tabButtons,
      catButtons,
      rosterCards,
      rosterList,
      rosterEmpty,
      panels: { roster: rosterPanel, stages: stagesPanel, controls: controlsPanel, online: onlinePanel },
    };
  }

  _updateGuideModalView(v) {
    const s = this.appState;
    const tab = s.guideTab || 'roster';
    v.tabButtons.forEach(({ id, btn }) => setClass(btn, 'active', id === tab));
    for (const [id, panel] of Object.entries(v.panels)) {
      setHidden(panel, id !== tab);
    }

    if (tab === 'roster') {
      v.catButtons.forEach(({ cat, btn }) => setClass(btn, 'active', s.guideRosterFilter === cat));
      const q = (s.guideSearch || '').trim().toLowerCase();
      let shown = 0;
      for (const item of v.rosterCards) {
        const ok = (s.guideRosterFilter === 'ALL' || item.f.category === s.guideRosterFilter) && (!q || item.hay.includes(q));
        setHidden(item.card, !ok);
        if (ok) shown += 1;
      }
      setHidden(v.rosterList, shown === 0);
      setHidden(v.rosterEmpty, shown > 0);
    }
  }

  // ============================================================================
  // 7. CONTROLS & MOVE LIST MODAL
  // ============================================================================
  _buildControlsModalView() {
    const fighterTitle = el('div', { className: 'modal-section-title' });
    const moveRows = el('div', { className: 'controls-moves-list' });

    const root = el(
      'div',
      { className: 'menu-screen modal-backdrop' },
      el(
        'div',
        { className: 'modal-box modal-wide' },
        el(
          'div',
          { className: 'select-header' },
          el('span', { className: 'select-title', text: 'SNES 12-INPUT CONTROLS & MOVES' }),
          el('button', {
            id: 'close-modal-btn',
            className: 'bar-btn',
            type: 'button',
            text: 'CLOSE (ESC)',
            onClick: () => {
              this.appState.showControlsModal = false;
              this.appState.paused = false;
              this.actions.onModalClosed();
            },
          })
        ),
        el(
          'div',
          { className: 'modal-grid' },
          el(
            'div',
            { className: 'guide-card' },
            el('div', { className: 'modal-section-title', text: 'SNES PAD / GAMEPAD' }),
            el('div', { text: 'D-PAD: Move, Crouch, Jump, Back-Block' }),
            el('div', { text: 'Y / X: Light Punch / Heavy Punch (↓+X Launch)' }),
            el('div', { text: 'B / A: Light Kick / Heavy Kick (↓+A Sweep)' }),
            el('div', { text: 'L: Close Throw · ↓+L: Deck Breaker Slam' }),
            el('div', { text: 'R: Dash · Dir+R: Easy Special Shortcut' }),
            el('div', { text: 'L + R (100%): Overclock Super Art' }),
            el('div', { text: 'START / SELECT: Pause / Taunt (+12% Meter)' })
          ),
          el(
            'div',
            { className: 'guide-card' },
            el('div', { className: 'modal-section-title', text: 'KEYBOARD (1P SOLO / 2P)' }),
            el('div', { text: 'Move: WASD (or Arrow Keys in 1P)' }),
            el('div', { text: 'Y / X: U / I  (or Z / X)' }),
            el('div', { text: 'B / A: J / K  (or C / V)' }),
            el('div', { text: 'L / R: O or Q  /  L, E, or Space' }),
            el('div', { text: 'Taunt / Pause: Tab or T  /  Enter or Esc' }),
            el('div', { className: 'guide-tip-head', text: '2P KEYBOARD: Arrows + N / M / , / . / Slash / RShift' })
          )
        ),
        el('div', { className: 'guide-card controls-fighter-card' }, fighterTitle, moveRows)
      )
    );

    return { root, fighterTitle, moveRows, lastFighterId: '' };
  }

  _updateControlsModalView(v) {
    const curFighter = this.appState.match ? this.appState.match.fighters[0].def : ROSTER[this.appState.p1Idx];
    if (!curFighter || v.lastFighterId === curFighter.id) return;
    v.lastFighterId = curFighter.id;
    setText(v.fighterTitle, `${curFighter.fullName} — SIGNATURE MOVESET`);
    v.moveRows.replaceChildren(
      el('div', { className: 'controls-move-row' }, el('strong', { text: curFighter.moves.qcf.name }), el('span', { text: curFighter.moves.qcf.input })),
      el('div', { className: 'controls-move-row' }, el('strong', { text: curFighter.moves.dp.name }), el('span', { text: curFighter.moves.dp.input })),
      el('div', { className: 'controls-move-row' }, el('strong', { text: curFighter.moves.qcb.name }), el('span', { text: curFighter.moves.qcb.input })),
      el('div', { className: 'controls-move-row is-super' }, el('strong', { text: `★ ${curFighter.moves.super.name}` }), el('span', { text: curFighter.moves.super.input }))
    );
  }

  // ============================================================================
  // 8. SOUND TEST STUDIO MODAL
  // ============================================================================
  _buildSoundTestView() {
    const audioBanner = el('div', { className: 'online-status-banner' });
    const bgmButtons = Object.entries(STAGE_TRACKS).map(([id, t]) => {
      const btn = el('button', {
        className: 'tab-btn',
        type: 'button',
        dataset: { bgm: id },
        text: `♪ ${t.name}`,
        onClick: () => {
          this.audio.unlock();
          this.audio.playBGM(id, 1.0);
          this._updateSoundTestView(this.views.sound_test);
        },
      });
      return { id, btn };
    });

    const root = el(
      'div',
      { className: 'menu-screen modal-backdrop' },
      el(
        'div',
        { className: 'modal-box modal-xl' },
        el(
          'div',
          { className: 'select-header' },
          el('span', { className: 'select-title', text: '16-BIT ARCADE SOUND TEST STUDIO' }),
          el('button', {
            id: 'close-st-btn',
            className: 'bar-btn',
            type: 'button',
            text: 'CLOSE (ESC)',
            onClick: () => {
              this.appState.showSoundTest = false;
              this.appState.paused = false;
              this.actions.onModalClosed();
            },
          })
        ),
        audioBanner,
        el('div', { className: 'modal-section-title', text: 'COMBAT & STAGE SFX' }),
        el(
          'div',
          { className: 'filter-tabs left-align' },
          SOUND_TEST_SFX.map(([id, label]) =>
            el('button', {
              className: 'tab-btn',
              type: 'button',
              dataset: { sfx: id },
              text: `▶ ${label}`,
              onClick: () => {
                this.audio.unlock();
                this.audio.sfx(id);
                this._updateSoundTestView(this.views.sound_test);
              },
            })
          )
        ),
        el('div', { className: 'modal-section-title', text: 'STAGE MUSIC (BGM)' }),
        el('div', { className: 'filter-tabs left-align' }, bgmButtons.map((b) => b.btn)),
        el('div', { className: 'modal-section-title', text: 'ANNOUNCER & FIGHTER VOICES' }),
        el(
          'div',
          { className: 'filter-tabs left-align' },
          SOUND_TEST_VOICES.map(([id, label]) =>
            el('button', {
              className: 'tab-btn',
              type: 'button',
              dataset: { voice: id },
              text: label,
              onClick: () => {
                this.audio.unlock();
                this.audio.playVoice(id, { force: true, vol: 1.05 });
                this._updateSoundTestView(this.views.sound_test);
              },
            })
          )
        )
      )
    );

    return { root, audioBanner, bgmButtons };
  }

  _updateSoundTestView(v) {
    if (!this.audio.enabled) {
      v.audioBanner.className = 'online-status-banner is-error';
      setText(v.audioBanner, 'AUDIO IS MUTED — Click AUDIO: OFF in the bottom bar to unmute.');
    } else if (!this.audio.isUnlocked) {
      v.audioBanner.className = 'online-status-banner is-warn';
      setText(v.audioBanner, 'BROWSER AUDIO LOCKED — Click any sample below to unlock Web Audio.');
    } else {
      v.audioBanner.className = 'online-status-banner is-connected';
      setText(v.audioBanner, `AUDIO ENGINE LIVE · TRACK: ${(STAGE_TRACKS[this.audio.currentTrack]?.name || 'MENU').toUpperCase()}`);
    }

    v.bgmButtons.forEach(({ id, btn }) => setClass(btn, 'active', this.audio.currentTrack === id));
  }

  // ============================================================================
  // 9. PAUSE MODAL
  // ============================================================================
  _buildPauseView() {
    const breakBtn = el('button', {
      id: 'pm-break',
      className: 'action-btn secondary',
      type: 'button',
      text: 'TEST DECK BREAK',
      hidden: true,
      onClick: () => this.actions.triggerTrainingDeckBreak(),
    });

    const root = el(
      'div',
      { className: 'menu-screen modal-backdrop' },
      el(
        'div',
        { className: 'modal-box modal-compact' },
        el('div', { className: 'title-kicker', text: 'MATCH SUSPENDED' }),
        el('div', { className: 'select-title modal-center-title', text: 'PAUSED' }),
        el(
          'div',
          { className: 'btn-row' },
          el('button', {
            id: 'pm-resume',
            className: 'action-btn',
            type: 'button',
            text: 'RESUME ▶',
            onClick: () => {
              this.appState.paused = false;
              this.actions.onModalClosed();
            },
          }),
          el('button', {
            id: 'pm-guide',
            className: 'action-btn secondary',
            type: 'button',
            text: 'STRATEGY GUIDE',
            onClick: () => {
              this.appState.showGuideModal = true;
              this.sync();
            },
          }),
          el('button', {
            id: 'pm-moves',
            className: 'action-btn secondary',
            type: 'button',
            text: 'CONTROLS',
            onClick: () => {
              this.appState.showControlsModal = true;
              this.sync();
            },
          }),
          breakBtn,
          el('button', {
            id: 'pm-rematch',
            className: 'action-btn secondary',
            type: 'button',
            text: 'RESTART',
            onClick: () => this.actions.startMatch(),
          }),
          el('button', {
            id: 'pm-menu',
            className: 'action-btn secondary',
            type: 'button',
            text: 'MAIN MENU',
            onClick: () => this.actions.returnToTitle(),
          })
        )
      )
    );

    return { root, breakBtn };
  }

  _updatePauseView(v) {
    const canBreak = this.appState.mode === 'training' && !!this.appState.match?.stage?.canBreakDeck;
    setHidden(v.breakBtn, !canBreak);
  }

  // ============================================================================
  // 10. MATCH OVER / VICTORY MODAL
  // ============================================================================
  _buildMatchOverView() {
    const kicker = el('div', { className: 'victory-kicker' });
    const title = el('div', { className: 'victory-title' });
    const portraitImg = el('img', { id: 'win-portrait', className: 'victory-portrait', alt: '' });
    const quote = el('div', { className: 'victory-quote' });
    const primaryBtn = el('button', { className: 'action-btn', type: 'button' });

    const root = el(
      'div',
      { className: 'menu-screen modal-backdrop' },
      el(
        'div',
        { className: 'modal-box modal-compact victory-box' },
        kicker,
        title,
        el('div', { className: 'victory-portrait-frame' }, portraitImg),
        quote,
        el(
          'div',
          { className: 'btn-row' },
          primaryBtn,
          el('button', {
            id: 'vo-chars',
            className: 'action-btn secondary',
            type: 'button',
            text: 'FIGHTER SELECT',
            onClick: () => this.actions.goToCharSelect(),
          }),
          el('button', {
            id: 'vo-title',
            className: 'action-btn secondary',
            type: 'button',
            text: 'MAIN MENU',
            onClick: () => this.actions.returnToTitle(),
          })
        )
      )
    );

    return { root, kicker, title, portraitImg, quote, primaryBtn, handledMatchRef: null };
  }

  _updateMatchOverView(v) {
    const s = this.appState;
    const m = s.match;
    if (!m || v.handledMatchRef === m) return;
    v.handledMatchRef = m;

    const winF = m.fighters[m.winnerIdx];
    const isArcadeWin = s.mode === 'arcade' && m.winnerIdx === 0;
    const hasMoreArcade = isArcadeWin && s.arcadeStageIdx < s.arcadeQueue.length - 1;
    const isSurvivalWin = s.mode === 'survival' && m.winnerIdx === 0;

    if (isSurvivalWin) {
      s.survivalStreak += 1;
      s.survivalCarryHp = m.fighters[0].hp;
      if (s.survivalStreak > s.bestSurvival) {
        s.bestSurvival = s.survivalStreak;
        localStorage.setItem('ww_best_survival', String(s.bestSurvival));
        this.titleOptions[1].tag = `BEST STREAK: ${s.bestSurvival}`;
      }
    }

    if (winF.def.id === 'trump') {
      this.audio.speak("I'm going to make America great!", { pitch: 0.82, rate: 1.05, force: true });
    }

    const kickerText = isArcadeWin && !hasMoreArcade
      ? '★ GLOBAL WORLD CHAMPION CROWNED ★'
      : isSurvivalWin
        ? `SURVIVAL STREAK ${s.survivalStreak} (BEST ${s.bestSurvival}) · +35% HP RESTORED`
        : s.mode === 'arcade'
          ? `WORLD TOUR STAGE ${s.arcadeStageIdx + 1} / ${s.arcadeQueue.length}`
          : 'MATCH COMPLETE';

    setText(v.kicker, kickerText);
    setText(v.title, `${winF.def.fullName} WINS!`);
    v.portraitImg.src = getFighterPortraitDataUrl(winF.def);
    v.portraitImg.alt = winF.def.fullName;
    setText(v.quote, winF.def.winQuote);

    if (hasMoreArcade) {
      v.primaryBtn.id = 'vo-next';
      setText(v.primaryBtn, `NEXT WORLD STAGE (AI LV.${s.arcadeQueue[s.arcadeStageIdx + 1].aiLevel}) ▶`);
      v.primaryBtn.onclick = () => this.actions.nextArcadeBout();
    } else if (isSurvivalWin) {
      v.primaryBtn.id = 'vo-surv';
      setText(v.primaryBtn, `NEXT CHALLENGER (STREAK ${s.survivalStreak + 1}) ▶`);
      v.primaryBtn.onclick = () => this.actions.nextSurvivalBout();
    } else {
      v.primaryBtn.id = 'vo-rematch';
      setText(v.primaryBtn, 'REMATCH ▶');
      v.primaryBtn.onclick = () => this.actions.startMatch();
    }
  }
}
