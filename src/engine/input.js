// Strict SNES Controller (Max 12 Inputs) + Universal Gamepad API + Keyboard + Fighting Motion Parser

import {
  SNES_BUTTONS,
  KEYMAP_P1_SOLO,
  KEYMAP_P1_VERSUS,
  KEYMAP_P2_VERSUS,
} from './constants.js';

const ALL_BTNS = Object.values(SNES_BUTTONS);

function makeEmptyState() {
  const s = {};
  for (const b of ALL_BTNS) s[b] = false;
  return s;
}

// Converts cardinal booleans into fighting-game numpad notation relative to facing (1 = right, -1 = left)
// 7 8 9
// 4 5 6  (6 = forward, 4 = back, 2 = down, 8 = up)
// 1 2 3
export function getNumpadDir(state, facing) {
  const f = facing === 1 ? state.RIGHT : state.LEFT;
  const b = facing === 1 ? state.LEFT : state.RIGHT;
  const u = state.UP;
  const d = state.DOWN;

  const h = (f ? 1 : 0) - (b ? 1 : 0); // -1 back, 0 neutral, +1 forward
  const v = (u ? 1 : 0) - (d ? 1 : 0); // -1 down, 0 neutral, +1 up

  if (v === -1) return h === -1 ? 1 : h === 1 ? 3 : 2;
  if (v === 1) return h === -1 ? 7 : h === 1 ? 9 : 8;
  return h === -1 ? 4 : h === 1 ? 6 : 5;
}

class PlayerInputChannel {
  constructor(playerIndex) {
    this.playerIndex = playerIndex;
    this.curr = makeEmptyState();
    this.prev = makeEmptyState();
    this.justPressed = makeEmptyState();
    this.dirHistory = []; // array of { dir: numpadDir, frame }
    this.tapHistory = []; // for double-tap dashes
    this.recentDisplay = []; // recent inputs for Training Mode / SNES visualizer
    this.gamepadName = null;
  }

  update(nextState, facing, frame) {
    for (const b of ALL_BTNS) {
      this.prev[b] = this.curr[b];
      this.curr[b] = !!nextState[b];
      this.justPressed[b] = this.curr[b] && !this.prev[b];
    }

    const dir = getNumpadDir(this.curr, facing);
    const last = this.dirHistory[this.dirHistory.length - 1];
    if (!last || last.dir !== dir) {
      this.dirHistory.push({ dir, frame });
      if (this.dirHistory.length > 24) this.dirHistory.shift();

      if (dir === 6 || dir === 4) {
        this.tapHistory.push({ dir, frame });
        if (this.tapHistory.length > 8) this.tapHistory.shift();
      }
    }

    // Record visible input log for Training Mode
    const pressedButtons = ['Y', 'X', 'B', 'A', 'L', 'R'].filter(b => this.justPressed[b]);
    if (pressedButtons.length > 0 || (last?.dir !== dir && dir !== 5)) {
      this.recentDisplay.push({ dir, buttons: pressedButtons, frame });
      if (this.recentDisplay.length > 8) this.recentDisplay.shift();
    }
  }

  // Check if a motion sequence (e.g. [2, 3, 6] for QCF) was completed within `windowFrames`
  hasMotion(sequence, frame, windowFrames = 20) {
    let seqIdx = sequence.length - 1;
    for (let i = this.dirHistory.length - 1; i >= 0; i--) {
      const entry = this.dirHistory[i];
      if (frame - entry.frame > windowFrames) break;
      if (entry.dir === sequence[seqIdx]) {
        seqIdx--;
        if (seqIdx < 0) return true;
      }
    }
    return false;
  }

  // Double-tap forward (6, 5, 6) or back (4, 5, 4)
  hasDoubleTap(targetDir, frame, windowFrames = 14) {
    const len = this.dirHistory.length;
    if (len < 3) return false;
    const a = this.dirHistory[len - 1];
    const b = this.dirHistory[len - 2];
    const c = this.dirHistory[len - 3];
    return (
      a.dir === targetDir &&
      a.frame === frame &&
      b.dir === 5 &&
      c.dir === targetDir &&
      frame - c.frame <= windowFrames
    );
  }
}

export class InputManager {
  constructor() {
    this.keys = new Set();
    this.latchedKeys = new Set(); // Ensures ultra-fast single-frame taps are never dropped
    this.channels = [new PlayerInputChannel(0), new PlayerInputChannel(1)];
    this.isTwoPlayerKeyboard = false;
    this.connectedGamepads = [];

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }
      if (!this.keys.has(e.code)) {
        this.latchedKeys.add(e.code);
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.latchedKeys.clear();
    });
  }

  setTwoPlayerMode(is2P) {
    this.isTwoPlayerKeyboard = is2P;
  }

  _readKeyboard(keymap) {
    const state = makeEmptyState();
    for (const [btn, codes] of Object.entries(keymap)) {
      for (const code of codes) {
        if (this.keys.has(code) || this.latchedKeys.has(code)) {
          state[btn] = true;
          break;
        }
      }
    }
    return state;
  }

  _readGamepad(gp) {
    const state = makeEmptyState();
    if (!gp) return state;

    const btn = (idx) => !!(gp.buttons[idx] && (gp.buttons[idx].pressed || gp.buttons[idx].value > 0.5));
    const ax0 = gp.axes[0] || 0;
    const ax1 = gp.axes[1] || 0;
    const dead = 0.35;

    // D-Pad (Standard Gamepad API indices 12-15) + Analog/USB-SNES axes fallback
    state.UP = btn(12) || ax1 < -dead;
    state.DOWN = btn(13) || ax1 > dead;
    state.LEFT = btn(14) || ax0 < -dead;
    state.RIGHT = btn(15) || ax0 > dead;

    // Strict SNES face & shoulder layout (maps naturally to SNES USB, 8BitDo, Switch, Xbox, PlayStation)
    // Standard W3C diamond: 2=Left(Y), 3=Top(X), 0=Bottom(B), 1=Right(A), 4=L, 5=R, 8=Select, 9=Start
    // Note: Some raw non-standard USB SNES pads report fewer than 12 buttons (0=X,1=A,2=B,3=Y,4=L,5=R,8=Sel,9=Start)
    if (gp.mapping === 'standard' || gp.buttons.length >= 12) {
      state.B = btn(0); // Bottom face = B (Light Kick)
      state.A = btn(1); // Right face  = A (Heavy Kick)
      state.Y = btn(2); // Left face   = Y (Light Punch)
      state.X = btn(3); // Top face    = X (Heavy Punch)
      state.L = btn(4); // Left Shoulder = L
      state.R = btn(5); // Right Shoulder = R
      state.SELECT = btn(8);
      state.START = btn(9);
    } else {
      // Classic raw USB SNES controller fallback
      state.X = btn(0);
      state.A = btn(1);
      state.B = btn(2);
      state.Y = btn(3);
      state.L = btn(4);
      state.R = btn(5);
      state.SELECT = btn(8);
      state.START = btn(9);
    }

    return state;
  }

  _merge(a, b) {
    const out = makeEmptyState();
    for (const k of ALL_BTNS) out[k] = a[k] || b[k];
    return out;
  }

  poll(frame, facings = [1, -1]) {
    const rawPads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    this.connectedGamepads = rawPads;

    const p1Keymap = this.isTwoPlayerKeyboard ? KEYMAP_P1_VERSUS : KEYMAP_P1_SOLO;
    const p1Kb = this._readKeyboard(p1Keymap);
    const p1Gp = rawPads[0] ? this._readGamepad(rawPads[0]) : makeEmptyState();
    this.channels[0].gamepadName = rawPads[0] ? rawPads[0].id : null;
    this.channels[0].update(this._merge(p1Kb, p1Gp), facings[0], frame);

    const p2Kb = this.isTwoPlayerKeyboard ? this._readKeyboard(KEYMAP_P2_VERSUS) : makeEmptyState();
    const p2Gp = rawPads[1] ? this._readGamepad(rawPads[1]) : makeEmptyState();
    this.channels[1].gamepadName = rawPads[1] ? rawPads[1].id : null;
    this.channels[1].update(this._merge(p2Kb, p2Gp), facings[1], frame);

    this.latchedKeys.clear();
  }

  getChannel(idx) {
    return this.channels[idx];
  }

  getGamepadSummary() {
    if (this.connectedGamepads.length === 0) {
      return { connected: false, text: 'SNES / GAMEPAD: READY (KB ACTIVE)' };
    }
    if (this.connectedGamepads.length === 1) {
      const name = this.connectedGamepads[0].id.slice(0, 22).toUpperCase();
      return { connected: true, text: `P1 PAD: ${name}` };
    }
    return { connected: true, text: `2P GAMEPADS CONNECTED (${this.connectedGamepads.length})` };
  }
}
