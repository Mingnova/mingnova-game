import { describe, expect, it } from 'vitest';
import { calculateCombatPreview } from '../src/core/combat';
import { GameEngine } from '../src/core/gameEngine';
import { SaveManager, type StorageLike } from '../src/core/saveManager';
import {
  GRID_SIZE,
  TOTAL_FLOORS,
  type ActTheme,
  type BaseTileType,
  type CellData,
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
  hasSprite,
} from '../src/render/pixelSprites';
import { CanvasRenderer, DEFAULT_TILE_SIZE } from '../src/render/canvasRenderer';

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
 * Flood-fill reachability helper on a single floor grid for structural auditing.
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
    // Cannot pass through stairs (stepping on stairs immediately transitions floor)
    if (
      (cur.x !== start.x || cur.y !== start.y) &&
      (curCell.tile === 'stairs_up' || curCell.tile === 'stairs_down')
    ) {
      continue;
    }
    // Cannot pass through permanent NPCs (removable NPCs like 18F princess clear their tile on dialogue completion)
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

const REMOVABLE_STORY_NPCS = new Set<NpcId>(
  Object.values(DIALOGUES)
    .filter((d) => d.removeNpcOnComplete && d.npcId)
    .map((d) => d.npcId!),
);

// =============================================================================
// 1. 21-Floor Structural, Sprite & Map Integrity Audit
// =============================================================================

describe('21-Floor Structural, Sprite & Map Integrity Audit', () => {
  it('defines all 21 floors in order with 11x11 grids and proper Act themes', () => {
    expect(FLOORS).toHaveLength(TOTAL_FLOORS);

    for (let i = 0; i < TOTAL_FLOORS; i++) {
      const f = FLOORS[i];
      expect(f.floor).toBe(i + 1);
      expect(f.grid).toHaveLength(GRID_SIZE);
      for (const row of f.grid) {
        expect(row).toHaveLength(GRID_SIZE);
      }
      const expectedTheme = f.floor <= 7 ? 'act1' : f.floor <= 14 ? 'act2' : 'act3';
      expect(f.theme).toBe(expectedTheme);
    }
  });

  it('has valid walkable spawn points and clean stair connectivity between adjacent floors', () => {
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
        expect(stairsUp.length, `${f.floor}F must have stairs_up`).toBe(1);
        const distUp =
          Math.abs(stairsUp[0].x - f.upSpawn.x) + Math.abs(stairsUp[0].y - f.upSpawn.y);
        expect(distUp, `${f.floor}F upSpawn should be adjacent to stairs_up`).toBeLessThanOrEqual(2);
      } else {
        expect(stairsUp.length, '21F should not have stairs_up').toBe(0);
      }

      if (f.floor > 1) {
        expect(stairsDown.length, `${f.floor}F must have stairs_down`).toBe(1);
        const distDown =
          Math.abs(stairsDown[0].x - f.downSpawn.x) + Math.abs(stairsDown[0].y - f.downSpawn.y);
        expect(distDown, `${f.floor}F downSpawn should be adjacent to stairs_down`).toBeLessThanOrEqual(2);
      }
    }
  });

  it('verifies every tile, monsterId, itemId, and npcId exists in data tables AND pixelSprites.ts', () => {
    const usedMonsters = new Set<MonsterId>();
    const usedItems = new Set<ItemId>();
    const usedNpcs = new Set<NpcId>();
    const usedTiles = new Set<BaseTileType>();

    for (const f of FLOORS) {
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const cell = f.grid[y][x];
          usedTiles.add(cell.tile);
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

    // Verify full canonical coverage in pixelSprites.ts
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

    // Also include items granted via dialogues (e.g., monster_book)
    for (const d of Object.values(DIALOGUES)) {
      if (d.giveItems) {
        for (const itemId of d.giveItems) {
          expect(ITEMS[itemId]).toBeDefined();
          usedItems.add(itemId);
        }
      }
      if (d.openShopId) {
        expect(SHOPS[d.openShopId], `Dialogue ${d.id} references unknown shop ${d.openShopId}`).toBeDefined();
      }
      if (d.nextDialogueId) {
        expect(DIALOGUES[d.nextDialogueId], `Dialogue ${d.id} references unknown nextDialogue ${d.nextDialogueId}`).toBeDefined();
      }
      for (const line of d.lines) {
        const speakerSprite = line.speakerNpcId ?? d.npcId;
        expect(speakerSprite, `Dialogue ${d.id} line missing speakerNpcId/npcId`).toBeDefined();
        expect(hasSprite(speakerSprite!), `Missing dialogue portrait sprite: ${speakerSprite}`).toBe(true);
      }
    }

    // Verify all 27 monsters, 23 items, and 9 NPCs appear in the 21-floor tower
    expect(usedMonsters.size).toBe(Object.keys(MONSTERS).length);
    expect(usedItems.size).toBe(Object.keys(ITEMS).length);
    expect(usedNpcs.size).toBe(Object.keys(NPCS).length);
  });

  it('verifies all entities are reachable on every floor and counts keys/pickaxes cleanly', () => {
    let totalYellowKeys = INITIAL_PLAYER.keys.yellow;
    let totalBlueKeys = INITIAL_PLAYER.keys.blue;
    let totalRedKeys = INITIAL_PLAYER.keys.red;
    let totalYellowDoors = 0;
    let totalBlueDoors = 0;
    let totalRedDoors = 0;
    let totalPickaxes = 0;
    let totalSealedWalls = 0;
    let totalCrackedWalls = 0;

    const unreachable: string[] = [];

    for (const f of FLOORS) {
      const reachable = floodReachable(
        f,
        f.downSpawn,
        (cell) => IMPASSABLE_TILES.has(cell.tile),
        REMOVABLE_STORY_NPCS,
      );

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
              cell.tile === 'door_special',
          );
          if (isInteractive && !reachable.has(posKey(x, y))) {
            unreachable.push(
              `${f.floor}F (${x},${y}) [${cell.tile}/${cell.monsterId ?? cell.itemId ?? cell.npcId ?? ''}]`,
            );
          }

          if (cell.itemId === 'key_yellow') totalYellowKeys++;
          if (cell.itemId === 'key_blue') totalBlueKeys++;
          if (cell.itemId === 'key_red') totalRedKeys++;
          if (cell.itemId === 'pickaxe') totalPickaxes++;
          if (cell.tile === 'door_yellow') totalYellowDoors++;
          if (cell.tile === 'door_blue') totalBlueDoors++;
          if (cell.tile === 'door_red') totalRedDoors++;
          if (cell.tile === 'wall_sealed') totalSealedWalls++;
          if (cell.tile === 'wall_cracked') totalCrackedWalls++;
        }
      }
    }

    expect(unreachable).toEqual([]);
    expect(totalCrackedWalls).toBe(TOTAL_SECRETS);
    expect(totalYellowKeys, `Yellow keys (${totalYellowKeys}) < doors (${totalYellowDoors})`).toBeGreaterThanOrEqual(totalYellowDoors);
    expect(totalBlueKeys, `Blue keys (${totalBlueKeys}) < doors (${totalBlueDoors})`).toBeGreaterThanOrEqual(totalBlueDoors);
    expect(totalRedKeys, `Red keys (${totalRedKeys}) < doors (${totalRedDoors})`).toBeGreaterThanOrEqual(totalRedDoors);
    expect(totalPickaxes, `Pickaxes (${totalPickaxes}) < sealed walls (${totalSealedWalls})`).toBeGreaterThanOrEqual(totalSealedWalls);
  });

  it('verifies every wall_cracked, wall_sealed, and Act Boss genuinely gates its chamber (no accidental bypasses)', () => {
    const issues: string[] = [];

    for (const f of FLOORS) {
      const fullReach = floodReachable(
        f,
        f.downSpawn,
        (cell) => IMPASSABLE_TILES.has(cell.tile),
        REMOVABLE_STORY_NPCS,
      );

      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const cell = f.grid[y][x];

          // Every wall_cracked must actually gate at least 1 item behind it
          if (cell.tile === 'wall_cracked') {
            const withoutCracked = floodReachable(
              f,
              f.downSpawn,
              (c, cx, cy) => IMPASSABLE_TILES.has(c.tile) || (cx === x && cy === y),
              REMOVABLE_STORY_NPCS,
            );
            const gatedItems = [...fullReach].filter((k) => {
              if (withoutCracked.has(k)) return false;
              const [gx, gy] = k.split(',').map(Number);
              return Boolean(f.grid[gy][gx].itemId);
            });
            if (gatedItems.length === 0) {
              issues.push(
                `${f.floor}F wall_cracked at (${x},${y}) [${cell.secretId}] is bypassed — gates 0 items`,
              );
            }
          }

          // Every wall_sealed must actually gate at least 1 item behind it
          if (cell.tile === 'wall_sealed') {
            const withoutSealed = floodReachable(
              f,
              f.downSpawn,
              (c, cx, cy) => IMPASSABLE_TILES.has(c.tile) || (cx === x && cy === y),
              REMOVABLE_STORY_NPCS,
            );
            const gatedItems = [...fullReach].filter((k) => {
              if (withoutSealed.has(k)) return false;
              const [gx, gy] = k.split(',').map(Number);
              return Boolean(f.grid[gy][gx].itemId);
            });
            if (gatedItems.length === 0) {
              issues.push(`${f.floor}F wall_sealed at (${x},${y}) is bypassed — gates 0 items`);
            }
          }

          // Every keyed door that seals off a dead-end room must guard at least 1 meaningful tile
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
            const gatedNonDoor = [...fullReach].filter(
              (k) => !withoutDoor.has(k) && k !== posKey(x, y),
            );
            const gatedReward = gatedNonDoor.filter((k) => {
              const [gx, gy] = k.split(',').map(Number);
              const gc = f.grid[gy][gx];
              return Boolean(
                gc.itemId ||
                  gc.npcId ||
                  gc.monsterId ||
                  gc.tile === 'stairs_up' ||
                  gc.tile === 'stairs_down' ||
                  gc.tile === 'wall_cracked' ||
                  gc.tile === 'wall_sealed',
              );
            });
            if (gatedNonDoor.length > 0 && gatedReward.length === 0) {
              issues.push(
                `${f.floor}F ${cell.tile} at (${x},${y}) leads ONLY to empty floor tiles (${gatedNonDoor.join('; ')})`,
              );
            }
          }
        }
      }
    }

    // Specific Boss anti-bypass check on 18F: princess and stairs_up MUST NOT be reachable without defeating boss_false_demon_king
    const f18 = FLOORS[17];
    const reachWithout18Boss = floodReachable(
      f18,
      f18.downSpawn,
      (c) =>
        IMPASSABLE_TILES.has(c.tile) ||
        c.monsterId === 'boss_false_demon_king' ||
        c.tile === 'door_special',
    );
    let princess18Pos: GridPos | null = null;
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (f18.grid[y][x].npcId === 'npc_princess') princess18Pos = { x, y };
      }
    }
    if (!princess18Pos || reachWithout18Boss.has(posKey(princess18Pos.x, princess18Pos.y))) {
      issues.push(
        '18F npc_princess can be reached by walking around boss_false_demon_king without fighting him',
      );
    }

    // Verify 18F twist dialogue requires boss_18f_defeated flag
    const twistDlg = DIALOGUES['princess_18f_twist'];
    if (!twistDlg || twistDlg.requiredFlag !== 'boss_18f_defeated') {
      issues.push(
        `DIALOGUES.princess_18f_twist should require 'boss_18f_defeated' (found: ${twistDlg?.requiredFlag ?? 'none'})`,
      );
    }

    // 21F anti-bypass check: npc_princess MUST NOT be reachable without defeating boss_primordial_shadow
    const f21 = FLOORS[20];
    const reachWithout21Boss = floodReachable(
      f21,
      f21.downSpawn,
      (c) => IMPASSABLE_TILES.has(c.tile) || c.monsterId === 'boss_primordial_shadow',
    );
    let princess21Pos: GridPos | null = null;
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (f21.grid[y][x].npcId === 'npc_princess') princess21Pos = { x, y };
      }
    }
    if (!princess21Pos || reachWithout21Boss.has(posKey(princess21Pos.x, princess21Pos.y))) {
      issues.push(
        '21F npc_princess can be reached without defeating boss_primordial_shadow',
      );
    }

    expect(issues).toEqual([]);
  });

  it('verifies all 3 Hero Classes x 6 Ranks (0..5) x 4 directions x 2 frames have valid 24x24 sprites, distinct class palettes, distinct rank silhouettes, and all 76+ sprites pass integrity', () => {
    expect(HERO_RANK_SPRITES).toHaveLength(6);

    const heroClasses: readonly HeroClassId[] = ['paladin', 'berserker', 'arcanist'];
    const directions: readonly Direction[] = ['down', 'up', 'left', 'right'];
    const themes: readonly ActTheme[] = ['act1', 'act2', 'act3'];
    const issues: string[] = [];

    for (const cls of heroClasses) {
      expect(HERO_CLASS_RANK_PALETTES[cls]).toHaveLength(6);
    }

    const toBinaryMask = (grid: readonly string[]): string =>
      grid.map((row) => row.replace(/[^. ]/g, '#').replace(/ /g, '.')).join('\n');

    const toRenderedColorSignature = (grid: readonly string[], palette: Record<string, string>): string =>
      grid
        .map((row) =>
          row
            .split('')
            .map((ch) => (ch === '.' || ch === ' ' ? '.' : (palette[ch] ?? '?')))
            .join(','),
        )
        .join('\n');

    // 1. Verify all 3 classes x 6 Hero Ranks x 4 directions x 2 frames (144 specs) are native 24x24 with valid palettes & distinct silhouettes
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
              issues.push(`[${cls}] hero_${dir} rank ${rank} frame ${frameIdx}: resolveSpec returned null`);
              continue;
            }
            verifiedHeroSpecs++;
            if (spec.size !== HI_RES_SPRITE_SIZE) {
              issues.push(`[${cls}] hero_${dir} rank ${rank} frame ${frameIdx}: expected size 24, got ${spec.size}`);
            }
            if (spec.grid.length !== HI_RES_SPRITE_SIZE) {
              issues.push(`[${cls}] hero_${dir} rank ${rank} frame ${frameIdx}: expected 24 rows, got ${spec.grid.length}`);
            }
            let opaqueCount = 0;
            for (let y = 0; y < spec.grid.length; y++) {
              const row = spec.grid[y];
              if (row.length !== HI_RES_SPRITE_SIZE) {
                issues.push(`[${cls}] hero_${dir} rank ${rank} frame ${frameIdx} row ${y}: length ${row.length} != 24`);
              }
              for (let x = 0; x < row.length; x++) {
                const ch = row[x];
                if (ch === '.' || ch === ' ') continue;
                opaqueCount++;
                if (!spec.palette[ch]) {
                  issues.push(`[${cls}] hero_${dir} rank ${rank} frame ${frameIdx} (${x},${y}): unmapped palette char "${ch}"`);
                }
              }
            }
            if (opaqueCount < 40) {
              issues.push(`[${cls}] hero_${dir} rank ${rank} frame ${frameIdx}: suspiciously sparse (${opaqueCount} opaque px)`);
            }
          }

          if (f0 && f1) {
            coloredSignatures.add(toRenderedColorSignature(f0.grid, f0.palette));
            silhouetteMasks.add(toBinaryMask(f0.grid));
            if (f0.grid.join('\n') === f1.grid.join('\n')) {
              issues.push(`[${cls}] hero_${dir} rank ${rank}: frame 0 and frame 1 are identical (no animation)`);
            }
          }
        }

        // All 6 ranks MUST have genuinely different silhouettes (not palette swaps!)
        if (coloredSignatures.size !== 6) {
          issues.push(`[${cls}] hero_${dir}: expected 6 unique rank sprites, got ${coloredSignatures.size}`);
        }
        if (silhouetteMasks.size !== 6) {
          issues.push(`[${cls}] hero_${dir}: expected 6 distinct opaque silhouettes across ranks 0..5, got ${silhouetteMasks.size}`);
        }
      }
    }

    expect(verifiedHeroSpecs).toBe(3 * 6 * 4 * 2); // 144

    // 1b. Verify paladin, berserker, and arcanist have genuinely DISTINCT palettes at every rank 0..5 & direction
    for (let rank = 0; rank <= 5; rank++) {
      const paletteSignatures = new Set<string>();
      for (const cls of heroClasses) {
        const pal = getHeroRankPalette(rank, cls);
        const sortedEntries = Object.entries(pal).sort(([a], [b]) => a.localeCompare(b));
        paletteSignatures.add(JSON.stringify(sortedEntries));
      }
      if (paletteSignatures.size !== 3) {
        issues.push(`Rank ${rank}: expected 3 distinct class palettes across paladin/berserker/arcanist, got ${paletteSignatures.size}`);
      }

      for (const dir of directions) {
        const renderedClassSigs = new Set<string>();
        for (const cls of heroClasses) {
          const spec = defaultSpriteAtlas.resolveSpec(`hero_${dir}`, 'act1', 0, rank, cls);
          if (spec) {
            renderedClassSigs.add(toRenderedColorSignature(spec.grid, spec.palette));
          }
        }
        if (renderedClassSigs.size !== 3) {
          issues.push(`Rank ${rank} hero_${dir}: rendered sprites for paladin/berserker/arcanist must be visually distinct (got ${renderedClassSigs.size} unique)`);
        }
      }
    }

    // 2. Verify all 4 Bosses + 8 Act 2/3 Elites are native 24x24
    const expectedHiResMonsters: readonly MonsterId[] = [
      'boss_skeleton_captain',
      'boss_blood_lord',
      'boss_false_demon_king',
      'boss_primordial_shadow',
      'shadow_assassin',
      'blood_acolyte',
      'crimson_priest',
      'dark_knight',
      'obsidian_golem',
      'dread_knight',
      'crimson_vampire',
      'abyss_warden',
    ];
    for (const mId of expectedHiResMonsters) {
      const spec = defaultSpriteAtlas.resolveSpec(mId, 'act1', 0, 0);
      if (!spec || spec.size !== HI_RES_SPRITE_SIZE) {
        issues.push(`Monster ${mId}: expected native 24x24 hi-res sprite, got size ${spec?.size ?? 'null'}`);
      }
    }

    // 3. Verify EVERY sprite across ALL_SPRITE_KEYS x 3 themes x 2 frames has exact dimensions & zero unmapped chars
    for (const key of ALL_SPRITE_KEYS) {
      for (const theme of themes) {
        for (const frame of [0, 1] as const) {
          const spec = defaultSpriteAtlas.resolveSpec(key, theme, frame, 0);
          if (!spec) {
            issues.push(`Sprite ${key} (${theme} f${frame}): resolveSpec returned null`);
            continue;
          }
          const expectedSize = spec.size ?? 16;
          if (expectedSize !== 16 && expectedSize !== 24) {
            issues.push(`Sprite ${key} (${theme} f${frame}): invalid size ${expectedSize}`);
          }
          if (spec.dotFill) {
            if (!spec.bgFill) {
              issues.push(`Sprite ${key} (${theme} f${frame}): dotFill tile missing bgFill`);
            }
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
                issues.push(`Sprite ${key} (${theme} f${frame}) (${x},${y}): unmapped palette char "${ch}"`);
              }
            }
          }
        }
      }
    }

    expect(issues).toEqual([]);
  });

  it('verifies CanvasRenderer default tileSize is 96 (exact LCM of 16 and 24) with crisp 1056x1056 logical canvas and class sync', () => {
    expect(DEFAULT_TILE_SIZE).toBe(96);
    expect(DEFAULT_TILE_SIZE % 16).toBe(0);
    expect(DEFAULT_TILE_SIZE % 24).toBe(0);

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
    expect(renderer.getLogicalSize()).toBe(96 * GRID_SIZE);
    expect(mockCanvas.width).toBe(1056);
    expect(mockCanvas.height).toBe(1056);
    expect(mockCtx.imageSmoothingEnabled).toBe(false);

    // Verify class state sync on renderer
    expect(renderer.getActiveHeroClass()).toBe('paladin');
    renderer.setHeroClass('berserker');
    expect(renderer.getActiveHeroClass()).toBe('berserker');
    renderer.setHeroClass('arcanist');
    expect(renderer.getActiveHeroClass()).toBe('arcanist');

    // Verify canvasPointToGrid maps enlarged 748x748 display rect accurately to 11x11 tiles
    expect(renderer.canvasPointToGrid(1, 1)).toEqual({ x: 0, y: 0 });
    expect(renderer.canvasPointToGrid(374, 374)).toEqual({ x: 5, y: 5 });
    expect(renderer.canvasPointToGrid(747, 747)).toEqual({ x: 10, y: 10 });
  });
});

// =============================================================================
// 2. Deterministic Full-Tower Playthrough Agent (Legal GameEngine Actions Only)
// =============================================================================

type BuildStrategy = 'atk_leaning' | 'balanced' | 'casual_skip_optional_secrets';

interface PlaythroughReport {
  heroClass: HeroClassId;
  endingHeroClass: HeroClassId | undefined;
  strategy: BuildStrategy;
  endingId: EndingId;
  grade: string;
  finalFloor: number;
  finalRank: HeroRank;
  finalRankTitle: string;
  finalLevel: number;
  ranksTriggered: HeroRank[];
  levelUpCount: number;
  remainingHp: number;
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
  gotSilverCross: boolean;
  defeated7fBoss: boolean;
  defeated14fBoss: boolean;
  defeated18fBoss: boolean;
  triggered18fTwist: boolean;
  defeatedFinalBoss: boolean;
}

interface PathNode {
  pos: GridPos;
  path: Direction[];
}

/**
 * Finds shortest path on current floor to all reachable walkable cells and adjacent interactive targets.
 * Operates strictly on live GameEngine state (respecting closed doors, walls, monsters, NPCs, stairs).
 */
function bfsCurrentFloor(engine: GameEngine): {
  walkablePaths: Map<string, Direction[]>;
  adjacentTargets: Array<{
    pos: GridPos;
    cell: CellData;
    approachPath: Direction[];
    bumpDir: Direction;
  }>;
} {
  const state = engine.getState();
  const floor = engine.getCurrentFloor();
  const start = state.playerPos;

  const walkablePaths = new Map<string, Direction[]>();
  const seenTargets = new Set<string>();
  const adjacentTargets: Array<{
    pos: GridPos;
    cell: CellData;
    approachPath: Direction[];
    bumpDir: Direction;
  }> = [];

  walkablePaths.set(posKey(start.x, start.y), []);
  const queue: PathNode[] = [{ pos: start, path: [] }];

  while (queue.length > 0) {
    const { pos, path } = queue.shift()!;

    for (const { dir, dx, dy } of DIRS) {
      const nx = pos.x + dx;
      const ny = pos.y + dy;
      if (!inBounds(nx, ny)) continue;
      const cell = floor.grid[ny][nx];
      const key = posKey(nx, ny);

      const isSolidObstacle =
        IMPASSABLE_TILES.has(cell.tile) ||
        cell.tile === 'wall_cracked' ||
        cell.tile === 'wall_sealed' ||
        cell.tile === 'door_yellow' ||
        cell.tile === 'door_blue' ||
        cell.tile === 'door_red' ||
        cell.tile === 'door_special' ||
        Boolean(cell.monsterId) ||
        Boolean(cell.npcId);

      if (isSolidObstacle) {
        if (!IMPASSABLE_TILES.has(cell.tile) && !seenTargets.has(key)) {
          seenTargets.add(key);
          adjacentTargets.push({
            pos: { x: nx, y: ny },
            cell,
            approachPath: path,
            bumpDir: dir,
          });
        }
        continue;
      }

      if (walkablePaths.has(key)) continue;
      const nextPath = [...path, dir];
      walkablePaths.set(key, nextPath);

      // Do not walk THROUGH stairs (stepping on stairs immediately changes floors)
      if (cell.tile !== 'stairs_up' && cell.tile !== 'stairs_down') {
        queue.push({ pos: { x: nx, y: ny }, path: nextPath });
      }
    }
  }

  return { walkablePaths, adjacentTargets };
}

function executePath(engine: GameEngine, dirs: Direction[]): boolean {
  for (const d of dirs) {
    const res = engine.move(d);
    if (!res.ok) return false;
    drainSimpleDialogues(engine);
  }
  return true;
}

function drainSimpleDialogues(engine: GameEngine, targetEnding?: EndingId): void {
  let guard = 0;
  while (engine.getActiveDialogue() && guard++ < 20) {
    const dlg = engine.getActiveDialogue()!;
    if (dlg.choices && dlg.choices.length > 0) {
      if (targetEnding) {
        const chosen = dlg.choices.find((c) => c.triggerEnding === targetEnding) ?? dlg.choices[0];
        engine.chooseDialogueOption(chosen.id);
      } else {
        engine.closeDialogue();
      }
    } else {
      engine.advanceDialogue();
    }
  }
}

/**
 * Navigates to a target visited floor using Teleporter (once owned) or stairs.
 */
function goToFloor(engine: GameEngine, targetFloor: number): boolean {
  if (engine.getState().floor === targetFloor) return true;
  if (engine.getState().player.hasTeleporter) {
    const res = engine.teleportTo(targetFloor);
    drainSimpleDialogues(engine);
    return res.ok;
  }
  // Step floor by floor via stairs before teleporter is acquired (only 1F <-> 2F)
  let safety = 0;
  while (engine.getState().floor !== targetFloor && safety++ < 25) {
    const wantTile: BaseTileType =
      targetFloor > engine.getState().floor ? 'stairs_up' : 'stairs_down';
    const { walkablePaths } = bfsCurrentFloor(engine);
    const floor = engine.getCurrentFloor();
    let stairPath: Direction[] | null = null;
    for (const [k, path] of walkablePaths.entries()) {
      const [x, y] = k.split(',').map(Number);
      if (floor.grid[y][x].tile === wantTile) {
        stairPath = path;
        break;
      }
    }
    if (!stairPath || !executePath(engine, stairPath)) return false;
  }
  return engine.getState().floor === targetFloor;
}

function findNpcFloorAndPos(engine: GameEngine, npcId: NpcId): { floor: number; pos: GridPos } | null {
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

function bfsFloorReadOnly(
  fData: FloorData,
  startPos: GridPos,
): {
  walkablePaths: Map<string, Direction[]>;
  adjacentTargets: Array<{
    pos: GridPos;
    cell: CellData;
    approachPath: Direction[];
    bumpDir: Direction;
  }>;
} {
  const walkablePaths = new Map<string, Direction[]>();
  const adjacentTargets: Array<{
    pos: GridPos;
    cell: CellData;
    approachPath: Direction[];
    bumpDir: Direction;
  }> = [];
  const seenTargets = new Set<string>();
  walkablePaths.set(posKey(startPos.x, startPos.y), []);
  const queue: PathNode[] = [{ pos: startPos, path: [] }];

  while (queue.length > 0) {
    const { pos, path } = queue.shift()!;
    for (const { dir, dx, dy } of DIRS) {
      const nx = pos.x + dx;
      const ny = pos.y + dy;
      if (!inBounds(nx, ny)) continue;
      const cell = fData.grid[ny][nx];
      const key = posKey(nx, ny);
      const isObstacle =
        IMPASSABLE_TILES.has(cell.tile) ||
        cell.tile === 'wall_cracked' ||
        cell.tile === 'wall_sealed' ||
        cell.tile === 'door_yellow' ||
        cell.tile === 'door_blue' ||
        cell.tile === 'door_red' ||
        cell.tile === 'door_special' ||
        Boolean(cell.monsterId) ||
        Boolean(cell.npcId);

      if (isObstacle) {
        if (!IMPASSABLE_TILES.has(cell.tile) && !seenTargets.has(key)) {
          seenTargets.add(key);
          adjacentTargets.push({
            pos: { x: nx, y: ny },
            cell,
            approachPath: path,
            bumpDir: dir,
          });
        }
        continue;
      }

      if (walkablePaths.has(key)) continue;
      const nextPath = [...path, dir];
      walkablePaths.set(key, nextPath);
      if (cell.tile !== 'stairs_up' && cell.tile !== 'stairs_down') {
        queue.push({ pos: { x: nx, y: ny }, path: nextPath });
      }
    }
  }
  return { walkablePaths, adjacentTargets };
}

function visitAndUseShop(
  engine: GameEngine,
  npcId: NpcId,
  shopId: string,
  decideOption: (engine: GameEngine, shopId: string) => string | null,
): number {
  const loc = findNpcFloorAndPos(engine, npcId);
  if (!loc) return 0;

  // Check if strategy actually wants to buy anything BEFORE teleporting
  if (!decideOption(engine, shopId)) return 0;

  // Check read-only if NPC is reachable on its floor before teleporting
  const state = engine.getState();
  const fData = state.floors[loc.floor];
  const landingPos =
    loc.floor === state.floor
      ? state.playerPos
      : loc.floor >= state.floor
        ? fData.downSpawn
        : fData.upSpawn;
  const previewBfs = bfsFloorReadOnly(fData, landingPos);
  const canReachNpc = previewBfs.adjacentTargets.some(
    (t) => t.pos.x === loc.pos.x && t.pos.y === loc.pos.y,
  );
  if (!canReachNpc) return 0;

  if (!goToFloor(engine, loc.floor)) return 0;

  const { adjacentTargets } = bfsCurrentFloor(engine);
  const target = adjacentTargets.find(
    (t) => t.pos.x === loc.pos.x && t.pos.y === loc.pos.y,
  );
  if (!target) return 0;

  if (!executePath(engine, target.approachPath)) return 0;
  engine.move(target.bumpDir);
  drainSimpleDialogues(engine);

  let buys = 0;
  const shop = engine.getActiveShop();
  if (shop) {
    let guard = 0;
    while (guard++ < 30) {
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

function runPlaythrough(
  strategy: BuildStrategy,
  targetEnding: EndingId,
  heroClass: HeroClassId = 'paladin',
): PlaythroughReport {
  const engine = new GameEngine(GAME_CONTENT, {
    heroClass,
    saveManager: new SaveManager(createMemoryStorage()),
    autoSaveOnFloorChange: true,
  });

  const ranksTriggered: HeroRank[] = [];
  let levelUpCount = 0;
  engine.subscribe((_state, events) => {
    for (const ev of events) {
      if (ev.type === 'rank_up') {
        ranksTriggered.push(ev.toRank);
      } else if (ev.type === 'level_up') {
        levelUpCount++;
      }
    }
  });

  const talkedOnce = new Set<string>();
  let usedMonsterBook = false;
  let usedTeleporter = false;
  let usedPickaxeCount = 0;
  let usedHolyWaterCount = 0;

  // Track purchases per strategy to control ATK/DEF ratio
  let altarBuys = 0;
  let elderBuys = 0;

  const trySpendResources = (): boolean => {
    const state = engine.getState();
    let spent = 0;

    // 1. EXP Shops (prefer 13F elder once visited; use 5F elder in Act 1 / early Act 2)
    const hasElder2 = state.visitedFloors.includes(13);
    const hasElder1 = state.visitedFloors.includes(5);

    if (hasElder2 && state.player.exp >= 95) {
      spent += visitAndUseShop(engine, 'npc_elder_2', 'shop_elder_2', (eng) => {
        const exp = eng.getState().player.exp;
        if (strategy === 'balanced') {
          if (exp >= 260) return 'elder2_all';
          if (exp >= 95) {
            return eng.getState().player.atk <= eng.getState().player.def
              ? 'elder2_atk'
              : 'elder2_def';
          }
          return null;
        }
        if (strategy === 'atk_leaning') {
          if (exp >= 95) {
            elderBuys++;
            return elderBuys % 4 === 0 ? 'elder2_def' : 'elder2_atk';
          }
          return null;
        }
        // casual_skip_optional_secrets: balanced-ish, prefers all-around or ATK/DEF
        if (exp >= 260) return 'elder2_all';
        if (exp >= 95) {
          return eng.getState().player.atk <= eng.getState().player.def + 15
            ? 'elder2_atk'
            : 'elder2_def';
        }
        return null;
      });
    } else if (hasElder1 && !hasElder2 && state.player.exp >= 40) {
      // Save EXP around 11F-12F once close to 13F, unless we still need stats to reach 13F
      const shouldSpendAt5F = state.maxFloorReached <= 10 || state.player.exp >= 120;
      if (shouldSpendAt5F) {
        spent += visitAndUseShop(engine, 'npc_elder_1', 'shop_elder_1', (eng) => {
          const exp = eng.getState().player.exp;
          if (strategy === 'balanced') {
            if (exp >= 120) return 'elder1_all';
            if (exp >= 40 && eng.getState().maxFloorReached <= 7) {
              return eng.getState().player.atk <= eng.getState().player.def
                ? 'elder1_atk'
                : 'elder1_def';
            }
            return null;
          }
          if (strategy === 'atk_leaning') {
            if (exp >= 40) {
              elderBuys++;
              return elderBuys % 4 === 0 ? 'elder1_def' : 'elder1_atk';
            }
            return null;
          }
          if (exp >= 120) return 'elder1_all';
          return null;
        });
      }
    }

    // 2. Gold Altars (3F early, then 11F once reached!)
    const hasAltar2 = engine.getState().visitedFloors.includes(11);
    const hasAltar1 = engine.getState().visitedFloors.includes(3);

    if (hasAltar2) {
      const nextCost = engine.getShopOptionCost('shop_altar_2', 'altar2_atk');
      if (engine.getState().player.gold >= nextCost) {
        spent += visitAndUseShop(engine, 'npc_altar_2', 'shop_altar_2', (eng, shopId) => {
          const cost = eng.getShopOptionCost(shopId, 'altar2_atk');
          if (eng.getState().player.gold < cost) return null;
          const p = eng.getState().player;
          if (p.hp < 1200) return 'altar2_hp';
          altarBuys++;
          if (strategy === 'atk_leaning') {
            return altarBuys % 3 === 0 ? 'altar2_def' : 'altar2_atk';
          }
          if (strategy === 'balanced') {
            return p.atk <= p.def ? 'altar2_atk' : 'altar2_def';
          }
          return p.atk <= p.def + 10 ? 'altar2_atk' : 'altar2_def';
        });
      }
    } else if (hasAltar1) {
      const nextCost = engine.getShopOptionCost('shop_altar_1', 'altar1_atk');
      // Buy up to 6 times at 3F altar (costs 20,40,60,80,100,120) so we enter Act 2 cleanly and save gold for 11F
      const maxAltar1Cost = engine.getState().maxFloorReached <= 7 ? 120 : 100;
      if (nextCost <= maxAltar1Cost && engine.getState().player.gold >= nextCost) {
        spent += visitAndUseShop(engine, 'npc_altar_1', 'shop_altar_1', (eng, shopId) => {
          const cost = eng.getShopOptionCost(shopId, 'altar1_atk');
          if (cost > maxAltar1Cost || eng.getState().player.gold < cost) return null;
          const p = eng.getState().player;
          if (p.hp < 350) return 'altar1_hp';
          altarBuys++;
          if (strategy === 'atk_leaning') {
            return altarBuys % 3 === 0 ? 'altar1_def' : 'altar1_atk';
          }
          return p.atk <= p.def ? 'altar1_atk' : 'altar1_def';
        });
      }
    }

    return spent > 0;
  };

  let iter = 0;
  const MAX_ITERS = 650;

  while (!engine.getState().ending && iter++ < MAX_ITERS) {
    // Handle any open dialogue (including 21F ending choice!)
    if (engine.getActiveDialogue()) {
      drainSimpleDialogues(engine, targetEnding);
      if (engine.getState().ending) break;
    }

    // Verify Monster Book API works once obtained
    if (engine.getState().player.hasMonsterBook && !usedMonsterBook) {
      const entries = engine.getCurrentFloorMonsters();
      expect(Array.isArray(entries)).toBe(true);
      usedMonsterBook = true;
    }

    // Spend available Gold / EXP whenever helpful
    if (trySpendResources()) {
      continue;
    }

    // Scan all visited floors (highest priority: current floor first, then all visited floors)
    const state = engine.getState();
    const floorsToCheck = state.player.hasTeleporter
      ? [...state.visitedFloors].sort((a, b) => {
          if (a === state.floor) return -1;
          if (b === state.floor) return 1;
          return b - a;
        })
      : [state.floor];

    // Collect best legal candidate action across reachable visited floors
    type ActionCandidate = {
      priority: number;
      floor: number;
      execute: () => boolean;
    };
    const candidates: ActionCandidate[] = [];

    const savedFloor = state.floor;

    for (const floorNum of floorsToCheck) {
      // Inspect floor without mutating state by running BFS from appropriate position
      // If inspecting another floor, we can temporarily simulate from the teleporter landing spot
      const fData = state.floors[floorNum];
      const startPos =
        floorNum === state.floor
          ? state.playerPos
          : floorNum >= state.floor
            ? fData.downSpawn
            : fData.upSpawn;

      // Run lightweight read-only BFS on fData from startPos
      const walkablePaths = new Map<string, Direction[]>();
      const adjacentTargets: Array<{
        pos: GridPos;
        cell: CellData;
        approachPath: Direction[];
        bumpDir: Direction;
      }> = [];
      const seenTargets = new Set<string>();
      walkablePaths.set(posKey(startPos.x, startPos.y), []);
      const queue: PathNode[] = [{ pos: startPos, path: [] }];

      while (queue.length > 0) {
        const { pos, path } = queue.shift()!;
        for (const { dir, dx, dy } of DIRS) {
          const nx = pos.x + dx;
          const ny = pos.y + dy;
          if (!inBounds(nx, ny)) continue;
          const cell = fData.grid[ny][nx];
          const key = posKey(nx, ny);
          const isObstacle =
            IMPASSABLE_TILES.has(cell.tile) ||
            cell.tile === 'wall_cracked' ||
            cell.tile === 'wall_sealed' ||
            cell.tile === 'door_yellow' ||
            cell.tile === 'door_blue' ||
            cell.tile === 'door_red' ||
            cell.tile === 'door_special' ||
            Boolean(cell.monsterId) ||
            Boolean(cell.npcId);

          if (isObstacle) {
            if (!IMPASSABLE_TILES.has(cell.tile) && !seenTargets.has(key)) {
              seenTargets.add(key);
              adjacentTargets.push({
                pos: { x: nx, y: ny },
                cell,
                approachPath: path,
                bumpDir: dir,
              });
            }
            continue;
          }

          if (walkablePaths.has(key)) continue;
          const nextPath = [...path, dir];
          walkablePaths.set(key, nextPath);
          if (cell.tile !== 'stairs_up' && cell.tile !== 'stairs_down') {
            queue.push({ pos: { x: nx, y: ny }, path: nextPath });
          }
        }
      }

      // 1. Free items on walkable tiles
      for (const [k, path] of walkablePaths.entries()) {
        const [x, y] = k.split(',').map(Number);
        const cell = fData.grid[y][x];
        if (cell.itemId) {
          // Prioritize equipment & special relics & gems highest
          const def = ITEMS[cell.itemId];
          let prio = 1000;
          if (
            def.category === 'sword' ||
            def.category === 'shield' ||
            def.category === 'special' ||
            def.category === 'consumable'
          ) {
            prio = 1200;
          } else if (def.category === 'gem') {
            prio = 1150;
          } else if (def.category === 'key') {
            prio = 1100;
          }
          if (floorNum === state.floor) prio += 20;
          candidates.push({
            priority: prio,
            floor: floorNum,
            execute: () => {
              if (engine.getState().floor !== floorNum) {
                if (!goToFloor(engine, floorNum)) return false;
                usedTeleporter = true;
              }
              const fresh = bfsCurrentFloor(engine).walkablePaths.get(k);
              return fresh ? executePath(engine, fresh) : false;
            },
          });
        }

        // Stairs up to an unvisited floor!
        if (cell.tile === 'stairs_up' && !state.visitedFloors.includes(floorNum + 1)) {
          candidates.push({
            priority: 650,
            floor: floorNum,
            execute: () => {
              if (engine.getState().floor !== floorNum) {
                if (!goToFloor(engine, floorNum)) return false;
                usedTeleporter = true;
              }
              const fresh = bfsCurrentFloor(engine).walkablePaths.get(k);
              return fresh ? executePath(engine, fresh) : false;
            },
          });
        }
      }

      // 2. Adjacent interactive targets
      for (const target of adjacentTargets) {
        const { pos, cell } = target;
        const tKey = `${floorNum}:${pos.x},${pos.y}`;

        // Story / Clue NPCs (talk once)
        if (cell.npcId) {
          const isShopNpc =
            cell.npcId === 'npc_altar_1' ||
            cell.npcId === 'npc_altar_2' ||
            cell.npcId === 'npc_elder_1' ||
            cell.npcId === 'npc_elder_2' ||
            cell.npcId === 'npc_merchant';
          const is21fPrincessReady =
            floorNum === 21 &&
            cell.npcId === 'npc_princess' &&
            Boolean(state.storyFlags['boss_21f_defeated']);
          const is18fPrincessReady =
            floorNum === 18 &&
            cell.npcId === 'npc_princess' &&
            Boolean(state.storyFlags['boss_18f_defeated']) &&
            !state.storyFlags['twist_18f_revealed'];

          if ((!isShopNpc && !talkedOnce.has(tKey)) || is21fPrincessReady || is18fPrincessReady) {
            candidates.push({
              priority: is21fPrincessReady || is18fPrincessReady ? 1300 : 1050,
              floor: floorNum,
              execute: () => {
                if (engine.getState().floor !== floorNum) {
                  if (!goToFloor(engine, floorNum)) return false;
                  usedTeleporter = true;
                }
                const fresh = bfsCurrentFloor(engine).adjacentTargets.find(
                  (t) => t.pos.x === pos.x && t.pos.y === pos.y,
                );
                if (!fresh || !executePath(engine, fresh.approachPath)) return false;
                engine.move(fresh.bumpDir);
                drainSimpleDialogues(engine, targetEnding);
                talkedOnce.add(tKey);
                return true;
              },
            });
          }
        }

        // Fair Cracked Secret Walls
        if (cell.tile === 'wall_cracked') {
          const skipOptional =
            strategy === 'casual_skip_optional_secrets' && cell.secretId !== 'secret_12f';
          if (!skipOptional) {
            candidates.push({
              priority: 980,
              floor: floorNum,
              execute: () => {
                if (engine.getState().floor !== floorNum) {
                  if (!goToFloor(engine, floorNum)) return false;
                  usedTeleporter = true;
                }
                const fresh = bfsCurrentFloor(engine).adjacentTargets.find(
                  (t) => t.pos.x === pos.x && t.pos.y === pos.y,
                );
                if (!fresh || !executePath(engine, fresh.approachPath)) return false;
                return engine.move(fresh.bumpDir).ok;
              },
            });
          }
        }

        // Sealed Walls (when holding Pickaxe!)
        if (cell.tile === 'wall_sealed' && state.player.pickaxes > 0) {
          candidates.push({
            priority: 1180,
            floor: floorNum,
            execute: () => {
              if (engine.getState().floor !== floorNum) {
                if (!goToFloor(engine, floorNum)) return false;
                usedTeleporter = true;
              }
              const fresh = bfsCurrentFloor(engine).adjacentTargets.find(
                (t) => t.pos.x === pos.x && t.pos.y === pos.y,
              );
              if (!fresh || !executePath(engine, fresh.approachPath)) return false;
              const res = engine.usePickaxe(fresh.bumpDir);
              if (res.ok) usedPickaxeCount++;
              return res.ok;
            },
          });
        }

        // Doors (Yellow / Blue / Red)
        if (
          (cell.tile === 'door_yellow' && state.player.keys.yellow > 0) ||
          (cell.tile === 'door_blue' && state.player.keys.blue > 0) ||
          (cell.tile === 'door_red' && state.player.keys.red > 0)
        ) {
          // Prefer yellow/blue/red doors once cheaper free gains are collected
          const doorPrio =
            cell.tile === 'door_red' ? 760 : cell.tile === 'door_blue' ? 740 : 720;
          candidates.push({
            priority: doorPrio + (floorNum === savedFloor ? 10 : 0),
            floor: floorNum,
            execute: () => {
              if (engine.getState().floor !== floorNum) {
                if (!goToFloor(engine, floorNum)) return false;
                usedTeleporter = true;
              }
              const fresh = bfsCurrentFloor(engine).adjacentTargets.find(
                (t) => t.pos.x === pos.x && t.pos.y === pos.y,
              );
              if (!fresh || !executePath(engine, fresh.approachPath)) return false;
              return engine.move(fresh.bumpDir).ok;
            },
          });
        }

        // Winnable Monsters
        if (cell.monsterId) {
          const monster = MONSTERS[cell.monsterId];
          const preview = calculateCombatPreview(state.player, monster);
          const isBoss = monster.tags.includes('boss');

          // Don't fight 14F Blood Lord before getting Silver Cross!
          if (cell.monsterId === 'boss_blood_lord' && !state.player.hasSilverCross) {
            continue;
          }
          // On 21F Final Boss, wait until we've visited 20F & collected Ember gear / Holy Water if possible
          if (
            cell.monsterId === 'boss_primordial_shadow' &&
            (!state.player.sword || state.player.sword !== 'sword_ember')
          ) {
            continue;
          }

          if (preview.canWin) {
            // Higher priority for 0-damage & low-damage fights; lower for bosses until floor cleared
            let prio: number;
            if (preview.damage === 0) {
              prio = 960;
            } else if (isBoss) {
              prio = 450 - Math.min(200, preview.damage / 20);
            } else {
              // Prefer lower damage fights (classic Mota snowballing)
              const hpRatio = preview.damage / Math.max(1, state.player.hp);
              prio = 880 - Math.min(400, hpRatio * 500 + preview.damage * 0.15);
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
                const fresh = bfsCurrentFloor(engine).adjacentTargets.find(
                  (t) => t.pos.x === pos.x && t.pos.y === pos.y,
                );
                if (!fresh || !executePath(engine, fresh.approachPath)) return false;
                const res = engine.move(fresh.bumpDir);
                drainSimpleDialogues(engine, targetEnding);
                return res.ok;
              },
            });
          }
        }
      }
    }

    // Drink Holy Water before 21F boss (or if HP is getting low and we're in Act 3 / stuck)
    const shouldDrinkHolyWater =
      state.player.holyWaters > 0 &&
      (state.floor === 21 ||
        state.player.hp < 1500 ||
        candidates.length === 0);
    if (shouldDrinkHolyWater) {
      const res = engine.useHolyWater();
      if (res.ok) {
        usedHolyWaterCount++;
        continue;
      }
    }

    if (candidates.length === 0) {
      // Fallback: if stuck on an unvisited higher floor or need gold/exp purchase or merchant key
      const p = engine.getState().player;
      let recovered = false;
      if (engine.getState().visitedFloors.includes(11)) {
        const c = engine.getShopOptionCost('shop_altar_2', 'altar2_hp');
        if (p.gold >= c) {
          recovered = visitAndUseShop(engine, 'npc_altar_2', 'shop_altar_2', () => 'altar2_hp') > 0;
        }
      }
      if (
        !recovered &&
        engine.getState().visitedFloors.includes(4) &&
        p.gold >= engine.getShopOptionCost('shop_merchant', 'merch_potion')
      ) {
        recovered = visitAndUseShop(engine, 'npc_merchant', 'shop_merchant', () => 'merch_potion') > 0;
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

  const finalState = engine.getState();
  const finalRankDef = engine.getHeroRankDef();
  return {
    heroClass,
    endingHeroClass: finalState.ending?.heroClass,
    strategy,
    endingId: finalState.ending?.endingId ?? targetEnding,
    grade: finalState.ending?.grade ?? 'NONE',
    finalFloor: finalState.floor,
    finalRank: finalRankDef.rank,
    finalRankTitle: finalRankDef.title,
    finalLevel: engine.getHeroLevel(),
    ranksTriggered,
    levelUpCount,
    remainingHp: finalState.player.hp,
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
    gotSilverCross: finalState.player.hasSilverCross,
    defeated7fBoss: Boolean(finalState.storyFlags['boss_7f_defeated']),
    defeated14fBoss: Boolean(finalState.storyFlags['boss_14f_defeated']),
    defeated18fBoss: Boolean(finalState.storyFlags['boss_18f_defeated']),
    triggered18fTwist: Boolean(finalState.storyFlags['twist_18f_revealed']),
    defeatedFinalBoss: Boolean(finalState.storyFlags['boss_21f_defeated']),
  };
}

describe('Full 1F -> 21F 3-Class, Dual-Strategy & Dual-Ending Walkthrough', () => {
  const formatSummary = (r: PlaythroughReport): string =>
    `[${r.heroClass}/${r.strategy}] ending=${r.endingId} grade=${r.grade} rank=${r.finalRank}(${r.finalRankTitle}) lv=${r.finalLevel} rankUps=[${r.ranksTriggered.join(',')}] hp=${r.remainingHp} atk=${r.atk} def=${r.def} secrets=${r.secretsFound}/${r.totalSecrets} steps=${r.steps} pickaxesUsed=${r.usedPickaxeCount} holyWatersUsed=${r.usedHolyWaterCount} keysLeft=(Y:${r.keysLeft.yellow},B:${r.keysLeft.blue},R:${r.keysLeft.red})`;

  it(
    '[Paladin] clears 1F -> 21F with ATK-leaning build, defeats all 4 Bosses, ascends to Rank 5, triggers 18F twist, and reaches "dawn" ending with healthy margin',
    () => {
      const report = runPlaythrough('atk_leaning', 'dawn', 'paladin');
      console.log(formatSummary(report));
      expect(report.heroClass).toBe('paladin');
      expect(report.endingHeroClass).toBe('paladin');
      expect(report.finalRank).toBe(5);
      expect(report.finalRankTitle).toBe('微光终焉统帅');
      expect(report.finalLevel).toBeGreaterThanOrEqual(30);
      expect(report.ranksTriggered).toContain(5);
      expect(report.ranksTriggered.length).toBeGreaterThanOrEqual(4);
      expect(report.levelUpCount).toBeGreaterThanOrEqual(20);
      expect(report.defeated7fBoss).toBe(true);
      expect(report.defeated14fBoss).toBe(true);
      expect(report.defeated18fBoss).toBe(true);
      expect(report.triggered18fTwist).toBe(true);
      expect(report.defeatedFinalBoss).toBe(true);
      expect(report.finalFloor).toBe(21);
      expect(report.endingId).toBe('dawn');
      expect(['S', 'A', 'B']).toContain(report.grade);
      expect(report.remainingHp).toBeGreaterThanOrEqual(1000);
      expect(report.usedMonsterBook).toBe(true);
      expect(report.usedTeleporter).toBe(true);
      expect(report.gotSilverCross).toBe(true);
      expect(report.usedPickaxeCount).toBeGreaterThanOrEqual(2);
      expect(report.usedHolyWaterCount).toBeGreaterThanOrEqual(1);
      expect(report.secretsFound).toBe(TOTAL_SECRETS);
    },
    25000,
  );

  it(
    '[Paladin] clears 1F -> 21F with Balanced build, defeats all 4 Bosses, ascends to Rank 5, triggers 18F twist, and reaches "seal" ending with healthy margin',
    () => {
      const report = runPlaythrough('balanced', 'seal', 'paladin');
      console.log(formatSummary(report));
      expect(report.heroClass).toBe('paladin');
      expect(report.endingHeroClass).toBe('paladin');
      expect(report.finalRank).toBe(5);
      expect(report.finalRankTitle).toBe('微光终焉统帅');
      expect(report.finalLevel).toBeGreaterThanOrEqual(30);
      expect(report.ranksTriggered).toContain(5);
      expect(report.ranksTriggered.length).toBeGreaterThanOrEqual(4);
      expect(report.levelUpCount).toBeGreaterThanOrEqual(20);
      expect(report.defeated7fBoss).toBe(true);
      expect(report.defeated14fBoss).toBe(true);
      expect(report.defeated18fBoss).toBe(true);
      expect(report.triggered18fTwist).toBe(true);
      expect(report.defeatedFinalBoss).toBe(true);
      expect(report.finalFloor).toBe(21);
      expect(report.endingId).toBe('seal');
      expect(['S', 'A', 'B']).toContain(report.grade);
      expect(report.remainingHp).toBeGreaterThanOrEqual(1000);
      expect(report.usedMonsterBook).toBe(true);
      expect(report.usedTeleporter).toBe(true);
      expect(report.gotSilverCross).toBe(true);
      expect(report.usedPickaxeCount).toBeGreaterThanOrEqual(2);
      expect(report.usedHolyWaterCount).toBeGreaterThanOrEqual(1);
      expect(report.secretsFound).toBe(TOTAL_SECRETS);
    },
    25000,
  );

  it(
    '[Paladin] clears 1F -> 21F even with a casual build skipping optional cracked secrets and still ascends to Rank 5 (Modern Friendly margin)',
    () => {
      const report = runPlaythrough('casual_skip_optional_secrets', 'dawn', 'paladin');
      console.log(formatSummary(report));
      expect(report.heroClass).toBe('paladin');
      expect(report.endingHeroClass).toBe('paladin');
      expect(report.finalRank).toBe(5);
      expect(report.finalRankTitle).toBe('微光终焉统帅');
      expect(report.ranksTriggered).toContain(5);
      expect(report.ranksTriggered.length).toBeGreaterThanOrEqual(4);
      expect(report.defeated7fBoss).toBe(true);
      expect(report.defeated14fBoss).toBe(true);
      expect(report.defeated18fBoss).toBe(true);
      expect(report.triggered18fTwist).toBe(true);
      expect(report.defeatedFinalBoss).toBe(true);
      expect(report.finalFloor).toBe(21);
      expect(report.endingId).toBe('dawn');
      expect(report.remainingHp).toBeGreaterThanOrEqual(500);
      expect(report.secretsFound).toBe(1); // Only 12F Pickaxe secret wall opened
    },
    25000,
  );

  it(
    '[Berserker] clears 1F -> 21F via legal moves, defeats all 4 Bosses, ascends to Rank 5, triggers 18F twist, and reaches "dawn" ending with healthy margin',
    () => {
      const report = runPlaythrough('atk_leaning', 'dawn', 'berserker');
      console.log(formatSummary(report));
      expect(report.heroClass).toBe('berserker');
      expect(report.endingHeroClass).toBe('berserker');
      expect(report.finalRank).toBe(5);
      expect(report.finalRankTitle).toBe('微光终焉统帅');
      expect(report.finalLevel).toBeGreaterThanOrEqual(30);
      expect(report.ranksTriggered).toContain(5);
      expect(report.ranksTriggered.length).toBeGreaterThanOrEqual(4);
      expect(report.levelUpCount).toBeGreaterThanOrEqual(20);
      expect(report.defeated7fBoss).toBe(true);
      expect(report.defeated14fBoss).toBe(true);
      expect(report.defeated18fBoss).toBe(true);
      expect(report.triggered18fTwist).toBe(true);
      expect(report.defeatedFinalBoss).toBe(true);
      expect(report.finalFloor).toBe(21);
      expect(report.endingId).toBe('dawn');
      expect(['S', 'A', 'B']).toContain(report.grade);
      expect(report.remainingHp).toBeGreaterThanOrEqual(1000);
      expect(report.usedMonsterBook).toBe(true);
      expect(report.usedTeleporter).toBe(true);
      expect(report.gotSilverCross).toBe(true);
      expect(report.usedPickaxeCount).toBeGreaterThanOrEqual(2);
      expect(report.usedHolyWaterCount).toBeGreaterThanOrEqual(1);
      expect(report.secretsFound).toBe(TOTAL_SECRETS);
      // Berserker identity check: high ATK leaning finish
      expect(report.atk).toBeGreaterThan(report.def);
    },
    25000,
  );

  it(
    '[Arcanist] clears 1F -> 21F via legal moves, defeats all 4 Bosses, ascends to Rank 5, triggers 18F twist, and reaches "seal" ending with healthy margin',
    () => {
      const report = runPlaythrough('balanced', 'seal', 'arcanist');
      console.log(formatSummary(report));
      expect(report.heroClass).toBe('arcanist');
      expect(report.endingHeroClass).toBe('arcanist');
      expect(report.finalRank).toBe(5);
      expect(report.finalRankTitle).toBe('微光终焉统帅');
      expect(report.finalLevel).toBeGreaterThanOrEqual(30);
      expect(report.ranksTriggered).toContain(5);
      expect(report.ranksTriggered.length).toBeGreaterThanOrEqual(4);
      expect(report.levelUpCount).toBeGreaterThanOrEqual(20);
      expect(report.defeated7fBoss).toBe(true);
      expect(report.defeated14fBoss).toBe(true);
      expect(report.defeated18fBoss).toBe(true);
      expect(report.triggered18fTwist).toBe(true);
      expect(report.defeatedFinalBoss).toBe(true);
      expect(report.finalFloor).toBe(21);
      expect(report.endingId).toBe('seal');
      expect(['S', 'A', 'B']).toContain(report.grade);
      expect(report.remainingHp).toBeGreaterThanOrEqual(1000);
      expect(report.usedMonsterBook).toBe(true);
      expect(report.usedTeleporter).toBe(true);
      expect(report.gotSilverCross).toBe(true);
      expect(report.usedPickaxeCount).toBeGreaterThanOrEqual(2);
      expect(report.usedHolyWaterCount).toBeGreaterThanOrEqual(1);
      expect(report.secretsFound).toBe(TOTAL_SECRETS);
    },
    25000,
  );
});
