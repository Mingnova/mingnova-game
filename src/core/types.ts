/**
 * 《微光魔塔》(Tower of Ember) — Shared Core Types (v4 Epic 50F × 17×17 Edition)
 * Canonical IDs, 5-biome themes, 8 monster traits, dual difficulty scaling,
 * 3 playable hero classes, 7-tier equipment -> 6-stage hero ascension, and puzzle contracts.
 */

export const GRID_SIZE = 17;
export const TOTAL_FLOORS = 50;
export const SAVE_VERSION = 2;

export type ActTheme = 'act1' | 'act2' | 'act3' | 'act4' | 'act5';

export type BgmTrack =
  | 'act1'
  | 'act2'
  | 'act3'
  | 'act4'
  | 'act5'
  | 'boss'
  | 'victory';

export type DifficultyMode = 'classic' | 'casual';

export const DEFAULT_DIFFICULTY: DifficultyMode = 'classic';

export type Direction = 'up' | 'down' | 'left' | 'right';

export type MonsterTrait =
  | 'first_strike'
  | 'double_hit'
  | 'triple_hit'
  | 'magic'
  | 'vampire'
  | 'thorns'
  | 'armor_pierce'
  | 'aura_drain';

export type MonsterTag = 'undead' | 'demon' | 'boss' | 'miniboss';

export type BaseTileType =
  | 'floor'
  | 'wall'
  | 'wall_cracked'
  | 'wall_sealed'
  | 'lava'
  | 'void'
  | 'door_yellow'
  | 'door_blue'
  | 'door_red'
  | 'door_special'
  | 'door_gate'
  | 'plate'
  | 'plate_active'
  | 'terrain_frost'
  | 'terrain_lava'
  | 'stairs_up'
  | 'stairs_down'
  | 'torch_wall';

export type ItemId =
  | 'key_yellow'
  | 'key_blue'
  | 'key_red'
  | 'potion_red'
  | 'potion_blue'
  | 'potion_big'
  | 'holy_water'
  | 'gem_red'
  | 'gem_blue'
  | 'sword_iron'
  | 'sword_steel'
  | 'sword_silver'
  | 'sword_frost'
  | 'sword_molten'
  | 'sword_holy'
  | 'sword_ember'
  | 'shield_iron'
  | 'shield_steel'
  | 'shield_silver'
  | 'shield_frost'
  | 'shield_molten'
  | 'shield_holy'
  | 'shield_ember'
  | 'monster_book'
  | 'teleporter'
  | 'pickaxe'
  | 'silver_cross'
  | 'bomb'
  | 'warp_feather'
  | 'charm_frost'
  | 'charm_flame';

export type NpcId =
  | 'npc_fairy'
  | 'npc_altar_1'
  | 'npc_altar_2'
  | 'npc_altar_3'
  | 'npc_altar_4'
  | 'npc_elder_1'
  | 'npc_elder_2'
  | 'npc_elder_3'
  | 'npc_scholar'
  | 'npc_merchant'
  | 'npc_knight_spirit'
  | 'npc_princess';

export type MonsterId =
  // Act 1: 青苔石窟 (1F – 10F)
  | 'slime_green'
  | 'slime_red'
  | 'bat_small'
  | 'skeleton'
  | 'mage_apprentice'
  | 'bat_big'
  | 'slime_black'
  | 'skeleton_soldier'
  | 'orc_guard'
  | 'miniboss_rot_sentinel'
  | 'boss_skeleton_captain'
  // Act 2: 翡翠古墓 (11F – 20F)
  | 'moss_crawler'
  | 'crypt_spider'
  | 'orc_warrior'
  | 'vampire_bat'
  | 'skeleton_knight'
  | 'dark_mage'
  | 'spore_wraith'
  | 'shadow_assassin'
  | 'blood_acolyte'
  | 'miniboss_thorn_dryad'
  | 'boss_blood_lord'
  // Act 3: 寒霜冰宫 (21F – 30F)
  | 'ice_slime'
  | 'frost_wolf'
  | 'glacial_sentry'
  | 'snow_witch'
  | 'frost_stalker'
  | 'ice_golem'
  | 'blizzard_mage'
  | 'crimson_priest'
  | 'dark_knight'
  | 'miniboss_frost_alpha'
  | 'boss_frost_dragon_knight'
  // Act 4: 熔岩炼狱 (31F – 40F)
  | 'ember_imp'
  | 'magma_slime'
  | 'hell_hound'
  | 'cinder_archer'
  | 'obsidian_golem'
  | 'abyss_mage'
  | 'lava_brute'
  | 'dread_knight'
  | 'crimson_vampire'
  | 'miniboss_forge_demon'
  | 'boss_false_demon_king'
  // Act 5: 星渊圣殿 (41F – 50F)
  | 'astral_wisp'
  | 'void_stalker'
  | 'star_sentinel'
  | 'abyss_templar'
  | 'void_channeler'
  | 'abyss_warden'
  | 'eclipse_vampire'
  | 'astral_colossus'
  | 'miniboss_twin_warden'
  | 'boss_primordial_shadow';

export interface GridPos {
  x: number;
  y: number;
}

export interface KeyInventory {
  yellow: number;
  blue: number;
  red: number;
}

export interface PlayerStats {
  heroClass?: HeroClassId;
  hp: number;
  atk: number;
  def: number;
  gold: number;
  exp: number;
  keys: KeyInventory;
  sword: ItemId | null;
  shield: ItemId | null;
  hasMonsterBook: boolean;
  hasTeleporter: boolean;
  hasSilverCross: boolean;
  pickaxes: number;
  holyWaters: number;
  bombs: number;
  warpFeathers: number;
  hasFrostCharm: boolean;
  hasFlameCharm: boolean;
}

export interface MonsterDef {
  id: MonsterId;
  name: string;
  hp: number;
  atk: number;
  def: number;
  gold: number;
  exp: number;
  traits: MonsterTrait[];
  tags: MonsterTag[];
  /** Vampire HP drain fraction at combat start (default 0.25 when 'vampire' trait is present) */
  vampireRate?: number;
  /** Thorns recoil fraction reflected per hero strike (default 0.20 when 'thorns' trait is present) */
  thornsRate?: number;
  /** Fixed aura damage dealt when stepping orthogonally adjacent to this monster (default 0) */
  auraDamage?: number;
  description?: string;
  /** Optional story flag automatically set to true when this monster is defeated */
  onDefeatFlag?: string;
  /** Optional dialogue ID automatically opened when this monster is defeated */
  onDefeatDialogueId?: string;
}

export type ItemCategory =
  | 'key'
  | 'potion'
  | 'gem'
  | 'sword'
  | 'shield'
  | 'special'
  | 'consumable';

export interface ItemDef {
  id: ItemId;
  name: string;
  category: ItemCategory;
  description: string;
  hp?: number;
  atk?: number;
  def?: number;
  keyColor?: keyof KeyInventory;
  keyAmount?: number;
  /** Equipment tier 1..7 for swords/shields */
  tier?: number;
}

export interface NpcDef {
  id: NpcId;
  name: string;
  title?: string;
  dialogueId?: string;
  shopId?: string;
}

export interface CellData {
  tile: BaseTileType;
  monsterId?: MonsterId;
  itemId?: ItemId;
  npcId?: NpcId;
  eventId?: string;
  /** Optional story flag that unlocks a `door_special` cell */
  gateFlag?: string;
  /** If true, a `door_special` opens once all monsters on this floor are defeated */
  gateClearFloor?: boolean;
  /** Optional hint displayed when player bumps a locked `door_special` or `door_gate` */
  gateHint?: string;
  /** Optional unique ID for tracking a fair secret wall (`wall_cracked`) */
  secretId?: string;
  /** Links a `plate` tile to one or more `door_gate` tiles on the same floor */
  plateId?: string;
  /** Custom hazard damage for `terrain_frost` (default 80) or `terrain_lava` (default 160) */
  terrainDamage?: number;
}

export interface FloorData {
  floor: number; // 1..50
  title: string;
  theme: ActTheme;
  /** 17 rows (y = 0..16) x 17 cols (x = 0..16): grid[y][x] */
  grid: CellData[][];
  /**
   * Spawn position near stairs_down (used when ascending from floor - 1,
   * starting on 1F, or teleporting from below).
   */
  downSpawn: GridPos;
  /**
   * Spawn position near stairs_up (used when descending from floor + 1,
   * or teleporting from above).
   */
  upSpawn: GridPos;
  /** Optional subtitle / atmospheric note shown in HUD */
  subtitle?: string;
  /** Optional dialogue ID triggered automatically the first time the player enters this floor */
  onEnterDialogueId?: string;
}

export type HeroClassId = 'paladin' | 'berserker' | 'arcanist';

export const DEFAULT_HERO_CLASS: HeroClassId = 'paladin';

export interface HeroClassTuning {
  /** Flat extra physical damage reduction per monster hit (non-magic) */
  extraPhysReduce: number;
  /** Extra DEF gained from each blue gem */
  blueGemBonus: number;
  /** Extra ATK gained from each red gem */
  redGemBonus: number;
  /** Multiplier applied to map potion healing (potion_red / potion_blue / potion_big) */
  potionMult: number;
  /** Multiplier applied to Hero Rank post-kill healing */
  postKillHealMult: number;
  /** Round 1 damage multiplier (> 1 triggers boosted first-hit burst, rounded up) */
  firstHitMult: number;
  /** Fraction of monster max HP leeched on victory (requires surviving combat first) */
  killLeechRate: number;
  /** Flat penalty subtracted from shop DEF gains (clamped >= 1) */
  shopDefPenalty: number;
  /** Fraction of player DEF applied to mitigate magic attacks (floored) */
  magicDefRatio: number;
  /** Multiplier applied to gold earned from defeating monsters (rounded up) */
  goldMult: number;
  /** Multiplier applied to EXP earned from defeating monsters (rounded up) */
  expMult: number;
  /** Discount multiplier for gold-currency shops (e.g. 0.90 = 10% off, rounded to nearest >= 1) */
  goldShopDiscount: number;
}

export interface HeroClassDef extends HeroClassTuning {
  id: HeroClassId;
  name: string;
  enName: string;
  tagline: string;
  accentColor: string;
  glowColor: string;
  startingStats: {
    hp: number;
    atk: number;
    def: number;
    keys: {
      yellow: number;
      blue: number;
      red: number;
    };
  };
  perkSummary: readonly string[];
  tradeoffSummary: string;
}

export interface DifficultyDef {
  id: DifficultyMode;
  name: string;
  enName: string;
  badge: string;
  tagline: string;
  description: string;
  accentColor: string;
  /** Scaling factor applied to monster HP, ATK, and auraDamage (1.0 classic, 0.88 casual) */
  monsterStatScale: number;
  /** Post-kill HP heal by Hero Rank 0..5 */
  rankPostKillHeals: readonly [number, number, number, number, number, number];
  /** Bonus starting keys granted on new run */
  extraStartKeys: KeyInventory;
  /** Per-class numerical tuning under this difficulty */
  classTuning: Record<HeroClassId, HeroClassTuning>;
}

export const DIFFICULTY_DEFS: Record<DifficultyMode, DifficultyDef> = {
  classic: {
    id: 'classic',
    name: '经典精算',
    enName: 'Classic Precision',
    badge: '默认推荐',
    tagline: '紧平衡资源 · 纯粹魔塔策略',
    description:
      '收紧战后回血与职业倍率，每一把钥匙、炸弹与对称飞羽都需要精打细算，重温正统魔塔破局快感。',
    accentColor: '#f59e0b',
    monsterStatScale: 1.0,
    rankPostKillHeals: [0, 0, 0, 15, 35, 70],
    extraStartKeys: { yellow: 0, blue: 0, red: 0 },
    classTuning: {
      paladin: {
        extraPhysReduce: 2,
        blueGemBonus: 1,
        redGemBonus: 0,
        potionMult: 1.15,
        postKillHealMult: 1.25,
        firstHitMult: 1,
        killLeechRate: 0,
        shopDefPenalty: 0,
        magicDefRatio: 0,
        goldMult: 1,
        expMult: 1,
        goldShopDiscount: 1,
      },
      berserker: {
        extraPhysReduce: 0,
        blueGemBonus: 0,
        redGemBonus: 1,
        potionMult: 1,
        postKillHealMult: 1,
        firstHitMult: 1.55,
        killLeechRate: 0.06,
        shopDefPenalty: 0,
        magicDefRatio: 0,
        goldMult: 1,
        expMult: 1,
        goldShopDiscount: 1,
      },
      arcanist: {
        extraPhysReduce: 0,
        blueGemBonus: 0,
        redGemBonus: 0,
        potionMult: 1,
        postKillHealMult: 1,
        firstHitMult: 1,
        killLeechRate: 0,
        shopDefPenalty: 0,
        magicDefRatio: 0.45,
        goldMult: 1.2,
        expMult: 1.15,
        goldShopDiscount: 0.88,
      },
    },
  },
  casual: {
    id: 'casual',
    name: '微光休闲',
    enName: 'Ember Casual',
    badge: '轻松畅游',
    tagline: '宽裕回血 · 轻松探索 50 层',
    description:
      '怪物攻血下调 12%，额外赠送开局钥匙并保留丰厚境界回血与职业加成，适合轻松体验五幕史诗剧情。',
    accentColor: '#38bdf8',
    monsterStatScale: 0.88,
    rankPostKillHeals: [0, 0, 0, 35, 80, 150],
    extraStartKeys: { yellow: 2, blue: 1, red: 0 },
    classTuning: {
      paladin: {
        extraPhysReduce: 2,
        blueGemBonus: 1,
        redGemBonus: 0,
        potionMult: 1.2,
        postKillHealMult: 1.25,
        firstHitMult: 1,
        killLeechRate: 0,
        shopDefPenalty: 0,
        magicDefRatio: 0,
        goldMult: 1,
        expMult: 1,
        goldShopDiscount: 1,
      },
      berserker: {
        extraPhysReduce: 0,
        blueGemBonus: 0,
        redGemBonus: 1,
        potionMult: 1,
        postKillHealMult: 1,
        firstHitMult: 1.6,
        killLeechRate: 0.08,
        shopDefPenalty: 0,
        magicDefRatio: 0,
        goldMult: 1,
        expMult: 1,
        goldShopDiscount: 1,
      },
      arcanist: {
        extraPhysReduce: 0,
        blueGemBonus: 0,
        redGemBonus: 0,
        potionMult: 1,
        postKillHealMult: 1,
        firstHitMult: 1,
        killLeechRate: 0,
        shopDefPenalty: 0,
        magicDefRatio: 0.5,
        goldMult: 1.25,
        expMult: 1.2,
        goldShopDiscount: 0.85,
      },
    },
  },
};

export const DIFFICULTY_LIST: readonly DifficultyDef[] = [
  DIFFICULTY_DEFS.classic,
  DIFFICULTY_DEFS.casual,
] as const;

export function isValidDifficulty(value: unknown): value is DifficultyMode {
  return value === 'classic' || value === 'casual';
}

export function getDifficultyDef(difficulty?: DifficultyMode): DifficultyDef {
  return difficulty && DIFFICULTY_DEFS[difficulty]
    ? DIFFICULTY_DEFS[difficulty]
    : DIFFICULTY_DEFS[DEFAULT_DIFFICULTY];
}

export const HERO_CLASSES: Record<HeroClassId, HeroClassDef> = {
  paladin: {
    id: 'paladin',
    name: '圣殿骑士',
    enName: 'Temple Paladin',
    tagline: '铁壁减伤 · 圣盾续航',
    accentColor: '#e6c675',
    glowColor: 'rgba(230,198,117,0.45)',
    startingStats: {
      hp: 1000,
      atk: 10,
      def: 10,
      keys: { yellow: 1, blue: 0, red: 0 },
    },
    ...DIFFICULTY_DEFS.classic.classTuning.paladin,
    perkSummary: [
      '圣盾誓约：常驻物理减伤额外 -2',
      '蓝宝石 +4 防，地图血瓶回血 +15%',
      '境界战后回血额外 +25%',
    ],
    tradeoffSummary: '前期输出偏平，应对魔攻与破甲怪需补攻',
  },
  berserker: {
    id: 'berserker',
    name: '猩红剑豪',
    enName: 'Crimson Blade',
    tagline: '居合首击 · 斩杀吸血',
    accentColor: '#f87171',
    glowColor: 'rgba(248,113,113,0.48)',
    startingStats: {
      hp: 880,
      atk: 14,
      def: 6,
      keys: { yellow: 1, blue: 0, red: 0 },
    },
    ...DIFFICULTY_DEFS.classic.classTuning.berserker,
    perkSummary: [
      '居合首击：每战第 1 击造成 1.55× 伤害（向上取整）',
      '红宝石 +4 攻，斩杀吸取怪物 6% 最大生命',
      '高初始攻击（14 攻），轻松一刀秒杀先攻脆皮',
    ],
    tradeoffSummary: '初始血防偏低，需善用高爆发秒杀与吸血控血',
  },
  arcanist: {
    id: 'arcanist',
    name: '秘法游侠',
    enName: 'Arcane Ranger',
    tagline: '防抗魔攻 · 滚雪球经济',
    accentColor: '#38bdf8',
    glowColor: 'rgba(56,189,248,0.48)',
    startingStats: {
      hp: 920,
      atk: 11,
      def: 9,
      keys: { yellow: 2, blue: 1, red: 0 },
    },
    ...DIFFICULTY_DEFS.classic.classTuning.arcanist,
    perkSummary: [
      '秘法魔抗：45% 防御力可抵消【魔攻】伤害',
      '击杀金币 +20%、经验 +15%，金币商店 88 折',
      '开局额外携带钥匙（2 黄 1 蓝），前期抢开宝库',
    ],
    tradeoffSummary: '无额外物理减伤与吸血，需借经济优势滚雪球',
  },
};

export const HERO_CLASS_LIST: readonly HeroClassDef[] = [
  HERO_CLASSES.paladin,
  HERO_CLASSES.berserker,
  HERO_CLASSES.arcanist,
] as const;

export function isValidHeroClass(id: unknown): id is HeroClassId {
  return id === 'paladin' || id === 'berserker' || id === 'arcanist';
}

export function getHeroClassDef(id?: HeroClassId): HeroClassDef {
  return id && HERO_CLASSES[id] ? HERO_CLASSES[id] : HERO_CLASSES.paladin;
}

function buildClassPerkSummary(
  id: HeroClassId,
  tuning: HeroClassTuning,
): readonly string[] {
  if (id === 'paladin') {
    const potionPct = Math.round((tuning.potionMult - 1) * 100);
    const healPct = Math.round((tuning.postKillHealMult - 1) * 100);
    return [
      `圣盾誓约：常驻物理减伤额外 -${tuning.extraPhysReduce}`,
      `蓝宝石 +${3 + tuning.blueGemBonus} 防，地图血瓶回血 +${potionPct}%`,
      `境界战后回血额外 +${healPct}%`,
    ];
  }
  if (id === 'berserker') {
    const leechPct = Math.round(tuning.killLeechRate * 100);
    return [
      `居合首击：每战第 1 击造成 ${tuning.firstHitMult}× 伤害（向上取整）`,
      `红宝石 +${3 + tuning.redGemBonus} 攻，斩杀吸取怪物 ${leechPct}% 最大生命`,
      '高初始攻击（14 攻），轻松一刀秒杀先攻脆皮',
    ];
  }
  const magicPct = Math.round(tuning.magicDefRatio * 100);
  const goldPct = Math.round((tuning.goldMult - 1) * 100);
  const expPct = Math.round((tuning.expMult - 1) * 100);
  const discountLabel =
    tuning.goldShopDiscount === 0.9
      ? '9 折'
      : `${Math.round(tuning.goldShopDiscount * 100)} 折`;
  return [
    `秘法魔抗：${magicPct}% 防御力可抵消【魔攻】伤害`,
    goldPct === expPct
      ? `击杀金币/经验 +${goldPct}%，金币商店 ${discountLabel}`
      : `击杀金币 +${goldPct}%、经验 +${expPct}%，金币商店 ${discountLabel}`,
    '开局额外携带钥匙（2 黄 1 蓝），前期抢开宝库',
  ];
}

/**
 * Returns the full HeroClassDef with numerical perks scaled for the given DifficultyMode.
 */
export function getEffectiveClassNumbers(
  heroClass?: HeroClassId,
  difficulty: DifficultyMode = DEFAULT_DIFFICULTY,
): HeroClassDef {
  const base = getHeroClassDef(heroClass);
  const diffDef = getDifficultyDef(difficulty);
  const tuning = diffDef.classTuning[base.id];
  return {
    ...base,
    ...tuning,
    perkSummary: buildClassPerkSummary(base.id, tuning),
  };
}

/**
 * Returns the Hero Rank base post-kill heal for the given DifficultyMode.
 */
export function getEffectiveRankPostKillHeal(
  rank: HeroRank,
  difficulty: DifficultyMode = DEFAULT_DIFFICULTY,
): number {
  const diffDef = getDifficultyDef(difficulty);
  return diffDef.rankPostKillHeals[rank] ?? 0;
}

/**
 * Scales monster HP, ATK, and auraDamage according to DifficultyMode
 * (classic = 1.0 unchanged; casual = 0.88 rounded, min 1).
 */
export function getEffectiveMonster(
  monster: MonsterDef,
  difficulty: DifficultyMode = DEFAULT_DIFFICULTY,
): MonsterDef {
  const scale = getDifficultyDef(difficulty).monsterStatScale;
  if (scale === 1) return monster;
  return {
    ...monster,
    hp: monster.hp > 0 ? Math.max(1, Math.round(monster.hp * scale)) : 0,
    atk: monster.atk > 0 ? Math.max(1, Math.round(monster.atk * scale)) : 0,
    auraDamage:
      monster.auraDamage && monster.auraDamage > 0
        ? Math.max(1, Math.round(monster.auraDamage * scale))
        : monster.auraDamage,
  };
}

export type HeroRank = 0 | 1 | 2 | 3 | 4 | 5;

export interface HeroRankDef {
  rank: HeroRank;
  title: string;
  enTitle: string;
  accentColor: string;
  glowColor: string;
  unlockSummary: string;
  requiredPower: number;
  requiredGearTier: number;
  flatBonusDmg: number;
  physDmgReduce: number;
  /** Base post-kill heal in default Classic mode (use getEffectiveRankPostKillHeal for difficulty scaling) */
  postKillHeal: number;
  slashName: string;
  auraName: string;
}

export interface HeroRankProgress {
  currentRank: HeroRank;
  currentRankDef: HeroRankDef;
  nextRankDef: HeroRankDef | null;
  currentPower: number;
  targetPower: number;
  progressRatio: number;
}

export const HERO_RANKS: readonly HeroRankDef[] = [
  {
    rank: 0,
    title: '流浪见习剑士',
    enTitle: 'Novice Squire',
    accentColor: '#b8a992',
    glowColor: 'rgba(184,169,146,0.25)',
    unlockSummary: '初始境界',
    requiredPower: 0,
    requiredGearTier: 0,
    flatBonusDmg: 0,
    physDmgReduce: 0,
    postKillHeal: 0,
    slashName: '白铁斜斩',
    auraName: '无',
  },
  {
    rank: 1,
    title: '铁壁守卫',
    enTitle: 'Iron Vanguard',
    accentColor: '#cbd5e1',
    glowColor: 'rgba(203,213,225,0.35)',
    unlockSummary: '铁装或攻防 ≥ 52',
    requiredPower: 52,
    requiredGearTier: 1,
    flatBonusDmg: 0,
    physDmgReduce: 1,
    postKillHeal: 0,
    slashName: '钢银弧光斩',
    auraName: '精铁微芒',
  },
  {
    rank: 2,
    title: '秘银破魔者',
    enTitle: 'Mithril Slayer',
    accentColor: '#5cc4ff',
    glowColor: 'rgba(92,196,255,0.45)',
    unlockSummary: '精钢/银装或攻防 ≥ 140',
    requiredPower: 140,
    requiredGearTier: 2,
    flatBonusDmg: 4,
    physDmgReduce: 1,
    postKillHeal: 0,
    slashName: '苍蓝月牙剑气',
    auraName: '冰蓝残影',
  },
  {
    rank: 3,
    title: '皇家骑士团长',
    enTitle: 'Knight Commander',
    accentColor: '#f5c449',
    glowColor: 'rgba(245,196,73,0.5)',
    unlockSummary: '寒霜装或攻防 ≥ 320',
    requiredPower: 320,
    requiredGearTier: 4,
    flatBonusDmg: 4,
    physDmgReduce: 2,
    postKillHeal: 15,
    slashName: '黄金十字双斩',
    auraName: '金色纹章环',
  },
  {
    rank: 4,
    title: '晨曦圣骑士',
    enTitle: 'Dawn Paladin',
    accentColor: '#7eeeff',
    glowColor: 'rgba(126,238,255,0.58)',
    unlockSummary: '熔岩/圣光装或攻防 ≥ 620',
    requiredPower: 620,
    requiredGearTier: 5,
    flatBonusDmg: 8,
    physDmgReduce: 5,
    postKillHeal: 35,
    slashName: '圣光十字审判',
    auraName: '圣光羽翼与圣尘',
  },
  {
    rank: 5,
    title: '微光终焉统帅',
    enTitle: 'Ember Sovereign',
    accentColor: '#ff962e',
    glowColor: 'rgba(255,150,46,0.68)',
    unlockSummary: '终焉装或攻防 ≥ 1050',
    requiredPower: 1050,
    requiredGearTier: 7,
    flatBonusDmg: 25,
    physDmgReduce: 10,
    postKillHeal: 70,
    slashName: '终焉裂空双焰斩',
    auraName: '双环炽焰法阵与火星拖尾',
  },
] as const;

export type HeroProgressionStats = Pick<PlayerStats, 'atk' | 'def'> &
  Partial<Pick<PlayerStats, 'sword' | 'shield'>>;

export function getHeroRankDef(rank: HeroRank): HeroRankDef {
  return HERO_RANKS[rank] ?? HERO_RANKS[0];
}

/**
 * Maps 7-tier equipment items to numeric tier 0..7.
 */
export function getEquipTier(itemId: ItemId | null | undefined): number {
  switch (itemId) {
    case 'sword_iron':
    case 'shield_iron':
      return 1;
    case 'sword_steel':
    case 'shield_steel':
      return 2;
    case 'sword_silver':
    case 'shield_silver':
      return 3;
    case 'sword_frost':
    case 'shield_frost':
      return 4;
    case 'sword_molten':
    case 'shield_molten':
      return 5;
    case 'sword_holy':
    case 'shield_holy':
      return 6;
    case 'sword_ember':
    case 'shield_ember':
      return 7;
    default:
      return 0;
  }
}

/**
 * Maps 7-tier gear (0..7) to 6-stage Hero Rank (0..5):
 * T0 -> R0, T1 -> R1, T2-T3 -> R2, T4 -> R3, T5-T6 -> R4, T7 -> R5.
 */
export function mapEquipTierToRank(tier: number): HeroRank {
  if (tier >= 7) return 5;
  if (tier >= 5) return 4;
  if (tier >= 4) return 3;
  if (tier >= 2) return 2;
  if (tier >= 1) return 1;
  return 0;
}

/**
 * Computes Hero Rank (0..5) = clamp(max(mapEquipTierToRank(gearTier), powerRank), 0, 5).
 */
export function computeHeroRank(player: HeroProgressionStats): HeroRank {
  const gearTier = Math.max(
    getEquipTier(player.sword),
    getEquipTier(player.shield),
  );
  const gearRank = mapEquipTierToRank(gearTier);
  const power = player.atk + player.def;
  let powerRank: HeroRank = 0;
  for (let i = HERO_RANKS.length - 1; i >= 0; i--) {
    if (power >= HERO_RANKS[i].requiredPower) {
      powerRank = HERO_RANKS[i].rank;
      break;
    }
  }
  const rank = Math.max(0, Math.min(5, Math.max(gearRank, powerRank)));
  return rank as HeroRank;
}

/**
 * Explicit Hero Level scaling smoothly across 50 floors: 1 + floor(max(0, atk + def - 20) / 30).
 */
export function computeHeroLevel(player: Pick<PlayerStats, 'atk' | 'def'>): number {
  return 1 + Math.floor(Math.max(0, player.atk + player.def - 20) / 30);
}

/**
 * Progress details toward the next Hero Rank (returns progressRatio = 1 at Rank 5).
 */
export function getNextHeroRankProgress(
  player: HeroProgressionStats,
): HeroRankProgress {
  const currentRank = computeHeroRank(player);
  const currentRankDef = HERO_RANKS[currentRank];
  const nextRankDef =
    currentRank < 5 ? HERO_RANKS[(currentRank + 1) as HeroRank] : null;
  const currentPower = player.atk + player.def;
  const targetPower = nextRankDef
    ? nextRankDef.requiredPower
    : currentRankDef.requiredPower;
  const progressRatio = nextRankDef
    ? Math.max(0, Math.min(1, currentPower / Math.max(1, targetPower)))
    : 1;

  return {
    currentRank,
    currentRankDef,
    nextRankDef,
    currentPower,
    targetPower,
    progressRatio,
  };
}

export type CombatSeverity = 'zero' | 'safe' | 'warn' | 'danger' | 'fatal';

export interface AtkThreshold {
  needAtk: number;
  savedHp: number;
}

export interface DefThreshold {
  needDef: number;
  savedHp: number;
}

export interface CombatPreview {
  canWin: boolean;
  /** Total HP lost during combat (vampireDrain + turnDamage + thornsDamage; Infinity if cannot break defense) */
  damage: number;
  /** Number of player attacks to defeat the monster (Infinity if cannot break defense) */
  rounds: number;
  playerDmgPerHit: number;
  monsterDmgPerHit: number;
  /** Total number of hits the monster lands (accounting for first_strike, double_hit, triple_hit) */
  monsterHits: number;
  vampireDrain: number;
  /** Total recoil HP lost from monster 'thorns' across all hero strikes */
  thornsDamage: number;
  /** True if monster ignores 50% of hero DEF via 'armor_pierce' (non-magic) */
  isArmorPierce: boolean;
  cannotBreakDef: boolean;
  /** Extra ATK needed to deal >= 1 damage when cannotBreakDef is true */
  needAtkToBreak: number;
  /** Extra HP needed to survive when player can break defense but damage >= player.hp */
  needHpToSurvive: number;
  severity: CombatSeverity;
  nextAtkThreshold: AtkThreshold | null;
  nextDefThreshold: DefThreshold | null;
  /** Active DifficultyMode used for this calculation */
  difficulty: DifficultyMode;
  /** Active Hero Class used for this combat calculation */
  heroClass: HeroClassId;
  /** Active Hero Rank (0..5) used for this combat calculation */
  heroRank: HeroRank;
  /** Whether Silver Cross 2x bonus applies against this undead/demon monster */
  hasCrossBonus: boolean;
  /** Rank flat bonus damage applied per hit (0 if cannotBreakDef) */
  appliedBonusDmg: number;
  /** Total physical damage reduction applied per monster hit (rank + class extraPhysReduce; 0 vs magic) */
  appliedPhysReduce: number;
  /** Hero damage dealt on Round 1 (equals ceil(playerDmgPerHit * firstHitMult) when firstHitMult > 1; 0 if cannotBreakDef) */
  firstHitDamage: number;
  /** True when Round 1 deals boosted damage (> playerDmgPerHit) */
  hasFirstHitBurst: boolean;
  /** Magic damage mitigated per monster hit via class magicDefRatio (0 if non-magic or ratio === 0) */
  magicMitigated: number;
  /** HP leeched on victory from monster max HP via class killLeechRate (0 if !canWin) */
  killLeechHeal: number;
  /** Total post-victory HP recovery = round(rankHeal * postKillHealMult) + killLeechHeal (0 if !canWin) */
  postKillHeal: number;
  /** Net HP change cost (damage - postKillHeal; may be negative if postKillHeal > damage; Infinity if cannotBreakDef) */
  netDamage: number;
}

export type BossBattleStepKind = 'vampire_drain' | 'hero_strike' | 'boss_strike';

export interface BossBattleStep {
  /** 1-based step index across the entire transcript */
  index: number;
  /** Combat round number (0 for pre-combat vampire_drain, 1..rounds for exchange steps) */
  round: number;
  /** Actor performing this step */
  actor: 'hero' | 'boss';
  /** Action kind for animation & floating label selection */
  kind: BossBattleStepKind;
  /** Exact HP damage dealt by the actor in this step */
  damage: number;
  /** Exact thorns recoil damage suffered by Hero on this hero_strike (if monster has 'thorns') */
  thornsRecoil?: number;
  /** Hero HP immediately after this step (including any thornsRecoil) resolves */
  heroHpAfter: number;
  /** Boss HP immediately after this step resolves (clamped >= 0) */
  bossHpAfter: number;
  /** True when Berserker's Round 1 first-hit burst triggers on this hero strike */
  isFirstHitBurst?: boolean;
  /** True when Silver Cross 2x applies on this hero strike */
  isCrossBonus?: boolean;
  /** True when Boss strikes before Hero in this round (first_strike trait) */
  isFirstStrike?: boolean;
  /** True when Boss lands a 2x double_hit counter */
  isDoubleHit?: boolean;
  /** True when Boss lands a 3x triple_hit counter */
  isTripleHit?: boolean;
  /** Number of sub-strikes bundled in this step (3 for triple_hit, 2 for double_hit, 1 otherwise) */
  hitCount?: number;
  /** True when Boss attack is magic */
  isMagic?: boolean;
  /** True when Boss attack pierces 50% DEF via armor_pierce */
  isArmorPierce?: boolean;
  /** Magic damage mitigated per sub-hit by Hero Class */
  magicMitigated?: number;
  /** True on the killing blow that brings Boss HP to 0 */
  isFinisher?: boolean;
}

export interface BossBattleTranscript {
  monsterId: MonsterId;
  monsterName: string;
  difficulty: DifficultyMode;
  heroClass: HeroClassId;
  heroRank: HeroRank;
  canWin: boolean;
  initialHeroHp: number;
  initialBossHp: number;
  vampireDrain: number;
  thornsDamage: number;
  rounds: number;
  totalDamage: number;
  finalHeroHpBeforeHeal: number;
  rankHeal: number;
  killLeechHeal: number;
  postKillHeal: number;
  finalHeroHp: number;
  hasCrossBonus: boolean;
  hasFirstHitBurst: boolean;
  magicMitigated: number;
  steps: BossBattleStep[];
}

export interface CellHazardSource {
  type: 'terrain_frost' | 'terrain_lava' | 'aura_drain';
  damage: number;
  label: string;
  monsterId?: MonsterId;
  pos?: GridPos;
}

export interface CellStepHazard {
  terrainDmg: number;
  auraDmg: number;
  totalDmg: number;
  sources: CellHazardSource[];
}

export interface WarpTargetPreview {
  from: GridPos;
  to: GridPos;
  valid: boolean;
  reason?: string;
  hazard: CellStepHazard;
}

export interface FloorSummary {
  floor: number;
  title: string;
  theme: ActTheme;
  visited: boolean;
  monstersLeft: number;
  bossLeft: boolean;
  gemsLeft: number;
  keysLeft: number;
  potionsLeft: number;
  relicsLeft: number;
  secretsLeft: number;
}

export interface FloorMonsterEntry {
  monster: MonsterDef;
  count: number;
  preview: CombatPreview;
}

export type ShopCurrency = 'gold' | 'exp';
export type ShopPricingMode = 'shared_linear' | 'fixed';

export interface ShopOption {
  id: string;
  label: string;
  description?: string;
  /** Used when shop.pricing === 'fixed' */
  cost?: number;
  hp?: number;
  atk?: number;
  def?: number;
  keys?: Partial<KeyInventory>;
  /** Key cost for key-buyback options (selling spare keys for gold) */
  sellKey?: { color: keyof KeyInventory; amount: number };
  /** Gold granted by this option (e.g. key buyback) */
  gold?: number;
  /** Minimum post-trade ATK required when `atk < 0` (e.g. free respec guardrail) */
  minAtk?: number;
  /** Minimum post-trade DEF required when `def < 0` (e.g. free respec guardrail) */
  minDef?: number;
  itemId?: ItemId;
  maxPurchases?: number;
  requiredFlag?: string;
  setFlag?: string;
}

export interface EffectiveShopOption {
  cost: number;
  originalCost: number;
  discounted: boolean;
  hp: number;
  atk: number;
  def: number;
  originalDef: number;
  defPenalized: boolean;
  keys: Partial<KeyInventory>;
  gold?: number;
  sellKey?: { color: keyof KeyInventory; amount: number };
  isFree?: boolean;
}

export interface ShopDefinition {
  id: string;
  npcId: NpcId;
  name: string;
  greeting: string;
  currency: ShopCurrency;
  /**
   * 'shared_linear': cost = baseCost + costStep * shopCounts[shop.id]
   * 'fixed': each option specifies its own fixed `cost`
   */
  pricing: ShopPricingMode;
  baseCost?: number;
  costStep?: number;
  options: ShopOption[];
}

export type ShopDef = ShopDefinition;

export type EndingId = 'seal' | 'dawn';
export type ClearGrade = 'S' | 'A' | 'B';

export interface DialogueLine {
  speaker: string;
  speakerNpcId?: NpcId;
  text: string;
}

export interface DialogueChoice {
  id: string;
  label: string;
  nextDialogueId?: string;
  setFlags?: string[];
  giveItems?: ItemId[];
  openShopId?: string;
  removeNpc?: boolean;
  triggerEnding?: EndingId;
}

export interface DialogueNode {
  id: string;
  npcId?: NpcId;
  /** Optional floor filter when resolving NPC dialogue automatically */
  floor?: number;
  /** Higher priority matches first when multiple dialogues apply to the same NPC */
  priority?: number;
  title?: string;
  lines: DialogueLine[];
  choices?: DialogueChoice[];
  nextDialogueId?: string;
  setFlags?: string[];
  giveItems?: ItemId[];
  openShopId?: string;
  removeNpcOnComplete?: boolean;
  triggerEnding?: EndingId;
  requiredFlag?: string;
  unlessFlag?: string;
}

export interface EndingResult {
  endingId: EndingId;
  title: string;
  epilogue: string;
  grade: ClearGrade;
  steps: number;
  remainingHp: number;
  secretsFound: number;
  totalSecrets: number;
  heroClass?: HeroClassId;
  difficulty?: DifficultyMode;
  bombsUsed?: number;
  warpsUsed?: number;
}

export type SfxType =
  | 'step'
  | 'bump'
  | 'attack'
  | 'victory'
  | 'blocked'
  | 'pickup_item'
  | 'pickup_key'
  | 'pickup_gem'
  | 'pickup_equip'
  | 'potion'
  | 'door_open'
  | 'door_unlock'
  | 'stairs'
  | 'secret_wall'
  | 'pickaxe'
  | 'holy_water'
  | 'shop_buy'
  | 'teleport'
  | 'undo'
  | 'dialogue'
  | 'boss_defeat'
  | 'boss_intro'
  | 'boss_finisher'
  | 'ending'
  | 'rank_up'
  | 'level_up'
  | 'cross_strike'
  | 'bomb'
  | 'warp'
  | 'plate'
  | 'terrain_hurt';

export interface FloatingTextSpec {
  x: number;
  y: number;
  text: string;
  color: string;
}

export interface RankAscensionFx {
  type: 'rank_ascension';
  rank: HeroRank;
  x: number;
  y: number;
  color: string;
}

export interface LevelUpFx {
  type: 'level_up';
  level: number;
  x: number;
  y: number;
}

export type SpecialVisualFx = RankAscensionFx | LevelUpFx;

export interface VisualFeedback {
  sfx?: SfxType;
  floatingText?: FloatingTextSpec;
  hitFlash?: GridPos;
  screenShake?: { intensity: number; durationMs: number };
  /** Combat & ascension VFX metadata for CanvasRenderer */
  heroClass?: HeroClassId;
  heroRank?: HeroRank;
  hasCrossBonus?: boolean;
  hasFirstHitBurst?: boolean;
  isBoss?: boolean;
  postKillHeal?: number;
  killLeechHeal?: number;
  damageDealt?: number;
  specialFx?: SpecialVisualFx;
  /** v4 Puzzle & Relic VFX payloads for CanvasRenderer */
  bombExplosion?: GridPos;
  warpEffect?: { from: GridPos; to: GridPos };
  plateTriggered?: { platePos: GridPos; gatePositions: GridPos[] };
}

export type GameEvent =
  | { type: 'move'; from: GridPos; to: GridPos; direction: Direction }
  | { type: 'bump_blocked'; pos: GridPos; reason: string }
  | {
      type: 'combat_win';
      pos: GridPos;
      monsterId: MonsterId;
      damage: number;
      gold: number;
      exp: number;
      rounds: number;
      isBoss: boolean;
      heroClass?: HeroClassId;
      heroRank?: HeroRank;
      hasCrossBonus?: boolean;
      hasFirstHitBurst?: boolean;
      postKillHeal?: number;
      killLeechHeal?: number;
    }
  | {
      type: 'combat_blocked';
      pos: GridPos;
      monsterId: MonsterId;
      preview: CombatPreview;
      message: string;
    }
  | { type: 'pickup'; pos: GridPos; itemId: ItemId; message: string }
  | { type: 'door_open'; pos: GridPos; doorType: BaseTileType }
  | { type: 'door_locked'; pos: GridPos; doorType: BaseTileType; message: string }
  | { type: 'secret_revealed'; pos: GridPos; secretsFound: number; totalSecrets: number }
  | { type: 'wall_broken'; pos: GridPos; tile: BaseTileType }
  | {
      type: 'plate_triggered';
      pos: GridPos;
      plateId: string;
      openedGates: GridPos[];
    }
  | {
      type: 'hazard_damage';
      pos: GridPos;
      terrainDmg: number;
      auraDmg: number;
      totalDmg: number;
    }
  | {
      type: 'floor_change';
      fromFloor: number;
      toFloor: number;
      reason: 'stairs_up' | 'stairs_down' | 'teleport';
    }
  | { type: 'dialogue_open'; dialogue: DialogueNode }
  | { type: 'dialogue_close'; dialogueId: string }
  | { type: 'shop_open'; shop: ShopDefinition }
  | { type: 'shop_close'; shopId: string }
  | {
      type: 'shop_buy';
      shopId: string;
      optionId: string;
      cost: number;
      currency: ShopCurrency;
    }
  | {
      type: 'item_used';
      itemId: 'holy_water' | 'pickaxe' | 'bomb' | 'warp_feather';
      message: string;
      healAmount?: number;
      pos?: GridPos;
      targetMonsterId?: MonsterId;
      from?: GridPos;
      to?: GridPos;
    }
  | {
      type: 'rank_up';
      fromRank: HeroRank;
      toRank: HeroRank;
      rankDef: HeroRankDef;
    }
  | {
      type: 'level_up';
      fromLevel: number;
      toLevel: number;
    }
  | { type: 'undo' }
  | { type: 'save_loaded'; slotId: SaveSlotId }
  | { type: 'ending_reached'; result: EndingResult }
  | { type: 'toast'; message: string; tone?: 'info' | 'success' | 'warn' | 'danger' }
  | { type: 'visual_fx'; fx: VisualFeedback };

export type SaveSlotId = 'auto_floor' | 'slot_1' | 'slot_2' | 'slot_3';

export interface SaveSlotMeta {
  slotId: SaveSlotId;
  savedAt: number;
  floor: number;
  floorTitle: string;
  hp: number;
  atk: number;
  def: number;
  gold: number;
  steps: number;
  heroClass?: HeroClassId;
  difficulty?: DifficultyMode;
}

export interface SaveData {
  version: number;
  meta: SaveSlotMeta;
  state: GameState;
}

export interface GameState {
  floor: number; // 1..50
  maxFloorReached: number; // 1..50
  visitedFloors: number[];
  playerPos: GridPos;
  playerFacing: Direction;
  player: PlayerStats;
  /** Active difficulty mode ('classic' default or 'casual') */
  difficulty: DifficultyMode;
  /** Mutable runtime floor grids keyed by floor number 1..50 */
  floors: Record<number, FloorData>;
  /** Story, boss, and one-time event flags */
  storyFlags: Record<string, boolean>;
  /** Purchase count per shopId (drives shared_linear altar cost scaling) */
  shopCounts: Record<string, number>;
  /** Purchase count per `${shopId}:${optionId}` (drives maxPurchases limits) */
  shopOptionCounts: Record<string, number>;
  /** Unique keys of discovered fair secret walls (`wall_cracked`) */
  discoveredSecrets: string[];
  /** Total fair cracked-wall secrets across all floors */
  totalSecrets: number;
  /** Total player actions/steps taken */
  steps: number;
  /** Total Shadow Bombs detonated in this run */
  bombsUsed?: number;
  /** Total Symmetric Warp Feathers used in this run */
  warpsUsed?: number;
  /** Highest Hero Rank reached so far (for milestone tracking & Undo rollback) */
  highestRankReached?: HeroRank;
  /** Highest Hero Level reached so far (for milestone tracking & Undo rollback) */
  highestLevelReached?: number;
  /** Currently open dialogue ID, if any */
  activeDialogueId: string | null;
  /** Position of the NPC associated with the currently open dialogue, if any */
  activeNpcPos: GridPos | null;
  /** Currently open shop ID, if any */
  activeShopId: string | null;
  /** Latest status feedback text */
  lastMessage: string;
  /** Populated once the player finishes 50F and triggers an ending */
  ending: EndingResult | null;
}

export interface GameContent {
  floors: FloorData[];
  monsters: Record<MonsterId, MonsterDef>;
  items: Record<ItemId, ItemDef>;
  shops: Record<string, ShopDefinition>;
  dialogues: Record<string, DialogueNode>;
  npcs?: Partial<Record<NpcId, NpcDef>>;
  initialPlayer?: Partial<PlayerStats>;
  startFloor?: number;
}

export interface GameActionResult {
  ok: boolean;
  events: GameEvent[];
  state: GameState;
  message?: string;
}

export type StateListener = (state: GameState, events: GameEvent[]) => void;
