/**
 * 《微光魔塔》(Tower of Ember) — Deterministic Combat Math Engine
 * Zero UI/DOM dependencies; pure functions for 3-class combat preview, Hero Rank perks,
 * exact ATK/DEF threshold hints, Holy Water scaling, and Boss battle transcripts.
 */

import {
  DEFAULT_HERO_CLASS,
  HERO_CLASSES,
  HERO_CLASS_LIST,
  HERO_RANKS,
  computeHeroLevel,
  computeHeroRank,
  getEquipTier,
  getHeroClassDef,
  getHeroRankDef,
  getNextHeroRankProgress,
  isValidHeroClass,
  type BossBattleStep,
  type BossBattleStepKind,
  type BossBattleTranscript,
  type CombatPreview,
  type CombatSeverity,
  type HeroClassDef,
  type HeroClassId,
  type HeroProgressionStats,
  type HeroRank,
  type HeroRankDef,
  type HeroRankProgress,
  type MonsterDef,
  type PlayerStats,
} from './types';

export {
  DEFAULT_HERO_CLASS,
  HERO_CLASSES,
  HERO_CLASS_LIST,
  HERO_RANKS,
  computeHeroLevel,
  computeHeroRank,
  getEquipTier,
  getHeroClassDef,
  getHeroRankDef,
  getNextHeroRankProgress,
  isValidHeroClass,
};
export type {
  BossBattleStep,
  BossBattleStepKind,
  BossBattleTranscript,
  HeroClassDef,
  HeroClassId,
  HeroProgressionStats,
  HeroRank,
  HeroRankDef,
  HeroRankProgress,
};

export type CombatPlayerStats = Pick<
  PlayerStats,
  'hp' | 'atk' | 'def' | 'hasSilverCross'
> &
  Partial<Pick<PlayerStats, 'heroClass' | 'sword' | 'shield'>>;

const DEFAULT_VAMPIRE_RATE = 0.25;

interface CoreDamageEval {
  cannotBreakDef: boolean;
  heroClass: HeroClassId;
  heroRank: HeroRank;
  appliedBonusDmg: number;
  appliedPhysReduce: number;
  magicMitigated: number;
  playerDmgPerHit: number;
  firstHitDamage: number;
  hasFirstHitBurst: boolean;
  monsterDmgPerHit: number;
  rounds: number;
  monsterHits: number;
  damage: number;
}

function computeFirstHitDamage(playerDmgPerHit: number, firstHitMult: number): number {
  if (playerDmgPerHit <= 0) return 0;
  return firstHitMult > 1
    ? Math.ceil(playerDmgPerHit * firstHitMult)
    : playerDmgPerHit;
}

function computeRoundsForDamage(
  monsterHp: number,
  playerDmgPerHit: number,
  firstHitDamage: number,
): number {
  if (monsterHp <= 0) return 0;
  if (monsterHp <= firstHitDamage) return 1;
  return 1 + Math.ceil((monsterHp - firstHitDamage) / playerDmgPerHit);
}

/**
 * Finds the exact smallest integer `playerDmgPerHit >= 1` that kills `monsterHp`
 * within `targetRounds >= 1`, accounting accurately for `firstHitMult` (ceil).
 */
function findMinDmgPerHitForRounds(
  monsterHp: number,
  targetRounds: number,
  firstHitMult: number,
): number {
  if (monsterHp <= 0 || targetRounds <= 0) return 1;
  if (firstHitMult <= 1) {
    return Math.ceil(monsterHp / targetRounds);
  }

  const effectiveFactor = targetRounds - 1 + firstHitMult;
  let d = Math.max(1, Math.floor(monsterHp / effectiveFactor) - 1);
  while (computeFirstHitDamage(d, firstHitMult) + (targetRounds - 1) * d < monsterHp) {
    d += 1;
  }
  return d;
}

function evaluateCoreCombat(
  atk: number,
  def: number,
  sword: PlayerStats['sword'] | undefined,
  shield: PlayerStats['shield'] | undefined,
  cls: HeroClassDef,
  vampireDrain: number,
  hasCrossBonus: boolean,
  hasFirstStrike: boolean,
  hasDoubleHit: boolean,
  hasMagic: boolean,
  monster: MonsterDef,
): CoreDamageEval {
  const heroRank = computeHeroRank({ atk, def, sword, shield });
  const rankDef = HERO_RANKS[heroRank];
  const basePlayerDmg = Math.max(0, atk - monster.def);

  const magicMitigated =
    hasMagic && cls.magicDefRatio > 0 ? Math.floor(def * cls.magicDefRatio) : 0;
  const appliedPhysReduce = hasMagic
    ? 0
    : rankDef.physDmgReduce + cls.extraPhysReduce;
  const monsterDmgPerHit = hasMagic
    ? Math.max(0, monster.atk - magicMitigated)
    : Math.max(0, monster.atk - def - appliedPhysReduce);

  if (basePlayerDmg <= 0) {
    return {
      cannotBreakDef: true,
      heroClass: cls.id,
      heroRank,
      appliedBonusDmg: 0,
      appliedPhysReduce,
      magicMitigated,
      playerDmgPerHit: 0,
      firstHitDamage: 0,
      hasFirstHitBurst: false,
      monsterDmgPerHit,
      rounds: Infinity,
      monsterHits: Infinity,
      damage: Infinity,
    };
  }

  const appliedBonusDmg = rankDef.flatBonusDmg;
  const playerDmgPerHit =
    (hasCrossBonus ? basePlayerDmg * 2 : basePlayerDmg) + appliedBonusDmg;
  const firstHitDamage = computeFirstHitDamage(playerDmgPerHit, cls.firstHitMult);
  const hasFirstHitBurst = firstHitDamage > playerDmgPerHit;
  const rounds = computeRoundsForDamage(
    monster.hp,
    playerDmgPerHit,
    firstHitDamage,
  );
  const baseHits =
    rounds === 0 ? 0 : hasFirstStrike ? rounds : Math.max(0, rounds - 1);
  const monsterHits = hasDoubleHit ? baseHits * 2 : baseHits;
  const turnDamage = monsterHits * monsterDmgPerHit;
  const damage = vampireDrain + turnDamage;

  return {
    cannotBreakDef: false,
    heroClass: cls.id,
    heroRank,
    appliedBonusDmg,
    appliedPhysReduce,
    magicMitigated,
    playerDmgPerHit,
    firstHitDamage,
    hasFirstHitBurst,
    monsterDmgPerHit,
    rounds,
    monsterHits,
    damage,
  };
}

/**
 * Computes exact deterministic combat outcome, Hero Class + Hero Rank perks,
 * and exact ATK/DEF threshold hints.
 */
export function calculateCombatPreview(
  player: CombatPlayerStats,
  monster: MonsterDef,
): CombatPreview {
  const cls = getHeroClassDef(player.heroClass);
  const hasFirstStrike = monster.traits.includes('first_strike');
  const hasDoubleHit = monster.traits.includes('double_hit');
  const hasMagic = monster.traits.includes('magic');
  const hasVampire = monster.traits.includes('vampire');

  const hasCrossBonus =
    Boolean(player.hasSilverCross) &&
    (monster.tags.includes('undead') || monster.tags.includes('demon'));

  const vampireRate = hasVampire
    ? (monster.vampireRate ?? DEFAULT_VAMPIRE_RATE)
    : 0;
  const vampireDrain =
    hasVampire && player.hp > 0 ? Math.floor(player.hp * vampireRate) : 0;

  const core = evaluateCoreCombat(
    player.atk,
    player.def,
    player.sword,
    player.shield,
    cls,
    vampireDrain,
    hasCrossBonus,
    hasFirstStrike,
    hasDoubleHit,
    hasMagic,
    monster,
  );
  const rankDef = HERO_RANKS[core.heroRank];

  if (core.cannotBreakDef) {
    return {
      canWin: false,
      damage: Infinity,
      rounds: Infinity,
      playerDmgPerHit: 0,
      monsterDmgPerHit: core.monsterDmgPerHit,
      monsterHits: Infinity,
      vampireDrain,
      cannotBreakDef: true,
      needAtkToBreak: Math.max(1, monster.def - player.atk + 1),
      needHpToSurvive: Infinity,
      severity: 'fatal',
      nextAtkThreshold: null,
      nextDefThreshold: null,
      heroClass: cls.id,
      heroRank: core.heroRank,
      hasCrossBonus,
      appliedBonusDmg: 0,
      appliedPhysReduce: core.appliedPhysReduce,
      firstHitDamage: 0,
      hasFirstHitBurst: false,
      magicMitigated: core.magicMitigated,
      killLeechHeal: 0,
      postKillHeal: 0,
      netDamage: Infinity,
    };
  }

  const canWin = player.hp > core.damage;
  const needHpToSurvive = canWin ? 0 : Math.max(1, core.damage - player.hp + 1);
  const rankHeal = canWin
    ? Math.round(rankDef.postKillHeal * cls.postKillHealMult)
    : 0;
  const killLeechHeal =
    canWin && cls.killLeechRate > 0
      ? Math.round(monster.hp * cls.killLeechRate)
      : 0;
  const postKillHeal = canWin ? rankHeal + killLeechHeal : 0;
  const netDamage = core.damage - postKillHeal;

  let severity: CombatSeverity;
  if (!canWin) {
    severity = 'fatal';
  } else if (core.damage === 0) {
    severity = 'zero';
  } else if (core.damage < player.hp * 0.25) {
    severity = 'safe';
  } else if (core.damage < player.hp * 0.75) {
    severity = 'warn';
  } else {
    severity = 'danger';
  }

  // Next ATK threshold: minimum extra ATK to reduce rounds by >= 1 and save HP,
  // accounting accurately for firstHitMult, flatBonusDmg, Silver Cross, and crossed rank boundaries.
  let nextAtkThreshold: CombatPreview['nextAtkThreshold'] = null;
  if (core.rounds > 1 && core.monsterDmgPerHit > 0) {
    const minNewDmgPerHit = findMinDmgPerHitForRounds(
      monster.hp,
      core.rounds - 1,
      cls.firstHitMult,
    );
    const candidateDeltas = new Set<number>();

    const neededScaledBaseCurrent = Math.max(
      1,
      minNewDmgPerHit - rankDef.flatBonusDmg,
    );
    const newBaseDmgCurrent = hasCrossBonus
      ? Math.ceil(neededScaledBaseCurrent / 2)
      : neededScaledBaseCurrent;
    const sameRankDelta = monster.def + newBaseDmgCurrent - player.atk;
    if (sameRankDelta >= 1) {
      candidateDeltas.add(sameRankDelta);
    }

    // Also evaluate higher rank breakpoints in case rank flatBonusDmg lowers needAtk
    for (let r = core.heroRank + 1; r < HERO_RANKS.length; r++) {
      const nextRank = HERO_RANKS[r];
      const neededScaledForRank = Math.max(
        1,
        minNewDmgPerHit - nextRank.flatBonusDmg,
      );
      const baseForRank = hasCrossBonus
        ? Math.ceil(neededScaledForRank / 2)
        : neededScaledForRank;
      const minAtkForRank = Math.max(
        nextRank.requiredPower - player.def,
        monster.def + baseForRank,
      );
      const deltaForRank = minAtkForRank - player.atk;
      if (deltaForRank >= 1) {
        candidateDeltas.add(deltaForRank);
      }
    }

    let bestNeedAtk = Infinity;
    let bestSavedHp = 0;

    for (const delta of candidateDeltas) {
      const sim = evaluateCoreCombat(
        player.atk + delta,
        player.def,
        player.sword,
        player.shield,
        cls,
        vampireDrain,
        hasCrossBonus,
        hasFirstStrike,
        hasDoubleHit,
        hasMagic,
        monster,
      );
      const savedHp = core.damage - sim.damage;
      if (sim.rounds < core.rounds && savedHp > 0 && delta < bestNeedAtk) {
        bestNeedAtk = delta;
        bestSavedHp = savedHp;
      }
    }

    if (Number.isFinite(bestNeedAtk) && bestSavedHp > 0) {
      nextAtkThreshold = { needAtk: bestNeedAtk, savedHp: bestSavedHp };
    }
  }

  // Next DEF threshold:
  // - Non-magic monsters: exact HP saved by +1 DEF
  // - Magic monsters when class has magicDefRatio > 0 (e.g. Arcanist 0.5):
  //   smallest d >= 1 increasing floor((def + d) * magicDefRatio) and its exact savedHp
  let nextDefThreshold: CombatPreview['nextDefThreshold'] = null;
  if (core.monsterDmgPerHit > 0 && core.monsterHits > 0) {
    if (!hasMagic) {
      const simDef = evaluateCoreCombat(
        player.atk,
        player.def + 1,
        player.sword,
        player.shield,
        cls,
        vampireDrain,
        hasCrossBonus,
        hasFirstStrike,
        hasDoubleHit,
        hasMagic,
        monster,
      );
      const savedHp = core.damage - simDef.damage;
      if (savedHp > 0) {
        nextDefThreshold = {
          needDef: 1,
          savedHp,
        };
      }
    } else if (cls.magicDefRatio > 0) {
      const targetMitigated = core.magicMitigated + 1;
      let d = Math.max(
        1,
        Math.ceil(targetMitigated / cls.magicDefRatio) - player.def,
      );
      while (
        d > 1 &&
        Math.floor((player.def + d - 1) * cls.magicDefRatio) > core.magicMitigated
      ) {
        d -= 1;
      }
      while (
        Math.floor((player.def + d) * cls.magicDefRatio) <= core.magicMitigated
      ) {
        d += 1;
      }
      const simDef = evaluateCoreCombat(
        player.atk,
        player.def + d,
        player.sword,
        player.shield,
        cls,
        vampireDrain,
        hasCrossBonus,
        hasFirstStrike,
        hasDoubleHit,
        hasMagic,
        monster,
      );
      const savedHp = core.damage - simDef.damage;
      if (savedHp > 0) {
        nextDefThreshold = {
          needDef: d,
          savedHp,
        };
      }
    }
  }

  return {
    canWin,
    damage: core.damage,
    rounds: core.rounds,
    playerDmgPerHit: core.playerDmgPerHit,
    monsterDmgPerHit: core.monsterDmgPerHit,
    monsterHits: core.monsterHits,
    vampireDrain,
    cannotBreakDef: false,
    needAtkToBreak: 0,
    needHpToSurvive,
    severity,
    nextAtkThreshold,
    nextDefThreshold,
    heroClass: cls.id,
    heroRank: core.heroRank,
    hasCrossBonus,
    appliedBonusDmg: core.appliedBonusDmg,
    appliedPhysReduce: core.appliedPhysReduce,
    firstHitDamage: core.firstHitDamage,
    hasFirstHitBurst: core.hasFirstHitBurst,
    magicMitigated: core.magicMitigated,
    killLeechHeal,
    postKillHeal,
    netDamage,
  };
}

/**
 * Builds an exact turn-by-turn battle transcript for Boss cinema playback and verification.
 * Satisfies exact single-HP arithmetic equivalence with `calculateCombatPreview`:
 *   - `finalHeroHpBeforeHeal === player.hp - preview.damage` (when finite)
 *   - `finalHeroHp === player.hp - preview.damage + preview.postKillHeal` (when canWin)
 *   - last hero finisher brings `bossHpAfter === 0` (when canWin & monster.hp > 0)
 */
export function buildBossBattleTranscript(
  player: CombatPlayerStats,
  monster: MonsterDef,
): BossBattleTranscript {
  const preview = calculateCombatPreview(player, monster);
  const cls = getHeroClassDef(player.heroClass);
  const rankDef = HERO_RANKS[preview.heroRank];
  const hasFirstStrike = monster.traits.includes('first_strike');
  const hasDoubleHit = monster.traits.includes('double_hit');
  const hasMagic = monster.traits.includes('magic');

  const rankHeal = preview.canWin
    ? Math.round(rankDef.postKillHeal * cls.postKillHealMult)
    : 0;
  const killLeechHeal = preview.killLeechHeal;
  const postKillHeal = preview.postKillHeal;

  let heroHp = player.hp;
  let bossHp = Math.max(0, monster.hp);
  const steps: BossBattleStep[] = [];
  let stepIndex = 0;

  const pushStep = (step: Omit<BossBattleStep, 'index'>): void => {
    stepIndex += 1;
    steps.push({ index: stepIndex, ...step });
  };

  if (preview.vampireDrain > 0) {
    heroHp -= preview.vampireDrain;
    pushStep({
      round: 0,
      actor: 'boss',
      kind: 'vampire_drain',
      damage: preview.vampireDrain,
      heroHpAfter: heroHp,
      bossHpAfter: bossHp,
    });
  }

  if (!preview.cannotBreakDef && preview.rounds > 0) {
    const doBossStrike = (round: number, isFirstStrike: boolean): void => {
      const hitCount = hasDoubleHit ? 2 : 1;
      const bossDmg = preview.monsterDmgPerHit * hitCount;
      heroHp -= bossDmg;
      pushStep({
        round,
        actor: 'boss',
        kind: 'boss_strike',
        damage: bossDmg,
        heroHpAfter: heroHp,
        bossHpAfter: bossHp,
        isFirstStrike: isFirstStrike || undefined,
        isDoubleHit: hasDoubleHit || undefined,
        hitCount,
        isMagic: hasMagic || undefined,
        magicMitigated:
          hasMagic && preview.magicMitigated > 0
            ? preview.magicMitigated
            : undefined,
      });
    };

    const doHeroStrike = (round: number): void => {
      const isFirstHit = round === 1 && preview.hasFirstHitBurst;
      const heroDmg =
        round === 1 ? preview.firstHitDamage : preview.playerDmgPerHit;
      bossHp = Math.max(0, bossHp - heroDmg);
      const isFinisher = bossHp === 0;
      pushStep({
        round,
        actor: 'hero',
        kind: 'hero_strike',
        damage: heroDmg,
        heroHpAfter: heroHp,
        bossHpAfter: bossHp,
        isFirstHitBurst: isFirstHit || undefined,
        isCrossBonus: preview.hasCrossBonus || undefined,
        hitCount: 1,
        isFinisher: isFinisher || undefined,
      });
    };

    for (let r = 1; r <= preview.rounds; r++) {
      if (hasFirstStrike) {
        doBossStrike(r, true);
        if (!preview.canWin && heroHp <= 0) break;
        doHeroStrike(r);
      } else {
        doHeroStrike(r);
        if (r < preview.rounds) {
          doBossStrike(r, false);
          if (!preview.canWin && heroHp <= 0) break;
        }
      }
    }
  }

  const finalHeroHpBeforeHeal = preview.cannotBreakDef
    ? heroHp
    : player.hp - preview.damage;
  const finalHeroHp = preview.canWin
    ? finalHeroHpBeforeHeal + postKillHeal
    : finalHeroHpBeforeHeal;

  return {
    monsterId: monster.id,
    monsterName: monster.name,
    heroClass: cls.id,
    heroRank: preview.heroRank,
    canWin: preview.canWin,
    initialHeroHp: player.hp,
    initialBossHp: Math.max(0, monster.hp),
    vampireDrain: preview.vampireDrain,
    rounds: preview.rounds,
    totalDamage: preview.damage,
    finalHeroHpBeforeHeal,
    rankHeal,
    killLeechHeal,
    postKillHeal,
    finalHeroHp,
    hasCrossBonus: preview.hasCrossBonus,
    hasFirstHitBurst: preview.hasFirstHitBurst,
    magicMitigated: preview.magicMitigated,
    steps,
  };
}

/**
 * Formats the short damage badge rendered over monsters on the map.
 */
export function formatDamageBadge(preview: CombatPreview): string {
  if (preview.cannotBreakDef) return '∞';
  if (!preview.canWin) return '💀';
  return String(preview.damage);
}

/**
 * Builds a clear, actionable Chinese tooltip when bumping an unwinnable monster.
 */
export function getCombatBlockedReason(
  preview: CombatPreview,
  monster: MonsterDef,
): string {
  if (preview.cannotBreakDef) {
    return `无法破防【${monster.name}】！至少还需 +${preview.needAtkToBreak} 攻击`;
  }
  return `战损过高！击败【${monster.name}】需承受 ${preview.damage} 伤害（还差 ${preview.needHpToSurvive} 生命）`;
}

/**
 * Computes Holy Water heal amount: max(600, (atk + def) * 6).
 */
export function calculateHolyWaterHeal(
  player: Pick<PlayerStats, 'atk' | 'def'>,
): number {
  return Math.max(600, (player.atk + player.def) * 6);
}
