/**
 * 《微光魔塔》(Tower of Ember) — Shared Core Types
 * Canonical IDs and data contracts shared across core, data, render, ui, and tests.
 */

export const GRID_SIZE = 11;
export const TOTAL_FLOORS = 21;
export const SAVE_VERSION = 1;

export type ActTheme = 'act1' | 'act2' | 'act3';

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
  /** Active Hero Rank (0..5) used for this combat calculation */
  heroRank: HeroRank;
  /** Whether Silver Cross 2x bonus applies against this undead/demon monster */
  hasCrossBonus: boolean;
  /** Rank flat bonus damage applied per hit (0 if cannotBreakDef) */
  appliedBonusDmg: number;
  /** Rank physical damage reduction applied per monster hit (0 vs magic) */
  appliedPhysReduce: number;
  /** Post-victory HP recovery from Hero Rank (0 if !canWin) */
  postKillHeal: number;
  /** Net HP change cost (damage - postKillHeal; may be negative if postKillHeal > damage; Infinity if cannotBreakDef) */
  netDamage: number;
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
  heroRank?: HeroRank;
  hasCrossBonus?: boolean;
  isBoss?: boolean;
  postKillHeal?: number;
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
      heroRank?: HeroRank;
      hasCrossBonus?: boolean;
      postKillHeal?: number;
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
