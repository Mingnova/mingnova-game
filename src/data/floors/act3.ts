/**
 * 《微光魔塔》(Tower of Ember) v4 — Act 3 Floors (21F – 30F: 寒霜冰宫)
 * All 10 floors are hand-crafted 17×17 grids (`theme: 'act3'`) featuring:
 * - Signature `terrain_frost` (`terrainDamage: 90`, negated by 22F `charm_frost`)
 * - Armor-pierce / thorns / aura-drain frost enemies (`glacial_sentry`, `frost_stalker`, `ice_golem`, `blizzard_mage`, `dark_knight`)
 * - Pressure-plate gate circuits (22F, 24F, 27F, 29F vault exit)
 * - Fair cracked-wall secrets (`secret_25f`, `secret_29f`) & Pickaxe #2 -> 28F `wall_sealed` frost treasury
 * - Shadow Bombs #1 & #2 (25F, 28F), Warp Feather #2 + symmetric SE vault (29F)
 * - 25F MiniBoss `miniboss_frost_alpha` & 30F Major Boss `boss_frost_dragon_knight`
 */

import type { FloorData } from '../../core/types';
import { buildFloorGrid } from './act1';

export const ACT3_FLOORS: FloorData[] = [
  // =========================================================================
  // 21F — 冰宫前厅 (Act 3 Entry + Optional Frost Strip + Starter Ice Guards)
  // =========================================================================
  {
    floor: 21,
    title: '冰宫前厅',
    subtitle: '第三幕 · 寒霜冰宫',
    theme: 'act3',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      21,
      [
        '#T###T#####T###T#',
        '#1.w#..#>#..#w.1#',
        '#..#...#.#...#..#',
        '#..#.#ii.ii#.#.y#',
        '##Y###g#.#d###Y##',
        '#....#.i.i.#....#',
        '#.s..###.###..s.#',
        '#2.#..~...~..#.2#',
        '#T.#..~.s.~..#.T#',
        '#..#..~...~..#..#',
        '#..####...####..#',
        '#....#.....#....#',
        '#.l..#y.b.3#....#',
        '#...###...###...#',
        '#T#...........#T#',
        '#.......<.......#',
        '#T###T#####T###T#',
      ],
      {
        i: { tile: 'terrain_frost', terrainDamage: 90 },
        s: { monsterId: 'ice_slime' },
        w: { monsterId: 'frost_wolf' },
        l: { monsterId: 'glacial_sentry' },
      },
    ),
  },

  // =========================================================================
  // 22F — 霜晶护符厅 (Frost Charm + Plate -> Gate Circuit + Frost Crossing)
  // =========================================================================
  {
    floor: 22,
    title: '霜晶护符厅',
    subtitle: '第三幕 · 寒霜冰宫',
    theme: 'act3',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 14, y: 2 },
    grid: buildFloorGrid(
      22,
      [
        '#T###T#####T###T#',
        '#M.g#..#i#..#..y#',
        '#...#..#i#..#..>#',
        '#r..#.s.i.s.#..2#',
        '##G####iii####B##',
        '#....#..i..#....#',
        '#.w..#..i..#..l.#',
        '#1.#.##iii##.#.1#',
        '#T.#...~.~...#.T#',
        '#..#...~.~...#..#',
        '#..##Y##.##Y##..#',
        '#..l.#.....#.w..#',
        '#2...#..b..#...p#',
        '#...###...###..d#',
        '#T#..y.....s..#T#',
        '#.......<.......#',
        '#T###T#####T###T#',
      ],
      {
        i: { tile: 'terrain_frost', terrainDamage: 90 },
        M: { itemId: 'charm_frost' },
        p: { tile: 'plate', plateId: 'plate_22a' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_22a',
          gateHint: '寒霜铁栅紧锁——请先在东南回廊踩下发光压力板开启护符圣殿！',
        },
        s: { monsterId: 'ice_slime' },
        w: { monsterId: 'frost_wolf' },
        l: { monsterId: 'glacial_sentry' },
      },
    ),
  },

  // =========================================================================
  // 23F — 秘法冰廊 (Elder #2 EXP Mentor + Scholar CC Journal + First Witch)
  // =========================================================================
  {
    floor: 23,
    title: '秘法冰廊',
    subtitle: '第三幕 · 寒霜冰宫',
    theme: 'act3',
    downSpawn: { x: 14, y: 2 },
    upSpawn: { x: 2, y: 14 },
    grid: buildFloorGrid(
      23,
      [
        '#T###T#####T###T#',
        '#3.g#...E...#...#',
        '#..#....i....#.<#',
        '#b.#.##iii##.#..#',
        '##B###..s..###.##',
        '#....#.....#....#',
        '#.n..#.~.~.#..s.#',
        '#..#.#.~.~.#.#.2#',
        '#T.#...#.#...#.T#',
        '#..#.N.#.#.w.#..#',
        '##.#####.#####Y##',
        '#..l.#y....#.l..#',
        '#y...#..i..#....#',
        '#...###iii###...#',
        '#>.w.#..d..#..2.#',
        '#....#.....#....#',
        '#T###T#####T###T#',
      ],
      {
        i: { tile: 'terrain_frost', terrainDamage: 90 },
        E: { npcId: 'npc_elder_2' },
        N: { npcId: 'npc_scholar' },
        s: { monsterId: 'ice_slime' },
        w: { monsterId: 'frost_wolf' },
        l: { monsterId: 'glacial_sentry' },
        n: { monsterId: 'snow_witch' },
      },
    ),
  },

  // =========================================================================
  // 24F — 霜刃回廊 (Frost Sword +86 behind Gate + Red Door + Ice Corridor)
  // =========================================================================
  {
    floor: 24,
    title: '霜刃回廊',
    subtitle: '第三幕 · 寒霜冰宫',
    theme: 'act3',
    downSpawn: { x: 2, y: 14 },
    upSpawn: { x: 14, y: 14 },
    grid: buildFloorGrid(
      24,
      [
        '#T###T#####T###T#',
        '#p.i.#..W..#.3.d#',
        '#..i.#..R..#..n.#',
        '#s.i.###G###.#..#',
        '##iii#..i..#.#B##',
        '#....#..i..#....#',
        '#.s..#.~.~.#..k.#',
        '#2.#.#.~.~.#.#.y#',
        '#T.#...#.#...#.T#',
        '#..#..w...w..#..#',
        '##Y###.###.###Y##',
        '#....#.....#....#',
        '#y..l#..g..#b..2#',
        '#...###...###...#',
        '#<....#...#....>#',
        '#.....#...#.....#',
        '#T###T#####T###T#',
      ],
      {
        i: { tile: 'terrain_frost', terrainDamage: 90 },
        W: { itemId: 'sword_frost' },
        p: { tile: 'plate', plateId: 'plate_24a' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_24a',
          gateHint: '霜刃剑库铁栅未启——请先穿过西北寒冰长廊踩下压力板！',
        },
        s: { monsterId: 'ice_slime' },
        w: { monsterId: 'frost_wolf' },
        l: { monsterId: 'glacial_sentry' },
        n: { monsterId: 'snow_witch' },
        k: { monsterId: 'frost_stalker' },
      },
    ),
  },

  // =========================================================================
  // 25F — 狼王冻原 (MiniBoss Frost Alpha -> Bomb #1 + Fair Secret 25F)
  // SE (12..15, 12..15) is impassable chasm so NW MiniBoss vault cannot be warp-bypassed!
  // Mid-East (12..15, 7..9) is impassable chasm so Mid-West secret_25f cannot be warp-bypassed!
  // =========================================================================
  {
    floor: 25,
    title: '狼王冻原',
    subtitle: '第三幕中枢 · 霜牙领地',
    theme: 'act3',
    downSpawn: { x: 2, y: 14 },
    upSpawn: { x: 14, y: 2 },
    grid: buildFloorGrid(
      25,
      [
        '#T###T#####T###T#',
        '#K.g#..~.~..#..y#',
        '#3.d#..~.~..#..>#',
        '#b..Z...i...#..w#',
        '#####.###.###Y###',
        '#.......w.......#',
        '#.o..#..i..#..k.#',
        '#####..iii..#####',
        '#g.3C...i...#~~~#',
        '#d..#...i...#~~~#',
        '#####.##B##.#####',
        '#....#..s..#..r.#',
        '#y.l.#.....Y.2..#',
        '#...###...##~~~~#',
        '#<.........#~~~~#',
        '#.....#....#~~~~#',
        '#T###T#####T###T#',
      ],
      {
        i: { tile: 'terrain_frost', terrainDamage: 90 },
        K: { itemId: 'bomb' },
        C: { tile: 'wall_cracked', secretId: 'secret_25f' },
        s: { monsterId: 'ice_slime' },
        w: { monsterId: 'frost_wolf' },
        l: { monsterId: 'glacial_sentry' },
        k: { monsterId: 'frost_stalker' },
        o: { monsterId: 'ice_golem' },
        Z: { monsterId: 'miniboss_frost_alpha' },
      },
    ),
  },

  // =========================================================================
  // 26F — 极光圣坛 (High Altar #3 + Frost Shield +86 behind Red Door)
  // =========================================================================
  {
    floor: 26,
    title: '极光圣坛',
    subtitle: '第三幕 · 寒霜冰宫',
    theme: 'act3',
    downSpawn: { x: 14, y: 2 },
    upSpawn: { x: 2, y: 2 },
    grid: buildFloorGrid(
      26,
      [
        '#T###T#####T###T#',
        '#...#..~.~..#...#',
        '#>.l#..~.~..#w.<#',
        '#..###.###.###..#',
        '#..i...#.#...i..#',
        '#.k..#..U..#..k.#',
        '#..#.#.....#.#..#',
        '#T.#.##iii##.#.T#',
        '#..#..~...~..#..#',
        '#y.Y..~...~..B.b#',
        '#..#...#.#...#..#',
        '#3.#..o...o..#.3#',
        '#..###.###.###Y##',
        '#g..#...R...#..d#',
        '#..n#...A...#..y#',
        '#...#.......#...#',
        '#T###T#####T###T#',
      ],
      {
        i: { tile: 'terrain_frost', terrainDamage: 90 },
        U: { npcId: 'npc_altar_3' },
        A: { itemId: 'shield_frost' },
        w: { monsterId: 'frost_wolf' },
        l: { monsterId: 'glacial_sentry' },
        n: { monsterId: 'snow_witch' },
        k: { monsterId: 'frost_stalker' },
        o: { monsterId: 'ice_golem' },
      },
    ),
  },

  // =========================================================================
  // 27F — 碎冰工坊 (Pickaxe #2 behind Plate/Gate + First Blizzard Mages)
  // =========================================================================
  {
    floor: 27,
    title: '碎冰工坊',
    subtitle: '第三幕 · 寒霜冰宫',
    theme: 'act3',
    downSpawn: { x: 2, y: 2 },
    upSpawn: { x: 2, y: 14 },
    grid: buildFloorGrid(
      27,
      [
        '#T###T#####T###T#',
        '#...#..g.d..#..p#',
        '#<..#...w...#..k#',
        '#..####Y####.#..#',
        '#..i.......i.#B##',
        '#.k..#~~~#..i...#',
        '#..#.#~~~#.#..m.#',
        '#T.#...#...#.#.T#',
        '#..#..i.i..#.#..#',
        '#..#..o.c..#.#..#',
        '##Y###...###.##.#',
        '#....#...#...#..#',
        '#3.b.#.o.##G##y.#',
        '#...###.###.#.#.#',
        '#>.y#...#P.3#...#',
        '#...#...#g.d#...#',
        '#T###T#####T###T#',
      ],
      {
        i: { tile: 'terrain_frost', terrainDamage: 90 },
        P: { itemId: 'pickaxe' },
        p: { tile: 'plate', plateId: 'plate_27a' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_27a',
          gateHint: '工坊藏具室铁栅紧锁——请先前往东北霜锻角踩下压力板！',
        },
        w: { monsterId: 'frost_wolf' },
        k: { monsterId: 'frost_stalker' },
        o: { monsterId: 'ice_golem' },
        m: { monsterId: 'blizzard_mage' },
        c: { monsterId: 'crimson_priest' },
      },
    ),
  },

  // =========================================================================
  // 28F — 冰封秘藏库 (Shadow Bomb #2 + Hermetic wall_sealed Frost Treasury)
  // West (1..3, 6..10) is chasm so East wall_sealed vault (13..15, 7..9) cannot be warp-bypassed!
  // =========================================================================
  {
    floor: 28,
    title: '冰封秘藏库',
    subtitle: '第三幕 · 寒霜冰宫',
    theme: 'act3',
    downSpawn: { x: 2, y: 14 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      28,
      [
        '#T###T#####T###T#',
        '#K.3#..#>#..#b.3#',
        '#..z#..#.#..#..n#',
        '#..###.#.#.###..#',
        '##B###..i..###.##',
        '#.......o.......#',
        '#~~~#..iii..#.k.#',
        '#~~~#.#...#######',
        '#~~~#.#.m..X.g.r#',
        '#~~~#.#...##gd.3#',
        '#~~~##..o..######',
        '#....##...##~~~~#',
        '#..Y..#.o.#.~~~~#',
        '#...#.....#~~~~~#',
        '#<..#..y..#~~~~~#',
        '#...#.....#~~~~~#',
        '#T###T#####T###T#',
      ],
      {
        i: { tile: 'terrain_frost', terrainDamage: 90 },
        K: { itemId: 'bomb' },
        n: { monsterId: 'snow_witch' },
        k: { monsterId: 'frost_stalker' },
        o: { monsterId: 'ice_golem' },
        m: { monsterId: 'blizzard_mage' },
        z: { monsterId: 'dark_knight' },
      },
    ),
  },

  // =========================================================================
  // 29F — 镜像冰殿 (Warp Feather #2 + Symmetric SE Vault + Fair Secret 29F)
  // Launch pad (3,3) -> Symmetric SE Vault (13,13) with exit plate (12,13) -> gate (11,13)!
  // Mid-East (14..15, 7..9) is chasm so Mid-West secret_29f (1..2, 7..9) cannot be warp-bypassed!
  // =========================================================================
  {
    floor: 29,
    title: '镜像冰殿',
    subtitle: '第三幕终廊 · 对称圣室',
    theme: 'act3',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      29,
      [
        '#T###T#####T###T#',
        '#...#..#>#..#F.b#',
        '#.T.#..#.#..#..z#',
        '#...#..#.#..#..y#',
        '#.T.#.##.##.##B##',
        '#...#...i..#....#',
        '###Y##..c..#Y####',
        '###.....i....#~~#',
        '#g.C..#.m.#..#~~#',
        '#d3#..#.i.#..#~~#',
        '###.###...#######',
        '#3.#....z..#~~~~#',
        '#..R..#...##..gd#',
        '#..#..#....Qq...#',
        '#y.#..#...##..r3#',
        '#..#....<..#~~~~#',
        '#T###T#####T###T#',
      ],
      {
        i: { tile: 'terrain_frost', terrainDamage: 90 },
        F: { itemId: 'warp_feather' },
        C: { tile: 'wall_cracked', secretId: 'secret_29f' },
        q: { tile: 'plate', plateId: 'plate_29_exit' },
        Q: {
          tile: 'door_gate',
          plateId: 'plate_29_exit',
          gateHint:
            '镜像秘藏室铁栅只能从内部压力板开启——请站在西北火炬阵中心 (3,3) 使用【对称飞羽】跃入！',
        },
        m: { monsterId: 'blizzard_mage' },
        c: { monsterId: 'crimson_priest' },
        z: { monsterId: 'dark_knight' },
      },
    ),
  },

  // =========================================================================
  // 30F — 凛冬冰座 (ACT 3 BOSS: Frost Dragon Knight — Hermetic Anti-Bypass!)
  // Every walkable tile north of Boss (y <= 6) mirrors to `#`/`~` on south side!
  // =========================================================================
  {
    floor: 30,
    title: '凛冬冰座',
    subtitle: '第三幕终战 · 冰龙封疆',
    theme: 'act3',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 7, y: 2 },
    grid: buildFloorGrid(
      30,
      [
        '#T###T#####T###T#',
        '#~~~~~#####~~~~~#',
        '#~~~~#>.###~~~~~#',
        '#~~~~##S###~~~~~#',
        '#~~~~#.....#~~~~#',
        '#~~~##..i..##~~~#',
        '#~~~##.....##~~~#',
        '#~~~~###Z###~~~~#',
        '#~~~~~#...#~~~~~#',
        '#~~~#.......#~~~#',
        '#~~~#.~~~~~.#~~~#',
        '#~~~g.~~~~~.d~~~#',
        '#~~~3.~~~~~.3~~~#',
        '#~~~#3#~~~#.#~~~#',
        '#~~~#....~~~#~~~#',
        '#~~~~~~~<~~~~~~~#',
        '#T###T#####T###T#',
      ],
      {
        i: { tile: 'terrain_frost', terrainDamage: 90 },
        Z: { monsterId: 'boss_frost_dragon_knight' },
        S: {
          tile: 'door_special',
          gateFlag: 'boss_30f_defeated',
          gateHint:
            '击败【凛冬冰龙骑士】后，通往第四幕·熔岩炼狱的寒冰封印门才会开启！',
        },
      },
    ),
  },
];
