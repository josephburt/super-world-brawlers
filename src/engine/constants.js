// Core game constants & SNES 12-input maximum spec

export const GAME_W = 640;
export const GAME_H = 360;
export const STAGE_W = 860;
export const GROUND_Y = 332;
export const STAGE_LEFT = 54;
export const STAGE_RIGHT = STAGE_W - 54;

export const GRAVITY = 0.68;
export const FRICTION = 0.80;
export const AIR_FRICTION = 0.96;

export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;
export const MAX_HP = 1000;
export const MAX_SUPER = 100;

// Strict SNES Controller Button Spec (Maximum 12 digital inputs: 4 D-pad + Y,X,B,A + L,R + Start,Select)
export const SNES_BUTTONS = {
  UP: 'UP',
  DOWN: 'DOWN',
  LEFT: 'LEFT',
  RIGHT: 'RIGHT',
  Y: 'Y',         // Light Punch (LP)
  X: 'X',         // Heavy Punch (HP)
  B: 'B',         // Light Kick (LK)
  A: 'A',         // Heavy Kick (HK)
  L: 'L',         // Throw / Guard Push / Stage Breaker Slam (Down+L)
  R: 'R',         // Dash / Special Macro (Dir+R)
  START: 'START', // Pause / Move List
  SELECT: 'SELECT', // Taunt / Meter Spark
};

// Keyboard mappings (P1 supports WASD + U/I/J/K/O/P; in 1P mode Arrow keys also work for P1)
export const KEYMAP_P1_SOLO = {
  UP: ['KeyW', 'ArrowUp'],
  DOWN: ['KeyS', 'ArrowDown'],
  LEFT: ['KeyA', 'ArrowLeft'],
  RIGHT: ['KeyD', 'ArrowRight'],
  Y: ['KeyU', 'KeyZ'],       // Light Punch
  X: ['KeyI', 'KeyX'],       // Heavy Punch
  B: ['KeyJ', 'KeyC'],       // Light Kick
  A: ['KeyK', 'KeyV'],       // Heavy Kick
  L: ['KeyO', 'KeyQ', 'ShiftLeft'], // Throw / Slam
  R: ['KeyL', 'KeyE', 'Space'],     // Dash / Easy Special
  START: ['Enter', 'Escape'],
  SELECT: ['Tab', 'KeyT'],
};

export const KEYMAP_P1_VERSUS = {
  UP: ['KeyW'],
  DOWN: ['KeyS'],
  LEFT: ['KeyA'],
  RIGHT: ['KeyD'],
  Y: ['KeyF', 'KeyU'],
  X: ['KeyG', 'KeyI'],
  B: ['KeyC', 'KeyJ'],
  A: ['KeyV', 'KeyK'],
  L: ['KeyQ', 'KeyO'],
  R: ['KeyE', 'KeyL'],
  START: ['Enter', 'Escape'],
  SELECT: ['Tab'],
};

export const KEYMAP_P2_VERSUS = {
  UP: ['ArrowUp'],
  DOWN: ['ArrowDown'],
  LEFT: ['ArrowLeft'],
  RIGHT: ['ArrowRight'],
  Y: ['Numpad4', 'KeyN'],
  X: ['Numpad5', 'KeyM'],
  B: ['Numpad1', 'Comma'],
  A: ['Numpad2', 'Period'],
  L: ['Numpad7', 'Slash'],
  R: ['Numpad8', 'ShiftRight'],
  START: ['NumpadEnter'],
  SELECT: ['Backslash'],
};

export const FIGHTER_STATES = {
  IDLE: 'IDLE',
  WALK_F: 'WALK_F',
  WALK_B: 'WALK_B',
  CROUCH: 'CROUCH',
  JUMP: 'JUMP',
  DASH_F: 'DASH_F',
  DASH_B: 'DASH_B',
  ATTACK: 'ATTACK',
  SPECIAL: 'SPECIAL',
  SUPER: 'SUPER',
  THROW: 'THROW',
  THROWN: 'THROWN',
  BLOCK_HIGH: 'BLOCK_HIGH',
  BLOCK_LOW: 'BLOCK_LOW',
  HITSTUN: 'HITSTUN',
  LAUNCHED: 'LAUNCHED',
  KNOCKDOWN: 'KNOCKDOWN',
  WAKEUP: 'WAKEUP',
  TAUNT: 'TAUNT',
  VICTORY: 'VICTORY',
  DEFEAT: 'DEFEAT',
  FALLING_LAYER: 'FALLING_LAYER',
};

export const VISUAL_MODES = ['hd2d', 'crt', 'raw'];
export const VISUAL_MODE_LABELS = {
  hd2d: 'GFX: HD-2D HIGH',
  crt: 'GFX: SD CRT 16-BIT',
  raw: 'GFX: LOW RAW PIXEL',
};
