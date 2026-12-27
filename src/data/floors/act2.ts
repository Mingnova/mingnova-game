/**
 * 《微光魔塔》(Tower of Ember) v4 — Act 2 Floors (11F – 20F: 第二幕 · 翡翠古墓)
 * Introduces Thorns, Aura Drain, Pickaxe #1 (12F), Warp Feather #1 + Symmetric Vault (16F),
 * Silver Cross Sealed Sanctuary (18F), Thorn Dryad MiniBoss (15F), and Blood Lord Boss (20F).
 */

import type { FloorData } from '../../core/types';
import { buildFloorGrid } from './act1';

export const ACT2_FLOORS: FloorData[] = [
  // =========================================================================
  // 11F — 翡翠墓门 (Introduces Thorns moss_crawler & Aura Drain spore_wraith)
  // =========================================================================
  {
    floor: 11,
    title: '翡翠墓门',
    subtitle: '第二幕 · 翡翠古墓',
    theme: 'act2',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 14, y: 1 },
    grid: buildFloorGrid(
      11,
      [
        '#T###T#####T###T#',
        '#2g..#.....#...>#',
        '#....#..w..#....#',
        '#..c.#.....#..p.#',
        '###Y###...###.###',
        '#....#.....#....#',
        '#..p....c....y..#',
        '#....#.....#....#',
        '#T#..###.###..#T#',
        '#y...#.....#...2#',
        '#..m....#....m..#',
        '#....#.....#....#',
        '###.###...###Y###',
        '#....#.....#..d.#',
        '#..........#....#',
        '#T###...<..#.##T#',
        '#T###T#####T###T#',
      ],
      {
        m: { monsterId: 'moss_crawler' },
        p: { monsterId: 'crypt_spider' },
        c: { monsterId: 'orc_warrior' },
        w: { monsterId: 'spore_wraith' },
      },
    ),
  },

  // =========================================================================
  // 12F — 典籍囚室 (Royal Scholar CC Truth + SW Cracked Secret -> Pickaxe #1)
  // =========================================================================
  {
    floor: 12,
    title: '典籍囚室',
    subtitle: '第二幕 · 翡翠古墓',
    theme: 'act2',
    downSpawn: { x: 14, y: 1 },
    upSpawn: { x: 2, y: 1 },
    grid: buildFloorGrid(
      12,
      [
        '#T###T#####T###T#',
        '#>...#..b..#...<#',
        '#....#..v..#....#',
        '#..p.#.....#..m.#',
        '###.###...###.###',
        '#...............#',
        '#..c.#######..p.#',
        '#....#..N..#....#',
        '#T#..###Y###..#T#',
        '#y..............#',
        '#....#..c..#....#',
        '#####.###.###Y###',
        '#K.2#..k...#..g.#',
        '#...C......#....#',
        '#d..#......#....#',
        '#####..#...#....#',
        '#T###T#####T###T#',
      ],
      {
        N: { npcId: 'npc_scholar' },
        K: { itemId: 'pickaxe' },
        m: { monsterId: 'moss_crawler' },
        p: { monsterId: 'crypt_spider' },
        c: { monsterId: 'orc_warrior' },
        v: { monsterId: 'vampire_bat' },
        k: { monsterId: 'dark_mage' },
        C: { tile: 'wall_cracked', secretId: 'secret_12f' },
      },
    ),
  },

  // =========================================================================
  // 13F — 毒雾回廊 (Aura Drain Routing + Skeleton Knights & Vampire Bats)
  // =========================================================================
  {
    floor: 13,
    title: '毒雾回廊',
    subtitle: '第二幕 · 翡翠古墓',
    theme: 'act2',
    downSpawn: { x: 2, y: 1 },
    upSpawn: { x: 14, y: 15 },
    grid: buildFloorGrid(
      13,
      [
        '#T###T#####T###T#',
        '#<...#..2..#....#',
        '#....#..w..#....#',
        '#..v.#.....#..k.#',
        '###.###...###Y###',
        '#...............#',
        '#..s.#######..s.#',
        '#....#..b..#....#',
        '#T#..###B###..#T#',
        '#y............y.#',
        '#....#..v..#....#',
        '#..w.#.....#..d.#',
        '###Y###...###.###',
        '#..2.#.....#....#',
        '#....#..........#',
        '#....#.....#...>#',
        '#T###T#####T###T#',
      ],
      {
        v: { monsterId: 'vampire_bat' },
        s: { monsterId: 'skeleton_knight' },
        k: { monsterId: 'dark_mage' },
        w: { monsterId: 'spore_wraith' },
      },
    ),
  },

  // =========================================================================
  // 14F — 翡翠祭坛 (Altar 2 + Silver Sword Armory)
  // =========================================================================
  {
    floor: 14,
    title: '翡翠祭坛',
    subtitle: '第二幕 · 翡翠古墓',
    theme: 'act2',
    downSpawn: { x: 14, y: 15 },
    upSpawn: { x: 2, y: 15 },
    grid: buildFloorGrid(
      14,
      [
        '#T###T#####T###T#',
        '#W.2.#.....#..2y#',
        '#....#..s..#....#',
        '#..s.#.....#..k.#',
        '###B###...###Y###',
        '#....#.....#....#',
        '#..c...#T#...v..#',
        '#....#..A..#....#',
        '#T#..#.....#..#T#',
        '#g...###.###....#',
        '#....#.....#....#',
        '#.......w....y..#',
        '###Y###...###.###',
        '#....#.....#....#',
        '#....#..........#',
        '#>...#.....#...<#',
        '#T###T#####T###T#',
      ],
      {
        A: { npcId: 'npc_altar_2' },
        W: { itemId: 'sword_silver' },
        c: { monsterId: 'orc_warrior' },
        v: { monsterId: 'vampire_bat' },
        s: { monsterId: 'skeleton_knight' },
        k: { monsterId: 'dark_mage' },
        w: { monsterId: 'spore_wraith' },
      },
    ),
  },

  // =========================================================================
  // 15F — 荆棘庭院 (Plate -> Gate Puzzle + MiniBoss Thorn Dryad)
  // =========================================================================
  {
    floor: 15,
    title: '荆棘庭院',
    subtitle: '第二幕 · 翡翠古墓',
    theme: 'act2',
    downSpawn: { x: 2, y: 15 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      15,
      [
        '#T###T#####T###T#',
        '#2.g.#..>..#..d2#',
        '#....#.....#....#',
        '#..a.#.....#..k.#',
        '###B###...###Y###',
        '#....###U###....#',
        '#..s.#.....#..m.#',
        '#....###G###....#',
        '#T#..#.....#..P.#',
        '#b..............#',
        '#....#..p..#....#',
        '#..y.#.....#....#',
        '###.###...###.###',
        '#....#.....#....#',
        '#...............#',
        '#<...#.....#....#',
        '#T###T#####T###T#',
      ],
      {
        m: { monsterId: 'moss_crawler' },
        p: { monsterId: 'crypt_spider' },
        s: { monsterId: 'skeleton_knight' },
        k: { monsterId: 'dark_mage' },
        a: { monsterId: 'shadow_assassin' },
        U: { monsterId: 'miniboss_thorn_dryad' },
        P: { tile: 'plate', plateId: 'plate_15f' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_15f',
          gateHint: '藤蔓铁栅紧闭，请先踩下本层东侧庭院的发光压力板！',
        },
      },
    ),
  },

  // =========================================================================
  // 16F — 镜像秘室 (Silver Shield + Warp Feather #1 + Hermetic Symmetric Vault)
  // Stand at (3,3) -> Warp Feather lands on (13,13) inside walled SE vault!
  // =========================================================================
  {
    floor: 16,
    title: '镜像秘室',
    subtitle: '第二幕 · 翡翠古墓',
    theme: 'act2',
    downSpawn: { x: 8, y: 2 },
    upSpawn: { x: 2, y: 15 },
    grid: buildFloorGrid(
      16,
      [
        '#T###T#####T###T#',
        '#y...#..<..#..S2#',
        '#....#.....#....#',
        '#..F.#.....#..a.#',
        '###.##.....##B###',
        '#.......s.......#',
        '#..k.#.....#..b.#',
        '#....#.....#....#',
        '#T#..###.###..#T#',
        '#..............y#',
        '#..w.#..a..#....#',
        '###Y##.....######',
        '#....#.....#g.3.#',
        '#....#..l..G..r.#',
        '#....#.....#P.d.#',
        '#>...#.....#....#',
        '#T###T#####T###T#',
      ],
      {
        S: { itemId: 'shield_silver' },
        F: { itemId: 'warp_feather' },
        s: { monsterId: 'skeleton_knight' },
        k: { monsterId: 'dark_mage' },
        w: { monsterId: 'spore_wraith' },
        a: { monsterId: 'shadow_assassin' },
        l: { monsterId: 'blood_acolyte' },
        P: { tile: 'plate', plateId: 'plate_16f_exit' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_16f_exit',
          gateHint:
            '单向镜像密室的铁门只能从内部踩下压力板开启——试试在西北镜台 (3,3) 使用【对称飞羽】！',
        },
      },
    ),
  },

  // =========================================================================
  // 17F — 血雾墓穴 (Blood Acolytes + Shadow Assassins + Dual Wings)
  // =========================================================================
  {
    floor: 17,
    title: '血雾墓穴',
    subtitle: '第二幕 · 翡翠古墓',
    theme: 'act2',
    downSpawn: { x: 2, y: 15 },
    upSpawn: { x: 14, y: 1 },
    grid: buildFloorGrid(
      17,
      [
        '#T###T#####T###T#',
        '#2.g.#..b..#...>#',
        '#....#..l..#....#',
        '#..a.#.....#..s.#',
        '###B###...###.###',
        '#...............#',
        '#..v.#######..a.#',
        '#....#..y..#....#',
        '#T#..###Y###..#T#',
        '#2..............#',
        '#..w.#..l..#..d.#',
        '#....#.....#....#',
        '###.###...###Y###',
        '#....#.....#..y.#',
        '#..........#....#',
        '#<...#.....#....#',
        '#T###T#####T###T#',
      ],
      {
        v: { monsterId: 'vampire_bat' },
        s: { monsterId: 'skeleton_knight' },
        w: { monsterId: 'spore_wraith' },
        a: { monsterId: 'shadow_assassin' },
        l: { monsterId: 'blood_acolyte' },
      },
    ),
  },

  // =========================================================================
  // 18F — 圣银圣堂 (Hermetic wall_sealed East Sanctuary -> Silver Cross!)
  // =========================================================================
  {
    floor: 18,
    title: '圣银圣堂',
    subtitle: '第二幕 · 翡翠古墓',
    theme: 'act2',
    downSpawn: { x: 14, y: 1 },
    upSpawn: { x: 2, y: 1 },
    grid: buildFloorGrid(
      18,
      [
        '#T###T#####T###T#',
        '#>...#..3..#...<#',
        '#....#..l..#....#',
        '#..a.#.....#..k.#',
        '###.###...###.###',
        '#...............#',
        '#..w.#.....######',
        '#....#..a..#g.3.#',
        '#T#..#.....#....#',
        '#b...#.....X..Z.#',
        '#..l.#.....#....#',
        '###B###...##d...#',
        '#....#.....######',
        '#....#.....#....#',
        '#..y.#.....Y....#',
        '#....#.....#..2.#',
        '#T###T#####T###T#',
      ],
      {
        Z: { itemId: 'silver_cross' },
        k: { monsterId: 'dark_mage' },
        w: { monsterId: 'spore_wraith' },
        a: { monsterId: 'shadow_assassin' },
        l: { monsterId: 'blood_acolyte' },
      },
    ),
  },

  // =========================================================================
  // 19F — 血月前厅 (Red-Key Royal Vault + Blood Acolyte Gauntlet)
  // =========================================================================
  {
    floor: 19,
    title: '血月前厅',
    subtitle: '第二幕 · 翡翠古墓',
    theme: 'act2',
    downSpawn: { x: 2, y: 1 },
    upSpawn: { x: 8, y: 14 },
    grid: buildFloorGrid(
      19,
      [
        '#T###T#####T###T#',
        '#<...#..y..#..b3#',
        '#....#..s..#....#',
        '#..a.#.....#..l.#',
        '###.###...###B###',
        '#...............#',
        '#..w.#######..a.#',
        '#....#g.3.d#....#',
        '#T#..###R###..#T#',
        '#..............l#',
        '#....#..l..#....#',
        '#....#.....#....#',
        '###Y###...###.###',
        '#g...#.....#...d#',
        '#....#..........#',
        '#T####..>...###T#',
        '#T###T#####T###T#',
      ],
      {
        s: { monsterId: 'skeleton_knight' },
        w: { monsterId: 'spore_wraith' },
        a: { monsterId: 'shadow_assassin' },
        l: { monsterId: 'blood_acolyte' },
      },
    ),
  },

  // =========================================================================
  // 20F — 血月王庭 (Act 2 Boss Blood Lord Hermetically Blocking 21F!)
  // =========================================================================
  {
    floor: 20,
    title: '血月王庭',
    subtitle: '第二幕 · 终局战',
    theme: 'act2',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      20,
      [
        '#T###T#####T###T#',
        '#T###T#.>.#T###T#',
        '#T###T#...#T###T#',
        '#T######D######T#',
        '#T#####...#####T#',
        '#T######Q######T#',
        '#3g..##...##..d3#',
        '#....#.....#....#',
        '#..l...#.#...l..#',
        '#....#.....#....#',
        '###.##.....##.###',
        '#..a.#.....#.a..#',
        '#....#.....#....#',
        '#..#.........#..#',
        '#...............#',
        '#T###...<...###T#',
        '#T###T#####T###T#',
      ],
      {
        a: { monsterId: 'shadow_assassin' },
        l: { monsterId: 'blood_acolyte' },
        Q: { monsterId: 'boss_blood_lord' },
        D: {
          tile: 'door_special',
          gateFlag: 'boss_20f_defeated',
          gateHint: '击败 20 层【血月伯爵】方可开启通往寒霜冰宫的封印大门！',
        },
      },
    ),
  },
];
