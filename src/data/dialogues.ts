/**
 * 《微光魔塔》(Tower of Ember) v4 — 50-Floor CC Rescue Narrative,
 * Fair Secret/Plate/Warp/Charm Clues, 40F Twist & 50F Dual Endings ('seal' vs 'dawn').
 */

import type { DialogueNode, EndingId } from '../core/types';

export interface EndingCopy {
  endingId: EndingId;
  title: string;
  subtitle: string;
  epilogue: string;
}

export const ENDINGS: Record<EndingId, EndingCopy> = {
  seal: {
    endingId: 'seal',
    title: '重铸封印 · 守护结局',
    subtitle: '微光长明，与 CC 共守宁静晨曦',
    epilogue:
      '你将终焉圣剑插入星渊石座，与 CC 并肩吟诵初代骑士遗留的微光誓词。碎裂的初源魔影化作一缕黯淡黑烟，被温暖的琥珀星光重新收束进 50 层塔巅的水晶祭坛。\n\n五十层高塔不再发出低吼，石窟、古墓、冰宫与熔炉的躁动悄然平息。你接过初代骑士未能走完的守望，与 CC 一同守护着这份来之不易的宁静黎明——只要微光未熄，长夜便无法越雷池一步。',
  },
  dawn: {
    endingId: 'dawn',
    title: '斩断宿命 · 破晓结局',
    subtitle: '以圣银与余烬，携 CC 走向真正晨曦',
    epilogue:
      '你没有选择延续千年的囚禁，而是牵起 CC 的手，高举终焉圣剑与圣银十字架，引动五十层高塔残存的全部余烬烈焰，将初源魔影与世代相承的宿命锁链一并斩碎。\n\n伴随着震彻云霄的清鸣，星渊圣殿在破晓金光中化作漫天飞舞的温暖星尘。当最后一片暗影消散在朝阳之下，CC 终于卸下了孤身守塔的重担——没有魔塔，也没有宿命的牢笼，前方是属于你与 CC 的全新黎明。',
  },
};

export const DIALOGUES: Record<string, DialogueNode> = {
  // =========================================================================
  // Act 1 · 1F — 守塔仙灵 (Gives Monster Book + CC Rescue Mission)
  // =========================================================================
  fairy_1f_intro: {
    id: 'fairy_1f_intro',
    npcId: 'npc_fairy',
    floor: 1,
    priority: 10,
    unlessFlag: 'fairy_intro_done',
    title: '微光指引 · 营救 CC',
    lines: [
      {
        speaker: '守塔仙灵',
        speakerNpcId: 'npc_fairy',
        text: '终于等来了一位手持微光的勇者！三天前，高塔深处的“黑曜魔王”将 CC 带入了这座横跨五大秘境的 50 层古老魔塔。',
      },
      {
        speaker: '守塔仙灵',
        speakerNpcId: 'npc_fairy',
        text: '这本【怪物手册】请收好——按 [M] 即可洞悉本层怪物的属性、8 大特性与攻防临界值。撞向无法击败的敌人时，微光会为你拦下致命一击。',
      },
      {
        speaker: '守塔仙灵',
        speakerNpcId: 'npc_fairy',
        text: '每层迷宫极为辽阔，按 [Tab] 或点击右上角小地图可随时切换全层鸟瞰，点击空地即可安全自动寻路。切记到 2 层先取【风之罗盘】与【铁剑】！',
      },
      {
        speaker: '守塔仙灵',
        speakerNpcId: 'npc_fairy',
        text: '一路上请留心石壁上细微的裂纹——那往往通往先驱者留下的公平密室。务必把 CC 平安带回来！',
      },
    ],
    setFlags: ['fairy_intro_done'],
    giveItems: ['monster_book'],
  },
  fairy_1f_repeat: {
    id: 'fairy_1f_repeat',
    npcId: 'npc_fairy',
    floor: 1,
    priority: 1,
    requiredFlag: 'fairy_intro_done',
    title: '仙灵的叮嘱',
    lines: [
      {
        speaker: '守塔仙灵',
        speakerNpcId: 'npc_fairy',
        text: '若想尝试更省血的路线，随时按 [Z] 悔步或读档。2 层有【风之罗盘】，3 层有微光祭坛，4 层有地窟行商，5 层有试炼长老与第一座压板机关门！',
      },
      {
        speaker: '守塔仙灵',
        speakerNpcId: 'npc_fairy',
        text: '经典精算模式下钥匙与药水都很珍贵，每一发购买攻防与开门顺序都值得细细思量。CC 正在高塔深处等待着你！',
      },
    ],
  },

  // =========================================================================
  // Act 1 · 4F — 地窟行商 (Key/Heal Supply + CC Foreshadow + 5F/8F Secret Hints)
  // =========================================================================
  merchant_4f_intro: {
    id: 'merchant_4f_intro',
    npcId: 'npc_merchant',
    floor: 4,
    priority: 10,
    unlessFlag: 'merchant_4f_met',
    title: '地窟行商的秘闻',
    lines: [
      {
        speaker: '地窟行商',
        speakerNpcId: 'npc_merchant',
        text: '哟，难得看见还活蹦乱跳的勇者！听说你要冲上 50 层去救 CC？说句怪话——三天前我躲在石柱后，明明看见 CC 是自己披着毛领斗篷、提着微光灯笼走进魔塔的……',
      },
      {
        speaker: '地窟行商',
        speakerNpcId: 'npc_merchant',
        text: '算了，生意要紧！免费送你两条值钱的情报：5 层东侧石壁与 8 层西侧石壁上各有细微暗裂，轻推就能打开藏宝暗室！钥匙紧缺时记得用风之罗盘传回来找我。',
      },
    ],
    setFlags: ['merchant_4f_met'],
    openShopId: 'shop_merchant',
  },

  // =========================================================================
  // Act 1 · 5F — 试炼长老 (EXP Shop + Plate Puzzle + 5F/10F Boss Warning)
  // =========================================================================
  elder_5f_intro: {
    id: 'elder_5f_intro',
    npcId: 'npc_elder_1',
    floor: 5,
    priority: 10,
    unlessFlag: 'elder_5f_met',
    title: '试炼长老的指引',
    lines: [
      {
        speaker: '试炼长老',
        speakerNpcId: 'npc_elder_1',
        text: '站稳了，年轻的勇者。本层大厅首次出现了发光的【压力板】——踏上去便可远程降下对应的铁栅机关门，切记善加利用。',
      },
      {
        speaker: '试炼长老',
        speakerNpcId: 'npc_elder_1',
        text: '本层守关的【腐骨哨兵】与 10 层统领【骷髅统领】都非易与之辈，后者更擅长凌厉【连击】。先在 7 层、8 层换上精钢剑盾，再回来精进修为吧！',
      },
      {
        speaker: '试炼长老',
        speakerNpcId: 'npc_elder_1',
        text: '顺带一提——本层东侧旧墙砖缝已露出细微暗裂，推开可寻得补给。现在，让我为你传授经验试炼。',
      },
    ],
    setFlags: ['elder_5f_met'],
    openShopId: 'shop_elder_1',
  },

  // =========================================================================
  // Act 2 · 12F — 王室学者 (CC Truth Fragment #1 + Pickaxe #1 + Warp #1 + Silver Cross)
  // =========================================================================
  scholar_12f_clue: {
    id: 'scholar_12f_clue',
    npcId: 'npc_scholar',
    floor: 12,
    priority: 10,
    unlessFlag: 'scholar_12f_met',
    title: '翡翠古墓中的真相碎片',
    lines: [
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '谢天谢地，终于有人打通古墓铁门了！听着，勇者——外界都在传 CC 是被魔王掳走的，但那根本不是全部真相！',
      },
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '这座 50 层微光魔塔原是千年前初代骑士修建的封印牢笼。CC 察觉塔巅封印松动，是主动孤身登塔去压制异变的！',
      },
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '古墓里的魔物诡谲异常：苔藓爬行者与 15 层荆棘树妖王拥有【反伤】，孢子怨灵身畔还有【领域光环】会直接蚀血，务必看清地板红圈再走位！',
      },
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '请牢记三条救命线索：其一，本层西南裂纹暗墙后藏着第一把【破墙镐】；其二，16 层藏有【对称飞羽】，按 [C] 即可瞬移至中心对称点 (16-x, 16-y) 跃入四面封闭的密室！',
      },
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '其三，最重要——把破墙镐留到 18 层砸开东侧【符文封印墙】，取出圣物【圣银十字架】！它能让你的攻击对亡灵与恶魔造成双倍有效伤害，是击败 20 层血月伯爵的关键！',
      },
    ],
    setFlags: ['scholar_12f_met'],
  },
  scholar_12f_repeat: {
    id: 'scholar_12f_repeat',
    npcId: 'npc_scholar',
    floor: 12,
    priority: 1,
    requiredFlag: 'scholar_12f_met',
    title: '王室学者的备忘',
    lines: [
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '记住三条线索：12 层西南暗墙拿【破墙镐】→ 16 层用【对称飞羽】[C] 飞进镜像密室 → 18 层用破墙镐 [P] 砸开封印墙取出【圣银十字架】，再去决战 20 层血月伯爵！',
      },
    ],
  },

  // =========================================================================
  // Act 3 · 23F — 秘法导师 (EXP Shop + Frost Charm + Armor Pierce + Shadow Bomb)
  // =========================================================================
  elder_23f_intro: {
    id: 'elder_23f_intro',
    npcId: 'npc_elder_2',
    floor: 23,
    priority: 10,
    unlessFlag: 'elder_23f_met',
    title: '寒霜冰宫的生存法则',
    lines: [
      {
        speaker: '秘法导师',
        speakerNpcId: 'npc_elder_2',
        text: '欢迎踏入第三幕·寒霜冰宫。这里的冰晶地面暗藏刺骨冻伤，务必先在 22 层取得【寒霜护符】，佩戴后踏过寒冰地形便彻底 0 伤！',
      },
      {
        speaker: '秘法导师',
        speakerNpcId: 'npc_elder_2',
        text: '此外，冰川哨卫、霜甲暗骑乃至 30 层的【凛冬冰龙骑士】皆具【破甲】特性，会无视你一半防御力！切忌只堆防御，同步拉高攻击压缩回合才是破局之道。',
      },
      {
        speaker: '秘法导师',
        speakerNpcId: 'npc_elder_2',
        text: '25 层起你会陆续寻获稀有的【暗影炸弹】——按 [X] 可直接炸毁一只棘手的非 Boss 精英，把它们留给最耗血的反伤或领域魔物吧！现在开始修行。',
      },
    ],
    setFlags: ['elder_23f_met'],
    openShopId: 'shop_elder_2',
  },

  // =========================================================================
  // Act 3 · 23F — 王室学者 (CC Journal Clue + Act 3 Secrets/Pickaxe/Warp)
  // =========================================================================
  scholar_23f_clue: {
    id: 'scholar_23f_clue',
    npcId: 'npc_scholar',
    floor: 23,
    priority: 10,
    unlessFlag: 'scholar_23f_met',
    title: '霜雪中遗落的 CC 手记',
    lines: [
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '勇者，我在冰宫廊道拾到了 CC 留下的几页手记！字迹虽已被霜雪浸湿，却清楚写着：“初代骑士在 40 层阻拦所有来人，并非出于恶意……”',
      },
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '看来 CC 早已抵达更上层，并且一直在暗中为我们留下记号！请留意：25 层与 29 层均藏有裂纹暗墙；27 层可寻得第二把【破墙镐】，用来开启 28 层的寒霜封印宝库。',
      },
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '另外，29 层有一根【对称飞羽】与一座全封闭冰晶秘藏室——找准对应的镜像坐标按 [C] 飞入，就能拿到挑战 30 层冰龙骑士前的珍贵补给！',
      },
    ],
    setFlags: ['scholar_23f_met'],
  },
  scholar_23f_repeat: {
    id: 'scholar_23f_repeat',
    npcId: 'npc_scholar',
    floor: 23,
    priority: 1,
    requiredFlag: 'scholar_23f_met',
    title: '冰宫情报备忘',
    lines: [
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '22 层拿【寒霜护符】，24/26 层换寒霜剑盾，25/29 层找裂纹暗墙，27 层拿破墙镐开 28 层封印库，29 层用对称飞羽进秘室！CC 就在更上方等着我们！',
      },
    ],
  },

  // =========================================================================
  // Act 4 · 36F — 圣殿宗师 (Endgame EXP Shop + Flame Charm + Triple Hit Warning)
  // =========================================================================
  elder_36f_intro: {
    id: 'elder_36f_intro',
    npcId: 'npc_elder_3',
    floor: 36,
    priority: 10,
    unlessFlag: 'elder_36f_met',
    title: '炼狱宗师的终阶训诫',
    lines: [
      {
        speaker: '圣殿宗师',
        speakerNpcId: 'npc_elder_3',
        text: '能闯过 30 层冰龙骑士来到熔岩炼狱，你的剑心已足够锋锐。若尚未取得 32 层的【火焰护符】，务必先去拿到它，方能 0 伤跨越炽热熔岩！',
      },
      {
        speaker: '圣殿宗师',
        speakerNpcId: 'npc_elder_3',
        text: '从 35 层的【炎魔锻造师】起，高阶恶魔将频频施展【三连击】！防御每差 1 点就会在单回合放大三倍战损，善用 34 层熔炉祭坛与我的宗师传承卡紧临界线吧。',
      },
      {
        speaker: '圣殿宗师',
        speakerNpcId: 'npc_elder_3',
        text: '38 层与 39 层沉睡着【圣光剑盾】与第一瓶【生命圣水】（按 [H] 随时按攻防总和巨额回血），请做好万全准备再面对 40 层王座！',
      },
    ],
    setFlags: ['elder_36f_met'],
    openShopId: 'shop_elder_3',
  },

  // =========================================================================
  // Act 4 · 36F — 古骑士残魂 (Foreshadows 40F Twist & CC's Burden)
  // =========================================================================
  knight_spirit_36f: {
    id: 'knight_spirit_36f',
    npcId: 'npc_knight_spirit',
    floor: 36,
    priority: 10,
    unlessFlag: 'knight_spirit_36f_met',
    title: '黑曜王座前的忠告',
    lines: [
      {
        speaker: '古骑士残魂',
        speakerNpcId: 'npc_knight_spirit',
        text: '止步吧，后来者……盘踞在 40 层黑曜王座上的那位，曾是我们誓死追随的初代守塔骑士团长。',
      },
      {
        speaker: '古骑士残魂',
        speakerNpcId: 'npc_knight_spirit',
        text: '千年来他以凡人之躯独镇封印，早已被深渊低语侵蚀得神智模糊，只剩下“绝不让任何人靠近 CC 与封印核心”的执念……你若非要破局见她，请做好觉悟。',
      },
      {
        speaker: '古骑士残魂',
        speakerNpcId: 'npc_knight_spirit',
        text: '收下我最后的指引：34 层与 38 层藏有裂纹暗墙，37 层有第三把【破墙镐】与炼狱封印库，38 层更有对称飞羽密室；39 层则守着珍贵的【生命圣水】！',
      },
    ],
    setFlags: ['knight_spirit_36f_met'],
  },
  knight_spirit_36f_repeat: {
    id: 'knight_spirit_36f_repeat',
    npcId: 'npc_knight_spirit',
    floor: 36,
    priority: 1,
    requiredFlag: 'knight_spirit_36f_met',
    title: '古骑士残魂的嘱托',
    lines: [
      {
        speaker: '古骑士残魂',
        speakerNpcId: 'npc_knight_spirit',
        text: '40 层黑曜魔王并非亡灵亦非恶魔，圣银十字架对他无效！务必集齐 38/39 层的圣光剑盾，再去揭开他与 CC 之间的千年真相！',
      },
    ],
  },

  // =========================================================================
  // Act 4 · 40F — MAJOR TWIST CLIMAX (Boss Defeat + CC Reveal!)
  // =========================================================================
  boss_40f_aftermath: {
    id: 'boss_40f_aftermath',
    floor: 40,
    title: '碎裂的黑曜面甲',
    lines: [
      {
        speaker: '黑曜魔王',
        speakerNpcId: 'npc_knight_spirit',
        text: '咳……好沉重的一剑……原来，已经过去整整千年了吗……',
      },
      {
        speaker: '黑曜魔王',
        speakerNpcId: 'npc_knight_spirit',
        text: '黑曜面甲轰然崩裂，露出的竟是一张苍老而悲悯的人类骑士面庞。他的巨剑化作金色余烬缓缓消散，前方微光高台上的 CC 正神色焦急地向你疾步走来——',
      },
    ],
  },
  cc_40f_twist: {
    id: 'cc_40f_twist',
    npcId: 'npc_princess',
    floor: 40,
    priority: 20,
    requiredFlag: 'boss_40f_defeated',
    unlessFlag: 'twist_40f_revealed',
    title: '伪终点的真相 · CC 的告白',
    lines: [
      {
        speaker: 'CC',
        speakerNpcId: 'npc_princess',
        text: '你真的追到这里来了……太好了，也已经太迟了！你刚刚斩倒的根本不是什么魔王——他是千年前亲手筑起微光魔塔的初代守护骑士！',
      },
      {
        speaker: 'CC',
        speakerNpcId: 'npc_princess',
        text: '我的血脉里世代封印着上古灾厄【初源魔影】。三天前塔巅封印骤然松动，我独自登塔想借初代骑士之力将魔影压回高塔；他把世人挡在 40 层外，只是为了不让暗影逃向人间……',
      },
      {
        speaker: 'CC',
        speakerNpcId: 'npc_princess',
        text: '（整座熔炉王座骤然剧震！一道漆黑而浩瀚的魔影自祭坛裂缝破封冲天，尖啸着直掠 50 层星渊之巅！）',
      },
      {
        speaker: 'CC',
        speakerNpcId: 'npc_princess',
        text: '不好！守护骑士倒下后，初源魔影彻底挣脱并逃进了第五幕·星渊圣殿！我已用微光印记为你解开北侧封印门——请先在 44 层与 46 层取得【终焉圣剑】与【神圣庇护】，并收集 44 层、48 层的【生命圣水】。我先赶去 50 层牵制魔影，一定活着来见我！',
      },
    ],
    setFlags: ['twist_40f_revealed'],
    removeNpcOnComplete: true,
  },

  // =========================================================================
  // Act 5 · 41F — 古骑士残魂 (Purified Guidance into Astral Sanctum)
  // =========================================================================
  knight_spirit_41f: {
    id: 'knight_spirit_41f',
    npcId: 'npc_knight_spirit',
    floor: 41,
    priority: 10,
    unlessFlag: 'knight_spirit_41f_met',
    title: '星渊圣殿的最后托付',
    lines: [
      {
        speaker: '古骑士残魂',
        speakerNpcId: 'npc_knight_spirit',
        text: '谢谢你，勇者……是你这一剑斩碎了缠绕我千年的暗影执念。如今 CC 已独自先行登顶，唯有你能助她终结这场宿命。',
      },
      {
        speaker: '古骑士残魂',
        speakerNpcId: 'npc_knight_spirit',
        text: '星渊圣殿汇聚了全塔最险峻的机关：42 层有双压板圣厅，43 层藏着最后一颗【暗影炸弹】与裂纹暗室，44 层与 46 层分别供奉着终阶【终焉圣剑】与【神圣庇护】！',
      },
      {
        speaker: '古骑士残魂',
        speakerNpcId: 'npc_knight_spirit',
        text: '切记拿好 45 层的第四把【破墙镐】去开启 46 层封印宝库，并在 47 层以最后一枚【对称飞羽】跃入星渊镜像密室。愿微光护佑你与 CC！',
      },
    ],
    setFlags: ['knight_spirit_41f_met'],
  },
  knight_spirit_41f_repeat: {
    id: 'knight_spirit_41f_repeat',
    npcId: 'npc_knight_spirit',
    floor: 41,
    priority: 1,
    requiredFlag: 'knight_spirit_41f_met',
    title: '星渊圣殿备忘',
    lines: [
      {
        speaker: '古骑士残魂',
        speakerNpcId: 'npc_knight_spirit',
        text: '43 层炸弹与暗墙，44 层终焉圣剑与圣水，45 层破墙镐，46 层神圣庇护与封印库，47 层对称飞羽密室，48 层第三瓶圣水——备齐一切再去 50 层与 CC 会合！',
      },
    ],
  },

  // =========================================================================
  // Act 5 · 48F — 王室学者 (Final Lore + 50F Primordial Shadow Combat Advice)
  // =========================================================================
  scholar_48f_lore: {
    id: 'scholar_48f_lore',
    npcId: 'npc_scholar',
    floor: 48,
    priority: 10,
    unlessFlag: 'scholar_48f_met',
    title: '星渊尽头的双岔命运',
    lines: [
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '不可思议……你竟然一路打穿了四十八层高塔！古籍中关于星渊之巅的最终预言，此刻终于完全清晰了。',
      },
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '50 层的【初源魔影】乃是恶魔之祖，既吃【圣银十字架】双倍伤害，又拥有开战攫取五分之一生机的【吸血】与无视凡甲的【魔攻】！请务必在本层拿齐第三瓶【生命圣水】，也可随时传送回 4 层行商出售多余钥匙购药，或在 36 层圣殿宗师处免费调配攻防！',
      },
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '击败魔影之后，你与 CC 将直面千年宿命的最终抉择：究竟是重铸封印延续守望，还是焚尽高塔斩断枷锁？无论选哪条路，都请遵从你们自己的心。',
      },
    ],
    setFlags: ['scholar_48f_met'],
  },
  scholar_48f_repeat: {
    id: 'scholar_48f_repeat',
    npcId: 'npc_scholar',
    floor: 48,
    priority: 1,
    requiredFlag: 'scholar_48f_met',
    title: '终战忠告',
    lines: [
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '初源魔影兼具【魔攻】与【吸血】，防御对其作用有限——优先冲高攻击压低回合数，并在战前按 [H] 饮用【生命圣水】备足血量！',
      },
    ],
  },

  // =========================================================================
  // Act 5 · 50F — FINAL BOSS & CC DUAL ENDING CHOICE ('seal' vs 'dawn')
  // =========================================================================
  cc_50f_before_boss: {
    id: 'cc_50f_before_boss',
    npcId: 'npc_princess',
    floor: 50,
    priority: 5,
    unlessFlag: 'boss_50f_defeated',
    title: '星渊之巅的守望',
    lines: [
      {
        speaker: 'CC',
        speakerNpcId: 'npc_princess',
        text: '初源魔影就在前方！它的暗影魔焰兼具【魔攻】与【吸血】，请务必先饮用【生命圣水】、调整好最高攻击后再与它决战！',
      },
    ],
  },
  ending_50f_choice: {
    id: 'ending_50f_choice',
    npcId: 'npc_princess',
    floor: 50,
    priority: 30,
    requiredFlag: 'boss_50f_defeated',
    title: '终焉之巅的抉择 · 与 CC 的约定',
    lines: [
      {
        speaker: 'CC',
        speakerNpcId: 'npc_princess',
        text: '你真的做到了……初源魔影的核心终于在终焉圣剑与圣银微光下彻底瓦解了！一路从青苔石窟跨越五十层冰火与星渊来到我身边，辛苦你了。',
      },
      {
        speaker: 'CC',
        speakerNpcId: 'npc_princess',
        text: '可只要微光高塔与这缕残影的联系尚存，百年之后暗影仍有卷土重来的可能。如今在我们眼前，只剩下两条截然不同的路——',
      },
      {
        speaker: 'CC',
        speakerNpcId: 'npc_princess',
        text: '是以初代骑士之法重铸微光封印，由你与我携手守望这份永恒的宁静；还是燃尽全塔余烬，连同千年魔塔与宿命枷锁一起彻底斩断，一起走出高塔迎接真正的晨曦？',
      },
      {
        speaker: 'CC',
        speakerNpcId: 'npc_princess',
        text: '告诉我你的选择吧——无论哪一条路，我都会陪着你。',
      },
    ],
    choices: [
      {
        id: 'choice_ending_seal',
        label: '重铸封印 · 守护结局（以微光延续千年守望，与 CC 共守黎明）',
        setFlags: ['ending_seal_chosen'],
        triggerEnding: 'seal',
      },
      {
        id: 'choice_ending_dawn',
        label: '斩断宿命 · 破晓结局（焚尽魔塔枷锁，携 CC 走向真正晨曦）',
        setFlags: ['ending_dawn_chosen'],
        triggerEnding: 'dawn',
      },
    ],
  },
};
