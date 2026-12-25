import { describe, expect, it } from 'vitest';
import {
  HERO_RANKS,
  calculateCombatPreview,
  calculateHolyWaterHeal,
  computeHeroLevel,
  computeHeroRank,
  formatDamageBadge,
  getCombatBlockedReason,
  getEquipTier,
  getNextHeroRankProgress,
  type CombatPlayerStats,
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
  it('computes normal deterministic combat accurately at Rank 0', () => {
    // Rank 0 (power = 25 < 48): ATK 15 vs DEF 5 -> 10 dmg/hit -> 50 HP = 5 rounds -> 4 monster hits
    // Monster ATK 20 vs DEF 10 -> 10 dmg/hit -> total 40 damage
    const preview = calculateCombatPreview(
      makePlayer({ hp: 1000, atk: 15, def: 10 }),
      makeMonster({ hp: 50, atk: 20, def: 5 }),
    );
    expect(preview.heroRank).toBe(0);
    expect(preview.canWin).toBe(true);
    expect(preview.cannotBreakDef).toBe(false);
    expect(preview.playerDmgPerHit).toBe(10);
    expect(preview.monsterDmgPerHit).toBe(10);
    expect(preview.rounds).toBe(5);
    expect(preview.monsterHits).toBe(4);
    expect(preview.vampireDrain).toBe(0);
    expect(preview.damage).toBe(40);
    expect(preview.postKillHeal).toBe(0);
    expect(preview.netDamage).toBe(40);
    expect(preview.severity).toBe('safe');
    expect(formatDamageBadge(preview)).toBe('40');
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
    // Player HP = 100, Rank 0 (power=20). Monster hits = 1 (rounds=2, atk=10+dmg, def=0)
    const m = (dmg: number) =>
      makeMonster({ hp: 20, atk: 10 + dmg, def: 0 });
    const p = makePlayer({ hp: 100, atk: 10, def: 10 }); // 2 rounds -> 1 monster hit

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
    const p = makePlayer({ hp: 1000, atk: 25, def: 10 }); // power = 35 (Rank 0)
    const m = makeMonster({ hp: 40, atk: 30, def: 5, traits: ['first_strike'] });
    // playerDmg = 20 -> 2 rounds -> first_strike = 2 hits * 20 = 40
    const preview = calculateCombatPreview(p, m);
    expect(preview.rounds).toBe(2);
    expect(preview.monsterHits).toBe(2);
    expect(preview.damage).toBe(40);

    // Even when 1-shotting at Rank 0 (atk 45 + def 2 = 47 < 48), first_strike still lands 1 hit
    const oneShotPreview = calculateCombatPreview(
      makePlayer({ hp: 1000, atk: 45, def: 2 }),
      m,
    );
    expect(oneShotPreview.heroRank).toBe(0);
    expect(oneShotPreview.rounds).toBe(1);
    expect(oneShotPreview.monsterHits).toBe(1);
    expect(oneShotPreview.damage).toBe(28);
    expect(oneShotPreview.nextAtkThreshold).toBeNull();
  });

  it('applies double_hit (doubles monster hit count)', () => {
    const p = makePlayer({ hp: 1000, atk: 20, def: 10 }); // power = 30 (Rank 0)
    const m = makeMonster({ hp: 45, atk: 25, def: 5, traits: ['double_hit'] });
    // playerDmg = 15 -> 3 rounds -> baseHits = 2 -> double_hit = 4 hits * 15 = 60
    const preview = calculateCombatPreview(p, m);
    expect(preview.rounds).toBe(3);
    expect(preview.monsterHits).toBe(4);
    expect(preview.damage).toBe(60);
  });

  it('applies magic (completely ignores player DEF and rank physDmgReduce, with null nextDefThreshold)', () => {
    // Rank 0 case (power = 45 < 48)
    const p0 = makePlayer({ hp: 1000, atk: 20, def: 25 });
    const m = makeMonster({ hp: 45, atk: 35, def: 5, traits: ['magic'] });
    // 3 rounds -> 2 hits * 35 = 70 regardless of 25 DEF
    const prev0 = calculateCombatPreview(p0, m);
    expect(prev0.monsterDmgPerHit).toBe(35);
    expect(prev0.appliedPhysReduce).toBe(0);
    expect(prev0.damage).toBe(70);
    expect(prev0.nextDefThreshold).toBeNull();

    // Rank 5 high-DEF case: STILL ignores both 500 DEF and Rank 5 physDmgReduce=10!
    const p5 = makePlayer({ hp: 2000, atk: 300, def: 500, sword: 'sword_ember' });
    const mHigh = makeMonster({ hp: 1000, atk: 120, def: 100, traits: ['magic'] });
    const prev5 = calculateCombatPreview(p5, mHigh);
    expect(prev5.heroRank).toBe(5);
    expect(prev5.appliedPhysReduce).toBe(0);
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

    // Custom vampire rate at Rank 0 (atk 30, def 10 -> power 40):
    // playerDmg = 20 -> 2 rounds -> 1 hit * (35 - 10 = 25) + floor(1001 * 0.3 = 300) = 325
    const pCustom = makePlayer({ hp: 1001, atk: 30, def: 10 });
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
    const combo = calculateCombatPreview(
      makePlayer({ hp: 1000, atk: 20, def: 10 }), // Rank 0
      makeMonster({
        hp: 45,
        atk: 25,
        def: 5,
        traits: ['first_strike', 'double_hit'],
      }),
    );
    // rounds = 3 -> baseHits = 3 -> double_hit = 6 hits * 15 = 90
    expect(combo.rounds).toBe(3);
    expect(combo.monsterHits).toBe(6);
    expect(combo.damage).toBe(90);

    // Rank 0 (atk 30 + def 15 = 45 < 48)
    const vampireUndeadNoCross = calculateCombatPreview(
      makePlayer({ hp: 800, atk: 30, def: 15, hasSilverCross: false }),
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
      makePlayer({ hp: 800, atk: 30, def: 15, hasSilverCross: true }),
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

  it('applies all 6 HERO_RANKS perks deterministically (flatBonusDmg, physDmgReduce, postKillHeal)', () => {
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
      const p = makePlayer({ hp: 2000, atk: 20, def: 15, sword: spec.sword });

      // 1. Physical monster: verifies flatBonusDmg, physDmgReduce, postKillHeal, netDamage
      const prevPhys = calculateCombatPreview(p, mPhys);
      expect(prevPhys.heroRank).toBe(spec.rank);
      expect(prevPhys.appliedBonusDmg).toBe(spec.flatBonusDmg);
      expect(prevPhys.appliedPhysReduce).toBe(spec.physDmgReduce);
      expect(prevPhys.playerDmgPerHit).toBe(10 + spec.flatBonusDmg);
      expect(prevPhys.monsterDmgPerHit).toBe(35 - spec.physDmgReduce);
      expect(prevPhys.postKillHeal).toBe(spec.postKillHeal);
      expect(prevPhys.netDamage).toBe(prevPhys.damage - spec.postKillHeal);

      // 2. Magic monster: physDmgReduce is strictly 0, flatBonusDmg still applies
      const prevMagic = calculateCombatPreview(p, mMagic);
      expect(prevMagic.appliedPhysReduce).toBe(0);
      expect(prevMagic.monsterDmgPerHit).toBe(50);
      expect(prevMagic.playerDmgPerHit).toBe(10 + spec.flatBonusDmg);

      // 3. Unbreakable DEF: flatBonusDmg MUST NOT allow breaking DEF when atk <= monster.def!
      const prevUnbreak = calculateCombatPreview(p, mUnbreakable);
      expect(prevUnbreak.cannotBreakDef).toBe(true);
      expect(prevUnbreak.canWin).toBe(false);
      expect(prevUnbreak.appliedBonusDmg).toBe(0);
      expect(prevUnbreak.playerDmgPerHit).toBe(0);
      expect(prevUnbreak.postKillHeal).toBe(0);
    }

    // 4. postKillHeal MUST NOT save player from fatal combat (canWin strictly requires player.hp > damage)
    // Rank 5 has postKillHeal = 150, physDmgReduce = 10, flatBonusDmg = 25.
    // Player HP = 100, atk = 20, def = 10, sword_ember.
    // Monster hp = 70 -> playerDmg = 10 + 25 = 35 -> 2 rounds -> 1 hit.
    // Monster atk = 120 -> monsterDmg = 120 - 10 - 10 = 100 === player.hp -> FATAL despite +150 postKillHeal!
    const fatalDespiteHeal = calculateCombatPreview(
      makePlayer({ hp: 100, atk: 20, def: 10, sword: 'sword_ember' }),
      makeMonster({ hp: 70, atk: 120, def: 10 }),
    );
    expect(fatalDespiteHeal.heroRank).toBe(5);
    expect(fatalDespiteHeal.damage).toBe(100);
    expect(fatalDespiteHeal.canWin).toBe(false);
    expect(fatalDespiteHeal.postKillHeal).toBe(0);

    // With 101 HP, player survives with 1 HP and THEN heals +150 (netDamage = -50)!
    const surviveAndHeal = calculateCombatPreview(
      makePlayer({ hp: 101, atk: 20, def: 10, sword: 'sword_ember' }),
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
    // Rank 3 hero with Silver Cross fighting undead skeleton
    const content = createSandboxContent({
      hp: 500,
      atk: 25,
      def: 15,
      sword: 'sword_knight', // Rank 3 -> flatBonusDmg 4, physDmgReduce 2, postKillHeal 35
      hasSilverCross: true,
    });
    content.floors[0].grid[5][6] = { tile: 'floor', monsterId: 'skeleton' };

    const engine = new GameEngine(content, {
      saveManager: new SaveManager(createMemoryStorage()),
    });
    expect(engine.getHeroRank()).toBe(3);

    const preview = engine.getCombatPreview('skeleton');
    expect(preview.canWin).toBe(true);
    expect(preview.hasCrossBonus).toBe(true);
    expect(preview.postKillHeal).toBe(35);

    const hpBefore = engine.getState().player.hp;
    const fightRes = engine.move('right');
    expect(fightRes.ok).toBe(true);

    const winEvt = fightRes.events.find((e) => e.type === 'combat_win');
    expect(winEvt?.type === 'combat_win' && winEvt.heroRank).toBe(3);
    expect(winEvt?.type === 'combat_win' && winEvt.hasCrossBonus).toBe(true);
    expect(winEvt?.type === 'combat_win' && winEvt.postKillHeal).toBe(35);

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
