/**
 * 《微光魔塔》(Tower of Ember) — Act 2 Floors (8F – 14F: 诅咒回廊与血月祭坛)
 */

import type { FloorData } from '../../core/types';
import { buildFloorGrid } from './act1';

export const ACT2_FLOORS: FloorData[] = [
  // =========================================================================
  // 8F — 诅咒回廊入口 (Silver Shield + Orc Warrior / Vampire Bat / Skeleton Knight)
  // =========================================================================
  {
    floor: 8,
    title: '诅咒回廊入口',
    subtitle: '第二幕 · 诅咒回廊',
    theme: 'act2',
    downSpawn: { x: 5, y: 8 },
    upSpawn: { x: 8, y: 1 },
    grid: buildFloorGrid(
      8,
      [
        '#T###T###T#',
        '#S2.#d#..>#',
        '#d..#.#.k##',
        '##Y#g3#..y#',
        '#..#..#v..#',
        '#.#..B..#T#',
        '#y..o.o..g#',
        '###.#.#.###',
        '#2v.....m.#',
        '#y...<...b#',
        '#T#######T#',
      ],
      {
        S: { itemId: 'shield_silver' },
        o: { monsterId: 'orc_warrior' },
        v: { monsterId: 'vampire_bat' },
        k: { monsterId: 'skeleton_knight' },
        m: { monsterId: 'dark_mage' },
      },
    ),
  },

  // =========================================================================
  // 9F — 铁栅囚室 (Royal Scholar Lore Clue + NW Cracked Secret + Shadow Assassin)
  // =========================================================================
  {
    floor: 9,
    title: '铁栅囚室',
    subtitle: '第二幕 · 诅咒回廊',
    theme: 'act2',
    downSpawn: { x: 8, y: 1 },
    upSpawn: { x: 2, y: 9 },
    grid: buildFloorGrid(
      9,
      [
        '#T###T###T#',
        '#g2C.k#..<#',
        '#d.#.##.#.#',
        '####.#..o.#',
        '#y.#Y#Y#.##',
        '#.#..L..#T#',
        '#.#.m#a.#2#',
        '#o#.##B##y#',
        '#..k.#.gd.#',
        '#>...Y..2b#',
        '#T#######T#',
      ],
      {
        L: { npcId: 'npc_scholar' },
        o: { monsterId: 'orc_warrior' },
        k: { monsterId: 'skeleton_knight' },
        m: { monsterId: 'dark_mage' },
        a: { monsterId: 'shadow_assassin' },
        C: { tile: 'wall_cracked', secretId: 'secret_9f' },
      },
    ),
  },

  // =========================================================================
  // 10F — 幽蓝长廊 (4-Wing Key Puzzle + First Red Key + First Blood Acolyte)
  // =========================================================================
  {
    floor: 10,
    title: '幽蓝长廊',
    subtitle: '第二幕 · 诅咒回廊',
    theme: 'act2',
    downSpawn: { x: 2, y: 9 },
    upSpawn: { x: 8, y: 9 },
    grid: buildFloorGrid(
      10,
      [
        '#T###T###T#',
        '#rg.#2#.db#',
        '#..a#.#m..#',
        '##B##.##B##',
        '#y..#h#..y#',
        '#T#..v..#T#',
        '#g#.#.#.#d#',
        '#2Y.#.#.Y3#',
        '#..m#b#a..#',
        '#<..#v#..>#',
        '#T#######T#',
      ],
      {
        v: { monsterId: 'vampire_bat' },
        a: { monsterId: 'shadow_assassin' },
        m: { monsterId: 'dark_mage' },
        h: { monsterId: 'blood_acolyte' },
      },
    ),
  },

  // =========================================================================
  // 11F — 血月祭坛 (11F Advanced Gold Altar + Knight Sword + Dark Knight)
  // =========================================================================
  {
    floor: 11,
    title: '血月祭坛',
    subtitle: '第二幕 · 血月祭坛',
    theme: 'act2',
    downSpawn: { x: 8, y: 9 },
    upSpawn: { x: 2, y: 1 },
    grid: buildFloorGrid(
      11,
      [
        '#T###T###T#',
        '#>..n#TW3d#',
        '####.#.#n##',
        '#g2..###B##',
        '#...a.k...#',
        '#.#..A..#.#',
        '#y#..h..#b#',
        '#Y###.###Y#',
        '#d2.#.#.gy#',
        '#b..k.#..<#',
        '#T#######T#',
      ],
      {
        A: { npcId: 'npc_altar_2' },
        W: { itemId: 'sword_knight' },
        k: { monsterId: 'skeleton_knight' },
        a: { monsterId: 'shadow_assassin' },
        h: { monsterId: 'blood_acolyte' },
        n: { monsterId: 'dark_knight' },
      },
    ),
  },

  // =========================================================================
  // 12F — 圣银密室 (SW Cracked Pickaxe #1 + East Sealed Wall -> Silver Cross!)
  // =========================================================================
  {
    floor: 12,
    title: '圣银密室',
    subtitle: '第二幕 · 血月祭坛',
    theme: 'act2',
    downSpawn: { x: 2, y: 1 },
    upSpawn: { x: 8, y: 9 },
    grid: buildFloorGrid(
      12,
      [
        '#T###T###T#',
        '#<..#r2#.g#',
        '###v#.##p##',
        '#d..#B#..b#',
        '#..h...n..#',
        '#T###.##X##',
        '###2.p.#Z3#',
        '###..h.#g.#',
        '#.#.###.###',
        '#yPC.v.Y.>#',
        '#T#######T#',
      ],
      {
        P: { itemId: 'pickaxe' },
        Z: { itemId: 'silver_cross' },
        v: { monsterId: 'vampire_bat' },
        h: { monsterId: 'blood_acolyte' },
        p: { monsterId: 'crimson_priest' },
        n: { monsterId: 'dark_knight' },
        C: { tile: 'wall_cracked', secretId: 'secret_12f' },
      },
    ),
  },

  // =========================================================================
  // 13F — 秘法书库 (13F High-Tier EXP Elder + Knight Shield behind Red Door)
  // =========================================================================
  {
    floor: 13,
    title: '秘法书库',
    subtitle: '第二幕 · 血月祭坛',
    theme: 'act2',
    downSpawn: { x: 8, y: 9 },
    upSpawn: { x: 5, y: 2 },
    grid: buildFloorGrid(
      13,
      [
        '#T###T###T#',
        '#S3.#>#.g2#',
        '#d.##.##.y#',
        '##R##n##B##',
        '#..p...h..#',
        '#T#..E..#T#',
        '#g..h.p..d#',
        '##Y##.##Y##',
        '#2y.#n#...#',
        '#b..#.#..<#',
        '#T#######T#',
      ],
      {
        E: { npcId: 'npc_elder_2' },
        S: { itemId: 'shield_knight' },
        h: { monsterId: 'blood_acolyte' },
        p: { monsterId: 'crimson_priest' },
        n: { monsterId: 'dark_knight' },
      },
    ),
  },

  // =========================================================================
  // 14F — 血月王庭 (Act 2 Boss: Blood Lord + Reward Vault to Act 3)
  // =========================================================================
  {
    floor: 14,
    title: '血月王庭',
    subtitle: '第二幕终章 · 血月祭坛',
    theme: 'act2',
    downSpawn: { x: 5, y: 8 },
    upSpawn: { x: 5, y: 2 },
    grid: buildFloorGrid(
      14,
      [
        '#T###T###T#',
        '#rg.#>#.3b#',
        '###.d...###',
        '#T###S###T#',
        '#g3#...#2d#',
        '#.#..L..#.#',
        '#Y#.p.p.#Y#',
        '#y#.h.h.#.#',
        '#.#.....#.#',
        '#....<....#',
        '#T#######T#',
      ],
      {
        h: { monsterId: 'blood_acolyte' },
        p: { monsterId: 'crimson_priest' },
        L: { monsterId: 'boss_blood_lord' },
        S: {
          tile: 'door_special',
          gateFlag: 'boss_14f_defeated',
          gateHint: '血月领主的猩红结界封锁着圣殿之门，击败【血月领主】即可解除！',
        },
      },
    ),
  },
];
