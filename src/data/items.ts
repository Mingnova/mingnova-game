/**
 * 《微光魔塔》(Tower of Ember) v4 — 31 Canonical Items, 5-Act Shops (Altars/Elders/Merchant), & 12 NPCs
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
  bombs: 0,
  warpFeathers: 0,
  hasFrostCharm: false,
  hasFlameCharm: false,
};

export const ITEMS: Record<ItemId, ItemDef> = {
  // =========================================================================
  // 钥匙 (Keys — 3)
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
    description: '铭刻王室火漆的赤金钥匙，可开启一扇守卫圣装与秘宝的红色大门。',
  },

  // =========================================================================
  // 药水与主动消耗品 (Potions & Consumables — 7)
  // =========================================================================
  potion_red: {
    id: 'potion_red',
    name: '小红药水',
    category: 'potion',
    hp: 140,
    description: '装满微光草药的玻璃小瓶，立即回复 140 点生命。',
  },
  potion_blue: {
    id: 'potion_blue',
    name: '中蓝药水',
    category: 'potion',
    hp: 360,
    description: '浓缩炼金愈合剂，立即回复 360 点生命。',
  },
  potion_big: {
    id: 'potion_big',
    name: '大生命药剂',
    category: 'potion',
    hp: 900,
    description: '古代骑士团珍藏的琥珀秘药，立即回复 900 点生命。',
  },
  holy_water: {
    id: 'holy_water',
    name: '生命圣水',
    category: 'consumable',
    description:
      '按 [H] 随时主动饮用的珍稀圣杯，按当前攻防总和回复巨额生命（至少 +600，按 (攻+防)×5 计算）。',
  },
  pickaxe: {
    id: 'pickaxe',
    name: '破墙镐',
    category: 'consumable',
    description: '面对符文封印墙时按 [P] 使用，可击碎一面封印墙开启隐藏宝库。',
  },
  bomb: {
    id: 'bomb',
    name: '暗影炸弹',
    category: 'consumable',
    description:
      '按 [X] 直接炸毁面前 1 只非 Boss 怪物（不获得金币与经验），专为突破高损反伤或领域精英而生。',
  },
  warp_feather: {
    id: 'warp_feather',
    name: '对称飞羽',
    category: 'consumable',
    description:
      '按 [C] 预览并瞬移至本层中心对称点 (16-x, 16-y)，可跃入四面封闭的镜像密室或跨越迷宫。',
  },

  // =========================================================================
  // 宝石 (Gems — 2)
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
  // 7 阶长剑 (Swords — 7)
  // =========================================================================
  sword_iron: {
    id: 'sword_iron',
    name: '铁剑',
    category: 'sword',
    atk: 12,
    tier: 1,
    description: '坚固可靠的制式精铁长剑，提供 +12 攻击力。',
  },
  sword_steel: {
    id: 'sword_steel',
    name: '精钢长剑',
    category: 'sword',
    atk: 28,
    tier: 2,
    description: '反复百炼的精钢骑士剑，锋刃凌厉，提供 +28 攻击力。',
  },
  sword_silver: {
    id: 'sword_silver',
    name: '秘银剑',
    category: 'sword',
    atk: 52,
    tier: 3,
    description: '以古墓秘银锻造的破魔佩剑，提供 +52 攻击力。',
  },
  sword_frost: {
    id: 'sword_frost',
    name: '寒霜冰刃',
    category: 'sword',
    atk: 86,
    tier: 4,
    description: '凝结极北冰晶的霜锋大剑，寒气逼人，提供 +86 攻击力。',
  },
  sword_molten: {
    id: 'sword_molten',
    name: '熔岩重剑',
    category: 'sword',
    atk: 132,
    tier: 5,
    description: '在黑曜熔炉中淬火而成的赤金大剑，提供 +132 攻击力。',
  },
  sword_holy: {
    id: 'sword_holy',
    name: '圣光长剑',
    category: 'sword',
    atk: 190,
    tier: 6,
    description: '流淌晨曦符文的圣殿古剑，光辉耀目，提供 +190 攻击力。',
  },
  sword_ember: {
    id: 'sword_ember',
    name: '终焉圣剑',
    category: 'sword',
    atk: 265,
    tier: 7,
    description: '以初代微光余烬重铸的终极圣刃，提供 +265 攻击力。',
  },

  // =========================================================================
  // 7 阶盾牌 (Shields — 7)
  // =========================================================================
  shield_iron: {
    id: 'shield_iron',
    name: '铁盾',
    category: 'shield',
    def: 12,
    tier: 1,
    description: '厚实的铆钉铁圆盾，提供 +12 防御力。',
  },
  shield_steel: {
    id: 'shield_steel',
    name: '精钢圆盾',
    category: 'shield',
    def: 28,
    tier: 2,
    description: '坚韧耐磨的精钢战盾，能稳稳架住石窟重击，提供 +28 防御力。',
  },
  shield_silver: {
    id: 'shield_silver',
    name: '秘银盾',
    category: 'shield',
    def: 52,
    tier: 3,
    description: '铭刻护佑纹章的秘银轻盾，提供 +52 防御力。',
  },
  shield_frost: {
    id: 'shield_frost',
    name: '寒霜晶盾',
    category: 'shield',
    def: 86,
    tier: 4,
    description: '镶嵌万年冰核的寒霜晶盾，坚不可摧，提供 +86 防御力。',
  },
  shield_molten: {
    id: 'shield_molten',
    name: '熔岩塔盾',
    category: 'shield',
    def: 132,
    tier: 5,
    description: '熔炼玄武黑铁的巨型塔盾，可抵御炼狱重斩，提供 +132 防御力。',
  },
  shield_holy: {
    id: 'shield_holy',
    name: '圣光圆盾',
    category: 'shield',
    def: 190,
    tier: 6,
    description: '流转金色光晕的圣殿护盾，提供 +190 防御力。',
  },
  shield_ember: {
    id: 'shield_ember',
    name: '神圣庇护',
    category: 'shield',
    def: 265,
    tier: 7,
    description: '承载千年守护誓言的终极圣盾，提供 +265 防御力。',
  },

  // =========================================================================
  // 特殊圣物与护符 (Special Relics & Charms — 5)
  // =========================================================================
  monster_book: {
    id: 'monster_book',
    name: '怪物手册',
    category: 'special',
    description: '随时按 [M] 查看本层所有怪物属性、8 大特性、战损与攻防临界值。',
  },
  teleporter: {
    id: 'teleporter',
    name: '风之罗盘',
    category: 'special',
    description: '按 [F] 在 50 层已抵达楼层间按幕分页传送，并查看每层剩余宝石、钥匙与暗墙情报。',
  },
  silver_cross: {
    id: 'silver_cross',
    name: '圣银十字架',
    category: 'special',
    description: '对【亡灵】与【恶魔】系怪物造成双倍有效伤害！攻克血月伯爵与初源魔影的关键圣物。',
  },
  charm_frost: {
    id: 'charm_frost',
    name: '寒霜护符',
    category: 'special',
    description: '蕴含暖阳余烬的冰蓝护符，佩戴后踏过寒冰尖刺地形将彻底 0 伤害通行。',
  },
  charm_flame: {
    id: 'charm_flame',
    name: '火焰护符',
    category: 'special',
    description: '以寒泉圣露淬炼的赤红护符，佩戴后踏过炽热熔岩地形将彻底 0 伤害通行。',
  },
};

export const SHOPS: Record<string, ShopDefinition> = {
  // =========================================================================
  // 4 座金币祭坛 (shared_linear)
  // =========================================================================
  shop_altar_1: {
    id: 'shop_altar_1',
    npcId: 'npc_altar_1',
    name: '微光祭坛（3F · 初级）',
    greeting:
      '古老的微光在石台上轻轻摇曳。献上金币换取赐福（起始 20 金币，每次祈愿递增 20 金币）。',
    currency: 'gold',
    pricing: 'shared_linear',
    baseCost: 20,
    costStep: 20,
    options: [
      {
        id: 'altar1_hp',
        label: '生命祝福',
        description: '立即增加 500 点生命值',
        hp: 500,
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
    name: '翡翠祭坛（14F · 进阶）',
    greeting:
      '幽绿晶辉在古墓石坛深处流转，赐福增幅远胜石窟祭坛（起始 80 金币，每次递增 35 金币）。',
    currency: 'gold',
    pricing: 'shared_linear',
    baseCost: 80,
    costStep: 35,
    options: [
      {
        id: 'altar2_hp',
        label: '翡翠生命礼赞',
        description: '立即增加 1200 点生命值',
        hp: 1200,
      },
      {
        id: 'altar2_atk',
        label: '翡翠锋刃礼赞',
        description: '永久提升 9 点攻击力',
        atk: 9,
      },
      {
        id: 'altar2_def',
        label: '翡翠壁垒礼赞',
        description: '永久提升 9 点防御力',
        def: 9,
      },
    ],
  },
  shop_altar_3: {
    id: 'shop_altar_3',
    npcId: 'npc_altar_3',
    name: '寒霜祭坛（26F · 高阶）',
    greeting:
      '澄澈冰晶在祭坛上折射出极光，献祭金币以凝练破甲与御寒之力（起始 180 金币，每次递增 55 金币）。',
    currency: 'gold',
    pricing: 'shared_linear',
    baseCost: 180,
    costStep: 55,
    options: [
      {
        id: 'altar3_hp',
        label: '极光生命赐福',
        description: '立即增加 2400 点生命值',
        hp: 2400,
      },
      {
        id: 'altar3_atk',
        label: '寒锋破甲赐福',
        description: '永久提升 16 点攻击力',
        atk: 16,
      },
      {
        id: 'altar3_def',
        label: '冰川铁壁赐福',
        description: '永久提升 16 点防御力',
        def: 16,
      },
    ],
  },
  shop_altar_4: {
    id: 'shop_altar_4',
    npcId: 'npc_altar_4',
    name: '熔炉祭坛（34F · 终阶）',
    greeting:
      '赤金圣焰在黑曜熔坛熊熊燃烧，可锻造应对星渊决战的终阶神力（起始 320 金币，每次递增 80 金币）。',
    currency: 'gold',
    pricing: 'shared_linear',
    baseCost: 320,
    costStep: 80,
    options: [
      {
        id: 'altar4_hp',
        label: '余烬洪流礼赞',
        description: '立即增加 4000 点生命值',
        hp: 4000,
      },
      {
        id: 'altar4_atk',
        label: '终焉烈焰锋芒',
        description: '永久提升 24 点攻击力',
        atk: 24,
      },
      {
        id: 'altar4_def',
        label: '黑曜不朽圣壁',
        description: '永久提升 24 点防御力',
        def: 24,
      },
    ],
  },

  // =========================================================================
  // 3 位经验长老 (fixed EXP)
  // =========================================================================
  shop_elder_1: {
    id: 'shop_elder_1',
    npcId: 'npc_elder_1',
    name: '试炼长老（5F · 经验传授）',
    greeting:
      '「实战感悟可化作真切修为。莫忘踩下压力板开启铁栅，亦要留心本层石壁的细微暗裂。」',
    currency: 'exp',
    pricing: 'fixed',
    options: [
      {
        id: 'elder1_atk',
        label: '剑术精进',
        description: '消耗 45 经验，永久 +4 攻击',
        cost: 45,
        atk: 4,
      },
      {
        id: 'elder1_def',
        label: '铁壁锻体',
        description: '消耗 45 经验，永久 +4 防御',
        cost: 45,
        def: 4,
      },
      {
        id: 'elder1_all',
        label: '骑士综合试炼',
        description: '消耗 130 经验，+450 生命、+6 攻击、+6 防御',
        cost: 130,
        hp: 450,
        atk: 6,
        def: 6,
      },
    ],
  },
  shop_elder_2: {
    id: 'shop_elder_2',
    npcId: 'npc_elder_2',
    name: '秘法导师（23F · 冰宫传承）',
    greeting:
      '「冰宫卫士多具【破甲】特性，一味堆防难免吃亏。善用 22 层【寒霜护符】与暗影炸弹，择一精进吧。」',
    currency: 'exp',
    pricing: 'fixed',
    options: [
      {
        id: 'elder2_atk',
        label: '破晓剑典',
        description: '消耗 110 经验，永久 +10 攻击',
        cost: 110,
        atk: 10,
      },
      {
        id: 'elder2_def',
        label: '霜壁护身诀',
        description: '消耗 110 经验，永久 +10 防御',
        cost: 110,
        def: 10,
      },
      {
        id: 'elder2_all',
        label: '大骑士全面洗礼',
        description: '消耗 290 经验，+1100 生命、+14 攻击、+14 防御',
        cost: 290,
        hp: 1100,
        atk: 14,
        def: 14,
      },
    ],
  },
  shop_elder_3: {
    id: 'shop_elder_3',
    npcId: 'npc_elder_3',
    name: '圣殿宗师（36F · 终阶传承）',
    greeting:
      '「炼狱与星渊强敌频出【三连击】与【反伤】，攻防每差一点都将成倍放大。除经验传承外，老夫亦可为你免费调配攻防洗点！」',
    currency: 'exp',
    pricing: 'fixed',
    options: [
      {
        id: 'elder3_atk',
        label: '星渊斩魔诀',
        description: '消耗 220 经验，永久 +18 攻击',
        cost: 220,
        atk: 18,
      },
      {
        id: 'elder3_def',
        label: '圣殿金刚身',
        description: '消耗 220 经验，永久 +18 防御',
        cost: 220,
        def: 18,
      },
      {
        id: 'elder3_all',
        label: '终焉圣骑洗礼',
        description: '消耗 560 经验，+2200 生命、+25 攻击、+25 防御',
        cost: 560,
        hp: 2200,
        atk: 25,
        def: 25,
      },
      {
        id: 'elder3_atk_to_def',
        label: '以攻化守（免费洗点）',
        description: '免费将 25 点攻击转为 25 点防御（防止后期偏科卡关）',
        cost: 0,
        atk: -25,
        def: 25,
        minAtk: 40,
      },
      {
        id: 'elder3_def_to_atk',
        label: '以守化攻（免费洗点）',
        description: '免费将 25 点防御转为 25 点攻击（随时切换爆发流派）',
        cost: 0,
        atk: 25,
        def: -25,
        minDef: 40,
      },
    ],
  },

  // =========================================================================
  // 1 位地窟行商 (fixed gold keys / emergency heal / spare key buyback)
  // =========================================================================
  shop_merchant: {
    id: 'shop_merchant',
    npcId: 'npc_merchant',
    name: '地窟行商（4F · 物资补给）',
    greeting:
      '「钥匙紧缺、急需疗伤，或是身上攒了一堆多余钥匙想换金币时，随时传送回来找我！」',
    currency: 'gold',
    pricing: 'fixed',
    options: [
      {
        id: 'merch_yellow_key',
        label: '购买黄钥匙',
        description: '消耗 50 金币，获得 1 把黄钥匙',
        cost: 50,
        keys: { yellow: 1 },
      },
      {
        id: 'merch_blue_key',
        label: '购买蓝钥匙',
        description: '消耗 120 金币，获得 1 把蓝钥匙',
        cost: 120,
        keys: { blue: 1 },
      },
      {
        id: 'merch_red_key',
        label: '购买红钥匙',
        description: '消耗 270 金币，获得 1 把红钥匙',
        cost: 270,
        keys: { red: 1 },
      },
      {
        id: 'merch_potion',
        label: '应急治愈药',
        description: '消耗 50 金币，立即回复 320 生命',
        cost: 50,
        hp: 320,
      },
      {
        id: 'merch_big_potion',
        label: '圣殿大疗伤药',
        description: '消耗 120 金币，立即回复 1100 生命',
        cost: 120,
        hp: 1100,
      },
      {
        id: 'merch_sell_yellow',
        label: '回收黄钥匙',
        description: '出售 1 把多余黄钥匙，换取 40 金币',
        cost: 0,
        sellKey: { color: 'yellow', amount: 1 },
        gold: 40,
      },
      {
        id: 'merch_sell_blue',
        label: '回收蓝钥匙',
        description: '出售 1 把多余蓝钥匙，换取 100 金币',
        cost: 0,
        sellKey: { color: 'blue', amount: 1 },
        gold: 100,
      },
      {
        id: 'merch_sell_red',
        label: '回收红钥匙',
        description: '出售 1 把多余红钥匙，换取 220 金币',
        cost: 0,
        sellKey: { color: 'red', amount: 1 },
        gold: 220,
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
    name: '翡翠祭坛',
    title: '14F 进阶金币祭坛',
    shopId: 'shop_altar_2',
  },
  npc_altar_3: {
    id: 'npc_altar_3',
    name: '寒霜祭坛',
    title: '26F 高阶金币祭坛',
    shopId: 'shop_altar_3',
  },
  npc_altar_4: {
    id: 'npc_altar_4',
    name: '熔炉祭坛',
    title: '34F 终阶金币祭坛',
    shopId: 'shop_altar_4',
  },
  npc_elder_1: {
    id: 'npc_elder_1',
    name: '试炼长老',
    title: '5F 初级经验导师',
    dialogueId: 'elder_5f_intro',
    shopId: 'shop_elder_1',
  },
  npc_elder_2: {
    id: 'npc_elder_2',
    name: '秘法导师',
    title: '23F 冰宫经验导师',
    dialogueId: 'elder_23f_intro',
    shopId: 'shop_elder_2',
  },
  npc_elder_3: {
    id: 'npc_elder_3',
    name: '圣殿宗师',
    title: '36F 炼狱宗师导师',
    dialogueId: 'elder_36f_intro',
    shopId: 'shop_elder_3',
  },
  npc_scholar: {
    id: 'npc_scholar',
    name: '王室学者',
    title: '被囚的典籍官',
    dialogueId: 'scholar_12f_clue',
  },
  npc_merchant: {
    id: 'npc_merchant',
    name: '地窟行商',
    title: '4F 物资商贩',
    dialogueId: 'merchant_4f_intro',
    shopId: 'shop_merchant',
  },
  npc_knight_spirit: {
    id: 'npc_knight_spirit',
    name: '古骑士残魂',
    title: '初代先锋守卫',
    dialogueId: 'knight_spirit_36f',
  },
  npc_princess: {
    id: 'npc_princess',
    name: 'CC',
    title: '微光守护者',
    dialogueId: 'cc_40f_twist',
  },
};
