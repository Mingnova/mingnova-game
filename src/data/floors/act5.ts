/**
 * 《微光魔塔》(Tower of Ember) v4 — Act 5 Floors (41F – 50F: 星渊圣殿与终焉之巅)
 * 10 hand-crafted 17×17 endgame floors culminating in the 50F Primordial Shadow & CC dual-ending finale.
 */

import type { FloorData } from '../../core/types';
import { buildFloorGrid } from './act1';

export const ACT5_FLOORS: FloorData[] = [
  // =========================================================================
  // 41F — 星渊前庭 (Knight Spirit Final Guidance + Introductory Plate Gate)
  // =========================================================================
  {
    floor: 41,
    title: '星渊前庭',
    subtitle: '第五幕 · 星渊圣殿',
    theme: 'act5',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      41,
      [
        '#T###T##T##T###T#',
        '#g2.#..#>#..#d3.#',
        '#.v.#..#.#..#.s.#',
        '###Y####t####B###',
        '#T#...........#T#',
        '#T######G######T#',
        '#y.#..~...~..#.b#',
        '#..#.###w###.#w##',
        '#P.#..~...~..#.3#',
        '##v###.....###Y##',
        '#....#.....#....#',
        '#T##.#.....#.##T#',
        '#y.#....N....#..#',
        '#..#..~...~..#..#',
        '#.....~...~.....#',
        '#..~....<....~..#',
        '#T###T##T##T###T#',
      ],
      {
        N: { npcId: 'npc_knight_spirit' },
        P: { tile: 'plate', plateId: 'plate_41a' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_41a',
          gateHint: '星渊铁栅紧锁着，需先踏下西侧大厅内的压力板开启！',
        },
        w: { monsterId: 'astral_wisp' },
        v: { monsterId: 'void_stalker' },
        s: { monsterId: 'star_sentinel' },
        t: { monsterId: 'abyss_templar' },
      },
    ),
  },

  // =========================================================================
  // 42F — 双印星厅 (Multi-Plate plate_42a + plate_42b Central Sanctum)
  // =========================================================================
  {
    floor: 42,
    title: '双印星厅',
    subtitle: '第五幕 · 星渊圣殿',
    theme: 'act5',
    downSpawn: { x: 8, y: 2 },
    upSpawn: { x: 14, y: 15 },
    grid: buildFloorGrid(
      42,
      [
        '#T###T##T##T###T#',
        '#g.#....<....#.Q#',
        '#.v#.........#s.#',
        '##Y####...####w##',
        '#.....#...#.....#',
        '#.#T#.......#T#.#',
        '#.#..###G###..#.#',
        '#y...#.g.y.#...b#',
        '###t####K####B###',
        '#....#.r.3.#....#',
        '#.~~.#..d..#.#t##',
        '#P.#.#######.#.##',
        '#3.#.........#..#',
        '##v###..~..###..#',
        '#.....~...~..#..#',
        '#..~.........#.>#',
        '#T###T##T##T###T#',
      ],
      {
        P: { tile: 'plate', plateId: 'plate_42a' },
        Q: { tile: 'plate', plateId: 'plate_42b' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_42a',
          gateHint: '外层星渊铁栅紧锁，需先踏下西南密厅的压力板！',
        },
        K: {
          tile: 'door_gate',
          plateId: 'plate_42b',
          gateHint: '内层秘库铁栅紧锁，需先踏下东北圣室的压力板！',
        },
        w: { monsterId: 'astral_wisp' },
        v: { monsterId: 'void_stalker' },
        s: { monsterId: 'star_sentinel' },
        t: { monsterId: 'abyss_templar' },
      },
    ),
  },

  // =========================================================================
  // 43F — 暗星回廊 (Shadow Bomb #4 + secret_43f + Frost/Lava Sanctum Trails)
  // =========================================================================
  {
    floor: 43,
    title: '暗星回廊',
    subtitle: '第五幕 · 星渊圣殿',
    theme: 'act5',
    downSpawn: { x: 14, y: 15 },
    upSpawn: { x: 2, y: 1 },
    grid: buildFloorGrid(
      43,
      [
        '#T###T##T##T###T#',
        '#>...#ff..###g3d#',
        '###t##f##.###C#b#',
        '#bv.f..f#..s..###',
        '#...###f#.......#',
        '#T###..f#.#.###T#',
        '#...#..f..#.#.2.#',
        '#.t...###.#.#.c.#',
        '#..##.#.#.#.#...#',
        '##B#..#.#.###Y###',
        '#..#.##.#...w...#',
        '#O.#.l..#.#.###T#',
        '#2l#l####.#v....#',
        '#d.#..3#..#.#.###',
        '#~~~..2#l.#y..#.#',
        '#~~~...#l......<#',
        '#T###T##T##T###T#',
      ],
      {
        O: { itemId: 'bomb' },
        C: { tile: 'wall_cracked', secretId: 'secret_43f' },
        f: { tile: 'terrain_frost', terrainDamage: 90 },
        l: { tile: 'terrain_lava', terrainDamage: 180 },
        w: { monsterId: 'astral_wisp' },
        v: { monsterId: 'void_stalker' },
        s: { monsterId: 'star_sentinel' },
        t: { monsterId: 'abyss_templar' },
        c: { monsterId: 'void_channeler' },
      },
    ),
  },

  // =========================================================================
  // 44F — 终焉剑殿 (T7 Ultimate sword_ember + Holy Water #2 Plate Vault)
  // =========================================================================
  {
    floor: 44,
    title: '终焉剑殿',
    subtitle: '第五幕 · 星渊圣殿',
    theme: 'act5',
    downSpawn: { x: 2, y: 1 },
    upSpawn: { x: 14, y: 8 },
    grid: buildFloorGrid(
      44,
      [
        '#T###T##T##T###T#',
        '#<....#y..#3.P..#',
        '#.....v.#.#.##s##',
        '####Y##.#.#.....#',
        '#....#..#...###t#',
        '#.t..#..w...#.2.#',
        '##R#.#.###..#####',
        '#W.#.#..~...#...#',
        '#g.#.#.~.~..B..>#',
        '#3.#.#..~...#...#',
        '####.######.#####',
        '#....#..b....v..#',
        '#T##.###G###..#T#',
        '#d.#.#.....#.#.r#',
        '#..v.#..H..#.#..#',
        '#....#.....#....#',
        '#T###T##T##T###T#',
      ],
      {
        W: { itemId: 'sword_ember' },
        P: { tile: 'plate', plateId: 'plate_44a' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_44a',
          gateHint: '圣水秘室铁栅紧锁，需先击败东北守卫并踏下压力板！',
        },
        w: { monsterId: 'astral_wisp' },
        v: { monsterId: 'void_stalker' },
        s: { monsterId: 'star_sentinel' },
        t: { monsterId: 'abyss_templar' },
      },
    ),
  },

  // =========================================================================
  // 45F — 双子星狱 (45F MiniBoss miniboss_twin_warden + Pickaxe #4 Sanctum)
  // =========================================================================
  {
    floor: 45,
    title: '双子星狱',
    subtitle: '第五幕 · 星渊圣殿',
    theme: 'act5',
    downSpawn: { x: 14, y: 8 },
    upSpawn: { x: 2, y: 8 },
    grid: buildFloorGrid(
      45,
      [
        '#T###T##T##T###T#',
        '#3.#.#r.P.3#.#.y#',
        '#.t#.#.g.d.#.#v.#',
        '##Y####...####.##',
        '#....###M###....#',
        '#T##.#.....#.##T#',
        '#..#.#..~..#.#..#',
        '#..#.#.....#.#..#',
        '#>..B...t......<#',
        '#..#.#.....#.#..#',
        '#..#.#..~..#.#..#',
        '#T##.#.....#.##T#',
        '####a##~~~##....#',
        '#....##~~~###.#.#',
        '#b.g.#~~~~~#.#c.#',
        '#....#~~~~~#.#.3#',
        '#T###T##T##T###T#',
      ],
      {
        P: { itemId: 'pickaxe' },
        M: { monsterId: 'miniboss_twin_warden' },
        v: { monsterId: 'void_stalker' },
        t: { monsterId: 'abyss_templar' },
        a: { monsterId: 'abyss_warden' },
        c: { monsterId: 'void_channeler' },
      },
    ),
  },

  // =========================================================================
  // 46F — 庇护圣库 (T7 Ultimate shield_ember + Hermetic wall_sealed Vault)
  // =========================================================================
  {
    floor: 46,
    title: '庇护圣库',
    subtitle: '第五幕 · 星渊圣殿',
    theme: 'act5',
    downSpawn: { x: 2, y: 8 },
    upSpawn: { x: 14, y: 1 },
    grid: buildFloorGrid(
      46,
      [
        '#T###T##T##T###T#',
        '#~~~#b.y.#..a..>#',
        '#~~~#d...#.#.####',
        '#~~~##Y#####B####',
        '#....t.#...#....#',
        '#T##.###.###.##T#',
        '#..#.~f..l~...w2#',
        '#..#.~f..l~..####',
        '#<...t....a.....#',
        '#..#.~l..f~..#.##',
        '#..#.~l..f~..#.##',
        '#T##.###.###.##T#',
        '#..s...#...#X####',
        '##R###.#.###g.3.#',
        '#S.#...#...#....#',
        '#3.#.....c3#d.r.#',
        '#T###T##T##T###T#',
      ],
      {
        S: { itemId: 'shield_ember' },
        f: { tile: 'terrain_frost', terrainDamage: 90 },
        l: { tile: 'terrain_lava', terrainDamage: 180 },
        w: { monsterId: 'astral_wisp' },
        s: { monsterId: 'star_sentinel' },
        t: { monsterId: 'abyss_templar' },
        a: { monsterId: 'abyss_warden' },
        c: { monsterId: 'void_channeler' },
      },
    ),
  },

  // =========================================================================
  // 47F — 镜像星殿 (Warp Feather #4 + Hermetic Symmetric Vault + secret_47f)
  // Launch NW (3,3) -> Symmetric Landing SE (13,13), exit via interior plate_47_exit!
  // =========================================================================
  {
    floor: 47,
    title: '镜像星殿',
    subtitle: '第五幕 · 星渊圣殿',
    theme: 'act5',
    downSpawn: { x: 14, y: 1 },
    upSpawn: { x: 2, y: 15 },
    grid: buildFloorGrid(
      47,
      [
        '#T###T##T##T###T#',
        '#T..T#F.#y.....<#',
        '#....#.a#.##....#',
        '#....##Y#.##.##.#',
        '#....#..t....##.#',
        '#T##.#.###..###T#',
        '#..#...#.#..C.3d#',
        '#..###.#.#.##.b.#',
        '#...e..~..o######',
        '#~~~.#.#.#.##..2#',
        '#~~~...#.....e..#',
        '#T##.###...#####T',
        '#..#...#...#...g#',
        '#..#...#...GP..r#',
        '#..#...#c#.#....#',
        '#>..B..#2#.#3...#',
        '#T###T##T##T###T#',
      ],
      {
        F: { itemId: 'warp_feather' },
        C: { tile: 'wall_cracked', secretId: 'secret_47f' },
        P: { tile: 'plate', plateId: 'plate_47_exit' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_47_exit',
          gateHint: '镜像密室铁栅需从内部开启——请站在西北镜像厅按 [C] 展翅飞入！',
        },
        t: { monsterId: 'abyss_templar' },
        a: { monsterId: 'abyss_warden' },
        e: { monsterId: 'eclipse_vampire' },
        o: { monsterId: 'astral_colossus' },
        c: { monsterId: 'void_channeler' },
      },
    ),
  },

  // =========================================================================
  // 48F — 典籍星廊 (Holy Water #3 + Scholar Final Lore + Door Routing Puzzle)
  // =========================================================================
  {
    floor: 48,
    title: '典籍星廊',
    subtitle: '第五幕 · 星渊圣殿',
    theme: 'act5',
    downSpawn: { x: 2, y: 15 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      48,
      [
        '#T###T##T##T###T#',
        '#3.#...#>#.###H.#',
        '#..#...#.#..#o..#',
        '##Y#####a####R###',
        '#......fff......#',
        '#T##.#.#.#.##.###',
        '#..#...#...#.#.P#',
        '#b.#.#####.#.#e##',
        '#.##.#g.d#.###..#',
        '#.a..#b.2#..w...#',
        '#.##.##G##.##.###',
        '#..#.......#..#.#',
        '#T##.#...#.##B#.#',
        '#Q.#.#.l.#.#..c.#',
        '#..#.#...#.#..3.#',
        '#<..y..a...#....#',
        '#T###T##T##T###T#',
      ],
      {
        Q: { npcId: 'npc_scholar' },
        P: { tile: 'plate', plateId: 'plate_48a' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_48a',
          gateHint: '典籍秘库铁栅紧锁，需先击败东侧血祖并踏下压力板！',
        },
        f: { tile: 'terrain_frost', terrainDamage: 90 },
        l: { tile: 'terrain_lava', terrainDamage: 180 },
        w: { monsterId: 'astral_wisp' },
        a: { monsterId: 'abyss_warden' },
        e: { monsterId: 'eclipse_vampire' },
        c: { monsterId: 'void_channeler' },
        o: { monsterId: 'astral_colossus' },
      },
    ),
  },

  // =========================================================================
  // 49F — 王庭星廊 (Royal Sanctum Penultimate Gauntlet)
  // =========================================================================
  {
    floor: 49,
    title: '王庭星廊',
    subtitle: '第五幕 · 终焉前夜',
    theme: 'act5',
    downSpawn: { x: 8, y: 2 },
    upSpawn: { x: 8, y: 14 },
    grid: buildFloorGrid(
      49,
      [
        '#T###T##T##T###T#',
        '#g2.#...<...#.2d#',
        '#...#.......#...#',
        '##o##.##.##.##o##',
        '##R##.f...l.##Y##',
        '#.....##a##.....#',
        '#T###.##.##.###T#',
        '#3..#.##.##.#..2#',
        '#c..#.......#..e#',
        '#.##..##e##..##.#',
        '#.....#...#.....#',
        '#T######B######T#',
        '#y..#..#a#..#..2#',
        '#...###...###...#',
        '#..a.........#..#',
        '#3....#.>.#.....#',
        '#T###T##T##T###T#',
      ],
      {
        f: { tile: 'terrain_frost', terrainDamage: 90 },
        l: { tile: 'terrain_lava', terrainDamage: 180 },
        a: { monsterId: 'abyss_warden' },
        c: { monsterId: 'void_channeler' },
        e: { monsterId: 'eclipse_vampire' },
        o: { monsterId: 'astral_colossus' },
      },
    ),
  },

  // =========================================================================
  // 50F — 终焉之巅 · 微光圣座 (Final Boss boss_primordial_shadow + CC Altar!)
  // =========================================================================
  {
    floor: 50,
    title: '终焉之巅',
    subtitle: '终幕 · 与 CC 的微光抉择',
    theme: 'act5',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 8, y: 14 },
    grid: buildFloorGrid(
      50,
      [
        '#T###T##T##T###T#',
        '#____#T###T#____#',
        '#___#.......#___#',
        '#__#T...Q...T#__#',
        '#__#~~.....~~#__#',
        '#_#T~~~#.#~~~T#_#',
        '#_#T~~~#Z#~~~T#_#',
        '#_#T~~~#.#~~~T#_#',
        '#__#~~.....~~#__#',
        '#__#T.......T#__#',
        '#__#..~...~..#__#',
        '#__#3.......3#__#',
        '#___#.......#___#',
        '#___#g.....d#___#',
        '#____#T...T#____#',
        '#_____#.<.#_____#',
        '#T###T##T##T###T#',
      ],
      {
        Q: { npcId: 'npc_princess' },
        Z: { monsterId: 'boss_primordial_shadow' },
      },
    ),
  },
];
