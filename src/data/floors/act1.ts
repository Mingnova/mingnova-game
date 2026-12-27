/**
 * 《微光魔塔》(Tower of Ember) v4 — Act 1 Floors (1F – 10F: 第一幕 · 青苔石窟)
 * All 10 floors are hand-crafted 17×17 multi-room dungeons with strict anti-bypass geometry
 * and tight Classic Precision resource economy.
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
 * Compiles a 17×17 ASCII blueprint + per-floor legend into a strict CellData[][].
 * Preserves all v4 CellData properties (plateId, terrainDamage, gateFlag, secretId, etc.).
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
        ...(spec.plateId ? { plateId: spec.plateId } : {}),
        ...(spec.terrainDamage !== undefined
          ? { terrainDamage: spec.terrainDamage }
          : {}),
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
    subtitle: '第一幕 · 青苔石窟',
    theme: 'act1',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      1,
      [
        '#T###T#####T###T#',
        '#1g..#..>..#..d1#',
        '#....#.....#....#',
        '#..a.#..n..#.a..#',
        '###Y####Y####.###',
        '#y...#.....#...y#',
        '#....#.....#....#',
        '#..#....a....#..#',
        '#T.#...###...#.T#',
        '#..#.........#..#',
        '#..a....n....a..#',
        '#.......F.......#',
        '###..#.....#..###',
        '#....#.....#....#',
        '#...............#',
        '#..#.........#..#',
        '#T###T#####T###T#',
      ],
      {
        a: { monsterId: 'slime_green' },
        n: { monsterId: 'slime_red' },
        F: { npcId: 'npc_fairy' },
      },
    ),
  },

  // =========================================================================
  // 2F — 石窟前厅 (Teleporter + Iron Sword + First Bats & Skeleton)
  // =========================================================================
  {
    floor: 2,
    title: '石窟前厅',
    subtitle: '第一幕 · 青苔石窟',
    theme: 'act1',
    downSpawn: { x: 8, y: 2 },
    upSpawn: { x: 14, y: 15 },
    grid: buildFloorGrid(
      2,
      [
        '#T###T#####T###T#',
        '#Py..#..<..#..W.#',
        '#....#.....#....#',
        '#..a.#.....#..n.#',
        '###.##.....##Y###',
        '#...............#',
        '#..#T#.....#T#..#',
        '#1...#.....#..d.#',
        '###Y##..s..##.###',
        '#....#.....#...s#',
        '#....#..n..#....#',
        '#..#.#.......#..#',
        '#T.#.#.#.###.#.T#',
        '#....#..k..#....#',
        '#..1.#..y.......#',
        '#....#.....#...>#',
        '#T###T#####T###T#',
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
    subtitle: '第一幕 · 青苔石窟',
    theme: 'act1',
    downSpawn: { x: 14, y: 15 },
    upSpawn: { x: 2, y: 1 },
    grid: buildFloorGrid(
      3,
      [
        '#T###T#####T###T#',
        '#>..m#.....#g..b#',
        '#....#..s..#....#',
        '#..#.#.....#.k..#',
        '#1y..###.#####Y##',
        '#...............#',
        '#..#T#.....#T#..#',
        '#..#....A....#..#',
        '#..#...###...#..#',
        '#..#.........#..#',
        '##Y#####.####.###',
        '#S.d..#...#..m..#',
        '#..k..#...#.....#',
        '#.....#...#..#y.#',
        '#.....#..s......#',
        '#.....#......#.<#',
        '#T###T#####T###T#',
      ],
      {
        A: { npcId: 'npc_altar_1' },
        S: { itemId: 'shield_iron' },
        s: { monsterId: 'bat_small' },
        k: { monsterId: 'skeleton' },
        m: { monsterId: 'mage_apprentice' },
      },
    ),
  },

  // =========================================================================
  // 4F — 岔路商栈 (Merchant + Blue Treasury + First Big Bat & Black Slime)
  // =========================================================================
  {
    floor: 4,
    title: '岔路商栈',
    subtitle: '第一幕 · 青苔石窟',
    theme: 'act1',
    downSpawn: { x: 2, y: 1 },
    upSpawn: { x: 14, y: 1 },
    grid: buildFloorGrid(
      4,
      [
        '#T###T#####T###T#',
        '#<...#g...d#...>#',
        '#....#..y..#....#',
        '#..s.#.....#.z..#',
        '###.####B####.###',
        '#....#.....#..b.#',
        '#..k....f....m..#',
        '#....#.....#....#',
        '###Y###...###Y###',
        '#....#.....#....#',
        '#..f.#.....#..k.#',
        '#..1.#.#.#.#..2.#',
        '#T...#.....#...T#',
        '#....#..M..#....#',
        '#....#.....#....#',
        '#....#.....#....#',
        '#T###T#####T###T#',
      ],
      {
        M: { npcId: 'npc_merchant' },
        s: { monsterId: 'bat_small' },
        k: { monsterId: 'skeleton' },
        m: { monsterId: 'mage_apprentice' },
        f: { monsterId: 'bat_big' },
        z: { monsterId: 'slime_black' },
      },
    ),
  },

  // =========================================================================
  // 5F — 试炼机关厅 (Elder 1 + First Plate->Gate Puzzle + MiniBoss + East Secret 5F)
  // =========================================================================
  {
    floor: 5,
    title: '试炼机关厅',
    subtitle: '第一幕 · 青苔石窟',
    theme: 'act1',
    downSpawn: { x: 14, y: 1 },
    upSpawn: { x: 2, y: 15 },
    grid: buildFloorGrid(
      5,
      [
        '#T###T#####T###T#',
        '#b.g.#.....#...<#',
        '#....#..E..#....#',
        '#..f.#.....#..z.#',
        '###Y###...###.###',
        '#....#..........#',
        '#..m....z...#####',
        '#..P.#.....#.g..#',
        '#..z.#.....#.2..#',
        '#....#.....C.y..#',
        '###.###...#######',
        '###G###...#.....#',
        '#.....#...#..f..#',
        '###U###..k......#',
        '#....d#...#.....#',
        '#>...2#...#..y..#',
        '#T###T#####T###T#',
      ],
      {
        E: { npcId: 'npc_elder_1' },
        f: { monsterId: 'bat_big' },
        m: { monsterId: 'mage_apprentice' },
        z: { monsterId: 'slime_black' },
        k: { monsterId: 'skeleton_soldier' },
        U: { monsterId: 'miniboss_rot_sentinel' },
        P: { tile: 'plate', plateId: 'plate_5f' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_5f',
          gateHint: '厚重的铁栅机关门紧锁着，需先踩下本层西侧发光压力板！',
        },
        C: { tile: 'wall_cracked', secretId: 'secret_5f' },
      },
    ),
  },

  // =========================================================================
  // 6F — 幽暗石廊 (Chasm Bridges + First Orc Guard + Key Routing)
  // =========================================================================
  {
    floor: 6,
    title: '幽暗石廊',
    subtitle: '第一幕 · 青苔石窟',
    theme: 'act1',
    downSpawn: { x: 2, y: 15 },
    upSpawn: { x: 14, y: 15 },
    grid: buildFloorGrid(
      6,
      [
        '#T###T#####T###T#',
        '#1g..#..y..#....#',
        '#....#.....#....#',
        '#..k.#..o..#.k..#',
        '###B###...###Y###',
        '#....#.....#....#',
        '#._.....z....._.#',
        '#._..#..#..#.._.#',
        '#T#..f..#..f..#T#',
        '#._..#..#..#.._.#',
        '#._.....z....._.#',
        '#....#.....#....#',
        '###.###...###Y###',
        '#....#.....#....#',
        '#.......y..#....#',
        '#<...#.....#...>#',
        '#T###T#####T###T#',
      ],
      {
        f: { monsterId: 'bat_big' },
        z: { monsterId: 'slime_black' },
        k: { monsterId: 'skeleton_soldier' },
        o: { monsterId: 'orc_guard' },
      },
    ),
  },

  // =========================================================================
  // 7F — 精钢武库 (Steel Sword + Red Key Vault + Orc Guards)
  // =========================================================================
  {
    floor: 7,
    title: '精钢武库',
    subtitle: '第一幕 · 青苔石窟',
    theme: 'act1',
    downSpawn: { x: 14, y: 15 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      7,
      [
        '#T###T#####T###T#',
        '#Wr..#..>..#..b.#',
        '#....#.....#....#',
        '#..o.#..o..#..k.#',
        '###B###...###Y###',
        '#....#.....#....#',
        '#..k....#....m..#',
        '#....#.#.#.#....#',
        '#T#....#.#....#T#',
        '#..#.........#..#',
        '#..#...###...#..#',
        '#.....z...y....d#',
        '###.##.....##.###',
        '#....#.....#....#',
        '#..1.........#..#',
        '#....#.....#...<#',
        '#T###T#####T###T#',
      ],
      {
        W: { itemId: 'sword_steel' },
        m: { monsterId: 'mage_apprentice' },
        z: { monsterId: 'slime_black' },
        k: { monsterId: 'skeleton_soldier' },
        o: { monsterId: 'orc_guard' },
      },
    ),
  },

  // =========================================================================
  // 8F — 苍苔盾室 (Steel Shield + West Fair Cracked Secret Wall 8F)
  // =========================================================================
  {
    floor: 8,
    title: '苍苔盾室',
    subtitle: '第一幕 · 青苔石窟',
    theme: 'act1',
    downSpawn: { x: 8, y: 2 },
    upSpawn: { x: 2, y: 15 },
    grid: buildFloorGrid(
      8,
      [
        '#T###T#####T###T#',
        '#y.g.#..<..#...y#',
        '#....Y.....#....#',
        '#..f.#.....#..z.#',
        '######....###Y###',
        '#####.......#...#',
        '#b..#...k....k..#',
        '#d..#.......#...#',
        '#2..C.......#...#',
        '#####...o...#####',
        '#....#.....#....#',
        '#.......#.......#',
        '###.##.....###B##',
        '#....#.....#.o..#',
        '#...........#S..#',
        '#>...#.....#....#',
        '#T###T#####T###T#',
      ],
      {
        S: { itemId: 'shield_steel' },
        f: { monsterId: 'bat_big' },
        z: { monsterId: 'slime_black' },
        k: { monsterId: 'skeleton_soldier' },
        o: { monsterId: 'orc_guard' },
        C: { tile: 'wall_cracked', secretId: 'secret_8f' },
      },
    ),
  },

  // =========================================================================
  // 9F — 统领前哨 (Red-Key Royal Vault + Pre-Boss Orc Gauntlet)
  // =========================================================================
  {
    floor: 9,
    title: '统领前哨',
    subtitle: '第一幕 · 青苔石窟',
    theme: 'act1',
    downSpawn: { x: 2, y: 15 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      9,
      [
        '#T###T#####T###T#',
        '#....#..>..#...1#',
        '#....#.....#....#',
        '#..k.#..o..#..k.#',
        '###B###...###Y###',
        '#b.............y#',
        '#....#######....#',
        '#..#.#g.3.d#.#..#',
        '#T.#.###R###.#.T#',
        '#..#.........#..#',
        '#....#..o..#....#',
        '#..m....#....o..#',
        '###.##.....##.###',
        '#....#.....#....#',
        '#...............#',
        '#<...#.....#....#',
        '#T###T#####T###T#',
      ],
      {
        m: { monsterId: 'mage_apprentice' },
        k: { monsterId: 'skeleton_soldier' },
        o: { monsterId: 'orc_guard' },
      },
    ),
  },

  // =========================================================================
  // 10F — 骷髅统领王座 (Act 1 Boss Hermetically Blocking Stairs to 11F)
  // =========================================================================
  {
    floor: 10,
    title: '骷髅统领王座',
    subtitle: '第一幕 · 终局战',
    theme: 'act1',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      10,
      [
        '#T###T#####T###T#',
        '#T###T#.>.#T###T#',
        '#T###T#...#T###T#',
        '#T######D######T#',
        '#T#####...#####T#',
        '#T######Q######T#',
        '#2g..##...##..d2#',
        '#....#.....#....#',
        '#..o...#.#...o..#',
        '#....#.....#....#',
        '###.##.....##.###',
        '#..k.#.....#.k..#',
        '#....#.....#....#',
        '#..#.........#..#',
        '#...............#',
        '#T###...<...###T#',
        '#T###T#####T###T#',
      ],
      {
        k: { monsterId: 'skeleton_soldier' },
        o: { monsterId: 'orc_guard' },
        Q: { monsterId: 'boss_skeleton_captain' },
        D: {
          tile: 'door_special',
          gateFlag: 'boss_10f_defeated',
          gateHint: '击败 10 层【骷髅统领】方可开启通往翡翠古墓的大门！',
        },
      },
    ),
  },
];
