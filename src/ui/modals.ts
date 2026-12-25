/**
 * 《微光魔塔》(Tower of Ember) — Modal & Overlay Manager
 * Handles Title Screen, Monster Book, Floor Teleporter, Gold Altar / EXP Elder Shops,
 * Story Dialogue & Choices, Save / Load Manager, and Dual-Ending Victory Screen.
 */

import {
  TOTAL_FLOORS,
  computeHeroLevel,
  computeHeroRank,
  getHeroRankDef,
  type DialogueNode,
  type EndingResult,
  type FloorMonsterEntry,
  type GameState,
  type ItemDef,
  type ItemId,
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

export interface ModalCallbacks {
  getState: () => GameState;
  getFloorMonsters: () => FloorMonsterEntry[];
  getDialogue: (id: string) => DialogueNode | undefined;
  getShop: (id: string) => ShopDefinition | undefined;
  getItems: () => Record<ItemId, ItemDef>;
  getSaveSlots: () => Record<SaveSlotId, SaveSlotMeta | null>;
  onStartNewGame: () => void;
  onContinueGame: (slotId: SaveSlotId) => void;
  onTeleport: (floor: number) => void;
  onShopBuy: (shopId: string, optionId: string) => { ok: boolean; message?: string };
  onShopClose: () => void;
  onDialogueComplete: () => void;
  onDialogueChoice: (choiceId: string) => void;
  onSaveSlot: (slotId: SaveSlotId) => SaveSlotMeta | null;
  onLoadSlot: (slotId: SaveSlotId) => boolean;
  onPlaySelect: () => void;
}

const TRAIT_LABELS: Record<MonsterTrait, string> = {
  first_strike: '先攻',
  double_hit: '连击',
  magic: '魔攻',
  vampire: '吸血',
};

const TAG_LABELS: Record<MonsterTag, string> = {
  undead: '亡灵',
  demon: '恶魔',
  boss: '首领',
};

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

function formatOptionGain(option: ShopOption, items: Record<ItemId, ItemDef>): string {
  if (option.description) return option.description;
  const parts: string[] = [];
  if (option.hp) parts.push(`生命 +${option.hp}`);
  if (option.atk) parts.push(`攻击 +${option.atk}`);
  if (option.def) parts.push(`防御 +${option.def}`);
  if (option.keys?.yellow) parts.push(`黄钥匙 +${option.keys.yellow}`);
  if (option.keys?.blue) parts.push(`蓝钥匙 +${option.keys.blue}`);
  if (option.keys?.red) parts.push(`红钥匙 +${option.keys.red}`);
  if (option.itemId) {
    const item = items[option.itemId];
    parts.push(`获得 ${item ? item.name : option.itemId}`);
  }
  return parts.join(' · ') || option.label;
}

export class ModalManager {
  private readonly sprites: SpriteUrlProvider;
  private readonly cb: ModalCallbacks;

  private activeModal: ActiveModalType = null;
  private activeDialogueId: string | null = null;
  private dialogueLineIndex = 0;
  private activeShopId: string | null = null;
  private shopFeedback = '';
  private saveFeedback = '';
  private confirmRestartPending = false;
  private latestContinueSlot: SaveSlotId | null = null;

  // DOM elements
  private readonly titleOverlay = document.getElementById('title-overlay');
  private readonly btnStartNew = document.getElementById('btn-start-new') as HTMLButtonElement | null;
  private readonly btnStartContinue = document.getElementById('btn-start-continue') as HTMLButtonElement | null;
  private readonly titleContinueMeta = document.getElementById('title-continue-meta');

  private readonly backdrop = document.getElementById('modal-backdrop');
  private readonly panel = document.getElementById('modal-panel');
  private readonly titleEl = document.getElementById('modal-title');
  private readonly subtitleEl = document.getElementById('modal-subtitle');
  private readonly bodyEl = document.getElementById('modal-body');
  private readonly footerEl = document.getElementById('modal-footer');
  private readonly btnClose = document.getElementById('btn-modal-close') as HTMLButtonElement | null;

  constructor(sprites: SpriteUrlProvider, callbacks: ModalCallbacks) {
    this.sprites = sprites;
    this.cb = callbacks;
    this.bindStaticEvents();
  }

  private bindStaticEvents(): void {
    this.btnStartNew?.addEventListener('click', () => {
      this.cb.onPlaySelect();
      this.hideTitle();
      this.cb.onStartNewGame();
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
  }

  public isTitleOpen(): boolean {
    return Boolean(this.titleOverlay && !this.titleOverlay.classList.contains('hidden'));
  }

  public isAnyModalOpen(): boolean {
    return this.activeModal !== null;
  }

  public getActiveModal(): ActiveModalType {
    return this.activeModal;
  }

  public showTitle(): void {
    this.closeInternal();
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
      const tag = newest.slotId === 'auto_floor' ? '自动存档' : `存档槽 ${newest.slotId.replace('slot_', '')}`;
      this.titleContinueMeta.textContent =
        `${tag} · ${newest.floor}F ${newest.floorTitle} · HP ${newest.hp} · 攻${newest.atk}/防${newest.def}`;
    } else {
      this.latestContinueSlot = null;
      this.btnStartContinue.classList.add('hidden');
    }
  }

  public requestClose(): void {
    if (this.activeModal === null) return;

    // Dialogue cannot be skipped blindly if it has mandatory story choices (e.g. 21F ending),
    // but closing a plain dialogue finishes it cleanly.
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
  // 1. Monster Book Modal (Key M)
  // =========================================================================
  public openMonsterBook(): void {
    const state = this.cb.getState();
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

    const heroRank = computeHeroRank(state.player);
    const rankDef = getHeroRankDef(heroRank);
    const heroLevel = computeHeroLevel(state.player);

    const heroStrip = el('div', 'mb-hero-strip');
    const heroAvatar = el('img', 'pixel-icon mb-hero-avatar');
    heroAvatar.src = this.sprites.hero('down', heroRank);
    heroAvatar.alt = rankDef.title;
    heroAvatar.style.borderColor = rankDef.accentColor;
    heroStrip.appendChild(heroAvatar);

    const heroSummary = el('div', 'mb-hero-summary');
    const line1 = el('div', 'mb-hero-line1');
    line1.appendChild(el('span', 'hero-level-pill tabular', `Lv.${heroLevel}`));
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

    const perksLine = el('div', 'mb-hero-perks');
    let hasPerkBadge = false;
    if (rankDef.flatBonusDmg > 0) {
      perksLine.appendChild(el('span', 'perk-chip perk-dmg', `伤害 +${rankDef.flatBonusDmg}`));
      hasPerkBadge = true;
    }
    if (rankDef.physDmgReduce > 0) {
      perksLine.appendChild(el('span', 'perk-chip perk-def', `物理减伤 -${rankDef.physDmgReduce}`));
      hasPerkBadge = true;
    }
    if (rankDef.postKillHeal > 0) {
      perksLine.appendChild(el('span', 'perk-chip perk-heal', `战后回血 +${rankDef.postKillHeal}`));
      hasPerkBadge = true;
    }
    if (state.player.hasSilverCross) {
      perksLine.appendChild(el('span', 'mb-cross-active', '✝ 圣银十字架：亡灵/恶魔 2×'));
      hasPerkBadge = true;
    }
    if (!hasPerkBadge) {
      perksLine.appendChild(el('span', 'perk-chip muted', '境界提升后将解锁额外伤害、减伤与战后回血'));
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
        list.appendChild(this.renderMonsterRow(entry));
      }
      this.bodyEl.appendChild(list);
    }

    const closeBtn = el('button', 'btn-stone', '合上手册 [Esc]');
    closeBtn.id = 'btn-book-close';
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => this.requestClose());
    this.footerEl.appendChild(closeBtn);
  }

  private renderMonsterRow(entry: FloorMonsterEntry): HTMLElement {
    const { monster, count, preview } = entry;
    const isBoss = monster.tags.includes('boss');

    const row = el('article', `mb-row${isBoss ? ' is-boss' : ''}`);
    row.dataset.monsterId = monster.id;

    const top = el('div', 'mb-top');

    // Crisp 48x48 nearest-neighbor pixel sprite (2x exact for 24x24 Boss/Elites, 3x exact for 16x16)
    const spriteBox = el('div', 'mb-sprite-box');
    const img = el('img', 'pixel-icon');
    img.src = this.sprites.monster(monster.id);
    img.alt = monster.name;
    spriteBox.appendChild(img);
    top.appendChild(spriteBox);

    // Name, traits, and 5 stats
    const identity = el('div', 'mb-identity');
    const nameLine = el('div', 'mb-name-line');
    nameLine.appendChild(el('span', 'mb-name', monster.name));
    if (count > 1) {
      nameLine.appendChild(el('span', 'mb-count tabular', `×${count}`));
    }
    for (const trait of monster.traits) {
      nameLine.appendChild(el('span', `trait-badge trait-${trait}`, TRAIT_LABELS[trait]));
    }
    for (const tag of monster.tags) {
      nameLine.appendChild(el('span', `trait-badge trait-${tag}`, TAG_LABELS[tag]));
    }
    if (preview.hasCrossBonus) {
      nameLine.appendChild(el('span', 'mb-cross-tag', '✝ 2×'));
    }
    identity.appendChild(nameLine);

    const statsGrid = el('div', 'mb-stats-grid tabular');
    const pairs: Array<[string, number]> = [
      ['生命', monster.hp],
      ['攻击', monster.atk],
      ['防御', monster.def],
      ['金币', monster.gold],
      ['经验', monster.exp],
    ];
    for (const [label, val] of pairs) {
      const span = el('span');
      span.appendChild(document.createTextNode(`${label} `));
      span.appendChild(el('b', '', String(val)));
      statsGrid.appendChild(span);
    }
    identity.appendChild(statsGrid);
    top.appendChild(identity);

    // Live Damage Column (including post-kill heal badge when active)
    const dmgCol = el('div', 'mb-dmg-col');
    const dmgPill = el(
      'span',
      `dmg-pill tabular ${severityToClass(preview.severity)}`,
      formatDamageLabel(preview)
    );
    dmgCol.appendChild(dmgPill);

    if (preview.canWin && preview.postKillHeal > 0) {
      dmgCol.appendChild(
        el('span', 'mb-heal-badge tabular', `战后回血 +${preview.postKillHeal}`)
      );
    }

    if (!preview.cannotBreakDef) {
      const roundText =
        preview.vampireDrain > 0
          ? `${preview.rounds} 回合 · 吸血 ${preview.vampireDrain}`
          : `${preview.rounds} 回合`;
      dmgCol.appendChild(el('span', 'mb-rounds tabular', roundText));
    } else {
      dmgCol.appendChild(el('span', 'mb-rounds tabular', '需先提攻'));
    }
    top.appendChild(dmgCol);

    row.appendChild(top);

    // Combat Threshold Analysis Strip (攻防临界提示)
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
        span.appendChild(document.createTextNode('🛡 再 '));
        span.appendChild(el('strong', 'tabular', `+${preview.nextDefThreshold.needDef} 防`));
        span.appendChild(document.createTextNode(' 可减伤，'));
        span.appendChild(el('span', 'mb-threshold-save tabular', `省 ${preview.nextDefThreshold.savedHp} 血`));
        tips.push(span);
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
  // 2. Floor Teleporter Modal (Key F)
  // =========================================================================
  public openTeleporter(): void {
    const state = this.cb.getState();
    const visited = new Set(state.visitedFloors);

    this.openShell(
      'teleporter',
      '楼层传送器',
      `已抵达最高 ${state.maxFloorReached}F / 共 ${TOTAL_FLOORS}F`,
      'normal'
    );

    if (!this.bodyEl || !this.footerEl) return;

    const acts = [
      { label: '第一幕 · 地牢石窟 (1F – 7F)', from: 1, to: 7 },
      { label: '第二幕 · 诅咒回廊 (8F – 14F)', from: 8, to: 14 },
      { label: '第三幕 · 黑曜圣殿 (15F – 21F)', from: 15, to: 21 },
    ];

    const actsWrap = el('div', 'tp-acts');
    for (const act of acts) {
      const group = el('div', 'tp-act-group');
      group.appendChild(el('div', 'tp-act-label', act.label));
      const grid = el('div', 'tp-grid');

      for (let f = act.from; f <= act.to; f++) {
        const isVisited = visited.has(f) || f <= state.maxFloorReached;
        const isCurrent = f === state.floor;
        const floorInfo = state.floors[f];

        const btn = el(
          'button',
          `tp-cell${isCurrent ? ' current' : ''}${!isVisited ? ' locked' : ''}`
        );
        btn.id = `btn-tp-floor-${f}`;
        btn.type = 'button';
        btn.disabled = !isVisited;
        btn.title = isVisited
          ? `传送至 ${f}F · ${floorInfo?.title ?? ''}`
          : `尚未抵达 ${f}F`;

        btn.appendChild(el('span', 'tp-num tabular', `${f}F`));
        btn.appendChild(
          el(
            'span',
            'tp-sub',
            isCurrent ? '当前' : isVisited ? (floorInfo?.title ?? '已探索') : '🔒'
          )
        );

        btn.addEventListener('click', () => {
          this.cb.onPlaySelect();
          if (!isCurrent) {
            this.closeInternal();
            this.cb.onTeleport(f);
          } else {
            this.closeInternal();
          }
        });

        grid.appendChild(btn);
      }

      group.appendChild(grid);
      actsWrap.appendChild(group);
    }

    this.bodyEl.appendChild(actsWrap);

    const closeBtn = el('button', 'btn-stone', '取消 [Esc]');
    closeBtn.id = 'btn-tp-close';
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => this.requestClose());
    this.footerEl.appendChild(closeBtn);
  }

  // =========================================================================
  // 3. Gold Altar / EXP Elder Shop Modal (Multi-buy without closing!)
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

    // Header portrait & greeting
    const headCard = el('div', 'shop-header-card');
    const portrait = el('img', 'pixel-icon shop-portrait');
    portrait.src = this.sprites.npc(shop.npcId);
    portrait.alt = shop.name;
    headCard.appendChild(portrait);
    headCard.appendChild(el('div', 'shop-intro', shop.greeting));
    this.bodyEl.appendChild(headCard);

    // Live currency & player stats strip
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
    this.bodyEl.appendChild(ledger);

    // Options list
    const list = el('div', 'shop-options');
    for (const opt of shop.options) {
      if (opt.requiredFlag && !state.storyFlags[opt.requiredFlag]) {
        continue;
      }

      const cost = computeShopOptionCost(shop, opt, state);
      const countKey = `${shop.id}:${opt.id}`;
      const bought = state.shopOptionCounts[countKey] ?? 0;
      const soldOut = opt.maxPurchases !== undefined && bought >= opt.maxPurchases;
      const canAfford = !soldOut && currentCurrency >= cost;

      const row = el('div', 'shop-option-row');
      const info = el('div', 'shop-opt-info');
      const titleLine = opt.maxPurchases !== undefined
        ? `${opt.label} (${bought}/${opt.maxPurchases})`
        : opt.label;
      info.appendChild(el('div', 'shop-opt-title', titleLine));
      info.appendChild(el('div', 'shop-opt-gain', formatOptionGain(opt, items)));
      row.appendChild(info);

      const buyBtn = el(
        'button',
        `${canAfford ? 'btn-brass' : 'btn-stone'} shop-opt-buy tabular`,
        soldOut ? '已售罄' : `${cost} ${currencyName}`
      );
      buyBtn.id = `btn-shop-opt-${opt.id}`;
      buyBtn.type = 'button';
      buyBtn.disabled = !canAfford;

      buyBtn.addEventListener('click', () => {
        const res = this.cb.onShopBuy(shop.id, opt.id);
        this.shopFeedback = res.message ?? (res.ok ? `已兑换：${opt.label}` : `${currencyName}不足`);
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
  // 4. Story Dialogue & Choices Modal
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

    // If on final line and there are branching choices, wait for explicit choice click
    if (node.choices && node.choices.length > 0) {
      return;
    }

    this.cb.onPlaySelect();
    this.cb.onDialogueComplete();
  }

  private renderDialogue(node: DialogueNode): void {
    const lines = node.lines.length > 0
      ? node.lines
      : [{ speaker: node.title ?? '神秘声音', text: '...' }];
    const idx = Math.min(this.dialogueLineIndex, lines.length - 1);
    const line = lines[idx];
    const isLastLine = idx >= lines.length - 1;
    const hasChoices = Boolean(isLastLine && node.choices && node.choices.length > 0);
    const npcSpriteId: NpcId = line.speakerNpcId ?? node.npcId ?? 'npc_fairy';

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

    const portraitBox = el('div', 'dlg-portrait-box');
    const img = el('img', 'pixel-icon');
    img.src = this.sprites.npc(npcSpriteId);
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
  // 5. Save / Load Manager Modal (Key S)
  // =========================================================================
  public openSaveModal(): void {
    this.saveFeedback = '';
    this.confirmRestartPending = false;
    this.renderSaveModal();
  }

  private renderSaveModal(): void {
    const slots = this.cb.getSaveSlots();
    this.openShell(
      'save',
      '存档与读档',
      '进层自动备份 + 3 个手动存档槽',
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

    // Footer: Restart (two-click confirm) + Close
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
        this.saveFeedback = '再次点击「确认重新开始」将从 1F 开始新局（手动存档保留）';
        this.renderSaveModal();
        return;
      }
      this.closeInternal();
      this.cb.onStartNewGame();
    });
    this.footerEl.appendChild(restartBtn);

    const closeBtn = el('button', 'btn-stone', '关闭 [Esc]');
    closeBtn.id = 'btn-save-close';
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => this.requestClose());
    this.footerEl.appendChild(closeBtn);
  }

  // =========================================================================
  // 6. Dual-Ending Victory & Grading Modal
  // =========================================================================
  public openEnding(result: EndingResult): void {
    const state = this.cb.getState();
    const crest =
      result.endingId === 'seal'
        ? 'ENDING I · GUARDIAN OF THE SEAL'
        : 'ENDING II · BREAKER OF FATE';

    const heroRank = computeHeroRank(state.player);
    const rankDef = getHeroRankDef(heroRank);
    const heroLevel = computeHeroLevel(state.player);

    this.openShell(
      'ending',
      '微光魔塔 · 通关结算',
      `Lv.${heroLevel} ${rankDef.title}`,
      'narrow',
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

    plaque.appendChild(el('p', 'ending-epilogue', result.epilogue));

    const metrics = el('div', 'ending-metrics');
    const metricItems: Array<[string, string]> = [
      ['总行进步数', `${result.steps.toLocaleString()} 步`],
      ['剩余生命值', `${result.remainingHp.toLocaleString()} HP`],
      ['暗墙探索率', `${result.secretsFound} / ${result.totalSecrets}`],
      ['最终攻防', `${state.player.atk} 攻 / ${state.player.def} 防`],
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

    const restartBtn = el('button', 'btn-brass', '再次闯塔');
    restartBtn.id = 'btn-ending-restart';
    restartBtn.type = 'button';
    restartBtn.addEventListener('click', () => {
      this.cb.onPlaySelect();
      this.closeInternal();
      this.cb.onStartNewGame();
    });
    this.footerEl.appendChild(restartBtn);
  }
}
