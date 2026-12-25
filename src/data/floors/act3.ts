/**
 * 《微光魔塔》(Tower of Ember) — Act 3 Floors (15F – 21F: 黑曜圣殿与封印之巅)
 */

import type { FloorData } from '../../core/types';
import { buildFloorGrid } from './act1';

export const ACT3_FLOORS: FloorData[] = [
  // =========================================================================
  // 15F — 黑曜圣殿前庭 (Knight Spirit + Holy Sword + Lava Moat)
  // =========================================================================
  {
    floor: 15,
    title: '黑曜圣殿前庭',
    subtitle: '第三幕 · 黑曜圣殿',
    theme: 'act3',
    downSpawn: { x: 5, y: 8 },
    upSpawn: { x: 8, y: 1 },
    grid: buildFloorGrid(
      15,
      [
        '#T###T###T#',
        '#W3.#g#..>#',
        '#d.##.##u##',
        '##B#~.#..y#',
        '#..u...m..#',
        '#T~..N..~T#',
        '#y#.o.o.#b#',
        '#Y#.....#Y#',
        '#g3.....db#',
        '#....<....#',
        '#T#######T#',
      ],
      {
        N: { npcId: 'npc_knight_spirit' },
        W: { itemId: 'sword_holy' },
        u: { monsterId: 'hell_hound' },
        o: { monsterId: 'obsidian_golem' },
        m: { monsterId: 'abyss_mage' },
      },
    ),
  },

  // =========================================================================
  // 16F — 熔岩回廊 (Holy Shield + NE Cracked Wall -> Holy Water #1!)
  // =========================================================================
  {
    floor: 16,
    title: '熔岩回廊',
    subtitle: '第三幕 · 黑曜圣殿',
    theme: 'act3',
    downSpawn: { x: 8, y: 1 },
    upSpawn: { x: 2, y: 9 },
    grid: buildFloorGrid(
      16,
      [
        '#T###T###T#',
        '#g3.#.#..<#',
        '###m#.#u###',
        '#d.B##..C.#',
        '#..k...m#H#',
        '#T~#.c.#~d#',
        '#S#..#..###',
        '#3B.~.~.#r#',
        '#..k.#.u#y#',
        '#>..y#b.3Y#',
        '#T#######T#',
      ],
      {
        S: { itemId: 'shield_holy' },
        u: { monsterId: 'hell_hound' },
        m: { monsterId: 'abyss_mage' },
        k: { monsterId: 'dread_knight' },
        c: { monsterId: 'crimson_vampire' },
        C: { tile: 'wall_cracked', secretId: 'secret_16f' },
      },
    ),
  },

  // =========================================================================
  // 17F — 灰烬要塞 (Pickaxe #2 + Red Key Vault + Pre-18F Fortress)
  // =========================================================================
  {
    floor: 17,
    title: '灰烬要塞',
    subtitle: '第三幕 · 黑曜圣殿',
    theme: 'act3',
    downSpawn: { x: 2, y: 9 },
    upSpawn: { x: 5, y: 2 },
    grid: buildFloorGrid(
      17,
      [
        '#T###T###T#',
        '#P3.#>#r3g#',
        '###.#.#.###',
        '#T#B#k#R#T#',
        '#d..#.#..d#',
        '#..o.m.c..#',
        '#T~#...#~T#',
        '#gY..k..Yy#',
        '#3.#~.~#.c#',
        '#<..y#b.o.#',
        '#T#######T#',
      ],
      {
        P: { itemId: 'pickaxe' },
        o: { monsterId: 'obsidian_golem' },
        k: { monsterId: 'dread_knight' },
        c: { monsterId: 'crimson_vampire' },
        m: { monsterId: 'abyss_mage' },
      },
    ),
  },

  // =========================================================================
  // 18F — 黑曜王座 (MAJOR TWIST CLIMAX: False Demon King + Princess Reveal!)
  // =========================================================================
  {
    floor: 18,
    title: '黑曜王座',
    subtitle: '第三幕高潮 · 伪终点反转',
    theme: 'act3',
    downSpawn: { x: 5, y: 8 },
    upSpawn: { x: 5, y: 2 },
    grid: buildFloorGrid(
      18,
      [
        '#T###T###T#',
        '#~~.#>#.~~#',
        '#T###.###T#',
        '#~~##S##~~#',
        '#r3..Q..3g#',
        '#~~##D##~~#',
        '#3d.....d3#',
        '#T#..k..#T#',
        '#~~.....~~#',
        '#~~~.<.~~~#',
        '#T#######T#',
      ],
      {
        Q: { npcId: 'npc_princess' },
        D: { monsterId: 'boss_false_demon_king' },
        k: { monsterId: 'dread_knight' },
        S: {
          tile: 'door_special',
          gateFlag: 'twist_18f_revealed',
          gateHint: '击败【黑曜魔王】并与王座后的王女艾琳娜交谈后，通往封印之巅的大门才会开启！',
        },
      },
    ),
  },

  // =========================================================================
  // 19F — 圣剑殿堂 (Ember Sword behind Red Door + Abyss Wardens)
  // =========================================================================
  {
    floor: 19,
    title: '圣剑殿堂',
    subtitle: '终幕 · 封印之巅前哨',
    theme: 'act3',
    downSpawn: { x: 5, y: 8 },
    upSpawn: { x: 8, y: 1 },
    grid: buildFloorGrid(
      19,
      [
        '#T###T###T#',
        '#W3.#g#..>#',
        '#d.##.##w##',
        '##R#~.#..b#',
        '#..w...m..#',
        '#T~#.k.#~T#',
        '#y#..B..#y#',
        '#Y#.m.k.#Y#',
        '#3g.....d3#',
        '#rb..<.b..#',
        '#T#######T#',
      ],
      {
        W: { itemId: 'sword_ember' },
        w: { monsterId: 'abyss_warden' },
        m: { monsterId: 'abyss_mage' },
        k: { monsterId: 'dread_knight' },
      },
    ),
  },

  // =========================================================================
  // 20F — 封印前廊 (Ember Shield + West Cracked Gems + East Sealed Holy Water #2!)
  // =========================================================================
  {
    floor: 20,
    title: '封印前廊',
    subtitle: '终幕 · 决战前夜',
    theme: 'act3',
    downSpawn: { x: 8, y: 1 },
    upSpawn: { x: 5, y: 2 },
    grid: buildFloorGrid(
      20,
      [
        '#T###T###T#',
        '#S3.#>#..<#',
        '#d..#.##.##',
        '###R#w##B##',
        '#g#.c.c..##',
        '#dC..o..XH#',
        '#b#..w..#g#',
        '###Y###B#d#',
        '#3..~.~.#3#',
        '#y..~.~3#b#',
        '#T#######T#',
      ],
      {
        S: { itemId: 'shield_ember' },
        w: { monsterId: 'abyss_warden' },
        c: { monsterId: 'crimson_vampire' },
        o: { monsterId: 'obsidian_golem' },
        C: { tile: 'wall_cracked', secretId: 'secret_20f' },
      },
    ),
  },

  // =========================================================================
  // 21F — 封印之巅 (FINAL BOSS: Primordial Shadow + Dual Ending Choice!)
  // =========================================================================
  {
    floor: 21,
    title: '封印之巅',
    subtitle: '终幕 · 微光抉择',
    theme: 'act3',
    downSpawn: { x: 5, y: 8 },
    upSpawn: { x: 5, y: 8 },
    grid: buildFloorGrid(
      21,
      [
        '___#TTT#___',
        '__#..Q..#__',
        '_#~~...~~#_',
        '#T~~~.~~~T#',
        '#T~~~Z~~~T#',
        '#T~~...~~T#',
        '_#3.....3#_',
        '__#.....#__',
        '__#T...T#__',
        '___#.<.#___',
        '____###____',
      ],
      {
        Q: { npcId: 'npc_princess' },
        Z: { monsterId: 'boss_primordial_shadow' },
      },
    ),
  },
];
