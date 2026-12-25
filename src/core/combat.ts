/**
 * 《微光魔塔》(Tower of Ember) — Deterministic Combat Math Engine
 * Zero UI/DOM dependencies; pure functions for combat preview, Hero Rank perks,
 * exact ATK/DEF threshold hints, and Holy Water scaling.
 */

import {
  HERO_RANKS,
  computeHeroLevel,
  computeHeroRank,
  getEquipTier,
  getHeroRankDef,
  getNextHeroRankProgress,
  type CombatPreview,
  type CombatSeverity,
  type HeroProgressionStats,
  type HeroRank,
  type HeroRankDef,
  type HeroRankProgress,
  type MonsterDef,
  type PlayerStats,
} from './types';

export {
  HERO_RANKS,
  computeHeroLevel,
  computeHeroRank,
  getEquipTier,
  getHeroRankDef,
  getNextHeroRankProgress,
};
export type { HeroProgressionStats, HeroRank, HeroRankDef, HeroRankProgress };

export type CombatPlayerStats = Pick<
  PlayerStats,
  'hp' | 'atk' | 'def' | 'hasSilverCross'
> &
  Partial<Pick<PlayerStats, 'sword' | 'shield'>>;

const DEFAULT_VAMPIRE_RATE = 0.25;

interface CoreDamageEval {
  cannotBreakDef: boolean;
  heroRank: HeroRank;
  appliedBonusDmg: number;
  appliedPhysReduce: number;
  playerDmgPerHit: number;
  monsterDmgPerHit: number;
  rounds: number;
  monsterHits: number;
  damage: number;
}

function evaluateCoreCombat(
  atk: number,
  def: number,
  sword: PlayerStats['sword'] | undefined,
  shield: PlayerStats['shield'] | undefined,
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
  const appliedPhysReduce = hasMagic ? 0 : rankDef.physDmgReduce;
  const monsterDmgPerHit = hasMagic
    ? Math.max(0, monster.atk)
    : Math.max(0, monster.atk - def - appliedPhysReduce);

  if (basePlayerDmg <= 0) {
    return {
      cannotBreakDef: true,
      heroRank,
      appliedBonusDmg: 0,
      appliedPhysReduce,
      playerDmgPerHit: 0,
      monsterDmgPerHit,
      rounds: Infinity,
      monsterHits: Infinity,
      damage: Infinity,
    };
  }

  const appliedBonusDmg = rankDef.flatBonusDmg;
  const playerDmgPerHit =
    (hasCrossBonus ? basePlayerDmg * 2 : basePlayerDmg) + appliedBonusDmg;
  const rounds = monster.hp > 0 ? Math.ceil(monster.hp / playerDmgPerHit) : 0;
  const baseHits =
    rounds === 0 ? 0 : hasFirstStrike ? rounds : Math.max(0, rounds - 1);
  const monsterHits = hasDoubleHit ? baseHits * 2 : baseHits;
  const turnDamage = monsterHits * monsterDmgPerHit;
  const damage = vampireDrain + turnDamage;

  return {
    cannotBreakDef: false,
    heroRank,
    appliedBonusDmg,
    appliedPhysReduce,
    playerDmgPerHit,
    monsterDmgPerHit,
    rounds,
    monsterHits,
    damage,
  };
}

/**
 * Computes exact deterministic combat outcome, Hero Rank perks, and ATK/DEF threshold hints.
 */
export function calculateCombatPreview(
  player: CombatPlayerStats,
  monster: MonsterDef,
): CombatPreview {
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
      heroRank: core.heroRank,
      hasCrossBonus,
      appliedBonusDmg: 0,
      appliedPhysReduce: core.appliedPhysReduce,
      postKillHeal: 0,
      netDamage: Infinity,
    };
  }

  const canWin = player.hp > core.damage;
  const needHpToSurvive = canWin ? 0 : Math.max(1, core.damage - player.hp + 1);
  const postKillHeal = canWin ? rankDef.postKillHeal : 0;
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
  // accounting accurately for flatBonusDmg, Silver Cross, and any crossed power rank boundary.
  let nextAtkThreshold: CombatPreview['nextAtkThreshold'] = null;
  if (core.rounds > 1 && core.monsterDmgPerHit > 0) {
    const minNewDmgPerHit = Math.ceil(monster.hp / (core.rounds - 1));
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

  // Next DEF threshold: for non-magic monsters dealing turn damage, exact HP saved by +1 DEF
  let nextDefThreshold: CombatPreview['nextDefThreshold'] = null;
  if (!hasMagic && core.monsterDmgPerHit > 0 && core.monsterHits > 0) {
    const simDef = evaluateCoreCombat(
      player.atk,
      player.def + 1,
      player.sword,
      player.shield,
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
    heroRank: core.heroRank,
    hasCrossBonus,
    appliedBonusDmg: core.appliedBonusDmg,
    appliedPhysReduce: core.appliedPhysReduce,
    postKillHeal,
    netDamage,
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
