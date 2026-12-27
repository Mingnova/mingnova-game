/**
 * Retro 8-bit / 16-bit Web Audio Synthesizer & 5-Track Chiptune BGM Sequencer
 * for 《微光魔塔》(Tower of Ember).
 *
 * Zero external audio files — all SFX and 5 looping BGM tracks are synthesized
 * procedurally using low-pass filtered oscillators and LFSR noise buffers for warm,
 * non-piercing dungeon audio. 100% headless/Node/Vitest-safe.
 */

import type { BgmTrack, GameEvent, HeroRank, SfxType } from '../core/types';

export type { BgmTrack };

const MUTE_STORAGE_KEY = 'tower_of_ember_audio_muted';
const BGM_MUTE_STORAGE_KEY = 'tower_of_ember_bgm_muted';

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

// ============================================================================
// 5-TRACK RETRO CHIPTUNE BGM COMPOSITIONS (PURE WEB AUDIO, ZERO ASSETS)
// Encoding: positive MIDI note = trigger note; -1 = sustain previous note; 0 = rest.
// Grid: 8 steps per 4/4 bar (eighth notes), 16 bars = 128 steps per full A+B loop.
// ============================================================================

const _ = 0; // rest
const S = -1; // sustain / tie

// MIDI note constants
const E2 = 40, F2 = 41, Fs2 = 42, G2 = 43, Ab2 = 44, Gs2 = 44, A2 = 45, Bb2 = 46, B2 = 47;
const C3 = 48, Cs3 = 49, D3 = 50, Eb3 = 51, E3 = 52, F3 = 53, Fs3 = 54, G3 = 55, Ab3 = 56, Gs3 = 56, A3 = 57, Bb3 = 58, B3 = 59;
const C4 = 60, Cs4 = 61, D4 = 62, Ds4 = 63, Eb4 = 63, E4 = 64, F4 = 65, Fs4 = 66, G4 = 67, Ab4 = 68, Gs4 = 68, A4 = 69, Bb4 = 70, B4 = 71;
const C5 = 72, Cs5 = 73, D5 = 74, Ds5 = 75, Eb5 = 75, E5 = 76, F5 = 77, Fs5 = 78, G5 = 79, Ab5 = 80, Gs5 = 80, A5 = 81, Bb5 = 82, B5 = 83;
const C6 = 84;

type DrumHit = '.' | 'k' | 's' | 'h';

interface BgmTrackSpec {
  bpm: number;
  leadWave: OscType;
  leadFilterHz: number;
  leadGain: number;
  bassGain: number;
  arpGain: number;
  drumGain: number;
  lead: readonly number[];
  bass: readonly number[];
  arp: readonly number[];
  drums: readonly DrumHit[];
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Helper: expand 16 bars of chord triads into an 8th-note background arpeggio pattern (128 steps). */
function buildArpTrack(
  chords: readonly (readonly [number, number, number])[],
  pattern: readonly (0 | 1 | 2 | -1)[]
): number[] {
  const out: number[] = [];
  for (const ch of chords) {
    for (const idx of pattern) {
      if (idx === -1) {
        out.push(_);
      } else {
        out.push(ch[idx]);
      }
    }
  }
  return out;
}

/** Helper: expand 16 bars of bass roots/fifths into 128 eighth-note steps. */
function buildBassTrack(
  bars: readonly (readonly [number, number])[],
  style: 'pulse' | 'gothic' | 'march' | 'driving' | 'warm'
): number[] {
  const out: number[] = [];
  for (const [r, f] of bars) {
    if (style === 'pulse') {
      out.push(r, S, _, f, r, _, f, _);
    } else if (style === 'gothic') {
      out.push(r, _, r + 12, f, r, _, f, r + 12);
    } else if (style === 'march') {
      out.push(r, S, r, f, r, S, f, r + 12);
    } else if (style === 'driving') {
      out.push(r, r + 12, r, r + 12, f, r + 12, r, f);
    } else {
      out.push(r, S, _, f, r + 12, S, f, _);
    }
  }
  return out;
}

function repeatPattern<T>(pat: readonly T[], times: number): T[] {
  const out: T[] = [];
  for (let i = 0; i < times; i++) {
    for (const item of pat) out.push(item);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Track 1: 'act1' (1F-7F 地牢石窟) — D minor mysterious classic dungeon (~104 BPM)
// ---------------------------------------------------------------------------
const ACT1_CHORDS: readonly (readonly [number, number, number])[] = [
  [D4, F4, A4],  [C4, E4, G4],  [Bb3, D4, F4], [A3, Cs4, E4],
  [D4, F4, A4],  [F4, A4, C5],  [G3, Bb3, D4], [A3, Cs4, E4],
  [Bb3, D4, F4], [C4, E4, G4],  [D4, F4, A4],  [A3, C4, E4],
  [G3, Bb3, D4], [D4, F4, A4],  [Bb3, D4, F4], [A3, Cs4, E4],
];

const ACT1_BASS_BARS: readonly (readonly [number, number])[] = [
  [D3, A2],  [C3, G2],  [Bb2, F2], [A2, E2],
  [D3, A2],  [F3, C3],  [G2, D3],  [A2, E3],
  [Bb2, F2], [C3, G2],  [D3, A2],  [A2, E2],
  [G2, D3],  [D3, A2],  [Bb2, F2], [A2, E2],
];

const ACT1_LEAD: readonly number[] = [
  // A section (Bars 1-8): ancient torchlit grotto melody
  D5, S, A4, F4, G4, A4, F4, S,
  E5, S, C5, G4, A4, G4, E4, S,
  F4, S, Bb4, D5, C5, Bb4, A4, G4,
  A4, S, S, S, G4, F4, E4, _,
  D5, S, A4, F4, G4, A4, C5, S,
  F5, S, C5, A4, Bb4, A4, F4, S,
  G4, S, Bb4, D5, C5, Bb4, A4, G4,
  A4, S, E5, S, Cs5, S, S, _,
  // B section (Bars 9-16): quiet heroic resolve & mystery return
  D5, S, F5, S, D5, C5, Bb4, S,
  E5, S, G5, S, E5, D5, C5, S,
  F5, S, E5, D5, A4, S, D5, F5,
  E5, S, C5, A4, C5, S, S, _,
  Bb4, S, D5, G5, F5, E5, D5, C5,
  D5, S, A4, F4, A4, S, S, _,
  Bb4, S, C5, D5, C5, Bb4, A4, G4,
  A4, S, Cs5, E5, A4, S, S, _,
];

// ---------------------------------------------------------------------------
// Track 2: 'act2' (11F-20F 翡翠古墓) — E Phrygian eerie verdant crypt (~112 BPM)
// Signature flat-2 (F -> E) Phrygian mystery & haunted emerald tomb atmosphere!
// ---------------------------------------------------------------------------
const ACT2_CHORDS: readonly (readonly [number, number, number])[] = [
  [E4, G4, B4],  [F4, A4, C5],  [G4, B4, D5],  [F4, A4, C5],
  [E4, G4, B4],  [D4, F4, A4],  [F4, A4, C5],  [E4, G4, B4],
  [A3, C4, E4],  [F4, A4, C5],  [E4, G4, B4],  [D4, F4, B4],
  [C4, E4, G4],  [D4, F4, A4],  [F4, A4, C5],  [E4, G4, B4],
];

const ACT2_BASS_BARS: readonly (readonly [number, number])[] = [
  [E2, B2],  [F2, C3],  [G2, D3],  [F2, C3],
  [E2, B2],  [D3, A2],  [F2, C3],  [E2, B2],
  [A2, E3],  [F2, C3],  [E2, B2],  [B2, F2],
  [C3, G2],  [D3, A2],  [F2, C3],  [E2, B2],
];

const ACT2_LEAD: readonly number[] = [
  // A section (Bars 1-8): E Phrygian emerald tomb theme
  E5, _, F5, E5, B4, S, G4, A4,
  F5, S, C5, A4, C5, B4, A4, _,
  G5, _, F5, E5, D5, S, B4, G4,
  F5, S, E5, D5, C5, S, _, _,
  E5, _, B4, G4, A4, B4, C5, B4,
  D5, S, A4, F4, A4, G4, F4, _,
  F5, _, E5, D5, C5, B4, A4, F4,
  E5, S, B4, S, E4, S, _, _,
  // B section (Bars 9-16): echoing crypt chimes & Phrygian resolution
  A4, S, C5, E5, G5, F5, E5, _,
  F5, S, A5, G5, F5, E5, C5, _,
  E5, _, G5, B5, G5, F5, E5, B4,
  D5, S, F5, E5, D5, B4, _, _,
  C5, S, E5, G5, F5, E5, D5, C5,
  D5, S, F5, A5, G5, F5, E5, D5,
  F5, S, E5, C5, F5, E5, D5, C5,
  E5, S, F5, E5, B4, S, _, _,
];

// ---------------------------------------------------------------------------
// Track 3: 'act3' (21F-30F 寒霜冰宫) — F# minor crystalline frost citadel (~114 BPM)
// ---------------------------------------------------------------------------
const ACT3_CHORDS: readonly (readonly [number, number, number])[] = [
  [Fs4, A4, Cs5], [E4, Gs4, B4],  [D4, Fs4, A4],  [Cs4, F4, Gs4],
  [Fs4, A4, Cs5], [B3, D4, Fs4],  [D4, Fs4, A4],  [Cs4, F4, Gs4],
  [D4, Fs4, A4],  [E4, Gs4, B4],  [Fs4, A4, Cs5], [Cs4, E4, Gs4],
  [B3, D4, Fs4],  [Fs4, A4, Cs5], [Gs3, B3, D4],  [Cs4, F4, Gs4],
];

const ACT3_BASS_BARS: readonly (readonly [number, number])[] = [
  [Fs2, Cs3], [E2, B2],   [D3, A2],   [Cs3, Gs2],
  [Fs2, Cs3], [B2, Fs2],  [D3, A2],   [Cs3, Gs2],
  [D3, A2],   [E3, B2],   [Fs2, Cs3], [Cs3, Gs2],
  [B2, Fs2],  [Fs2, Cs3], [Gs2, D3],  [Cs3, Gs2],
];

const ACT3_LEAD: readonly number[] = [
  // A section (Bars 1-8): crystalline shimmering ice palace
  Fs5, _, Cs5, A4, B4, Cs5, A4, _,
  Gs4, S, B4, E5, D5, Cs5, B4, _,
  A4, S, D5, Fs5, E5, D5, Cs5, B4,
  Cs5, S, F5, S, Cs5, S, _, _,
  Fs5, _, E5, D5, Cs5, B4, A4, Gs4,
  B4, S, D5, Fs5, D5, B4, A4, _,
  D5, _, Fs5, A5, Gs5, Fs5, E5, D5,
  Cs5, S, Gs5, S, F5, S, _, _,
  // B section (Bars 9-16): soaring northern aurora refrain
  D5, S, Fs5, A5, Fs5, E5, D5, _,
  E5, S, Gs5, B5, Gs5, Fs5, E5, _,
  Fs5, _, E5, Cs5, A4, S, Cs5, Fs5,
  E5, S, Cs5, Gs4, Cs5, S, _, _,
  B4, S, D5, Fs5, E5, D5, Cs5, B4,
  A4, S, Cs5, Fs5, Cs5, A4, Fs4, _,
  Gs4, S, B4, D5, Cs5, B4, A4, Gs4,
  Cs5, S, F5, Gs5, Cs5, S, _, _,
];

// ---------------------------------------------------------------------------
// Track 4: 'act4' (31F-40F 熔岩炼狱) — C minor intense volcanic forge march (~126 BPM)
// ---------------------------------------------------------------------------
const ACT4_CHORDS: readonly (readonly [number, number, number])[] = [
  [C4, Eb4, G4],  [Ab3, C4, Eb4], [Bb3, D4, F4],  [G3, B3, D4],
  [C4, Eb4, G4],  [F3, Ab3, C4],  [Ab3, C4, Eb4], [G3, B3, D4],
  [Ab3, C4, Eb4], [Bb3, D4, F4],  [C4, Eb4, G4],  [G3, Bb3, D4],
  [F3, Ab3, C4],  [C4, Eb4, G4],  [Ab3, C4, Eb4], [G3, B3, D4],
];

const ACT4_BASS_BARS: readonly (readonly [number, number])[] = [
  [C3, G2],  [Ab2, Eb3], [Bb2, F2],  [G2, D3],
  [C3, G2],  [F2, C3],   [Ab2, Eb3], [G2, D3],
  [Ab2, Eb3],[Bb2, F2],  [C3, G2],   [G2, D3],
  [F2, C3],  [C3, G2],   [Ab2, Eb3], [G2, D3],
];

const ACT4_LEAD: readonly number[] = [
  // A section (Bars 1-8): oppressive molten forge march
  C5, S, G4, C5, Eb5, S, D5, C5,
  Ab4, S, C5, Eb5, D5, C5, Bb4, _,
  Bb4, S, F4, Bb4, D5, S, C5, Bb4,
  G4, S, B4, D5, G5, S, _, _,
  C5, S, G5, S, F5, Eb5, D5, C5,
  F5, S, C5, Ab4, C5, D5, Eb5, _,
  Ab5, S, G5, F5, Eb5, D5, C5, Bb4,
  G4, S, D5, S, B4, S, _, _,
  // B section (Bars 9-16): tragic reckoning before 40F truth
  Eb5, S, Ab5, S, G5, F5, Eb5, _,
  F5, S, Bb5, S, Ab5, G5, F5, _,
  G5, S, Eb5, C5, G5, S, F5, Eb5,
  D5, S, Bb4, G4, D5, S, _, _,
  F5, S, Ab5, G5, F5, Eb5, D5, C5,
  Eb5, S, G5, S, C5, S, _, _,
  Ab4, S, C5, Eb5, F5, Eb5, D5, C5,
  G4, S, B4, D5, G5, S, _, _,
];

// ---------------------------------------------------------------------------
// Track 5: 'act5' (41F-50F 星渊圣殿) — A minor solemn epic astral sanctum (~118 BPM)
// ---------------------------------------------------------------------------
const ACT5_CHORDS: readonly (readonly [number, number, number])[] = [
  [A3, C4, E4],  [F3, A3, C4],  [G3, B3, D4],  [E3, G3, B3],
  [A3, C4, E4],  [D4, F4, A4],  [F3, A3, C4],  [E3, Gs3, B3],
  [F3, A3, C4],  [G3, B3, D4],  [A3, C4, E4],  [C4, E4, G4],
  [D4, F4, A4],  [A3, C4, E4],  [F3, A3, C4],  [E3, Gs3, B3],
];

const ACT5_BASS_BARS: readonly (readonly [number, number])[] = [
  [A2, E3], [F2, C3], [G2, D3], [E2, B2],
  [A2, E3], [D3, A2], [F2, C3], [E2, B2],
  [F2, C3], [G2, D3], [A2, E3], [C3, G2],
  [D3, A2], [A2, E3], [F2, C3], [E2, B2],
];

const ACT5_LEAD: readonly number[] = [
  // A section (Bars 1-8): majestic celestial sanctuary toward 50F
  A4, S, E5, S, D5, C5, B4, A4,
  C5, S, A4, F4, A4, S, _, _,
  B4, S, D5, G5, F5, E5, D5, C5,
  B4, S, E5, S, B4, S, _, _,
  A4, S, C5, E5, A5, S, G5, E5,
  F5, S, D5, A4, D5, E5, F5, _,
  A5, S, F5, C5, F5, E5, D5, C5,
  E5, S, Gs5, S, E5, S, _, _,
  // B section (Bars 9-16): soaring fated rescue chorus for CC
  F5, S, A5, S, G5, F5, E5, D5,
  G5, S, B5, S, A5, G5, F5, E5,
  A5, S, E5, C5, A5, S, G5, E5,
  G5, S, E5, C5, E5, S, _, _,
  F5, S, A5, G5, F5, E5, D5, C5,
  E5, S, C5, A4, E5, S, D5, C5,
  F5, S, A5, S, F5, E5, D5, C5,
  E5, S, B4, Gs4, E5, S, _, _,
];

// ---------------------------------------------------------------------------
// Track 6: 'boss' (Boss 激燃战曲) — E minor energetic 16-bit Boss theme (~148 BPM)
// ---------------------------------------------------------------------------
const BOSS_CHORDS: readonly (readonly [number, number, number])[] = [
  [E4, G4, B4],  [C4, E4, G4],   [D4, Fs4, A4],  [B3, Ds4, Fs4],
  [E4, G4, B4],  [G4, B4, D5],   [A3, C4, E4],   [B3, Ds4, Fs4],
  [C4, E4, G4],  [D4, Fs4, A4],  [E4, G4, B4],   [B3, D4, Fs4],
  [C4, E4, G4],  [A3, C4, E4],   [B3, Ds4, Fs4], [B3, Ds4, Fs4],
];

const BOSS_BASS_BARS: readonly (readonly [number, number])[] = [
  [E2, B2], [C3, G2], [D3, A2], [B2, Fs2],
  [E2, B2], [G2, D3], [A2, E2], [B2, Fs2],
  [C3, G2], [D3, A2], [E2, B2], [B2, Fs2],
  [C3, G2], [A2, E2], [B2, Fs2],[B2, Ds4 - 12],
];

const BOSS_LEAD: readonly number[] = [
  // A section (Bars 1-8): urgent driving 16-bit battle riff
  E5, _, E5, G5, Fs5, E5, B4, _,
  C5, _, E5, G5, Fs5, E5, D5, C5,
  D5, _, Fs5, A5, G5, Fs5, E5, D5,
  B4, S, Ds5, Fs5, B5, _, _, _,
  E5, _, G5, B5, A5, G5, Fs5, E5,
  G5, _, B5, G5, D5, G5, B5, _,
  A5, _, G5, Fs5, E5, D5, C5, A4,
  B4, S, Fs5, Ds5, B4, _, _, _,
  // B section (Bars 9-16): soaring heroic counterattack chorus
  G5, S, E5, C5, G5, S, A5, G5,
  A5, S, Fs5, D5, A5, S, B5, A5,
  B5, _, G5, E5, B5, _, C6, B5,
  Fs5, S, D5, B4, Fs5, S, _, _,
  E5, _, G5, C6, B5, A5, G5, E5,
  A5, _, G5, E5, C5, E5, A5, _,
  B5, _, A5, G5, Fs5, E5, Ds5, Fs5,
  B5, S, Fs5, Ds5, B4, _, _, _,
];

// ---------------------------------------------------------------------------
// Track 7: 'victory' (微光破晓通关曲) — F major warm heroic epilogue (~108 BPM)
// ---------------------------------------------------------------------------
const VICTORY_CHORDS: readonly (readonly [number, number, number])[] = [
  [F4, A4, C5],  [E4, G4, C5],  [D4, F4, A4],  [C4, E4, A4],
  [Bb3, D4, F4], [F4, A4, C5],  [G3, Bb3, D4], [C4, E4, G4],
  [Bb3, D4, F4], [C4, E4, G4],  [A3, C4, E4],  [D4, F4, A4],
  [G3, Bb3, D4], [C4, E4, G4],  [F4, A4, C5],  [C4, E4, Bb4],
];

const VICTORY_BASS_BARS: readonly (readonly [number, number])[] = [
  [F2, C3],  [E2, C3],  [D3, A2],  [A2, E3],
  [Bb2, F2], [F2, C3],  [G2, D3],  [C3, G2],
  [Bb2, F2], [C3, G2],  [A2, E3],  [D3, A2],
  [G2, D3],  [C3, G2],  [F2, C3],  [C3, G2],
];

const VICTORY_LEAD: readonly number[] = [
  // A section (Bars 1-8): warm breaking dawn theme
  C5, S, F5, A5, G5, F5, C5, S,
  E5, S, G5, S, C5, S, _, _,
  D5, S, F5, A5, G5, F5, E5, D5,
  E5, S, C5, A4, C5, S, _, _,
  D5, S, F5, Bb5, A5, G5, F5, D5,
  C5, S, F5, A5, C6, S, _, _,
  Bb5, S, A5, G5, F5, E5, D5, F5,
  G5, S, E5, C5, G5, S, _, _,
  // B section (Bars 9-16): triumphant gentle dawn cadence
  Bb5, S, F5, D5, F5, G5, A5, S,
  G5, S, E5, C5, E5, F5, G5, S,
  A5, S, E5, C5, E5, A5, G5, E5,
  F5, S, D5, A4, D5, S, _, _,
  G5, S, Bb5, A5, G5, F5, E5, D5,
  E5, S, G5, C6, Bb5, A5, G5, E5,
  F5, S, A5, C6, A5, S, F5, S,
  G5, S, E5, C5, F5, S, _, _,
];

const BGM_TRACKS: Record<BgmTrack, BgmTrackSpec> = {
  act1: {
    bpm: 104,
    leadWave: 'square',
    leadFilterHz: 1550,
    leadGain: 0.34,
    bassGain: 0.44,
    arpGain: 0.16,
    drumGain: 0.14,
    lead: ACT1_LEAD,
    bass: buildBassTrack(ACT1_BASS_BARS, 'pulse'),
    arp: buildArpTrack(ACT1_CHORDS, [0, 1, 2, 1, 0, 2, 1, 2]),
    drums: repeatPattern<DrumHit>(['k', '.', 'h', '.', '.', 'h', 's', '.'], 16),
  },
  act2: {
    bpm: 112,
    leadWave: 'square',
    leadFilterHz: 1620,
    leadGain: 0.33,
    bassGain: 0.44,
    arpGain: 0.18,
    drumGain: 0.17,
    lead: ACT2_LEAD,
    bass: buildBassTrack(ACT2_BASS_BARS, 'gothic'),
    arp: buildArpTrack(ACT2_CHORDS, [0, 2, 1, 2, 0, 1, 2, 1]),
    drums: repeatPattern<DrumHit>(['k', '.', 'h', 's', '.', 'h', 'k', '.'], 16),
  },
  act3: {
    bpm: 114,
    leadWave: 'triangle',
    leadFilterHz: 2150,
    leadGain: 0.42,
    bassGain: 0.4,
    arpGain: 0.2,
    drumGain: 0.13,
    lead: ACT3_LEAD,
    bass: buildBassTrack(ACT3_BASS_BARS, 'warm'),
    arp: buildArpTrack(ACT3_CHORDS, [0, 1, 2, 1, 2, 1, 0, 2]),
    drums: repeatPattern<DrumHit>(['k', 'h', '.', 'h', 's', 'h', '.', 'h'], 16),
  },
  act4: {
    bpm: 126,
    leadWave: 'sawtooth',
    leadFilterHz: 1520,
    leadGain: 0.33,
    bassGain: 0.49,
    arpGain: 0.16,
    drumGain: 0.24,
    lead: ACT4_LEAD,
    bass: buildBassTrack(ACT4_BASS_BARS, 'march'),
    arp: buildArpTrack(ACT4_CHORDS, [0, 1, 2, 1, 2, 1, 0, 1]),
    drums: repeatPattern<DrumHit>(['k', '.', 's', '.', 'k', 'k', 's', 'h'], 16),
  },
  act5: {
    bpm: 118,
    leadWave: 'square',
    leadFilterHz: 1880,
    leadGain: 0.35,
    bassGain: 0.46,
    arpGain: 0.19,
    drumGain: 0.19,
    lead: ACT5_LEAD,
    bass: buildBassTrack(ACT5_BASS_BARS, 'march'),
    arp: buildArpTrack(ACT5_CHORDS, [0, 1, 2, 1, 0, 2, 1, 2]),
    drums: repeatPattern<DrumHit>(['k', 'h', 's', 'h', 'k', '.', 's', 'h'], 16),
  },
  boss: {
    bpm: 148,
    leadWave: 'square',
    leadFilterHz: 2100,
    leadGain: 0.38,
    bassGain: 0.48,
    arpGain: 0.17,
    drumGain: 0.26,
    lead: BOSS_LEAD,
    bass: buildBassTrack(BOSS_BASS_BARS, 'driving'),
    arp: buildArpTrack(BOSS_CHORDS, [0, 1, 2, 1, 0, 2, 1, 2]),
    drums: repeatPattern<DrumHit>(['k', 'h', 's', 'h', 'k', 'k', 's', 'h'], 16),
  },
  victory: {
    bpm: 108,
    leadWave: 'triangle',
    leadFilterHz: 2000,
    leadGain: 0.44,
    bassGain: 0.4,
    arpGain: 0.18,
    drumGain: 0.1,
    lead: VICTORY_LEAD,
    bass: buildBassTrack(VICTORY_BASS_BARS, 'warm'),
    arp: buildArpTrack(VICTORY_CHORDS, [0, 1, 2, 1, 0, 1, 2, -1]),
    drums: repeatPattern<DrumHit>(['k', '.', '.', 'h', '.', '.', 'h', '.'], 16),
  },
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmMasterGain: GainNode | null = null;
  private bgmFadeGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted: boolean = false;
  private volume: number = 0.34;
  private stepParity: number = 0;
  private unlockBound: boolean = false;

  // Independent BGM sequencer state
  private bgmMuted: boolean = false;
  private bgmVolume: number = 0.13;
  private desiredBgmTrack: BgmTrack | null = null;
  private currentBgmTrack: BgmTrack | null = null;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private bgmFadeTimeout: ReturnType<typeof setTimeout> | null = null;
  private bgmNextNoteTime: number = 0;
  private bgmStepIndex: number = 0;
  private bgmTransitionGen: number = 0;
  private bgmFadingOut: boolean = false;

  constructor() {
    this.muted = this.loadStorageFlag(MUTE_STORAGE_KEY);
    this.bgmMuted = this.loadStorageFlag(BGM_MUTE_STORAGE_KEY);
    this.bindAutoUnlock();
  }

  private loadStorageFlag(key: string): boolean {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(key) === '1';
      }
    } catch {
      // Ignore storage access errors in restricted contexts
    }
    return false;
  }

  private saveStorageFlag(key: string, val: boolean): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, val ? '1' : '0');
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
        // SFX master bus
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);

        // Warm independent BGM bus: voices -> bgmFadeGain -> bgmFilter -> bgmMasterGain -> destination
        this.bgmMasterGain = this.ctx.createGain();
        this.bgmMasterGain.gain.value = this.bgmMuted ? 0 : this.bgmVolume;
        this.bgmMasterGain.connect(this.ctx.destination);

        this.bgmFilter = this.ctx.createBiquadFilter();
        this.bgmFilter.type = 'lowpass';
        this.bgmFilter.frequency.value = 2300;
        this.bgmFilter.Q.value = 0.7;
        this.bgmFilter.connect(this.bgmMasterGain);

        this.bgmFadeGain = this.ctx.createGain();
        this.bgmFadeGain.gain.value = 0.0001;
        this.bgmFadeGain.connect(this.bgmFilter);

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

  /** Unlock / resume Web Audio context on user gesture and auto-start queued BGM. */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          this.syncBgmAfterUnlock();
        })
        .catch(() => {
          // Auto-resume may still require a direct gesture; ignore cleanly
        });
    } else if (ctx.state === 'running') {
      this.syncBgmAfterUnlock();
    }
  }

  private syncBgmAfterUnlock(): void {
    if (
      !this.bgmMuted &&
      this.desiredBgmTrack &&
      (this.currentBgmTrack !== this.desiredBgmTrack || this.bgmTimer === null)
    ) {
      this.playBgm(this.desiredBgmTrack);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.saveStorageFlag(MUTE_STORAGE_KEY, muted);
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

  // ============================================================================
  // INDEPENDENT 5-TRACK RETRO CHIPTUNE BGM CONTROLLER
  // ============================================================================

  /** Start or smoothly transition (~300ms) to one of the 5 chiptune BGM loops. Idempotent for same track. */
  public playBgm(track: BgmTrack): void {
    if (!(track in BGM_TRACKS)) return;
    this.desiredBgmTrack = track;

    if (this.bgmMuted) {
      return;
    }

    if (
      this.currentBgmTrack === track &&
      this.bgmTimer !== null &&
      !this.bgmFadingOut
    ) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.bgmFadeGain || !this.bgmMasterGain) {
      return;
    }

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          this.syncBgmAfterUnlock();
        })
        .catch(() => {
          // Wait for bindAutoUnlock() on first user gesture
        });
      return;
    }

    // Cancel any pending fade switch
    if (this.bgmFadeTimeout !== null) {
      clearTimeout(this.bgmFadeTimeout);
      this.bgmFadeTimeout = null;
    }

    const gen = ++this.bgmTransitionGen;
    const now = ctx.currentTime;

    // Ensure master BGM bus is at cozy background level
    this.bgmMasterGain.gain.cancelScheduledValues(now);
    this.bgmMasterGain.gain.setValueAtTime(this.bgmVolume, now);

    // If a different track is currently audible, smoothly fade out (~150ms) then fade in (~160ms)
    if (this.currentBgmTrack !== null && this.bgmTimer !== null) {
      this.bgmFadingOut = true;
      const curGain = Math.max(0.0001, this.bgmFadeGain.gain.value);
      this.bgmFadeGain.gain.cancelScheduledValues(now);
      this.bgmFadeGain.gain.setValueAtTime(curGain, now);
      this.bgmFadeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

      this.bgmFadeTimeout = setTimeout(() => {
        this.bgmFadeTimeout = null;
        if (
          gen !== this.bgmTransitionGen ||
          this.bgmMuted ||
          this.desiredBgmTrack !== track
        ) {
          return;
        }
        this.bgmFadingOut = false;
        this.startTrackImmediate(ctx, track, 0.18);
      }, 160);
    } else {
      this.bgmFadingOut = false;
      this.startTrackImmediate(ctx, track, 0.28);
    }
  }

  /** Stop BGM playback smoothly and clear desired track. */
  public stopBgm(): void {
    this.desiredBgmTrack = null;
    this.bgmTransitionGen++;
    this.bgmFadingOut = false;
    if (this.bgmFadeTimeout !== null) {
      clearTimeout(this.bgmFadeTimeout);
      this.bgmFadeTimeout = null;
    }
    this.clearBgmTimer();
    this.currentBgmTrack = null;

    if (this.ctx && this.bgmFadeGain) {
      const now = this.ctx.currentTime;
      const cur = Math.max(0.0001, this.bgmFadeGain.gain.value);
      this.bgmFadeGain.gain.cancelScheduledValues(now);
      this.bgmFadeGain.gain.setValueAtTime(cur, now);
      this.bgmFadeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    }
  }

  public setBgmMuted(muted: boolean): void {
    this.bgmMuted = muted;
    this.saveStorageFlag(BGM_MUTE_STORAGE_KEY, muted);

    if (this.bgmFadeTimeout !== null) {
      clearTimeout(this.bgmFadeTimeout);
      this.bgmFadeTimeout = null;
    }
    this.bgmTransitionGen++;
    this.bgmFadingOut = false;

    if (muted) {
      this.clearBgmTimer();
      this.currentBgmTrack = null;
      if (this.ctx && this.bgmMasterGain) {
        const now = this.ctx.currentTime;
        this.bgmMasterGain.gain.cancelScheduledValues(now);
        this.bgmMasterGain.gain.setTargetAtTime(0, now, 0.03);
      }
      return;
    }

    if (this.ctx && this.bgmMasterGain) {
      const now = this.ctx.currentTime;
      this.bgmMasterGain.gain.cancelScheduledValues(now);
      this.bgmMasterGain.gain.setValueAtTime(this.bgmVolume, now);
    }
    if (this.desiredBgmTrack) {
      this.playBgm(this.desiredBgmTrack);
    }
  }

  public isBgmMuted(): boolean {
    return this.bgmMuted;
  }

  public toggleBgmMute(): boolean {
    this.setBgmMuted(!this.bgmMuted);
    return this.bgmMuted;
  }

  public getCurrentBgmTrack(): BgmTrack | null {
    return this.currentBgmTrack ?? this.desiredBgmTrack;
  }

  private clearBgmTimer(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private startTrackImmediate(
    ctx: AudioContext,
    track: BgmTrack,
    fadeInSec: number
  ): void {
    this.clearBgmTimer();
    this.currentBgmTrack = track;
    this.bgmStepIndex = 0;
    this.bgmNextNoteTime = ctx.currentTime + 0.04;

    if (this.bgmFadeGain) {
      const now = ctx.currentTime;
      this.bgmFadeGain.gain.cancelScheduledValues(now);
      this.bgmFadeGain.gain.setValueAtTime(0.0001, now);
      this.bgmFadeGain.gain.exponentialRampToValueAtTime(1, now + fadeInSec);
    }

    // Lookahead scheduler: ticks every 50ms and schedules 150ms ahead for jitter-free timing
    this.scheduleBgmWindow(ctx);
    this.bgmTimer = setInterval(() => {
      if (!this.ctx || this.bgmMuted || !this.currentBgmTrack) {
        this.clearBgmTimer();
        return;
      }
      if (this.ctx.state !== 'running') return;
      this.scheduleBgmWindow(this.ctx);
    }, 50);
  }

  private scheduleBgmWindow(ctx: AudioContext): void {
    const trackKey = this.currentBgmTrack;
    if (!trackKey || !this.bgmFadeGain) return;
    const spec = BGM_TRACKS[trackKey];
    if (!spec) return;

    const stepDur = 60 / spec.bpm / 2; // eighth-note duration
    const lookahead = 0.16;
    const totalSteps = spec.lead.length;

    // Guard against tab-background backlog burst
    if (this.bgmNextNoteTime < ctx.currentTime - 0.3) {
      this.bgmNextNoteTime = ctx.currentTime + 0.04;
    }

    while (this.bgmNextNoteTime < ctx.currentTime + lookahead) {
      const idx = this.bgmStepIndex % totalSteps;
      this.scheduleBgmStep(ctx, spec, idx, this.bgmNextNoteTime, stepDur);
      this.bgmNextNoteTime += stepDur;
      this.bgmStepIndex = (this.bgmStepIndex + 1) % totalSteps;
    }
  }

  private countSustainSteps(seq: readonly number[], startIdx: number): number {
    let steps = 1;
    const len = seq.length;
    while (steps < 8) {
      const next = seq[(startIdx + steps) % len];
      if (next === S) steps++;
      else break;
    }
    return steps;
  }

  private scheduleBgmStep(
    ctx: AudioContext,
    spec: BgmTrackSpec,
    idx: number,
    time: number,
    stepDur: number
  ): void {
    if (!this.bgmFadeGain) return;

    // 1. Lead melody voice (warm filtered pulse/triangle)
    const leadMidi = spec.lead[idx];
    if (leadMidi > 0) {
      const holdSteps = this.countSustainSteps(spec.lead, idx);
      const dur = Math.max(0.06, holdSteps * stepDur * 0.9);
      this.bgmVoice(
        ctx,
        spec.leadWave,
        midiToFreq(leadMidi),
        time,
        dur,
        spec.leadGain,
        spec.leadFilterHz
      );
      // Subtle warm octave-down / soft triangle harmonic layer for lush 16-bit warmth
      if (spec.leadWave !== 'triangle') {
        this.bgmVoice(
          ctx,
          'triangle',
          midiToFreq(leadMidi),
          time,
          dur,
          spec.leadGain * 0.35
        );
      }
    }

    // 2. Warm triangle bassline
    const bassMidi = spec.bass[idx];
    if (bassMidi > 0) {
      const holdSteps = this.countSustainSteps(spec.bass, idx);
      const dur = Math.max(0.07, holdSteps * stepDur * 0.88);
      this.bgmVoice(
        ctx,
        'triangle',
        midiToFreq(bassMidi),
        time,
        dur,
        spec.bassGain,
        620
      );
    }

    // 3. Delicate harmonic arpeggio shimmer
    const arpMidi = spec.arp[idx];
    if (arpMidi > 0) {
      this.bgmVoice(
        ctx,
        'triangle',
        midiToFreq(arpMidi),
        time,
        stepDur * 0.72,
        spec.arpGain,
        1450
      );
    }

    // 4. Subtle retro rhythm percussion
    const drum = spec.drums[idx];
    if (drum && drum !== '.') {
      this.bgmDrum(ctx, drum, time, spec.drumGain);
    }
  }

  private bgmVoice(
    ctx: AudioContext,
    type: OscType,
    freq: number,
    startTime: number,
    duration: number,
    gain: number,
    filterHz?: number
  ): void {
    if (!this.bgmFadeGain) return;
    const end = startTime + duration;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freq), startTime);

    const env = ctx.createGain();
    const attack = Math.min(0.014, duration * 0.2);
    const releaseStart = Math.max(startTime + attack, end - Math.min(0.05, duration * 0.35));
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(Math.max(0.001, gain), startTime + attack);
    env.gain.setValueAtTime(Math.max(0.001, gain * 0.82), releaseStart);
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    if (filterHz) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(filterHz, startTime);
      osc.connect(flt);
      flt.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(this.bgmFadeGain);
    osc.start(startTime);
    osc.stop(end + 0.02);
  }

  private bgmDrum(
    ctx: AudioContext,
    hit: Exclude<DrumHit, '.'>,
    startTime: number,
    gain: number
  ): void {
    if (!this.bgmFadeGain) return;
    if (hit === 'k') {
      // Warm soft chiptune kick
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(128, startTime);
      osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.085);

      const env = ctx.createGain();
      env.gain.setValueAtTime(Math.max(0.001, gain * 1.45), startTime);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.095);

      osc.connect(env);
      env.connect(this.bgmFadeGain);
      osc.start(startTime);
      osc.stop(startTime + 0.11);
      return;
    }

    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const flt = ctx.createBiquadFilter();
    const env = ctx.createGain();
    if (hit === 's') {
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1350, startTime);
      flt.Q.setValueAtTime(1.1, startTime);
      env.gain.setValueAtTime(Math.max(0.001, gain * 0.85), startTime);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.085);
      src.connect(flt);
      flt.connect(env);
      env.connect(this.bgmFadeGain);
      src.start(startTime);
      src.stop(startTime + 0.095);
    } else {
      // Crisp quiet hi-hat tick
      flt.type = 'highpass';
      flt.frequency.setValueAtTime(4200, startTime);
      env.gain.setValueAtTime(Math.max(0.001, gain * 0.36), startTime);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.032);
      src.connect(flt);
      flt.connect(env);
      env.connect(this.bgmFadeGain);
      src.start(startTime);
      src.stop(startTime + 0.042);
    }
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

  /** Boss Cinema entrance: deep ominous war horn fifth + dark dungeon rumble */
  public playBossIntro(): void {
    const ctx = this.ready();
    if (!ctx) return;
    // Deep ominous brass horn (E2 + B2 fifth swell)
    this.tone(ctx, {
      type: 'sawtooth',
      freqStart: 82.41, // E2
      freqEnd: 77.78, // slight ominous drop
      startOffset: 0,
      duration: 0.54,
      gain: 0.28,
      filterFreq: 520,
    });
    this.tone(ctx, {
      type: 'sawtooth',
      freqStart: 123.47, // B2
      freqEnd: 116.54,
      startOffset: 0.03,
      duration: 0.5,
      gain: 0.2,
      filterFreq: 740,
      detune: 6,
    });
    this.tone(ctx, {
      type: 'triangle',
      freqStart: 164.81, // E3 resonant overtone
      startOffset: 0.05,
      duration: 0.46,
      gain: 0.16,
      filterFreq: 980,
    });
    // Low sub-bass thunder rumble
    this.noise(ctx, {
      startOffset: 0,
      duration: 0.45,
      gain: 0.28,
      filterType: 'lowpass',
      filterFreqStart: 320,
      filterFreqEnd: 95,
    });
    // Metallic clash sting
    this.tone(ctx, {
      type: 'square',
      freqStart: 329.63,
      freqEnd: 246.94,
      startOffset: 0.02,
      duration: 0.18,
      gain: 0.12,
      filterFreq: 1400,
    });
  }

  /** Boss Cinema finishing blow: heavy decisive cleave + triumphant chime burst */
  public playBossFinisher(): void {
    const ctx = this.ready();
    if (!ctx) return;
    // Massive blade cleave whoosh
    this.noise(ctx, {
      startOffset: 0,
      duration: 0.18,
      gain: 0.38,
      filterType: 'bandpass',
      filterFreqStart: 2800,
      filterFreqEnd: 340,
      q: 1.1,
    });
    // Heavy decisive sub-impact drop
    this.tone(ctx, {
      type: 'sawtooth',
      freqStart: 240,
      freqEnd: 46,
      startOffset: 0.01,
      duration: 0.24,
      gain: 0.36,
      filterFreq: 960,
    });
    this.tone(ctx, {
      type: 'triangle',
      freqStart: 120,
      freqEnd: 38,
      startOffset: 0.015,
      duration: 0.26,
      gain: 0.3,
    });
    // Triumphant crystalline chime burst (E5 -> G#5 -> B5 -> E6)
    const burst = [659.25, 830.61, 987.77, 1318.51];
    burst.forEach((f, idx) => {
      this.tone(ctx, {
        type: 'triangle',
        freqStart: f,
        startOffset: 0.09 + idx * 0.036,
        duration: 0.34,
        gain: 0.22 - idx * 0.02,
      });
      this.tone(ctx, {
        type: 'sine',
        freqStart: f * 2,
        startOffset: 0.09 + idx * 0.036,
        duration: 0.28,
        gain: 0.11,
      });
    });
  }

  /** Shadow Bomb detonation: deep booming bass explosion + shadow crackle */
  public playBomb(): void {
    const ctx = this.ready();
    if (!ctx) return;
    // Wide crackling blast noise
    this.noise(ctx, {
      startOffset: 0,
      duration: 0.34,
      gain: 0.42,
      filterType: 'lowpass',
      filterFreqStart: 2200,
      filterFreqEnd: 140,
    });
    // Sub-bass shockwave boom
    this.tone(ctx, {
      type: 'sawtooth',
      freqStart: 155,
      freqEnd: 28,
      startOffset: 0,
      duration: 0.3,
      gain: 0.38,
      filterFreq: 640,
    });
    this.tone(ctx, {
      type: 'triangle',
      freqStart: 96,
      freqEnd: 26,
      startOffset: 0.015,
      duration: 0.32,
      gain: 0.34,
    });
    // Arcane shadow hiss resonance
    this.tone(ctx, {
      type: 'square',
      freqStart: 392,
      freqEnd: 146.83,
      startOffset: 0.04,
      duration: 0.22,
      gain: 0.11,
      filterFreq: 1100,
    });
  }

  /** Symmetric Warp Feather: iridescent twin-mirror crystalline spiral shimmer */
  public playWarp(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((f, idx) => {
      this.tone(ctx, {
        type: 'triangle',
        freqStart: f,
        startOffset: idx * 0.036,
        duration: 0.18,
        gain: 0.18 - idx * 0.014,
      });
      this.tone(ctx, {
        type: 'sine',
        freqStart: f * 1.5,
        startOffset: idx * 0.036 + 0.01,
        duration: 0.16,
        gain: 0.08,
      });
    });
    this.noise(ctx, {
      startOffset: 0.02,
      duration: 0.24,
      gain: 0.09,
      filterType: 'bandpass',
      filterFreqStart: 900,
      filterFreqEnd: 3400,
      q: 1.5,
    });
  }

  /** Pressure plate activation: heavy stone click + remote portcullis gate unlock chime */
  public playPlate(): void {
    const ctx = this.ready();
    if (!ctx) return;
    // Heavy stone plate click
    this.tone(ctx, {
      type: 'triangle',
      freqStart: 185,
      freqEnd: 88,
      startOffset: 0,
      duration: 0.09,
      gain: 0.28,
    });
    this.noise(ctx, {
      startOffset: 0.03,
      duration: 0.14,
      gain: 0.16,
      filterType: 'bandpass',
      filterFreqStart: 780,
      filterFreqEnd: 420,
      q: 1.4,
    });
    // Resonant emerald-gold unlock chime
    const chime = [440, 659.25, 880];
    chime.forEach((f, idx) => {
      this.tone(ctx, {
        type: 'triangle',
        freqStart: f,
        startOffset: 0.07 + idx * 0.055,
        duration: 0.2,
        gain: 0.18,
      });
    });
  }

  /** Frost/Lava hazard terrain or aura_drain sting */
  public playTerrainHurt(): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.tone(ctx, {
      type: 'sawtooth',
      freqStart: 320,
      freqEnd: 138,
      startOffset: 0,
      duration: 0.14,
      gain: 0.2,
      filterFreq: 1100,
    });
    this.noise(ctx, {
      startOffset: 0,
      duration: 0.12,
      gain: 0.16,
      filterType: 'highpass',
      filterFreqStart: 2200,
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
      case 'boss_intro':
        this.playBossIntro();
        break;
      case 'boss_finisher':
        this.playBossFinisher();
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
      case 'bomb':
        this.playBomb();
        break;
      case 'warp':
        this.playWarp();
        break;
      case 'plate':
        this.playPlate();
        break;
      case 'terrain_hurt':
        this.playTerrainHurt();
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
        case 'plate_triggered':
          this.playPlate();
          return;
        case 'hazard_damage':
          this.playTerrainHurt();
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
          else if (ev.itemId === 'bomb') this.playBomb();
          else if (ev.itemId === 'warp_feather') this.playWarp();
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
