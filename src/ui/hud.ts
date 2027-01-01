/**
 * 《微光魔塔》(Tower of Ember) — Responsive HUD & Mobile Touch Deck Controller (v4 · 50F × 17×17)
 * Manages desktop side status slate (Difficulty, 3-Class identity, 6-Stage Hero Ascension,
 * 6 tools incl. Bomb & Symmetric Warp Feather, 3 Relics/Charms, Camera View Toggle, SFX/BGM),
 * mobile top status strip, 4×2 mobile touch deck, D-pad hold-repeat, status log bar,
 * floor banner, dramatic non-blocking Ascension Banner, and distant-monster inspect toast.
 */

import {
  DEFAULT_DIFFICULTY,
  DEFAULT_HERO_CLASS,
  computeHeroLevel,
  getDifficultyDef,
  getEffectiveClassNumbers,
  getEffectiveMonster,
  getEffectiveRankPostKillHeal,
  getNextHeroRankProgress,
  type ActTheme,
  type CombatPreview,
  type CombatSeverity,
  type DifficultyMode,
  type Direction,
  type GameState,
  type HeroClassId,
  type HeroRank,
  type HeroRankDef,
  type ItemDef,
  type ItemId,
  type MonsterDef,
  type MonsterId,
  type NpcId,
} from '../core/types';

export interface SpriteUrlProvider {
  hero(dir?: Direction, rank?: HeroRank, heroClass?: HeroClassId): string;
  item(id: ItemId): string;
  monster(id: MonsterId): string;
  npc(id: NpcId): string;
  hasHd?: (key: string, gearTier?: number, heroClass?: HeroClassId) => boolean;
}

export interface HudActions {
  onMove: (dir: Direction) => void;
  onOpenMonsterBook: () => void;
  onOpenTeleporter: () => void;
  onUsePickaxe: () => void;
  onUseHolyWater: () => void;
  onUseBomb: () => void;
  onUseWarpFeather: () => void;
  onWarpHoverStart: () => void;
  onWarpHoverEnd: () => void;
  onUndo: () => void;
  onOpenSave: () => void;
  onToggleViewMode: () => void;
  onToggleDamageOverlay: () => void;
  onToggleSound: () => void;
  onToggleBgm: () => void;
}

export interface HudRenderOptions {
  canUndo: boolean;
  showDamage: boolean;
  muted: boolean;
  bgmMuted: boolean;
  viewMode: 'follow' | 'overview';
  warpArmed: boolean;
  holyWaterHeal: number;
}

export type StatusTone = 'info' | 'good' | 'warn' | 'danger';

const ACT_LABELS: Record<ActTheme, { full: string; short: string }> = {
  act1: { full: '第一幕 · 青苔石窟', short: '一幕' },
  act2: { full: '第二幕 · 翡翠古墓', short: '二幕' },
  act3: { full: '第三幕 · 寒霜冰宫', short: '三幕' },
  act4: { full: '第四幕 · 熔岩炼狱', short: '四幕' },
  act5: { full: '第五幕 · 星渊圣殿', short: '五幕' },
};

const RANK_TIER_LABELS: Record<HeroRank, string> = {
  0: '初阶',
  1: '一阶',
  2: '二阶',
  3: '三阶',
  4: '四阶',
  5: '满阶',
};

const GEAR_TIER_LABELS: Record<number, string> = {
  1: '铁装',
  2: '精钢装',
  3: '银装',
  4: '寒霜装',
  5: '熔岩装',
  6: '圣光装',
  7: '终焉装',
};

function getEl<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

export function formatDamageLabel(preview: CombatPreview): string {
  if (preview.cannotBreakDef) return '无法破防 ∞';
  if (!preview.canWin) return `必死 💀 (-${preview.damage.toLocaleString()})`;
  if (preview.damage === 0) return '无伤 0';
  return `-${preview.damage.toLocaleString()} 血`;
}

export function severityToClass(severity: CombatSeverity): string {
  return `dmg-${severity}`;
}

function buildPerkChip(text: string, variant: 'dmg' | 'def' | 'heal' | 'muted'): HTMLSpanElement {
  const chip = document.createElement('span');
  chip.className = variant === 'muted' ? 'perk-chip muted' : `perk-chip perk-${variant}`;
  chip.textContent = text;
  return chip;
}

export class HudController {
  private readonly sprites: SpriteUrlProvider;
  private readonly items: Record<ItemId, ItemDef>;
  private readonly actions: HudActions;

  private prevStats: {
    hp: number;
    atk: number;
    def: number;
    gold: number;
    exp: number;
  } | null = null;

  private lastHeroKey: string | null = null;
  private lastInspectedMonsterId: MonsterId | null = null;
  private floorBannerTimer: number | null = null;
  private ascensionBannerTimer: number | null = null;
  private inspectTimer: number | null = null;
  private dpadRepeatTimer: number | null = null;
  private dpadInitialTimer: number | null = null;

  // Cached Desktop DOM references
  private readonly appEl = getEl<HTMLElement>('app');
  private readonly hudDifficultyBadge = getEl<HTMLElement>('hud-difficulty-badge');
  private readonly hudFloor = getEl<HTMLElement>('hud-floor');
  private readonly hudFloorName = getEl<HTMLElement>('hud-floor-name');
  private readonly hudAct = getEl<HTMLElement>('hud-act');

  // Hero Ascension Card DOM references
  private readonly hudAscensionCard = getEl<HTMLElement>('hud-ascension-card');
  private readonly hudHeroFrame = getEl<HTMLElement>('hud-hero-frame');
  private readonly hudHeroSprite = getEl<HTMLImageElement>('hud-hero-sprite');
  private readonly hudHeroLevel = getEl<HTMLElement>('hud-hero-level');
  private readonly hudHeroClassBadge = getEl<HTMLElement>('hud-hero-class-badge');
  private readonly hudRankTier = getEl<HTMLElement>('hud-rank-tier');
  private readonly hudHeroRankTitle = getEl<HTMLElement>('hud-hero-rank-title');
  private readonly hudRankPerks = getEl<HTMLElement>('hud-rank-perks');
  private readonly hudRankNextLabel = getEl<HTMLElement>('hud-rank-next-label');
  private readonly hudRankNextMetric = getEl<HTMLElement>('hud-rank-next-metric');
  private readonly hudRankProgressFill = getEl<HTMLElement>('hud-rank-progress-fill');

  private readonly hudSwordSlot = getEl<HTMLElement>('hud-sword-slot');
  private readonly hudSwordIcon = getEl<HTMLImageElement>('hud-sword-icon');
  private readonly hudSwordName = getEl<HTMLElement>('hud-sword-name');
  private readonly hudShieldSlot = getEl<HTMLElement>('hud-shield-slot');
  private readonly hudShieldIcon = getEl<HTMLImageElement>('hud-shield-icon');
  private readonly hudShieldName = getEl<HTMLElement>('hud-shield-name');

  private readonly hudHp = getEl<HTMLElement>('hud-hp');
  private readonly hudAtk = getEl<HTMLElement>('hud-atk');
  private readonly hudDef = getEl<HTMLElement>('hud-def');
  private readonly hudGold = getEl<HTMLElement>('hud-gold');
  private readonly hudExp = getEl<HTMLElement>('hud-exp');

  private readonly hudKeyYellow = getEl<HTMLElement>('hud-key-yellow');
  private readonly hudKeyBlue = getEl<HTMLElement>('hud-key-blue');
  private readonly hudKeyRed = getEl<HTMLElement>('hud-key-red');

  private readonly btnBook = getEl<HTMLButtonElement>('btn-monster-book');
  private readonly btnTeleporter = getEl<HTMLButtonElement>('btn-teleporter');
  private readonly btnPickaxe = getEl<HTMLButtonElement>('btn-pickaxe');
  private readonly btnWater = getEl<HTMLButtonElement>('btn-holy-water');
  private readonly btnBomb = getEl<HTMLButtonElement>('btn-bomb');
  private readonly btnWarp = getEl<HTMLButtonElement>('btn-warp');
  private readonly hudPickaxeCount = getEl<HTMLElement>('hud-pickaxe-count');
  private readonly hudWaterCount = getEl<HTMLElement>('hud-water-count');
  private readonly hudBombCount = getEl<HTMLElement>('hud-bomb-count');
  private readonly hudWarpCount = getEl<HTMLElement>('hud-warp-count');

  private readonly hudRelicCross = getEl<HTMLElement>('hud-relic-cross');
  private readonly hudCrossStatus = getEl<HTMLElement>('hud-cross-status');
  private readonly hudCharmFrost = getEl<HTMLElement>('hud-charm-frost');
  private readonly hudCharmFrostStatus = getEl<HTMLElement>('hud-charm-frost-status');
  private readonly hudCharmFlame = getEl<HTMLElement>('hud-charm-flame');
  private readonly hudCharmFlameStatus = getEl<HTMLElement>('hud-charm-flame-status');

  private readonly btnUndo = getEl<HTMLButtonElement>('btn-undo');
  private readonly btnSave = getEl<HTMLButtonElement>('btn-save');
  private readonly btnViewMode = getEl<HTMLButtonElement>('btn-view-mode');
  private readonly hudViewLabel = getEl<HTMLElement>('hud-view-label');
  private readonly btnDmgToggle = getEl<HTMLButtonElement>('btn-dmg-toggle');
  private readonly btnSound = getEl<HTMLButtonElement>('btn-sound');
  private readonly hudSoundLabel = getEl<HTMLElement>('hud-sound-label');
  private readonly btnBgm = getEl<HTMLButtonElement>('btn-bgm');
  private readonly hudBgmLabel = getEl<HTMLElement>('hud-bgm-label');

  private readonly statusBar = getEl<HTMLElement>('status-bar');
  private readonly statusLogText = getEl<HTMLElement>('status-log-text');
  private readonly hudSteps = getEl<HTMLElement>('hud-steps');
  private readonly hudSecrets = getEl<HTMLElement>('hud-secrets');

  // Mobile DOM references
  private readonly mobileFloor = getEl<HTMLElement>('mobile-floor');
  private readonly mobileFloorName = getEl<HTMLElement>('mobile-floor-name');
  private readonly mobileAct = getEl<HTMLElement>('mobile-act');
  private readonly mobileCrossBadge = getEl<HTMLElement>('mobile-cross-badge');
  private readonly mobileFrostBadge = getEl<HTMLElement>('mobile-frost-badge');
  private readonly mobileFlameBadge = getEl<HTMLElement>('mobile-flame-badge');
  private readonly btnMobileView = getEl<HTMLButtonElement>('btn-mobile-view');
  private readonly btnMobileDmg = getEl<HTMLButtonElement>('btn-mobile-dmg');
  private readonly btnMobileBgm = getEl<HTMLButtonElement>('btn-mobile-bgm');
  private readonly btnMobileSound = getEl<HTMLButtonElement>('btn-mobile-sound');

  private readonly mobileRankStrip = getEl<HTMLElement>('mobile-rank-strip');
  private readonly mobileHeroLevel = getEl<HTMLElement>('mobile-hero-level');
  private readonly mobileHeroClassBadge = getEl<HTMLElement>('mobile-hero-class-badge');
  private readonly mobileHeroRankTitle = getEl<HTMLElement>('mobile-hero-rank-title');
  private readonly mobileRankPerks = getEl<HTMLElement>('mobile-rank-perks');
  private readonly mobileRankProgressFill = getEl<HTMLElement>('mobile-rank-progress-fill');

  private readonly mobileHp = getEl<HTMLElement>('mobile-hp');
  private readonly mobileAtk = getEl<HTMLElement>('mobile-atk');
  private readonly mobileDef = getEl<HTMLElement>('mobile-def');
  private readonly mobileGold = getEl<HTMLElement>('mobile-gold');
  private readonly mobileExp = getEl<HTMLElement>('mobile-exp');
  private readonly mobileKeyYellow = getEl<HTMLElement>('mobile-key-yellow');
  private readonly mobileKeyBlue = getEl<HTMLElement>('mobile-key-blue');
  private readonly mobileKeyRed = getEl<HTMLElement>('mobile-key-red');

  private readonly mobileSwordText = getEl<HTMLElement>('mobile-sword-text');
  private readonly mobileShieldText = getEl<HTMLElement>('mobile-shield-text');
  private readonly mobileSecretsText = getEl<HTMLElement>('mobile-secrets-text');
  private readonly mobileWaterCount = getEl<HTMLElement>('mobile-water-count');
  private readonly mobilePickaxeCount = getEl<HTMLElement>('mobile-pickaxe-count');
  private readonly mobileBombCount = getEl<HTMLElement>('mobile-bomb-count');
  private readonly mobileWarpCount = getEl<HTMLElement>('mobile-warp-count');

  private readonly btnMBook = getEl<HTMLButtonElement>('btn-m-book');
  private readonly btnMTeleport = getEl<HTMLButtonElement>('btn-m-teleport');
  private readonly btnMUndo = getEl<HTMLButtonElement>('btn-m-undo');
  private readonly btnMWater = getEl<HTMLButtonElement>('btn-m-water');
  private readonly btnMPickaxe = getEl<HTMLButtonElement>('btn-m-pickaxe');
  private readonly btnMSave = getEl<HTMLButtonElement>('btn-m-save');
  private readonly btnMobileBomb = getEl<HTMLButtonElement>('btn-mobile-bomb');
  private readonly btnMobileWarp = getEl<HTMLButtonElement>('btn-mobile-warp');

  // Floor banner, Ascension banner & inspect toast
  private readonly floorBanner = getEl<HTMLElement>('floor-banner');
  private readonly floorBannerNum = getEl<HTMLElement>('floor-banner-num');
  private readonly floorBannerTitle = getEl<HTMLElement>('floor-banner-title');

  private readonly ascensionBanner = getEl<HTMLElement>('ascension-banner');
  private readonly ascensionTitle = getEl<HTMLElement>('ascension-title');
  private readonly ascensionDetail = getEl<HTMLElement>('ascension-detail');
  private readonly ascensionPerks = getEl<HTMLElement>('ascension-perks');

  private readonly inspectToast = getEl<HTMLElement>('inspect-toast');
  private readonly inspectSprite = getEl<HTMLImageElement>('inspect-sprite');
  private readonly inspectName = getEl<HTMLElement>('inspect-name');
  private readonly inspectDmg = getEl<HTMLElement>('inspect-dmg');
  private readonly inspectStats = getEl<HTMLElement>('inspect-stats');
  private readonly inspectTip = getEl<HTMLElement>('inspect-tip');
  private readonly btnInspectBook = getEl<HTMLButtonElement>('btn-inspect-book');
  private readonly btnInspectClose = getEl<HTMLButtonElement>('btn-inspect-close');

  constructor(
    sprites: SpriteUrlProvider,
    items: Record<ItemId, ItemDef>,
    actions: HudActions
  ) {
    this.sprites = sprites;
    this.items = items;
    this.actions = actions;

    this.initStaticSprites();
    this.bindEvents();
  }

  private initStaticSprites(): void {
    this.setImgSrc('hud-hero-sprite', this.sprites.hero('down', 0, DEFAULT_HERO_CLASS));
    this.setImgSrc('hud-icon-key-yellow', this.sprites.item('key_yellow'));
    this.setImgSrc('hud-icon-key-blue', this.sprites.item('key_blue'));
    this.setImgSrc('hud-icon-key-red', this.sprites.item('key_red'));
    this.setImgSrc('hud-icon-book', this.sprites.item('monster_book'));
    this.setImgSrc('hud-icon-teleporter', this.sprites.item('teleporter'));
    this.setImgSrc('hud-icon-pickaxe', this.sprites.item('pickaxe'));
    this.setImgSrc('hud-icon-water', this.sprites.item('holy_water'));
    this.setImgSrc('hud-icon-bomb', this.sprites.item('bomb'));
    this.setImgSrc('hud-icon-warp', this.sprites.item('warp_feather'));
    this.setImgSrc('hud-icon-cross', this.sprites.item('silver_cross'));
    this.setImgSrc('hud-icon-charm-frost', this.sprites.item('charm_frost'));
    this.setImgSrc('hud-icon-charm-flame', this.sprites.item('charm_flame'));
  }

  private setImgSrc(id: string, url: string): void {
    const img = getEl<HTMLImageElement>(id);
    if (img && url) {
      img.src = url;
    }
  }

  private bindEvents(): void {
    this.btnBook?.addEventListener('click', () => this.actions.onOpenMonsterBook());
    this.btnTeleporter?.addEventListener('click', () => this.actions.onOpenTeleporter());
    this.btnPickaxe?.addEventListener('click', () => this.actions.onUsePickaxe());
    this.btnWater?.addEventListener('click', () => this.actions.onUseHolyWater());
    this.btnBomb?.addEventListener('click', () => this.actions.onUseBomb());
    this.btnWarp?.addEventListener('click', () => this.actions.onUseWarpFeather());
    this.btnWarp?.addEventListener('pointerenter', () => this.actions.onWarpHoverStart());
    this.btnWarp?.addEventListener('pointerleave', () => this.actions.onWarpHoverEnd());
    this.btnUndo?.addEventListener('click', () => this.actions.onUndo());
    this.btnSave?.addEventListener('click', () => this.actions.onOpenSave());
    this.btnViewMode?.addEventListener('click', () => this.actions.onToggleViewMode());
    this.btnDmgToggle?.addEventListener('click', () => this.actions.onToggleDamageOverlay());
    this.btnSound?.addEventListener('click', () => this.actions.onToggleSound());
    this.btnBgm?.addEventListener('click', () => this.actions.onToggleBgm());

    // Mobile action deck
    this.btnMBook?.addEventListener('click', () => this.actions.onOpenMonsterBook());
    this.btnMTeleport?.addEventListener('click', () => this.actions.onOpenTeleporter());
    this.btnMUndo?.addEventListener('click', () => this.actions.onUndo());
    this.btnMWater?.addEventListener('click', () => this.actions.onUseHolyWater());
    this.btnMPickaxe?.addEventListener('click', () => this.actions.onUsePickaxe());
    this.btnMSave?.addEventListener('click', () => this.actions.onOpenSave());
    this.btnMobileBomb?.addEventListener('click', () => this.actions.onUseBomb());
    this.btnMobileWarp?.addEventListener('click', () => this.actions.onUseWarpFeather());
    this.btnMobileView?.addEventListener('click', () => this.actions.onToggleViewMode());
    this.btnMobileDmg?.addEventListener('click', () => this.actions.onToggleDamageOverlay());
    this.btnMobileBgm?.addEventListener('click', () => this.actions.onToggleBgm());
    this.btnMobileSound?.addEventListener('click', () => this.actions.onToggleSound());

    // Inspect toast controls
    this.btnInspectBook?.addEventListener('click', () => {
      this.hideInspect();
      this.actions.onOpenMonsterBook();
    });
    this.btnInspectClose?.addEventListener('click', () => this.hideInspect());

    // Mobile D-pad with tactile press + smooth hold-repeat
    const dpadButtons = document.querySelectorAll<HTMLButtonElement>('.dpad-btn[data-dir]');
    dpadButtons.forEach((btn) => {
      const dir = btn.dataset.dir as Direction | undefined;
      if (!dir) return;

      const startHold = (ev: PointerEvent) => {
        ev.preventDefault();
        this.stopDpadRepeat();
        this.actions.onMove(dir);
        this.dpadInitialTimer = window.setTimeout(() => {
          this.dpadRepeatTimer = window.setInterval(() => {
            this.actions.onMove(dir);
          }, 130);
        }, 210);
      };

      const endHold = () => {
        this.stopDpadRepeat();
      };

      btn.addEventListener('pointerdown', startHold);
      btn.addEventListener('pointerup', endHold);
      btn.addEventListener('pointercancel', endHold);
      btn.addEventListener('pointerleave', endHold);
    });
  }

  public stopDpadRepeat(): void {
    if (this.dpadInitialTimer !== null) {
      window.clearTimeout(this.dpadInitialTimer);
      this.dpadInitialTimer = null;
    }
    if (this.dpadRepeatTimer !== null) {
      window.clearInterval(this.dpadRepeatTimer);
      this.dpadRepeatTimer = null;
    }
  }

  public update(state: GameState, options: HudRenderOptions): void {
    const floorData = state.floors[state.floor];
    const theme: ActTheme = floorData?.theme ?? 'act1';
    const floorTitle = floorData?.title ?? `第 ${state.floor} 层`;
    const actText = ACT_LABELS[theme] ?? ACT_LABELS.act1;
    const difficulty: DifficultyMode = state.difficulty ?? DEFAULT_DIFFICULTY;
    const diffDef = getDifficultyDef(difficulty);

    if (this.appEl) {
      this.appEl.dataset.act = theme;
    }

    if (this.hudDifficultyBadge) {
      this.hudDifficultyBadge.textContent =
        difficulty === 'classic' ? `⚔ ${diffDef.name}` : `🕯 ${diffDef.name}`;
      this.hudDifficultyBadge.dataset.difficulty = difficulty;
      this.hudDifficultyBadge.title = `${diffDef.name}：${diffDef.tagline}`;
    }

    // Floor & Act plaques
    if (this.hudFloor) this.hudFloor.textContent = `${state.floor}F`;
    if (this.hudFloorName) this.hudFloorName.textContent = floorTitle;
    if (this.hudAct) this.hudAct.textContent = actText.full;

    if (this.mobileFloor) this.mobileFloor.textContent = `${state.floor}F`;
    if (this.mobileFloorName) this.mobileFloorName.textContent = floorTitle;
    if (this.mobileAct) this.mobileAct.textContent = actText.short;

    // Hero Class + Difficulty-Scaled Perks + 6-Stage Hero Ascension & Explicit Level
    const heroClass: HeroClassId = state.player.heroClass ?? DEFAULT_HERO_CLASS;
    const classDef = getEffectiveClassNumbers(heroClass, difficulty);
    const progress = getNextHeroRankProgress(state.player);
    const rank = progress.currentRank;
    const rankDef = progress.currentRankDef;
    const level = computeHeroLevel(state.player);

    if (this.hudAscensionCard) {
      this.hudAscensionCard.style.setProperty('--rank-accent', rankDef.accentColor);
      this.hudAscensionCard.style.setProperty('--rank-glow', rankDef.glowColor);
    }
    if (this.mobileRankStrip) {
      this.mobileRankStrip.style.setProperty('--rank-accent', rankDef.accentColor);
      this.mobileRankStrip.style.setProperty('--rank-glow', rankDef.glowColor);
    }
    if (this.hudHeroFrame) {
      this.hudHeroFrame.dataset.rank = String(rank);
    }

    // Hero Class Badges (Desktop & Mobile)
    if (this.hudHeroClassBadge) {
      this.hudHeroClassBadge.textContent = classDef.name;
      this.hudHeroClassBadge.dataset.class = heroClass;
      this.hudHeroClassBadge.title = `${classDef.name} · ${classDef.tagline}`;
    }
    if (this.mobileHeroClassBadge) {
      this.mobileHeroClassBadge.textContent = classDef.name;
      this.mobileHeroClassBadge.dataset.class = heroClass;
    }

    // Hero class + directional + rank-specific HD-2D portrait (with procedural fallback)
    const heroKey = `${heroClass}|${state.playerFacing}|${rank}`;
    if (this.lastHeroKey !== heroKey && this.hudHeroSprite) {
      this.lastHeroKey = heroKey;
      this.hudHeroSprite.src = this.sprites.hero(state.playerFacing, rank, heroClass);
      const isHd = Boolean(this.sprites.hasHd?.(`hero_${state.playerFacing}`, rank, heroClass));
      this.hudHeroSprite.classList.toggle('hd-sprite', isHd);
    }

    const levelLabel = `Lv.${level}`;
    if (this.hudHeroLevel) this.hudHeroLevel.textContent = levelLabel;
    if (this.mobileHeroLevel) this.mobileHeroLevel.textContent = levelLabel;
    if (this.hudRankTier) this.hudRankTier.textContent = RANK_TIER_LABELS[rank];
    if (this.hudHeroRankTitle) this.hudHeroRankTitle.textContent = rankDef.title;
    if (this.mobileHeroRankTitle) this.mobileHeroRankTitle.textContent = rankDef.title;

    // Active Class + Rank Perks chips (scaled to active DifficultyMode!)
    const totalPhysReduce = rankDef.physDmgReduce + classDef.extraPhysReduce;
    const baseRankHeal = getEffectiveRankPostKillHeal(rank, difficulty);
    const effectiveRankHeal = Math.round(baseRankHeal * classDef.postKillHealMult);

    if (this.hudRankPerks) {
      this.hudRankPerks.innerHTML = '';
      if (classDef.firstHitMult > 1) {
        this.hudRankPerks.appendChild(buildPerkChip(`首击${classDef.firstHitMult}×`, 'dmg'));
      }
      if (classDef.killLeechRate > 0) {
        this.hudRankPerks.appendChild(
          buildPerkChip(`吸血${Math.round(classDef.killLeechRate * 100)}%`, 'heal')
        );
      }
      if (classDef.magicDefRatio > 0) {
        this.hudRankPerks.appendChild(
          buildPerkChip(`魔抗${Math.round(classDef.magicDefRatio * 100)}%`, 'def')
        );
      }
      if (rankDef.flatBonusDmg > 0) {
        this.hudRankPerks.appendChild(buildPerkChip(`锋芒+${rankDef.flatBonusDmg}`, 'dmg'));
      }
      if (totalPhysReduce > 0) {
        this.hudRankPerks.appendChild(buildPerkChip(`减伤-${totalPhysReduce}`, 'def'));
      }
      if (effectiveRankHeal > 0) {
        this.hudRankPerks.appendChild(buildPerkChip(`战意+${effectiveRankHeal}`, 'heal'));
      }
      if (this.hudRankPerks.childElementCount === 0) {
        this.hudRankPerks.appendChild(buildPerkChip('初入魔塔', 'muted'));
      }
    }

    // Next Rank Progress Bar (Desktop & Mobile)
    const pct = `${Math.round(progress.progressRatio * 100)}%`;
    if (progress.nextRankDef) {
      const next = progress.nextRankDef;
      const gearName = GEAR_TIER_LABELS[next.requiredGearTier] ?? '高阶装';
      if (this.hudRankNextLabel) {
        this.hudRankNextLabel.textContent = `下一境界：${next.title}`;
        this.hudRankNextLabel.classList.remove('is-max');
      }
      if (this.hudRankNextMetric) {
        this.hudRankNextMetric.textContent = `${gearName}或攻防 ${progress.currentPower}/${progress.targetPower}`;
      }
      if (this.hudRankProgressFill) {
        this.hudRankProgressFill.style.width = pct;
      }
      if (this.mobileRankProgressFill) {
        this.mobileRankProgressFill.style.width = pct;
      }
      if (this.mobileRankPerks) {
        const mParts: string[] = [];
        if (rankDef.flatBonusDmg > 0) mParts.push(`攻+${rankDef.flatBonusDmg}`);
        if (totalPhysReduce > 0) mParts.push(`减${totalPhysReduce}`);
        if (effectiveRankHeal > 0) mParts.push(`愈+${effectiveRankHeal}`);
        this.mobileRankPerks.textContent =
          mParts.length > 0
            ? mParts.join('·')
            : `攻防 ${progress.currentPower}/${progress.targetPower}`;
      }
    } else {
      if (this.hudRankNextLabel) {
        this.hudRankNextLabel.textContent = '✦ 已达终焉满阶 ✦';
        this.hudRankNextLabel.classList.add('is-max');
      }
      if (this.hudRankNextMetric) {
        this.hudRankNextMetric.textContent = '';
      }
      if (this.hudRankProgressFill) {
        this.hudRankProgressFill.style.width = '100%';
      }
      if (this.mobileRankProgressFill) {
        this.mobileRankProgressFill.style.width = '100%';
      }
      if (this.mobileRankPerks) {
        this.mobileRankPerks.textContent = `攻+${rankDef.flatBonusDmg}·减${totalPhysReduce}·愈+${effectiveRankHeal}`;
      }
    }

    // Equipment slots
    this.updateGearSlot(
      state.player.sword,
      this.hudSwordSlot,
      this.hudSwordIcon,
      this.hudSwordName,
      '徒手',
      'atk'
    );
    this.updateGearSlot(
      state.player.shield,
      this.hudShieldSlot,
      this.hudShieldIcon,
      this.hudShieldName,
      '无护盾',
      'def'
    );

    if (this.mobileSwordText) {
      const swordDef = state.player.sword ? this.items[state.player.sword] : null;
      this.mobileSwordText.textContent = swordDef
        ? `⚔ ${swordDef.name}${swordDef.atk ? ` +${swordDef.atk}` : ''}`
        : '⚔ 徒手';
    }
    if (this.mobileShieldText) {
      const shieldDef = state.player.shield ? this.items[state.player.shield] : null;
      this.mobileShieldText.textContent = shieldDef
        ? `🛡 ${shieldDef.name}${shieldDef.def ? ` +${shieldDef.def}` : ''}`
        : '🛡 无护盾';
    }

    // 5 Core stats with micro-flash feedback on change
    const { hp, atk, def, gold, exp } = state.player;
    this.updateStatEl(this.hudHp, hp, this.prevStats?.hp);
    this.updateStatEl(this.hudAtk, atk, this.prevStats?.atk);
    this.updateStatEl(this.hudDef, def, this.prevStats?.def);
    this.updateStatEl(this.hudGold, gold, this.prevStats?.gold);
    this.updateStatEl(this.hudExp, exp, this.prevStats?.exp);
    this.prevStats = { hp, atk, def, gold, exp };

    if (this.mobileHp) this.mobileHp.textContent = hp.toLocaleString();
    if (this.mobileAtk) this.mobileAtk.textContent = atk.toLocaleString();
    if (this.mobileDef) this.mobileDef.textContent = def.toLocaleString();
    if (this.mobileGold) this.mobileGold.textContent = gold.toLocaleString();
    if (this.mobileExp) this.mobileExp.textContent = exp.toLocaleString();

    // Keys
    const { yellow, blue, red } = state.player.keys;
    if (this.hudKeyYellow) this.hudKeyYellow.textContent = String(yellow);
    if (this.hudKeyBlue) this.hudKeyBlue.textContent = String(blue);
    if (this.hudKeyRed) this.hudKeyRed.textContent = String(red);
    if (this.mobileKeyYellow) this.mobileKeyYellow.textContent = String(yellow);
    if (this.mobileKeyBlue) this.mobileKeyBlue.textContent = String(blue);
    if (this.mobileKeyRed) this.mobileKeyRed.textContent = String(red);

    // Special tools & counts (Book, Teleporter, Pickaxe, Holy Water, Bomb, Warp Feather)
    const hasBook = state.player.hasMonsterBook;
    const hasTp = state.player.hasTeleporter;
    const pickaxes = state.player.pickaxes;
    const holyWaters = state.player.holyWaters;
    const bombs = state.player.bombs ?? 0;
    const warpFeathers = state.player.warpFeathers ?? 0;

    if (this.btnBook) this.btnBook.disabled = !hasBook;
    if (this.btnTeleporter) this.btnTeleporter.disabled = !hasTp;
    if (this.btnPickaxe) this.btnPickaxe.disabled = pickaxes <= 0;
    if (this.btnWater) {
      this.btnWater.disabled = holyWaters <= 0;
      this.btnWater.title = `饮用生命圣水：立即恢复 +${options.holyWaterHeal.toLocaleString()} 生命 (H)`;
    }
    if (this.btnBomb) this.btnBomb.disabled = bombs <= 0;
    if (this.btnWarp) {
      this.btnWarp.disabled = warpFeathers <= 0;
      this.btnWarp.classList.toggle('warp-armed', options.warpArmed && warpFeathers > 0);
    }

    if (this.hudPickaxeCount) this.hudPickaxeCount.textContent = String(pickaxes);
    if (this.hudWaterCount) this.hudWaterCount.textContent = String(holyWaters);
    if (this.hudBombCount) this.hudBombCount.textContent = String(bombs);
    if (this.hudWarpCount) this.hudWarpCount.textContent = String(warpFeathers);

    if (this.btnMBook) this.btnMBook.disabled = !hasBook;
    if (this.btnMTeleport) this.btnMTeleport.disabled = !hasTp;
    if (this.btnMPickaxe) this.btnMPickaxe.disabled = pickaxes <= 0;
    if (this.btnMWater) {
      this.btnMWater.disabled = holyWaters <= 0;
      this.btnMWater.title = `饮用圣水 +${options.holyWaterHeal.toLocaleString()} HP`;
    }
    if (this.btnMobileBomb) this.btnMobileBomb.disabled = bombs <= 0;
    if (this.btnMobileWarp) {
      this.btnMobileWarp.disabled = warpFeathers <= 0;
      this.btnMobileWarp.classList.toggle('warp-armed', options.warpArmed && warpFeathers > 0);
    }
    if (this.mobilePickaxeCount) this.mobilePickaxeCount.textContent = String(pickaxes);
    if (this.mobileWaterCount) this.mobileWaterCount.textContent = String(holyWaters);
    if (this.mobileBombCount) this.mobileBombCount.textContent = String(bombs);
    if (this.mobileWarpCount) this.mobileWarpCount.textContent = String(warpFeathers);

    // 3 Relics & Charms (Silver Cross, Frost Charm, Flame Charm)
    if (this.hudRelicCross && this.hudCrossStatus) {
      this.hudRelicCross.classList.toggle('locked', !state.player.hasSilverCross);
      this.hudCrossStatus.textContent = state.player.hasSilverCross ? '2×' : '×';
    }
    if (this.hudCharmFrost && this.hudCharmFrostStatus) {
      this.hudCharmFrost.classList.toggle('locked', !state.player.hasFrostCharm);
      this.hudCharmFrostStatus.textContent = state.player.hasFrostCharm ? '免' : '×';
    }
    if (this.hudCharmFlame && this.hudCharmFlameStatus) {
      this.hudCharmFlame.classList.toggle('locked', !state.player.hasFlameCharm);
      this.hudCharmFlameStatus.textContent = state.player.hasFlameCharm ? '免' : '×';
    }
    if (this.mobileCrossBadge) {
      this.mobileCrossBadge.classList.toggle('hidden', !state.player.hasSilverCross);
    }
    if (this.mobileFrostBadge) {
      this.mobileFrostBadge.classList.toggle('hidden', !state.player.hasFrostCharm);
    }
    if (this.mobileFlameBadge) {
      this.mobileFlameBadge.classList.toggle('hidden', !state.player.hasFlameCharm);
    }

    // Utility controls (Undo, Save, View Mode, Damage Overlay, Independent SFX & BGM toggles)
    if (this.btnUndo) this.btnUndo.disabled = !options.canUndo;
    if (this.btnMUndo) this.btnMUndo.disabled = !options.canUndo;

    const isOverview = options.viewMode === 'overview';
    if (this.hudViewLabel) {
      this.hudViewLabel.textContent = isOverview ? '🔍 跟随' : '🔭 全局';
    }
    this.btnViewMode?.classList.toggle('active', isOverview);
    if (this.btnMobileView) {
      this.btnMobileView.textContent = isOverview ? '🔍' : '🔭';
      this.btnMobileView.classList.toggle('active', isOverview);
    }

    this.btnDmgToggle?.classList.toggle('active', options.showDamage);
    this.btnMobileDmg?.classList.toggle('active', options.showDamage);

    if (this.hudSoundLabel) {
      this.hudSoundLabel.textContent = options.muted ? '🔇 静音' : '🔊 音效';
    }
    this.btnSound?.classList.toggle('active', !options.muted);
    if (this.btnMobileSound) {
      this.btnMobileSound.textContent = options.muted ? '🔇' : '🔊';
      this.btnMobileSound.classList.toggle('active', !options.muted);
    }

    if (this.hudBgmLabel) {
      this.hudBgmLabel.textContent = options.bgmMuted ? '🎵 关' : '🎵 音乐';
    }
    this.btnBgm?.classList.toggle('active', !options.bgmMuted);
    if (this.btnMobileBgm) {
      this.btnMobileBgm.textContent = options.bgmMuted ? '🎵✕' : '🎵';
      this.btnMobileBgm.classList.toggle('active', !options.bgmMuted);
    }

    // Steps & secrets counters
    const secretsText = `${state.discoveredSecrets.length}/${state.totalSecrets}`;
    if (this.hudSteps) this.hudSteps.textContent = String(state.steps);
    if (this.hudSecrets) this.hudSecrets.textContent = secretsText;
    if (this.mobileSecretsText) this.mobileSecretsText.textContent = `暗墙 ${secretsText}`;

    // Keep status message synced if present
    if (state.lastMessage && this.statusLogText) {
      this.statusLogText.textContent = state.lastMessage;
    }
  }

  public pulseLevelUp(): void {
    const pills = [this.hudHeroLevel, this.mobileHeroLevel];
    for (const pill of pills) {
      if (!pill) continue;
      pill.classList.remove('level-pulse');
      void pill.offsetWidth;
      pill.classList.add('level-pulse');
    }
  }

  public showAscensionBanner(
    rankDef: HeroRankDef,
    difficulty: DifficultyMode = DEFAULT_DIFFICULTY
  ): void {
    if (
      !this.ascensionBanner ||
      !this.ascensionTitle ||
      !this.ascensionDetail ||
      !this.ascensionPerks
    ) {
      return;
    }

    // Hide floor banner cleanly if visible so banners never collide
    if (this.floorBannerTimer !== null) {
      window.clearTimeout(this.floorBannerTimer);
      this.floorBannerTimer = null;
    }
    this.floorBanner?.classList.add('hidden');

    if (this.ascensionBannerTimer !== null) {
      window.clearTimeout(this.ascensionBannerTimer);
      this.ascensionBannerTimer = null;
    }

    this.ascensionBanner.style.setProperty('--asc-accent', rankDef.accentColor);
    this.ascensionBanner.style.setProperty('--asc-glow', rankDef.glowColor);
    this.ascensionTitle.textContent = `晋升【${rankDef.title}】`;

    const auraSegment =
      rankDef.auraName && rankDef.auraName !== '无'
        ? `新形态：${rankDef.auraName} · `
        : '';
    this.ascensionDetail.textContent = `${auraSegment}新特效：${rankDef.slashName}`;

    this.ascensionPerks.innerHTML = '';
    if (rankDef.flatBonusDmg > 0) {
      this.ascensionPerks.appendChild(buildPerkChip(`锋芒 +${rankDef.flatBonusDmg}`, 'dmg'));
    }
    if (rankDef.physDmgReduce > 0) {
      this.ascensionPerks.appendChild(buildPerkChip(`物理减伤 -${rankDef.physDmgReduce}`, 'def'));
    }
    const postKillHeal = getEffectiveRankPostKillHeal(rankDef.rank, difficulty);
    if (postKillHeal > 0) {
      this.ascensionPerks.appendChild(buildPerkChip(`战后回血 +${postKillHeal}HP`, 'heal'));
    }

    this.ascensionBanner.classList.add('hidden');
    void this.ascensionBanner.offsetWidth;
    this.ascensionBanner.classList.remove('hidden');

    this.ascensionBannerTimer = window.setTimeout(() => {
      this.ascensionBanner?.classList.add('hidden');
      this.ascensionBannerTimer = null;
    }, 3450);
  }

  private updateGearSlot(
    itemId: ItemId | null,
    slotEl: HTMLElement | null,
    iconEl: HTMLImageElement | null,
    nameEl: HTMLElement | null,
    emptyText: string,
    statKey: 'atk' | 'def'
  ): void {
    if (!slotEl || !nameEl) return;
    if (!itemId) {
      slotEl.classList.add('empty');
      iconEl?.classList.add('hidden');
      nameEl.textContent = emptyText;
      return;
    }
    const def = this.items[itemId];
    slotEl.classList.remove('empty');
    if (iconEl) {
      iconEl.src = this.sprites.item(itemId);
      iconEl.classList.remove('hidden');
    }
    const bonus = def?.[statKey];
    nameEl.textContent = def
      ? `${def.name}${bonus ? `+${bonus}` : ''}`
      : itemId;
  }

  private updateStatEl(el: HTMLElement | null, value: number, prev?: number): void {
    if (!el) return;
    el.textContent = value.toLocaleString();
    if (prev !== undefined && prev !== value) {
      const cls = value > prev ? 'stat-flash-up' : 'stat-flash-down';
      el.classList.remove('stat-flash-up', 'stat-flash-down');
      // Force reflow so rapid consecutive changes still re-trigger smoothly
      void el.offsetWidth;
      el.classList.add(cls);
    }
  }

  public setStatusMessage(message: string, tone: StatusTone = 'info'): void {
    if (this.statusLogText) {
      this.statusLogText.textContent = message;
    }
    if (this.statusBar) {
      this.statusBar.dataset.tone = tone;
    }
  }

  public showFloorBanner(floor: number, title: string): void {
    if (!this.floorBanner || !this.floorBannerNum || !this.floorBannerTitle) return;
    // Don't interrupt an active Ascension Celebration banner
    if (this.ascensionBanner && !this.ascensionBanner.classList.contains('hidden')) {
      return;
    }
    if (this.floorBannerTimer !== null) {
      window.clearTimeout(this.floorBannerTimer);
      this.floorBannerTimer = null;
    }
    this.floorBannerNum.textContent = `FLOOR ${floor} · 第 ${floor} 层`;
    this.floorBannerTitle.textContent = title;
    this.floorBanner.classList.add('hidden');
    void this.floorBanner.offsetWidth;
    this.floorBanner.classList.remove('hidden');

    this.floorBannerTimer = window.setTimeout(() => {
      this.floorBanner?.classList.add('hidden');
      this.floorBannerTimer = null;
    }, 2150);
  }

  public showMonsterInspect(
    monster: MonsterDef,
    preview: CombatPreview,
    hasMonsterBook: boolean
  ): void {
    if (
      !this.inspectToast ||
      !this.inspectSprite ||
      !this.inspectName ||
      !this.inspectDmg ||
      !this.inspectStats ||
      !this.inspectTip
    ) {
      return;
    }

    const eff = getEffectiveMonster(monster, preview.difficulty);
    this.lastInspectedMonsterId = monster.id;
    this.inspectSprite.src = this.sprites.monster(monster.id);
    this.inspectSprite.classList.toggle('hd-sprite', Boolean(this.sprites.hasHd?.(monster.id)));
    this.inspectName.textContent = monster.name;

    this.inspectDmg.textContent = formatDamageLabel(preview);
    this.inspectDmg.className = `dmg-pill tabular ${severityToClass(preview.severity)}`;

    const extras: string[] = [];
    if (preview.hasFirstHitBurst) extras.push(`居合首击 ${preview.firstHitDamage}`);
    if (preview.thornsDamage > 0) extras.push(`反伤 -${preview.thornsDamage}`);
    if (preview.isArmorPierce) extras.push('破甲50%防');
    if (eff.auraDamage && eff.auraDamage > 0) extras.push(`领域 -${eff.auraDamage}`);
    if (preview.magicMitigated > 0) extras.push(`魔抗 -${preview.magicMitigated}`);
    if (preview.canWin && preview.killLeechHeal > 0) {
      extras.push(`斩杀吸血 +${preview.killLeechHeal}`);
    }
    const extraPrefix = extras.length > 0 ? ` · ${extras.join(' · ')}` : '';

    this.inspectStats.textContent =
      `生命 ${eff.hp} · 攻 ${eff.atk} · 防 ${eff.def} · 金 ${eff.gold} · 经 ${eff.exp}${extraPrefix}`;

    const healSuffix =
      preview.canWin && preview.postKillHeal > 0
        ? `（战后回血 +${preview.postKillHeal}）`
        : '';

    let tip = '';
    if (preview.cannotBreakDef) {
      tip = `无法破防：至少再 +${preview.needAtkToBreak} 攻击方可破防`;
    } else if (!preview.canWin) {
      tip = `生命不足：还需 +${preview.needHpToSurvive} 生命，或先提升攻防`;
    } else if (preview.nextAtkThreshold) {
      tip = `临界提示：再 +${preview.nextAtkThreshold.needAtk} 攻可少打 1 回合，省 ${preview.nextAtkThreshold.savedHp} 血${healSuffix}`;
    } else if (preview.nextDefThreshold) {
      const defKind = monster.traits.includes('magic')
        ? '魔抗提示'
        : preview.isArmorPierce
          ? '破甲减伤'
          : '减伤提示';
      tip = `${defKind}：再 +${preview.nextDefThreshold.needDef} 防可省 ${preview.nextDefThreshold.savedHp} 血${healSuffix}`;
    } else if (preview.damage === 0) {
      tip = `已可无伤击杀，可直接上前迎战。${healSuffix}`;
    } else {
      tip = `预计 ${preview.rounds} 回合击败。${healSuffix}`;
    }
    this.inspectTip.textContent = tip;

    if (this.btnInspectBook) {
      this.btnInspectBook.classList.toggle('hidden', !hasMonsterBook);
    }

    this.inspectToast.classList.remove('hidden');

    if (this.inspectTimer !== null) {
      window.clearTimeout(this.inspectTimer);
    }
    this.inspectTimer = window.setTimeout(() => {
      this.hideInspect();
    }, 5500);
  }

  public hideInspect(): void {
    if (this.inspectTimer !== null) {
      window.clearTimeout(this.inspectTimer);
      this.inspectTimer = null;
    }
    this.lastInspectedMonsterId = null;
    this.inspectToast?.classList.add('hidden');
  }

  /** Called once inline HD-2D WebP atlases finish decoding so visible HUD portraits upgrade immediately. */
  public refreshHdSprites(state: GameState): void {
    const heroClass: HeroClassId = state.player.heroClass ?? DEFAULT_HERO_CLASS;
    const progress = getNextHeroRankProgress(state.player);
    const rank = progress.currentRank;

    this.lastHeroKey = `${heroClass}|${state.playerFacing}|${rank}`;
    if (this.hudHeroSprite) {
      this.hudHeroSprite.src = this.sprites.hero(state.playerFacing, rank, heroClass);
      const isHd = Boolean(this.sprites.hasHd?.(`hero_${state.playerFacing}`, rank, heroClass));
      this.hudHeroSprite.classList.toggle('hd-sprite', isHd);
    }

    if (
      this.lastInspectedMonsterId &&
      this.inspectSprite &&
      this.inspectToast &&
      !this.inspectToast.classList.contains('hidden')
    ) {
      this.inspectSprite.src = this.sprites.monster(this.lastInspectedMonsterId);
      this.inspectSprite.classList.toggle(
        'hd-sprite',
        Boolean(this.sprites.hasHd?.(this.lastInspectedMonsterId))
      );
    }
  }
}
