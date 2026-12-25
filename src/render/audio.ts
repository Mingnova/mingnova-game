/**
 * Retro 8-bit / 16-bit Web Audio Synthesizer for 《微光魔塔》(Tower of Ember).
 * Zero external audio files — all SFX are synthesized procedurally using
 * filtered oscillators and noise buffers for warm, non-harsh dungeon audio.
 */

import type { GameEvent, HeroRank, SfxType } from '../core/types';

const MUTE_STORAGE_KEY = 'tower_of_ember_audio_muted';

type OscType = OscillatorType;

interface ToneOptions {
  type: OscType;
  freqStart: number;
  freqEnd?: number;
  startOffset?: number;
  duration: number;
  gain: number;
  filterFreq?: number;
  detune?: number;
}

interface NoiseOptions {
  startOffset?: number;
  duration: number;
  gain: number;
  filterType?: BiquadFilterType;
  filterFreqStart: number;
  filterFreqEnd?: number;
  q?: number;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = false;
  private volume: number = 0.34;
  private stepParity: number = 0;
  private unlockBound: boolean = false;

  constructor() {
    this.muted = this.loadMutedState();
    this.bindAutoUnlock();
  }

  private loadMutedState(): boolean {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(MUTE_STORAGE_KEY) === '1';
      }
    } catch {
      // Ignore storage access errors in restricted contexts
    }
    return false;
  }

  private saveMutedState(muted: boolean): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
      }
    } catch {
      // Ignore storage access errors
    }
  }

  private bindAutoUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const handler = () => {
      this.unlock();
      if (this.ctx && this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', handler);
        window.removeEventListener('keydown', handler);
        window.removeEventListener('touchstart', handler);
      }
    };
    window.addEventListener('pointerdown', handler, { passive: true });
    window.addEventListener('keydown', handler, { passive: true });
    window.addEventListener('touchstart', handler, { passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // Deterministic LFSR-like retro white noise for crisp chiptune percussion
    let seed = 0x517cc1b7;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    return buffer;
  }

  /** Unlock / resume Web Audio context on user gesture. */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {
        // Auto-resume may still require a direct gesture; ignore cleanly
      });
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.saveMutedState(muted);
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(muted ? 0 : this.volume, now);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  private ready(): AudioContext | null {
    if (this.muted) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  private tone(ctx: AudioContext, opts: ToneOptions): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime + (opts.startOffset ?? 0);
    const end = now + opts.duration;

    const osc = ctx.createOscillator();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(Math.max(20, opts.freqStart), now);
    if (opts.freqEnd !== undefined && opts.freqEnd !== opts.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), end);
    }
    if (opts.detune) {
      osc.detune.setValueAtTime(opts.detune, now);
    }

    const env = ctx.createGain();
    const attack = Math.min(0.012, opts.duration * 0.25);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(Math.max(0.001, opts.gain), now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    if (opts.filterFreq) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, now);
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(end + 0.015);
  }

  private noise(ctx: AudioContext, opts: NoiseOptions): void {
    if (!this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime + (opts.startOffset ?? 0);
    const end = now + opts.duration;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType ?? 'bandpass';
    filter.frequency.setValueAtTime(Math.max(40, opts.filterFreqStart), now);
    if (opts.filterFreqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.filterFreqEnd),
        end
      );
    }
    if (opts.q !== undefined) {
      filter.Q.setValueAtTime(opts.q, now);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(Math.max(0.001, opts.gain), now);
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    src.start(now);
    src.stop(end + 0.015);
  }

  /** Soft stone dungeon footstep with alternating subtle pitch */
  public playStep(): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.stepParity = 1 - this.stepParity;
    const baseFreq = this.stepParity === 0 ? 118 : 132;
    this.tone(ctx, {
      type: 'triangle',
      freqStart: baseFreq,
      freqEnd: 62,
      duration: 0.045,
      gain: 0.22,
      filterFreq: 480,
    });
    this.noise(ctx, {
      duration: 0.032,
      gain: 0.08,
      filterType: 'bandpass',
      filterFreqStart: this.stepParity === 0 ? 780 : 920,
      filterFreqEnd: 320,
      q: 1.8,
    });
  }

  /** Crisp sword slash & impact scaled with HeroRank (0..5) */
  public playHit(heroRank: HeroRank | number = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const rank = Math.max(0, Math.min(5, Math.floor(heroRank)));

    // Quick blade whoosh (broader & richer at higher ranks)
    this.noise(ctx, {
      duration: 0.072 + rank * 0.008,
      gain: 0.26 + rank * 0.018,
      filterType: 'bandpass',
      filterFreqStart: 2200 + rank * 160,
      filterFreqEnd: 620 - rank * 35,
      q: 1.35,
    });
    // Punchy impact thud
    this.tone(ctx, {
      type: rank >= 4 ? 'sawtooth' : 'square',
      freqStart: 320 - rank * 16,
      freqEnd: 92 - rank * 6,
      duration: 0.088 + rank * 0.012,
      gain: 0.24 + rank * 0.018,
      filterFreq: 1350 + rank * 140,
    });
    // Crisp steel / energy glint tail
    this.tone(ctx, {
      type: 'triangle',
      freqStart: 620 + rank * 65,
      freqEnd: 410 + rank * 55,
      startOffset: 0.018,
      duration: 0.07 + rank * 0.012,
      gain: 0.15 + rank * 0.012,
    });
    // Rank 3+: secondary heavy sword resonance / holy-ember ring
    if (rank >= 3) {
      this.tone(ctx, {
        type: 'sine',
        freqStart: rank === 5 ? 880 : rank === 4 ? 1046.5 : 783.99,
        freqEnd: rank === 5 ? 587.33 : rank === 4 ? 1318.51 : 587.33,
        startOffset: 0.028,
        duration: 0.11 + (rank - 3) * 0.025,
        gain: 0.14 + (rank - 3) * 0.025,
      });
    }
    // Rank 5 Ember Sovereign sub-impact boom
    if (rank >= 5) {
      this.tone(ctx, {
        type: 'triangle',
        freqStart: 130,
        freqEnd: 48,
        startOffset: 0.01,
        duration: 0.14,
        gain: 0.24,
      });
    }
  }

  /** Heavy boss combat strike with deep sub-impact and steel ring */
  public playBossHit(): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.noise(ctx, {
      duration: 0.14,
      gain: 0.36,
      filterType: 'lowpass',
      filterFreqStart: 1800,
      filterFreqEnd: 260,
    });
    this.tone(ctx, {
      type: 'sawtooth',
      freqStart: 220,
      freqEnd: 52,
      duration: 0.17,
      gain: 0.34,
      filterFreq: 900,
    });
    this.tone(ctx, {
      type: 'square',
      freqStart: 440,
      freqEnd: 110,
      startOffset: 0.025,
      duration: 0.13,
      gain: 0.22,
      filterFreq: 1600,
    });
    this.tone(ctx, {
      type: 'triangle',
      freqStart: 880,
      freqEnd: 520,
      startOffset: 0.04,
      duration: 0.11,
      gain: 0.15,
    });
  }

  /** Blocked / fatal warning / unbreakable defense dull double-thud */
  public playBlocked(): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.tone(ctx, {
      type: 'square',
      freqStart: 165,
      freqEnd: 140,
      duration: 0.07,
      gain: 0.22,
      filterFreq: 620,
    });
    this.tone(ctx, {
      type: 'square',
      freqStart: 125,
      freqEnd: 92,
      startOffset: 0.08,
      duration: 0.11,
      gain: 0.24,
      filterFreq: 520,
    });
  }

  /** Gem / equipment / general item pickup chime */
  public playPickup(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99]; // C5 E5 G5
    notes.forEach((freq, idx) => {
      this.tone(ctx, {
        type: 'triangle',
        freqStart: freq,
        startOffset: idx * 0.048,
        duration: 0.11,
        gain: 0.26,
      });
      this.tone(ctx, {
        type: 'square',
        freqStart: freq * 2,
        startOffset: idx * 0.048,
        duration: 0.06,
        gain: 0.07,
        filterFreq: 2600,
      });
    });
  }

  /** Bright metallic key pickup jingle */
  public playKey(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const notes = [880, 1174.66, 1318.51]; // A5 D6 E6
    notes.forEach((freq, idx) => {
      this.tone(ctx, {
        type: 'sine',
        freqStart: freq,
        startOffset: idx * 0.042,
        duration: 0.13,
        gain: 0.24,
      });
      this.tone(ctx, {
        type: 'triangle',
        freqStart: freq * 1.5,
        startOffset: idx * 0.042,
        duration: 0.065,
        gain: 0.1,
      });
    });
  }

  /** Unlocking a door: mechanical latch + creak + open confirmation */
  public playDoor(): void {
    const ctx = this.ready();
    if (!ctx) return;
    // Key turn click
    this.tone(ctx, {
      type: 'square',
      freqStart: 720,
      freqEnd: 460,
      duration: 0.035,
      gain: 0.18,
      filterFreq: 1800,
    });
    // Heavy stone/iron slide
    this.noise(ctx, {
      startOffset: 0.03,
      duration: 0.14,
      gain: 0.22,
      filterType: 'bandpass',
      filterFreqStart: 540,
      filterFreqEnd: 240,
      q: 1.5,
    });
    this.tone(ctx, {
      type: 'triangle',
      freqStart: 220,
      freqEnd: 330,
      startOffset: 0.05,
      duration: 0.12,
      gain: 0.2,
    });
  }

  /** Climbing or descending dungeon stairs */
  public playStairs(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const steps = [329.63, 392.0, 493.88, 659.25]; // E4 G4 B4 E5
    steps.forEach((freq, i) => {
      this.tone(ctx, {
        type: 'triangle',
        freqStart: freq,
        startOffset: i * 0.055,
        duration: 0.095,
        gain: 0.24,
      });
      this.noise(ctx, {
        startOffset: i * 0.055,
        duration: 0.03,
        gain: 0.07,
        filterType: 'bandpass',
        filterFreqStart: 900,
        q: 2,
      });
    });
  }

  /** Secret wall discovered / hidden treasure reveal fanfare */
  public playSecret(): void {
    const ctx = this.ready();
    if (!ctx) return;
    // Classic mysterious rising discovery cadence
    const melody = [
      { f: 392.0, t: 0.0, d: 0.09 }, // G4
      { f: 369.99, t: 0.085, d: 0.09 }, // F#4
      { f: 311.13, t: 0.17, d: 0.09 }, // D#4
      { f: 220.0, t: 0.255, d: 0.09 }, // A3
      { f: 207.65, t: 0.34, d: 0.09 }, // G#3
      { f: 329.63, t: 0.425, d: 0.1 }, // E4
      { f: 415.3, t: 0.515, d: 0.11 }, // G#4
      { f: 523.25, t: 0.61, d: 0.28 }, // C5
    ];
    for (const note of melody) {
      this.tone(ctx, {
        type: 'square',
        freqStart: note.f,
        startOffset: note.t,
        duration: note.d,
        gain: 0.16,
        filterFreq: 1900,
      });
      this.tone(ctx, {
        type: 'triangle',
        freqStart: note.f * 2,
        startOffset: note.t,
        duration: note.d * 0.9,
        gain: 0.1,
      });
    }
  }

  /** Pickaxe shattering a sealed rune wall */
  public playWallBreak(): void {
    const ctx = this.ready();
    if (!ctx) return;
    // Pickaxe steel clang
    this.tone(ctx, {
      type: 'square',
      freqStart: 980,
      freqEnd: 520,
      duration: 0.055,
      gain: 0.2,
      filterFreq: 2400,
    });
    // Crumbling rock bursts
    this.noise(ctx, {
      startOffset: 0.03,
      duration: 0.22,
      gain: 0.34,
      filterType: 'lowpass',
      filterFreqStart: 1400,
      filterFreqEnd: 180,
    });
    this.tone(ctx, {
      type: 'triangle',
      freqStart: 150,
      freqEnd: 46,
      startOffset: 0.04,
      duration: 0.2,
      gain: 0.3,
    });
  }

  /** Altar or Elder stat upgrade purchase */
  public playShop(): void {
    const ctx = this.ready();
    if (!ctx) return;
    // Coin clink
    this.tone(ctx, {
      type: 'sine',
      freqStart: 1318.51,
      startOffset: 0,
      duration: 0.07,
      gain: 0.2,
    });
    // Empowering chord sweep
    const notes = [440, 554.37, 659.25, 880]; // A4 C#5 E5 A5
    notes.forEach((f, i) => {
      this.tone(ctx, {
        type: 'triangle',
        freqStart: f,
        startOffset: 0.045 + i * 0.045,
        duration: 0.15,
        gain: 0.22,
      });
    });
  }

  /** Potion / Holy Water restorative shimmer */
  public playHeal(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5]; // C5 E5 G5 B5 C6
    notes.forEach((f, i) => {
      this.tone(ctx, {
        type: 'sine',
        freqStart: f,
        startOffset: i * 0.05,
        duration: 0.18,
        gain: 0.22,
      });
      this.tone(ctx, {
        type: 'triangle',
        freqStart: f * 0.5,
        startOffset: i * 0.05,
        duration: 0.16,
        gain: 0.12,
      });
    });
  }

  /** Boss defeated or game cleared fanfare */
  public playVictory(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const melody = [
      { f: 523.25, t: 0.0, d: 0.12 }, // C5
      { f: 523.25, t: 0.13, d: 0.12 }, // C5
      { f: 523.25, t: 0.26, d: 0.12 }, // C5
      { f: 659.25, t: 0.39, d: 0.22 }, // E5
      { f: 587.33, t: 0.62, d: 0.15 }, // D5
      { f: 659.25, t: 0.78, d: 0.15 }, // E5
      { f: 783.99, t: 0.94, d: 0.45 }, // G5
      { f: 1046.5, t: 0.94, d: 0.45 }, // C6 harmony
    ];
    for (const n of melody) {
      this.tone(ctx, {
        type: 'square',
        freqStart: n.f,
        startOffset: n.t,
        duration: n.d,
        gain: 0.16,
        filterFreq: 2100,
      });
      this.tone(ctx, {
        type: 'triangle',
        freqStart: n.f * 0.5,
        startOffset: n.t,
        duration: n.d,
        gain: 0.15,
      });
    }
  }

  /** Subtle crisp UI selection blip */
  public playSelect(): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.tone(ctx, {
      type: 'triangle',
      freqStart: 620,
      freqEnd: 880,
      duration: 0.045,
      gain: 0.18,
    });
  }

  /** Subtle rewind sound for single-step Undo */
  public playUndo(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const notes = [659.25, 493.88, 392.0];
    notes.forEach((f, i) => {
      this.tone(ctx, {
        type: 'triangle',
        freqStart: f,
        startOffset: i * 0.035,
        duration: 0.075,
        gain: 0.18,
      });
    });
  }

  /** Ethereal warp shimmer for Floor Teleporter */
  public playTeleport(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const notes = [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      this.tone(ctx, {
        type: 'sine',
        freqStart: f,
        startOffset: i * 0.038,
        duration: 0.14,
        gain: 0.18,
      });
    });
  }

  /** Epic rising fantasy brass/chime arpeggio + shimmering chord for Hero Rank Ascension */
  public playRankUp(): void {
    const ctx = this.ready();
    if (!ctx) return;
    // Warm rising heroic brass arpeggio: C4 -> E4 -> G4 -> B4 -> C5 -> E5 -> G5
    const arpeggio = [
      { f: 261.63, t: 0.0, d: 0.14 },
      { f: 329.63, t: 0.065, d: 0.14 },
      { f: 392.0, t: 0.13, d: 0.15 },
      { f: 493.88, t: 0.195, d: 0.16 },
      { f: 523.25, t: 0.26, d: 0.24 },
      { f: 659.25, t: 0.33, d: 0.28 },
      { f: 783.99, t: 0.4, d: 0.48 },
    ];
    for (const n of arpeggio) {
      this.tone(ctx, {
        type: 'sawtooth',
        freqStart: n.f,
        startOffset: n.t,
        duration: n.d,
        gain: 0.12,
        filterFreq: 1900,
      });
      this.tone(ctx, {
        type: 'triangle',
        freqStart: n.f * 2,
        startOffset: n.t,
        duration: n.d * 0.9,
        gain: 0.14,
      });
    }
    // Radiant high crystalline chord bloom at peak
    const chord = [1046.5, 1318.51, 1567.98, 2093.0];
    chord.forEach((f, idx) => {
      this.tone(ctx, {
        type: 'sine',
        freqStart: f,
        startOffset: 0.38 + idx * 0.025,
        duration: 0.56,
        gain: 0.11,
      });
    });
    // Subtle airy energy whoosh
    this.noise(ctx, {
      startOffset: 0.04,
      duration: 0.34,
      gain: 0.1,
      filterType: 'bandpass',
      filterFreqStart: 600,
      filterFreqEnd: 3200,
      q: 1.2,
    });
  }

  /** Bright 3-note heroic chime for Level Up */
  public playLevelUp(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const notes = [587.33, 739.99, 880.0, 1174.66]; // D5 F#5 A5 D6
    notes.forEach((f, i) => {
      this.tone(ctx, {
        type: 'triangle',
        freqStart: f,
        startOffset: i * 0.055,
        duration: i === notes.length - 1 ? 0.24 : 0.12,
        gain: 0.2,
      });
      this.tone(ctx, {
        type: 'sine',
        freqStart: f * 2,
        startOffset: i * 0.055,
        duration: 0.1,
        gain: 0.08,
      });
    });
  }

  /** Sacred Silver Cross 2x strike: holy bell shimmer layered over steel slash */
  public playCrossStrike(heroRank: HeroRank | number = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.playHit(heroRank);
    // Crystalline silver holy bell resonance
    const bells = [1046.5, 1567.98, 2093.0];
    bells.forEach((f, i) => {
      this.tone(ctx, {
        type: 'sine',
        freqStart: f,
        startOffset: 0.015 + i * 0.022,
        duration: 0.24,
        gain: 0.13 - i * 0.02,
      });
    });
    this.tone(ctx, {
      type: 'triangle',
      freqStart: 1318.51,
      freqEnd: 1760.0,
      startOffset: 0.02,
      duration: 0.16,
      gain: 0.1,
    });
  }

  /** Dispatch a canonical SfxType emitted by GameEngine */
  public playSfx(sfx: SfxType, heroRank?: HeroRank | number): void {
    switch (sfx) {
      case 'step':
        this.playStep();
        break;
      case 'bump':
      case 'blocked':
        this.playBlocked();
        break;
      case 'attack':
        this.playHit(heroRank);
        break;
      case 'cross_strike':
        this.playCrossStrike(heroRank);
        break;
      case 'rank_up':
        this.playRankUp();
        break;
      case 'level_up':
        this.playLevelUp();
        break;
      case 'boss_defeat':
        this.playBossHit();
        this.playVictory();
        break;
      case 'victory':
      case 'ending':
        this.playVictory();
        break;
      case 'pickup_key':
        this.playKey();
        break;
      case 'pickup_item':
      case 'pickup_gem':
      case 'pickup_equip':
        this.playPickup();
        break;
      case 'potion':
      case 'holy_water':
        this.playHeal();
        break;
      case 'door_open':
      case 'door_unlock':
        this.playDoor();
        break;
      case 'stairs':
        this.playStairs();
        break;
      case 'secret_wall':
        this.playSecret();
        break;
      case 'pickaxe':
        this.playWallBreak();
        break;
      case 'shop_buy':
        this.playShop();
        break;
      case 'teleport':
        this.playTeleport();
        break;
      case 'undo':
        this.playUndo();
        break;
      case 'dialogue':
        this.playSelect();
        break;
    }
  }

  /**
   * Convenience batch handler for `GameEvent[]` returned by `GameEngine`.
   * Plays explicit `visual_fx.sfx` if present (with HeroRank scaling), otherwise infers SFX from domain events.
   */
  public handleEvents(events: readonly GameEvent[]): void {
    const hasRankUp = events.some(
      (ev) =>
        ev.type === 'rank_up' ||
        (ev.type === 'visual_fx' && ev.fx.sfx === 'rank_up')
    );

    let playedExplicit = false;
    for (const ev of events) {
      if (ev.type === 'visual_fx' && ev.fx.sfx) {
        // Avoid clashing level_up chime right over the epic rank_up fanfare
        if (hasRankUp && ev.fx.sfx === 'level_up') continue;
        this.playSfx(ev.fx.sfx, ev.fx.heroRank);
        playedExplicit = true;
      }
    }
    if (playedExplicit) return;

    for (const ev of events) {
      switch (ev.type) {
        case 'rank_up':
          this.playRankUp();
          return;
        case 'level_up':
          if (!hasRankUp) this.playLevelUp();
          return;
        case 'combat_win':
          if (ev.isBoss) {
            this.playBossHit();
            this.playVictory();
          } else if (ev.hasCrossBonus) {
            this.playCrossStrike(ev.heroRank);
          } else {
            this.playHit(ev.heroRank);
          }
          return;
        case 'combat_blocked':
        case 'door_locked':
        case 'bump_blocked':
          this.playBlocked();
          return;
        case 'secret_revealed':
          this.playSecret();
          return;
        case 'wall_broken':
          this.playWallBreak();
          return;
        case 'door_open':
          this.playDoor();
          return;
        case 'pickup':
          if (ev.itemId.startsWith('key_')) {
            this.playKey();
          } else if (ev.itemId.startsWith('potion_') || ev.itemId === 'holy_water') {
            this.playHeal();
          } else {
            this.playPickup();
          }
          return;
        case 'floor_change':
          if (ev.reason === 'teleport') {
            this.playTeleport();
          } else {
            this.playStairs();
          }
          return;
        case 'shop_buy':
          this.playShop();
          return;
        case 'item_used':
          if (ev.itemId === 'holy_water') this.playHeal();
          else this.playWallBreak();
          return;
        case 'undo':
          this.playUndo();
          return;
        case 'ending_reached':
          this.playVictory();
          return;
        case 'dialogue_open':
        case 'shop_open':
          this.playSelect();
          return;
        case 'move':
          this.playStep();
          return;
        default:
          break;
      }
    }
  }
}

export const soundEngine = new SoundEngine();
