/**
 * 《微光魔塔》(Tower of Ember) — Shared Core Types
 * Canonical IDs and data contracts shared across core, data, render, ui, and tests.
 */

export const GRID_SIZE = 11;
export const TOTAL_FLOORS = 21;
export const SAVE_VERSION = 1;

export type ActTheme = 'act1' | 'act2' | 'act3';

export type BgmTrack = 'act1' | 'act2' | 'act3' | 'boss' | 'victory';

export type Direction = 'up' | 'down' | 'left' | 'right';

export type MonsterTrait = 'first_strike' | 'double_hit' | 'magic' | 'vampire';

export type MonsterTag = 'undead' | 'demon' | 'boss';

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
  | 'sword_silver'
  | 'sword_knight'
  | 'sword_holy'
  | 'sword_ember'
  | 'shield_iron'
  | 'shield_silver'
  | 'shield_knight'
  | 'shield_holy'
  | 'shield_ember'
  | 'monster_book'
  | 'teleporter'
  | 'pickaxe'
  | 'silver_cross';

export type NpcId =
  | 'npc_fairy'
  | 'npc_altar_1'
  | 'npc_altar_2'
  | 'npc_elder_1'
  | 'npc_elder_2'
  | 'npc_scholar'
  | 'npc_merchant'
  | 'npc_princess'
  | 'npc_knight_spirit';

export type MonsterId =
  | 'slime_green'
  | 'slime_red'
  | 'slime_black'
  | 'bat_small'
  | 'bat_big'
  | 'skeleton'
  | 'skeleton_soldier'
  | 'mage_apprentice'
  | 'orc_guard'
  | 'boss_skeleton_captain'
  | 'orc_warrior'
  | 'skeleton_knight'
  | 'dark_mage'
  | 'shadow_assassin'
  | 'vampire_bat'
  | 'blood_acolyte'
  | 'crimson_priest'
  | 'dark_knight'
  | 'boss_blood_lord'
  | 'obsidian_golem'
  | 'hell_hound'
  | 'abyss_mage'
  | 'dread_knight'
  | 'crimson_vampire'
  | 'boss_false_demon_king'
  | 'abyss_warden'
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
  /** Equipment tier 1..5 for swords/shields */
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
  /** Optional hint displayed when player bumps a locked `door_special` */
  gateHint?: string;
  /** Optional unique ID for tracking a fair secret wall (`wall_cracked`) */
  secretId?: string;
}

export interface FloorData {
  floor: number; // 1..21
  title: string;
  theme: ActTheme;
  /** 11 rows (y = 0..10) x 11 cols (x = 0..10): grid[y][x] */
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

export interface HeroClassDef {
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
  /** Discount multiplier for gold-currency shops (e.g. 0.85 = 15% off, rounded to nearest >= 1) */
  goldShopDiscount: number;
  perkSummary: readonly string[];
  tradeoffSummary: string;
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
    perkSummary: [
      '圣盾誓约：常驻物理减伤额外 -2',
      '蓝宝石 +4 防，地图血瓶回血 +20%',
      '境界战后回血额外 +25%',
    ],
    tradeoffSummary: '前期输出偏平，应对魔攻怪需堆血或抢剑速杀',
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
    extraPhysReduce: 0,
    blueGemBonus: 0,
    redGemBonus: 1,
    potionMult: 1,
    postKillHealMult: 1,
    firstHitMult: 1.6,
    killLeechRate: 0.08,
    shopDefPenalty: 1,
    magicDefRatio: 0,
    goldMult: 1,
    expMult: 1,
    goldShopDiscount: 1,
    perkSummary: [
      '居合首击：每战第 1 击造成 1.6× 伤害（向上取整）',
      '红宝石 +4 攻，斩杀立即吸取怪物 8% 最大生命',
      '高初始攻击（14 攻），轻松一刀秒杀先攻脆皮',
    ],
    tradeoffSummary: '初始血防偏低，商店每次加防-1',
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
    perkSummary: [
      '秘法魔抗：50% 防御力可抵消【魔攻】伤害',
      '击杀金币 +25%、经验 +20%，金币商店 85 折',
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
    unlockSummary: '铁装或攻防 ≥ 48',
    requiredPower: 48,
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
    unlockSummary: '银装或攻防 ≥ 110',
    requiredPower: 110,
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
    unlockSummary: '骑士装或攻防 ≥ 240',
    requiredPower: 240,
    requiredGearTier: 3,
    flatBonusDmg: 4,
    physDmgReduce: 2,
    postKillHeal: 35,
    slashName: '黄金十字双斩',
    auraName: '金色纹章环',
  },
  {
    rank: 4,
    title: '晨曦圣骑士',
    enTitle: 'Dawn Paladin',
    accentColor: '#7eeeff',
    glowColor: 'rgba(126,238,255,0.58)',
    unlockSummary: '圣光装或攻防 ≥ 460',
    requiredPower: 460,
    requiredGearTier: 4,
    flatBonusDmg: 8,
    physDmgReduce: 5,
    postKillHeal: 80,
    slashName: '圣光十字审判',
    auraName: '圣光羽翼与圣尘',
  },
  {
    rank: 5,
    title: '微光终焉统帅',
    enTitle: 'Ember Sovereign',
    accentColor: '#ff962e',
    glowColor: 'rgba(255,150,46,0.68)',
    unlockSummary: '终焉装或攻防 ≥ 760',
    requiredPower: 760,
    requiredGearTier: 5,
    flatBonusDmg: 25,
    physDmgReduce: 10,
    postKillHeal: 150,
    slashName: '终焉裂空双焰斩',
    auraName: '双环炽焰法阵与火星拖尾',
  },
] as const;

export type HeroProgressionStats = Pick<PlayerStats, 'atk' | 'def'> &
  Partial<Pick<PlayerStats, 'sword' | 'shield'>>;

export function getHeroRankDef(rank: HeroRank): HeroRankDef {
  return HERO_RANKS[rank] ?? HERO_RANKS[0];
}

export function getEquipTier(itemId: ItemId | null | undefined): number {
  switch (itemId) {
    case 'sword_iron':
    case 'shield_iron':
      return 1;
    case 'sword_silver':
    case 'shield_silver':
      return 2;
    case 'sword_knight':
    case 'shield_knight':
      return 3;
    case 'sword_holy':
    case 'shield_holy':
      return 4;
    case 'sword_ember':
    case 'shield_ember':
      return 5;
    default:
      return 0;
  }
}

/**
 * Computes Hero Rank (0..5) = clamp(max(gearTier, powerRank), 0, 5).
 */
export function computeHeroRank(player: HeroProgressionStats): HeroRank {
  const gearTier = Math.max(
    getEquipTier(player.sword),
    getEquipTier(player.shield),
  );
  const power = player.atk + player.def;
  let powerRank = 0;
  for (let i = HERO_RANKS.length - 1; i >= 0; i--) {
    if (power >= HERO_RANKS[i].requiredPower) {
      powerRank = HERO_RANKS[i].rank;
      break;
    }
  }
  const rank = Math.max(0, Math.min(5, Math.max(gearTier, powerRank)));
  return rank as HeroRank;
}

/**
 * Explicit Hero Level scaling smoothly from Lv.1 to Lv.40+ across 21 floors.
 */
export function computeHeroLevel(player: Pick<PlayerStats, 'atk' | 'def'>): number {
  return 1 + Math.floor(Math.max(0, player.atk + player.def - 20) / 24);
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
  /** Total HP lost during combat (Infinity if cannot break defense). Survival requires player.hp > damage. */
  damage: number;
  /** Number of player attacks to defeat the monster (Infinity if cannot break defense) */
  rounds: number;
  playerDmgPerHit: number;
  monsterDmgPerHit: number;
  /** Total number of hits the monster lands (accounting for first_strike and double_hit) */
  monsterHits: number;
  vampireDrain: number;
  cannotBreakDef: boolean;
  /** Extra ATK needed to deal >= 1 damage when cannotBreakDef is true */
  needAtkToBreak: number;
  /** Extra HP needed to survive when player can break defense but damage >= player.hp */
  needHpToSurvive: number;
  severity: CombatSeverity;
  nextAtkThreshold: AtkThreshold | null;
  nextDefThreshold: DefThreshold | null;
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
  /** Total post-victory HP recovery = round(rankDef.postKillHeal * postKillHealMult) + killLeechHeal (0 if !canWin) */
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
  /** Exact HP damage dealt in this step */
  damage: number;
  /** Hero HP immediately after this step resolves */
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
  /** Number of sub-strikes bundled in this step (2 for double_hit boss strike, 1 otherwise) */
  hitCount?: number;
  /** True when Boss attack is magic */
  isMagic?: boolean;
  /** Magic damage mitigated per sub-hit by Hero Class */
  magicMitigated?: number;
  /** True on the killing blow that brings Boss HP to 0 */
  isFinisher?: boolean;
}

export interface BossBattleTranscript {
  monsterId: MonsterId;
  monsterName: string;
  heroClass: HeroClassId;
  heroRank: HeroRank;
  canWin: boolean;
  initialHeroHp: number;
  initialBossHp: number;
  vampireDrain: number;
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
  | 'cross_strike';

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
      itemId: 'holy_water' | 'pickaxe';
      message: string;
      healAmount?: number;
      pos?: GridPos;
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
}

export interface SaveData {
  version: number;
  meta: SaveSlotMeta;
  state: GameState;
}

export interface GameState {
  floor: number; // 1..21
  maxFloorReached: number; // 1..21
  visitedFloors: number[];
  playerPos: GridPos;
  playerFacing: Direction;
  player: PlayerStats;
  /** Mutable runtime floor grids keyed by floor number 1..21 */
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
  /** Populated once the player finishes 21F and triggers an ending */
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
