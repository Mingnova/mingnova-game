/**
 * 《微光魔塔》(Tower of Ember) — Items, Shops (Altars/Elders/Merchant), & NPC Metadata
 */

import type {
  ItemDef,
  ItemId,
  NpcDef,
  NpcId,
  PlayerStats,
  ShopDefinition,
} from '../core/types';

export const INITIAL_PLAYER: PlayerStats = {
  hp: 1000,
  atk: 10,
  def: 10,
  gold: 0,
  exp: 0,
  keys: {
    yellow: 1,
    blue: 0,
    red: 0,
  },
  sword: null,
  shield: null,
  hasMonsterBook: false,
  hasTeleporter: false,
  hasSilverCross: false,
  pickaxes: 0,
  holyWaters: 0,
};

export const ITEMS: Record<ItemId, ItemDef> = {
  // =========================================================================
  // 钥匙 (Keys)
  // =========================================================================
  key_yellow: {
    id: 'key_yellow',
    name: '黄钥匙',
    category: 'key',
    keyColor: 'yellow',
    keyAmount: 1,
    description: '铸铁镀铜的普通钥匙，可开启一扇黄色地牢铁门。',
  },
  key_blue: {
    id: 'key_blue',
    name: '蓝钥匙',
    category: 'key',
    keyColor: 'blue',
    keyAmount: 1,
    description: '镶有蓝晶纹章的秘银钥匙，可开启一扇蓝色重锁宝库门。',
  },
  key_red: {
    id: 'key_red',
    name: '红钥匙',
    category: 'key',
    keyColor: 'red',
    keyAmount: 1,
    description: '铭刻王室火漆的赤金钥匙，可开启一扇守卫圣装的红色大门。',
  },

  // =========================================================================
  // 药水 (Potions & Consumables)
  // =========================================================================
  potion_red: {
    id: 'potion_red',
    name: '小红药水',
    category: 'potion',
    hp: 150,
    description: '装满微光草药的玻璃小瓶，立即回复 150 点生命。',
  },
  potion_blue: {
    id: 'potion_blue',
    name: '中蓝药水',
    category: 'potion',
    hp: 400,
    description: '浓缩炼金愈合剂，立即回复 400 点生命。',
  },
  potion_big: {
    id: 'potion_big',
    name: '大生命药剂',
    category: 'potion',
    hp: 1000,
    description: '古代骑士团珍藏的琥珀秘药，立即回复 1000 点生命。',
  },
  holy_water: {
    id: 'holy_water',
    name: '生命圣水',
    category: 'consumable',
    description: '可随时主动饮用的珍稀圣杯，按当前攻防总和回复巨额生命（至少 +600，按 (攻+防)×6 计算）。',
  },

  // =========================================================================
  // 宝石 (Gems)
  // =========================================================================
  gem_red: {
    id: 'gem_red',
    name: '红宝石',
    category: 'gem',
    atk: 3,
    description: '炽热如炭的魔力晶石，永久提升 3 点攻击力。',
  },
  gem_blue: {
    id: 'gem_blue',
    name: '蓝宝石',
    category: 'gem',
    def: 3,
    description: '沉静如冰的守护晶石，永久提升 3 点防御力。',
  },

  // =========================================================================
  // 5 阶长剑 (Swords)
  // =========================================================================
  sword_iron: {
    id: 'sword_iron',
    name: '铁剑',
    category: 'sword',
    atk: 10,
    tier: 1,
    description: '坚固可靠的制式精铁长剑，提供 +10 攻击力。',
  },
  sword_silver: {
    id: 'sword_silver',
    name: '银剑',
    category: 'sword',
    atk: 25,
    tier: 2,
    description: '秘银锻造的破魔佩剑，提供 +25 攻击力。',
  },
  sword_knight: {
    id: 'sword_knight',
    name: '骑士重剑',
    category: 'sword',
    atk: 50,
    tier: 3,
    description: '昔日守塔骑士团长的双手大剑，提供 +50 攻击力。',
  },
  sword_holy: {
    id: 'sword_holy',
    name: '圣光长剑',
    category: 'sword',
    atk: 85,
    tier: 4,
    description: '流淌晨曦符文的圣殿古剑，提供 +85 攻击力。',
  },
  sword_ember: {
    id: 'sword_ember',
    name: '终焉圣剑',
    category: 'sword',
    atk: 135,
    tier: 5,
    description: '以初代微光余烬重铸的终极圣刃，提供 +135 攻击力。',
  },

  // =========================================================================
  // 5 阶盾牌 (Shields)
  // =========================================================================
  shield_iron: {
    id: 'shield_iron',
    name: '铁盾',
    category: 'shield',
    def: 10,
    tier: 1,
    description: '厚实的铆钉铁圆盾，提供 +10 防御力。',
  },
  shield_silver: {
    id: 'shield_silver',
    name: '银盾',
    category: 'shield',
    def: 25,
    tier: 2,
    description: '铭刻护佑纹章的秘银轻盾，提供 +25 防御力。',
  },
  shield_knight: {
    id: 'shield_knight',
    name: '骑士塔盾',
    category: 'shield',
    def: 50,
    tier: 3,
    description: '能够稳稳架住重骑连斩的巨型塔盾，提供 +50 防御力。',
  },
  shield_holy: {
    id: 'shield_holy',
    name: '圣光圆盾',
    category: 'shield',
    def: 85,
    tier: 4,
    description: '流转金色光晕的圣殿护盾，提供 +85 防御力。',
  },
  shield_ember: {
    id: 'shield_ember',
    name: '神圣庇护',
    category: 'shield',
    def: 135,
    tier: 5,
    description: '承载千年守护誓言的终极圣盾，提供 +135 防御力。',
  },

  // =========================================================================
  // 特殊道具 (Special Relics)
  // =========================================================================
  monster_book: {
    id: 'monster_book',
    name: '怪物手册',
    category: 'special',
    description: '随时按 [M] 查看本层所有怪物属性、特性、战损与攻防临界值。',
  },
  teleporter: {
    id: 'teleporter',
    name: '风之罗盘',
    category: 'special',
    description: '按 [F] 在任意已抵达的楼层间瞬间传送，告别重复跑图。',
  },
  pickaxe: {
    id: 'pickaxe',
    name: '破墙镐',
    category: 'consumable',
    description: '面对符文封印墙时按 [P] 使用，可击碎一面封印墙开启隐藏宝库。',
  },
  silver_cross: {
    id: 'silver_cross',
    name: '圣银十字架',
    category: 'special',
    description: '对【亡灵】与【恶魔】系怪物造成双倍有效伤害！攻克血族与魔影的关键圣物。',
  },
};

export const SHOPS: Record<string, ShopDefinition> = {
  shop_altar_1: {
    id: 'shop_altar_1',
    npcId: 'npc_altar_1',
    name: '微光祭坛（3F · 初级）',
    greeting: '古老的微光在石台上轻轻摇曳。献上金币，便可换取力量（每次祈愿后价格递增 20 金币）。',
    currency: 'gold',
    pricing: 'shared_linear',
    baseCost: 20,
    costStep: 20,
    options: [
      {
        id: 'altar1_hp',
        label: '生命祝福',
        description: '立即增加 600 点生命值',
        hp: 600,
      },
      {
        id: 'altar1_atk',
        label: '锋芒祝福',
        description: '永久提升 4 点攻击力',
        atk: 4,
      },
      {
        id: 'altar1_def',
        label: '坚盾祝福',
        description: '永久提升 4 点防御力',
        def: 4,
      },
    ],
  },
  shop_altar_2: {
    id: 'shop_altar_2',
    npcId: 'npc_altar_2',
    name: '血月祭坛（11F · 进阶）',
    greeting: '血月之下，更炽烈的魔力在祭坛深处涌动。单次赐福增幅远胜石窟祭坛（每次递增 40 金币）。',
    currency: 'gold',
    pricing: 'shared_linear',
    baseCost: 100,
    costStep: 40,
    options: [
      {
        id: 'altar2_hp',
        label: '血月生命礼赞',
        description: '立即增加 1600 点生命值',
        hp: 1600,
      },
      {
        id: 'altar2_atk',
        label: '血月锋刃礼赞',
        description: '永久提升 10 点攻击力',
        atk: 10,
      },
      {
        id: 'altar2_def',
        label: '血月壁垒礼赞',
        description: '永久提升 10 点防御力',
        def: 10,
      },
    ],
  },
  shop_elder_1: {
    id: 'shop_elder_1',
    npcId: 'npc_elder_1',
    name: '试炼长老（5F · 经验传授）',
    greeting: '「你已历经数战，实战感悟可化作真切修为。留心本层东壁的细微暗裂，择一精进吧。」',
    currency: 'exp',
    pricing: 'fixed',
    options: [
      {
        id: 'elder1_atk',
        label: '剑术精进',
        description: '消耗 40 经验，永久 +4 攻击',
        cost: 40,
        atk: 4,
      },
      {
        id: 'elder1_def',
        label: '铁壁锻体',
        description: '消耗 40 经验，永久 +4 防御',
        cost: 40,
        def: 4,
      },
      {
        id: 'elder1_all',
        label: '骑士综合试炼',
        description: '消耗 120 经验，+500 生命、+6 攻击、+6 防御',
        cost: 120,
        hp: 500,
        atk: 6,
        def: 6,
      },
    ],
  },
  shop_elder_2: {
    id: 'shop_elder_2',
    npcId: 'npc_elder_2',
    name: '秘法导师（13F · 高阶传承）',
    greeting: '「血月领主乃亡灵真祖，务必先在 12 层封印墙后取出【圣银十字架】。消耗经验精进修为吧。」',
    currency: 'exp',
    pricing: 'fixed',
    options: [
      {
        id: 'elder2_atk',
        label: '破晓剑典',
        description: '消耗 95 经验，永久 +10 攻击',
        cost: 95,
        atk: 10,
      },
      {
        id: 'elder2_def',
        label: '圣殿护身诀',
        description: '消耗 95 经验，永久 +10 防御',
        cost: 95,
        def: 10,
      },
      {
        id: 'elder2_all',
        label: '大骑士全面洗礼',
        description: '消耗 260 经验，+1200 生命、+14 攻击、+14 防御',
        cost: 260,
        hp: 1200,
        atk: 14,
        def: 14,
      },
    ],
  },
  shop_merchant: {
    id: 'shop_merchant',
    npcId: 'npc_merchant',
    name: '地窟行商（4F · 物资补给）',
    greeting: '「钥匙不够或急需回血时随时找我！别忘了去看看 6 层西壁那道细微暗裂哦！」',
    currency: 'gold',
    pricing: 'fixed',
    options: [
      {
        id: 'merch_yellow_key',
        label: '购买黄钥匙',
        description: '消耗 25 金币，获得 1 把黄钥匙',
        cost: 25,
        keys: { yellow: 1 },
      },
      {
        id: 'merch_blue_key',
        label: '购买蓝钥匙',
        description: '消耗 60 金币，获得 1 把蓝钥匙',
        cost: 60,
        keys: { blue: 1 },
      },
      {
        id: 'merch_potion',
        label: '应急治愈药',
        description: '消耗 40 金币，立即回复 350 生命',
        cost: 40,
        hp: 350,
      },
    ],
  },
};

export const NPCS: Record<NpcId, NpcDef> = {
  npc_fairy: {
    id: 'npc_fairy',
    name: '守塔仙灵',
    title: '微光引路者',
    dialogueId: 'fairy_1f_intro',
  },
  npc_altar_1: {
    id: 'npc_altar_1',
    name: '微光祭坛',
    title: '3F 初级金币祭坛',
    shopId: 'shop_altar_1',
  },
  npc_altar_2: {
    id: 'npc_altar_2',
    name: '血月祭坛',
    title: '11F 进阶金币祭坛',
    shopId: 'shop_altar_2',
  },
  npc_elder_1: {
    id: 'npc_elder_1',
    name: '试炼长老',
    title: '5F 经验导师',
    dialogueId: 'elder_5f_intro',
    shopId: 'shop_elder_1',
  },
  npc_elder_2: {
    id: 'npc_elder_2',
    name: '秘法导师',
    title: '13F 高阶经验导师',
    dialogueId: 'elder_13f_intro',
    shopId: 'shop_elder_2',
  },
  npc_merchant: {
    id: 'npc_merchant',
    name: '地窟行商',
    title: '4F 物资商贩',
    dialogueId: 'merchant_4f_intro',
    shopId: 'shop_merchant',
  },
  npc_scholar: {
    id: 'npc_scholar',
    name: '王室学者',
    title: '被囚的典籍官',
    dialogueId: 'scholar_9f_clue',
  },
  npc_knight_spirit: {
    id: 'npc_knight_spirit',
    name: '古骑士残魂',
    title: '初代先锋守卫',
    dialogueId: 'knight_spirit_15f',
  },
  npc_princess: {
    id: 'npc_princess',
    name: '王女艾琳娜',
    title: '微光血脉继承者',
    dialogueId: 'princess_18f_twist',
  },
};
