import { describe, expect, it } from 'vitest';
import { CC_PORTRAIT_DATA_URL } from '../src/assets/ccPortrait';
import {
  HD_ATLAS_DATA_URLS,
  HD_SPRITE_COUNT,
  HD_SPRITE_KEYS,
  HD_SPRITE_RECTS,
  HD_SPRITES,
} from '../src/assets/hdSprites';
import { calculateCombatPreview } from '../src/core/combat';
import { GameEngine } from '../src/core/gameEngine';
import { SaveManager, type StorageLike } from '../src/core/saveManager';
import {
  GRID_SIZE,
  TOTAL_FLOORS,
  type ActTheme,
  type BaseTileType,
  type CellData,
  type DifficultyMode,
  type Direction,
  type EndingId,
  type FloorData,
  type GridPos,
  type HeroClassId,
  type HeroRank,
  type ItemId,
  type MonsterId,
  type NpcId,
} from '../src/core/types';
import {
  DIALOGUES,
  FLOORS,
  GAME_CONTENT,
  INITIAL_PLAYER,
  ITEMS,
  MONSTERS,
  NPCS,
  SHOPS,
  TOTAL_SECRETS,
} from '../src/data/floors';
import {
  CanvasRenderer,
  DEFAULT_TILE_SIZE,
  VIEWPORT_TILES,
  drawHdEntity,
} from '../src/render/canvasRenderer';
import {
  ACT_PALETTES,
  ALL_SPRITE_KEYS,
  HERO_CLASS_RANK_PALETTES,
  HERO_RANK_SPRITES,
  HERO_SPRITE_IDS,
  HI_RES_SPRITE_SIZE,
  ITEM_SPRITE_IDS,
  MONSTER_SPRITE_IDS,
  NPC_SPRITE_IDS,
  TILE_SPRITE_IDS,
  defaultSpriteAtlas,
  getHeroRankPalette,
  hasHdSprite,
  hasSprite,
  renderHdSpriteToDataURL,
  resolveHdSpriteKey,
  whenHdSpritesReady,
} from '../src/render/pixelSprites';

const DIRS: readonly { dir: Direction; dx: number; dy: number }[] = [
  { dir: 'up', dx: 0, dy: -1 },
  { dir: 'down', dx: 0, dy: 1 },
  { dir: 'left', dx: -1, dy: 0 },
  { dir: 'right', dx: 1, dy: 0 },
];

const IMPASSABLE_TILES: ReadonlySet<BaseTileType> = new Set([
  'wall',
  'torch_wall',
  'lava',
  'void',
]);

const WALKABLE_TILES: ReadonlySet<BaseTileType> = new Set([
  'floor',
  'plate',
  'plate_active',
  'terrain_frost',
  'terrain_lava',
  'stairs_up',
  'stairs_down',
]);

function inBounds(x: number, y: number): boolean {
  return x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE;
}

function posKey(x: number, y: number): string {
  return `${x},${y}`;
}

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

/**
 * Flood-fill reachability helper on a single 17x17 floor grid for structural auditing.
 * Treats stairs as reachable endpoints (player doesn't pass through stairs without changing floors).
 */
function floodReachable(
  floor: FloorData,
  start: GridPos,
  blocked: (cell: CellData, x: number, y: number) => boolean,
  removableNpcs: ReadonlySet<NpcId> = new Set(),
): Set<string> {
  const visited = new Set<string>();
  const queue: GridPos[] = [start];
  visited.add(posKey(start.x, start.y));

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curCell = floor.grid[cur.y][cur.x];
    if (
      (cur.x !== start.x || cur.y !== start.y) &&
      (curCell.tile === 'stairs_up' || curCell.tile === 'stairs_down')
    ) {
      continue;
    }
    if (
      (cur.x !== start.x || cur.y !== start.y) &&
      curCell.npcId &&
      !removableNpcs.has(curCell.npcId)
    ) {
      continue;
    }

    for (const { dx, dy } of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const key = posKey(nx, ny);
      if (visited.has(key)) continue;
      const cell = floor.grid[ny][nx];
      if (blocked(cell, nx, ny)) continue;
      visited.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return visited;
}

/**
 * Flood-fill that also expands via Symmetric Warp Feather `(16 - x, 16 - y)` from any
 * reachable walkable tile without monster/NPC/door, used for full-floor reachability audit.
 */
function floodReachableWithWarp(
  floor: FloorData,
  start: GridPos,
  blocked: (cell: CellData, x: number, y: number) => boolean,
  removableNpcs: ReadonlySet<NpcId> = new Set(),
): Set<string> {
  const visited = floodReachable(floor, start, blocked, removableNpcs);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const k of [...visited]) {
      const [x, y] = k.split(',').map(Number);
      const srcCell = floor.grid[y][x];
      if (!WALKABLE_TILES.has(srcCell.tile) || srcCell.monsterId || srcCell.npcId) {
        continue;
      }
      const tx = GRID_SIZE - 1 - x;
      const ty = GRID_SIZE - 1 - y;
      const tKey = posKey(tx, ty);
      if (visited.has(tKey)) continue;
      const destCell = floor.grid[ty][tx];
      if (!WALKABLE_TILES.has(destCell.tile) || destCell.monsterId || destCell.npcId) {
        continue;
      }
      const sub = floodReachable(floor, { x: tx, y: ty }, blocked, removableNpcs);
      for (const sk of sub) {
        if (!visited.has(sk)) {
          visited.add(sk);
          expanded = true;
        }
      }
    }
  }
  return visited;
}

const REMOVABLE_STORY_NPCS = new Set<NpcId>(
  Object.values(DIALOGUES)
    .filter((d) => d.removeNpcOnComplete && d.npcId)
    .map((d) => d.npcId!),
);

// =============================================================================
// 1. 50-Floor × 17×17 Structural, Coverage, Sprite, CC Portrait & Anti-Bypass Audits
// =============================================================================

describe('v4 50-Floor x 17x17 Structural, Coverage, Sprite, Camera & Anti-Bypass Audits', () => {
  it('defines all 50 floors in order with 17x17 enclosed grids and proper 5-Act themes', () => {
    expect(FLOORS).toHaveLength(TOTAL_FLOORS);
    expect(TOTAL_FLOORS).toBe(50);
    expect(GRID_SIZE).toBe(17);

    for (let i = 0; i < TOTAL_FLOORS; i++) {
      const f = FLOORS[i];
      expect(f.floor).toBe(i + 1);
      expect(f.grid).toHaveLength(GRID_SIZE);
      for (let y = 0; y < GRID_SIZE; y++) {
        expect(f.grid[y]).toHaveLength(GRID_SIZE);
        for (let x = 0; x < GRID_SIZE; x++) {
          const isBorder = x === 0 || y === 0 || x === GRID_SIZE - 1 || y === GRID_SIZE - 1;
          if (isBorder) {
            expect(
              IMPASSABLE_TILES.has(f.grid[y][x].tile),
              `${f.floor}F border (${x},${y}) must be impassable, got ${f.grid[y][x].tile}`,
            ).toBe(true);
          }
        }
      }
      const expectedTheme: ActTheme =
        f.floor <= 10
          ? 'act1'
          : f.floor <= 20
            ? 'act2'
            : f.floor <= 30
              ? 'act3'
              : f.floor <= 40
                ? 'act4'
                : 'act5';
      expect(f.theme, `${f.floor}F theme`).toBe(expectedTheme);
    }
  });

  it('has valid walkable, monster-free, aura-hazard-free spawns and clean stair connectivity on all 50 floors', () => {
    for (const f of FLOORS) {
      for (const [label, spawn] of [
        ['downSpawn', f.downSpawn],
        ['upSpawn', f.upSpawn],
      ] as const) {
        expect(inBounds(spawn.x, spawn.y), `${f.floor}F ${label} out of bounds`).toBe(true);
        const cell = f.grid[spawn.y][spawn.x];
        expect(cell.tile, `${f.floor}F ${label} must be floor`).toBe('floor');
        expect(cell.monsterId, `${f.floor}F ${label} cannot contain monster`).toBeUndefined();
        expect(cell.npcId, `${f.floor}F ${label} cannot contain NPC`).toBeUndefined();

        // Spawns must NOT sit orthogonally adjacent to an aura_drain monster
        for (const { dx, dy } of DIRS) {
          const nx = spawn.x + dx;
          const ny = spawn.y + dy;
          if (!inBounds(nx, ny)) continue;
          const mId = f.grid[ny][nx].monsterId;
          if (mId) {
            expect(
              MONSTERS[mId].traits.includes('aura_drain'),
              `${f.floor}F ${label} (${spawn.x},${spawn.y}) sits in aura_drain of ${mId} at (${nx},${ny})`,
            ).toBe(false);
          }
        }
      }

      const stairsUp: GridPos[] = [];
      const stairsDown: GridPos[] = [];
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          if (f.grid[y][x].tile === 'stairs_up') stairsUp.push({ x, y });
          if (f.grid[y][x].tile === 'stairs_down') stairsDown.push({ x, y });
        }
      }

      if (f.floor < TOTAL_FLOORS) {
        expect(stairsUp.length, `${f.floor}F must have exactly 1 stairs_up`).toBe(1);
        const distUp =
          Math.abs(stairsUp[0].x - f.upSpawn.x) + Math.abs(stairsUp[0].y - f.upSpawn.y);
        expect(distUp, `${f.floor}F upSpawn should be adjacent to stairs_up`).toBeLessThanOrEqual(2);
      } else {
        expect(stairsUp.length, '50F should not have stairs_up').toBe(0);
      }

      if (f.floor > 1) {
        expect(stairsDown.length, `${f.floor}F must have exactly 1 stairs_down`).toBe(1);
        const distDown =
          Math.abs(stairsDown[0].x - f.downSpawn.x) + Math.abs(stairsDown[0].y - f.downSpawn.y);
        expect(distDown, `${f.floor}F downSpawn should be adjacent to stairs_down`).toBeLessThanOrEqual(2);
      }
    }
  });

  it('verifies 100% canonical coverage of all 54 monsters, 31 items, 12 NPCs (incl. CC & portrait), 18 tiles, and dialogues', () => {
    expect(Object.keys(MONSTERS)).toHaveLength(54);
    expect(Object.keys(ITEMS)).toHaveLength(31);
    expect(Object.keys(NPCS)).toHaveLength(12);
    expect(TILE_SPRITE_IDS).toHaveLength(18);

    // CC identity & embedded pixel portrait verification
    expect(NPCS.npc_princess.name).toBe('CC');
    expect(typeof CC_PORTRAIT_DATA_URL).toBe('string');
    expect(CC_PORTRAIT_DATA_URL.startsWith('data:image/')).toBe(true);
    expect(CC_PORTRAIT_DATA_URL.length).toBeGreaterThan(2000);

    // Confirm zero legacy "公主" references remain in NPCS or DIALOGUES
    for (const npc of Object.values(NPCS)) {
      expect(npc.name).not.toContain('公主');
      expect(npc.title ?? '').not.toContain('公主');
    }
    for (const dlg of Object.values(DIALOGUES)) {
      for (const line of dlg.lines) {
        expect(line.speaker, `Dialogue ${dlg.id} speaker`).not.toContain('公主');
        expect(line.text, `Dialogue ${dlg.id} text`).not.toContain('公主');
      }
    }

    const usedMonsters = new Set<MonsterId>();
    const usedItems = new Set<ItemId>();
    const usedNpcs = new Set<NpcId>();

    for (const f of FLOORS) {
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const cell = f.grid[y][x];
          expect(hasSprite(cell.tile), `Missing tile sprite: ${cell.tile}`).toBe(true);

          if (cell.monsterId) {
            expect(MONSTERS[cell.monsterId], `Unknown monsterId ${cell.monsterId} on ${f.floor}F`).toBeDefined();
            expect(hasSprite(cell.monsterId), `Missing monster sprite: ${cell.monsterId}`).toBe(true);
            usedMonsters.add(cell.monsterId);
          }
          if (cell.itemId) {
            expect(ITEMS[cell.itemId], `Unknown itemId ${cell.itemId} on ${f.floor}F`).toBeDefined();
            expect(hasSprite(cell.itemId), `Missing item sprite: ${cell.itemId}`).toBe(true);
            usedItems.add(cell.itemId);
          }
          if (cell.npcId) {
            expect(NPCS[cell.npcId], `Unknown npcId ${cell.npcId} on ${f.floor}F`).toBeDefined();
            expect(hasSprite(cell.npcId), `Missing NPC sprite: ${cell.npcId}`).toBe(true);
            usedNpcs.add(cell.npcId);
          }
        }
      }
    }

    for (const id of Object.keys(MONSTERS) as MonsterId[]) {
      expect(hasSprite(id), `Monster sprite missing: ${id}`).toBe(true);
      expect(MONSTER_SPRITE_IDS).toContain(id);
    }
    for (const id of Object.keys(ITEMS) as ItemId[]) {
      expect(hasSprite(id), `Item sprite missing: ${id}`).toBe(true);
      expect(ITEM_SPRITE_IDS).toContain(id);
    }
    for (const id of Object.keys(NPCS) as NpcId[]) {
      expect(hasSprite(id), `NPC sprite missing: ${id}`).toBe(true);
      expect(NPC_SPRITE_IDS).toContain(id);
    }
    for (const tile of TILE_SPRITE_IDS) {
      expect(hasSprite(tile)).toBe(true);
    }
    for (const hero of HERO_SPRITE_IDS) {
      expect(hasSprite(hero)).toBe(true);
    }

    for (const d of Object.values(DIALOGUES)) {
      if (d.giveItems) {
        for (const itemId of d.giveItems) {
          expect(ITEMS[itemId]).toBeDefined();
          usedItems.add(itemId);
        }
      }
      if (d.openShopId) {
        expect(SHOPS[d.openShopId], `Dialogue ${d.id} unknown shop ${d.openShopId}`).toBeDefined();
      }
      if (d.nextDialogueId) {
        expect(DIALOGUES[d.nextDialogueId], `Dialogue ${d.id} unknown next ${d.nextDialogueId}`).toBeDefined();
      }
      for (const line of d.lines) {
        const speakerSprite = line.speakerNpcId ?? d.npcId;
        expect(speakerSprite, `Dialogue ${d.id} missing speakerNpcId/npcId`).toBeDefined();
        expect(hasSprite(speakerSprite!), `Missing portrait sprite: ${speakerSprite}`).toBe(true);
      }
    }

    expect(usedMonsters.size).toBe(54);
    expect(usedItems.size).toBe(31);
    expect(usedNpcs.size).toBe(12);
  });

  it('verifies full reachability (with warp vaults), plate/gate pairing, and global key/pickaxe/secret counts across all 50 floors', () => {
    let totalYellowKeys = INITIAL_PLAYER.keys.yellow;
    let totalBlueKeys = INITIAL_PLAYER.keys.blue;
    let totalRedKeys = INITIAL_PLAYER.keys.red;
    let totalYellowDoors = 0;
    let totalBlueDoors = 0;
    let totalRedDoors = 0;
    let totalPickaxes = 0;
    let totalSealedWalls = 0;
    let totalCrackedWalls = 0;
    let totalBombs = 0;
    let totalWarpFeathers = 0;

    const issues: string[] = [];

    for (const f of FLOORS) {
      const reachable = floodReachableWithWarp(
        f,
        f.downSpawn,
        (cell) => IMPASSABLE_TILES.has(cell.tile),
        REMOVABLE_STORY_NPCS,
      );

      const plateIds = new Set<string>();
      const gateIds = new Set<string>();

      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const cell = f.grid[y][x];
          const isInteractive = Boolean(
            cell.monsterId ||
              cell.itemId ||
              cell.npcId ||
              cell.tile === 'stairs_up' ||
              cell.tile === 'stairs_down' ||
              cell.tile === 'wall_cracked' ||
              cell.tile === 'wall_sealed' ||
              cell.tile === 'door_yellow' ||
              cell.tile === 'door_blue' ||
              cell.tile === 'door_red' ||
              cell.tile === 'door_special' ||
              cell.tile === 'door_gate' ||
              cell.tile === 'plate',
          );
          if (isInteractive && !reachable.has(posKey(x, y))) {
            issues.push(
              `Unreachable: ${f.floor}F (${x},${y}) [${cell.tile}/${cell.monsterId ?? cell.itemId ?? cell.npcId ?? ''}]`,
            );
          }

          if (cell.tile === 'plate') {
            if (!cell.plateId) issues.push(`${f.floor}F plate at (${x},${y}) missing plateId`);
            else plateIds.add(cell.plateId);
          }
          if (cell.tile === 'door_gate') {
            if (!cell.plateId) issues.push(`${f.floor}F door_gate at (${x},${y}) missing plateId`);
            else gateIds.add(cell.plateId);
          }

          if (cell.itemId === 'key_yellow') totalYellowKeys++;
          if (cell.itemId === 'key_blue') totalBlueKeys++;
          if (cell.itemId === 'key_red') totalRedKeys++;
          if (cell.itemId === 'pickaxe') totalPickaxes++;
          if (cell.itemId === 'bomb') totalBombs++;
          if (cell.itemId === 'warp_feather') totalWarpFeathers++;
          if (cell.tile === 'door_yellow') totalYellowDoors++;
          if (cell.tile === 'door_blue') totalBlueDoors++;
          if (cell.tile === 'door_red') totalRedDoors++;
          if (cell.tile === 'wall_sealed') totalSealedWalls++;
          if (cell.tile === 'wall_cracked') totalCrackedWalls++;
        }
      }

      for (const pid of plateIds) {
        if (!gateIds.has(pid)) issues.push(`${f.floor}F plate "${pid}" has no matching door_gate`);
      }
      for (const gid of gateIds) {
        if (!plateIds.has(gid)) issues.push(`${f.floor}F door_gate "${gid}" has no matching plate`);
      }
    }

    expect(issues).toEqual([]);
    expect(totalCrackedWalls).toBe(TOTAL_SECRETS);
    expect(totalCrackedWalls).toBeGreaterThanOrEqual(8);
    expect(totalBombs).toBeGreaterThanOrEqual(4);
    expect(totalWarpFeathers).toBeGreaterThanOrEqual(4);
    expect(totalYellowKeys, `Yellow keys (${totalYellowKeys}) < doors (${totalYellowDoors})`).toBeGreaterThanOrEqual(totalYellowDoors);
    expect(totalBlueKeys, `Blue keys (${totalBlueKeys}) < doors (${totalBlueDoors})`).toBeGreaterThanOrEqual(totalBlueDoors);
    expect(totalRedKeys, `Red keys (${totalRedKeys}) < doors (${totalRedDoors})`).toBeGreaterThanOrEqual(totalRedDoors);
    expect(totalPickaxes, `Pickaxes (${totalPickaxes}) < sealed walls (${totalSealedWalls})`).toBeGreaterThanOrEqual(totalSealedWalls);
  });

  it('enforces strict map-cut anti-bypass checks for all 5 Major Bosses (10F/20F/30F/40F/50F), secrets, sealed vaults, and symmetric warp vaults', () => {
    const issues: string[] = [];

    for (const f of FLOORS) {
      const walkOnlyReach = floodReachable(
        f,
        f.downSpawn,
        (cell) => IMPASSABLE_TILES.has(cell.tile),
        REMOVABLE_STORY_NPCS,
      );

      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const cell = f.grid[y][x];

          // Every wall_cracked must walk-gate >= 1 item
          if (cell.tile === 'wall_cracked') {
            const withoutCracked = floodReachable(
              f,
              f.downSpawn,
              (c, cx, cy) => IMPASSABLE_TILES.has(c.tile) || (cx === x && cy === y),
              REMOVABLE_STORY_NPCS,
            );
            const gatedItems = [...walkOnlyReach].filter((k) => {
              if (withoutCracked.has(k)) return false;
              const [gx, gy] = k.split(',').map(Number);
              return Boolean(f.grid[gy][gx].itemId);
            });
            if (gatedItems.length === 0) {
              issues.push(`${f.floor}F wall_cracked at (${x},${y}) [${cell.secretId}] bypassed (gates 0 items)`);
            }
          }

          // Every wall_sealed must walk-gate >= 1 item
          if (cell.tile === 'wall_sealed') {
            const withoutSealed = floodReachable(
              f,
              f.downSpawn,
              (c, cx, cy) => IMPASSABLE_TILES.has(c.tile) || (cx === x && cy === y),
              REMOVABLE_STORY_NPCS,
            );
            const gatedItems = [...walkOnlyReach].filter((k) => {
              if (withoutSealed.has(k)) return false;
              const [gx, gy] = k.split(',').map(Number);
              return Boolean(f.grid[gy][gx].itemId);
            });
            if (gatedItems.length === 0) {
              issues.push(`${f.floor}F wall_sealed at (${x},${y}) bypassed (gates 0 items)`);
            }
          }

          // Every keyed door that seals a dead-end room must guard >= 1 meaningful entity (or a symmetric warp launch pad!)
          if (
            cell.tile === 'door_yellow' ||
            cell.tile === 'door_blue' ||
            cell.tile === 'door_red'
          ) {
            const withoutDoor = floodReachable(
              f,
              f.downSpawn,
              (c, cx, cy) => IMPASSABLE_TILES.has(c.tile) || (cx === x && cy === y),
              REMOVABLE_STORY_NPCS,
            );
            const withoutDoorAndGates = floodReachable(
              f,
              f.downSpawn,
              (c, cx, cy) =>
                IMPASSABLE_TILES.has(c.tile) || c.tile === 'door_gate' || (cx === x && cy === y),
              REMOVABLE_STORY_NPCS,
            );
            const gatedNonDoor = [...walkOnlyReach].filter(
              (k) => !withoutDoor.has(k) && k !== posKey(x, y),
            );
            const gatedReward = gatedNonDoor.filter((k) => {
              const [gx, gy] = k.split(',').map(Number);
              const gc = f.grid[gy][gx];
              if (
                gc.itemId ||
                gc.npcId ||
                gc.monsterId ||
                gc.tile === 'stairs_up' ||
                gc.tile === 'stairs_down' ||
                gc.tile === 'plate' ||
                gc.tile === 'wall_cracked' ||
                gc.tile === 'wall_sealed'
              ) {
                return true;
              }
              // Check if tile is a symmetric warp launch pad into a walk-sealed vault!
              const sx = GRID_SIZE - 1 - gx;
              const sy = GRID_SIZE - 1 - gy;
              const mirror = f.grid[sy]?.[sx];
              return Boolean(
                mirror &&
                  WALKABLE_TILES.has(mirror.tile) &&
                  !mirror.monsterId &&
                  !mirror.npcId &&
                  !withoutDoorAndGates.has(posKey(sx, sy)),
              );
            });
            if (gatedNonDoor.length > 0 && gatedReward.length === 0) {
              issues.push(`${f.floor}F ${cell.tile} at (${x},${y}) leads ONLY to empty floor`);
            }
          }
        }
      }
    }

    // Hermetic anti-bypass checks for ALL 5 Major Bosses (10F, 20F, 30F, 40F, 50F):
    // 1. Zero walk-bypass around Boss / door_special
    // 2. Real GameEngine Boss-floor spatial lock blocks Warp Feather while Boss lives!
    const majorBossGates: Array<{
      floorNum: number;
      bossId: MonsterId;
      targetTile?: BaseTileType;
      targetNpc?: NpcId;
    }> = [
      { floorNum: 10, bossId: 'boss_skeleton_captain', targetTile: 'stairs_up' },
      { floorNum: 20, bossId: 'boss_blood_lord', targetTile: 'stairs_up' },
      { floorNum: 30, bossId: 'boss_frost_dragon_knight', targetTile: 'stairs_up' },
      { floorNum: 40, bossId: 'boss_false_demon_king', targetNpc: 'npc_princess' },
      { floorNum: 40, bossId: 'boss_false_demon_king', targetTile: 'stairs_up' },
      { floorNum: 50, bossId: 'boss_primordial_shadow', targetNpc: 'npc_princess' },
    ];

    const warpCheckEngine = new GameEngine(GAME_CONTENT, {
      saveManager: new SaveManager(createMemoryStorage()),
      autoSaveOnFloorChange: false,
    });

    for (const check of majorBossGates) {
      const f = FLOORS[check.floorNum - 1];
      const reachWithoutBoss = floodReachable(
        f,
        f.downSpawn,
        (c) =>
          IMPASSABLE_TILES.has(c.tile) ||
          c.monsterId === check.bossId ||
          c.tile === 'door_special',
      );
      let targetPos: GridPos | null = null;
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          if (check.targetTile && f.grid[y][x].tile === check.targetTile) {
            targetPos = { x, y };
          }
          if (check.targetNpc && f.grid[y][x].npcId === check.targetNpc) {
            targetPos = { x, y };
          }
        }
      }
      if (!targetPos) {
        issues.push(`${check.floorNum}F missing ${check.targetTile ?? check.targetNpc}`);
      } else if (reachWithoutBoss.has(posKey(targetPos.x, targetPos.y))) {
        issues.push(
          `${check.floorNum}F ${check.targetTile ?? check.targetNpc} can be walk-bypassed without defeating ${check.bossId}!`,
        );
      }

      // Verify Boss-floor Warp Feather spatial lock via real GameEngine
      const st = warpCheckEngine.getState();
      warpCheckEngine.loadState({
        ...st,
        floor: check.floorNum,
        playerPos: { ...f.downSpawn },
        player: { ...st.player, warpFeathers: 1 },
      });
      if (warpCheckEngine.getWarpFeatherTarget().valid) {
        issues.push(`${check.floorNum}F Warp Feather must be blocked while ${check.bossId} is alive!`);
      }
    }

    // Verify 40F CC twist dialogue requires boss_40f_defeated
    const twistDlg = DIALOGUES['cc_40f_twist'];
    if (!twistDlg || twistDlg.requiredFlag !== 'boss_40f_defeated') {
      issues.push(
        `DIALOGUES.cc_40f_twist must require 'boss_40f_defeated' (found: ${twistDlg?.requiredFlag ?? 'none'})`,
      );
    }

    // Verify symmetric warp vaults on floors containing warp_feather (hermetic walk-sealed chambers reachable via 16-x,16-y!)
    let symmetricVaultCount = 0;
    for (const f of FLOORS) {
      const walkWithoutGates = floodReachable(
        f,
        f.downSpawn,
        (c) => IMPASSABLE_TILES.has(c.tile) || c.tile === 'door_gate',
        REMOVABLE_STORY_NPCS,
      );
      // Look for any walkable item tile not reachable by walking without opening interior exit gates
      let hasWarpVault = false;
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const cell = f.grid[y][x];
          if (!cell.itemId) continue;
          const k = posKey(x, y);
          if (walkWithoutGates.has(k)) continue;
          // Check if symmetric tile (16-x, 16-y) or an adjacent chamber tile's symmetric partner is walk-reachable
          const sx = GRID_SIZE - 1 - x;
          const sy = GRID_SIZE - 1 - y;
          if (walkWithoutGates.has(posKey(sx, sy))) {
            hasWarpVault = true;
          } else {
            // Check any tile in the vault's connected component
            const vaultComp = floodReachable(
              f,
              { x, y },
              (c) => IMPASSABLE_TILES.has(c.tile) || c.tile === 'door_gate',
              REMOVABLE_STORY_NPCS,
            );
            for (const vk of vaultComp) {
              const [vx, vy] = vk.split(',').map(Number);
              if (walkWithoutGates.has(posKey(GRID_SIZE - 1 - vx, GRID_SIZE - 1 - vy))) {
                hasWarpVault = true;
                break;
              }
            }
          }
        }
      }
      if (hasWarpVault) symmetricVaultCount++;
    }
    expect(symmetricVaultCount, 'Expected >= 3 hermetically walled symmetric warp vaults').toBeGreaterThanOrEqual(3);

    expect(issues).toEqual([]);
  });

  it('verifies all 5 Act palettes, 3 Classes x 6 Ranks x 4 dirs x 2 frames (144 specs), 24x24 CC/Bosses/MiniBosses, and zero unmapped chars across ALL sprites x 5 themes', () => {
    expect(HERO_RANK_SPRITES).toHaveLength(6);

    const heroClasses: readonly HeroClassId[] = ['paladin', 'berserker', 'arcanist'];
    const directions: readonly Direction[] = ['down', 'up', 'left', 'right'];
    const themes: readonly ActTheme[] = ['act1', 'act2', 'act3', 'act4', 'act5'];
    const issues: string[] = [];

    for (const theme of themes) {
      expect(ACT_PALETTES[theme], `Missing ACT_PALETTES.${theme}`).toBeDefined();
    }
    for (const cls of heroClasses) {
      expect(HERO_CLASS_RANK_PALETTES[cls]).toHaveLength(6);
    }

    const toBinaryMask = (grid: readonly string[]): string =>
      grid.map((row) => row.replace(/[^. ]/g, '#').replace(/ /g, '.')).join('\n');

    const toRenderedColorSignature = (
      grid: readonly string[],
      palette: Record<string, string>,
    ): string =>
      grid
        .map((row) =>
          row
            .split('')
            .map((ch) => (ch === '.' || ch === ' ' ? '.' : (palette[ch] ?? '?')))
            .join(','),
        )
        .join('\n');

    // 1. 3 Classes x 6 Ranks x 4 Dirs x 2 Frames = 144 Hero specs
    let verifiedHeroSpecs = 0;
    for (const cls of heroClasses) {
      for (const dir of directions) {
        const coloredSignatures = new Set<string>();
        const silhouetteMasks = new Set<string>();
        for (let rank = 0; rank <= 5; rank++) {
          const f0 = defaultSpriteAtlas.resolveSpec(`hero_${dir}`, 'act1', 0, rank, cls);
          const f1 = defaultSpriteAtlas.resolveSpec(`hero_${dir}`, 'act1', 1, rank, cls);
          for (const [frameIdx, spec] of [
            [0, f0],
            [1, f1],
          ] as const) {
            if (!spec) {
              issues.push(`[${cls}] hero_${dir} r${rank} f${frameIdx}: null spec`);
              continue;
            }
            verifiedHeroSpecs++;
            if (spec.size !== HI_RES_SPRITE_SIZE || spec.grid.length !== HI_RES_SPRITE_SIZE) {
              issues.push(`[${cls}] hero_${dir} r${rank} f${frameIdx}: invalid 24x24 dimensions`);
            }
            let opaque = 0;
            for (let y = 0; y < spec.grid.length; y++) {
              const row = spec.grid[y];
              if (row.length !== HI_RES_SPRITE_SIZE) {
                issues.push(`[${cls}] hero_${dir} r${rank} f${frameIdx} row ${y}: len ${row.length}`);
              }
              for (let x = 0; x < row.length; x++) {
                const ch = row[x];
                if (ch === '.' || ch === ' ') continue;
                opaque++;
                if (!spec.palette[ch]) {
                  issues.push(`[${cls}] hero_${dir} r${rank} f${frameIdx} (${x},${y}): unmapped "${ch}"`);
                }
              }
            }
            if (opaque < 40) issues.push(`[${cls}] hero_${dir} r${rank} f${frameIdx}: sparse (${opaque})`);
          }
          if (f0 && f1) {
            coloredSignatures.add(toRenderedColorSignature(f0.grid, f0.palette));
            silhouetteMasks.add(toBinaryMask(f0.grid));
            if (f0.grid.join('\n') === f1.grid.join('\n')) {
              issues.push(`[${cls}] hero_${dir} r${rank}: f0 === f1`);
            }
          }
        }
        if (coloredSignatures.size !== 6) issues.push(`[${cls}] hero_${dir}: ${coloredSignatures.size} != 6 rank grids`);
        if (silhouetteMasks.size !== 6) issues.push(`[${cls}] hero_${dir}: ${silhouetteMasks.size} != 6 silhouettes`);
      }
    }
    expect(verifiedHeroSpecs).toBe(144);

    // Distinct palettes across the 3 classes at every rank 0..5
    for (let rank = 0; rank <= 5; rank++) {
      const palSigs = new Set(
        heroClasses.map((cls) =>
          JSON.stringify(Object.entries(getHeroRankPalette(rank, cls)).sort(([a], [b]) => a.localeCompare(b))),
        ),
      );
      if (palSigs.size !== 3) issues.push(`Rank ${rank}: expected 3 distinct class palettes`);
    }

    // 2. All 5 Major Bosses + 5 MiniBosses + CC (npc_princess) are native 24x24 hi-res sprites
    const expected24x24: readonly (MonsterId | NpcId)[] = [
      'npc_princess',
      'miniboss_rot_sentinel',
      'boss_skeleton_captain',
      'miniboss_thorn_dryad',
      'boss_blood_lord',
      'miniboss_frost_alpha',
      'boss_frost_dragon_knight',
      'miniboss_forge_demon',
      'boss_false_demon_king',
      'miniboss_twin_warden',
      'boss_primordial_shadow',
    ];
    for (const id of expected24x24) {
      const spec = defaultSpriteAtlas.resolveSpec(id, 'act1', 0, 0);
      if (!spec || spec.size !== HI_RES_SPRITE_SIZE) {
        issues.push(`Hi-res 24x24 required for ${id}, got ${spec?.size ?? 'null'}`);
      }
    }

    // 3. Every sprite in ALL_SPRITE_KEYS x 5 themes x 2 frames
    for (const key of ALL_SPRITE_KEYS) {
      for (const theme of themes) {
        for (const frame of [0, 1] as const) {
          const spec = defaultSpriteAtlas.resolveSpec(key, theme, frame, 0);
          if (!spec) {
            issues.push(`Sprite ${key} (${theme} f${frame}): null`);
            continue;
          }
          const expectedSize = spec.size ?? 16;
          if (expectedSize !== 16 && expectedSize !== 24) {
            issues.push(`Sprite ${key} (${theme} f${frame}): invalid size ${expectedSize}`);
          }
          if (spec.dotFill) {
            if (!spec.bgFill) issues.push(`Sprite ${key} (${theme} f${frame}): dotFill missing bgFill`);
            continue;
          }
          if (spec.grid.length !== expectedSize) {
            issues.push(`Sprite ${key} (${theme} f${frame}): ${spec.grid.length} rows != ${expectedSize}`);
          }
          for (let y = 0; y < spec.grid.length; y++) {
            const row = spec.grid[y];
            if (row.length !== expectedSize) {
              issues.push(`Sprite ${key} (${theme} f${frame}) row ${y}: len ${row.length} != ${expectedSize}`);
            }
            for (let x = 0; x < row.length; x++) {
              const ch = row[x];
              if (ch === '.' || ch === ' ') continue;
              if (!spec.palette[ch]) {
                issues.push(`Sprite ${key} (${theme} f${frame}) (${x},${y}): unmapped "${ch}"`);
              }
            }
          }
        }
      }
    }

    expect(issues).toEqual([]);
  });

  it('verifies CanvasRenderer v4 17x17 camera follow (11x11 viewport, tileSize 96), overview toggle, minimap hit-test, and dual-mode canvasPointToGrid', () => {
    expect(DEFAULT_TILE_SIZE).toBe(96);
    expect(VIEWPORT_TILES).toBe(11);

    const mockCtx = {
      imageSmoothingEnabled: true,
      setTransform: () => {},
      clearRect: () => {},
      fillRect: () => {},
      save: () => {},
      restore: () => {},
    } as unknown as CanvasRenderingContext2D;

    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: (kind: string) => (kind === '2d' ? mockCtx : null),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 748, height: 748 }),
    } as unknown as HTMLCanvasElement;

    const renderer = new CanvasRenderer(mockCanvas);
    expect(renderer.getTileSize()).toBe(96);
    expect(renderer.getLogicalSize()).toBe(96 * VIEWPORT_TILES); // 1056
    expect(mockCanvas.width).toBe(1056);
    expect(mockCanvas.height).toBe(1056);
    expect(renderer.getViewMode()).toBe('follow');

    // Top-right corner hits minimap in follow mode
    expect(renderer.isPointInMinimap(720, 30)).toBe(true);
    expect(renderer.isPointInMinimap(50, 700)).toBe(false);

    // Toggle to 17x17 overview mode -> full 17x17 grid coordinate mapping
    expect(renderer.toggleViewMode()).toBe('overview');
    expect(renderer.getViewMode()).toBe('overview');
    expect(renderer.canvasPointToGrid(1, 1)).toEqual({ x: 0, y: 0 });
    expect(renderer.canvasPointToGrid(374, 374)).toEqual({ x: 8, y: 8 });
    expect(renderer.canvasPointToGrid(747, 747)).toEqual({ x: 16, y: 16 });

    // Back to follow mode
    renderer.setViewMode('follow');
    expect(renderer.getViewMode()).toBe('follow');
    renderer.setHeroClass('arcanist');
    expect(renderer.getActiveHeroClass()).toBe('arcanist');
  });

  it('verifies v5 Phase-1 HD-2D WebP atlases (66/84 keys: 18 Heroes + 5 Major Bosses + CC + 36 Act 1-4 Monsters + 6 Cast NPCs) and crash-free headless fallback for deferred Phase-2 keys', () => {
    // 1. Validate both inline WebP atlas data URIs
    const atlasIds = ['heroes_bosses', 'mobs_npcs'] as const;
    for (const atlasId of atlasIds) {
      const uri = HD_ATLAS_DATA_URLS[atlasId];
      expect(typeof uri, `HD_ATLAS_DATA_URLS.${atlasId} must be string`).toBe('string');
      expect(uri.startsWith('data:image/webp;base64,'), `${atlasId} must be inline WebP`).toBe(true);
      expect(uri.length, `${atlasId} non-empty WebP payload`).toBeGreaterThan(20_000);
    }

    // 2. Validate alias & counts
    expect(HD_SPRITES).toBe(HD_SPRITE_RECTS);
    expect(HD_SPRITE_KEYS.length).toBe(HD_SPRITE_COUNT);
    expect(HD_SPRITE_COUNT).toBeGreaterThanOrEqual(66);

    // 3. Exact 66 Phase-1 HD keys (18 Heroes + 5 Major Bosses + CC + 36 Act 1-4 Monsters + 6 Cast NPCs)
    const heroClasses: readonly HeroClassId[] = ['paladin', 'berserker', 'arcanist'];
    const phase1HeroKeys: string[] = [];
    for (const cls of heroClasses) {
      for (let r = 0; r <= 5; r++) {
        phase1HeroKeys.push(`hero_${cls}_r${r}`);
      }
    }

    const phase1MajorBossAndCcKeys: readonly string[] = [
      'boss_skeleton_captain',
      'boss_blood_lord',
      'boss_frost_dragon_knight',
      'boss_false_demon_king',
      'boss_primordial_shadow',
      'npc_princess',
    ];

    const phase1Act1To4MonsterKeys: readonly MonsterId[] = [
      // Act 1 (9)
      'slime_green', 'slime_red', 'bat_small', 'skeleton', 'mage_apprentice',
      'bat_big', 'slime_black', 'skeleton_soldier', 'orc_guard',
      // Act 2 (9)
      'moss_crawler', 'crypt_spider', 'orc_warrior', 'vampire_bat', 'skeleton_knight',
      'dark_mage', 'spore_wraith', 'shadow_assassin', 'blood_acolyte',
      // Act 3 (9)
      'ice_slime', 'frost_wolf', 'glacial_sentry', 'snow_witch', 'frost_stalker',
      'ice_golem', 'blizzard_mage', 'crimson_priest', 'dark_knight',
      // Act 4 (9)
      'ember_imp', 'magma_slime', 'hell_hound', 'cinder_archer', 'obsidian_golem',
      'abyss_mage', 'lava_brute', 'dread_knight', 'crimson_vampire',
    ];

    const phase1CastNpcKeys: readonly NpcId[] = [
      'npc_fairy',
      'npc_scholar',
      'npc_merchant',
      'npc_elder_1',
      'npc_elder_2',
      'npc_elder_3',
    ];

    const expectedPhase1Keys: readonly string[] = [
      ...phase1HeroKeys,
      ...phase1MajorBossAndCcKeys,
      ...phase1Act1To4MonsterKeys,
      ...phase1CastNpcKeys,
    ];
    expect(expectedPhase1Keys).toHaveLength(66);

    // Every Phase-1 key has valid non-zero UV rect inside its declared atlas
    for (const key of expectedPhase1Keys) {
      const rect = HD_SPRITE_RECTS[key];
      expect(rect, `Missing HD rect for Phase-1 key: ${key}`).toBeDefined();
      expect(['heroes_bosses', 'mobs_npcs']).toContain(rect.atlas);
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.w).toBeGreaterThanOrEqual(96);
      expect(rect.h).toBeGreaterThanOrEqual(96);
      expect(HD_SPRITE_KEYS).toContain(key);
    }

    // Hero resolution via SpriteAtlas.hasHdSprite / resolveHdSpriteKey for all 3 classes x 6 ranks x 4 directions
    for (const cls of heroClasses) {
      for (let rank = 0; rank <= 5; rank++) {
        for (const dir of ['down', 'up', 'left', 'right'] as const) {
          expect(resolveHdSpriteKey(`hero_${dir}`, rank, cls)).toBe(`hero_${cls}_r${rank}`);
          expect(defaultSpriteAtlas.hasHdSprite(`hero_${dir}`, rank, cls)).toBe(true);
          expect(hasHdSprite(`hero_${dir}`, rank, cls)).toBe(true);
        }
      }
    }

    // Non-hero Phase-1 keys report hasHdSprite === true
    for (const key of [...phase1MajorBossAndCcKeys, ...phase1Act1To4MonsterKeys, ...phase1CastNpcKeys]) {
      expect(defaultSpriteAtlas.hasHdSprite(key as MonsterId | NpcId), `hasHdSprite(${key})`).toBe(true);
      expect(hasHdSprite(key as MonsterId | NpcId), `top-level hasHdSprite(${key})`).toBe(true);
    }

    // 4. Deferred Phase-2 keys (18: 5 MiniBosses + npc_knight_spirit + 8 Act 5 Monsters + 4 Altars)
    // must gracefully fall back to procedural sprites without throwing in Node/Vitest!
    const deferredPhase2Keys: readonly (MonsterId | NpcId)[] = [
      'miniboss_rot_sentinel', 'miniboss_thorn_dryad', 'miniboss_frost_alpha',
      'miniboss_forge_demon', 'miniboss_twin_warden', 'npc_knight_spirit',
      'astral_wisp', 'void_stalker', 'star_sentinel', 'abyss_templar',
      'void_channeler', 'abyss_warden', 'eclipse_vampire', 'astral_colossus',
      'npc_altar_1', 'npc_altar_2', 'npc_altar_3', 'npc_altar_4',
    ];
    expect(deferredPhase2Keys).toHaveLength(18);
    for (const key of deferredPhase2Keys) {
      expect(() => defaultSpriteAtlas.hasHdSprite(key)).not.toThrow();
      expect(() => defaultSpriteAtlas.getHdDrawSource(key)).not.toThrow();
      // Procedural spec always exists as seamless fallback
      expect(defaultSpriteAtlas.resolveSpec(key, 'act5', 0, 0)).not.toBeNull();
    }

    // 5. Headless Node/Vitest safety for HD helpers & drawHdEntity
    const mockCtx = {
      imageSmoothingEnabled: true,
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      drawImage: () => {},
      beginPath: () => {},
      ellipse: () => {},
      fill: () => {},
      createRadialGradient: () => ({ addColorStop: () => {} }),
    } as unknown as CanvasRenderingContext2D;

    expect(() => whenHdSpritesReady(() => {})).not.toThrow();
    expect(() => renderHdSpriteToDataURL('boss_primordial_shadow', { size: 96 })).not.toThrow();
    expect(() => renderHdSpriteToDataURL('hero_right', { gearTier: 5, heroClass: 'berserker', size: 96 })).not.toThrow();
    expect(() =>
      drawHdEntity(mockCtx, 'hero_right', 120, 120, 128, { gearTier: 5, heroClass: 'paladin', flipX: false }),
    ).not.toThrow();
    expect(() =>
      drawHdEntity(mockCtx, 'boss_primordial_shadow', 320, 120, 128, { flipX: true }),
    ).not.toThrow();
  });
});

// =============================================================================
// 2. Smart Deterministic 1F -> 50F Playthrough Agent (Strictly Legal GameEngine Actions)
// =============================================================================

interface ActCheckpoint {
  act: number;
  floor: number;
  hp: number;
  atk: number;
  def: number;
  rank: HeroRank;
  keys: { yellow: number; blue: number; red: number };
}

interface PlaythroughReport {
  heroClass: HeroClassId;
  difficulty: DifficultyMode;
  endingHeroClass: HeroClassId | undefined;
  endingDifficulty: DifficultyMode | undefined;
  endingId: EndingId;
  grade: string;
  finalFloor: number;
  maxFloorReached: number;
  finalRank: HeroRank;
  finalRankTitle: string;
  finalLevel: number;
  ranksTriggered: HeroRank[];
  levelUpCount: number;
  remainingHp: number;
  minHpSeen: number;
  atk: number;
  def: number;
  goldLeft: number;
  expLeft: number;
  keysLeft: { yellow: number; blue: number; red: number };
  secretsFound: number;
  totalSecrets: number;
  steps: number;
  usedMonsterBook: boolean;
  usedTeleporter: boolean;
  usedPickaxeCount: number;
  usedHolyWaterCount: number;
  bombsUsed: number;
  warpsUsed: number;
  platesTriggered: number;
  gotSilverCross: boolean;
  gotFrostCharm: boolean;
  gotFlameCharm: boolean;
  majorBossesDefeated: string[];
  miniBossesDefeated: string[];
  triggered40fTwist: boolean;
  checkpoints: ActCheckpoint[];
}

interface HazardPath {
  dirs: Direction[];
  hazardDmg: number;
}

/**
 * Computes minimum-hazard (breaking ties by shortest length) walkable paths on a floor
 * from `startPos`, using real `engine.getCellStepHazard(x, y, floorNum)` values.
 */
function dijkstraFloor(
  engine: GameEngine,
  floorNum: number,
  startPos: GridPos,
  maxHazardBudget: number,
): {
  walkablePaths: Map<string, HazardPath>;
  adjacentTargets: Array<{
    pos: GridPos;
    cell: CellData;
    approach: HazardPath;
    bumpDir: Direction;
  }>;
} {
  const fData = engine.getState().floors[floorNum];
  const bestCost = new Map<string, { hazard: number; steps: number }>();
  const walkablePaths = new Map<string, HazardPath>();

  const startKey = posKey(startPos.x, startPos.y);
  bestCost.set(startKey, { hazard: 0, steps: 0 });
  walkablePaths.set(startKey, { dirs: [], hazardDmg: 0 });

  // Simple priority queue via sorted insertion (17x17 has at most 289 cells -> super fast!)
  const pq: Array<{ pos: GridPos; hazard: number; steps: number; dirs: Direction[] }> = [
    { pos: startPos, hazard: 0, steps: 0, dirs: [] },
  ];

  while (pq.length > 0) {
    // Pop lowest (hazard, steps)
    let bestIdx = 0;
    for (let i = 1; i < pq.length; i++) {
      if (
        pq[i].hazard < pq[bestIdx].hazard ||
        (pq[i].hazard === pq[bestIdx].hazard && pq[i].steps < pq[bestIdx].steps)
      ) {
        bestIdx = i;
      }
    }
    const cur = pq.splice(bestIdx, 1)[0];
    const curKey = posKey(cur.pos.x, cur.pos.y);
    const known = bestCost.get(curKey)!;
    if (cur.hazard > known.hazard || (cur.hazard === known.hazard && cur.steps > known.steps)) {
      continue;
    }

    const curCell = fData.grid[cur.pos.y][cur.pos.x];
    // Do not transit through stairs
    if (
      (cur.pos.x !== startPos.x || cur.pos.y !== startPos.y) &&
      (curCell.tile === 'stairs_up' || curCell.tile === 'stairs_down')
    ) {
      continue;
    }

    for (const { dir, dx, dy } of DIRS) {
      const nx = cur.pos.x + dx;
      const ny = cur.pos.y + dy;
      if (!inBounds(nx, ny)) continue;
      const cell = fData.grid[ny][nx];
      if (!WALKABLE_TILES.has(cell.tile) || cell.monsterId || cell.npcId) {
        continue;
      }

      const stepHaz = engine.getCellStepHazard(nx, ny, floorNum).totalDmg;
      const nextHaz = cur.hazard + stepHaz;
      if (nextHaz >= maxHazardBudget) continue;

      const nextSteps = cur.steps + 1;
      const nKey = posKey(nx, ny);
      const prev = bestCost.get(nKey);
      if (
        !prev ||
        nextHaz < prev.hazard ||
        (nextHaz === prev.hazard && nextSteps < prev.steps)
      ) {
        bestCost.set(nKey, { hazard: nextHaz, steps: nextSteps });
        const nextDirs = [...cur.dirs, dir];
        walkablePaths.set(nKey, { dirs: nextDirs, hazardDmg: nextHaz });
        pq.push({ pos: { x: nx, y: ny }, hazard: nextHaz, steps: nextSteps, dirs: nextDirs });
      }
    }
  }

  // Collect best approach to every non-walkable interactive neighbor
  const bestTargets = new Map<
    string,
    { pos: GridPos; cell: CellData; approach: HazardPath; bumpDir: Direction }
  >();

  for (const [k, approach] of walkablePaths.entries()) {
    const [x, y] = k.split(',').map(Number);
    const srcCell = fData.grid[y][x];
    // Cannot bump from a stairs tile (stepping on stairs immediately transitions floor)
    if (
      (x !== startPos.x || y !== startPos.y) &&
      (srcCell.tile === 'stairs_up' || srcCell.tile === 'stairs_down')
    ) {
      continue;
    }
    for (const { dir, dx, dy } of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const cell = fData.grid[ny][nx];
      if (IMPASSABLE_TILES.has(cell.tile)) continue;
      const isObstacle =
        !WALKABLE_TILES.has(cell.tile) || Boolean(cell.monsterId) || Boolean(cell.npcId);
      if (!isObstacle) continue;

      const tKey = posKey(nx, ny);
      const existing = bestTargets.get(tKey);
      if (
        !existing ||
        approach.hazardDmg < existing.approach.hazardDmg ||
        (approach.hazardDmg === existing.approach.hazardDmg &&
          approach.dirs.length < existing.approach.dirs.length)
      ) {
        bestTargets.set(tKey, {
          pos: { x: nx, y: ny },
          cell,
          approach,
          bumpDir: dir,
        });
      }
    }
  }

  return { walkablePaths, adjacentTargets: [...bestTargets.values()] };
}

function drainSimpleDialogues(engine: GameEngine, targetEnding?: EndingId): void {
  let guard = 0;
  while (engine.getActiveDialogue() && guard++ < 25) {
    const dlg = engine.getActiveDialogue()!;
    if (dlg.choices && dlg.choices.length > 0) {
      if (targetEnding) {
        const chosen =
          dlg.choices.find((c) => c.triggerEnding === targetEnding) ?? dlg.choices[0];
        engine.chooseDialogueOption(chosen.id);
      } else {
        engine.closeDialogue();
      }
    } else {
      engine.advanceDialogue();
    }
  }
}

function executePath(engine: GameEngine, dirs: Direction[]): boolean {
  for (const d of dirs) {
    const res = engine.move(d);
    if (!res.ok) return false;
    drainSimpleDialogues(engine);
  }
  return true;
}

function goToFloor(engine: GameEngine, targetFloor: number): boolean {
  if (engine.getState().floor === targetFloor) return true;
  if (engine.getState().player.hasTeleporter) {
    const res = engine.teleportTo(targetFloor);
    drainSimpleDialogues(engine);
    return res.ok;
  }
  let safety = 0;
  while (engine.getState().floor !== targetFloor && safety++ < 30) {
    const curFloor = engine.getState().floor;
    const wantTile: BaseTileType = targetFloor > curFloor ? 'stairs_up' : 'stairs_down';
    const { walkablePaths } = dijkstraFloor(
      engine,
      curFloor,
      engine.getState().playerPos,
      engine.getState().player.hp,
    );
    const fData = engine.getCurrentFloor();
    let stairPath: Direction[] | null = null;
    for (const [k, hp] of walkablePaths.entries()) {
      const [x, y] = k.split(',').map(Number);
      if (fData.grid[y][x].tile === wantTile) {
        stairPath = hp.dirs;
        break;
      }
    }
    if (!stairPath || !executePath(engine, stairPath)) return false;
  }
  return engine.getState().floor === targetFloor;
}

function findNpcFloorAndPos(
  engine: GameEngine,
  npcId: NpcId,
): { floor: number; pos: GridPos } | null {
  const state = engine.getState();
  for (const floorNum of state.visitedFloors) {
    const f = state.floors[floorNum];
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (f.grid[y][x].npcId === npcId) {
          return { floor: floorNum, pos: { x, y } };
        }
      }
    }
  }
  return null;
}

function visitAndUseShop(
  engine: GameEngine,
  npcId: NpcId,
  shopId: string,
  decideOption: (engine: GameEngine, shopId: string) => string | null,
): number {
  const loc = findNpcFloorAndPos(engine, npcId);
  if (!loc) return 0;
  if (!decideOption(engine, shopId)) return 0;

  const state = engine.getState();
  const fData = state.floors[loc.floor];
  const landingPos =
    loc.floor === state.floor
      ? state.playerPos
      : loc.floor >= state.floor
        ? fData.downSpawn
        : fData.upSpawn;
  const preview = dijkstraFloor(engine, loc.floor, landingPos, state.player.hp);
  const canReach = preview.adjacentTargets.some(
    (t) => t.pos.x === loc.pos.x && t.pos.y === loc.pos.y && t.approach.hazardDmg === 0,
  );
  if (!canReach) return 0;

  if (!goToFloor(engine, loc.floor)) return 0;

  const live = dijkstraFloor(
    engine,
    loc.floor,
    engine.getState().playerPos,
    engine.getState().player.hp,
  );
  const target = live.adjacentTargets.find(
    (t) => t.pos.x === loc.pos.x && t.pos.y === loc.pos.y,
  );
  if (!target || !executePath(engine, target.approach.dirs)) return 0;

  engine.move(target.bumpDir);
  drainSimpleDialogues(engine);

  let buys = 0;
  const shop = engine.getActiveShop();
  if (shop) {
    let guard = 0;
    while (guard++ < 40) {
      const optId = decideOption(engine, shop.id);
      if (!optId) break;
      const res = engine.buyShopOption(shop.id, optId);
      if (!res.ok) break;
      buys++;
    }
    engine.closeShop();
  }
  return buys;
}

function run50FPlaythrough(
  heroClass: HeroClassId,
  difficulty: DifficultyMode,
  targetEnding: EndingId,
  buildStyle: 'adaptive' | 'glass_cannon_atk' = 'adaptive',
): PlaythroughReport {
  const engine = new GameEngine(GAME_CONTENT, {
    heroClass,
    difficulty,
    saveManager: new SaveManager(createMemoryStorage()),
    autoSaveOnFloorChange: false,
    maxUndoSteps: 1,
  });

  const ranksTriggered: HeroRank[] = [];
  let levelUpCount = 0;
  let platesTriggered = 0;
  const defeatedMiniBosses = new Set<string>();
  let minHpSeen = engine.getState().player.hp;

  engine.subscribe((state, events) => {
    if (state.player.hp < minHpSeen) minHpSeen = state.player.hp;
    for (const ev of events) {
      if (ev.type === 'rank_up') ranksTriggered.push(ev.toRank);
      else if (ev.type === 'level_up') levelUpCount++;
      else if (ev.type === 'plate_triggered') platesTriggered++;
      else if (ev.type === 'combat_win') {
        if (MONSTERS[ev.monsterId]?.tags.includes('miniboss')) {
          defeatedMiniBosses.add(ev.monsterId);
        }
      }
    }
  });

  const checkpoints: ActCheckpoint[] = [];
  const recordedActs = new Set<number>();
  const recordCheckpointIfDue = () => {
    const st = engine.getState();
    const actFlags: Array<[number, number, string]> = [
      [1, 10, 'boss_10f_defeated'],
      [2, 20, 'boss_20f_defeated'],
      [3, 30, 'boss_30f_defeated'],
      [4, 40, 'boss_40f_defeated'],
      [5, 50, 'boss_50f_defeated'],
    ];
    for (const [act, fl, flag] of actFlags) {
      if (!recordedActs.has(act) && st.storyFlags[flag]) {
        recordedActs.add(act);
        checkpoints.push({
          act,
          floor: fl,
          hp: st.player.hp,
          atk: st.player.atk,
          def: st.player.def,
          rank: engine.getHeroRank(),
          keys: { ...st.player.keys },
        });
      }
    }
  };

  const talkedOnce = new Set<string>();
  let usedMonsterBook = false;
  let usedTeleporter = false;
  let usedPickaxeCount = 0;
  let usedHolyWaterCount = 0;

  const pickStatChoice = (
    eng: GameEngine,
    shopId: string,
    atkId: string,
    defId: string,
    hpId: string | null,
    lowHpThresh: number,
  ): string => {
    const st = eng.getState();
    const p = st.player;
    if (hpId && p.hp < lowHpThresh) return hpId;

    if (buildStyle === 'glass_cannon_atk') {
      // High-ATK Glass-Cannon build: push ATK strongly ahead of DEF (~1.30x DEF + 18 -> +250-350 ATK lead at 50F!)
      return p.atk <= p.def * 1.3 + 18 ? atkId : defId;
    }

    const effAtk = eng.getEffectiveShopOption(shopId, atkId);
    const effDef = eng.getEffectiveShopOption(shopId, defId);
    const atkGain = effAtk?.atk ?? 4;
    const defGain = effDef?.def ?? 4;

    // Evaluate total HP saved across living monsters on the current Act's visited floors
    const minFl = Math.max(1, st.maxFloorReached - 5);
    let savedByAtk = 0;
    let savedByDef = 0;
    for (const fl of st.visitedFloors) {
      if (fl < minFl) continue;
      const f = st.floors[fl];
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const mId = f.grid[y][x].monsterId;
          if (!mId) continue;
          const m = MONSTERS[mId];
          const weight = m.tags.includes('boss') ? 3 : m.tags.includes('miniboss') ? 2 : 1;
          const base = calculateCombatPreview(p, m, difficulty);
          const withAtk = calculateCombatPreview({ ...p, atk: p.atk + atkGain }, m, difficulty);
          const withDef = calculateCombatPreview({ ...p, def: p.def + defGain }, m, difficulty);
          if (base.cannotBreakDef && !withAtk.cannotBreakDef) {
            savedByAtk += 1500 * weight;
          } else if (Number.isFinite(base.damage)) {
            if (Number.isFinite(withAtk.damage) && withAtk.damage < base.damage) {
              savedByAtk += (base.damage - withAtk.damage) * weight;
            }
            if (Number.isFinite(withDef.damage) && withDef.damage < base.damage) {
              savedByDef += (base.damage - withDef.damage) * weight;
            }
          }
        }
      }
    }

    // Small class preference bias when savings are close
    const atkBias = heroClass === 'berserker' ? 1.12 : 1.0;
    if (savedByAtk * atkBias > savedByDef) return atkId;
    if (savedByDef > savedByAtk * atkBias) return defId;
    if (heroClass === 'berserker') {
      return p.atk <= p.def * 1.15 + 10 ? atkId : defId;
    }
    return p.atk <= p.def + 6 ? atkId : defId;
  };

  const trySpendResources = (emergency = false): boolean => {
    const state = engine.getState();
    let spent = 0;

    // 1. EXP Elders (prefer 36F > 23F > 5F)
    const hasE3 = state.visitedFloors.includes(36);
    const hasE2 = state.visitedFloors.includes(23);
    const hasE1 = state.visitedFloors.includes(5);

    if (hasE3 && state.player.exp >= 220) {
      spent += visitAndUseShop(engine, 'npc_elder_3', 'shop_elder_3', (eng, sid) => {
        const p = eng.getState().player;
        if (buildStyle !== 'glass_cannon_atk' && p.exp >= 560 && !eng.getState().visitedFloors.includes(50)) {
          return 'elder3_all';
        }
        if (p.exp >= 220) {
          return pickStatChoice(eng, sid, 'elder3_atk', 'elder3_def', null, 0);
        }
        return null;
      });
    } else if (hasE2 && !hasE3 && state.player.exp >= 110) {
      const shouldSpendE2 = emergency || state.maxFloorReached <= 34 || state.player.exp >= 290;
      if (shouldSpendE2) {
        spent += visitAndUseShop(engine, 'npc_elder_2', 'shop_elder_2', (eng, sid) => {
          const p = eng.getState().player;
          if (buildStyle !== 'glass_cannon_atk' && p.exp >= 290) return 'elder2_all';
          if (p.exp >= 110) {
            return pickStatChoice(eng, sid, 'elder2_atk', 'elder2_def', null, 0);
          }
          return null;
        });
      }
    } else if (hasE1 && !hasE2 && state.player.exp >= 45) {
      const shouldSpendE1 = emergency || state.maxFloorReached <= 21 || state.player.exp >= 130;
      if (shouldSpendE1) {
        spent += visitAndUseShop(engine, 'npc_elder_1', 'shop_elder_1', (eng, sid) => {
          const p = eng.getState().player;
          if (buildStyle !== 'glass_cannon_atk' && p.exp >= 130) return 'elder1_all';
          if (p.exp >= 45 && (emergency || buildStyle === 'glass_cannon_atk' || eng.getState().maxFloorReached <= 10)) {
            return pickStatChoice(eng, sid, 'elder1_atk', 'elder1_def', null, 0);
          }
          return null;
        });
      }
    }

    // 2. Gold Altars (prefer 34F > 26F > 14F > 3F; cap earlier altars so gold flows to higher tiers)
    const st = engine.getState();
    const hasA4 = st.visitedFloors.includes(34);
    const hasA3 = st.visitedFloors.includes(26);
    const hasA2 = st.visitedFloors.includes(14);
    const hasA1 = st.visitedFloors.includes(3);

    if (hasA4) {
      const cost = engine.getShopOptionCost('shop_altar_4', 'altar4_atk');
      if (st.player.gold >= cost) {
        spent += visitAndUseShop(engine, 'npc_altar_4', 'shop_altar_4', (eng, sid) => {
          const c = eng.getShopOptionCost(sid, 'altar4_atk');
          const p = eng.getState().player;
          if (p.gold < c) return null;
          if (emergency && p.hp < 22000 && eng.getState().visitedFloors.includes(50)) {
            return 'altar4_hp';
          }
          return pickStatChoice(eng, sid, 'altar4_atk', 'altar4_def', 'altar4_hp', 2000);
        });
      }
    } else if (hasA3) {
      const cost = engine.getShopOptionCost('shop_altar_3', 'altar3_atk');
      const cap = emergency ? 9999 : st.maxFloorReached <= 31 ? 520 : 400;
      if (cost <= cap && st.player.gold >= cost) {
        spent += visitAndUseShop(engine, 'npc_altar_3', 'shop_altar_3', (eng, sid) => {
          const c = eng.getShopOptionCost(sid, 'altar3_atk');
          const p = eng.getState().player;
          if (c > cap || p.gold < c) return null;
          return pickStatChoice(eng, sid, 'altar3_atk', 'altar3_def', 'altar3_hp', 1400);
        });
      }
    } else if (hasA2) {
      const cost = engine.getShopOptionCost('shop_altar_2', 'altar2_atk');
      const cap = emergency ? 9999 : st.maxFloorReached <= 21 ? 300 : 200;
      if (cost <= cap && st.player.gold >= cost) {
        spent += visitAndUseShop(engine, 'npc_altar_2', 'shop_altar_2', (eng, sid) => {
          const c = eng.getShopOptionCost(sid, 'altar2_atk');
          const p = eng.getState().player;
          if (c > cap || p.gold < c) return null;
          return pickStatChoice(eng, sid, 'altar2_atk', 'altar2_def', 'altar2_hp', 800);
        });
      }
    } else if (hasA1) {
      const cost = engine.getShopOptionCost('shop_altar_1', 'altar1_atk');
      const cap = emergency ? 9999 : st.maxFloorReached <= 10 ? 140 : 100;
      if (cost <= cap && st.player.gold >= cost) {
        spent += visitAndUseShop(engine, 'npc_altar_1', 'shop_altar_1', (eng, sid) => {
          const c = eng.getShopOptionCost(sid, 'altar1_atk');
          const p = eng.getState().player;
          if (c > cap || p.gold < c) return null;
          return pickStatChoice(eng, sid, 'altar1_atk', 'altar1_def', 'altar1_hp', 400);
        });
      }
    }

    return spent > 0;
  };

  /** Fast O(1) floor relevance check to avoid re-running Dijkstra on completely cleared floors. */
  const floorHasWork = (floorNum: number, state: ReturnType<GameEngine['getState']>): boolean => {
    const f = state.floors[floorNum];
    const hasUnvisitedNext = floorNum < TOTAL_FLOORS && !state.visitedFloors.includes(floorNum + 1);
    for (let y = 0; y < GRID_SIZE; y++) {
      const row = f.grid[y];
      for (let x = 0; x < GRID_SIZE; x++) {
        const c = row[x];
        if (c.monsterId || c.itemId) return true;
        if (c.tile === 'plate' || c.tile === 'wall_cracked') return true;
        if (c.tile === 'wall_sealed' && state.player.pickaxes > 0) return true;
        if (hasUnvisitedNext && c.tile === 'stairs_up') return true;
        if (c.npcId) {
          const isShop =
            c.npcId.startsWith('npc_altar_') ||
            c.npcId.startsWith('npc_elder_') ||
            c.npcId === 'npc_merchant';
          if (!isShop) {
            if (!talkedOnce.has(`${floorNum}:${x},${y}`)) return true;
            if (floorNum === 40 && c.npcId === 'npc_princess' && state.storyFlags['boss_40f_defeated'] && !state.storyFlags['twist_40f_revealed']) return true;
            if (floorNum === 50 && c.npcId === 'npc_princess' && state.storyFlags['boss_50f_defeated']) return true;
          }
        }
      }
    }
    return false;
  };

  let iter = 0;
  const MAX_ITERS = 2800;

  while (!engine.getState().ending && iter++ < MAX_ITERS) {
    recordCheckpointIfDue();

    if (engine.getActiveDialogue()) {
      drainSimpleDialogues(engine, targetEnding);
      if (engine.getState().ending) break;
    }

    if (engine.getState().player.hasMonsterBook && !usedMonsterBook) {
      const entries = engine.getCurrentFloorMonsters();
      expect(Array.isArray(entries)).toBe(true);
      usedMonsterBook = true;
    }

    if (trySpendResources(false)) {
      continue;
    }

    const state = engine.getState();
    const floorsToCheck = state.player.hasTeleporter
      ? [...state.visitedFloors]
          .filter((fl) => fl === state.floor || floorHasWork(fl, state))
          .sort((a, b) => {
            if (a === state.floor) return -1;
            if (b === state.floor) return 1;
            return b - a;
          })
      : [state.floor];

    type ActionCandidate = {
      priority: number;
      floor: number;
      execute: () => boolean;
    };
    const candidates: ActionCandidate[] = [];
    const savedFloor = state.floor;

    for (const floorNum of floorsToCheck) {
      const fData = state.floors[floorNum];
      const startPos =
        floorNum === state.floor
          ? state.playerPos
          : floorNum >= state.floor
            ? fData.downSpawn
            : fData.upSpawn;

      const { walkablePaths, adjacentTargets } = dijkstraFloor(
        engine,
        floorNum,
        startPos,
        state.player.hp,
      );

      // 1. Free items, unactivated pressure plates, stairs_up, and Symmetric Warp Feather launches!
      for (const [k, hp] of walkablePaths.entries()) {
        const [x, y] = k.split(',').map(Number);
        const cell = fData.grid[y][x];
        const hazPenalty = hp.hazardDmg * 2.5;

        // Pressure plates!
        if (cell.tile === 'plate' && hp.hazardDmg < state.player.hp * 0.4) {
          candidates.push({
            priority: 1180 - hazPenalty + (floorNum === savedFloor ? 20 : 0),
            floor: floorNum,
            execute: () => {
              if (engine.getState().floor !== floorNum) {
                if (!goToFloor(engine, floorNum)) return false;
                usedTeleporter = true;
              }
              const fresh = dijkstraFloor(
                engine,
                floorNum,
                engine.getState().playerPos,
                engine.getState().player.hp,
              ).walkablePaths.get(k);
              return fresh ? executePath(engine, fresh.dirs) : false;
            },
          });
        }

        // Items (prioritize charms, equipment, relics, gems, keys, potions)
        if (cell.itemId) {
          const def = ITEMS[cell.itemId];
          // Don't take huge hazard damage just for a tiny potion; DO take non-fatal hazard for charms/relics/equipment!
          const isHighValue =
            cell.itemId === 'charm_frost' ||
            cell.itemId === 'charm_flame' ||
            cell.itemId === 'silver_cross' ||
            def.category === 'sword' ||
            def.category === 'shield' ||
            def.category === 'special' ||
            def.category === 'consumable';
          if (hp.hazardDmg === 0 || (isHighValue && hp.hazardDmg < state.player.hp * 0.55) || hp.hazardDmg < 200) {
            let prio = 1000;
            if (cell.itemId === 'charm_frost' || cell.itemId === 'charm_flame') prio = 1350;
            else if (isHighValue) prio = 1240;
            else if (def.category === 'gem') prio = 1160;
            else if (def.category === 'key') prio = 1110;
            else if (def.category === 'potion' && hp.hazardDmg > 0) {
              // Only cross hazard for a potion if potion heals strictly more than hazard!
              if ((def.hp ?? 0) <= hp.hazardDmg) prio = -9999;
            }
            if (prio > 0) {
              if (floorNum === savedFloor) prio += 20;
              candidates.push({
                priority: prio - hazPenalty,
                floor: floorNum,
                execute: () => {
                  if (engine.getState().floor !== floorNum) {
                    if (!goToFloor(engine, floorNum)) return false;
                    usedTeleporter = true;
                  }
                  const fresh = dijkstraFloor(
                    engine,
                    floorNum,
                    engine.getState().playerPos,
                    engine.getState().player.hp,
                  ).walkablePaths.get(k);
                  return fresh ? executePath(engine, fresh.dirs) : false;
                },
              });
            }
          }
        }

        // Stairs up to unvisited floor (scout upward for Act gear/charms/altars before taking heavy damage!)
        if (cell.tile === 'stairs_up' && !state.visitedFloors.includes(floorNum + 1)) {
          candidates.push({
            priority: 875 - hazPenalty,
            floor: floorNum,
            execute: () => {
              if (engine.getState().floor !== floorNum) {
                if (!goToFloor(engine, floorNum)) return false;
                usedTeleporter = true;
              }
              const fresh = dijkstraFloor(
                engine,
                floorNum,
                engine.getState().playerPos,
                engine.getState().player.hp,
              ).walkablePaths.get(k);
              return fresh ? executePath(engine, fresh.dirs) : false;
            },
          });
        }

        // Symmetric Warp Feather into hermetically walled vaults!
        if (
          state.player.warpFeathers > 0 &&
          hp.hazardDmg === 0 &&
          !(x === 8 && y === 8) &&
          cell.tile !== 'stairs_up' &&
          cell.tile !== 'stairs_down'
        ) {
          const sx = GRID_SIZE - 1 - x;
          const sy = GRID_SIZE - 1 - y;
          const sKey = posKey(sx, sy);
          if (!walkablePaths.has(sKey)) {
            const dest = fData.grid[sy][sx];
            if (
              WALKABLE_TILES.has(dest.tile) &&
              !dest.monsterId &&
              !dest.npcId &&
              engine.getCellStepHazard(sx, sy, floorNum).totalDmg < state.player.hp
            ) {
              // Confirm symmetric destination is inside a sealed vault containing uncollected items!
              const vaultReach = floodReachable(
                fData,
                { x: sx, y: sy },
                (c) => IMPASSABLE_TILES.has(c.tile) || !WALKABLE_TILES.has(c.tile),
                REMOVABLE_STORY_NPCS,
              );
              let vaultItemCount = 0;
              for (const vk of vaultReach) {
                const [vx, vy] = vk.split(',').map(Number);
                if (fData.grid[vy][vx].itemId) vaultItemCount++;
              }
              if (vaultItemCount > 0) {
                candidates.push({
                  priority: 1140 + vaultItemCount * 20,
                  floor: floorNum,
                  execute: () => {
                    if (engine.getState().floor !== floorNum) {
                      if (!goToFloor(engine, floorNum)) return false;
                      usedTeleporter = true;
                    }
                    const fresh = dijkstraFloor(
                      engine,
                      floorNum,
                      engine.getState().playerPos,
                      engine.getState().player.hp,
                    ).walkablePaths.get(k);
                    if (!fresh || !executePath(engine, fresh.dirs)) return false;
                    const wRes = engine.useWarpFeather();
                    drainSimpleDialogues(engine, targetEnding);
                    return wRes.ok;
                  },
                });
              }
            }
          }
        }
      }

      // 2. Adjacent interactive targets
      for (const target of adjacentTargets) {
        const { pos, cell, approach } = target;
        const tKey = `${floorNum}:${pos.x},${pos.y}`;
        const hazPenalty = approach.hazardDmg * 2.5;

        // Story NPCs
        if (cell.npcId) {
          const isShopNpc =
            cell.npcId.startsWith('npc_altar_') ||
            cell.npcId.startsWith('npc_elder_') ||
            cell.npcId === 'npc_merchant';
          const is50fCCReady =
            floorNum === 50 &&
            cell.npcId === 'npc_princess' &&
            Boolean(state.storyFlags['boss_50f_defeated']);
          const is40fCCReady =
            floorNum === 40 &&
            cell.npcId === 'npc_princess' &&
            Boolean(state.storyFlags['boss_40f_defeated']) &&
            !state.storyFlags['twist_40f_revealed'];

          if (
            (!isShopNpc && !talkedOnce.has(tKey) && approach.hazardDmg === 0) ||
            is50fCCReady ||
            is40fCCReady
          ) {
            candidates.push({
              priority: is50fCCReady || is40fCCReady ? 1400 : 1060,
              floor: floorNum,
              execute: () => {
                if (engine.getState().floor !== floorNum) {
                  if (!goToFloor(engine, floorNum)) return false;
                  usedTeleporter = true;
                }
                const fresh = dijkstraFloor(
                  engine,
                  floorNum,
                  engine.getState().playerPos,
                  engine.getState().player.hp,
                ).adjacentTargets.find((t) => t.pos.x === pos.x && t.pos.y === pos.y);
                if (!fresh || !executePath(engine, fresh.approach.dirs)) return false;
                engine.move(fresh.bumpDir);
                drainSimpleDialogues(engine, targetEnding);
                talkedOnce.add(tKey);
                return true;
              },
            });
          }
        }

        // Fair Cracked Secret Walls
        if (cell.tile === 'wall_cracked' && approach.hazardDmg < state.player.hp * 0.3) {
          candidates.push({
            priority: 990 - hazPenalty,
            floor: floorNum,
            execute: () => {
              if (engine.getState().floor !== floorNum) {
                if (!goToFloor(engine, floorNum)) return false;
                usedTeleporter = true;
              }
              const fresh = dijkstraFloor(
                engine,
                floorNum,
                engine.getState().playerPos,
                engine.getState().player.hp,
              ).adjacentTargets.find((t) => t.pos.x === pos.x && t.pos.y === pos.y);
              if (!fresh || !executePath(engine, fresh.approach.dirs)) return false;
              return engine.move(fresh.bumpDir).ok;
            },
          });
        }

        // Sealed Walls (Pickaxe)
        if (cell.tile === 'wall_sealed' && state.player.pickaxes > 0) {
          candidates.push({
            priority: 1200 - hazPenalty,
            floor: floorNum,
            execute: () => {
              if (engine.getState().floor !== floorNum) {
                if (!goToFloor(engine, floorNum)) return false;
                usedTeleporter = true;
              }
              const fresh = dijkstraFloor(
                engine,
                floorNum,
                engine.getState().playerPos,
                engine.getState().player.hp,
              ).adjacentTargets.find((t) => t.pos.x === pos.x && t.pos.y === pos.y);
              if (!fresh || !executePath(engine, fresh.approach.dirs)) return false;
              const res = engine.usePickaxe(fresh.bumpDir);
              if (res.ok) usedPickaxeCount++;
              return res.ok;
            },
          });
        }

        // Keyed Doors
        if (
          ((cell.tile === 'door_yellow' && state.player.keys.yellow > 0) ||
            (cell.tile === 'door_blue' && state.player.keys.blue > 0) ||
            (cell.tile === 'door_red' && state.player.keys.red > 0)) &&
          approach.hazardDmg < state.player.hp * 0.35
        ) {
          const doorPrio =
            cell.tile === 'door_red' ? 900 : cell.tile === 'door_blue' ? 895 : 890;
          candidates.push({
            priority: doorPrio - hazPenalty + (floorNum === savedFloor ? 10 : 0),
            floor: floorNum,
            execute: () => {
              if (engine.getState().floor !== floorNum) {
                if (!goToFloor(engine, floorNum)) return false;
                usedTeleporter = true;
              }
              const fresh = dijkstraFloor(
                engine,
                floorNum,
                engine.getState().playerPos,
                engine.getState().player.hp,
              ).adjacentTargets.find((t) => t.pos.x === pos.x && t.pos.y === pos.y);
              if (!fresh || !executePath(engine, fresh.approach.dirs)) return false;
              return engine.move(fresh.bumpDir).ok;
            },
          });
        }

        // Monsters (Fight OR Strategic Shadow Bomb!)
        if (cell.monsterId) {
          const monster = MONSTERS[cell.monsterId];
          const isMajorBoss = monster.tags.includes('boss');
          const isMiniBoss = monster.tags.includes('miniboss');
          const isAnyBoss = isMajorBoss || isMiniBoss;

          // Gate key bosses until core relics are collected
          if (cell.monsterId === 'boss_blood_lord' && !state.player.hasSilverCross) continue;
          if (
            cell.monsterId === 'boss_primordial_shadow' &&
            (state.player.sword !== 'sword_ember' || state.player.shield !== 'shield_ember')
          ) {
            continue;
          }

          // Compute exact preview AFTER approach hazard damage!
          const hpAfterApproach = state.player.hp - approach.hazardDmg;
          if (hpAfterApproach <= 0) continue;
          const preview = calculateCombatPreview(
            { ...state.player, hp: hpAfterApproach },
            monster,
            difficulty,
          );
          const totalLoss = approach.hazardDmg + (Number.isFinite(preview.damage) ? preview.damage : Infinity);

          // Strategic Shadow Bomb usage on expensive/unwinnable Act 3-5 thorns/triple_hit/aura elites
          const shouldConsiderBomb =
            state.player.bombs > 0 &&
            !isAnyBoss &&
            floorNum >= 25 &&
            (!preview.canWin ||
              (preview.damage >= 1000 &&
                (monster.traits.includes('thorns') ||
                  monster.traits.includes('triple_hit') ||
                  monster.traits.includes('aura_drain') ||
                  monster.traits.includes('armor_pierce'))));

          if (shouldConsiderBomb && approach.hazardDmg < state.player.hp * 0.35) {
            candidates.push({
              priority: (preview.canWin ? 750 : 620) - hazPenalty + (floorNum >= 40 ? 40 : 0),
              floor: floorNum,
              execute: () => {
                if (engine.getState().floor !== floorNum) {
                  if (!goToFloor(engine, floorNum)) return false;
                  usedTeleporter = true;
                }
                const fresh = dijkstraFloor(
                  engine,
                  floorNum,
                  engine.getState().playerPos,
                  engine.getState().player.hp,
                ).adjacentTargets.find((t) => t.pos.x === pos.x && t.pos.y === pos.y);
                if (!fresh || !executePath(engine, fresh.approach.dirs)) return false;
                return engine.useBomb(fresh.bumpDir).ok;
              },
            });
          }

          if (preview.canWin) {
            let prio: number;
            if (totalLoss === 0) {
              prio = 980;
            } else if (isMajorBoss) {
              prio = 430 - Math.min(200, totalLoss / 40);
            } else if (isMiniBoss) {
              prio = 500 - Math.min(200, totalLoss / 25);
            } else {
              const hpRatio = totalLoss / Math.max(1, state.player.hp);
              const cheapCap = floorNum <= 10 ? 55 : floorNum <= 20 ? 140 : 280;
              if (totalLoss <= cheapCap && hpRatio <= 0.06) {
                prio = 935 - totalLoss * 0.2;
              } else {
                prio = 855 - Math.min(390, hpRatio * 520 + totalLoss * 0.14);
              }
            }
            if (floorNum === savedFloor) prio += 15;

            candidates.push({
              priority: prio,
              floor: floorNum,
              execute: () => {
                if (engine.getState().floor !== floorNum) {
                  if (!goToFloor(engine, floorNum)) return false;
                  usedTeleporter = true;
                }
                const fresh = dijkstraFloor(
                  engine,
                  floorNum,
                  engine.getState().playerPos,
                  engine.getState().player.hp,
                ).adjacentTargets.find((t) => t.pos.x === pos.x && t.pos.y === pos.y);
                if (!fresh || !executePath(engine, fresh.approach.dirs)) return false;
                const res = engine.move(fresh.bumpDir);
                drainSimpleDialogues(engine, targetEnding);
                return res.ok;
              },
            });
          }
        }
      }
    }

    // Drink Holy Water only when HP actually needs margin for 50F boss, drops low, or stuck
    const stNow = engine.getState();
    const readyForFinalBoss =
      stNow.visitedFloors.includes(50) &&
      stNow.player.sword === 'sword_ember' &&
      stNow.player.shield === 'shield_ember' &&
      !stNow.storyFlags['boss_50f_defeated'];
    const finalBossPreview = readyForFinalBoss
      ? calculateCombatPreview(stNow.player, MONSTERS.boss_primordial_shadow, difficulty)
      : null;
    const needsWaterForFinalBoss =
      finalBossPreview !== null &&
      (!finalBossPreview.canWin || stNow.player.hp - finalBossPreview.damage < 1800);
    const shouldDrinkWater =
      stNow.player.holyWaters > 0 &&
      (needsWaterForFinalBoss || stNow.player.hp < 1800 || candidates.length === 0);
    if (shouldDrinkWater) {
      const res = engine.useHolyWater();
      if (res.ok) {
        usedHolyWaterCount++;
        continue;
      }
    }

    if (candidates.length === 0) {
      // Emergency spending fallback (uncapped altars / elders / merchant keys or HP!)
      if (trySpendResources(true)) continue;

      const p = engine.getState().player;
      let recovered = false;

      // Try buying HP from highest altar
      for (const [fl, npcId, shopId, optId] of [
        [34, 'npc_altar_4', 'shop_altar_4', 'altar4_hp'],
        [26, 'npc_altar_3', 'shop_altar_3', 'altar3_hp'],
        [14, 'npc_altar_2', 'shop_altar_2', 'altar2_hp'],
        [3, 'npc_altar_1', 'shop_altar_1', 'altar1_hp'],
      ] as const) {
        if (!recovered && engine.getState().visitedFloors.includes(fl)) {
          const c = engine.getShopOptionCost(shopId, optId);
          if (p.gold >= c) {
            recovered = visitAndUseShop(engine, npcId, shopId, () => optId) > 0;
          }
        }
      }

      // Try merchant key, big potion, or spare-key buyback on 4F if stuck
      if (!recovered && engine.getState().visitedFloors.includes(4)) {
        const yCost = engine.getShopOptionCost('shop_merchant', 'merch_yellow_key');
        const bCost = engine.getShopOptionCost('shop_merchant', 'merch_blue_key');
        const rCost = engine.getShopOptionCost('shop_merchant', 'merch_red_key');
        const bigPCost = engine.getShopOptionCost('shop_merchant', 'merch_big_potion');
        const pCost = engine.getShopOptionCost('shop_merchant', 'merch_potion');
        const atEndgame = engine.getState().visitedFloors.includes(50);
        if (atEndgame && (p.keys.yellow > 0 || p.keys.blue > 0 || p.keys.red > 0) && p.gold < bigPCost) {
          recovered =
            visitAndUseShop(engine, 'npc_merchant', 'shop_merchant', (eng) => {
              const pk = eng.getState().player.keys;
              if (pk.red > 0) return 'merch_sell_red';
              if (pk.blue > 0) return 'merch_sell_blue';
              if (pk.yellow > 0) return 'merch_sell_yellow';
              return null;
            }) > 0;
        } else if (p.keys.yellow === 0 && p.gold >= yCost && !atEndgame) {
          recovered = visitAndUseShop(engine, 'npc_merchant', 'shop_merchant', () => 'merch_yellow_key') > 0;
        } else if (p.keys.blue === 0 && p.gold >= bCost && !atEndgame) {
          recovered = visitAndUseShop(engine, 'npc_merchant', 'shop_merchant', () => 'merch_blue_key') > 0;
        } else if (p.keys.red === 0 && p.gold >= rCost && !atEndgame) {
          recovered = visitAndUseShop(engine, 'npc_merchant', 'shop_merchant', () => 'merch_red_key') > 0;
        } else if (p.gold >= bigPCost) {
          recovered = visitAndUseShop(engine, 'npc_merchant', 'shop_merchant', () => 'merch_big_potion') > 0;
        } else if (p.gold >= pCost) {
          recovered = visitAndUseShop(engine, 'npc_merchant', 'shop_merchant', () => 'merch_potion') > 0;
        }
      }

      if (!recovered) break;
      continue;
    }

    candidates.sort((a, b) => b.priority - a.priority);
    let executed = false;
    for (const cand of candidates) {
      if (cand.execute()) {
        executed = true;
        break;
      }
    }
    if (!executed) break;
  }

  recordCheckpointIfDue();
  const finalState = engine.getState();
  const finalRankDef = engine.getHeroRankDef();

  const majorBossFlags = [
    'boss_10f_defeated',
    'boss_20f_defeated',
    'boss_30f_defeated',
    'boss_40f_defeated',
    'boss_50f_defeated',
  ].filter((flag) => Boolean(finalState.storyFlags[flag]));

  return {
    heroClass,
    difficulty,
    endingHeroClass: finalState.ending?.heroClass,
    endingDifficulty: finalState.ending?.difficulty,
    endingId: finalState.ending?.endingId ?? targetEnding,
    grade: finalState.ending?.grade ?? 'NONE',
    finalFloor: finalState.floor,
    maxFloorReached: finalState.maxFloorReached,
    finalRank: finalRankDef.rank,
    finalRankTitle: finalRankDef.title,
    finalLevel: engine.getHeroLevel(),
    ranksTriggered,
    levelUpCount,
    remainingHp: finalState.player.hp,
    minHpSeen,
    atk: finalState.player.atk,
    def: finalState.player.def,
    goldLeft: finalState.player.gold,
    expLeft: finalState.player.exp,
    keysLeft: { ...finalState.player.keys },
    secretsFound: finalState.discoveredSecrets.length,
    totalSecrets: finalState.totalSecrets,
    steps: finalState.steps,
    usedMonsterBook,
    usedTeleporter,
    usedPickaxeCount,
    usedHolyWaterCount,
    bombsUsed: finalState.bombsUsed ?? 0,
    warpsUsed: finalState.warpsUsed ?? 0,
    platesTriggered,
    gotSilverCross: finalState.player.hasSilverCross,
    gotFrostCharm: finalState.player.hasFrostCharm,
    gotFlameCharm: finalState.player.hasFlameCharm,
    majorBossesDefeated: majorBossFlags,
    miniBossesDefeated: [...defeatedMiniBosses],
    triggered40fTwist: Boolean(finalState.storyFlags['twist_40f_revealed']),
    checkpoints,
  };
}

describe('v4 Full 1F -> 50F 3-Class Classic Precision & Casual Walkthroughs', () => {
  const formatReport = (r: PlaythroughReport): string => {
    const ckpts = r.checkpoints
      .map((c) => `A${c.act}(${c.floor}F):HP=${c.hp},A=${c.atk}/D=${c.def},R${c.rank}`)
      .join(' | ');
    return `[${r.difficulty}/${r.heroClass}] ending=${r.endingId} grade=${r.grade} floor=${r.finalFloor}/${r.maxFloorReached} rank=${r.finalRank} lv=${r.finalLevel} hp=${r.remainingHp}(min=${r.minHpSeen}) atk=${r.atk} def=${r.def} bosses=${r.majorBossesDefeated.length}/5 mini=${r.miniBossesDefeated.length}/5 secrets=${r.secretsFound}/${r.totalSecrets} plates=${r.platesTriggered} bombs=${r.bombsUsed} warps=${r.warpsUsed} pick=${r.usedPickaxeCount} water=${r.usedHolyWaterCount} keys=(Y:${r.keysLeft.yellow},B:${r.keysLeft.blue},R:${r.keysLeft.red}) steps=${r.steps}\n  Checkpoints: ${ckpts}`;
  };

  it(
    '[Classic / Paladin] clears 1F -> 50F, defeats all 5 Bosses + 5 MiniBosses, uses plates/charms/relics, triggers 40F CC twist, reaches "seal" ending',
    () => {
      const r = run50FPlaythrough('paladin', 'classic', 'seal');
      console.log(formatReport(r));
      expect(r.heroClass).toBe('paladin');
      expect(r.endingHeroClass).toBe('paladin');
      expect(r.endingDifficulty).toBe('classic');
      expect(r.finalFloor).toBe(50);
      expect(r.endingId).toBe('seal');
      expect(['S', 'A', 'B']).toContain(r.grade);
      expect(r.finalRank).toBe(5);
      expect(r.majorBossesDefeated).toHaveLength(5);
      expect(r.miniBossesDefeated).toHaveLength(5);
      expect(r.triggered40fTwist).toBe(true);
      expect(r.gotSilverCross).toBe(true);
      expect(r.gotFrostCharm).toBe(true);
      expect(r.gotFlameCharm).toBe(true);
      expect(r.platesTriggered).toBeGreaterThanOrEqual(10);
      expect(r.usedPickaxeCount).toBeGreaterThanOrEqual(4);
      expect(r.warpsUsed).toBeGreaterThanOrEqual(4);
      expect(r.bombsUsed).toBeGreaterThanOrEqual(1);
      expect(r.usedHolyWaterCount).toBeGreaterThanOrEqual(1);
      expect(r.secretsFound).toBe(TOTAL_SECRETS);
      expect(r.remainingHp).toBeGreaterThanOrEqual(500);
      expect(r.remainingHp).toBeLessThan(15000);
    },
    60000,
  );

  it(
    '[Classic / Berserker] clears 1F -> 50F, defeats all 5 Bosses + 5 MiniBosses, uses plates/charms/relics, triggers 40F CC twist, reaches "dawn" ending',
    () => {
      const r = run50FPlaythrough('berserker', 'classic', 'dawn');
      console.log(formatReport(r));
      expect(r.heroClass).toBe('berserker');
      expect(r.endingHeroClass).toBe('berserker');
      expect(r.endingDifficulty).toBe('classic');
      expect(r.finalFloor).toBe(50);
      expect(r.endingId).toBe('dawn');
      expect(['S', 'A', 'B']).toContain(r.grade);
      expect(r.finalRank).toBe(5);
      expect(r.majorBossesDefeated).toHaveLength(5);
      expect(r.miniBossesDefeated).toHaveLength(5);
      expect(r.triggered40fTwist).toBe(true);
      expect(r.gotSilverCross).toBe(true);
      expect(r.gotFrostCharm).toBe(true);
      expect(r.gotFlameCharm).toBe(true);
      expect(r.platesTriggered).toBeGreaterThanOrEqual(10);
      expect(r.usedPickaxeCount).toBeGreaterThanOrEqual(4);
      expect(r.warpsUsed).toBeGreaterThanOrEqual(4);
      expect(r.bombsUsed).toBeGreaterThanOrEqual(1);
      expect(r.secretsFound).toBe(TOTAL_SECRETS);
      expect(r.remainingHp).toBeGreaterThanOrEqual(500);
      expect(r.remainingHp).toBeLessThan(20000);
    },
    60000,
  );

  it(
    '[Classic / Berserker (High-ATK Glass-Cannon)] clears 1F -> 50F with ATK strongly ahead of DEF, defeats all 5 Bosses + 5 MiniBosses, triggers 40F CC twist, reaches "dawn" ending',
    () => {
      const r = run50FPlaythrough('berserker', 'classic', 'dawn', 'glass_cannon_atk');
      console.log(`[glass_cannon] ${formatReport(r)}`);
      expect(r.heroClass).toBe('berserker');
      expect(r.endingHeroClass).toBe('berserker');
      expect(r.endingDifficulty).toBe('classic');
      expect(r.finalFloor).toBe(50);
      expect(r.endingId).toBe('dawn');
      expect(['S', 'A', 'B']).toContain(r.grade);
      expect(r.finalRank).toBe(5);
      expect(r.majorBossesDefeated).toHaveLength(5);
      expect(r.miniBossesDefeated).toHaveLength(5);
      expect(r.triggered40fTwist).toBe(true);
      expect(r.gotSilverCross).toBe(true);
      expect(r.gotFrostCharm).toBe(true);
      expect(r.gotFlameCharm).toBe(true);
      expect(r.atk).toBeGreaterThan(r.def + 150);
      expect(r.remainingHp).toBeGreaterThanOrEqual(500);
      expect(r.remainingHp).toBeLessThan(20000);
    },
    60000,
  );

  it(
    '[Classic / Arcanist] clears 1F -> 50F, defeats all 5 Bosses + 5 MiniBosses, uses plates/charms/relics, triggers 40F CC twist, reaches "seal" ending',
    () => {
      const r = run50FPlaythrough('arcanist', 'classic', 'seal');
      console.log(formatReport(r));
      expect(r.heroClass).toBe('arcanist');
      expect(r.endingHeroClass).toBe('arcanist');
      expect(r.endingDifficulty).toBe('classic');
      expect(r.finalFloor).toBe(50);
      expect(r.endingId).toBe('seal');
      expect(['S', 'A', 'B']).toContain(r.grade);
      expect(r.finalRank).toBe(5);
      expect(r.majorBossesDefeated).toHaveLength(5);
      expect(r.miniBossesDefeated).toHaveLength(5);
      expect(r.triggered40fTwist).toBe(true);
      expect(r.gotSilverCross).toBe(true);
      expect(r.gotFrostCharm).toBe(true);
      expect(r.gotFlameCharm).toBe(true);
      expect(r.platesTriggered).toBeGreaterThanOrEqual(10);
      expect(r.usedPickaxeCount).toBeGreaterThanOrEqual(4);
      expect(r.warpsUsed).toBeGreaterThanOrEqual(4);
      expect(r.bombsUsed).toBeGreaterThanOrEqual(1);
      expect(r.secretsFound).toBe(TOTAL_SECRETS);
      expect(r.remainingHp).toBeGreaterThanOrEqual(500);
      expect(r.remainingHp).toBeLessThan(20000);
    },
    60000,
  );

  it(
    '[Casual / Paladin] smoke test clears 1F -> 50F comfortably and reaches "dawn" ending with generous margin',
    () => {
      const r = run50FPlaythrough('paladin', 'casual', 'dawn');
      console.log(formatReport(r));
      expect(r.endingDifficulty).toBe('casual');
      expect(r.finalFloor).toBe(50);
      expect(r.endingId).toBe('dawn');
      expect(r.finalRank).toBe(5);
      expect(r.majorBossesDefeated).toHaveLength(5);
      expect(r.miniBossesDefeated).toHaveLength(5);
      expect(r.triggered40fTwist).toBe(true);
      expect(r.remainingHp).toBeGreaterThanOrEqual(3000);
    },
    60000,
  );
});
