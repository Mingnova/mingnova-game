import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HERO_CLASS,
  HERO_CLASSES,
  HERO_CLASS_LIST,
  HERO_RANKS,
  buildBossBattleTranscript,
  calculateCombatPreview,
  calculateHolyWaterHeal,
  computeHeroLevel,
  computeHeroRank,
  formatDamageBadge,
  getCombatBlockedReason,
  getEquipTier,
  getHeroClassDef,
  getNextHeroRankProgress,
  isValidHeroClass,
  type CombatPlayerStats,
  type HeroClassId,
} from '../src/core/combat';
import { DEFAULT_INITIAL_PLAYER, GameEngine } from '../src/core/gameEngine';
import {
  SaveManager,
  deserializeGameState,
  normalizeGameState,
  serializeGameState,
  type StorageLike,
} from '../src/core/saveManager';
import {
  GRID_SIZE,
  SAVE_VERSION,
  type CellData,
  type FloorData,
  type GameContent,
  type HeroRank,
  type ItemDef,
  type ItemId,
  type MonsterDef,
  type MonsterId,
  type PlayerStats,
} from '../src/core/types';
import { GAME_CONTENT, MONSTERS } from '../src/data/floors';
import { SoundEngine, soundEngine, type BgmTrack } from '../src/render/audio';

function makeMonster(overrides: Partial<MonsterDef> = {}): MonsterDef {
  return {
    id: 'slime_green',
    name: '测试史莱姆',
    hp: 50,
    atk: 20,
    def: 5,
    gold: 10,
    exp: 5,
    traits: [],
    tags: [],
    ...overrides,
  };
}

function makePlayer(overrides: Partial<CombatPlayerStats> = {}): CombatPlayerStats {
  return {
    hp: 1000,
    atk: 15,
    def: 10,
    hasSilverCross: false,
    sword: null,
    shield: null,
    ...overrides,
  };
}

function createEmptyGrid(): CellData[][] {
  const grid: CellData[][] = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    const row: CellData[] = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      const isBorder = x === 0 || y === 0 || x === GRID_SIZE - 1 || y === GRID_SIZE - 1;
      row.push({ tile: isBorder ? 'wall' : 'floor' });
    }
    grid.push(row);
  }
  return grid;
}

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function createTestItems(): Record<ItemId, ItemDef> {
  const ids: ItemId[] = [
    'key_yellow',
    'key_blue',
    'key_red',
    'potion_red',
    'potion_blue',
    'potion_big',
    'holy_water',
    'gem_red',
    'gem_blue',
    'sword_iron',
    'sword_silver',
    'sword_knight',
    'sword_holy',
    'sword_ember',
    'shield_iron',
    'shield_silver',
    'shield_knight',
    'shield_holy',
    'shield_ember',
    'monster_book',
    'teleporter',
    'pickaxe',
    'silver_cross',
  ];
  const items = {} as Record<ItemId, ItemDef>;
  for (const id of ids) {
    items[id] = { id, name: id, category: 'special', description: id };
  }
  items.key_yellow = { id: 'key_yellow', name: '黄钥匙', category: 'key', keyColor: 'yellow', keyAmount: 1, description: '' };
  items.key_blue = { id: 'key_blue', name: '蓝钥匙', category: 'key', keyColor: 'blue', keyAmount: 1, description: '' };
  items.key_red = { id: 'key_red', name: '红钥匙', category: 'key', keyColor: 'red', keyAmount: 1, description: '' };
  items.potion_red = { id: 'potion_red', name: '小红瓶', category: 'potion', hp: 200, description: '' };
  items.potion_blue = { id: 'potion_blue', name: '中蓝瓶', category: 'potion', hp: 500, description: '' };
  items.potion_big = { id: 'potion_big', name: '大血瓶', category: 'potion', hp: 1000, description: '' };
  items.gem_red = { id: 'gem_red', name: '红宝石', category: 'gem', atk: 3, description: '' };
  items.gem_blue = { id: 'gem_blue', name: '蓝宝石', category: 'gem', def: 3, description: '' };
  items.sword_iron = { id: 'sword_iron', name: '铁剑', category: 'sword', atk: 10, tier: 1, description: '' };
  items.sword_silver = { id: 'sword_silver', name: '银剑', category: 'sword', atk: 25, tier: 2, description: '' };
  items.sword_knight = { id: 'sword_knight', name: '骑士重剑', category: 'sword', atk: 50, tier: 3, description: '' };
  items.sword_holy = { id: 'sword_holy', name: '圣光长剑', category: 'sword', atk: 85, tier: 4, description: '' };
  items.sword_ember = { id: 'sword_ember', name: '终焉圣剑', category: 'sword', atk: 135, tier: 5, description: '' };
  items.shield_iron = { id: 'shield_iron', name: '铁盾', category: 'shield', def: 10, tier: 1, description: '' };
  items.shield_silver = { id: 'shield_silver', name: '银盾', category: 'shield', def: 25, tier: 2, description: '' };
  items.shield_knight = { id: 'shield_knight', name: '骑士塔盾', category: 'shield', def: 50, tier: 3, description: '' };
  items.shield_holy = { id: 'shield_holy', name: '圣光圆盾', category: 'shield', def: 85, tier: 4, description: '' };
  items.shield_ember = { id: 'shield_ember', name: '神圣庇护', category: 'shield', def: 135, tier: 5, description: '' };
  items.holy_water = { id: 'holy_water', name: '生命圣水', category: 'consumable', description: '' };
  items.pickaxe = { id: 'pickaxe', name: '破墙镐', category: 'consumable', description: '' };
  items.monster_book = { id: 'monster_book', name: '怪物手册', category: 'special', description: '' };
  items.teleporter = { id: 'teleporter', name: '楼层传送器', category: 'special', description: '' };
  items.silver_cross = { id: 'silver_cross', name: '圣银十字架', category: 'special', description: '' };
  return items;
}

function createTestMonsters(): Record<MonsterId, MonsterDef> {
  const ids: MonsterId[] = [
    'slime_green',
    'slime_red',
    'slime_black',
    'bat_small',
    'bat_big',
    'skeleton',
    'skeleton_soldier',
    'mage_apprentice',
    'orc_guard',
    'boss_skeleton_captain',
    'orc_warrior',
    'skeleton_knight',
    'dark_mage',
    'shadow_assassin',
    'vampire_bat',
    'blood_acolyte',
    'crimson_priest',
    'dark_knight',
    'boss_blood_lord',
    'obsidian_golem',
    'hell_hound',
    'abyss_mage',
    'dread_knight',
    'crimson_vampire',
    'boss_false_demon_king',
    'abyss_warden',
    'boss_primordial_shadow',
  ];
  const monsters = {} as Record<MonsterId, MonsterDef>;
  for (const id of ids) {
    monsters[id] = makeMonster({ id, name: id });
  }
  monsters.slime_green = makeMonster({
    id: 'slime_green',
    name: '绿史莱姆',
    hp: 35,
    atk: 18,
    def: 1,
    gold: 5,
    exp: 2,
  });
  monsters.skeleton = makeMonster({
    id: 'skeleton',
    name: '枯骨骷髅',
    hp: 100,
    atk: 30,
    def: 10,
    gold: 12,
    exp: 8,
    tags: ['undead'],
  });
  monsters.obsidian_golem = makeMonster({
    id: 'obsidian_golem',
    name: '黑曜魔像',
    hp: 500,
    atk: 200,
    def: 150,
    gold: 80,
    exp: 60,
  });
  monsters.boss_skeleton_captain = makeMonster({
    id: 'boss_skeleton_captain',
    name: '骷髅队长',
    hp: 40,
    atk: 12,
    def: 2,
    gold: 50,
    exp: 40,
    traits: ['double_hit'],
    tags: ['undead', 'boss'],
    onDefeatFlag: 'boss_1_cleared',
  });
  return monsters;
}

function createSandboxContent(
  initialPlayer: Partial<PlayerStats> = {},
): GameContent {
  const g1 = createEmptyGrid();
  // Start at (5, 5)
  g1[5][6] = { tile: 'floor', monsterId: 'slime_green' };
  g1[5][4] = { tile: 'floor', monsterId: 'obsidian_golem' }; // unbreakable fatal
  g1[4][5] = { tile: 'wall_cracked', secretId: 'f1_secret_1' };
  g1[3][5] = { tile: 'floor', itemId: 'gem_red' };
  g1[6][5] = { tile: 'wall_sealed' };
  g1[7][5] = { tile: 'floor', itemId: 'silver_cross' };
  g1[5][7] = { tile: 'door_yellow' };
  g1[5][8] = { tile: 'stairs_up' };
  g1[2][2] = { tile: 'floor', itemId: 'sword_iron' };
  g1[2][3] = { tile: 'floor', itemId: 'sword_silver' };
  g1[2][4] = { tile: 'floor', itemId: 'sword_iron' }; // weaker duplicate to test no downgrade
  g1[2][5] = { tile: 'floor', itemId: 'teleporter' };
  g1[2][6] = { tile: 'floor', itemId: 'pickaxe' };
  g1[2][7] = { tile: 'floor', itemId: 'holy_water' };
  g1[8][2] = { tile: 'floor', npcId: 'npc_altar_1' };
  g1[8][4] = { tile: 'floor', npcId: 'npc_elder_1' };
  g1[8][6] = { tile: 'floor', npcId: 'npc_princess' };
  g1[8][8] = { tile: 'floor', monsterId: 'boss_skeleton_captain' };
  g1[8][9] = { tile: 'door_special', gateFlag: 'defeated_boss_skeleton_captain', gateHint: '击败骷髅队长后开启' };

  const g2 = createEmptyGrid();
  g2[5][2] = { tile: 'stairs_down' };
  g2[5][8] = { tile: 'stairs_up' };

  const floor1: FloorData = {
    floor: 1,
    title: '测试一层',
    theme: 'act1',
    grid: g1,
    downSpawn: { x: 5, y: 5 },
    upSpawn: { x: 7, y: 5 },
  };
  const floor2: FloorData = {
    floor: 2,
    title: '测试二层',
    theme: 'act1',
    grid: g2,
    downSpawn: { x: 3, y: 5 },
    upSpawn: { x: 7, y: 5 },
  };

  return {
    floors: [floor1, floor2],
    monsters: createTestMonsters(),
    items: createTestItems(),
    shops: {
      altar_1: {
        id: 'altar_1',
        npcId: 'npc_altar_1',
        name: '初级金币祭坛',
        greeting: '献上金币',
        currency: 'gold',
        pricing: 'shared_linear',
        baseCost: 20,
        costStep: 20,
        options: [
          { id: 'hp', label: '生命 +400', hp: 400 },
          { id: 'atk', label: '攻击 +2', atk: 2 },
          { id: 'def', label: '防御 +2', def: 2 },
          { id: 'mega_atk', label: '突破锋芒 +30', atk: 30 },
        ],
      },
      elder_1: {
        id: 'elder_1',
        npcId: 'npc_elder_1',
        name: '试炼长老',
        greeting: '用经验历练',
        currency: 'exp',
        pricing: 'fixed',
        options: [
          { id: 'atk5', label: '攻击 +5', cost: 30, atk: 5 },
          { id: 'limited_key', label: '蓝钥匙', cost: 20, keys: { blue: 1 }, maxPurchases: 1 },
        ],
      },
    },
    dialogues: {
      ending_choice: {
        id: 'ending_choice',
        npcId: 'npc_princess',
        floor: 1,
        lines: [{ speaker: '公主', speakerNpcId: 'npc_princess', text: '做出抉择吧。' }],
        choices: [
          { id: 'choose_seal', label: '重铸封印', triggerEnding: 'seal' },
          { id: 'choose_dawn', label: '斩断宿命', triggerEnding: 'dawn' },
        ],
      },
    },
    initialPlayer,
  };
}

// =============================================================================
// 1. Base Combat Math & Monster Traits
// =============================================================================

describe('Combat Math Engine (src/core/combat.ts)', () => {
  it('computes normal deterministic combat accurately at Rank 0 (Paladin default & Arcanist baseline)', () => {
    // Rank 0 (power = 25 < 48): ATK 15 vs DEF 5 -> 10 dmg/hit -> 50 HP = 5 rounds -> 4 monster hits
    // Default heroClass is 'paladin' (extraPhysReduce = 2): Monster ATK 20 vs DEF 10 -> 20 - 10 - 2 = 8 dmg/hit -> 32 dmg
    const paladinPreview = calculateCombatPreview(
      makePlayer({ hp: 1000, atk: 15, def: 10 }),
      makeMonster({ hp: 50, atk: 20, def: 5 }),
    );
    expect(paladinPreview.heroClass).toBe('paladin');
    expect(paladinPreview.heroRank).toBe(0);
    expect(paladinPreview.canWin).toBe(true);
    expect(paladinPreview.cannotBreakDef).toBe(false);
    expect(paladinPreview.playerDmgPerHit).toBe(10);
    expect(paladinPreview.appliedPhysReduce).toBe(2);
    expect(paladinPreview.monsterDmgPerHit).toBe(8);
    expect(paladinPreview.rounds).toBe(5);
    expect(paladinPreview.monsterHits).toBe(4);
    expect(paladinPreview.vampireDrain).toBe(0);
    expect(paladinPreview.damage).toBe(32);
    expect(paladinPreview.postKillHeal).toBe(0);
    expect(paladinPreview.netDamage).toBe(32);
    expect(paladinPreview.severity).toBe('safe');
    expect(formatDamageBadge(paladinPreview)).toBe('32');

    // Arcanist has extraPhysReduce = 0: Monster ATK 20 vs DEF 10 -> 10 dmg/hit -> 40 dmg
    const arcanistPreview = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 15, def: 10 }),
      makeMonster({ hp: 50, atk: 20, def: 5 }),
    );
    expect(arcanistPreview.heroClass).toBe('arcanist');
    expect(arcanistPreview.appliedPhysReduce).toBe(0);
    expect(arcanistPreview.monsterDmgPerHit).toBe(10);
    expect(arcanistPreview.damage).toBe(40);
    expect(formatDamageBadge(arcanistPreview)).toBe('40');
  });

  it('handles zero-damage win (either high DEF or 1-shot kill)', () => {
    const highDef = calculateCombatPreview(
      makePlayer({ hp: 500, atk: 17, def: 26 }), // power = 43 (Rank 0)
      makeMonster({ hp: 100, atk: 25, def: 5 }),
    );
    expect(highDef.canWin).toBe(true);
    expect(highDef.damage).toBe(0);
    expect(highDef.severity).toBe('zero');
    expect(highDef.nextAtkThreshold).toBeNull();
    expect(highDef.nextDefThreshold).toBeNull();
    expect(formatDamageBadge(highDef)).toBe('0');

    const oneShot = calculateCombatPreview(
      makePlayer({ hp: 500, atk: 45, def: 0 }), // power = 45 (Rank 0)
      makeMonster({ hp: 40, atk: 999, def: 5 }),
    );
    expect(oneShot.canWin).toBe(true);
    expect(oneShot.rounds).toBe(1);
    expect(oneShot.monsterHits).toBe(0);
    expect(oneShot.damage).toBe(0);
    expect(oneShot.severity).toBe('zero');
  });

  it('blocks unbreakable defense (dmgToMonster <= 0) as fatal with exact needAtkToBreak', () => {
    const equalDef = calculateCombatPreview(
      makePlayer({ hp: 2000, atk: 20, def: 10 }),
      makeMonster({ hp: 50, atk: 15, def: 20 }),
    );
    expect(equalDef.canWin).toBe(false);
    expect(equalDef.cannotBreakDef).toBe(true);
    expect(equalDef.damage).toBe(Infinity);
    expect(equalDef.netDamage).toBe(Infinity);
    expect(equalDef.rounds).toBe(Infinity);
    expect(equalDef.needAtkToBreak).toBe(1);
    expect(equalDef.severity).toBe('fatal');
    expect(formatDamageBadge(equalDef)).toBe('∞');
    expect(getCombatBlockedReason(equalDef, makeMonster({ name: '铁壳怪', def: 20 }))).toContain('+1');

    const higherDef = calculateCombatPreview(
      makePlayer({ hp: 2000, atk: 12, def: 10 }),
      makeMonster({ hp: 50, atk: 15, def: 25 }),
    );
    expect(higherDef.cannotBreakDef).toBe(true);
    expect(higherDef.needAtkToBreak).toBe(14);
  });

  it('classifies severity bands accurately (<25% safe, 25%-74% warn, >=75% danger, >=hp fatal)', () => {
    // Player HP = 100, Rank 0 (power=20), Arcanist (extraPhysReduce = 0). Monster hits = 1 (rounds=2, atk=10+dmg, def=0)
    const m = (dmg: number) =>
      makeMonster({ hp: 20, atk: 10 + dmg, def: 0 });
    const p = makePlayer({ heroClass: 'arcanist', hp: 100, atk: 10, def: 10 }); // 2 rounds -> 1 monster hit

    expect(calculateCombatPreview(p, m(0)).severity).toBe('zero');
    expect(calculateCombatPreview(p, m(24)).severity).toBe('safe');
    expect(calculateCombatPreview(p, m(25)).severity).toBe('warn');
    expect(calculateCombatPreview(p, m(74)).severity).toBe('warn');
    expect(calculateCombatPreview(p, m(75)).severity).toBe('danger');
    expect(calculateCombatPreview(p, m(99)).severity).toBe('danger');
    expect(calculateCombatPreview(p, m(99)).canWin).toBe(true);

    // Exactly equal to player HP is fatal (player must survive with >= 1 HP)
    const exactDeath = calculateCombatPreview(p, m(100));
    expect(exactDeath.canWin).toBe(false);
    expect(exactDeath.severity).toBe('fatal');
    expect(exactDeath.needHpToSurvive).toBe(1);
    expect(formatDamageBadge(exactDeath)).toBe('💀');
  });

  it('applies first_strike (hits = rounds, even on 1-shot kill)', () => {
    // Paladin default (-2 phys reduce): playerDmg = 20 -> 2 rounds -> first_strike = 2 hits * (30 - 10 - 2 = 18) = 36
    const p = makePlayer({ hp: 1000, atk: 25, def: 10 }); // power = 35 (Rank 0)
    const m = makeMonster({ hp: 40, atk: 30, def: 5, traits: ['first_strike'] });
    const preview = calculateCombatPreview(p, m);
    expect(preview.rounds).toBe(2);
    expect(preview.monsterHits).toBe(2);
    expect(preview.damage).toBe(36);

    // Even when 1-shotting at Rank 0 (atk 45 + def 2 = 47 < 48), first_strike still lands 1 hit (30 - 2 - 2 = 26 for Paladin, 28 for Arcanist)
    const oneShotArcanist = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 45, def: 2 }),
      m,
    );
    expect(oneShotArcanist.heroRank).toBe(0);
    expect(oneShotArcanist.rounds).toBe(1);
    expect(oneShotArcanist.monsterHits).toBe(1);
    expect(oneShotArcanist.damage).toBe(28);
    expect(oneShotArcanist.nextAtkThreshold).toBeNull();
  });

  it('applies double_hit (doubles monster hit count)', () => {
    // Paladin default (-2 phys reduce): playerDmg = 15 -> 3 rounds -> baseHits = 2 -> double_hit = 4 hits * (25 - 10 - 2 = 13) = 52
    const p = makePlayer({ hp: 1000, atk: 20, def: 10 }); // power = 30 (Rank 0)
    const m = makeMonster({ hp: 45, atk: 25, def: 5, traits: ['double_hit'] });
    const preview = calculateCombatPreview(p, m);
    expect(preview.rounds).toBe(3);
    expect(preview.monsterHits).toBe(4);
    expect(preview.damage).toBe(52);
  });

  it('applies magic (ignores DEF and physDmgReduce for Paladin/Berserker, with null nextDefThreshold)', () => {
    // Rank 0 Paladin case (power = 45 < 48): ignores DEF and Paladin's extraPhysReduce = 2
    const p0 = makePlayer({ heroClass: 'paladin', hp: 1000, atk: 20, def: 25 });
    const m = makeMonster({ hp: 45, atk: 35, def: 5, traits: ['magic'] });
    // 3 rounds -> 2 hits * 35 = 70 regardless of 25 DEF
    const prev0 = calculateCombatPreview(p0, m);
    expect(prev0.monsterDmgPerHit).toBe(35);
    expect(prev0.appliedPhysReduce).toBe(0);
    expect(prev0.magicMitigated).toBe(0);
    expect(prev0.damage).toBe(70);
    expect(prev0.nextDefThreshold).toBeNull();

    // Rank 5 high-DEF Paladin case: STILL ignores both 500 DEF and Rank 5+Paladin physDmgReduce=12!
    const p5 = makePlayer({ heroClass: 'paladin', hp: 2000, atk: 300, def: 500, sword: 'sword_ember' });
    const mHigh = makeMonster({ hp: 1000, atk: 120, def: 100, traits: ['magic'] });
    const prev5 = calculateCombatPreview(p5, mHigh);
    expect(prev5.heroRank).toBe(5);
    expect(prev5.appliedPhysReduce).toBe(0);
    expect(prev5.magicMitigated).toBe(0);
    expect(prev5.monsterDmgPerHit).toBe(120);
    expect(prev5.nextDefThreshold).toBeNull();
  });

  it('applies vampire (drains floor(hp * rate) before turns, default 0.25 and custom rate)', () => {
    // Rank 0 1-shot vampire: 0 turn hits, still drains floor(1001 * 0.25) = 250
    const p0 = makePlayer({ hp: 1001, atk: 45, def: 2 }); // power 47 -> Rank 0
    const mDefault = makeMonster({ hp: 30, atk: 40, def: 10, traits: ['vampire'] });
    const prevDefault = calculateCombatPreview(p0, mDefault);
    expect(prevDefault.vampireDrain).toBe(250);
    expect(prevDefault.damage).toBe(250);
    expect(prevDefault.canWin).toBe(true);

    // Custom vampire rate at Rank 0 (Arcanist baseline, atk 30, def 10 -> power 40):
    // playerDmg = 20 -> 2 rounds -> 1 hit * (35 - 10 = 25) + floor(1001 * 0.3 = 300) = 325
    const pCustom = makePlayer({ heroClass: 'arcanist', hp: 1001, atk: 30, def: 10 });
    const mCustom = makeMonster({
      hp: 40,
      atk: 35,
      def: 10,
      traits: ['vampire'],
      vampireRate: 0.3,
    });
    const prevCustom = calculateCombatPreview(pCustom, mCustom);
    expect(prevCustom.heroRank).toBe(0);
    expect(prevCustom.vampireDrain).toBe(300);
    expect(prevCustom.damage).toBe(325);
  });

  it('applies combined traits: first_strike + double_hit and undead + vampire', () => {
    // Arcanist baseline (extraPhysReduce = 0): rounds = 3 -> baseHits = 3 -> double_hit = 6 hits * 15 = 90
    const combo = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 20, def: 10 }), // Rank 0
      makeMonster({
        hp: 45,
        atk: 25,
        def: 5,
        traits: ['first_strike', 'double_hit'],
      }),
    );
    expect(combo.rounds).toBe(3);
    expect(combo.monsterHits).toBe(6);
    expect(combo.damage).toBe(90);

    // Paladin default (-2 phys reduce): 6 hits * 13 = 78
    const comboPaladin = calculateCombatPreview(
      makePlayer({ heroClass: 'paladin', hp: 1000, atk: 20, def: 10 }),
      makeMonster({
        hp: 45,
        atk: 25,
        def: 5,
        traits: ['first_strike', 'double_hit'],
      }),
    );
    expect(comboPaladin.damage).toBe(78);

    // Rank 0 (atk 30 + def 15 = 45 < 48), Arcanist baseline
    const vampireUndeadNoCross = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 800, atk: 30, def: 15, hasSilverCross: false }),
      makeMonster({
        hp: 120,
        atk: 45,
        def: 10,
        traits: ['vampire'],
        tags: ['undead'],
      }),
    );
    // dmg=20 -> 6 rounds -> 5 hits * 30 = 150 + floor(800*0.25)=200 -> 350
    expect(vampireUndeadNoCross.heroRank).toBe(0);
    expect(vampireUndeadNoCross.damage).toBe(350);

    const vampireUndeadWithCross = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 800, atk: 30, def: 15, hasSilverCross: true }),
      makeMonster({
        hp: 120,
        atk: 45,
        def: 10,
        traits: ['vampire'],
        tags: ['undead'],
      }),
    );
    // dmg=40 -> 3 rounds -> 2 hits * 30 = 60 + 200 -> 260
    expect(vampireUndeadWithCross.hasCrossBonus).toBe(true);
    expect(vampireUndeadWithCross.playerDmgPerHit).toBe(40);
    expect(vampireUndeadWithCross.rounds).toBe(3);
    expect(vampireUndeadWithCross.damage).toBe(260);
  });

  it('silver_cross doubles effective damage vs undead/demon and does NOT affect normal monsters', () => {
    const baseP = makePlayer({ hp: 1000, atk: 25, def: 10, hasSilverCross: false });
    const crossP = makePlayer({ hp: 1000, atk: 25, def: 10, hasSilverCross: true });

    const normalM = makeMonster({ hp: 100, atk: 20, def: 15, tags: [] });
    const undeadM = makeMonster({ hp: 100, atk: 20, def: 15, tags: ['undead'] });
    const demonM = makeMonster({ hp: 100, atk: 20, def: 15, tags: ['demon'] });

    expect(calculateCombatPreview(crossP, normalM).hasCrossBonus).toBe(false);
    expect(calculateCombatPreview(crossP, normalM).playerDmgPerHit).toBe(10);
    expect(calculateCombatPreview(crossP, normalM).damage).toBe(
      calculateCombatPreview(baseP, normalM).damage,
    );

    expect(calculateCombatPreview(baseP, undeadM).playerDmgPerHit).toBe(10);
    expect(calculateCombatPreview(crossP, undeadM).hasCrossBonus).toBe(true);
    expect(calculateCombatPreview(crossP, undeadM).playerDmgPerHit).toBe(20);
    expect(calculateCombatPreview(crossP, undeadM).rounds).toBe(5);

    expect(calculateCombatPreview(baseP, demonM).playerDmgPerHit).toBe(10);
    expect(calculateCombatPreview(crossP, demonM).hasCrossBonus).toBe(true);
    expect(calculateCombatPreview(crossP, demonM).playerDmgPerHit).toBe(20);
    expect(calculateCombatPreview(crossP, demonM).rounds).toBe(5);

    // Still cannot break defense if player.atk <= monster.def even with silver_cross
    const unbreakableUndead = calculateCombatPreview(
      makePlayer({ hp: 1000, atk: 15, def: 10, hasSilverCross: true }),
      undeadM,
    );
    expect(unbreakableUndead.cannotBreakDef).toBe(true);
    expect(unbreakableUndead.playerDmgPerHit).toBe(0);
  });

  it('computes calculateHolyWaterHeal accurately with floor of 600', () => {
    expect(calculateHolyWaterHeal({ atk: 10, def: 10 })).toBe(600);
    expect(calculateHolyWaterHeal({ atk: 50, def: 50 })).toBe(600);
    expect(calculateHolyWaterHeal({ atk: 120, def: 100 })).toBe(1320);
  });
});

// =============================================================================
// 2. 6-Stage Hero Progression & Ascension Perks
// =============================================================================

describe('6-Stage Hero Progression & Ascension System', () => {
  it('computes explicit Hero Level smoothly across stat milestones', () => {
    expect(computeHeroLevel({ atk: 5, def: 5 })).toBe(1); // below 20 clamps to Lv.1
    expect(computeHeroLevel({ atk: 10, def: 10 })).toBe(1); // start power=20 -> Lv.1
    expect(computeHeroLevel({ atk: 23, def: 20 })).toBe(1); // power=43 -> Lv.1
    expect(computeHeroLevel({ atk: 24, def: 20 })).toBe(2); // power=44 -> Lv.2
    expect(computeHeroLevel({ atk: 34, def: 34 })).toBe(3); // power=68 -> Lv.3
    expect(computeHeroLevel({ atk: 500, def: 500 })).toBe(41); // power=1000 -> Lv.41
  });

  it('computes Hero Rank via both power-sum thresholds and gear-tier triggers', () => {
    expect(HERO_RANKS).toHaveLength(6);

    // Pure power-sum triggers (no sword/shield)
    expect(computeHeroRank({ atk: 10, def: 10 })).toBe(0);
    expect(computeHeroRank({ atk: 27, def: 20 })).toBe(0); // 47
    expect(computeHeroRank({ atk: 28, def: 20 })).toBe(1); // 48
    expect(computeHeroRank({ atk: 59, def: 50 })).toBe(1); // 109
    expect(computeHeroRank({ atk: 60, def: 50 })).toBe(2); // 110
    expect(computeHeroRank({ atk: 139, def: 100 })).toBe(2); // 239
    expect(computeHeroRank({ atk: 140, def: 100 })).toBe(3); // 240
    expect(computeHeroRank({ atk: 259, def: 200 })).toBe(3); // 459
    expect(computeHeroRank({ atk: 260, def: 200 })).toBe(4); // 460
    expect(computeHeroRank({ atk: 459, def: 300 })).toBe(4); // 759
    expect(computeHeroRank({ atk: 460, def: 300 })).toBe(5); // 760
    expect(computeHeroRank({ atk: 900, def: 900 })).toBe(5);

    // Pure gear-tier triggers (even with low power = 20)
    expect(getEquipTier(null)).toBe(0);
    expect(getEquipTier('sword_iron')).toBe(1);
    expect(getEquipTier('shield_silver')).toBe(2);
    expect(getEquipTier('sword_knight')).toBe(3);
    expect(getEquipTier('shield_holy')).toBe(4);
    expect(getEquipTier('sword_ember')).toBe(5);

    expect(computeHeroRank({ atk: 10, def: 10, sword: 'sword_iron' })).toBe(1);
    expect(computeHeroRank({ atk: 10, def: 10, shield: 'shield_silver' })).toBe(2);
    expect(computeHeroRank({ atk: 10, def: 10, sword: 'sword_knight' })).toBe(3);
    expect(computeHeroRank({ atk: 10, def: 10, shield: 'shield_holy' })).toBe(4);
    expect(computeHeroRank({ atk: 10, def: 10, sword: 'sword_ember' })).toBe(5);

    // Takes max(gearTier, powerRank)
    expect(computeHeroRank({ atk: 120, def: 120, sword: 'sword_iron' })).toBe(3);
    expect(computeHeroRank({ atk: 20, def: 20, shield: 'shield_holy' })).toBe(4);
  });

  it('computes getNextHeroRankProgress accurately for Ranks 0..5', () => {
    const p0 = getNextHeroRankProgress({ atk: 12, def: 12 }); // power=24, Rank 0 -> next 48
    expect(p0.currentRank).toBe(0);
    expect(p0.nextRankDef?.rank).toBe(1);
    expect(p0.currentPower).toBe(24);
    expect(p0.targetPower).toBe(48);
    expect(p0.progressRatio).toBeCloseTo(0.5, 5);

    // Gear-elevated Rank 2 with power=55 -> next Rank 3 targetPower=240
    const p2 = getNextHeroRankProgress({ atk: 30, def: 25, sword: 'sword_silver' });
    expect(p2.currentRank).toBe(2);
    expect(p2.nextRankDef?.rank).toBe(3);
    expect(p2.currentPower).toBe(55);
    expect(p2.targetPower).toBe(240);
    expect(p2.progressRatio).toBeCloseTo(55 / 240, 5);

    // Rank 5 max
    const p5 = getNextHeroRankProgress({ atk: 400, def: 400, sword: 'sword_ember' });
    expect(p5.currentRank).toBe(5);
    expect(p5.nextRankDef).toBeNull();
    expect(p5.progressRatio).toBe(1);
  });

  it('applies all 6 HERO_RANKS perks deterministically (flatBonusDmg, physDmgReduce, postKillHeal) for Paladin & Arcanist', () => {
    const expectedPerks: Array<{
      rank: HeroRank;
      sword: ItemId | null;
      flatBonusDmg: number;
      physDmgReduce: number;
      postKillHeal: number;
    }> = [
      { rank: 0, sword: null, flatBonusDmg: 0, physDmgReduce: 0, postKillHeal: 0 },
      { rank: 1, sword: 'sword_iron', flatBonusDmg: 0, physDmgReduce: 1, postKillHeal: 0 },
      { rank: 2, sword: 'sword_silver', flatBonusDmg: 4, physDmgReduce: 1, postKillHeal: 0 },
      { rank: 3, sword: 'sword_knight', flatBonusDmg: 4, physDmgReduce: 2, postKillHeal: 35 },
      { rank: 4, sword: 'sword_holy', flatBonusDmg: 8, physDmgReduce: 5, postKillHeal: 80 },
      { rank: 5, sword: 'sword_ember', flatBonusDmg: 25, physDmgReduce: 10, postKillHeal: 150 },
    ];

    const mPhys = makeMonster({ hp: 200, atk: 50, def: 10, traits: [], tags: [] });
    const mMagic = makeMonster({ hp: 200, atk: 50, def: 10, traits: ['magic'], tags: [] });
    const mUnbreakable = makeMonster({ hp: 200, atk: 50, def: 20, traits: [], tags: [] });

    for (const spec of expectedPerks) {
      // A. Paladin (default class: extraPhysReduce = 2, postKillHealMult = 1.25)
      const pPal = makePlayer({ heroClass: 'paladin', hp: 2000, atk: 20, def: 15, sword: spec.sword });
      const palHeal = Math.round(spec.postKillHeal * 1.25);

      const prevPalPhys = calculateCombatPreview(pPal, mPhys);
      expect(prevPalPhys.heroRank).toBe(spec.rank);
      expect(prevPalPhys.appliedBonusDmg).toBe(spec.flatBonusDmg);
      expect(prevPalPhys.appliedPhysReduce).toBe(spec.physDmgReduce + 2);
      expect(prevPalPhys.playerDmgPerHit).toBe(10 + spec.flatBonusDmg);
      expect(prevPalPhys.monsterDmgPerHit).toBe(35 - (spec.physDmgReduce + 2));
      expect(prevPalPhys.postKillHeal).toBe(palHeal);
      expect(prevPalPhys.netDamage).toBe(prevPalPhys.damage - palHeal);

      // Magic monster: Paladin physDmgReduce is strictly 0, magicMitigated is 0, flatBonusDmg still applies
      const prevPalMagic = calculateCombatPreview(pPal, mMagic);
      expect(prevPalMagic.appliedPhysReduce).toBe(0);
      expect(prevPalMagic.magicMitigated).toBe(0);
      expect(prevPalMagic.monsterDmgPerHit).toBe(50);
      expect(prevPalMagic.playerDmgPerHit).toBe(10 + spec.flatBonusDmg);

      // B. Arcanist (extraPhysReduce = 0, postKillHealMult = 1): verifies exact raw rank perks on physical monster
      const pArc = makePlayer({ heroClass: 'arcanist', hp: 2000, atk: 20, def: 15, sword: spec.sword });
      const prevArcPhys = calculateCombatPreview(pArc, mPhys);
      expect(prevArcPhys.heroRank).toBe(spec.rank);
      expect(prevArcPhys.appliedBonusDmg).toBe(spec.flatBonusDmg);
      expect(prevArcPhys.appliedPhysReduce).toBe(spec.physDmgReduce);
      expect(prevArcPhys.playerDmgPerHit).toBe(10 + spec.flatBonusDmg);
      expect(prevArcPhys.monsterDmgPerHit).toBe(35 - spec.physDmgReduce);
      expect(prevArcPhys.postKillHeal).toBe(spec.postKillHeal);
      expect(prevArcPhys.netDamage).toBe(prevArcPhys.damage - spec.postKillHeal);

      // Unbreakable DEF: flatBonusDmg MUST NOT allow breaking DEF when atk <= monster.def!
      const prevUnbreak = calculateCombatPreview(pPal, mUnbreakable);
      expect(prevUnbreak.cannotBreakDef).toBe(true);
      expect(prevUnbreak.canWin).toBe(false);
      expect(prevUnbreak.appliedBonusDmg).toBe(0);
      expect(prevUnbreak.playerDmgPerHit).toBe(0);
      expect(prevUnbreak.postKillHeal).toBe(0);
    }

    // 4. postKillHeal MUST NOT save player from fatal combat (canWin strictly requires player.hp > damage)
    // Rank 5 Arcanist has postKillHeal = 150, physDmgReduce = 10, flatBonusDmg = 25.
    // Player HP = 100, atk = 20, def = 10, sword_ember.
    // Monster hp = 70 -> playerDmg = 10 + 25 = 35 -> 2 rounds -> 1 hit.
    // Monster atk = 120 -> monsterDmg = 120 - 10 - 10 = 100 === player.hp -> FATAL despite +150 postKillHeal!
    const fatalDespiteHeal = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 100, atk: 20, def: 10, sword: 'sword_ember' }),
      makeMonster({ hp: 70, atk: 120, def: 10 }),
    );
    expect(fatalDespiteHeal.heroRank).toBe(5);
    expect(fatalDespiteHeal.damage).toBe(100);
    expect(fatalDespiteHeal.canWin).toBe(false);
    expect(fatalDespiteHeal.postKillHeal).toBe(0);

    // With 101 HP, player survives with 1 HP and THEN heals +150 (netDamage = -50)!
    const surviveAndHeal = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 101, atk: 20, def: 10, sword: 'sword_ember' }),
      makeMonster({ hp: 70, atk: 120, def: 10 }),
    );
    expect(surviveAndHeal.canWin).toBe(true);
    expect(surviveAndHeal.damage).toBe(100);
    expect(surviveAndHeal.postKillHeal).toBe(150);
    expect(surviveAndHeal.netDamage).toBe(-50);
  });

  it('computes exact nextAtkThreshold and nextDefThreshold across Rank bonuses, Silver Cross, and rank-boundary crossings', () => {
    const cases: Array<{ label: string; player: CombatPlayerStats; monster: MonsterDef }> = [
      {
        label: 'Rank 0 normal',
        player: makePlayer({ hp: 1000, atk: 18, def: 10 }),
        monster: makeMonster({ hp: 100, atk: 30, def: 8 }),
      },
      {
        label: 'Rank 0 first_strike + double_hit',
        player: makePlayer({ hp: 1000, atk: 25, def: 12 }),
        monster: makeMonster({ hp: 185, atk: 42, def: 10, traits: ['first_strike', 'double_hit'] }),
      },
      {
        label: 'Rank 2 silver_cross + undead + vampire',
        player: makePlayer({ hp: 1500, atk: 60, def: 50, hasSilverCross: true, sword: 'sword_silver' }),
        monster: makeMonster({ hp: 620, atk: 120, def: 30, traits: ['vampire'], tags: ['undead'] }),
      },
      {
        label: 'Rank 4 silver_cross + demon + magic',
        player: makePlayer({ hp: 3000, atk: 260, def: 210, hasSilverCross: true, sword: 'sword_holy' }),
        monster: makeMonster({ hp: 1900, atk: 160, def: 180, traits: ['magic'], tags: ['demon'] }),
      },
      {
        label: 'Crosses Rank 1 -> Rank 2 power boundary (109 -> 110) via +ATK',
        player: makePlayer({ hp: 2000, atk: 49, def: 60 }), // power=109 (Rank 1)
        monster: makeMonster({ hp: 310, atk: 100, def: 20 }), // dmg=29 -> 11 rounds; +1 ATK -> Rank 2 (+4 bonus) -> dmg=34 -> 10 rounds!
      },
      {
        label: 'Crosses Rank 3 -> Rank 4 power boundary (459 -> 460) via +ATK & +1 DEF',
        player: makePlayer({ hp: 4000, atk: 200, def: 259 }), // power=459 (Rank 3, bonus=4, reduce=2)
        monster: makeMonster({ hp: 970, atk: 310, def: 100 }), // dmg=104 -> 10 rounds; +1 ATK -> Rank 4 (bonus=8, reduce=5) -> dmg=109 -> 9 rounds!
      },
      {
        label: 'Crosses Rank 4 -> Rank 5 power boundary (758 -> 760) with Silver Cross',
        player: makePlayer({ hp: 6000, atk: 400, def: 358, hasSilverCross: true }), // power=758 (Rank 4)
        monster: makeMonster({ hp: 3200, atk: 440, def: 250, tags: ['demon'] }), // base=150*2+8=308 -> 11 rounds; +2 ATK -> Rank 5 (+25 bonus) -> 152*2+25=329 -> 10 rounds!
      },
    ];

    for (const { label, player, monster } of cases) {
      const base = calculateCombatPreview(player, monster);
      expect(base.nextAtkThreshold, `${label}: expected non-null nextAtkThreshold`).not.toBeNull();
      const { needAtk, savedHp } = base.nextAtkThreshold!;
      expect(needAtk, `${label}: needAtk > 0`).toBeGreaterThan(0);
      expect(savedHp, `${label}: savedHp > 0`).toBeGreaterThan(0);

      // Adding exactly needAtk reduces rounds AND saves EXACTLY savedHp
      const boosted = calculateCombatPreview({ ...player, atk: player.atk + needAtk }, monster);
      expect(boosted.rounds, `${label}: rounds decreased`).toBeLessThan(base.rounds);
      expect(base.damage - boosted.damage, `${label}: exact savedHp`).toBe(savedHp);

      // Adding needAtk - 1 must NOT reduce rounds (minimal threshold!)
      if (needAtk > 1) {
        const subThreshold = calculateCombatPreview(
          { ...player, atk: player.atk + needAtk - 1 },
          monster,
        );
        expect(subThreshold.rounds, `${label}: needAtk must be minimal`).toBe(base.rounds);
      }

      // Verify nextDefThreshold
      if (monster.traits.includes('magic')) {
        expect(base.nextDefThreshold, `${label}: magic null nextDefThreshold`).toBeNull();
      } else if (base.monsterDmgPerHit > 0 && base.monsterHits > 0) {
        expect(base.nextDefThreshold, `${label}: non-null nextDefThreshold`).not.toBeNull();
        const { needDef, savedHp: defSaved } = base.nextDefThreshold!;
        const boostedDef = calculateCombatPreview({ ...player, def: player.def + needDef }, monster);
        expect(base.damage - boostedDef.damage, `${label}: exact DEF savedHp`).toBe(defSaved);
      }
    }
  });
});

// =============================================================================
// 3. GameEngine Mechanics, Ascension Events, Undo & Legacy Save Compat
// =============================================================================

describe('GameEngine Mechanics (src/core/gameEngine.ts & saveManager.ts)', () => {
  it('intercepts fatal / unbreakable monster bumps without modifying HP or steps', () => {
    const engine = new GameEngine(createSandboxContent(), {
      saveManager: new SaveManager(createMemoryStorage()),
    });
    const before = engine.getState().player.hp;
    const stepsBefore = engine.getState().steps;

    const res = engine.move('left');
    expect(res.ok).toBe(false);
    expect(res.events.some((e) => e.type === 'combat_blocked')).toBe(true);
    expect(engine.getState().player.hp).toBe(before);
    expect(engine.getState().steps).toBe(stepsBefore);
    expect(engine.getState().playerPos).toEqual({ x: 5, y: 5 });
    expect(engine.getCell(4, 5)?.monsterId).toBe('obsidian_golem');
    expect(engine.canUndo()).toBe(false);
  });

  it('executes winnable combat in-place, applies postKillHeal, emits cross_strike FX, and Undo restores exact state', () => {
    // Rank 3 Paladin (default) with Silver Cross fighting undead skeleton
    // Rank 3 base postKillHeal = 35 -> Paladin +25% => Math.round(35 * 1.25) = 44
    const content = createSandboxContent({
      hp: 500,
      atk: 25,
      def: 15,
      sword: 'sword_knight', // Rank 3 -> flatBonusDmg 4, physDmgReduce 2 (+2 Paladin), postKillHeal 44
      hasSilverCross: true,
    });
    content.floors[0].grid[5][6] = { tile: 'floor', monsterId: 'skeleton' };

    const engine = new GameEngine(content, {
      saveManager: new SaveManager(createMemoryStorage()),
    });
    expect(engine.getHeroClass()).toBe('paladin');
    expect(engine.getHeroRank()).toBe(3);

    const preview = engine.getCombatPreview('skeleton');
    expect(preview.canWin).toBe(true);
    expect(preview.hasCrossBonus).toBe(true);
    expect(preview.postKillHeal).toBe(44);

    const hpBefore = engine.getState().player.hp;
    const fightRes = engine.move('right');
    expect(fightRes.ok).toBe(true);

    const winEvt = fightRes.events.find((e) => e.type === 'combat_win');
    expect(winEvt?.type === 'combat_win' && winEvt.heroClass).toBe('paladin');
    expect(winEvt?.type === 'combat_win' && winEvt.heroRank).toBe(3);
    expect(winEvt?.type === 'combat_win' && winEvt.hasCrossBonus).toBe(true);
    expect(winEvt?.type === 'combat_win' && winEvt.postKillHeal).toBe(44);

    const fxEvt = fightRes.events.find((e) => e.type === 'visual_fx');
    expect(fxEvt?.type === 'visual_fx' && fxEvt.fx.sfx).toBe('cross_strike');
    expect(fxEvt?.type === 'visual_fx' && fxEvt.fx.heroRank).toBe(3);

    // HP updated with both damage and postKillHeal
    expect(engine.getState().player.hp).toBe(hpBefore - preview.damage + preview.postKillHeal);
    expect(engine.getCell(6, 5)?.monsterId).toBeUndefined();
    expect(engine.getState().playerPos).toEqual({ x: 5, y: 5 });

    // Undo restores exact prior state including HP and monster
    expect(engine.canUndo()).toBe(true);
    const undoRes = engine.undo();
    expect(undoRes.ok).toBe(true);
    expect(engine.getState().player.hp).toBe(hpBefore);
    expect(engine.getState().steps).toBe(0);
    expect(engine.getCell(6, 5)?.monsterId).toBe('skeleton');
  });

  it('emits rank_up and level_up events on gear/shop upgrades and reverts cleanly on undo()', () => {
    const content = createSandboxContent({ hp: 1000, atk: 10, def: 10, gold: 100 });
    const g = content.floors[0].grid;
    g[5][6] = { tile: 'floor', itemId: 'sword_iron' }; // +10 ATK -> Rank 0 -> 1 (power 30, Lv.1)
    g[5][7] = { tile: 'floor', itemId: 'sword_knight' }; // +40 ATK -> power 70, Rank 1 -> 3, Lv.1 -> 3!
    g[4][5] = { tile: 'floor', npcId: 'npc_altar_1' };

    const engine = new GameEngine(content, {
      saveManager: new SaveManager(createMemoryStorage()),
    });
    expect(engine.getHeroRank()).toBe(0);
    expect(engine.getHeroLevel()).toBe(1);
    expect(engine.getState().highestRankReached).toBe(0);
    expect(engine.getState().highestLevelReached).toBe(1);

    // Step 1: pick up sword_iron -> triggers rank_up (0 -> 1), still Lv.1
    const r1 = engine.move('right');
    expect(r1.ok).toBe(true);
    const rankEvt1 = r1.events.find((e) => e.type === 'rank_up');
    expect(rankEvt1).toBeDefined();
    if (rankEvt1?.type === 'rank_up') {
      expect(rankEvt1.fromRank).toBe(0);
      expect(rankEvt1.toRank).toBe(1);
      expect(rankEvt1.rankDef.title).toBe('铁壁守卫');
    }
    expect(
      r1.events.some(
        (e) =>
          e.type === 'visual_fx' &&
          e.fx.sfx === 'rank_up' &&
          e.fx.specialFx?.type === 'rank_ascension' &&
          e.fx.specialFx.rank === 1,
      ),
    ).toBe(true);
    expect(engine.getHeroRank()).toBe(1);
    expect(engine.getState().highestRankReached).toBe(1);

    // Step 2: pick up sword_knight -> triggers BOTH level_up (1 -> 3) AND rank_up (1 -> 3)
    const r2 = engine.move('right');
    expect(r2.ok).toBe(true);
    const lvlEvt2 = r2.events.find((e) => e.type === 'level_up');
    const rankEvt2 = r2.events.find((e) => e.type === 'rank_up');
    expect(lvlEvt2?.type === 'level_up' && lvlEvt2.fromLevel).toBe(1);
    expect(lvlEvt2?.type === 'level_up' && lvlEvt2.toLevel).toBe(3);
    expect(rankEvt2?.type === 'rank_up' && rankEvt2.fromRank).toBe(1);
    expect(rankEvt2?.type === 'rank_up' && rankEvt2.toRank).toBe(3);
    expect(engine.getHeroRank()).toBe(3);
    expect(engine.getHeroLevel()).toBe(3);

    // Undo Step 2 -> reverts highestRankReached & highestLevelReached cleanly back to 1 & 1!
    expect(engine.undo().ok).toBe(true);
    expect(engine.getHeroRank()).toBe(1);
    expect(engine.getHeroLevel()).toBe(1);
    expect(engine.getState().highestRankReached).toBe(1);
    expect(engine.getState().highestLevelReached).toBe(1);

    // Re-picking up sword_knight emits level_up & rank_up again cleanly!
    const r2Again = engine.move('right');
    expect(r2Again.events.some((e) => e.type === 'level_up')).toBe(true);
    expect(r2Again.events.some((e) => e.type === 'rank_up')).toBe(true);

    // Undo twice back to start, bump altar, buy mega_atk (+30 ATK -> power=50 -> Rank 1 & Lv.2)
    engine.undo();
    engine.undo();
    expect(engine.getHeroRank()).toBe(0);
    expect(engine.getHeroLevel()).toBe(1);

    engine.move('up'); // open altar_1
    const shopRes = engine.buyShopOption('altar_1', 'mega_atk');
    expect(shopRes.ok).toBe(true);
    expect(shopRes.events.some((e) => e.type === 'level_up')).toBe(true);
    expect(shopRes.events.some((e) => e.type === 'rank_up')).toBe(true);
    expect(engine.getHeroRank()).toBe(1);
    expect(engine.getHeroLevel()).toBe(2);
    expect(engine.getNextRankProgress().currentRank).toBe(1);
  });

  it('reveals fair wall_cracked on bump, counts secret discovery, and lets player walk through', () => {
    const engine = new GameEngine(createSandboxContent(), {
      saveManager: new SaveManager(createMemoryStorage()),
    });
    expect(engine.getState().totalSecrets).toBe(1);
    expect(engine.getState().discoveredSecrets).toEqual([]);

    const reveal = engine.move('up');
    expect(reveal.ok).toBe(true);
    expect(reveal.events.some((e) => e.type === 'secret_revealed')).toBe(true);
    expect(engine.getCell(5, 4)?.tile).toBe('floor');
    expect(engine.getState().discoveredSecrets).toEqual(['f1_secret_1']);
    expect(engine.getState().playerPos).toEqual({ x: 5, y: 5 });

    expect(engine.move('up').ok).toBe(true);
    expect(engine.getState().playerPos).toEqual({ x: 5, y: 4 });
    expect(engine.move('up').ok).toBe(true);
    expect(engine.getState().playerPos).toEqual({ x: 5, y: 3 });
    expect(engine.getState().player.atk).toBe(DEFAULT_INITIAL_PLAYER.atk + 3);

    engine.undo();
    engine.undo();
    engine.undo();
    expect(engine.getCell(5, 4)?.tile).toBe('wall_cracked');
    expect(engine.getState().discoveredSecrets).toEqual([]);
  });

  it('breaks wall_sealed with Pickaxe and heals with Holy Water', () => {
    const engine = new GameEngine(
      createSandboxContent({ pickaxes: 1, holyWaters: 1, hp: 200, atk: 60, def: 50 }),
      { saveManager: new SaveManager(createMemoryStorage()) },
    );

    const bumpRes = engine.move('down');
    expect(bumpRes.ok).toBe(false);
    expect(engine.getState().playerFacing).toBe('down');
    expect(engine.getState().player.pickaxes).toBe(1);

    const breakRes = engine.usePickaxe();
    expect(breakRes.ok).toBe(true);
    expect(breakRes.events.some((e) => e.type === 'wall_broken')).toBe(true);
    expect(engine.getCell(5, 6)?.tile).toBe('floor');
    expect(engine.getState().player.pickaxes).toBe(0);

    expect(engine.move('down').ok).toBe(true);
    expect(engine.move('down').ok).toBe(true);
    expect(engine.getState().player.hasSilverCross).toBe(true);

    const expectedHeal = calculateHolyWaterHeal(engine.getState().player);
    expect(expectedHeal).toBe(660);
    const healRes = engine.useHolyWater();
    expect(healRes.ok).toBe(true);
    expect(engine.getState().player.hp).toBe(200 + 660);
    expect(engine.getState().player.holyWaters).toBe(0);

    expect(engine.useHolyWater().ok).toBe(false);
  });

  it('applies equipment upgrade deltas without downgrading on weaker swords', () => {
    const content = createSandboxContent();
    const g = content.floors[0].grid;
    g[5][6] = { tile: 'floor', itemId: 'sword_iron' };
    g[5][7] = { tile: 'floor', itemId: 'sword_silver' };
    g[5][8] = { tile: 'floor', itemId: 'sword_iron' };

    const eng = new GameEngine(content, {
      saveManager: new SaveManager(createMemoryStorage()),
    });
    const baseAtk = eng.getState().player.atk;

    eng.move('right');
    expect(eng.getState().player.sword).toBe('sword_iron');
    expect(eng.getState().player.atk).toBe(baseAtk + 10);

    eng.move('right');
    expect(eng.getState().player.sword).toBe('sword_silver');
    expect(eng.getState().player.atk).toBe(baseAtk + 25);

    eng.move('right');
    expect(eng.getState().player.sword).toBe('sword_silver');
    expect(eng.getState().player.atk).toBe(baseAtk + 25);
  });

  it('handles doors, stairs, auto-save on floor entry, and Floor Teleporter', () => {
    const storage = createMemoryStorage();
    const saveManager = new SaveManager(storage);
    const engine = new GameEngine(
      createSandboxContent({ hasTeleporter: true, keys: { yellow: 1, blue: 0, red: 0 } }),
      { saveManager },
    );

    expect(engine.teleportTo(2).ok).toBe(false);

    expect(engine.move('right').ok).toBe(true); // fight slime
    expect(engine.move('right').ok).toBe(true); // move to (6,5)
    expect(engine.move('right').ok).toBe(true); // open yellow door at (7,5)
    expect(engine.getState().player.keys.yellow).toBe(0);
    expect(engine.move('right').ok).toBe(true); // move to (7,5)
    expect(engine.move('right').ok).toBe(true); // step on stairs_up -> 2F

    expect(engine.getState().floor).toBe(2);
    expect(engine.getState().playerPos).toEqual({ x: 3, y: 5 });
    expect(engine.getState().visitedFloors).toEqual([1, 2]);
    expect(saveManager.hasSave('auto_floor')).toBe(true);
    expect(saveManager.load('auto_floor')?.meta.floor).toBe(2);

    const tp1 = engine.teleportTo(1);
    expect(tp1.ok).toBe(true);
    expect(engine.getState().floor).toBe(1);
    expect(engine.getState().playerPos).toEqual({ x: 7, y: 5 });

    const tp2 = engine.teleportTo(2);
    expect(tp2.ok).toBe(true);
    expect(engine.getState().floor).toBe(2);
    expect(engine.getState().playerPos).toEqual({ x: 3, y: 5 });
  });

  it('handles Gold Altar scaling, EXP Elder fixed limits, Boss Special Door unlock, and Dual Endings', () => {
    const content = createSandboxContent({ gold: 60, exp: 50, atk: 30, def: 20 });
    const g = content.floors[0].grid;
    g[4][5] = { tile: 'floor', npcId: 'npc_altar_1' };
    g[6][5] = { tile: 'floor', npcId: 'npc_elder_1' };
    g[5][6] = { tile: 'floor', monsterId: 'boss_skeleton_captain' };
    g[5][7] = { tile: 'door_special', gateFlag: 'defeated_boss_skeleton_captain' };
    g[5][4] = { tile: 'floor', npcId: 'npc_princess' };

    const engine = new GameEngine(content, {
      saveManager: new SaveManager(createMemoryStorage()),
    });

    expect(engine.move('up').ok).toBe(true);
    expect(engine.getActiveShop()?.id).toBe('altar_1');
    expect(engine.getShopOptionCost('altar_1', 'atk')).toBe(20);
    expect(engine.buyShopOption('altar_1', 'atk').ok).toBe(true);
    expect(engine.getState().player.gold).toBe(40);
    expect(engine.getShopOptionCost('altar_1', 'def')).toBe(40);
    expect(engine.buyShopOption('altar_1', 'def').ok).toBe(true);
    expect(engine.getState().player.gold).toBe(0);
    expect(engine.getShopOptionCost('altar_1', 'hp')).toBe(60);
    expect(engine.buyShopOption('altar_1', 'hp').ok).toBe(false);
    engine.closeShop();

    expect(engine.move('down').ok).toBe(true);
    expect(engine.getActiveShop()?.id).toBe('elder_1');
    expect(engine.buyShopOption('elder_1', 'limited_key').ok).toBe(true);
    expect(engine.getState().player.keys.blue).toBe(1);
    expect(engine.buyShopOption('elder_1', 'limited_key').ok).toBe(false);
    expect(engine.buyShopOption('elder_1', 'atk5').ok).toBe(true);
    expect(engine.getState().player.exp).toBe(0);
    engine.closeShop();

    expect(engine.getCell(7, 5)?.tile).toBe('door_special');
    expect(engine.move('right').ok).toBe(true);
    expect(engine.getState().storyFlags['defeated_boss_skeleton_captain']).toBe(true);
    expect(engine.getState().storyFlags['boss_1_cleared']).toBe(true);
    expect(engine.getCell(7, 5)?.tile).toBe('floor');

    const snapshotBeforeEnding = engine.serialize();

    expect(engine.move('left').ok).toBe(true);
    expect(engine.getActiveDialogue()?.id).toBe('ending_choice');
    const sealRes = engine.chooseDialogueOption('choose_seal');
    expect(sealRes.ok).toBe(true);
    expect(engine.getState().ending?.endingId).toBe('seal');
    expect(engine.move('right').ok).toBe(false);

    expect(engine.loadState(snapshotBeforeEnding).ok).toBe(true);
    expect(engine.move('left').ok).toBe(true);
    const dawnRes = engine.chooseDialogueOption('choose_dawn');
    expect(dawnRes.ok).toBe(true);
    expect(engine.getState().ending?.endingId).toBe('dawn');
  });

  it('round-trips manual Save/Load slots and safely migrates legacy saves missing highestRankReached/highestLevelReached', () => {
    const storage = createMemoryStorage();
    const saveManager = new SaveManager(storage);
    const engine = new GameEngine(
      createSandboxContent({ atk: 120, def: 130, sword: 'sword_knight' }), // power=250 -> Rank 3, Lv.10
      { saveManager },
    );

    engine.move('up'); // reveal wall_cracked
    engine.move('right'); // defeat slime_green
    const savedMeta = engine.saveToSlot('slot_1');
    expect(savedMeta.floor).toBe(1);
    expect(engine.listSaveSlots().slot_1?.steps).toBe(2);

    // Strip progression fields to simulate a pre-overhaul legacy save JSON
    const legacyObj = JSON.parse(serializeGameState(engine.getState())) as Record<string, unknown>;
    delete legacyObj.highestRankReached;
    delete legacyObj.highestLevelReached;

    const deserialized = deserializeGameState(JSON.stringify(legacyObj));
    expect(deserialized).not.toBeNull();
    expect(deserialized?.highestRankReached).toBe(3);
    expect(deserialized?.highestLevelReached).toBe(computeHeroLevel({ atk: 120, def: 130 }));

    // Also test legacy payload directly in SaveManager storage
    const legacySaveEnvelope = {
      version: SAVE_VERSION,
      meta: savedMeta,
      state: legacyObj,
    };
    storage.setItem('mingnova_mota_v1:slot_2', JSON.stringify(legacySaveEnvelope));

    engine.reset();
    const loadLegacy = engine.loadFromSlot('slot_2');
    expect(loadLegacy.ok).toBe(true);
    expect(engine.getState().highestRankReached).toBe(3);
    expect(engine.getState().highestLevelReached).toBe(10);
    expect(engine.getHeroRank()).toBe(3);
    expect(engine.getHeroLevel()).toBe(10);

    // Confirm normalizeGameState also handles missing fields on direct loadState(object)
    const directLoad = engine.loadState(normalizeGameState(legacyObj as unknown as ReturnType<GameEngine['getState']>));
    expect(directLoad.ok).toBe(true);
    expect(engine.getState().highestRankReached).toBe(3);

    // Empty slot fails cleanly
    expect(engine.loadFromSlot('slot_3').ok).toBe(false);
  });
});

// =============================================================================
// 4. v3 3-Class System (Paladin, Berserker, Arcanist) — Stats, Passives & Economy
// =============================================================================

describe('v3 3-Class System: Starting Stats & Deterministic Passives', () => {
  it('defines canonical HERO_CLASSES / HERO_CLASS_LIST and initializes starting stats & keys cleanly via constructor, startNewGame, and reset', () => {
    expect(DEFAULT_HERO_CLASS).toBe('paladin');
    expect(HERO_CLASS_LIST.map((c) => c.id)).toEqual(['paladin', 'berserker', 'arcanist']);
    expect(isValidHeroClass('paladin')).toBe(true);
    expect(isValidHeroClass('berserker')).toBe(true);
    expect(isValidHeroClass('arcanist')).toBe(true);
    expect(isValidHeroClass('warrior')).toBe(false);
    expect(getHeroClassDef(undefined).id).toBe('paladin');

    const expectedStarts: Record<
      HeroClassId,
      { hp: number; atk: number; def: number; keys: { yellow: number; blue: number; red: number } }
    > = {
      paladin: { hp: 1000, atk: 10, def: 10, keys: { yellow: 1, blue: 0, red: 0 } },
      berserker: { hp: 880, atk: 14, def: 6, keys: { yellow: 1, blue: 0, red: 0 } },
      arcanist: { hp: 920, atk: 11, def: 9, keys: { yellow: 2, blue: 1, red: 0 } },
    };

    for (const clsId of ['paladin', 'berserker', 'arcanist'] as const) {
      const def = HERO_CLASSES[clsId];
      expect(def.startingStats).toEqual(expectedStarts[clsId]);

      // Via constructor against full GAME_CONTENT (overrides legacy INITIAL_PLAYER defaults cleanly)
      const eng = new GameEngine(GAME_CONTENT, {
        heroClass: clsId,
        saveManager: new SaveManager(createMemoryStorage()),
      });
      expect(eng.getHeroClass()).toBe(clsId);
      expect(eng.getHeroClassDef().id).toBe(clsId);
      expect(eng.getState().player.hp).toBe(expectedStarts[clsId].hp);
      expect(eng.getState().player.atk).toBe(expectedStarts[clsId].atk);
      expect(eng.getState().player.def).toBe(expectedStarts[clsId].def);
      expect(eng.getState().player.keys).toEqual(expectedStarts[clsId].keys);

      // Via startNewGame() switching classes on an existing engine
      eng.startNewGame('arcanist');
      expect(eng.getHeroClass()).toBe('arcanist');
      expect(eng.getState().player.keys).toEqual({ yellow: 2, blue: 1, red: 0 });

      eng.startNewGame(clsId);
      expect(eng.getHeroClass()).toBe(clsId);
      expect(eng.getState().player.hp).toBe(expectedStarts[clsId].hp);
      expect(eng.getState().player.atk).toBe(expectedStarts[clsId].atk);
      expect(eng.getState().player.def).toBe(expectedStarts[clsId].def);
      expect(eng.getState().player.keys).toEqual(expectedStarts[clsId].keys);

      // Via reset(heroClass)
      eng.reset(clsId);
      expect(eng.getHeroClass()).toBe(clsId);
      expect(eng.getState().player.hp).toBe(expectedStarts[clsId].hp);
    }
  });

  it('applies Paladin passives: extra -2 phys reduce, blue gem +4 DEF, map potions +20%, post-kill heal +25%', () => {
    // 1. Extra -2 physical reduction (and strictly 0 vs magic)
    const physMonster = makeMonster({ hp: 60, atk: 28, def: 5 });
    const magicMonster = makeMonster({ hp: 60, atk: 28, def: 5, traits: ['magic'] });

    const palPhys = calculateCombatPreview(
      makePlayer({ heroClass: 'paladin', hp: 1000, atk: 20, def: 10 }), // power=30 (Rank 0)
      physMonster,
    );
    // 60 / 15 = 4 rounds -> 3 hits * (28 - 10 - 2 = 16) = 48
    expect(palPhys.appliedPhysReduce).toBe(2);
    expect(palPhys.monsterDmgPerHit).toBe(16);
    expect(palPhys.damage).toBe(48);

    const palMagic = calculateCombatPreview(
      makePlayer({ heroClass: 'paladin', hp: 1000, atk: 20, def: 10 }),
      magicMonster,
    );
    expect(palMagic.appliedPhysReduce).toBe(0);
    expect(palMagic.magicMitigated).toBe(0);
    expect(palMagic.monsterDmgPerHit).toBe(28);
    expect(palMagic.damage).toBe(84);

    // 2. Post-kill heal +25%: Rank 3 (35 -> 44), Rank 4 (80 -> 100), Rank 5 (150 -> 188)
    expect(
      calculateCombatPreview(
        makePlayer({ heroClass: 'paladin', hp: 2000, atk: 30, def: 20, sword: 'sword_knight' }),
        physMonster,
      ).postKillHeal,
    ).toBe(44);
    expect(
      calculateCombatPreview(
        makePlayer({ heroClass: 'paladin', hp: 2000, atk: 30, def: 20, sword: 'sword_holy' }),
        physMonster,
      ).postKillHeal,
    ).toBe(100);
    expect(
      calculateCombatPreview(
        makePlayer({ heroClass: 'paladin', hp: 2000, atk: 30, def: 20, sword: 'sword_ember' }),
        physMonster,
      ).postKillHeal,
    ).toBe(188);

    // 3. Blue gem +4 DEF (red gem stays +3 ATK) & map potions +20% (200->240, 500->600, 1000->1200)
    const content = createSandboxContent();
    const g = content.floors[0].grid;
    g[5][6] = { tile: 'floor', itemId: 'gem_blue' };
    g[5][7] = { tile: 'floor', itemId: 'gem_red' };
    g[5][8] = { tile: 'floor', itemId: 'potion_red' };
    g[4][8] = { tile: 'floor', itemId: 'potion_blue' };
    g[3][8] = { tile: 'floor', itemId: 'potion_big' };

    const eng = new GameEngine(content, {
      heroClass: 'paladin',
      saveManager: new SaveManager(createMemoryStorage()),
    });
    const startHp = eng.getState().player.hp;
    const startAtk = eng.getState().player.atk;
    const startDef = eng.getState().player.def;

    expect(eng.move('right').ok).toBe(true); // gem_blue -> +4 DEF
    expect(eng.getState().player.def).toBe(startDef + 4);

    expect(eng.move('right').ok).toBe(true); // gem_red -> +3 ATK
    expect(eng.getState().player.atk).toBe(startAtk + 3);

    expect(eng.move('right').ok).toBe(true); // potion_red -> +240 HP
    expect(eng.getState().player.hp).toBe(startHp + 240);

    expect(eng.move('up').ok).toBe(true); // potion_blue -> +600 HP
    expect(eng.getState().player.hp).toBe(startHp + 240 + 600);

    expect(eng.move('up').ok).toBe(true); // potion_big -> +1200 HP
    expect(eng.getState().player.hp).toBe(startHp + 240 + 600 + 1200);
  });

  it('applies Berserker passives: 1.6x ceil first strike, clean 1-shot, red gem +4 ATK, 8% kill leech after survival, shop DEF -1', () => {
    // 1. 1.6x first strike (Math.ceil) & clean 1-shot
    // Rank 0 Berserker: ATK 16 vs DEF 5 -> playerDmgPerHit = 11 -> firstHitDamage = ceil(11 * 1.6) = ceil(17.6) = 18
    const bPlayer = makePlayer({ heroClass: 'berserker', hp: 880, atk: 16, def: 6 });

    // Monster with 18 HP: Berserker 1-shots with 0 damage! Paladin/Arcanist with same ATK need 2 rounds!
    const fragileM = makeMonster({ hp: 18, atk: 30, def: 5 });
    const bOneShot = calculateCombatPreview(bPlayer, fragileM);
    expect(bOneShot.heroClass).toBe('berserker');
    expect(bOneShot.playerDmgPerHit).toBe(11);
    expect(bOneShot.firstHitDamage).toBe(18);
    expect(bOneShot.hasFirstHitBurst).toBe(true);
    expect(bOneShot.rounds).toBe(1);
    expect(bOneShot.monsterHits).toBe(0);
    expect(bOneShot.damage).toBe(0);
    expect(bOneShot.killLeechHeal).toBe(Math.round(18 * 0.08)); // 1
    expect(bOneShot.postKillHeal).toBe(1);
    expect(bOneShot.netDamage).toBe(-1);

    const arcTwoRound = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 880, atk: 16, def: 6 }),
      fragileM,
    );
    expect(arcTwoRound.rounds).toBe(2);
    expect(arcTwoRound.damage).toBe(24);

    // Multi-round exact formula: HP 29 -> 18 + 11 = 29 (2 rounds); HP 30 -> 3 rounds
    expect(calculateCombatPreview(bPlayer, makeMonster({ hp: 29, atk: 20, def: 5 })).rounds).toBe(2);
    expect(calculateCombatPreview(bPlayer, makeMonster({ hp: 30, atk: 20, def: 5 })).rounds).toBe(3);

    // Combined with Silver Cross + Rank 2 (+4 flatBonusDmg):
    // atk 30 vs undead def 10 -> base 20 * 2 + 4 = 44 -> firstHitDamage = ceil(44 * 1.6) = ceil(70.4) = 71
    const bCross = calculateCombatPreview(
      makePlayer({ heroClass: 'berserker', hp: 1000, atk: 30, def: 20, sword: 'sword_silver', hasSilverCross: true }),
      makeMonster({ hp: 200, atk: 50, def: 10, tags: ['undead'] }),
    );
    expect(bCross.hasCrossBonus).toBe(true);
    expect(bCross.playerDmgPerHit).toBe(44);
    expect(bCross.firstHitDamage).toBe(71);
    // 200 - 71 = 129 -> ceil(129 / 44) = 3 -> total 4 rounds -> 3 hits
    expect(bCross.rounds).toBe(4);
    expect(bCross.killLeechHeal).toBe(16); // round(200 * 0.08)

    // Unbreakable DEF still cannot break even with 1.6x first strike
    const bUnbreak = calculateCombatPreview(bPlayer, makeMonster({ hp: 20, atk: 20, def: 16 }));
    expect(bUnbreak.cannotBreakDef).toBe(true);
    expect(bUnbreak.firstHitDamage).toBe(0);
    expect(bUnbreak.hasFirstHitBurst).toBe(false);
    expect(bUnbreak.killLeechHeal).toBe(0);

    // 2. Kill leech (8% monster HP) ONLY applies if Berserker survives BEFORE heal!
    // Monster hp = 100 (leech would be 8), atk = 60, def = 10.
    // Berserker hp = 50, atk = 30, def = 10 -> dmgPerHit = 20, firstHit = 32 -> 100-32=68 -> 1+ceil(68/20)=5 rounds -> 4 hits?
    // Wait: let's construct exact 1-hit lethal test:
    // Berserker Rank 0: hp = 50, atk = 20, def = 10 (power=30). Monster hp = 25, atk = 60, def = 10 -> dmg=10, firstHit=16 -> 2 rounds -> 1 hit * (60-10=50) = 50 === hp -> FATAL!
    const lethalM = makeMonster({ hp: 25, atk: 60, def: 10 });
    const bFatal = calculateCombatPreview(
      makePlayer({ heroClass: 'berserker', hp: 50, atk: 20, def: 10 }),
      lethalM,
    );
    expect(bFatal.damage).toBe(50);
    expect(bFatal.canWin).toBe(false);
    expect(bFatal.killLeechHeal).toBe(0);
    expect(bFatal.postKillHeal).toBe(0);

    const bSurvive = calculateCombatPreview(
      makePlayer({ heroClass: 'berserker', hp: 51, atk: 20, def: 10 }),
      lethalM,
    );
    expect(bSurvive.canWin).toBe(true);
    expect(bSurvive.killLeechHeal).toBe(Math.round(25 * 0.08)); // 2
    expect(bSurvive.postKillHeal).toBe(2);

    // Stacks with Rank 3 postKillHeal (35 + round(120 * 0.08) = 35 + 10 = 45)
    const bRank3 = calculateCombatPreview(
      makePlayer({ heroClass: 'berserker', hp: 1000, atk: 30, def: 20, sword: 'sword_knight' }),
      makeMonster({ hp: 120, atk: 40, def: 10 }),
    );
    expect(bRank3.heroRank).toBe(3);
    expect(bRank3.killLeechHeal).toBe(10);
    expect(bRank3.postKillHeal).toBe(35 + 10);

    // 3. Engine integration: red gem +4 ATK, blue gem +3 DEF, kill leech applied in combat, shop DEF -1 (clamped >= 1)
    const content = createSandboxContent({ gold: 100, exp: 100, hp: 500, atk: 25, def: 10 });
    const g = content.floors[0].grid;
    g[5][6] = { tile: 'floor', itemId: 'gem_red' };
    g[5][7] = { tile: 'floor', itemId: 'gem_blue' };
    g[5][8] = { tile: 'floor', monsterId: 'skeleton' }; // hp 100 -> 8% leech = +8 HP
    g[4][5] = { tile: 'floor', npcId: 'npc_altar_1' }; // option 'def' has def: 2 -> penalized to 1
    content.shops.elder_1.options.push(
      { id: 'def5', label: '防御 +5', cost: 30, def: 5 },
      { id: 'def1', label: '微防 +1', cost: 10, def: 1 },
    );
    g[6][5] = { tile: 'floor', npcId: 'npc_elder_1' };

    const eng = new GameEngine(content, {
      heroClass: 'berserker',
      saveManager: new SaveManager(createMemoryStorage()),
    });

    // Check shop DEF penalty via getEffectiveShopOption & buyShopOption
    const effAltarDef = eng.getEffectiveShopOption('altar_1', 'def')!;
    expect(effAltarDef.originalDef).toBe(2);
    expect(effAltarDef.def).toBe(1);
    expect(effAltarDef.defPenalized).toBe(true);

    const effElderDef5 = eng.getEffectiveShopOption('elder_1', 'def5')!;
    expect(effElderDef5.originalDef).toBe(5);
    expect(effElderDef5.def).toBe(4);
    expect(effElderDef5.defPenalized).toBe(true);

    // Clamped at minimum 1
    const effElderDef1 = eng.getEffectiveShopOption('elder_1', 'def1')!;
    expect(effElderDef1.originalDef).toBe(1);
    expect(effElderDef1.def).toBe(1);
    expect(effElderDef1.defPenalized).toBe(false);

    expect(eng.move('up').ok).toBe(true);
    const defBeforeShop = eng.getState().player.def;
    expect(eng.buyShopOption('altar_1', 'def').ok).toBe(true);
    expect(eng.getState().player.def).toBe(defBeforeShop + 1); // 2 - 1 = 1!
    eng.closeShop();

    expect(eng.move('down').ok).toBe(true);
    const defBeforeElder = eng.getState().player.def;
    expect(eng.buyShopOption('elder_1', 'def5').ok).toBe(true);
    expect(eng.getState().player.def).toBe(defBeforeElder + 4); // 5 - 1 = 4!
    expect(eng.buyShopOption('elder_1', 'def1').ok).toBe(true);
    expect(eng.getState().player.def).toBe(defBeforeElder + 4 + 1); // clamped >= 1
    eng.closeShop();

    // Red gem (+4 ATK) and Blue gem (+3 DEF)
    const atkBeforeGem = eng.getState().player.atk;
    const defBeforeGem = eng.getState().player.def;
    expect(eng.move('right').ok).toBe(true); // gem_red -> +4 ATK
    expect(eng.getState().player.atk).toBe(atkBeforeGem + 4);
    expect(eng.move('right').ok).toBe(true); // gem_blue -> +3 DEF
    expect(eng.getState().player.def).toBe(defBeforeGem + 3);

    // Fight skeleton and verify killLeechHeal applied to HP
    const hpBeforeFight = eng.getState().player.hp;
    const skelPrev = eng.getCombatPreview('skeleton');
    expect(skelPrev.killLeechHeal).toBe(8);
    expect(skelPrev.hasFirstHitBurst).toBe(true);
    const fightRes = eng.move('right');
    expect(fightRes.ok).toBe(true);
    const winEvt = fightRes.events.find((e) => e.type === 'combat_win');
    expect(winEvt?.type === 'combat_win' && winEvt.killLeechHeal).toBe(8);
    expect(winEvt?.type === 'combat_win' && winEvt.hasFirstHitBurst).toBe(true);
    expect(eng.getState().player.hp).toBe(hpBeforeFight - skelPrev.damage + skelPrev.postKillHeal);
  });

  it('applies Arcanist passives: 50% DEF magic mitigation, +25% gold, +20% exp, 85% gold shop discount (not EXP), extra starter keys', () => {
    // 1. 50% DEF magic mitigation (floored)
    const magicM = makeMonster({ hp: 45, atk: 35, def: 5, traits: ['magic'] });
    const arcEven = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 20, def: 20 }), // floor(20 * 0.5) = 10
      magicM,
    );
    expect(arcEven.magicMitigated).toBe(10);
    expect(arcEven.monsterDmgPerHit).toBe(25); // 35 - 10
    expect(arcEven.rounds).toBe(3); // 45 / 15
    expect(arcEven.damage).toBe(50); // 2 hits * 25

    const arcOdd = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 20, def: 21 }), // floor(21 * 0.5) = 10
      magicM,
    );
    expect(arcOdd.magicMitigated).toBe(10);
    expect(arcOdd.monsterDmgPerHit).toBe(25);

    const arcFullNegate = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 20, def: 70 }), // floor(70 * 0.5) = 35
      magicM,
    );
    expect(arcFullNegate.magicMitigated).toBe(35);
    expect(arcFullNegate.monsterDmgPerHit).toBe(0);
    expect(arcFullNegate.damage).toBe(0);
    expect(arcFullNegate.severity).toBe('zero');

    // 2. Engine integration: +25% gold (ceil), +20% exp (ceil), 85% gold shop discount (EXP shop untouched), 2Y/1B starter keys
    const content = createSandboxContent();
    const g = content.floors[0].grid;
    // slime_green has gold=5, exp=2 -> Arcanist gets ceil(5*1.25)=7 gold, ceil(2*1.2)=3 exp
    // skeleton has gold=12, exp=8 -> Arcanist gets ceil(12*1.25)=15 gold, ceil(8*1.2)=10 exp
    g[5][6] = { tile: 'floor', monsterId: 'slime_green' };
    g[5][7] = { tile: 'floor', monsterId: 'skeleton' };
    g[4][5] = { tile: 'floor', npcId: 'npc_altar_1' }; // gold shop: 20 -> 17, 40 -> 34, 60 -> 51
    g[6][5] = { tile: 'floor', npcId: 'npc_elder_1' }; // exp shop: 30 -> 30 (no discount)

    const eng = new GameEngine(content, {
      heroClass: 'arcanist',
      saveManager: new SaveManager(createMemoryStorage()),
    });
    // Verify starter keys
    expect(eng.getState().player.keys).toEqual({ yellow: 2, blue: 1, red: 0 });

    // Fight slime_green
    const r1 = eng.move('right');
    expect(r1.ok).toBe(true);
    expect(eng.getState().player.gold).toBe(7); // ceil(5 * 1.25) = 7
    expect(eng.getState().player.exp).toBe(3); // ceil(2 * 1.2) = 3
    const win1 = r1.events.find((e) => e.type === 'combat_win');
    expect(win1?.type === 'combat_win' && win1.gold).toBe(7);
    expect(win1?.type === 'combat_win' && win1.exp).toBe(3);

    // Give enough gold/exp to verify gold shop 85% discount vs EXP shop no discount
    eng.loadState({
      ...eng.getState(),
      player: { ...eng.getState().player, gold: 102, exp: 30, atk: 25 },
    });

    // Gold shop 1st buy: raw 20 -> round(20 * 0.85) = 17
    const eff1 = eng.getEffectiveShopOption('altar_1', 'atk')!;
    expect(eff1.originalCost).toBe(20);
    expect(eff1.cost).toBe(17);
    expect(eff1.discounted).toBe(true);
    expect(eng.getShopOptionCost('altar_1', 'atk')).toBe(17);

    expect(eng.move('up').ok).toBe(true);
    expect(eng.buyShopOption('altar_1', 'atk').ok).toBe(true);
    expect(eng.getState().player.gold).toBe(102 - 17);

    // Gold shop 2nd buy: raw 40 -> round(40 * 0.85) = 34
    expect(eng.getShopOptionCost('altar_1', 'def')).toBe(34);
    expect(eng.buyShopOption('altar_1', 'def').ok).toBe(true);
    expect(eng.getState().player.gold).toBe(102 - 17 - 34);

    // Gold shop 3rd buy: raw 60 -> round(60 * 0.85) = 51 (exact remaining gold!)
    expect(eng.getShopOptionCost('altar_1', 'hp')).toBe(51);
    expect(eng.buyShopOption('altar_1', 'hp').ok).toBe(true);
    expect(eng.getState().player.gold).toBe(0);
    eng.closeShop();

    // EXP shop MUST NOT receive goldShopDiscount
    const effExp = eng.getEffectiveShopOption('elder_1', 'atk5')!;
    expect(effExp.originalCost).toBe(30);
    expect(effExp.cost).toBe(30);
    expect(effExp.discounted).toBe(false);
    expect(eng.move('down').ok).toBe(true);
    expect(eng.buyShopOption('elder_1', 'atk5').ok).toBe(true);
    expect(eng.getState().player.exp).toBe(0);
    eng.closeShop();
  });
});

// =============================================================================
// 5. Exact 3-Class nextAtkThreshold & nextDefThreshold Verification
// =============================================================================

describe('v3 Exact nextAtkThreshold & nextDefThreshold Across All 3 Classes', () => {
  it('computes minimal exact nextAtkThreshold and nextDefThreshold for Paladin, Berserker (1.6x first strike), and Arcanist (DEF vs magic)', () => {
    const cases: Array<{ label: string; player: CombatPlayerStats; monster: MonsterDef }> = [
      // Paladin cases
      {
        label: 'Paladin Rank 0 normal',
        player: makePlayer({ heroClass: 'paladin', hp: 1000, atk: 18, def: 10 }),
        monster: makeMonster({ hp: 100, atk: 30, def: 8 }),
      },
      {
        label: 'Paladin Rank 1->2 boundary crossing',
        player: makePlayer({ heroClass: 'paladin', hp: 2000, atk: 49, def: 60 }),
        monster: makeMonster({ hp: 310, atk: 100, def: 20 }),
      },
      {
        label: 'Paladin vs magic (null DEF threshold)',
        player: makePlayer({ heroClass: 'paladin', hp: 2000, atk: 40, def: 30 }),
        monster: makeMonster({ hp: 220, atk: 65, def: 15, traits: ['magic'] }),
      },
      // Berserker 1.6x first-strike cases
      {
        label: 'Berserker 2-round -> 1-shot via 1.6x first strike',
        player: makePlayer({ heroClass: 'berserker', hp: 880, atk: 15, def: 6 }), // dmg=10, firstHit=16 vs hp=19 -> 2 rounds; +2 ATK -> dmg=12, firstHit=ceil(19.2)=20 >= 19 -> 1 round!
        monster: makeMonster({ hp: 19, atk: 30, def: 5 }),
      },
      {
        label: 'Berserker multi-round 1.6x first strike normal',
        player: makePlayer({ heroClass: 'berserker', hp: 1200, atk: 24, def: 12 }),
        monster: makeMonster({ hp: 175, atk: 40, def: 10 }),
      },
      {
        label: 'Berserker 1.6x + first_strike + double_hit',
        player: makePlayer({ heroClass: 'berserker', hp: 2000, atk: 35, def: 20 }),
        monster: makeMonster({ hp: 260, atk: 55, def: 15, traits: ['first_strike', 'double_hit'] }),
      },
      {
        label: 'Berserker 1.6x + Silver Cross + undead + Rank 3->4 boundary',
        player: makePlayer({ heroClass: 'berserker', hp: 5000, atk: 259, def: 200, hasSilverCross: true }), // power=459 (Rank 3)
        monster: makeMonster({ hp: 2450, atk: 320, def: 120, tags: ['undead'] }),
      },
      {
        label: 'Berserker vs magic (null DEF threshold)',
        player: makePlayer({ heroClass: 'berserker', hp: 2000, atk: 50, def: 25 }),
        monster: makeMonster({ hp: 300, atk: 80, def: 20, traits: ['magic'] }),
      },
      // Arcanist cases (including BOTH even & odd DEF against magic!)
      {
        label: 'Arcanist even DEF vs magic (needs +2 DEF to raise floor(def*0.5))',
        player: makePlayer({ heroClass: 'arcanist', hp: 2000, atk: 30, def: 20 }), // power=50 (Rank 1), floor(20*0.5)=10 -> need +2 DEF for 11
        monster: makeMonster({ hp: 180, atk: 55, def: 10, traits: ['magic'] }),
      },
      {
        label: 'Arcanist odd DEF vs magic (needs +1 DEF to raise floor(def*0.5))',
        player: makePlayer({ heroClass: 'arcanist', hp: 2000, atk: 30, def: 21 }), // power=51 (Rank 1), floor(21*0.5)=10 -> need +1 DEF for 11
        monster: makeMonster({ hp: 180, atk: 55, def: 10, traits: ['magic'] }),
      },
      {
        label: 'Arcanist vs 21F Final Boss (magic + vampire + demon + Silver Cross)',
        player: makePlayer({
          heroClass: 'arcanist',
          hp: 6000,
          atk: 420,
          def: 390,
          sword: 'sword_ember',
          shield: 'shield_ember',
          hasSilverCross: true,
        }),
        monster: MONSTERS.boss_primordial_shadow,
      },
      {
        label: 'Arcanist Rank 4->5 boundary physical',
        player: makePlayer({ heroClass: 'arcanist', hp: 6000, atk: 400, def: 358, hasSilverCross: true }),
        monster: makeMonster({ hp: 3200, atk: 440, def: 250, tags: ['demon'] }),
      },
    ];

    for (const { label, player, monster } of cases) {
      const base = calculateCombatPreview(player, monster);
      const cls = getHeroClassDef(player.heroClass);

      // Verify nextAtkThreshold
      if (base.rounds > 1 && base.monsterDmgPerHit > 0) {
        expect(base.nextAtkThreshold, `${label}: expected non-null nextAtkThreshold`).not.toBeNull();
        const { needAtk, savedHp } = base.nextAtkThreshold!;
        expect(needAtk, `${label}: needAtk >= 1`).toBeGreaterThanOrEqual(1);
        expect(savedHp, `${label}: savedHp > 0`).toBeGreaterThan(0);

        const boostedAtk = calculateCombatPreview({ ...player, atk: player.atk + needAtk }, monster);
        expect(boostedAtk.rounds, `${label}: rounds decreased`).toBeLessThan(base.rounds);
        expect(base.damage - boostedAtk.damage, `${label}: exact ATK savedHp`).toBe(savedHp);

        if (needAtk > 1) {
          const subAtk = calculateCombatPreview({ ...player, atk: player.atk + needAtk - 1 }, monster);
          expect(subAtk.rounds, `${label}: needAtk must be minimal`).toBe(base.rounds);
        }
      }

      // Verify nextDefThreshold
      const isMagic = monster.traits.includes('magic');
      if (isMagic && cls.magicDefRatio === 0) {
        expect(base.nextDefThreshold, `${label}: non-Arcanist magic nextDefThreshold must be null`).toBeNull();
      } else if (base.monsterDmgPerHit > 0 && base.monsterHits > 0) {
        expect(base.nextDefThreshold, `${label}: expected non-null nextDefThreshold`).not.toBeNull();
        const { needDef, savedHp: defSaved } = base.nextDefThreshold!;
        expect(needDef, `${label}: needDef >= 1`).toBeGreaterThanOrEqual(1);
        expect(defSaved, `${label}: defSaved > 0`).toBeGreaterThan(0);

        const boostedDef = calculateCombatPreview({ ...player, def: player.def + needDef }, monster);
        expect(base.damage - boostedDef.damage, `${label}: exact DEF savedHp`).toBe(defSaved);

        if (isMagic && cls.magicDefRatio > 0) {
          expect(boostedDef.magicMitigated, `${label}: magicMitigated increased`).toBeGreaterThan(
            base.magicMitigated,
          );
          if (needDef > 1) {
            const subDef = calculateCombatPreview({ ...player, def: player.def + needDef - 1 }, monster);
            expect(subDef.magicMitigated, `${label}: needDef must be minimal for magicMitigated`).toBe(
              base.magicMitigated,
            );
          }
        }
      }
    }

    // Explicitly verify Arcanist even vs odd DEF needDef values
    const magicM = makeMonster({ hp: 180, atk: 55, def: 10, traits: ['magic'] });
    const evenPrev = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 2000, atk: 30, def: 20 }),
      magicM,
    );
    expect(evenPrev.nextDefThreshold).toEqual({ needDef: 2, savedHp: evenPrev.monsterHits });

    const oddPrev = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 2000, atk: 30, def: 21 }),
      magicM,
    );
    expect(oddPrev.nextDefThreshold).toEqual({ needDef: 1, savedHp: oddPrev.monsterHits });
  });
});

// =============================================================================
// 6. Boss Battle Transcript Exact Single-HP Arithmetic Invariants
// =============================================================================

describe('v3 buildBossBattleTranscript Exact Arithmetic Invariants', () => {
  it('matches calculateCombatPreview to the single HP across all 4 Tower Bosses + combo Boss x all 3 classes', () => {
    const syntheticComboBoss = makeMonster({
      id: 'boss_blood_lord',
      name: '全特性试炼领主',
      hp: 1500,
      atk: 260,
      def: 120,
      gold: 300,
      exp: 250,
      traits: ['vampire', 'first_strike', 'double_hit'],
      vampireRate: 0.2,
      tags: ['undead', 'boss'],
    });

    const bossScenarios: Array<{
      label: string;
      monster: MonsterDef;
      basePlayer: Omit<CombatPlayerStats, 'heroClass'>;
    }> = [
      {
        label: '7F Skeleton Captain (double_hit + undead)',
        monster: MONSTERS.boss_skeleton_captain,
        basePlayer: { hp: 1800, atk: 95, def: 75, sword: 'sword_silver', shield: 'shield_silver', hasSilverCross: false },
      },
      {
        label: '14F Blood Lord (vampire + undead + Silver Cross)',
        monster: MONSTERS.boss_blood_lord,
        basePlayer: { hp: 3800, atk: 240, def: 240, sword: 'sword_knight', shield: 'shield_knight', hasSilverCross: true },
      },
      {
        label: '18F False Demon King (double_hit, non-demon twist)',
        monster: MONSTERS.boss_false_demon_king,
        basePlayer: { hp: 5000, atk: 390, def: 390, sword: 'sword_holy', shield: 'shield_holy', hasSilverCross: true },
      },
      {
        label: '21F Primordial Shadow (magic + demon + Silver Cross)',
        monster: MONSTERS.boss_primordial_shadow,
        basePlayer: { hp: 8000, atk: 520, def: 440, sword: 'sword_ember', shield: 'shield_ember', hasSilverCross: true },
      },
      {
        label: 'Combo Stress Boss (vampire + first_strike + double_hit + undead + Silver Cross)',
        monster: syntheticComboBoss,
        basePlayer: { hp: 4500, atk: 240, def: 180, sword: 'sword_knight', shield: 'shield_knight', hasSilverCross: true },
      },
    ];

    for (const heroClass of ['paladin', 'berserker', 'arcanist'] as const) {
      for (const { label, monster, basePlayer } of bossScenarios) {
        const player: CombatPlayerStats = { ...basePlayer, heroClass };
        const preview = calculateCombatPreview(player, monster);
        const transcript = buildBossBattleTranscript(player, monster);
        const tag = `[${heroClass}] ${label}`;

        expect(preview.canWin, `${tag}: scenario should be winnable`).toBe(true);
        expect(transcript.canWin, `${tag}: canWin`).toBe(true);
        expect(transcript.heroClass, `${tag}: heroClass`).toBe(heroClass);
        expect(transcript.heroRank, `${tag}: heroRank`).toBe(preview.heroRank);
        expect(transcript.initialHeroHp, `${tag}: initialHeroHp`).toBe(player.hp);
        expect(transcript.initialBossHp, `${tag}: initialBossHp`).toBe(monster.hp);
        expect(transcript.vampireDrain, `${tag}: vampireDrain`).toBe(preview.vampireDrain);
        expect(transcript.rounds, `${tag}: rounds`).toBe(preview.rounds);
        expect(transcript.totalDamage, `${tag}: totalDamage`).toBe(preview.damage);
        expect(transcript.killLeechHeal, `${tag}: killLeechHeal`).toBe(preview.killLeechHeal);
        expect(transcript.postKillHeal, `${tag}: postKillHeal`).toBe(preview.postKillHeal);
        expect(transcript.finalHeroHpBeforeHeal, `${tag}: finalHeroHpBeforeHeal`).toBe(
          player.hp - preview.damage,
        );
        expect(transcript.finalHeroHp, `${tag}: finalHeroHp`).toBe(
          player.hp - preview.damage + preview.postKillHeal,
        );

        // Step-by-step exact replay validation
        let simHeroHp = player.hp;
        let simBossHp = monster.hp;
        let bossDamageSum = 0;
        let heroStrikeCount = 0;
        let bossSubHits = 0;
        let finisherCount = 0;

        for (let i = 0; i < transcript.steps.length; i++) {
          const step = transcript.steps[i];
          expect(step.index, `${tag}: step index sequential`).toBe(i + 1);

          if (step.kind === 'vampire_drain') {
            expect(i, `${tag}: vampire_drain must be first step`).toBe(0);
            expect(step.round).toBe(0);
            expect(step.actor).toBe('boss');
            expect(step.damage).toBe(preview.vampireDrain);
            simHeroHp -= step.damage;
            bossDamageSum += step.damage;
          } else if (step.kind === 'hero_strike') {
            heroStrikeCount++;
            expect(step.actor).toBe('hero');
            const expectedDmg =
              step.round === 1 ? preview.firstHitDamage : preview.playerDmgPerHit;
            expect(step.damage, `${tag}: hero strike round ${step.round}`).toBe(expectedDmg);
            expect(Boolean(step.isFirstHitBurst)).toBe(
              step.round === 1 && preview.hasFirstHitBurst,
            );
            expect(Boolean(step.isCrossBonus)).toBe(preview.hasCrossBonus);
            simBossHp = Math.max(0, simBossHp - step.damage);
            if (step.isFinisher) {
              finisherCount++;
              expect(simBossHp, `${tag}: finisher must bring boss HP to 0`).toBe(0);
            }
          } else if (step.kind === 'boss_strike') {
            expect(step.actor).toBe('boss');
            const expectedHits = monster.traits.includes('double_hit') ? 2 : 1;
            expect(step.hitCount).toBe(expectedHits);
            expect(Boolean(step.isDoubleHit)).toBe(monster.traits.includes('double_hit'));
            expect(Boolean(step.isFirstStrike)).toBe(monster.traits.includes('first_strike'));
            expect(Boolean(step.isMagic)).toBe(monster.traits.includes('magic'));
            if (monster.traits.includes('magic') && preview.magicMitigated > 0) {
              expect(step.magicMitigated).toBe(preview.magicMitigated);
            }
            expect(step.damage).toBe(preview.monsterDmgPerHit * expectedHits);
            simHeroHp -= step.damage;
            bossDamageSum += step.damage;
            bossSubHits += expectedHits;
          }

          expect(step.heroHpAfter, `${tag}: step ${step.index} heroHpAfter`).toBe(simHeroHp);
          expect(step.bossHpAfter, `${tag}: step ${step.index} bossHpAfter`).toBe(simBossHp);
        }

        // First-strike ordering check: round 1 boss_strike precedes round 1 hero_strike
        if (monster.traits.includes('first_strike')) {
          const r1Steps = transcript.steps.filter((s) => s.round === 1);
          expect(r1Steps[0]?.kind, `${tag}: first_strike acts before hero`).toBe('boss_strike');
          expect(r1Steps[1]?.kind, `${tag}: hero acts second on first_strike`).toBe('hero_strike');
        }

        expect(bossDamageSum, `${tag}: sum of boss step damage === preview.damage`).toBe(
          preview.damage,
        );
        expect(bossSubHits, `${tag}: total boss sub-hits === preview.monsterHits`).toBe(
          preview.monsterHits,
        );
        expect(heroStrikeCount, `${tag}: hero strikes === preview.rounds`).toBe(preview.rounds);
        expect(simHeroHp, `${tag}: final simulated hero HP === finalHeroHpBeforeHeal`).toBe(
          transcript.finalHeroHpBeforeHeal,
        );
        expect(simBossHp, `${tag}: final boss HP === 0`).toBe(0);
        expect(finisherCount, `${tag}: exactly 1 finisher`).toBe(1);
        expect(transcript.steps[transcript.steps.length - 1]?.isFinisher, `${tag}: last step is finisher`).toBe(true);
      }
    }
  });

  it('engine.getBossBattleTranscript matches real GameEngine.move boss combat HP to the single HP', () => {
    for (const heroClass of ['paladin', 'berserker', 'arcanist'] as const) {
      const content = createSandboxContent({
        hp: 1200,
        atk: 30,
        def: 20,
        sword: 'sword_knight', // Rank 3
        hasSilverCross: true,
      });
      content.floors[0].grid[5][6] = { tile: 'floor', monsterId: 'boss_skeleton_captain' };

      const eng = new GameEngine(content, {
        heroClass,
        saveManager: new SaveManager(createMemoryStorage()),
      });

      const transcript = eng.getBossBattleTranscript('boss_skeleton_captain');
      expect(transcript.canWin).toBe(true);
      expect(transcript.heroClass).toBe(heroClass);

      const moveRes = eng.move('right');
      expect(moveRes.ok).toBe(true);
      expect(eng.getState().player.hp).toBe(transcript.finalHeroHp);
    }
  });
});

// =============================================================================
// 7. v3 Legacy Save Migration (heroClass -> 'paladin') & Multi-Class Persistence
// =============================================================================

describe('v3 Legacy Save Migration & heroClass Persistence', () => {
  it('defaults missing or invalid heroClass to paladin across normalizeGameState, deserializeGameState, SaveManager.load, and GameEngine.loadFromSlot', () => {
    const storage = createMemoryStorage();
    const saveManager = new SaveManager(storage);
    const engine = new GameEngine(
      createSandboxContent({ hp: 900, atk: 50, def: 40, sword: 'sword_silver' }),
      { heroClass: 'arcanist', saveManager },
    );

    // 1. Round-trip Arcanist save cleanly preserves heroClass in meta, state.player, and ending
    const metaArc = engine.saveToSlot('slot_1');
    expect(metaArc.heroClass).toBe('arcanist');
    expect(saveManager.load('slot_1')?.meta.heroClass).toBe('arcanist');
    expect(saveManager.load('slot_1')?.state.player.heroClass).toBe('arcanist');

    // Switch to Berserker and load slot_1 back -> restores Arcanist
    engine.startNewGame('berserker');
    expect(engine.getHeroClass()).toBe('berserker');
    expect(engine.loadFromSlot('slot_1').ok).toBe(true);
    expect(engine.getHeroClass()).toBe('arcanist');

    // 2. Simulate pre-v3 legacy save completely missing heroClass in player, meta, and ending
    const rawState = JSON.parse(serializeGameState(engine.getState())) as {
      player: Record<string, unknown>;
      ending: Record<string, unknown> | null;
      [key: string]: unknown;
    };
    delete rawState.player.heroClass;
    rawState.ending = {
      endingId: 'dawn',
      title: '斩断宿命 · 破晓结局',
      epilogue: 'test',
      grade: 'S',
      steps: 100,
      remainingHp: 900,
      secretsFound: 1,
      totalSecrets: 1,
    };

    const deserialized = deserializeGameState(JSON.stringify(rawState));
    expect(deserialized).not.toBeNull();
    expect(deserialized?.player.heroClass).toBe('paladin');
    expect(deserialized?.ending?.heroClass).toBe('paladin');

    const legacyMeta = { ...metaArc } as Record<string, unknown>;
    delete legacyMeta.heroClass;
    storage.setItem(
      'mingnova_mota_v1:slot_2',
      JSON.stringify({ version: SAVE_VERSION, meta: legacyMeta, state: rawState }),
    );

    const loadedLegacy = saveManager.load('slot_2');
    expect(loadedLegacy).not.toBeNull();
    expect(loadedLegacy?.meta.heroClass).toBe('paladin');
    expect(loadedLegacy?.state.player.heroClass).toBe('paladin');
    expect(loadedLegacy?.state.ending?.heroClass).toBe('paladin');

    // Load into an Arcanist engine -> cleanly migrates to 'paladin'
    expect(engine.loadFromSlot('slot_2').ok).toBe(true);
    expect(engine.getHeroClass()).toBe('paladin');
    expect(engine.getState().player.heroClass).toBe('paladin');
    expect(engine.getState().ending?.heroClass).toBe('paladin');

    // Invalid heroClass string also safely falls back to 'paladin'
    const corruptClassState = JSON.parse(JSON.stringify(rawState)) as {
      player: Record<string, unknown>;
    };
    corruptClassState.player.heroClass = 'dragon_slayer_invalid';
    const normalizedCorrupt = normalizeGameState(
      corruptClassState as unknown as ReturnType<GameEngine['getState']>,
    );
    expect(normalizedCorrupt.player.heroClass).toBe('paladin');
  });
});

// =============================================================================
// 8. Headless SoundEngine BGM & Boss Cinema SFX Safety (Node / Vitest)
// =============================================================================

describe('v3 Headless SoundEngine BGM & Boss SFX Safety (src/render/audio.ts)', () => {
  it('runs playBgm, stopBgm, toggleBgmMute, setBgmMuted, playBossIntro, playBossFinisher, and playSfx safely in Node without throwing', () => {
    const audio = new SoundEngine();
    const tracks: readonly BgmTrack[] = ['act1', 'act2', 'act3', 'boss', 'victory'];

    expect(audio.isBgmMuted()).toBe(false);
    expect(audio.getCurrentBgmTrack()).toBeNull();

    // Play every BGM track & test idempotent re-play
    for (const track of tracks) {
      expect(() => audio.playBgm(track)).not.toThrow();
      expect(() => audio.playBgm(track)).not.toThrow();
      expect(audio.getCurrentBgmTrack()).toBe(track);
    }

    // Mute / unmute toggles independently from SFX mute
    expect(audio.isMuted()).toBe(false);
    expect(audio.toggleBgmMute()).toBe(true);
    expect(audio.isBgmMuted()).toBe(true);
    expect(audio.isMuted()).toBe(false);

    expect(audio.toggleBgmMute()).toBe(false);
    expect(audio.isBgmMuted()).toBe(false);

    expect(() => audio.setBgmMuted(true)).not.toThrow();
    expect(audio.isBgmMuted()).toBe(true);
    expect(() => audio.setBgmMuted(false)).not.toThrow();
    expect(audio.isBgmMuted()).toBe(false);

    // Stop BGM cleanly clears current track
    expect(() => audio.stopBgm()).not.toThrow();
    expect(audio.getCurrentBgmTrack()).toBeNull();

    // Boss Cinema SFX & playSfx wiring never throw headlessly
    expect(() => audio.playBossIntro()).not.toThrow();
    expect(() => audio.playBossFinisher()).not.toThrow();
    expect(() => audio.playSfx('boss_intro')).not.toThrow();
    expect(() => audio.playSfx('boss_finisher')).not.toThrow();
    expect(() => audio.playHit(5)).not.toThrow();

    // Singleton export is also headless-safe
    expect(() => soundEngine.playBgm('act1')).not.toThrow();
    expect(() => soundEngine.stopBgm()).not.toThrow();
    expect(() => soundEngine.playBossIntro()).not.toThrow();
    expect(() => soundEngine.playBossFinisher()).not.toThrow();
  });
});


