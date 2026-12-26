/**
 * 《微光魔塔》(Tower of Ember) — Application Entry Point & Orchestrator
 * Wires GameEngine, enlarged 1056×1056 CanvasRenderer, 5-Track BGM SoundEngine,
 * HudController, ModalManager (3-Class Selector + Boss Cinema),
 * throttled Arrow/WASD hold-to-walk keyboard controls, and Canvas tap/click interactions.
 */

import { GameEngine } from './core/gameEngine';
import {
  DEFAULT_HERO_CLASS,
  computeHeroLevel,
  getHeroClassDef,
  type BgmTrack,
  type Direction,
  type EndingResult,
  type GameEvent,
  type GameState,
  type HeroClassId,
  type HeroRank,
  type ItemId,
  type MonsterId,
  type NpcId,
  type SaveSlotId,
} from './core/types';
import { ENDINGS, GAME_CONTENT, ITEMS, MONSTERS, NPCS } from './data/floors';
import { soundEngine } from './render/audio';
import {
  CanvasRenderer,
  renderHeroAura,
  renderRankSlashEffect,
} from './render/canvasRenderer';
import {
  defaultSpriteAtlas,
  renderSpriteToDataURL,
} from './render/pixelSprites';
import { HudController, type SpriteUrlProvider, type StatusTone } from './ui/hud';
import { ModalManager } from './ui/modals';

const HOLD_REPEAT_MS = 120;
const MIN_STEP_GAP_MS = 85;

function enrichEnding(result: EndingResult): EndingResult {
  const rich = ENDINGS[result.endingId];
  if (!rich) return result;
  return {
    ...result,
    title: rich.title || result.title,
    epilogue: rich.epilogue || result.epilogue,
  };
}

function resolveBgmTrack(state: GameState): BgmTrack {
  if (state.ending) return 'victory';
  const theme = state.floors[state.floor]?.theme;
  if (theme === 'act1' || theme === 'act2' || theme === 'act3') {
    return theme;
  }
  if (state.floor <= 7) return 'act1';
  if (state.floor <= 14) return 'act2';
  return 'act3';
}

function dirDelta(dir: Direction): { dx: number; dy: number } {
  switch (dir) {
    case 'up':
      return { dx: 0, dy: -1 };
    case 'down':
      return { dx: 0, dy: 1 };
    case 'left':
      return { dx: -1, dy: 0 };
    case 'right':
      return { dx: 1, dy: 0 };
  }
}

function createSpriteProvider(): SpriteUrlProvider {
  return {
    hero(
      dir: Direction = 'down',
      rank: HeroRank = 0,
      heroClass: HeroClassId = DEFAULT_HERO_CLASS
    ): string {
      return renderSpriteToDataURL(`hero_${dir}`, {
        gearTier: rank,
        heroClass,
        size: 72,
      });
    },
    item(id: ItemId): string {
      return renderSpriteToDataURL(id, { size: 32 });
    },
    monster(id: MonsterId): string {
      return renderSpriteToDataURL(id, { size: 48 });
    },
    npc(id: NpcId): string {
      return renderSpriteToDataURL(id, { size: 48 });
    },
  };
}

function keyToDirection(ev: KeyboardEvent): Direction | null {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return null;
  switch (ev.key) {
    case 'ArrowUp':
    case 'w':
    case 'W':
      return 'up';
    case 'ArrowDown':
    case 's':
    case 'S':
      // Shift+S is reserved as an alternate shortcut for Save/Load
      if (ev.shiftKey && (ev.key === 's' || ev.key === 'S')) return null;
      return 'down';
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return 'left';
    case 'ArrowRight':
    case 'd':
    case 'D':
      return 'right';
    default:
      return null;
  }
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Tower of Ember: missing #game-canvas element');
  }

  const engine = new GameEngine(GAME_CONTENT, {
    autoSaveOnFloorChange: true,
    maxUndoSteps: 20,
  });

  // Omit tileSize so CanvasRenderer uses its upgraded default tileSize = 96 (1056×1056 logical)
  const renderer = new CanvasRenderer(canvas, {
    showDamageBadges: true,
    monsters: MONSTERS,
    getCombatPreview: (monsterId) => engine.getCombatPreview(monsterId),
  });

  const sprites = createSpriteProvider();

  // Keyboard hold-to-walk state
  const heldDirs: Direction[] = [];
  let moveRepeatTimer: number | null = null;
  let lastMoveTime = 0;

  const stopKeyboardHold = (): void => {
    heldDirs.length = 0;
    if (moveRepeatTimer !== null) {
      window.clearInterval(moveRepeatTimer);
      moveRepeatTimer = null;
    }
  };

  let hud!: HudController;
  let modals!: ModalManager;

  const syncHud = (state: GameState): void => {
    hud.update(state, {
      canUndo: engine.canUndo(),
      showDamage: renderer.getShowDamageBadges(),
      muted: soundEngine.isMuted(),
      bgmMuted: soundEngine.isBgmMuted(),
      holyWaterHeal: engine.getHolyWaterHealAmount(),
    });
  };

  const syncBgmForState = (state: GameState): void => {
    if (modals.isBossCinemaOpen()) return;
    soundEngine.playBgm(resolveBgmTrack(state));
  };

  const canActInDungeon = (): boolean => {
    return !modals.isTitleOpen() && !modals.isAnyModalOpen();
  };

  const performMove = (dir: Direction): boolean => {
    if (!canActInDungeon()) return false;
    lastMoveTime = performance.now();

    // Intercept winnable Boss encounters to play the dramatic 3-phase Boss Clash Cinema
    const state = engine.getState();
    const { dx, dy } = dirDelta(dir);
    const targetCell = engine.getCell(state.playerPos.x + dx, state.playerPos.y + dy);
    if (targetCell?.monsterId) {
      const monster = MONSTERS[targetCell.monsterId];
      if (monster && monster.tags.includes('boss')) {
        const preview = engine.getCombatPreview(monster.id);
        if (preview.canWin) {
          stopKeyboardHold();
          hud.stopDpadRepeat();
          hud.hideInspect();

          const transcript = engine.getBossBattleTranscript(monster.id);
          const heroClass = engine.getHeroClass();
          const heroRank = engine.getHeroRank();
          const heroLevel = computeHeroLevel(state.player);

          soundEngine.playBgm('boss');
          soundEngine.playBossIntro();

          modals.openBossCinema({
            floor: state.floor,
            monster,
            heroClass,
            heroRank,
            heroLevel,
            transcript,
            onComplete: () => {
              engine.move(dir);
              syncBgmForState(engine.getState());
            },
          });
          return false;
        }
      }
    }

    const res = engine.move(dir);
    // Stop auto-repeat if we bumped into a wall, locked door, fatal monster, or opened a modal
    if (!res.ok || modals.isAnyModalOpen()) {
      stopKeyboardHold();
      hud.stopDpadRepeat();
    }
    return res.ok;
  };

  const toggleMonsterBook = (): void => {
    if (modals.isTitleOpen() || modals.isBossCinemaOpen()) return;
    if (modals.getActiveModal() === 'monster_book') {
      modals.requestClose();
      return;
    }
    if (modals.isAnyModalOpen()) return;
    const state = engine.getState();
    if (!state.player.hasMonsterBook) {
      soundEngine.playBlocked();
      hud.setStatusMessage('尚未获得【怪物手册】，先与 1F 守塔仙灵交谈吧！', 'warn');
      return;
    }
    stopKeyboardHold();
    hud.hideInspect();
    soundEngine.playSelect();
    modals.openMonsterBook();
  };

  const toggleTeleporter = (): void => {
    if (modals.isTitleOpen() || modals.isBossCinemaOpen()) return;
    if (modals.getActiveModal() === 'teleporter') {
      modals.requestClose();
      return;
    }
    if (modals.isAnyModalOpen()) return;
    const state = engine.getState();
    if (!state.player.hasTeleporter) {
      soundEngine.playBlocked();
      hud.setStatusMessage('尚未获得【楼层传送器】，继续探索 2F 寻找风之罗盘！', 'warn');
      return;
    }
    stopKeyboardHold();
    hud.hideInspect();
    soundEngine.playSelect();
    modals.openTeleporter();
  };

  const toggleSaveModal = (): void => {
    if (modals.isTitleOpen() || modals.isBossCinemaOpen()) return;
    if (modals.getActiveModal() === 'save') {
      modals.requestClose();
      return;
    }
    if (modals.isAnyModalOpen()) return;
    stopKeyboardHold();
    hud.hideInspect();
    soundEngine.playSelect();
    modals.openSaveModal();
  };

  const handleUsePickaxe = (): void => {
    if (!canActInDungeon()) return;
    stopKeyboardHold();
    hud.hideInspect();
    engine.usePickaxe();
  };

  const handleUseHolyWater = (): void => {
    if (!canActInDungeon()) return;
    stopKeyboardHold();
    hud.hideInspect();
    engine.useHolyWater();
  };

  const handleUndo = (): void => {
    if (modals.isTitleOpen() || modals.isBossCinemaOpen()) return;
    // Allow undo when no dialogue/shop/ending blocks, or close book/tp/save first
    const active = modals.getActiveModal();
    if (active === 'monster_book' || active === 'teleporter' || active === 'save') {
      modals.closeInternal();
    } else if (active !== null) {
      return;
    }
    stopKeyboardHold();
    hud.hideInspect();
    engine.undo();
  };

  const handleToggleDamageOverlay = (): void => {
    renderer.toggleDamageBadges();
    soundEngine.playSelect();
    const state = engine.getState();
    syncHud(state);
    hud.setStatusMessage(
      renderer.getShowDamageBadges() ? '已开启地图怪物实时显伤' : '已隐藏地图怪物显伤',
      'info'
    );
  };

  const handleToggleSound = (): void => {
    soundEngine.toggleMute();
    if (!soundEngine.isMuted()) {
      soundEngine.playSelect();
    }
    syncHud(engine.getState());
  };

  const handleToggleBgm = (): void => {
    const nowMuted = soundEngine.toggleBgmMute();
    if (!nowMuted && !modals.isTitleOpen()) {
      if (modals.isBossCinemaOpen()) {
        soundEngine.playBgm('boss');
      } else {
        syncBgmForState(engine.getState());
      }
    }
    soundEngine.playSelect();
    syncHud(engine.getState());
    hud.setStatusMessage(
      nowMuted ? '已静音背景音乐 (BGM)' : '已开启复古背景音乐 (BGM)',
      'info'
    );
  };

  hud = new HudController(sprites, ITEMS, {
    onMove: (dir) => {
      performMove(dir);
    },
    onOpenMonsterBook: toggleMonsterBook,
    onOpenTeleporter: toggleTeleporter,
    onUsePickaxe: handleUsePickaxe,
    onUseHolyWater: handleUseHolyWater,
    onUndo: handleUndo,
    onOpenSave: toggleSaveModal,
    onToggleDamageOverlay: handleToggleDamageOverlay,
    onToggleSound: handleToggleSound,
    onToggleBgm: handleToggleBgm,
  });

  modals = new ModalManager(sprites, {
    getState: () => engine.getState(),
    getFloorMonsters: () => engine.getCurrentFloorMonsters(),
    getDialogue: (id) => GAME_CONTENT.dialogues[id],
    getShop: (id) => GAME_CONTENT.shops[id],
    getEffectiveShopOption: (shopId, optionId) =>
      engine.getEffectiveShopOption(shopId, optionId),
    getItems: () => ITEMS,
    getSaveSlots: () => engine.listSaveSlots(),
    onStartNewGame: (heroClass: HeroClassId) => {
      stopKeyboardHold();
      hud.hideInspect();
      engine.startNewGame(heroClass);
      const s = engine.getState();
      const cls = getHeroClassDef(heroClass);
      syncBgmForState(s);
      hud.showFloorBanner(s.floor, s.floors[s.floor]?.title ?? '微光入口');
      hud.setStatusMessage(
        `【${cls.name}】踏入微光魔塔 1F，先与前方的守塔仙灵交谈吧！`,
        'info'
      );
    },
    onContinueGame: (slotId: SaveSlotId) => {
      stopKeyboardHold();
      hud.hideInspect();
      const res = engine.loadFromSlot(slotId);
      if (!res.ok) {
        engine.startNewGame(modals.getSelectedClass());
      }
      syncBgmForState(engine.getState());
    },
    onTeleport: (floor: number) => {
      stopKeyboardHold();
      hud.hideInspect();
      engine.teleportTo(floor);
    },
    onShopBuy: (shopId: string, optionId: string) => {
      const res = engine.buyShopOption(shopId, optionId);
      return { ok: res.ok, message: res.message };
    },
    onShopClose: () => {
      engine.closeShop();
    },
    onDialogueComplete: () => {
      engine.advanceDialogue();
    },
    onDialogueChoice: (choiceId: string) => {
      engine.chooseDialogueOption(choiceId);
    },
    onSaveSlot: (slotId: SaveSlotId) => {
      return engine.saveToSlot(slotId);
    },
    onLoadSlot: (slotId: SaveSlotId) => {
      const res = engine.loadFromSlot(slotId);
      if (res.ok) {
        syncBgmForState(engine.getState());
      }
      return res.ok;
    },
    onPlaySelect: () => {
      soundEngine.playSelect();
    },
    onPlayHit: (rank: HeroRank) => {
      soundEngine.playHit(rank);
    },
    onPlayBossFinisher: () => {
      soundEngine.playBossFinisher();
    },
    renderCinemaHeroAura: (ctx, rank, timeMs, cx, cy, tileSize, heroClass) => {
      renderHeroAura(ctx, rank, timeMs, cx, cy, tileSize, heroClass);
    },
    renderCinemaSlash: (ctx, rank, progress, cx, cy, tileSize, angle, heroClass) => {
      renderRankSlashEffect(ctx, rank, progress, cx, cy, tileSize, angle, heroClass);
    },
    getHeroSpriteCanvas: (dir, rank, heroClass, frame) => {
      const f: 0 | 1 = frame % 2 === 0 ? 0 : 1;
      return defaultSpriteAtlas.getCanvas(`hero_${dir}`, 'act1', f, rank, heroClass);
    },
    getMonsterSpriteCanvas: (id, frame) => {
      const f: 0 | 1 = frame % 2 === 0 ? 0 : 1;
      return defaultSpriteAtlas.getCanvas(id, 'act1', f);
    },
  });

  // Subscribe to all GameEngine updates & events
  engine.subscribe((state: GameState, events: GameEvent[]) => {
    renderer.setHeroClass(engine.getHeroClass());
    renderer.setHeroRank(engine.getHeroRank());
    renderer.setState(state);
    renderer.handleEvents(events, state);
    soundEngine.handleEvents(events);
    syncHud(state);

    let statusMsg: string | null = null;
    let statusTone: StatusTone = 'info';

    for (const ev of events) {
      switch (ev.type) {
        case 'move':
        case 'combat_win':
          hud.hideInspect();
          if (ev.type === 'combat_win') {
            statusMsg = state.lastMessage;
            statusTone = ev.damage === 0 ? 'good' : 'info';
          }
          break;
        case 'level_up':
          hud.pulseLevelUp();
          break;
        case 'rank_up':
          hud.showAscensionBanner(ev.rankDef);
          statusMsg = state.lastMessage;
          statusTone = 'good';
          break;
        case 'combat_blocked':
          statusMsg = ev.message;
          statusTone = 'danger';
          break;
        case 'door_locked':
          statusMsg = ev.message;
          statusTone = 'warn';
          break;
        case 'pickup':
          statusMsg = ev.message;
          statusTone = 'good';
          break;
        case 'secret_revealed':
          statusMsg = state.lastMessage;
          statusTone = 'good';
          break;
        case 'floor_change':
          hud.hideInspect();
          syncBgmForState(state);
          hud.showFloorBanner(
            ev.toFloor,
            state.floors[ev.toFloor]?.title ?? `第 ${ev.toFloor} 层`
          );
          statusMsg = state.lastMessage;
          statusTone = 'info';
          break;
        case 'dialogue_close':
          modals.closeInternal();
          break;
        case 'dialogue_open':
          stopKeyboardHold();
          hud.stopDpadRepeat();
          hud.hideInspect();
          modals.openDialogue(ev.dialogue.id);
          break;
        case 'shop_open':
          stopKeyboardHold();
          hud.stopDpadRepeat();
          hud.hideInspect();
          modals.openShop(ev.shop.id);
          break;
        case 'shop_close':
          modals.closeInternal();
          break;
        case 'shop_buy':
          modals.refreshShopIfOpen();
          statusMsg = state.lastMessage;
          statusTone = 'good';
          break;
        case 'ending_reached':
          stopKeyboardHold();
          hud.stopDpadRepeat();
          hud.hideInspect();
          soundEngine.playBgm('victory');
          modals.openEnding(enrichEnding(ev.result));
          statusMsg = state.lastMessage;
          statusTone = 'good';
          break;
        case 'save_loaded':
        case 'undo': {
          hud.hideInspect();
          syncBgmForState(state);
          if (state.ending) {
            modals.openEnding(enrichEnding(state.ending));
          } else if (state.activeDialogueId) {
            modals.openDialogue(state.activeDialogueId);
          } else if (state.activeShopId) {
            modals.openShop(state.activeShopId);
          } else if (modals.isAnyModalOpen()) {
            modals.closeInternal();
          }
          if (ev.type === 'save_loaded') {
            hud.showFloorBanner(
              state.floor,
              state.floors[state.floor]?.title ?? `第 ${state.floor} 层`
            );
          }
          break;
        }
        case 'toast':
          statusMsg = ev.message;
          statusTone =
            ev.tone === 'success'
              ? 'good'
              : ev.tone === 'warn'
                ? 'warn'
                : ev.tone === 'danger'
                  ? 'danger'
                  : 'info';
          break;
        default:
          break;
      }
    }

    if (statusMsg) {
      hud.setStatusMessage(statusMsg, statusTone);
    }
  });

  // =========================================================================
  // Keyboard Controls (Boss Cinema Skip, Title Class Cycling, Arrows/WASD + Hotkeys)
  // =========================================================================
  const ensureMoveLoop = (): void => {
    if (moveRepeatTimer !== null) return;
    moveRepeatTimer = window.setInterval(() => {
      if (heldDirs.length === 0 || !canActInDungeon()) {
        stopKeyboardHold();
        return;
      }
      const dir = heldDirs[heldDirs.length - 1];
      if (performance.now() - lastMoveTime >= HOLD_REPEAT_MS - 10) {
        performMove(dir);
      }
    }, HOLD_REPEAT_MS);
  };

  window.addEventListener('keydown', (ev: KeyboardEvent) => {
    const key = ev.key;
    const lower = key.toLowerCase();

    // Highest priority: instant skip during Boss Cinema (Space / Enter / Escape)
    if (modals.isBossCinemaOpen()) {
      if (key === ' ' || key === 'Enter' || key === 'Escape') {
        ev.preventDefault();
        if (!ev.repeat) {
          modals.skipBossCinema();
        }
      }
      return;
    }

    // On Title Screen, allow Left/Right arrows to browse the 3 classes smoothly
    if (modals.isTitleOpen()) {
      if (!ev.repeat && (key === 'ArrowLeft' || lower === 'a')) {
        ev.preventDefault();
        modals.cycleSelectedClass(-1);
      } else if (!ev.repeat && (key === 'ArrowRight' || lower === 'd')) {
        ev.preventDefault();
        modals.cycleSelectedClass(1);
      }
      return;
    }

    // Ctrl+S / Cmd+S or Shift+S -> Save/Load modal (prevent browser Save dialog)
    if ((ev.ctrlKey || ev.metaKey) && lower === 's') {
      ev.preventDefault();
      toggleSaveModal();
      return;
    }
    if (ev.shiftKey && lower === 's' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      ev.preventDefault();
      toggleSaveModal();
      return;
    }

    // Escape closes active modal or inspect toast
    if (key === 'Escape') {
      ev.preventDefault();
      stopKeyboardHold();
      if (modals.isAnyModalOpen()) {
        modals.requestClose();
      } else {
        hud.hideInspect();
      }
      return;
    }

    // Enter / Space advances dialogue lines smoothly
    if ((key === 'Enter' || key === ' ') && modals.getActiveModal() === 'dialogue') {
      ev.preventDefault();
      if (!ev.repeat) {
        modals.handleConfirmKey();
      }
      return;
    }

    // Movement keys (Arrow keys / WASD) with smooth ~120ms hold-to-walk throttle
    const dir = keyToDirection(ev);
    if (dir) {
      ev.preventDefault();
      if (!canActInDungeon()) return;
      if (ev.repeat) return; // Handled smoothly by our custom throttle timer

      const existingIdx = heldDirs.indexOf(dir);
      if (existingIdx !== -1) heldDirs.splice(existingIdx, 1);
      heldDirs.push(dir);

      if (performance.now() - lastMoveTime >= MIN_STEP_GAP_MS) {
        const ok = performMove(dir);
        if (ok && heldDirs.length > 0) {
          ensureMoveLoop();
        }
      } else {
        ensureMoveLoop();
      }
      return;
    }

    if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;

    // Single-key hotkeys
    switch (lower) {
      case 'm':
        ev.preventDefault();
        toggleMonsterBook();
        break;
      case 'f':
        ev.preventDefault();
        toggleTeleporter();
        break;
      case 'z':
        ev.preventDefault();
        handleUndo();
        break;
      case 'l':
        ev.preventDefault();
        toggleSaveModal();
        break;
      case 'h':
        ev.preventDefault();
        handleUseHolyWater();
        break;
      case 'p':
        ev.preventDefault();
        handleUsePickaxe();
        break;
      case 'v':
        ev.preventDefault();
        handleToggleDamageOverlay();
        break;
      case 'b':
        ev.preventDefault();
        handleToggleBgm();
        break;
      default:
        if (key === 'Backspace') {
          ev.preventDefault();
          handleUndo();
        }
        break;
    }
  });

  window.addEventListener('keyup', (ev: KeyboardEvent) => {
    const dir = keyToDirection(ev);
    if (!dir) return;
    const idx = heldDirs.indexOf(dir);
    if (idx !== -1) {
      heldDirs.splice(idx, 1);
    }
    if (heldDirs.length === 0 && moveRepeatTimer !== null) {
      window.clearInterval(moveRepeatTimer);
      moveRepeatTimer = null;
    }
  });

  window.addEventListener('blur', () => {
    stopKeyboardHold();
    hud.stopDpadRepeat();
  });

  // =========================================================================
  // Canvas Pointer / Touch Interaction (Adjacent Move + Distant Inspect)
  // =========================================================================
  canvas.addEventListener('pointermove', (ev: PointerEvent) => {
    if (!canActInDungeon()) {
      renderer.setHoverTile(null);
      return;
    }
    renderer.setHoverTile(renderer.canvasPointToGrid(ev.clientX, ev.clientY));
  });

  canvas.addEventListener('pointerleave', () => {
    renderer.setHoverTile(null);
  });

  canvas.addEventListener('click', (ev: MouseEvent) => {
    if (!canActInDungeon()) return;
    const pos = renderer.canvasPointToGrid(ev.clientX, ev.clientY);
    if (!pos) return;

    const state = engine.getState();
    const dx = pos.x - state.playerPos.x;
    const dy = pos.y - state.playerPos.y;
    const dist = Math.abs(dx) + Math.abs(dy);

    // Tapping an adjacent cell moves or interacts directly in that direction
    if (dist === 1) {
      const dir: Direction =
        dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up';
      performMove(dir);
      return;
    }

    // Tapping a distant cell inspects monsters / items / NPCs cleanly
    const cell = engine.getCell(pos.x, pos.y);
    if (!cell) return;

    if (cell.monsterId) {
      const monster = MONSTERS[cell.monsterId];
      if (monster) {
        const preview = engine.getCombatPreview(cell.monsterId);
        soundEngine.playSelect();
        hud.showMonsterInspect(monster, preview, state.player.hasMonsterBook);
      }
      return;
    }

    if (cell.npcId) {
      const npc = NPCS[cell.npcId];
      hud.hideInspect();
      hud.setStatusMessage(
        `【${npc?.name ?? '旅人'}】：靠近相邻格即可交谈或交易`,
        'info'
      );
      return;
    }

    if (cell.itemId) {
      const item = ITEMS[cell.itemId];
      if (item) {
        hud.hideInspect();
        hud.setStatusMessage(`【${item.name}】：${item.description}`, 'info');
      }
      return;
    }

    if (cell.tile === 'wall_sealed') {
      hud.hideInspect();
      hud.setStatusMessage('封印裂纹墙：靠近后使用【破墙镐】(P) 即可击碎', 'info');
      return;
    }

    hud.hideInspect();
  });

  // =========================================================================
  // Initial Render & Title Screen Presentation
  // =========================================================================
  const initialState = engine.getState();
  renderer.setHeroClass(engine.getHeroClass());
  renderer.setHeroRank(engine.getHeroRank());
  renderer.setState(initialState);
  renderer.start();
  syncHud(initialState);
  modals.showTitle();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
