/**
 * 《微光魔塔》(Tower of Ember) — Save Manager (v4, SAVE_VERSION = 2)
 * Supports 3 manual slots (slot_1..slot_3) + floor-entry auto-save (auto_floor),
 * using localStorage in browsers and an automatic in-memory fallback in Node/Vitest.
 * Cleanly rejects incompatible v1 (11x11 21F) saves when loading or listing slots.
 */

import {
  DEFAULT_DIFFICULTY,
  DEFAULT_HERO_CLASS,
  GRID_SIZE,
  SAVE_VERSION,
  computeHeroLevel,
  computeHeroRank,
  isValidDifficulty,
  isValidHeroClass,
  type DifficultyMode,
  type GameState,
  type HeroClassId,
  type HeroRank,
  type PlayerStats,
  type SaveData,
  type SaveSlotId,
  type SaveSlotMeta,
} from './types';

export const SAVE_SLOTS: readonly SaveSlotId[] = [
  'auto_floor',
  'slot_1',
  'slot_2',
  'slot_3',
] as const;

export const MANUAL_SAVE_SLOTS: readonly SaveSlotId[] = [
  'slot_1',
  'slot_2',
  'slot_3',
] as const;

const STORAGE_PREFIX = 'mingnova_mota_v1:';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

class MemoryStorage implements StorageLike {
  private readonly store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }
}

function resolveDefaultStorage(): StorageLike {
  try {
    const ls = (globalThis as { localStorage?: StorageLike }).localStorage;
    if (ls && typeof ls.getItem === 'function' && typeof ls.setItem === 'function') {
      const probeKey = `${STORAGE_PREFIX}__probe__`;
      ls.setItem(probeKey, '1');
      ls.removeItem(probeKey);
      return ls;
    }
  } catch {
    // Fallback to in-memory storage when localStorage is unavailable or restricted
  }
  return new MemoryStorage();
}

export function cloneGameState(state: GameState): GameState {
  if (typeof structuredClone === 'function') {
    return structuredClone(state);
  }
  return JSON.parse(JSON.stringify(state)) as GameState;
}

export function normalizeGameState(state: GameState): GameState {
  const heroClass: HeroClassId = isValidHeroClass(state.player.heroClass)
    ? state.player.heroClass
    : DEFAULT_HERO_CLASS;
  const difficulty: DifficultyMode = isValidDifficulty(state.difficulty)
    ? state.difficulty
    : DEFAULT_DIFFICULTY;

  const normalizedPlayer: PlayerStats = {
    ...state.player,
    heroClass,
    bombs: typeof state.player.bombs === 'number' ? state.player.bombs : 0,
    warpFeathers:
      typeof state.player.warpFeathers === 'number'
        ? state.player.warpFeathers
        : 0,
    hasFrostCharm: Boolean(state.player.hasFrostCharm),
    hasFlameCharm: Boolean(state.player.hasFlameCharm),
  };

  const currentRank = computeHeroRank(normalizedPlayer);
  const currentLevel = computeHeroLevel(normalizedPlayer);

  const highestRankReached: HeroRank =
    typeof state.highestRankReached === 'number' &&
    state.highestRankReached >= 0 &&
    state.highestRankReached <= 5
      ? (Math.max(state.highestRankReached, currentRank) as HeroRank)
      : currentRank;

  const highestLevelReached: number =
    typeof state.highestLevelReached === 'number' &&
    state.highestLevelReached >= 1
      ? Math.max(state.highestLevelReached, currentLevel)
      : currentLevel;

  const bombsUsed =
    typeof state.bombsUsed === 'number' && state.bombsUsed >= 0
      ? state.bombsUsed
      : 0;
  const warpsUsed =
    typeof state.warpsUsed === 'number' && state.warpsUsed >= 0
      ? state.warpsUsed
      : 0;

  const normalizedEnding = state.ending
    ? {
        ...state.ending,
        heroClass: isValidHeroClass(state.ending.heroClass)
          ? state.ending.heroClass
          : heroClass,
        difficulty: isValidDifficulty(state.ending.difficulty)
          ? state.ending.difficulty
          : difficulty,
        bombsUsed:
          typeof state.ending.bombsUsed === 'number'
            ? state.ending.bombsUsed
            : bombsUsed,
        warpsUsed:
          typeof state.ending.warpsUsed === 'number'
            ? state.ending.warpsUsed
            : warpsUsed,
      }
    : null;

  return {
    ...state,
    difficulty,
    player: normalizedPlayer,
    bombsUsed,
    warpsUsed,
    ending: normalizedEnding,
    highestRankReached,
    highestLevelReached,
  };
}

export function isValidGameState(value: unknown): value is GameState {
  if (!value || typeof value !== 'object') return false;
  const s = value as Partial<GameState>;
  if (
    typeof s.floor !== 'number' ||
    typeof s.maxFloorReached !== 'number' ||
    !Array.isArray(s.visitedFloors) ||
    !s.playerPos ||
    typeof s.playerPos !== 'object' ||
    typeof s.playerPos.x !== 'number' ||
    typeof s.playerPos.y !== 'number' ||
    s.playerPos.x < 0 ||
    s.playerPos.x >= GRID_SIZE ||
    s.playerPos.y < 0 ||
    s.playerPos.y >= GRID_SIZE ||
    !s.player ||
    typeof s.player !== 'object' ||
    typeof s.player.hp !== 'number' ||
    typeof s.player.atk !== 'number' ||
    typeof s.player.def !== 'number' ||
    !s.floors ||
    typeof s.floors !== 'object' ||
    !s.storyFlags ||
    typeof s.storyFlags !== 'object'
  ) {
    return false;
  }

  // Verify active floor grid matches v4 GRID_SIZE (rejects legacy 11x11 grids cleanly)
  const activeFloor = (s.floors as Record<number, { grid?: unknown[][] }>)[
    s.floor
  ];
  if (
    !activeFloor ||
    !Array.isArray(activeFloor.grid) ||
    activeFloor.grid.length !== GRID_SIZE ||
    !Array.isArray(activeFloor.grid[0]) ||
    activeFloor.grid[0].length !== GRID_SIZE
  ) {
    return false;
  }

  return true;
}

export function serializeGameState(state: GameState): string {
  return JSON.stringify(state);
}

export function deserializeGameState(raw: string): GameState | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isValidGameState(parsed)) {
      return normalizeGameState(parsed);
    }
    return null;
  } catch {
    return null;
  }
}

export class SaveManager {
  private readonly storage: StorageLike;
  private readonly prefix: string;

  constructor(storage?: StorageLike, prefix: string = STORAGE_PREFIX) {
    this.storage = storage ?? resolveDefaultStorage();
    this.prefix = prefix;
  }

  private key(slotId: SaveSlotId): string {
    return `${this.prefix}${slotId}`;
  }

  save(slotId: SaveSlotId, state: GameState): SaveSlotMeta {
    const normalized = normalizeGameState(state);
    const floorData = normalized.floors[normalized.floor];
    const heroClass: HeroClassId =
      normalized.player.heroClass ?? DEFAULT_HERO_CLASS;
    const difficulty: DifficultyMode = normalized.difficulty;
    const meta: SaveSlotMeta = {
      slotId,
      savedAt: Date.now(),
      floor: normalized.floor,
      floorTitle: floorData?.title ?? `${normalized.floor}F`,
      hp: normalized.player.hp,
      atk: normalized.player.atk,
      def: normalized.player.def,
      gold: normalized.player.gold,
      steps: normalized.steps,
      heroClass,
      difficulty,
    };

    const payload: SaveData = {
      version: SAVE_VERSION,
      meta,
      state: normalized,
    };

    try {
      this.storage.setItem(this.key(slotId), JSON.stringify(payload));
    } catch {
      // Ignore quota errors cleanly without crashing gameplay
    }
    return meta;
  }

  load(slotId: SaveSlotId): SaveData | null {
    try {
      const raw = this.storage.getItem(this.key(slotId));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        parsed.version !== SAVE_VERSION ||
        !parsed.meta ||
        !isValidGameState(parsed.state)
      ) {
        return null;
      }
      const normalizedState = normalizeGameState(parsed.state);
      const metaHeroClass: HeroClassId = isValidHeroClass(parsed.meta.heroClass)
        ? parsed.meta.heroClass
        : (normalizedState.player.heroClass ?? DEFAULT_HERO_CLASS);
      const metaDifficulty: DifficultyMode = isValidDifficulty(
        parsed.meta.difficulty,
      )
        ? parsed.meta.difficulty
        : normalizedState.difficulty;
      return {
        version: parsed.version,
        meta: {
          ...parsed.meta,
          heroClass: metaHeroClass,
          difficulty: metaDifficulty,
        },
        state: normalizedState,
      };
    } catch {
      return null;
    }
  }

  delete(slotId: SaveSlotId): void {
    try {
      this.storage.removeItem(this.key(slotId));
    } catch {
      // Ignore storage errors
    }
  }

  hasSave(slotId: SaveSlotId): boolean {
    return this.load(slotId) !== null;
  }

  listSlots(): Record<SaveSlotId, SaveSlotMeta | null> {
    const result = {} as Record<SaveSlotId, SaveSlotMeta | null>;
    for (const slotId of SAVE_SLOTS) {
      const loaded = this.load(slotId);
      result[slotId] = loaded ? loaded.meta : null;
    }
    return result;
  }

  clearAll(): void {
    for (const slotId of SAVE_SLOTS) {
      this.delete(slotId);
    }
  }
}

export const defaultSaveManager = new SaveManager();
