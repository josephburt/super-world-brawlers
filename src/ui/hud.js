// Retained-DOM In-Match Arcade HUD (mutates cached nodes in place, zero innerHTML)

import { MAX_SUPER } from '../engine/constants.js';
import { getFighterPortraitDataUrl } from '../fighters/spriteRenderer.js';
import { el, setText, setWidth, setClass, setHidden } from './dom.js';

const PAD_BUTTONS = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'Y', 'X', 'B', 'A', 'L', 'R', 'START', 'SELECT'];

export class MatchHudController {
  constructor({ uiOverlay, onExitDemo, onUnlockAudio }) {
    this.uiOverlay = uiOverlay;
    this.onExitDemo = onExitDemo;
    this.onUnlockAudio = onUnlockAudio;
    this.refs = null;
    this.lastBannerText = '';
    this.lastP1Src = '';
    this.lastP2Src = '';
  }

  isMounted() {
    return !!(this.refs && this.refs.root.isConnected && this.refs.root.parentNode === this.uiOverlay);
  }

  reset() {
    this.refs = null;
    this.lastBannerText = '';
    this.lastP1Src = '';
    this.lastP2Src = '';
  }

  ensureMounted(isDemo) {
    if (this.isMounted()) {
      const targetClass = isDemo ? 'interactive' : '';
      if (this.uiOverlay.className !== targetClass) this.uiOverlay.className = targetClass;
      return;
    }

    this.uiOverlay.className = isDemo ? 'interactive' : '';
    if (this.refs) {
      this.uiOverlay.replaceChildren(this.refs.root);
      return;
    }
    this.uiOverlay.replaceChildren();

    const p1Portrait = el('img', { id: 'hud-p1-portrait', className: 'hud-portrait-img', alt: '' });
    const p1PortraitFrame = el('div', { className: 'hud-portrait-frame p1' }, p1Portrait);
    p1Portrait.addEventListener('error', () => p1PortraitFrame.classList.add('is-fallback'));
    p1Portrait.addEventListener('load', () => p1PortraitFrame.classList.remove('is-fallback'));

    const p2Portrait = el('img', { id: 'hud-p2-portrait', className: 'hud-portrait-img flip', alt: '' });
    const p2PortraitFrame = el('div', { className: 'hud-portrait-frame p2' }, p2Portrait);
    p2Portrait.addEventListener('error', () => p2PortraitFrame.classList.add('is-fallback'));
    p2Portrait.addEventListener('load', () => p2PortraitFrame.classList.remove('is-fallback'));

    const p1Role = el('span', { id: 'hud-p1-role', className: 'hud-role-tag p1', text: 'P1' });
    const p1Name = el('span', { id: 'hud-p1-name', className: 'hud-name' });
    const p1Dot1 = el('span', { id: 'hud-p1-dot-1', className: 'round-dot' });
    const p1Dot2 = el('span', { id: 'hud-p1-dot-2', className: 'round-dot' });
    const p1Drain = el('div', { id: 'hud-p1-drain', className: 'hp-drain' });
    const p1Fill = el('div', { id: 'hud-p1-fill', className: 'hp-fill' });
    const p1Stun = el('div', { id: 'hud-p1-stun', className: 'stun-fill' });

    const p2Role = el('span', { id: 'hud-p2-role', className: 'hud-role-tag p2', text: 'CPU' });
    const p2Name = el('span', { id: 'hud-p2-name', className: 'hud-name' });
    const p2Dot1 = el('span', { id: 'hud-p2-dot-1', className: 'round-dot' });
    const p2Dot2 = el('span', { id: 'hud-p2-dot-2', className: 'round-dot' });
    const p2Drain = el('div', { id: 'hud-p2-drain', className: 'hp-drain' });
    const p2Fill = el('div', { id: 'hud-p2-fill', className: 'hp-fill' });
    const p2Stun = el('div', { id: 'hud-p2-stun', className: 'stun-fill' });

    const timer = el('div', { id: 'hud-timer', className: 'hud-timer', text: '60' });
    const deckTitle = el('div', { id: 'hud-deck-title', className: 'deck-hud-title' });
    const deckFill = el('div', { id: 'hud-deck-fill', className: 'deck-meter-fill' });
    const deckMeter = el('div', { id: 'hud-deck-meter', className: 'deck-meter' }, deckFill);
    const deckHud = el('div', { className: 'deck-hud' }, deckTitle, deckMeter);

    const p1SuperFill = el('div', { id: 'hud-p1-super', className: 'super-fill' });
    const p1SuperLabel = el('div', { id: 'hud-p1-super-label', className: 'super-label' });
    const p1SuperWrap = el(
      'div',
      { className: 'super-wrap left' },
      el('div', { className: 'super-outer' }, p1SuperFill, el('div', { className: 'super-ticks' })),
      p1SuperLabel
    );

    const p2SuperFill = el('div', { id: 'hud-p2-super', className: 'super-fill' });
    const p2SuperLabel = el('div', { id: 'hud-p2-super-label', className: 'super-label' });
    const p2SuperWrap = el(
      'div',
      { className: 'super-wrap right' },
      el('div', { className: 'super-outer' }, p2SuperFill, el('div', { className: 'super-ticks' })),
      p2SuperLabel
    );

    const feedLeft = el('div', { id: 'hud-feed-left', className: 'battle-feed-left' });
    const feedRight = el('div', { id: 'hud-feed-right', className: 'battle-feed-right' });

    const bannerBig = el('div', { id: 'hud-banner-big', className: 'banner-big' });
    const bannerSub = el('div', { id: 'hud-banner-sub', className: 'banner-sub', hidden: true });
    const banner = el(
      'div',
      { id: 'hud-banner', className: 'center-banner', hidden: true },
      el('div', { className: 'banner-ribbon' }, bannerBig, bannerSub)
    );

    const padNodes = {};
    const mkPad = (key, tag, className, text = '') => {
      const n = el(tag, { id: `pad-${key}`, className, text });
      padNodes[key] = n;
      return n;
    };

    const hudPad = el(
      'div',
      { id: 'hud-pad', className: 'snes-pad-vis', hidden: true },
      el(
        'div',
        { className: 'snes-dpad' },
        el('div', { className: 'dpad-cell blank' }),
        mkPad('UP', 'div', 'dpad-cell'),
        el('div', { className: 'dpad-cell blank' }),
        mkPad('LEFT', 'div', 'dpad-cell'),
        el('div', { className: 'dpad-cell dpad-center' }),
        mkPad('RIGHT', 'div', 'dpad-cell'),
        el('div', { className: 'dpad-cell blank' }),
        mkPad('DOWN', 'div', 'dpad-cell'),
        el('div', { className: 'dpad-cell blank' })
      ),
      el(
        'div',
        { className: 'snes-mid' },
        el(
          'div',
          { className: 'snes-shoulders' },
          mkPad('L', 'span', 'snes-pill', 'L: THROW/SLAM'),
          mkPad('R', 'span', 'snes-pill', 'R: DASH/SP')
        ),
        el(
          'div',
          { className: 'snes-shoulders' },
          mkPad('SELECT', 'span', 'snes-pill', 'SEL'),
          mkPad('START', 'span', 'snes-pill', 'START')
        )
      ),
      el(
        'div',
        { className: 'snes-face' },
        el('div'),
        mkPad('X', 'div', 'face-btn fb-x', 'X'),
        el('div'),
        mkPad('Y', 'div', 'face-btn fb-y', 'Y'),
        el('div'),
        mkPad('A', 'div', 'face-btn fb-a', 'A'),
        el('div'),
        mkPad('B', 'div', 'face-btn fb-b', 'B'),
        el('div')
      )
    );

    const demoPressStart = el(
      'div',
      {
        id: 'demo-press-start',
        className: 'demo-attract-overlay',
        hidden: true,
        onClick: () => this.onExitDemo?.(),
      },
      el(
        'div',
        { className: 'demo-attract-pill' },
        el('span', { className: 'demo-attract-tag', text: 'ATTRACT MODE' }),
        el('span', { className: 'demo-attract-cta demo-blink', text: 'PRESS START OR CLICK TO PLAY' })
      )
    );

    const unlockAudioBtn = el(
      'button',
      {
        id: 'btn-unlock-audio',
        className: 'hud-audio-unlock',
        hidden: true,
        type: 'button',
        onClick: (e) => {
          e.stopPropagation();
          this.onUnlockAudio?.();
        },
      },
      el('span', { className: 'audio-unlock-dot' }),
      el('span', { text: 'ENABLE AUDIO' })
    );

    const root = el(
      'div',
      { id: 'match-hud' },
      el(
        'div',
        { className: 'hud-top' },
        p1PortraitFrame,
        el(
          'div',
          { className: 'hud-side left' },
          el(
            'div',
            { className: 'hud-name-row' },
            el('div', { className: 'hud-identity' }, p1Role, p1Name),
            el('div', { className: 'round-dots' }, p1Dot1, p1Dot2)
          ),
          el('div', { className: 'hp-bar-outer' }, p1Drain, p1Fill, el('div', { className: 'hp-ticks' })),
          el(
            'div',
            { className: 'stun-row left' },
            el('span', { className: 'stun-tag', text: 'STUN' }),
            el('div', { className: 'stun-bar-outer' }, p1Stun)
          )
        ),
        el('div', { className: 'hud-center-col' }, timer, deckHud),
        el(
          'div',
          { className: 'hud-side right' },
          el(
            'div',
            { className: 'hud-name-row' },
            el('div', { className: 'hud-identity' }, p2Role, p2Name),
            el('div', { className: 'round-dots' }, p2Dot1, p2Dot2)
          ),
          el('div', { className: 'hp-bar-outer' }, p2Drain, p2Fill, el('div', { className: 'hp-ticks' })),
          el(
            'div',
            { className: 'stun-row right' },
            el('div', { className: 'stun-bar-outer right' }, p2Stun),
            el('span', { className: 'stun-tag', text: 'STUN' })
          )
        ),
        p2PortraitFrame
      ),
      feedLeft,
      feedRight,
      banner,
      el('div', { className: 'hud-bottom-bar' }, p1SuperWrap, p2SuperWrap),
      hudPad,
      demoPressStart,
      unlockAudioBtn
    );

    this.uiOverlay.appendChild(root);
    this.lastBannerText = '';
    this.lastP1Src = '';
    this.lastP2Src = '';

    this.refs = {
      root,
      p1Portrait,
      p2Portrait,
      p1Role,
      p2Role,
      p1Name,
      p2Name,
      p1Dot1,
      p1Dot2,
      p2Dot1,
      p2Dot2,
      p1Drain,
      p1Fill,
      p2Drain,
      p2Fill,
      p1Stun,
      p2Stun,
      timer,
      deckTitle,
      deckMeter,
      deckFill,
      p1SuperWrap,
      p2SuperWrap,
      p1SuperFill,
      p2SuperFill,
      p1SuperLabel,
      p2SuperLabel,
      feedLeft,
      feedRight,
      banner,
      bannerBig,
      bannerSub,
      hudPad,
      padNodes,
      demoPressStart,
      unlockAudioBtn,
    };
  }

  _syncFeed(root, items = []) {
    if (!root) return;
    const list = items || [];
    while (root.children.length > list.length) root.removeChild(root.lastChild);
    while (root.children.length < list.length) {
      root.appendChild(el('div', { className: 'battle-feed-item' }));
    }
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const node = root.children[i];
      if (node.textContent !== item.text) node.textContent = item.text;
      if (node.style.color !== item.color) node.style.color = item.color;
      const op = Math.max(0, Math.min(1, item.life / 18)).toFixed(2);
      if (node.style.opacity !== op) node.style.opacity = op;
    }
  }

  update({ appState, input, netplay, audio }) {
    const m = appState.match;
    if (!m || appState.paused || appState.showControlsModal || appState.showGuideModal || appState.showSoundTest || m.phase === 'match_over') {
      return;
    }

    const isDemo = appState.screen === 'demo';
    this.ensureMounted(isDemo);
    const r = this.refs;

    const [f1, f2] = m.fighters;
    const p1Pct = Math.max(0, (f1.hp / f1.maxHp) * 100);
    const p1Drain = Math.max(0, (f1.displayHp / f1.maxHp) * 100);
    const p2Pct = Math.max(0, (f2.hp / f2.maxHp) * 100);
    const p2Drain = Math.max(0, (f2.displayHp / f2.maxHp) * 100);
    const s1Pct = (f1.superMeter / MAX_SUPER) * 100;
    const s2Pct = (f2.superMeter / MAX_SUPER) * 100;
    const p1StunPct = Math.max(0, Math.min(100, (f1.stun / (f1.maxStun || 100)) * 100));
    const p2StunPct = Math.max(0, Math.min(100, (f2.stun / (f2.maxStun || 100)) * 100));

    const p1Src = getFighterPortraitDataUrl(f1.def);
    const p2Src = getFighterPortraitDataUrl(f2.def);
    if (p1Src !== this.lastP1Src) {
      this.lastP1Src = p1Src;
      r.p1Portrait.src = p1Src;
      r.p1Portrait.alt = f1.def.name;
    }
    if (p2Src !== this.lastP2Src) {
      this.lastP2Src = p2Src;
      r.p2Portrait.src = p2Src;
      r.p2Portrait.alt = f2.def.name;
    }

    setText(r.p1Role, isDemo ? 'CPU 1' : 'P1');
    setText(
      r.p2Role,
      isDemo ? 'CPU 2' : (appState.mode === 'versus_2p' || appState.mode === 'online_host' || appState.mode === 'online_guest' ? 'P2' : 'CPU')
    );
    setText(r.p1Name, f1.def.name);
    setText(r.p2Name, f2.def.name);

    setClass(r.p1Dot1, 'won', f1.roundsWon >= 1);
    setClass(r.p1Dot2, 'won', f1.roundsWon >= 2);
    setClass(r.p2Dot1, 'won', f2.roundsWon >= 1);
    setClass(r.p2Dot2, 'won', f2.roundsWon >= 2);

    setWidth(r.p1Drain, p1Drain);
    setWidth(r.p1Fill, p1Pct);
    setWidth(r.p2Drain, p2Drain);
    setWidth(r.p2Fill, p2Pct);
    setClass(r.p1Fill, 'danger', p1Pct < 25);
    setClass(r.p2Fill, 'danger', p2Pct < 25);

    setWidth(r.p1Stun, p1StunPct);
    setWidth(r.p2Stun, p2StunPct);
    setClass(r.p1Stun, 'dizzy', f1.dizzyTimer > 0);
    setClass(r.p2Stun, 'dizzy', f2.dizzyTimer > 0);

    const isTraining = m.mode === 'training';
    setText(r.timer, isTraining ? '∞' : String(m.timer).padStart(2, '0'));
    setClass(r.timer, 'low-time', !isTraining && m.timer <= 10);

    setWidth(r.p1SuperFill, s1Pct);
    setWidth(r.p2SuperFill, s2Pct);
    setClass(r.p1SuperFill, 'max', s1Pct >= 100);
    setClass(r.p2SuperFill, 'max', s2Pct >= 100);
    setClass(r.p1SuperWrap, 'is-max', s1Pct >= 100);
    setClass(r.p2SuperWrap, 'is-max', s2Pct >= 100);
    setText(r.p1SuperLabel, s1Pct >= 100 ? 'OVERCLOCK READY · L+R' : `OVERCLOCK ${Math.floor(s1Pct)}%`);
    setText(r.p2SuperLabel, s2Pct >= 100 ? 'OVERCLOCK READY' : `OVERCLOCK ${Math.floor(s2Pct)}%`);

    const modeBadge = appState.mode === 'arcade' && appState.screen === 'match'
      ? ` · TOUR ${appState.arcadeStageIdx + 1}/10 · LV.${appState.aiLevel}`
      : appState.mode === 'survival' && appState.screen === 'match'
        ? ` · SURVIVAL #${appState.survivalStreak + 1} · LV.${appState.aiLevel}`
        : '';
    const pingBadge = (netplay.status === 'connected' ? ` · P2P ${netplay.pingMs}ms` : '') + modeBadge;
    setText(r.deckTitle, `${m.stage.currentLayer.name}${pingBadge}`);
    setHidden(r.deckMeter, !m.stage.canBreakDeck);
    if (m.stage.canBreakDeck) {
      setWidth(r.deckFill, Math.round(m.stage.deckIntegrityRatio * 100));
    }

    this._syncFeed(r.feedLeft, m.battleFeed?.left);
    this._syncFeed(r.feedRight, m.battleFeed?.right);

    const hasBanner = !!m.bannerText;
    setHidden(r.banner, !hasBanner);
    if (hasBanner) {
      if (m.bannerText !== this.lastBannerText) {
        this.lastBannerText = m.bannerText;
        r.banner.classList.remove('banner-pop');
        void r.banner.offsetWidth;
        r.banner.classList.add('banner-pop');
      }
      setText(r.bannerBig, m.bannerText);
      setHidden(r.bannerSub, !m.bannerSub);
      if (m.bannerSub) setText(r.bannerSub, m.bannerSub);
    } else {
      this.lastBannerText = '';
    }

    setHidden(r.hudPad, !appState.showPadOverlay);
    if (appState.showPadOverlay) {
      const c = input.getChannel(0).curr;
      for (const btn of PAD_BUTTONS) {
        setClass(r.padNodes[btn], 'on', !!c[btn]);
      }
    }

    setHidden(r.demoPressStart, !isDemo);
    setHidden(r.unlockAudioBtn, !(!audio.isUnlocked && audio.enabled));
  }
}
