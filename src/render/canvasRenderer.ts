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
  GRID_SIZE,
  HERO_RANKS,
  type ActTheme,
  type BaseTileType,
  type CombatPreview,
  type CombatSeverity,
  type Direction,
  type GameEvent,
  type GameState,
  type GridPos,
  type HeroRank,
  type MonsterDef,
  type MonsterId,
  type VisualFeedback,
} from '../core/types';
import {
  ACT_PALETTES,
  SpriteAtlas,
  defaultSpriteAtlas,
} from './pixelSprites';

export type CombatPreviewResolver = (
  monsterId: MonsterId,
  state: GameState
) => CombatPreview | null;

export interface CanvasRendererOptions {
  /** Logical pixels per tile (default 48 => 528x528 logical canvas: exact 3x of 16x16 & exact 2x of 24x24). */
  tileSize?: number;
  /** Whether to show live monster damage badges (default true). */
  showDamageBadges?: boolean;
  /** Custom SpriteAtlas instance (defaults to shared defaultSpriteAtlas). */
  atlas?: SpriteAtlas;
  /** Optional monster dictionary for built-in combat preview computation. */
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

// ============================================================================
// STANDALONE EXPORTED LIVE VFX HELPERS (USED BY RENDERER & EXTERNAL PREVIEWS)
// ============================================================================

/**
 * Renders the persistent Hero Rank Aura beneath/around the Hero at `(cx, cy)`.
 * Can be called directly by external showcases or previews.
 */
export function renderHeroAura(
  ctx: CanvasRenderingContext2D,
  rank: HeroRank | number,
  timeMs: number,
  cx: number,
  cy: number,
  tileSize: number
): void {
  const r = clampRank(rank);
  const sec = timeMs * 0.001;
  const footY = cy + tileSize * 0.34;
  const pulse = 0.5 + 0.5 * Math.sin(sec * 4.2);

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

  // Rank 1 (铁壁守卫): subtle cool steel glint rim + occasional rising steel spark
  if (r === 1) {
    const grad = ctx.createRadialGradient(
      cx,
      footY,
      1,
      cx,
      footY,
      tileSize * 0.42
    );
    grad.addColorStop(0, `rgba(203, 213, 225, ${(0.22 + pulse * 0.08).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(203, 213, 225, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, footY, tileSize * 0.42, tileSize * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle glinting steel mote
    const phase = (sec * 0.85) % 1;
    const sparkAlpha = Math.sin(phase * Math.PI) * 0.7;
    if (sparkAlpha > 0.05) {
      const sx = cx + Math.sin(sec * 1.9) * tileSize * 0.26;
      const sy = footY - phase * tileSize * 0.65;
      ctx.fillStyle = `rgba(226, 238, 250, ${sparkAlpha.toFixed(3)})`;
      ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
    }
    ctx.restore();
    return;
  }

  // Rank 2 (秘银破魔者): cool cyan-blue frost aura + orbiting/rising frost sparks
  if (r === 2) {
    const rad = tileSize * (0.46 + pulse * 0.05);
    const grad = ctx.createRadialGradient(cx, footY, 2, cx, footY, rad);
    grad.addColorStop(0, `rgba(92, 196, 255, ${(0.34 + pulse * 0.1).toFixed(3)})`);
    grad.addColorStop(0.65, 'rgba(56, 189, 248, 0.12)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, footY, rad, rad * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp frost-cyan rim ellipse
    ctx.strokeStyle = `rgba(140, 232, 255, ${(0.36 + pulse * 0.16).toFixed(3)})`;
    ctx.lineWidth = 1.25;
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

    // 3 rising cyan frost sparks
    for (let i = 0; i < 3; i++) {
      const p = (sec * 0.65 + i * 0.333) % 1;
      const a = Math.sin(p * Math.PI) * 0.85;
      const sx = cx + Math.cos(sec * 2.4 + i * 2.1) * tileSize * 0.34;
      const sy = footY - p * tileSize * 0.72;
      ctx.fillStyle = `rgba(186, 244, 255, ${a.toFixed(3)})`;
      ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
    }
    ctx.restore();
    return;
  }

  // Rank 3 (皇家骑士团长): rotating golden rune/crest circle on floor
  if (r === 3) {
    const rad = tileSize * 0.48;
    const grad = ctx.createRadialGradient(cx, footY, 2, cx, footY, rad);
    grad.addColorStop(0, `rgba(245, 196, 73, ${(0.34 + pulse * 0.12).toFixed(3)})`);
    grad.addColorStop(0.7, 'rgba(245, 196, 73, 0.1)');
    grad.addColorStop(1, 'rgba(245, 196, 73, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, footY, rad, rad * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(1, 0.46);
    ctx.rotate(sec * 1.15);

    const ringR = tileSize * 0.42;
    ctx.strokeStyle = `rgba(245, 196, 73, ${(0.58 + pulse * 0.2).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    // 4 cardinal golden crest diamonds
    ctx.fillStyle = '#fff3b0';
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const dx = Math.cos(ang) * ringR;
      const dy = Math.sin(ang) * ringR;
      ctx.fillRect(dx - 2, dy - 2, 4, 4);
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // Rank 4 (晨曦圣骑士): pulsing radiant golden-white divine halo + sacred seal + rising holy motes
  if (r === 4) {
    const rad = tileSize * (0.54 + pulse * 0.06);
    const grad = ctx.createRadialGradient(cx, footY, 2, cx, footY, rad);
    grad.addColorStop(0, `rgba(255, 250, 214, ${(0.44 + pulse * 0.14).toFixed(3)})`);
    grad.addColorStop(0.55, 'rgba(126, 238, 255, 0.24)');
    grad.addColorStop(1, 'rgba(126, 238, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, footY, rad, rad * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rotating sacred golden-cyan floor seal
    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(1, 0.45);
    ctx.rotate(sec * 0.9);
    const ringR = tileSize * 0.46;
    ctx.strokeStyle = `rgba(255, 230, 130, ${(0.65 + pulse * 0.2).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Inner cyan-white sacred diamond inscription
    ctx.strokeStyle = `rgba(126, 238, 255, ${(0.55 + pulse * 0.2).toFixed(3)})`;
    ctx.lineWidth = 1.3;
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

    // Soft radiant wing backlight behind Hero
    const backGrad = ctx.createRadialGradient(
      cx,
      cy - tileSize * 0.05,
      2,
      cx,
      cy - tileSize * 0.05,
      tileSize * 0.55
    );
    backGrad.addColorStop(0, `rgba(255, 248, 200, ${(0.18 + pulse * 0.08).toFixed(3)})`);
    backGrad.addColorStop(1, 'rgba(126, 238, 255, 0)');
    ctx.fillStyle = backGrad;
    ctx.beginPath();
    ctx.arc(cx, cy - tileSize * 0.05, tileSize * 0.55, 0, Math.PI * 2);
    ctx.fill();

    // 5 rising golden holy dust motes around the angelic wings
    for (let i = 0; i < 5; i++) {
      const p = (sec * 0.52 + i * 0.2) % 1;
      const a = Math.sin(p * Math.PI) * 0.9;
      const sx = cx + Math.sin(sec * 2.1 + i * 1.45) * tileSize * 0.42;
      const sy = footY - p * tileSize * 0.95;
      ctx.fillStyle =
        i % 2 === 0
          ? `rgba(255, 243, 176, ${a.toFixed(3)})`
          : `rgba(176, 245, 255, ${a.toFixed(3)})`;
      ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
    }

    ctx.restore();
    return;
  }

  // Rank 5 (微光终焉统帅): DUAL COUNTER-ROTATING EMBER-GOLD ARCANE MAGIC CIRCLES + blazing embers!
  const outerGlowR = tileSize * (0.62 + pulse * 0.07);
  const glow = ctx.createRadialGradient(cx, footY, 2, cx, footY, outerGlowR);
  glow.addColorStop(0, `rgba(255, 235, 148, ${(0.5 + pulse * 0.16).toFixed(3)})`);
  glow.addColorStop(0.5, 'rgba(255, 132, 38, 0.3)');
  glow.addColorStop(0.8, 'rgba(230, 55, 36, 0.12)');
  glow.addColorStop(1, 'rgba(230, 55, 36, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(cx, footY, outerGlowR, outerGlowR * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  // Circle 1 (Outer): clockwise volcanic crimson-gold sigil ring
  ctx.save();
  ctx.translate(cx, footY);
  ctx.scale(1, 0.46);
  ctx.rotate(sec * 1.25);
  const rOuter = tileSize * 0.53;
  ctx.strokeStyle = `rgba(255, 150, 46, ${(0.78 + pulse * 0.18).toFixed(3)})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([]);
  // 6 blazing ember nodes around outer circle
  ctx.fillStyle = '#fff5b8';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.fillRect(Math.cos(a) * rOuter - 2, Math.sin(a) * rOuter - 2, 4, 4);
  }
  ctx.restore();

  // Circle 2 (Inner): counter-rotating blazing gold hexagram ring
  ctx.save();
  ctx.translate(cx, footY);
  ctx.scale(1, 0.46);
  ctx.rotate(-sec * 1.65);
  const rInner = tileSize * 0.36;
  ctx.strokeStyle = `rgba(255, 224, 112, ${(0.75 + pulse * 0.2).toFixed(3)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, rInner, 0, Math.PI * 2);
  ctx.stroke();

  // Inner counter-rotating arcane triangle
  ctx.strokeStyle = 'rgba(255, 92, 46, 0.72)';
  ctx.lineWidth = 1.3;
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

  // 7 continuously rising blazing ember sparks
  for (let i = 0; i < 7; i++) {
    const p = (sec * 0.78 + i * 0.143) % 1;
    const a = Math.sin(p * Math.PI) * 0.95;
    const sx = cx + Math.sin(sec * 3.1 + i * 1.15) * tileSize * 0.46;
    const sy = footY - p * tileSize * 1.05;
    const sz = i % 3 === 0 ? 3 : 2;
    ctx.fillStyle =
      i % 3 === 0
        ? `rgba(255, 245, 180, ${a.toFixed(3)})`
        : i % 3 === 1
          ? `rgba(255, 150, 46, ${a.toFixed(3)})`
          : `rgba(235, 68, 42, ${a.toFixed(3)})`;
    ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
  }

  ctx.restore();
}

/**
 * Renders the 6-Tier Rank Weapon Slash & Impact VFX at `(cx, cy)` for normalized `progress` (0..1).
 * Exported standalone so showcase/preview canvases can render the exact same live combat VFX.
 */
export function renderRankSlashEffect(
  ctx: CanvasRenderingContext2D,
  rank: HeroRank | number,
  progress: number,
  cx: number,
  cy: number,
  tileSize: number,
  angle: number = -Math.PI / 4
): void {
  const p = Math.max(0, Math.min(1, progress));
  const r = clampRank(rank);
  const fade = 1 - p * p;

  ctx.save();

  // Rank 0 (白铁斜斩): quick crisp iron diagonal slash arc
  if (r === 0) {
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.globalAlpha = fade;
    const rad = tileSize * 0.42;
    const startA = -Math.PI * 0.45 + p * 0.35;
    const endA = startA + Math.PI * (0.78 - p * 0.42);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, rad, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.88, startA + 0.1, endA - 0.08);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Rank 1 (钢银弧光斩): gleaming steel crescent arc + metallic sparks
  if (r === 1) {
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.globalAlpha = fade;
    const rad = tileSize * 0.48;
    const startA = -Math.PI * 0.52 + p * 0.35;
    const endA = startA + Math.PI * (0.92 - p * 0.45);
    ctx.lineCap = 'round';

    ctx.strokeStyle = 'rgba(203, 213, 225, 0.5)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, rad, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = '#e2edf8';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, rad, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.9, startA + 0.12, endA - 0.1);
    ctx.stroke();

    // Metallic glint ticks
    const tipX = Math.cos(endA) * rad;
    const tipY = Math.sin(endA) * rad;
    ctx.fillStyle = '#fff7d6';
    drawFourPointStar(ctx, tipX, tipY, 6 * (1 - p * 0.5), 1.8);
    ctx.fill();

    ctx.restore();
    return;
  }

  // Rank 2 (苍蓝月牙剑气): wide ice-cyan crescent sword-wave + frost crystal glints
  if (r === 2) {
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.globalAlpha = fade;
    const rad = tileSize * (0.5 + p * 0.14);
    const startA = -Math.PI * 0.62 + p * 0.25;
    const endA = startA + Math.PI * (1.1 - p * 0.38);
    ctx.lineCap = 'round';

    // Outer icy cyan bloom
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 11 * (1 - p * 0.35);
    ctx.beginPath();
    ctx.arc(0, 0, rad, startA, endA);
    ctx.stroke();

    // Vivid sky-cyan sword wave
    ctx.strokeStyle = '#5cc4ff';
    ctx.lineWidth = 5 * (1 - p * 0.25);
    ctx.beginPath();
    ctx.arc(0, 0, rad, startA, endA);
    ctx.stroke();

    // Razor white ice edge
    ctx.strokeStyle = '#effcff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.93, startA + 0.1, endA - 0.08);
    ctx.stroke();

    // Frost diamond sparkles along arc
    for (let i = 0; i < 3; i++) {
      const a = startA + ((endA - startA) * (i + 0.5)) / 3;
      const sx = Math.cos(a) * (rad + 4 * p);
      const sy = Math.sin(a) * (rad + 4 * p);
      ctx.fillStyle = '#d6f8ff';
      drawFourPointStar(ctx, sx, sy, 5 * (1 - p * 0.4), 1.6, p * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // Rank 3 (黄金十字双斩): golden double X-cross slash + expanding shockwave ring
  if (r === 3) {
    const len = tileSize * (0.48 + p * 0.14);
    ctx.globalAlpha = fade;

    // Expanding golden ring
    ctx.strokeStyle = `rgba(245, 196, 73, ${(0.65 * (1 - p)).toFixed(3)})`;
    ctx.lineWidth = 2.4 * (1 - p * 0.5);
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * (0.18 + p * 0.48), 0, Math.PI * 2);
    ctx.stroke();

    // Cross Blade 1 (\) & Cross Blade 2 (/)
    const slashes = [
      { a: Math.PI / 4, phase: Math.min(1, p * 1.4) },
      { a: -Math.PI / 4, phase: Math.max(0, Math.min(1, (p - 0.14) * 1.4)) },
    ];
    for (const s of slashes) {
      if (s.phase <= 0) continue;
      const curLen = len * Math.sin(Math.min(1, s.phase * 1.25) * (Math.PI / 2));
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(s.a);

      // Outer gold glow
      ctx.strokeStyle = 'rgba(245, 196, 73, 0.55)';
      ctx.lineWidth = 9 * (1 - p * 0.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-curLen, 0);
      ctx.lineTo(curLen, 0);
      ctx.stroke();

      // Core royal gold
      ctx.strokeStyle = '#ffd966';
      ctx.lineWidth = 4.2 * (1 - p * 0.4);
      ctx.beginPath();
      ctx.moveTo(-curLen, 0);
      ctx.lineTo(curLen, 0);
      ctx.stroke();

      // White hot core
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-curLen * 0.82, 0);
      ctx.lineTo(curLen * 0.82, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Center golden impact star
    ctx.fillStyle = '#fff8cf';
    drawFourPointStar(ctx, cx, cy, tileSize * 0.24 * (1 - p * 0.5), tileSize * 0.06, p * 0.8);
    ctx.fill();

    ctx.restore();
    return;
  }

  // Rank 4 (圣光十字审判): heavenly golden-cyan pillar of light + 4-point star flare!
  if (r === 4) {
    const beamFade = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8;
    const beamW = tileSize * (0.52 * (1 - p * 0.45));
    const pillarTop = cy - tileSize * 2.4;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Heavenly vertical light column descending onto monster tile
    const colGrad = ctx.createLinearGradient(cx - beamW, cy, cx + beamW, cy);
    colGrad.addColorStop(0, 'rgba(126, 238, 255, 0)');
    colGrad.addColorStop(0.28, `rgba(126, 238, 255, ${(0.45 * beamFade).toFixed(3)})`);
    colGrad.addColorStop(0.5, `rgba(255, 250, 214, ${(0.88 * beamFade).toFixed(3)})`);
    colGrad.addColorStop(0.72, `rgba(245, 203, 80, ${(0.45 * beamFade).toFixed(3)})`);
    colGrad.addColorStop(1, 'rgba(245, 203, 80, 0)');
    ctx.fillStyle = colGrad;
    ctx.fillRect(cx - beamW, pillarTop, beamW * 2, tileSize * 2.85);

    // Radiant ground holy judgment ring
    ctx.strokeStyle = `rgba(126, 238, 255, ${(0.8 * (1 - p)).toFixed(3)})`;
    ctx.lineWidth = 2.8 * (1 - p * 0.5);
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * (0.2 + p * 0.56), 0, Math.PI * 2);
    ctx.stroke();

    // Sacred horizontal + vertical cross judgment beams
    const arm = tileSize * (0.58 + p * 0.18);
    ctx.strokeStyle = `rgba(255, 240, 166, ${(0.85 * fade).toFixed(3)})`;
    ctx.lineWidth = 5 * (1 - p * 0.5);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - arm, cy);
    ctx.lineTo(cx + arm, cy);
    ctx.moveTo(cx, cy - arm * 1.1);
    ctx.lineTo(cx, cy + arm * 0.9);
    ctx.stroke();

    // Blazing 4-point celestial star flare
    ctx.fillStyle = `rgba(255, 255, 245, ${(0.95 * fade).toFixed(3)})`;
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

  // Rank 5 (终焉裂空双焰斩): colossal crimson-gold dual ember cleave + fiery shockwave ring!
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Scorched crimson-gold radial impact flash
  const blastR = tileSize * (0.35 + p * 0.65);
  const blastGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, blastR);
  blastGrad.addColorStop(0, `rgba(255, 248, 200, ${(0.85 * fade).toFixed(3)})`);
  blastGrad.addColorStop(0.42, `rgba(255, 145, 42, ${(0.62 * fade).toFixed(3)})`);
  blastGrad.addColorStop(0.75, `rgba(230, 50, 36, ${(0.35 * fade).toFixed(3)})`);
  blastGrad.addColorStop(1, 'rgba(230, 50, 36, 0)');
  ctx.fillStyle = blastGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, blastR, 0, Math.PI * 2);
  ctx.fill();

  // Expanding fiery shockwave ring
  ctx.strokeStyle = `rgba(255, 166, 56, ${(0.9 * (1 - p)).toFixed(3)})`;
  ctx.lineWidth = 4 * (1 - p * 0.6);
  ctx.beginPath();
  ctx.arc(cx, cy, tileSize * (0.22 + p * 0.68), 0, Math.PI * 2);
  ctx.stroke();

  // Twin colossal crimson-gold crescent cleaves tearing an X-fissure
  for (let side = 0; side < 2; side++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle + (side === 0 ? -0.55 : 0.95));
    const arcR = tileSize * (0.58 + p * 0.18);
    const startA = -Math.PI * 0.68 + p * 0.22;
    const endA = startA + Math.PI * (1.22 - p * 0.35);
    ctx.lineCap = 'round';
    ctx.globalAlpha = fade;

    // Crimson molten fire trail
    ctx.strokeStyle = 'rgba(230, 52, 36, 0.72)';
    ctx.lineWidth = 13 * (1 - p * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, arcR, startA, endA);
    ctx.stroke();

    // Blazing ember gold wave
    ctx.strokeStyle = '#ff9d2e';
    ctx.lineWidth = 6.5 * (1 - p * 0.35);
    ctx.beginPath();
    ctx.arc(0, 0, arcR, startA, endA);
    ctx.stroke();

    // Incandescent white-gold core edge
    ctx.strokeStyle = '#fff8cf';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, arcR * 0.94, startA + 0.08, endA - 0.08);
    ctx.stroke();
    ctx.restore();
  }

  // Central blazing sovereign cross-flare
  ctx.globalAlpha = fade;
  ctx.fillStyle = '#fff8cf';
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
// MAIN CANVAS 2D RENDERER CLASS
// ============================================================================

export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private atlas: SpriteAtlas;
  private tileSize: number;
  private dpr: number = 1;
  private showDamageBadges: boolean;

  private state: GameState | null = null;
  private monsters: Partial<Record<MonsterId, MonsterDef>> | null = null;
  private previewResolver: CombatPreviewResolver | null = null;
  private hoverTile: GridPos | null = null;
  private heroRankOverride: HeroRank | null = null;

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
    this.tileSize = options.tileSize ?? 48;
    this.showDamageBadges = options.showDamageBadges ?? true;
    this.monsters = options.monsters ?? null;
    this.previewResolver = options.getCombatPreview ?? null;

    this.initAmbientEmbers();
    this.resize(this.tileSize);
  }

  private initAmbientEmbers(): void {
    let seed = 0x2f6e2b1;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    this.embers = [];
    for (let i = 0; i < 16; i++) {
      this.embers.push({
        x: rand(),
        y: rand(),
        speedY: 0.014 + rand() * 0.022,
        driftPhase: rand() * Math.PI * 2,
        driftAmp: 0.008 + rand() * 0.012,
        size: rand() > 0.65 ? 2 : 1.5,
        alpha: 0.25 + rand() * 0.4,
      });
    }
  }

  /** Configure logical tile size and crisp DPR backing buffer. */
  public resize(tileSize?: number): void {
    if (tileSize !== undefined && tileSize > 0) {
      this.tileSize = Math.round(tileSize);
    }
    const logicalSize = this.tileSize * GRID_SIZE;
    this.dpr =
      typeof window !== 'undefined'
        ? Math.min(2, Math.max(1, window.devicePixelRatio || 1))
        : 1;

    const targetW = Math.round(logicalSize * this.dpr);
    const targetH = Math.round(logicalSize * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  public getLogicalSize(): number {
    return this.tileSize * GRID_SIZE;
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
   * onto 11x11 dungeon grid coordinates `{ x, y }`, or `null` if outside bounds.
   */
  public canvasPointToGrid(clientX: number, clientY: number): GridPos | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    if (relX < 0 || relY < 0 || relX >= rect.width || relY >= rect.height) {
      return null;
    }
    const gx = Math.floor((relX / rect.width) * GRID_SIZE);
    const gy = Math.floor((relY / rect.height) * GRID_SIZE);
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
    const rank = this.getActiveHeroRank(state);
    const floorData = state.floors[state.floor];
    const theme: ActTheme = floorData?.theme ?? 'act1';

    if (this.lastFloorRendered !== null && this.lastFloorRendered !== state.floor) {
      // Snap cleanly on floor transition + trigger atmospheric floor fade
      this.glide = null;
      this.afterimages = [];
      this.floorFadeStart = t;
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
        // Spawn Rank movement afterimage trails (Rank 2 ice-cyan, Rank 4 divine light, Rank 5 blazing ember!)
        this.spawnStepTrail(
          this.lastHeroPos.x,
          this.lastHeroPos.y,
          state.playerPos.x,
          state.playerPos.y,
          state.playerFacing,
          rank,
          theme,
          t
        );
      } else if (dist > 1) {
        this.glide = null;
      }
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
    theme: ActTheme,
    t: number
  ): void {
    if (rank === 2) {
      this.afterimages.push({
        x: fromX,
        y: fromY,
        facing,
        rank,
        theme,
        tintColor: 'rgba(92, 196, 255, 0.52)',
        startTime: t,
        durationMs: 240,
      });
      this.spawnBurst(fromX, fromY, '#80e5ff', 4, 'diamond');
    } else if (rank === 4) {
      this.afterimages.push({
        x: fromX,
        y: fromY,
        facing,
        rank,
        theme,
        tintColor: 'rgba(198, 248, 255, 0.56)',
        startTime: t,
        durationMs: 280,
      });
      this.spawnBurst(fromX, fromY, '#fff3b0', 5, 'star');
    } else if (rank === 5) {
      // Twin blazing ember-gold flame afterimages + fiery trail sparks!
      this.afterimages.push({
        x: fromX,
        y: fromY,
        facing,
        rank,
        theme,
        tintColor: 'rgba(255, 138, 38, 0.65)',
        startTime: t,
        durationMs: 320,
      });
      this.afterimages.push({
        x: (fromX + toX) * 0.5,
        y: (fromY + toY) * 0.5,
        facing,
        rank,
        theme,
        tintColor: 'rgba(255, 224, 112, 0.45)',
        startTime: t + 25,
        durationMs: 260,
      });
      this.spawnBurst(fromX, fromY, '#ff962e', 6, 'diamond');
      this.spawnBurst(fromX, fromY, '#fff099', 3, 'star');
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
    heroRank?: HeroRank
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
    const baseDur = rank >= 4 ? 320 : rank >= 2 ? 250 : 195;
    this.slashes.push({
      x: toX,
      y: toY,
      angle,
      rank,
      startTime: now(),
      durationMs: isBoss ? baseDur + 70 : baseDur,
      isBoss,
    });
  }

  public triggerCrossFlare(x: number, y: number): void {
    const t = now();
    this.crossFlares.push({ x, y, startTime: t, durationMs: 360 });
    this.shockwaves.push({
      x,
      y,
      color: '#e6f5ff',
      startRadius: this.tileSize * 0.12,
      endRadius: this.tileSize * 0.72,
      lineWidth: 2.5,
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
      lineWidth: 4,
      startTime: t,
      durationMs: 620,
    });
    this.shockwaves.push({
      x,
      y,
      color: '#fff8d6',
      startRadius: this.tileSize * 0.12,
      endRadius: this.tileSize * 1.55,
      lineWidth: 2.5,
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
    this.shockwaves.push({
      x,
      y,
      color: '#fde047',
      startRadius: this.tileSize * 0.16,
      endRadius: this.tileSize * 1.15,
      lineWidth: 2.8,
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
    this.shockwaves.push({
      x,
      y,
      color: '#ff962e',
      startRadius: this.tileSize * 0.15,
      endRadius: this.tileSize * 2.2,
      lineWidth: 4.5,
      startTime: t,
      durationMs: 640,
    });
    this.shockwaves.push({
      x,
      y,
      color: '#fff4bd',
      startRadius: this.tileSize * 0.1,
      endRadius: this.tileSize * 1.6,
      lineWidth: 3,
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
    this.shockwaves.push({
      x,
      y,
      color,
      startRadius: this.tileSize * 0.68,
      endRadius: this.tileSize * 0.08,
      lineWidth: 2.4,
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
    const cx = (gridX + 0.5) * this.tileSize;
    const cy = (gridY + 0.5) * this.tileSize;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 34 + Math.random() * 68;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 6,
        y: cy + (Math.random() - 0.5) * 6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        size: 2 + Math.floor(Math.random() * 2.5),
        color,
        startTime: t,
        durationMs: 320 + Math.random() * 220,
        gravity: 115,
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
    const cx = (gridX + 0.5) * this.tileSize;
    const cy = (gridY + 0.5) * this.tileSize;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.28;
      const speed = maxSpeed * (0.45 + Math.random() * 0.65);
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 22,
        size: shape === 'star' ? 3.5 : 2.5 + Math.random() * 1.5,
        color,
        startTime: t,
        durationMs: durationMs * (0.75 + Math.random() * 0.45),
        gravity: 55,
        shape,
      });
    }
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
   * level-up rings, pickup converge rings, particles, and camera shake.
   */
  public handleEvents(events: readonly GameEvent[], state?: GameState): void {
    const activeState = state ?? this.state;
    const heroPos = activeState?.playerPos;
    const facing = activeState?.playerFacing ?? this.lastHeroFacing;
    const currentRank = this.getActiveHeroRank(activeState);

    let hasExplicitFloatingText = false;
    let triggeredAscension = false;
    let triggeredLevelUp = false;
    let fxCombatRank: HeroRank | undefined;
    let fxCrossBonus = false;

    for (const ev of events) {
      if (ev.type === 'visual_fx') {
        if (ev.fx.floatingText) hasExplicitFloatingText = true;
        if (ev.fx.heroRank !== undefined) fxCombatRank = ev.fx.heroRank;
        if (ev.fx.hasCrossBonus) fxCrossBonus = true;
        if (ev.fx.specialFx?.type === 'rank_ascension') triggeredAscension = true;
        if (ev.fx.specialFx?.type === 'level_up') triggeredLevelUp = true;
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
            rank
          );
          this.triggerBump(facing, 135);

          // Rank-tiered impact burst particles + shake
          this.spawnCombatImpactForRank(ev.pos.x, ev.pos.y, rank, ev.isBoss);

          if (hasCross) {
            this.triggerCrossFlare(ev.pos.x, ev.pos.y);
          }

          if (ev.isBoss) {
            this.triggerBossDefeatExplosion(ev.pos.x, ev.pos.y);
          }

          // Post-kill heal visual feedback (Rank 3+)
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
            ev.itemId === 'holy_water';
          const color = ev.itemId.includes('blue')
            ? '#60a5fa'
            : ev.itemId.includes('red') || ev.itemId.includes('potion')
              ? '#f87171'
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
              lineWidth: 2.5,
              startTime: now(),
              durationMs: 420,
            });
            this.spawnBurst(heroPos.x, heroPos.y, '#7de8ff', 14, 'star');
            this.spawnBurst(heroPos.x, heroPos.y, '#fde047', 8, 'diamond');
          } else if (ev.itemId === 'pickaxe' && ev.pos) {
            this.spawnBurst(ev.pos.x, ev.pos.y, '#9aa5b5', 14, 'square');
          }
          break;
        }
        case 'floor_change': {
          this.glide = null;
          this.afterimages = [];
          this.floorFadeStart = now();
          break;
        }
        case 'undo':
        case 'save_loaded': {
          this.glide = null;
          this.afterimages = [];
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
    isBoss: boolean
  ): void {
    const t = now();
    switch (rank) {
      case 0:
        this.spawnBurst(x, y, '#cbd5e1', 7, 'square');
        break;
      case 1:
        this.spawnBurst(x, y, '#e2edf8', 10, 'diamond');
        break;
      case 2:
        this.spawnBurst(x, y, '#5cc4ff', 12, 'diamond');
        this.spawnBurst(x, y, '#e0faff', 5, 'star');
        break;
      case 3:
        this.spawnRadialBurst(x, y, '#f5c449', 14, 95, 420, 'star');
        this.triggerShake(isBoss ? 6 : 3.5, 160);
        break;
      case 4:
        this.spawnRadialBurst(x, y, '#7eeeff', 12, 105, 480, 'star');
        this.spawnRadialBurst(x, y, '#fff099', 12, 85, 460, 'diamond');
        this.triggerHitFlash(x, y, 200, 'rgba(255, 250, 214, 0.85)');
        this.triggerShake(isBoss ? 6.5 : 4, 180);
        break;
      case 5:
        this.spawnRadialBurst(x, y, '#ff962e', 16, 130, 540, 'diamond');
        this.spawnRadialBurst(x, y, '#fff3a8', 12, 110, 500, 'star');
        this.spawnRadialBurst(x, y, '#e63724', 10, 85, 440, 'square');
        this.shockwaves.push({
          x,
          y,
          color: '#ff962e',
          startRadius: this.tileSize * 0.14,
          endRadius: this.tileSize * 1.15,
          lineWidth: 3.2,
          startTime: t,
          durationMs: 360,
        });
        this.screenFlashes.push({
          color: '#ff962e',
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
    const size = this.tileSize * GRID_SIZE;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    if (!this.state) {
      ctx.fillStyle = '#121014';
      ctx.fillRect(0, 0, size, size);
      ctx.restore();
      return;
    }

    const floorData = this.state.floors[this.state.floor];
    if (!floorData) {
      ctx.fillStyle = '#121014';
      ctx.fillRect(0, 0, size, size);
      ctx.restore();
      return;
    }

    const theme: ActTheme = floorData.theme ?? 'act1';
    const actPalette = ACT_PALETTES[theme] ?? ACT_PALETTES.act1;
    const animFrame: 0 | 1 = Math.floor(t / 460) % 2 === 0 ? 0 : 1;

    const shakeOffset = this.computeShakeOffset(t);
    ctx.fillStyle = actPalette.voidBg;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(shakeOffset.x, shakeOffset.y);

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

    // PASS 1: Base tiles + south-wall 3D drop shadows
    for (let y = 0; y < GRID_SIZE; y++) {
      const row = floorData.grid[y];
      if (!row) continue;
      for (let x = 0; x < GRID_SIZE; x++) {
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
          cell.tile === 'floor' &&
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

        if (cell.tile === 'torch_wall') {
          lights.push({
            x: px + this.tileSize * 0.5,
            y: py + this.tileSize * 0.42,
            radius: this.tileSize * 2.45,
            color: actPalette.torchLightColor,
            flickerPhase: x * 2.13 + y * 3.71,
            flickerAmp: 0.08,
          });
        } else if (cell.tile === 'lava') {
          lights.push({
            x: px + this.tileSize * 0.5,
            y: py + this.tileSize * 0.5,
            radius: this.tileSize * 1.45,
            color:
              theme === 'act2'
                ? 'rgba(214, 58, 78, 0.14)'
                : 'rgba(255, 112, 36, 0.16)',
            flickerPhase: x * 1.7 + y * 2.3,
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

    // PASS 2: Items, NPCs, Monsters (with dramatic Boss thematic auras!)
    for (let y = 0; y < GRID_SIZE; y++) {
      const row = floorData.grid[y];
      if (!row) continue;
      for (let x = 0; x < GRID_SIZE; x++) {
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
              cell.itemId === 'teleporter';
            const bob = isRelic ? Math.round(Math.sin(t * 0.005 + x + y) * 1.5) : 0;
            ctx.drawImage(itemSprite, px, py + bob, this.tileSize, this.tileSize);
          }
        }

        if (cell.npcId) {
          this.drawEntityShadow(ctx, px, py, 0.34);
          if (cell.npcId === 'npc_altar_1' || cell.npcId === 'npc_altar_2') {
            lights.push({
              x: px + this.tileSize * 0.5,
              y: py + this.tileSize * 0.38,
              radius: this.tileSize * 1.9,
              color:
                cell.npcId === 'npc_altar_2'
                  ? 'rgba(72, 226, 214, 0.22)'
                  : 'rgba(255, 196, 86, 0.22)',
              flickerPhase: x + y * 1.9,
              flickerAmp: 0.06,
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

          const npcSprite = this.atlas.getCanvas(cell.npcId, theme, animFrame);
          if (npcSprite) {
            ctx.drawImage(npcSprite, px, py, this.tileSize, this.tileSize);
          }
        }

        if (cell.monsterId) {
          const isBoss = this.atlas.isBossSprite(cell.monsterId);
          if (isBoss) {
            this.drawBossAura(ctx, px, py, t, cell.monsterId);
            lights.push({
              x: px + this.tileSize * 0.5,
              y: py + this.tileSize * 0.5,
              radius: this.tileSize * 2.3,
              color:
                cell.monsterId === 'boss_skeleton_captain'
                  ? 'rgba(92, 242, 155, 0.22)'
                  : cell.monsterId === 'boss_blood_lord'
                    ? 'rgba(235, 52, 72, 0.25)'
                    : cell.monsterId === 'boss_primordial_shadow'
                      ? 'rgba(255, 92, 66, 0.28)'
                      : 'rgba(240, 178, 56, 0.24)',
              flickerPhase: 0.4,
              flickerAmp: 0.08,
            });
          } else {
            this.drawEntityShadow(ctx, px, py, 0.36);
          }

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

          if (this.showDamageBadges) {
            const preview = this.resolveCombatPreview(cell.monsterId, this.state);
            if (preview) {
              monsterBadges.push({ x, y, preview });
            }
          }
        }
      }
    }

    // PASS 3: Hero Movement Afterimage Trails + Persistent Hero Rank Aura + 24x24 Hero Sprite
    this.drawAfterimages(ctx, t);
    this.drawHero(ctx, this.state, theme, animFrame, t, lights);

    // PASS 4: Hover / Tap Reticle
    if (this.hoverTile) {
      this.drawHoverReticle(ctx, this.hoverTile.x, this.hoverTile.y, t);
    }

    // PASS 5: Modern Dungeon Lighting (flickering radial torch pools + soft vignette)
    this.drawLightingPass(ctx, size, lights, actPalette.ambientTint, t);

    // PASS 6: Ambient floating torch embers
    this.updateAndDrawEmbers(ctx, size, dt, t, actPalette.emberColor);

    // PASS 7: Combat, Ascension & Interaction VFX
    this.drawShockwaves(ctx, t);
    this.drawAscensionPillars(ctx, t);
    this.drawHitFlashes(ctx, t);
    this.drawSlashes(ctx, t);
    this.drawCrossFlares(ctx, t);
    this.updateAndDrawParticles(ctx, dt, t);
    this.drawScreenFlashes(ctx, size, t);

    // PASS 8: Crisp Live Monster Damage Badges (drawn AFTER lighting for 100% contrast!)
    if (this.showDamageBadges && monsterBadges.length > 0) {
      for (const b of monsterBadges) {
        this.drawDamageBadge(ctx, b.x, b.y, b.preview);
      }
    }

    // PASS 9: Floating Text Popups
    this.drawFloatingPopups(ctx, size, t);

    // PASS 10: Subtle floor-transition fade-in
    const fadeElapsed = t - this.floorFadeStart;
    if (fadeElapsed >= 0 && fadeElapsed < 220) {
      const alpha = (1 - fadeElapsed / 220) * 0.45;
      ctx.fillStyle = `rgba(10, 9, 12, ${alpha.toFixed(3)})`;
      ctx.fillRect(0, 0, size, size);
    }

    ctx.restore(); // undo shake
    ctx.restore();
  }

  private resolveCombatPreview(
    monsterId: MonsterId,
    state: GameState
  ): CombatPreview | null {
    if (this.previewResolver) {
      return this.previewResolver(monsterId, state);
    }
    if (this.monsters && this.monsters[monsterId]) {
      return calculateCombatPreview(state.player, this.monsters[monsterId]!);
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

  /** Dramatic thematic floor magic rings & rising particles beneath each of the 4 Bosses! */
  private drawBossAura(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    t: number,
    monsterId: MonsterId
  ): void {
    const sec = t * 0.001;
    const pulse = 0.5 + 0.5 * Math.sin(sec * 5.2);
    const cx = px + this.tileSize * 0.5;
    const footY = py + this.tileSize * 0.82;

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
    const grad = ctx.createRadialGradient(cx, footY, 2, cx, footY, radius);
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
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, this.tileSize * 0.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (monsterId === 'boss_primordial_shadow') {
      // Secondary counter-spinning inner void ring
      ctx.rotate(sec * 2.8);
      ctx.strokeStyle = '#ff3842';
      ctx.lineWidth = 1.4;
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
      ctx.fillRect(Math.round(mx), Math.round(my), 2, 2);
    }

    // Occasional crackling void-gold lightning arc on 21F Final Boss
    if (monsterId === 'boss_primordial_shadow' && Math.sin(sec * 17) > 0.72) {
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = '#ffe280';
      ctx.lineWidth = 1.4;
      const side = Math.sin(sec * 11) > 0 ? 1 : -1;
      const lx = cx + side * this.tileSize * 0.34;
      ctx.beginPath();
      ctx.moveTo(lx, py + this.tileSize * 0.2);
      ctx.lineTo(lx + side * 4, py + this.tileSize * 0.42);
      ctx.lineTo(lx - side * 3, py + this.tileSize * 0.6);
      ctx.lineTo(lx + side * 2, py + this.tileSize * 0.8);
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

      const sprite = this.atlas.getCanvas(
        `hero_${ghost.facing}`,
        ghost.theme,
        0,
        ghost.rank
      );
      if (!sprite) return false;

      const px = Math.round(ghost.x * this.tileSize);
      const py = Math.round(ghost.y * this.tileSize);
      const alpha = (1 - p) * (1 - p) * 0.52;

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
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, px, py, this.tileSize, this.tileSize);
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

    // Dynamic Hero lantern / rank radiance light pool
    lights.push({
      x: cx,
      y: cy,
      radius: this.tileSize * (2.25 + heroRank * 0.16),
      color:
        heroRank === 5
          ? 'rgba(255, 162, 66, 0.26)'
          : heroRank === 4
            ? 'rgba(170, 240, 255, 0.24)'
            : heroRank === 3
              ? 'rgba(255, 212, 110, 0.21)'
              : heroRank === 2
                ? 'rgba(110, 206, 255, 0.18)'
                : 'rgba(255, 206, 130, 0.15)',
      flickerPhase: 0.7,
      flickerAmp: 0.035,
    });

    // Persistent Hero Rank floor aura / rotating magic circles / sparks
    renderHeroAura(ctx, heroRank, t, cx, cy, this.tileSize);

    // Crisp 24x24 Rank-Specific Hero Sprite (exact 2x scale onto 48px tile!)
    const heroKey = `hero_${state.playerFacing}`;
    const heroSprite = this.atlas.getCanvas(heroKey, theme, animFrame, heroRank);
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
    const px = gx * this.tileSize;
    const py = gy * this.tileSize;
    const ts = this.tileSize;
    const corner = Math.max(6, Math.round(ts * 0.2));
    const pulse = 0.55 + 0.35 * Math.sin(t * 0.008);

    ctx.save();
    ctx.strokeStyle = `rgba(232, 192, 102, ${pulse.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 2, py + corner);
    ctx.lineTo(px + 2, py + 2);
    ctx.lineTo(px + corner, py + 2);
    ctx.moveTo(px + ts - corner, py + 2);
    ctx.lineTo(px + ts - 2, py + 2);
    ctx.lineTo(px + ts - 2, py + corner);
    ctx.moveTo(px + ts - 2, py + ts - corner);
    ctx.lineTo(px + ts - 2, py + ts - 2);
    ctx.lineTo(px + ts - corner, py + ts - 2);
    ctx.moveTo(px + corner, py + ts - 2);
    ctx.lineTo(px + 2, py + ts - 2);
    ctx.lineTo(px + 2, py + ts - corner);
    ctx.stroke();
    ctx.restore();
  }

  private drawLightingPass(
    ctx: CanvasRenderingContext2D,
    size: number,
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
    ctx.fillRect(0, 0, size, size);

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

    ctx.globalCompositeOperation = 'source-over';
    const cx = size * 0.5;
    const cy = size * 0.5;
    const vignette = ctx.createRadialGradient(
      cx,
      cy,
      size * 0.34,
      cx,
      cy,
      size * 0.74
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(6, 5, 8, 0.34)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();
  }

  private updateAndDrawEmbers(
    ctx: CanvasRenderingContext2D,
    size: number,
    dt: number,
    t: number,
    color: string
  ): void {
    const sec = t * 0.001;
    ctx.save();
    ctx.fillStyle = color;
    for (const e of this.embers) {
      e.y -= e.speedY * dt;
      if (e.y < -0.02) {
        e.y = 1.02;
      }
      const x = (e.x + Math.sin(sec * 1.4 + e.driftPhase) * e.driftAmp) * size;
      const y = e.y * size;
      const shimmer = 0.55 + 0.45 * Math.sin(sec * 4.2 + e.driftPhase);
      ctx.globalAlpha = e.alpha * shimmer;
      ctx.fillRect(Math.round(x), Math.round(y), e.size, e.size);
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
      const beamH = footY * descend;

      const grad = ctx.createLinearGradient(cx - halfW, 0, cx + halfW, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.28, pillar.color);
      grad.addColorStop(0.5, '#ffffff');
      grad.addColorStop(0.72, pillar.color);
      grad.addColorStop(1, 'rgba(255,255,255,0)');

      ctx.globalAlpha = alpha * 0.72;
      ctx.fillStyle = grad;
      ctx.fillRect(cx - halfW, 0, halfW * 2, beamH);

      // Radiant floor flare at the Hero's feet
      const floorR = this.tileSize * (0.95 * (1 - p * 0.2));
      const floorGrad = ctx.createRadialGradient(cx, footY, 2, cx, footY, floorR);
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
    ctx.save();
    this.hitFlashes = this.hitFlashes.filter((f) => {
      const p = (t - f.startTime) / f.durationMs;
      if (p >= 1) return false;
      const alpha = (1 - p) * 0.8;
      const px = f.x * this.tileSize;
      const py = f.y * this.tileSize;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = f.color;
      ctx.fillRect(px + 2, py + 2, this.tileSize - 4, this.tileSize - 4);
      return true;
    });
    ctx.restore();
  }

  private drawSlashes(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.slashes.length === 0) return;
    this.slashes = this.slashes.filter((s) => {
      const p = (t - s.startTime) / s.durationMs;
      if (p >= 1) return false;
      const cx = (s.x + 0.5) * this.tileSize;
      const cy = (s.y + 0.5) * this.tileSize;
      renderRankSlashEffect(ctx, s.rank, p, cx, cy, this.tileSize, s.angle);
      return true;
    });
  }

  private drawCrossFlares(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.crossFlares.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    this.crossFlares = this.crossFlares.filter((cf) => {
      const p = (t - cf.startTime) / cf.durationMs;
      if (p >= 1) return false;
      const cx = (cf.x + 0.5) * this.tileSize;
      const cy = (cf.y + 0.5) * this.tileSize;
      const fade = 1 - p * p;

      // Luminous silver-white 4-point holy cross flare
      const armV = this.tileSize * (0.62 * (1 - p * 0.25));
      const armH = this.tileSize * (0.48 * (1 - p * 0.25));
      ctx.globalAlpha = fade;

      ctx.strokeStyle = 'rgba(200, 240, 255, 0.72)';
      ctx.lineWidth = 7 * (1 - p * 0.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy - armV);
      ctx.lineTo(cx, cy + armV * 1.15);
      ctx.moveTo(cx - armH, cy - armV * 0.15);
      ctx.lineTo(cx + armH, cy - armV * 0.15);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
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
    preview: CombatPreview
  ): void {
    const label = formatCompactDamageBadge(preview);
    const textColor = SEVERITY_COLORS[preview.severity];
    const borderColor = SEVERITY_BORDERS[preview.severity];

    const ts = this.tileSize;
    const fontSize = Math.max(10, Math.round(ts * 0.24));
    ctx.save();
    ctx.font = `700 ${fontSize}px ui-monospace, "JetBrains Mono", "Cascadia Mono", Consolas, monospace`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    const measured = ctx.measureText(label);
    const padX = Math.max(3, Math.round(ts * 0.08));
    const pillH = Math.max(13, Math.round(fontSize + 4));
    const pillW = Math.max(pillH, Math.ceil(measured.width) + padX * 2);

    const pillX = Math.round((gx + 1) * ts - pillW - 2);
    const pillY = Math.round((gy + 1) * ts - pillH - 2);
    const r = 3;

    ctx.fillStyle = 'rgba(11, 10, 14, 0.9)';
    ctx.beginPath();
    ctx.moveTo(pillX + r, pillY);
    ctx.lineTo(pillX + pillW - r, pillY);
    ctx.quadraticCurveTo(pillX + pillW, pillY, pillX + pillW, pillY + r);
    ctx.lineTo(pillX + pillW, pillY + pillH - r);
    ctx.quadraticCurveTo(
      pillX + pillW,
      pillY + pillH,
      pillX + pillW - r,
      pillY + pillH
    );
    ctx.lineTo(pillX + r, pillY + pillH);
    ctx.quadraticCurveTo(pillX, pillY + pillH, pillX, pillY + pillH - r);
    ctx.lineTo(pillX, pillY + r);
    ctx.quadraticCurveTo(pillX, pillY, pillX + r, pillY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.stroke();

    const textX = pillX + pillW * 0.5;
    const textY = pillY + pillH * 0.5 + 0.5;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fillText(label, textX, textY + 1);
    ctx.fillStyle = textColor;
    ctx.fillText(label, textX, textY);
    ctx.restore();
  }

  private drawFloatingPopups(
    ctx: CanvasRenderingContext2D,
    canvasSize: number,
    t: number
  ): void {
    if (this.popups.length === 0) return;
    const baseFontSize = Math.max(12, Math.round(this.tileSize * 0.28));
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
      const halfW = ctx.measureText(p.text).width * 0.5 + 8;
      const clampedX = Math.max(halfW, Math.min(canvasSize - halfW, rawX));
      const drawY = Math.max(14, (p.y + 0.22) * this.tileSize - rise);

      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3.5;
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
    const amp = this.shake.intensity * decay;
    return {
      x: Math.round((Math.random() * 2 - 1) * amp),
      y: Math.round((Math.random() * 2 - 1) * amp),
    };
  }
}
