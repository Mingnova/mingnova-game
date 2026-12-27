/**
 * 《微光魔塔》(Tower of Ember) v4 — Unified 50-Floor Content Registry
 */

import type { FloorData, GameContent } from '../../core/types';
import { DIALOGUES, ENDINGS } from '../dialogues';
import { INITIAL_PLAYER, ITEMS, NPCS, SHOPS } from '../items';
import { MONSTERS } from '../monsters';
import { ACT1_FLOORS } from './act1';
import { ACT2_FLOORS } from './act2';
import { ACT3_FLOORS } from './act3';
import { ACT4_FLOORS } from './act4';
import { ACT5_FLOORS } from './act5';

export const FLOORS: FloorData[] = [
  ...ACT1_FLOORS,
  ...ACT2_FLOORS,
  ...ACT3_FLOORS,
  ...ACT4_FLOORS,
  ...ACT5_FLOORS,
];

export const FLOOR_MAP: Record<number, FloorData> = Object.fromEntries(
  FLOORS.map((f) => [f.floor, f]),
);

function countFairSecrets(floors: FloorData[]): number {
  const secretIds = new Set<string>();
  for (const floorData of floors) {
    for (let y = 0; y < floorData.grid.length; y++) {
      for (let x = 0; x < floorData.grid[y].length; x++) {
        const cell = floorData.grid[y][x];
        if (cell.tile === 'wall_cracked') {
          secretIds.add(cell.secretId ?? `${floorData.floor}:${x},${y}`);
        }
      }
    }
  }
  return secretIds.size;
}

export const TOTAL_SECRETS: number = countFairSecrets(FLOORS);

export const GAME_CONTENT: GameContent = {
  floors: FLOORS,
  monsters: MONSTERS,
  items: ITEMS,
  shops: SHOPS,
  dialogues: DIALOGUES,
  npcs: NPCS,
  initialPlayer: INITIAL_PLAYER,
  startFloor: 1,
};

export {
  ACT1_FLOORS,
  ACT2_FLOORS,
  ACT3_FLOORS,
  ACT4_FLOORS,
  ACT5_FLOORS,
  DIALOGUES,
  ENDINGS,
  INITIAL_PLAYER,
  ITEMS,
  MONSTERS,
  NPCS,
  SHOPS,
};
