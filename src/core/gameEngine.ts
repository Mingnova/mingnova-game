/**
 * 《微光魔塔》(Tower of Ember) — Core Deterministic Game State Machine (v4: 50F × 17×17)
 * Headless (zero DOM dependency) so both browser UI and Node/Vitest walkthrough tests
 * run through the exact same rules, dual-difficulty combat math, 8 monster traits,
 * 6-stage Hero Ascension, pressure plates, hazard terrains, aura drain, Shadow Bombs,
 * Symmetric Warp Feathers, BFS safe pathfinding, undo, and v2 save/load logic.
 */

import {
  buildBossBattleTranscript,
  calculateCombatPreview,
  calculateHolyWaterHeal,
  getCombatBlockedReason,
} from './combat';
import {
  SaveManager,
  cloneGameState,
  defaultSaveManager,
  deserializeGameState,
  isValidGameState,
  normalizeGameState,
  serializeGameState,
} from './saveManager';
import {
  DEFAULT_DIFFICULTY,
  DEFAULT_HERO_CLASS,
  GRID_SIZE,
  HERO_RANKS,
  computeHeroLevel,
  computeHeroRank,
  getDifficultyDef,
  getEffectiveClassNumbers,
  getEffectiveMonster,
  getEffectiveRankPostKillHeal,
  getHeroRankDef,
  getNextHeroRankProgress,
  isValidDifficulty,
  isValidHeroClass,
  type BaseTileType,
  type BossBattleTranscript,
  type CellData,
  type CellHazardSource,
  type CellStepHazard,
  type ClearGrade,
  type CombatPreview,
  type DialogueNode,
  type DifficultyDef,
  type DifficultyMode,
  type Direction,
  type EffectiveShopOption,
  type EndingId,
  type EndingResult,
  type FloorData,
  type FloorMonsterEntry,
  type FloorSummary,
  type GameActionResult,
  type GameContent,
  type GameEvent,
  type GameState,
  type GridPos,
  type HeroClassDef,
  type HeroClassId,
  type HeroRank,
  type HeroRankDef,
  type HeroRankProgress,
  type ItemId,
  type KeyInventory,
  type MonsterDef,
  type MonsterId,
  type PlayerStats,
  type SaveSlotId,
  type SaveSlotMeta,
  type ShopDefinition,
  type StateListener,
  type WarpTargetPreview,
} from './types';

export const DEFAULT_INITIAL_PLAYER: PlayerStats = {
  heroClass: DEFAULT_HERO_CLASS,
  hp: 1000,
  atk: 10,
  def: 10,
  gold: 0,
  exp: 0,
  keys: { yellow: 1, blue: 0, red: 0 },
  sword: null,
  shield: null,
  hasMonsterBook: false,
  hasTeleporter: false,
  hasSilverCross: false,
  pickaxes: 0,
  holyWaters: 0,
  bombs: 0,
  warpFeathers: 0,
  hasFrostCharm: false,
  hasFlameCharm: false,
};

export interface GameEngineOptions {
  saveManager?: SaveManager;
  autoSaveOnFloorChange?: boolean;
  /** Maximum snapshots kept for Undo (default: 10; always >= 1) */
  maxUndoSteps?: number;
  /** Starting Hero Class (default: 'paladin') */
  heroClass?: HeroClassId;
  /** Starting Difficulty Mode (default: 'classic') */
  difficulty?: DifficultyMode;
}

const DIRECTION_DELTAS: Record<Direction, GridPos> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const ALL_DIRECTIONS: readonly Direction[] = ['up', 'down', 'left', 'right'];

const DEFAULT_FROST_DAMAGE = 80;
const DEFAULT_LAVA_DAMAGE = 160;

const KEY_LABELS: Record<keyof KeyInventory, string> = {
  yellow: '黄',
  blue: '蓝',
  red: '红',
};

const ENDING_COPY: Record<EndingId, { title: string; epilogue: string }> = {
  seal: {
    title: '重铸封印 · 守护结局',
    epilogue:
      '你承接了初代骑士的遗志，以终焉圣剑与圣银之印重铸星渊高塔的千年结界。初源魔影再度沉眠于星辉之下，CC 得以安然归返人间，而你的名字作为新的守塔人被铭刻进微光史诗。',
  },
  dawn: {
    title: '斩断宿命 · 破晓结局',
    epilogue:
      '你拒绝了无尽的轮回，与 CC 并肩点燃微光圣焰，将初源魔影连同千年宿命彻底焚尽。星渊高塔在黎明的钟声中化作流光消散，你与 CC 携手迎向重获自由的破晓新纪元。',
  },
};

function isInBounds(x: number, y: number): boolean {
  return x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE;
}

function isWalkableTile(tile: BaseTileType): boolean {
  return (
    tile === 'floor' ||
    tile === 'plate' ||
    tile === 'plate_active' ||
    tile === 'terrain_frost' ||
    tile === 'terrain_lava' ||
    tile === 'stairs_up' ||
    tile === 'stairs_down'
  );
}

function getSecretKey(floor: number, x: number, y: number, cell: CellData): string {
  return cell.secretId ?? `${floor}:${x},${y}`;
}

function countTotalSecrets(floors: Record<number, FloorData>): number {
  const keys = new Set<string>();
  for (const floorData of Object.values(floors)) {
    for (let y = 0; y < floorData.grid.length; y++) {
      const row = floorData.grid[y];
      for (let x = 0; x < row.length; x++) {
        const cell = row[x];
        if (cell.tile === 'wall_cracked') {
          keys.add(getSecretKey(floorData.floor, x, y, cell));
        }
      }
    }
  }
  return keys.size;
}

function cloneFloorData(floorData: FloorData): FloorData {
  const rows = floorData.grid.length;
  const grid: CellData[][] = new Array(rows);
  for (let y = 0; y < rows; y++) {
    const srcRow = floorData.grid[y];
    const cols = srcRow.length;
    const dstRow: CellData[] = new Array(cols);
    for (let x = 0; x < cols; x++) {
      dstRow[x] = { ...srcRow[x] };
    }
    grid[y] = dstRow;
  }
  return {
    ...floorData,
    grid,
    downSpawn: { ...floorData.downSpawn },
    upSpawn: { ...floorData.upSpawn },
  };
}

function cloneFloorsMap(floorList: FloorData[]): Record<number, FloorData> {
  const map: Record<number, FloorData> = {};
  for (const floorData of floorList) {
    map[floorData.floor] = cloneFloorData(floorData);
  }
  return map;
}

function isLegacyDefaultStats(overrides?: Partial<PlayerStats>): boolean {
  if (!overrides) return false;
  return (
    overrides.heroClass === undefined &&
    overrides.hp === DEFAULT_INITIAL_PLAYER.hp &&
    overrides.atk === DEFAULT_INITIAL_PLAYER.atk &&
    overrides.def === DEFAULT_INITIAL_PLAYER.def &&
    overrides.keys?.yellow === DEFAULT_INITIAL_PLAYER.keys.yellow &&
    overrides.keys?.blue === DEFAULT_INITIAL_PLAYER.keys.blue &&
    overrides.keys?.red === DEFAULT_INITIAL_PLAYER.keys.red
  );
}

function createInitialPlayer(
  heroClass: HeroClassId,
  difficulty: DifficultyMode,
  overrides?: Partial<PlayerStats>,
  preferClassStartingStats: boolean = false,
): PlayerStats {
  const cls = getEffectiveClassNumbers(heroClass, difficulty);
  const diffDef = getDifficultyDef(difficulty);
  const startKeys: KeyInventory = {
    yellow: cls.startingStats.keys.yellow + diffDef.extraStartKeys.yellow,
    blue: cls.startingStats.keys.blue + diffDef.extraStartKeys.blue,
    red: cls.startingStats.keys.red + diffDef.extraStartKeys.red,
  };
  const classBase: PlayerStats = {
    ...DEFAULT_INITIAL_PLAYER,
    heroClass: cls.id,
    hp: cls.startingStats.hp,
    atk: cls.startingStats.atk,
    def: cls.startingStats.def,
    keys: startKeys,
  };

  if (!overrides) {
    return classBase;
  }

  if (preferClassStartingStats || isLegacyDefaultStats(overrides)) {
    const {
      hp: _hp,
      atk: _atk,
      def: _def,
      keys: _keys,
      heroClass: _heroClass,
      ...nonStatOverrides
    } = overrides;
    return {
      ...classBase,
      ...nonStatOverrides,
      heroClass: cls.id,
      keys: { ...startKeys },
    };
  }

  return {
    ...classBase,
    ...overrides,
    heroClass: cls.id,
    keys: {
      ...startKeys,
      ...(overrides.keys ?? {}),
    },
  };
}

export class GameEngine {
  private readonly content: GameContent;
  private readonly saveManager: SaveManager;
  private readonly autoSaveOnFloorChange: boolean;
  private readonly maxUndoSteps: number;
  private defaultHeroClass: HeroClassId;
  private defaultDifficulty: DifficultyMode;

  private state: GameState;
  private undoStack: GameState[] = [];
  private readonly listeners = new Set<StateListener>();

  constructor(content: GameContent, options: GameEngineOptions = {}) {
    this.content = content;
    this.saveManager = options.saveManager ?? defaultSaveManager;
    this.autoSaveOnFloorChange = options.autoSaveOnFloorChange ?? true;
    this.maxUndoSteps = Math.max(1, options.maxUndoSteps ?? 10);
    this.defaultHeroClass = isValidHeroClass(options.heroClass)
      ? options.heroClass
      : isValidHeroClass(content.initialPlayer?.heroClass)
        ? content.initialPlayer.heroClass
        : DEFAULT_HERO_CLASS;
    this.defaultDifficulty = isValidDifficulty(options.difficulty)
      ? options.difficulty
      : DEFAULT_DIFFICULTY;
    this.state = this.buildInitialState(undefined, undefined, false);
  }

  private buildInitialState(
    explicitClass?: HeroClassId,
    explicitDifficulty?: DifficultyMode,
    pureClassRun: boolean = false,
  ): GameState {
    const floors = cloneFloorsMap(this.content.floors);
    const startFloor = this.content.startFloor ?? 1;
    const startFloorData = floors[startFloor] ?? Object.values(floors)[0];
    const floorNum = startFloorData ? startFloorData.floor : startFloor;
    const startPos = startFloorData
      ? { ...startFloorData.downSpawn }
      : { x: 8, y: 14 };
    const resolvedClass: HeroClassId = isValidHeroClass(explicitClass)
      ? explicitClass
      : this.defaultHeroClass;
    const resolvedDifficulty: DifficultyMode = isValidDifficulty(
      explicitDifficulty,
    )
      ? explicitDifficulty
      : this.defaultDifficulty;

    const initialPlayer = pureClassRun
      ? createInitialPlayer(resolvedClass, resolvedDifficulty)
      : createInitialPlayer(
          resolvedClass,
          resolvedDifficulty,
          this.content.initialPlayer,
          explicitClass !== undefined || explicitDifficulty !== undefined,
        );

    return {
      floor: floorNum,
      maxFloorReached: floorNum,
      visitedFloors: [floorNum],
      playerPos: startPos,
      playerFacing: 'up',
      player: initialPlayer,
      difficulty: resolvedDifficulty,
      floors,
      storyFlags: {},
      shopCounts: {},
      shopOptionCounts: {},
      discoveredSecrets: [],
      totalSecrets: countTotalSecrets(floors),
      steps: 0,
      bombsUsed: 0,
      warpsUsed: 0,
      highestRankReached: computeHeroRank(initialPlayer),
      highestLevelReached: computeHeroLevel(initialPlayer),
      activeDialogueId: null,
      activeNpcPos: null,
      activeShopId: null,
      lastMessage: startFloorData
        ? `踏入 ${floorNum}F · ${startFloorData.title}`
        : '冒险开始',
      ending: null,
    };
  }

  // ---------------------------------------------------------------------------
  // Subscriptions & Read-Only Queries
  // ---------------------------------------------------------------------------

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(events: GameEvent[]): void {
    for (const listener of this.listeners) {
      listener(this.state, events);
    }
  }

  getState(): GameState {
    return this.state;
  }

  getContent(): GameContent {
    return this.content;
  }

  getCurrentFloor(): FloorData {
    return this.state.floors[this.state.floor];
  }

  getCell(x: number, y: number, floor: number = this.state.floor): CellData | null {
    if (!isInBounds(x, y)) return null;
    const floorData = this.state.floors[floor];
    if (!floorData) return null;
    return floorData.grid[y]?.[x] ?? null;
  }

  getMonsterDef(id: MonsterId): MonsterDef | undefined {
    return this.content.monsters[id];
  }

  getEffectiveMonsterDef(id: MonsterId): MonsterDef | undefined {
    const raw = this.content.monsters[id];
    return raw ? getEffectiveMonster(raw, this.state.difficulty) : undefined;
  }

  getItemDef(id: ItemId) {
    return this.content.items[id];
  }

  getActiveDialogue(): DialogueNode | null {
    if (!this.state.activeDialogueId) return null;
    return this.content.dialogues[this.state.activeDialogueId] ?? null;
  }

  getActiveShop(): ShopDefinition | null {
    if (!this.state.activeShopId) return null;
    return this.content.shops[this.state.activeShopId] ?? null;
  }

  getShop(shopId: string): ShopDefinition | null {
    return this.content.shops[shopId] ?? null;
  }

  getDifficulty(): DifficultyMode {
    return isValidDifficulty(this.state.difficulty)
      ? this.state.difficulty
      : DEFAULT_DIFFICULTY;
  }

  getDifficultyDef(): DifficultyDef {
    return getDifficultyDef(this.getDifficulty());
  }

  getHeroClass(): HeroClassId {
    return isValidHeroClass(this.state.player.heroClass)
      ? this.state.player.heroClass
      : DEFAULT_HERO_CLASS;
  }

  getHeroClassDef(): HeroClassDef {
    return getEffectiveClassNumbers(this.getHeroClass(), this.getDifficulty());
  }

  getHeroRank(): HeroRank {
    return computeHeroRank(this.state.player);
  }

  getHeroRankDef(): HeroRankDef {
    return getHeroRankDef(this.getHeroRank());
  }

  getHeroLevel(): number {
    return computeHeroLevel(this.state.player);
  }

  getNextRankProgress(): HeroRankProgress {
    return getNextHeroRankProgress(this.state.player);
  }

  getCombatPreview(monsterId: MonsterId): CombatPreview {
    const monster = this.content.monsters[monsterId];
    if (!monster) {
      throw new Error(`Unknown monsterId: ${monsterId}`);
    }
    return calculateCombatPreview(
      this.state.player,
      monster,
      this.getDifficulty(),
    );
  }

  getBossBattleTranscript(monsterId: MonsterId): BossBattleTranscript {
    const monster = this.content.monsters[monsterId];
    if (!monster) {
      throw new Error(`Unknown monsterId: ${monsterId}`);
    }
    return buildBossBattleTranscript(
      this.state.player,
      monster,
      this.getDifficulty(),
    );
  }

  /**
   * Computes exact deterministic hazard damage incurred by stepping onto `(x, y)` on `floor`.
   * Accounts for `terrain_frost` (negated by `hasFrostCharm`), `terrain_lava` (negated by `hasFlameCharm`),
   * and orthogonal living `aura_drain` monsters (scaled by DifficultyMode).
   */
  getCellStepHazard(
    x: number,
    y: number,
    floor: number = this.state.floor,
  ): CellStepHazard {
    const empty: CellStepHazard = {
      terrainDmg: 0,
      auraDmg: 0,
      totalDmg: 0,
      sources: [],
    };
    if (!isInBounds(x, y)) return empty;
    const floorData = this.state.floors[floor];
    if (!floorData) return empty;
    const cell = floorData.grid[y]?.[x];
    if (!cell || !isWalkableTile(cell.tile) || cell.monsterId || cell.npcId) {
      return empty;
    }

    let terrainDmg = 0;
    let auraDmg = 0;
    const sources: CellHazardSource[] = [];

    if (cell.tile === 'terrain_frost' && !this.state.player.hasFrostCharm) {
      const dmg = Math.max(0, cell.terrainDamage ?? DEFAULT_FROST_DAMAGE);
      if (dmg > 0) {
        terrainDmg += dmg;
        sources.push({
          type: 'terrain_frost',
          damage: dmg,
          label: '寒冰地形',
        });
      }
    } else if (
      cell.tile === 'terrain_lava' &&
      !this.state.player.hasFlameCharm
    ) {
      const dmg = Math.max(0, cell.terrainDamage ?? DEFAULT_LAVA_DAMAGE);
      if (dmg > 0) {
        terrainDmg += dmg;
        sources.push({
          type: 'terrain_lava',
          damage: dmg,
          label: '熔岩地形',
        });
      }
    }

    const diff = this.getDifficulty();
    for (const dir of ALL_DIRECTIONS) {
      const nx = x + DIRECTION_DELTAS[dir].x;
      const ny = y + DIRECTION_DELTAS[dir].y;
      if (!isInBounds(nx, ny)) continue;
      const neighbor = floorData.grid[ny]?.[nx];
      if (!neighbor?.monsterId) continue;
      const rawMonster = this.content.monsters[neighbor.monsterId];
      if (!rawMonster || !rawMonster.traits.includes('aura_drain')) continue;
      const effMonster = getEffectiveMonster(rawMonster, diff);
      const dmg = Math.max(0, effMonster.auraDamage ?? 0);
      if (dmg > 0) {
        auraDmg += dmg;
        sources.push({
          type: 'aura_drain',
          damage: dmg,
          label: `${effMonster.name}·领域`,
          monsterId: effMonster.id,
          pos: { x: nx, y: ny },
        });
      }
    }

    return {
      terrainDmg,
      auraDmg,
      totalDmg: terrainDmg + auraDmg,
      sources,
    };
  }

  /**
   * Computes symmetric Warp Feather destination `(GRID_SIZE - 1 - x, GRID_SIZE - 1 - y)`
   * and whether the player can safely land there.
   */
  getWarpFeatherTarget(): WarpTargetPreview {
    const from: GridPos = { ...this.state.playerPos };
    const to: GridPos = {
      x: GRID_SIZE - 1 - from.x,
      y: GRID_SIZE - 1 - from.y,
    };
    const emptyHazard: CellStepHazard = {
      terrainDmg: 0,
      auraDmg: 0,
      totalDmg: 0,
      sources: [],
    };

    const currentFloor = this.getCurrentFloor();
    if (currentFloor) {
      for (let y = 0; y < currentFloor.grid.length; y++) {
        const row = currentFloor.grid[y];
        for (let x = 0; x < row.length; x++) {
          const mId = row[x].monsterId;
          if (!mId) continue;
          const monster = this.content.monsters[mId];
          if (monster && monster.tags.includes('boss')) {
            return {
              from,
              to,
              valid: false,
              reason: '首领威压封锁了空间，击败本层 Boss 后方可使用对称飞羽',
              hazard: emptyHazard,
            };
          }
        }
      }
    }

    if (to.x === from.x && to.y === from.y) {
      return {
        from,
        to,
        valid: false,
        reason: '你正位于地图正中心，对称落点与当前位置重合',
        hazard: emptyHazard,
      };
    }

    const destCell = this.getCell(to.x, to.y);
    if (!destCell) {
      return {
        from,
        to,
        valid: false,
        reason: '对称落点超出地图边界',
        hazard: emptyHazard,
      };
    }

    if (destCell.monsterId) {
      return {
        from,
        to,
        valid: false,
        reason: '对称落点被怪物占据，无法着陆',
        hazard: emptyHazard,
      };
    }

    if (destCell.npcId) {
      return {
        from,
        to,
        valid: false,
        reason: '对称落点被人物占据，无法着陆',
        hazard: emptyHazard,
      };
    }

    if (!isWalkableTile(destCell.tile)) {
      return {
        from,
        to,
        valid: false,
        reason: '对称落点为墙体或大门，无法着陆',
        hazard: emptyHazard,
      };
    }

    const hazard = this.getCellStepHazard(to.x, to.y, this.state.floor);
    if (hazard.totalDmg > 0 && this.state.player.hp <= hazard.totalDmg) {
      return {
        from,
        to,
        valid: false,
        reason: `对称落点存在致命伤害（-${hazard.totalDmg}），当前生命不足`,
        hazard,
      };
    }

    return {
      from,
      to,
      valid: true,
      hazard,
    };
  }

  /**
   * Finds shortest zero-hazard cardinal path on the current floor from `playerPos`
   * to `(targetX, targetY)`, avoiding monsters, NPCs, locked doors, hazards, and
   * intermediate stairs tiles. Returns `Direction[]` or `null` if unreachable.
   */
  findSafePath(targetX: number, targetY: number): Direction[] | null {
    if (
      this.state.ending ||
      this.state.activeDialogueId ||
      this.state.activeShopId
    ) {
      return null;
    }
    if (!isInBounds(targetX, targetY)) return null;

    const start = this.state.playerPos;
    if (start.x === targetX && start.y === targetY) {
      return [];
    }

    const floorData = this.getCurrentFloor();
    if (!floorData) return null;

    const targetCell = floorData.grid[targetY]?.[targetX];
    if (
      !targetCell ||
      !isWalkableTile(targetCell.tile) ||
      targetCell.monsterId ||
      targetCell.npcId
    ) {
      return null;
    }
    if (this.getCellStepHazard(targetX, targetY, this.state.floor).totalDmg > 0) {
      return null;
    }

    const encode = (x: number, y: number) => y * GRID_SIZE + x;
    const startKey = encode(start.x, start.y);
    const targetKey = encode(targetX, targetY);

    const visited = new Uint8Array(GRID_SIZE * GRID_SIZE);
    const parentPos = new Int16Array(GRID_SIZE * GRID_SIZE).fill(-1);
    const parentDir: Array<Direction | null> = new Array(
      GRID_SIZE * GRID_SIZE,
    ).fill(null);

    const queueX: number[] = [start.x];
    const queueY: number[] = [start.y];
    let head = 0;
    visited[startKey] = 1;

    while (head < queueX.length) {
      const cx = queueX[head];
      const cy = queueY[head];
      head += 1;
      const curKey = encode(cx, cy);

      if (curKey === targetKey) {
        const path: Direction[] = [];
        let k = targetKey;
        while (k !== startKey) {
          const dir = parentDir[k];
          if (!dir) return null;
          path.push(dir);
          k = parentPos[k];
        }
        path.reverse();
        return path;
      }

      for (const dir of ALL_DIRECTIONS) {
        const nx = cx + DIRECTION_DELTAS[dir].x;
        const ny = cy + DIRECTION_DELTAS[dir].y;
        if (!isInBounds(nx, ny)) continue;
        const nextKey = encode(nx, ny);
        if (visited[nextKey]) continue;

        const cell = floorData.grid[ny]?.[nx];
        if (
          !cell ||
          !isWalkableTile(cell.tile) ||
          cell.monsterId ||
          cell.npcId
        ) {
          continue;
        }
        // Do not accidentally transit through stairs on the way to another tile
        if (
          nextKey !== targetKey &&
          (cell.tile === 'stairs_up' || cell.tile === 'stairs_down')
        ) {
          continue;
        }
        if (this.getCellStepHazard(nx, ny, this.state.floor).totalDmg > 0) {
          continue;
        }

        visited[nextKey] = 1;
        parentPos[nextKey] = curKey;
        parentDir[nextKey] = dir;
        queueX.push(nx);
        queueY.push(ny);
      }
    }

    return null;
  }

  /**
   * Returns remaining monsters, bosses, gems, keys, potions, relics, and fair secrets
   * on the given floor for the 50F 5-Act Teleporter Intel modal.
   */
  getFloorSummary(floorNum: number): FloorSummary | null {
    const floorData = this.state.floors[floorNum];
    if (!floorData) return null;

    const visited = this.state.visitedFloors.includes(floorNum);
    let monstersLeft = 0;
    let bossLeft = false;
    let gemsLeft = 0;
    let keysLeft = 0;
    let potionsLeft = 0;
    let relicsLeft = 0;
    let secretsLeft = 0;

    for (let y = 0; y < floorData.grid.length; y++) {
      const row = floorData.grid[y];
      for (let x = 0; x < row.length; x++) {
        const cell = row[x];
        if (cell.tile === 'wall_cracked') {
          secretsLeft += 1;
        }
        if (cell.monsterId) {
          monstersLeft += 1;
          const m = this.content.monsters[cell.monsterId];
          if (m && (m.tags.includes('boss') || m.tags.includes('miniboss'))) {
            bossLeft = true;
          }
        }
        if (cell.itemId) {
          const item = this.content.items[cell.itemId];
          const cat = item?.category;
          if (cat === 'gem') {
            gemsLeft += 1;
          } else if (cat === 'key') {
            keysLeft += 1;
          } else if (cat === 'potion') {
            potionsLeft += 1;
          } else if (
            cat === 'sword' ||
            cat === 'shield' ||
            cat === 'special' ||
            cat === 'consumable'
          ) {
            relicsLeft += 1;
          }
        }
      }
    }

    return {
      floor: floorData.floor,
      title: floorData.title,
      theme: floorData.theme,
      visited,
      monstersLeft,
      bossLeft,
      gemsLeft,
      keysLeft,
      potionsLeft,
      relicsLeft,
      secretsLeft,
    };
  }

  getAllFloorSummaries(): FloorSummary[] {
    const floorNums = Object.keys(this.state.floors)
      .map(Number)
      .sort((a, b) => a - b);
    const out: FloorSummary[] = [];
    for (const f of floorNums) {
      const summary = this.getFloorSummary(f);
      if (summary) out.push(summary);
    }
    return out;
  }

  /**
   * Returns deduplicated living monsters on the current floor with counts & live combat previews.
   * Sorted by winnable ascending damage first, then fatal/unbreakable last.
   */
  getCurrentFloorMonsters(): FloorMonsterEntry[] {
    const floorData = this.getCurrentFloor();
    if (!floorData) return [];

    const counts = new Map<MonsterId, number>();
    for (let y = 0; y < floorData.grid.length; y++) {
      for (let x = 0; x < floorData.grid[y].length; x++) {
        const mId = floorData.grid[y][x].monsterId;
        if (mId) {
          counts.set(mId, (counts.get(mId) ?? 0) + 1);
        }
      }
    }

    const diff = this.getDifficulty();
    const entries: FloorMonsterEntry[] = [];
    for (const [mId, count] of counts.entries()) {
      const monster = this.content.monsters[mId];
      if (!monster) continue;
      entries.push({
        monster: getEffectiveMonster(monster, diff),
        count,
        preview: calculateCombatPreview(this.state.player, monster, diff),
      });
    }

    entries.sort((a, b) => {
      if (a.preview.canWin !== b.preview.canWin) {
        return a.preview.canWin ? -1 : 1;
      }
      if (a.preview.cannotBreakDef !== b.preview.cannotBreakDef) {
        return a.preview.cannotBreakDef ? 1 : -1;
      }
      if (a.preview.damage !== b.preview.damage) {
        return a.preview.damage - b.preview.damage;
      }
      return a.monster.hp - b.monster.hp;
    });

    return entries;
  }

  getHolyWaterHealAmount(): number {
    return calculateHolyWaterHeal(this.state.player);
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  private createUndoSnapshot(overrideFacing?: Direction): GameState {
    const s = this.state;
    return {
      ...s,
      playerFacing: overrideFacing ?? s.playerFacing,
      visitedFloors: [...s.visitedFloors],
      playerPos: { ...s.playerPos },
      player: {
        ...s.player,
        keys: { ...s.player.keys },
      },
      // Copy-on-Write: share immutable FloorData references; detachFloorForWrite clones on mutation
      floors: { ...s.floors },
      storyFlags: { ...s.storyFlags },
      shopCounts: { ...s.shopCounts },
      shopOptionCounts: { ...s.shopOptionCounts },
      discoveredSecrets: [...s.discoveredSecrets],
      activeNpcPos: s.activeNpcPos ? { ...s.activeNpcPos } : null,
      ending: s.ending ? { ...s.ending } : null,
    };
  }

  private detachFloorForWrite(floorNum: number): FloorData {
    const current = this.state.floors[floorNum];
    if (!current) {
      throw new Error(`Missing floor ${floorNum}`);
    }
    let shared = false;
    for (let i = 0; i < this.undoStack.length; i++) {
      if (this.undoStack[i].floors[floorNum] === current) {
        shared = true;
        break;
      }
    }
    if (!shared) {
      return current;
    }
    const copy = cloneFloorData(current);
    this.state.floors[floorNum] = copy;
    return copy;
  }

  private getMutableCell(
    x: number,
    y: number,
    floorNum: number = this.state.floor,
  ): CellData {
    return this.detachFloorForWrite(floorNum).grid[y][x];
  }

  private pushUndoSnapshot(snapshot: GameState): void {
    this.undoStack.push(snapshot);
    if (this.undoStack.length > this.maxUndoSteps) {
      this.undoStack.shift();
    }
  }

  // ---------------------------------------------------------------------------
  // Hero Progression Milestones (Level Up & 6-Stage Rank Ascension)
  // ---------------------------------------------------------------------------

  private checkHeroProgression(events: GameEvent[]): void {
    const prevLevel =
      this.state.highestLevelReached ?? computeHeroLevel(this.state.player);
    const prevRank =
      this.state.highestRankReached ?? computeHeroRank(this.state.player);

    const newLevel = computeHeroLevel(this.state.player);
    const newRank = computeHeroRank(this.state.player);

    const leveledUp = newLevel > prevLevel;
    const rankedUp = newRank > prevRank;

    if (leveledUp) {
      this.state.highestLevelReached = newLevel;
      events.push(
        { type: 'level_up', fromLevel: prevLevel, toLevel: newLevel },
        {
          type: 'visual_fx',
          fx: {
            sfx: rankedUp ? undefined : 'level_up',
            specialFx: {
              type: 'level_up',
              level: newLevel,
              x: this.state.playerPos.x,
              y: this.state.playerPos.y,
            },
          },
        },
      );
    }

    if (rankedUp) {
      const rankDef = HERO_RANKS[newRank];
      const diff = this.getDifficulty();
      const cls = this.getHeroClassDef();
      this.state.highestRankReached = newRank;

      const baseRankHeal = getEffectiveRankPostKillHeal(newRank, diff);
      const effectivePostKillHeal = Math.round(
        baseRankHeal * cls.postKillHealMult,
      );
      const perks: string[] = [];
      if (rankDef.flatBonusDmg > 0) perks.push(`锋芒+${rankDef.flatBonusDmg}`);
      if (rankDef.physDmgReduce > 0) perks.push(`坚壁-${rankDef.physDmgReduce}`);
      if (effectivePostKillHeal > 0) {
        perks.push(`战后回血+${effectivePostKillHeal}`);
      }
      const perkStr = perks.length > 0 ? `（${perks.join(' / ')}）` : '';
      const rankMsg = `✦ 境界突破！晋升【${rankDef.title}】${perkStr} · 新剑技：${rankDef.slashName}`;
      this.state.lastMessage = rankMsg;

      events.push(
        { type: 'rank_up', fromRank: prevRank, toRank: newRank, rankDef },
        { type: 'toast', message: rankMsg, tone: 'success' },
        {
          type: 'visual_fx',
          fx: {
            sfx: 'rank_up',
            heroClass: cls.id,
            heroRank: newRank,
            specialFx: {
              type: 'rank_ascension',
              rank: newRank,
              x: this.state.playerPos.x,
              y: this.state.playerPos.y,
              color: rankDef.accentColor,
            },
            floatingText: {
              x: this.state.playerPos.x,
              y: this.state.playerPos.y,
              text: `晋升·${rankDef.title}!`,
              color: rankDef.accentColor,
            },
            screenShake: { intensity: 6, durationMs: 260 },
          },
        },
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Hazard & Pressure Plate Resolution Helpers
  // ---------------------------------------------------------------------------

  private applyNonFatalStepHazard(
    hazard: CellStepHazard,
    pos: GridPos,
    events: GameEvent[],
  ): void {
    if (hazard.totalDmg <= 0) return;
    this.state.player.hp -= hazard.totalDmg;
    const labels = hazard.sources.map((s) => `${s.label} -${s.damage}`).join('，');
    const msg = `受到环境/领域伤害 ${hazard.totalDmg}（${labels}）`;
    this.state.lastMessage = msg;
    events.push(
      {
        type: 'hazard_damage',
        pos,
        terrainDmg: hazard.terrainDmg,
        auraDmg: hazard.auraDmg,
        totalDmg: hazard.totalDmg,
      },
      {
        type: 'visual_fx',
        fx: {
          sfx: 'terrain_hurt',
          hitFlash: pos,
          floatingText: {
            x: pos.x,
            y: pos.y,
            text: `-${hazard.totalDmg}`,
            color: '#fb7185',
          },
          screenShake: { intensity: 3, durationMs: 120 },
        },
      },
    );
  }

  private triggerPlateIfPresent(
    cell: CellData,
    pos: GridPos,
    events: GameEvent[],
  ): void {
    if (cell.tile !== 'plate') return;
    if (!this.state.floors[this.state.floor]) return;

    const floorData = this.detachFloorForWrite(this.state.floor);
    const plateCell = floorData.grid[pos.y][pos.x];
    plateCell.tile = 'plate_active';
    const plateId = plateCell.plateId;
    const openedGates: GridPos[] = [];

    for (let y = 0; y < floorData.grid.length; y++) {
      const row = floorData.grid[y];
      for (let x = 0; x < row.length; x++) {
        const candidate = row[x];
        if (candidate.tile !== 'door_gate') continue;
        const matches = plateId
          ? candidate.plateId === plateId
          : !candidate.plateId;
        if (matches) {
          candidate.tile = 'floor';
          openedGates.push({ x, y });
          events.push({
            type: 'door_open',
            pos: { x, y },
            doorType: 'door_gate',
          });
        }
      }
    }

    const msg =
      openedGates.length > 0
        ? `踩下压力板，远处 ${openedGates.length} 扇机关铁栅门轰然开启！`
        : '踩下压力板，石板发出清脆机括声。';
    this.state.lastMessage = msg;

    events.push(
      {
        type: 'plate_triggered',
        pos,
        plateId: plateId ?? '',
        openedGates,
      },
      { type: 'toast', message: msg, tone: 'success' },
      {
        type: 'visual_fx',
        fx: {
          sfx: 'plate',
          floatingText: {
            x: pos.x,
            y: pos.y,
            text: '机关开启!',
            color: '#fbbf24',
          },
          screenShake: { intensity: 4, durationMs: 180 },
          plateTriggered: {
            platePos: { ...pos },
            gatePositions: openedGates,
          },
        },
      },
    );
  }

  // ---------------------------------------------------------------------------
  // Movement & Core Interaction
  // ---------------------------------------------------------------------------

  move(dir: Direction): GameActionResult {
    const events: GameEvent[] = [];

    if (this.state.ending) {
      return { ok: false, events, state: this.state, message: '旅程已终结' };
    }
    if (this.state.activeDialogueId || this.state.activeShopId) {
      return {
        ok: false,
        events,
        state: this.state,
        message: '请先结束当前对话或交易',
      };
    }

    const prevFacing = this.state.playerFacing;
    this.state.playerFacing = dir;

    const delta = DIRECTION_DELTAS[dir];
    const from = { ...this.state.playerPos };
    const nx = from.x + delta.x;
    const ny = from.y + delta.y;

    if (!isInBounds(nx, ny)) {
      events.push(
        { type: 'bump_blocked', pos: { x: nx, y: ny }, reason: '已到达边界' },
        { type: 'visual_fx', fx: { sfx: 'bump' } },
      );
      if (prevFacing !== dir) this.notify(events);
      return { ok: false, events, state: this.state, message: '已到达边界' };
    }

    const currentFloor = this.getCurrentFloor();
    const targetCell = currentFloor.grid[ny][nx];
    const targetPos: GridPos = { x: nx, y: ny };

    // 1. Monster Combat (in-place bump-to-fight)
    if (targetCell.monsterId) {
      return this.handleMonsterBump(targetCell, targetPos, prevFacing, events);
    }

    // 2. NPC Interaction (in-place bump-to-talk/trade)
    if (targetCell.npcId) {
      return this.handleNpcBump(targetCell, targetPos, events);
    }

    // 3. Fair Cracked Secret Wall (reveals into floor on bump)
    if (targetCell.tile === 'wall_cracked') {
      this.pushUndoSnapshot(this.createUndoSnapshot(prevFacing));
      const secretKey = getSecretKey(this.state.floor, nx, ny, targetCell);
      this.getMutableCell(nx, ny).tile = 'floor';
      if (!this.state.discoveredSecrets.includes(secretKey)) {
        this.state.discoveredSecrets.push(secretKey);
      }
      this.state.steps += 1;
      const msg = `发现了隐藏暗墙！（已发现 ${this.state.discoveredSecrets.length}/${this.state.totalSecrets}）`;
      this.state.lastMessage = msg;
      events.push(
        {
          type: 'secret_revealed',
          pos: targetPos,
          secretsFound: this.state.discoveredSecrets.length,
          totalSecrets: this.state.totalSecrets,
        },
        { type: 'toast', message: msg, tone: 'success' },
        {
          type: 'visual_fx',
          fx: {
            sfx: 'secret_wall',
            floatingText: { x: nx, y: ny, text: '暗墙开启!', color: '#fbbf24' },
            screenShake: { intensity: 4, durationMs: 160 },
          },
        },
      );
      this.notify(events);
      return { ok: true, events, state: this.state, message: msg };
    }

    // 4. Sealed Wall (requires Pickaxe via usePickaxe)
    if (targetCell.tile === 'wall_sealed') {
      const msg =
        this.state.player.pickaxes > 0
          ? '封印裂纹墙！按 [P] 或点击【破墙镐】即可击碎'
          : '厚重的封印裂纹墙，需要【破墙镐】才能击碎';
      this.state.lastMessage = msg;
      events.push(
        { type: 'bump_blocked', pos: targetPos, reason: msg },
        { type: 'toast', message: msg, tone: 'info' },
        { type: 'visual_fx', fx: { sfx: 'bump' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    // 5. Impassable Walls / Hazards
    if (
      targetCell.tile === 'wall' ||
      targetCell.tile === 'torch_wall' ||
      targetCell.tile === 'lava' ||
      targetCell.tile === 'void'
    ) {
      const reason =
        targetCell.tile === 'lava' ? '炽热的熔岩阻挡了去路' : '前方是墙壁';
      events.push(
        { type: 'bump_blocked', pos: targetPos, reason },
        { type: 'visual_fx', fx: { sfx: 'bump' } },
      );
      if (prevFacing !== dir) this.notify(events);
      return { ok: false, events, state: this.state, message: reason };
    }

    // 6. Doors (Yellow / Blue / Red / Special / Gate)
    if (
      targetCell.tile === 'door_yellow' ||
      targetCell.tile === 'door_blue' ||
      targetCell.tile === 'door_red' ||
      targetCell.tile === 'door_special' ||
      targetCell.tile === 'door_gate'
    ) {
      return this.handleDoorBump(targetCell, targetPos, prevFacing, events);
    }

    // 7. Step Hazard Safety Check (terrain_frost / terrain_lava / aura_drain)
    const hazard = this.getCellStepHazard(nx, ny, this.state.floor);
    if (hazard.totalDmg > 0 && this.state.player.hp <= hazard.totalDmg) {
      const reasons = hazard.sources
        .map((s) => `${s.label}(-${s.damage})`)
        .join(' + ');
      const msg = `危险！踏入该格将承受 ${hazard.totalDmg} 点伤害【${reasons}】，生命不足！`;
      this.state.lastMessage = msg;
      events.push(
        { type: 'bump_blocked', pos: targetPos, reason: msg },
        { type: 'toast', message: msg, tone: 'danger' },
        {
          type: 'visual_fx',
          fx: {
            sfx: 'blocked',
            floatingText: {
              x: nx,
              y: ny,
              text: `致命 -${hazard.totalDmg}!`,
              color: '#f87171',
            },
            screenShake: { intensity: 3, durationMs: 120 },
          },
        },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    // 8. Walkable Floor / Plate / Hazard Terrain / Stairs
    this.pushUndoSnapshot(this.createUndoSnapshot(prevFacing));
    this.state.playerPos = targetPos;
    this.state.steps += 1;

    events.push(
      { type: 'move', from, to: targetPos, direction: dir },
      { type: 'visual_fx', fx: { sfx: 'step' } },
    );

    // Apply non-fatal terrain + aura hazard damage
    if (hazard.totalDmg > 0) {
      this.applyNonFatalStepHazard(hazard, targetPos, events);
    }

    // Trigger pressure plate if stepping onto an unactivated plate
    if (targetCell.tile === 'plate') {
      this.triggerPlateIfPresent(targetCell, targetPos, events);
    }

    // Pick up item on cell if present
    if (targetCell.itemId) {
      const itemId = targetCell.itemId;
      this.getMutableCell(nx, ny).itemId = undefined;
      this.applyItemPickup(itemId, targetPos, events);
    }

    // Stairs transition
    if (targetCell.tile === 'stairs_up') {
      const nextFloor = this.state.floor + 1;
      if (this.state.floors[nextFloor]) {
        this.transitionToFloor(nextFloor, 'stairs_up', events);
      }
      this.notify(events);
      return { ok: true, events, state: this.state, message: this.state.lastMessage };
    }

    if (targetCell.tile === 'stairs_down') {
      const prevFloor = this.state.floor - 1;
      if (this.state.floors[prevFloor]) {
        this.transitionToFloor(prevFloor, 'stairs_down', events);
      }
      this.notify(events);
      return { ok: true, events, state: this.state, message: this.state.lastMessage };
    }

    // Floor step event (e.g., scripted cutscene trigger)
    if (targetCell.eventId) {
      const evtDialogue = this.content.dialogues[targetCell.eventId];
      const evtKey = `__step_evt_${this.state.floor}_${nx}_${ny}`;
      if (
        evtDialogue &&
        !this.state.storyFlags[evtKey] &&
        this.isDialogueEligible(evtDialogue)
      ) {
        this.state.storyFlags[evtKey] = true;
        this.openDialogue(evtDialogue, null, events);
      }
    }

    this.notify(events);
    return { ok: true, events, state: this.state, message: this.state.lastMessage };
  }

  private handleMonsterBump(
    targetCell: CellData,
    targetPos: GridPos,
    prevFacing: Direction,
    events: GameEvent[],
  ): GameActionResult {
    const monsterId = targetCell.monsterId!;
    const monster = this.content.monsters[monsterId];
    if (!monster) {
      return { ok: false, events, state: this.state, message: '未知怪物' };
    }

    const diff = this.getDifficulty();
    const preview = calculateCombatPreview(this.state.player, monster, diff);

    if (!preview.canWin) {
      const msg = getCombatBlockedReason(preview, monster);
      this.state.lastMessage = msg;
      events.push(
        {
          type: 'combat_blocked',
          pos: targetPos,
          monsterId,
          preview,
          message: msg,
        },
        { type: 'toast', message: msg, tone: 'danger' },
        {
          type: 'visual_fx',
          fx: {
            sfx: 'blocked',
            floatingText: {
              x: targetPos.x,
              y: targetPos.y,
              text: preview.cannotBreakDef ? '无法破防!' : '生命不足!',
              color: '#f87171',
            },
            screenShake: { intensity: 3, durationMs: 120 },
          },
        },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    // Winnable deterministic combat (survival guaranteed before postKillHeal)
    this.pushUndoSnapshot(this.createUndoSnapshot(prevFacing));
    const cls = this.getHeroClassDef();
    const effMonster = getEffectiveMonster(monster, diff);
    const hpBefore = this.state.player.hp;
    const gainedGold =
      monster.gold > 0 ? Math.ceil(monster.gold * cls.goldMult) : 0;
    const gainedExp =
      monster.exp > 0 ? Math.ceil(monster.exp * cls.expMult) : 0;

    this.state.player.hp =
      this.state.player.hp - preview.damage + preview.postKillHeal;
    this.state.player.gold += gainedGold;
    this.state.player.exp += gainedExp;
    this.getMutableCell(targetPos.x, targetPos.y).monsterId = undefined;
    this.state.steps += 1;

    const isBoss = monster.tags.includes('boss');
    const isMiniBoss = monster.tags.includes('miniboss');
    if (isBoss || isMiniBoss) {
      this.state.storyFlags[`defeated_${monster.id}`] = true;
    }
    if (monster.onDefeatFlag) {
      this.state.storyFlags[monster.onDefeatFlag] = true;
    }

    const healSuffix =
      preview.killLeechHeal > 0 && preview.postKillHeal > preview.killLeechHeal
        ? `，战后回血 +${preview.postKillHeal}（含吸血 +${preview.killLeechHeal}）`
        : preview.killLeechHeal > 0
          ? `，斩杀吸血 +${preview.killLeechHeal}`
          : preview.postKillHeal > 0
            ? `，战后回血 +${preview.postKillHeal}`
            : '';
    const msg =
      preview.damage === 0
        ? `无伤击败【${monster.name}】！${healSuffix ? `${healSuffix.slice(1)}，` : ''}+${gainedGold} 金币，+${gainedExp} 经验`
        : `击败【${monster.name}】！损血 ${preview.damage}${healSuffix}，+${gainedGold} 金币，+${gainedExp} 经验`;
    this.state.lastMessage = msg;

    const heavyHit =
      isBoss ||
      isMiniBoss ||
      preview.heroRank >= 3 ||
      preview.damage >= hpBefore * 0.25;
    events.push(
      {
        type: 'combat_win',
        pos: targetPos,
        monsterId,
        damage: preview.damage,
        gold: gainedGold,
        exp: gainedExp,
        rounds: preview.rounds,
        isBoss,
        heroClass: preview.heroClass,
        heroRank: preview.heroRank,
        hasCrossBonus: preview.hasCrossBonus,
        hasFirstHitBurst: preview.hasFirstHitBurst,
        postKillHeal: preview.postKillHeal,
        killLeechHeal: preview.killLeechHeal,
      },
      {
        type: 'visual_fx',
        fx: {
          sfx: isBoss
            ? 'boss_defeat'
            : preview.hasCrossBonus
              ? 'cross_strike'
              : 'attack',
          hitFlash: targetPos,
          floatingText: {
            x: targetPos.x,
            y: targetPos.y,
            text: preview.damage === 0 ? '无伤!' : `-${preview.damage}`,
            color: preview.damage === 0 ? '#4ade80' : '#f87171',
          },
          screenShake: heavyHit
            ? {
                intensity: isBoss ? 8 : preview.heroRank >= 5 ? 6 : 4,
                durationMs: isBoss ? 280 : preview.heroRank >= 5 ? 190 : 140,
              }
            : undefined,
          heroClass: preview.heroClass,
          heroRank: preview.heroRank,
          hasCrossBonus: preview.hasCrossBonus,
          hasFirstHitBurst: preview.hasFirstHitBurst,
          isBoss,
          postKillHeal: preview.postKillHeal,
          killLeechHeal: preview.killLeechHeal,
          damageDealt: effMonster.hp,
        },
      },
    );

    // Check if defeating this monster unlocked any special doors on this floor
    this.checkAndUnlockSpecialDoors(this.state.floor, events);

    // Trigger post-defeat boss dialogue if configured
    if (monster.onDefeatDialogueId) {
      const defeatDialogue = this.content.dialogues[monster.onDefeatDialogueId];
      if (defeatDialogue && this.isDialogueEligible(defeatDialogue)) {
        this.openDialogue(defeatDialogue, targetPos, events);
      }
    }

    this.notify(events);
    return { ok: true, events, state: this.state, message: msg };
  }

  private handleDoorBump(
    targetCell: CellData,
    targetPos: GridPos,
    prevFacing: Direction,
    events: GameEvent[],
  ): GameActionResult {
    const doorType = targetCell.tile;

    if (doorType === 'door_gate') {
      const hint =
        targetCell.gateHint ??
        '沉重的机关铁栅门紧锁着，需踩下本层对应的压力板开启';
      this.state.lastMessage = hint;
      events.push(
        { type: 'door_locked', pos: targetPos, doorType, message: hint },
        { type: 'toast', message: hint, tone: 'warn' },
        {
          type: 'visual_fx',
          fx: {
            sfx: 'blocked',
            floatingText: {
              x: targetPos.x,
              y: targetPos.y,
              text: '需踩压板',
              color: '#fbbf24',
            },
          },
        },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: hint };
    }

    if (doorType === 'door_special') {
      if (this.isSpecialDoorUnlocked(targetCell, this.getCurrentFloor())) {
        this.pushUndoSnapshot(this.createUndoSnapshot(prevFacing));
        this.getMutableCell(targetPos.x, targetPos.y).tile = 'floor';
        this.state.steps += 1;
        const msg = '特殊封印门已开启！';
        this.state.lastMessage = msg;
        events.push(
          { type: 'door_open', pos: targetPos, doorType },
          {
            type: 'visual_fx',
            fx: {
              sfx: 'door_unlock',
              floatingText: {
                x: targetPos.x,
                y: targetPos.y,
                text: '机关开启!',
                color: '#fbbf24',
              },
            },
          },
        );
        this.notify(events);
        return { ok: true, events, state: this.state, message: msg };
      }

      const hint =
        targetCell.gateHint ??
        (targetCell.gateFlag
          ? '古老的机关门紧锁着，需完成特定条件开启'
          : '机关门紧锁，需先击败本层守卫');
      this.state.lastMessage = hint;
      events.push(
        { type: 'door_locked', pos: targetPos, doorType, message: hint },
        { type: 'toast', message: hint, tone: 'warn' },
        { type: 'visual_fx', fx: { sfx: 'blocked' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: hint };
    }

    const keyColor: keyof KeyInventory =
      doorType === 'door_yellow'
        ? 'yellow'
        : doorType === 'door_blue'
          ? 'blue'
          : 'red';

    if (this.state.player.keys[keyColor] <= 0) {
      const msg = `缺少【${KEY_LABELS[keyColor]}钥匙】，无法开启！`;
      this.state.lastMessage = msg;
      events.push(
        { type: 'door_locked', pos: targetPos, doorType, message: msg },
        { type: 'toast', message: msg, tone: 'warn' },
        {
          type: 'visual_fx',
          fx: {
            sfx: 'blocked',
            floatingText: {
              x: targetPos.x,
              y: targetPos.y,
              text: `缺${KEY_LABELS[keyColor]}钥匙`,
              color: '#fbbf24',
            },
          },
        },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    this.pushUndoSnapshot(this.createUndoSnapshot(prevFacing));
    this.state.player.keys[keyColor] -= 1;
    this.getMutableCell(targetPos.x, targetPos.y).tile = 'floor';
    this.state.steps += 1;
    const msg = `消耗 1 把${KEY_LABELS[keyColor]}钥匙，打开了大门`;
    this.state.lastMessage = msg;
    events.push(
      { type: 'door_open', pos: targetPos, doorType },
      {
        type: 'visual_fx',
        fx: {
          sfx: 'door_open',
          floatingText: {
            x: targetPos.x,
            y: targetPos.y,
            text: '门开了',
            color: '#e5b84b',
          },
        },
      },
    );
    this.notify(events);
    return { ok: true, events, state: this.state, message: msg };
  }

  private handleNpcBump(
    targetCell: CellData,
    targetPos: GridPos,
    events: GameEvent[],
  ): GameActionResult {
    const npcId = targetCell.npcId!;

    // 1. Check explicit cell eventId first
    if (targetCell.eventId) {
      const directDialogue = this.content.dialogues[targetCell.eventId];
      if (directDialogue && this.isDialogueEligible(directDialogue)) {
        this.openDialogue(directDialogue, targetPos, events);
        this.notify(events);
        return { ok: true, events, state: this.state };
      }
      const directShop = this.content.shops[targetCell.eventId];
      if (directShop) {
        this.openShop(directShop, targetPos, events);
        this.notify(events);
        return { ok: true, events, state: this.state };
      }
    }

    // 2. Match eligible dialogues for this NPC (and optional floor filter)
    const matchingDialogues = Object.values(this.content.dialogues)
      .filter(
        (d) =>
          d.npcId === npcId &&
          (d.floor === undefined || d.floor === this.state.floor) &&
          this.isDialogueEligible(d),
      )
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));

    if (matchingDialogues.length > 0) {
      this.openDialogue(matchingDialogues[0], targetPos, events);
      this.notify(events);
      return { ok: true, events, state: this.state };
    }

    // 3. Fallback to NPC registry dialogueId
    const npcMeta = this.content.npcs?.[npcId];
    if (npcMeta?.dialogueId) {
      const regDialogue = this.content.dialogues[npcMeta.dialogueId];
      if (regDialogue && this.isDialogueEligible(regDialogue)) {
        this.openDialogue(regDialogue, targetPos, events);
        this.notify(events);
        return { ok: true, events, state: this.state };
      }
    }

    // 4. Match a Shop bound to this NPC
    const shop =
      (npcMeta?.shopId ? this.content.shops[npcMeta.shopId] : undefined) ??
      Object.values(this.content.shops).find((s) => s.npcId === npcId);

    if (shop) {
      this.openShop(shop, targetPos, events);
      this.notify(events);
      return { ok: true, events, state: this.state };
    }

    const msg = '对方静静地注视着你，没有更多话语。';
    this.state.lastMessage = msg;
    events.push(
      { type: 'toast', message: msg, tone: 'info' },
      { type: 'visual_fx', fx: { sfx: 'dialogue' } },
    );
    this.notify(events);
    return { ok: true, events, state: this.state, message: msg };
  }

  // ---------------------------------------------------------------------------
  // Special Doors
  // ---------------------------------------------------------------------------

  private isSpecialDoorUnlocked(cell: CellData, floorData: FloorData): boolean {
    if (cell.gateFlag) {
      return Boolean(this.state.storyFlags[cell.gateFlag]);
    }
    for (let y = 0; y < floorData.grid.length; y++) {
      for (let x = 0; x < floorData.grid[y].length; x++) {
        if (floorData.grid[y][x].monsterId) {
          return false;
        }
      }
    }
    return true;
  }

  private checkAndUnlockSpecialDoors(
    floorNum: number,
    events: GameEvent[],
  ): void {
    let floorData = this.state.floors[floorNum];
    if (!floorData) return;

    for (let y = 0; y < floorData.grid.length; y++) {
      for (let x = 0; x < floorData.grid[y].length; x++) {
        const cell = floorData.grid[y][x];
        if (cell.tile !== 'door_special') continue;
        if (this.isSpecialDoorUnlocked(cell, floorData)) {
          floorData = this.detachFloorForWrite(floorNum);
          floorData.grid[y][x].tile = 'floor';
          events.push(
            { type: 'door_open', pos: { x, y }, doorType: 'door_special' },
            {
              type: 'visual_fx',
              fx: {
                sfx: 'door_unlock',
                floatingText: { x, y, text: '机关开启!', color: '#fbbf24' },
              },
            },
          );
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Item Pickup & Equipment
  // ---------------------------------------------------------------------------

  private applyItemPickup(
    itemId: ItemId,
    pos: GridPos,
    events: GameEvent[],
    deferProgressionCheck: boolean = false,
  ): void {
    const def = this.content.items[itemId];
    const cls = this.getHeroClassDef();
    const name = def?.name ?? itemId;
    let message = `获得【${name}】`;
    let floatText = `+${name}`;
    let floatColor = '#e5b84b';
    let sfx:
      | 'pickup_item'
      | 'pickup_key'
      | 'pickup_gem'
      | 'pickup_equip'
      | 'potion' = 'pickup_item';
    let mutatedStatsOrGear = false;

    if (
      def?.category === 'key' ||
      itemId === 'key_yellow' ||
      itemId === 'key_blue' ||
      itemId === 'key_red'
    ) {
      const color: keyof KeyInventory =
        def?.keyColor ??
        (itemId === 'key_yellow'
          ? 'yellow'
          : itemId === 'key_blue'
            ? 'blue'
            : 'red');
      const amount = def?.keyAmount ?? 1;
      this.state.player.keys[color] += amount;
      message = `获得 ${amount} 把【${KEY_LABELS[color]}钥匙】`;
      floatText = `+${amount}${KEY_LABELS[color]}钥匙`;
      floatColor =
        color === 'yellow' ? '#fbbf24' : color === 'blue' ? '#60a5fa' : '#f87171';
      sfx = 'pickup_key';
    } else if (def?.category === 'potion') {
      const baseHeal = def.hp ?? 0;
      const heal = Math.round(baseHeal * cls.potionMult);
      this.state.player.hp += heal;
      message = `饮用【${name}】，生命 +${heal}`;
      floatText = `+${heal} HP`;
      floatColor = '#4ade80';
      sfx = 'potion';
    } else if (def?.category === 'gem') {
      const parts: string[] = [];
      if (def.atk) {
        const atkGain = def.atk + (itemId === 'gem_red' ? cls.redGemBonus : 0);
        this.state.player.atk += atkGain;
        parts.push(`攻击 +${atkGain}`);
        floatText = `+${atkGain} ATK`;
        floatColor = '#f87171';
        mutatedStatsOrGear = true;
      }
      if (def.def) {
        const defGain = def.def + (itemId === 'gem_blue' ? cls.blueGemBonus : 0);
        this.state.player.def += defGain;
        parts.push(`防御 +${defGain}`);
        floatText = `+${defGain} DEF`;
        floatColor = '#60a5fa';
        mutatedStatsOrGear = true;
      }
      if (def.hp) {
        this.state.player.hp += def.hp;
        parts.push(`生命 +${def.hp}`);
      }
      message = `吸收【${name}】，${parts.join('，')}`;
      sfx = 'pickup_gem';
    } else if (def?.category === 'sword') {
      const oldBonus = this.state.player.sword
        ? (this.content.items[this.state.player.sword]?.atk ?? 0)
        : 0;
      const newBonus = def.atk ?? 0;
      if (newBonus > oldBonus) {
        const delta = newBonus - oldBonus;
        this.state.player.atk += delta;
        this.state.player.sword = itemId;
        message = `装备【${name}】！攻击 +${delta}（武器总加成 +${newBonus}）`;
        floatText = `+${delta} ATK`;
        floatColor = '#fbbf24';
        mutatedStatsOrGear = true;
      } else {
        message = `拾取【${name}】（当前武器更强，保持原装备）`;
        floatText = name;
      }
      sfx = 'pickup_equip';
    } else if (def?.category === 'shield') {
      const oldBonus = this.state.player.shield
        ? (this.content.items[this.state.player.shield]?.def ?? 0)
        : 0;
      const newBonus = def.def ?? 0;
      if (newBonus > oldBonus) {
        const delta = newBonus - oldBonus;
        this.state.player.def += delta;
        this.state.player.shield = itemId;
        message = `装备【${name}】！防御 +${delta}（防具总加成 +${newBonus}）`;
        floatText = `+${delta} DEF`;
        floatColor = '#60a5fa';
        mutatedStatsOrGear = true;
      } else {
        message = `拾取【${name}】（当前防具更强，保持原装备）`;
        floatText = name;
      }
      sfx = 'pickup_equip';
    } else if (itemId === 'monster_book') {
      this.state.player.hasMonsterBook = true;
      message = '获得【怪物手册】！按 [M] 查看本层怪物详情与攻防临界';
      floatText = '怪物手册!';
      floatColor = '#fbbf24';
      sfx = 'pickup_equip';
    } else if (itemId === 'teleporter') {
      this.state.player.hasTeleporter = true;
      message = '获得【楼层传送器】！按 [F] 在已抵达的楼层间自由传送';
      floatText = '楼层传送!';
      floatColor = '#60a5fa';
      sfx = 'pickup_equip';
    } else if (itemId === 'silver_cross') {
      this.state.player.hasSilverCross = true;
      message = '获得【圣银十字架】！对亡灵与恶魔族造成双倍有效伤害';
      floatText = '圣银十字架!';
      floatColor = '#fef08a';
      sfx = 'pickup_equip';
    } else if (itemId === 'pickaxe') {
      this.state.player.pickaxes += 1;
      message = '获得【破墙镐】！面对封印裂纹墙按 [P] 可击碎';
      floatText = '+1 破墙镐';
      floatColor = '#fbbf24';
      sfx = 'pickup_equip';
    } else if (itemId === 'holy_water') {
      this.state.player.holyWaters += 1;
      message = '获得【生命圣水】！按 [H] 可随时恢复大量生命';
      floatText = '+1 圣水';
      floatColor = '#4ade80';
      sfx = 'pickup_equip';
    } else if (itemId === 'bomb') {
      this.state.player.bombs += 1;
      message = '获得【暗影炸弹】！面对非 Boss 怪物按 [X] 可直接炸毁（无金币经验）';
      floatText = '+1 暗影炸弹';
      floatColor = '#fb923c';
      sfx = 'pickup_equip';
    } else if (itemId === 'warp_feather') {
      this.state.player.warpFeathers += 1;
      message = '获得【对称飞羽】！按 [C] 瞬移至本层中心对称坐标';
      floatText = '+1 对称飞羽';
      floatColor = '#38bdf8';
      sfx = 'pickup_equip';
    } else if (itemId === 'charm_frost') {
      this.state.player.hasFrostCharm = true;
      message = '获得【寒霜护符】！从此免疫所有寒冰地形伤害';
      floatText = '寒霜护符!';
      floatColor = '#7dd3fc';
      sfx = 'pickup_equip';
    } else if (itemId === 'charm_flame') {
      this.state.player.hasFlameCharm = true;
      message = '获得【火焰护符】！从此免疫所有熔岩地形伤害';
      floatText = '火焰护符!';
      floatColor = '#fb923c';
      sfx = 'pickup_equip';
    }

    this.state.lastMessage = message;
    events.push(
      { type: 'pickup', pos, itemId, message },
      {
        type: 'visual_fx',
        fx: {
          sfx,
          floatingText: { x: pos.x, y: pos.y, text: floatText, color: floatColor },
        },
      },
    );

    if (mutatedStatsOrGear && !deferProgressionCheck) {
      this.checkHeroProgression(events);
    }
  }

  // ---------------------------------------------------------------------------
  // Floor Transitions & Teleporter
  // ---------------------------------------------------------------------------

  private transitionToFloor(
    targetFloor: number,
    reason: 'stairs_up' | 'stairs_down' | 'teleport',
    events: GameEvent[],
  ): void {
    const fromFloor = this.state.floor;
    const targetFloorData = this.state.floors[targetFloor];
    if (!targetFloorData) return;

    let spawn: GridPos;
    if (reason === 'stairs_up') {
      spawn = { ...targetFloorData.downSpawn };
    } else if (reason === 'stairs_down') {
      spawn = { ...targetFloorData.upSpawn };
    } else {
      spawn =
        targetFloor >= fromFloor
          ? { ...targetFloorData.downSpawn }
          : { ...targetFloorData.upSpawn };
    }

    this.state.floor = targetFloor;
    this.state.playerPos = spawn;
    this.state.maxFloorReached = Math.max(this.state.maxFloorReached, targetFloor);
    if (!this.state.visitedFloors.includes(targetFloor)) {
      this.state.visitedFloors.push(targetFloor);
      this.state.visitedFloors.sort((a, b) => a - b);
    }

    const msg = `抵达 ${targetFloor}F · ${targetFloorData.title}`;
    this.state.lastMessage = msg;

    events.push(
      { type: 'floor_change', fromFloor, toFloor: targetFloor, reason },
      {
        type: 'visual_fx',
        fx: { sfx: reason === 'teleport' ? 'teleport' : 'stairs' },
      },
    );

    this.checkAndUnlockSpecialDoors(targetFloor, events);

    if (this.autoSaveOnFloorChange) {
      this.saveManager.save('auto_floor', this.state);
    }

    if (targetFloorData.onEnterDialogueId) {
      const seenKey = `__floor_enter_${targetFloor}`;
      const enterDialogue = this.content.dialogues[targetFloorData.onEnterDialogueId];
      if (
        enterDialogue &&
        !this.state.storyFlags[seenKey] &&
        this.isDialogueEligible(enterDialogue)
      ) {
        this.state.storyFlags[seenKey] = true;
        this.openDialogue(enterDialogue, null, events);
      }
    }
  }

  teleportTo(targetFloor: number): GameActionResult {
    const events: GameEvent[] = [];

    if (this.state.ending) {
      return { ok: false, events, state: this.state, message: '旅程已终结' };
    }
    if (this.state.activeDialogueId || this.state.activeShopId) {
      return {
        ok: false,
        events,
        state: this.state,
        message: '请先结束当前对话或交易',
      };
    }
    if (!this.state.player.hasTeleporter) {
      const msg = '尚未获得【楼层传送器】！';
      events.push(
        { type: 'toast', message: msg, tone: 'warn' },
        { type: 'visual_fx', fx: { sfx: 'blocked' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }
    if (
      !this.state.floors[targetFloor] ||
      !this.state.visitedFloors.includes(targetFloor)
    ) {
      const msg = `尚未到达 ${targetFloor}F，无法传送`;
      events.push(
        { type: 'toast', message: msg, tone: 'warn' },
        { type: 'visual_fx', fx: { sfx: 'blocked' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }
    if (targetFloor === this.state.floor) {
      return { ok: false, events, state: this.state, message: '你已经在本层了' };
    }

    const preSnapshot = this.createUndoSnapshot();
    this.pushUndoSnapshot(preSnapshot);
    this.state.steps += 1;

    this.transitionToFloor(targetFloor, 'teleport', events);
    this.notify(events);
    return { ok: true, events, state: this.state, message: this.state.lastMessage };
  }

  // ---------------------------------------------------------------------------
  // Active Consumables: Holy Water, Pickaxe, Shadow Bomb, Symmetric Warp Feather
  // ---------------------------------------------------------------------------

  useHolyWater(): GameActionResult {
    const events: GameEvent[] = [];

    if (this.state.ending) {
      return { ok: false, events, state: this.state, message: '旅程已终结' };
    }
    if (this.state.activeDialogueId || this.state.activeShopId) {
      return {
        ok: false,
        events,
        state: this.state,
        message: '请先结束当前对话或交易',
      };
    }
    if (this.state.player.holyWaters <= 0) {
      const msg = '背包中没有【生命圣水】！';
      this.state.lastMessage = msg;
      events.push(
        { type: 'toast', message: msg, tone: 'warn' },
        { type: 'visual_fx', fx: { sfx: 'blocked' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    const preSnapshot = this.createUndoSnapshot();
    this.pushUndoSnapshot(preSnapshot);

    const healAmount = calculateHolyWaterHeal(this.state.player);
    this.state.player.holyWaters -= 1;
    this.state.player.hp += healAmount;
    this.state.steps += 1;

    const message = `饮下【生命圣水】，恢复了 ${healAmount} 点生命！`;
    this.state.lastMessage = message;

    events.push(
      { type: 'item_used', itemId: 'holy_water', message, healAmount },
      { type: 'toast', message, tone: 'success' },
      {
        type: 'visual_fx',
        fx: {
          sfx: 'holy_water',
          floatingText: {
            x: this.state.playerPos.x,
            y: this.state.playerPos.y,
            text: `+${healAmount} HP`,
            color: '#4ade80',
          },
        },
      },
    );

    this.notify(events);
    return { ok: true, events, state: this.state, message };
  }

  usePickaxe(dir?: Direction): GameActionResult {
    const events: GameEvent[] = [];

    if (this.state.ending) {
      return { ok: false, events, state: this.state, message: '旅程已终结' };
    }
    if (this.state.activeDialogueId || this.state.activeShopId) {
      return {
        ok: false,
        events,
        state: this.state,
        message: '请先结束当前对话或交易',
      };
    }
    if (this.state.player.pickaxes <= 0) {
      const msg = '背包中没有【破墙镐】！';
      this.state.lastMessage = msg;
      events.push(
        { type: 'toast', message: msg, tone: 'warn' },
        { type: 'visual_fx', fx: { sfx: 'blocked' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    const dirs: Direction[] = dir
      ? [dir]
      : [
          this.state.playerFacing,
          ...ALL_DIRECTIONS.filter((d) => d !== this.state.playerFacing),
        ];

    const floorData = this.getCurrentFloor();
    let foundPos: GridPos | null = null;
    let foundCell: CellData | null = null;

    // Pass 1: Prefer wall_sealed
    for (const d of dirs) {
      const tx = this.state.playerPos.x + DIRECTION_DELTAS[d].x;
      const ty = this.state.playerPos.y + DIRECTION_DELTAS[d].y;
      if (!isInBounds(tx, ty)) continue;
      const cell = floorData.grid[ty][tx];
      if (cell.tile === 'wall_sealed') {
        foundPos = { x: tx, y: ty };
        foundCell = cell;
        break;
      }
    }

    // Pass 2: Fallback to wall_cracked if no wall_sealed adjacent
    if (!foundCell) {
      for (const d of dirs) {
        const tx = this.state.playerPos.x + DIRECTION_DELTAS[d].x;
        const ty = this.state.playerPos.y + DIRECTION_DELTAS[d].y;
        if (!isInBounds(tx, ty)) continue;
        const cell = floorData.grid[ty][tx];
        if (cell.tile === 'wall_cracked') {
          foundPos = { x: tx, y: ty };
          foundCell = cell;
          break;
        }
      }
    }

    if (!foundCell || !foundPos) {
      const msg = '周围没有可敲碎的封印裂纹墙！';
      this.state.lastMessage = msg;
      events.push(
        { type: 'toast', message: msg, tone: 'warn' },
        { type: 'visual_fx', fx: { sfx: 'blocked' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    const preSnapshot = this.createUndoSnapshot();
    this.pushUndoSnapshot(preSnapshot);

    const oldTile: BaseTileType = foundCell.tile;
    this.getMutableCell(foundPos.x, foundPos.y).tile = 'floor';
    this.state.player.pickaxes -= 1;
    this.state.steps += 1;

    if (oldTile === 'wall_cracked') {
      const secretKey = getSecretKey(
        this.state.floor,
        foundPos.x,
        foundPos.y,
        foundCell,
      );
      if (!this.state.discoveredSecrets.includes(secretKey)) {
        this.state.discoveredSecrets.push(secretKey);
      }
      events.push({
        type: 'secret_revealed',
        pos: foundPos,
        secretsFound: this.state.discoveredSecrets.length,
        totalSecrets: this.state.totalSecrets,
      });
    }

    const message =
      oldTile === 'wall_sealed'
        ? '挥舞【破墙镐】击碎了封印之墙！'
        : '用【破墙镐】敲开了隐藏暗墙！';
    this.state.lastMessage = message;

    events.push(
      { type: 'wall_broken', pos: foundPos, tile: oldTile },
      { type: 'item_used', itemId: 'pickaxe', message, pos: foundPos },
      { type: 'toast', message, tone: 'success' },
      {
        type: 'visual_fx',
        fx: {
          sfx: 'pickaxe',
          floatingText: {
            x: foundPos.x,
            y: foundPos.y,
            text: '破壁!',
            color: '#fbbf24',
          },
          screenShake: { intensity: 6, durationMs: 220 },
        },
      },
    );

    this.notify(events);
    return { ok: true, events, state: this.state, message };
  }

  /**
   * Shadow Bomb: destroys an adjacent non-Boss, non-MiniBoss monster without granting gold/exp.
   */
  useBomb(dir?: Direction): GameActionResult {
    const events: GameEvent[] = [];

    if (this.state.ending) {
      return { ok: false, events, state: this.state, message: '旅程已终结' };
    }
    if (this.state.activeDialogueId || this.state.activeShopId) {
      return {
        ok: false,
        events,
        state: this.state,
        message: '请先结束当前对话或交易',
      };
    }
    if (this.state.player.bombs <= 0) {
      const msg = '背包中没有【暗影炸弹】！';
      this.state.lastMessage = msg;
      events.push(
        { type: 'toast', message: msg, tone: 'warn' },
        { type: 'visual_fx', fx: { sfx: 'blocked' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    const dirs: Direction[] = dir
      ? [dir]
      : [
          this.state.playerFacing,
          ...ALL_DIRECTIONS.filter((d) => d !== this.state.playerFacing),
        ];

    const floorData = this.getCurrentFloor();
    let targetPos: GridPos | null = null;
    let targetCell: CellData | null = null;
    let targetMonster: MonsterDef | null = null;
    let sawImmuneBoss = false;

    for (const d of dirs) {
      const tx = this.state.playerPos.x + DIRECTION_DELTAS[d].x;
      const ty = this.state.playerPos.y + DIRECTION_DELTAS[d].y;
      if (!isInBounds(tx, ty)) continue;
      const cell = floorData.grid[ty][tx];
      if (!cell.monsterId) continue;
      const monster = this.content.monsters[cell.monsterId];
      if (!monster) continue;
      if (monster.tags.includes('boss') || monster.tags.includes('miniboss')) {
        sawImmuneBoss = true;
        continue;
      }
      targetPos = { x: tx, y: ty };
      targetCell = cell;
      targetMonster = monster;
      break;
    }

    if (!targetCell || !targetPos || !targetMonster) {
      const msg = sawImmuneBoss
        ? '暗影炸弹仅对普通/精英怪生效，无法炸毁 Boss！'
        : '周围没有可炸毁的怪物！';
      this.state.lastMessage = msg;
      events.push(
        { type: 'toast', message: msg, tone: 'warn' },
        { type: 'visual_fx', fx: { sfx: 'blocked' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    const preSnapshot = this.createUndoSnapshot();
    this.pushUndoSnapshot(preSnapshot);

    this.getMutableCell(targetPos.x, targetPos.y).monsterId = undefined;
    this.state.player.bombs -= 1;
    this.state.bombsUsed = (this.state.bombsUsed ?? 0) + 1;
    this.state.steps += 1;

    const message = `引爆【暗影炸弹】，瞬间炸毁了【${targetMonster.name}】！（无金币与经验）`;
    this.state.lastMessage = message;

    events.push(
      {
        type: 'item_used',
        itemId: 'bomb',
        message,
        pos: targetPos,
        targetMonsterId: targetMonster.id,
      },
      { type: 'toast', message, tone: 'success' },
      {
        type: 'visual_fx',
        fx: {
          sfx: 'bomb',
          hitFlash: targetPos,
          bombExplosion: targetPos,
          floatingText: {
            x: targetPos.x,
            y: targetPos.y,
            text: '暗影爆破!',
            color: '#fb923c',
          },
          screenShake: { intensity: 7, durationMs: 240 },
        },
      },
    );

    this.checkAndUnlockSpecialDoors(this.state.floor, events);
    this.notify(events);
    return { ok: true, events, state: this.state, message };
  }

  /**
   * Symmetric Warp Feather: teleports player to `(GRID_SIZE - 1 - x, GRID_SIZE - 1 - y)` on the current floor.
   */
  useWarpFeather(): GameActionResult {
    const events: GameEvent[] = [];

    if (this.state.ending) {
      return { ok: false, events, state: this.state, message: '旅程已终结' };
    }
    if (this.state.activeDialogueId || this.state.activeShopId) {
      return {
        ok: false,
        events,
        state: this.state,
        message: '请先结束当前对话或交易',
      };
    }
    if (this.state.player.warpFeathers <= 0) {
      const msg = '背包中没有【对称飞羽】！';
      this.state.lastMessage = msg;
      events.push(
        { type: 'toast', message: msg, tone: 'warn' },
        { type: 'visual_fx', fx: { sfx: 'blocked' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    const preview = this.getWarpFeatherTarget();
    if (!preview.valid) {
      const msg = preview.reason ?? '对称落点无法着陆！';
      this.state.lastMessage = msg;
      events.push(
        { type: 'toast', message: msg, tone: 'warn' },
        { type: 'visual_fx', fx: { sfx: 'blocked' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    const floorData = this.getCurrentFloor();
    const destCell = floorData.grid[preview.to.y][preview.to.x];
    const preSnapshot = this.createUndoSnapshot();
    this.pushUndoSnapshot(preSnapshot);

    this.state.player.warpFeathers -= 1;
    this.state.warpsUsed = (this.state.warpsUsed ?? 0) + 1;
    this.state.playerPos = { ...preview.to };
    this.state.steps += 1;

    const message = `展开【对称飞羽】，瞬移至 (${preview.to.x}, ${preview.to.y})！`;
    this.state.lastMessage = message;

    events.push(
      {
        type: 'item_used',
        itemId: 'warp_feather',
        message,
        from: preview.from,
        to: preview.to,
        pos: preview.to,
      },
      { type: 'toast', message, tone: 'success' },
      {
        type: 'visual_fx',
        fx: {
          sfx: 'warp',
          warpEffect: { from: preview.from, to: preview.to },
          floatingText: {
            x: preview.to.x,
            y: preview.to.y,
            text: '对称瞬移!',
            color: '#38bdf8',
          },
        },
      },
    );

    // Apply non-fatal hazard at destination
    if (preview.hazard.totalDmg > 0) {
      this.applyNonFatalStepHazard(preview.hazard, preview.to, events);
    }

    // Trigger pressure plate if landing on one
    if (destCell.tile === 'plate') {
      this.triggerPlateIfPresent(destCell, preview.to, events);
    }

    // Pick up item at destination
    if (destCell.itemId) {
      const itemId = destCell.itemId;
      this.getMutableCell(preview.to.x, preview.to.y).itemId = undefined;
      this.applyItemPickup(itemId, preview.to, events);
    }

    // Handle stairs at destination
    if (destCell.tile === 'stairs_up') {
      const nextFloor = this.state.floor + 1;
      if (this.state.floors[nextFloor]) {
        this.transitionToFloor(nextFloor, 'stairs_up', events);
      }
      this.notify(events);
      return { ok: true, events, state: this.state, message: this.state.lastMessage };
    }

    if (destCell.tile === 'stairs_down') {
      const prevFloor = this.state.floor - 1;
      if (this.state.floors[prevFloor]) {
        this.transitionToFloor(prevFloor, 'stairs_down', events);
      }
      this.notify(events);
      return { ok: true, events, state: this.state, message: this.state.lastMessage };
    }

    // Floor step event at destination
    if (destCell.eventId) {
      const evtDialogue = this.content.dialogues[destCell.eventId];
      const evtKey = `__step_evt_${this.state.floor}_${preview.to.x}_${preview.to.y}`;
      if (
        evtDialogue &&
        !this.state.storyFlags[evtKey] &&
        this.isDialogueEligible(evtDialogue)
      ) {
        this.state.storyFlags[evtKey] = true;
        this.openDialogue(evtDialogue, null, events);
      }
    }

    this.notify(events);
    return { ok: true, events, state: this.state, message: this.state.lastMessage };
  }

  // ---------------------------------------------------------------------------
  // Shops (Gold Altars, EXP Elders, Merchant)
  // ---------------------------------------------------------------------------

  private openShop(
    shop: ShopDefinition,
    npcPos: GridPos | null,
    events: GameEvent[],
  ): void {
    this.state.activeDialogueId = null;
    this.state.activeShopId = shop.id;
    this.state.activeNpcPos = npcPos ? { ...npcPos } : null;
    events.push(
      { type: 'shop_open', shop },
      { type: 'visual_fx', fx: { sfx: 'dialogue' } },
    );
  }

  getEffectiveShopOption(
    shopId: string,
    optionId: string,
  ): EffectiveShopOption | null {
    const shop = this.content.shops[shopId];
    if (!shop) return null;
    const option = shop.options.find((o) => o.id === optionId);
    if (!option) return null;

    const originalCost =
      option.sellKey || option.cost === 0
        ? 0
        : shop.pricing === 'shared_linear'
          ? (shop.baseCost ?? 20) +
            (shop.costStep ?? 20) * (this.state.shopCounts[shopId] ?? 0)
          : (option.cost ?? 0);

    const cls = this.getHeroClassDef();
    const cost =
      shop.currency === 'gold' && cls.goldShopDiscount < 1 && originalCost > 0
        ? Math.max(1, Math.round(originalCost * cls.goldShopDiscount))
        : originalCost;

    const originalDef = option.def ?? 0;
    const isRespec = (option.atk ?? 0) < 0 || (option.def ?? 0) < 0;
    const def =
      originalDef > 0 && !isRespec && cls.shopDefPenalty > 0
        ? Math.max(1, originalDef - cls.shopDefPenalty)
        : originalDef;

    return {
      cost,
      originalCost,
      discounted: cost < originalCost,
      hp: option.hp ?? 0,
      atk: option.atk ?? 0,
      def,
      originalDef,
      defPenalized: def < originalDef,
      keys: option.keys ? { ...option.keys } : {},
      gold: option.gold,
      sellKey: option.sellKey ? { ...option.sellKey } : undefined,
      isFree: cost === 0 && !option.sellKey,
    };
  }

  getShopOptionCost(shopId: string, optionId: string): number {
    const effective = this.getEffectiveShopOption(shopId, optionId);
    return effective ? effective.cost : Infinity;
  }

  canBuyShopOption(
    shopId: string,
    optionId: string,
  ): { canBuy: boolean; cost: number; reason?: string } {
    const shop = this.content.shops[shopId];
    if (!shop) {
      return { canBuy: false, cost: Infinity, reason: '商店不存在' };
    }
    const option = shop.options.find((o) => o.id === optionId);
    if (!option) {
      return { canBuy: false, cost: Infinity, reason: '选项不存在' };
    }
    if (option.requiredFlag && !this.state.storyFlags[option.requiredFlag]) {
      return { canBuy: false, cost: Infinity, reason: '尚未解锁该选项' };
    }

    const optKey = `${shopId}:${optionId}`;
    const boughtCount = this.state.shopOptionCounts[optKey] ?? 0;
    if (
      option.maxPurchases !== undefined &&
      boughtCount >= option.maxPurchases
    ) {
      return { canBuy: false, cost: 0, reason: '已售罄' };
    }

    const cost = this.getShopOptionCost(shopId, optionId);

    if (option.sellKey) {
      const { color, amount } = option.sellKey;
      const have = this.state.player.keys[color];
      if (have < amount) {
        return {
          canBuy: false,
          cost: 0,
          reason: `${KEY_LABELS[color]}钥匙不足（需要 ${amount} 把，当前 ${have} 把）`,
        };
      }
    }

    if ((option.atk ?? 0) < 0) {
      const minAtk = option.minAtk ?? 10;
      const nextAtk = this.state.player.atk + (option.atk ?? 0);
      if (nextAtk < minAtk) {
        return {
          canBuy: false,
          cost,
          reason: `攻击力不足（转换后需至少保留 ${minAtk} 攻，当前 ${this.state.player.atk}）`,
        };
      }
    }

    if ((option.def ?? 0) < 0) {
      const minDef = option.minDef ?? 10;
      const nextDef = this.state.player.def + (option.def ?? 0);
      if (nextDef < minDef) {
        return {
          canBuy: false,
          cost,
          reason: `防御力不足（转换后需至少保留 ${minDef} 防，当前 ${this.state.player.def}）`,
        };
      }
    }

    if (cost > 0) {
      const available =
        shop.currency === 'gold' ? this.state.player.gold : this.state.player.exp;
      if (available < cost) {
        const currencyLabel = shop.currency === 'gold' ? '金币' : '经验';
        return {
          canBuy: false,
          cost,
          reason: `${currencyLabel}不足（需要 ${cost}，当前 ${available}）`,
        };
      }
    }

    return { canBuy: true, cost };
  }

  buyShopOption(shopId: string, optionId: string): GameActionResult {
    const events: GameEvent[] = [];
    const shop = this.content.shops[shopId];
    const check = this.canBuyShopOption(shopId, optionId);

    if (!shop || !check.canBuy) {
      const msg = check.reason ?? '无法购买';
      this.state.lastMessage = msg;
      events.push(
        { type: 'toast', message: msg, tone: 'warn' },
        { type: 'visual_fx', fx: { sfx: 'blocked' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    const option = shop.options.find((o) => o.id === optionId)!;
    const effective = this.getEffectiveShopOption(shopId, optionId)!;
    const preSnapshot = this.createUndoSnapshot();
    this.pushUndoSnapshot(preSnapshot);

    if (effective.cost > 0) {
      if (shop.currency === 'gold') {
        this.state.player.gold -= effective.cost;
      } else {
        this.state.player.exp -= effective.cost;
      }
    }

    if (effective.sellKey) {
      this.state.player.keys[effective.sellKey.color] -=
        effective.sellKey.amount;
    }

    if (effective.cost > 0 && !effective.sellKey) {
      this.state.shopCounts[shopId] = (this.state.shopCounts[shopId] ?? 0) + 1;
    }
    const optKey = `${shopId}:${optionId}`;
    this.state.shopOptionCounts[optKey] =
      (this.state.shopOptionCounts[optKey] ?? 0) + 1;

    if (effective.gold) this.state.player.gold += effective.gold;
    if (effective.hp) this.state.player.hp += effective.hp;
    if (effective.atk) this.state.player.atk += effective.atk;
    if (effective.def) this.state.player.def += effective.def;

    if (effective.keys.yellow) {
      this.state.player.keys.yellow += effective.keys.yellow;
    }
    if (effective.keys.blue) {
      this.state.player.keys.blue += effective.keys.blue;
    }
    if (effective.keys.red) {
      this.state.player.keys.red += effective.keys.red;
    }

    if (option.itemId) {
      this.applyItemPickup(option.itemId, this.state.playerPos, events, true);
    }

    if (option.setFlag) {
      this.state.storyFlags[option.setFlag] = true;
      this.checkAndUnlockSpecialDoors(this.state.floor, events);
    }

    this.state.steps += 1;

    let msg: string;
    if (effective.sellKey) {
      const { color, amount } = effective.sellKey;
      const goldSuffix = effective.gold ? `，获得 ${effective.gold} 金币` : '';
      msg = `出售 ${amount} 把【${KEY_LABELS[color]}钥匙】${goldSuffix}`;
    } else if (effective.isFree) {
      const deltas: string[] = [];
      if (effective.atk) {
        deltas.push(
          `攻击 ${effective.atk > 0 ? `+${effective.atk}` : `${effective.atk}`}`,
        );
      }
      if (effective.def) {
        deltas.push(
          `防御 ${effective.def > 0 ? `+${effective.def}` : `${effective.def}`}`,
        );
      }
      if (effective.hp) {
        deltas.push(
          `生命 ${effective.hp > 0 ? `+${effective.hp}` : `${effective.hp}`}`,
        );
      }
      const deltaNote = deltas.length > 0 ? `（${deltas.join('，')}）` : '';
      msg = `免费完成【${option.label}】${deltaNote}`;
    } else {
      const currencyLabel = shop.currency === 'gold' ? '金币' : '经验';
      const defNote = effective.defPenalized ? `（防御 +${effective.def}）` : '';
      msg = `消耗 ${effective.cost} ${currencyLabel}，兑换【${option.label}】${defNote}`;
    }
    this.state.lastMessage = msg;

    events.push(
      {
        type: 'shop_buy',
        shopId,
        optionId,
        cost: effective.cost,
        currency: shop.currency,
      },
      { type: 'toast', message: msg, tone: 'success' },
      { type: 'visual_fx', fx: { sfx: 'shop_buy' } },
    );

    if (effective.atk || effective.def || option.itemId) {
      this.checkHeroProgression(events);
    }

    this.notify(events);
    return { ok: true, events, state: this.state, message: this.state.lastMessage };
  }

  closeShop(): GameActionResult {
    const events: GameEvent[] = [];
    const shopId = this.state.activeShopId;
    if (!shopId) {
      return { ok: false, events, state: this.state };
    }
    this.state.activeShopId = null;
    this.state.activeNpcPos = null;
    events.push({ type: 'shop_close', shopId });
    this.notify(events);
    return { ok: true, events, state: this.state };
  }

  // ---------------------------------------------------------------------------
  // Dialogues, Story Flags & Dual Endings
  // ---------------------------------------------------------------------------

  private isDialogueEligible(dialogue: DialogueNode): boolean {
    if (dialogue.requiredFlag && !this.state.storyFlags[dialogue.requiredFlag]) {
      return false;
    }
    if (dialogue.unlessFlag && this.state.storyFlags[dialogue.unlessFlag]) {
      return false;
    }
    return true;
  }

  private openDialogue(
    dialogue: DialogueNode,
    npcPos: GridPos | null,
    events: GameEvent[],
  ): void {
    this.state.activeShopId = null;
    this.state.activeDialogueId = dialogue.id;
    this.state.activeNpcPos = npcPos ? { ...npcPos } : null;
    events.push(
      { type: 'dialogue_open', dialogue },
      { type: 'visual_fx', fx: { sfx: 'dialogue' } },
    );
  }

  private removeActiveNpcIfPresent(): void {
    const pos = this.state.activeNpcPos;
    if (!pos) return;
    const cell = this.getCell(pos.x, pos.y);
    if (cell && cell.npcId) {
      this.getMutableCell(pos.x, pos.y).npcId = undefined;
    }
  }

  advanceDialogue(): GameActionResult {
    const events: GameEvent[] = [];
    const dialogue = this.getActiveDialogue();
    if (!dialogue) {
      return { ok: false, events, state: this.state };
    }
    if (dialogue.choices && dialogue.choices.length > 0) {
      return {
        ok: false,
        events,
        state: this.state,
        message: '请选择一个对话选项',
      };
    }

    const hasSideEffects = Boolean(
      dialogue.setFlags?.length ||
        dialogue.giveItems?.length ||
        dialogue.removeNpcOnComplete ||
        dialogue.triggerEnding,
    );
    if (hasSideEffects) {
      this.pushUndoSnapshot(this.createUndoSnapshot());
    }

    const npcPos = this.state.activeNpcPos
      ? { ...this.state.activeNpcPos }
      : null;

    if (dialogue.setFlags) {
      for (const flag of dialogue.setFlags) {
        this.state.storyFlags[flag] = true;
      }
    }
    if (dialogue.giveItems) {
      for (const itemId of dialogue.giveItems) {
        this.applyItemPickup(itemId, this.state.playerPos, events, true);
      }
      this.checkHeroProgression(events);
    }
    if (dialogue.removeNpcOnComplete) {
      this.removeActiveNpcIfPresent();
    }

    this.checkAndUnlockSpecialDoors(this.state.floor, events);

    this.state.activeDialogueId = null;
    events.push({ type: 'dialogue_close', dialogueId: dialogue.id });

    if (dialogue.triggerEnding) {
      this.triggerEnding(dialogue.triggerEnding, events);
    } else if (
      dialogue.nextDialogueId &&
      this.content.dialogues[dialogue.nextDialogueId]
    ) {
      this.openDialogue(
        this.content.dialogues[dialogue.nextDialogueId],
        npcPos,
        events,
      );
    } else if (dialogue.openShopId && this.content.shops[dialogue.openShopId]) {
      this.openShop(this.content.shops[dialogue.openShopId], npcPos, events);
    } else {
      this.state.activeNpcPos = null;
    }

    this.notify(events);
    return { ok: true, events, state: this.state, message: this.state.lastMessage };
  }

  chooseDialogueOption(choiceId: string): GameActionResult {
    const events: GameEvent[] = [];
    const dialogue = this.getActiveDialogue();
    if (!dialogue) {
      return { ok: false, events, state: this.state, message: '当前没有活动对话' };
    }

    const choice = dialogue.choices?.find((c) => c.id === choiceId);
    if (!choice) {
      return { ok: false, events, state: this.state, message: '无效的对话选项' };
    }

    this.pushUndoSnapshot(this.createUndoSnapshot());
    const npcPos = this.state.activeNpcPos
      ? { ...this.state.activeNpcPos }
      : null;

    let gaveAnyItems = false;

    if (dialogue.setFlags) {
      for (const flag of dialogue.setFlags) {
        this.state.storyFlags[flag] = true;
      }
    }
    if (dialogue.giveItems) {
      for (const itemId of dialogue.giveItems) {
        this.applyItemPickup(itemId, this.state.playerPos, events, true);
        gaveAnyItems = true;
      }
    }

    if (choice.setFlags) {
      for (const flag of choice.setFlags) {
        this.state.storyFlags[flag] = true;
      }
    }
    if (choice.giveItems) {
      for (const itemId of choice.giveItems) {
        this.applyItemPickup(itemId, this.state.playerPos, events, true);
        gaveAnyItems = true;
      }
    }
    if (gaveAnyItems) {
      this.checkHeroProgression(events);
    }
    if (choice.removeNpc || dialogue.removeNpcOnComplete) {
      this.removeActiveNpcIfPresent();
    }

    this.checkAndUnlockSpecialDoors(this.state.floor, events);

    this.state.activeDialogueId = null;
    events.push({ type: 'dialogue_close', dialogueId: dialogue.id });

    if (choice.triggerEnding) {
      this.triggerEnding(choice.triggerEnding, events);
    } else if (
      choice.nextDialogueId &&
      this.content.dialogues[choice.nextDialogueId]
    ) {
      this.openDialogue(
        this.content.dialogues[choice.nextDialogueId],
        npcPos,
        events,
      );
    } else if (choice.openShopId && this.content.shops[choice.openShopId]) {
      this.openShop(this.content.shops[choice.openShopId], npcPos, events);
    } else if (dialogue.openShopId && this.content.shops[dialogue.openShopId]) {
      this.openShop(this.content.shops[dialogue.openShopId], npcPos, events);
    } else {
      this.state.activeNpcPos = null;
    }

    this.notify(events);
    return { ok: true, events, state: this.state, message: this.state.lastMessage };
  }

  closeDialogue(): GameActionResult {
    const dialogue = this.getActiveDialogue();
    if (!dialogue) {
      return { ok: false, events: [], state: this.state };
    }
    if (!dialogue.choices || dialogue.choices.length === 0) {
      return this.advanceDialogue();
    }
    const events: GameEvent[] = [
      { type: 'dialogue_close', dialogueId: dialogue.id },
    ];
    this.state.activeDialogueId = null;
    this.state.activeNpcPos = null;
    this.notify(events);
    return { ok: true, events, state: this.state };
  }

  private calculateGrade(
    remainingHp: number,
    secretsFound: number,
    totalSecrets: number,
    steps: number,
  ): ClearGrade {
    const secretRatio = totalSecrets > 0 ? secretsFound / totalSecrets : 1;
    if (
      (secretRatio >= 0.75 && remainingHp >= 1200) ||
      (secretRatio >= 1 && remainingHp >= 600) ||
      (remainingHp >= 2500 && secretRatio >= 0.5)
    ) {
      return 'S';
    }
    if (remainingHp >= 400 || secretRatio >= 0.5 || steps <= 6000) {
      return 'A';
    }
    return 'B';
  }

  private triggerEnding(endingId: EndingId, events: GameEvent[]): void {
    const copy = ENDING_COPY[endingId];
    const secretsFound = this.state.discoveredSecrets.length;
    const totalSecrets = this.state.totalSecrets;
    const remainingHp = this.state.player.hp;
    const steps = this.state.steps;

    const result: EndingResult = {
      endingId,
      title: copy.title,
      epilogue: copy.epilogue,
      grade: this.calculateGrade(remainingHp, secretsFound, totalSecrets, steps),
      steps,
      remainingHp,
      secretsFound,
      totalSecrets,
      heroClass: this.getHeroClass(),
      difficulty: this.getDifficulty(),
      bombsUsed: this.state.bombsUsed ?? 0,
      warpsUsed: this.state.warpsUsed ?? 0,
    };

    this.state.ending = result;
    this.state.activeDialogueId = null;
    this.state.activeShopId = null;
    this.state.activeNpcPos = null;
    this.state.lastMessage = `通关达成：${result.title}（评级 ${result.grade}）`;

    events.push(
      { type: 'ending_reached', result },
      { type: 'visual_fx', fx: { sfx: 'ending' } },
    );
  }

  // ---------------------------------------------------------------------------
  // Undo, Save/Load, Serialization & Reset
  // ---------------------------------------------------------------------------

  undo(): GameActionResult {
    const events: GameEvent[] = [];
    if (this.undoStack.length === 0) {
      const msg = '没有可撤回的步骤';
      events.push(
        { type: 'toast', message: msg, tone: 'info' },
        { type: 'visual_fx', fx: { sfx: 'blocked' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    const previous = this.undoStack.pop()!;
    this.state = previous;
    this.state.lastMessage = '已撤回上一步操作';

    events.push(
      { type: 'undo' },
      { type: 'toast', message: '已撤回上一步', tone: 'info' },
      { type: 'visual_fx', fx: { sfx: 'undo' } },
    );

    this.notify(events);
    return { ok: true, events, state: this.state, message: '已撤回上一步' };
  }

  saveToSlot(slotId: SaveSlotId): SaveSlotMeta {
    return this.saveManager.save(slotId, this.state);
  }

  loadFromSlot(slotId: SaveSlotId): GameActionResult {
    const events: GameEvent[] = [];
    const loaded = this.saveManager.load(slotId);
    if (!loaded) {
      const msg = '该存档槽为空或版本不兼容';
      events.push(
        { type: 'toast', message: msg, tone: 'warn' },
        { type: 'visual_fx', fx: { sfx: 'blocked' } },
      );
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    this.state = normalizeGameState(cloneGameState(loaded.state));
    this.defaultHeroClass = this.getHeroClass();
    this.defaultDifficulty = this.getDifficulty();
    this.undoStack = [];
    const cls = this.getHeroClassDef();
    const diffDef = this.getDifficultyDef();
    const msg = `已读取存档（${diffDef.name} · ${cls.name} · ${this.state.floor}F · ${loaded.meta.floorTitle}）`;
    this.state.lastMessage = msg;

    events.push(
      { type: 'save_loaded', slotId },
      { type: 'toast', message: msg, tone: 'success' },
      { type: 'visual_fx', fx: { sfx: 'teleport' } },
    );

    this.notify(events);
    return { ok: true, events, state: this.state, message: msg };
  }

  listSaveSlots(): Record<SaveSlotId, SaveSlotMeta | null> {
    return this.saveManager.listSlots();
  }

  serialize(): string {
    return serializeGameState(this.state);
  }

  loadState(stateOrJson: GameState | string): GameActionResult {
    const events: GameEvent[] = [];
    const parsed =
      typeof stateOrJson === 'string'
        ? deserializeGameState(stateOrJson)
        : isValidGameState(stateOrJson)
          ? normalizeGameState(cloneGameState(stateOrJson))
          : null;

    if (!parsed) {
      const msg = '存档状态格式无效或版本不兼容';
      events.push({ type: 'toast', message: msg, tone: 'danger' });
      this.notify(events);
      return { ok: false, events, state: this.state, message: msg };
    }

    this.state = parsed;
    this.defaultHeroClass = this.getHeroClass();
    this.defaultDifficulty = this.getDifficulty();
    this.undoStack = [];
    events.push({ type: 'save_loaded', slotId: 'auto_floor' });
    this.notify(events);
    return { ok: true, events, state: this.state };
  }

  reset(
    heroClass?: HeroClassId,
    difficulty?: DifficultyMode,
  ): GameActionResult {
    const events: GameEvent[] = [];
    const explicitClass = isValidHeroClass(heroClass) ? heroClass : undefined;
    const explicitDiff = isValidDifficulty(difficulty) ? difficulty : undefined;
    if (explicitClass) {
      this.defaultHeroClass = explicitClass;
    }
    if (explicitDiff) {
      this.defaultDifficulty = explicitDiff;
    }
    this.state = this.buildInitialState(explicitClass, explicitDiff, false);
    this.undoStack = [];
    const cls = this.getHeroClassDef();
    const diffDef = this.getDifficultyDef();
    const msg =
      explicitClass || explicitDiff
        ? `以【${diffDef.name} · ${cls.name}】开启新的冒险！`
        : '开启新的冒险！';
    events.push({ type: 'toast', message: msg, tone: 'info' });
    this.notify(events);
    return { ok: true, events, state: this.state, message: msg };
  }

  startNewGame(
    heroClass: HeroClassId = DEFAULT_HERO_CLASS,
    difficulty: DifficultyMode = DEFAULT_DIFFICULTY,
  ): GameActionResult {
    const resolvedClass: HeroClassId = isValidHeroClass(heroClass)
      ? heroClass
      : DEFAULT_HERO_CLASS;
    const resolvedDiff: DifficultyMode = isValidDifficulty(difficulty)
      ? difficulty
      : DEFAULT_DIFFICULTY;
    this.defaultHeroClass = resolvedClass;
    this.defaultDifficulty = resolvedDiff;
    const events: GameEvent[] = [];
    this.state = this.buildInitialState(resolvedClass, resolvedDiff, true);
    this.undoStack = [];
    const cls = this.getHeroClassDef();
    const diffDef = this.getDifficultyDef();
    const msg = `以【${diffDef.name} · ${cls.name}】开启新的冒险！`;
    this.state.lastMessage = msg;
    events.push({ type: 'toast', message: msg, tone: 'info' });
    this.notify(events);
    return { ok: true, events, state: this.state, message: msg };
  }
}
