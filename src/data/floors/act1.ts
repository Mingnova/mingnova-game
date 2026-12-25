/**
 * 《微光魔塔》(Tower of Ember) — Act 1 Floors (1F – 7F: 地牢石窟)
 */

import { GRID_SIZE, type CellData, type FloorData } from '../../core/types';

export type CellSpec = Partial<CellData> & { tile?: CellData['tile'] };

const BASE_LEGEND: Record<string, CellSpec> = {
  '#': { tile: 'wall' },
  T: { tile: 'torch_wall' },
  '.': { tile: 'floor' },
  '~': { tile: 'lava' },
  _: { tile: 'void' },
  '<': { tile: 'stairs_down' },
  '>': { tile: 'stairs_up' },
  Y: { tile: 'door_yellow' },
  B: { tile: 'door_blue' },
  R: { tile: 'door_red' },
  X: { tile: 'wall_sealed' },
  y: { tile: 'floor', itemId: 'key_yellow' },
  b: { tile: 'floor', itemId: 'key_blue' },
  r: { tile: 'floor', itemId: 'key_red' },
  '1': { tile: 'floor', itemId: 'potion_red' },
  '2': { tile: 'floor', itemId: 'potion_blue' },
  '3': { tile: 'floor', itemId: 'potion_big' },
  H: { tile: 'floor', itemId: 'holy_water' },
  g: { tile: 'floor', itemId: 'gem_red' },
  d: { tile: 'floor', itemId: 'gem_blue' },
};

/**
 * Compiles an 11x11 ASCII blueprint + per-floor legend into a strict CellData[][].
 */
export function buildFloorGrid(
  floor: number,
  rows: readonly string[],
  legend: Record<string, CellSpec> = {},
): CellData[][] {
  if (rows.length !== GRID_SIZE) {
    throw new Error(`Floor ${floor}: expected ${GRID_SIZE} rows, got ${rows.length}`);
  }
  return rows.map((row, y) => {
    if (row.length !== GRID_SIZE) {
      throw new Error(
        `Floor ${floor} row ${y}: expected ${GRID_SIZE} cols, got ${row.length} ("${row}")`,
      );
    }
    return Array.from(row).map((ch, x) => {
      const spec = legend[ch] ?? BASE_LEGEND[ch];
      if (!spec) {
        throw new Error(`Floor ${floor} (${x},${y}): unknown tile symbol "${ch}"`);
      }
      return {
        tile: spec.tile ?? 'floor',
        ...(spec.monsterId ? { monsterId: spec.monsterId } : {}),
        ...(spec.itemId ? { itemId: spec.itemId } : {}),
        ...(spec.npcId ? { npcId: spec.npcId } : {}),
        ...(spec.eventId ? { eventId: spec.eventId } : {}),
        ...(spec.gateFlag ? { gateFlag: spec.gateFlag } : {}),
        ...(spec.gateClearFloor ? { gateClearFloor: spec.gateClearFloor } : {}),
        ...(spec.gateHint ? { gateHint: spec.gateHint } : {}),
        ...(spec.secretId ? { secretId: spec.secretId } : {}),
      };
    });
  });
}

export const ACT1_FLOORS: FloorData[] = [
  // =========================================================================
  // 1F — 微光入口 (Fairy + Monster Book + Starter Slimes & Gems)
  // =========================================================================
  {
    floor: 1,
    title: '微光入口',
    subtitle: '第一幕 · 地牢石窟',
    theme: 'act1',
    downSpawn: { x: 5, y: 9 },
    upSpawn: { x: 5, y: 2 },
    grid: buildFloorGrid(
      1,
      [
        '#T###T###T#',
        '#1g.#>#.d1#',
        '#..a#.#n..#',
        '##Y##Y##Y##',
        '#y..#n#..y#',
        '#..a...a..#',
        '#T#.....#T#',
        '#y#..F..#1#',
        '#.#.....#.#',
        '#.........#',
        '#T#######T#',
      ],
      {
        a: { monsterId: 'slime_green' },
        n: { monsterId: 'slime_red' },
        F: { npcId: 'npc_fairy' },
      },
    ),
  },

  // =========================================================================
  // 2F — 石窟前厅 (Teleporter + Iron Sword + Bats & First Skeleton)
  // =========================================================================
  {
    floor: 2,
    title: '石窟前厅',
    subtitle: '第一幕 · 地牢石窟',
    theme: 'act1',
    downSpawn: { x: 5, y: 2 },
    upSpawn: { x: 8, y: 9 },
    grid: buildFloorGrid(
      2,
      [
        '#T###T###T#',
        '#Py.#<#TW1#',
        '#.a.#.#.n##',
        '##.##.##Y##',
        '#.........#',
        '#T#Y#.#Y#T#',
        '#g1s#s#.d.#',
        '#y..#.##k##',
        '#...#2#...#',
        '#...#y#..>#',
        '#T#######T#',
      ],
      {
        P: { itemId: 'teleporter' },
        W: { itemId: 'sword_iron' },
        a: { monsterId: 'slime_green' },
        n: { monsterId: 'slime_red' },
        s: { monsterId: 'bat_small' },
        k: { monsterId: 'skeleton' },
      },
    ),
  },

  // =========================================================================
  // 3F — 微光祭坛 (3F Gold Altar + Iron Shield + First Magic Enemy)
  // =========================================================================
  {
    floor: 3,
    title: '微光祭坛',
    subtitle: '第一幕 · 地牢石窟',
    theme: 'act1',
    downSpawn: { x: 8, y: 9 },
    upSpawn: { x: 2, y: 1 },
    grid: buildFloorGrid(
      3,
      [
        '#T###T###T#',
        '#>..f#Tg2y#',
        '####.###m##',
        '#1y..###Y##',
        '#.........#',
        '#.#T.A.T#.#',
        '#Y##.s.##.#',
        '#k#.m..##y#',
        '#S#.d..##T#',
        '#d#.1..s.<#',
        '#T#######T#',
      ],
      {
        A: { npcId: 'npc_altar_1' },
        S: { itemId: 'shield_iron' },
        s: { monsterId: 'bat_small' },
        k: { monsterId: 'skeleton' },
        m: { monsterId: 'mage_apprentice' },
        f: { monsterId: 'bat_big' },
      },
    ),
  },

  // =========================================================================
  // 4F — 分岔密室 (Key Routing + Merchant + Blue Vault + Black Slime)
  // =========================================================================
  {
    floor: 4,
    title: '分岔密室',
    subtitle: '第一幕 · 地牢石窟',
    theme: 'act1',
    downSpawn: { x: 2, y: 1 },
    upSpawn: { x: 8, y: 1 },
    grid: buildFloorGrid(
      4,
      [
        '#T###T###T#',
        '#<..#g#..>#',
        '###.#g#.#z#',
        '#b1k#d#m.y#',
        '#y..#2#..##',
        '#T#Y#B#Y#T#',
        '#f..#.#..z#',
        '#...#.#.1.#',
        '#2#.....#b#',
        '#y#.M...#.#',
        '#T#######T#',
      ],
      {
        M: { npcId: 'npc_merchant' },
        k: { monsterId: 'skeleton' },
        f: { monsterId: 'bat_big' },
        m: { monsterId: 'mage_apprentice' },
        z: { monsterId: 'slime_black' },
      },
    ),
  },

  // =========================================================================
  // 5F — 试炼长老 (EXP Elder + First Fair Cracked Secret Wall on East)
  // =========================================================================
  {
    floor: 5,
    title: '试炼长老',
    subtitle: '第一幕 · 地牢石窟',
    theme: 'act1',
    downSpawn: { x: 8, y: 1 },
    upSpawn: { x: 2, y: 9 },
    grid: buildFloorGrid(
      5,
      [
        '#T###T###T#',
        '#g2#...#.<#',
        '#..#.E.#k##',
        '##B##.##.##',
        '#y..z.m..##',
        '#T#.....C.#',
        '#1#.#.#.#g#',
        '#.Y.#o#o#2#',
        '#..k#.#Y#y#',
        '#>..#d#b###',
        '#T#######T#',
      ],
      {
        E: { npcId: 'npc_elder_1' },
        z: { monsterId: 'slime_black' },
        k: { monsterId: 'skeleton_soldier' },
        m: { monsterId: 'mage_apprentice' },
        o: { monsterId: 'orc_guard' },
        C: { tile: 'wall_cracked', secretId: 'secret_5f' },
      },
    ),
  },

  // =========================================================================
  // 6F — 石窟壁垒 (Pre-Boss Gauntlet + West Fair Cracked Secret Wall)
  // =========================================================================
  {
    floor: 6,
    title: '石窟壁垒',
    subtitle: '第一幕 · 地牢石窟',
    theme: 'act1',
    downSpawn: { x: 2, y: 9 },
    upSpawn: { x: 5, y: 2 },
    grid: buildFloorGrid(
      6,
      [
        '#T###T###T#',
        '#2g##>##d2#',
        '#b..#.##.y#',
        '###B#o##Y##',
        '#d#..m...g#',
        '#2C.z.k..1#',
        '#b#..o..###',
        '###Y###.###',
        '#..k#.#m..#',
        '#<..#.#.zy#',
        '#T#######T#',
      ],
      {
        z: { monsterId: 'slime_black' },
        k: { monsterId: 'skeleton_soldier' },
        m: { monsterId: 'mage_apprentice' },
        o: { monsterId: 'orc_guard' },
        C: { tile: 'wall_cracked', secretId: 'secret_6f' },
      },
    ),
  },

  // =========================================================================
  // 7F — 白骨王座 (Act 1 Boss: Skeleton Captain + Silver Sword Vault)
  // =========================================================================
  {
    floor: 7,
    title: '白骨王座',
    subtitle: '第一幕终章 · 地牢石窟',
    theme: 'act1',
    downSpawn: { x: 5, y: 8 },
    upSpawn: { x: 5, y: 2 },
    grid: buildFloorGrid(
      7,
      [
        '#T###T###T#',
        '#W3.#>#.b2#',
        '###.....###',
        '#T###S###T#',
        '#g2#...#2d#',
        '#.#..K..#.#',
        '#Y#.o.o.#Y#',
        '#y#..k..#y#',
        '#.#.....#.#',
        '#....<....#',
        '#T#######T#',
      ],
      {
        W: { itemId: 'sword_silver' },
        k: { monsterId: 'skeleton_soldier' },
        o: { monsterId: 'orc_guard' },
        K: { monsterId: 'boss_skeleton_captain' },
        S: {
          tile: 'door_special',
          gateFlag: 'boss_7f_defeated',
          gateHint: '击败本层的【骷髅队长】后，通往二幕与银剑宝库的封印门才会开启！',
        },
      },
    ),
  },
];
