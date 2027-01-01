/**
 * HTML5 Canvas 2D Renderer for 《微光魔塔》(Tower of Ember).
 *
 * Renders:
 * - Crisp nearest-neighbor 16x16 & 24x24 retro pixel art (`imageSmoothingEnabled = false`).
 * - Act-aware dungeon lighting: flickering radial torch pools, lava/altar glow, hero lantern,
 *   3D south-wall cast shadows, thematic Boss floor magic rings & wisps, floating embers, vignette.
 * - Persistent 6-Stage Hero Rank Auras (`renderHeroAura`) & movement afterimage trails (Rank 2/4/5).
 * - 6-Tier Weapon Slash & Impact VFX (`renderRankSlashEffect`), Silver Cross 2x flare,
 *   Boss multi-ring explosion, Rank Ascension light pillar + shockwaves + radial star burst,
 *   Level-Up golden halo, and gem/equipment converge rings.
 * - Toggleable Live Monster Damage Badges with GDD severity colors (rendered AFTER lighting).
 * - `canvasPointToGrid(clientX, clientY)` for accurate mouse/touch interaction.
 */

import { calculateCombatPreview, computeHeroRank } from '../core/combat';
import {
  DEFAULT_HERO_CLASS,
  GRID_SIZE,
  HERO_RANKS,
  getEffectiveMonster,
  type ActTheme,
  type BaseTileType,
  type CombatPreview,
  type CombatSeverity,
  type Direction,
  type FloorData,
  type GameEvent,
  type GameState,
  type GridPos,
  type HeroClassId,
  type HeroRank,
  type MonsterDef,
  type MonsterId,
  type VisualFeedback,
  type WarpTargetPreview,
} from '../core/types';
import {
  ACT_PALETTES,
  SpriteAtlas,
  defaultSpriteAtlas,
  type BiomeParticleStyle,
} from './pixelSprites';

/** Default logical pixels per tile: 96 = 16*6 = 24*4 (exact LCM of 16x16 & 24x24 sprites => 1056x1056 crisp canvas). */
export const DEFAULT_TILE_SIZE = 96;

/** Number of tiles visible across the zoomed follow-camera viewport (11x11 window inside 17x17 dungeon). */
export const VIEWPORT_TILES = 11;

/** Camera view mode: zoomed 11x11 hero-follow window or full 17x17 floor overview. */
export type ViewMode = 'follow' | 'overview';

/** Accepts either a full engine `WarpTargetPreview`, a bare `GridPos` (with optional `valid`), or `null` to clear. */
export type WarpPreviewInput =
  | WarpTargetPreview
  | (GridPos & { valid?: boolean; reason?: string })
  | null;

export type CombatPreviewResolver = (
  monsterId: MonsterId,
  state: GameState
) => CombatPreview | null;

export interface CanvasRendererOptions {
  /** Logical pixels per tile in follow mode (default 96 => 1056x1056 logical canvas for 11x11 viewport). */
  tileSize?: number;
  /** Initial camera view mode (default 'follow'). */
  viewMode?: ViewMode;
  /** Whether to show live monster damage badges (default true). */
  showDamageBadges?: boolean;
  /** Custom SpriteAtlas instance (defaults to shared defaultSpriteAtlas). */
  atlas?: SpriteAtlas;
  /** Optional monster dictionary for built-in combat preview & aura hazard computation. */
  monsters?: Partial<Record<MonsterId, MonsterDef>>;
  /** Optional custom resolver (e.g. `(id) => engine.getCombatPreview(id)`). */
  getCombatPreview?: CombatPreviewResolver;
}

/** Exact GDD severity colors for live monster damage badges. */
export const SEVERITY_COLORS: Record<CombatSeverity, string> = {
  zero: '#4ade80',
  safe: '#e2f7e8',
  warn: '#fbbf24',
  danger: '#fb923c',
  fatal: '#f87171',
};

const SEVERITY_BORDERS: Record<CombatSeverity, string> = {
  zero: 'rgba(74, 222, 128, 0.55)',
  safe: 'rgba(226, 247, 232, 0.35)',
  warn: 'rgba(251, 191, 36, 0.55)',
  danger: 'rgba(251, 146, 60, 0.65)',
  fatal: 'rgba(248, 113, 113, 0.7)',
};

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  startTime: number;
  durationMs: number;
  scale?: number;
}

interface HitFlashEffect {
  x: number;
  y: number;
  startTime: number;
  durationMs: number;
  color: string;
}

interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  rank: HeroRank;
  heroClass: HeroClassId;
  startTime: number;
  durationMs: number;
  isBoss: boolean;
}

interface CrossFlareEffect {
  x: number;
  y: number;
  startTime: number;
  durationMs: number;
}

interface ShockwaveRingEffect {
  x: number;
  y: number;
  color: string;
  startRadius: number;
  endRadius: number;
  lineWidth: number;
  startTime: number;
  durationMs: number;
  delayMs?: number;
  /** When true, ring collapses inward (for gem/equip pickup convergence) */
  converge?: boolean;
}

interface AscensionPillarEffect {
  x: number;
  y: number;
  rank: HeroRank;
  color: string;
  startTime: number;
  durationMs: number;
}

interface ScreenFlashEffect {
  color: string;
  maxAlpha: number;
  startTime: number;
  durationMs: number;
}

interface AfterimageGhost {
  x: number;
  y: number;
  facing: Direction;
  rank: HeroRank;
  heroClass: HeroClassId;
  theme: ActTheme;
  tintColor: string;
  startTime: number;
  durationMs: number;
}

interface Particle {
  x: number; // logical canvas px
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  startTime: number;
  durationMs: number;
  gravity: number;
  shape?: 'square' | 'diamond' | 'star';
}

interface AmbientEmber {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  speedY: number;
  driftPhase: number;
  driftAmp: number;
  size: number;
  alpha: number;
}

interface ShakeEffect {
  intensity: number;
  startTime: number;
  durationMs: number;
}

interface BumpEffect {
  dx: number;
  dy: number;
  startTime: number;
  durationMs: number;
}

interface GlideEffect {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  startTime: number;
  durationMs: number;
}

const SOLID_SHADOW_CASTERS = new Set<BaseTileType>([
  'wall',
  'wall_cracked',
  'wall_sealed',
  'torch_wall',
  'door_yellow',
  'door_blue',
  'door_red',
  'door_special',
  'door_gate',
]);

const WALKABLE_STEP_TILES = new Set<BaseTileType>([
  'floor',
  'plate',
  'plate_active',
  'terrain_frost',
  'terrain_lava',
  'stairs_up',
  'stairs_down',
]);

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function clampRank(rank: number): HeroRank {
  return Math.max(0, Math.min(5, Math.floor(rank))) as HeroRank;
}

/** Compact, crisp damage formatting for map badges (`0`, `45`, `1.2k`, `💀`, `∞`). */
export function formatCompactDamageBadge(preview: CombatPreview): string {
  if (preview.cannotBreakDef) return '∞';
  if (!preview.canWin) return '💀';
  if (preview.damage >= 10000) {
    return `${Math.floor(preview.damage / 1000)}k`;
  }
  if (preview.damage >= 1000) {
    const k = (preview.damage / 1000).toFixed(1).replace(/\.0$/, '');
    return `${k}k`;
  }
  return String(preview.damage);
}

function directionDelta(dir: Direction): { dx: number; dy: number } {
  switch (dir) {
    case 'up':
      return { dx: 0, dy: -1 };
    case 'down':
      return { dx: 0, dy: 1 };
    case 'left':
      return { dx: -1, dy: 0 };
    case 'right':
      return { dx: 1, dy: 0 };
  }
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rotation: number = 0
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rotation + (i * Math.PI) / 4;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

interface ClassVfxColors {
  r1Rgb: string;
  r1Spark: string;
  r2CoreRgb: string;
  r2MidRgb: string;
  r2RimRgb: string;
  r2SparkRgb: string;
  r3Rgb: string;
  r3Diamond: string;
  r4CoreRgb: string;
  r4MidRgb: string;
  r4OuterRingRgb: string;
  r4InnerRingRgb: string;
  r4BackRgb: string;
  r4MoteA: string;
  r4MoteB: string;
  r5CoreRgb: string;
  r5MidRgb: string;
  r5OuterRgb: string;
  r5Ring1Rgb: string;
  r5NodeHex: string;
  r5Ring2Rgb: string;
  r5TriRgb: string;
  r5SparkA: string;
  r5SparkB: string;
  r5SparkC: string;
  // Slash accents
  s0Main: string;
  s0Core: string;
  s1Glow: string;
  s1Main: string;
  s1Star: string;
  s2Glow: string;
  s2Main: string;
  s2Edge: string;
  s2Star: string;
  s3RingRgb: string;
  s3Glow: string;
  s3Main: string;
  s3Star: string;
  s4EdgeRgb: string;
  s4CoreRgb: string;
  s4MidRgb: string;
  s4ArmRgb: string;
  s5CoreRgb: string;
  s5MidRgb: string;
  s5OuterRgb: string;
  s5RingRgb: string;
  s5Trail: string;
  s5Wave: string;
  s5Edge: string;
}

const CLASS_VFX_COLORS: Record<HeroClassId, ClassVfxColors> = {
  paladin: {
    r1Rgb: '203, 213, 225',
    r1Spark: '226, 238, 250',
    r2CoreRgb: '92, 196, 255',
    r2MidRgb: '56, 189, 248',
    r2RimRgb: '140, 232, 255',
    r2SparkRgb: '186, 244, 255',
    r3Rgb: '245, 196, 73',
    r3Diamond: '#fff3b0',
    r4CoreRgb: '255, 250, 214',
    r4MidRgb: '126, 238, 255',
    r4OuterRingRgb: '255, 230, 130',
    r4InnerRingRgb: '126, 238, 255',
    r4BackRgb: '255, 248, 200',
    r4MoteA: '255, 243, 176',
    r4MoteB: '176, 245, 255',
    r5CoreRgb: '255, 235, 148',
    r5MidRgb: '255, 132, 38',
    r5OuterRgb: '230, 55, 36',
    r5Ring1Rgb: '255, 150, 46',
    r5NodeHex: '#fff5b8',
    r5Ring2Rgb: '255, 224, 112',
    r5TriRgb: '255, 92, 46',
    r5SparkA: '255, 245, 180',
    r5SparkB: '255, 150, 46',
    r5SparkC: '235, 68, 42',
    s0Main: '#cbd5e1',
    s0Core: '#ffffff',
    s1Glow: 'rgba(203, 213, 225, 0.5)',
    s1Main: '#e2edf8',
    s1Star: '#fff7d6',
    s2Glow: 'rgba(56, 189, 248, 0.45)',
    s2Main: '#5cc4ff',
    s2Edge: '#effcff',
    s2Star: '#d6f8ff',
    s3RingRgb: '245, 196, 73',
    s3Glow: 'rgba(245, 196, 73, 0.55)',
    s3Main: '#ffd966',
    s3Star: '#fff8cf',
    s4EdgeRgb: '126, 238, 255',
    s4CoreRgb: '255, 250, 214',
    s4MidRgb: '245, 203, 80',
    s4ArmRgb: '255, 240, 166',
    s5CoreRgb: '255, 248, 200',
    s5MidRgb: '255, 145, 42',
    s5OuterRgb: '230, 50, 36',
    s5RingRgb: '255, 166, 56',
    s5Trail: 'rgba(230, 52, 36, 0.72)',
    s5Wave: '#ff9d2e',
    s5Edge: '#fff8cf',
  },
  berserker: {
    r1Rgb: '248, 113, 113',
    r1Spark: '255, 184, 184',
    r2CoreRgb: '255, 68, 92',
    r2MidRgb: '220, 38, 68',
    r2RimRgb: '255, 128, 142',
    r2SparkRgb: '255, 196, 204',
    r3Rgb: '255, 86, 64',
    r3Diamond: '#ffd6a8',
    r4CoreRgb: '255, 196, 206',
    r4MidRgb: '255, 46, 76',
    r4OuterRingRgb: '255, 96, 64',
    r4InnerRingRgb: '255, 46, 76',
    r4BackRgb: '255, 92, 112',
    r4MoteA: '255, 76, 98',
    r4MoteB: '255, 178, 96',
    r5CoreRgb: '255, 212, 220',
    r5MidRgb: '255, 36, 76',
    r5OuterRgb: '166, 12, 42',
    r5Ring1Rgb: '255, 48, 86',
    r5NodeHex: '#ffe8ee',
    r5Ring2Rgb: '255, 142, 74',
    r5TriRgb: '255, 36, 76',
    r5SparkA: '255, 232, 238',
    r5SparkB: '255, 46, 82',
    r5SparkC: '255, 128, 56',
    s0Main: '#f87171',
    s0Core: '#fff0f2',
    s1Glow: 'rgba(248, 72, 92, 0.52)',
    s1Main: '#ff7084',
    s1Star: '#ffd4a6',
    s2Glow: 'rgba(235, 38, 68, 0.5)',
    s2Main: '#ff425b',
    s2Edge: '#fff0f2',
    s2Star: '#ffc7b8',
    s3RingRgb: '255, 86, 68',
    s3Glow: 'rgba(255, 62, 82, 0.6)',
    s3Main: '#ff6e4a',
    s3Star: '#fff0e6',
    s4EdgeRgb: '255, 66, 86',
    s4CoreRgb: '255, 236, 240',
    s4MidRgb: '255, 122, 58',
    s4ArmRgb: '255, 168, 122',
    s5CoreRgb: '255, 236, 242',
    s5MidRgb: '255, 36, 76',
    s5OuterRgb: '158, 12, 38',
    s5RingRgb: '255, 72, 102',
    s5Trail: 'rgba(178, 14, 44, 0.78)',
    s5Wave: '#ff385c',
    s5Edge: '#fff0f5',
  },
  arcanist: {
    r1Rgb: '72, 226, 206',
    r1Spark: '186, 255, 244',
    r2CoreRgb: '46, 230, 197',
    r2MidRgb: '56, 189, 248',
    r2RimRgb: '118, 245, 224',
    r2SparkRgb: '198, 255, 248',
    r3Rgb: '56, 224, 248',
    r3Diamond: '#b8ffef',
    r4CoreRgb: '220, 255, 250',
    r4MidRgb: '167, 139, 250',
    r4OuterRingRgb: '78, 242, 224',
    r4InnerRingRgb: '167, 139, 250',
    r4BackRgb: '132, 242, 255',
    r4MoteA: '110, 247, 230',
    r4MoteB: '184, 156, 255',
    r5CoreRgb: '224, 255, 252',
    r5MidRgb: '78, 242, 224',
    r5OuterRgb: '124, 77, 255',
    r5Ring1Rgb: '78, 242, 224',
    r5NodeHex: '#ebffff',
    r5Ring2Rgb: '167, 139, 250',
    r5TriRgb: '56, 189, 248',
    r5SparkA: '230, 255, 252',
    r5SparkB: '78, 242, 224',
    r5SparkC: '156, 118, 255',
    s0Main: '#6ee7d8',
    s0Core: '#f0ffff',
    s1Glow: 'rgba(56, 224, 208, 0.5)',
    s1Main: '#68f0df',
    s1Star: '#d8fff8',
    s2Glow: 'rgba(46, 230, 197, 0.48)',
    s2Main: '#38e8d0',
    s2Edge: '#ebffff',
    s2Star: '#c7b8ff',
    s3RingRgb: '78, 236, 224',
    s3Glow: 'rgba(124, 92, 255, 0.56)',
    s3Main: '#4ef2e0',
    s3Star: '#e8ffff',
    s4EdgeRgb: '156, 118, 255',
    s4CoreRgb: '234, 255, 252',
    s4MidRgb: '56, 230, 212',
    s4ArmRgb: '140, 248, 242',
    s5CoreRgb: '234, 255, 252',
    s5MidRgb: '78, 242, 224',
    s5OuterRgb: '124, 77, 255',
    s5RingRgb: '96, 232, 255',
    s5Trail: 'rgba(124, 77, 255, 0.74)',
    s5Wave: '#4ef2e0',
    s5Edge: '#f0ffff',
  },
};

function getClassVfx(heroClass?: HeroClassId): ClassVfxColors {
  return CLASS_VFX_COLORS[heroClass ?? DEFAULT_HERO_CLASS] ?? CLASS_VFX_COLORS.paladin;
}

// ============================================================================
// STANDALONE EXPORTED LIVE VFX HELPERS (USED BY RENDERER & EXTERNAL PREVIEWS)
// ============================================================================

/**
 * Renders the persistent Hero Rank Aura beneath/around the Hero at `(cx, cy)`.
 * Supports optional `heroClass` for class-distinct color flares while staying backwards compatible.
 */
export function renderHeroAura(
  ctx: CanvasRenderingContext2D,
  rank: HeroRank | number,
  timeMs: number,
  cx: number,
  cy: number,
  tileSize: number,
  heroClass: HeroClassId = DEFAULT_HERO_CLASS
): void {
  const r = clampRank(rank);
  const v = getClassVfx(heroClass);
  const s = Math.max(0.75, tileSize / 48);
  const sec = timeMs * 0.001;
  const footY = cy + tileSize * 0.34;
  const pulse = 0.5 + 0.5 * Math.sin(sec * 4.2);
  const mote2 = Math.max(2, Math.round(2 * s));
  const mote3 = Math.max(3, Math.round(3 * s));
  const nodeSz = Math.max(4, Math.round(4 * s));

  ctx.save();

  // Base grounded contact shadow
  ctx.fillStyle = r >= 4 ? 'rgba(0, 0, 0, 0.28)' : 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.ellipse(
    cx,
    footY + tileSize * 0.03,
    tileSize * (0.3 + r * 0.02),
    tileSize * 0.11,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  if (r === 0) {
    ctx.restore();
    return;
  }

  // Rank 1: subtle metallic/class glint rim + rising spark
  if (r === 1) {
    const grad = ctx.createRadialGradient(
      cx,
      footY,
      1,
      cx,
      footY,
      tileSize * 0.42
    );
    grad.addColorStop(0, `rgba(${v.r1Rgb}, ${(0.22 + pulse * 0.08).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${v.r1Rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, footY, tileSize * 0.42, tileSize * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();

    const phase = (sec * 0.85) % 1;
    const sparkAlpha = Math.sin(phase * Math.PI) * 0.72;
    if (sparkAlpha > 0.05) {
      const sx = cx + Math.sin(sec * 1.9) * tileSize * 0.26;
      const sy = footY - phase * tileSize * 0.65;
      ctx.fillStyle = `rgba(${v.r1Spark}, ${sparkAlpha.toFixed(3)})`;
      ctx.fillRect(Math.round(sx), Math.round(sy), mote2, mote2);
    }
    ctx.restore();
    return;
  }

  // Rank 2: class-infused energy aura + crisp rim ellipse + 3 rising sparks
  if (r === 2) {
    const rad = tileSize * (0.46 + pulse * 0.05);
    const grad = ctx.createRadialGradient(cx, footY, 2 * s, cx, footY, rad);
    grad.addColorStop(0, `rgba(${v.r2CoreRgb}, ${(0.34 + pulse * 0.1).toFixed(3)})`);
    grad.addColorStop(0.65, `rgba(${v.r2MidRgb}, 0.12)`);
    grad.addColorStop(1, `rgba(${v.r2MidRgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, footY, rad, rad * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(${v.r2RimRgb}, ${(0.38 + pulse * 0.16).toFixed(3)})`;
    ctx.lineWidth = 1.25 * s;
    ctx.beginPath();
    ctx.ellipse(
      cx,
      footY,
      tileSize * 0.36,
      tileSize * 0.14,
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
      const p = (sec * 0.65 + i * 0.333) % 1;
      const a = Math.sin(p * Math.PI) * 0.85;
      const sx = cx + Math.cos(sec * 2.4 + i * 2.1) * tileSize * 0.34;
      const sy = footY - p * tileSize * 0.72;
      ctx.fillStyle = `rgba(${v.r2SparkRgb}, ${a.toFixed(3)})`;
      ctx.fillRect(Math.round(sx), Math.round(sy), mote2, mote2);
    }
    ctx.restore();
    return;
  }

  // Rank 3: rotating rune/crest circle on floor
  if (r === 3) {
    const rad = tileSize * 0.48;
    const grad = ctx.createRadialGradient(cx, footY, 2 * s, cx, footY, rad);
    grad.addColorStop(0, `rgba(${v.r3Rgb}, ${(0.34 + pulse * 0.12).toFixed(3)})`);
    grad.addColorStop(0.7, `rgba(${v.r3Rgb}, 0.1)`);
    grad.addColorStop(1, `rgba(${v.r3Rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, footY, rad, rad * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(1, 0.46);
    ctx.rotate(sec * 1.15);

    const ringR = tileSize * 0.42;
    ctx.strokeStyle = `rgba(${v.r3Rgb}, ${(0.58 + pulse * 0.2).toFixed(3)})`;
    ctx.lineWidth = 1.6 * s;
    ctx.setLineDash([6 * s, 4 * s]);
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = v.r3Diamond;
    const halfNode = nodeSz * 0.5;
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const dx = Math.cos(ang) * ringR;
      const dy = Math.sin(ang) * ringR;
      ctx.fillRect(dx - halfNode, dy - halfNode, nodeSz, nodeSz);
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // Rank 4: pulsing radiant class halo + inscribed floor seal + wing backlight + 5 rising motes
  if (r === 4) {
    const rad = tileSize * (0.54 + pulse * 0.06);
    const grad = ctx.createRadialGradient(cx, footY, 2 * s, cx, footY, rad);
    grad.addColorStop(0, `rgba(${v.r4CoreRgb}, ${(0.44 + pulse * 0.14).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(${v.r4MidRgb}, 0.24)`);
    grad.addColorStop(1, `rgba(${v.r4MidRgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, footY, rad, rad * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(1, 0.45);
    ctx.rotate(sec * 0.9);
    const ringR = tileSize * 0.46;
    ctx.strokeStyle = `rgba(${v.r4OuterRingRgb}, ${(0.65 + pulse * 0.2).toFixed(3)})`;
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(${v.r4InnerRingRgb}, ${(0.55 + pulse * 0.2).toFixed(3)})`;
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const px = Math.cos(a) * ringR * 0.88;
      const py = Math.sin(a) * ringR * 0.88;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    const backGrad = ctx.createRadialGradient(
      cx,
      cy - tileSize * 0.05,
      2 * s,
      cx,
      cy - tileSize * 0.05,
      tileSize * 0.55
    );
    backGrad.addColorStop(0, `rgba(${v.r4BackRgb}, ${(0.18 + pulse * 0.08).toFixed(3)})`);
    backGrad.addColorStop(1, `rgba(${v.r4MidRgb}, 0)`);
    ctx.fillStyle = backGrad;
    ctx.beginPath();
    ctx.arc(cx, cy - tileSize * 0.05, tileSize * 0.55, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 5; i++) {
      const p = (sec * 0.52 + i * 0.2) % 1;
      const a = Math.sin(p * Math.PI) * 0.9;
      const sx = cx + Math.sin(sec * 2.1 + i * 1.45) * tileSize * 0.42;
      const sy = footY - p * tileSize * 0.95;
      ctx.fillStyle =
        i % 2 === 0
          ? `rgba(${v.r4MoteA}, ${a.toFixed(3)})`
          : `rgba(${v.r4MoteB}, ${a.toFixed(3)})`;
      ctx.fillRect(Math.round(sx), Math.round(sy), mote2, mote2);
    }

    ctx.restore();
    return;
  }

  // Rank 5: DUAL COUNTER-ROTATING SOVEREIGN MAGIC CIRCLES + blazing class sparks!
  const outerGlowR = tileSize * (0.62 + pulse * 0.07);
  const glow = ctx.createRadialGradient(cx, footY, 2 * s, cx, footY, outerGlowR);
  glow.addColorStop(0, `rgba(${v.r5CoreRgb}, ${(0.5 + pulse * 0.16).toFixed(3)})`);
  glow.addColorStop(0.5, `rgba(${v.r5MidRgb}, 0.3)`);
  glow.addColorStop(0.8, `rgba(${v.r5OuterRgb}, 0.14)`);
  glow.addColorStop(1, `rgba(${v.r5OuterRgb}, 0)`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(cx, footY, outerGlowR, outerGlowR * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  // Circle 1 (Outer): clockwise sigil ring
  ctx.save();
  ctx.translate(cx, footY);
  ctx.scale(1, 0.46);
  ctx.rotate(sec * 1.25);
  const rOuter = tileSize * 0.53;
  ctx.strokeStyle = `rgba(${v.r5Ring1Rgb}, ${(0.78 + pulse * 0.18).toFixed(3)})`;
  ctx.lineWidth = 2 * s;
  ctx.setLineDash([7 * s, 4 * s]);
  ctx.beginPath();
  ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.fillStyle = v.r5NodeHex;
  const halfNode = nodeSz * 0.5;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.fillRect(
      Math.cos(a) * rOuter - halfNode,
      Math.sin(a) * rOuter - halfNode,
      nodeSz,
      nodeSz
    );
  }
  ctx.restore();

  // Circle 2 (Inner): counter-rotating hexagram ring
  ctx.save();
  ctx.translate(cx, footY);
  ctx.scale(1, 0.46);
  ctx.rotate(-sec * 1.65);
  const rInner = tileSize * 0.36;
  ctx.strokeStyle = `rgba(${v.r5Ring2Rgb}, ${(0.75 + pulse * 0.2).toFixed(3)})`;
  ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  ctx.arc(0, 0, rInner, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(${v.r5TriRgb}, 0.72)`;
  ctx.lineWidth = 1.3 * s;
  for (let tri = 0; tri < 2; tri++) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = tri * Math.PI + (i * Math.PI * 2) / 3;
      const px = Math.cos(a) * rInner;
      const py = Math.sin(a) * rInner;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();

  // 7 continuously rising sparks
  for (let i = 0; i < 7; i++) {
    const p = (sec * 0.78 + i * 0.143) % 1;
    const a = Math.sin(p * Math.PI) * 0.95;
    const sx = cx + Math.sin(sec * 3.1 + i * 1.15) * tileSize * 0.46;
    const sy = footY - p * tileSize * 1.05;
    const sz = i % 3 === 0 ? mote3 : mote2;
    ctx.fillStyle =
      i % 3 === 0
        ? `rgba(${v.r5SparkA}, ${a.toFixed(3)})`
        : i % 3 === 1
          ? `rgba(${v.r5SparkB}, ${a.toFixed(3)})`
          : `rgba(${v.r5SparkC}, ${a.toFixed(3)})`;
    ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
  }

  ctx.restore();
}

/**
 * Renders the 6-Tier Rank Weapon Slash & Impact VFX at `(cx, cy)` for normalized `progress` (0..1).
 * Supports optional `heroClass` (Berserker crimson-gold flare, Arcanist cyan-emerald mystic rune flare,
 * Paladin royal-gold/holy flare) while preserving full backwards compatibility.
 */
export function renderRankSlashEffect(
  ctx: CanvasRenderingContext2D,
  rank: HeroRank | number,
  progress: number,
  cx: number,
  cy: number,
  tileSize: number,
  angle: number = -Math.PI / 4,
  heroClass: HeroClassId = DEFAULT_HERO_CLASS
): void {
  const p = Math.max(0, Math.min(1, progress));
  const r = clampRank(rank);
  const v = getClassVfx(heroClass);
  const s = Math.max(0.75, tileSize / 48);
  const fade = 1 - p * p;

  ctx.save();

  // Rank 0: quick crisp diagonal slash arc
  if (r === 0) {
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.globalAlpha = fade;
    const rad = tileSize * 0.42;
    const startA = -Math.PI * 0.45 + p * 0.35;
    const endA = startA + Math.PI * (0.78 - p * 0.42);
    ctx.lineCap = 'round';
    ctx.strokeStyle = v.s0Main;
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.arc(0, 0, rad, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = v.s0Core;
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.88, startA + 0.1, endA - 0.08);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Rank 1: gleaming crescent arc + tip glint star
  if (r === 1) {
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.globalAlpha = fade;
    const rad = tileSize * 0.48;
    const startA = -Math.PI * 0.52 + p * 0.35;
    const endA = startA + Math.PI * (0.92 - p * 0.45);
    ctx.lineCap = 'round';

    ctx.strokeStyle = v.s1Glow;
    ctx.lineWidth = 7 * s;
    ctx.beginPath();
    ctx.arc(0, 0, rad, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = v.s1Main;
    ctx.lineWidth = 3.5 * s;
    ctx.beginPath();
    ctx.arc(0, 0, rad, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.9, startA + 0.12, endA - 0.1);
    ctx.stroke();

    const tipX = Math.cos(endA) * rad;
    const tipY = Math.sin(endA) * rad;
    ctx.fillStyle = v.s1Star;
    drawFourPointStar(ctx, tipX, tipY, 6 * s * (1 - p * 0.5), 1.8 * s);
    ctx.fill();

    ctx.restore();
    return;
  }

  // Rank 2: wide crescent sword-wave + sparkling glints
  if (r === 2) {
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.globalAlpha = fade;
    const rad = tileSize * (0.5 + p * 0.14);
    const startA = -Math.PI * 0.62 + p * 0.25;
    const endA = startA + Math.PI * (1.1 - p * 0.38);
    ctx.lineCap = 'round';

    ctx.strokeStyle = v.s2Glow;
    ctx.lineWidth = 11 * s * (1 - p * 0.35);
    ctx.beginPath();
    ctx.arc(0, 0, rad, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = v.s2Main;
    ctx.lineWidth = 5 * s * (1 - p * 0.25);
    ctx.beginPath();
    ctx.arc(0, 0, rad, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = v.s2Edge;
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.93, startA + 0.1, endA - 0.08);
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
      const a = startA + ((endA - startA) * (i + 0.5)) / 3;
      const sx = Math.cos(a) * (rad + 4 * s * p);
      const sy = Math.sin(a) * (rad + 4 * s * p);
      ctx.fillStyle = v.s2Star;
      drawFourPointStar(ctx, sx, sy, 5 * s * (1 - p * 0.4), 1.6 * s, p * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // Rank 3: double X-cross slash + expanding shockwave ring
  if (r === 3) {
    const len = tileSize * (0.48 + p * 0.14);
    ctx.globalAlpha = fade;

    ctx.strokeStyle = `rgba(${v.s3RingRgb}, ${(0.65 * (1 - p)).toFixed(3)})`;
    ctx.lineWidth = 2.4 * s * (1 - p * 0.5);
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * (0.18 + p * 0.48), 0, Math.PI * 2);
    ctx.stroke();

    const slashes = [
      { a: Math.PI / 4, phase: Math.min(1, p * 1.4) },
      { a: -Math.PI / 4, phase: Math.max(0, Math.min(1, (p - 0.14) * 1.4)) },
    ];
    for (const sl of slashes) {
      if (sl.phase <= 0) continue;
      const curLen = len * Math.sin(Math.min(1, sl.phase * 1.25) * (Math.PI / 2));
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(sl.a);

      ctx.strokeStyle = v.s3Glow;
      ctx.lineWidth = 9 * s * (1 - p * 0.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-curLen, 0);
      ctx.lineTo(curLen, 0);
      ctx.stroke();

      ctx.strokeStyle = v.s3Main;
      ctx.lineWidth = 4.2 * s * (1 - p * 0.4);
      ctx.beginPath();
      ctx.moveTo(-curLen, 0);
      ctx.lineTo(curLen, 0);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.moveTo(-curLen * 0.82, 0);
      ctx.lineTo(curLen * 0.82, 0);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = v.s3Star;
    drawFourPointStar(ctx, cx, cy, tileSize * 0.24 * (1 - p * 0.5), tileSize * 0.06, p * 0.8);
    ctx.fill();

    ctx.restore();
    return;
  }

  // Rank 4: descending judgment pillar of class radiance + 4-point star flare!
  if (r === 4) {
    const beamFade = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8;
    const beamW = tileSize * (0.52 * (1 - p * 0.45));
    const pillarTop = cy - tileSize * 2.4;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const colGrad = ctx.createLinearGradient(cx - beamW, cy, cx + beamW, cy);
    colGrad.addColorStop(0, `rgba(${v.s4EdgeRgb}, 0)`);
    colGrad.addColorStop(0.28, `rgba(${v.s4EdgeRgb}, ${(0.45 * beamFade).toFixed(3)})`);
    colGrad.addColorStop(0.5, `rgba(${v.s4CoreRgb}, ${(0.88 * beamFade).toFixed(3)})`);
    colGrad.addColorStop(0.72, `rgba(${v.s4MidRgb}, ${(0.45 * beamFade).toFixed(3)})`);
    colGrad.addColorStop(1, `rgba(${v.s4MidRgb}, 0)`);
    ctx.fillStyle = colGrad;
    ctx.fillRect(cx - beamW, pillarTop, beamW * 2, tileSize * 2.85);

    ctx.strokeStyle = `rgba(${v.s4EdgeRgb}, ${(0.8 * (1 - p)).toFixed(3)})`;
    ctx.lineWidth = 2.8 * s * (1 - p * 0.5);
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * (0.2 + p * 0.56), 0, Math.PI * 2);
    ctx.stroke();

    const arm = tileSize * (0.58 + p * 0.18);
    ctx.strokeStyle = `rgba(${v.s4ArmRgb}, ${(0.85 * fade).toFixed(3)})`;
    ctx.lineWidth = 5 * s * (1 - p * 0.5);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - arm, cy);
    ctx.lineTo(cx + arm, cy);
    ctx.moveTo(cx, cy - arm * 1.1);
    ctx.lineTo(cx, cy + arm * 0.9);
    ctx.stroke();

    ctx.fillStyle = `rgba(255, 255, 248, ${(0.95 * fade).toFixed(3)})`;
    drawFourPointStar(
      ctx,
      cx,
      cy,
      tileSize * (0.48 * (1 - p * 0.35)),
      tileSize * 0.1,
      p * 0.4
    );
    ctx.fill();

    ctx.restore();
    ctx.restore();
    return;
  }

  // Rank 5: colossal sovereign dual crescent cleave + fiery/crimson/astral shockwave ring!
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const blastR = tileSize * (0.35 + p * 0.65);
  const blastGrad = ctx.createRadialGradient(cx, cy, 2 * s, cx, cy, blastR);
  blastGrad.addColorStop(0, `rgba(${v.s5CoreRgb}, ${(0.85 * fade).toFixed(3)})`);
  blastGrad.addColorStop(0.42, `rgba(${v.s5MidRgb}, ${(0.62 * fade).toFixed(3)})`);
  blastGrad.addColorStop(0.75, `rgba(${v.s5OuterRgb}, ${(0.35 * fade).toFixed(3)})`);
  blastGrad.addColorStop(1, `rgba(${v.s5OuterRgb}, 0)`);
  ctx.fillStyle = blastGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, blastR, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(${v.s5RingRgb}, ${(0.9 * (1 - p)).toFixed(3)})`;
  ctx.lineWidth = 4 * s * (1 - p * 0.6);
  ctx.beginPath();
  ctx.arc(cx, cy, tileSize * (0.22 + p * 0.68), 0, Math.PI * 2);
  ctx.stroke();

  for (let side = 0; side < 2; side++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle + (side === 0 ? -0.55 : 0.95));
    const arcR = tileSize * (0.58 + p * 0.18);
    const startA = -Math.PI * 0.68 + p * 0.22;
    const endA = startA + Math.PI * (1.22 - p * 0.35);
    ctx.lineCap = 'round';
    ctx.globalAlpha = fade;

    ctx.strokeStyle = v.s5Trail;
    ctx.lineWidth = 13 * s * (1 - p * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, arcR, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = v.s5Wave;
    ctx.lineWidth = 6.5 * s * (1 - p * 0.35);
    ctx.beginPath();
    ctx.arc(0, 0, arcR, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = v.s5Edge;
    ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.arc(0, 0, arcR * 0.94, startA + 0.08, endA - 0.08);
    ctx.stroke();
    ctx.restore();
  }

  ctx.globalAlpha = fade;
  ctx.fillStyle = v.s5Edge;
  drawFourPointStar(
    ctx,
    cx,
    cy,
    tileSize * (0.46 * (1 - p * 0.3)),
    tileSize * 0.11,
    Math.PI / 4 + p * 0.5
  );
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

// ============================================================================
// STANDALONE HD-2D ENTITY RENDERER (SHARED BY MAP & BOSS CLASH CINEMA)
// ============================================================================

const FLOATING_ENTITY_KEYS = new Set<string>([
  'bat_small',
  'bat_big',
  'vampire_bat',
  'ember_imp',
  'spore_wraith',
  'snow_witch',
  'blizzard_mage',
  'dark_mage',
  'abyss_mage',
  'astral_wisp',
  'void_channeler',
  'boss_blood_lord',
  'boss_primordial_shadow',
  'npc_fairy',
  'npc_knight_spirit',
  'npc_princess',
]);

export interface DrawHdEntityOptions {
  atlas?: SpriteAtlas;
  theme?: ActTheme;
  /** Hero Rank 0..5 (used when key starts with `hero_`). */
  gearTier?: number;
  /** Hero Class ('paladin' | 'berserker' | 'arcanist'). */
  heroClass?: HeroClassId;
  /** Horizontal flip (true = mirror left; false = default 3/4 front-right stance). */
  flipX?: boolean;
  /** Optional continuous horizontal scale factor in [-1, 1] for smooth paper-turn transitions. */
  flipScaleX?: number;
  /** Current timestamp in ms for subtle breathing squash/stretch & floating bob. */
  timeMs?: number;
  /** Phase offset in radians so adjacent entities breathe independently. */
  phase?: number;
  /** Draw soft grounded radial contact shadow under feet (default true). */
  shadow?: boolean;
  /** Vertical anchoring: 'center' centers sprite around cy, 'bottom' places feet at cy. Default 'center'. */
  anchor?: 'center' | 'bottom';
  /** Disable idle breathing & floating motion (default false). */
  noMotion?: boolean;
}

/**
 * Draws a full-resolution HD-2D 32-bit pixel sprite (with grounded contact shadow,
 * subtle breathing squash/stretch, floating bob for flyers/casters/spirits/CC/bosses,
 * and smooth horizontal flip), seamlessly falling back to the crisp procedural 24x24/16x16
 * sprite when an HD key is deferred or not yet decoded.
 *
 * Returns `true` when drawn from the HD-2D WebP atlas, `false` when drawn via procedural fallback.
 */
export function drawHdEntity(
  ctx: CanvasRenderingContext2D,
  key: string,
  cx: number,
  cy: number,
  size: number,
  opts: DrawHdEntityOptions = {}
): boolean {
  const atlas = opts.atlas ?? defaultSpriteAtlas;
  const theme = opts.theme ?? 'act1';
  const gearTier = opts.gearTier ?? 0;
  const heroClass = opts.heroClass ?? DEFAULT_HERO_CLASS;
  const phase = opts.phase ?? 0;
  const t = opts.timeMs ?? 0;
  const sec = t * 0.001;
  const noMotion = opts.noMotion ?? false;
  const isFloating = FLOATING_ENTITY_KEYS.has(key);

  const breath = noMotion ? 0 : Math.sin(sec * 3.05 + phase);
  const scaleY = 1 + breath * 0.028;
  const scaleX = 1 - breath * 0.013;

  const bobAmp =
    key === 'npc_princess'
      ? size * 0.02
      : key === 'boss_primordial_shadow' || key === 'npc_fairy'
        ? size * 0.048
        : size * 0.038;
  const bobY = !noMotion && isFloating ? Math.sin(sec * 3.45 + phase) * bobAmp : 0;

  const footY = opts.anchor === 'bottom' ? cy : cy + size * 0.45;
  const dirScale =
    opts.flipScaleX !== undefined
      ? opts.flipScaleX
      : opts.flipX
        ? -1
        : 1;

  // Grounded soft radial contact shadow
  if (opts.shadow !== false) {
    const liftFactor = isFloating ? 1 - Math.max(0, -bobY) / (size * 0.28) : 1;
    const shadowRx = Math.max(4, size * 0.31 * liftFactor);
    const shadowRy = Math.max(2, size * 0.1 * liftFactor);
    ctx.save();
    const grad = ctx.createRadialGradient(
      cx,
      footY,
      Math.max(1, shadowRy * 0.3),
      cx,
      footY,
      shadowRx
    );
    grad.addColorStop(0, 'rgba(4, 3, 7, 0.52)');
    grad.addColorStop(0.6, 'rgba(4, 3, 7, 0.24)');
    grad.addColorStop(1, 'rgba(4, 3, 7, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, footY, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const hd = atlas.getHdDrawSource(key, gearTier, heroClass);
  if (hd) {
    ctx.save();
    ctx.translate(cx, footY + bobY);
    ctx.scale(dirScale * scaleX, scaleY);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) {
      ctx.imageSmoothingQuality = 'high';
    }
    // Packed HD sprites are bottom-anchored at 95% height -> align feet squarely to footY
    ctx.drawImage(
      hd.image,
      hd.sx,
      hd.sy,
      hd.sw,
      hd.sh,
      -size * 0.5,
      -size * 0.95,
      size,
      size
    );
    ctx.restore();
    return true;
  }

  // Seamless procedural 24x24 / 16x16 fallback (deferred sheets, pre-decode ms, or headless Node)
  const animFrame: 0 | 1 = Math.floor((t + phase * 180) / 460) % 2 === 0 ? 0 : 1;
  const fallbackKey = key.startsWith('hero_') && !key.startsWith('hero_up') && !key.startsWith('hero_down') && !key.startsWith('hero_left') && !key.startsWith('hero_right')
    ? 'hero_down'
    : key;
  const proc = atlas.getCanvas(fallbackKey, theme, animFrame, gearTier, heroClass);
  if (proc) {
    ctx.save();
    ctx.translate(cx, footY + bobY);
    ctx.scale((opts.flipX ? -1 : 1) * scaleX, scaleY);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(proc, -size * 0.5, -size * 0.95, size, size);
    ctx.restore();
  }
  return false;
}

// ============================================================================
// MAIN CANVAS 2D RENDERER CLASS
// ============================================================================

export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private atlas: SpriteAtlas;
  private tileSize: number;
  private dpr: number = 1;
  private showDamageBadges: boolean;
  private viewMode: ViewMode = 'follow';

  private state: GameState | null = null;
  private monsters: Partial<Record<MonsterId, MonsterDef>> | null = null;
  private previewResolver: CombatPreviewResolver | null = null;
  private hoverTile: GridPos | null = null;
  private heroRankOverride: HeroRank | null = null;
  private heroClass: HeroClassId = DEFAULT_HERO_CLASS;
  private warpPreview: {
    to: GridPos;
    from?: GridPos;
    valid?: boolean;
    reason?: string;
  } | null = null;

  // Smooth 11x11 follow-camera position in world tile units, clamped to [0, GRID_SIZE - VIEWPORT_TILES]
  private cameraX: number = 0;
  private cameraY: number = 0;
  private cameraInitialized: boolean = false;

  // Smooth horizontal facing state for HD-2D Hero (3/4 front-right native stance)
  private heroFacingLeft: boolean = false;
  private heroFlipScale: number = 1;

  private rafId: number | null = null;
  private running: boolean = false;

  // Juice / Animation state
  private popups: FloatingPopup[] = [];
  private hitFlashes: HitFlashEffect[] = [];
  private slashes: SlashEffect[] = [];
  private crossFlares: CrossFlareEffect[] = [];
  private shockwaves: ShockwaveRingEffect[] = [];
  private ascensionPillars: AscensionPillarEffect[] = [];
  private screenFlashes: ScreenFlashEffect[] = [];
  private afterimages: AfterimageGhost[] = [];
  private particles: Particle[] = [];
  private embers: AmbientEmber[] = [];
  private shake: ShakeEffect | null = null;
  private bump: BumpEffect | null = null;
  private glide: GlideEffect | null = null;
  private floorFadeStart: number = -9999;
  private lastFloorRendered: number | null = null;
  private lastHeroPos: GridPos | null = null;
  private lastHeroFacing: Direction = 'down';
  private lastFrameTime: number = 0;

  constructor(canvas: HTMLCanvasElement, options: CanvasRendererOptions = {}) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('CanvasRenderer: failed to acquire 2D rendering context');
    }
    this.ctx = ctx;
    this.atlas = options.atlas ?? defaultSpriteAtlas;
    this.tileSize = options.tileSize ?? DEFAULT_TILE_SIZE;
    this.viewMode = options.viewMode ?? 'follow';
    this.showDamageBadges = options.showDamageBadges ?? true;
    this.monsters = options.monsters ?? null;
    this.previewResolver = options.getCombatPreview ?? null;

    this.initAmbientEmbers();
    this.resize(this.tileSize);
    this.atlas.onHdReady(() => {
      if (this.state) {
        this.render();
      }
    });
  }

  private getScale(): number {
    return Math.max(0.75, this.tileSize / 48);
  }

  private initAmbientEmbers(): void {
    let seed = 0x2f6e2b1;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    this.embers = [];
    for (let i = 0; i < 20; i++) {
      this.embers.push({
        x: rand(),
        y: rand(),
        speedY: 0.015 + rand() * 0.024,
        driftPhase: rand() * Math.PI * 2,
        driftAmp: 0.008 + rand() * 0.014,
        size: rand() > 0.62 ? 2.2 : 1.5,
        alpha: 0.28 + rand() * 0.42,
      });
    }
  }

  /**
   * Configure logical tile size and crisp DPR backing buffer.
   * Logical canvas size = tileSize * VIEWPORT_TILES (96 * 11 = 1056x1056),
   * giving exact 6x scaling for 16x16 tiles and 4x for 24x24 sprites in follow mode!
   */
  public resize(tileSize?: number): void {
    if (tileSize !== undefined && tileSize > 0) {
      this.tileSize = Math.round(tileSize);
    }
    const logicalSize = this.tileSize * VIEWPORT_TILES;
    const rawDpr =
      typeof window !== 'undefined'
        ? Math.min(2, Math.max(1, window.devicePixelRatio || 1))
        : 1;
    this.dpr = this.tileSize >= 96 ? 1 : rawDpr;

    const targetW = Math.round(logicalSize * this.dpr);
    const targetH = Math.round(logicalSize * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  public getTileSize(): number {
    return this.tileSize;
  }

  public getLogicalSize(): number {
    return this.tileSize * VIEWPORT_TILES;
  }

  /** Set camera mode: 'follow' (11x11 zoomed smooth follow) or 'overview' (full 17x17 dungeon). */
  public setViewMode(mode: ViewMode): void {
    this.viewMode = mode;
    if (mode === 'follow' && this.state) {
      this.snapCameraToHero(this.state.playerPos);
    }
  }

  public getViewMode(): ViewMode {
    return this.viewMode;
  }

  public toggleViewMode(): ViewMode {
    const next: ViewMode = this.viewMode === 'follow' ? 'overview' : 'follow';
    this.setViewMode(next);
    return next;
  }

  /** Set or clear the Symmetric Warp Feather preview target reticle on the dungeon grid. */
  public setWarpPreview(preview: WarpPreviewInput): void {
    if (!preview) {
      this.warpPreview = null;
      return;
    }
    if ('to' in preview) {
      this.warpPreview = {
        to: { x: preview.to.x, y: preview.to.y },
        from: { x: preview.from.x, y: preview.from.y },
        valid: preview.valid,
        reason: preview.reason,
      };
    } else {
      this.warpPreview = {
        to: { x: preview.x, y: preview.y },
        valid: preview.valid,
        reason: preview.reason,
      };
    }
  }

  public getWarpPreview(): { to: GridPos; valid?: boolean } | null {
    return this.warpPreview
      ? { to: { ...this.warpPreview.to }, valid: this.warpPreview.valid }
      : null;
  }

  private computeTargetCamera(heroPos: GridPos): { x: number; y: number } {
    const maxCam = Math.max(0, GRID_SIZE - VIEWPORT_TILES);
    const half = (VIEWPORT_TILES - 1) * 0.5;
    return {
      x: Math.max(0, Math.min(maxCam, heroPos.x - half)),
      y: Math.max(0, Math.min(maxCam, heroPos.y - half)),
    };
  }

  private snapCameraToHero(heroPos: GridPos): void {
    const target = this.computeTargetCamera(heroPos);
    this.cameraX = target.x;
    this.cameraY = target.y;
    this.cameraInitialized = true;
  }

  private getMinimapRect(canvasSize: number): {
    x: number;
    y: number;
    w: number;
    h: number;
    cell: number;
    pad: number;
    captionH: number;
  } {
    const margin = Math.max(10, Math.round(canvasSize * 0.013));
    if (this.viewMode === 'overview') {
      // Compact non-intrusive pill tucked over top-right outer wall border
      const w = Math.max(88, Math.round(canvasSize * 0.165));
      const h = Math.max(24, Math.round(canvasSize * 0.042));
      return {
        x: canvasSize - w - margin,
        y: margin,
        w,
        h,
        cell: 0,
        pad: 0,
        captionH: 0,
      };
    }
    const cell = Math.max(7, Math.round(canvasSize * 0.0105));
    const pad = Math.max(6, Math.round(canvasSize * 0.0075));
    const captionH = Math.max(16, Math.round(canvasSize * 0.022));
    const gridPx = GRID_SIZE * cell;
    const w = gridPx + pad * 2;
    const h = gridPx + pad * 2 + captionH;
    return {
      x: canvasSize - w - margin,
      y: margin,
      w,
      h,
      cell,
      pad,
      captionH,
    };
  }

  /**
   * Returns true if the given viewport client coordinate lands inside the interactive
   * top-right minimap (in follow mode) or top-right view-return badge (in overview mode).
   */
  public isPointInMinimap(clientX: number, clientY: number): boolean {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    if (relX < 0 || relY < 0 || relX >= rect.width || relY >= rect.height) {
      return false;
    }
    const canvasSize = this.getLogicalSize();
    const lx = (relX / rect.width) * canvasSize;
    const ly = (relY / rect.height) * canvasSize;
    const box = this.getMinimapRect(canvasSize);
    return (
      lx >= box.x &&
      lx <= box.x + box.w &&
      ly >= box.y &&
      ly <= box.y + box.h
    );
  }

  public setMonsters(monsters: Partial<Record<MonsterId, MonsterDef>>): void {
    this.monsters = monsters;
  }

  public setCombatPreviewResolver(resolver: CombatPreviewResolver | null): void {
    this.previewResolver = resolver;
  }

  /** Optionally override active Hero Rank (otherwise computed live via `computeHeroRank(state.player)`). */
  public setHeroRank(rank: HeroRank | null): void {
    this.heroRankOverride = rank;
  }

  public getActiveHeroRank(state?: GameState | null): HeroRank {
    if (this.heroRankOverride !== null) return this.heroRankOverride;
    const s = state ?? this.state;
    if (!s) return 0;
    return computeHeroRank(s.player);
  }

  /** Set the active Hero Class used for sprites, auras, afterimages, and weapon slashes. */
  public setHeroClass(heroClass: HeroClassId): void {
    this.heroClass = heroClass;
  }

  public getActiveHeroClass(state?: GameState | null): HeroClassId {
    const s = state ?? this.state;
    if (s?.player.heroClass) return s.player.heroClass;
    return this.heroClass;
  }

  public setShowDamageBadges(show: boolean): void {
    this.showDamageBadges = show;
  }

  public getShowDamageBadges(): boolean {
    return this.showDamageBadges;
  }

  public toggleDamageBadges(): boolean {
    this.showDamageBadges = !this.showDamageBadges;
    return this.showDamageBadges;
  }

  public setHoverTile(pos: GridPos | null): void {
    this.hoverTile = pos;
  }

  /**
   * Maps viewport pointer/touch coordinates (e.g. MouseEvent.clientX/clientY)
   * onto 17x17 dungeon grid coordinates `{ x, y }`, accurately accounting for
   * both 'follow' camera offset and 'overview' 17x17 scaling.
   */
  public canvasPointToGrid(clientX: number, clientY: number): GridPos | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    if (relX < 0 || relY < 0 || relX >= rect.width || relY >= rect.height) {
      return null;
    }
    const u = relX / rect.width;
    const v = relY / rect.height;

    let gx: number;
    let gy: number;
    if (this.viewMode === 'overview') {
      gx = Math.floor(u * GRID_SIZE);
      gy = Math.floor(v * GRID_SIZE);
    } else {
      gx = Math.floor(this.cameraX + u * VIEWPORT_TILES);
      gy = Math.floor(this.cameraY + v * VIEWPORT_TILES);
    }

    if (gx < 0 || gy < 0 || gx >= GRID_SIZE || gy >= GRID_SIZE) {
      return null;
    }
    return { x: gx, y: gy };
  }

  /** Update the current GameState snapshot rendered by the loop. */
  public setState(state: GameState, getCombatPreview?: CombatPreviewResolver): void {
    if (getCombatPreview) {
      this.previewResolver = getCombatPreview;
    }

    const t = now();
    const heroClass = state.player.heroClass ?? DEFAULT_HERO_CLASS;
    this.heroClass = heroClass;
    const rank = this.getActiveHeroRank(state);
    const floorData = state.floors[state.floor];
    const theme: ActTheme = floorData?.theme ?? 'act1';

    if (!this.cameraInitialized) {
      this.snapCameraToHero(state.playerPos);
    }

    if (this.lastFloorRendered !== null && this.lastFloorRendered !== state.floor) {
      // Snap cleanly on floor transition + trigger atmospheric floor fade
      this.glide = null;
      this.afterimages = [];
      this.floorFadeStart = t;
      this.snapCameraToHero(state.playerPos);
    } else if (this.lastHeroPos) {
      const dist =
        Math.abs(state.playerPos.x - this.lastHeroPos.x) +
        Math.abs(state.playerPos.y - this.lastHeroPos.y);
      if (dist === 1) {
        this.glide = {
          fromX: this.lastHeroPos.x,
          fromY: this.lastHeroPos.y,
          toX: state.playerPos.x,
          toY: state.playerPos.y,
          startTime: t,
          durationMs: 85,
        };
        // Spawn Rank & Class movement afterimage trails (Rank 2, 4, 5)
        this.spawnStepTrail(
          this.lastHeroPos.x,
          this.lastHeroPos.y,
          state.playerPos.x,
          state.playerPos.y,
          state.playerFacing,
          rank,
          heroClass,
          theme,
          t
        );
      } else if (dist > 1) {
        this.glide = null;
        // Large jump (warp feather, undo, or load): snap camera smoothly if far off-screen
        if (dist > 5) {
          this.snapCameraToHero(state.playerPos);
        }
      }
    }

    if (state.playerFacing === 'left') {
      this.heroFacingLeft = true;
    } else if (state.playerFacing === 'right') {
      this.heroFacingLeft = false;
    }

    this.lastFloorRendered = state.floor;
    this.lastHeroPos = { x: state.playerPos.x, y: state.playerPos.y };
    this.lastHeroFacing = state.playerFacing;
    this.state = state;
  }

  private spawnStepTrail(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    facing: Direction,
    rank: HeroRank,
    heroClass: HeroClassId,
    theme: ActTheme,
    t: number
  ): void {
    const v = getClassVfx(heroClass);
    if (rank === 2) {
      this.afterimages.push({
        x: fromX,
        y: fromY,
        facing,
        rank,
        heroClass,
        theme,
        tintColor: `rgba(${v.r2CoreRgb}, 0.52)`,
        startTime: t,
        durationMs: 240,
      });
      this.spawnBurst(fromX, fromY, v.s2Main, 4, 'diamond');
    } else if (rank === 4) {
      this.afterimages.push({
        x: fromX,
        y: fromY,
        facing,
        rank,
        heroClass,
        theme,
        tintColor: `rgba(${v.r4MidRgb}, 0.54)`,
        startTime: t,
        durationMs: 280,
      });
      this.spawnBurst(fromX, fromY, v.s3Star, 5, 'star');
    } else if (rank === 5) {
      this.afterimages.push({
        x: fromX,
        y: fromY,
        facing,
        rank,
        heroClass,
        theme,
        tintColor: `rgba(${v.r5MidRgb}, 0.65)`,
        startTime: t,
        durationMs: 320,
      });
      this.afterimages.push({
        x: (fromX + toX) * 0.5,
        y: (fromY + toY) * 0.5,
        facing,
        rank,
        heroClass,
        theme,
        tintColor: `rgba(${v.r5Ring2Rgb}, 0.45)`,
        startTime: t + 25,
        durationMs: 260,
      });
      this.spawnBurst(fromX, fromY, v.s5Wave, 6, 'diamond');
      this.spawnBurst(fromX, fromY, v.s5Edge, 3, 'star');
    }
  }

  /** Start the requestAnimationFrame rendering loop. */
  public start(): void {
    if (this.running || typeof requestAnimationFrame === 'undefined') return;
    this.running = true;
    const loop = (ts: number) => {
      if (!this.running) return;
      this.render(ts);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  /** Stop the requestAnimationFrame loop. */
  public stop(): void {
    this.running = false;
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public destroy(): void {
    this.stop();
  }

  // ============================================================================
  // VISUAL JUICE / GAME EVENT HOOKS
  // ============================================================================

  public addFloatingText(
    x: number,
    y: number,
    text: string,
    color: string = '#f3ead8',
    durationMs: number = 980,
    scale: number = 1
  ): void {
    const t = now();
    const overlap = this.popups.filter(
      (p) => Math.abs(p.x - x) < 0.5 && Math.abs(p.y - y) < 0.8 && t - p.startTime < 280
    ).length;
    this.popups.push({
      x,
      y: y - overlap * 0.42,
      text,
      color,
      startTime: t,
      durationMs,
      scale,
    });
  }

  public triggerHitFlash(
    x: number,
    y: number,
    durationMs: number = 175,
    color: string = '#ffffff'
  ): void {
    this.hitFlashes.push({
      x,
      y,
      startTime: now(),
      durationMs,
      color,
    });
  }

  public triggerSlash(
    toX: number,
    toY: number,
    fromX?: number,
    fromY?: number,
    isBoss: boolean = false,
    heroRank?: HeroRank,
    heroClass?: HeroClassId
  ): void {
    let angle = -Math.PI / 4;
    if (fromX !== undefined && fromY !== undefined) {
      const dx = toX - fromX;
      const dy = toY - fromY;
      if (dx !== 0 || dy !== 0) {
        angle = Math.atan2(dy, dx);
      }
    }
    const rank = heroRank ?? this.getActiveHeroRank();
    const cls = heroClass ?? this.getActiveHeroClass();
    const baseDur = rank >= 4 ? 320 : rank >= 2 ? 250 : 195;
    this.slashes.push({
      x: toX,
      y: toY,
      angle,
      rank,
      heroClass: cls,
      startTime: now(),
      durationMs: isBoss ? baseDur + 70 : baseDur,
      isBoss,
    });
  }

  public triggerCrossFlare(x: number, y: number): void {
    const t = now();
    const s = this.getScale();
    this.crossFlares.push({ x, y, startTime: t, durationMs: 360 });
    this.shockwaves.push({
      x,
      y,
      color: '#e6f5ff',
      startRadius: this.tileSize * 0.12,
      endRadius: this.tileSize * 0.72,
      lineWidth: 2.5 * s,
      startTime: t,
      durationMs: 320,
    });
    this.spawnBurst(x, y, '#ffffff', 10, 'star');
    this.addFloatingText(x, y - 0.35, '✝ 圣光2×', '#e0f7ff', 1050, 1.05);
  }

  public triggerRankAscension(
    x: number,
    y: number,
    rank: HeroRank,
    color?: string
  ): void {
    const t = now();
    const s = this.getScale();
    const accent = color ?? HERO_RANKS[clampRank(rank)]?.accentColor ?? '#f5c449';

    // Tall translucent energy light pillar descending from top of canvas onto Hero
    this.ascensionPillars.push({
      x,
      y,
      rank: clampRank(rank),
      color: accent,
      startTime: t,
      durationMs: 980,
    });

    // Double expanding concentric shockwave rings
    this.shockwaves.push({
      x,
      y,
      color: accent,
      startRadius: this.tileSize * 0.15,
      endRadius: this.tileSize * 2.1,
      lineWidth: 4 * s,
      startTime: t,
      durationMs: 620,
    });
    this.shockwaves.push({
      x,
      y,
      color: '#fff8d6',
      startRadius: this.tileSize * 0.12,
      endRadius: this.tileSize * 1.55,
      lineWidth: 2.5 * s,
      startTime: t,
      durationMs: 560,
      delayMs: 110,
    });

    // 36 radial star & ember burst particles
    this.spawnRadialBurst(x, y, accent, 20, 130, 620, 'star');
    this.spawnRadialBurst(x, y, '#fff7cc', 16, 95, 540, 'diamond');

    // Subtle screen flash in rank color + heroic shake
    this.screenFlashes.push({
      color: accent,
      maxAlpha: 0.25,
      startTime: t,
      durationMs: 420,
    });
    this.triggerShake(5, 240);
  }

  public triggerLevelUp(x: number, y: number, showText: boolean = true): void {
    const t = now();
    const s = this.getScale();
    this.shockwaves.push({
      x,
      y,
      color: '#fde047',
      startRadius: this.tileSize * 0.16,
      endRadius: this.tileSize * 1.15,
      lineWidth: 2.8 * s,
      startTime: t,
      durationMs: 440,
    });
    this.spawnRadialBurst(x, y, '#fde047', 12, 72, 460, 'star');
    if (showText) {
      this.addFloatingText(x, y - 0.3, 'LV UP!', '#fde047', 1100, 1.08);
    }
  }

  public triggerBossDefeatExplosion(x: number, y: number): void {
    const t = now();
    const s = this.getScale();
    this.shockwaves.push({
      x,
      y,
      color: '#ff962e',
      startRadius: this.tileSize * 0.15,
      endRadius: this.tileSize * 2.2,
      lineWidth: 4.5 * s,
      startTime: t,
      durationMs: 640,
    });
    this.shockwaves.push({
      x,
      y,
      color: '#fff4bd',
      startRadius: this.tileSize * 0.1,
      endRadius: this.tileSize * 1.6,
      lineWidth: 3 * s,
      startTime: t,
      durationMs: 560,
      delayMs: 100,
    });
    this.spawnRadialBurst(x, y, '#ffd15c', 18, 135, 680, 'star');
    this.spawnRadialBurst(x, y, '#ff6e33', 14, 105, 600, 'diamond');
    this.screenFlashes.push({
      color: '#ffcf70',
      maxAlpha: 0.22,
      startTime: t,
      durationMs: 320,
    });
    this.triggerShake(7, 280);
  }

  public triggerConvergeRing(x: number, y: number, color: string): void {
    const s = this.getScale();
    this.shockwaves.push({
      x,
      y,
      color,
      startRadius: this.tileSize * 0.68,
      endRadius: this.tileSize * 0.08,
      lineWidth: 2.4 * s,
      startTime: now(),
      durationMs: 280,
      converge: true,
    });
  }

  public triggerBump(direction: Direction, durationMs: number = 125): void {
    const { dx, dy } = directionDelta(direction);
    this.bump = {
      dx,
      dy,
      startTime: now(),
      durationMs,
    };
  }

  public triggerShake(intensity: number = 4, durationMs: number = 160): void {
    const t = now();
    if (
      this.shake &&
      t - this.shake.startTime < this.shake.durationMs &&
      this.shake.intensity > intensity
    ) {
      return;
    }
    this.shake = { intensity, startTime: t, durationMs };
  }

  public spawnBurst(
    gridX: number,
    gridY: number,
    color: string,
    count: number = 10,
    shape: 'square' | 'diamond' | 'star' = 'square'
  ): void {
    const t = now();
    const s = this.getScale();
    const cx = (gridX + 0.5) * this.tileSize;
    const cy = (gridY + 0.5) * this.tileSize;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = (34 + Math.random() * 68) * s;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 6 * s,
        y: cy + (Math.random() - 0.5) * 6 * s,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18 * s,
        size: (2 + Math.floor(Math.random() * 2.5)) * s,
        color,
        startTime: t,
        durationMs: 320 + Math.random() * 220,
        gravity: 115 * s,
        shape,
      });
    }
  }

  private spawnRadialBurst(
    gridX: number,
    gridY: number,
    color: string,
    count: number,
    maxSpeed: number,
    durationMs: number,
    shape: 'square' | 'diamond' | 'star' = 'star'
  ): void {
    const t = now();
    const s = this.getScale();
    const cx = (gridX + 0.5) * this.tileSize;
    const cy = (gridY + 0.5) * this.tileSize;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.28;
      const speed = maxSpeed * (0.45 + Math.random() * 0.65) * s;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 22 * s,
        size: (shape === 'star' ? 3.5 : 2.5 + Math.random() * 1.5) * s,
        color,
        startTime: t,
        durationMs: durationMs * (0.75 + Math.random() * 0.45),
        gravity: 55 * s,
        shape,
      });
    }
  }

  /** Shadow Bomb detonation VFX: dark-violet & molten-orange shockwave + smoke/ember burst. */
  public triggerBombExplosion(x: number, y: number): void {
    const t = now();
    const s = this.getScale();
    this.triggerHitFlash(x, y, 220, '#ff8c38');
    this.shockwaves.push({
      x,
      y,
      color: '#ff6e24',
      startRadius: this.tileSize * 0.14,
      endRadius: this.tileSize * 1.75,
      lineWidth: 4.2 * s,
      startTime: t,
      durationMs: 480,
    });
    this.shockwaves.push({
      x,
      y,
      color: '#a855f7',
      startRadius: this.tileSize * 0.1,
      endRadius: this.tileSize * 1.25,
      lineWidth: 3 * s,
      startTime: t,
      durationMs: 420,
      delayMs: 65,
    });
    this.spawnRadialBurst(x, y, '#ff7b24', 18, 125, 560, 'diamond');
    this.spawnRadialBurst(x, y, '#9b5de5', 14, 95, 520, 'star');
    this.spawnRadialBurst(x, y, '#3b2d4a', 12, 75, 480, 'square');
    this.screenFlashes.push({
      color: '#ff7b29',
      maxAlpha: 0.18,
      startTime: t,
      durationMs: 240,
    });
    this.triggerShake(6.5, 220);
  }

  /** Symmetric Warp Feather VFX: twin iridescent cyan-violet mirror-sparkle pillars at origin & destination. */
  public triggerWarpEffect(from: GridPos, to: GridPos): void {
    const t = now();
    const s = this.getScale();
    for (const pt of [from, to]) {
      this.ascensionPillars.push({
        x: pt.x,
        y: pt.y,
        rank: 4,
        color: pt === from ? '#a78bfa' : '#5ce8ff',
        startTime: t,
        durationMs: 560,
      });
      this.shockwaves.push({
        x: pt.x,
        y: pt.y,
        color: pt === from ? '#a78bfa' : '#5ce8ff',
        startRadius: this.tileSize * 0.15,
        endRadius: this.tileSize * 1.35,
        lineWidth: 3 * s,
        startTime: t,
        durationMs: 440,
      });
      this.spawnRadialBurst(pt.x, pt.y, '#5ce8ff', 12, 95, 480, 'star');
      this.spawnRadialBurst(pt.x, pt.y, '#c084fc', 10, 80, 440, 'diamond');
    }
    this.screenFlashes.push({
      color: '#80e5ff',
      maxAlpha: 0.14,
      startTime: t,
      durationMs: 220,
    });
  }

  /** Pressure plate VFX: golden-emerald ripple at plate + remote gate shatter sparks. */
  public triggerPlateTriggered(platePos: GridPos, gatePositions: GridPos[]): void {
    const t = now();
    const s = this.getScale();
    this.shockwaves.push({
      x: platePos.x,
      y: platePos.y,
      color: '#34d399',
      startRadius: this.tileSize * 0.15,
      endRadius: this.tileSize * 1.25,
      lineWidth: 3 * s,
      startTime: t,
      durationMs: 440,
    });
    this.spawnBurst(platePos.x, platePos.y, '#fde047', 10, 'star');

    for (const gp of gatePositions) {
      this.triggerHitFlash(gp.x, gp.y, 260, '#a7f3d0');
      this.shockwaves.push({
        x: gp.x,
        y: gp.y,
        color: '#34d399',
        startRadius: this.tileSize * 0.12,
        endRadius: this.tileSize * 1.35,
        lineWidth: 3.2 * s,
        startTime: t,
        durationMs: 480,
        delayMs: 70,
      });
      this.spawnBurst(gp.x, gp.y, '#34d399', 14, 'star');
      this.spawnBurst(gp.x, gp.y, '#94a3b8', 10, 'square');
    }
    this.triggerShake(3.5, 160);
  }

  public triggerVisualFeedback(fx: VisualFeedback): void {
    if (fx.floatingText) {
      this.addFloatingText(
        fx.floatingText.x,
        fx.floatingText.y,
        fx.floatingText.text,
        fx.floatingText.color
      );
    }
    if (fx.hitFlash) {
      this.triggerHitFlash(fx.hitFlash.x, fx.hitFlash.y);
    }
    if (fx.screenShake) {
      this.triggerShake(fx.screenShake.intensity, fx.screenShake.durationMs);
    }
    if (fx.bombExplosion) {
      this.triggerBombExplosion(fx.bombExplosion.x, fx.bombExplosion.y);
    }
    if (fx.warpEffect) {
      this.triggerWarpEffect(fx.warpEffect.from, fx.warpEffect.to);
    }
    if (fx.plateTriggered) {
      this.triggerPlateTriggered(
        fx.plateTriggered.platePos,
        fx.plateTriggered.gatePositions
      );
    }
    if (fx.specialFx) {
      if (fx.specialFx.type === 'rank_ascension') {
        this.triggerRankAscension(
          fx.specialFx.x,
          fx.specialFx.y,
          fx.specialFx.rank,
          fx.specialFx.color
        );
      } else if (fx.specialFx.type === 'level_up') {
        // Only draw our own "LV UP!" if floatingText wasn't already provided on the same fx
        this.triggerLevelUp(
          fx.specialFx.x,
          fx.specialFx.y,
          !fx.floatingText
        );
      }
    }
  }

  /**
   * Automatically translates `GameEvent[]` from `GameEngine` into tiered VFX:
   * 6-rank slashes, cross flares, boss explosions, rank ascension pillars,
   * level-up rings, pickup converge rings, bomb/warp/plate/hazard VFX, particles, and camera shake.
   */
  public handleEvents(events: readonly GameEvent[], state?: GameState): void {
    const activeState = state ?? this.state;
    const heroPos = activeState?.playerPos;
    const facing = activeState?.playerFacing ?? this.lastHeroFacing;
    const currentRank = this.getActiveHeroRank(activeState);
    const currentClass = this.getActiveHeroClass(activeState);
    const s = this.getScale();

    let hasExplicitFloatingText = false;
    let triggeredAscension = false;
    let triggeredLevelUp = false;
    let triggeredBomb = false;
    let triggeredWarp = false;
    let triggeredPlate = false;
    let fxCombatRank: HeroRank | undefined;
    let fxCrossBonus = false;

    for (const ev of events) {
      if (ev.type === 'visual_fx') {
        if (ev.fx.floatingText) hasExplicitFloatingText = true;
        if (ev.fx.heroRank !== undefined) fxCombatRank = ev.fx.heroRank;
        if (ev.fx.hasCrossBonus) fxCrossBonus = true;
        if (ev.fx.specialFx?.type === 'rank_ascension') triggeredAscension = true;
        if (ev.fx.specialFx?.type === 'level_up') triggeredLevelUp = true;
        if (ev.fx.bombExplosion) triggeredBomb = true;
        if (ev.fx.warpEffect) triggeredWarp = true;
        if (ev.fx.plateTriggered) triggeredPlate = true;
        this.triggerVisualFeedback(ev.fx);
      }
    }

    for (const ev of events) {
      switch (ev.type) {
        case 'combat_win': {
          const rank = ev.heroRank ?? fxCombatRank ?? currentRank;
          const hasCross = Boolean(ev.hasCrossBonus ?? fxCrossBonus);

          this.triggerSlash(
            ev.pos.x,
            ev.pos.y,
            heroPos?.x,
            heroPos?.y,
            ev.isBoss,
            rank,
            currentClass
          );
          this.triggerBump(facing, 135);

          // Rank-tiered & class-flavored impact burst particles + shake
          this.spawnCombatImpactForRank(
            ev.pos.x,
            ev.pos.y,
            rank,
            ev.isBoss,
            currentClass
          );

          if (hasCross) {
            this.triggerCrossFlare(ev.pos.x, ev.pos.y);
          }

          if (ev.isBoss) {
            this.triggerBossDefeatExplosion(ev.pos.x, ev.pos.y);
          }

          // Post-kill heal visual feedback (Rank 3+ or Berserker kill leech)
          if (ev.postKillHeal && ev.postKillHeal > 0 && heroPos) {
            this.spawnBurst(heroPos.x, heroPos.y, '#4ade80', 6, 'star');
            this.addFloatingText(
              heroPos.x,
              heroPos.y - 0.15,
              `+${ev.postKillHeal} 战意`,
              '#4ade80',
              900,
              0.92
            );
          }

          if (!hasExplicitFloatingText) {
            const label = ev.damage === 0 ? '无伤!' : `-${ev.damage}`;
            const color = ev.damage === 0 ? '#4ade80' : '#f87171';
            this.addFloatingText(ev.pos.x, ev.pos.y, label, color);
          }
          break;
        }
        case 'rank_up': {
          if (!triggeredAscension && heroPos) {
            this.triggerRankAscension(
              heroPos.x,
              heroPos.y,
              ev.toRank,
              ev.rankDef.accentColor
            );
          }
          break;
        }
        case 'level_up': {
          if (!triggeredLevelUp && heroPos) {
            this.triggerLevelUp(heroPos.x, heroPos.y, !hasExplicitFloatingText);
          }
          break;
        }
        case 'combat_blocked': {
          this.triggerBump(facing, 110);
          this.triggerHitFlash(ev.pos.x, ev.pos.y, 130, 'rgba(248, 113, 113, 0.7)');
          if (!hasExplicitFloatingText) {
            const txt = ev.preview.cannotBreakDef ? '无法破防!' : '战损致命!';
            this.addFloatingText(ev.pos.x, ev.pos.y, txt, '#f87171');
          }
          break;
        }
        case 'bump_blocked':
        case 'door_locked': {
          this.triggerBump(facing, 100);
          break;
        }
        case 'plate_triggered': {
          if (!triggeredPlate) {
            this.triggerPlateTriggered(ev.pos, ev.openedGates);
          }
          break;
        }
        case 'hazard_damage': {
          const isFrost = ev.terrainDmg > 0 && ev.auraDmg === 0 && activeState?.floors[activeState.floor]?.grid[ev.pos.y]?.[ev.pos.x]?.tile === 'terrain_frost';
          const flashCol = isFrost ? '#5ce1ff' : '#ff6b4a';
          this.triggerHitFlash(ev.pos.x, ev.pos.y, 200, flashCol);
          this.spawnBurst(ev.pos.x, ev.pos.y, flashCol, 10, 'diamond');
          this.triggerShake(3.2, 130);
          if (!hasExplicitFloatingText && ev.totalDmg > 0) {
            this.addFloatingText(ev.pos.x, ev.pos.y, `-${ev.totalDmg}`, flashCol);
          }
          break;
        }
        case 'secret_revealed': {
          this.triggerBump(facing, 120);
          this.triggerHitFlash(ev.pos.x, ev.pos.y, 210, '#ffe89e');
          this.spawnBurst(ev.pos.x, ev.pos.y, '#fbbf24', 14, 'star');
          if (!hasExplicitFloatingText) {
            this.addFloatingText(ev.pos.x, ev.pos.y, '暗墙开启!', '#fbbf24');
          }
          break;
        }
        case 'wall_broken': {
          this.triggerBump(facing, 140);
          this.triggerHitFlash(ev.pos.x, ev.pos.y, 190, '#ffcf70');
          this.spawnBurst(ev.pos.x, ev.pos.y, '#9aa5b5', 16, 'square');
          this.spawnBurst(ev.pos.x, ev.pos.y, '#ffad42', 8, 'diamond');
          break;
        }
        case 'door_open': {
          this.triggerBump(facing, 100);
          const color =
            ev.doorType === 'door_blue'
              ? '#60a5fa'
              : ev.doorType === 'door_red'
                ? '#f87171'
                : ev.doorType === 'door_gate'
                  ? '#34d399'
                  : '#fbbf24';
          this.spawnBurst(ev.pos.x, ev.pos.y, color, 8, 'diamond');
          break;
        }
        case 'pickup': {
          const isGemOrEquip =
            ev.itemId.startsWith('gem_') ||
            ev.itemId.startsWith('sword_') ||
            ev.itemId.startsWith('shield_') ||
            ev.itemId === 'silver_cross' ||
            ev.itemId === 'holy_water' ||
            ev.itemId === 'charm_frost' ||
            ev.itemId === 'charm_flame' ||
            ev.itemId === 'bomb' ||
            ev.itemId === 'warp_feather';
          const color =
            ev.itemId === 'charm_frost' || ev.itemId.includes('blue') || ev.itemId.includes('frost')
              ? '#60d5ff'
              : ev.itemId === 'charm_flame' || ev.itemId.includes('red') || ev.itemId.includes('potion') || ev.itemId.includes('molten')
                ? '#f87171'
                : ev.itemId === 'bomb' || ev.itemId === 'warp_feather'
                  ? '#c084fc'
                  : ev.itemId === 'silver_cross'
                    ? '#e0f7ff'
                    : '#fde047';
          if (isGemOrEquip) {
            this.triggerConvergeRing(ev.pos.x, ev.pos.y, color);
          }
          this.spawnBurst(
            ev.pos.x,
            ev.pos.y,
            color,
            isGemOrEquip ? 12 : 8,
            isGemOrEquip ? 'star' : 'diamond'
          );
          break;
        }
        case 'item_used': {
          if (ev.itemId === 'holy_water' && heroPos) {
            this.triggerHitFlash(heroPos.x, heroPos.y, 240, '#7de8ff');
            this.shockwaves.push({
              x: heroPos.x,
              y: heroPos.y,
              color: '#7de8ff',
              startRadius: this.tileSize * 0.15,
              endRadius: this.tileSize * 1.15,
              lineWidth: 2.5 * s,
              startTime: now(),
              durationMs: 420,
            });
            this.spawnBurst(heroPos.x, heroPos.y, '#7de8ff', 14, 'star');
            this.spawnBurst(heroPos.x, heroPos.y, '#fde047', 8, 'diamond');
          } else if (ev.itemId === 'pickaxe' && ev.pos) {
            this.spawnBurst(ev.pos.x, ev.pos.y, '#9aa5b5', 14, 'square');
          } else if (ev.itemId === 'bomb' && ev.pos && !triggeredBomb) {
            this.triggerBombExplosion(ev.pos.x, ev.pos.y);
          } else if (ev.itemId === 'warp_feather' && ev.from && ev.to && !triggeredWarp) {
            this.triggerWarpEffect(ev.from, ev.to);
          }
          break;
        }
        case 'floor_change': {
          this.glide = null;
          this.afterimages = [];
          this.floorFadeStart = now();
          if (activeState) {
            this.snapCameraToHero(activeState.playerPos);
          }
          break;
        }
        case 'undo':
        case 'save_loaded': {
          this.glide = null;
          this.afterimages = [];
          if (activeState) {
            this.snapCameraToHero(activeState.playerPos);
          }
          break;
        }
        default:
          break;
      }
    }
  }

  private spawnCombatImpactForRank(
    x: number,
    y: number,
    rank: HeroRank,
    isBoss: boolean,
    heroClass: HeroClassId = this.heroClass
  ): void {
    const t = now();
    const s = this.getScale();
    const v = getClassVfx(heroClass);
    switch (rank) {
      case 0:
        this.spawnBurst(x, y, v.s0Main, 7, 'square');
        break;
      case 1:
        this.spawnBurst(x, y, v.s1Main, 10, 'diamond');
        break;
      case 2:
        this.spawnBurst(x, y, v.s2Main, 12, 'diamond');
        this.spawnBurst(x, y, v.s2Star, 5, 'star');
        break;
      case 3:
        this.spawnRadialBurst(x, y, v.s3Main, 14, 95, 420, 'star');
        this.triggerShake(isBoss ? 6 : 3.5, 160);
        break;
      case 4:
        this.spawnRadialBurst(x, y, v.s2Main, 12, 105, 480, 'star');
        this.spawnRadialBurst(x, y, v.s3Star, 12, 85, 460, 'diamond');
        this.triggerHitFlash(x, y, 200, `rgba(${v.s4CoreRgb}, 0.85)`);
        this.triggerShake(isBoss ? 6.5 : 4, 180);
        break;
      case 5:
        this.spawnRadialBurst(x, y, v.s5Wave, 16, 130, 540, 'diamond');
        this.spawnRadialBurst(x, y, v.s5Edge, 12, 110, 500, 'star');
        this.spawnRadialBurst(x, y, v.s2Main, 10, 85, 440, 'square');
        this.shockwaves.push({
          x,
          y,
          color: v.s5Wave,
          startRadius: this.tileSize * 0.14,
          endRadius: this.tileSize * 1.15,
          lineWidth: 3.2 * s,
          startTime: t,
          durationMs: 360,
        });
        this.screenFlashes.push({
          color: v.s5Wave,
          maxAlpha: 0.14,
          startTime: t,
          durationMs: 200,
        });
        this.triggerShake(isBoss ? 7.5 : 5, 220);
        break;
    }
  }

  // ============================================================================
  // MAIN RENDER PIPELINE
  // ============================================================================

  public render(timestamp?: number): void {
    const t = timestamp ?? now();
    const dt =
      this.lastFrameTime > 0 ? Math.min(0.05, (t - this.lastFrameTime) / 1000) : 0.016;
    this.lastFrameTime = t;

    const ctx = this.ctx;
    const canvasSize = this.getLogicalSize();
    const worldSize = this.tileSize * GRID_SIZE;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    if (!this.state) {
      ctx.fillStyle = '#121014';
      ctx.fillRect(0, 0, canvasSize, canvasSize);
      ctx.restore();
      return;
    }

    const floorData = this.state.floors[this.state.floor];
    if (!floorData) {
      ctx.fillStyle = '#121014';
      ctx.fillRect(0, 0, canvasSize, canvasSize);
      ctx.restore();
      return;
    }

    const theme: ActTheme = floorData.theme ?? 'act1';
    const actPalette = ACT_PALETTES[theme] ?? ACT_PALETTES.act1;
    const animFrame: 0 | 1 = Math.floor(t / 460) % 2 === 0 ? 0 : 1;

    // Update smooth hero-follow camera in 'follow' mode
    const visualHeroPos = this.getInterpolatedHeroPos(this.state, t);
    if (!this.cameraInitialized) {
      this.snapCameraToHero(this.state.playerPos);
    } else if (this.viewMode === 'follow') {
      const target = this.computeTargetCamera(visualHeroPos);
      const lerpAlpha = 1 - Math.exp(-13 * dt);
      const dx = target.x - this.cameraX;
      const dy = target.y - this.cameraY;
      this.cameraX = Math.abs(dx) < 0.002 ? target.x : this.cameraX + dx * lerpAlpha;
      this.cameraY = Math.abs(dy) < 0.002 ? target.y : this.cameraY + dy * lerpAlpha;
    }

    const shakeOffset = this.computeShakeOffset(t);
    ctx.fillStyle = actPalette.voidBg;
    ctx.fillRect(0, 0, canvasSize, canvasSize);

    // Precompute living aura_drain hazard cells across this 17x17 floor
    const auraMap = this.computeAuraDrainMap(floorData, this.state);

    // Compute visible tile bounds for fast 60fps rendering
    const isOverview = this.viewMode === 'overview';
    const ovScale = canvasSize / worldSize;
    const minX = isOverview ? 0 : Math.max(0, Math.floor(this.cameraX) - 1);
    const maxX = isOverview
      ? GRID_SIZE - 1
      : Math.min(GRID_SIZE - 1, Math.ceil(this.cameraX + VIEWPORT_TILES));
    const minY = isOverview ? 0 : Math.max(0, Math.floor(this.cameraY) - 1);
    const maxY = isOverview
      ? GRID_SIZE - 1
      : Math.min(GRID_SIZE - 1, Math.ceil(this.cameraY + VIEWPORT_TILES));

    // ---- WORLD SPACE TRANSFORM ----
    ctx.save();
    if (isOverview) {
      ctx.translate(shakeOffset.x * ovScale, shakeOffset.y * ovScale);
      ctx.scale(ovScale, ovScale);
    } else {
      const camPxX = Math.round(this.cameraX * this.tileSize);
      const camPxY = Math.round(this.cameraY * this.tileSize);
      ctx.translate(shakeOffset.x - camPxX, shakeOffset.y - camPxY);
    }

    const lights: Array<{
      x: number;
      y: number;
      radius: number;
      color: string;
      flickerPhase: number;
      flickerAmp: number;
    }> = [];
    const monsterBadges: Array<{
      x: number;
      y: number;
      preview: CombatPreview;
    }> = [];
    const hazardTags: Array<{
      x: number;
      y: number;
      damage: number;
      kind: 'frost' | 'lava' | 'aura';
    }> = [];

    // PASS 1: Base tiles + south-wall 3D drop shadows + hazard / aura_drain halos
    for (let y = minY; y <= maxY; y++) {
      const row = floorData.grid[y];
      if (!row) continue;
      for (let x = minX; x <= maxX; x++) {
        const cell = row[x];
        if (!cell) continue;
        const px = x * this.tileSize;
        const py = y * this.tileSize;

        const sprite = this.atlas.getCanvas(cell.tile, theme, animFrame);
        if (sprite) {
          ctx.drawImage(sprite, px, py, this.tileSize, this.tileSize);
        } else {
          ctx.fillStyle = actPalette.voidBg;
          ctx.fillRect(px, py, this.tileSize, this.tileSize);
        }

        if (
          (cell.tile === 'floor' ||
            cell.tile === 'plate' ||
            cell.tile === 'plate_active' ||
            cell.tile === 'terrain_frost' ||
            cell.tile === 'terrain_lava') &&
          y > 0 &&
          floorData.grid[y - 1]?.[x] &&
          SOLID_SHADOW_CASTERS.has(floorData.grid[y - 1][x].tile)
        ) {
          const shadowH = Math.max(3, Math.round(this.tileSize * 0.11));
          const grad = ctx.createLinearGradient(px, py, px, py + shadowH);
          grad.addColorStop(0, 'rgba(0, 0, 0, 0.34)');
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(px, py, this.tileSize, shadowH);
        }

        // Hazard terrain & aura_drain visual danger cues (only when active/unmitigated)
        let terrainDmg = 0;
        let terrainKind: 'frost' | 'lava' | null = null;
        if (cell.tile === 'terrain_frost' && !this.state.player.hasFrostCharm) {
          terrainDmg = cell.terrainDamage ?? 80;
          terrainKind = 'frost';
        } else if (cell.tile === 'terrain_lava' && !this.state.player.hasFlameCharm) {
          terrainDmg = cell.terrainDamage ?? 160;
          terrainKind = 'lava';
        }
        const auraDmg = auraMap.get(`${x},${y}`) ?? 0;
        if (auraDmg > 0) {
          this.drawAuraWarningTile(ctx, px, py, t, theme);
        }
        const totalHazard = terrainDmg + auraDmg;
        if (totalHazard > 0 && !cell.monsterId && !cell.npcId) {
          hazardTags.push({
            x,
            y,
            damage: totalHazard,
            kind: auraDmg > 0 ? 'aura' : (terrainKind ?? 'lava'),
          });
        }

        if (cell.tile === 'torch_wall') {
          lights.push({
            x: px + this.tileSize * 0.5,
            y: py + this.tileSize * 0.42,
            radius: this.tileSize * 2.45,
            color: actPalette.torchLightColor,
            flickerPhase: x * 2.13 + y * 3.71,
            flickerAmp: 0.08,
          });
        } else if (cell.tile === 'lava' || cell.tile === 'terrain_lava') {
          lights.push({
            x: px + this.tileSize * 0.5,
            y: py + this.tileSize * 0.5,
            radius: this.tileSize * (cell.tile === 'terrain_lava' ? 1.25 : 1.45),
            color:
              theme === 'act2'
                ? 'rgba(56, 224, 140, 0.14)'
                : theme === 'act3'
                  ? 'rgba(82, 200, 255, 0.14)'
                  : theme === 'act5'
                    ? 'rgba(168, 118, 255, 0.16)'
                    : 'rgba(255, 112, 36, 0.16)',
            flickerPhase: x * 1.7 + y * 2.3,
            flickerAmp: 0.05,
          });
        } else if (cell.tile === 'plate' || cell.tile === 'plate_active') {
          lights.push({
            x: px + this.tileSize * 0.5,
            y: py + this.tileSize * 0.5,
            radius: this.tileSize * 1.15,
            color:
              cell.tile === 'plate_active'
                ? 'rgba(52, 211, 153, 0.2)'
                : 'rgba(230, 194, 86, 0.16)',
            flickerPhase: x * 1.3 + y,
            flickerAmp: 0.05,
          });
        } else if (cell.tile === 'stairs_up') {
          lights.push({
            x: px + this.tileSize * 0.5,
            y: py + this.tileSize * 0.4,
            radius: this.tileSize * 1.55,
            color: 'rgba(255, 224, 130, 0.15)',
            flickerPhase: 1.1,
            flickerAmp: 0.04,
          });
        }
      }
    }

    // PASS 2: Items, NPCs (incl. CC glow), Monsters (with Boss & MiniBoss thematic auras!)
    for (let y = minY; y <= maxY; y++) {
      const row = floorData.grid[y];
      if (!row) continue;
      for (let x = minX; x <= maxX; x++) {
        const cell = row[x];
        if (!cell) continue;
        const px = x * this.tileSize;
        const py = y * this.tileSize;

        if (cell.itemId) {
          this.drawEntityShadow(ctx, px, py, 0.28);
          const itemSprite = this.atlas.getCanvas(cell.itemId, theme, animFrame);
          if (itemSprite) {
            const isRelic =
              cell.itemId === 'holy_water' ||
              cell.itemId === 'silver_cross' ||
              cell.itemId === 'teleporter' ||
              cell.itemId === 'bomb' ||
              cell.itemId === 'warp_feather' ||
              cell.itemId === 'charm_frost' ||
              cell.itemId === 'charm_flame';
            const bob = isRelic
              ? Math.round(Math.sin(t * 0.005 + x + y) * (1.5 * this.getScale()))
              : 0;
            ctx.drawImage(itemSprite, px, py + bob, this.tileSize, this.tileSize);
          }
        }

        if (cell.npcId) {
          const hasLoadedHdNpc = Boolean(this.atlas.getHdDrawSource(cell.npcId));
          if (!hasLoadedHdNpc) {
            this.drawEntityShadow(ctx, px, py, 0.34);
          }
          if (
            cell.npcId === 'npc_altar_1' ||
            cell.npcId === 'npc_altar_2' ||
            cell.npcId === 'npc_altar_3' ||
            cell.npcId === 'npc_altar_4'
          ) {
            lights.push({
              x: px + this.tileSize * 0.5,
              y: py + this.tileSize * 0.38,
              radius: this.tileSize * 1.9,
              color:
                cell.npcId === 'npc_altar_2'
                  ? 'rgba(52, 232, 154, 0.22)'
                  : cell.npcId === 'npc_altar_3'
                    ? 'rgba(92, 227, 255, 0.24)'
                    : cell.npcId === 'npc_altar_4'
                      ? 'rgba(255, 112, 46, 0.25)'
                      : 'rgba(255, 196, 86, 0.22)',
              flickerPhase: x + y * 1.9,
              flickerAmp: 0.06,
            });
          } else if (cell.npcId === 'npc_princess') {
            // Warm golden-champagne sanctuary radiance around CC!
            this.drawCcSanctuaryAura(ctx, px, py, t);
            lights.push({
              x: px + this.tileSize * 0.5,
              y: py + this.tileSize * 0.5,
              radius: this.tileSize * 2.1,
              color: 'rgba(255, 224, 148, 0.26)',
              flickerPhase: 0.9,
              flickerAmp: 0.04,
            });
          } else if (cell.npcId === 'npc_fairy' || cell.npcId === 'npc_knight_spirit') {
            lights.push({
              x: px + this.tileSize * 0.5,
              y: py + this.tileSize * 0.5,
              radius: this.tileSize * 1.35,
              color: 'rgba(125, 232, 255, 0.16)',
              flickerPhase: x * 2.5,
              flickerAmp: 0.05,
            });
          }

          if (hasLoadedHdNpc) {
            const npcSize =
              cell.npcId === 'npc_princess'
                ? this.tileSize * 1.16
                : this.tileSize * 1.08;
            drawHdEntity(
              ctx,
              cell.npcId,
              px + this.tileSize * 0.5,
              py + this.tileSize * 0.93,
              npcSize,
              {
                atlas: this.atlas,
                theme,
                timeMs: t,
                phase: x * 1.17 + y * 2.03,
                anchor: 'bottom',
                shadow: true,
              }
            );
          } else {
            const npcSprite = this.atlas.getCanvas(cell.npcId, theme, animFrame);
            if (npcSprite) {
              ctx.drawImage(npcSprite, px, py, this.tileSize, this.tileSize);
            }
          }
        }

        if (cell.monsterId) {
          const isBoss = this.atlas.isBossSprite(cell.monsterId);
          const isMiniBoss = this.atlas.isMiniBossSprite(cell.monsterId);
          const hasLoadedHdMonster = Boolean(
            this.atlas.getHdDrawSource(cell.monsterId)
          );
          if (isBoss) {
            this.drawBossAura(ctx, px, py, t, cell.monsterId);
            lights.push({
              x: px + this.tileSize * 0.5,
              y: py + this.tileSize * 0.5,
              radius: this.tileSize * 2.35,
              color:
                cell.monsterId === 'boss_skeleton_captain'
                  ? 'rgba(92, 242, 155, 0.22)'
                  : cell.monsterId === 'boss_blood_lord'
                    ? 'rgba(235, 52, 72, 0.25)'
                    : cell.monsterId === 'boss_frost_dragon_knight'
                      ? 'rgba(86, 212, 255, 0.26)'
                      : cell.monsterId === 'boss_primordial_shadow'
                        ? 'rgba(255, 92, 66, 0.28)'
                        : 'rgba(240, 178, 56, 0.24)',
              flickerPhase: 0.4,
              flickerAmp: 0.08,
            });
          } else if (isMiniBoss) {
            this.drawMiniBossAura(ctx, px, py, t, cell.monsterId);
            lights.push({
              x: px + this.tileSize * 0.5,
              y: py + this.tileSize * 0.5,
              radius: this.tileSize * 1.65,
              color: 'rgba(245, 168, 72, 0.18)',
              flickerPhase: x * 1.1,
              flickerAmp: 0.06,
            });
          } else if (!hasLoadedHdMonster) {
            this.drawEntityShadow(ctx, px, py, 0.36);
          }

          if (hasLoadedHdMonster) {
            const monSize = isBoss
              ? this.tileSize * 1.22
              : isMiniBoss
                ? this.tileSize * 1.14
                : this.tileSize * 1.07;
            drawHdEntity(
              ctx,
              cell.monsterId,
              px + this.tileSize * 0.5,
              py + this.tileSize * 0.93,
              monSize,
              {
                atlas: this.atlas,
                theme,
                timeMs: t,
                phase: x * 1.37 + y * 2.51,
                anchor: 'bottom',
                shadow: true,
              }
            );
          } else {
            const monsterFrame: 0 | 1 =
              Math.floor((t + (x * 137 + y * 251)) / 460) % 2 === 0 ? 0 : 1;
            const monsterSprite = this.atlas.getCanvas(
              cell.monsterId,
              theme,
              monsterFrame
            );
            if (monsterSprite) {
              ctx.drawImage(monsterSprite, px, py, this.tileSize, this.tileSize);
            }
          }

          if (this.showDamageBadges) {
            const preview = this.resolveCombatPreview(cell.monsterId, this.state);
            if (preview) {
              monsterBadges.push({ x, y, preview });
            }
          }
        }
      }
    }

    // Smooth paper-HD-2D horizontal turn lerp for Hero
    const targetFlip = this.heroFacingLeft ? -1 : 1;
    const flipAlpha = 1 - Math.exp(-22 * dt);
    const flipDiff = targetFlip - this.heroFlipScale;
    this.heroFlipScale =
      Math.abs(flipDiff) < 0.02
        ? targetFlip
        : this.heroFlipScale + flipDiff * flipAlpha;

    // PASS 3: Hero Movement Afterimage Trails + Persistent Hero Rank Aura + HD-2D Hero Sprite
    this.drawAfterimages(ctx, t);
    this.drawHero(ctx, this.state, theme, animFrame, t, lights);

    // PASS 4: Hover Reticle + Symmetric Warp Feather Target Preview
    if (this.hoverTile) {
      this.drawHoverReticle(ctx, this.hoverTile.x, this.hoverTile.y, t);
    }
    if (this.warpPreview) {
      this.drawWarpPreview(ctx, floorData, this.state, t);
    }

    // PASS 5: Modern Dungeon Lighting (ambient tint + flickering radial torch pools in world space)
    this.drawWorldLighting(ctx, worldSize, lights, actPalette.ambientTint, t);

    // PASS 6: Combat, Ascension, Bomb, Warp & Plate VFX (world space)
    this.drawShockwaves(ctx, t);
    this.drawAscensionPillars(ctx, t);
    this.drawHitFlashes(ctx, t);
    this.drawSlashes(ctx, t);
    this.drawCrossFlares(ctx, t);
    this.updateAndDrawParticles(ctx, dt, t);

    // PASS 7: Crisp Live Monster Damage Badges + Hazard Warning Pills (drawn AFTER lighting!)
    if (hazardTags.length > 0) {
      for (const hz of hazardTags) {
        this.drawHazardTag(ctx, hz.x, hz.y, hz.damage, hz.kind, isOverview);
      }
    }
    if (this.showDamageBadges && monsterBadges.length > 0) {
      for (const b of monsterBadges) {
        this.drawDamageBadge(ctx, b.x, b.y, b.preview, isOverview);
      }
    }

    // PASS 8: Floating Text Popups (clamped cleanly inside visible bounds)
    const clampMinX = isOverview ? 0 : this.cameraX * this.tileSize;
    const clampMaxX = isOverview ? worldSize : (this.cameraX + VIEWPORT_TILES) * this.tileSize;
    const clampMinY = isOverview ? 0 : this.cameraY * this.tileSize;
    this.drawFloatingPopups(ctx, clampMinX, clampMaxX, clampMinY, t);

    ctx.restore(); // ---- END WORLD SPACE TRANSFORM ----

    // PASS 9 (Screen Space): Soft Viewport Vignette
    this.drawViewportVignette(ctx, canvasSize);

    // PASS 10 (Screen Space): 5-Biome Ambient Particles (embers / spores / snow / sparks / stardust)
    this.updateAndDrawEmbers(
      ctx,
      canvasSize,
      dt,
      t,
      actPalette.emberColor,
      actPalette.particleStyle
    );

    // PASS 11 (Screen Space): Screen Flashes + Subtle Floor-Transition Fade
    this.drawScreenFlashes(ctx, canvasSize, t);
    const fadeElapsed = t - this.floorFadeStart;
    if (fadeElapsed >= 0 && fadeElapsed < 220) {
      const alpha = (1 - fadeElapsed / 220) * 0.45;
      ctx.fillStyle = `rgba(10, 9, 12, ${alpha.toFixed(3)})`;
      ctx.fillRect(0, 0, canvasSize, canvasSize);
    }

    // PASS 12 (Screen Space): Interactive Corner 17x17 Pixel Minimap (or Overview return pill)
    this.drawMinimap(ctx, canvasSize, floorData, this.state, t);

    ctx.restore();
  }

  private getInterpolatedHeroPos(state: GameState, t: number): GridPos {
    if (!this.glide) return state.playerPos;
    const p = Math.min(1, (t - this.glide.startTime) / this.glide.durationMs);
    if (p >= 1) return state.playerPos;
    const ease = 1 - (1 - p) * (1 - p);
    return {
      x: this.glide.fromX + (this.glide.toX - this.glide.fromX) * ease,
      y: this.glide.fromY + (this.glide.toY - this.glide.fromY) * ease,
    };
  }

  private computeAuraDrainMap(
    floorData: FloorData,
    state: GameState
  ): Map<string, number> {
    const map = new Map<string, number>();
    if (!this.monsters) return map;
    const dirs = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ];
    for (let y = 0; y < GRID_SIZE; y++) {
      const row = floorData.grid[y];
      if (!row) continue;
      for (let x = 0; x < GRID_SIZE; x++) {
        const cell = row[x];
        if (!cell?.monsterId) continue;
        const baseDef = this.monsters[cell.monsterId];
        if (!baseDef || !baseDef.traits.includes('aura_drain')) continue;
        const effDef = getEffectiveMonster(baseDef, state.difficulty);
        const dmg = effDef.auraDamage ?? 0;
        if (dmg <= 0) continue;

        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= GRID_SIZE || ny >= GRID_SIZE) continue;
          const adj = floorData.grid[ny]?.[nx];
          if (!adj) continue;
          if (
            !WALKABLE_STEP_TILES.has(adj.tile) ||
            adj.monsterId ||
            adj.npcId
          ) {
            continue;
          }
          const key = `${nx},${ny}`;
          map.set(key, (map.get(key) ?? 0) + dmg);
        }
      }
    }
    return map;
  }

  private drawAuraWarningTile(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    t: number,
    theme: ActTheme
  ): void {
    const ts = this.tileSize;
    const s = this.getScale();
    const pulse = 0.5 + 0.5 * Math.sin(t * 0.006);
    const pad = Math.max(3, Math.round(3 * s));
    const isEmerald = theme === 'act2';
    const isFrost = theme === 'act3';
    const fillRgb = isEmerald
      ? '52, 232, 154'
      : isFrost
        ? '78, 212, 255'
        : '248, 72, 92';
    const strokeRgb = isEmerald
      ? '110, 255, 184'
      : isFrost
        ? '168, 240, 255'
        : '255, 118, 132';

    ctx.save();
    ctx.fillStyle = `rgba(${fillRgb}, ${(0.14 + pulse * 0.1).toFixed(3)})`;
    ctx.fillRect(px + pad, py + pad, ts - pad * 2, ts - pad * 2);

    ctx.strokeStyle = `rgba(${strokeRgb}, ${(0.45 + pulse * 0.3).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.5, 1.8 * s);
    ctx.setLineDash([6 * s, 4 * s]);
    ctx.strokeRect(px + pad, py + pad, ts - pad * 2, ts - pad * 2);
    ctx.restore();
  }

  private drawHazardTag(
    ctx: CanvasRenderingContext2D,
    gx: number,
    gy: number,
    damage: number,
    kind: 'frost' | 'lava' | 'aura',
    isOverview: boolean
  ): void {
    const label = `-${damage}`;
    const ts = this.tileSize;
    const fontSize = Math.max(
      10,
      Math.round(ts * (isOverview ? 0.28 : 0.21))
    );
    const textColor =
      kind === 'frost'
        ? '#7ce8ff'
        : kind === 'lava'
          ? '#ff9d47'
          : '#ff7b8a';
    const borderColor =
      kind === 'frost'
        ? 'rgba(92, 224, 255, 0.7)'
        : kind === 'lava'
          ? 'rgba(255, 146, 56, 0.75)'
          : 'rgba(248, 92, 114, 0.8)';

    ctx.save();
    ctx.font = `700 ${fontSize}px ui-monospace, "JetBrains Mono", Consolas, monospace`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    const measured = ctx.measureText(label);
    const padX = Math.max(3, Math.round(ts * 0.065));
    const pillH = Math.max(12, Math.round(fontSize + Math.max(4, ts * 0.06)));
    const pillW = Math.min(
      Math.round(ts * 0.9),
      Math.max(pillH, Math.ceil(measured.width) + padX * 2)
    );
    const margin = Math.max(2, Math.round(ts * 0.035));
    const pillX = Math.round(gx * ts + margin);
    const pillY = Math.round(gy * ts + margin);
    const r = Math.max(3, Math.round(ts * 0.05));

    ctx.fillStyle = 'rgba(10, 9, 14, 0.86)';
    this.traceRoundedRect(ctx, pillX, pillY, pillW, pillH, r);
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = Math.max(1, ts * 0.018);
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.fillText(label, pillX + pillW * 0.5, pillY + pillH * 0.5 + 0.5);
    ctx.restore();
  }

  private drawWarpPreview(
    ctx: CanvasRenderingContext2D,
    floorData: FloorData,
    state: GameState,
    t: number
  ): void {
    if (!this.warpPreview) return;
    const { to } = this.warpPreview;
    if (to.x < 0 || to.y < 0 || to.x >= GRID_SIZE || to.y >= GRID_SIZE) return;

    // Resolve validity cleanly if caller only passed bare GridPos
    let valid = this.warpPreview.valid;
    if (valid === undefined) {
      const destCell = floorData.grid[to.y]?.[to.x];
      valid = Boolean(
        destCell &&
          WALKABLE_STEP_TILES.has(destCell.tile) &&
          !destCell.monsterId &&
          !destCell.npcId
      );
    }

    const ts = this.tileSize;
    const s = this.getScale();
    const cx = (to.x + 0.5) * ts;
    const cy = (to.y + 0.5) * ts;
    const pulse = 0.5 + 0.5 * Math.sin(t * 0.009);

    ctx.save();

    // Subtle dashed mirror symmetry vector from Hero to destination
    const fromPos = this.warpPreview.from ?? state.playerPos;
    const fx = (fromPos.x + 0.5) * ts;
    const fy = (fromPos.y + 0.5) * ts;
    ctx.strokeStyle = valid
      ? `rgba(92, 232, 255, ${(0.3 + pulse * 0.25).toFixed(3)})`
      : `rgba(248, 113, 113, ${(0.28 + pulse * 0.22).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.5, 2 * s);
    ctx.setLineDash([8 * s, 6 * s]);
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    if (valid) {
      // Glowing emerald-gold pulsing concentric target reticle
      const grad = ctx.createRadialGradient(cx, cy, 2 * s, cx, cy, ts * 0.54);
      grad.addColorStop(0, `rgba(92, 242, 214, ${(0.38 + pulse * 0.2).toFixed(3)})`);
      grad.addColorStop(0.6, `rgba(245, 200, 76, ${(0.18 + pulse * 0.1).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 0.54, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(92, 245, 214, ${(0.75 + pulse * 0.22).toFixed(3)})`;
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.arc(cx, cy, ts * (0.34 + pulse * 0.06), 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 224, 102, ${(0.75 + pulse * 0.2).toFixed(3)})`;
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.arc(cx, cy, ts * (0.2 + (1 - pulse) * 0.04), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#fff9d6';
      drawFourPointStar(ctx, cx, cy, ts * 0.16, ts * 0.045, t * 0.0025);
      ctx.fill();
    } else {
      // Blocked destination: bold pulsing crimson X
      const pad = ts * 0.14;
      const px = to.x * ts;
      const py = to.y * ts;
      ctx.fillStyle = `rgba(239, 68, 68, ${(0.22 + pulse * 0.14).toFixed(3)})`;
      ctx.fillRect(px + pad * 0.5, py + pad * 0.5, ts - pad, ts - pad);
      ctx.strokeStyle = `rgba(248, 113, 113, ${(0.82 + pulse * 0.18).toFixed(3)})`;
      ctx.lineWidth = 3.5 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px + pad, py + pad);
      ctx.lineTo(px + ts - pad, py + ts - pad);
      ctx.moveTo(px + ts - pad, py + pad);
      ctx.lineTo(px + pad, py + ts - pad);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawMinimap(
    ctx: CanvasRenderingContext2D,
    canvasSize: number,
    floorData: FloorData,
    state: GameState,
    t: number
  ): void {
    const box = this.getMinimapRect(canvasSize);
    const pulse = 0.5 + 0.5 * Math.sin(t * 0.007);

    ctx.save();
    if (this.viewMode === 'overview') {
      // Sleek clickable top-right pill to return to 11x11 hero-follow mode
      ctx.fillStyle = 'rgba(10, 10, 16, 0.84)';
      this.traceRoundedRect(ctx, box.x, box.y, box.w, box.h, Math.round(box.h * 0.35));
      ctx.fill();
      ctx.strokeStyle = 'rgba(230, 198, 117, 0.72)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const fs = Math.max(12, Math.round(box.h * 0.44));
      ctx.font = `700 ${fs}px system-ui, -apple-system, "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f5e6c4';
      ctx.fillText('🔍 跟随 [Tab]', box.x + box.w * 0.5, box.y + box.h * 0.52);
      ctx.restore();
      return;
    }

    // Semi-transparent obsidian minimap frame with antique brass border
    const radius = Math.max(6, Math.round(box.pad * 0.9));
    ctx.fillStyle = 'rgba(9, 9, 14, 0.82)';
    this.traceRoundedRect(ctx, box.x, box.y, box.w, box.h, radius);
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 178, 92, 0.72)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const gx0 = box.x + box.pad;
    const gy0 = box.y + box.pad;
    const c = box.cell;

    for (let y = 0; y < GRID_SIZE; y++) {
      const row = floorData.grid[y];
      if (!row) continue;
      for (let x = 0; x < GRID_SIZE; x++) {
        const cell = row[x];
        if (!cell) continue;
        const cx = gx0 + x * c;
        const cy = gy0 + y * c;

        // Base terrain color (wall_cracked intentionally matches wall so secrets remain fair)
        let color = '#171b24';
        switch (cell.tile) {
          case 'void':
            color = '#09090e';
            break;
          case 'wall':
          case 'wall_cracked':
          case 'torch_wall':
            color = '#363f4f';
            break;
          case 'wall_sealed':
            color = '#755a36';
            break;
          case 'lava':
            color = '#a83318';
            break;
          case 'terrain_frost':
            color = '#3b8ec4';
            break;
          case 'terrain_lava':
            color = '#c94a1c';
            break;
          case 'plate':
            color = '#34d399';
            break;
          case 'plate_active':
            color = '#15803d';
            break;
          case 'door_yellow':
            color = '#facc15';
            break;
          case 'door_blue':
            color = '#38bdf8';
            break;
          case 'door_red':
            color = '#f87171';
            break;
          case 'door_special':
            color = '#c084fc';
            break;
          case 'door_gate':
            color = '#10b981';
            break;
          case 'stairs_up':
          case 'stairs_down':
            color = '#ffffff';
            break;
          default:
            color = '#171b24';
            break;
        }
        ctx.fillStyle = color;
        ctx.fillRect(cx, cy, c, c);

        // Entity overlays on top of tile
        if (cell.itemId) {
          ctx.fillStyle = '#fbbf24';
          const pad = Math.max(1, Math.floor(c * 0.22));
          ctx.fillRect(cx + pad, cy + pad, c - pad * 2, c - pad * 2);
        }
        if (cell.npcId) {
          ctx.fillStyle =
            cell.npcId === 'npc_princess'
              ? pulse > 0.5
                ? '#fff2b8'
                : '#ffd466'
              : '#67e8f9';
          const pad = Math.max(1, Math.floor(c * 0.16));
          ctx.fillRect(cx + pad, cy + pad, c - pad * 2, c - pad * 2);
        }
        if (cell.monsterId) {
          const isBossOrMini =
            this.atlas.isBossSprite(cell.monsterId) ||
            this.atlas.isMiniBossSprite(cell.monsterId);
          ctx.fillStyle = isBossOrMini
            ? pulse > 0.4
              ? '#ff2e4c'
              : '#ff8a98'
            : '#c24141';
          const pad = isBossOrMini ? 0 : Math.max(1, Math.floor(c * 0.22));
          ctx.fillRect(cx + pad, cy + pad, c - pad * 2, c - pad * 2);
        }
      }
    }

    // Pulsing Hero marker
    const hx = gx0 + state.playerPos.x * c;
    const hy = gy0 + state.playerPos.y * c;
    ctx.fillStyle = pulse > 0.45 ? '#5cf5ff' : '#ffe666';
    ctx.fillRect(hx, hy, c, c);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(hx + 0.5, hy + 0.5, c - 1, c - 1);

    // Crisp current 11x11 camera viewport outline inside 17x17 minimap
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(
      Math.round(gx0 + this.cameraX * c) + 0.5,
      Math.round(gy0 + this.cameraY * c) + 0.5,
      Math.round(VIEWPORT_TILES * c) - 1,
      Math.round(VIEWPORT_TILES * c) - 1
    );

    // Compact bottom caption inside minimap bezel
    const capFs = Math.max(10, Math.round(box.captionH * 0.62));
    ctx.font = `700 ${capFs}px ui-monospace, "PingFang SC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(235, 218, 178, 0.88)';
    ctx.fillText(
      '17×17 全局 [Tab]',
      box.x + box.w * 0.5,
      gy0 + GRID_SIZE * c + box.captionH * 0.56
    );

    ctx.restore();
  }

  private traceRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  private resolveCombatPreview(
    monsterId: MonsterId,
    state: GameState
  ): CombatPreview | null {
    if (this.previewResolver) {
      return this.previewResolver(monsterId, state);
    }
    if (this.monsters && this.monsters[monsterId]) {
      return calculateCombatPreview(
        state.player,
        this.monsters[monsterId]!,
        state.difficulty
      );
    }
    return null;
  }

  private drawEntityShadow(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    alpha: number
  ): void {
    const cx = px + this.tileSize * 0.5;
    const cy = py + this.tileSize * 0.86;
    ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(
      cx,
      cy,
      this.tileSize * 0.31,
      this.tileSize * 0.11,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  /** Soft warm champagne-gold shimmer aura beneath CC (`npc_princess`). */
  private drawCcSanctuaryAura(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    t: number
  ): void {
    const s = this.getScale();
    const sec = t * 0.001;
    const pulse = 0.5 + 0.5 * Math.sin(sec * 3.8);
    const cx = px + this.tileSize * 0.5;
    const footY = py + this.tileSize * 0.84;
    const moteSz = Math.max(2, Math.round(2 * s));

    ctx.save();
    const rad = this.tileSize * (0.48 + pulse * 0.06);
    const grad = ctx.createRadialGradient(cx, footY, 2 * s, cx, footY, rad);
    grad.addColorStop(0, `rgba(255, 232, 166, ${(0.42 + pulse * 0.14).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255, 212, 102, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, footY, rad, rad * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 4; i++) {
      const p = (sec * 0.55 + i * 0.25) % 1;
      const a = Math.sin(p * Math.PI) * 0.85;
      const mx = cx + Math.sin(sec * 2.1 + i * 1.6) * this.tileSize * 0.34;
      const my = footY - p * this.tileSize * 0.85;
      ctx.globalAlpha = a;
      ctx.fillStyle = i % 2 === 0 ? '#fff5cc' : '#ffd466';
      ctx.fillRect(Math.round(mx), Math.round(my), moteSz, moteSz);
    }
    ctx.restore();
  }

  /** Sleek pulsing floor aura beneath all 5 Act MiniBosses. */
  private drawMiniBossAura(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    t: number,
    monsterId: MonsterId
  ): void {
    const s = this.getScale();
    const sec = t * 0.001;
    const pulse = 0.5 + 0.5 * Math.sin(sec * 4.5);
    const cx = px + this.tileSize * 0.5;
    const footY = py + this.tileSize * 0.83;

    let ringColor = '#f5a642';
    let glowRgb = '245, 166, 66';
    if (monsterId === 'miniboss_rot_sentinel' || monsterId === 'miniboss_thorn_dryad') {
      ringColor = '#4ade80';
      glowRgb = '74, 222, 128';
    } else if (monsterId === 'miniboss_frost_alpha') {
      ringColor = '#5ce1ff';
      glowRgb = '92, 225, 255';
    } else if (monsterId === 'miniboss_forge_demon') {
      ringColor = '#ff6e24';
      glowRgb = '255, 110, 36';
    } else if (monsterId === 'miniboss_twin_warden') {
      ringColor = '#c084fc';
      glowRgb = '192, 132, 252';
    }

    ctx.save();
    const rad = this.tileSize * (0.48 + pulse * 0.05);
    const grad = ctx.createRadialGradient(cx, footY, 2 * s, cx, footY, rad);
    grad.addColorStop(0, `rgba(${glowRgb}, ${(0.32 + pulse * 0.14).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, footY, rad, rad * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(1, 0.44);
    ctx.rotate(sec * 0.85);
    ctx.strokeStyle = ringColor;
    ctx.globalAlpha = 0.55 + pulse * 0.2;
    ctx.lineWidth = 1.5 * s;
    ctx.setLineDash([5 * s, 4 * s]);
    ctx.beginPath();
    ctx.arc(0, 0, this.tileSize * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  /** Dramatic thematic floor magic rings & rising particles beneath each of the 5 Major Bosses! */
  private drawBossAura(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    t: number,
    monsterId: MonsterId
  ): void {
    const s = this.getScale();
    const sec = t * 0.001;
    const pulse = 0.5 + 0.5 * Math.sin(sec * 5.2);
    const cx = px + this.tileSize * 0.5;
    const footY = py + this.tileSize * 0.82;
    const moteSz = Math.max(2, Math.round(2 * s));

    let glowColor = 'rgba(240, 184, 64, 0.45)';
    let ringColor = '#f2c144';
    let moteColor = '#ffe48a';

    if (monsterId === 'boss_skeleton_captain') {
      glowColor = `rgba(92, 242, 155, ${(0.38 + pulse * 0.16).toFixed(3)})`;
      ringColor = '#5cf29b';
      moteColor = '#98ffbe';
    } else if (monsterId === 'boss_blood_lord') {
      glowColor = `rgba(235, 42, 68, ${(0.44 + pulse * 0.16).toFixed(3)})`;
      ringColor = '#ff3850';
      moteColor = '#ff8090';
    } else if (monsterId === 'boss_frost_dragon_knight') {
      glowColor = `rgba(72, 206, 255, ${(0.46 + pulse * 0.16).toFixed(3)})`;
      ringColor = '#66e3ff';
      moteColor = '#e6fcff';
    } else if (monsterId === 'boss_false_demon_king') {
      glowColor = `rgba(245, 162, 48, ${(0.42 + pulse * 0.16).toFixed(3)})`;
      ringColor = '#f5b842';
      moteColor = '#ff8a38';
    } else if (monsterId === 'boss_primordial_shadow') {
      glowColor = `rgba(248, 68, 56, ${(0.5 + pulse * 0.18).toFixed(3)})`;
      ringColor = '#ffad33';
      moteColor = '#ff4d42';
    }

    ctx.save();
    const radius = this.tileSize * (0.56 + pulse * 0.07);
    const grad = ctx.createRadialGradient(cx, footY, 2 * s, cx, footY, radius);
    grad.addColorStop(0, glowColor);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, footY, radius, radius * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rotating thematic boss magic circle
    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(1, 0.45);
    ctx.rotate(sec * (monsterId === 'boss_primordial_shadow' ? -1.4 : 0.95));
    ctx.strokeStyle = ringColor;
    ctx.globalAlpha = 0.62 + pulse * 0.22;
    ctx.lineWidth = 1.8 * s;
    ctx.setLineDash([6 * s, 4 * s]);
    ctx.beginPath();
    ctx.arc(0, 0, this.tileSize * 0.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (
      monsterId === 'boss_primordial_shadow' ||
      monsterId === 'boss_frost_dragon_knight'
    ) {
      // Secondary counter-spinning inner sovereign ring
      ctx.rotate(sec * 2.8);
      ctx.strokeStyle =
        monsterId === 'boss_frost_dragon_knight' ? '#b3f0ff' : '#ff3842';
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.arc(0, 0, this.tileSize * 0.34, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Rising thematic boss wisps / embers
    const moteCount = monsterId === 'boss_primordial_shadow' ? 6 : 4;
    for (let i = 0; i < moteCount; i++) {
      const p = (sec * 0.65 + i / moteCount) % 1;
      const a = Math.sin(p * Math.PI) * 0.85;
      const mx = cx + Math.sin(sec * 2.6 + i * 1.9) * this.tileSize * 0.4;
      const my = footY - p * this.tileSize * 0.9;
      ctx.globalAlpha = a;
      ctx.fillStyle = moteColor;
      ctx.fillRect(Math.round(mx), Math.round(my), moteSz, moteSz);
    }

    // Occasional crackling arc on 30F Frost Dragon Knight & 50F Final Boss
    if (
      (monsterId === 'boss_primordial_shadow' ||
        monsterId === 'boss_frost_dragon_knight') &&
      Math.sin(sec * 17) > 0.72
    ) {
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle =
        monsterId === 'boss_frost_dragon_knight' ? '#c4f5ff' : '#ffe280';
      ctx.lineWidth = 1.4 * s;
      const side = Math.sin(sec * 11) > 0 ? 1 : -1;
      const lx = cx + side * this.tileSize * 0.34;
      ctx.beginPath();
      ctx.moveTo(lx, py + this.tileSize * 0.2);
      ctx.lineTo(lx + side * 4 * s, py + this.tileSize * 0.42);
      ctx.lineTo(lx - side * 3 * s, py + this.tileSize * 0.6);
      ctx.lineTo(lx + side * 2 * s, py + this.tileSize * 0.8);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.afterimages.length === 0) return;
    ctx.save();
    this.afterimages = this.afterimages.filter((ghost) => {
      const elapsed = t - ghost.startTime;
      if (elapsed < 0) return true;
      const p = elapsed / ghost.durationMs;
      if (p >= 1) return false;

      const px = Math.round(ghost.x * this.tileSize);
      const py = Math.round(ghost.y * this.tileSize);
      const alpha = (1 - p) * (1 - p) * 0.5;
      const ghostKey = `hero_${ghost.facing}`;
      const hasHd = Boolean(
        this.atlas.getHdDrawSource(ghostKey, ghost.rank, ghost.heroClass)
      );

      ctx.save();
      ctx.globalAlpha = alpha;
      // Subtle colored silhouette glow behind afterimage
      ctx.fillStyle = ghost.tintColor;
      ctx.beginPath();
      ctx.ellipse(
        px + this.tileSize * 0.5,
        py + this.tileSize * 0.55,
        this.tileSize * 0.34,
        this.tileSize * 0.38,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      if (hasHd) {
        const ghostSize = this.tileSize * (ghost.rank >= 4 ? 1.18 : 1.1);
        const flipX =
          ghost.facing === 'left'
            ? true
            : ghost.facing === 'right'
              ? false
              : this.heroFacingLeft;
        drawHdEntity(
          ctx,
          ghostKey,
          px + this.tileSize * 0.5,
          py + this.tileSize * 0.94,
          ghostSize,
          {
            atlas: this.atlas,
            theme: ghost.theme,
            gearTier: ghost.rank,
            heroClass: ghost.heroClass,
            flipX,
            shadow: false,
            anchor: 'bottom',
            noMotion: true,
          }
        );
      } else {
        const sprite = this.atlas.getCanvas(
          ghostKey,
          ghost.theme,
          0,
          ghost.rank,
          ghost.heroClass
        );
        if (!sprite) {
          ctx.restore();
          return false;
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sprite, px, py, this.tileSize, this.tileSize);
      }
      ctx.restore();
      return true;
    });
    ctx.restore();
  }

  private drawHero(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    theme: ActTheme,
    animFrame: 0 | 1,
    t: number,
    lights: Array<{
      x: number;
      y: number;
      radius: number;
      color: string;
      flickerPhase: number;
      flickerAmp: number;
    }>
  ): void {
    let hx = state.playerPos.x;
    let hy = state.playerPos.y;

    if (this.glide) {
      const p = Math.min(1, (t - this.glide.startTime) / this.glide.durationMs);
      if (p >= 1) {
        this.glide = null;
      } else {
        const ease = 1 - (1 - p) * (1 - p);
        hx = this.glide.fromX + (this.glide.toX - this.glide.fromX) * ease;
        hy = this.glide.fromY + (this.glide.toY - this.glide.fromY) * ease;
      }
    }

    let bumpX = 0;
    let bumpY = 0;
    if (this.bump) {
      const p = (t - this.bump.startTime) / this.bump.durationMs;
      if (p >= 1) {
        this.bump = null;
      } else {
        const wave = Math.sin(p * Math.PI);
        const dist = this.tileSize * 0.16 * wave;
        bumpX = this.bump.dx * dist;
        bumpY = this.bump.dy * dist;
      }
    }

    const px = Math.round(hx * this.tileSize + bumpX);
    const py = Math.round(hy * this.tileSize + bumpY);
    const cx = px + this.tileSize * 0.5;
    const cy = py + this.tileSize * 0.5;

    const heroRank = this.getActiveHeroRank(state);
    const heroClass = this.getActiveHeroClass(state);
    const v = getClassVfx(heroClass);

    // Dynamic Hero lantern / rank & class radiance light pool
    const lanternColor =
      heroRank === 5
        ? `rgba(${v.r5MidRgb}, 0.26)`
        : heroRank === 4
          ? `rgba(${v.r4MidRgb}, 0.24)`
          : heroRank === 3
            ? `rgba(${v.r3Rgb}, 0.21)`
            : heroRank === 2
              ? `rgba(${v.r2CoreRgb}, 0.18)`
              : heroClass === 'berserker'
                ? 'rgba(255, 168, 130, 0.16)'
                : heroClass === 'arcanist'
                  ? 'rgba(130, 232, 224, 0.16)'
                  : 'rgba(255, 206, 130, 0.15)';

    lights.push({
      x: cx,
      y: cy,
      radius: this.tileSize * (2.25 + heroRank * 0.16),
      color: lanternColor,
      flickerPhase: 0.7,
      flickerAmp: 0.035,
    });

    // Persistent Hero Rank & Class floor aura / rotating magic circles / sparks
    renderHeroAura(ctx, heroRank, t, cx, cy, this.tileSize, heroClass);

    const heroKey = `hero_${state.playerFacing}`;
    const hasLoadedHdHero = Boolean(
      this.atlas.getHdDrawSource(heroKey, heroRank, heroClass)
    );
    if (hasLoadedHdHero) {
      const heroSize = this.tileSize * (heroRank >= 4 ? 1.2 : 1.12);
      drawHdEntity(
        ctx,
        heroKey,
        cx,
        py + this.tileSize * 0.94,
        heroSize,
        {
          atlas: this.atlas,
          theme,
          gearTier: heroRank,
          heroClass,
          flipScaleX: this.heroFlipScale,
          timeMs: t,
          phase: 0.4,
          anchor: 'bottom',
          shadow: true,
        }
      );
      return;
    }

    // Fallback: Crisp 24x24 Rank & Class Hero Sprite
    const heroSprite = this.atlas.getCanvas(
      heroKey,
      theme,
      animFrame,
      heroRank,
      heroClass
    );
    if (heroSprite) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(heroSprite, px, py, this.tileSize, this.tileSize);
    }
  }

  private drawHoverReticle(
    ctx: CanvasRenderingContext2D,
    gx: number,
    gy: number,
    t: number
  ): void {
    const s = this.getScale();
    const px = gx * this.tileSize;
    const py = gy * this.tileSize;
    const ts = this.tileSize;
    const pad = Math.max(2, Math.round(2 * s));
    const corner = Math.max(6, Math.round(ts * 0.2));
    const pulse = 0.55 + 0.35 * Math.sin(t * 0.008);

    ctx.save();
    ctx.strokeStyle = `rgba(232, 192, 102, ${pulse.toFixed(3)})`;
    ctx.lineWidth = Math.max(2, Math.round(2 * s));
    ctx.beginPath();
    ctx.moveTo(px + pad, py + corner);
    ctx.lineTo(px + pad, py + pad);
    ctx.lineTo(px + corner, py + pad);
    ctx.moveTo(px + ts - corner, py + pad);
    ctx.lineTo(px + ts - pad, py + pad);
    ctx.lineTo(px + ts - pad, py + corner);
    ctx.moveTo(px + ts - pad, py + ts - corner);
    ctx.lineTo(px + ts - pad, py + ts - pad);
    ctx.lineTo(px + ts - corner, py + ts - pad);
    ctx.moveTo(px + corner, py + ts - pad);
    ctx.lineTo(px + pad, py + ts - pad);
    ctx.lineTo(px + pad, py + ts - corner);
    ctx.stroke();
    ctx.restore();
  }

  private drawWorldLighting(
    ctx: CanvasRenderingContext2D,
    worldSize: number,
    lights: Array<{
      x: number;
      y: number;
      radius: number;
      color: string;
      flickerPhase: number;
      flickerAmp: number;
    }>,
    ambientTint: string,
    t: number
  ): void {
    ctx.save();
    ctx.fillStyle = ambientTint;
    ctx.fillRect(0, 0, worldSize, worldSize);

    ctx.globalCompositeOperation = 'lighter';
    const sec = t * 0.001;
    for (const light of lights) {
      const flicker =
        1 +
        Math.sin(sec * 6.8 + light.flickerPhase) * light.flickerAmp +
        Math.sin(sec * 13.7 + light.flickerPhase * 1.7) * (light.flickerAmp * 0.45);
      const r = light.radius * flicker;
      const grad = ctx.createRadialGradient(light.x, light.y, 1, light.x, light.y, r);
      grad.addColorStop(0, light.color);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(light.x, light.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawViewportVignette(
    ctx: CanvasRenderingContext2D,
    canvasSize: number
  ): void {
    ctx.save();
    const cx = canvasSize * 0.5;
    const cy = canvasSize * 0.5;
    const vignette = ctx.createRadialGradient(
      cx,
      cy,
      canvasSize * 0.35,
      cx,
      cy,
      canvasSize * 0.74
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(6, 5, 9, 0.34)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, canvasSize, canvasSize);
    ctx.restore();
  }

  /** 5-Biome ambient particle engine: warm embers, emerald spores, falling snow, volcanic sparks, golden stardust. */
  private updateAndDrawEmbers(
    ctx: CanvasRenderingContext2D,
    size: number,
    dt: number,
    t: number,
    color: string,
    style: BiomeParticleStyle = 'ember'
  ): void {
    const s = this.getScale();
    const sec = t * 0.001;
    ctx.save();
    ctx.fillStyle = color;

    for (const e of this.embers) {
      if (style === 'snow') {
        // Gently falling snow crystals
        e.y += e.speedY * 0.95 * dt;
        if (e.y > 1.02) e.y = -0.02;
      } else if (style === 'spore') {
        // Soft slowly drifting emerald spores
        e.y -= e.speedY * 0.45 * dt;
        if (e.y < -0.02) e.y = 1.02;
      } else if (style === 'spark') {
        // Energetic volcanic sparks rising briskly
        e.y -= e.speedY * 1.65 * dt;
        if (e.y < -0.02) e.y = 1.02;
      } else if (style === 'stardust') {
        // Slow drifting golden celestial dust
        e.y -= e.speedY * 0.55 * dt;
        e.x = (e.x + 0.004 * dt) % 1;
        if (e.y < -0.02) e.y = 1.02;
      } else {
        // Classic Act 1 warm torch embers
        e.y -= e.speedY * dt;
        if (e.y < -0.02) e.y = 1.02;
      }

      const swayMult = style === 'snow' ? 2.1 : style === 'spore' ? 1.8 : 1;
      const x =
        (e.x + Math.sin(sec * 1.4 + e.driftPhase) * e.driftAmp * swayMult) * size;
      const y = e.y * size;
      const shimmer = 0.55 + 0.45 * Math.sin(sec * 4.2 + e.driftPhase);
      const sz = Math.max(1.5, e.size * s);
      ctx.globalAlpha = e.alpha * shimmer;

      if (style === 'stardust') {
        drawFourPointStar(ctx, x, y, sz * 1.4, sz * 0.45, sec + e.driftPhase);
        ctx.fill();
      } else if (style === 'snow') {
        ctx.beginPath();
        ctx.arc(x, y, sz * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else if (style === 'spore') {
        ctx.beginPath();
        ctx.arc(x, y, sz * 0.72, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(Math.round(x), Math.round(y), sz, sz);
      }
    }
    ctx.restore();
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.shockwaves.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    this.shockwaves = this.shockwaves.filter((w) => {
      const elapsed = t - w.startTime - (w.delayMs ?? 0);
      if (elapsed < 0) return true;
      const p = elapsed / w.durationMs;
      if (p >= 1) return false;

      const ease = w.converge ? p * p : 1 - (1 - p) * (1 - p);
      const radius = w.startRadius + (w.endRadius - w.startRadius) * ease;
      const alpha = w.converge ? Math.sin(p * Math.PI) * 0.85 : (1 - p) * 0.88;

      const cx = (w.x + 0.5) * this.tileSize;
      const cy = (w.y + 0.5) * this.tileSize;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.strokeStyle = w.color;
      ctx.lineWidth = Math.max(1, w.lineWidth * (1 - p * 0.5));
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1, radius), 0, Math.PI * 2);
      ctx.stroke();
      return true;
    });
    ctx.restore();
  }

  private drawAscensionPillars(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.ascensionPillars.length === 0) return;
    const s = this.getScale();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    this.ascensionPillars = this.ascensionPillars.filter((pillar) => {
      const p = (t - pillar.startTime) / pillar.durationMs;
      if (p >= 1) return false;

      const cx = (pillar.x + 0.5) * this.tileSize;
      const footY = (pillar.y + 0.88) * this.tileSize;
      // Fast descent in first 18%, hold glow, graceful narrow fade-out
      const descend = Math.min(1, p / 0.16);
      const alpha = p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8);
      const halfW = this.tileSize * (0.72 * (1 - p * 0.55));
      const beamTop = Math.max(0, footY - this.tileSize * 5.5);
      const beamH = (footY - beamTop) * descend;

      const grad = ctx.createLinearGradient(cx - halfW, 0, cx + halfW, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.28, pillar.color);
      grad.addColorStop(0.5, '#ffffff');
      grad.addColorStop(0.72, pillar.color);
      grad.addColorStop(1, 'rgba(255,255,255,0)');

      ctx.globalAlpha = alpha * 0.72;
      ctx.fillStyle = grad;
      ctx.fillRect(cx - halfW, beamTop, halfW * 2, beamH);

      // Radiant floor flare at the Hero's feet
      const floorR = this.tileSize * (0.95 * (1 - p * 0.2));
      const floorGrad = ctx.createRadialGradient(cx, footY, 2 * s, cx, footY, floorR);
      floorGrad.addColorStop(0, '#ffffff');
      floorGrad.addColorStop(0.45, pillar.color);
      floorGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = floorGrad;
      ctx.beginPath();
      ctx.ellipse(cx, footY, floorR, floorR * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      return true;
    });
    ctx.restore();
  }

  private drawHitFlashes(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.hitFlashes.length === 0) return;
    const pad = Math.max(2, Math.round(2 * this.getScale()));
    ctx.save();
    this.hitFlashes = this.hitFlashes.filter((f) => {
      const p = (t - f.startTime) / f.durationMs;
      if (p >= 1) return false;
      const alpha = (1 - p) * 0.8;
      const px = f.x * this.tileSize;
      const py = f.y * this.tileSize;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = f.color;
      ctx.fillRect(px + pad, py + pad, this.tileSize - pad * 2, this.tileSize - pad * 2);
      return true;
    });
    ctx.restore();
  }

  private drawSlashes(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.slashes.length === 0) return;
    this.slashes = this.slashes.filter((sl) => {
      const p = (t - sl.startTime) / sl.durationMs;
      if (p >= 1) return false;
      const cx = (sl.x + 0.5) * this.tileSize;
      const cy = (sl.y + 0.5) * this.tileSize;
      renderRankSlashEffect(
        ctx,
        sl.rank,
        p,
        cx,
        cy,
        this.tileSize,
        sl.angle,
        sl.heroClass
      );
      return true;
    });
  }

  private drawCrossFlares(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.crossFlares.length === 0) return;
    const s = this.getScale();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    this.crossFlares = this.crossFlares.filter((cf) => {
      const p = (t - cf.startTime) / cf.durationMs;
      if (p >= 1) return false;
      const cx = (cf.x + 0.5) * this.tileSize;
      const cy = (cf.y + 0.5) * this.tileSize;
      const fade = 1 - p * p;

      const armV = this.tileSize * (0.62 * (1 - p * 0.25));
      const armH = this.tileSize * (0.48 * (1 - p * 0.25));
      ctx.globalAlpha = fade;

      ctx.strokeStyle = 'rgba(200, 240, 255, 0.72)';
      ctx.lineWidth = 7 * s * (1 - p * 0.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy - armV);
      ctx.lineTo(cx, cy + armV * 1.15);
      ctx.moveTo(cx - armH, cy - armV * 0.15);
      ctx.lineTo(cx + armH, cy - armV * 0.15);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.moveTo(cx, cy - armV * 0.9);
      ctx.lineTo(cx, cy + armV);
      ctx.moveTo(cx - armH * 0.9, cy - armV * 0.15);
      ctx.lineTo(cx + armH * 0.9, cy - armV * 0.15);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      drawFourPointStar(ctx, cx, cy - armV * 0.15, this.tileSize * 0.34 * fade, this.tileSize * 0.08);
      ctx.fill();
      return true;
    });
    ctx.restore();
  }

  private drawScreenFlashes(
    ctx: CanvasRenderingContext2D,
    size: number,
    t: number
  ): void {
    if (this.screenFlashes.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    this.screenFlashes = this.screenFlashes.filter((sf) => {
      const p = (t - sf.startTime) / sf.durationMs;
      if (p >= 1) return false;
      ctx.globalAlpha = sf.maxAlpha * (1 - p) * (1 - p);
      ctx.fillStyle = sf.color;
      ctx.fillRect(0, 0, size, size);
      return true;
    });
    ctx.restore();
  }

  private updateAndDrawParticles(
    ctx: CanvasRenderingContext2D,
    dt: number,
    t: number
  ): void {
    if (this.particles.length === 0) return;
    ctx.save();
    this.particles = this.particles.filter((p) => {
      const progress = (t - p.startTime) / p.durationMs;
      if (progress >= 1) return false;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      ctx.globalAlpha = 1 - progress;
      ctx.fillStyle = p.color;

      if (p.shape === 'star') {
        drawFourPointStar(ctx, p.x, p.y, p.size * 1.4, p.size * 0.45, progress * 3);
        ctx.fill();
      } else if (p.shape === 'diamond') {
        const s = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s);
        ctx.lineTo(p.x + s, p.y);
        ctx.lineTo(p.x, p.y + s);
        ctx.lineTo(p.x - s, p.y);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      return true;
    });
    ctx.restore();
  }

  private drawDamageBadge(
    ctx: CanvasRenderingContext2D,
    gx: number,
    gy: number,
    preview: CombatPreview,
    isOverview: boolean = false
  ): void {
    const label = formatCompactDamageBadge(preview);
    const textColor = SEVERITY_COLORS[preview.severity];
    const borderColor = SEVERITY_BORDERS[preview.severity];

    const ts = this.tileSize;
    const fontSize = Math.max(10, Math.round(ts * (isOverview ? 0.34 : 0.27)));
    ctx.save();
    ctx.font = `700 ${fontSize}px ui-monospace, "JetBrains Mono", "Cascadia Mono", Consolas, monospace`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    const measured = ctx.measureText(label);
    const padX = Math.max(3, Math.round(ts * 0.085));
    const pillH = Math.max(13, Math.round(fontSize + Math.max(4, ts * 0.085)));
    const pillW = Math.min(
      Math.round(ts * 0.96),
      Math.max(pillH, Math.ceil(measured.width) + padX * 2)
    );

    const margin = Math.max(2, Math.round(ts * 0.03));
    const pillX = Math.round((gx + 1) * ts - pillW - margin);
    const pillY = Math.round((gy + 1) * ts - pillH - margin);
    const r = Math.max(3, Math.round(ts * 0.06));

    ctx.fillStyle = 'rgba(11, 10, 14, 0.92)';
    this.traceRoundedRect(ctx, pillX, pillY, pillW, pillH, r);
    ctx.fill();

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = Math.max(1, ts * 0.022);
    ctx.stroke();

    const textX = pillX + pillW * 0.5;
    const textY = pillY + pillH * 0.5 + Math.max(0.5, ts * 0.01);
    const shadowOff = Math.max(1, Math.round(ts * 0.02));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fillText(label, textX, textY + shadowOff);
    ctx.fillStyle = textColor;
    ctx.fillText(label, textX, textY);
    ctx.restore();
  }

  private drawFloatingPopups(
    ctx: CanvasRenderingContext2D,
    minX: number,
    maxX: number,
    minY: number,
    t: number
  ): void {
    if (this.popups.length === 0) return;
    const baseFontSize = Math.max(12, Math.round(this.tileSize * 0.29));
    const edgeMargin = Math.max(8, Math.round(this.tileSize * 0.16));
    const topPad = Math.max(14, Math.round(this.tileSize * 0.3));
    const strokeW = Math.max(3.5, Math.round(this.tileSize * 0.075));
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    this.popups = this.popups.filter((p) => {
      const progress = (t - p.startTime) / p.durationMs;
      if (progress >= 1) return false;
      const easeOut = 1 - (1 - progress) * (1 - progress);
      const rise = easeOut * this.tileSize * 0.76;
      const alpha = progress < 0.7 ? 1 : Math.max(0, 1 - (progress - 0.7) / 0.3);

      const fontSize = Math.round(baseFontSize * (p.scale ?? 1));
      ctx.font = `800 ${fontSize}px system-ui, -apple-system, "PingFang SC", "Noto Sans SC", monospace`;

      const rawX = (p.x + 0.5) * this.tileSize;
      const halfW = ctx.measureText(p.text).width * 0.5 + edgeMargin;
      const clampedX = Math.max(minX + halfW, Math.min(maxX - halfW, rawX));
      const drawY = Math.max(minY + topPad, (p.y + 0.22) * this.tileSize - rise);

      ctx.globalAlpha = alpha;
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = 'rgba(10, 9, 13, 0.92)';
      ctx.strokeText(p.text, clampedX, drawY);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, clampedX, drawY);
      return true;
    });
    ctx.restore();
  }

  private computeShakeOffset(t: number): { x: number; y: number } {
    if (!this.shake) return { x: 0, y: 0 };
    const progress = (t - this.shake.startTime) / this.shake.durationMs;
    if (progress >= 1) {
      this.shake = null;
      return { x: 0, y: 0 };
    }
    const decay = (1 - progress) * (1 - progress);
    const amp = this.shake.intensity * this.getScale() * decay;
    return {
      x: Math.round((Math.random() * 2 - 1) * amp),
      y: Math.round((Math.random() * 2 - 1) * amp),
    };
  }
}
