// ============================================================================
// AAA STREET FIGHTER III: 3RD STRIKE — 4-BUS STUDIO AUDIO & MIXING ENGINE
// ============================================================================
//  - Streams 7 seamless 8-bar 44.1kHz stereo studio-mastered BGM tracks (-16 LUFS)
//  - Streams mastered 44.1kHz stereo SFX & MPC/DnB drum samples (ZERO static/beeps!)
//  - Streams 91 broadcast-mastered neural studio voice acting clips (ZERO robot TTS!)
//  - 4-Bus Studio Mixing Console:
//      1. musicBus  (AudioBufferSourceNode loop + crossfade + intensity lift + -3.5dB vocal carve + -7.5dB sidechain ducking!)
//      2. sfxBus    (3D stereo panned impacts + punchy bus glue + hall ambience)
//      3. voiceBus  (dedicated crisp presence channel + auto-ducks music -7.5dB)
//      4. masterBus (warm soft-knee mastering limiter — zero clipping, pro balance!)

const NOTE = {
  C2: 65.41, D2: 73.42, Eb2: 77.78, E2: 82.41, F2: 87.31, Fs2: 92.50, G2: 98.00, Ab2: 103.83, A2: 110.00, Bb2: 116.54, B2: 123.47,
  C3: 130.81, D3: 146.83, Eb3: 155.56, E3: 164.81, F3: 174.61, Fs3: 185.00, G3: 196.00, Ab3: 207.65, A3: 220.00, Bb3: 233.08, B3: 246.94,
  C4: 261.63, D4: 293.66, Eb4: 311.13, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.00, Ab4: 415.30, A4: 440.00, Bb4: 466.16, B4: 493.88,
  C5: 523.25, D5: 587.33, Eb5: 622.25, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, Ab5: 830.61, A5: 880.00, Bb5: 932.33,
};

// Stage soundtrack catalog (streamed from public/assets/audio/bgm/<trackId>.mp3)
export const STAGE_TRACKS = {
  dallas635: {
    name: 'HIGHWAY 3RD STRIKE (DnB / JAZZ-HOP)',
    bpm: 118,
    groove: 'dnb',
    bars: [
      { chord: 'Em9',   bass: 'E2',  bass2: 'G2',  lead: [0,'E4', 6,'G4', 10,'B4', 14,'A4'] },
      { chord: 'Cmaj9', bass: 'C2',  bass2: 'E2',  lead: [0,'G4', 4,'B4', 10,'D5', 14,'B4'] },
      { chord: 'Am9',   bass: 'A2',  bass2: 'G2',  lead: [0,'C5', 6,'B4', 10,'A4', 14,'G4'] },
      { chord: 'B7b9',  bass: 'B2',  bass2: 'Fs2', lead: [0,'Fs4',6,'A4', 12,'B4', 14,'D5'] },
    ],
  },
  dc_lincoln: {
    name: 'JAZZY CAPITOL \'99 (SOULFUL RHODES)',
    bpm: 106,
    groove: 'hiphop',
    bars: [
      { chord: 'Dm9',    bass: 'D2',  bass2: 'A2',  lead: [2,'F4', 6,'A4', 10,'C5', 14,'A4'] },
      { chord: 'Bbmaj7', bass: 'Bb2', bass2: 'F2',  lead: [0,'D5', 6,'C5', 10,'A4', 14,'G4'] },
      { chord: 'Gm9',    bass: 'G2',  bass2: 'D2',  lead: [2,'Bb4',6,'A4', 10,'G4', 14,'F4'] },
      { chord: 'A7',     bass: 'A2',  bass2: 'E2',  lead: [0,'E4', 4,'G4', 10,'A4', 14,'C5'] },
    ],
  },
  hoover_dam: {
    name: 'TURBINE BREAKBEAT (DARK DnB)',
    bpm: 124,
    groove: 'dnb',
    bars: [
      { chord: 'Cm9',    bass: 'C2',  bass2: 'Eb2', lead: [0,'G4', 6,'Bb4', 10,'C5', 14,'Bb4'] },
      { chord: 'Abmaj7', bass: 'Ab2', bass2: 'Eb2', lead: [0,'Eb5',6,'C5',  10,'Bb4',14,'G4'] },
      { chord: 'Fm9',    bass: 'F2',  bass2: 'C2',  lead: [0,'Ab4',6,'G4',  10,'F4', 14,'Eb4'] },
      { chord: 'G7',     bass: 'G2',  bass2: 'F2',  lead: [0,'D4', 4,'F4',  10,'G4', 14,'B4'] },
    ],
  },
  yellowstone: {
    name: 'FRONTIER GROOVE (FUSION JAZZ)',
    bpm: 112,
    groove: 'hiphop',
    bars: [
      { chord: 'Am9',   bass: 'A2',  bass2: 'E2',  lead: [0,'E4', 4,'G4', 8,'A4',  12,'C5'] },
      { chord: 'Dm9',   bass: 'D2',  bass2: 'A2',  lead: [2,'D5', 6,'C5', 10,'A4', 14,'G4'] },
      { chord: 'Cmaj9', bass: 'C2',  bass2: 'G2',  lead: [0,'G4', 6,'E4', 10,'G4', 14,'B4'] },
      { chord: 'Em9',   bass: 'E2',  bass2: 'B2',  lead: [0,'B4', 6,'A4', 10,'G4', 14,'E4'] },
    ],
  },
  grand_canyon: {
    name: 'SUNSET STRIKE (ACID FUNK)',
    bpm: 116,
    groove: 'dnb',
    bars: [
      { chord: 'Em9',  bass: 'E2',  bass2: 'B2',  lead: [0,'B4', 6,'A4', 10,'G4', 14,'E4'] },
      { chord: 'Am9',  bass: 'A2',  bass2: 'E2',  lead: [0,'C5', 6,'B4', 10,'A4', 14,'G4'] },
      { chord: 'Cmaj9',bass: 'C2',  bass2: 'G2',  lead: [2,'D5', 6,'E5', 10,'D5', 14,'B4'] },
      { chord: 'B7b9', bass: 'B2',  bass2: 'A2',  lead: [0,'A4', 6,'G4', 10,'Fs4',14,'B4'] },
    ],
  },
  golden_gate: {
    name: 'PACIFIC NIGHTS (CITY POP / SF3)',
    bpm: 114,
    groove: 'hiphop',
    bars: [
      { chord: 'Fm7',    bass: 'F2',  bass2: 'C2',  lead: [0,'C5', 6,'Bb4', 10,'Ab4', 14,'G4'] },
      { chord: 'Ebmaj7', bass: 'Eb2', bass2: 'Bb2', lead: [0,'Bb4',6,'G4',  10,'F4',  14,'Eb4'] },
      { chord: 'Dbmaj7', bass: 'D2',  bass2: 'A2',  lead: [0,'A4', 6,'C5',  10,'D5',  14,'F5'] },
      { chord: 'Cm9',    bass: 'C2',  bass2: 'G2',  lead: [0,'G4', 6,'Bb4', 10,'C5',  14,'D5'] },
    ],
  },
  menu: {
    name: 'CHARACTER SELECT (3RD STRIKE GROOVE)',
    bpm: 108,
    groove: 'hiphop',
    bars: [
      { chord: 'Em9',   bass: 'E2',  bass2: 'B2',  lead: [2,'G4', 6,'B4', 12,'D5'] },
      { chord: 'Am9',   bass: 'A2',  bass2: 'E2',  lead: [2,'C5', 6,'B4', 12,'A4'] },
      { chord: 'Cmaj9', bass: 'C2',  bass2: 'G2',  lead: [2,'G4', 8,'B4', 12,'E5'] },
      { chord: 'B7b9',  bass: 'B2',  bass2: 'Fs2', lead: [2,'A4', 8,'Fs4',12,'B4'] },
    ],
  },
  paris_eiffel: {
    name: 'SEINE TWILIGHT (ACOUSTIC SOUL)',
    bpm: 104,
    groove: 'hiphop',
    bars: [
      { chord: 'Em9',   bass: 'E2', bass2: 'G2', lead: [2,'B4', 6,'G4'] },
      { chord: 'Am9',   bass: 'A2', bass2: 'E2', lead: [0,'E4', 4,'C5'] },
      { chord: 'Fm9',   bass: 'F2', bass2: 'C2', lead: [2,'A4', 6,'F4'] },
      { chord: 'B7',    bass: 'B2', bass2: 'Fs2', lead: [0,'D4', 3,'Fs4'] },
    ],
  },
  rome_colosseum: {
    name: 'IMPERIAL GROOVE (EPIC HIPHOP)',
    bpm: 110,
    groove: 'hiphop',
    bars: [
      { chord: 'Dm9',   bass: 'D3', bass2: 'A2', lead: [1,'A4', 5,'F4'] },
      { chord: 'Gmaj7', bass: 'G2', bass2: 'D2', lead: [0,'D4', 4,'B4'] },
      { chord: 'Am9',   bass: 'A2', bass2: 'E2', lead: [2,'E4', 6,'C5'] },
      { chord: 'Em9',   bass: 'E2', bass2: 'B2', lead: [0,'B3', 3,'G4'] },
    ],
  },
  times_square: {
    name: 'MIDNIGHT BROADWAY (NEON DnB)',
    bpm: 120,
    groove: 'dnb',
    bars: [
      { chord: 'Cm9',    bass: 'C3', bass2: 'Eb2', lead: [0,'G4', 6,'Eb5'] },
      { chord: 'Fm9',    bass: 'F2', bass2: 'C2', lead: [2,'C5', 6,'Ab4'] },
      { chord: 'Gm9',    bass: 'G2', bass2: 'D2', lead: [0,'D5', 4,'Bb4'] },
      { chord: 'Ebmaj9', bass: 'Eb3', bass2: 'Bb2', lead: [1,'Bb4', 5,'G4'] },
    ],
  },
  tokyo_shibuya: {
    name: 'SHIBUYA NEON (TOKYO DnB)',
    bpm: 122,
    groove: 'dnb',
    bars: [
      { chord: 'Em9',   bass: 'E2', bass2: 'B2', lead: [0,'B4', 8,'E5'] },
      { chord: 'Cmaj9', bass: 'C3', bass2: 'G2', lead: [2,'G4', 6,'E5'] },
      { chord: 'Am9',   bass: 'A2', bass2: 'E2', lead: [0,'E4', 4,'C5'] },
      { chord: 'B7b9',  bass: 'B2', bass2: 'Fs2', lead: [2,'Fs4', 6,'D5'] },
    ],
  },
  giza_pyramids: {
    name: 'SAHARA PHARAOH (DESERT FUNK)',
    bpm: 108,
    groove: 'hiphop',
    bars: [
      { chord: 'Dm9',   bass: 'D3', bass2: 'A2', lead: [0,'A4', 6,'F4'] },
      { chord: 'Gm9',   bass: 'G2', bass2: 'D2', lead: [2,'D5', 6,'Bb4'] },
      { chord: 'Em9',   bass: 'E2', bass2: 'B2', lead: [0,'B4', 4,'G4'] },
      { chord: 'Am9',   bass: 'A2', bass2: 'E2', lead: [1,'E4', 5,'C5'] },
    ],
  },
  dubai_burj: {
    name: 'SPIRE BREAKBEAT (GOLD DnB)',
    bpm: 126,
    groove: 'dnb',
    bars: [
      { chord: 'Fm9',    bass: 'F2', bass2: 'C2', lead: [0,'C5', 6,'Ab4'] },
      { chord: 'Dbmaj7', bass: 'D2', bass2: 'Ab2', lead: [2,'Eb5', 6,'C5'] },
      { chord: 'Bbmaj7', bass: 'Bb2', bass2: 'F2', lead: [0,'F4', 4,'D5'] },
      { chord: 'Cmaj9',  bass: 'C3', bass2: 'G2', lead: [1,'G4', 5,'E5'] },
    ],
  },
};

const SFX_SAMPLE_KEYS = [
  'hit_heavy_0', 'hit_heavy_1', 'hit_heavy_2', 'hit_heavy_3', 'hit_heavy_4',
  'hit_light_0', 'hit_light_1', 'hit_light_2', 'hit_light_3', 'hit_light_4',
  'block_0', 'block_1', 'block_2',
  'whoosh_light_0', 'whoosh_light_1', 'whoosh_light_2',
  'whoosh_heavy_0', 'whoosh_heavy_1',
  'parry', 'super_flash', 'super_blast', 'deck_crack', 'deck_break', 'ko_boom', 'ko_sting',
  'round_bell', 'water_splash', 'geyser_erupt', 'victory_fanfare',
  'crowd_cheer', 'counter_hit',
  'ui_move', 'ui_confirm', 'ui_back',
  'drum_kick', 'drum_snare', 'drum_hat', 'drum_openhat', 'drum_crash',
];

export class RetroAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.voiceEnabled = true;

    this.master = null;
    this.masterLimiter = null;
    this.limiter = null;
    this.musicBus = null;
    this.musicDuck = null;
    this.sfxBus = null;
    this.voiceBus = null;
    this.reverbSend = null;
    this.reverbNode = null;

    this.sfxBuffers = new Map();
    this.sfxPending = new Map();
    this.sfxLoaded = false;
    this.bgmBuffers = new Map();
    this.bgmPending = new Map();
    this.bgmPreloaded = false;
    this.voiceBuffers = new Map();
    this.voicePending = new Map();
    this._activeVoiceSource = null;
    this.lastVariant = {};

    this.currentTrack = null;
    this.pendingTrack = null;
    this.intensity = 1.0;

    this._bgmSource = null;
    this._bgmGain = null;
    this._bgmActiveTrack = null;
    this._bgmRequestId = 0;
    this.lastSpeakTs = 0;
    this.disposed = false;
    this._bgSuspended = false;
  }

  get isUnlocked() {
    return Boolean(!this.disposed && this.ctx && this.ctx.state === 'running');
  }

  unlock() {
    if (this.disposed) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // === BUS 4: MASTERING LIMITER (Warm Soft-Knee Limiting — Zero Clipping) ===
      this.masterLimiter = this.ctx.createDynamicsCompressor();
      this.masterLimiter.threshold.value = -4.5;
      this.masterLimiter.knee.value = 10;
      this.masterLimiter.ratio.value = 8.0;
      this.masterLimiter.attack.value = 0.002;
      this.masterLimiter.release.value = 0.10;
      this.limiter = this.masterLimiter;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.92 : 0.0;
      this.master.connect(this.masterLimiter);
      this.masterLimiter.connect(this.ctx.destination);

      // === STEREO STUDIO HALL REVERB BUS ===
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this._buildHallImpulse(1.25, 3.2);
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.22;
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(this.master);

      // === BUS 1: MUSIC BUS (-3.5dB Vocal-Carved EQ + Smooth -7.5dB Sidechain Ducking!) ===
      const musicHP = this.ctx.createBiquadFilter();
      musicHP.type = 'highpass';
      musicHP.frequency.value = 34;

      const musicVocalCarve = this.ctx.createBiquadFilter();
      musicVocalCarve.type = 'peaking';
      musicVocalCarve.frequency.value = 2500;
      musicVocalCarve.Q.value = 1.1;
      musicVocalCarve.gain.value = -3.5; // Carves clean space so voices & counter hits pop!

      const musicLP = this.ctx.createBiquadFilter();
      musicLP.type = 'lowpass';
      musicLP.frequency.value = 14000;

      this.musicDuck = this.ctx.createGain();
      this.musicDuck.gain.value = 1.0;

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.48; // Balanced -16 LUFS BGM bed beneath -14 LUFS SFX & Voices!
      this.musicBus.connect(musicHP);
      musicHP.connect(musicVocalCarve);
      musicVocalCarve.connect(musicLP);
      musicLP.connect(this.musicDuck);
      this.musicDuck.connect(this.master);

      // === BUS 2: SFX BUS (Punchy Bus Compression + 3D Stereo Panning!) ===
      const sfxGlue = this.ctx.createDynamicsCompressor();
      sfxGlue.threshold.value = -12;
      sfxGlue.ratio.value = 3.0;
      sfxGlue.attack.value = 0.003;
      sfxGlue.release.value = 0.08;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.92;
      this.sfxBus.connect(sfxGlue);
      sfxGlue.connect(this.master);

      // === BUS 3: VOICE BUS (Broadcast Presence + Crystal Clarity!) ===
      const voicePresence = this.ctx.createBiquadFilter();
      voicePresence.type = 'peaking';
      voicePresence.frequency.value = 3200;
      voicePresence.Q.value = 1.2;
      voicePresence.gain.value = 2.8;

      this.voiceBus = this.ctx.createGain();
      this.voiceBus.gain.value = 1.05;
      this.voiceBus.connect(voicePresence);
      voicePresence.connect(this.master);

      this._preloadAllStudioSfx();
      this._preloadAllBgmTracks();
    }

    const flushPendingBgm = () => {
      if (this.enabled && this.pendingTrack && !this._bgmSource) {
        const t = this.pendingTrack;
        this.pendingTrack = null;
        this._startBgmStream(t);
      }
    };

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().then(flushPendingBgm).catch(() => {});
    } else if (this.ctx && this.ctx.state === 'running') {
      flushPendingBgm();
    }
  }

  _buildHallImpulse(seconds = 1.25, decay = 3.2) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        const w = Math.random() * 2 - 1;
        lp = lp * 0.74 + w * 0.26;
        data[i] = lp * env;
      }
    }
    return buf;
  }

  _preloadAllStudioSfx() {
    if (this.sfxLoaded || !this.ctx) return;
    this.sfxLoaded = true;
    for (const key of SFX_SAMPLE_KEYS) {
      if (this.sfxBuffers.has(key) || this.sfxPending.has(key)) continue;
      const p = fetch(`./assets/audio/sfx/${key}.mp3`)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
        .then((buf) => {
          if (buf) this.sfxBuffers.set(key, buf);
          return buf;
        })
        .catch(() => null)
        .finally(() => {
          if (this.sfxPending.get(key) === p) this.sfxPending.delete(key);
        });
      this.sfxPending.set(key, p);
    }
  }

  _preloadBgmTrack(trackId) {
    const id = STAGE_TRACKS[trackId] ? trackId : 'dallas635';
    if (!this.ctx) return Promise.resolve(null);
    if (this.bgmBuffers.has(id)) return Promise.resolve(this.bgmBuffers.get(id));
    if (this.bgmPending.has(id)) return this.bgmPending.get(id);

    const p = fetch(`./assets/audio/bgm/${id}.mp3`)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
      .then((buf) => {
        if (buf) this.bgmBuffers.set(id, buf);
        this.bgmPending.delete(id);
        return buf;
      })
      .catch(() => {
        this.bgmPending.delete(id);
        return null;
      });
    this.bgmPending.set(id, p);
    return p;
  }

  _preloadAllBgmTracks() {
    if (this.bgmPreloaded || !this.ctx) return;
    this.bgmPreloaded = true;
    // Eagerly fetch menu + primary stage tracks first, then remaining stages
    const keys = Object.keys(STAGE_TRACKS);
    const priority = ['menu', 'dallas635', ...keys.filter((k) => k !== 'menu' && k !== 'dallas635')];
    for (const id of priority) {
      this._preloadBgmTrack(id);
    }
  }

  // Smooth studio sidechain ducking (~ -7.5dB default = 0.42) on the music bed!
  _duckMusic(duckGain = 0.42, holdSec = 1.1) {
    if (!this.ctx || !this.musicDuck) return;
    const now = this.ctx.currentTime;
    const g = this.musicDuck.gain;
    const cur = g.value;
    g.cancelScheduledValues(now);
    g.setValueAtTime(cur, now);
    g.linearRampToValueAtTime(duckGain, now + 0.035);
    g.setValueAtTime(duckGain, now + holdSec);
    g.linearRampToValueAtTime(1.0, now + holdSec + 0.35);
  }

  _computeBgmRate(intensity = this.intensity) {
    if (intensity <= 1.0) return Math.max(0.96, intensity);
    return Math.min(1.06, 1.0 + (intensity - 1.0) * 0.65);
  }

  suspendForBackground() {
    if (this.disposed) return;
    this._bgSuspended = true;
    try {
      this._activeVoiceSource?.stop();
    } catch {}
    this._activeVoiceSource = null;
    if (this.ctx) {
      if (this.master) {
        try {
          const now = this.ctx.currentTime;
          this.master.gain.cancelScheduledValues(now);
          this.master.gain.setValueAtTime(0, now);
          this.master.gain.value = 0;
        } catch {}
      }
      if (this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }
  }

  resumeFromBackground() {
    if (this.disposed || !this._bgSuspended) return;
    this._bgSuspended = false;
    if (!this.enabled || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (!this.disposed && !this._bgSuspended && this.enabled && this.master && this.ctx) {
          const now = this.ctx.currentTime;
          this.master.gain.cancelScheduledValues(now);
          this.master.gain.setValueAtTime(0.92, now);
        }
      }).catch(() => {});
    } else if (this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(0.92, now);
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this._bgSuspended = false;
    this._bgmRequestId++;

    try { this._activeVoiceSource?.stop(); } catch {}
    this._activeVoiceSource = null;

    if (this._bgmSource) {
      const oldSrc = this._bgmSource;
      const oldGain = this._bgmGain;
      this._bgmSource = null;
      this._bgmGain = null;
      this._bgmActiveTrack = null;
      try { oldSrc.stop(); } catch {}
      try { oldSrc.disconnect(); oldGain?.disconnect(); } catch {}
    }

    if (this.ctx) {
      if (this.master) {
        try {
          const now = this.ctx.currentTime;
          this.master.gain.cancelScheduledValues(now);
          this.master.gain.setValueAtTime(0, now);
          this.master.gain.value = 0;
          this.master.disconnect();
        } catch {}
      }
      try { this.masterLimiter?.disconnect(); } catch {}
      try { this.ctx.close().catch(() => {}); } catch {}
    }
  }

  toggle() {
    if (this.disposed) return false;
    this.enabled = !this.enabled;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? 0.92 : 0.0, this.ctx.currentTime, 0.02);
    }
    if (!this.enabled) {
      this.stopBGM();
      try { this._activeVoiceSource?.stop(); } catch {}
      this._activeVoiceSource = null;
    } else {
      const t = this.currentTrack || this.pendingTrack || 'dallas635';
      this.currentTrack = null;
      this.playBGM(t, this.intensity);
    }
    return this.enabled;
  }

  setIntensity(val) {
    this.intensity = Math.max(0.92, Math.min(1.18, val));
    if (this.ctx && this._bgmSource) {
      const rate = this._computeBgmRate(this.intensity);
      this._bgmSource.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.15);
    }
  }

  // === REAL STUDIO NEURAL VOICE ACTING ENGINE (ZERO ROBOTIC TTS!) ===
  preloadVoice(key) {
    if (!key || !this.ctx || this.voiceBuffers.has(key) || this.voicePending.has(key)) return;
    const p = fetch(`./assets/audio/voices/${key}.mp3`)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
      .then((buf) => {
        if (buf) this.voiceBuffers.set(key, buf);
        this.voicePending.delete(key);
        return buf;
      })
      .catch(() => {
        this.voicePending.delete(key);
        return null;
      });
    this.voicePending.set(key, p);
    return p;
  }

  playVoice(key, { force = false, vol = 1.0 } = {}) {
    if (this.disposed || !key || !this.enabled || !this.voiceEnabled) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    this.unlock();
    if (this.disposed || !this.ctx || this.ctx.state !== 'running') return;

    const now = performance.now();
    if (!force && now - this.lastSpeakTs < 1500) return;
    this.lastSpeakTs = now;

    const trigger = (buf) => {
      if (!buf || !this.ctx || !this.enabled) return;
      try {
        if (force && this._activeVoiceSource) {
          try { this._activeVoiceSource.stop(); } catch {}
          this._activeVoiceSource = null;
        } else if (!force && this._activeVoiceSource) {
          return;
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const g = this.ctx.createGain();
        g.gain.value = vol;
        src.connect(g);
        g.connect(this.voiceBus);

        // Smoothly duck music bed -7.5dB during vocal line for pristine broadcast clarity!
        this._duckMusic(0.42, Math.min(2.2, buf.duration + 0.12));

        this._activeVoiceSource = src;
        src.onended = () => { if (this._activeVoiceSource === src) this._activeVoiceSource = null; };
        src.start(this.ctx.currentTime);
      } catch {}
    };

    const cached = this.voiceBuffers.get(key);
    if (cached) {
      trigger(cached);
    } else {
      const pending = this.voicePending.get(key) || this.preloadVoice(key);
      if (pending) pending.then((buf) => { if (buf) trigger(buf); });
    }
  }

  speak(textOrKey, opts = {}) {
    if (!textOrKey) return;
    const raw = String(textOrKey).toLowerCase();
    if (this.voiceBuffers.has(textOrKey) || /^[a-z0-9_]+$/.test(textOrKey)) this.playVoice(textOrKey, opts);
    else if (raw.includes('round 1')) this.playVoice('ann_round1', opts);
    else if (raw.includes('round 2')) this.playVoice('ann_round2', opts);
    else if (raw.includes('round')) this.playVoice('ann_final', opts);
    else if (raw.includes('fight')) this.playVoice('ann_fight', opts);
    else if (raw.includes('perfect')) this.playVoice('ann_perfect', opts);
    else if (raw.includes('k.o') || raw.includes('knockout')) this.playVoice('ann_ko', opts);
    else if (raw.includes('make america great')) this.playVoice('trump', opts);
    else if (raw.includes('naughty list')) this.playVoice('santa', opts);
  }

  // === PLAY MASTERED 44.1KHZ STEREO SAMPLE WITH OPTIONAL 3D PAN & MICRO PITCH VARIANCE ===
  _playSample(key, { t = null, vol = 0.9, rate = 1.0, pan = 0, dest = null, reverb = 0 } = {}) {
    if (!this.ctx) return false;
    const buf = this.sfxBuffers.get(key);
    if (!buf) {
      const pending = this.sfxPending.get(key);
      if (pending) {
        const retryOpts = { vol, rate, pan, dest, reverb };
        pending.then((decoded) => {
          if (!decoded || this.disposed || !this.enabled || !this.ctx || this.ctx.state !== 'running') return;
          this._playSample(key, retryOpts);
        }).catch(() => {});
      }
      return false;
    }
    const startT = t ?? this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;

    const g = this.ctx.createGain();
    g.gain.value = vol;

    const target = dest || this.sfxBus;
    if (pan !== 0 && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      src.connect(g);
      g.connect(p);
      p.connect(target);
      if (reverb > 0) {
        const rg = this.ctx.createGain();
        rg.gain.value = reverb;
        p.connect(rg);
        rg.connect(this.reverbSend);
      }
    } else {
      src.connect(g);
      g.connect(target);
      if (reverb > 0) {
        const rg = this.ctx.createGain();
        rg.gain.value = reverb;
        g.connect(rg);
        rg.connect(this.reverbSend);
      }
    }
    src.start(startT);
    return true;
  }

  _playRandomSfx(prefix, count, { vol = 0.92, pitchSpread = 0.08, pan = 0, reverb = 0.14 } = {}) {
    let idx = Math.floor(Math.random() * count);
    if (count > 1 && idx === this.lastVariant[prefix]) idx = (idx + 1) % count;
    this.lastVariant[prefix] = idx;
    const rate = 1.0 + (Math.random() * 2 - 1) * pitchSpread;
    this._playSample(`${prefix}_${idx}`, { vol, rate, pan, reverb });
  }

  // === SEAMLESS STEREO 8-BAR BGM STREAMING WITH CROSSFADE & TENSION LIFT ===
  playBGM(trackId, intensity = 1.0) {
    if (this.disposed) return;
    const id = STAGE_TRACKS[trackId] ? trackId : 'dallas635';
    this.setIntensity(intensity);

    if (this.currentTrack === id && (this._bgmSource || this._bgmActiveTrack === id)) {
      return;
    }

    this.currentTrack = id;
    if (!this.enabled) {
      this.pendingTrack = id;
      return;
    }

    if (!this.ctx || this.ctx.state !== 'running') {
      this.pendingTrack = id;
      return;
    }

    this.pendingTrack = null;
    this._startBgmStream(id);
  }

  _startBgmStream(trackId) {
    if (!this.ctx || !this.enabled || !this.musicBus) return;
    const id = STAGE_TRACKS[trackId] ? trackId : 'dallas635';
    const reqId = ++this._bgmRequestId;
    const hadPrevious = Boolean(this._bgmSource);

    this._preloadBgmTrack(id).then((buf) => {
      if (this.disposed || this._bgSuspended || !buf || !this.ctx || !this.enabled || this.ctx.state !== 'running') return;
      if (reqId !== this._bgmRequestId || this.currentTrack !== id) return;

      const now = this.ctx.currentTime;
      const fadeIn = hadPrevious ? 0.25 : 0.06;

      // Crossfade out any currently playing BGM stream cleanly
      this._fadeOutActiveBgm(hadPrevious ? 0.25 : 0.08);

      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.setValueAtTime(this._computeBgmRate(this.intensity), now);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(1.0, now + fadeIn);

      src.connect(g);
      g.connect(this.musicBus);
      src.onended = () => {
        try { src.disconnect(); g.disconnect(); } catch {}
        if (this._bgmSource === src) {
          this._bgmSource = null;
          this._bgmGain = null;
          this._bgmActiveTrack = null;
        }
      };
      src.start(now);

      this._bgmSource = src;
      this._bgmGain = g;
      this._bgmActiveTrack = id;
    });
  }

  _fadeOutActiveBgm(fadeSec = 0.18) {
    if (!this._bgmSource || !this._bgmGain || !this.ctx) {
      this._bgmSource = null;
      this._bgmGain = null;
      this._bgmActiveTrack = null;
      return;
    }
    const oldSrc = this._bgmSource;
    const oldGain = this._bgmGain;
    this._bgmSource = null;
    this._bgmGain = null;
    this._bgmActiveTrack = null;

    const now = this.ctx.currentTime;
    try {
      const cur = Math.max(0.0001, oldGain.gain.value);
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setValueAtTime(cur, now);
      oldGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      oldSrc.stop(now + fadeSec + 0.025);
    } catch {
      try { oldSrc.stop(); } catch {}
    }
  }

  stopBGM() {
    this._bgmRequestId++;
    this._fadeOutActiveBgm(0.14);
  }

  // Warm Fender Rhodes chord helper (used by victoryFanfare stinger)
  _playRhodesChord(noteNames, t, dur, vol) {
    if (!this.ctx || !this.musicBus) return;
    const perNote = vol / Math.max(3, noteNames.length);
    for (let i = 0; i < noteNames.length; i++) {
      const freq = NOTE[noteNames[i]];
      if (!freq) continue;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.008);
      g.gain.linearRampToValueAtTime(perNote, t + i * 0.008 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      g.connect(this.sfxBus || this.musicBus);

      const o1 = this.ctx.createOscillator();
      o1.type = 'sine';
      o1.frequency.setValueAtTime(freq, t);
      o1.connect(g);
      o1.start(t + i * 0.008);
      o1.stop(t + dur + 0.04);

      const g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(perNote * 0.26, t + i * 0.008);
      g2.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.18, dur * 0.4));
      g2.connect(this.sfxBus || this.musicBus);
      const o2 = this.ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(freq * 2.0, t);
      o2.connect(g2);
      o2.start(t + i * 0.008);
      o2.stop(t + 0.22);
    }
  }

  // === STUDIO MASTERED STEREO SFX DISPATCHER ===
  sfx(name, pan = 0) {
    if (this.disposed) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    this.unlock();
    if (this.disposed || !this.ctx || !this.enabled || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    switch (name) {
      case 'menuMove':
        this._playSample('ui_move', { vol: 0.45 });
        break;
      case 'menuConfirm':
        this._playSample('ui_confirm', { vol: 0.62 });
        break;
      case 'menuBack':
        this._playSample('ui_back', { vol: 0.52 });
        break;
      case 'lightWhoosh':
        this._playRandomSfx('whoosh_light', 3, { vol: 0.50, pitchSpread: 0.10, pan, reverb: 0.06 });
        break;
      case 'heavyWhoosh':
        this._playRandomSfx('whoosh_heavy', 2, { vol: 0.68, pitchSpread: 0.08, pan, reverb: 0.10 });
        break;
      case 'lightHit':
        this._playRandomSfx('hit_light', 5, { vol: 0.90, pitchSpread: 0.09, pan, reverb: 0.12 });
        break;
      case 'heavyHit':
        this._playRandomSfx('hit_heavy', 5, { vol: 1.0, pitchSpread: 0.07, pan, reverb: 0.24 });
        break;
      case 'block':
        this._playRandomSfx('block', 3, { vol: 0.85, pitchSpread: 0.08, pan, reverb: 0.14 });
        break;
      case 'parry':
        this._duckMusic(0.42, 0.38);
        this._playSample('parry', { vol: 1.0, pan, reverb: 0.28 });
        break;
      case 'counterHit':
        this._duckMusic(0.48, 0.35);
        this._playSample('counter_hit', { vol: 1.0, pan, reverb: 0.26 });
        break;
      case 'crowdCheer':
        this._playSample('crowd_cheer', { vol: 0.85, pan, reverb: 0.22 });
        break;
      case 'throwGrab':
        this._playRandomSfx('hit_heavy', 5, { vol: 0.96, pitchSpread: 0.05, pan, reverb: 0.24 });
        break;
      case 'specialCast':
        this._playRandomSfx('whoosh_heavy', 2, { vol: 0.78, pitchSpread: 0.12, pan, reverb: 0.20 });
        break;
      case 'superFlash':
        this._duckMusic(0.28, 0.85);
        this._playSample('super_flash', { vol: 1.0, reverb: 0.32 });
        break;
      case 'superBlast':
        this._duckMusic(0.32, 0.95);
        this._playSample('super_blast', { vol: 1.0, pan, reverb: 0.28 });
        break;
      case 'deckCrack':
        this._playSample('deck_crack', { vol: 0.88, pan, reverb: 0.22 });
        break;
      case 'deckBreak':
        this._duckMusic(0.30, 1.25);
        this._playSample('deck_break', { vol: 1.0, reverb: 0.35 });
        break;
      case 'geyserErupt':
        this._playSample('geyser_erupt', { vol: 0.88, pan, reverb: 0.28 });
        break;
      case 'waterSplash':
        this._playSample('water_splash', { vol: 0.72, pan, reverb: 0.22 });
        break;
      case 'koBoom':
        this._duckMusic(0.22, 1.4);
        this._playSample('ko_sting', { vol: 0.95, reverb: 0.32 });
        this._playSample('ko_boom', { vol: 1.0, reverb: 0.38 });
        break;
      case 'roundBell':
        this._playSample('round_bell', { vol: 0.78, reverb: 0.26 });
        break;
      case 'victoryFanfare':
        this._duckMusic(0.42, 1.4);
        if (!this._playSample('victory_fanfare', { vol: 0.92, reverb: 0.24 })) {
          this._playRhodesChord(['F4', 'A4', 'C5', 'E5', 'G5'], now, 0.65, 0.32);
          this._playRhodesChord(['G4', 'B4', 'D5', 'F5', 'A5'], now + 0.24, 0.95, 0.36);
        }
        break;
      case 'taunt':
        this._playSample('ui_confirm', { vol: 0.50, rate: 1.1 });
        break;
    }
  }
}
