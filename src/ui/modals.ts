/**
 * 《微光魔塔》(Tower of Ember) — Modal, Title Dual-Difficulty + 3-Class Selector,
 * 50F 5-Act Intel Teleporter, CC Portrait Dialogues/Endings & 5-Boss Cinema Manager (v4)
 */

import { CC_PORTRAIT_DATA_URL } from '../assets/ccPortrait';
import type { DrawHdEntityOptions } from '../render/canvasRenderer';
import {
  DEFAULT_DIFFICULTY,
  DEFAULT_HERO_CLASS,
  HERO_CLASS_LIST,
  TOTAL_FLOORS,
  computeHeroLevel,
  computeHeroRank,
  getDifficultyDef,
  getEffectiveClassNumbers,
  getEffectiveMonster,
  getEffectiveRankPostKillHeal,
  getHeroClassDef,
  getHeroRankDef,
  type ActTheme,
  type BossBattleStep,
  type BossBattleTranscript,
  type DialogueNode,
  type DifficultyMode,
  type Direction,
  type EffectiveShopOption,
  type EndingResult,
  type FloorMonsterEntry,
  type FloorSummary,
  type GameState,
  type HeroClassId,
  type HeroRank,
  type ItemDef,
  type ItemId,
  type KeyInventory,
  type MonsterDef,
  type MonsterId,
  type MonsterTag,
  type MonsterTrait,
  type NpcId,
  type SaveSlotId,
  type SaveSlotMeta,
  type ShopDefinition,
  type ShopOption,
} from '../core/types';
import {
  formatDamageLabel,
  severityToClass,
  type SpriteUrlProvider,
} from './hud';

export type ActiveModalType =
  | null
  | 'monster_book'
  | 'teleporter'
  | 'shop'
  | 'dialogue'
  | 'save'
  | 'ending';

export interface BossCinemaRequest {
  floor: number;
  monster: MonsterDef;
  heroClass: HeroClassId;
  heroRank: HeroRank;
  heroLevel: number;
  difficulty: DifficultyMode;
  transcript: BossBattleTranscript;
  onComplete: () => void;
}

export interface ModalCallbacks {
  getState: () => GameState;
  getFloorMonsters: () => FloorMonsterEntry[];
  getFloorSummary: (floorNum: number) => FloorSummary | null;
  getDialogue: (id: string) => DialogueNode | undefined;
  getShop: (id: string) => ShopDefinition | undefined;
  getEffectiveShopOption: (shopId: string, optionId: string) => EffectiveShopOption | null;
  canBuyShopOption: (shopId: string, optionId: string) => { canBuy: boolean; reason?: string };
  getItems: () => Record<ItemId, ItemDef>;
  getSaveSlots: () => Record<SaveSlotId, SaveSlotMeta | null>;
  onStartNewGame: (heroClass: HeroClassId, difficulty: DifficultyMode) => void;
  onContinueGame: (slotId: SaveSlotId) => void;
  onTeleport: (floor: number) => void;
  onShopBuy: (shopId: string, optionId: string) => { ok: boolean; message?: string };
  onShopClose: () => void;
  onDialogueComplete: () => void;
  onDialogueChoice: (choiceId: string) => void;
  onSaveSlot: (slotId: SaveSlotId) => SaveSlotMeta | null;
  onLoadSlot: (slotId: SaveSlotId) => boolean;
  onPlaySelect: () => void;
  onPlayHit: (rank: HeroRank) => void;
  onPlayBossFinisher: () => void;
  renderCinemaHeroAura: (
    ctx: CanvasRenderingContext2D,
    rank: HeroRank,
    timeMs: number,
    cx: number,
    cy: number,
    tileSize: number,
    heroClass: HeroClassId
  ) => void;
  renderCinemaSlash: (
    ctx: CanvasRenderingContext2D,
    rank: HeroRank,
    progress: number,
    cx: number,
    cy: number,
    tileSize: number,
    angle: number,
    heroClass: HeroClassId
  ) => void;
  drawCinemaHdEntity: (
    ctx: CanvasRenderingContext2D,
    key: string,
    cx: number,
    cy: number,
    size: number,
    opts?: DrawHdEntityOptions
  ) => boolean;
  getHeroSpriteCanvas: (
    dir: Direction,
    rank: HeroRank,
    heroClass: HeroClassId,
    frame: number
  ) => HTMLCanvasElement | null;
  getMonsterSpriteCanvas: (id: MonsterId, frame: number) => HTMLCanvasElement | null;
}

const TRAIT_LABELS: Record<MonsterTrait, string> = {
  first_strike: '先攻',
  double_hit: '连击',
  triple_hit: '三连击',
  magic: '魔攻',
  vampire: '吸血',
  thorns: '反伤',
  armor_pierce: '破甲',
  aura_drain: '领域',
};

const TAG_LABELS: Record<MonsterTag, string> = {
  undead: '亡灵',
  demon: '恶魔',
  boss: '大首领',
  miniboss: '精英首领',
};

const TELEPORTER_ACTS: ReadonlyArray<{
  index: number;
  shortName: string;
  rangeLabel: string;
  fullName: string;
  theme: ActTheme;
  from: number;
  to: number;
}> = [
  { index: 0, shortName: '一幕', rangeLabel: '1-10F', fullName: '第一幕 · 青苔石窟 (1F – 10F)', theme: 'act1', from: 1, to: 10 },
  { index: 1, shortName: '二幕', rangeLabel: '11-20F', fullName: '第二幕 · 翡翠古墓 (11F – 20F)', theme: 'act2', from: 11, to: 20 },
  { index: 2, shortName: '三幕', rangeLabel: '21-30F', fullName: '第三幕 · 寒霜冰宫 (21F – 30F)', theme: 'act3', from: 21, to: 30 },
  { index: 3, shortName: '四幕', rangeLabel: '31-40F', fullName: '第四幕 · 熔岩炼狱 (31F – 40F)', theme: 'act4', from: 31, to: 40 },
  { index: 4, shortName: '五幕', rangeLabel: '41-50F', fullName: '第五幕 · 星渊圣殿 (41F – 50F)', theme: 'act5', from: 41, to: 50 },
];

const BOSS_BATTLE_CRIES: Partial<Record<MonsterId, string>> = {
  boss_skeleton_captain: '「踏入石窟深处者，先接我这双刃白骨斩！」',
  boss_blood_lord: '「区区凡躯也敢窥探血月？你的生机归我了！」',
  boss_frost_dragon_knight: '「极北霜锋在此封疆——凡人，化作冰雕吧！」',
  boss_false_demon_king: '「……停手吧，勇者！你根本不知道带走 CC 会唤醒塔顶的什么！」',
  boss_primordial_shadow: '「千年封印已碎——连同 CC 与微光一起，沉入永夜吧！」',
};

interface BossArenaPalette {
  auraInner: string;
  auraOuter: string;
  shatter: readonly string[];
  bolt: string;
}

const BOSS_ARENA_PALETTES: Partial<Record<MonsterId, BossArenaPalette>> = {
  boss_skeleton_captain: {
    auraInner: 'rgba(230, 198, 117, 0.36)',
    auraOuter: 'rgba(148, 163, 184, 0.14)',
    shatter: ['#f8fafc', '#cbd5e1', '#e6c675', '#94a3b8'],
    bolt: '#fbbf24',
  },
  boss_blood_lord: {
    auraInner: 'rgba(239, 68, 68, 0.44)',
    auraOuter: 'rgba(153, 27, 27, 0.16)',
    shatter: ['#ef4444', '#fca5a5', '#991b1b', '#f8fafc'],
    bolt: '#f87171',
  },
  boss_frost_dragon_knight: {
    auraInner: 'rgba(56, 189, 248, 0.46)',
    auraOuter: 'rgba(30, 58, 138, 0.2)',
    shatter: ['#7dd3fc', '#e0f2fe', '#38bdf8', '#93c5fd'],
    bolt: '#38bdf8',
  },
  boss_false_demon_king: {
    auraInner: 'rgba(249, 115, 22, 0.42)',
    auraOuter: 'rgba(220, 38, 38, 0.16)',
    shatter: ['#f97316', '#fde047', '#dc2626', '#44403c'],
    bolt: '#fb923c',
  },
  boss_primordial_shadow: {
    auraInner: 'rgba(168, 85, 247, 0.44)',
    auraOuter: 'rgba(244, 63, 94, 0.18)',
    shatter: ['#c084fc', '#818cf8', '#f43f5e', '#f8fafc'],
    bolt: '#c084fc',
  },
};

const DEFAULT_BOSS_PALETTE: BossArenaPalette = {
  auraInner: 'rgba(239, 68, 68, 0.38)',
  auraOuter: 'rgba(200, 155, 60, 0.14)',
  shatter: ['#f87171', '#fbbf24', '#e5e7eb', '#b91c1c'],
  bolt: '#f87171',
};

interface CinemaPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  startTime: number;
  durationMs: number;
  fontSize: number;
}

interface CinemaParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  startTime: number;
  durationMs: number;
  gravity: number;
}

interface CinemaSlashFx {
  target: 'hero' | 'boss';
  startTime: number;
  durationMs: number;
  angle: number;
  isMagic?: boolean;
  isDouble?: boolean;
  isTriple?: boolean;
  isCross?: boolean;
  isBurst?: boolean;
}

interface CinemaDrainBeam {
  startTime: number;
  durationMs: number;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatTimestamp(ts: number): string {
  try {
    const d = new Date(ts);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  } catch {
    return '';
  }
}

export function computeShopOptionCost(
  shop: ShopDefinition,
  option: ShopOption,
  state: GameState
): number {
  if (shop.pricing === 'shared_linear') {
    const count = state.shopCounts[shop.id] ?? 0;
    const base = shop.baseCost ?? 20;
    const step = shop.costStep ?? 20;
    return base + step * count;
  }
  return option.cost ?? 0;
}

function formatDiscountLabel(discount: number): string {
  const pct = Math.round(discount * 100);
  if (pct % 10 === 0) return `${pct / 10}折`;
  return `${pct}折`;
}

const KEY_SELL_META: Record<keyof KeyInventory, { name: string; btnClass: string; chipClass: string }> = {
  yellow: { name: '黄钥匙', btnClass: 'sell-key-yellow', chipClass: 'k-yellow' },
  blue: { name: '蓝钥匙', btnClass: 'sell-key-blue', chipClass: 'k-blue' },
  red: { name: '红钥匙', btnClass: 'sell-key-red', chipClass: 'k-red' },
};

function formatEffectiveOptionGain(
  option: ShopOption,
  effective: EffectiveShopOption | null,
  items: Record<ItemId, ItemDef>
): HTMLElement {
  const wrap = el('div', 'shop-opt-gain');
  const sellKey = effective?.sellKey ?? option.sellKey;
  const goldReward = effective?.gold ?? option.gold ?? 0;

  if (sellKey) {
    const keyMeta = KEY_SELL_META[sellKey.color];
    const rewardText = `+${goldReward.toLocaleString()} 金币`;
    const detail = option.description
      ? option.description
      : `出售 ${sellKey.amount} 把${keyMeta.name}，换取 ${rewardText}`;
    wrap.textContent = `${rewardText} · ${detail}`;
    return wrap;
  }

  const hp = effective ? effective.hp : (option.hp ?? 0);
  const atk = effective ? effective.atk : (option.atk ?? 0);
  const def = effective ? effective.def : (option.def ?? 0);
  const keys = effective ? effective.keys : (option.keys ?? {});

  // Free ATK <-> DEF respec display (exact signed arrow format)
  if ((atk < 0 && def > 0) || (def < 0 && atk > 0)) {
    const swapText =
      atk < 0
        ? `-${Math.abs(atk)} 攻 → +${def} 防`
        : `-${Math.abs(def)} 防 → +${atk} 攻`;
    const floorHint =
      atk < 0 && option.minAtk !== undefined
        ? `（需保留 ≥${option.minAtk} 攻）`
        : def < 0 && option.minDef !== undefined
          ? `（需保留 ≥${option.minDef} 防）`
          : '';
    wrap.textContent = `${swapText} · 免费互转，不耗经验${floorHint}`;
    return wrap;
  }

  const parts: string[] = [];
  if (hp) parts.push(`生命 ${hp > 0 ? `+${hp}` : hp}`);
  if (atk) parts.push(`攻击 ${atk > 0 ? `+${atk}` : atk}`);
  if (def) parts.push(`防御 ${def > 0 ? `+${def}` : def}`);
  if (goldReward > 0) parts.push(`金币 +${goldReward}`);
  if (keys.yellow) parts.push(`黄钥匙 +${keys.yellow}`);
  if (keys.blue) parts.push(`蓝钥匙 +${keys.blue}`);
  if (keys.red) parts.push(`红钥匙 +${keys.red}`);
  if (option.itemId) {
    const item = items[option.itemId];
    parts.push(`获得 ${item ? item.name : option.itemId}`);
  }

  const baseText =
    effective?.defPenalized
      ? parts.join(' · ') || option.label
      : (option.description || parts.join(' · ') || option.label);

  wrap.appendChild(document.createTextNode(baseText));

  if (effective?.defPenalized) {
    wrap.appendChild(
      el('span', 'shop-penalty-note tabular', `(剑豪短板 原+${effective.originalDef})`)
    );
  }

  return wrap;
}

function buildClassPill(heroClass?: HeroClassId): HTMLSpanElement {
  const cls = getHeroClassDef(heroClass);
  const pill = el('span', 'hero-class-pill', cls.name);
  pill.dataset.class = cls.id;
  return pill;
}

function buildDifficultyPill(difficulty?: DifficultyMode): HTMLSpanElement {
  const diff = difficulty ?? DEFAULT_DIFFICULTY;
  const def = getDifficultyDef(diff);
  const pill = el('span', 'difficulty-pill', diff === 'classic' ? `⚔ ${def.name}` : `🕯 ${def.name}`);
  pill.dataset.difficulty = diff;
  return pill;
}

function formatStarterKeys(keys: { yellow: number; blue: number; red: number }): string {
  const parts: string[] = [];
  if (keys.yellow > 0) parts.push(`黄${keys.yellow}`);
  if (keys.blue > 0) parts.push(`蓝${keys.blue}`);
  if (keys.red > 0) parts.push(`红${keys.red}`);
  return parts.join(' ');
}

export class ModalManager {
  private readonly sprites: SpriteUrlProvider;
  private readonly cb: ModalCallbacks;

  private activeModal: ActiveModalType = null;
  private selectedClass: HeroClassId = DEFAULT_HERO_CLASS;
  private selectedDifficulty: DifficultyMode = DEFAULT_DIFFICULTY;
  private activeTeleporterAct = 0;
  private activeDialogueId: string | null = null;
  private dialogueLineIndex = 0;
  private activeShopId: string | null = null;
  private activeEndingResult: EndingResult | null = null;
  private shopFeedback = '';
  private saveFeedback = '';
  private confirmRestartPending = false;
  private latestContinueSlot: SaveSlotId | null = null;

  // Boss Cinema state
  private bossCinemaActive = false;
  private bossCinemaRafId: number | null = null;
  private bossCinemaCompleteCb: (() => void) | null = null;

  // Title DOM elements
  private readonly titleOverlay = document.getElementById('title-overlay');
  private readonly diffSelector = document.getElementById('difficulty-selector');
  private readonly classDeck = document.getElementById('class-selector-deck');
  private readonly titleStartLabel = document.getElementById('title-start-label');
  private readonly btnStartNew = document.getElementById('btn-start-new') as HTMLButtonElement | null;
  private readonly btnStartContinue = document.getElementById('btn-start-continue') as HTMLButtonElement | null;
  private readonly titleContinueMeta = document.getElementById('title-continue-meta');

  // Shared Modal DOM elements
  private readonly backdrop = document.getElementById('modal-backdrop');
  private readonly panel = document.getElementById('modal-panel');
  private readonly titleEl = document.getElementById('modal-title');
  private readonly subtitleEl = document.getElementById('modal-subtitle');
  private readonly bodyEl = document.getElementById('modal-body');
  private readonly footerEl = document.getElementById('modal-footer');
  private readonly btnClose = document.getElementById('btn-modal-close') as HTMLButtonElement | null;

  // Boss Cinema DOM elements
  private readonly bossCinemaEl = document.getElementById('boss-cinema');
  private readonly bcKicker = document.getElementById('boss-cinema-kicker');
  private readonly bcRound = document.getElementById('boss-cinema-round');
  private readonly btnSkipBossCinema = document.getElementById('btn-skip-boss-cinema') as HTMLButtonElement | null;
  private readonly bcHeroName = document.getElementById('boss-cinema-hero-name');
  private readonly bcHeroHpText = document.getElementById('boss-cinema-hero-hp-text');
  private readonly bcHeroHpFill = document.getElementById('boss-cinema-hero-hp-fill');
  private readonly bcBossName = document.getElementById('boss-cinema-boss-name');
  private readonly bcBossHpText = document.getElementById('boss-cinema-boss-hp-text');
  private readonly bcBossHpFill = document.getElementById('boss-cinema-boss-hp-fill');
  private readonly bcCanvas = document.getElementById('boss-cinema-canvas') as HTMLCanvasElement | null;
  private readonly bcCry = document.getElementById('boss-cinema-cry');
  private readonly bcMeta = document.getElementById('boss-cinema-meta');

  constructor(sprites: SpriteUrlProvider, callbacks: ModalCallbacks) {
    this.sprites = sprites;
    this.cb = callbacks;
    this.hydrateTitleSelectors();
    this.bindStaticEvents();
  }

  /** Called once inline HD-2D WebP atlases finish decoding so Title cards & active modals upgrade immediately. */
  public refreshHdSprites(): void {
    this.hydrateTitleSelectors();
    if (this.activeModal === 'monster_book') {
      this.openMonsterBook();
    } else if (this.activeModal === 'shop' && this.activeShopId) {
      this.refreshShopIfOpen();
    } else if (this.activeModal === 'dialogue' && this.activeDialogueId) {
      const node = this.cb.getDialogue(this.activeDialogueId);
      if (node) {
        this.renderDialogue(node);
      }
    } else if (this.activeModal === 'ending' && this.activeEndingResult) {
      this.openEnding(this.activeEndingResult);
    }
  }

  private hydrateTitleSelectors(): void {
    const diffDef = getDifficultyDef(this.selectedDifficulty);
    const extraKeys = diffDef.extraStartKeys;

    // Sync difficulty toggle buttons
    const diffBtns = this.diffSelector?.querySelectorAll<HTMLButtonElement>('[data-select-difficulty]');
    diffBtns?.forEach((btn) => {
      const isSel = btn.dataset.selectDifficulty === this.selectedDifficulty;
      btn.classList.toggle('selected', isSel);
      btn.setAttribute('aria-checked', isSel ? 'true' : 'false');
    });

    // Hydrate all 3 class cards with difficulty-effective numbers & starter keys
    for (const baseCls of HERO_CLASS_LIST) {
      const cls = getEffectiveClassNumbers(baseCls.id, this.selectedDifficulty);
      const spriteImg = document.getElementById(
        `title-class-sprite-${cls.id}`
      ) as HTMLImageElement | null;
      if (spriteImg) {
        spriteImg.src = this.sprites.hero('down', 3, cls.id);
        spriteImg.classList.toggle('hd-sprite', Boolean(this.sprites.hasHd?.('hero_down', 3, cls.id)));
      }

      const card = this.classDeck?.querySelector<HTMLButtonElement>(
        `[data-select-class="${cls.id}"]`
      );
      if (!card) continue;

      const nameEl = card.querySelector('.class-card-name');
      if (nameEl) nameEl.textContent = cls.name;
      const enEl = card.querySelector('.class-card-en');
      if (enEl) enEl.textContent = cls.enName.toUpperCase();
      const taglineEl = card.querySelector('.class-card-tagline');
      if (taglineEl) taglineEl.textContent = cls.tagline;

      const statsEl = card.querySelector('.class-card-stats');
      if (statsEl) {
        const s = cls.startingStats;
        const effKeys = {
          yellow: s.keys.yellow + extraKeys.yellow,
          blue: s.keys.blue + extraKeys.blue,
          red: s.keys.red + extraKeys.red,
        };
        statsEl.innerHTML = '';
        const hpSpan = el('span');
        hpSpan.appendChild(document.createTextNode('血 '));
        hpSpan.appendChild(el('b', '', String(s.hp)));
        const atkSpan = el('span');
        atkSpan.appendChild(document.createTextNode('攻 '));
        atkSpan.appendChild(el('b', '', String(s.atk)));
        const defSpan = el('span');
        defSpan.appendChild(document.createTextNode('防 '));
        defSpan.appendChild(el('b', '', String(s.def)));
        const keySpan = el('span', 'class-keys', formatStarterKeys(effKeys));
        statsEl.append(hpSpan, atkSpan, defSpan, keySpan);
      }

      const perksEl = card.querySelector('.class-card-perks');
      if (perksEl) {
        perksEl.innerHTML = '';
        for (const p of cls.perkSummary.slice(0, 2)) {
          perksEl.appendChild(el('li', '', p));
        }
      }

      const tradeEl = card.querySelector('.class-card-tradeoff');
      if (tradeEl) tradeEl.textContent = `短板：${cls.tradeoffSummary}`;
    }

    this.applySelectedClass(this.selectedClass, false);
  }

  public getSelectedClass(): HeroClassId {
    return this.selectedClass;
  }

  public getSelectedDifficulty(): DifficultyMode {
    return this.selectedDifficulty;
  }

  public selectClass(heroClass: HeroClassId): void {
    this.applySelectedClass(heroClass, true);
  }

  public selectDifficulty(difficulty: DifficultyMode): void {
    this.selectedDifficulty = difficulty;
    this.hydrateTitleSelectors();
    this.cb.onPlaySelect();
  }

  public cycleSelectedClass(delta: -1 | 1): void {
    const ids = HERO_CLASS_LIST.map((c) => c.id);
    const curIdx = ids.indexOf(this.selectedClass);
    const nextIdx = (curIdx + delta + ids.length) % ids.length;
    this.applySelectedClass(ids[nextIdx], true);
  }

  private applySelectedClass(heroClass: HeroClassId, playSound: boolean): void {
    this.selectedClass = heroClass;
    const cls = getHeroClassDef(heroClass);
    const diffDef = getDifficultyDef(this.selectedDifficulty);

    const cards = this.classDeck?.querySelectorAll<HTMLButtonElement>('[data-select-class]');
    cards?.forEach((card) => {
      const isSel = card.dataset.selectClass === heroClass;
      card.classList.toggle('selected', isSel);
      card.setAttribute('aria-checked', isSel ? 'true' : 'false');
    });

    if (this.titleStartLabel) {
      this.titleStartLabel.textContent = `以【${cls.name} · ${diffDef.name}】开始闯塔`;
    }
    if (playSound) {
      this.cb.onPlaySelect();
    }
  }

  private bindStaticEvents(): void {
    const diffBtns = this.diffSelector?.querySelectorAll<HTMLButtonElement>('[data-select-difficulty]');
    diffBtns?.forEach((btn) => {
      const diff = btn.dataset.selectDifficulty as DifficultyMode | undefined;
      if (!diff) return;
      btn.addEventListener('click', () => {
        if (this.selectedDifficulty !== diff) {
          this.selectDifficulty(diff);
        }
      });
    });

    const cards = this.classDeck?.querySelectorAll<HTMLButtonElement>('[data-select-class]');
    cards?.forEach((card) => {
      const clsId = card.dataset.selectClass as HeroClassId | undefined;
      if (!clsId) return;
      card.addEventListener('click', () => {
        this.applySelectedClass(clsId, true);
      });
    });

    this.btnStartNew?.addEventListener('click', () => {
      this.cb.onPlaySelect();
      this.hideTitle();
      this.cb.onStartNewGame(this.selectedClass, this.selectedDifficulty);
    });

    this.btnStartContinue?.addEventListener('click', () => {
      if (!this.latestContinueSlot) return;
      this.cb.onPlaySelect();
      const slot = this.latestContinueSlot;
      this.hideTitle();
      this.cb.onContinueGame(slot);
    });

    this.btnClose?.addEventListener('click', () => {
      this.requestClose();
    });

    this.backdrop?.addEventListener('click', (ev) => {
      if (ev.target === this.backdrop) {
        this.requestClose();
      }
    });

    this.btnSkipBossCinema?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.skipBossCinema();
    });

    this.bcCanvas?.addEventListener('click', () => {
      this.skipBossCinema();
    });
  }

  public isTitleOpen(): boolean {
    return Boolean(this.titleOverlay && !this.titleOverlay.classList.contains('hidden'));
  }

  public isBossCinemaOpen(): boolean {
    return this.bossCinemaActive;
  }

  public isAnyModalOpen(): boolean {
    return this.activeModal !== null || this.bossCinemaActive;
  }

  public getActiveModal(): ActiveModalType {
    return this.activeModal;
  }

  public showTitle(): void {
    this.closeInternal();
    this.hydrateTitleSelectors();
    this.refreshTitleContinueButton();
    this.titleOverlay?.classList.remove('hidden');
    if (this.latestContinueSlot && this.btnStartContinue) {
      this.btnStartContinue.focus();
    } else {
      this.btnStartNew?.focus();
    }
  }

  public hideTitle(): void {
    this.titleOverlay?.classList.add('hidden');
  }

  private refreshTitleContinueButton(): void {
    if (!this.btnStartContinue || !this.titleContinueMeta) return;
    const slots = this.cb.getSaveSlots();
    let newest: SaveSlotMeta | null = null;
    for (const meta of Object.values(slots)) {
      if (meta && (!newest || meta.savedAt > newest.savedAt)) {
        newest = meta;
      }
    }

    if (newest) {
      this.latestContinueSlot = newest.slotId;
      this.btnStartContinue.classList.remove('hidden');
      const tag =
        newest.slotId === 'auto_floor'
          ? '自动存档'
          : `存档槽 ${newest.slotId.replace('slot_', '')}`;
      const clsName = getHeroClassDef(newest.heroClass).name;
      const diffName = getDifficultyDef(newest.difficulty).name;
      this.titleContinueMeta.textContent =
        `${tag} · ${diffName} · ${clsName} · ${newest.floor}F ${newest.floorTitle} · HP ${newest.hp} · 攻${newest.atk}/防${newest.def}`;
    } else {
      this.latestContinueSlot = null;
      this.btnStartContinue.classList.add('hidden');
    }
  }

  public requestClose(): void {
    if (this.bossCinemaActive) {
      this.skipBossCinema();
      return;
    }
    if (this.activeModal === null) return;

    if (this.activeModal === 'dialogue') {
      const node = this.activeDialogueId ? this.cb.getDialogue(this.activeDialogueId) : undefined;
      if (node && (!node.choices || node.choices.length === 0)) {
        this.cb.onPlaySelect();
        this.cb.onDialogueComplete();
      }
      return;
    }

    if (this.activeModal === 'shop') {
      this.cb.onPlaySelect();
      this.closeInternal();
      this.cb.onShopClose();
      return;
    }

    this.cb.onPlaySelect();
    this.closeInternal();
  }

  public closeInternal(): void {
    this.activeModal = null;
    this.activeDialogueId = null;
    this.dialogueLineIndex = 0;
    this.activeShopId = null;
    this.activeEndingResult = null;
    this.shopFeedback = '';
    this.saveFeedback = '';
    this.confirmRestartPending = false;
    this.backdrop?.classList.add('hidden');
    if (this.btnClose) {
      this.btnClose.classList.remove('hidden');
    }
  }

  /** Called when pressing Enter / Space while a modal is open. */
  public handleConfirmKey(): boolean {
    if (this.bossCinemaActive) {
      this.skipBossCinema();
      return true;
    }
    if (this.isTitleOpen()) {
      return false;
    }
    if (this.activeModal === 'dialogue') {
      this.advanceDialogue();
      return true;
    }
    return false;
  }

  private openShell(
    type: Exclude<ActiveModalType, null>,
    title: string,
    subtitle: string,
    size: 'normal' | 'wide' | 'narrow' = 'normal',
    allowCloseButton = true
  ): void {
    this.activeModal = type;
    if (this.panel) {
      this.panel.classList.remove('modal-wide', 'modal-narrow');
      if (size === 'wide') this.panel.classList.add('modal-wide');
      if (size === 'narrow') this.panel.classList.add('modal-narrow');
    }
    if (this.titleEl) this.titleEl.textContent = title;
    if (this.subtitleEl) this.subtitleEl.textContent = subtitle;
    if (this.bodyEl) this.bodyEl.innerHTML = '';
    if (this.footerEl) this.footerEl.innerHTML = '';
    if (this.btnClose) {
      this.btnClose.classList.toggle('hidden', !allowCloseButton);
    }
    this.backdrop?.classList.remove('hidden');
  }

  // =========================================================================
  // 1. Monster Book Modal (Key M) — All 8 Traits & Difficulty/Class Perks
  // =========================================================================
  public openMonsterBook(): void {
    const state = this.cb.getState();
    const difficulty: DifficultyMode = state.difficulty ?? DEFAULT_DIFFICULTY;
    const floorData = state.floors[state.floor];
    const entries = [...this.cb.getFloorMonsters()].sort((a, b) => {
      if (a.preview.canWin !== b.preview.canWin) {
        return a.preview.canWin ? -1 : 1;
      }
      if (a.preview.damage !== b.preview.damage) {
        return a.preview.damage - b.preview.damage;
      }
      return a.monster.hp - b.monster.hp;
    });

    this.openShell(
      'monster_book',
      '怪物手册',
      `第 ${state.floor} 层 · ${floorData?.title ?? ''}`,
      'wide'
    );

    if (!this.bodyEl || !this.footerEl) return;

    const heroClass: HeroClassId = state.player.heroClass ?? DEFAULT_HERO_CLASS;
    const cls = getEffectiveClassNumbers(heroClass, difficulty);
    const heroRank = computeHeroRank(state.player);
    const rankDef = getHeroRankDef(heroRank);
    const heroLevel = computeHeroLevel(state.player);

    const heroStrip = el('div', 'mb-hero-strip');
    const heroAvatar = el(
      'img',
      `pixel-icon mb-hero-avatar${this.sprites.hasHd?.('hero_down', heroRank, heroClass) ? ' hd-sprite' : ''}`
    );
    heroAvatar.src = this.sprites.hero('down', heroRank, heroClass);
    heroAvatar.alt = `${cls.name} · ${rankDef.title}`;
    heroAvatar.style.borderColor = cls.accentColor;
    heroStrip.appendChild(heroAvatar);

    const heroSummary = el('div', 'mb-hero-summary');
    const line1 = el('div', 'mb-hero-line1');
    line1.appendChild(el('span', 'hero-level-pill tabular', `Lv.${heroLevel}`));
    line1.appendChild(buildDifficultyPill(difficulty));
    line1.appendChild(buildClassPill(heroClass));
    const rankSpan = el('span', 'mb-hero-rank-name', rankDef.title);
    rankSpan.style.color = rankDef.accentColor;
    line1.appendChild(rankSpan);
    line1.appendChild(
      el(
        'span',
        'mb-hero-stats tabular',
        `攻 ${state.player.atk} / 防 ${state.player.def} / 血 ${state.player.hp.toLocaleString()} · 残余 ${entries.length} 种`
      )
    );
    heroSummary.appendChild(line1);

    // Active Difficulty-Scaled Class + Rank Perks Strip
    const perksLine = el('div', 'mb-hero-perks');
    if (cls.extraPhysReduce > 0) {
      perksLine.appendChild(el('span', 'perk-chip perk-def', `圣盾减伤 -${cls.extraPhysReduce}`));
    }
    if (cls.firstHitMult > 1) {
      perksLine.appendChild(el('span', 'perk-chip perk-dmg', `居合首击 ${cls.firstHitMult}×`));
    }
    if (cls.killLeechRate > 0) {
      perksLine.appendChild(
        el('span', 'perk-chip perk-heal', `斩杀吸血 ${Math.round(cls.killLeechRate * 100)}%`)
      );
    }
    if (cls.magicDefRatio > 0) {
      perksLine.appendChild(
        el('span', 'perk-chip perk-def', `秘法魔抗 ${Math.round(cls.magicDefRatio * 100)}%防`)
      );
    }
    if (cls.goldShopDiscount < 1) {
      perksLine.appendChild(
        el('span', 'perk-chip', `金币商店 ${formatDiscountLabel(cls.goldShopDiscount)}`)
      );
    }
    if (rankDef.flatBonusDmg > 0) {
      perksLine.appendChild(el('span', 'perk-chip perk-dmg', `境界锋芒 +${rankDef.flatBonusDmg}`));
    }
    if (rankDef.physDmgReduce > 0) {
      perksLine.appendChild(el('span', 'perk-chip perk-def', `境界减伤 -${rankDef.physDmgReduce}`));
    }
    const baseRankHeal = getEffectiveRankPostKillHeal(heroRank, difficulty);
    const effectiveRankHeal = Math.round(baseRankHeal * cls.postKillHealMult);
    if (effectiveRankHeal > 0) {
      perksLine.appendChild(el('span', 'perk-chip perk-heal', `战后回血 +${effectiveRankHeal}`));
    }
    if (state.player.hasSilverCross) {
      perksLine.appendChild(el('span', 'mb-cross-active', '✝ 圣银十字架：亡灵/恶魔 2×'));
    }
    heroSummary.appendChild(perksLine);

    heroStrip.appendChild(heroSummary);
    this.bodyEl.appendChild(heroStrip);

    if (entries.length === 0) {
      this.bodyEl.appendChild(
        el('div', 'mb-empty', '本层已无残存魔物，道路通畅。')
      );
    } else {
      const list = el('div', 'mb-list');
      for (const entry of entries) {
        list.appendChild(this.renderMonsterRow(entry, difficulty));
      }
      this.bodyEl.appendChild(list);
    }

    const closeBtn = el('button', 'btn-stone', '合上手册 [Esc]');
    closeBtn.id = 'btn-book-close';
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => this.requestClose());
    this.footerEl.appendChild(closeBtn);
  }

  private renderMonsterRow(entry: FloorMonsterEntry, difficulty: DifficultyMode): HTMLElement {
    const { monster, count, preview } = entry;
    const effMonster = getEffectiveMonster(monster, difficulty);
    const cls = getEffectiveClassNumbers(preview.heroClass, difficulty);
    const isBoss = monster.tags.includes('boss') || monster.tags.includes('miniboss');

    const row = el('article', `mb-row${isBoss ? ' is-boss' : ''}`);
    row.dataset.monsterId = monster.id;

    const top = el('div', 'mb-top');

    const spriteBox = el('div', 'mb-sprite-box');
    const img = el(
      'img',
      `pixel-icon${this.sprites.hasHd?.(monster.id) ? ' hd-sprite' : ''}`
    );
    img.src = this.sprites.monster(monster.id);
    img.alt = monster.name;
    spriteBox.appendChild(img);
    top.appendChild(spriteBox);

    // Name, all 8 traits, tags, and active Class combat bonuses
    const identity = el('div', 'mb-identity');
    const nameLine = el('div', 'mb-name-line');
    nameLine.appendChild(el('span', 'mb-name', monster.name));
    if (count > 1) {
      nameLine.appendChild(el('span', 'mb-count tabular', `×${count}`));
    }
    for (const trait of monster.traits) {
      const label =
        trait === 'aura_drain' && effMonster.auraDamage
          ? `领域 -${effMonster.auraDamage}`
          : TRAIT_LABELS[trait];
      nameLine.appendChild(el('span', `trait-badge trait-${trait}`, label));
    }
    for (const tag of monster.tags) {
      nameLine.appendChild(el('span', `trait-badge trait-${tag}`, TAG_LABELS[tag]));
    }
    if (preview.hasCrossBonus) {
      nameLine.appendChild(el('span', 'mb-cross-tag', '✝ 2×'));
    }
    if (preview.hasFirstHitBurst && !preview.cannotBreakDef) {
      nameLine.appendChild(
        el(
          'span',
          'mb-class-tag tag-iaido tabular',
          `居合首击 ${cls.firstHitMult}× (${preview.firstHitDamage})`
        )
      );
    }
    if (preview.magicMitigated > 0) {
      nameLine.appendChild(
        el('span', 'mb-class-tag tag-magic-res tabular', `魔抗抵消 -${preview.magicMitigated}`)
      );
    }
    identity.appendChild(nameLine);

    const statsGrid = el('div', 'mb-stats-grid tabular');
    const pairs: Array<[string, number]> = [
      ['生命', effMonster.hp],
      ['攻击', effMonster.atk],
      ['防御', effMonster.def],
      ['金币', effMonster.gold],
      ['经验', effMonster.exp],
    ];
    for (const [label, val] of pairs) {
      const span = el('span');
      span.appendChild(document.createTextNode(`${label} `));
      span.appendChild(el('b', '', String(val)));
      statsGrid.appendChild(span);
    }
    identity.appendChild(statsGrid);
    top.appendChild(identity);

    // Live Damage Column (with thorns, vampire, leech & post-kill heal breakdowns)
    const dmgCol = el('div', 'mb-dmg-col');
    const dmgPill = el(
      'span',
      `dmg-pill tabular ${severityToClass(preview.severity)}`,
      formatDamageLabel(preview)
    );
    dmgCol.appendChild(dmgPill);

    if (preview.thornsDamage > 0 && !preview.cannotBreakDef) {
      dmgCol.appendChild(
        el('span', 'mb-class-tag tag-thorns tabular', `反伤 -${preview.thornsDamage}`)
      );
    }
    if (preview.canWin && preview.killLeechHeal > 0) {
      dmgCol.appendChild(
        el('span', 'mb-class-tag tag-leech tabular', `斩杀吸血 +${preview.killLeechHeal}`)
      );
    }
    if (preview.canWin && preview.postKillHeal > preview.killLeechHeal) {
      dmgCol.appendChild(
        el('span', 'mb-heal-badge tabular', `战后回血 +${preview.postKillHeal}`)
      );
    }

    if (!preview.cannotBreakDef) {
      const extraParts: string[] = [`${preview.rounds} 回合`];
      if (preview.vampireDrain > 0) extraParts.push(`吸血 ${preview.vampireDrain}`);
      dmgCol.appendChild(el('span', 'mb-rounds tabular', extraParts.join(' · ')));
    } else {
      dmgCol.appendChild(el('span', 'mb-rounds tabular', '需先提攻'));
    }
    top.appendChild(dmgCol);

    row.appendChild(top);

    // Combat Threshold Analysis Strip (8-Trait Aware)
    const thresholdBar = el('div', 'mb-thresholds');
    const tips: HTMLElement[] = [];

    if (preview.cannotBreakDef) {
      const span = el('span', 'mb-threshold-atk');
      span.appendChild(document.createTextNode('⚔ 破防临界：至少再 '));
      span.appendChild(el('strong', 'tabular', `+${preview.needAtkToBreak} 攻`));
      span.appendChild(document.createTextNode(' 方可破防'));
      tips.push(span);
    } else {
      if (!preview.canWin && preview.needHpToSurvive > 0) {
        const span = el('span', 'mb-threshold-atk');
        span.appendChild(document.createTextNode('♥ 生命缺口：还差 '));
        span.appendChild(el('strong', 'tabular', `+${preview.needHpToSurvive} 血`));
        span.appendChild(document.createTextNode(' 存活'));
        tips.push(span);
      }

      if (preview.nextAtkThreshold) {
        const span = el('span', 'mb-threshold-atk');
        span.appendChild(document.createTextNode('⚔ 再 '));
        span.appendChild(el('strong', 'tabular', `+${preview.nextAtkThreshold.needAtk} 攻`));
        span.appendChild(document.createTextNode(' 少打 1 回合，'));
        span.appendChild(el('span', 'mb-threshold-save tabular', `省 ${preview.nextAtkThreshold.savedHp} 血`));
        tips.push(span);
      }

      if (preview.nextDefThreshold) {
        const span = el('span', 'mb-threshold-def');
        const isMagic = monster.traits.includes('magic');
        const defPhrase = isMagic
          ? ' 可抵消魔攻，'
          : preview.isArmorPierce
            ? ' 可破甲减伤，'
            : ' 可减伤，';
        span.appendChild(document.createTextNode('🛡 再 '));
        span.appendChild(el('strong', 'tabular', `+${preview.nextDefThreshold.needDef} 防`));
        span.appendChild(document.createTextNode(defPhrase));
        span.appendChild(el('span', 'mb-threshold-save tabular', `省 ${preview.nextDefThreshold.savedHp} 血`));
        tips.push(span);
      }

      if (monster.traits.includes('aura_drain') && effMonster.auraDamage) {
        tips.push(
          el('span', 'mb-class-tag tag-aura', `⚠ 相邻移动触发领域扣血 -${effMonster.auraDamage}`)
        );
      }

      if (tips.length === 0 && preview.damage === 0) {
        tips.push(el('span', 'mb-threshold-save', '✨ 当前属性已可无伤击杀'));
      } else if (tips.length === 0) {
        tips.push(el('span', '', '已达单回合速杀临界，可放心迎战'));
      }
    }

    for (const tip of tips) {
      thresholdBar.appendChild(tip);
    }
    row.appendChild(thresholdBar);

    return row;
  }

  // =========================================================================
  // 2. 50-Floor 5-Act Tabbed Intel Teleporter Modal (Key F)
  // =========================================================================
  public openTeleporter(): void {
    const state = this.cb.getState();
    this.activeTeleporterAct = Math.max(
      0,
      Math.min(TELEPORTER_ACTS.length - 1, Math.floor((state.floor - 1) / 10))
    );
    this.renderTeleporter();
  }

  private renderTeleporter(): void {
    const state = this.cb.getState();
    const visitedSet = new Set(state.visitedFloors);
    const activeAct = TELEPORTER_ACTS[this.activeTeleporterAct] ?? TELEPORTER_ACTS[0];

    this.openShell(
      'teleporter',
      '50 层楼层传送与余物情报',
      `已抵达最高 ${state.maxFloorReached}F / 共 ${TOTAL_FLOORS}F`,
      'wide'
    );

    if (!this.bodyEl || !this.footerEl) return;

    // 5-Act Tabs
    const tabsWrap = el('div', 'tp-tabs');
    for (const act of TELEPORTER_ACTS) {
      const btn = el('button', `tp-tab-btn${act.index === activeAct.index ? ' active' : ''}`);
      btn.id = `btn-tp-tab-${act.index + 1}`;
      btn.type = 'button';
      btn.appendChild(el('strong', '', act.shortName));
      btn.appendChild(el('span', '', act.rangeLabel));
      btn.addEventListener('click', () => {
        if (this.activeTeleporterAct !== act.index) {
          this.cb.onPlaySelect();
          this.activeTeleporterAct = act.index;
          this.renderTeleporter();
        }
      });
      tabsWrap.appendChild(btn);
    }
    this.bodyEl.appendChild(tabsWrap);

    // Act Banner
    const actBanner = el('div', 'tp-act-banner');
    actBanner.appendChild(el('span', '', activeAct.fullName));
    actBanner.appendChild(el('span', 'tabular', `当前位于 ${state.floor}F`));
    this.bodyEl.appendChild(actBanner);

    // 10-Floor Intel Grid for selected Act
    const grid = el('div', 'tp-intel-grid');
    for (let f = activeAct.from; f <= activeAct.to; f++) {
      const summary = this.cb.getFloorSummary(f);
      const isVisited = summary?.visited || visitedSet.has(f) || f <= state.maxFloorReached;
      const isCurrent = f === state.floor;
      const floorTitle = summary?.title ?? state.floors[f]?.title ?? `第 ${f} 层`;

      const card = el(
        'button',
        `tp-floor-card${isCurrent ? ' current' : ''}${!isVisited ? ' locked' : ''}`
      );
      card.id = `btn-tp-floor-${f}`;
      card.type = 'button';
      card.disabled = !isVisited;
      card.title = isVisited ? `传送至 ${f}F · ${floorTitle}` : `尚未抵达 ${f}F`;

      const head = el('div', 'tp-card-head');
      head.appendChild(el('span', 'tp-card-floor tabular', `${f}F`));
      head.appendChild(el('span', 'tp-card-title', isVisited ? floorTitle : '未探索区域'));

      const totalLeft = summary
        ? summary.monstersLeft +
          summary.gemsLeft +
          summary.keysLeft +
          summary.potionsLeft +
          summary.relicsLeft +
          summary.secretsLeft
        : 0;

      if (isCurrent) {
        head.appendChild(el('span', 'tp-card-tag is-current', '当前'));
      } else if (!isVisited) {
        head.appendChild(el('span', 'tp-card-tag', '🔒'));
      } else if (summary && totalLeft === 0) {
        head.appendChild(el('span', 'tp-card-tag is-clear', '✓ 清空'));
      }
      card.appendChild(head);

      // Per-floor leftover intel chips
      if (isVisited && summary) {
        const chips = el('div', 'tp-intel-chips tabular');
        if (summary.bossLeft) {
          chips.appendChild(el('span', 'tp-intel-chip chip-boss', '👑 Boss'));
        }
        if (summary.monstersLeft > 0) {
          chips.appendChild(el('span', 'tp-intel-chip chip-monster', `怪 ${summary.monstersLeft}`));
        }
        if (summary.relicsLeft > 0) {
          chips.appendChild(el('span', 'tp-intel-chip chip-relic', `秘 ${summary.relicsLeft}`));
        }
        if (summary.gemsLeft > 0) {
          chips.appendChild(el('span', 'tp-intel-chip chip-gem', `宝 ${summary.gemsLeft}`));
        }
        if (summary.keysLeft > 0) {
          chips.appendChild(el('span', 'tp-intel-chip chip-key', `钥 ${summary.keysLeft}`));
        }
        if (summary.potionsLeft > 0) {
          chips.appendChild(el('span', 'tp-intel-chip chip-potion', `药 ${summary.potionsLeft}`));
        }
        if (summary.secretsLeft > 0) {
          chips.appendChild(el('span', 'tp-intel-chip chip-secret', `暗 ${summary.secretsLeft}`));
        }
        if (chips.childElementCount === 0) {
          chips.appendChild(el('span', 'tp-intel-chip', '本层已搜刮完毕'));
        }
        card.appendChild(chips);
      }

      card.addEventListener('click', () => {
        this.cb.onPlaySelect();
        if (!isCurrent) {
          this.closeInternal();
          this.cb.onTeleport(f);
        } else {
          this.closeInternal();
        }
      });

      grid.appendChild(card);
    }

    this.bodyEl.appendChild(grid);

    const closeBtn = el('button', 'btn-stone', '取消 [Esc]');
    closeBtn.id = 'btn-tp-close';
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => this.requestClose());
    this.footerEl.appendChild(closeBtn);
  }

  // =========================================================================
  // 3. Gold Altar / EXP Elder Shop Modal (Effective Class & Difficulty Sync)
  // =========================================================================
  public openShop(shopId: string): void {
    const shop = this.cb.getShop(shopId);
    if (!shop) return;
    this.activeShopId = shopId;
    this.shopFeedback = '';
    this.renderShop(shop);
  }

  public refreshShopIfOpen(): void {
    if (this.activeModal !== 'shop' || !this.activeShopId) return;
    const shop = this.cb.getShop(this.activeShopId);
    if (shop) {
      this.renderShop(shop);
    }
  }

  private renderShop(shop: ShopDefinition): void {
    const state = this.cb.getState();
    const items = this.cb.getItems();
    const difficulty: DifficultyMode = state.difficulty ?? DEFAULT_DIFFICULTY;
    const cls = getEffectiveClassNumbers(state.player.heroClass, difficulty);
    const isGold = shop.currency === 'gold';
    const currentCurrency = isGold ? state.player.gold : state.player.exp;
    const currencyName = isGold ? '金币' : '经验';

    const shopSubtitle =
      shop.pricing === 'shared_linear'
        ? '金币祭坛 · 价格随祈祷递增'
        : isGold
          ? '物资补给 · 固定金币交易'
          : '经验传授 · 固定经验兑换';

    this.openShell('shop', shop.name, shopSubtitle, 'normal');

    if (!this.bodyEl || !this.footerEl) return;

    const headCard = el('div', 'shop-header-card');
    const portrait = el(
      'img',
      `pixel-icon shop-portrait${this.sprites.hasHd?.(shop.npcId) ? ' hd-sprite' : ''}`
    );
    portrait.src = this.sprites.npc(shop.npcId);
    portrait.alt = shop.name;
    headCard.appendChild(portrait);
    headCard.appendChild(el('div', 'shop-intro', shop.greeting));
    this.bodyEl.appendChild(headCard);

    if (isGold && cls.goldShopDiscount < 1) {
      const discText = formatDiscountLabel(cls.goldShopDiscount);
      const banner = el('div', 'shop-class-banner is-arcanist');
      banner.appendChild(el('span', '', `🔮 ${cls.name}专属特权：全金币交易享 ${discText}优惠`));
      banner.appendChild(el('span', 'shop-discount-pill', discText));
      this.bodyEl.appendChild(banner);
    } else if (cls.shopDefPenalty > 0 && shop.options.some((o) => (o.def ?? 0) > 0)) {
      const banner = el('div', 'shop-class-banner is-berserker');
      banner.appendChild(
        el('span', '', `🩸 ${cls.name}流派短板：本处加防选项实际效果 -${cls.shopDefPenalty}（已透明折算）`)
      );
      this.bodyEl.appendChild(banner);
    }

    const ledger = el('div', 'shop-ledger-strip');
    const curEl = el(
      'span',
      `shop-currency-main tabular ${isGold ? 'shop-currency-gold' : 'shop-currency-exp'}`,
      `当前${currencyName}：${currentCurrency.toLocaleString()}`
    );
    curEl.id = 'shop-current-currency';
    ledger.appendChild(curEl);

    const mini = el('div', 'shop-player-mini tabular');
    mini.textContent = `血 ${state.player.hp} · 攻 ${state.player.atk} · 防 ${state.player.def}`;
    ledger.appendChild(mini);

    const hasSellKeyOption = shop.options.some((opt) => Boolean(opt.sellKey));
    if (hasSellKeyOption) {
      const keysRow = el('div', 'shop-keys-live tabular');
      keysRow.id = 'shop-current-keys';
      keysRow.appendChild(document.createTextNode('当前钥匙：'));
      const keyColors: Array<keyof KeyInventory> = ['yellow', 'blue', 'red'];
      for (const color of keyColors) {
        const meta = KEY_SELL_META[color];
        const chip = el(
          'span',
          `shop-key-chip ${meta.chipClass}`,
          `${meta.name.slice(0, 1)} ${state.player.keys[color]}`
        );
        keysRow.appendChild(chip);
      }
      ledger.appendChild(keysRow);
    }
    this.bodyEl.appendChild(ledger);

    const list = el('div', 'shop-options');
    for (const opt of shop.options) {
      if (opt.requiredFlag && !state.storyFlags[opt.requiredFlag]) {
        continue;
      }

      const effective = this.cb.getEffectiveShopOption(shop.id, opt.id);
      const sellKey = effective?.sellKey ?? opt.sellKey;
      const goldReward = effective?.gold ?? opt.gold ?? 0;
      const cost = effective ? effective.cost : computeShopOptionCost(shop, opt, state);
      const isFree = effective?.isFree ?? (cost === 0 && !sellKey);
      const countKey = `${shop.id}:${opt.id}`;
      const bought = state.shopOptionCounts[countKey] ?? 0;
      const soldOut = opt.maxPurchases !== undefined && bought >= opt.maxPurchases;
      const buyCheck = this.cb.canBuyShopOption(shop.id, opt.id);
      const canAfford = !soldOut && buyCheck.canBuy;

      const rowClass = sellKey
        ? 'shop-option-row is-sell-key'
        : isFree
          ? 'shop-option-row is-free-respec'
          : 'shop-option-row';
      const row = el('div', rowClass);
      const info = el('div', 'shop-opt-info');
      const titleLine =
        opt.maxPurchases !== undefined
          ? `${opt.label} (${bought}/${opt.maxPurchases})`
          : opt.label;
      const titleEl = el('div', 'shop-opt-title', titleLine);

      if (sellKey && goldReward > 0 && !soldOut) {
        titleEl.appendChild(
          el('span', 'shop-reward-pill tabular', `+${goldReward.toLocaleString()} 金币`)
        );
      } else if (isFree && !soldOut) {
        titleEl.appendChild(el('span', 'shop-free-pill', '免费洗点'));
      } else if (effective?.discounted && !soldOut) {
        titleEl.appendChild(
          el('span', 'shop-discount-pill', formatDiscountLabel(cls.goldShopDiscount))
        );
      }
      info.appendChild(titleEl);
      info.appendChild(formatEffectiveOptionGain(opt, effective, items));
      row.appendChild(info);

      let btnClass = `${canAfford ? 'btn-brass' : 'btn-stone'} shop-opt-buy tabular`;
      if (!soldOut && sellKey) {
        btnClass = `btn-sell-key ${KEY_SELL_META[sellKey.color].btnClass} shop-opt-buy tabular`;
      } else if (!soldOut && isFree) {
        btnClass = `${canAfford ? 'btn-free-respec' : 'btn-stone'} shop-opt-buy tabular`;
      }

      const buyBtn = el('button', btnClass);
      if (soldOut) {
        buyBtn.textContent = '已售罄';
      } else if (sellKey) {
        const keyMeta = KEY_SELL_META[sellKey.color];
        buyBtn.textContent = `出售 ${sellKey.amount} ${keyMeta.name}`;
      } else if (isFree) {
        buyBtn.textContent = '免费洗点';
      } else if (effective?.discounted && effective.originalCost > effective.cost) {
        const del = el('del', 'shop-price-orig', String(effective.originalCost));
        buyBtn.appendChild(del);
        buyBtn.appendChild(document.createTextNode(`${cost} ${currencyName}`));
      } else {
        buyBtn.textContent = `${cost} ${currencyName}`;
      }

      buyBtn.id = `btn-shop-opt-${opt.id}`;
      buyBtn.type = 'button';
      buyBtn.disabled = !canAfford;
      if (!canAfford && buyCheck.reason) {
        buyBtn.title = buyCheck.reason;
      }

      buyBtn.addEventListener('click', () => {
        const res = this.cb.onShopBuy(shop.id, opt.id);
        this.shopFeedback =
          res.message ??
          (res.ok
            ? `已完成：${opt.label}`
            : sellKey
              ? `${KEY_SELL_META[sellKey.color].name}不足`
              : isFree
                ? '属性已达转化下限'
                : `${currencyName}不足`);
        this.renderShop(shop);
        const nextBtn = document.getElementById(`btn-shop-opt-${opt.id}`) as HTMLButtonElement | null;
        if (nextBtn && !nextBtn.disabled) {
          nextBtn.focus();
        }
      });

      row.appendChild(buyBtn);
      list.appendChild(row);
    }
    this.bodyEl.appendChild(list);

    const feedback = el('div', 'shop-feedback', this.shopFeedback);
    feedback.id = 'shop-feedback';
    this.bodyEl.appendChild(feedback);

    const closeBtn = el('button', 'btn-stone', '完成离开 [Esc]');
    closeBtn.id = 'btn-shop-close';
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => this.requestClose());
    this.footerEl.appendChild(closeBtn);
  }

  // =========================================================================
  // 4. Story Dialogue & Choices Modal (with Ornate CC 16-bit Pixel Portrait!)
  // =========================================================================
  public openDialogue(dialogueId: string): void {
    const node = this.cb.getDialogue(dialogueId);
    if (!node) return;
    this.activeDialogueId = dialogueId;
    this.dialogueLineIndex = 0;
    this.renderDialogue(node);
  }

  private advanceDialogue(): void {
    if (!this.activeDialogueId) return;
    const node = this.cb.getDialogue(this.activeDialogueId);
    if (!node) {
      this.closeInternal();
      return;
    }

    if (this.dialogueLineIndex < node.lines.length - 1) {
      this.cb.onPlaySelect();
      this.dialogueLineIndex += 1;
      this.renderDialogue(node);
      return;
    }

    if (node.choices && node.choices.length > 0) {
      return;
    }

    this.cb.onPlaySelect();
    this.cb.onDialogueComplete();
  }

  private renderDialogue(node: DialogueNode): void {
    const lines =
      node.lines.length > 0
        ? node.lines
        : [{ speaker: node.title ?? '神秘声音', text: '...' }];
    const idx = Math.min(this.dialogueLineIndex, lines.length - 1);
    const line = lines[idx];
    const isLastLine = idx >= lines.length - 1;
    const hasChoices = Boolean(isLastLine && node.choices && node.choices.length > 0);
    const npcSpriteId: NpcId = line.speakerNpcId ?? node.npcId ?? 'npc_fairy';
    const isCC = npcSpriteId === 'npc_princess';

    this.openShell(
      'dialogue',
      node.title ?? line.speaker,
      lines.length > 1 ? `${idx + 1} / ${lines.length}` : '',
      'narrow',
      !hasChoices
    );

    if (!this.bodyEl || !this.footerEl) return;

    const container = el('div', 'dlg-container');
    const top = el('div', 'dlg-top');

    const portraitBox = el('div', `dlg-portrait-box${isCC ? ' is-cc-portrait' : ''}`);
    const img = el(
      'img',
      isCC ? '' : `pixel-icon${this.sprites.hasHd?.(npcSpriteId) ? ' hd-sprite' : ''}`
    );
    img.src = isCC ? CC_PORTRAIT_DATA_URL : this.sprites.npc(npcSpriteId);
    img.alt = line.speaker;
    portraitBox.appendChild(img);
    top.appendChild(portraitBox);

    const speech = el('div', 'dlg-speech');
    speech.appendChild(el('div', 'dlg-speaker', line.speaker));
    speech.appendChild(el('p', 'dlg-text', line.text));
    top.appendChild(speech);

    container.appendChild(top);

    if (hasChoices && node.choices) {
      const choicesWrap = el('div', 'dlg-choices');
      for (const choice of node.choices) {
        const btn = el('button', 'dlg-choice-btn');
        btn.id = `btn-dialogue-choice-${choice.id}`;
        btn.type = 'button';

        btn.appendChild(el('span', 'dlg-choice-label', choice.label));
        if (choice.triggerEnding === 'seal') {
          btn.appendChild(el('span', 'dlg-choice-tag', '守护结局'));
        } else if (choice.triggerEnding === 'dawn') {
          btn.appendChild(el('span', 'dlg-choice-tag', '破晓结局'));
        }

        btn.addEventListener('click', () => {
          this.cb.onPlaySelect();
          this.cb.onDialogueChoice(choice.id);
        });
        choicesWrap.appendChild(btn);
      }
      container.appendChild(choicesWrap);
    }

    this.bodyEl.appendChild(container);

    if (!hasChoices) {
      const label = !isLastLine
        ? '继续 [Enter]'
        : node.openShopId
          ? '进入交易 [Enter]'
          : node.nextDialogueId
            ? '继续 [Enter]'
            : '确定 [Enter]';
      const nextBtn = el('button', 'btn-brass', label);
      nextBtn.id = 'btn-dialogue-next';
      nextBtn.type = 'button';
      nextBtn.addEventListener('click', () => this.advanceDialogue());
      this.footerEl.appendChild(nextBtn);
    }
  }

  // =========================================================================
  // 5. Save / Load Manager Modal (Shows Difficulty + Hero Class + Floor)
  // =========================================================================
  public openSaveModal(): void {
    this.saveFeedback = '';
    this.confirmRestartPending = false;
    this.renderSaveModal();
  }

  private renderSaveModal(): void {
    const slots = this.cb.getSaveSlots();
    const state = this.cb.getState();
    const currentClass = state.player.heroClass ?? this.selectedClass;
    const currentDifficulty = state.difficulty ?? this.selectedDifficulty;

    this.openShell(
      'save',
      '存档与读档',
      '进层自动备份 + 3 个手动存档槽（v4 · 50F）',
      'normal'
    );

    if (!this.bodyEl || !this.footerEl) return;

    const list = el('div', 'save-slots-list');
    const ordered: Array<{ id: SaveSlotId; label: string; isAuto: boolean }> = [
      { id: 'auto_floor', label: '自动进层存档', isAuto: true },
      { id: 'slot_1', label: '手动存档槽 1', isAuto: false },
      { id: 'slot_2', label: '手动存档槽 2', isAuto: false },
      { id: 'slot_3', label: '手动存档槽 3', isAuto: false },
    ];

    for (const def of ordered) {
      const meta = slots[def.id];
      const card = el('div', `save-slot-card${def.isAuto ? ' is-auto' : ''}`);

      const info = el('div', 'save-slot-meta');
      const nameRow = el('div', 'save-slot-name');
      nameRow.appendChild(document.createTextNode(def.label));
      if (def.isAuto) {
        nameRow.appendChild(el('span', 'save-slot-badge', 'AUTO'));
      }
      if (meta) {
        nameRow.appendChild(buildDifficultyPill(meta.difficulty));
        nameRow.appendChild(buildClassPill(meta.heroClass));
      }
      info.appendChild(nameRow);

      if (meta) {
        info.appendChild(
          el(
            'div',
            'save-slot-stats tabular',
            `${meta.floor}F ${meta.floorTitle} · HP ${meta.hp} · 攻 ${meta.atk} · 防 ${meta.def} · 金 ${meta.gold}`
          )
        );
        info.appendChild(
          el(
            'div',
            'save-slot-time tabular',
            `${formatTimestamp(meta.savedAt)} · ${meta.steps} 步`
          )
        );
      } else {
        info.appendChild(el('div', 'save-slot-empty', '— 空槽位 —'));
      }

      card.appendChild(info);

      const actions = el('div', 'save-slot-actions');
      if (!def.isAuto) {
        const saveBtn = el('button', 'btn-brass', meta ? '覆盖保存' : '保存');
        saveBtn.id = `btn-save-${def.id}`;
        saveBtn.type = 'button';
        saveBtn.addEventListener('click', () => {
          this.cb.onPlaySelect();
          const saved = this.cb.onSaveSlot(def.id);
          this.saveFeedback = saved
            ? `已保存至「${def.label}」(${saved.floor}F)`
            : '保存失败，请检查浏览器存储权限';
          this.renderSaveModal();
        });
        actions.appendChild(saveBtn);
      }

      const loadBtn = el('button', 'btn-stone', '读取');
      loadBtn.id = `btn-load-${def.id}`;
      loadBtn.type = 'button';
      loadBtn.disabled = !meta;
      loadBtn.addEventListener('click', () => {
        this.cb.onPlaySelect();
        const ok = this.cb.onLoadSlot(def.id);
        if (ok) {
          this.closeInternal();
        } else {
          this.saveFeedback = '读取存档失败';
          this.renderSaveModal();
        }
      });
      actions.appendChild(loadBtn);

      card.appendChild(actions);
      list.appendChild(card);
    }

    this.bodyEl.appendChild(list);

    const fb = el('div', 'save-feedback', this.saveFeedback);
    fb.id = 'save-feedback';
    this.bodyEl.appendChild(fb);

    const titleBtn = el('button', 'btn-stone', '切换职业/难度');
    titleBtn.id = 'btn-save-title';
    titleBtn.type = 'button';
    titleBtn.addEventListener('click', () => {
      this.cb.onPlaySelect();
      this.selectedClass = currentClass;
      this.selectedDifficulty = currentDifficulty;
      this.showTitle();
    });
    this.footerEl.appendChild(titleBtn);

    const restartBtn = el(
      'button',
      'btn-stone',
      this.confirmRestartPending ? '确认重新开始？' : '重新开始'
    );
    restartBtn.id = 'btn-save-restart';
    restartBtn.type = 'button';
    restartBtn.addEventListener('click', () => {
      this.cb.onPlaySelect();
      if (!this.confirmRestartPending) {
        this.confirmRestartPending = true;
        this.saveFeedback = `再次点击「确认重新开始」将以【${getHeroClassDef(currentClass).name} · ${getDifficultyDef(currentDifficulty).name}】从 1F 重新开局`;
        this.renderSaveModal();
        return;
      }
      this.closeInternal();
      this.cb.onStartNewGame(currentClass, currentDifficulty);
    });
    this.footerEl.appendChild(restartBtn);

    const closeBtn = el('button', 'btn-stone', '关闭 [Esc]');
    closeBtn.id = 'btn-save-close';
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => this.requestClose());
    this.footerEl.appendChild(closeBtn);
  }

  // =========================================================================
  // 6. 50F Dual-Ending Victory Screen — Prominent CC Pixel-Art Portrait!
  // =========================================================================
  public openEnding(result: EndingResult): void {
    this.activeEndingResult = result;
    const state = this.cb.getState();
    const crest =
      result.endingId === 'seal'
        ? 'ENDING I · GUARDIAN OF THE SEAL'
        : 'ENDING II · BREAKER OF FATE';

    const heroClass: HeroClassId =
      result.heroClass ?? state.player.heroClass ?? DEFAULT_HERO_CLASS;
    const difficulty: DifficultyMode =
      result.difficulty ?? state.difficulty ?? DEFAULT_DIFFICULTY;
    const cls = getHeroClassDef(heroClass);
    const diffDef = getDifficultyDef(difficulty);
    const heroRank = computeHeroRank(state.player);
    const rankDef = getHeroRankDef(heroRank);
    const heroLevel = computeHeroLevel(state.player);

    this.openShell(
      'ending',
      '微光魔塔 50F · 通关结算',
      `${diffDef.name} · ${cls.name} · Lv.${heroLevel} ${rankDef.title}`,
      'normal',
      true
    );

    if (!this.bodyEl || !this.footerEl) return;

    const plaque = el('div', 'ending-plaque');
    plaque.appendChild(el('div', 'ending-crest', crest));
    plaque.appendChild(el('h3', 'ending-headline', result.title));

    const gradeBadge = el('div', `ending-grade-badge grade-${result.grade}`);
    gradeBadge.appendChild(el('span', 'ending-grade-letter', result.grade));
    gradeBadge.appendChild(el('span', 'ending-grade-label', 'RANK'));
    plaque.appendChild(gradeBadge);

    // Prominent CC 16-bit Pixel Portrait Celebration Card + Hero Identity
    const ccCard = el('div', 'ending-cc-celebration');
    const ccFrame = el('div', 'ending-cc-portrait-frame');
    const ccImg = el('img', 'ending-cc-portrait');
    ccImg.src = CC_PORTRAIT_DATA_URL;
    ccImg.alt = 'CC · 微光守护者';
    ccFrame.appendChild(ccImg);
    ccCard.appendChild(ccFrame);

    const ccRight = el('div', 'ending-cc-right');
    ccRight.appendChild(
      el(
        'div',
        'ending-cc-caption',
        result.endingId === 'dawn'
          ? '✦ 与 CC 携手走出星渊，迎接微光破晓 ✦'
          : '✦ 与 CC 共守星渊微光，封印永夜重临 ✦'
      )
    );

    const heroMini = el('div', 'ending-hero-mini');
    const avatar = el(
      'img',
      `pixel-icon ending-hero-avatar${this.sprites.hasHd?.('hero_down', heroRank, heroClass) ? ' hd-sprite' : ''}`
    );
    avatar.src = this.sprites.hero('down', heroRank, heroClass);
    avatar.alt = `${cls.name} ${rankDef.title}`;
    avatar.style.borderColor = cls.accentColor;
    heroMini.appendChild(avatar);

    const heroInfo = el('div', 'ending-hero-info');
    const badgesRow = el('div', 'ending-hero-badges');
    badgesRow.appendChild(buildDifficultyPill(difficulty));
    badgesRow.appendChild(buildClassPill(heroClass));
    badgesRow.appendChild(el('span', 'hero-level-pill tabular', `Lv.${heroLevel}`));
    heroInfo.appendChild(badgesRow);
    const rankLabel = el('div', 'ending-hero-rank', rankDef.title);
    rankLabel.style.color = rankDef.accentColor;
    heroInfo.appendChild(rankLabel);
    heroMini.appendChild(heroInfo);
    ccRight.appendChild(heroMini);

    ccCard.appendChild(ccRight);
    plaque.appendChild(ccCard);

    plaque.appendChild(el('p', 'ending-epilogue', result.epilogue));

    const metrics = el('div', 'ending-metrics');
    const metricItems: Array<[string, string]> = [
      ['难度与职业', `${diffDef.name} · ${cls.name}`],
      ['总行进步数', `${result.steps.toLocaleString()} 步`],
      ['剩余生命值', `${result.remainingHp.toLocaleString()} HP`],
      ['暗墙探索率', `${result.secretsFound} / ${result.totalSecrets}`],
      ['最终攻防', `${state.player.atk} 攻 / ${state.player.def} 防`],
      [
        '秘宝使用',
        `炸弹 ${result.bombsUsed ?? state.bombsUsed ?? 0} · 飞羽 ${result.warpsUsed ?? state.warpsUsed ?? 0}`,
      ],
    ];

    for (const [label, val] of metricItems) {
      const box = el('div', 'ending-metric');
      box.appendChild(el('span', 'ending-metric-label', label));
      box.appendChild(el('span', 'ending-metric-val tabular', val));
      metrics.appendChild(box);
    }
    plaque.appendChild(metrics);

    this.bodyEl.appendChild(plaque);

    const loadBtn = el('button', 'btn-stone', '读档体验另一结局');
    loadBtn.id = 'btn-ending-load';
    loadBtn.type = 'button';
    loadBtn.addEventListener('click', () => {
      this.cb.onPlaySelect();
      this.openSaveModal();
    });
    this.footerEl.appendChild(loadBtn);

    const titleBtn = el('button', 'btn-stone', '换职业/难度再战');
    titleBtn.id = 'btn-ending-title';
    titleBtn.type = 'button';
    titleBtn.addEventListener('click', () => {
      this.cb.onPlaySelect();
      this.selectedClass = heroClass;
      this.selectedDifficulty = difficulty;
      this.showTitle();
    });
    this.footerEl.appendChild(titleBtn);

    const restartBtn = el('button', 'btn-brass', '再次闯塔');
    restartBtn.id = 'btn-ending-restart';
    restartBtn.type = 'button';
    restartBtn.addEventListener('click', () => {
      this.cb.onPlaySelect();
      this.closeInternal();
      this.cb.onStartNewGame(heroClass, difficulty);
    });
    this.footerEl.appendChild(restartBtn);
  }

  // =========================================================================
  // 7. Dramatic 5-Boss Entrance & Turn-by-Turn Clash Cinema (~1.5–2.2s)
  // =========================================================================
  public openBossCinema(req: BossCinemaRequest): void {
    this.stopBossCinemaLoop();

    if (!this.bossCinemaEl || !this.bcCanvas) {
      req.onComplete();
      return;
    }

    const ctx = this.bcCanvas.getContext('2d');
    if (!ctx) {
      req.onComplete();
      return;
    }

    const { floor, monster, heroClass, heroRank, heroLevel, difficulty, transcript } = req;
    const cls = getEffectiveClassNumbers(heroClass, difficulty);
    const palette = BOSS_ARENA_PALETTES[monster.id] ?? DEFAULT_BOSS_PALETTE;

    this.bossCinemaActive = true;
    this.bossCinemaCompleteCb = req.onComplete;

    if (this.bcKicker) {
      this.bcKicker.textContent = `⚔ ${floor}F BOSS 决战 · ${monster.name}`;
    }
    if (this.bcRound) {
      this.bcRound.textContent = '首领登场！';
    }
    if (this.bcHeroName) {
      this.bcHeroName.textContent = `${cls.name} Lv.${heroLevel}`;
    }
    if (this.bcBossName) {
      this.bcBossName.textContent = monster.name;
    }
    if (this.bcCry) {
      this.bcCry.textContent =
        BOSS_BATTLE_CRIES[monster.id] ?? `「敢于直面${monster.name}的勇者，拿出你的全部锋芒吧！」`;
    }
    if (this.bcMeta) {
      this.bcMeta.innerHTML = '';
      for (const trait of monster.traits) {
        this.bcMeta.appendChild(el('span', `trait-badge trait-${trait}`, TRAIT_LABELS[trait]));
      }
      if (transcript.hasCrossBonus) {
        this.bcMeta.appendChild(el('span', 'mb-cross-tag', '✝ 圣银十字架 2×'));
      }
      if (transcript.hasFirstHitBurst) {
        this.bcMeta.appendChild(
          el('span', 'mb-class-tag tag-iaido', `居合首击 ${cls.firstHitMult}×`)
        );
      }
      if (transcript.thornsDamage > 0) {
        this.bcMeta.appendChild(
          el('span', 'mb-class-tag tag-thorns tabular', `反伤 -${transcript.thornsDamage}`)
        );
      }
      if (transcript.magicMitigated > 0) {
        this.bcMeta.appendChild(
          el('span', 'mb-class-tag tag-magic-res tabular', `魔抗减免 -${transcript.magicMitigated}`)
        );
      }
      if (transcript.postKillHeal > 0) {
        this.bcMeta.appendChild(
          el('span', 'mb-class-tag tag-leech tabular', `战后回血 +${transcript.postKillHeal}`)
        );
      }
    }

    const heroHpBase = Math.max(1, transcript.initialHeroHp);
    const bossHpBase = Math.max(1, transcript.initialBossHp);
    const updateBars = (heroHp: number, bossHp: number): void => {
      const hClamped = Math.max(0, Math.round(heroHp));
      const bClamped = Math.max(0, Math.round(bossHp));
      const hPct = Math.max(0, Math.min(100, (hClamped / heroHpBase) * 100));
      const bPct = Math.max(0, Math.min(100, (bClamped / bossHpBase) * 100));

      if (this.bcHeroHpText) {
        this.bcHeroHpText.textContent = `${hClamped.toLocaleString()} / ${transcript.initialHeroHp.toLocaleString()}`;
      }
      if (this.bcHeroHpFill) {
        this.bcHeroHpFill.style.width = `${hPct.toFixed(1)}%`;
        this.bcHeroHpFill.classList.toggle('low-hp', hPct < 30);
      }
      if (this.bcBossHpText) {
        this.bcBossHpText.textContent = `${bClamped.toLocaleString()} / ${transcript.initialBossHp.toLocaleString()}`;
      }
      if (this.bcBossHpFill) {
        this.bcBossHpFill.style.width = `${bPct.toFixed(1)}%`;
      }
    };

    updateBars(transcript.initialHeroHp, transcript.initialBossHp);
    this.bossCinemaEl.classList.remove('hidden');

    const PHASE1_MS = 550;
    const PHASE3_MS = 380;
    const steps = transcript.steps;
    const stepCount = Math.max(1, steps.length);
    const targetClashMs = stepCount <= 4 ? 880 : stepCount <= 10 ? 1040 : 1200;
    const stepMs = Math.max(26, Math.min(220, Math.round(targetClashMs / stepCount)));
    const phase2Ms = stepCount * stepMs;
    const totalMs = PHASE1_MS + phase2Ms + PHASE3_MS;

    const W = this.bcCanvas.width;
    const H = this.bcCanvas.height;
    const baseHeroX = W * 0.25;
    const baseBossX = W * 0.75;
    const actorY = H * 0.56;
    const heroDrawSize = 172;
    const bossDrawSize = 204;

    const startTime = performance.now();
    let executedStepIdx = 0;
    let finisherTriggered = false;
    let lastHitSfxAt = -999;

    const popups: CinemaPopup[] = [];
    const particles: CinemaParticle[] = [];
    const slashes: CinemaSlashFx[] = [];
    const drainBeams: CinemaDrainBeam[] = [];

    let heroLungeStart = -999;
    let bossLungeStart = -999;
    let heroFlashStart = -999;
    let bossFlashStart = -999;
    let shakeStart = -999;
    let shakeIntensity = 0;
    let screenFlashStart = -999;
    let screenFlashAlpha = 0;
    let finisherStart = -999;

    const spawnSparks = (
      x: number,
      y: number,
      count: number,
      colors: readonly string[],
      speedScale = 1,
      nowMs: number
    ): void => {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const spd = (90 + Math.random() * 190) * speedScale;
        particles.push({
          x: x + (Math.random() - 0.5) * 24,
          y: y + (Math.random() - 0.5) * 24,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          size: 4 + Math.floor(Math.random() * 5),
          color: colors[i % colors.length],
          startTime: nowMs,
          durationMs: 280 + Math.random() * 260,
          gravity: 420,
        });
      }
    };

    const triggerStep = (step: BossBattleStep, nowMs: number): void => {
      updateBars(step.heroHpAfter, step.bossHpAfter);

      if (this.bcRound) {
        this.bcRound.textContent =
          step.kind === 'vampire_drain'
            ? '血月吸血！'
            : `第 ${step.round} / ${transcript.rounds} 回合`;
      }

      if (step.kind === 'vampire_drain') {
        drainBeams.push({ startTime: nowMs, durationMs: Math.max(200, stepMs + 90) });
        heroFlashStart = nowMs;
        shakeStart = nowMs;
        shakeIntensity = 6;
        popups.push({
          x: baseHeroX,
          y: actorY - 64,
          text: `-${step.damage} 血月吸血`,
          color: '#f87171',
          startTime: nowMs,
          durationMs: 560,
          fontSize: 20,
        });
        spawnSparks(baseHeroX, actorY, 12, ['#ef4444', '#fca5a5', '#991b1b'], 0.85, nowMs);
        if (nowMs - lastHitSfxAt >= 65) {
          this.cb.onPlayHit(0);
          lastHitSfxAt = nowMs;
        }
        return;
      }

      if (step.kind === 'hero_strike') {
        heroLungeStart = nowMs;
        bossFlashStart = nowMs;
        shakeStart = nowMs;
        shakeIntensity = step.isFirstHitBurst || step.isCrossBonus || step.isFinisher ? 8 : 4.5;

        const angle = step.round % 2 === 1 ? -Math.PI / 4 : Math.PI / 5;
        slashes.push({
          target: 'boss',
          startTime: nowMs,
          durationMs: Math.max(180, Math.min(280, stepMs + 110)),
          angle,
          isCross: step.isCrossBonus,
          isBurst: step.isFirstHitBurst,
        });

        popups.push({
          x: baseBossX + (Math.random() - 0.5) * 26,
          y: actorY - 58,
          text: `-${step.damage}`,
          color: step.isFirstHitBurst ? '#ff8585' : step.isCrossBonus ? '#fde047' : '#fff7ed',
          startTime: nowMs,
          durationMs: 460,
          fontSize: step.isFirstHitBurst || step.isCrossBonus ? 26 : 21,
        });

        if (step.isFirstHitBurst) {
          popups.push({
            x: baseBossX,
            y: actorY - 94,
            text: `居合 ${cls.firstHitMult}×!`,
            color: '#fca5a5',
            startTime: nowMs,
            durationMs: 620,
            fontSize: 18,
          });
        } else if (step.isCrossBonus) {
          popups.push({
            x: baseBossX,
            y: actorY - 92,
            text: '✝ 圣光 2×',
            color: '#fde047',
            startTime: nowMs,
            durationMs: 520,
            fontSize: 17,
          });
        }

        if (step.thornsRecoil && step.thornsRecoil > 0) {
          heroFlashStart = nowMs;
          popups.push({
            x: baseHeroX,
            y: actorY - 62,
            text: `反伤 -${step.thornsRecoil}`,
            color: '#fdba74',
            startTime: nowMs,
            durationMs: 440,
            fontSize: 16,
          });
        }

        spawnSparks(
          baseBossX,
          actorY,
          step.isFirstHitBurst ? 14 : 9,
          [cls.accentColor, '#ffffff', '#fde047'],
          0.95,
          nowMs
        );

        if (nowMs - lastHitSfxAt >= 65) {
          this.cb.onPlayHit(heroRank);
          lastHitSfxAt = nowMs;
        }
        return;
      }

      // Boss counter-strike (normal, double_hit, triple_hit, magic, armor_pierce)
      bossLungeStart = nowMs;
      heroFlashStart = nowMs;
      shakeStart = nowMs;
      shakeIntensity = step.isTripleHit ? 8 : step.isDoubleHit ? 6.5 : 4.5;

      slashes.push({
        target: 'hero',
        startTime: nowMs,
        durationMs: Math.max(170, Math.min(260, stepMs + 90)),
        angle: Math.PI * 0.75,
        isMagic: step.isMagic,
        isDouble: step.isDoubleHit,
        isTriple: step.isTripleHit,
      });

      popups.push({
        x: baseHeroX + (Math.random() - 0.5) * 20,
        y: actorY - 58,
        text: step.damage === 0 ? '0 格挡' : `-${step.damage}`,
        color: step.damage === 0 ? '#4ade80' : '#f87171',
        startTime: nowMs,
        durationMs: 440,
        fontSize: 20,
      });

      if (step.magicMitigated && step.magicMitigated > 0) {
        popups.push({
          x: baseHeroX,
          y: actorY - 88,
          text: `魔抗减免 -${step.magicMitigated}`,
          color: '#38bdf8',
          startTime: nowMs,
          durationMs: 520,
          fontSize: 15,
        });
      } else if (step.isTripleHit) {
        popups.push({
          x: baseHeroX,
          y: actorY - 88,
          text: '三连击!',
          color: '#fda4af',
          startTime: nowMs,
          durationMs: 460,
          fontSize: 16,
        });
      } else if (step.isArmorPierce) {
        popups.push({
          x: baseHeroX,
          y: actorY - 88,
          text: step.isDoubleHit ? '破甲二连!' : '破甲!',
          color: '#fde047',
          startTime: nowMs,
          durationMs: 460,
          fontSize: 15,
        });
      } else if (step.isDoubleHit) {
        popups.push({
          x: baseHeroX,
          y: actorY - 88,
          text: '二连击!',
          color: '#fb923c',
          startTime: nowMs,
          durationMs: 450,
          fontSize: 15,
        });
      } else if (step.isFirstStrike) {
        popups.push({
          x: baseHeroX,
          y: actorY - 88,
          text: '先攻!',
          color: '#fbbf24',
          startTime: nowMs,
          durationMs: 450,
          fontSize: 15,
        });
      }

      spawnSparks(baseHeroX, actorY, 8, [palette.bolt, '#ffffff', '#f87171'], 0.8, nowMs);
      if (nowMs - lastHitSfxAt >= 65) {
        this.cb.onPlayHit(0);
        lastHitSfxAt = nowMs;
      }
    };

    const renderFrame = (nowMs: number): void => {
      if (!this.bossCinemaActive) return;

      const elapsed = nowMs - startTime;

      if (elapsed >= PHASE1_MS) {
        const clashElapsed = elapsed - PHASE1_MS;
        const targetIdx = Math.min(steps.length, Math.floor(clashElapsed / stepMs) + 1);
        while (executedStepIdx < targetIdx) {
          triggerStep(steps[executedStepIdx], nowMs);
          executedStepIdx += 1;
        }
      }

      if (!finisherTriggered && elapsed >= PHASE1_MS + phase2Ms) {
        finisherTriggered = true;
        finisherStart = nowMs;
        screenFlashStart = nowMs;
        screenFlashAlpha = 0.72;
        shakeStart = nowMs;
        shakeIntensity = 11;
        this.cb.onPlayBossFinisher();

        if (this.bcRound) {
          this.bcRound.textContent = 'BOSS 讨伐！';
        }
        updateBars(transcript.finalHeroHp, 0);

        spawnSparks(baseBossX, actorY, 44, palette.shatter, 1.35, nowMs);
        if (transcript.postKillHeal > 0) {
          const healText =
            transcript.killLeechHeal > 0 && transcript.rankHeal === 0
              ? `+${transcript.postKillHeal} 斩杀吸血`
              : `+${transcript.postKillHeal} 回血`;
          popups.push({
            x: baseHeroX,
            y: actorY - 76,
            text: healText,
            color: '#4ade80',
            startTime: nowMs,
            durationMs: 650,
            fontSize: 21,
          });
        }
      }

      let sx = 0;
      let sy = 0;
      const shakeAge = nowMs - shakeStart;
      if (shakeAge >= 0 && shakeAge < 220) {
        const decay = 1 - shakeAge / 220;
        sx = (Math.random() - 0.5) * 2 * shakeIntensity * decay;
        sy = (Math.random() - 0.5) * 2 * shakeIntensity * decay;
      }

      ctx.save();
      ctx.clearRect(0, 0, W, H);
      ctx.translate(sx, sy);

      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#140f0d');
      bgGrad.addColorStop(0.62, '#1d1512');
      bgGrad.addColorStop(1, '#0d0a09');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(-16, -16, W + 32, H + 32);

      const floorY = actorY + 56;
      ctx.strokeStyle = 'rgba(200, 155, 60, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(24, floorY);
      ctx.lineTo(W - 24, floorY);
      ctx.stroke();

      const heroSpot = ctx.createRadialGradient(baseHeroX, actorY, 12, baseHeroX, actorY, 130);
      heroSpot.addColorStop(0, cls.glowColor);
      heroSpot.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = heroSpot;
      ctx.fillRect(0, 0, W, H);

      const bossAliveAlpha = finisherTriggered
        ? Math.max(0, 1 - (nowMs - finisherStart) / 220)
        : 1;
      if (bossAliveAlpha > 0) {
        const bossPulse = 0.88 + 0.12 * Math.sin(nowMs * 0.012);
        const bossSpot = ctx.createRadialGradient(
          baseBossX,
          actorY,
          14,
          baseBossX,
          actorY,
          148 * bossPulse
        );
        bossSpot.addColorStop(0, palette.auraInner);
        bossSpot.addColorStop(0.6, palette.auraOuter);
        bossSpot.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.globalAlpha = bossAliveAlpha;
        ctx.fillStyle = bossSpot;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }

      const introP = Math.min(1, elapsed / 380);
      const easeIntro = 1 - Math.pow(1 - introP, 3);
      let heroX = baseHeroX - (1 - easeIntro) * 140;
      let bossX = baseBossX + (1 - easeIntro) * 140;

      const hLungeAge = nowMs - heroLungeStart;
      if (hLungeAge >= 0 && hLungeAge < 170) {
        const lp = hLungeAge / 170;
        heroX += Math.sin(lp * Math.PI) * 98;
      }
      const bLungeAge = nowMs - bossLungeStart;
      if (bLungeAge >= 0 && bLungeAge < 170) {
        const lp = bLungeAge / 170;
        bossX -= Math.sin(lp * Math.PI) * 92;
      }

      const hFlashAge = nowMs - heroFlashStart;
      if (hFlashAge >= 0 && hFlashAge < 130) {
        heroX -= (1 - hFlashAge / 130) * 16;
      }
      const bFlashAge = nowMs - bossFlashStart;
      if (bFlashAge >= 0 && bFlashAge < 130) {
        bossX += (1 - bFlashAge / 130) * 18;
      }

      const duelFootY = floorY + 14;
      const duelFloorTheme: ActTheme =
        floor <= 10
          ? 'act1'
          : floor <= 20
            ? 'act2'
            : floor <= 30
              ? 'act3'
              : floor <= 40
                ? 'act4'
                : 'act5';

      // Hero Rank Aura + full-res HD-2D Hero facing right toward the Boss
      this.cb.renderCinemaHeroAura(ctx, heroRank, nowMs, heroX, duelFootY - 46, 136, heroClass);
      this.cb.drawCinemaHdEntity(ctx, 'hero_right', heroX, duelFootY, heroDrawSize, {
        theme: duelFloorTheme,
        gearTier: heroRank,
        heroClass,
        flipX: false,
        timeMs: nowMs,
        phase: 0,
        shadow: true,
        anchor: 'bottom',
      });
      if (hFlashAge >= 0 && hFlashAge < 130) {
        const hitAlpha = (1 - hFlashAge / 130) * 0.62;
        const hitGrad = ctx.createRadialGradient(
          heroX,
          duelFootY - heroDrawSize * 0.48,
          8,
          heroX,
          duelFootY - heroDrawSize * 0.48,
          heroDrawSize * 0.52
        );
        hitGrad.addColorStop(0, `rgba(248, 113, 113, ${hitAlpha.toFixed(3)})`);
        hitGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.save();
        ctx.fillStyle = hitGrad;
        ctx.beginPath();
        ctx.arc(heroX, duelFootY - heroDrawSize * 0.48, heroDrawSize * 0.52, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (bossAliveAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = bossAliveAlpha;

        const ringPulse = 0.5 + 0.5 * Math.sin(nowMs * 0.01);
        ctx.save();
        ctx.translate(bossX, duelFootY);
        ctx.scale(1, 0.34);
        ctx.rotate(-nowMs * 0.0022);
        ctx.strokeStyle = palette.bolt;
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 7]);
        ctx.beginPath();
        ctx.arc(0, 0, 68 + ringPulse * 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Full-res HD-2D Boss mirrored left to face the Hero
        this.cb.drawCinemaHdEntity(ctx, monster.id, bossX, duelFootY, bossDrawSize, {
          theme: duelFloorTheme,
          flipX: true,
          timeMs: nowMs,
          phase: 1.7,
          shadow: true,
          anchor: 'bottom',
        });

        if (bFlashAge >= 0 && bFlashAge < 120) {
          const hitAlpha = (1 - bFlashAge / 120) * 0.72;
          const hitGrad = ctx.createRadialGradient(
            bossX,
            duelFootY - bossDrawSize * 0.48,
            10,
            bossX,
            duelFootY - bossDrawSize * 0.48,
            bossDrawSize * 0.54
          );
          hitGrad.addColorStop(0, `rgba(255, 251, 235, ${hitAlpha.toFixed(3)})`);
          hitGrad.addColorStop(0.55, `rgba(253, 224, 71, ${(hitAlpha * 0.45).toFixed(3)})`);
          hitGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = hitGrad;
          ctx.beginPath();
          ctx.arc(bossX, duelFootY - bossDrawSize * 0.48, bossDrawSize * 0.54, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (elapsed >= 160 && elapsed < PHASE1_MS) {
        const vp = (elapsed - 160) / (PHASE1_MS - 160);
        const alpha = Math.sin(vp * Math.PI);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(W * 0.5 + 36, H * 0.16);
        ctx.lineTo(W * 0.5 - 36, H * 0.84);
        ctx.stroke();

        ctx.font = '900 44px "Noto Serif SC", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fef08a';
        ctx.shadowColor = '#dc2626';
        ctx.shadowBlur = 18;
        ctx.fillText('VS', W * 0.5, H * 0.44);
        ctx.restore();
      }

      for (let i = drainBeams.length - 1; i >= 0; i--) {
        const beam = drainBeams[i];
        const bp = (nowMs - beam.startTime) / beam.durationMs;
        if (bp >= 1) {
          drainBeams.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.strokeStyle = `rgba(239, 68, 68, ${(1 - bp * 0.7).toFixed(3)})`;
        ctx.lineWidth = 6 * (1 - bp * 0.4);
        ctx.beginPath();
        ctx.moveTo(heroX, actorY);
        ctx.quadraticCurveTo(W * 0.5, actorY - 64, bossX, actorY);
        ctx.stroke();

        for (let d = 0; d < 6; d++) {
          const t = (bp * 1.4 + d * 0.16) % 1;
          const bx = (1 - t) * (1 - t) * heroX + 2 * (1 - t) * t * (W * 0.5) + t * t * bossX;
          const by = (1 - t) * (1 - t) * actorY + 2 * (1 - t) * t * (actorY - 64) + t * t * actorY;
          ctx.fillStyle = '#fca5a5';
          ctx.beginPath();
          ctx.arc(bx, by, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      for (let i = slashes.length - 1; i >= 0; i--) {
        const sl = slashes[i];
        const sp = (nowMs - sl.startTime) / sl.durationMs;
        if (sp >= 1) {
          slashes.splice(i, 1);
          continue;
        }
        if (sl.target === 'boss') {
          this.cb.renderCinemaSlash(ctx, heroRank, sp, baseBossX, actorY, 136, sl.angle, heroClass);
          if (sl.isCross) {
            ctx.save();
            ctx.globalAlpha = (1 - sp) * 0.9;
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(baseBossX, actorY - 60);
            ctx.lineTo(baseBossX, actorY + 60);
            ctx.moveTo(baseBossX - 46, actorY - 12);
            ctx.lineTo(baseBossX + 46, actorY - 12);
            ctx.stroke();
            ctx.restore();
          }
        } else {
          ctx.save();
          ctx.globalAlpha = 1 - sp * sp;
          if (sl.isMagic) {
            const rad = 18 + sp * 62;
            ctx.strokeStyle = palette.bolt;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(baseHeroX, actorY, rad, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            const offsets = sl.isTriple ? [-22, 0, 22] : sl.isDouble ? [-14, 14] : [0];
            ctx.strokeStyle = palette.bolt;
            ctx.lineWidth = 6;
            ctx.lineCap = 'round';
            for (const off of offsets) {
              ctx.beginPath();
              ctx.arc(baseHeroX + off, actorY, 54, -Math.PI * 0.4 + sp * 0.4, Math.PI * 0.55);
              ctx.stroke();
            }
          }
          ctx.restore();
        }
      }

      if (finisherTriggered) {
        const fp = Math.min(1, (nowMs - finisherStart) / PHASE3_MS);
        ctx.save();
        ctx.strokeStyle = `rgba(253, 224, 71, ${(1 - fp).toFixed(3)})`;
        ctx.lineWidth = 5 * (1 - fp * 0.6);
        ctx.beginPath();
        ctx.arc(baseBossX, actorY, 24 + fp * 145, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        const stampScale = fp < 0.25 ? 1.38 - (fp / 0.25) * 0.38 : 1;
        ctx.save();
        ctx.translate(W * 0.5, H * 0.42);
        ctx.scale(stampScale, stampScale);
        ctx.font = '900 40px "Noto Serif SC", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#1c100b';
        ctx.strokeText('BOSS 讨伐！', 0, 0);
        ctx.fillStyle = '#fde047';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 16;
        ctx.fillText('BOSS 讨伐！', 0, 0);
        ctx.restore();
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        const age = (nowMs - pt.startTime) / 1000;
        const p = (nowMs - pt.startTime) / pt.durationMs;
        if (p >= 1) {
          particles.splice(i, 1);
          continue;
        }
        const px = pt.x + pt.vx * age;
        const py = pt.y + pt.vy * age + 0.5 * pt.gravity * age * age;
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(px), Math.round(py), pt.size, pt.size);
        ctx.restore();
      }

      for (let i = popups.length - 1; i >= 0; i--) {
        const pop = popups[i];
        const p = (nowMs - pop.startTime) / pop.durationMs;
        if (p >= 1) {
          popups.splice(i, 1);
          continue;
        }
        const py = pop.y - p * 34;
        ctx.save();
        ctx.globalAlpha = p > 0.72 ? 1 - (p - 0.72) / 0.28 : 1;
        ctx.font = `900 ${pop.fontSize}px "JetBrains Mono", "Noto Sans SC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(10, 8, 7, 0.92)';
        ctx.strokeText(pop.text, pop.x, py);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, py);
        ctx.restore();
      }

      const sfAge = nowMs - screenFlashStart;
      if (sfAge >= 0 && sfAge < 220) {
        ctx.save();
        ctx.globalAlpha = (1 - sfAge / 220) * screenFlashAlpha;
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(-16, -16, W + 32, H + 32);
        ctx.restore();
      }

      ctx.restore();

      if (elapsed >= totalMs) {
        this.finishBossCinema();
        return;
      }

      this.bossCinemaRafId = window.requestAnimationFrame(renderFrame);
    };

    this.bossCinemaRafId = window.requestAnimationFrame(renderFrame);
  }

  public skipBossCinema(): void {
    if (!this.bossCinemaActive) return;
    this.finishBossCinema();
  }

  private stopBossCinemaLoop(): void {
    if (this.bossCinemaRafId !== null) {
      window.cancelAnimationFrame(this.bossCinemaRafId);
      this.bossCinemaRafId = null;
    }
  }

  private finishBossCinema(): void {
    if (!this.bossCinemaActive) return;
    this.bossCinemaActive = false;
    this.stopBossCinemaLoop();
    this.bossCinemaEl?.classList.add('hidden');
    const cb = this.bossCinemaCompleteCb;
    this.bossCinemaCompleteCb = null;
    cb?.();
  }
}
