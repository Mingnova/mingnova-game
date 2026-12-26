/**
 * Procedural 16x16 Retro Pixel-Art Sprite Engine for 《微光魔塔》(Tower of Ember).
 *
 * Features:
 * - Zero external image assets (100% procedural pixel-art matrices + curated dungeon palettes).
 * - Three distinct Act palettes (act1 Slate Grotto, act2 Basalt Corridor, act3 Obsidian Sanctum).
 * - 2-frame subtle idle animations for hero, monsters, NPCs, torches, lava, cracked shimmer, and stairs.
 * - Dynamic gear-tier tinting for the Hero Knight's blade, shield, and crest.
 * - Offscreen Canvas caching + `renderSpriteToDataURL()` helper for crisp pixel icons in UI/Monster Book.
 * - Headless-safe (Node/Vitest environments can inspect sprite coverage without DOM).
 */

import {
  DEFAULT_HERO_CLASS,
  type ActTheme,
  type BaseTileType,
  type Direction,
  type HeroClassId,
  type HeroRank,
  type ItemId,
  type MonsterId,
  type NpcId,
} from '../core/types';

export type {
  ActTheme,
  BaseTileType,
  Direction,
  HeroClassId,
  HeroRank,
  ItemId,
  MonsterId,
  NpcId,
};

export type HeroSpriteKey = `hero_${Direction}`;
export type SpriteKey = BaseTileType | ItemId | NpcId | MonsterId | HeroSpriteKey;

export type PixelGrid = readonly string[]; // 16x16 or 24x24 pixel matrix
export type Palette = Record<string, string>;
export type SpriteSize = 16 | 24;

export interface SpriteDefinition {
  frames: [PixelGrid, PixelGrid];
  palette: Palette;
  size?: SpriteSize;
  isBoss?: boolean;
}

export interface SpriteSpec {
  grid: PixelGrid;
  palette: Palette;
  size: SpriteSize;
  bgFill?: string;
  dotFill?: string;
}

export interface ActPaletteSet {
  floor: Palette;
  wall: Palette;
  cracked: Palette;
  sealed: Palette;
  torch: Palette;
  lava: Palette;
  voidBg: string;
  voidDot: string;
  torchLightColor: string;
  ambientTint: string;
  emberColor: string;
}

export const SPRITE_SIZE = 16;
export const HI_RES_SPRITE_SIZE = 24;

function mirrorGrid(grid: PixelGrid): PixelGrid {
  return grid.map((row) => row.split('').reverse().join(''));
}

// ============================================================================
// 1. THREE CURATED ACT DUNGEON PALETTES
// ============================================================================

export const ACT_PALETTES: Record<ActTheme, ActPaletteSet> = {
  // Act 1 (1F-7F 地牢石窟): cool damp slate-grey stone, mossy mortar, warm amber torchlight
  act1: {
    floor: {
      '.': '#262b33', // base slate flagstone
      a: '#2c323b', // slightly raised stone face
      b: '#20242c', // shaded flagstone edge
      m: '#191d23', // deep mortar groove
      h: '#38404b', // subtle corner bevel catchlight
      g: '#334535', // damp dungeon moss hint
    },
    wall: {
      o: '#15181e', // deepest mortar / border
      d: '#2c333d', // shaded stone lower face
      m: '#3d4653', // main brick stone
      l: '#515c6c', // sunlit/torchlit brick face
      h: '#6c798c', // crisp top brick bevel highlight
      g: '#425e43', // subtle damp moss fleck
      t: '#5a6677', // cap stone tint
    },
    cracked: {
      o: '#15181e',
      d: '#2c333d',
      m: '#3d4653',
      l: '#515c6c',
      h: '#6c798c',
      g: '#425e43',
      t: '#5a6677',
      c: '#111419', // hairline dark crack
      e: '#8fa1b5', // crisp torchlit crack lip
      s: '#ffe8a8', // fair subtle dust shimmer
    },
    sealed: {
      o: '#14171d',
      d: '#282e38',
      m: '#3a4250',
      l: '#535e70',
      h: '#748296',
      r: '#e5a43b', // carved rune glow (signals Pickaxe)
      R: '#fff0a6', // bright rune core
      c: '#101217', // deep fracture
      i: '#697480', // iron corner bracket
    },
    torch: {
      o: '#15181e',
      d: '#2c333d',
      m: '#3d4653',
      l: '#515c6c',
      h: '#6c798c',
      g: '#425e43',
      i: '#2a2a30', // wrought iron sconce
      I: '#5b5e69', // iron specular
      w: '#6e4527', // wooden torch handle
      f: '#e3551e', // flame outer amber-red
      F: '#ffab2e', // flame mid gold
      W: '#fff7c2', // flame white-hot core
    },
    lava: {
      o: '#2e1010',
      d: '#6e1b14',
      m: '#b83516',
      l: '#f06e1f',
      h: '#ffd14a',
      W: '#fff4a8',
    },
    voidBg: '#101216',
    voidDot: '#181c23',
    torchLightColor: 'rgba(255, 178, 76, 0.24)',
    ambientTint: 'rgba(18, 22, 30, 0.16)',
    emberColor: '#ffbe55',
  },

  // Act 2 (8F-14F 诅咒回廊): weathered dark basalt/indigo-charcoal bricks, ghostly cyan-teal braziers
  act2: {
    floor: {
      '.': '#1e222b', // weathered basalt
      a: '#252a36', // polished center
      b: '#181b23', // worn recess
      m: '#12151c', // mortar seam
      h: '#333b4a', // cool bevel glint
      g: '#293e46', // faint teal-slate patina
    },
    wall: {
      o: '#101218',
      d: '#232836',
      m: '#32394a',
      l: '#454f64',
      h: '#5f6c85',
      g: '#385866', // oxidized iron-teal patina
      t: '#4d5870',
    },
    cracked: {
      o: '#101218',
      d: '#232836',
      m: '#32394a',
      l: '#454f64',
      h: '#5f6c85',
      g: '#385866',
      t: '#4d5870',
      c: '#0b0d12',
      e: '#7ea4b8',
      s: '#a6fff4', // spectral cyan shimmer dust
    },
    sealed: {
      o: '#0e1117',
      d: '#212633',
      m: '#303747',
      l: '#485269',
      h: '#667491',
      r: '#38c7c2', // ghostly teal runic crack
      R: '#c4fffb',
      c: '#090b10',
      i: '#5c6a7d',
    },
    torch: {
      o: '#101218',
      d: '#232836',
      m: '#32394a',
      l: '#454f64',
      h: '#5f6c85',
      g: '#385866',
      i: '#1d222b',
      I: '#526075',
      w: '#3c4554',
      f: '#14868f', // spectral teal flame outer
      F: '#47e0d3', // cyan mid glow
      W: '#dcfffc', // pale ice-cyan core
    },
    lava: {
      o: '#210c14',
      d: '#4d1423',
      m: '#851e34',
      l: '#c9384a',
      h: '#f27979',
      W: '#ffd1d1',
    },
    voidBg: '#0c0e14',
    voidDot: '#151924',
    torchLightColor: 'rgba(84, 224, 214, 0.21)',
    ambientTint: 'rgba(14, 19, 30, 0.18)',
    emberColor: '#66f0e5',
  },

  // Act 3 (15F-21F 黑曜圣殿): volcanic obsidian tiles, burnished antique gold trim, molten ember cracks
  act3: {
    floor: {
      '.': '#1d191b', // volcanic obsidian slab
      a: '#252022', // buffed face
      b: '#171315', // dark shadow edge
      m: '#100d0f', // obsidian groove
      h: '#3b3235', // volcanic edge sheen
      g: '#6e5425', // subtle antique gold corner inlay
    },
    wall: {
      o: '#0e0b0d',
      d: '#241e21',
      m: '#342b2f',
      l: '#4a3d43',
      h: '#63535a',
      g: '#b88933', // burnished antique gold trim
      t: '#876222', // shaded gold filigree
    },
    cracked: {
      o: '#0e0b0d',
      d: '#241e21',
      m: '#342b2f',
      l: '#4a3d43',
      h: '#63535a',
      g: '#b88933',
      t: '#876222',
      c: '#0a0708',
      e: '#d99643',
      s: '#ffdf8c', // warm ember-gold dust shimmer
    },
    sealed: {
      o: '#0d0a0b',
      d: '#221c1f',
      m: '#33292e',
      l: '#4d3e45',
      h: '#6e5962',
      r: '#e85b2c', // molten crimson-amber rune fracture
      R: '#ffe285',
      c: '#080607',
      i: '#a87d2d',
    },
    torch: {
      o: '#0e0b0d',
      d: '#241e21',
      m: '#342b2f',
      l: '#4a3d43',
      h: '#63535a',
      g: '#b88933',
      i: '#291e1a',
      I: '#ba8c34',
      w: '#59331e',
      f: '#d93218', // blazing crimson-ember outer
      F: '#ff9624', // sanctuary amber mid
      W: '#fff4b0', // bright golden core
    },
    lava: {
      o: '#330c09',
      d: '#821c12',
      m: '#d14313',
      l: '#ff911e',
      h: '#ffdf5c',
      W: '#fff8c7',
    },
    voidBg: '#0b090a',
    voidDot: '#171214',
    torchLightColor: 'rgba(255, 138, 56, 0.25)',
    ambientTint: 'rgba(26, 14, 14, 0.15)',
    emberColor: '#ff9040',
  },
};

// ============================================================================
// 2. TILE PIXEL GRIDS (16x16)
// ============================================================================

const FLOOR_GRID: PixelGrid = [
  'mmmmmmmmmmmmmmmm',
  'mhaaaaabmhaaaaam',
  'ma.....bma....am',
  'ma..a..bma..a..m',
  'ma.....bma.....m',
  'ma.....bma..g..m',
  'mbbbbbbbmbbbbbbm',
  'mmmmmmmmmmmmmmmm',
  'mhaaaabmhaaaaaam',
  'ma....bma.....am',
  'ma.g..bma..a...m',
  'ma....bma......m',
  'ma....bma......m',
  'ma....bma.....am',
  'mbbbbbbmbbbbbbbm',
  'mmmmmmmmmmmmmmmm',
];

const WALL_GRID: PixelGrid = [
  'oooooooooooooooo',
  'ohhhhhhohhhhhhho',
  'ollllllollmllllo',
  'olmmmmmolmmmmmlo',
  'ommmmmmommmmmmmo',
  'omdddddomdddddmo',
  'ooooooooooooooog',
  'ohhhohhhhhhohhho',
  'ollmolllllmollmo',
  'ommmommmmmgommmo',
  'ommmommmmmmommmo',
  'odddoddddddodddo',
  'oooooooooooooooo',
  'ohhhhhhohhhhhhho',
  'otmmtmmotmmtmmto',
  'oddddddodddddddo',
];

// Subtle, fair jagged masonry hairline crack + quiet shimmer dust pixel (frame 1 pulses shimmer)
const WALL_CRACKED_F0: PixelGrid = [
  'oooooooooooooooo',
  'ohhhhhhohhhhhhho',
  'ollllllollmllllo',
  'olmmmmmolmclmmlo',
  'ommmmmmomccmmmmo',
  'omdddddomdcdddmo',
  'ooooooooceooooog',
  'ohhhohhhcchohhho',
  'ollmollcmcmollmo',
  'ommmomcmemgommmo',
  'ommmomcmmmmommmo',
  'odddodcddddodddo',
  'oooooooecooooooo',
  'ohhhhhhohchhhhho',
  'otmmtmmotmmtmmto',
  'oddddddodddddddo',
];

const WALL_CRACKED_F1: PixelGrid = [
  'oooooooooooooooo',
  'ohhhhhhohhhhhhho',
  'ollllllollmllllo',
  'olmmmmmolmclmmlo',
  'ommmmmmomcsmmmmo',
  'omdddddomdcdddmo',
  'ooooooooceooooog',
  'ohhhohhhcchohhho',
  'ollmollcmcmollmo',
  'ommmomcmemgommmo',
  'ommmomcsmmmommmo',
  'odddodcddddodddo',
  'oooooooecooooooo',
  'ohhhhhhohchhhhho',
  'otmmtmmotmmtmmto',
  'oddddddodddddddo',
];

// Heavy branching rune-cracked stone monolith clearly signaling Pickaxe target
const WALL_SEALED_F0: PixelGrid = [
  'oooooooooooooooo',
  'oiihhhhhhhhhhiio',
  'oihllmmcrrmllhio',
  'ohllmmcrRrcmmlho',
  'ohmmccrRccrcmlho',
  'ohmcrrRcccrmmlho',
  'ohmmcrRcrrcmmlho',
  'ohmmccrRRrccmlho',
  'ohmmmccrRrcmmlho',
  'ohmmcrrcrRccmlho',
  'ohmcrRcccrRrcmho',
  'ohmmccrmmcrRcmho',
  'ohddddmmmccrrmho',
  'oihdddddddccdhio',
  'oiiddddddddddiio',
  'oooooooooooooooo',
];

const WALL_SEALED_F1: PixelGrid = [
  'oooooooooooooooo',
  'oiihhhhhhhhhhiio',
  'oihllmmcrRmllhio',
  'ohllmmcrRRcmmlho',
  'ohmmccrRrcrcmlho',
  'ohmcrrRRccrmmlho',
  'ohmmcrRcrRcmmlho',
  'ohmmccrRRrccmlho',
  'ohmmmccrRRcmmlho',
  'ohmmcrRcrRccmlho',
  'ohmcrRRccrRrcmho',
  'ohmmccrmmcrRcmho',
  'ohddddmmmccrRmho',
  'oihdddddddccdhio',
  'oiiddddddddddiio',
  'oooooooooooooooo',
];

// Wall with animated flickering torch/brazier sconce
const TORCH_WALL_F0: PixelGrid = [
  'oooooooooooooooo',
  'ohhhhhhfohhhhhho',
  'olllllfFflmllllo',
  'olmmmfFWFmmmmlo ',
  'ommmmfFWFmmmmmmo',
  'omddddfFfdddddmo',
  'ooooooiIiiooooog',
  'ohhhohiIihhohhho',
  'ollmoliwiimollmo',
  'ommmomiwimgommmo',
  'ommmomiwimmommmo',
  'odddodiIiddodddo',
  'oooooooooooooooo',
  'ohhhhhhohhhhhhho',
  'olmmmmmommmmmmlo',
  'oddddddodddddddo',
].map((row) => row.trimEnd().padEnd(16, 'o'));

const TORCH_WALL_F1: PixelGrid = [
  'oooooooooooooooo',
  'ohhhhhhohfhhhhho',
  'ollllllfFfmllllo',
  'olmmmmfFWFmmmmlo',
  'ommmmfFWFmmmmmmo',
  'omddddfFfdddddmo',
  'ooooooiIiiooooog',
  'ohhhohiIihhohhho',
  'ollmoliwiimollmo',
  'ommmomiwimgommmo',
  'ommmomiwimmommmo',
  'odddodiIiddodddo',
  'oooooooooooooooo',
  'ohhhhhhohhhhhhho',
  'olmmmmmommmmmmlo',
  'oddddddodddddddo',
];

const LAVA_F0: PixelGrid = [
  'ddmmmmddmmmmmmdd',
  'dmmlhlmmmmlhlmmd',
  'mmlhWhlmmlhWhlmm',
  'mmmlhlmmmmlhlmmd',
  'dmmmmddmmmmmmmdd',
  'odddoodddmmmmddo',
  'ddmmmmmdmmlhlmmd',
  'mmlhlmmmmlhWhlmm',
  'mlhWhlmmmmlhlmmd',
  'mmlhlmmdmmmmmmdd',
  'dmmmmddooddddddo',
  'ooddddmmmmmmmmdd',
  'dmmmmmmlhlmmmlhd',
  'mmlhlmlhWhlmlhWl',
  'dmmmmmllhlmmmlhd',
  'ddmmmmddmmmmmmdd',
];

const LAVA_F1: PixelGrid = [
  'dmmmmddmmmmmmmdd',
  'mmlhlmmmmlhlmmmd',
  'mlhWhlmmlhWhlmmd',
  'mmlhlmmmmlhlmmdd',
  'mmmmddmmmmmmmddo',
  'dddoodddmmmmddod',
  'dmmmmmdmmlhlmmdd',
  'mlhlmmmmlhWhlmmd',
  'lhWhlmmmmlhlmmdd',
  'mlhlmmdmmmmmmddo',
  'mmmmddooddddddoo',
  'oddddmmmmmmmmddo',
  'mmmmmmlhlmmmlhdd',
  'mlhlmlhWhlmlhWlm',
  'mmmmmllhlmmmlhdd',
  'dmmmmddmmmmmmmdd',
];

// Doors
const DOOR_GRID: PixelGrid = [
  'oooooooooooooooo',
  'oBBBBBBBBBBBBBBo',
  'oBhhhhhhhhhhhhBo',
  'oBhddddddddddhBo',
  'oBhdrmmddmmrdhBo',
  'oBhdmmmddmmmdhBo',
  'oBhdmmmKKmmmdhBo',
  'oBhdmmKGGKmmdhBo',
  'oBhdmmKGGKmmdhBo',
  'oBhdmmmKKmmmdhBo',
  'oBhdmmmddmmmdhBo',
  'oBhdrmmddmmrdhBo',
  'oBhddddddddddhBo',
  'oBhBBBBBBBBBBhBo',
  'oBBBBBBBBBBBBBBo',
  'oooooooooooooooo',
];

const DOOR_SPECIAL_F0: PixelGrid = [
  'oooooooooooooooo',
  'oGGGGGGGGGGGGGGo',
  'oGhhIhhIhhIhhIGo',
  'oGdoIdoIdoIdoIGo',
  'oGdoIdoIdoIdoIGo',
  'oGdoIdRRRRdoIGGo',
  'oGdoIRsWWsRdoIGo',
  'oGdoIRWGGWRdoIGo',
  'oGdoIRWGGWRdoIGo',
  'oGdoIRsWWsRdoIGo',
  'oGdoIdRRRRdoIGGo',
  'oGdoIdoIdoIdoIGo',
  'oGdoIdoIdoIdoIGo',
  'oGhhIhhIhhIhhIGo',
  'oGGGGGGGGGGGGGGo',
  'oooooooooooooooo',
];

const DOOR_SPECIAL_F1: PixelGrid = [
  'oooooooooooooooo',
  'oGGGGGGGGGGGGGGo',
  'oGhhIhhIhhIhhIGo',
  'oGdoIdoIdoIdoIGo',
  'oGdoIdoIdoIdoIGo',
  'oGdoIdRRRRdoIGGo',
  'oGdoIRWssWRdoIGo',
  'oGdoIRsWWsRdoIGo',
  'oGdoIRsWWsRdoIGo',
  'oGdoIRWssWRdoIGo',
  'oGdoIdRRRRdoIGGo',
  'oGdoIdoIdoIdoIGo',
  'oGdoIdoIdoIdoIGo',
  'oGhhIhhIhhIhhIGo',
  'oGGGGGGGGGGGGGGo',
  'oooooooooooooooo',
];

const STAIRS_UP_F0: PixelGrid = [
  'oooooooooooooooo',
  'oSSooWWWWWWooSSo',
  'oSSoWGGGGGGWoSSo',
  'oSSoGGGGGGGGooSo',
  'oSSoGGhhhhGGooSo',
  'oSSohhhhhhhhoSSo',
  'oSSoddddddddoSSo',
  'oSShhhhhhhhhhSSo',
  'oSSmmmmmmmmmmSSo',
  'oSSddddddddddSSo',
  'oSChhhhhhhhhhCSo',
  'oSCmmmmmmmmmmCSo',
  'oSCddddddddddCSo',
  'oShhhhhhhhhhhhSo',
  'oSbbbbbbbbbbbbSo',
  'oooooooooooooooo',
];

const STAIRS_UP_F1: PixelGrid = [
  'oooooooooooooooo',
  'oSSooWGGWGGooSSo',
  'oSSoGWWWWWWGoSSo',
  'oSSoGGGGGGGGooSo',
  'oSSoGGhhhhGGooSo',
  'oSSohhhhhhhhoSSo',
  'oSSoddddddddoSSo',
  'oSShhhhhhhhhhSSo',
  'oSSmmmmmmmmmmSSo',
  'oSSddddddddddSSo',
  'oSChhhhhhhhhhCSo',
  'oSCmmmmmmmmmmCSo',
  'oSCddddddddddCSo',
  'oShhhhhhhhhhhhSo',
  'oSbbbbbbbbbbbbSo',
  'oooooooooooooooo',
];

const STAIRS_DOWN_F0: PixelGrid = [
  'oooooooooooooooo',
  'oShhhhhhhhhhhhSo',
  'oSmmmmmmmmmmmmSo',
  'oSCddddddddddCSo',
  'oSCmmmmmmmmmmCSo',
  'oSSddddddddddSSo',
  'oSSbbbbbbbbbbSSo',
  'oSSoddddddddoSSo',
  'oSSobbbbbbbboSSo',
  'oSSooooooooooSSo',
  'oSSoobbbbbbooSSo',
  'oSSoookkkkoooSSo',
  'oSSoookkkkoooSSo',
  'oSSoookkkkoooSSo',
  'oSSooooooooooSSo',
  'oooooooooooooooo',
];

const STAIRS_DOWN_F1: PixelGrid = [
  'oooooooooooooooo',
  'oShhhhhhhhhhhhSo',
  'oSmmmmmmmmmmmmSo',
  'oSCddddddddddCSo',
  'oSCmmmmmmmmmmCSo',
  'oSSddddddddddSSo',
  'oSSbbbbbbbbbbSSo',
  'oSSoddddddddoSSo',
  'oSSobbbbbbbboSSo',
  'oSSooooooooooSSo',
  'oSSoobbbbbbooSSo',
  'oSSoookkkkoooSSo',
  'oSSoookddkoooSSo',
  'oSSoookkkkoooSSo',
  'oSSooooooooooSSo',
  'oooooooooooooooo',
];

const DOOR_PALETTES: Record<'door_yellow' | 'door_blue' | 'door_red', Palette> = {
  door_yellow: {
    o: '#16110c',
    B: '#c9932c',
    h: '#f0c659',
    d: '#593d1c',
    m: '#7d5729',
    r: '#ffd978',
    K: '#ffe375',
    G: '#fff8c4',
  },
  door_blue: {
    o: '#0d1320',
    B: '#3876c4',
    h: '#6eb4ff',
    d: '#1d3252',
    m: '#2c4c7a',
    r: '#9ed0ff',
    K: '#59baff',
    G: '#d6f2ff',
  },
  door_red: {
    o: '#1a0b0e',
    B: '#b8323c',
    h: '#f0656e',
    d: '#4d171d',
    m: '#73232c',
    r: '#ff969e',
    K: '#ff4f5c',
    G: '#ffd9dc',
  },
};

const DOOR_SPECIAL_PALETTE: Palette = {
  o: '#100c0d',
  G: '#b88933',
  h: '#e8c066',
  I: '#5b6675',
  d: '#21262e',
  R: '#d9483b',
  s: '#ff9d42',
  W: '#fff0b3',
};

const STAIRS_PALETTE: Palette = {
  o: '#121014',
  S: '#6a6570',
  C: '#4d4854',
  h: '#9a939e',
  m: '#66606b',
  d: '#443f47',
  b: '#2b272e',
  k: '#17141a',
  G: '#f0c45d',
  W: '#fff4c2',
};

// ============================================================================
// 3. ITEM SPRITES (ALL 23 CANONICAL ItemId)
// ============================================================================

const KEY_F0: PixelGrid = [
  '................',
  '........oooo....',
  '.......oHHHHo...',
  '......oHMooMHo..',
  '......oHo..oMo..',
  '......oHMooMHo..',
  '.......oMMMMo...',
  '......ooMDo.....',
  '.....oHMo.......',
  '....oHMo........',
  '...oHMoo........',
  '..oHMoHo........',
  '..oMDoo.........',
  '...ooMDo........',
  '.....oo.........',
  '................',
];

const KEY_F1: PixelGrid = [
  '................',
  '........oooo....',
  '.......oWHHHo...',
  '......oHMooMHo..',
  '......oHo..oMo..',
  '......oHMooMHo..',
  '.......oMMMMo...',
  '......ooMDo.....',
  '.....oHMo.......',
  '....oHMo........',
  '...oHMoo........',
  '..oHMoHo........',
  '..oMDoo.........',
  '...ooMDo........',
  '.....oo.........',
  '................',
];

const POTION_SMALL_F0: PixelGrid = [
  '................',
  '......oooo......',
  '......oCCo......',
  '.....ooCCoo.....',
  '.....oGWWGo.....',
  '......oGGo......',
  '....oooGGooo....',
  '...oGLLLLLLGo...',
  '..oGLWLLLLDDGo..',
  '..oGLWLLLLDDGo..',
  '..oGLLLLLLDDGo..',
  '..oGLLDDDDDDGo..',
  '...oGDDDDDDGo...',
  '....oooooooo....',
  '................',
  '................',
];

const POTION_SMALL_F1: PixelGrid = [
  '................',
  '......oooo......',
  '......oCCo......',
  '.....ooCCoo.....',
  '.....oGWWGo.....',
  '......oGGo......',
  '....oooGGooo....',
  '...oGLLLLLLGo...',
  '..oGLLWLLLDDGo..',
  '..oGLWLLLLDDGo..',
  '..oGLLLLLWDDGo..',
  '..oGLLDDDDDDGo..',
  '...oGDDDDDDGo...',
  '....oooooooo....',
  '................',
  '................',
];

const POTION_BIG_F0: PixelGrid = [
  '......oooo......',
  '......oCCo......',
  '.....oYCCYo.....',
  '.....oYYYYo.....',
  '.....ooGGoo.....',
  '...oooGWWGooo...',
  '..oGYYLLLLYYGo..',
  '.oGLLWWLLLLDDGo.',
  '.oGLLWLLLLLDDGo.',
  '.oGLLLLLLLLDDGo.',
  '.oGLLLLLLDDDDGo.',
  '.oGYYDDDDDDYYGo.',
  '..oGDDDDDDDDGo..',
  '...ooYYYYYYoo...',
  '.....oooooo.....',
  '................',
];

const POTION_BIG_F1: PixelGrid = [
  '......oooo......',
  '......oCCo......',
  '.....oYCCYo.....',
  '.....oYYYYo.....',
  '.....ooGGoo.....',
  '...oooGWWGooo...',
  '..oGYYLLLLYYGo..',
  '.oGLLWLLLLLDDGo.',
  '.oGLLWWLLLLDDGo.',
  '.oGLLLLLLWLDDGo.',
  '.oGLLLLLLDDDDGo.',
  '.oGYYDDDDDDYYGo.',
  '..oGDDDDDDDDGo..',
  '...ooYYYYYYoo...',
  '.....oooooo.....',
  '................',
];

const HOLY_WATER_F0: PixelGrid = [
  '..W..........W..',
  '....oooooooo....',
  '...oYWWCCWWYo...',
  '..oYCCWWWWCCYo..',
  '..oYCCCCCCCCYo..',
  '...oYYCCCCYYo...',
  '....oYYYYYYo....',
  '.....ooYYoo.....',
  '......oYYo......',
  '......oDYo......',
  '.....ooYYoo.....',
  '....oYYYYYYo....',
  '...oYDDDDDDYo...',
  '...oooooooooo...',
  '.......W........',
  '................',
];

const HOLY_WATER_F1: PixelGrid = [
  '.....W....W.....',
  '....oooooooo....',
  '...oYCCWWCCYo...',
  '..oYWWCCCCWWYo..',
  '..oYCCCCCCCCYo..',
  '...oYYCCCCYYo...',
  '....oYYYYYYo....',
  '.....ooYYoo.....',
  '......oYYo......',
  '......oDYo......',
  '.....ooYYoo.....',
  '....oYYYYYYo....',
  '...oYDDDDDDYo...',
  '...oooooooooo...',
  '..W..........W..',
  '................',
];

const GEM_F0: PixelGrid = [
  '................',
  '.......oo.......',
  '......oWHo......',
  '.....oWLLHo.....',
  '....oWLLLLMo....',
  '...oHLLWWLLMo...',
  '..oHLLWLLLLMDo..',
  '..oHLLLLLLLMDo..',
  '...oMLLLLLMDo...',
  '....oMLLLMDo....',
  '.....oMMMDo.....',
  '......oMDo......',
  '.......oo.......',
  '................',
  '................',
  '................',
];

const GEM_F1: PixelGrid = [
  '.......W........',
  '.......oo.......',
  '......oWHo......',
  '.....oWWLHo.....',
  '....oHLLLLMo....',
  '...oHLLLLLLMo...',
  '..oHLLWLLLLMDo..',
  '..oHLLLLLLLMDo..',
  '...oMLLLLLMDo...',
  '....oMLLLMDo....',
  '.....oMMMDo.....',
  '......oMDo......',
  '.......oo.......',
  '................',
  '................',
  '................',
];

// 5 Escalating Sword Designs (Iron -> Silver -> Knight -> Holy -> Ember)
const SWORD_IRON_GRID: PixelGrid = [
  '................',
  '............oo..',
  '...........oWHo.',
  '..........oWBMo.',
  '.........oWBMo..',
  '........oWBMo...',
  '.......oWBMo....',
  '......oWBMo.....',
  '....ooWBMo......',
  '...oGGMo........',
  '....oGGoo.......',
  '...oHoGGGo......',
  '..oHoo..oo......',
  '..oo............',
  '................',
  '................',
];

const SWORD_SILVER_GRID: PixelGrid = [
  '................',
  '............ooo.',
  '...........oWWBo',
  '..........oWWBMo',
  '.........oWWBMo.',
  '........oWWBMo..',
  '.......oWWBMo...',
  '.....ooWWBMo....',
  '....oGGWBMo.....',
  '.....oGGGoo.....',
  '....oHoGGGGo....',
  '...oHoo..ooo....',
  '..oPGo..........',
  '..ooo...........',
  '................',
  '................',
];

const SWORD_KNIGHT_GRID: PixelGrid = [
  '.............oo.',
  '............oWWo',
  '...........oWBBM',
  '..........oWBBMo',
  '.........oWBBMo.',
  '........oWBBMo..',
  '.......oWBBMo...',
  '....oooWBBMo....',
  '...oGGGWBMo.....',
  '....ooGGGGooo...',
  '....oHoGGGGGo...',
  '...oHGo..ooo....',
  '..oPPo..........',
  '..ooo...........',
  '................',
  '................',
];

const SWORD_HOLY_GRID: PixelGrid = [
  '....W.......ooo.',
  '...........oWWWo',
  '..........oWWCCo',
  '.........oWWCCMo',
  '........oWWCCMo.',
  '.......oWWCCMo..',
  '......oWWCCMo...',
  '...oooWWCCMo..W.',
  '..oGGGGCCMo.....',
  '...ooGGGGGGoo...',
  '....oHoGGGGGo...',
  '...oHGo..ooo....',
  '..oGGo..........',
  '..ooo....W......',
  '................',
  '................',
];

const SWORD_EMBER_GRID: PixelGrid = [
  '............ooo.',
  '...........oWWFo',
  '..........oWFFRo',
  '.........oWFFRMo',
  '........oWFFRMo.',
  '.......oWFFRMo..',
  '......oWFFRMo...',
  '...oooWFFRMo....',
  '..oGGGGGRMo.....',
  '..oGGGRGGGGoo...',
  '...ooHoGGGGGo...',
  '...oHGo..ooo....',
  '..oGRo..........',
  '..ooo...........',
  '................',
  '................',
];

// 5 Escalating Shield Designs (Iron -> Silver -> Knight -> Holy -> Ember)
const SHIELD_IRON_GRID: PixelGrid = [
  '................',
  '....oooooooo....',
  '...oRRRRRRRRo...',
  '..oRMMMMMMMMRo..',
  '..oRMHMMMMDMRo..',
  '..oRMMHMMDMMRo..',
  '..oRMMMHHMMMRo..',
  '..oRMMMDDMMMRo..',
  '..oRMMMMMMMMRo..',
  '...oRMMMMMMRo...',
  '...oRMDDDDMRo...',
  '....oRMMMMRo....',
  '.....oRMMRo.....',
  '......oooo......',
  '................',
  '................',
];

const SHIELD_SILVER_GRID: PixelGrid = [
  '................',
  '...oooooooooo...',
  '..oRRRRRRRRRRo..',
  '..oRHHHEEHHHMRo.',
  '..oRHMMMEEMMMRo.',
  '..oRHEEEEEEEEHo.',
  '..oRHMMMEEMMMRo.',
  '..oRHMMMEEMMMRo.',
  '...oRMMMEEMMRo..',
  '...oRMMMEEMMRo..',
  '....oRMDEEMRo...',
  '.....oRMMMRo....',
  '......oRRRo.....',
  '.......ooo......',
  '................',
  '................',
].map((r) => r.slice(0, 16));

const SHIELD_KNIGHT_GRID: PixelGrid = [
  '................',
  '..oooooooooooo..',
  '.oGGGGGGGGGGGGo.',
  '.oGHHMMGGMMHHGo.',
  '.oGHMMMGGMMMDGo.',
  '.oGGGGGGGGGGGGo.',
  '.oGHMMMGGMMMDGo.',
  '..oGMMMGGMMDGo..',
  '..oGMMMGGMMDGo..',
  '...oGMMGGMDGo...',
  '....oGMGGDGo....',
  '.....oGGGGGo....',
  '......oGGGo.....',
  '.......ooo......',
  '................',
  '................',
];

const SHIELD_HOLY_GRID: PixelGrid = [
  '.......W........',
  '..oooooooooooo..',
  '.oGGGGWWWWGGGGo.',
  '.oGWWWGCCGWWDGo.',
  '.oGWWWGCCGWWDGo.',
  '.oGGGGCCCCGGGGo.',
  '.oGWWWGCCGWWDGo.',
  '..oGWWGCCGWDGo..',
  '..oGWWGCCGWDGo..',
  '...oGWGCCGWDGo..',
  '....oGGCCGGo....',
  '.....oGGGGo.....',
  '......oGGo......',
  '.......oo.......',
  '................',
  '................',
].map((r) => r.slice(0, 16));

const SHIELD_EMBER_GRID: PixelGrid = [
  '................',
  '.oooooooooooooo.',
  'oGGGGGGGGGGGGGGo',
  'oGDDGFFWWFFGDDGo',
  'oGDDGFWFFWFGDDGo',
  'oGGGGFFRRFFGGGGo',
  'oGDDGFFRRFFGDDGo',
  '.oGDGGFFFFGGDGo.',
  '..oGDDGFFGDDGo..',
  '...oGDGFFGDGo...',
  '....oGGFFGGo....',
  '.....oGGGGo.....',
  '......oGGo......',
  '.......oo.......',
  '................',
  '................',
];

// Special Items
const MONSTER_BOOK_F0: PixelGrid = [
  '................',
  '....ooooooooo...',
  '...oGLLLLLLGGo..',
  '..oGLDDDDDDDLGo.',
  '..oGLDGGGGDDLGo.',
  '..oGLDGWWGDDLGo.',
  '..oGLDGGGGDDLGo.',
  '..oGLDDDDDDDLGo.',
  '..oGLDDGGDDDLGo.',
  '..oGLDDDDDDDLGo.',
  '..oGLLLLLLLLGGo.',
  '..oPPWWWWWWWPPo.',
  '..oPPPPPPPPPPPo.',
  '...ooooooooooo..',
  '................',
  '................',
];

const MONSTER_BOOK_F1: PixelGrid = [
  '................',
  '....ooooooooo...',
  '...oGLLLLLLGGo..',
  '..oGLDDDDDDDLGo.',
  '..oGLDGGGGDDLGo.',
  '..oGLDGRRGDDLGo.',
  '..oGLDGGGGDDLGo.',
  '..oGLDDDDDDDLGo.',
  '..oGLDDGGDDDLGo.',
  '..oGLDDDDDDDLGo.',
  '..oGLLLLLLLLGGo.',
  '..oPPWWWWWWWPPo.',
  '..oPPPPPPPPPPPo.',
  '...ooooooooooo..',
  '................',
  '................',
];

const TELEPORTER_F0: PixelGrid = [
  '......oooo......',
  '.....oGGGGoo....',
  '....oGGooGGGo...',
  '...oGGDDDDGGo...',
  '..oGDDDCCDDGGo..',
  '..oGDDCWWCDGGo..',
  '..oGDCWCCWCDGo..',
  '..oGDDCWWCDGGo..',
  '..oGDDDCCDDGGo..',
  '...oGGDDDDGGo...',
  '....oGGGGGGGo...',
  '.....ooGGGoo....',
  '.......ooo......',
  '................',
  '................',
  '................',
];

const TELEPORTER_F1: PixelGrid = [
  '......oooo......',
  '.....oGGGGoo....',
  '....oGGooGGGo...',
  '...oGGDDDDGGo...',
  '..oGDDDWWDDGGo..',
  '..oGDDWCCWDGGo..',
  '..oGDCWCCWCDGo..',
  '..oGDDWCCWDGGo..',
  '..oGDDDWWDDGGo..',
  '...oGGDDDDGGo...',
  '....oGGGGGGGo...',
  '.....ooGGGoo....',
  '.......ooo......',
  '................',
  '................',
  '................',
];

const PICKAXE_GRID: PixelGrid = [
  '................',
  '.....oooooo.....',
  '...ooHWWWWSoo...',
  '..oHWWSSSSSSMo..',
  '..oSooHSSoSSMo..',
  '......oWWo.oSo..',
  '.......oWBo.oo..',
  '......oWBo......',
  '.....oWBo.......',
  '....oWBo........',
  '...oWBo.........',
  '..oWBo..........',
  '..oBo...........',
  '..oo............',
  '................',
  '................',
];

const SILVER_CROSS_F0: PixelGrid = [
  '.......W........',
  '......oooo......',
  '.....oWSSSo.....',
  '.....oWSSSo.....',
  '..ooooWSSSoooo..',
  '.oWWSSSRRSSSSSo.',
  '.oWSSSRWWSSSSSo.',
  '..ooooWSSSoooo..',
  '.....oWSSSo.....',
  '.....oWSSSo.....',
  '.....oWSSSo.....',
  '.....oWSSSo.....',
  '.....oWSSSo.....',
  '......oooo......',
  '..W..........W..',
  '................',
];

const SILVER_CROSS_F1: PixelGrid = [
  '...W........W...',
  '......oooo......',
  '.....oWWSSo.....',
  '.....oWSSSo.....',
  '..ooooWSSSoooo..',
  '.oWWSSSWWSSSSSo.',
  '.oWSSSRRRSSSSSo.',
  '..ooooWSSSoooo..',
  '.....oWSSSo.....',
  '.....oWSSSo.....',
  '.....oWSSSo.....',
  '.....oWSSSo.....',
  '.....oWSSSo.....',
  '......oooo......',
  '.......W........',
  '................',
];

export const ITEM_SPRITES: Record<ItemId, SpriteDefinition> = {
  key_yellow: {
    frames: [KEY_F0, KEY_F1],
    palette: { o: '#1c1408', H: '#ffe77a', M: '#e3a82b', D: '#9c6812', W: '#fffce0' },
  },
  key_blue: {
    frames: [KEY_F0, KEY_F1],
    palette: { o: '#0a1626', H: '#8cd4ff', M: '#3890e8', D: '#1b5099', W: '#e8f8ff' },
  },
  key_red: {
    frames: [KEY_F0, KEY_F1],
    palette: { o: '#24090d', H: '#ff8a95', M: '#e63946', D: '#8f1722', W: '#ffe8ea' },
  },
  potion_red: {
    frames: [POTION_SMALL_F0, POTION_SMALL_F1],
    palette: {
      o: '#1a0c0f',
      C: '#c48f56',
      G: '#d2dde8',
      W: '#ffffff',
      L: '#f24957',
      D: '#9e1928',
    },
  },
  potion_blue: {
    frames: [POTION_SMALL_F0, POTION_SMALL_F1],
    palette: {
      o: '#0c1421',
      C: '#c48f56',
      G: '#d4e4f2',
      W: '#ffffff',
      L: '#3fa9f5',
      D: '#1754a8',
    },
  },
  potion_big: {
    frames: [POTION_BIG_F0, POTION_BIG_F1],
    palette: {
      o: '#1b0d0a',
      C: '#b87f46',
      Y: '#e8b948',
      G: '#e6eef5',
      W: '#fff8eb',
      L: '#ff5247',
      D: '#a61c24',
    },
  },
  holy_water: {
    frames: [HOLY_WATER_F0, HOLY_WATER_F1],
    palette: {
      o: '#1a1408',
      Y: '#f2c750',
      D: '#a6771c',
      C: '#5ee6ff',
      W: '#ffffff',
    },
  },
  gem_red: {
    frames: [GEM_F0, GEM_F1],
    palette: {
      o: '#21090d',
      W: '#ffffff',
      H: '#ffa6ae',
      L: '#f53b4c',
      M: '#c71a2b',
      D: '#7d0d19',
    },
  },
  gem_blue: {
    frames: [GEM_F0, GEM_F1],
    palette: {
      o: '#091526',
      W: '#ffffff',
      H: '#a8e3ff',
      L: '#38a8ff',
      M: '#1c6ed6',
      D: '#0f3c85',
    },
  },
  sword_iron: {
    frames: [SWORD_IRON_GRID, SWORD_IRON_GRID],
    palette: {
      o: '#14151a',
      W: '#d8e0e8',
      H: '#8c6239',
      B: '#9aa5b5',
      M: '#687385',
      G: '#b88b4a',
    },
  },
  sword_silver: {
    frames: [SWORD_SILVER_GRID, SWORD_SILVER_GRID],
    palette: {
      o: '#111621',
      W: '#ffffff',
      B: '#cde2f5',
      M: '#809cb8',
      G: '#d4b46a',
      H: '#4b6587',
      P: '#54b4ff',
    },
  },
  sword_knight: {
    frames: [SWORD_KNIGHT_GRID, SWORD_KNIGHT_GRID],
    palette: {
      o: '#14131c',
      W: '#f0f7ff',
      B: '#99c4f0',
      M: '#4f7bb0',
      G: '#edc24c',
      H: '#8a2b34',
      P: '#3b82f6',
    },
  },
  sword_holy: {
    frames: [SWORD_HOLY_GRID, SWORD_HOLY_GRID],
    palette: {
      o: '#17140d',
      W: '#ffffff',
      C: '#b8f5ff',
      M: '#68c2e0',
      G: '#ffda66',
      H: '#d99e26',
    },
  },
  sword_ember: {
    frames: [SWORD_EMBER_GRID, SWORD_EMBER_GRID],
    palette: {
      o: '#1a0b09',
      W: '#fff4b8',
      F: '#ff962e',
      R: '#e63724',
      M: '#8f1914',
      G: '#f0bc42',
      H: '#5c1816',
    },
  },
  shield_iron: {
    frames: [SHIELD_IRON_GRID, SHIELD_IRON_GRID],
    palette: {
      o: '#141317',
      R: '#8a94a6',
      M: '#6b4c32',
      H: '#b3bdc9',
      D: '#47301e',
    },
  },
  shield_silver: {
    frames: [SHIELD_SILVER_GRID, SHIELD_SILVER_GRID],
    palette: {
      o: '#121620',
      R: '#d8e5f2',
      H: '#ffffff',
      M: '#899eb5',
      E: '#4a7099',
      D: '#556880',
    },
  },
  shield_knight: {
    frames: [SHIELD_KNIGHT_GRID, SHIELD_KNIGHT_GRID],
    palette: {
      o: '#12141f',
      G: '#ebb944',
      H: '#6cb2f5',
      M: '#2d63ad',
      D: '#1a3c70',
    },
  },
  shield_holy: {
    frames: [SHIELD_HOLY_GRID, SHIELD_HOLY_GRID],
    palette: {
      o: '#1a150b',
      G: '#f5cc53',
      W: '#f5f9ff',
      C: '#5ee0ff',
      D: '#b5c7db',
    },
  },
  shield_ember: {
    frames: [SHIELD_EMBER_GRID, SHIELD_EMBER_GRID],
    palette: {
      o: '#170a09',
      G: '#ebb238',
      D: '#302428',
      F: '#ff8e24',
      W: '#fff0a6',
      R: '#de2e21',
    },
  },
  monster_book: {
    frames: [MONSTER_BOOK_F0, MONSTER_BOOK_F1],
    palette: {
      o: '#1a0e0c',
      G: '#e6b847',
      L: '#9e2b33',
      D: '#66181f',
      W: '#fff4d4',
      R: '#ff616b',
      P: '#d9ccb2',
    },
  },
  teleporter: {
    frames: [TELEPORTER_F0, TELEPORTER_F1],
    palette: {
      o: '#17120a',
      G: '#ebbc46',
      D: '#243447',
      C: '#42d4f5',
      W: '#e8fcff',
    },
  },
  pickaxe: {
    frames: [PICKAXE_GRID, PICKAXE_GRID],
    palette: {
      o: '#141316',
      H: '#eef4fa',
      W: '#b4c2d1',
      S: '#6d7b8c',
      M: '#46515e',
      B: '#946234',
    },
  },
  silver_cross: {
    frames: [SILVER_CROSS_F0, SILVER_CROSS_F1],
    palette: {
      o: '#13161f',
      W: '#ffffff',
      S: '#c4d8ed',
      R: '#f24150',
    },
  },
};

// ============================================================================
// 4. MONSTER SPRITES (ALL 27 CANONICAL MonsterId, 2-FRAME IDLE ANIMATED)
// ============================================================================

const SLIME_CUTE_F0: PixelGrid = [
  '................',
  '................',
  '................',
  '.....oooooo.....',
  '...ooHHHHHHoo...',
  '..oHWWLLLLLLMo..',
  '.oHWWLLLLLLLLMo.',
  '.oHLLLLLLLLLLMo.',
  '.oLLoELLLLoELMo.',
  '.oLLooLLLLooLMo.',
  '.oLLLLLLLLLLLMo.',
  '.oMLLLLLLLLLMDo.',
  '..oMMMMMMMMMDo..',
  '...oooooooooo...',
  '................',
  '................',
];

const SLIME_CUTE_F1: PixelGrid = [
  '................',
  '................',
  '................',
  '................',
  '....oooooooo....',
  '..ooHHHHHHHHoo..',
  '.oHWWLLLLLLLLMo.',
  '.oHWWLLLLLLLLMo.',
  '.oHLLLLLLLLLLMo.',
  '.oLLoELLLLoELMo.',
  '.oLLooLLLLooLMo.',
  '.oMLLLLLLLLLMDo.',
  '.oMMMMMMMMMMMDo.',
  '..oooooooooooo..',
  '................',
  '................',
];

const SLIME_FIERCE_F0: PixelGrid = [
  '................',
  '................',
  '......oooo......',
  '....ooHHHHoo....',
  '...oHWWLLLLMo...',
  '..oHWWLLLLLLMo..',
  '.oHLLLLLLLLLLMo.',
  '.oLoLLLLLLLLoMo.',
  '.oLLoELLLLoELMo.',
  '.oLLLooLLooLLMo.',
  '.oLLLLLLLLLLLMo.',
  '.oMLLLLLLLLLMDo.',
  '..oMMMMMMMMMDo..',
  '...oooooooooo...',
  '................',
  '................',
];

const SLIME_FIERCE_F1: PixelGrid = [
  '................',
  '................',
  '................',
  '.....oooooo.....',
  '...ooHHHHHHoo...',
  '..oHWWLLLLLLMo..',
  '.oHWWLLLLLLLLMo.',
  '.oLoLLLLLLLLoMo.',
  '.oLLoELLLLoELMo.',
  '.oLLLooLLooLLMo.',
  '.oMLLLLLLLLLMDo.',
  '.oMMMMMMMMMMMDo.',
  '..oooooooooooo..',
  '................',
  '................',
  '................',
];

const BAT_F0: PixelGrid = [
  '................',
  '................',
  '.oo..........oo.',
  'oWWo..o..o..oWWo',
  'oWMMooMHHMooMMWo',
  'oWMMMMHMMMHHMMWo',
  '.oWMMMEoMoEMMWo.',
  '..ooMMMoMoMMoo..',
  '...oMMWMMWMMo...',
  '....ooMMMMoo....',
  '......oMMo......',
  '.......oo.......',
  '................',
  '................',
  '................',
  '................',
];

const BAT_F1: PixelGrid = [
  '................',
  '................',
  '................',
  '......o..o......',
  '.....oMHHMo.....',
  '...ooMHMMHMoo...',
  '..oWMMMEoMoEMMWo',
  '.oWMMMMoMoMMMMWo',
  '.oWMMMWMMWMMMMWo',
  'oWMMooMMMMooMMWo',
  'oWWo..oMMo..oWWo',
  '.oo....oo....oo.',
  '................',
  '................',
  '................',
  '................',
];

const BAT_BIG_F0: PixelGrid = [
  '................',
  'oo....o..o....oo',
  'oWWo.oMHHMo.oWWo',
  'oWMMoMHMMHMoMMWo',
  'oWMMMHMMMMHHMMWo',
  'oWMMMMEooEMMMMWo',
  '.oWMMMoWWoMMMWo.',
  '..oWMMoMMoMMWo..',
  '...ooMMMMMMoo...',
  '.....oMMMMo.....',
  '......oMMo......',
  '.......oo.......',
  '................',
  '................',
  '................',
  '................',
];

const BAT_BIG_F1: PixelGrid = [
  '................',
  '......o..o......',
  '.....oMHHMo.....',
  '....oMHMMHMo....',
  '..ooMHMMMMHMoo..',
  '.oWMMMEooEMMMMWo',
  'oWMMMMoWWoMMMMWo',
  'oWMMMMoMMoMMMMWo',
  'oWMMooMMMMooMMWo',
  'oWWo..oMMo..oWWo',
  '.oo....oo....oo.',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const SKELETON_F0: PixelGrid = [
  '.....oooooo.....',
  '....oWWWWWWo....',
  '....oWoWWoWo....',
  '....oWWWWWWo....',
  '.....oWoWoW.....',
  '....ooWWWWoo..S.',
  '...oWWoWWoWWoS..',
  '...oWoWWWWoWS...',
  '....ooWWWWoo....',
  '.....oWoWWo.....',
  '.....oWWWWo.....',
  '.....oW..Wo.....',
  '.....oW..Wo.....',
  '....oWW..WWo....',
  '....ooo..ooo....',
  '................',
];

const SKELETON_F1: PixelGrid = [
  '................',
  '.....oooooo.....',
  '....oWWWWWWo....',
  '....oWoWWoWo....',
  '....oWWWWWWo..S.',
  '.....oWoWoWo.S..',
  '....ooWWWWooS...',
  '...oWWoWWoWWo...',
  '...oWoWWWWoWo...',
  '....ooWWWWoo....',
  '.....oWoWWo.....',
  '.....oWWWWo.....',
  '.....oW..Wo.....',
  '....oWW..WWo....',
  '....ooo..ooo....',
  '................',
];

const SKELETON_SOLDIER_F0: PixelGrid = [
  '....oooooooo....',
  '...oAAHHHHAAo...',
  '...oAooooooAo...',
  '....oWoWWoWo....',
  '.....oWoWoW...S.',
  '..oooAAWWAAooS..',
  '.oBBBoAWWAoWS...',
  '.oBHBBoAAoWWo...',
  '.oBBBoAAAAoo....',
  '..ooo.oAAo......',
  '.....oAWWAo.....',
  '.....oA..Ao.....',
  '.....oW..Wo.....',
  '....oAA..AAo....',
  '....ooo..ooo....',
  '................',
];

const SKELETON_SOLDIER_F1: PixelGrid = [
  '................',
  '....oooooooo....',
  '...oAAHHHHAAo...',
  '...oAooooooAo.S.',
  '....oWoWWoWo.S..',
  '..oooAAWWAAooS..',
  '.oBBBoAWWAoWWo..',
  '.oBHBBoAAoWWo...',
  '.oBBBoAAAAoo....',
  '..ooo.oAAo......',
  '.....oAWWAo.....',
  '.....oA..Ao.....',
  '.....oW..Wo.....',
  '....oAA..AAo....',
  '....ooo..ooo....',
  '................',
];

const MAGE_F0: PixelGrid = [
  '.....oooooo.....',
  '....oRRRRRRo....',
  '...oRRHHHHRRo...',
  '...oRooooooRo.G.',
  '...oRoEoEoRRoGWG',
  '....oRooooRo..G.',
  '...ooRRRRRRoo.T.',
  '..oRRLRRRRLLRoT.',
  '..oRLLRRRRLLRoT.',
  '..oRRLRRRRLLRoT.',
  '...oRRRRRRRRo.T.',
  '...oRRDDDDDRo.T.',
  '...oRRDDDDDRo.T.',
  '....oRR..RRo....',
  '....ooo..ooo....',
  '................',
];

const MAGE_F1: PixelGrid = [
  '.....oooooo...W.',
  '....oRRRRRRo.WGW',
  '...oRRHHHHRRo.W.',
  '...oRooooooRo.T.',
  '...oRoEoEoRRo.T.',
  '....oRooooRo..T.',
  '...ooRRRRRRoo.T.',
  '..oRRLRRRRLLRoT.',
  '..oRLLRRRRLLRoT.',
  '..oRRLRRRRLLRoT.',
  '...oRRRRRRRRo.T.',
  '...oRRDDDDDRo.T.',
  '...oRRDDDDDRo...',
  '....oRR..RRo....',
  '....ooo..ooo....',
  '................',
];

const ORC_F0: PixelGrid = [
  '....oooooooo....',
  '...oAAHHHHAAo...',
  '...oGGGGGGGGoo..',
  '...oGEGGGGGEGo..',
  '...oGWWGGWWGGoS.',
  '..ooGGGGGGGGooSS',
  '.oGGAADDDDAAoGSS',
  '.oGGADGGGGDAoGS.',
  '..ooADDDDDDAoT..',
  '....oAAAAAAo.T..',
  '....oGGDDGGo.T..',
  '....oGG..GGo....',
  '....oAA..AAo....',
  '...oAAA..AAAo...',
  '...oooo..oooo...',
  '................',
];

const ORC_F1: PixelGrid = [
  '................',
  '....oooooooo....',
  '...oAAHHHHAAo.S.',
  '...oGGGGGGGGooSS',
  '...oGEGGGGGEGoSS',
  '..ooGWWGGWWGooS.',
  '.oGGAADDDDAAoGT.',
  '.oGGADGGGGDAoGT.',
  '..ooADDDDDDAoT..',
  '....oAAAAAAo....',
  '....oGGDDGGo....',
  '....oGG..GGo....',
  '....oAA..AAo....',
  '...oAAA..AAAo...',
  '...oooo..oooo...',
  '................',
];

const KNIGHT_F0: PixelGrid = [
  '......oooo......',
  '.....oCCCCo.....',
  '....oAAHHAAo....',
  '...oAAooooAAo.S.',
  '...oAoEooEoAo.S.',
  '...oAAooooAAo.S.',
  '..ooAAAAAAAAooS.',
  '.oBBBoAHAHAoWS..',
  '.oBGBBoAAAAoAo..',
  '.oBBBoAHAHAoo...',
  '..ooo.oAAAAo....',
  '.....oAA..AAo...',
  '.....oAA..AAo...',
  '....oAAA..AAAo..',
  '....oooo..oooo..',
  '................',
];

const KNIGHT_F1: PixelGrid = [
  '.....oooooo.....',
  '.....oCCCCo...S.',
  '....oAAHHAAo..S.',
  '...oAAooooAAo.S.',
  '...oAoEooEoAo.S.',
  '...oAAooooAAooS.',
  '..ooAAAAAAAAoW..',
  '.oBBBoAHAHAoAo..',
  '.oBGBBoAAAAoo...',
  '.oBBBoAHAHAo....',
  '..ooo.oAAAAo....',
  '.....oAA..AAo...',
  '.....oAA..AAo...',
  '....oAAA..AAAo..',
  '....oooo..oooo..',
  '................',
];

const HELL_HOUND_F0: PixelGrid = [
  '................',
  '..oo...FF.......',
  '.oDDooFWWF......',
  '.oDDFDDDDDF.....',
  'oDDEDDDDDDDFoo..',
  'oDWWDDDDDDDDDFo.',
  '.ooDDDDDDDDDDDF.',
  '...oDDDFDDDDDFo.',
  '...oDDDDDDDDDo..',
  '...oDDDooDDDo...',
  '..oDDo....oDDo..',
  '..oDDo....oDDo..',
  '.oFFo......oFFo.',
  '.ooo........ooo.',
  '................',
  '................',
];

const HELL_HOUND_F1: PixelGrid = [
  '......FF........',
  '..oo.FWWF.......',
  '.oDDooFFFF......',
  '.oDDFDDDDDF.....',
  'oDDEDDDDDDDDFo..',
  'oDWWDDDDDDDDDFo.',
  '.ooDDDDDDDDDDDo.',
  '...oDDDFDDDDDo..',
  '...oDDDDDDDDDo..',
  '...oDDo..oDDDo..',
  '...oDDo...oDDo..',
  '..oDDo....oDDo..',
  '..oFFo.....oFFo.',
  '..ooo.......ooo.',
  '................',
  '................',
];

// ============================================================================
// 4B. HIGH-CRAFT 24x24 KEY ELITE & BOSS SPRITES (EXACT 2x SCALE TO 48px TILE)
// ============================================================================

const SHADOW_ASSASSIN_24_F0: PixelGrid = [
  '........................',
  '.........oooooo.........',
  '.......ooDDDDDDoo.......',
  '......oDDHHDDHHDDoo.....',
  '.....oDDooooooooDDo.....',
  '.....oDooEEooEEooDo.....',
  '......oDooooooooDo......',
  '.....ooSSSSSSSSSSoo.....',
  '...B.oSSDDDDDDDDSSo.B...',
  '..BBoDDDSDDDDDDSDDooBB..',
  '.BWWoDDSSDDDDDDSSDoWWB..',
  '.BWooDDDDSSSSSSDDDDooB..',
  '..o.oDDooDDDDDDooDDo.o..',
  '....oSSo.oDDDDDo.oSSo...',
  '...oSSo..oDDGDDoo.oSo...',
  '...oo...oDDDoDDDo..oo...',
  '........oDDDoDDDo.......',
  '.......oDDDo.oDDDo......',
  '.......oDDo...oDDo......',
  '......oDDDo...oDDDo.....',
  '......oDDo.....oDDo.....',
  '.....oDDDo.....oDDDo....',
  '.....oooo.......oooo....',
  '........................',
];

const SHADOW_ASSASSIN_24_F1: PixelGrid = [
  '........................',
  '........................',
  '.........oooooo.........',
  '.......ooDDDDDDoo.......',
  '......oDDHHDDHHDDoo.....',
  '.....oDDooooooooDDo.....',
  '.....oDooEEooEEooDo.....',
  '..B...oDooooooooDo...B..',
  '.BBo.ooSSSSSSSSSSoo.oBB.',
  'BWWooSSDDDDDDDDDDSSooWWB',
  '.BWooDDDSDDDDDDSDDDooWB.',
  '..o..oDDSSDDDDSSDDoo..o.',
  '....oSSDoSSSSSSDoSSo....',
  '...oSSo..oDDDDDo..oSSo..',
  '..oSSo...oDDGDDo...oSo..',
  '..ooo...oDDDoDDDo...oo..',
  '........oDDDoDDDo.......',
  '.......oDDDo.oDDDo......',
  '.......oDDo...oDDo......',
  '......oDDDo...oDDDo.....',
  '......oDDo.....oDDo.....',
  '.....oDDDo.....oDDDo....',
  '.....oooo.......oooo....',
  '........................',
];

const BLOOD_ACOLYTE_24_F0: PixelGrid = [
  '........................',
  '.........oooooo.........',
  '.......ooRRRRRRoo.......',
  '......oRRHHHHHHRRo......',
  '.....oRRooooooooRRo.....',
  '.....oRooEEooEEooRo..W..',
  '.....oRooooooooooRo.WFW.',
  '......ooRRRRRRRRoo..oFo.',
  '.....ooRRGGGGGGGRRooGGGo',
  '....oRRRGGGGGGGGGRRoGFGo',
  '...oRRRLRRRRRRRRLLRRoGGo',
  '...oRRLLRRRRRRRRLLRRoGGo',
  '...oRRRLRRRGGGRRRLRRo.o.',
  '....oRRRRRRGGGRRRRRo....',
  '....oRRRRRRGGGRRRRRo....',
  '....oRRDDDDGGDDDDDRo....',
  '...oRRRDDDDGGDDDDDRRo...',
  '...oRRRDDDDGGDDDDDRRo...',
  '...oRRDDDDDGGDDDDDDRo...',
  '...oRRDDDDDDDDDDDDDRo...',
  '....oGGDDDDDDDDDDGGo....',
  '....ooDDDo....oDDDoo....',
  '.....oooo......oooo.....',
  '........................',
];

const BLOOD_ACOLYTE_24_F1: PixelGrid = [
  '....................F...',
  '.........oooooo....WFW..',
  '.......ooRRRRRRoo...F...',
  '......oRRHHHHHHRRo......',
  '.....oRRooooooooRRo.F...',
  '.....oRooEEooEEooRo.oFo.',
  '.....oRooooooooooRo.GGGo',
  '......ooRRRRRRRRoo..GFGo',
  '.....ooRRGGGGGGGRRooGGGo',
  '....oRRRGGGGGGGGGRRo.Go.',
  '...oRRRLRRRRRRRRLLRRoGo.',
  '...oRRLLRRRRRRRRLLRRo.o.',
  '...oRRRLRRRGGGRRRLRRo...',
  '....oRRRRRRGGGRRRRRo....',
  '....oRRRRRRGGGRRRRRo....',
  '....oRRDDDDGGDDDDDRo....',
  '...oRRRDDDDGGDDDDDRRo...',
  '...oRRRDDDDGGDDDDDRRo...',
  '...oRRDDDDDGGDDDDDDRo...',
  '...oRRDDDDDDDDDDDDDRo...',
  '....oGGDDDDDDDDDDGGo....',
  '....ooDDDo....oDDDoo....',
  '.....oooo......oooo.....',
  '........................',
];

const CRIMSON_PRIEST_24_F0: PixelGrid = [
  '..........oooo..........',
  '.........oGGGGoo........',
  '........oGGWWGGo.....W..',
  '.......oGGRRRRGGo...WFW.',
  '.......oGGRGGGRGo..WFFFW',
  '......oRRooooooRRo..WFW.',
  '......oRoEEooEEoRo...G..',
  '.......oRooooooRo....G..',
  '.....ooGGGRRRRGGGoo..T..',
  '....oGGLLRRRRRRLLGGo.T..',
  '...oGGRRRRRGGRRRRRGGoT..',
  '...oGGRRRRGGGGGRRRGGoT..',
  '...oGGRRRRRGGRRRRRGGoT..',
  '....oRRRRRRGGRRRRRRo.T..',
  '....oRRRGGGGGGGGRRRo.T..',
  '...oRRRRRRRGGRRRRRRRoT..',
  '...oRRRDDDDGGRDDDDRRoT..',
  '...oRRRDDDDGGRDDDDRRoT..',
  '...oRRDDDDDGGRDDDDDRoT..',
  '...oGGDDDDDGGRDDDDGGoT..',
  '....oGGDDDDDDDDDDGGo.T..',
  '....ooDDDo....oDDDoo....',
  '.....oooo......oooo.....',
  '........................',
];

const CRIMSON_PRIEST_24_F1: PixelGrid = [
  '..........oooo.......W..',
  '.........oGGGGoo....WFW.',
  '........oGGWWGGo...WFWWF',
  '.......oGGRRRRGGo...WFW.',
  '.......oGGRGGGRGo....G..',
  '......oRRooooooRRo...G..',
  '......oRoEEooEEoRo...T..',
  '.......oRooooooRo....T..',
  '.....ooGGGRRRRGGGoo..T..',
  '....oGGLLRRRRRRLLGGo.T..',
  '...oGGRRRRRGGRRRRRGGoT..',
  '...oGGRRRRGGGGGRRRGGoT..',
  '...oGGRRRRRGGRRRRRGGoT..',
  '....oRRRRRRGGRRRRRRo.T..',
  '....oRRRGGGGGGGGRRRo.T..',
  '...oRRRRRRRGGRRRRRRRoT..',
  '...oRRRDDDDGGRDDDDRRoT..',
  '...oRRRDDDDGGRDDDDRRoT..',
  '...oRRDDDDDGGRDDDDDRoT..',
  '...oGGDDDDDGGRDDDDGGo...',
  '....oGGDDDDDDDDDDGGo....',
  '....ooDDDo....oDDDoo....',
  '.....oooo......oooo.....',
  '........................',
];

const DARK_KNIGHT_24_F0: PixelGrid = [
  '.........oooooo.........',
  '......oooCCCCCCooo......',
  '.....oHooAAHHAAooHo..S..',
  '.....oHoAAHHHHAAoHo..SW.',
  '......ooAAooooAAoo...SW.',
  '......oAAooEEooAAo...SW.',
  '......oAAoEEEEoAAo...SW.',
  '......oAAAooooAAAo...SW.',
  '....oooAAAHHHHAAAoo..SW.',
  '...oHHAAAAAAAAAAAAHo.SW.',
  '..oBBBBAAAHHHHAAABoGoSW.',
  '.oBBGGBBAAAAAAAAAABoGGo.',
  '.oBGGGGBAAGGGGAAABBoGo..',
  '.oBBGGBBAAAAAAAAABoo....',
  '.oBBBBBAAAHHHHAAABo.....',
  '..oBBBBooAAAAAAoo.......',
  '...oBBBo.oAAAADDo.......',
  '....ooo..oAAoAAo........',
  '........oAAo.oAAo.......',
  '........oAAo.oAAo.......',
  '.......oHHAAoAAHHo......',
  '.......oAAAAoAAAAo......',
  '.......oooo..oooo.......',
  '........................',
];

const DARK_KNIGHT_24_F1: PixelGrid = [
  '........................',
  '.........oooooo......S..',
  '......oooCCCCCCooo...SW.',
  '.....oHooAAHHAAooHo..SW.',
  '.....oHoAAHHHHAAoHo..SW.',
  '......ooAAooooAAoo...SW.',
  '......oAAooEEooAAo...SW.',
  '......oAAoEEEEoAAo...SW.',
  '....oooAAAooooAAAoo..SW.',
  '...oHHAAAAHHHHAAAAHo.SW.',
  '..oBBBBAAAHHHHAAABoGoGGo',
  '.oBBGGBBAAAAAAAAAABoGo..',
  '.oBGGGGBAAGGGGAAABBoo...',
  '.oBBGGBBAAAAAAAAABo.....',
  '.oBBBBBAAAHHHHAAABo.....',
  '..oBBBBooAAAAAAoo.......',
  '...oBBBo.oAAAADDo.......',
  '....ooo..oAAoAAo........',
  '........oAAo.oAAo.......',
  '........oAAo.oAAo.......',
  '.......oHHAAoAAHHo......',
  '.......oAAAAoAAAAo......',
  '.......oooo..oooo.......',
  '........................',
];

const OBSIDIAN_GOLEM_24_F0: PixelGrid = [
  '........................',
  '.......oooooooooo.......',
  '.....ooSSSHHHHSSSoo.....',
  '....oSSHHSSSSSSHHSSo....',
  '....oSSSoFFSSFFoSSSo....',
  '....oSSSoWWSSWWoSSSo....',
  '...ooSSSSSSFFSSSSSSoo...',
  '.ooSSSHHSSSFFSSSHHSSSoo.',
  'oSSSHHSSSSFWWFSSSSHHSSSo',
  'oSSHHSSSFWWFFWWFSSSHHSSo',
  'oSSSSSSSoFFWWFFoSSSSSSSo',
  'oSSFFSSSoSSFFSSoSSFFSSSo',
  'oSSSSSSSoSSSSSSoSSSSSSSo',
  'oSSHHSSSoSSFFSSoSSHHSSSo',
  'oSSFFSSSoSSSSSSoSSFFSSSo',
  '.oSSSSSo.oSFFSo.oSSSSSo.',
  '..ooooo..oSSSSo..ooooo..',
  '........oSSFFSSo........',
  '.......oSSSooSSSo.......',
  '......oSSHHooHHSSo......',
  '......oSSSSooSSSSo......',
  '.....oSSSSo..oSSSSo.....',
  '.....ooooo....ooooo.....',
  '........................',
];

const OBSIDIAN_GOLEM_24_F1: PixelGrid = [
  '........................',
  '........................',
  '.......oooooooooo.......',
  '.....ooSSSHHHHSSSoo.....',
  '....oSSHHSSSSSSHHSSo....',
  '....oSSSoWWSSWWoSSSo....',
  '...ooSSSoFFSSFFoSSSoo...',
  '.ooSSSHHSSSWWSSSHHSSSoo.',
  'oSSSHHSSSFWWWWFSSSSHHSSo',
  'oSSHHSSSFWWFFWWFSSSHHSSo',
  'oSSSSSSSoFFWWFFoSSSSSSSo',
  'oSSWWSSSoSSWWSSoSSWWSSSo',
  'oSSSSSSSoSSSSSSoSSSSSSSo',
  'oSSHHSSSoSSFFSSoSSHHSSSo',
  'oSSFFSSSoSSSSSSoSSFFSSSo',
  '.oSSSSSo.oSFFSo.oSSSSSo.',
  '..ooooo..oSSSSo..ooooo..',
  '........oSSWWSSo........',
  '.......oSSSooSSSo.......',
  '......oSSHHooHHSSo......',
  '......oSSSSooSSSSo......',
  '.....oSSSSo..oSSSSo.....',
  '.....ooooo....ooooo.....',
  '........................',
];

const DREAD_KNIGHT_24_F0: PixelGrid = [
  '.........oooooo.......W.',
  '.......ooCCCCCCoo....WF.',
  '....ooHoAAHHHHAAoHoo.WFS',
  '....oHooAAHHHHAAooHo.WFS',
  '.....ooAAAooooAAAoo..WFS',
  '......oAAooEEooAAo...WFS',
  '......oAAoEEEEoAAo...WFS',
  '.....ooGGooooooGGoo..WFS',
  '...ooHHGGAAAAAAAGGHHoWFS',
  '..oBBHHAAAHHHHAAAHHBoGGo',
  '.oBBGGBBAAAAAAAAAABBoGG.',
  '.oBGGGGGAAGGGGAAAGGooG..',
  '.oBGGFFGAAAAAAAAABBo....',
  '.oBBGGBBAAHHHHAAABBo....',
  '..oBBBBooAAAAAAoo.......',
  '...oBBBo.oAGGGADo.......',
  '....ooo..oAAoAAo........',
  '........oGAAoAAGo.......',
  '........oAAo.oAAo.......',
  '.......oGGAAoAAGGo......',
  '.......oAAAAoAAAAo......',
  '.......oGGGo.oGGGo......',
  '.......oooo..oooo.......',
  '........................',
];

const DREAD_KNIGHT_24_F1: PixelGrid = [
  '........oooooooo.....WF.',
  '.......ooCCCCCCoo...WFS.',
  '....ooHoAAHHHHAAoHo.WFS.',
  '....oHooAAHHHHAAooHoWFS.',
  '.....ooAAAooooAAAoo.WFS.',
  '......oAAooEEooAAo..WFS.',
  '......oAAoEEEEoAAo..WFS.',
  '.....ooGGooooooGGoo.WFS.',
  '...ooHHGGAAAAAAAGGHoGGo.',
  '..oBBHHAAAHHHHAAAHBoGG..',
  '.oBBGGBBAAAAAAAAABBoG...',
  '.oBGGGGGAAGGGGAAAGGoo...',
  '.oBGGFFGAAAAAAAAABBo....',
  '.oBBGGBBAAHHHHAAABBo....',
  '..oBBBBooAAAAAAoo.......',
  '...oBBBo.oAGGGADo.......',
  '....ooo..oAAoAAo........',
  '........oGAAoAAGo.......',
  '........oAAo.oAAo.......',
  '.......oGGAAoAAGGo......',
  '.......oAAAAoAAAAo......',
  '.......oGGGo.oGGGo......',
  '.......oooo..oooo.......',
  '........................',
];

const CRIMSON_VAMPIRE_24_F0: PixelGrid = [
  '........................',
  '........oooooooo........',
  '......ooHHHHHHHHoo......',
  '.....oHHWWPPPPWWHHo...B.',
  '....oDDHHPPPPPPPHDDo..B.',
  '...oDDDHPEPPPPPEPHDDoB..',
  '...oDDDPPPPPPPPPPPDDoB..',
  '..oDDCCPPPWPPWPPCCDDGB..',
  '..oDDCCCRWWWWWWWRCCGG...',
  '.oDDCCCRRRGGGGGRRRCCo...',
  '.oDDCCRRRRGWWGGRRRCCo...',
  '.oDDCCRRRRRRRRRRRRCCo...',
  '..oDDCCRRRRGGGRRRCCo....',
  '..oDDCCRRDDDDDDRRCCo....',
  '...oDCCRRDDDDDDRRCCo....',
  '...oDCCRRDDDDDDRRCCo....',
  '...oDCCDDDDDDDDDDCCo....',
  '....oCCDDDo..oDDDCCo....',
  '....oCCDDDo..oDDDCCo....',
  '....oCCoDD....DDoCCo....',
  '.....oo.oDo..oDo.oo.....',
  '........oDo..oDo........',
  '........ooo..ooo........',
  '........................',
];

const CRIMSON_VAMPIRE_24_F1: PixelGrid = [
  '.....................B..',
  '........oooooooo....B...',
  '......ooHHHHHHHHoo..B...',
  '.....oHHWWPPPPWWHHoB....',
  '....oDDHHPPPPPPPHDDG....',
  '...oDDDHPEPPPPPEPHDGG...',
  '..oDDDDPPPPPPPPPPDDDo...',
  '.oDDCCCPPPWPPWPPCCCDDo..',
  'oDDDCCCCRWWWWWWWRCCCDDo.',
  'oDDCCCRRRRGGGGGRRRCCCDo.',
  '.oDDCCRRRRGWWGGRRRCCCo..',
  '.oDDCCRRRRRRRRRRRRCCo...',
  '..oDDCCRRRRGGGRRRCCo....',
  '..oDDCCRRDDDDDDRRCCo....',
  '...oDCCRRDDDDDDRRCCo....',
  '...oDCCRRDDDDDDRRCCo....',
  '...oDCCDDDDDDDDDDCCo....',
  '....oCCDDDo..oDDDCCo....',
  '....oCCDDDo..oDDDCCo....',
  '....oCCoDD....DDoCCo....',
  '.....oo.oDo..oDo.oo.....',
  '........oDo..oDo........',
  '........ooo..ooo........',
  '........................',
];

const ABYSS_WARDEN_24_F0: PixelGrid = [
  '.........oGGGGoo.....WW.',
  '........oGGGGGGoo...WSSW',
  '.oo....oGGAAAAAGGo..SSWW',
  'oDGo..oGGAAooAAAGGo.SSG.',
  'oDDGooGGAAoEEoAAAGGo.SG.',
  'oDDDGoGGAAAooAAAAGGo..G.',
  '.oDDDoGGAAAAAAAAAGGo..G.',
  '.oDDDGoGGAAHHAAAGGo...G.',
  '..oDDGoGGAAGGAAGGGoo..G.',
  '...oGGooAAAAAAAAAAGGo.G.',
  '...oBBBoAAAHHHHAAABoGoG.',
  '..oBGGGBAAAAAAAAAAGGooG.',
  '..oBGFFGAAAGGGGAAABo..G.',
  '...oBBBoAAAAAAAAABBo..G.',
  '....ooo.oAAHHHHAAo....G.',
  '........oAAGGGGAAo....G.',
  '........oAAo..oAAo....G.',
  '.......oGAAo..oAAGo...G.',
  '.......oAAo....oAAo...G.',
  '......oGGAAo..oAAGGo....',
  '......oAAAAo..oAAAAo....',
  '......oGGGo....oGGGo....',
  '......oooo......oooo....',
  '........................',
];

const ABYSS_WARDEN_24_F1: PixelGrid = [
  '.........oGGGGoo....WW..',
  '........oGGGGGGoo..WSSW.',
  '.......oGGAAAAAGGo.SSWW.',
  '.oo...oGGAAooAAAGGo.SSG.',
  'oDGoo.GGAAoEEoAAAGGo.SG.',
  'oDDGooGGAAAooAAAAGGo..G.',
  'oDDDGoGGAAAAAAAAAGGo..G.',
  'oDDDDoGGAAAHHAAAAGGo..G.',
  '.oDDDGoGGAAGGAAGGGoo..G.',
  '..oGGGooAAAAAAAAAAGGo.G.',
  '...oBBBoAAAHHHHAAABoGoG.',
  '..oBGGGBAAAAAAAAAAGGooG.',
  '..oBGFFGAAAGGGGAAABo..G.',
  '...oBBBoAAAAAAAAABBo..G.',
  '....ooo.oAAHHHHAAo....G.',
  '........oAAGGGGAAo....G.',
  '........oAAo..oAAo....G.',
  '.......oGAAo..oAAGo...G.',
  '.......oAAo....oAAo...G.',
  '......oGGAAo..oAAGGo....',
  '......oAAAAo..oAAAAo....',
  '......oGGGo....oGGGo....',
  '......oooo......oooo....',
  '........................',
];

// 4 IMPOSING 24x24 BOSS SPRITES
const BOSS_SKELETON_CAPTAIN_24_F0: PixelGrid = [
  '..N...G...GGGG...G...N..',
  '.....oGo.oGGGGoo.oGo....',
  '.....oGGGGGGGGGGGGGo....',
  '..S...oGWWWWWWWWGGo..S..',
  '.SWo..oWEEWWWWEEWWo.oWS.',
  '.SWo..oWWWWooWWWWWo.oWS.',
  '.SWo...oWWoWWoWWWo..oWS.',
  '..SWooCCooWWWWooCCooWS..',
  '..oGGoCCAAWWWWAAoCCGGoo.',
  '.oCCCoAAWWGGGGWWAAoCCCo.',
  'oCCCCoAAWWGGGGWWAAoCCCCo',
  'oCCCCoAAAAAAAAAAAAoCCCCo',
  'oCCCo.oAAAGGGGAAAo.oCCCo',
  '.oCCo.oAAAWWWWAAAo.oCCo.',
  '..oo..oAAAoWWoAAAo..oo..',
  '.......oAAWWWWAAo.......',
  '.......oAAo..oAAo.......',
  '......oWWWoo.oWWWo......',
  '......oWWo....oWWo......',
  '.....oAAAAo..oAAAAo.....',
  '.....oGGAAo..oAAGGo.....',
  '.....ooooo....ooooo.....',
  '....N..............N....',
  '........................',
];

const BOSS_SKELETON_CAPTAIN_24_F1: PixelGrid = [
  '.NN...G...GGGG...G...NN.',
  '..S..oGo.oGGGGoo.oGo.S..',
  '.SWo.oGGGGGGGGGGGGGo.WS.',
  '.SWo..oGWWWWWWWWGGo..WS.',
  '.SWo..oWFFWWWWFFWWo..WS.',
  '..SWo.oWWWWooWWWWWo.oWS.',
  '..oGGo.oWWoWWoWWWo..GGoo',
  '.oCCCoCCooWWWWooCCooCCCo',
  'oCCCCoCCAAWWWWAAoCCoCCCo',
  'oCCCCoAAWWGGGGWWAAoCCCCo',
  'oCCCo.AAWWGGGGWWAA.oCCCo',
  'oCCCo.AAAAAAAAAAAA.oCCCo',
  '.oCCo.oAAAGGGGAAAo.oCCo.',
  '..oo..oAAAWWWWAAAo..oo..',
  '......oAAAoWWoAAAo......',
  '.......oAAWWWWAAo.......',
  '.......oAAo..oAAo.......',
  '......oWWWoo.oWWWo......',
  '......oWWo....oWWo......',
  '.....oAAAAo..oAAAAo.....',
  '.....oGGAAo..oAAGGo.....',
  '.....ooooo....ooooo.....',
  '..N..................N..',
  '........................',
];

const BOSS_BLOOD_LORD_24_F0: PixelGrid = [
  '.......G..GGGG..G.......',
  'oo....oGGGGGGGGGGoo...oo',
  'oCCo..oCCPPPPPPCCo..oCCo',
  'oCCCooCCPEPPPPPECCooCCCo',
  'oCCCCoCCPPPPPPPPCCoCCCCo',
  'oCCCCoCCPPWPPWPPCCoCCCCo',
  'oCRCCoCCCRWWWWWRCCoCCCRo',
  'oCRRCooCCRRGGGRRCCooRRCo',
  '.oCRRCoCCRRGGGRRCCoRRCo.',
  '.oCCRRCCRRRGGGRRRCCRRCo.',
  '..oCCCRRRRRGGGRRRRRCCo..',
  '...oCCCRRRRGGGRRRRCCo...',
  '....oCCRRDDDDDDRRCCo....',
  '....oCCRRDDDDDDRRCCo....',
  '...oCCCRRDDDDDDRRRCCo...',
  '...oCCCRDDDDDDDDRRCCo...',
  '...oCCDDDDDDDDDDDDCCo...',
  '....oCCDDDo..oDDDCCo....',
  '....oCCoDo....oDoCCo....',
  '.....oo.oo....oo.oo.....',
  '..R........RR........R..',
  '.RWR................RWR.',
  '..R..................R..',
  '........................',
];

const BOSS_BLOOD_LORD_24_F1: PixelGrid = [
  '..R....G..GGGG..G....R..',
  '.RWR..oGGGGGGGGGGoo.RWR.',
  '..R...oCCPPPPPPCCo...R..',
  '.....oCCPEPPPPPECCo.....',
  '..oo.oCCPPPPPPPPCCo.oo..',
  '.oCCooCCPPWPPWPPCCooCCo.',
  'oCCCCoCCCRWWWWWRCCoCCCCo',
  'oCRCCooCCRRGGGRRCCooCCRo',
  'oCRRRCoCCRRGGGRRCCoRRRCo',
  'oCCRRRCCRRRGGGRRRCCRRRCo',
  'oCCCRRRRRRRGGGRRRRRRRCCo',
  '.oCCCRRRRRRGGGRRRRRRCCo.',
  '..oCCoRRDDDDDDRRRoCCoo..',
  '...oo.oRRDDDDDDRRo.oo...',
  '...oCCCRRDDDDDDRRRCCo...',
  '...oCCCRDDDDDDDDRRCCo...',
  '...oCCDDDDDDDDDDDDCCo...',
  '....oCCDDDo..oDDDCCo....',
  '....oCCoDo....oDoCCo....',
  '.....oo.oo....oo.oo.....',
  '......R....RR....R......',
  '..........RWR...........',
  '...........R............',
  '........................',
];

const BOSS_FALSE_DEMON_KING_24_F0: PixelGrid = [
  '..GG......GGGG......GG..',
  '..GGG...ooGDDGoo...GGG..',
  '...GGGooGGDDDDGGooGGG.F.',
  '....GGooDDGGGGDDooGG.FW.',
  '.....ooDDDooooDDDoo..FW.',
  '......oDDoEEooWWDo...FW.',
  '......oDDooooWWDDo...FW.',
  '....ooGGDDDDDDDDGGoo.FW.',
  '..ooCCGGDDGWWGDDGGCCoFW.',
  '.oCCCCoDDDDGGDDDDooCoFW.',
  'oCCCCCoDDGGGGGGDDooGGGo.',
  'oCCCCCoDDDDGGDDDDooGGo..',
  'oCCCCo.oDDGGGGDDo..G....',
  '.oCCCo.oDDDDDDDDo.......',
  '..oCCo.oDDGDDGDDo.......',
  '...oo..oDDDooDDDo.......',
  '.......oDDDo.oDDDo......',
  '......oGDDDo.oDDDGo.....',
  '......oDDDo...oDDDo.....',
  '.....oGGGGDo.oDGGGGo....',
  '.....oDDDDDo.oDDDDDo....',
  '.....oGGGGGo.oGGGGGo....',
  '.....oooooo...oooooo....',
  '........................',
];

const BOSS_FALSE_DEMON_KING_24_F1: PixelGrid = [
  '.GGG......GGGG......GGF.',
  '..GGG...ooGDDGoo...GGFW.',
  '...GGGooGGDDDDGGooGG.FW.',
  '....GGooDDGGGGDDooGG.FW.',
  '.....ooDDDooooDDDoo..FW.',
  '......oDDoWWooWWDo...FW.',
  '......oDDooooWWDDo...FW.',
  '....ooGGDDDDDDDDGGoo.FW.',
  '..ooCCGGDDGWWGDDGGCCoGGo',
  '.oCCCCoDDDDGGDDDDooCoGG.',
  'oCCCCCoDDGGGGGGDDooGGG..',
  'oCCCCCoDDDDGGDDDDoo.o...',
  'oCCCCo.oDDGGGGDDo.......',
  '.oCCCo.oDDDDDDDDo.......',
  '..oCCo.oDDGDDGDDo.......',
  '...oo..oDDDooDDDo.......',
  '.......oDDDo.oDDDo......',
  '......oGDDDo.oDDDGo.....',
  '......oDDDo...oDDDo.....',
  '.....oGGGGDo.oDGGGGo....',
  '.....oDDDDDo.oDDDDDo....',
  '.....oGGGGGo.oGGGGGo....',
  '.....oooooo...oooooo....',
  '........................',
];

const BOSS_PRIMORDIAL_SHADOW_24_F0: PixelGrid = [
  '.....GG...GGGG...GG.....',
  '...GG..oo......oo..GG...',
  '..oDDo.oDDGGGGDDo.oDDo..',
  '.oDDDDooDDDDDDDDooDDDDo.',
  'oDDDDDDDDoGDDGoDDDDDDDDo',
  'oDDDDDDDoWDDDDWoDDDDDDDo',
  'oDDDRDDDDDDDDDDDDDDRDDDo',
  '.oDDDDDDGGRRRRGDDDDDDDo.',
  'oDDDDDDGRRWWWWRGDDDDDDDo',
  'oDDDDDDRRWWGGWWRDDDDDDDo',
  'oDDDDDDRRWWGGWWRDDDDDDDo',
  'oDDDDDDGRRWWWWRGDDDDDDDo',
  '.oDDDDDDGGRRRRGDDDDDDDo.',
  '..oDDDRDDDDDDDDDDRDDDo..',
  '.oDDDDooDDDDDDDDooDDDDo.',
  'oDDDo..oDDDDDDDDo..oDDDo',
  'oDDo...oDDDoDDDo....oDDo',
  'oDo....oDDo.oDDo.....oDo',
  '.R.....oDo...oDo......R.',
  '...G....o.....o....G....',
  '......R.........R.......',
  '..........GGG...........',
  '...........W............',
  '........................',
];

const BOSS_PRIMORDIAL_SHADOW_24_F1: PixelGrid = [
  '....GG..GGWWWWGG..GG....',
  '..G....oo......oo....G..',
  '.oDDo..oDDGGGGDDo..oDDo.',
  'oDDDDDooDDDDDDDDooDDDDDo',
  'oDDDDDDDoGGDDGGoDDDDDDDo',
  'oDDDDDDoWWDDDDWWoDDDDDDo',
  'oDDDGDDDDDDDDDDDDDDGDDDo',
  '.oDDDDDGGRRWWWRGDDDDDDo.',
  'oDDDDDDRRWWGGWWRRDDDDDDo',
  'oDDDDDDRRWGWWGWRRDDDDDDo',
  'oDDDDDDRRWGWWGWRRDDDDDDo',
  'oDDDDDDRRWWGGWWRRDDDDDDo',
  '.oDDDDDGGRRWWWRGDDDDDDo.',
  '..oDDDGDDDDDDDDDDGDDDo..',
  '.oDDDDooDDDDDDDDooDDDDo.',
  'oDDDo..oDDDDDDDDo..oDDDo',
  '.oDR...oDDDoDDDo...RDo..',
  '..R....oDDo.oDDo....R...',
  '.......oDo...oDo........',
  '..R.....o.....o.....R...',
  '....G.............G.....',
  '..........RWR...........',
  '...........G............',
  '........................',
];

export const MONSTER_SPRITES: Record<MonsterId, SpriteDefinition> = {
  // Act 1
  slime_green: {
    frames: [SLIME_CUTE_F0, SLIME_CUTE_F1],
    palette: {
      o: '#112116',
      W: '#e8fff0',
      H: '#8cf2a3',
      L: '#44c767',
      M: '#268c44',
      D: '#17592c',
      E: '#ffffff',
    },
  },
  slime_red: {
    frames: [SLIME_FIERCE_F0, SLIME_FIERCE_F1],
    palette: {
      o: '#240b0e',
      W: '#ffe8ea',
      H: '#ff8a8a',
      L: '#e63e49',
      M: '#a81e2a',
      D: '#691019',
      E: '#fff3a8',
    },
  },
  slime_black: {
    frames: [SLIME_FIERCE_F0, SLIME_FIERCE_F1],
    palette: {
      o: '#08080c',
      W: '#9ea8ba',
      H: '#5c6475',
      L: '#343845',
      M: '#20232c',
      D: '#13151c',
      E: '#ff5247',
    },
  },
  bat_small: {
    frames: [BAT_F0, BAT_F1],
    palette: {
      o: '#140f1a',
      W: '#8a6b99',
      H: '#6b4f78',
      M: '#473354',
      E: '#ff4757',
    },
  },
  bat_big: {
    frames: [BAT_BIG_F0, BAT_BIG_F1],
    palette: {
      o: '#1a120d',
      W: '#f5e6cc',
      H: '#99643d',
      M: '#5c3924',
      E: '#ff9c38',
    },
  },
  skeleton: {
    frames: [SKELETON_F0, SKELETON_F1],
    palette: {
      o: '#16141a',
      W: '#e8e4d8',
      S: '#9cb0c4',
    },
  },
  skeleton_soldier: {
    frames: [SKELETON_SOLDIER_F0, SKELETON_SOLDIER_F1],
    palette: {
      o: '#14151c',
      W: '#ebe6d8',
      A: '#6b778a',
      H: '#b5c2d4',
      B: '#7a5233',
      S: '#d2e2f2',
    },
  },
  mage_apprentice: {
    frames: [MAGE_F0, MAGE_F1],
    palette: {
      o: '#0e1324',
      R: '#2e519c',
      H: '#5c87db',
      L: '#7aa6f5',
      D: '#1a2f61',
      E: '#fff099',
      T: '#8a5d36',
      G: '#47e0ff',
      W: '#ffffff',
    },
  },
  orc_guard: {
    frames: [ORC_F0, ORC_F1],
    palette: {
      o: '#141712',
      G: '#5f8f47',
      E: '#ffdb57',
      W: '#f0ead6',
      A: '#646e7d',
      H: '#a6b1c2',
      D: '#4a3524',
      T: '#7d5432',
      S: '#cfd9e6',
    },
  },
  boss_skeleton_captain: {
    size: 24,
    frames: [BOSS_SKELETON_CAPTAIN_24_F0, BOSS_SKELETON_CAPTAIN_24_F1],
    palette: {
      o: '#140c10',
      G: '#f2c144',
      W: '#f2ede1',
      E: '#ff4238',
      F: '#ffae34',
      C: '#a82230',
      A: '#546275',
      S: '#c7dff5',
      N: '#5cf29b',
    },
    isBoss: true,
  },

  // Act 2
  orc_warrior: {
    frames: [ORC_F0, ORC_F1],
    palette: {
      o: '#171110',
      G: '#4d7a3d',
      E: '#ff4f42',
      W: '#fff2d9',
      A: '#853030',
      H: '#d67a5c',
      D: '#382a2e',
      T: '#664026',
      S: '#e8eef5',
    },
  },
  skeleton_knight: {
    frames: [KNIGHT_F0, KNIGHT_F1],
    palette: {
      o: '#11151f',
      C: '#5ec7d9',
      A: '#8c9db3',
      H: '#dce8f5',
      E: '#66f2ff',
      B: '#4a607a',
      G: '#e0be60',
      S: '#eef7ff',
      W: '#c2d6eb',
    },
  },
  dark_mage: {
    frames: [MAGE_F0, MAGE_F1],
    palette: {
      o: '#100e17',
      R: '#3e3357',
      H: '#6b598f',
      L: '#967dc4',
      D: '#221c33',
      E: '#5ee8d8',
      T: '#574e63',
      G: '#3dd4c4',
      W: '#d9fffb',
    },
  },
  shadow_assassin: {
    size: 24,
    frames: [SHADOW_ASSASSIN_24_F0, SHADOW_ASSASSIN_24_F1],
    palette: {
      o: '#0a0b10',
      D: '#282e3d',
      H: '#4b556e',
      S: '#c43545',
      G: '#e6b84c',
      B: '#9fb8d4',
      W: '#eef7ff',
      E: '#5ef2e6',
    },
  },
  vampire_bat: {
    frames: [BAT_BIG_F0, BAT_BIG_F1],
    palette: {
      o: '#1a080c',
      W: '#ffd9dc',
      H: '#d42c40',
      M: '#5c1422',
      E: '#ffcb47',
    },
  },
  blood_acolyte: {
    size: 24,
    frames: [BLOOD_ACOLYTE_24_F0, BLOOD_ACOLYTE_24_F1],
    palette: {
      o: '#17080c',
      R: '#7d1b2b',
      H: '#bd3749',
      L: '#e05c6d',
      D: '#450d17',
      E: '#ffdb57',
      G: '#e8b948',
      F: '#ff384c',
      W: '#ffe0e4',
    },
  },
  crimson_priest: {
    size: 24,
    frames: [CRIMSON_PRIEST_24_F0, CRIMSON_PRIEST_24_F1],
    palette: {
      o: '#1a090c',
      R: '#bd2434',
      L: '#f26b6b',
      D: '#6e121e',
      G: '#f2c049',
      T: '#b8832c',
      E: '#fff5b8',
      F: '#ff6a33',
      W: '#fff9d6',
    },
  },
  dark_knight: {
    size: 24,
    frames: [DARK_KNIGHT_24_F0, DARK_KNIGHT_24_F1],
    palette: {
      o: '#0b0c12',
      C: '#d43948',
      A: '#3a4152',
      H: '#717d96',
      D: '#222633',
      E: '#ffbc42',
      B: '#262b38',
      G: '#d49d3b',
      S: '#b5c4d9',
      W: '#edf5ff',
    },
  },
  boss_blood_lord: {
    size: 24,
    frames: [BOSS_BLOOD_LORD_24_F0, BOSS_BLOOD_LORD_24_F1],
    palette: {
      o: '#140509',
      G: '#f5c449',
      C: '#4d0f1d',
      P: '#eee0e5',
      E: '#ff2e43',
      R: '#d42238',
      W: '#fff0f2',
      D: '#290810',
    },
    isBoss: true,
  },

  // Act 3
  obsidian_golem: {
    size: 24,
    frames: [OBSIDIAN_GOLEM_24_F0, OBSIDIAN_GOLEM_24_F1],
    palette: {
      o: '#0c090a',
      S: '#383035',
      H: '#5c4f57',
      F: '#f56c1d',
      W: '#ffea80',
    },
  },
  hell_hound: {
    frames: [HELL_HOUND_F0, HELL_HOUND_F1],
    palette: {
      o: '#14090a',
      D: '#3b2429',
      F: '#f05d23',
      W: '#ffe485',
      E: '#fff0a6',
    },
  },
  abyss_mage: {
    frames: [MAGE_F0, MAGE_F1],
    palette: {
      o: '#120c0e',
      R: '#2e2429',
      H: '#d49e39',
      L: '#f2c864',
      D: '#1a1317',
      E: '#ff7038',
      T: '#9e7226',
      G: '#ff9633',
      W: '#fff4bd',
    },
  },
  dread_knight: {
    size: 24,
    frames: [DREAD_KNIGHT_24_F0, DREAD_KNIGHT_24_F1],
    palette: {
      o: '#10080b',
      C: '#ff522e',
      A: '#30252b',
      H: '#6e525d',
      D: '#1e161b',
      E: '#ff4238',
      B: '#21181d',
      G: '#f2bc44',
      F: '#ff8a2b',
      S: '#d94826',
      W: '#fff2b0',
    },
  },
  crimson_vampire: {
    size: 24,
    frames: [CRIMSON_VAMPIRE_24_F0, CRIMSON_VAMPIRE_24_F1],
    palette: {
      o: '#120508',
      H: '#e6eef7',
      C: '#8f1729',
      P: '#f5e6eb',
      E: '#ff3347',
      W: '#ffffff',
      R: '#de2a42',
      G: '#f2c24b',
      D: '#21131c',
      B: '#e8f3ff',
    },
  },
  boss_false_demon_king: {
    size: 24,
    frames: [BOSS_FALSE_DEMON_KING_24_F0, BOSS_FALSE_DEMON_KING_24_F1],
    palette: {
      o: '#10080a',
      G: '#ebb63f',
      D: '#2b2229',
      E: '#ffcf54',
      W: '#fff7d4',
      C: '#a31f2d',
      F: '#ff6a26',
    },
    isBoss: true,
  },
  abyss_warden: {
    size: 24,
    frames: [ABYSS_WARDEN_24_F0, ABYSS_WARDEN_24_F1],
    palette: {
      o: '#10090b',
      D: '#291a1f',
      A: '#4d2d33',
      H: '#8c535a',
      G: '#f2c048',
      E: '#ffdf66',
      B: '#2b191d',
      F: '#ff702e',
      S: '#ffad42',
      W: '#fff4bd',
    },
  },
  boss_primordial_shadow: {
    size: 24,
    frames: [BOSS_PRIMORDIAL_SHADOW_24_F0, BOSS_PRIMORDIAL_SHADOW_24_F1],
    palette: {
      o: '#070408',
      D: '#231726',
      R: '#eb3139',
      G: '#ffb336',
      W: '#fff8cf',
    },
    isBoss: true,
  },
};

// ============================================================================
// 5. NPC SPRITES (ALL 9 CANONICAL NpcId, 2-FRAME IDLE ANIMATED)
// ============================================================================

const FAIRY_F0: PixelGrid = [
  '.....oooooo.....',
  '....oYYYYYYo....',
  '.WWoYYPPPPYYoWW.',
  'WCCoYPPEEPPYoCCW',
  'WCCoYPPPPPPYoCCW',
  '.WWooCCCCCCooWW.',
  '...oCCWWWWCCo...',
  '...oCCWWWWCCo...',
  '....oCCCCCCo....',
  '....oCCWWCCo....',
  '...oCCWWWWCCo...',
  '....ooCCCCoo....',
  '.....oP..Po.....',
  '..W..oo..oo..W..',
  '................',
  '................',
];

const FAIRY_F1: PixelGrid = [
  '..W..oooooo..W..',
  '....oYYYYYYo....',
  '..WoYYPPPPYYoW..',
  '.WCoYPPEEPPYoCW.',
  '.WCoYPPPPPPYoCW.',
  '..WooCCCCCCooW..',
  '...oCCWWWWCCo...',
  '...oCCWWWWCCo...',
  '....oCCCCCCo....',
  '....oCCWWCCo....',
  '...oCCWWWWCCo...',
  '....ooCCCCoo....',
  '.....oP..Po.....',
  '.....oo..oo.....',
  '.......W........',
  '................',
];

const ALTAR_F0: PixelGrid = [
  '.......F........',
  '......FWF.......',
  '.....oFWFo......',
  '....oGGGGGoo....',
  '...oGGGGGGGGoo..',
  '..oSSGGGGGGSSo..',
  '..oSShSSSShSSo..',
  '...oSSSSSSSSo...',
  '...oSSGWWGSSo...',
  '...oSSGGGGSSo...',
  '..oSShSSSShSSo..',
  '.oSSGGGGGGGGSSo.',
  '.oSSSSSSSSSSSSo.',
  '.oDDDDDDDDDDDDo.',
  '.oooooooooooooo.',
  '................',
];

const ALTAR_F1: PixelGrid = [
  '......F.F.......',
  '.....oFWFo......',
  '.....oWFWo......',
  '....oGGGGGoo....',
  '...oGGGGGGGGoo..',
  '..oSSGGGGGGSSo..',
  '..oSShSSSShSSo..',
  '...oSSSSSSSSo...',
  '...oSSGFFGSSo...',
  '...oSSGGGGSSo...',
  '..oSShSSSShSSo..',
  '.oSSGGGGGGGGSSo.',
  '.oSSSSSSSSSSSSo.',
  '.oDDDDDDDDDDDDo.',
  '.oooooooooooooo.',
  '................',
];

const ELDER_F0: PixelGrid = [
  '.....oooooo.....',
  '....oHHHHHHo....',
  '...oHHPPPPPHo...',
  '...oHPPEEPPHo.G.',
  '...oHPWWWWPHo.T.',
  '....oWWWWWWo..T.',
  '...ooRWWWWRoo.T.',
  '..oRRRWWWWRRRoT.',
  '..oRRLRWWRLRRoT.',
  '..oRRRRRRRRRRoT.',
  '...oRRGGGGGRo.T.',
  '...oRRRRRRRRo.T.',
  '...oRRDDDDDRo...',
  '....oDD..DDo....',
  '....ooo..ooo....',
  '................',
];

const ELDER_F1: PixelGrid = [
  '.....oooooo...W.',
  '....oHHHHHHo..G.',
  '...oHHPPPPPHo.T.',
  '...oHPPEEPPHo.T.',
  '...oHPWWWWPHo.T.',
  '....oWWWWWWo..T.',
  '...ooRWWWWRoo.T.',
  '..oRRRWWWWRRRoT.',
  '..oRRLRWWRLRRoT.',
  '..oRRRRRRRRRRoT.',
  '...oRRGGGGGRo.T.',
  '...oRRRRRRRRo...',
  '...oRRDDDDDRo...',
  '....oDD..DDo....',
  '....ooo..ooo....',
  '................',
];

const SCHOLAR_F0: PixelGrid = [
  '.....oooooo.....',
  '....oHHHHHHo....',
  '...oHHPPPPPHo...',
  '...oHPPEEPPHo...',
  '...oHPPPPPPHo...',
  '...ooTTTTTToo...',
  '..oTTGGGGGGTTWW.',
  '..oTTTTTTTTTWMW.',
  '..oTTGGGGGGTTWW.',
  '...oTTTTTTTTTo..',
  '...oTTDDDDDTTo..',
  '...oTTDDDDDTTo..',
  '....oDD..DDo....',
  '....ooo..ooo....',
  '................',
  '................',
];

const SCHOLAR_F1: PixelGrid = [
  '................',
  '.....oooooo.....',
  '....oHHHHHHo....',
  '...oHHPPPPPHo...',
  '...oHPPEEPPHo...',
  '...oHPPPPPPHoWW.',
  '...ooTTTTTToWMW.',
  '..oTTGGGGGGTTWW.',
  '..oTTTTTTTTTTo..',
  '..oTTGGGGGGTo...',
  '...oTTTTTTTTTo..',
  '...oTTDDDDDTTo..',
  '....oDD..DDo....',
  '....ooo..ooo....',
  '................',
  '................',
];

const MERCHANT_F0: PixelGrid = [
  '.....oooooo.....',
  '....oCCCCCCo....',
  '...oCCHHHHCCo...',
  '...oCCPPPPCCo...',
  '...oCPEPPPECo...',
  '...ooCCCCCCoo...',
  '..oCCGGGGGGCCo..',
  '.oYCCGGGGGGCCo..',
  '.oYCCCCCCCCCCo..',
  '..oCCDDDDDDCCo..',
  '...oCCDDDDCCo...',
  '...oCCDDDDCCo...',
  '....oDD..DDo....',
  '....ooo..ooo....',
  '................',
  '................',
];

const MERCHANT_F1: PixelGrid = [
  '.....oooooo.....',
  '....oCCCCCCo....',
  '...oCCHHHHCCo...',
  '...oCCPPPPCCo...',
  '...oCPEPPPECo...',
  '...ooCCCCCCoo...',
  '.WoCCGGGGGGCCo..',
  '.oYCCGGGGGGCCo..',
  '.oYCCCCCCCCCCo..',
  '..oCCDDDDDDCCo..',
  '...oCCDDDDCCo...',
  '...oCCDDDDCCo...',
  '....oDD..DDo....',
  '....ooo..ooo....',
  '................',
  '................',
];

const PRINCESS_F0: PixelGrid = [
  '.....oGGGGoo....',
  '....oYYYYYYYo...',
  '...oYYPPPPPPYo..',
  '...oYPPEPPPEYo..',
  '...oYYPPPPPPYo..',
  '...oYYWWWWWWYo..',
  '..oRYWWGGGGYRo..',
  '..oRWWWWWWWWRo..',
  '..oRRWWWWWWWRo..',
  '..oRRRGGGGGRRo..',
  '..oRRWWWWWWWRo..',
  '..oRRWWWWWWWRo..',
  '..oRRRRRRRRRRo..',
  '...oooooooooo...',
  '................',
  '................',
];

const PRINCESS_F1: PixelGrid = [
  '..W..oGGGGoo..W.',
  '....oYYYYYYYo...',
  '...oYYPPPPPPYo..',
  '...oYPPEPPPEYo..',
  '...oYYPPPPPPYo..',
  '...oYYWWWWWWYo..',
  '..oRYWWGGGGYRo..',
  '..oRWWWWWWWWRo..',
  '..oRRWWWWWWWRo..',
  '..oRRRGGGGGRRo..',
  '..oRRWWWWWWWRo..',
  '..oRRWWWWWWWRo..',
  '..oRRRRRRRRRRo..',
  '...oooooooooo...',
  '................',
  '................',
];

const KNIGHT_SPIRIT_F0: PixelGrid = [
  '......oooo......',
  '.....oWWWWo.....',
  '....oCCWWCCo....',
  '...oCCooooCCo...',
  '...oCoWooWoCo...',
  '...oCCooooCCo...',
  '..ooCCCCCCCCoo..',
  '..oCCCWWWWCCCo..',
  '..oCCCWCCWCCCo..',
  '...oCCWWWWCCo...',
  '...oCCWCCWCCo...',
  '....oCCWWCCo....',
  '....oC.WW.Co....',
  '.....o.WW.o.....',
  '.......oo.......',
  '................',
];

const KNIGHT_SPIRIT_F1: PixelGrid = [
  '..W...oooo...W..',
  '.....oWWWWo.....',
  '....oCCWWCCo....',
  '...oCCooooCCo...',
  '...oCoWooWoCo...',
  '...oCCooooCCo...',
  '..ooCCCCCCCCoo..',
  '..oCCCWWWWCCCo..',
  '..oCCCWCCWCCCo..',
  '...oCCWWWWCCo...',
  '...oCCWCCWCCo...',
  '....oCCWWCCo....',
  '....oC.WW.Co....',
  '....W..WW..W....',
  '.......oo.......',
  '................',
];

export const NPC_SPRITES: Record<NpcId, SpriteDefinition> = {
  npc_fairy: {
    frames: [FAIRY_F0, FAIRY_F1],
    palette: {
      o: '#151c24',
      Y: '#f7d165',
      P: '#fce0c5',
      E: '#2e5984',
      C: '#7de8ff',
      W: '#ffffff',
    },
  },
  npc_altar_1: {
    frames: [ALTAR_F0, ALTAR_F1],
    palette: {
      o: '#14110f',
      S: '#6d7582',
      h: '#a1aab8',
      D: '#3b404a',
      G: '#e8b948',
      F: '#ff962e',
      W: '#fff4bd',
    },
  },
  npc_altar_2: {
    frames: [ALTAR_F0, ALTAR_F1],
    palette: {
      o: '#120d14',
      S: '#3d3645',
      h: '#6c627a',
      D: '#211c26',
      G: '#ebb238',
      F: '#45e0d3',
      W: '#d9fffb',
    },
  },
  npc_elder_1: {
    frames: [ELDER_F0, ELDER_F1],
    palette: {
      o: '#1a130e',
      H: '#d9d4c7',
      P: '#f2cba7',
      E: '#2b2420',
      W: '#f5f2eb',
      R: '#7d5432',
      L: '#b07b4a',
      G: '#e8ba46',
      D: '#4a301c',
      T: '#6e4526',
    },
  },
  npc_elder_2: {
    frames: [ELDER_F0, ELDER_F1],
    palette: {
      o: '#0e1320',
      H: '#dbe8f5',
      P: '#f0d2ba',
      E: '#294c7a',
      W: '#ffffff',
      R: '#2e4e7d',
      L: '#5985c4',
      G: '#63d8ff',
      D: '#1a2e4d',
      T: '#8ca1ba',
    },
  },
  npc_scholar: {
    frames: [SCHOLAR_F0, SCHOLAR_F1],
    palette: {
      o: '#12161c',
      H: '#5c4636',
      P: '#f5d2b3',
      E: '#1f2933',
      T: '#2e6e73',
      G: '#d9b566',
      D: '#1c4247',
      W: '#f5ebd6',
      M: '#9c7d56',
    },
  },
  npc_merchant: {
    frames: [MERCHANT_F0, MERCHANT_F1],
    palette: {
      o: '#1a110c',
      C: '#8f4729',
      H: '#c46f43',
      P: '#f0c8a5',
      E: '#261a14',
      G: '#e8b948',
      D: '#542918',
      Y: '#ffe073',
      W: '#fff9d6',
    },
  },
  npc_princess: {
    frames: [PRINCESS_F0, PRINCESS_F1],
    palette: {
      o: '#1f1216',
      G: '#f5c84c',
      Y: '#f0b84d',
      P: '#ffe0c7',
      E: '#355c8a',
      W: '#fff7f0',
      R: '#c9384a',
    },
  },
  npc_knight_spirit: {
    frames: [KNIGHT_SPIRIT_F0, KNIGHT_SPIRIT_F1],
    palette: {
      o: '#1c3c4d',
      C: '#6ed8eb',
      W: '#dcfaff',
    },
  },
};

// ============================================================================
// 6. HERO KNIGHT SPRITES (4 DIRECTIONS x 2 FRAMES + GEAR TIER VISUAL UPGRADE)
// ============================================================================

// ============================================================================
// 6. SIX COMPLETELY DISTINCT 24x24 HERO RANK SILHOUETTES (RANKS 0..5)
//    Each rank has bespoke 24x24 geometry x 4 directions x 2 animated frames!
// ============================================================================

// --- RANK 0: 流浪见习剑士 (Novice Squire) ---
// Unhelmeted spiky hair, cloth headband, simple traveler tunic, tiny wooden buckler, short iron dirk.
const HERO_R0_DOWN_F0: PixelGrid = [
  '........................',
  '........................',
  '........................',
  '.........oo..oo.........',
  '........oHhooHho........',
  '.......oHhHHHhhHo.......',
  '......oHRRRRRRRHRo......',
  '......oHPPPPPPPPPo......',
  '......oPPEPPPPPEPo......',
  '.......oPPPPPPPPo.......',
  '.......ooCCCCCCoo.......',
  '......oCCTTTTTTCCo......',
  '.....oWSSoTTTTToBo......',
  '....oWSSSoTLLLTToBo.....',
  '....oWSSSoTLGLToBBo.....',
  '.....oSSooTTTTToGo......',
  '......ooo.oTTTTooo......',
  '..........oTttTo........',
  '.........oTo..oTo.......',
  '.........oDo..oDo.......',
  '........oDDo..oDDo......',
  '........ooo....ooo......',
  '........................',
  '........................',
];

const HERO_R0_DOWN_F1: PixelGrid = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.........oo..oo.........',
  '........oHhooHho........',
  '.......oHhHHHhhHo.......',
  '......oHRRRRRRRHRo......',
  '......oHPPPPPPPPPo......',
  '......oPPEPPPPPEPo......',
  '.......oPPPPPPPPo.......',
  '......ooCCCCCCCCoo......',
  '.....oWSCTTTTTTCCoB.....',
  '....oWSSSoTLLLTToBo.....',
  '....oWSSSoTLGLToBBo.....',
  '.....oSSooTTTTToGo......',
  '......ooo.oTTTTooo......',
  '..........oTttTo........',
  '.........oTo..oTo.......',
  '.........oDo..oDo.......',
  '........oDDo..oDDo......',
  '........ooo....ooo......',
  '........................',
  '........................',
];

const HERO_R0_UP_F0: PixelGrid = [
  '........................',
  '........................',
  '........................',
  '.........oo..oo.........',
  '........oHhooHho........',
  '.......oHhHHHhhHo.......',
  '......oHRRRRRRRHRo......',
  '......oHHHHHHHHHHo......',
  '......oHHHHHHHHHHRo.....',
  '.......oHHHHHHHHoRo.....',
  '.......ooCCCCCCoo.......',
  '......oCCCCCCCCCCo......',
  '.....oBoCCCCCCCCoSo.....',
  '....oBBoCCCCCCCCoSSo....',
  '.....oGoCCCCCCCCoSSo....',
  '......ooCCCCCCCCoSo.....',
  '........oCCCCCCooo......',
  '.........oCttCo.........',
  '.........oTo..oTo.......',
  '.........oDo..oDo.......',
  '........oDDo..oDDo......',
  '........ooo....ooo......',
  '........................',
  '........................',
];

const HERO_R0_UP_F1: PixelGrid = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.........oo..oo.........',
  '........oHhooHho........',
  '.......oHhHHHhhHo.......',
  '......oHRRRRRRRHRo......',
  '......oHHHHHHHHHHRo.....',
  '.......oHHHHHHHHoRRo....',
  '.......ooCCCCCCoo.......',
  '......oCCCCCCCCCCo......',
  '.....oBoCCCCCCCCoSo.....',
  '....oBBoCCCCCCCCoSSo....',
  '.....oGoCCCCCCCCoSSo....',
  '......ooCCCCCCCCoSo.....',
  '........oCCCCCCooo......',
  '.........oCttCo.........',
  '.........oTo..oTo.......',
  '.........oDo..oDo.......',
  '........oDDo..oDDo......',
  '........ooo....ooo......',
  '........................',
  '........................',
];

const HERO_R0_LEFT_F0: PixelGrid = [
  '........................',
  '........................',
  '........................',
  '.........oo..oo.........',
  '........oHhooHho........',
  '.......oHhHHHHhHo.......',
  '.......oRRRRRRHHRo......',
  '.......oPPPPPPHHoR......',
  '.......oPEPPPPHHo.......',
  '........oPPPPPHo........',
  '........ooCCCCoo........',
  '.......oTTTTCCCCo.......',
  '.....oBoTTTTCCCCo.......',
  '....oBGoTLLLCCCCo.......',
  '.....oo.oTTTCCCCo.......',
  '........oTTTCCCo........',
  '.........oTTtCCo........',
  '.........oTTttCo........',
  '.........oTo.oTo........',
  '.........oDo.oDo........',
  '........oDDo.oDDo.......',
  '........ooo...ooo.......',
  '........................',
  '........................',
];

const HERO_R0_LEFT_F1: PixelGrid = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.........oo..oo.........',
  '........oHhooHho........',
  '.......oHhHHHHhHo.......',
  '.......oRRRRRRHHRo......',
  '.......oPPPPPPHHoR......',
  '.......oPEPPPPHHo.......',
  '........ooCCCCoo........',
  '.....oBoTTTTCCCCo.......',
  '....oBGoTTTTCCCCCo......',
  '.....oo.oTLLLCCCCo......',
  '........oTTTTCCCo.......',
  '.........oTTtCCo........',
  '.........oTTttCo........',
  '.........oTo.oTo........',
  '.........oDo.oDo........',
  '........oDDo.oDDo.......',
  '........ooo...ooo.......',
  '........................',
  '........................',
  '........................',
];

const HERO_R0_PALETTE: Palette = {
  o: '#141218',
  H: '#7c4d2e',
  h: '#b87d4f',
  R: '#cc4747',
  P: '#f7d5b5',
  E: '#222636',
  T: '#687687',
  t: '#424c5c',
  L: '#5e3d24',
  G: '#deb35c',
  C: '#8c5e3e',
  S: '#8a623c',
  W: '#c99c66',
  B: '#cdd8e4',
  D: '#353c4a',
};

// --- RANK 1: 铁壁守卫 (Iron Vanguard) ---
// Full closed iron sallet helmet + short crimson plume, steel pauldrons, riveted iron round shield, straight steel longsword.
const HERO_R1_DOWN_F0: PixelGrid = [
  '........................',
  '..........oooo..........',
  '.........oPPPPo.........',
  '........ooPPPPoo........',
  '.......oAAHHHHAAo...W...',
  '......oAAHHHHHHAAo..BW..',
  '......oAAvvvvvvAAo..BW..',
  '......oAAvvAAvvAAo..BW..',
  '......oAAvvvvvvAAo..BW..',
  '.......oAAAAAAAAo...BW..',
  '.....oooAACHHCAAooo.BW..',
  '....oHHAACAAAAACAAHoBW..',
  '...oSSSoAAHHHHAAoAAoGGo.',
  '..oSGGSSoAAAAAAoAAAoGGo.',
  '..oSGWSSoAAGGAHoAAooo...',
  '..oSGGSSoAAAAAAoAo......',
  '...oSSSo.oAAAAAo........',
  '....ooo..oADDDDo........',
  '........oAAo.oAAo.......',
  '........oDDo.oDDo.......',
  '.......oAAAo.oAAAo......',
  '.......oooo...oooo......',
  '........................',
  '........................',
];

const HERO_R1_DOWN_F1: PixelGrid = [
  '........................',
  '........................',
  '..........oooo......W...',
  '.........oPPPPo.....BW..',
  '........ooPPPPoo....BW..',
  '.......oAAHHHHAAo...BW..',
  '......oAAHHHHHHAAo..BW..',
  '......oAAvvvvvvAAo..BW..',
  '......oAAvvAAvvAAo..BW..',
  '......oAAvvvvvvAAo..BW..',
  '.....oooAAAAAAAAooo.BW..',
  '....oHHAACAHHACAAHo.GGo.',
  '...oSSSoAAHHHHAAoAAoGGo.',
  '..oSGGSSoAAAAAAoAAAooo..',
  '..oSGWSSoAAGGAHoAAo.....',
  '..oSGGSSoAAAAAAoAo......',
  '...oSSSo.oAAAAAo........',
  '....ooo..oADDDDo........',
  '........oAAo.oAAo.......',
  '........oDDo.oDDo.......',
  '.......oAAAo.oAAAo......',
  '.......oooo...oooo......',
  '........................',
  '........................',
];

const HERO_R1_UP_F0: PixelGrid = [
  '........................',
  '..........oooo..........',
  '.........oPPPPo.........',
  '....W...ooPPPPoo........',
  '...WB..oAAHHHHAAo.......',
  '...WB.oAAHHHHHHAAo......',
  '...WB.oAAAAAAAAAAo......',
  '...WB.oAAHHHHHHAAo......',
  '...WB.oAAAAAAAAAAo......',
  '...WB..oAAAAAAAAo.......',
  '...WBoooCCCCCCCCooo.....',
  '..oGGoHHCCCCCCCCAAHo....',
  '..oGGoAACCCCCCCCoSSSo...',
  '...oooAACCCCCCCCoSGGSo..',
  '......oACCCCCCCCoSGWSo..',
  '.......oCCCCCCCCoSGGSo..',
  '........oCCCCCCo.oSSSo..',
  '........oCCDDCCo..ooo...',
  '........oAAo.oAAo.......',
  '........oDDo.oDDo.......',
  '.......oAAAo.oAAAo......',
  '.......oooo...oooo......',
  '........................',
  '........................',
];

const HERO_R1_UP_F1: PixelGrid = [
  '........................',
  '........................',
  '....W.....oooo..........',
  '...WB....oPPPPo.........',
  '...WB...ooPPPPoo........',
  '...WB..oAAHHHHAAo.......',
  '...WB.oAAHHHHHHAAo......',
  '...WB.oAAAAAAAAAAo......',
  '...WB.oAAHHHHHHAAo......',
  '...WB.oAAAAAAAAAAo......',
  '..oGGo.oCCCCCCCCooo.....',
  '..oGGoHHCCCCCCCCAAHo....',
  '...oooAACCCCCCCCoSSSo...',
  '......oACCCCCCCCoSGGSo..',
  '......oACCCCCCCCoSGWSo..',
  '.......oCCCCCCCCoSGGSo..',
  '........oCCCCCCo.oSSSo..',
  '........oCCDDCCo..ooo...',
  '........oAAo.oAAo.......',
  '........oDDo.oDDo.......',
  '.......oAAAo.oAAAo......',
  '.......oooo...oooo......',
  '........................',
  '........................',
];

const HERO_R1_LEFT_F0: PixelGrid = [
  '........................',
  '..........oooo..........',
  '.........oPPPPPo........',
  '........oPPPPPPAo.......',
  '.......oAAHHHHAAo.......',
  '......oAAHHHHHHAAo......',
  '......ovvvvAAAAAo.......',
  '......oAAvvAAAAAo.......',
  '......ovvvvAAAAAo.......',
  '...W...oAAAAAAAAo.......',
  '...BW..ooAAHHACCoo......',
  '...BW.oGGAAHHACCCo......',
  '...BWoGGoSSSHACCCo......',
  '....oo..oSSGGACCCo......',
  '........oSSSHACCCo......',
  '........oAAAAACCCo......',
  '........oAAAAACCo.......',
  '........oADDDDoCo.......',
  '........oAAo.oAAo.......',
  '........oDDo.oDDo.......',
  '.......oAAAo.oAAAo......',
  '.......oooo...oooo......',
  '........................',
  '........................',
];

const HERO_R1_LEFT_F1: PixelGrid = [
  '........................',
  '........................',
  '..........oooo..........',
  '.........oPPPPPo........',
  '........oPPPPPPAo.......',
  '.......oAAHHHHAAo.......',
  '......oAAHHHHHHAAo......',
  '......ovvvvAAAAAo.......',
  '...W..oAAvvAAAAAo.......',
  '...BW.ovvvvAAAAAo.......',
  '...BW..ooAAHHACCoo......',
  '...BWoGGGAAHHACCCo......',
  '....oooGoSSSHACCCCo.....',
  '........oSSGGACCCCo.....',
  '........oSSSHACCCo......',
  '........oAAAAACCCo......',
  '........oAAAAACCo.......',
  '........oADDDDoCo.......',
  '........oAAo.oAAo.......',
  '........oDDo.oDDo.......',
  '.......oAAAo.oAAAo......',
  '.......oooo...oooo......',
  '........................',
  '........................',
];

const HERO_R1_PALETTE: Palette = {
  o: '#12141a',
  P: '#db4444',
  C: '#8f2734',
  A: '#748499',
  H: '#c4d2e3',
  W: '#f0f6fc',
  v: '#1a202c',
  S: '#5f6d80',
  G: '#d9ac50',
  B: '#d6e3f0',
  D: '#3b4554',
};

// --- RANK 2: 秘银破魔者 (Mithril Slayer) ---
// Sleek silver winged-crest helm, billowing long sky-blue cloak, sapphire kite shield, glowing ice-blue mithril blade.
const HERO_R2_DOWN_F0: PixelGrid = [
  '.....................c..',
  '.......o.......o....cW..',
  '......oWcooooocWo...BW..',
  '.....oWWcHHHHcWWo..cBW..',
  '......oAAHHHHAAo...cBW..',
  '......oAAooooAAo...cBW..',
  '......oAoEooEoAo...cBW..',
  '......oAAooooAAo...cBW..',
  '.......oAAHHAAo....cBW..',
  '....oooCCAHHACCooo.cBW..',
  '...oCCCHHAAAAHHCCCoGGo..',
  '..oSSGSoAAWWAAoCCCoGG...',
  '..oSGGSoAAAAAAoCCCoo....',
  '..oSGWSoAAccAAoCCCo.....',
  '..oSGGSoAAAAAAoCCCo.....',
  '...oSSSoAAAAAAoCCo......',
  '...oCSo.oAAAAo.oCo......',
  '...oCCo.oADDAo.oCo......',
  '...oCCo.oAo.oAo.o.......',
  '....oo..oDo.oDo.........',
  '.......oHHo.oHHo........',
  '.......ooo...ooo........',
  '........................',
  '........................',
];

const HERO_R2_DOWN_F1: PixelGrid = [
  '....................cW..',
  '......oW.......Wo...BW..',
  '.....oWWcooooocWWo.cBW..',
  '......oWcHHHHcWo...cBW..',
  '......oAAHHHHAAo...cBW..',
  '......oAAooooAAo...cBW..',
  '......oAoEooEoAo...cBW..',
  '......oAAooooAAo...cBW..',
  '.......oAAHHAAo....cBW..',
  '....oooCCAHHACCooo.GGo..',
  '..oCCCCHHAAAAHHCCCoGG...',
  '..oSSGSoAAWWAAoCCCoo....',
  '..oSGGSoAAAAAAoCCCo.....',
  '..oSGWSoAAccAAoCCCo.....',
  '..oSGGSoAAAAAAoCCCo.....',
  '...oSSSoAAAAAAoCCCo.....',
  '..oCCSo.oAAAAo.oCCo.....',
  '..oCCo..oADDAo..oCo.....',
  '...oo...oAo.oAo.........',
  '........oDo.oDo.........',
  '.......oHHo.oHHo........',
  '.......ooo...ooo........',
  '........................',
  '........................',
];

const HERO_R2_UP_F0: PixelGrid = [
  '..c.....................',
  '..Wc...o.......o........',
  '..WB..oWcooooocWo.......',
  '..WBcoWWcHHHHcWWo.......',
  '..WBc..oAAHHHHAAo.......',
  '..WBc..oAAWWWWAAo.......',
  '..WBc..oAAHHHHAAo.......',
  '..WBc..oAAAAAAAAo.......',
  '..WBc...oAAHHAAo........',
  '..WBcoooCCCCCCCCooo.....',
  '..oGGoCCcCCCCCCcCCCo....',
  '...GGooCcCCCCCCcCoSSo...',
  '....ooCCcCCCCCCcCoSGSo..',
  '.....oCCcCCCCCCcCoSGSo..',
  '.....oCCcCCCCCCcCoSGSo..',
  '.....oCCcCCCCCCcCoSSo...',
  '.....oCCcCCCCCCcCooo....',
  '.....oCCcCCCCCCcCo......',
  '......oCCcCCCCcCo.......',
  '.......oDo....oDo.......',
  '.......oHHo..oHHo.......',
  '.......ooo....ooo.......',
  '........................',
  '........................',
];

const HERO_R2_UP_F1: PixelGrid = [
  '..Wc....................',
  '..WB..oW.......Wo.......',
  '..WBcoWWcooooocWWo......',
  '..WBc..oWcHHHHcWo.......',
  '..WBc..oAAHHHHAAo.......',
  '..WBc..oAAWWWWAAo.......',
  '..WBc..oAAHHHHAAo.......',
  '..WBc..oAAAAAAAAo.......',
  '..WBc...oAAHHAAo........',
  '..oGGoooCCCCCCCCooo.....',
  '...GGCCCcCCCCCCcCCCo....',
  '....ooCCcCCCCCCcCoSSo...',
  '.....oCCcCCCCCCcCoSGSo..',
  '.....oCCcCCCCCCcCoSGSo..',
  '.....oCCcCCCCCCcCoSGSo..',
  '....oCCCcCCCCCCcCoSSo...',
  '....oCCCcCCCCCCcCooo....',
  '....oCCCcCCCCCCcCCo.....',
  '.....ooCCcCCCCcCoo......',
  '.......oDo....oDo.......',
  '.......oHHo..oHHo.......',
  '.......ooo....ooo.......',
  '........................',
  '........................',
];

const HERO_R2_LEFT_F0: PixelGrid = [
  '..c.....................',
  '..Wc......oooo..oo......',
  '..WB.....oHHHHooWco.....',
  '..WBc...oAAHHHHWWco.....',
  '..WBc...oAAooooWWo......',
  '..WBc...oAoEEoAAo.......',
  '..WBc...oAAooAAAo.......',
  '..WBc....oAAHHAAo.......',
  '..WBc....ooCCCCooo......',
  '..oGG...oHHAAcCCCCo.....',
  '...GGoo.oSSGAcCCCCCo....',
  '....ooo.oSGWAcCCCCCCo...',
  '........oSGGAcCCCCCCo...',
  '........oSSSAcCCCCCCo...',
  '........oAAAAcCCCCCCo...',
  '.........oAAAcCCCCCo....',
  '.........oADDoCCCCo.....',
  '.........oAo.oAoCCo.....',
  '.........oDo.oDo.o......',
  '........oHHo.oHHo.......',
  '........ooo...ooo.......',
  '........................',
  '........................',
  '........................',
];

const HERO_R2_LEFT_F1: PixelGrid = [
  '.cW.....................',
  '..WB......oooo...oo.....',
  '..WBc....oHHHHooWWco....',
  '..WBc...oAAHHHHcWWo.....',
  '..WBc...oAAooooAAo......',
  '..WBc...oAoEEoAAo.......',
  '..WBc...oAAooAAAo.......',
  '..WBc....oAAHHAAo.......',
  '..oGG....ooCCCCooo......',
  '...GGoo.oHHAAcCCCCCo....',
  '....ooo.oSSGAcCCCCCCo...',
  '........oSGWAcCCCCCCCo..',
  '........oSGGAcCCCCCCCo..',
  '........oSSSAcCCCCCCo...',
  '........oAAAAcCCCCCCo...',
  '.........oAAAcCCCCCo....',
  '.........oADDoCCCCo.....',
  '.........oAo.oAoCCo.....',
  '.........oDo.oDo.oo.....',
  '........oHHo.oHHo.......',
  '........ooo...ooo.......',
  '........................',
  '........................',
  '........................',
];

const HERO_R2_PALETTE: Palette = {
  o: '#0e1421',
  W: '#ffffff',
  H: '#d6e8fa',
  A: '#8ba9c9',
  C: '#2b6ac4',
  c: '#5cc4ff',
  S: '#1d4b96',
  G: '#8ceaff',
  B: '#a8f0ff',
  D: '#394f6e',
  E: '#8ef5ff',
};

// --- RANK 3: 皇家骑士团长 (Knight Commander) ---
// Grand tall horned/winged gilded helmet, broad royal blue-and-gold mantle cape, tall ornate tower shield, wide knight greatsword.
const HERO_R3_DOWN_F0: PixelGrid = [
  '.........ooPPoo......W..',
  '......ooGoPPPPoGoo..WBc.',
  '.....oGGooGGGGooGGo.WBc.',
  '......oGAAHHHHAAoG..WBc.',
  '......oGAAooooAAGo..WBc.',
  '......oAAoEooEoAAo..WBc.',
  '......oGAAooooAAGo..WBc.',
  '.......oGGHHHHGGo...WBc.',
  '....oooCGGAAAAAGGoo.WBc.',
  '...oCCGGHHAAAAHHGGo.WBc.',
  '..oGGGGSoAAWWAAoCCoGGGG.',
  '.oGSSSSGoAAGGAHoCCooGG..',
  '.oGSGGSGoAAAAAAoCCCoG...',
  '.oGSSSSGoAAGGAHoCCCo....',
  '.oGSGGSGoAAAAAAoCCCo....',
  '.oGSSSSGoAAHHAAoCCCo....',
  '..oGGGGooAGGGGaoCCo.....',
  '..oCCGo..oADDAo.oCo.....',
  '..oCCo...oAAoAAo.o......',
  '...oo...oGDooDGo........',
  '........oGGo.oGGo.......',
  '........ooo...ooo.......',
  '........................',
  '........................',
];

const HERO_R3_DOWN_F1: PixelGrid = [
  '........oooPPooo....WB..',
  '.....ooGooPPPPooGoo.WBc.',
  '....oGGGooGGGGooGGGoWBc.',
  '......oGAAHHHHAAoG..WBc.',
  '......oGAAooooAAGo..WBc.',
  '......oAAoEooEoAAo..WBc.',
  '......oGAAooooAAGo..WBc.',
  '.......oGGHHHHGGo...WBc.',
  '....oooCGGAAAAAGGoo.WBc.',
  '..oCCCGGHHAAAAHHGGoGGGG.',
  '..oGGGGSoAAWWAAoCCooGG..',
  '.oGSSSSGoAAGGAHoCCCoG...',
  '.oGSGGSGoAAAAAAoCCCo....',
  '.oGSSSSGoAAGGAHoCCCo....',
  '.oGSGGSGoAAAAAAoCCCo....',
  '.oGSSSSGoAAHHAAoCCCo....',
  '..oGGGGooAGGGGaoCCCo....',
  '.oCCCGo..oADDAo..oCo....',
  '..oCCo...oAAoAAo..o.....',
  '........oGDooDGo........',
  '........oGGo.oGGo.......',
  '........ooo...ooo.......',
  '........................',
  '........................',
];

const HERO_R3_UP_F0: PixelGrid = [
  '..W......ooPPoo.........',
  '.cBW..ooGoPPPPoGoo......',
  '.cBW.oGGooGGGGooGGo.....',
  '.cBW..oGAAHHHHAAoG......',
  '.cBW..oGAAWWWWAAoG......',
  '.cBW..oGAAHHHHAAoG......',
  '.cBW..oGAAAAAAAAoG......',
  '.cBW...oGGHHHHGGo.......',
  '.cBWoooGGCCCCCCGGooo....',
  '.cBWGGGCCCCCCCCCCGGGo...',
  'GGGGooCCCCCCCCCCoGGGGo..',
  '..GGoCCCCCCCCCCCoGSSGGo.',
  '...GoCCCCCCCCCCCoGSGGGo.',
  '....oCCCCCCCCCCCoGSSGGo.',
  '....oCCCCCCCCCCCoGSGGGo.',
  '....oCCCCCCCCCCCoGSSGGo.',
  '....oCCCCCCCCCCCoGGGGo..',
  '....oGGCCCCCCCCGGoooo...',
  '.....oGGGGGGGGGGoo......',
  '.......oGDo..oDGo.......',
  '.......oGGo..oGGo.......',
  '.......ooo....ooo.......',
  '........................',
  '........................',
];

const HERO_R3_UP_F1: PixelGrid = [
  '.BW.....oooPPooo........',
  '.cBW.ooGooPPPPooGoo.....',
  '.cBWoGGGooGGGGooGGGo....',
  '.cBW..oGAAHHHHAAoG......',
  '.cBW..oGAAWWWWAAoG......',
  '.cBW..oGAAHHHHAAoG......',
  '.cBW..oGAAAAAAAAoG......',
  '.cBW...oGGHHHHGGo.......',
  '.cBWoooGGCCCCCCGGooo....',
  'GGGGGGGCCCCCCCCCCGGGo...',
  '..GGoCCCCCCCCCCCoGGGGo..',
  '...GoCCCCCCCCCCCoGSSGGo.',
  '...oCCCCCCCCCCCCoGSGGGo.',
  '...oCCCCCCCCCCCCoGSSGGo.',
  '...oCCCCCCCCCCCCoGSGGGo.',
  '...oCCCCCCCCCCCCoGSSGGo.',
  '...oCCCCCCCCCCCCoGGGGo..',
  '...oGGCCCCCCCCCCGGooo...',
  '....ooGGGGGGGGGGoo......',
  '.......oGDo..oDGo.......',
  '.......oGGo..oGGo.......',
  '.......ooo....ooo.......',
  '........................',
  '........................',
];

const HERO_R3_LEFT_F0: PixelGrid = [
  '.W.......oooPPoo........',
  'WBc.....oPPPPPGGo.......',
  'WBc....oGGHHHHGGoo......',
  'WBc...oGAAHHHHAAoGo.....',
  'WBc...oGAAooooAAo.......',
  'WBc...oAAoEEooAAo.......',
  'WBc...oGAAooooAAo.......',
  'WBc....oGGHHHHGGo.......',
  'WBc....ooGGCCCCGoo......',
  'GGGG..oGGHHAAgCCCCo.....',
  '.GGoooGSSSSGAgCCCCCo....',
  '..G..oGSGGSGAgCCCCCCo...',
  '.....oGSSSSGAgCCCCCCCo..',
  '.....oGSGGSGAgCCCCCCCo..',
  '.....oGSSSSGAgCCCCCCGo..',
  '......oGGGGAAgCCCCCGo...',
  '........oAADDoCCCCGo....',
  '........oAAoAAoCCGo.....',
  '........oGDoDGo.oo......',
  '.......oGGo.oGGo........',
  '.......ooo...ooo........',
  '........................',
  '........................',
  '........................',
];

const HERO_R3_LEFT_F1: PixelGrid = [
  'WB......ooooPPoo........',
  'WBc....oPPPPPPGGo.......',
  'WBc...oGGGHHHHGGoo......',
  'WBc...oGAAHHHHAAoGo.....',
  'WBc...oGAAooooAAo.......',
  'WBc...oAAoEEooAAo.......',
  'WBc...oGAAooooAAo.......',
  'WBc....oGGHHHHGGo.......',
  'GGGG...ooGGCCCCGoo......',
  '.GGoooGGHHAAgCCCCCo.....',
  '..G..oGSSSSGAgCCCCCCo...',
  '.....oGSGGSGAgCCCCCCCo..',
  '.....oGSSSSGAgCCCCCCCCo.',
  '.....oGSGGSGAgCCCCCCCG..',
  '.....oGSSSSGAgCCCCCCGo..',
  '......oGGGGAAgCCCCCGo...',
  '........oAADDoCCCCGo....',
  '........oAAoAAoCCGo.....',
  '........oGDoDGo.oo......',
  '.......oGGo.oGGo........',
  '.......ooo...ooo........',
  '........................',
  '........................',
  '........................',
];

const HERO_R3_PALETTE: Palette = {
  o: '#11131d',
  P: '#f7c84d',
  G: '#ebb93e',
  g: '#a6761b',
  a: '#6882a6',
  H: '#e6f1fc',
  A: '#7d96ba',
  C: '#23468f',
  c: '#59b5ff',
  S: '#1a3a7a',
  B: '#cfe8ff',
  W: '#ffffff',
  E: '#ffe985',
  D: '#384b6b',
};

// --- RANK 4: 晨曦圣骑士 (Dawn Paladin) ---
// Radiant crowned paladin helm + hovering golden halo + UNFURLED PIXEL ANGELIC LIGHT WINGS (flapping F0/F1!)
// + crimson-ivory tabard + solar shield + luminous cyan-gold holy sword!
const HERO_R4_DOWN_F0: PixelGrid = [
  '.......GGGGGGGGGG....W..',
  '.WW...oG..WWWW..Go..WCG.',
  'WWLWo...oGWWWWGo...WWCG.',
  'WLLLWoo.oGooooGo..oWLWC.',
  'oWLLLWooGAoEEoAGooWLLWCo',
  '.oWLLLWoGGooooGGooWLLWCo',
  '..oWLLWGGWWGGWWGGWWLLWC.',
  '...oWWGGWWGWWGWWGGWWWC..',
  '...oWGGWWWRGGWRWWGGWGG..',
  '..oGGGGWWRWWWWWRWoGGGG..',
  '.oGWWWWGoWWRRWWoWWooG...',
  '.oGWCCWGoWWGGWWoWWo.....',
  '.oGWWWWGoWWRRWWoWWo.....',
  '.oGWCCWGoWWGGWWoWWo.....',
  '..oGGGGooWWRRWWoGo......',
  '...oooo..oWWWWWo........',
  '........oGGDDGGo........',
  '........oWWo.oWWo.......',
  '........oGGo.oGGo.......',
  '.......oWWGo.oGWWo......',
  '.......oooo...oooo......',
  '..L..................L..',
  '........................',
  '........................',
];

const HERO_R4_DOWN_F1: PixelGrid = [
  '......G.GGGGGGGG.G..WC..',
  '........oGWWWWGo....WCG.',
  '........oGWWWWGo...WWCG.',
  '........oGooooGo...WLWC.',
  'oWW....oGAoEEoAGo...WWCo',
  'WWLWoo.oGGooooGGo.ooWLCW',
  'WLLLWooGGWWGGWWGGooWLLLW',
  'oWLLLWGGWWGWWGWWGGWLLLWo',
  '.oWLLGGWWWRGGWRWWGGLLWo.',
  '..oGGGGWWRWWWWWRWoGGGG..',
  '.oGWWWWGoWWRRWWoWWooG...',
  '.oGWCCWGoWWGGWWoWWo.....',
  '.oGWWWWGoWWRRWWoWWo.....',
  '.oGWCCWGoWWGGWWoWWo.....',
  '..oGGGGooWWRRWWoGo......',
  '...oooo..oWWWWWo........',
  '........oGGDDGGo........',
  '........oWWo.oWWo.......',
  '........oGGo.oGGo.......',
  '.......oWWGo.oGWWo......',
  '.......oooo...oooo......',
  '....W..............W....',
  '........................',
  '........................',
];

const HERO_R4_UP_F0: PixelGrid = [
  '..W....GGGGGGGGGG.......',
  '.GCW..oG..WWWW..Go...WW.',
  '.GCWW...oGWWWWGo...oWLWW',
  '.CWLWo..oGWWWWGo..ooWLLL',
  'oCWLLWooGWWGGWWGooWLLLWo',
  'oCWLLWooGWWWWWWGooWLLWo.',
  '.CWLLWGGWWRRRRWWGGWLLo..',
  '..CWWWGGWRRRRRRWGGWWo...',
  '..GGWGGRRRRRRRRRRGGWo...',
  '..GGGGWRRRGGGGRRRGGGG...',
  '...GooWRRRGGGGRRRoGWWGo.',
  '.....oWRRRRGGRRRRoGWCGo.',
  '.....oWRRRRGGRRRRoGWWGo.',
  '.....oWRRRRGGRRRRoGWCGo.',
  '......oGGRRRRRRGGoGGGo..',
  '.......ooGGGGGGoo.ooo...',
  '........oGGDDGGo........',
  '........oWWo.oWWo.......',
  '........oGGo.oGGo.......',
  '.......oWWGo.oGWWo......',
  '.......oooo...oooo......',
  '....L..............L....',
  '........................',
  '........................',
];

const HERO_R4_UP_F1: PixelGrid = [
  '.CW...G.GGGGGGGG.G......',
  '.GCW....oGWWWWGo........',
  '.GCWW...oGWWWWGo........',
  '.CWLW...oGWWWWGo........',
  'oCWW...oGWWGGWWGo....WWo',
  'WCLWoo.oGWWWWWWGo.ooWLWW',
  'WLLLWooGWWRRRRWWGooWLLLW',
  'oWLLLWGGWRRRRRRWGGWLLLWo',
  '.oWLLGGRRRRRRRRRRGGLLWo.',
  '..GGGGWRRRGGGGRRRGGGG...',
  '...GooWRRRGGGGRRRoGWWGo.',
  '.....oWRRRRGGRRRRoGWCGo.',
  '.....oWRRRRGGRRRRoGWWGo.',
  '.....oWRRRRGGRRRRoGWCGo.',
  '......oGGRRRRRRGGoGGGo..',
  '.......ooGGGGGGoo.ooo...',
  '........oGGDDGGo........',
  '........oWWo.oWWo.......',
  '........oGGo.oGGo.......',
  '.......oWWGo.oGWWo......',
  '.......oooo...oooo......',
  '..W..................W..',
  '........................',
  '........................',
];

const HERO_R4_LEFT_F0: PixelGrid = [
  '.W.....GGGGGGGG.........',
  'WCG...oG..WWWW.o....WW..',
  'WCG...oGWWWWGGo...ooWLW.',
  'WCG..oGGooooWGo..oWLLLWo',
  'WCG..oGAoEEoWGo.oWLLLLWo',
  'WCG..oGGooooWGo.oWLLLWo.',
  'WCG...oGGWWWWGooWLLLWoo.',
  'WCG...ooGRRWWGGWLLWWo...',
  'GGGG..oGGWWGWRRWWWoo....',
  '.GGooGWWWWGWRRRWWo......',
  '..G..oGWCCGWRRRRWo......',
  '.....oGWWWWWRRRRWo......',
  '.....oGWCCGWRRRRWo......',
  '......oGGGGWRRRRWo......',
  '.......ooo.oGGRRWo......',
  '..........oGGDDGGo......',
  '..........oWWo.WWo......',
  '..........oGGo.GGo......',
  '.........oWWGo.GWWo.....',
  '.........oooo..oooo.....',
  '....L...................'.slice(0, 24),
  '........................',
  '........................',
  '........................',
];

const HERO_R4_LEFT_F1: PixelGrid = [
  'WC....G.GGGGGG.G........',
  'WCG.....oGWWWWGo........',
  'WCG....oGWWWWGGo........',
  'WCG...oGGooooWGo.....WW.',
  'WCG...oGAoEEoWGo...ooWLW',
  'WCG...oGGooooWGo..oWLLLW',
  'WCG....oGGWWWWGooWLLLLWo',
  'GGGG...ooGRRWWGGWLLLLWo.',
  '.GGoo.oGGWWGWRRWWWLLWo..',
  '..G..oGWWWWGWRRRWWooo...',
  '.....oGWCCGWRRRRWo......',
  '.....oGWWWWWRRRRWo......',
  '.....oGWCCGWRRRRWo......',
  '......oGGGGWRRRRWo......',
  '.......ooo.oGGRRWo......',
  '..........oGGDDGGo......',
  '..........oWWo.WWo......',
  '..........oGGo.GGo......',
  '.........oWWGo.GWWo.....',
  '.........oooo..oooo.....',
  '..................L.....',
  '........................',
  '........................',
  '........................',
];

const HERO_R4_PALETTE: Palette = {
  o: '#17150e',
  W: '#ffffff',
  L: '#d9f7ff',
  C: '#6ee7ff',
  c: '#38bdf8',
  G: '#f5cb50',
  g: '#b8841c',
  A: '#c8d6e6',
  R: '#cc3547',
  r: '#7d1b28',
  E: '#9ef4ff',
  D: '#8c7648',
};

// --- RANK 5: 微光终焉统帅 (Ember Sovereign) ---
// Blazing sovereign sun-crown + COLOSSAL FLAMING EMBER-GOLD DUAL WINGS & flame cape
// + imperial gilded-obsidian plate + volcanic molten aegis + COLOSSAL BLAZING EMBER GREATSWORD!
const HERO_R5_DOWN_F0: PixelGrid = [
  '.R....G..GGGG..G....RFW.',
  'RFR..oGGWWWWWWGGo..RFFW.',
  'RFFRo.oGGDDDDGGo..RFFWW.',
  'oRFFRoooDooooDoo.RFFWWo.',
  'oRFFFWooDoEEoDooRFFWWoo.',
  '.oRFFFWoDDooDDoRFFWWo...',
  '..oRFFGGDDDDDDGGFFWo....',
  '..oRRGGDDGWWGDDGGFRo....',
  '.oRRGGDDDDGGDDDDGGGGGo..',
  '.oGGGGDDGGGGGGDDooGGG...',
  'oGDDDDGoDDGGDDooRRGGo...',
  'oGDFWFGoDDDDDDoRRFRo....',
  'oGDFRFGoDDGGDDoRRFRo....',
  'oGDFWFGoDDDDDDoRRRo.....',
  '.oGDDDGoDGGGGDoRRo......',
  '..oGGGGooDDDDooRo.......',
  '...oooo.oGDDGGo.........',
  '........oDDoDDo.........',
  '.......oGGDoDGGo........',
  '.......oDDDoDDDo........',
  '......oGGGGoGGGGo.......',
  '......oooo..oooo........',
  '...F................F...',
  '........................',
];

const HERO_R5_DOWN_F1: PixelGrid = [
  'R...G.G..GWWG..G.G.RFFW.',
  'RFR..oGGWWWWWWGGo.RFFWW.',
  'RFFR..oGGDDDDGGo..RFFWW.',
  'oRFFRoooDooooDoo.RFFWWo.',
  'oRFFWRooDoWWoDo.oRFFWo..',
  'oRFFFWooDDooDDooRFFWFR..',
  'oRFFFWGGDDDDDDGGWFFFRo..',
  '.oRFFGGDDGWWGDDGGFFRo...',
  '.oRRGGDDDDGGDDDDGGGGGo..',
  '.oGGGGDDGGGGGGDDooGGG...',
  'oGDDDDGoDDGGDDooRRGGo...',
  'oGDFWFGoDDDDDDoRRFFRo...',
  'oGDFRFGoDDGGDDoRRFFRo...',
  'oGDFWFGoDDDDDDoRRFRo....',
  '.oGDDDGoDGGGGDoRRRo.....',
  '..oGGGGooDDDDooRRo......',
  '...oooo.oGDDGGo.........',
  '........oDDoDDo.........',
  '.......oGGDoDGGo........',
  '.......oDDDoDDDo........',
  '......oGGGGoGGGGo.......',
  '......oooo..oooo........',
  '.F......W....W......F...',
  '........................',
];

const HERO_R5_UP_F0: PixelGrid = [
  '.WFR....G..GGGG..G....R.',
  '.WFFR..oGGWWWWWWGGo..RFR',
  '.WWFFR..oGGDDDDGGo..RFFR',
  '.oWWFFRooGDDDDDDGooRFFRo',
  '..ooWWFFoGDDDDDDGoWFFFRo',
  '...oWWFFoGDDDDDDGoWFFRo.',
  '....oWFFGGRRRRRRGGFFRo..',
  '....oRFGGRRFFFFRRGGRRo..',
  '..oGGGGGRRRFFFFRRRGGGRo.',
  '...GGGooRRRGGGGGRRoGGGGo',
  '...oGGRRoRRGGGGGRoGDDDGo',
  '....oRFRoRRRRRRRRoGDFWGo',
  '....oRFRoRRRRRRRRoGDFRGo',
  '.....oRRoRRRFFRRRoGDFWGo',
  '......oRoRRFFFFRRoGDDDGo',
  '.......oRGGFFFFGGooGGGo.',
  '........oGDDDDGGo..ooo..',
  '........oDDo.oDDo.......',
  '.......oGGDo.oDGGo......',
  '.......oDDDo.oDDDo......',
  '......oGGGGo.oGGGGo.....',
  '......oooo....oooo......',
  '...F................F...',
  '........................',
];

const HERO_R5_UP_F1: PixelGrid = [
  '.WFFR.G.G..GWWG..G.G....',
  '.WWFFR.oGGWWWWWWGGo.....',
  '.WWFFR..oGGDDDDGGo.....R',
  '.oWWFFRooGDDDDDDGoo..RFR',
  '..oWFFR.oGDDDDDDGo.ooRFR',
  '..RFWFFooGDDDDDDGooWFFFR',
  '..oRFFFWGGRRRRRRGGWFFFRo',
  '...oRFFGGRRFFFFRRGGFFRo.',
  '..oGGGGGRRRFFFFRRRGGGRo.',
  '...GGGooRRRGGGGGRRoGGGGo',
  '...oGGRRoRRGGGGGRoGDDDGo',
  '...oRFFRoRRRRRRRRoGDFWGo',
  '...oRFFRoRRRRRRRRoGDFRGo',
  '....oRFRoRRRFFRRRoGDFWGo',
  '.....oRRoRRFFFFRRoGDDDGo',
  '......oRoGGFFFFGGooGGGo.',
  '........oGDDDDGGo..ooo..',
  '........oDDo.oDDo.......',
  '.......oGGDo.oDGGo......',
  '.......oDDDo.oDDDo......',
  '......oGGGGo.oGGGGo.....',
  '......oooo....oooo......',
  '.F......W....W......F...',
  '........................',
];

const HERO_R5_LEFT_F0: PixelGrid = [
  '.WFR...G..GGGG..G.......',
  '.WFFR.oGGWWWWWWGo....RR.',
  '.WWFFR.oGGDDDDGGo...RFFR',
  '.oWWFFRoDooooDDo..oRFFWR',
  '..oWFFRoDoEEoDDo.oRFFWWo',
  '..oWFFRoDDooDDo.oRFFWWo.',
  '..oWFFR.oGGDDGooRFFFRoo.',
  '..oGGGGGooGDDGGRRFFRo...',
  '...GGGooGDDDDGRRRRFRo...',
  '...oGG.oGDFWFGRRRRRRo...',
  '.......oGDFRFGRRRRFRo...',
  '.......oGDFWFGRRRFFRo...',
  '.......oGDDDDGRRFFRo....',
  '........oGGGGGRRFRo.....',
  '.........oooDDGGRo......',
  '.........oGDDGGo........',
  '.........oDDoDDo........',
  '........oGGDoDGGo.......',
  '........oDDDoDDDo.......',
  '.......oGGGGoGGGGo......',
  '.......oooo..oooo.......',
  '.....F..............F...',
  '........................',
  '........................',
];

const HERO_R5_LEFT_F1: PixelGrid = [
  '.WFFR.G.G.GWWG.G.G......',
  '.WWFFR.oGGWWWWWWGo......',
  '.WWFFR..oGGDDDDGGo...RR.',
  '.oWWFFRoDooooDDo...oRFFR',
  '..oWFFRoDoWWoDDo..oRFFWR',
  '..oWFFRoDDooDDo..oRFFWWo',
  '..oGGGGG.oGGDDGooRFFWWo.',
  '...GGGooGoGDDGGRRFFFRo..',
  '...oGG.oGDDDDGRRRRFFRo..',
  '.......oGDFWFGRRRRRFRo..',
  '.......oGDFRFGRRRRFFRo..',
  '.......oGDFWFGRRRFFRo...',
  '.......oGDDDDGRRFFRo....',
  '........oGGGGGRRFRo.....',
  '.........oooDDGGRo......',
  '.........oGDDGGo........',
  '.........oDDoDDo........',
  '........oGGDoDGGo.......',
  '........oDDDoDDDo.......',
  '.......oGGGGoGGGGo......',
  '.......oooo..oooo.......',
  '...F..........W....F....',
  '........................',
  '........................',
];

const HERO_R5_PALETTE: Palette = {
  o: '#120809',
  W: '#fff8c7',
  F: '#ff962e',
  R: '#e63724',
  r: '#8f1714',
  G: '#f2bf42',
  g: '#9e6c18',
  D: '#2b2026',
  d: '#4a3842',
  E: '#ffe885',
};

function buildRankDirectionalSprites(
  down: [PixelGrid, PixelGrid],
  up: [PixelGrid, PixelGrid],
  left: [PixelGrid, PixelGrid],
  palette: Palette
): Record<Direction, SpriteDefinition> {
  return {
    down: { size: 24, frames: down, palette },
    up: { size: 24, frames: up, palette },
    left: { size: 24, frames: left, palette },
    right: {
      size: 24,
      frames: [mirrorGrid(left[0]), mirrorGrid(left[1])],
      palette,
    },
  };
}

/**
 * All 6 completely distinct 24x24 Hero Rank silhouettes (Ranks 0..5 x 4 directions x 2 frames).
 */
export const HERO_RANK_SPRITES: readonly Record<Direction, SpriteDefinition>[] = [
  buildRankDirectionalSprites(
    [HERO_R0_DOWN_F0, HERO_R0_DOWN_F1],
    [HERO_R0_UP_F0, HERO_R0_UP_F1],
    [HERO_R0_LEFT_F0, HERO_R0_LEFT_F1],
    HERO_R0_PALETTE
  ),
  buildRankDirectionalSprites(
    [HERO_R1_DOWN_F0, HERO_R1_DOWN_F1],
    [HERO_R1_UP_F0, HERO_R1_UP_F1],
    [HERO_R1_LEFT_F0, HERO_R1_LEFT_F1],
    HERO_R1_PALETTE
  ),
  buildRankDirectionalSprites(
    [HERO_R2_DOWN_F0, HERO_R2_DOWN_F1],
    [HERO_R2_UP_F0, HERO_R2_UP_F1],
    [HERO_R2_LEFT_F0, HERO_R2_LEFT_F1],
    HERO_R2_PALETTE
  ),
  buildRankDirectionalSprites(
    [HERO_R3_DOWN_F0, HERO_R3_DOWN_F1],
    [HERO_R3_UP_F0, HERO_R3_UP_F1],
    [HERO_R3_LEFT_F0, HERO_R3_LEFT_F1],
    HERO_R3_PALETTE
  ),
  buildRankDirectionalSprites(
    [HERO_R4_DOWN_F0, HERO_R4_DOWN_F1],
    [HERO_R4_UP_F0, HERO_R4_UP_F1],
    [HERO_R4_LEFT_F0, HERO_R4_LEFT_F1],
    HERO_R4_PALETTE
  ),
  buildRankDirectionalSprites(
    [HERO_R5_DOWN_F0, HERO_R5_DOWN_F1],
    [HERO_R5_UP_F0, HERO_R5_UP_F1],
    [HERO_R5_LEFT_F0, HERO_R5_LEFT_F1],
    HERO_R5_PALETTE
  ),
];

/** Backwards-compatible hero grid export (points to Rank 1 armored knight 24x24 grids). */
export const HERO_GRIDS: Record<Direction, [PixelGrid, PixelGrid]> = {
  down: HERO_RANK_SPRITES[1].down.frames,
  up: HERO_RANK_SPRITES[1].up.frames,
  left: HERO_RANK_SPRITES[1].left.frames,
  right: HERO_RANK_SPRITES[1].right.frames,
};

/** Backwards-compatible rank palette table (ranks 0..5, Paladin default). */
export const HERO_TIER_PALETTES: readonly Palette[] = [
  HERO_R0_PALETTE,
  HERO_R1_PALETTE,
  HERO_R2_PALETTE,
  HERO_R3_PALETTE,
  HERO_R4_PALETTE,
  HERO_R5_PALETTE,
];

// ============================================================================
// 6B. CLASS-SPECIFIC 6-RANK HERO PALETTES (BERSERKER & ARCANIST)
//     Paladin uses the classic royal-gold / steel / radiant-holy / solar-ember set above.
// ============================================================================

/** 猩红剑豪 (Berserker): obsidian-gunmetal plate, deep blood-crimson cloaks & plumes,
 *  blazing scarlet-white blade edges, and molten blood-ruby wings at Ranks 4-5. */
const BERSERKER_RANK_PALETTES: readonly Palette[] = [
  // Rank 0: Obsidian wild hair, vivid blood headband, charcoal-crimson tunic, scarlet-white dirk
  {
    o: '#140b0e',
    H: '#2a2229',
    h: '#594854',
    R: '#ff2b44',
    P: '#f2ccb0',
    E: '#ff3850',
    T: '#3b242c',
    t: '#24141a',
    L: '#7a1926',
    G: '#ff7043',
    C: '#9e1b2d',
    S: '#3d3038',
    W: '#c43248',
    B: '#ffcfd6',
    D: '#1f161b',
  },
  // Rank 1: Obsidian-gunmetal sallet & plate, blazing crimson plume & cloak, blood-tempered longsword
  {
    o: '#12080b',
    P: '#ff2a40',
    C: '#8c1424',
    A: '#3d3640',
    H: '#786875',
    W: '#fff0f2',
    v: '#2e0810',
    S: '#4a1d28',
    G: '#e85d38',
    B: '#ff7084',
    D: '#221c24',
  },
  // Rank 2: Obsidian-gunmetal winged crest, billowing blood-crimson cloak, blazing scarlet blade
  {
    o: '#14080c',
    W: '#ffe8ec',
    H: '#7d6b75',
    A: '#3a3038',
    C: '#8f1224',
    c: '#ff334b',
    S: '#57111e',
    G: '#ff8a42',
    B: '#ff5268',
    D: '#21171e',
    E: '#ff4258',
  },
  // Rank 3: Grand crimson plume & blood-forged horns, obsidian-gunmetal heavy plate, scarlet greatsword
  {
    o: '#14070a',
    P: '#ff2b44',
    G: '#e04f38',
    g: '#87221b',
    a: '#57434d',
    H: '#8c7882',
    A: '#342930',
    C: '#7d0f1e',
    c: '#ff3b52',
    S: '#4d0d18',
    B: '#ff6678',
    W: '#fff0f2',
    E: '#ff5238',
    D: '#1e1419',
  },
  // Rank 4: Molten blood-ruby wings (L) with obsidian rim (W), fiery orange-red halo (G), scarlet-white blade (C)
  {
    o: '#12070a',
    W: '#594854',
    L: '#ff2e4c',
    C: '#ffe8ec',
    c: '#ff3855',
    G: '#ff5c38',
    g: '#a3261d',
    A: '#3d3038',
    R: '#9e1128',
    r: '#5e0917',
    E: '#ff3b52',
    D: '#261d24',
  },
  // Rank 5: Sovereign blood-ruby blazing wings (F/R), crimson-forged crown (G), obsidian plate (D), white-scarlet blade (W)
  {
    o: '#0e0407',
    W: '#fff0f5',
    F: '#ff244c',
    R: '#990b24',
    r: '#590514',
    G: '#d93855',
    g: '#781428',
    D: '#241e26',
    d: '#453847',
    E: '#ff5277',
  },
];

/** 秘法游侠 (Arcanist): midnight-sapphire & emerald-teal mystic capes/trims, silver-jade armor,
 *  glowing astral-cyan/emerald runeblades, and luminous starry cyan-violet crystal wings at Ranks 4-5. */
const ARCANIST_RANK_PALETTES: readonly Palette[] = [
  // Rank 0: Midnight-sapphire hair, emerald-teal headband & cloak, silver-jade buckler, astral-cyan dirk
  {
    o: '#0c131d',
    H: '#1e425e',
    h: '#52a3cc',
    R: '#2ee6c5',
    P: '#f4d9c6',
    E: '#38f2ff',
    T: '#1d4d5c',
    t: '#12313d',
    L: '#275978',
    G: '#7ce8ff',
    C: '#176e68',
    S: '#254a66',
    W: '#7ee8da',
    B: '#9efcff',
    D: '#162838',
  },
  // Rank 1: Silver-jade plate, emerald-teal plume, midnight-sapphire cloak, cyan-emerald runeblade
  {
    o: '#0b121c',
    P: '#2de6c5',
    C: '#164d6b',
    A: '#4e7585',
    H: '#a8e6dc',
    W: '#e8ffff',
    v: '#0d2233',
    S: '#1b5e66',
    G: '#72d6ff',
    B: '#47e0d3',
    D: '#233b4d',
  },
  // Rank 2: Silver-jade enchanted plate, midnight-teal cloak, vivid emerald-cyan wings & runeblade
  {
    o: '#09141d',
    W: '#e6fffb',
    H: '#9debd9',
    A: '#43737d',
    C: '#134e5e',
    c: '#2ee6a6',
    S: '#183f6e',
    G: '#7af0ff',
    B: '#4af2d8',
    D: '#182f42',
    E: '#5cffe3',
  },
  // Rank 3: Luminous emerald-cyan plume, astral-sapphire horns & midnight mantle, silver-jade heavy plate
  {
    o: '#08111c',
    P: '#3df5d4',
    G: '#5cc8ff',
    g: '#2a6f9c',
    a: '#4b828a',
    H: '#c4f5eb',
    A: '#3f6e78',
    C: '#15346e',
    c: '#38f5c8',
    S: '#114d5c',
    B: '#7af0ff',
    W: '#f0ffff',
    E: '#73ffea',
    D: '#162c42',
  },
  // Rank 4: Luminous starry cyan-violet crystal wings (W/L), emerald-cyan halo (G), midnight-sapphire cape (R), astral blade (C)
  {
    o: '#090e1c',
    W: '#72b8b0',
    L: '#a78bfa',
    C: '#5cf7ff',
    c: '#2ee6c5',
    G: '#38e8d0',
    g: '#1a8580',
    A: '#3b5c78',
    R: '#1a3875',
    r: '#0f214a',
    E: '#7df9ff',
    D: '#1e324a',
  },
  // Rank 5: Cosmic violet & luminous cyan-emerald crystal wings (R/F/W), astral-sapphire crown (G), midnight-sapphire plate (D)
  {
    o: '#070c18',
    W: '#ebffff',
    F: '#4ef2e0',
    R: '#7c4dff',
    r: '#4524a8',
    G: '#38bdf8',
    g: '#1d6fa3',
    D: '#1a334d',
    d: '#356078',
    E: '#80ffea',
  },
];

/** All 3 Hero Classes x 6 Rank palettes (Ranks 0..5). */
export const HERO_CLASS_RANK_PALETTES: Record<HeroClassId, readonly Palette[]> = {
  paladin: HERO_TIER_PALETTES,
  berserker: BERSERKER_RANK_PALETTES,
  arcanist: ARCANIST_RANK_PALETTES,
};

export function getHeroRankPalette(
  rank: HeroRank | number,
  heroClass: HeroClassId = DEFAULT_HERO_CLASS
): Palette {
  const palettes = HERO_CLASS_RANK_PALETTES[heroClass] ?? HERO_TIER_PALETTES;
  const clamped = Math.max(0, Math.min(palettes.length - 1, Math.floor(rank)));
  return palettes[clamped] ?? HERO_R0_PALETTE;
}

export function getHeroGearTier(
  sword: ItemId | null | undefined,
  shield: ItemId | null | undefined
): number {
  const rank = (id: ItemId | null | undefined): number => {
    if (!id) return 0;
    if (id.endsWith('_ember')) return 5;
    if (id.endsWith('_holy')) return 4;
    if (id.endsWith('_knight')) return 3;
    if (id.endsWith('_silver')) return 2;
    if (id.endsWith('_iron')) return 1;
    return 0;
  };
  return Math.max(rank(sword), rank(shield));
}

// ============================================================================
// 7. COVERAGE METADATA (HEADLESS-SAFE FOR VERIFIER TESTS)
// ============================================================================

export const TILE_SPRITE_IDS: readonly BaseTileType[] = [
  'floor',
  'wall',
  'wall_cracked',
  'wall_sealed',
  'lava',
  'void',
  'door_yellow',
  'door_blue',
  'door_red',
  'door_special',
  'stairs_up',
  'stairs_down',
  'torch_wall',
];

export const ITEM_SPRITE_IDS = Object.keys(ITEM_SPRITES) as ItemId[];
export const NPC_SPRITE_IDS = Object.keys(NPC_SPRITES) as NpcId[];
export const MONSTER_SPRITE_IDS = Object.keys(MONSTER_SPRITES) as MonsterId[];
export const HERO_SPRITE_IDS: readonly HeroSpriteKey[] = [
  'hero_up',
  'hero_down',
  'hero_left',
  'hero_right',
];

export const ALL_SPRITE_KEYS: readonly SpriteKey[] = [
  ...TILE_SPRITE_IDS,
  ...ITEM_SPRITE_IDS,
  ...NPC_SPRITE_IDS,
  ...MONSTER_SPRITE_IDS,
  ...HERO_SPRITE_IDS,
];

const ALL_SPRITE_KEY_SET = new Set<string>(ALL_SPRITE_KEYS);

export function hasSprite(key: string): boolean {
  return ALL_SPRITE_KEY_SET.has(key);
}

// ============================================================================
// 8. SPRITE ATLAS & CANVAS / DATA-URL RENDERING (NATIVE 16x16 & 24x24)
// ============================================================================

function paintPixelGrid(
  ctx: CanvasRenderingContext2D,
  grid: PixelGrid,
  palette: Palette,
  size: SpriteSize = SPRITE_SIZE,
  scale: number = 1
): void {
  const rows = Math.min(size, grid.length);
  for (let y = 0; y < rows; y++) {
    const row = grid[y];
    const cols = Math.min(size, row.length);
    for (let x = 0; x < cols; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
}

function createCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export interface SpriteRenderOptions {
  theme?: ActTheme;
  frame?: 0 | 1;
  /** Hero Rank 0..5 (or legacy gear tier 0..5). */
  gearTier?: number;
  /** Playable Hero Class ('paladin' | 'berserker' | 'arcanist', default 'paladin'). */
  heroClass?: HeroClassId;
  /** Output image width & height in pixels (default 48). */
  size?: number;
}

export class SpriteAtlas {
  private cache = new Map<string, HTMLCanvasElement>();
  private dataUrlCache = new Map<string, string>();

  /** Resolve a pixel grid + palette + native pixel dimension (16 or 24) for any sprite key. */
  public resolveSpec(
    key: string,
    theme: ActTheme = 'act1',
    frame: 0 | 1 = 0,
    gearTier: number = 0,
    heroClass: HeroClassId = DEFAULT_HERO_CLASS
  ): SpriteSpec | null {
    const act = ACT_PALETTES[theme] ?? ACT_PALETTES.act1;

    // Hero directional sprites — 3 classes x 6 completely distinct 24x24 Hero Rank silhouettes
    if (key.startsWith('hero_')) {
      const dir = key.slice(5) as Direction;
      const rank = Math.max(0, Math.min(HERO_RANK_SPRITES.length - 1, Math.floor(gearTier)));
      const rankSet = HERO_RANK_SPRITES[rank] ?? HERO_RANK_SPRITES[0];
      const def = rankSet[dir] ?? rankSet.down;
      return {
        grid: def.frames[frame],
        palette: getHeroRankPalette(rank, heroClass),
        size: def.size ?? HI_RES_SPRITE_SIZE,
      };
    }

    // Monsters (16x16 standard mobs, 24x24 Bosses & Act 2/3 Elites)
    if (key in MONSTER_SPRITES) {
      const def = MONSTER_SPRITES[key as MonsterId];
      return {
        grid: def.frames[frame],
        palette: def.palette,
        size: def.size ?? SPRITE_SIZE,
      };
    }

    // Items
    if (key in ITEM_SPRITES) {
      const def = ITEM_SPRITES[key as ItemId];
      return {
        grid: def.frames[frame],
        palette: def.palette,
        size: def.size ?? SPRITE_SIZE,
      };
    }

    // NPCs
    if (key in NPC_SPRITES) {
      const def = NPC_SPRITES[key as NpcId];
      return {
        grid: def.frames[frame],
        palette: def.palette,
        size: def.size ?? SPRITE_SIZE,
      };
    }

    // Tiles
    switch (key as BaseTileType) {
      case 'floor':
        return {
          grid: FLOOR_GRID,
          palette: act.floor,
          size: SPRITE_SIZE,
          bgFill: act.floor['.'],
        };
      case 'wall':
        return { grid: WALL_GRID, palette: act.wall, size: SPRITE_SIZE };
      case 'wall_cracked':
        return {
          grid: frame === 0 ? WALL_CRACKED_F0 : WALL_CRACKED_F1,
          palette: act.cracked,
          size: SPRITE_SIZE,
        };
      case 'wall_sealed':
        return {
          grid: frame === 0 ? WALL_SEALED_F0 : WALL_SEALED_F1,
          palette: act.sealed,
          size: SPRITE_SIZE,
        };
      case 'torch_wall':
        return {
          grid: frame === 0 ? TORCH_WALL_F0 : TORCH_WALL_F1,
          palette: act.torch,
          size: SPRITE_SIZE,
        };
      case 'lava':
        return {
          grid: frame === 0 ? LAVA_F0 : LAVA_F1,
          palette: act.lava,
          size: SPRITE_SIZE,
        };
      case 'void':
        return {
          grid: FLOOR_GRID,
          palette: {},
          size: SPRITE_SIZE,
          bgFill: act.voidBg,
          dotFill: act.voidDot,
        };
      case 'door_yellow':
      case 'door_blue':
      case 'door_red':
        return {
          grid: DOOR_GRID,
          palette: DOOR_PALETTES[key as 'door_yellow' | 'door_blue' | 'door_red'],
          size: SPRITE_SIZE,
        };
      case 'door_special':
        return {
          grid: frame === 0 ? DOOR_SPECIAL_F0 : DOOR_SPECIAL_F1,
          palette: DOOR_SPECIAL_PALETTE,
          size: SPRITE_SIZE,
        };
      case 'stairs_up':
        return {
          grid: frame === 0 ? STAIRS_UP_F0 : STAIRS_UP_F1,
          palette: STAIRS_PALETTE,
          size: SPRITE_SIZE,
        };
      case 'stairs_down':
        return {
          grid: frame === 0 ? STAIRS_DOWN_F0 : STAIRS_DOWN_F1,
          palette: STAIRS_PALETTE,
          size: SPRITE_SIZE,
        };
      default:
        return null;
    }
  }

  /** Get or build a cached native 16x16 or 24x24 offscreen canvas for crisp Canvas2D blitting. */
  public getCanvas(
    key: string,
    theme: ActTheme = 'act1',
    frame: 0 | 1 = 0,
    gearTier: number = 0,
    heroClass: HeroClassId = DEFAULT_HERO_CLASS
  ): HTMLCanvasElement | null {
    const isThemeDependent =
      key === 'floor' ||
      key === 'wall' ||
      key === 'wall_cracked' ||
      key === 'wall_sealed' ||
      key === 'torch_wall' ||
      key === 'lava' ||
      key === 'void';
    const isHero = key.startsWith('hero_');
    const resolvedClass: HeroClassId =
      heroClass in HERO_CLASS_RANK_PALETTES ? heroClass : DEFAULT_HERO_CLASS;
    const cacheKey = `${key}|${isThemeDependent ? theme : '_'}|${frame}|${isHero ? gearTier : 0}|${isHero ? resolvedClass : '_'}`;

    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const spec = this.resolveSpec(key, theme, frame, gearTier, resolvedClass);
    if (!spec) return null;

    const dim = spec.size;
    const canvas = createCanvas(dim, dim);
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;

    if (spec.bgFill) {
      ctx.fillStyle = spec.bgFill;
      ctx.fillRect(0, 0, dim, dim);
    }

    if (spec.dotFill) {
      // Subtle atmospheric stone void speckles
      ctx.fillStyle = spec.dotFill;
      ctx.fillRect(2, 3, 1, 1);
      ctx.fillRect(11, 6, 1, 1);
      ctx.fillRect(6, 12, 1, 1);
      ctx.fillRect(13, 13, 1, 1);
    } else {
      paintPixelGrid(ctx, spec.grid, spec.palette, dim, 1);
    }

    this.cache.set(cacheKey, canvas);
    return canvas;
  }

  /** Render any 16x16 or 24x24 sprite to a crisp upscaled PNG data URL for UI icons & portraits. */
  public renderToDataURL(key: string, options: SpriteRenderOptions = {}): string {
    const theme = options.theme ?? 'act1';
    const frame = options.frame ?? 0;
    const gearTier = options.gearTier ?? 0;
    const heroClass = options.heroClass ?? DEFAULT_HERO_CLASS;
    const size = options.size ?? 48;
    const isHero = key.startsWith('hero_');

    const cacheKey = `${key}|${theme}|${frame}|${gearTier}|${isHero ? heroClass : '_'}|${size}`;
    const existing = this.dataUrlCache.get(cacheKey);
    if (existing) return existing;

    const src = this.getCanvas(key, theme, frame, gearTier, heroClass);
    if (!src) return '';

    const out = createCanvas(size, size);
    if (!out) return '';
    const ctx = out.getContext('2d');
    if (!ctx) return '';
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, src.width, src.height, 0, 0, size, size);

    const url = out.toDataURL('image/png');
    this.dataUrlCache.set(cacheKey, url);
    return url;
  }

  public isBossSprite(monsterId: string): boolean {
    if (monsterId in MONSTER_SPRITES) {
      return Boolean(MONSTER_SPRITES[monsterId as MonsterId].isBoss);
    }
    return false;
  }

  public clearCache(): void {
    this.cache.clear();
    this.dataUrlCache.clear();
  }
}

export const defaultSpriteAtlas = new SpriteAtlas();

/**
 * Convenience helper for UI components (Monster Book, HUD portraits, equipment slots,
 * Dialogue portraits) to render any 16x16 or 24x24 sprite as a crisp nearest-neighbor PNG data URL.
 */
export function renderSpriteToDataURL(
  key: string,
  options?: SpriteRenderOptions
): string {
  return defaultSpriteAtlas.renderToDataURL(key, options);
}
