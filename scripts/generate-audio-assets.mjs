#!/usr/bin/env node
/**
 * Procedural 8-bar fight-game loops & SFX for Stream H (audio-mix-variety).
 * Writes WAV under public/assets/audio/, then ffmpeg → MP3.
 */
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { spawnSync } from 'child_process';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SR = 44100;

const NOTE = {
  E2: 82.41, G2: 98.0, A2: 110.0, B2: 123.47, C3: 130.81, D3: 146.83, Eb3: 155.56,
  E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94, C4: 261.63, D4: 293.66,
  Eb4: 311.13, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88, D5: 587.33,
};

function writeWavStereo(path, left, right) {
  const n = Math.min(left.length, right.length);
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE((l * 32767) | 0, 44 + i * 4);
    buf.writeInt16LE((r * 32767) | 0, 44 + i * 4 + 2);
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buf);
}

function wavToMp3(wavPath, mp3Path) {
  const r = spawnSync(
    'ffmpeg',
    ['-y', '-i', wavPath, '-codec:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', mp3Path],
    { stdio: 'pipe' },
  );
  if (r.status !== 0) {
    console.error(r.stderr?.toString());
    throw new Error(`ffmpeg failed: ${mp3Path}`);
  }
}

function env(t, a, d, s = 0.003, r = 0.08) {
  if (t < 0) return 0;
  if (t < s) return t / s;
  if (t > d - r) return Math.max(0, (d - t) / r);
  return a;
}

function addSine(L, R, t0, freq, dur, vol, pan = 0) {
  const start = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  const lp = (1 - pan) * 0.5;
  const rp = (1 + pan) * 0.5;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const e = env(t, vol, dur, 0.004, Math.min(0.12, dur * 0.35));
    const s = Math.sin(2 * Math.PI * freq * t) * e;
    const idx = start + i;
    if (idx >= 0 && idx < L.length) {
      L[idx] += s * lp;
      R[idx] += s * rp;
    }
  }
}

function addRhodesChord(L, R, t0, freqs, dur, vol) {
  for (const f of freqs) {
    addSine(L, R, t0, f, dur, vol * 0.55, -0.05);
    addSine(L, R, t0, f * 2, dur * 0.85, vol * 0.18, 0.05);
    addSine(L, R, t0, f * 3.01, dur * 0.5, vol * 0.06, 0);
  }
}

function addNoiseHit(L, R, t0, dur, vol, hp = 0.92) {
  const start = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const e = env(t, vol, dur, 0.001, dur * 0.4);
    const n = Math.random() * 2 - 1;
    prev = prev * hp + n * (1 - hp);
    const idx = start + i;
    if (idx >= 0 && idx < L.length) {
      L[idx] += prev * e;
      R[idx] += prev * e * 0.95;
    }
  }
}

function addKick(L, R, t0, vol = 0.85) {
  const len = Math.floor(0.14 * SR);
  const start = Math.floor(t0 * SR);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const f = 120 * Math.exp(-t * 28);
    const e = env(t, vol, 0.14, 0.001, 0.05);
    const s = Math.sin(2 * Math.PI * f * t) * e;
    const idx = start + i;
    if (idx >= 0 && idx < L.length) {
      L[idx] += s;
      R[idx] += s;
    }
  }
}

function addSnare(L, R, t0, vol = 0.42) {
  addNoiseHit(L, R, t0, 0.11, vol, 0.85);
  addSine(L, R, t0, 210, 0.06, vol * 0.35);
}

function addHat(L, R, t0, vol = 0.14, open = false) {
  addNoiseHit(L, R, t0, open ? 0.09 : 0.035, vol, open ? 0.96 : 0.99);
}

/** @typedef {{ bpm: number, groove: 'dnb'|'hiphop', bars: { bass: string, chordNotes: string[], leadTimes: number[] }[] }} TrackSpec */

/** @param {TrackSpec} spec */
function renderBgm(spec, bars = 8) {
  const beatSec = 60 / spec.bpm;
  const barSec = beatSec * 4;
  const totalSec = barSec * bars;
  const n = Math.ceil(totalSec * SR);
  const L = new Float64Array(n);
  const R = new Float64Array(n);

  const pattern = spec.groove === 'dnb'
    ? [
        [0, 'k'], [0.5, 'h'], [1, 's'], [1.75, 'h'],
        [2, 'k'], [2.5, 'h'], [3, 's'], [3.25, 'h'], [3.5, 'h'],
      ]
    : [
        [0, 'k'], [1, 's'], [1.5, 'h'], [2, 'k'], [3, 's'],
      ];

  for (let bar = 0; bar < bars; bar++) {
    const barDef = spec.bars[bar % spec.bars.length];
    const bassF = NOTE[barDef.bass] ?? 82.41;
    const chordFs = barDef.chordNotes.map((k) => NOTE[k]).filter(Boolean);
    const barStart = bar * barSec;

    addRhodesChord(L, R, barStart + beatSec * 0.05, chordFs, barSec * 0.92, 0.11);
    for (let beat = 0; beat < 4; beat++) {
      const bT = barStart + beat * beatSec;
      addSine(L, R, bT, bassF, beatSec * 0.95, 0.22, beat % 2 ? 0.08 : -0.08);
      if (beat === 0 || beat === 2) {
        addSine(L, R, bT + beatSec * 0.5, bassF * 1.5, beatSec * 0.4, 0.08, 0);
      }
    }

    for (const [off, type] of pattern) {
      const t = barStart + off * beatSec;
      if (type === 'k') addKick(L, R, t);
      else if (type === 's') addSnare(L, R, t);
      else addHat(L, R, t);
    }

    for (let i = 0; i < barDef.leadTimes.length; i += 2) {
      const beatOff = barDef.leadTimes[i];
      const noteKey = barDef.leadTimes[i + 1];
      const f = NOTE[noteKey];
      if (f) addSine(L, R, barStart + beatOff * beatSec, f, beatSec * 0.35, 0.14, 0.12);
    }
  }

  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const g = peak > 0 ? 0.92 / peak : 1;
  for (let i = 0; i < n; i++) {
    L[i] *= g;
    R[i] *= g;
  }
  return { L, R, totalSec };
}

const BGM_SPECS = {
  paris_eiffel: {
    bpm: 104, groove: 'hiphop',
    bars: [
      { bass: 'E2', chordNotes: ['E3', 'G3', 'B3', 'D4'], leadTimes: [2, 'B4', 6, 'G4'] },
      { bass: 'A2', chordNotes: ['A3', 'C4', 'E4'], leadTimes: [0, 'E4', 4, 'C5'] },
      { bass: 'F2', chordNotes: ['F3', 'A3', 'C4'], leadTimes: [2, 'A4', 6, 'F4'] },
      { bass: 'B2', chordNotes: ['B3', 'D4', 'Fs4'], leadTimes: [0, 'D4', 3, 'Fs4'] },
    ],
  },
  rome_colosseum: {
    bpm: 110, groove: 'hiphop',
    bars: [
      { bass: 'D3', chordNotes: ['D3', 'F3', 'A3', 'C4'], leadTimes: [1, 'A4', 5, 'F4'] },
      { bass: 'G2', chordNotes: ['G3', 'B3', 'D4'], leadTimes: [0, 'D4', 4, 'B4'] },
      { bass: 'A2', chordNotes: ['A3', 'C4', 'E4'], leadTimes: [2, 'E4', 6, 'C5'] },
      { bass: 'E2', chordNotes: ['E3', 'G3', 'B3'], leadTimes: [0, 'B3', 3, 'G4'] },
    ],
  },
  times_square: {
    bpm: 120, groove: 'dnb',
    bars: [
      { bass: 'C3', chordNotes: ['C3', 'Eb3', 'G3', 'Bb3'], leadTimes: [0, 'G4', 6, 'Eb5'] },
      { bass: 'F2', chordNotes: ['F3', 'Ab3', 'C4'], leadTimes: [2, 'C5', 6, 'Ab4'] },
      { bass: 'G2', chordNotes: ['G3', 'Bb3', 'D4'], leadTimes: [0, 'D5', 4, 'Bb4'] },
      { bass: 'Eb3', chordNotes: ['Eb3', 'G3', 'Bb3'], leadTimes: [1, 'Bb4', 5, 'G4'] },
    ],
  },
  tokyo_shibuya: {
    bpm: 122, groove: 'dnb',
    bars: [
      { bass: 'E2', chordNotes: ['E3', 'G3', 'B3', 'D4'], leadTimes: [0, 'B4', 8, 'E5'] },
      { bass: 'C3', chordNotes: ['C3', 'E3', 'G3', 'B3'], leadTimes: [2, 'G4', 6, 'E5'] },
      { bass: 'A2', chordNotes: ['A3', 'C4', 'E4'], leadTimes: [0, 'E4', 4, 'C5'] },
      { bass: 'B2', chordNotes: ['B3', 'D4', 'Fs4'], leadTimes: [2, 'Fs4', 6, 'D5'] },
    ],
  },
  giza_pyramids: {
    bpm: 108, groove: 'hiphop',
    bars: [
      { bass: 'D3', chordNotes: ['D3', 'F3', 'A3', 'C4'], leadTimes: [0, 'A4', 6, 'F4'] },
      { bass: 'G2', chordNotes: ['G3', 'Bb3', 'D4'], leadTimes: [2, 'D5', 6, 'Bb4'] },
      { bass: 'E2', chordNotes: ['E3', 'G3', 'B3'], leadTimes: [0, 'B4', 4, 'G4'] },
      { bass: 'A2', chordNotes: ['A3', 'C4', 'E4'], leadTimes: [1, 'E4', 5, 'C5'] },
    ],
  },
  dubai_burj: {
    bpm: 126, groove: 'dnb',
    bars: [
      { bass: 'F2', chordNotes: ['F3', 'Ab3', 'C4', 'Eb4'], leadTimes: [0, 'C5', 6, 'Ab4'] },
      { bass: 'Db3', chordNotes: ['Eb3', 'Ab3', 'C4'], leadTimes: [2, 'Eb5', 6, 'C5'] },
      { bass: 'Bb2', chordNotes: ['Bb2', 'D3', 'F3'], leadTimes: [0, 'F4', 4, 'D5'] },
      { bass: 'C3', chordNotes: ['C3', 'E3', 'G3', 'B3'], leadTimes: [1, 'G4', 5, 'E5'] },
    ],
  },
};

function renderSfx(name) {
  const n = Math.ceil(SR * 3);
  const L = new Float64Array(n);
  const R = new Float64Array(n);

  if (name === 'round_bell') {
    const freqs = [830.61, 622.25, 830.61];
    const times = [0, 0.22, 0.44];
    for (let i = 0; i < freqs.length; i++) {
      addSine(L, R, times[i], freqs[i], 1.35 - times[i], 0.55, 0.02);
      addSine(L, R, times[i], freqs[i] * 2, 0.35, 0.12, 0);
    }
    addNoiseHit(L, R, 0, 0.05, 0.08);
  } else if (name === 'ko_sting') {
    addSine(L, R, 0, 55, 0.25, 0.9);
    addSine(L, R, 0.02, 110, 0.2, 0.5);
    addRhodesChord(L, R, 0.08, [NOTE.E4, NOTE.G4, NOTE.B4, NOTE.D5], 0.55, 0.45);
    addNoiseHit(L, R, 0, 0.08, 0.35, 0.9);
    addSine(L, R, 0.35, NOTE.E3, 0.5, 0.4);
  } else if (name === 'water_splash') {
    addNoiseHit(L, R, 0, 0.45, 0.55, 0.88);
    addSine(L, R, 0.02, 180, 0.2, 0.25);
    addSine(L, R, 0.08, 90, 0.35, 0.2, -0.2);
    for (let i = 0; i < 6; i++) {
      addNoiseHit(L, R, 0.05 + i * 0.04, 0.06, 0.12 - i * 0.015, 0.95);
    }
  } else if (name === 'geyser_erupt') {
    addNoiseHit(L, R, 0, 0.9, 0.65, 0.82);
    for (let i = 0; i < 12; i++) {
      const t = i * 0.06;
      addSine(L, R, t, 220 + i * 40, 0.15, 0.18 - i * 0.01, (i % 3 - 1) * 0.15);
    }
    addKick(L, R, 0, 0.7);
    addKick(L, R, 0.12, 0.45);
  } else if (name === 'victory_fanfare') {
    addRhodesChord(L, R, 0, [NOTE.F4, NOTE.A4, NOTE.C5, NOTE.E5], 0.7, 0.38);
    addRhodesChord(L, R, 0.28, [NOTE.G4, NOTE.B4, NOTE.D5, NOTE.F5], 0.75, 0.42);
    addRhodesChord(L, R, 0.62, [NOTE.C5, NOTE.E5, NOTE.G5], 1.1, 0.35);
    addSnare(L, R, 0.55, 0.35);
    addSnare(L, R, 0.95, 0.3);
  } else {
    throw new Error(`Unknown SFX ${name}`);
  }

  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const g = peak > 0 ? 0.95 / peak : 1;
  for (let i = 0; i < n; i++) {
    L[i] *= g;
    R[i] *= g;
  }
  const dur = name === 'victory_fanfare' ? 1.8 : name === 'round_bell' ? 1.5 : 1.2;
  const trim = Math.floor(dur * SR);
  return { L: L.subarray(0, trim), R: R.subarray(0, trim) };
}

const tmp = join(ROOT, '.audio-gen-tmp');
mkdirSync(tmp, { recursive: true });

for (const [id, spec] of Object.entries(BGM_SPECS)) {
  const { L, R } = renderBgm(spec);
  const wav = join(tmp, `${id}.wav`);
  const mp3 = join(ROOT, 'public/assets/audio/bgm', `${id}.mp3`);
  writeWavStereo(wav, L, R);
  wavToMp3(wav, mp3);
  console.log('BGM', id);
}

const SFX_NAMES = ['round_bell', 'ko_sting', 'water_splash', 'geyser_erupt', 'victory_fanfare'];
for (const name of SFX_NAMES) {
  const { L, R } = renderSfx(name);
  const wav = join(tmp, `${name}.wav`);
  const mp3 = join(ROOT, 'public/assets/audio/sfx', `${name}.mp3`);
  writeWavStereo(wav, L, R);
  wavToMp3(wav, mp3);
  console.log('SFX', name);
}

console.log('Done.');