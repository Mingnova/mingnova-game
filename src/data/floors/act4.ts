/**
 * 《微光魔塔》(Tower of Ember) v4 — Act 4 Floors (31F – 40F: 熔岩炼狱)
 * All 10 floors are hand-crafted 17×17 grids (`theme: 'act4'`) featuring:
 * - Signature `terrain_lava` (`terrainDamage: 180`, negated by 32F `charm_flame`)
 * - Volcanic elites (`obsidian_golem`, `lava_brute`, `dread_knight`, `crimson_vampire`, `abyss_mage`)
 * - Equipment leaps: 33F `sword_molten` (+132), 35F `shield_molten` (+132), 38F `sword_holy` (+190), 39F `shield_holy` (+190)
 * - Pressure-plate circuits (32F, 36F, 37F, 38F vault exit, 39F)
 * - Fair secrets (`secret_34f`, `secret_38f`), Pickaxe #3 -> 37F `wall_sealed` vault, Bomb #3 (36F), Warp Feather #3 (38F), Holy Water #1 (39F)
 * - 35F MiniBoss `miniboss_forge_demon` & 40F Major Boss `boss_false_demon_king` + CC Twist (`npc_princess` -> `twist_40f_revealed`)
 */

import type { FloorData } from '../../core/types';
import { buildFloorGrid } from './act1';

export const ACT4_FLOORS: FloorData[] = [
  // =========================================================================
  // 31F — 炼狱前廊 (Act 4 Entry + Optional Molten Strip + Ember Imps)
  // =========================================================================
  {
    floor: 31,
    title: '炼狱前廊',
    subtitle: '第四幕 · 熔岩炼狱',
    theme: 'act4',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      31,
      [
        '#T###T#####T###T#',
        '#2.e#..#>#..#e.2#',
        '#..#...#.#...#..#',
        '#..#.#ff.ff#.#.y#',
        '##Y###g#.#d###Y##',
        '#....#.f.f.#....#',
        '#.s..###.###..s.#',
        '#3.#..~...~..#.b#',
        '#T.#..~.e.~..#.T#',
        '#..#..~...~..#..#',
        '#..####...####..#',
        '#....#.....#....#',
        '#.h..#y....#....#',
        '#...###...###...#',
        '#T#...........#T#',
        '#.......<.......#',
        '#T###T#####T###T#',
      ],
      {
        f: { tile: 'terrain_lava', terrainDamage: 180 },
        e: { monsterId: 'ember_imp' },
        s: { monsterId: 'magma_slime' },
        h: { monsterId: 'hell_hound' },
      },
    ),
  },

  // =========================================================================
  // 32F — 炽炎护符桥 (Flame Charm + Plate -> Gate Molten Bridge Puzzle)
  // =========================================================================
  {
    floor: 32,
    title: '炽炎护符桥',
    subtitle: '第四幕 · 熔岩炼狱',
    theme: 'act4',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 14, y: 2 },
    grid: buildFloorGrid(
      32,
      [
        '#T###T#####T###T#',
        '#M.g#..#f#..#..y#',
        '#...#..#f#..#..>#',
        '#r..#.e.f.e.#..3#',
        '##G####fff####B##',
        '#....#..f..#....#',
        '#.h..#..f..#..s.#',
        '#2.#.##fff##.#.2#',
        '#T.#...~.~...#.T#',
        '#..#...~.~...#..#',
        '#..##Y##.##Y##..#',
        '#..a.#.....#.h..#',
        '#y...#..b..#...p#',
        '#...###...###..d#',
        '#T#........e..#T#',
        '#.......<.......#',
        '#T###T#####T###T#',
      ],
      {
        f: { tile: 'terrain_lava', terrainDamage: 180 },
        M: { itemId: 'charm_flame' },
        p: { tile: 'plate', plateId: 'plate_32a' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_32a',
          gateHint: '熔岩护符阁铁栅紧锁——请先前往东南熔廊踩下压力板开启通道！',
        },
        e: { monsterId: 'ember_imp' },
        s: { monsterId: 'magma_slime' },
        h: { monsterId: 'hell_hound' },
        a: { monsterId: 'cinder_archer' },
      },
    ),
  },

  // =========================================================================
  // 33F — 熔火剑库 (Molten Sword +132 behind Red Door + Molten Forge Elites)
  // =========================================================================
  {
    floor: 33,
    title: '熔火剑库',
    subtitle: '第四幕 · 熔岩炼狱',
    theme: 'act4',
    downSpawn: { x: 14, y: 2 },
    upSpawn: { x: 2, y: 14 },
    grid: buildFloorGrid(
      33,
      [
        '#T###T#####T###T#',
        '#W.3#..#f#..#y..#',
        '#..R#..#f#..#..<#',
        '#..e#.##f##.#..e#',
        '##.##...f...##Y##',
        '#....#..h..#....#',
        '#.s..#.~.~.#..h.#',
        '#2.#.#.~.~.#.#..#',
        '#T.#..ff.ff..#.T#',
        '#..#...#.#...#..#',
        '##Y###.###.###B##',
        '#..a.#.....#.a..#',
        '#y...#..g..#...b#',
        '#...###...###...#',
        '#>.d.#.....#....#',
        '#....#.....#....#',
        '#T###T#####T###T#',
      ],
      {
        f: { tile: 'terrain_lava', terrainDamage: 180 },
        W: { itemId: 'sword_molten' },
        e: { monsterId: 'ember_imp' },
        s: { monsterId: 'magma_slime' },
        h: { monsterId: 'hell_hound' },
        a: { monsterId: 'cinder_archer' },
      },
    ),
  },

  // =========================================================================
  // 34F — 黑曜熔坛 (Final Altar #4 + Fair Secret 34F + Red Key)
  // Mid-East (12..15, 7..9) is chasm so Mid-West secret_34f (1..3, 8..9) cannot be warp-bypassed!
  // =========================================================================
  {
    floor: 34,
    title: '黑曜熔坛',
    subtitle: '第四幕 · 熔岩炼狱',
    theme: 'act4',
    downSpawn: { x: 2, y: 14 },
    upSpawn: { x: 14, y: 14 },
    grid: buildFloorGrid(
      34,
      [
        '#T###T#####T###T#',
        '#r.3#..#f#..#b.2#',
        '#..o#..#f#..#..m#',
        '#..####fff####..#',
        '##B###..U..###Y##',
        '#...............#',
        '#.a..#.f.f.#..s.#',
        '#####..f.f..#####',
        '#g.3C...f...#~~~#',
        '#d..#...f...#~~~#',
        '#####.##f##.#####',
        '#....#..h..#....#',
        '#y.s.#.....#.e.y#',
        '#...##.....##...#',
        '#<.............>#',
        '#....e.....#....#',
        '#T###T#####T###T#',
      ],
      {
        f: { tile: 'terrain_lava', terrainDamage: 180 },
        U: { npcId: 'npc_altar_4' },
        C: { tile: 'wall_cracked', secretId: 'secret_34f' },
        e: { monsterId: 'ember_imp' },
        s: { monsterId: 'magma_slime' },
        h: { monsterId: 'hell_hound' },
        a: { monsterId: 'cinder_archer' },
        o: { monsterId: 'obsidian_golem' },
        m: { monsterId: 'abyss_mage' },
      },
    ),
  },

  // =========================================================================
  // 35F — 炎魔锻造厅 (Molten Shield +132 + MiniBoss Forge Demon Crucible)
  // SE (12..15, 12..15) is impassable chasm so NW MiniBoss crucible cannot be warp-bypassed!
  // =========================================================================
  {
    floor: 35,
    title: '炎魔锻造厅',
    subtitle: '第四幕中枢 · 炼狱洪炉',
    theme: 'act4',
    downSpawn: { x: 2, y: 14 },
    upSpawn: { x: 14, y: 2 },
    grid: buildFloorGrid(
      35,
      [
        '#T###T#####T###T#',
        '#3.g#..~.~..#..y#',
        '#b.d#..~.~..#..>#',
        '#...Z...f...#..h#',
        '#####.###.###Y###',
        '#.......h.......#',
        '#.o..#..f..#..m.#',
        '#2.#.#.fff.#.#..#',
        '#T.#..~...~..#.T#',
        '#..#..~...~..#..#',
        '##Y####...####B##',
        '#A#..#..a..#.o.3#',
        '#R##.#.....#~~~~#',
        '#y...#..f..#~~~~#',
        '#<.........#~~~~#',
        '#....#.....#~~~~#',
        '#T###T#####T###T#',
      ],
      {
        f: { tile: 'terrain_lava', terrainDamage: 180 },
        A: { itemId: 'shield_molten' },
        h: { monsterId: 'hell_hound' },
        a: { monsterId: 'cinder_archer' },
        o: { monsterId: 'obsidian_golem' },
        m: { monsterId: 'abyss_mage' },
        Z: { monsterId: 'miniboss_forge_demon' },
      },
    ),
  },

  // =========================================================================
  // 36F — 圣殿遗迹 (Elder #3 + Knight Spirit 40F Foreshadow + Shadow Bomb #3)
  // =========================================================================
  {
    floor: 36,
    title: '圣殿遗迹',
    subtitle: '第四幕 · 熔岩炼狱',
    theme: 'act4',
    downSpawn: { x: 14, y: 2 },
    upSpawn: { x: 2, y: 2 },
    grid: buildFloorGrid(
      36,
      [
        '#T###T#####T###T#',
        '#...#...E...#...#',
        '#>.a#...f...#h.<#',
        '#..###.#f#.###..#',
        '#..f...#.#...f..#',
        '#.m..#.N....#.a.#',
        '#..#.#.....#.#..#',
        '#T.#.##fff##.#.T#',
        '#..#..~...~..#..#',
        '#y.Y..~...~..B.b#',
        '#..#...#.#...#..#',
        '#2.#..o...m..#.p#',
        '#..####...####Y##',
        '#g.l####G####r.d#',
        '#..y#..K.3..#...#',
        '#...#.......#...#',
        '#T###T#####T###T#',
      ],
      {
        f: { tile: 'terrain_lava', terrainDamage: 180 },
        E: { npcId: 'npc_elder_3' },
        N: { npcId: 'npc_knight_spirit' },
        K: { itemId: 'bomb' },
        p: { tile: 'plate', plateId: 'plate_36a' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_36a',
          gateHint: '圣殿暗影库铁栅紧锁——请先在东侧回廊踩下压力板！',
        },
        h: { monsterId: 'hell_hound' },
        a: { monsterId: 'cinder_archer' },
        o: { monsterId: 'obsidian_golem' },
        m: { monsterId: 'abyss_mage' },
        l: { monsterId: 'lava_brute' },
      },
    ),
  },

  // =========================================================================
  // 37F — 玄武封印库 (Pickaxe #3 behind Gate + Hermetic wall_sealed Molten Vault)
  // West (1..3, 6..10) is chasm so East wall_sealed vault (13..15, 7..9) cannot be warp-bypassed!
  // =========================================================================
  {
    floor: 37,
    title: '玄武封印库',
    subtitle: '第四幕 · 熔岩炼狱',
    theme: 'act4',
    downSpawn: { x: 2, y: 2 },
    upSpawn: { x: 2, y: 14 },
    grid: buildFloorGrid(
      37,
      [
        '#T###T#####T###T#',
        '#...#..g.d..#..p#',
        '#<..#...m...#..k#',
        '#..####B####.#..#',
        '#..f.......f.#.##',
        '#.o..#~~~#..f...#',
        '#~~~##~~~#.#..l.#',
        '#~~~#..#...######',
        '#~~~#..f.f..X.gr#',
        '#~~~#..l.v..#.d3#',
        '#~~~##...########',
        '#....##......#~~#',
        '#3.b.Y...##G##~~#',
        '#...##....#.#~~~#',
        '#>.y.#...#P.#~~~#',
        '#....#...#..#~~~#',
        '#T###T#####T###T#',
      ],
      {
        f: { tile: 'terrain_lava', terrainDamage: 180 },
        P: { itemId: 'pickaxe' },
        p: { tile: 'plate', plateId: 'plate_37a' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_37a',
          gateHint: '玄武工具间铁栅紧锁——请先前往东北回廊踩下压力板！',
        },
        o: { monsterId: 'obsidian_golem' },
        m: { monsterId: 'abyss_mage' },
        l: { monsterId: 'lava_brute' },
        k: { monsterId: 'dread_knight' },
        v: { monsterId: 'crimson_vampire' },
      },
    ),
  },

  // =========================================================================
  // 38F — 圣光镜廊 (Holy Sword +190 + Warp Feather #3 + Symmetric NE Vault + Secret 38F)
  // Launch pad SW (3,13) -> Symmetric NE Vault (13,3) with exit plate (12,3) -> gate (11,3)!
  // SE (12..15, 12..15) is chasm so NW secret_38f (1..3, 1..2) cannot be warp-bypassed!
  // =========================================================================
  {
    floor: 38,
    title: '圣光镜廊',
    subtitle: '第四幕 · 圣光遗室',
    theme: 'act4',
    downSpawn: { x: 2, y: 14 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      38,
      [
        '#T###T#####T###T#',
        '#g.d#..#>#.#~~~~#',
        '#3..C..#.#.##.gd#',
        '#####..#...Qq...#',
        '#W.R#.##.###..3.#',
        '#..k#...f..#~~~~#',
        '##B###..m..######',
        '#....#.f.f.#..F.#',
        '#T.#.#..l..#.#v.#',
        '#..#.#.f.f.#.#b.#',
        '##Y###...###.#Y##',
        '#...#..k.....y..#',
        '#.T.#.#...#~~~~~#',
        '#...#.#...#~~~~~#',
        '#<.T..#.o.#~~~~~#',
        '#y....#...#~~~~~#',
        '#T###T#####T###T#',
      ],
      {
        f: { tile: 'terrain_lava', terrainDamage: 180 },
        W: { itemId: 'sword_holy' },
        F: { itemId: 'warp_feather' },
        C: { tile: 'wall_cracked', secretId: 'secret_38f' },
        q: { tile: 'plate', plateId: 'plate_38_exit' },
        Q: {
          tile: 'door_gate',
          plateId: 'plate_38_exit',
          gateHint:
            '东北黑曜镜像库只能从内部压力板开启——请站在西南火炬阵中心 (3,13) 使用【对称飞羽】跃入！',
        },
        o: { monsterId: 'obsidian_golem' },
        m: { monsterId: 'abyss_mage' },
        l: { monsterId: 'lava_brute' },
        k: { monsterId: 'dread_knight' },
        v: { monsterId: 'crimson_vampire' },
      },
    ),
  },

  // =========================================================================
  // 39F — 圣盾熔道 (Holy Shield +190 + Holy Water #1 + Pre-Boss Forge Gauntlet)
  // =========================================================================
  {
    floor: 39,
    title: '圣盾熔道',
    subtitle: '第四幕终廊 · 圣辉备战',
    theme: 'act4',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 8, y: 2 },
    grid: buildFloorGrid(
      39,
      [
        '#T###T#####T###T#',
        '#A.3#..#>#..#H..#',
        '#..R#..#.#..#...#',
        '#..k#.##.##.##G##',
        '##.##..f.f..#...#',
        '#....#.v.v.#..l.#',
        '#.b..#.~.~.#.#..#',
        '#T.#.#.~.~.#.#.T#',
        '#..#...#.#...#..#',
        '##Y###.fff.###B##',
        '#g.p.#..m..#...d#',
        '#....#.....#....#',
        '#r..##.....##..y#',
        '#...#..~~~..#...#',
        '#T#...........#T#',
        '#.......<.......#',
        '#T###T#####T###T#',
      ],
      {
        f: { tile: 'terrain_lava', terrainDamage: 180 },
        A: { itemId: 'shield_holy' },
        p: { tile: 'plate', plateId: 'plate_39a' },
        G: {
          tile: 'door_gate',
          plateId: 'plate_39a',
          gateHint: '圣水祭龛铁栅紧锁——请先在西侧熔室踩下压力板开启通道！',
        },
        m: { monsterId: 'abyss_mage' },
        l: { monsterId: 'lava_brute' },
        k: { monsterId: 'dread_knight' },
        v: { monsterId: 'crimson_vampire' },
      },
    ),
  },

  // =========================================================================
  // 40F — 黑曜王座 (ACT 4 CLIMAX: False Demon King + CC Twist Reveal!)
  // Boss (8,7) hermetically blocks CC (8,5); talking to CC sets `twist_40f_revealed`
  // opening `door_special` (7,3) to 41F. Zero walk-bypass AND zero warp-bypass!
  // =========================================================================
  {
    floor: 40,
    title: '黑曜王座',
    subtitle: '第四幕终战 · 伪终点真相',
    theme: 'act4',
    downSpawn: { x: 8, y: 14 },
    upSpawn: { x: 7, y: 2 },
    grid: buildFloorGrid(
      40,
      [
        '#T###T#####T###T#',
        '#~~~~~#####~~~~~#',
        '#~~~~#>.###~~~~~#',
        '#~~~~##S###~~~~~#',
        '#~~~~#.....#~~~~#',
        '#~~~##..V..##~~~#',
        '#~~~##.....##~~~#',
        '#~~~~###Z###~~~~#',
        '#~~~~~#...#~~~~~#',
        '#~~~#.......#~~~#',
        '#~~~#.~~~~~.#~~~#',
        '#~~~#.~~~~~.#~~~#',
        '#~~~3.~~~~~.3~~~#',
        '#~~~#.#~~~#.#~~~#',
        '#~~~#....~~~#~~~#',
        '#~~~~~~~<~~~~~~~#',
        '#T###T#####T###T#',
      ],
      {
        V: { npcId: 'npc_princess' },
        Z: { monsterId: 'boss_false_demon_king' },
        S: {
          tile: 'door_special',
          gateFlag: 'twist_40f_revealed',
          gateHint:
            '击败【黑曜魔王】并与王座高台上的 CC 交谈揭开真相后，通往第五幕·星渊圣殿的封印门才会开启！',
        },
      },
    ),
  },
];
