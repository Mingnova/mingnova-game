import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DIFFICULTY,
  DEFAULT_HERO_CLASS,
  DIFFICULTY_DEFS,
  DIFFICULTY_LIST,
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
  getDifficultyDef,
  getEffectiveClassNumbers,
  getEffectiveMonster,
  getEffectiveRankPostKillHeal,
  getEquipTier,
  getHeroClassDef,
  getNextHeroRankProgress,
  isValidDifficulty,
  isValidHeroClass,
  mapEquipTierToRank,
  type CombatPlayerStats,
  type DifficultyMode,
  type HeroClassId,
} from '../src/core/combat';
import { DEFAULT_INITIAL_PLAYER, GameEngine } from '../src/core/gameEngine';
import {
  SaveManager,
  deserializeGameState,
  isValidGameState,
  normalizeGameState,
  serializeGameState,
  type StorageLike,
} from '../src/core/saveManager';
import {
  GRID_SIZE,
  SAVE_VERSION,
  TOTAL_FLOORS,
  type CellData,
  type FloorData,
  type GameContent,
  type HeroRank,
  type ItemId,
  type MonsterDef,
  type PlayerStats,
} from '../src/core/types';
import { GAME_CONTENT, ITEMS, MONSTERS } from '../src/data/floors';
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

function createSandboxContent(
  initialPlayer: Partial<PlayerStats> = {},
): GameContent {
  const g1 = createEmptyGrid();
  // Start at (5, 5) on 17x17 sandbox floor
  g1[5][6] = { tile: 'floor', monsterId: 'slime_green' };
  g1[5][4] = { tile: 'floor', monsterId: 'obsidian_golem' }; // unbreakable fatal at low ATK
  g1[4][5] = { tile: 'wall_cracked', secretId: 'f1_secret_1' };
  g1[3][5] = { tile: 'floor', itemId: 'gem_red' };
  g1[6][5] = { tile: 'wall_sealed' };
  g1[7][5] = { tile: 'floor', itemId: 'silver_cross' };
  g1[5][7] = { tile: 'door_yellow' };
  g1[5][8] = { tile: 'stairs_up' };
  g1[2][2] = { tile: 'floor', itemId: 'sword_iron' };
  g1[2][3] = { tile: 'floor', itemId: 'sword_silver' };
  g1[2][4] = { tile: 'floor', itemId: 'sword_iron' };
  g1[2][5] = { tile: 'floor', itemId: 'teleporter' };
  g1[2][6] = { tile: 'floor', itemId: 'pickaxe' };
  g1[2][7] = { tile: 'floor', itemId: 'holy_water' };
  g1[8][2] = { tile: 'floor', npcId: 'npc_altar_1' };
  g1[8][4] = { tile: 'floor', npcId: 'npc_elder_1' };
  g1[8][6] = { tile: 'floor', npcId: 'npc_princess' };
  g1[8][8] = { tile: 'floor', monsterId: 'boss_skeleton_captain' };
  g1[8][9] = {
    tile: 'door_special',
    gateFlag: 'defeated_boss_skeleton_captain',
    gateHint: '击败骷髅统领后开启',
  };

  const g2 = createEmptyGrid();
  g2[5][2] = { tile: 'stairs_down' };
  g2[5][14] = { tile: 'stairs_up' };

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
    theme: 'act2',
    grid: g2,
    downSpawn: { x: 3, y: 5 },
    upSpawn: { x: 13, y: 5 },
  };

  // Clone canonical monsters & adjust slime_green/skeleton/boss_skeleton_captain where needed via overrides
  const monsters = { ...MONSTERS };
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
    traits: ['thorns'],
    thornsRate: 0.2,
  });
  monsters.boss_skeleton_captain = makeMonster({
    id: 'boss_skeleton_captain',
    name: '骷髅统领',
    hp: 40,
    atk: 12,
    def: 2,
    gold: 50,
    exp: 40,
    traits: ['double_hit'],
    tags: ['undead', 'boss'],
    onDefeatFlag: 'boss_1_cleared',
  });

  return {
    floors: [floor1, floor2],
    monsters,
    items: { ...ITEMS },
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
          { id: 'atk', label: '攻击 +4', atk: 4 },
          { id: 'def', label: '防御 +4', def: 4 },
          { id: 'mega_atk', label: '突破锋芒 +35', atk: 35 },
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
          { id: 'def5', label: '防御 +5', cost: 30, def: 5 },
          { id: 'def1', label: '微防 +1', cost: 10, def: 1 },
          { id: 'limited_key', label: '蓝钥匙', cost: 20, keys: { blue: 1 }, maxPurchases: 1 },
        ],
      },
    },
    dialogues: {
      ending_choice: {
        id: 'ending_choice',
        npcId: 'npc_princess',
        floor: 1,
        lines: [{ speaker: 'CC', speakerNpcId: 'npc_princess', text: '做出抉择吧。' }],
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
// 1. Base Combat Math & All 8 Monster Traits
// =============================================================================

describe('v4 Combat Math Engine & All 8 Monster Traits (src/core/combat.ts)', () => {
  it('exposes v4 core constants (17x17, 50F, SAVE_VERSION = 2, default classic)', () => {
    expect(GRID_SIZE).toBe(17);
    expect(TOTAL_FLOORS).toBe(50);
    expect(SAVE_VERSION).toBe(2);
    expect(DEFAULT_DIFFICULTY).toBe('classic');
    expect(DEFAULT_HERO_CLASS).toBe('paladin');
    expect(DIFFICULTY_LIST.map((d) => d.id)).toEqual(['classic', 'casual']);
    expect(isValidDifficulty('classic')).toBe(true);
    expect(isValidDifficulty('casual')).toBe(true);
    expect(isValidDifficulty('hardcore')).toBe(false);
    expect(getDifficultyDef(undefined).id).toBe('classic');
  });

  it('computes normal deterministic combat at Rank 0 across Classic Paladin (-2), Casual Paladin (-2), and Arcanist (0)', () => {
    // Rank 0 (power = 25 < 52): ATK 15 vs DEF 5 -> 10 dmg/hit -> 50 HP = 5 rounds -> 4 monster hits
    // Classic Paladin (v4.1): extraPhysReduce = 2 -> monsterDmgPerHit = 20 - 10 - 2 = 8 -> damage = 32
    const palClassic = calculateCombatPreview(
      makePlayer({ hp: 1000, atk: 15, def: 10 }),
      makeMonster({ hp: 50, atk: 20, def: 5 }),
      'classic',
    );
    expect(palClassic.difficulty).toBe('classic');
    expect(palClassic.heroClass).toBe('paladin');
    expect(palClassic.heroRank).toBe(0);
    expect(palClassic.canWin).toBe(true);
    expect(palClassic.playerDmgPerHit).toBe(10);
    expect(palClassic.appliedPhysReduce).toBe(2);
    expect(palClassic.monsterDmgPerHit).toBe(8);
    expect(palClassic.rounds).toBe(5);
    expect(palClassic.monsterHits).toBe(4);
    expect(palClassic.thornsDamage).toBe(0);
    expect(palClassic.damage).toBe(32);
    expect(palClassic.severity).toBe('safe');
    expect(formatDamageBadge(palClassic)).toBe('32');

    // Casual Paladin: extraPhysReduce = 2 AND monster HP/ATK scaled by 0.88 (hp=44, atk=18)
    // 44 / 10 = 5 rounds -> 4 hits * (18 - 10 - 2 = 6) = 24
    const palCasual = calculateCombatPreview(
      makePlayer({ hp: 1000, atk: 15, def: 10 }),
      makeMonster({ hp: 50, atk: 20, def: 5 }),
      'casual',
    );
    expect(palCasual.difficulty).toBe('casual');
    expect(palCasual.appliedPhysReduce).toBe(2);
    expect(palCasual.monsterDmgPerHit).toBe(6);
    expect(palCasual.damage).toBe(24);

    // Classic Arcanist: extraPhysReduce = 0 -> monsterDmgPerHit = 10 -> damage = 40
    const arcClassic = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 15, def: 10 }),
      makeMonster({ hp: 50, atk: 20, def: 5 }),
      'classic',
    );
    expect(arcClassic.appliedPhysReduce).toBe(0);
    expect(arcClassic.monsterDmgPerHit).toBe(10);
    expect(arcClassic.damage).toBe(40);
  });

  it('handles zero-damage win, unbreakable defense, and exact severity bands', () => {
    const highDef = calculateCombatPreview(
      makePlayer({ hp: 500, atk: 17, def: 26 }),
      makeMonster({ hp: 100, atk: 25, def: 5 }),
    );
    expect(highDef.canWin).toBe(true);
    expect(highDef.damage).toBe(0);
    expect(highDef.severity).toBe('zero');
    expect(formatDamageBadge(highDef)).toBe('0');

    const unbreakable = calculateCombatPreview(
      makePlayer({ hp: 2000, atk: 20, def: 10 }),
      makeMonster({ hp: 50, atk: 15, def: 20 }),
    );
    expect(unbreakable.cannotBreakDef).toBe(true);
    expect(unbreakable.needAtkToBreak).toBe(1);
    expect(unbreakable.damage).toBe(Infinity);
    expect(formatDamageBadge(unbreakable)).toBe('∞');
    expect(getCombatBlockedReason(unbreakable, makeMonster({ name: '铁壳怪', def: 20 }))).toContain('+1');

    // Exact severity bands (<25% safe, 25%-74% warn, >=75% danger, >=hp fatal)
    const m = (dmg: number) => makeMonster({ hp: 20, atk: 10 + dmg, def: 0 });
    const p = makePlayer({ heroClass: 'arcanist', hp: 100, atk: 10, def: 10 }); // 2 rounds -> 1 hit
    expect(calculateCombatPreview(p, m(0)).severity).toBe('zero');
    expect(calculateCombatPreview(p, m(24)).severity).toBe('safe');
    expect(calculateCombatPreview(p, m(25)).severity).toBe('warn');
    expect(calculateCombatPreview(p, m(74)).severity).toBe('warn');
    expect(calculateCombatPreview(p, m(75)).severity).toBe('danger');
    expect(calculateCombatPreview(p, m(99)).severity).toBe('danger');
    expect(calculateCombatPreview(p, m(100)).canWin).toBe(false);
    expect(calculateCombatPreview(p, m(100)).severity).toBe('fatal');
    expect(calculateCombatPreview(p, m(100)).needHpToSurvive).toBe(1);
    expect(formatDamageBadge(calculateCombatPreview(p, m(100)))).toBe('💀');
  });

  it('applies first_strike, double_hit, and triple_hit accurately (and triple_hit supersedes double_hit)', () => {
    const pArc = makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 20, def: 10 }); // Rank 0 (power 30 < 52)
    // playerDmg = 15 vs hp 45 -> 3 rounds; monsterDmg = 25 - 10 = 15

    const firstStrike = calculateCombatPreview(
      pArc,
      makeMonster({ hp: 45, atk: 25, def: 5, traits: ['first_strike'] }),
    );
    expect(firstStrike.rounds).toBe(3);
    expect(firstStrike.monsterHits).toBe(3);
    expect(firstStrike.damage).toBe(45);

    // 1-shot vs first_strike still suffers 1 hit
    const oneShotFS = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 49, def: 2 }), // power 51 < 52
      makeMonster({ hp: 40, atk: 30, def: 5, traits: ['first_strike'] }),
    );
    expect(oneShotFS.rounds).toBe(1);
    expect(oneShotFS.monsterHits).toBe(1);
    expect(oneShotFS.damage).toBe(28);

    const doubleHit = calculateCombatPreview(
      pArc,
      makeMonster({ hp: 45, atk: 25, def: 5, traits: ['double_hit'] }),
    );
    expect(doubleHit.monsterHits).toBe(4); // (3 - 1) * 2
    expect(doubleHit.damage).toBe(60);

    const tripleHit = calculateCombatPreview(
      pArc,
      makeMonster({ hp: 45, atk: 25, def: 5, traits: ['triple_hit'] }),
    );
    expect(tripleHit.monsterHits).toBe(6); // (3 - 1) * 3
    expect(tripleHit.damage).toBe(90);

    const fsTriple = calculateCombatPreview(
      pArc,
      makeMonster({ hp: 45, atk: 25, def: 5, traits: ['first_strike', 'triple_hit'] }),
    );
    expect(fsTriple.monsterHits).toBe(9); // 3 * 3
    expect(fsTriple.damage).toBe(135);

    // If both double_hit and triple_hit appear, triple_hit (3x) takes precedence
    const bothMulti = calculateCombatPreview(
      pArc,
      makeMonster({ hp: 45, atk: 25, def: 5, traits: ['double_hit', 'triple_hit'] }),
    );
    expect(bothMulti.monsterHits).toBe(6);
  });

  it('applies thorns (ceil(hit * rate) per hero strike, ignoring DEF, incl. Berserker first-hit burst & 1-shot)', () => {
    // 1. Arcanist Rank 0, high DEF (monsterDmg = 0) vs thorns (default 0.2):
    // atk 26 vs def 5 -> dmgPerHit = 21 -> hp 63 -> 3 rounds -> 3 * ceil(21 * 0.2 = 4.2 -> 5) = 15 thorns dmg!
    const pArc = makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 26, def: 25 }); // power 51 (Rank 0)
    const mThorns = makeMonster({ hp: 63, atk: 20, def: 5, traits: ['thorns'] });
    const prevArc = calculateCombatPreview(pArc, mThorns);
    expect(prevArc.monsterDmgPerHit).toBe(0);
    expect(prevArc.rounds).toBe(3);
    expect(prevArc.thornsDamage).toBe(15);
    expect(prevArc.damage).toBe(15);

    // 2. 1-shot kill STILL takes 1 strike of thorns recoil!
    const oneShotThorns = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 45, def: 5 }), // dmg 40 -> 1 round vs hp 30 -> ceil(40 * 0.2) = 8
      makeMonster({ hp: 30, atk: 5, def: 5, traits: ['thorns'] }),
    );
    expect(oneShotThorns.rounds).toBe(1);
    expect(oneShotThorns.monsterHits).toBe(0);
    expect(oneShotThorns.thornsDamage).toBe(8);
    expect(oneShotThorns.damage).toBe(8);

    // 3. Berserker first-hit burst (Classic v4.1 1.55x) reflects ceil(firstHitDamage * rate) on round 1 + ceil(playerDmgPerHit * rate) on later rounds!
    // atk 25 vs def 5 -> dmgPerHit = 20 -> firstHitDamage = ceil(20 * 1.55) = 31
    // monster hp = 60 -> 60 - 31 = 29 -> 1 + ceil(29 / 20) = 3 rounds
    // thornsRate = 0.25 -> firstHitThorns = ceil(31 * 0.25) = 8; later rounds = 2 * ceil(20 * 0.25) = 10 -> total 18
    const prevBers = calculateCombatPreview(
      makePlayer({ heroClass: 'berserker', hp: 1000, atk: 25, def: 20 }), // power 45 (Rank 0)
      makeMonster({ hp: 60, atk: 15, def: 5, traits: ['thorns'], thornsRate: 0.25 }),
      'classic',
    );
    expect(prevBers.firstHitDamage).toBe(31);
    expect(prevBers.rounds).toBe(3);
    expect(prevBers.thornsDamage).toBe(18);
    expect(prevBers.damage).toBe(18);

    // 4. Unbreakable DEF takes 0 thorns damage (and cannotWin)
    const unbreakThorns = calculateCombatPreview(
      makePlayer({ hp: 1000, atk: 10, def: 10 }),
      makeMonster({ hp: 50, atk: 20, def: 10, traits: ['thorns'] }),
    );
    expect(unbreakThorns.cannotBreakDef).toBe(true);
    expect(unbreakThorns.thornsDamage).toBe(0);
  });

  it('applies armor_pierce (floor(def * 0.5) + physDmgReduce) and magic (ignores DEF except Arcanist magicDefRatio)', () => {
    // 1. armor_pierce at odd DEF (def = 21 -> effectiveDef = 10)
    // Classic Arcanist Rank 0 (extraPhysReduce = 0): monster atk 35 -> 35 - 10 = 25/hit
    const mPierce = makeMonster({ hp: 40, atk: 35, def: 10, traits: ['armor_pierce'] });
    const arcPierceOdd = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 30, def: 21 }), // power 51 (Rank 0)
      mPierce,
      'classic',
    );
    expect(arcPierceOdd.isArmorPierce).toBe(true);
    expect(arcPierceOdd.monsterDmgPerHit).toBe(25);
    expect(arcPierceOdd.rounds).toBe(2);
    expect(arcPierceOdd.damage).toBe(25);

    // Classic Paladin Rank 0 (v4.1 extraPhysReduce = 2) still gets physDmgReduce against armor_pierce: 35 - 10 - 2 = 23
    const palPierce = calculateCombatPreview(
      makePlayer({ heroClass: 'paladin', hp: 1000, atk: 30, def: 21 }),
      mPierce,
      'classic',
    );
    expect(palPierce.isArmorPierce).toBe(true);
    expect(palPierce.appliedPhysReduce).toBe(2);
    expect(palPierce.monsterDmgPerHit).toBe(23);

    // 2. magic vs Paladin/Berserker ignores DEF & physReduce; Arcanist mitigates 45% (classic v4.1) / 50% (casual)
    const mMagic = makeMonster({ hp: 45, atk: 50, def: 5, traits: ['magic'] });
    const palMagic = calculateCombatPreview(
      makePlayer({ heroClass: 'paladin', hp: 1000, atk: 20, def: 30 }),
      mMagic,
      'classic',
    );
    expect(palMagic.appliedPhysReduce).toBe(0);
    expect(palMagic.magicMitigated).toBe(0);
    expect(palMagic.monsterDmgPerHit).toBe(50);
    expect(palMagic.nextDefThreshold).toBeNull();

    // Arcanist Classic (v4.1 0.45): floor(30 * 0.45) = 13 -> 50 - 13 = 37/hit
    const arcMagicClassic = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 20, def: 30 }),
      mMagic,
      'classic',
    );
    expect(arcMagicClassic.magicMitigated).toBe(13);
    expect(arcMagicClassic.monsterDmgPerHit).toBe(37);

    // Arcanist Casual (0.5) + 0.88x monster atk (round(50 * 0.88) = 44): floor(30 * 0.5) = 15 -> 44 - 15 = 29/hit
    const arcMagicCasual = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 20, def: 30 }),
      mMagic,
      'casual',
    );
    expect(arcMagicCasual.magicMitigated).toBe(15);
    expect(arcMagicCasual.monsterDmgPerHit).toBe(29);
  });

  it('applies vampire + silver_cross + thorns + triple_hit combos and calculateHolyWaterHeal (* 5, floor 600)', () => {
    // Combo: vampire (0.25) + thorns (0.2) + triple_hit + undead + Silver Cross (Rank 0 Arcanist)
    const p = makePlayer({ heroClass: 'arcanist', hp: 1000, atk: 30, def: 20, hasSilverCross: true }); // power 50 (Rank 0)
    const m = makeMonster({
      hp: 100,
      atk: 30,
      def: 10,
      traits: ['vampire', 'thorns', 'triple_hit'],
      tags: ['undead'],
    });
    // base = 20, cross = 40 -> rounds = ceil(100/40) = 3 -> monsterHits = (3-1)*3 = 6 -> turnDmg = 6 * (30-20) = 60
    // vampireDrain = floor(1000 * 0.25) = 250
    // thornsDamage = 3 * ceil(40 * 0.2) = 24
    // total = 250 + 60 + 24 = 334
    const prev = calculateCombatPreview(p, m, 'classic');
    expect(prev.hasCrossBonus).toBe(true);
    expect(prev.playerDmgPerHit).toBe(40);
    expect(prev.rounds).toBe(3);
    expect(prev.monsterHits).toBe(6);
    expect(prev.vampireDrain).toBe(250);
    expect(prev.thornsDamage).toBe(24);
    expect(prev.damage).toBe(334);

    // Holy Water v4 scaling: max(600, (atk + def) * 5)
    expect(calculateHolyWaterHeal({ atk: 10, def: 10 })).toBe(600);
    expect(calculateHolyWaterHeal({ atk: 60, def: 60 })).toBe(600);
    expect(calculateHolyWaterHeal({ atk: 120, def: 100 })).toBe(1100);
    expect(calculateHolyWaterHeal({ atk: 600, def: 600 })).toBe(6000);
  });
});

// =============================================================================
// 2. 7-Tier Gear -> 6-Stage Hero Progression & Dual Difficulty Scaling
// =============================================================================

describe('v4 7-Tier Gear -> 6-Stage Progression & Classic vs Casual Difficulty', () => {
  it('computes Hero Level (step 30), 7-Tier getEquipTier -> 6-Stage computeHeroRank, and rank progress', () => {
    expect(HERO_RANKS).toHaveLength(6);

    // computeHeroLevel: 1 + floor(max(0, atk + def - 20) / 30)
    expect(computeHeroLevel({ atk: 5, def: 5 })).toBe(1);
    expect(computeHeroLevel({ atk: 10, def: 10 })).toBe(1);
    expect(computeHeroLevel({ atk: 25, def: 24 })).toBe(1); // 49
    expect(computeHeroLevel({ atk: 25, def: 25 })).toBe(2); // 50
    expect(computeHeroLevel({ atk: 40, def: 40 })).toBe(3); // 80
    expect(computeHeroLevel({ atk: 500, def: 500 })).toBe(33); // 1000 -> 1 + 32

    // 7-tier gear -> 6-stage rank mapping
    expect(getEquipTier(null)).toBe(0);
    expect(getEquipTier('sword_iron')).toBe(1);
    expect(getEquipTier('shield_steel')).toBe(2);
    expect(getEquipTier('sword_silver')).toBe(3);
    expect(getEquipTier('shield_frost')).toBe(4);
    expect(getEquipTier('sword_molten')).toBe(5);
    expect(getEquipTier('shield_holy')).toBe(6);
    expect(getEquipTier('sword_ember')).toBe(7);

    expect(mapEquipTierToRank(0)).toBe(0);
    expect(mapEquipTierToRank(1)).toBe(1);
    expect(mapEquipTierToRank(2)).toBe(2);
    expect(mapEquipTierToRank(3)).toBe(2);
    expect(mapEquipTierToRank(4)).toBe(3);
    expect(mapEquipTierToRank(5)).toBe(4);
    expect(mapEquipTierToRank(6)).toBe(4);
    expect(mapEquipTierToRank(7)).toBe(5);

    // Pure power-sum thresholds: 0 / 52 / 140 / 320 / 620 / 1050
    expect(computeHeroRank({ atk: 25, def: 26 })).toBe(0); // 51
    expect(computeHeroRank({ atk: 26, def: 26 })).toBe(1); // 52
    expect(computeHeroRank({ atk: 70, def: 69 })).toBe(1); // 139
    expect(computeHeroRank({ atk: 70, def: 70 })).toBe(2); // 140
    expect(computeHeroRank({ atk: 160, def: 159 })).toBe(2); // 319
    expect(computeHeroRank({ atk: 160, def: 160 })).toBe(3); // 320
    expect(computeHeroRank({ atk: 310, def: 309 })).toBe(3); // 619
    expect(computeHeroRank({ atk: 310, def: 310 })).toBe(4); // 620
    expect(computeHeroRank({ atk: 525, def: 524 })).toBe(4); // 1049
    expect(computeHeroRank({ atk: 525, def: 525 })).toBe(5); // 1050

    // Gear-tier triggers override low power
    expect(computeHeroRank({ atk: 10, def: 10, sword: 'sword_frost' })).toBe(3);
    expect(computeHeroRank({ atk: 10, def: 10, shield: 'shield_molten' })).toBe(4);
    expect(computeHeroRank({ atk: 10, def: 10, sword: 'sword_ember' })).toBe(5);

    const prog0 = getNextHeroRankProgress({ atk: 13, def: 13 }); // power 26 / 52
    expect(prog0.currentRank).toBe(0);
    expect(prog0.targetPower).toBe(52);
    expect(prog0.progressRatio).toBeCloseTo(0.5, 5);
  });

  it('enforces Classic Precision tightening vs Casual generosity across rank heals, class tuning, monster scaling, and starter keys', () => {
    // 1. Rank post-kill heals: Classic v4.1 [0,0,0,15,35,70] vs Casual [0,0,0,35,80,150]
    const classicHeals = ([0, 1, 2, 3, 4, 5] as HeroRank[]).map((r) =>
      getEffectiveRankPostKillHeal(r, 'classic'),
    );
    const casualHeals = ([0, 1, 2, 3, 4, 5] as HeroRank[]).map((r) =>
      getEffectiveRankPostKillHeal(r, 'casual'),
    );
    expect(classicHeals).toEqual([0, 0, 0, 15, 35, 70]);
    expect(casualHeals).toEqual([0, 0, 0, 35, 80, 150]);

    // 2. Class perk tuning differences between Classic v4.1 & Casual
    const palC = getEffectiveClassNumbers('paladin', 'classic');
    const palE = getEffectiveClassNumbers('paladin', 'casual');
    expect(palC.extraPhysReduce).toBe(2);
    expect(palC.potionMult).toBe(1.15);
    expect(palC.postKillHealMult).toBe(1.25);
    expect(palE.extraPhysReduce).toBe(2);
    expect(palE.potionMult).toBe(1.2);
    expect(palE.postKillHealMult).toBe(1.25);

    const berC = getEffectiveClassNumbers('berserker', 'classic');
    const berE = getEffectiveClassNumbers('berserker', 'casual');
    expect(berC.shopDefPenalty).toBe(0);
    expect(berC.firstHitMult).toBe(1.55);
    expect(berC.killLeechRate).toBe(0.06);
    expect(berE.shopDefPenalty).toBe(0);
    expect(berE.firstHitMult).toBe(1.6);
    expect(berE.killLeechRate).toBe(0.08);

    const arcC = getEffectiveClassNumbers('arcanist', 'classic');
    const arcE = getEffectiveClassNumbers('arcanist', 'casual');
    expect(arcC.magicDefRatio).toBe(0.45);
    expect(arcC.goldMult).toBe(1.2);
    expect(arcC.expMult).toBe(1.15);
    expect(arcC.goldShopDiscount).toBe(0.88);
    expect(arcE.magicDefRatio).toBe(0.5);
    expect(arcE.goldMult).toBe(1.25);
    expect(arcE.expMult).toBe(1.2);
    expect(arcE.goldShopDiscount).toBe(0.85);

    // 3. Monster scaling: 1.0x in Classic vs 0.88x (HP, ATK, auraDamage) in Casual
    const rawM = makeMonster({ hp: 1000, atk: 200, def: 100, auraDamage: 100 });
    expect(getEffectiveMonster(rawM, 'classic')).toBe(rawM);
    const casualM = getEffectiveMonster(rawM, 'casual');
    expect(casualM.hp).toBe(880);
    expect(casualM.atk).toBe(176);
    expect(casualM.def).toBe(100); // DEF unchanged
    expect(casualM.auraDamage).toBe(88);

    // 4. Casual bonus starting keys (+2Y/+1B) on top of class base keys
    expect(DIFFICULTY_DEFS.classic.extraStartKeys).toEqual({ yellow: 0, blue: 0, red: 0 });
    expect(DIFFICULTY_DEFS.casual.extraStartKeys).toEqual({ yellow: 2, blue: 1, red: 0 });

    const eng = new GameEngine(createSandboxContent(), {
      saveManager: new SaveManager(createMemoryStorage()),
    });
    eng.startNewGame('paladin', 'classic');
    expect(eng.getDifficulty()).toBe('classic');
    expect(eng.getState().player.keys).toEqual({ yellow: 1, blue: 0, red: 0 });

    eng.startNewGame('paladin', 'casual');
    expect(eng.getDifficulty()).toBe('casual');
    expect(eng.getState().player.keys).toEqual({ yellow: 3, blue: 1, red: 0 });

    eng.startNewGame('arcanist', 'classic');
    expect(eng.getState().player.keys).toEqual({ yellow: 2, blue: 1, red: 0 });

    eng.startNewGame('arcanist', 'casual');
    expect(eng.getState().player.keys).toEqual({ yellow: 4, blue: 2, red: 0 });

    // 5. postKillHeal never rescues hero from lethal damage (player.hp === damage -> fatal)
    const fatalHeal = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 100, atk: 20, def: 10, sword: 'sword_ember' }),
      makeMonster({ hp: 70, atk: 120, def: 10 }), // R5 dmg = 35 -> 2 rounds -> 1 hit * (120-10-10=100)
      'classic',
    );
    expect(fatalHeal.canWin).toBe(false);
    expect(fatalHeal.postKillHeal).toBe(0);

    const surviveHeal = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 101, atk: 20, def: 10, sword: 'sword_ember' }),
      makeMonster({ hp: 70, atk: 120, def: 10 }),
      'classic',
    );
    expect(surviveHeal.canWin).toBe(true);
    expect(surviveHeal.postKillHeal).toBe(70);
  });

  it('applies all 3 class economy/item/shop passives accurately under Classic & Casual', () => {
    expect(HERO_CLASS_LIST.map((c) => c.id)).toEqual(['paladin', 'berserker', 'arcanist']);
    expect(isValidHeroClass('paladin')).toBe(true);
    expect(isValidHeroClass('unknown')).toBe(false);
    expect(getHeroClassDef(undefined).id).toBe('paladin');
    expect(HERO_CLASSES.paladin.startingStats).toEqual({
      hp: 1000,
      atk: 10,
      def: 10,
      keys: { yellow: 1, blue: 0, red: 0 },
    });

    // Paladin Classic v4.1: gem_blue +4 DEF, potion_red (140 * 1.15 = 161)
    const palContent = createSandboxContent();
    palContent.floors[0].grid[5][6] = { tile: 'floor', itemId: 'gem_blue' };
    palContent.floors[0].grid[5][7] = { tile: 'floor', itemId: 'potion_red' };
    const palEng = new GameEngine(palContent, {
      heroClass: 'paladin',
      difficulty: 'classic',
      saveManager: new SaveManager(createMemoryStorage()),
    });
    palEng.move('right');
    expect(palEng.getState().player.def).toBe(14);
    palEng.move('right');
    expect(palEng.getState().player.hp).toBe(1000 + Math.round(ITEMS.potion_red.hp! * 1.15));

    // Berserker Classic v4.1: gem_red +4 ATK, shopDefPenalty = 0 (full +4 DEF!), kill leech 6%
    const berContent = createSandboxContent({ gold: 100, exp: 100, hp: 500, atk: 25, def: 10 });
    berContent.floors[0].grid[5][6] = { tile: 'floor', itemId: 'gem_red' };
    berContent.floors[0].grid[5][7] = { tile: 'floor', monsterId: 'skeleton' }; // hp 100 -> 6% leech = 6
    berContent.floors[0].grid[4][5] = { tile: 'floor', npcId: 'npc_altar_1' };
    berContent.floors[0].grid[6][5] = { tile: 'floor', npcId: 'npc_elder_1' };
    const berEng = new GameEngine(berContent, {
      heroClass: 'berserker',
      difficulty: 'classic',
      saveManager: new SaveManager(createMemoryStorage()),
    });
    expect(berEng.getEffectiveShopOption('altar_1', 'def')?.def).toBe(4); // shopDefPenalty removed in v4.1!
    expect(berEng.getEffectiveShopOption('altar_1', 'def')?.defPenalized).toBe(false);
    expect(berEng.getEffectiveShopOption('elder_1', 'def1')?.def).toBe(1);
    berEng.move('up');
    berEng.buyShopOption('altar_1', 'def');
    expect(berEng.getState().player.def).toBe(14);
    berEng.closeShop();
    berEng.move('right'); // gem_red +4 ATK
    expect(berEng.getState().player.atk).toBe(29);
    const hpBefore = berEng.getState().player.hp;
    const prev = berEng.getCombatPreview('skeleton');
    expect(prev.killLeechHeal).toBe(6);
    berEng.move('right');
    expect(berEng.getState().player.hp).toBe(hpBefore - prev.damage + prev.postKillHeal);

    // Arcanist Classic v4.1 (gold +20%, exp +15%, gold shop 88%) vs Casual (gold +25%, exp +20%, gold shop 85%)
    const arcContent = createSandboxContent({ gold: 100, exp: 30, atk: 25, def: 10 });
    arcContent.floors[0].grid[5][6] = { tile: 'floor', monsterId: 'skeleton' }; // gold 12, exp 8
    arcContent.floors[0].grid[4][5] = { tile: 'floor', npcId: 'npc_altar_1' }; // gold cost 20
    arcContent.floors[0].grid[6][5] = { tile: 'floor', npcId: 'npc_elder_1' }; // exp cost 30
    const arcClassic = new GameEngine(arcContent, {
      heroClass: 'arcanist',
      difficulty: 'classic',
      saveManager: new SaveManager(createMemoryStorage()),
    });
    expect(arcClassic.getEffectiveShopOption('altar_1', 'atk')?.cost).toBe(18); // round(20 * 0.88)
    expect(arcClassic.getEffectiveShopOption('elder_1', 'atk5')?.cost).toBe(30); // EXP not discounted
    arcClassic.move('right');
    expect(arcClassic.getState().player.gold).toBe(100 + Math.ceil(12 * 1.2)); // +15
    expect(arcClassic.getState().player.exp).toBe(30 + Math.ceil(8 * 1.15)); // +10

    const arcCasual = new GameEngine(arcContent, {
      heroClass: 'arcanist',
      difficulty: 'casual',
      saveManager: new SaveManager(createMemoryStorage()),
    });
    expect(arcCasual.getEffectiveShopOption('altar_1', 'atk')?.cost).toBe(17); // round(20 * 0.85)
    arcCasual.move('right');
    expect(arcCasual.getState().player.gold).toBe(100 + Math.ceil(12 * 1.25)); // +15
    expect(arcCasual.getState().player.exp).toBe(30 + Math.ceil(8 * 1.2)); // +10
  });
});

// =============================================================================
// 3. Exact nextAtkThreshold & nextDefThreshold (3 Classes × 8 Traits × 2 Difficulties)
// =============================================================================

describe('v4 Exact nextAtkThreshold & nextDefThreshold Across Classes, Traits & Difficulties', () => {
  it('computes exact minimal needAtk and needDef across all 3 classes, 8 traits, rank boundaries, and both difficulties', () => {
    const cases: Array<{
      label: string;
      player: CombatPlayerStats;
      monster: MonsterDef;
      difficulty: DifficultyMode;
    }> = [
      {
        label: 'Classic Paladin normal',
        player: makePlayer({ heroClass: 'paladin', hp: 1000, atk: 18, def: 10 }),
        monster: makeMonster({ hp: 100, atk: 30, def: 8 }),
        difficulty: 'classic',
      },
      {
        label: 'Classic Paladin vs thorns + triple_hit',
        player: makePlayer({ heroClass: 'paladin', hp: 4000, atk: 190, def: 150, sword: 'sword_frost' }),
        monster: makeMonster({ hp: 900, atk: 220, def: 110, traits: ['thorns', 'triple_hit'] }),
        difficulty: 'classic',
      },
      {
        label: 'Classic Paladin vs armor_pierce (even DEF -> needs +2 DEF)',
        player: makePlayer({ heroClass: 'paladin', hp: 3000, atk: 150, def: 120, sword: 'sword_silver' }),
        monster: makeMonster({ hp: 800, atk: 180, def: 90, traits: ['armor_pierce', 'double_hit'] }),
        difficulty: 'classic',
      },
      {
        label: 'Classic Paladin vs armor_pierce (odd DEF -> needs +1 DEF)',
        player: makePlayer({ heroClass: 'paladin', hp: 3000, atk: 150, def: 121, sword: 'sword_silver' }),
        monster: makeMonster({ hp: 800, atk: 180, def: 90, traits: ['armor_pierce', 'double_hit'] }),
        difficulty: 'classic',
      },
      {
        label: 'Classic Berserker 1.45x first strike -> 1-shot threshold',
        player: makePlayer({ heroClass: 'berserker', hp: 880, atk: 15, def: 6 }),
        monster: makeMonster({ hp: 19, atk: 30, def: 5 }),
        difficulty: 'classic',
      },
      {
        label: 'Casual Berserker 1.6x first strike + thorns + Rank 2->3 boundary',
        player: makePlayer({ heroClass: 'berserker', hp: 3500, atk: 169, def: 150, hasSilverCross: true }), // power 319 (Rank 2)
        monster: makeMonster({ hp: 1400, atk: 240, def: 90, traits: ['thorns', 'first_strike'], tags: ['undead'] }),
        difficulty: 'casual',
      },
      {
        label: 'Classic Arcanist vs magic (0.4 DEF mitigation)',
        player: makePlayer({ heroClass: 'arcanist', hp: 2000, atk: 40, def: 21 }), // floor(21*0.4)=8; def 23 -> floor(23*0.4)=9 (+2 DEF!)
        monster: makeMonster({ hp: 210, atk: 70, def: 15, traits: ['magic'] }),
        difficulty: 'classic',
      },
      {
        label: 'Casual Arcanist vs magic (0.5 DEF mitigation, even DEF)',
        player: makePlayer({ heroClass: 'arcanist', hp: 2000, atk: 40, def: 20 }), // floor(20*0.5)=10; +2 DEF -> 11
        monster: makeMonster({ hp: 210, atk: 70, def: 15, traits: ['magic'] }),
        difficulty: 'casual',
      },
      {
        label: 'Classic Arcanist vs 50F Final Boss (magic + double_hit + demon + Silver Cross)',
        player: makePlayer({
          heroClass: 'arcanist',
          hp: 15000,
          atk: 900,
          def: 850,
          sword: 'sword_ember',
          shield: 'shield_ember',
          hasSilverCross: true,
        }),
        monster: MONSTERS.boss_primordial_shadow,
        difficulty: 'classic',
      },
      {
        label: 'Classic Berserker vs 30F Boss (armor_pierce + double_hit)',
        player: makePlayer({
          heroClass: 'berserker',
          hp: 6000,
          atk: 400,
          def: 350,
          sword: 'sword_frost',
          shield: 'shield_frost',
        }),
        monster: MONSTERS.boss_frost_dragon_knight,
        difficulty: 'classic',
      },
    ];

    for (const { label, player, monster, difficulty } of cases) {
      const base = calculateCombatPreview(player, monster, difficulty);
      const cls = getEffectiveClassNumbers(player.heroClass, difficulty);

      if (base.nextAtkThreshold) {
        const { needAtk, savedHp } = base.nextAtkThreshold;
        expect(needAtk, `${label}: needAtk >= 1`).toBeGreaterThanOrEqual(1);
        expect(savedHp, `${label}: savedHp > 0`).toBeGreaterThan(0);

        const boostedAtk = calculateCombatPreview(
          { ...player, atk: player.atk + needAtk },
          monster,
          difficulty,
        );
        expect(boostedAtk.rounds, `${label}: rounds decreased`).toBeLessThan(base.rounds);
        expect(base.damage - boostedAtk.damage, `${label}: exact ATK savedHp`).toBe(savedHp);

        if (needAtk > 1) {
          const subAtk = calculateCombatPreview(
            { ...player, atk: player.atk + needAtk - 1 },
            monster,
            difficulty,
          );
          expect(subAtk.rounds, `${label}: needAtk must be minimal`).toBe(base.rounds);
        }
      }

      const isMagic = monster.traits.includes('magic');
      if (isMagic && cls.magicDefRatio === 0) {
        expect(base.nextDefThreshold, `${label}: non-Arcanist magic DEF threshold null`).toBeNull();
      } else if (base.monsterDmgPerHit > 0 && base.monsterHits > 0) {
        expect(base.nextDefThreshold, `${label}: non-null nextDefThreshold`).not.toBeNull();
        const { needDef, savedHp: defSaved } = base.nextDefThreshold!;
        expect(needDef, `${label}: needDef >= 1`).toBeGreaterThanOrEqual(1);
        expect(defSaved, `${label}: defSaved > 0`).toBeGreaterThan(0);

        const boostedDef = calculateCombatPreview(
          { ...player, def: player.def + needDef },
          monster,
          difficulty,
        );
        expect(base.damage - boostedDef.damage, `${label}: exact DEF savedHp`).toBe(defSaved);

        if (needDef > 1) {
          const subDef = calculateCombatPreview(
            { ...player, def: player.def + needDef - 1 },
            monster,
            difficulty,
          );
          expect(base.damage - subDef.damage, `${label}: needDef must be minimal`).toBe(0);
        }
      }
    }

    // Explicit armor_pierce even/odd check
    const pierceM = makeMonster({ hp: 200, atk: 120, def: 40, traits: ['armor_pierce'] });
    const evenPierce = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 2000, atk: 80, def: 60 }), // floor(60*0.5)=30, floor(61*0.5)=30, floor(62*0.5)=31
      pierceM,
      'classic',
    );
    expect(evenPierce.nextDefThreshold?.needDef).toBe(2);

    const oddPierce = calculateCombatPreview(
      makePlayer({ heroClass: 'arcanist', hp: 2000, atk: 80, def: 61 }), // floor(61*0.5)=30, floor(62*0.5)=31
      pierceM,
      'classic',
    );
    expect(oddPierce.nextDefThreshold?.needDef).toBe(1);
  });
});

// =============================================================================
// 4. Boss Battle Transcript Exact Single-HP Invariants (5 Major Bosses + Combos)
// =============================================================================

describe('v4 buildBossBattleTranscript Exact Single-HP Arithmetic Invariants', () => {
  it('matches calculateCombatPreview to the single HP across all 5 Major Bosses + Thorns/TripleHit MiniBosses x 3 Classes x 2 Difficulties', () => {
    const comboBoss = makeMonster({
      id: 'boss_blood_lord',
      name: '全特性混沌魔主',
      hp: 2600,
      atk: 310,
      def: 150,
      gold: 300,
      exp: 250,
      traits: ['vampire', 'first_strike', 'triple_hit', 'thorns', 'armor_pierce'],
      vampireRate: 0.2,
      thornsRate: 0.2,
      tags: ['undead', 'boss'],
    });

    const scenarios: Array<{
      label: string;
      monster: MonsterDef;
      basePlayer: Omit<CombatPlayerStats, 'heroClass'>;
    }> = [
      {
        label: '10F Skeleton Captain (double_hit + undead)',
        monster: MONSTERS.boss_skeleton_captain,
        basePlayer: { hp: 2400, atk: 125, def: 105, sword: 'sword_steel', shield: 'shield_steel', hasSilverCross: false },
      },
      {
        label: '20F Blood Lord (vampire + undead + Silver Cross)',
        monster: MONSTERS.boss_blood_lord,
        basePlayer: { hp: 5000, atk: 265, def: 245, sword: 'sword_silver', shield: 'shield_silver', hasSilverCross: true },
      },
      {
        label: '30F Frost Dragon Knight (armor_pierce + double_hit)',
        monster: MONSTERS.boss_frost_dragon_knight,
        basePlayer: { hp: 7000, atk: 430, def: 400, sword: 'sword_frost', shield: 'shield_frost', hasSilverCross: true },
      },
      {
        label: '40F False Demon King (armor_pierce + double_hit, non-demon)',
        monster: MONSTERS.boss_false_demon_king,
        basePlayer: { hp: 9000, atk: 650, def: 620, sword: 'sword_holy', shield: 'shield_holy', hasSilverCross: true },
      },
      {
        label: '50F Primordial Shadow (magic + double_hit + demon + Silver Cross)',
        monster: MONSTERS.boss_primordial_shadow,
        basePlayer: { hp: 22000, atk: 1020, def: 960, sword: 'sword_ember', shield: 'shield_ember', hasSilverCross: true },
      },
      {
        label: '35F Forge Demon MiniBoss (thorns + triple_hit + demon + Silver Cross)',
        monster: MONSTERS.miniboss_forge_demon,
        basePlayer: { hp: 8000, atk: 540, def: 520, sword: 'sword_molten', shield: 'shield_molten', hasSilverCross: true },
      },
      {
        label: 'Full Combo Boss (vampire + first_strike + triple_hit + thorns + armor_pierce)',
        monster: comboBoss,
        basePlayer: { hp: 9000, atk: 340, def: 320, sword: 'sword_frost', shield: 'shield_frost', hasSilverCross: true },
      },
    ];

    for (const difficulty of ['classic', 'casual'] as const) {
      for (const heroClass of ['paladin', 'berserker', 'arcanist'] as const) {
        for (const { label, monster, basePlayer } of scenarios) {
          const player: CombatPlayerStats = { ...basePlayer, heroClass };
          const effMonster = getEffectiveMonster(monster, difficulty);
          const preview = calculateCombatPreview(player, monster, difficulty);
          const transcript = buildBossBattleTranscript(player, monster, difficulty);
          const tag = `[${difficulty}/${heroClass}] ${label}`;

          expect(preview.canWin, `${tag}: winnable`).toBe(true);
          expect(transcript.canWin, `${tag}: transcript canWin`).toBe(true);
          expect(transcript.difficulty, `${tag}: difficulty`).toBe(difficulty);
          expect(transcript.heroClass, `${tag}: heroClass`).toBe(heroClass);
          expect(transcript.initialBossHp, `${tag}: effMonster.hp`).toBe(effMonster.hp);
          expect(transcript.totalDamage, `${tag}: totalDamage`).toBe(preview.damage);
          expect(transcript.thornsDamage, `${tag}: thornsDamage`).toBe(preview.thornsDamage);
          expect(transcript.vampireDrain, `${tag}: vampireDrain`).toBe(preview.vampireDrain);
          expect(transcript.postKillHeal, `${tag}: postKillHeal`).toBe(preview.postKillHeal);
          expect(transcript.finalHeroHpBeforeHeal, `${tag}: finalHeroHpBeforeHeal`).toBe(
            player.hp - preview.damage,
          );
          expect(transcript.finalHeroHp, `${tag}: finalHeroHp`).toBe(
            player.hp - preview.damage + preview.postKillHeal,
          );

          // Step-by-step exact replay
          let simHeroHp = player.hp;
          let simBossHp = effMonster.hp;
          let totalDamageTaken = 0;
          let totalThorns = 0;
          let heroStrikes = 0;
          let bossSubHits = 0;
          let finishers = 0;

          for (let i = 0; i < transcript.steps.length; i++) {
            const step = transcript.steps[i];
            expect(step.index, `${tag}: sequential index`).toBe(i + 1);

            if (step.kind === 'vampire_drain') {
              expect(i).toBe(0);
              expect(step.round).toBe(0);
              simHeroHp -= step.damage;
              totalDamageTaken += step.damage;
            } else if (step.kind === 'hero_strike') {
              heroStrikes++;
              const expHeroDmg =
                step.round === 1 ? preview.firstHitDamage : preview.playerDmgPerHit;
              expect(step.damage, `${tag}: hero dmg r${step.round}`).toBe(expHeroDmg);
              simBossHp = Math.max(0, simBossHp - step.damage);
              const recoil = step.thornsRecoil ?? 0;
              simHeroHp -= recoil;
              totalThorns += recoil;
              totalDamageTaken += recoil;
              if (step.isFinisher) finishers++;
            } else if (step.kind === 'boss_strike') {
              const expHits = monster.traits.includes('triple_hit')
                ? 3
                : monster.traits.includes('double_hit')
                  ? 2
                  : 1;
              expect(step.hitCount).toBe(expHits);
              expect(Boolean(step.isTripleHit)).toBe(monster.traits.includes('triple_hit'));
              expect(Boolean(step.isArmorPierce)).toBe(
                !monster.traits.includes('magic') && monster.traits.includes('armor_pierce'),
              );
              expect(step.damage).toBe(preview.monsterDmgPerHit * expHits);
              simHeroHp -= step.damage;
              totalDamageTaken += step.damage;
              bossSubHits += expHits;
            }

            expect(step.heroHpAfter, `${tag}: step ${step.index} heroHpAfter`).toBe(simHeroHp);
            expect(step.bossHpAfter, `${tag}: step ${step.index} bossHpAfter`).toBe(simBossHp);
          }

          expect(totalDamageTaken, `${tag}: sum damage === preview.damage`).toBe(preview.damage);
          expect(totalThorns, `${tag}: sum thorns === preview.thornsDamage`).toBe(preview.thornsDamage);
          expect(heroStrikes, `${tag}: hero strikes === rounds`).toBe(preview.rounds);
          expect(bossSubHits, `${tag}: boss sub-hits === monsterHits`).toBe(preview.monsterHits);
          expect(simHeroHp, `${tag}: simHeroHp === finalHeroHpBeforeHeal`).toBe(
            transcript.finalHeroHpBeforeHeal,
          );
          expect(simBossHp, `${tag}: boss HP === 0`).toBe(0);
          expect(finishers, `${tag}: 1 finisher`).toBe(1);
        }
      }
    }
  });
});

// =============================================================================
// 5. v4 17x17 GameEngine Mechanics, Puzzles, Relics, BFS & Floor Summary
// =============================================================================

describe('v4 17x17 GameEngine Puzzles, Hazards, Relics, BFS & Save v2', () => {
  it('handles pressure plates (plate -> plate_active -> opens matching door_gate) and Undo rollback', () => {
    const content = createSandboxContent({ hp: 1000, atk: 20, def: 15 });
    const g = content.floors[0].grid;
    g[5][6] = { tile: 'door_gate', plateId: 'gate_alpha', gateHint: '先踩踏机关压板' };
    g[5][7] = { tile: 'floor', itemId: 'gem_red' };
    g[4][5] = { tile: 'plate', plateId: 'gate_alpha' };
    g[3][5] = { tile: 'door_gate', plateId: 'gate_alpha' }; // 2nd gate linked to same plate
    g[3][6] = { tile: 'door_gate', plateId: 'gate_other' }; // unrelated gate must stay closed

    const eng = new GameEngine(content, {
      saveManager: new SaveManager(createMemoryStorage()),
    });

    // Bumping locked door_gate fails cleanly
    const blocked = eng.move('right');
    expect(blocked.ok).toBe(false);
    expect(blocked.events.some((e) => e.type === 'door_locked')).toBe(true);
    expect(eng.getCell(6, 5)?.tile).toBe('door_gate');

    // Step onto plate -> flips to plate_active, opens ALL matching gate_alpha doors, leaves gate_other closed!
    const stepPlate = eng.move('up');
    expect(stepPlate.ok).toBe(true);
    const plateEvt = stepPlate.events.find((e) => e.type === 'plate_triggered');
    expect(plateEvt?.type === 'plate_triggered' && plateEvt.plateId).toBe('gate_alpha');
    expect(plateEvt?.type === 'plate_triggered' && plateEvt.openedGates.length).toBe(2);
    expect(stepPlate.events.some((e) => e.type === 'visual_fx' && e.fx.sfx === 'plate')).toBe(true);
    expect(eng.getCell(5, 4)?.tile).toBe('plate_active');
    expect(eng.getCell(6, 5)?.tile).toBe('floor');
    expect(eng.getCell(5, 3)?.tile).toBe('floor');
    expect(eng.getCell(6, 3)?.tile).toBe('door_gate'); // unrelated gate stays shut

    // Undo restores plate and both gates cleanly!
    expect(eng.undo().ok).toBe(true);
    expect(eng.getCell(5, 4)?.tile).toBe('plate');
    expect(eng.getCell(6, 5)?.tile).toBe('door_gate');
    expect(eng.getCell(5, 3)?.tile).toBe('door_gate');
  });

  it('handles terrain_frost & terrain_lava damage, fatal interception, and charm_frost / charm_flame immunity', () => {
    const content = createSandboxContent({ hp: 200, atk: 20, def: 15 });
    const g = content.floors[0].grid;
    g[5][6] = { tile: 'terrain_frost' }; // default 80
    g[5][7] = { tile: 'terrain_lava', terrainDamage: 150 }; // fatal at remaining 120 HP!
    g[4][5] = { tile: 'floor', itemId: 'charm_frost' };
    g[3][5] = { tile: 'floor', itemId: 'charm_flame' };

    const eng = new GameEngine(content, {
      saveManager: new SaveManager(createMemoryStorage()),
    });

    expect(eng.getCellStepHazard(6, 5).terrainDmg).toBe(80);
    expect(eng.getCellStepHazard(7, 5).terrainDmg).toBe(150);

    // Step onto frost: 200 - 80 = 120 HP
    const rFrost = eng.move('right');
    expect(rFrost.ok).toBe(true);
    expect(eng.getState().player.hp).toBe(120);
    expect(rFrost.events.some((e) => e.type === 'hazard_damage')).toBe(true);
    expect(rFrost.events.some((e) => e.type === 'visual_fx' && e.fx.sfx === 'terrain_hurt')).toBe(true);

    // Attempt to step onto lava (150 >= 120 HP): intercepted BEFORE moving!
    const rLavaFatal = eng.move('right');
    expect(rLavaFatal.ok).toBe(false);
    expect(eng.getState().player.hp).toBe(120);
    expect(eng.getState().playerPos).toEqual({ x: 6, y: 5 });

    // Return to (5,5), pick up charm_frost and charm_flame -> both terrains become 0 damage!
    eng.move('left'); // (5,5)
    eng.move('up'); // (5,4) charm_frost
    expect(eng.getState().player.hasFrostCharm).toBe(true);
    expect(eng.getCellStepHazard(6, 5).totalDmg).toBe(0);

    eng.move('up'); // (5,3) charm_flame
    expect(eng.getState().player.hasFlameCharm).toBe(true);
    expect(eng.getCellStepHazard(7, 5).totalDmg).toBe(0);

    // Walk across frost & lava with 0 damage!
    eng.move('down');
    eng.move('down');
    const hpBefore = eng.getState().player.hp;
    expect(eng.move('right').ok).toBe(true);
    expect(eng.move('right').ok).toBe(true);
    expect(eng.getState().player.hp).toBe(hpBefore);
  });

  it('handles aura_drain orthogonal step damage (classic & casual scaling), fatal pre-step interception, and clearing on kill', () => {
    const content = createSandboxContent({ hp: 150, atk: 500, def: 300 });
    const g = content.floors[0].grid;
    // Place spore_wraith (aura_drain, auraDamage: 70) at (6, 4) -> affects (6, 5) orthogonally!
    g[4][6] = { tile: 'floor', monsterId: 'spore_wraith' };
    g[5][6] = { tile: 'floor' }; // adjacent to spore_wraith!
    g[5][7] = { tile: 'floor' }; // safe

    const engClassic = new GameEngine(content, {
      difficulty: 'classic',
      saveManager: new SaveManager(createMemoryStorage()),
    });
    const classicAura = MONSTERS.spore_wraith.auraDamage!;
    expect(classicAura).toBeGreaterThan(0);
    expect(engClassic.getCellStepHazard(6, 5).auraDmg).toBe(classicAura);

    // Step into aura tile: takes exact auraDamage
    const rStep = engClassic.move('right');
    expect(rStep.ok).toBe(true);
    expect(engClassic.getState().player.hp).toBe(150 - classicAura);
    expect(rStep.events.some((e) => e.type === 'hazard_damage')).toBe(true);

    // Step to safe tile (7,5), then reduce HP <= auraDamage and verify stepping back to (6,5) is intercepted!
    engClassic.move('right'); // (7,5)
    engClassic.loadState({
      ...engClassic.getState(),
      player: { ...engClassic.getState().player, hp: classicAura },
    });
    const rFatalAura = engClassic.move('left');
    expect(rFatalAura.ok).toBe(false);
    expect(engClassic.getState().playerPos).toEqual({ x: 7, y: 5 });
    expect(engClassic.getState().player.hp).toBe(classicAura);

    // Casual difficulty scales auraDamage by 0.88
    const engCasual = new GameEngine(content, {
      difficulty: 'casual',
      saveManager: new SaveManager(createMemoryStorage()),
    });
    expect(engCasual.getCellStepHazard(6, 5).auraDmg).toBe(Math.round(classicAura * 0.88));

    // Killing the aura_drain monster removes the hazard immediately
    engCasual.move('right'); // (6,5)
    expect(engCasual.move('up').ok).toBe(true); // kill spore_wraith at (6,4)
    expect(engCasual.getCellStepHazard(6, 5).totalDmg).toBe(0);
  });

  it('handles Shadow Bomb (useBomb): destroys non-boss with 0 rewards, rejects boss/miniboss, unlocks gateClearFloor, and Undo restores', () => {
    const content = createSandboxContent({ hp: 1000, atk: 10, def: 10, bombs: 2 });
    const g = content.floors[0].grid;
    g[5][6] = { tile: 'floor', monsterId: 'obsidian_golem' }; // regular elite -> bombable!
    g[5][4] = { tile: 'floor', monsterId: 'boss_skeleton_captain' }; // boss -> immune!
    g[4][5] = { tile: 'floor', monsterId: 'miniboss_rot_sentinel' }; // miniboss -> immune!
    g[6][5] = { tile: 'floor' };

    const eng = new GameEngine(content, {
      saveManager: new SaveManager(createMemoryStorage()),
    });

    // Rejects boss
    const rBoss = eng.useBomb('left');
    expect(rBoss.ok).toBe(false);
    expect(eng.getState().player.bombs).toBe(2);
    expect(eng.getCell(4, 5)?.monsterId).toBe('boss_skeleton_captain');

    // Rejects miniboss
    const rMini = eng.useBomb('up');
    expect(rMini.ok).toBe(false);
    expect(eng.getState().player.bombs).toBe(2);
    expect(eng.getCell(5, 4)?.monsterId).toBe('miniboss_rot_sentinel');

    // Destroys unbreakable regular elite with 0 gold / 0 exp gained!
    const goldBefore = eng.getState().player.gold;
    const expBefore = eng.getState().player.exp;
    const rBomb = eng.useBomb('right');
    expect(rBomb.ok).toBe(true);
    expect(eng.getCell(6, 5)?.monsterId).toBeUndefined();
    expect(eng.getState().player.bombs).toBe(1);
    expect(eng.getState().bombsUsed).toBe(1);
    expect(eng.getState().player.gold).toBe(goldBefore);
    expect(eng.getState().player.exp).toBe(expBefore);
    expect(rBomb.events.some((e) => e.type === 'visual_fx' && e.fx.sfx === 'bomb')).toBe(true);

    // Undo restores monster, bombs, and bombsUsed cleanly!
    expect(eng.undo().ok).toBe(true);
    expect(eng.getCell(6, 5)?.monsterId).toBe('obsidian_golem');
    expect(eng.getState().player.bombs).toBe(2);
    expect(eng.getState().bombsUsed).toBe(0);
  });

  it('handles Symmetric Warp Feather (useWarpFeather): blocks on living-Boss floors, warps (x,y)->(16-x,16-y), triggers plate/item, blocks center/wall/monster/fatal, and Undo restores', () => {
    const content = createSandboxContent({ hp: 1000, atk: 20, def: 15, warpFeathers: 2 });
    const g = content.floors[0].grid;
    // Start at (5, 5) -> symmetric target is (11, 11)
    g[11][11] = { tile: 'plate', plateId: 'vault_exit', itemId: 'gem_red' };
    g[10][11] = { tile: 'door_gate', plateId: 'vault_exit' };

    const eng = new GameEngine(content, {
      saveManager: new SaveManager(createMemoryStorage()),
    });

    // While boss_skeleton_captain is alive at (8,8), Boss-floor spatial lock prevents warping!
    const lockedByBoss = eng.getWarpFeatherTarget();
    expect(lockedByBoss.valid).toBe(false);
    expect(lockedByBoss.reason).toContain('Boss');
    expect(eng.useWarpFeather().ok).toBe(false);
    expect(eng.getState().player.warpFeathers).toBe(2);

    // Clear the Boss -> symmetric warp unlocks cleanly!
    eng.getState().floors[1].grid[8][8].monsterId = undefined;

    const preview = eng.getWarpFeatherTarget();
    expect(preview.from).toEqual({ x: 5, y: 5 });
    expect(preview.to).toEqual({ x: 11, y: 11 });
    expect(preview.valid).toBe(true);

    const atkBefore = eng.getState().player.atk;
    const rWarp = eng.useWarpFeather();
    expect(rWarp.ok).toBe(true);
    expect(eng.getState().playerPos).toEqual({ x: 11, y: 11 });
    expect(eng.getState().player.warpFeathers).toBe(1);
    expect(eng.getState().warpsUsed).toBe(1);
    expect(eng.getState().player.atk).toBe(atkBefore + 3);
    expect(eng.getCell(11, 11)?.tile).toBe('plate_active');
    expect(eng.getCell(11, 10)?.tile).toBe('floor'); // vault exit gate opened!
    expect(rWarp.events.some((e) => e.type === 'visual_fx' && e.fx.sfx === 'warp')).toBe(true);

    // Undo restores position, feather count, item, plate, and gate!
    expect(eng.undo().ok).toBe(true);
    expect(eng.getState().playerPos).toEqual({ x: 5, y: 5 });
    expect(eng.getState().player.warpFeathers).toBe(2);
    expect(eng.getState().warpsUsed).toBe(0);
    expect(eng.getCell(11, 11)?.tile).toBe('plate');
    expect(eng.getCell(11, 11)?.itemId).toBe('gem_red');
    expect(eng.getCell(11, 10)?.tile).toBe('door_gate');

    // Blocked targets: wall, monster, NPC, door, fatal hazard, center (8,8)
    const liveGrid = eng.getState().floors[1].grid;
    liveGrid[11][11] = { tile: 'wall' };
    expect(eng.getWarpFeatherTarget().valid).toBe(false);
    expect(eng.useWarpFeather().ok).toBe(false);

    liveGrid[11][11] = { tile: 'floor', monsterId: 'slime_green' };
    expect(eng.getWarpFeatherTarget().valid).toBe(false);

    liveGrid[11][11] = { tile: 'floor', npcId: 'npc_fairy' };
    expect(eng.getWarpFeatherTarget().valid).toBe(false);

    liveGrid[11][11] = { tile: 'door_yellow' };
    expect(eng.getWarpFeatherTarget().valid).toBe(false);

    liveGrid[11][11] = { tile: 'terrain_lava', terrainDamage: 1500 };
    expect(eng.getWarpFeatherTarget().valid).toBe(false);

    // Center (8,8) -> symmetric target is self -> invalid
    eng.loadState({ ...eng.getState(), playerPos: { x: 8, y: 8 } });
    expect(eng.getWarpFeatherTarget().valid).toBe(false);
  });

  it('preserves core GameEngine regressions: fatal intercept, rank/level Undo, wall_cracked, Pickaxe/HolyWater, equipment no-downgrade, stairs/teleporter, and CC Dual Endings', () => {
    // 1. Fatal bump intercepted cleanly
    const eng = new GameEngine(createSandboxContent(), {
      saveManager: new SaveManager(createMemoryStorage()),
    });
    const hpStart = eng.getState().player.hp;
    const fatalRes = eng.move('left'); // obsidian_golem
    expect(fatalRes.ok).toBe(false);
    expect(fatalRes.events.some((e) => e.type === 'combat_blocked')).toBe(true);
    expect(eng.getState().player.hp).toBe(hpStart);
    expect(eng.getState().steps).toBe(0);
    expect(eng.canUndo()).toBe(false);

    // 2. Fair wall_cracked reveal + Undo
    expect(eng.move('up').ok).toBe(true);
    expect(eng.getCell(5, 4)?.tile).toBe('floor');
    expect(eng.getState().discoveredSecrets).toEqual(['f1_secret_1']);
    expect(eng.undo().ok).toBe(true);
    expect(eng.getCell(5, 4)?.tile).toBe('wall_cracked');
    expect(eng.getState().discoveredSecrets).toEqual([]);

    // 3. Pickaxe + Holy Water (* 5 scaling)
    const engRelic = new GameEngine(
      createSandboxContent({ pickaxes: 1, holyWaters: 1, hp: 200, atk: 80, def: 60 }),
      { saveManager: new SaveManager(createMemoryStorage()) },
    );
    expect(engRelic.move('down').ok).toBe(false); // wall_sealed
    expect(engRelic.usePickaxe().ok).toBe(true);
    expect(engRelic.getCell(5, 6)?.tile).toBe('floor');
    expect(engRelic.getState().player.pickaxes).toBe(0);
    expect(engRelic.useHolyWater().ok).toBe(true);
    expect(engRelic.getState().player.hp).toBe(200 + Math.max(600, (80 + 60) * 5)); // 200 + 700 = 900

    // 4. Equipment upgrade without downgrade + rank_up / level_up + Undo
    const eqContent = createSandboxContent({ hp: 1000, atk: 10, def: 10 });
    eqContent.floors[0].grid[5][6] = { tile: 'floor', itemId: 'sword_iron' }; // +12 (T1 -> R1)
    eqContent.floors[0].grid[5][7] = { tile: 'floor', itemId: 'sword_frost' }; // +86 (T4 -> R3, power 106 -> Lv.3)
    eqContent.floors[0].grid[5][8] = { tile: 'floor', itemId: 'sword_steel' }; // weaker than frost -> no downgrade!
    const engEq = new GameEngine(eqContent, {
      saveManager: new SaveManager(createMemoryStorage()),
    });
    const r1 = engEq.move('right');
    expect(r1.events.some((e) => e.type === 'rank_up')).toBe(true);
    expect(engEq.getHeroRank()).toBe(1);
    const r2 = engEq.move('right');
    expect(r2.events.some((e) => e.type === 'rank_up')).toBe(true);
    expect(r2.events.some((e) => e.type === 'level_up')).toBe(true);
    expect(engEq.getHeroRank()).toBe(3);
    expect(engEq.getState().player.atk).toBe(10 + 86);
    engEq.move('right'); // weaker sword_steel must NOT downgrade
    expect(engEq.getState().player.sword).toBe('sword_frost');
    expect(engEq.getState().player.atk).toBe(10 + 86);
    engEq.undo();
    engEq.undo();
    expect(engEq.getHeroRank()).toBe(1);
    expect(engEq.getState().highestRankReached).toBe(1);

    // 5. Doors, stairs, auto-save, Floor Teleporter, and Dual Endings carrying difficulty/heroClass/bombsUsed/warpsUsed
    const storage = createMemoryStorage();
    const saveManager = new SaveManager(storage);
    const endContent = createSandboxContent({
      hasTeleporter: true,
      keys: { yellow: 1, blue: 0, red: 0 },
      atk: 30,
      def: 20,
    });
    endContent.floors[0].grid[5][4] = { tile: 'floor', npcId: 'npc_princess' };
    const engEnd = new GameEngine(endContent, {
      heroClass: 'berserker',
      difficulty: 'classic',
      saveManager,
    });
    engEnd.move('right'); // fight slime
    engEnd.move('right'); // step to (6,5)
    engEnd.move('right'); // open yellow door
    engEnd.move('right'); // step to (7,5)
    engEnd.move('right'); // stairs_up -> 2F
    expect(engEnd.getState().floor).toBe(2);
    expect(saveManager.hasSave('auto_floor')).toBe(true);
    expect(engEnd.teleportTo(1).ok).toBe(true);
    expect(engEnd.getState().floor).toBe(1);

    // Walk back to (5,5) and trigger dual endings via CC
    engEnd.move('left');
    engEnd.move('left');
    const snap = engEnd.serialize();
    expect(engEnd.move('left').ok).toBe(true); // npc_princess
    expect(engEnd.chooseDialogueOption('choose_seal').ok).toBe(true);
    expect(engEnd.getState().ending?.endingId).toBe('seal');
    expect(engEnd.getState().ending?.difficulty).toBe('classic');
    expect(engEnd.getState().ending?.heroClass).toBe('berserker');

    expect(engEnd.loadState(snap).ok).toBe(true);
    expect(engEnd.move('left').ok).toBe(true);
    expect(engEnd.chooseDialogueOption('choose_dawn').ok).toBe(true);
    expect(engEnd.getState().ending?.endingId).toBe('dawn');
  });

  it('computes BFS findSafePath avoiding walls, monsters, doors, hazards, and intermediate stairs, and computes accurate getFloorSummary', () => {
    const content = createSandboxContent({ hp: 1000, atk: 20, def: 15 });
    const g = createEmptyGrid();
    // Build a corridor from (2,2) to (6,2) with frost hazard at (4,2) forcing a detour around y=3
    g[2][4] = { tile: 'terrain_frost', terrainDamage: 90 };
    g[3][3] = { tile: 'floor', monsterId: 'spore_wraith' }; // aura affects (3,2),(3,4),(2,3),(4,3)!
    g[2][6] = { tile: 'floor', itemId: 'gem_red' };
    g[1][2] = { tile: 'wall_cracked', secretId: 'bfs_sec' };
    g[10][10] = { tile: 'floor', monsterId: 'boss_skeleton_captain' };
    g[10][11] = { tile: 'floor', itemId: 'key_blue' };
    g[10][12] = { tile: 'floor', itemId: 'potion_big' };
    g[10][13] = { tile: 'floor', itemId: 'bomb' };

    content.floors[0].grid = g;
    content.floors[0].downSpawn = { x: 2, y: 2 };

    const eng = new GameEngine(content, {
      saveManager: new SaveManager(createMemoryStorage()),
    });

    // Direct tile (4,2) is frost hazard -> findSafePath returns null
    expect(eng.findSafePath(4, 2)).toBeNull();
    // Tile (3,2) is adjacent to spore_wraith (aura_drain) -> findSafePath returns null
    expect(eng.findSafePath(3, 2)).toBeNull();

    // Path to (6,2) exists safely via detour (e.g. down/around avoiding both frost & aura!)
    const path = eng.findSafePath(6, 2);
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(4);

    // Execute every step in safe path and verify ZERO HP lost!
    const hpBefore = eng.getState().player.hp;
    for (const dir of path!) {
      expect(eng.move(dir).ok).toBe(true);
    }
    expect(eng.getState().playerPos).toEqual({ x: 6, y: 2 });
    expect(eng.getState().player.hp).toBe(hpBefore);

    // Verify getFloorSummary counts remaining entities accurately
    const summary = eng.getFloorSummary(1)!;
    expect(summary.floor).toBe(1);
    expect(summary.visited).toBe(true);
    expect(summary.monstersLeft).toBe(2); // spore_wraith + boss_skeleton_captain
    expect(summary.bossLeft).toBe(true);
    expect(summary.gemsLeft).toBe(0); // picked up (6,2)
    expect(summary.keysLeft).toBe(1);
    expect(summary.potionsLeft).toBe(1);
    expect(summary.relicsLeft).toBe(1); // bomb
    expect(summary.secretsLeft).toBe(1); // wall_cracked at (2,1)
    expect(eng.getAllFloorSummaries()).toHaveLength(2);
  });

  it('persists v2 saves with heroClass/difficulty/relics and cleanly rejects incompatible v1 (11x11) saves', () => {
    const storage = createMemoryStorage();
    const saveManager = new SaveManager(storage);
    const eng = new GameEngine(
      createSandboxContent({ hp: 900, atk: 55, def: 45, bombs: 2, warpFeathers: 1, hasFrostCharm: true }),
      { heroClass: 'arcanist', difficulty: 'casual', saveManager },
    );

    const meta = eng.saveToSlot('slot_1');
    expect(meta.heroClass).toBe('arcanist');
    expect(meta.difficulty).toBe('casual');

    eng.startNewGame('berserker', 'classic');
    expect(eng.getHeroClass()).toBe('berserker');
    expect(eng.getDifficulty()).toBe('classic');

    expect(eng.loadFromSlot('slot_1').ok).toBe(true);
    expect(eng.getHeroClass()).toBe('arcanist');
    expect(eng.getDifficulty()).toBe('casual');
    expect(eng.getState().player.bombs).toBe(2);
    expect(eng.getState().player.warpFeathers).toBe(1);
    expect(eng.getState().player.hasFrostCharm).toBe(true);

    // Legacy v1 save (version: 1) in storage is rejected cleanly without crashing!
    const v1Payload = {
      version: 1,
      meta: { slotId: 'slot_2', savedAt: 1000, floor: 1, floorTitle: 'Old', hp: 1000, atk: 10, def: 10, gold: 0, steps: 5 },
      state: JSON.parse(serializeGameState(eng.getState())),
    };
    storage.setItem('mingnova_mota_v1:slot_2', JSON.stringify(v1Payload));
    expect(saveManager.load('slot_2')).toBeNull();
    expect(saveManager.listSlots().slot_2).toBeNull();
    expect(eng.loadFromSlot('slot_2').ok).toBe(false);

    // 11x11 grid inside a version: 2 envelope is also rejected cleanly by isValidGameState / deserializeGameState!
    const bad11x11State = JSON.parse(serializeGameState(eng.getState())) as {
      floors: Record<number, { grid: CellData[][] }>;
    };
    bad11x11State.floors[1].grid = Array.from({ length: 11 }, () =>
      Array.from({ length: 11 }, () => ({ tile: 'floor' as const })),
    );
    expect(isValidGameState(bad11x11State)).toBe(false);
    expect(deserializeGameState(JSON.stringify(bad11x11State))).toBeNull();

    // Missing optional v4 fields on a valid 17x17 state normalize cleanly to defaults
    const stripped = JSON.parse(serializeGameState(eng.getState())) as Record<string, unknown>;
    delete stripped.difficulty;
    delete (stripped.player as Record<string, unknown>).heroClass;
    delete (stripped.player as Record<string, unknown>).bombs;
    delete (stripped.player as Record<string, unknown>).warpFeathers;
    const norm = normalizeGameState(stripped as unknown as ReturnType<GameEngine['getState']>);
    expect(norm.difficulty).toBe('classic');
    expect(norm.player.heroClass).toBe('paladin');
    expect(norm.player.bombs).toBe(0);
    expect(norm.player.warpFeathers).toBe(0);
    expect(DEFAULT_INITIAL_PLAYER.heroClass).toBe('paladin');
  });
});

// =============================================================================
// 6. Headless SoundEngine 7-Track BGM & v4 SFX Safety (Node / Vitest)
// =============================================================================

describe('v4 Headless SoundEngine 7-Track BGM & New SFX Safety (src/render/audio.ts)', () => {
  it('runs all 7 BGM tracks (act1..act5, boss, victory) and all v4 SFX (bomb, warp, plate, terrain_hurt, boss_intro, boss_finisher) safely in Node', () => {
    const audio = new SoundEngine();
    const tracks: readonly BgmTrack[] = [
      'act1',
      'act2',
      'act3',
      'act4',
      'act5',
      'boss',
      'victory',
    ];

    expect(audio.isBgmMuted()).toBe(false);
    expect(audio.getCurrentBgmTrack()).toBeNull();

    for (const track of tracks) {
      expect(() => audio.playBgm(track)).not.toThrow();
      expect(() => audio.playBgm(track)).not.toThrow();
      expect(audio.getCurrentBgmTrack()).toBe(track);
    }

    // Independent mute toggling
    expect(audio.toggleBgmMute()).toBe(true);
    expect(audio.isBgmMuted()).toBe(true);
    expect(audio.isMuted()).toBe(false);
    expect(audio.toggleBgmMute()).toBe(false);
    expect(audio.isBgmMuted()).toBe(false);
    expect(() => audio.setBgmMuted(true)).not.toThrow();
    expect(() => audio.setBgmMuted(false)).not.toThrow();
    expect(() => audio.stopBgm()).not.toThrow();
    expect(audio.getCurrentBgmTrack()).toBeNull();

    // v4 + Boss Cinema SFX methods & playSfx wiring
    expect(() => audio.playBomb()).not.toThrow();
    expect(() => audio.playWarp()).not.toThrow();
    expect(() => audio.playPlate()).not.toThrow();
    expect(() => audio.playTerrainHurt()).not.toThrow();
    expect(() => audio.playBossIntro()).not.toThrow();
    expect(() => audio.playBossFinisher()).not.toThrow();

    for (const sfx of [
      'bomb',
      'warp',
      'plate',
      'terrain_hurt',
      'boss_intro',
      'boss_finisher',
    ] as const) {
      expect(() => audio.playSfx(sfx)).not.toThrow();
    }

    // Singleton safety
    expect(() => soundEngine.playBgm('act5')).not.toThrow();
    expect(() => soundEngine.stopBgm()).not.toThrow();
    expect(() => soundEngine.playBomb()).not.toThrow();
    expect(() => soundEngine.playWarp()).not.toThrow();
  });
});

// =============================================================================
// 7. v4.1 Build-Freedom Hotfix: Key Buyback, Free Respec, Anti-Arbitrage & 50F Save Rescue
// =============================================================================

describe('v4.1 Build-Freedom Hotfix: 4F Key Buyback, 36F Free Respec & 50F Player Save Rescue', () => {
  it('handles 4F Merchant key buyback (merch_sell_yellow/blue/red), disabled at 0 keys, reverts on Undo, and guarantees zero buy/sell arbitrage across all 3 classes x 2 difficulties', () => {
    // 1. Anti-arbitrage mathematical guarantee: sellGold MUST be strictly less than buyCost for EVERY class & difficulty!
    for (const difficulty of ['classic', 'casual'] as const) {
      for (const heroClass of ['paladin', 'berserker', 'arcanist'] as const) {
        const eng = new GameEngine(GAME_CONTENT, {
          heroClass,
          difficulty,
          saveManager: new SaveManager(createMemoryStorage()),
          autoSaveOnFloorChange: false,
        });
        for (const [buyId, sellId] of [
          ['merch_yellow_key', 'merch_sell_yellow'],
          ['merch_blue_key', 'merch_sell_blue'],
          ['merch_red_key', 'merch_sell_red'],
        ] as const) {
          const buyOpt = eng.getEffectiveShopOption('shop_merchant', buyId)!;
          const sellOpt = eng.getEffectiveShopOption('shop_merchant', sellId)!;
          expect(sellOpt.cost, `[${difficulty}/${heroClass}] ${sellId} cost === 0`).toBe(0);
          expect(sellOpt.sellKey, `[${difficulty}/${heroClass}] ${sellId} has sellKey`).toBeDefined();
          expect(sellOpt.gold, `[${difficulty}/${heroClass}] ${sellId} gold > 0`).toBeGreaterThan(0);
          expect(
            sellOpt.gold!,
            `[${difficulty}/${heroClass}] anti-arbitrage: ${sellId} (${sellOpt.gold}g) must be < ${buyId} (${buyOpt.cost}g)`,
          ).toBeLessThan(buyOpt.cost);
        }
      }
    }

    // 2. Real 4F Merchant key buyback execution + 0-key guardrail + Undo rollback
    const eng = new GameEngine(GAME_CONTENT, {
      heroClass: 'berserker',
      difficulty: 'classic',
      saveManager: new SaveManager(createMemoryStorage()),
      autoSaveOnFloorChange: false,
    });
    const st = eng.getState();
    eng.loadState({
      ...st,
      floor: 4,
      playerPos: { x: 8, y: 12 }, // directly north of npc_merchant at (8, 13)
      player: { ...st.player, gold: 10, keys: { yellow: 1, blue: 1, red: 1 } },
      storyFlags: { ...st.storyFlags, merchant_4f_met: true },
    });

    // Bump merchant -> opens shop_merchant (advance intro dialogue if triggered)
    eng.move('down');
    while (eng.getActiveDialogue()) eng.advanceDialogue();
    expect(eng.getActiveShop()?.id).toBe('shop_merchant');

    // Sell 1 yellow (+40g), 1 blue (+100g), 1 red (+220g)
    expect(eng.canBuyShopOption('shop_merchant', 'merch_sell_yellow').canBuy).toBe(true);
    expect(eng.buyShopOption('shop_merchant', 'merch_sell_yellow').ok).toBe(true);
    expect(eng.getState().player.keys.yellow).toBe(0);
    expect(eng.getState().player.gold).toBe(50);

    // Disabled when yellow keys == 0
    expect(eng.canBuyShopOption('shop_merchant', 'merch_sell_yellow').canBuy).toBe(false);
    expect(eng.buyShopOption('shop_merchant', 'merch_sell_yellow').ok).toBe(false);

    expect(eng.buyShopOption('shop_merchant', 'merch_sell_blue').ok).toBe(true);
    expect(eng.getState().player.keys.blue).toBe(0);
    expect(eng.getState().player.gold).toBe(150);

    expect(eng.buyShopOption('shop_merchant', 'merch_sell_red').ok).toBe(true);
    expect(eng.getState().player.keys.red).toBe(0);
    expect(eng.getState().player.gold).toBe(370);

    // Undo reverts red, blue, yellow sells cleanly!
    expect(eng.undo().ok).toBe(true);
    expect(eng.getState().player.keys.red).toBe(1);
    expect(eng.getState().player.gold).toBe(150);

    expect(eng.undo().ok).toBe(true);
    expect(eng.getState().player.keys.blue).toBe(1);
    expect(eng.getState().player.gold).toBe(50);

    expect(eng.undo().ok).toBe(true);
    expect(eng.getState().player.keys.yellow).toBe(1);
    expect(eng.getState().player.gold).toBe(10);
  });

  it('handles 36F Grandmaster free ATK<->DEF respec (elder3_atk_to_def / elder3_def_to_atk) at 0 cost, minAtk/minDef guardrails, and Undo rollback', () => {
    const eng = new GameEngine(GAME_CONTENT, {
      heroClass: 'berserker',
      difficulty: 'classic',
      saveManager: new SaveManager(createMemoryStorage()),
      autoSaveOnFloorChange: false,
    });
    const st = eng.getState();
    eng.loadState({
      ...st,
      floor: 36,
      playerPos: { x: 8, y: 2 }, // directly south of npc_elder_3 at (8, 1)
      player: { ...st.player, atk: 65, def: 65, exp: 0, gold: 0 },
    });

    // Check effective option metadata
    const a2d = eng.getEffectiveShopOption('shop_elder_3', 'elder3_atk_to_def')!;
    const d2a = eng.getEffectiveShopOption('shop_elder_3', 'elder3_def_to_atk')!;
    expect(a2d.cost).toBe(0);
    expect(a2d.isFree).toBe(true);
    expect(a2d.atk).toBe(-25);
    expect(a2d.def).toBe(25);
    expect(a2d.defPenalized).toBe(false);
    expect(d2a.cost).toBe(0);
    expect(d2a.isFree).toBe(true);
    expect(d2a.atk).toBe(25);
    expect(d2a.def).toBe(-25);

    // Open shop_elder_3
    eng.move('up');
    while (eng.getActiveDialogue()) eng.advanceDialogue();
    expect(eng.getActiveShop()?.id).toBe('shop_elder_3');

    // Swap 25 ATK -> 25 DEF at 0 EXP / 0 Gold (65 -> 40, hits exact minAtk: 40!)
    expect(eng.canBuyShopOption('shop_elder_3', 'elder3_atk_to_def').canBuy).toBe(true);
    expect(eng.buyShopOption('shop_elder_3', 'elder3_atk_to_def').ok).toBe(true);
    expect(eng.getState().player.atk).toBe(40);
    expect(eng.getState().player.def).toBe(90);
    expect(eng.getState().player.exp).toBe(0);

    // Guardrail: cannot go below minAtk: 40 (40 - 25 = 15 < 40)
    expect(eng.canBuyShopOption('shop_elder_3', 'elder3_atk_to_def').canBuy).toBe(false);
    expect(eng.buyShopOption('shop_elder_3', 'elder3_atk_to_def').ok).toBe(false);

    // Swap back 25 DEF -> 25 ATK twice (90 -> 65 -> 40, hits exact minDef: 40!)
    expect(eng.buyShopOption('shop_elder_3', 'elder3_def_to_atk').ok).toBe(true);
    expect(eng.buyShopOption('shop_elder_3', 'elder3_def_to_atk').ok).toBe(true);
    expect(eng.getState().player.atk).toBe(90);
    expect(eng.getState().player.def).toBe(40);

    // Guardrail: cannot go below minDef: 40
    expect(eng.canBuyShopOption('shop_elder_3', 'elder3_def_to_atk').canBuy).toBe(false);
    expect(eng.buyShopOption('shop_elder_3', 'elder3_def_to_atk').ok).toBe(false);

    // Undo restores prior ATK/DEF cleanly
    expect(eng.undo().ok).toBe(true);
    expect(eng.getState().player.atk).toBe(65);
    expect(eng.getState().player.def).toBe(65);
  });

  it('rescues the exact real player 50F Classic Berserker save (1,081 HP, 1,121 ATK / 700 DEF, 297g, 14Y/5B/7R, SilverCross) via 4F key buyback + merch_big_potion to defeat 50F Boss and save CC', () => {
    const eng = new GameEngine(GAME_CONTENT, {
      heroClass: 'berserker',
      difficulty: 'classic',
      saveManager: new SaveManager(createMemoryStorage()),
      autoSaveOnFloorChange: false,
    });

    const base = eng.getState();
    const visitedAll = Array.from({ length: 50 }, (_, i) => i + 1);
    eng.loadState({
      ...base,
      floor: 50,
      maxFloorReached: 50,
      visitedFloors: visitedAll,
      playerPos: { x: 8, y: 14 },
      player: {
        ...base.player,
        heroClass: 'berserker',
        hp: 1081,
        atk: 1121,
        def: 700,
        gold: 297,
        exp: 0,
        sword: 'sword_ember',
        shield: 'shield_ember',
        hasMonsterBook: true,
        hasTeleporter: true,
        hasSilverCross: true,
        hasFrostCharm: true,
        hasFlameCharm: true,
        holyWaters: 0,
        keys: { yellow: 14, blue: 5, red: 7 },
      },
      storyFlags: {
        ...base.storyFlags,
        boss_10f_defeated: true,
        boss_20f_defeated: true,
        boss_30f_defeated: true,
        boss_40f_defeated: true,
        twist_40f_revealed: true,
      },
    });

    // Before rescue: 50F Final Boss is fatal at 1,081 HP
    const beforePreview = eng.getCombatPreview('boss_primordial_shadow');
    expect(beforePreview.canWin).toBe(false);

    // Teleport to 4F Merchant via Floor Teleporter
    expect(eng.teleportTo(4).ok).toBe(true);
    // Walk to (8, 12) adjacent to npc_merchant at (8, 13) (clear any blockers on 4F as player already reached 50F)
    const f4 = eng.getState().floors[4];
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (f4.grid[y][x].monsterId) f4.grid[y][x].monsterId = undefined;
        if (f4.grid[y][x].tile === 'door_yellow' || f4.grid[y][x].tile === 'door_blue') {
          f4.grid[y][x].tile = 'floor';
        }
      }
    }
    const pathToMerch = eng.findSafePath(8, 12);
    expect(pathToMerch).not.toBeNull();
    for (const d of pathToMerch!) {
      expect(eng.move(d).ok).toBe(true);
    }

    // Open 4F Merchant
    eng.move('down');
    while (eng.getActiveDialogue()) eng.advanceDialogue();
    expect(eng.getActiveShop()?.id).toBe('shop_merchant');

    // Liquidate all 26 spare keys: 14*40 + 5*100 + 7*220 = 560 + 500 + 1540 = +2,600g -> 2,897g total!
    for (let i = 0; i < 14; i++) expect(eng.buyShopOption('shop_merchant', 'merch_sell_yellow').ok).toBe(true);
    for (let i = 0; i < 5; i++) expect(eng.buyShopOption('shop_merchant', 'merch_sell_blue').ok).toBe(true);
    for (let i = 0; i < 7; i++) expect(eng.buyShopOption('shop_merchant', 'merch_sell_red').ok).toBe(true);
    expect(eng.getState().player.keys).toEqual({ yellow: 0, blue: 0, red: 0 });
    expect(eng.getState().player.gold).toBe(2897);

    // Buy 6x merch_big_potion (6 * 120g = 720g -> +6,600 HP -> 7,681 HP, with 2,177g still left!)
    for (let i = 0; i < 6; i++) {
      expect(eng.buyShopOption('shop_merchant', 'merch_big_potion').ok).toBe(true);
    }
    expect(eng.getState().player.hp).toBe(1081 + 6 * 1100); // 7,681 HP
    eng.closeShop();

    // Teleport back to 50F, verify 50F Boss is now cleanly winnable, walk up & defeat him, and rescue CC!
    expect(eng.teleportTo(50).ok).toBe(true);
    const afterPreview = eng.getCombatPreview('boss_primordial_shadow');
    expect(afterPreview.canWin).toBe(true);

    // Walk up from downSpawn (8,14) to (8,7) and strike boss_primordial_shadow at (8,6)
    const pathToBoss = eng.findSafePath(8, 7);
    expect(pathToBoss).not.toBeNull();
    for (const d of pathToBoss!) {
      expect(eng.move(d).ok).toBe(true);
    }
    const bossKill = eng.move('up');
    expect(bossKill.ok).toBe(true);
    expect(eng.getState().storyFlags['boss_50f_defeated']).toBe(true);

    // Choose 'dawn' ending with CC!
    const dlg = eng.getActiveDialogue();
    expect(dlg?.id).toBe('ending_50f_choice');
    const dawnChoice = dlg!.choices!.find((c) => c.triggerEnding === 'dawn')!;
    expect(eng.chooseDialogueOption(dawnChoice.id).ok).toBe(true);
    expect(eng.getState().ending?.endingId).toBe('dawn');
    expect(eng.getState().ending?.heroClass).toBe('berserker');
    expect(eng.getState().ending?.difficulty).toBe('classic');
    expect(eng.getState().player.hp).toBeGreaterThan(1500);
  });
});


