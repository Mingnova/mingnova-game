/**
 * 《微光魔塔》(Tower of Ember) — Story Dialogues, Fair Secret Hints, 18F Twist & 21F Dual Endings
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
    subtitle: '微光长明，高塔重归静谧',
    epilogue:
      '你将终焉圣剑插入封印石座，与艾琳娜一同吟诵初代骑士遗留的誓词。碎裂的初源魔影化作一缕黯淡黑烟，被温暖的琥珀微光重新收束进塔巅水晶。\n\n高塔不再发出低吼，诅咒回廊的幽火悄然熄灭。你接过初代骑士未能走完的守望，与王女一同守护着这份来之不易的宁静黎明——只要微光未熄，长夜便无法越雷池一步。',
  },
  dawn: {
    endingId: 'dawn',
    title: '斩断宿命 · 破晓结局',
    subtitle: '以圣银与余烬，焚尽千年枷锁',
    epilogue:
      '你没有选择延续千年的囚禁，而是举起终焉圣剑与圣银十字架，引动全塔残留的余烬烈焰，将初源魔影与王室血脉中的诅咒锁链一并斩碎。\n\n伴随着震彻云霄的清鸣，黑曜圣殿在晨曦中化作漫天金色飞灰。当最后一片暗影消散在朝阳之下，艾琳娜终于卸下了世代背负的宿命。没有了魔塔，也没有了守望的牢笼——前方，是属于凡人的真正破晓。',
  },
};

export const DIALOGUES: Record<string, DialogueNode> = {
  // =========================================================================
  // 1F — 守塔仙灵 (Gives Monster Book + Tower Intro)
  // =========================================================================
  fairy_1f_intro: {
    id: 'fairy_1f_intro',
    npcId: 'npc_fairy',
    floor: 1,
    priority: 10,
    unlessFlag: 'fairy_intro_done',
    title: '微光指引',
    lines: [
      {
        speaker: '守塔仙灵',
        speakerNpcId: 'npc_fairy',
        text: '终于等来了一位手持微光的勇者！三天前，高塔深处的“黑曜魔王”将艾琳娜公主带入了这座 21 层的古老魔塔。',
      },
      {
        speaker: '守塔仙灵',
        speakerNpcId: 'npc_fairy',
        text: '这本【怪物手册】请收好——按 M 键即可洞悉本层怪物的属性、特性与攻防临界值。撞向无法击败的敌人时，微光会为你拦下致命一击。',
      },
      {
        speaker: '守塔仙灵',
        speakerNpcId: 'npc_fairy',
        text: '切记善用 2 层的【风之罗盘】随时往返已探索楼层，并留心石壁上细微的裂纹——那往往通往先驱者留下的公平密室。',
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
        text: '如果走错路线或想尝试更省血的打法，可以按 Z 键撤回上一步，或随时打开存档界面读档。',
      },
      {
        speaker: '守塔仙灵',
        speakerNpcId: 'npc_fairy',
        text: '3 层有初级金币祭坛，5 层有试炼长老；先提升攻击减少回合、或堆高防御降低战损，都由你来抉择！',
      },
    ],
  },

  // =========================================================================
  // 4F — 地窟行商 (Key/Potion Trade + 6F Secret Wall Hint)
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
        text: '哟，难得看见还活蹦乱跳的骑士！听说你要去救公主？说句怪话——三天前我躲在石柱后，明明看见公主是自己提着灯笼走进高塔的……',
      },
      {
        speaker: '地窟行商',
        speakerNpcId: 'npc_merchant',
        text: '算了，生意要紧！免费送你一条值钱的情报：6 层西侧的石壁上有道细微裂纹，推开就能拿到藏着的蓝钥匙和蓝宝石！',
      },
    ],
    setFlags: ['merchant_4f_met'],
    openShopId: 'shop_merchant',
  },

  // =========================================================================
  // 5F — 试炼长老 (EXP Shop + 5F Secret Wall Hint)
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
        text: '站稳了，年轻的剑士。7 层的骷髅队长擅长【连击】，若不提前磨砺攻防，贸然闯关只会被骨刃重创。',
      },
      {
        speaker: '试炼长老',
        speakerNpcId: 'npc_elder_1',
        text: '顺带一提——留心本层东侧的石墙。年久失修的砖缝已露出细微裂纹，轻触即可开启一间旧储藏室。现在，让我为你传授经验试炼吧。',
      },
    ],
    setFlags: ['elder_5f_met'],
    openShopId: 'shop_elder_1',
  },

  // =========================================================================
  // 9F — 王室学者 (Major Lore Clue #1 + 9F Secret + 12F Pickaxe/Silver Cross Hint)
  // =========================================================================
  scholar_9f_clue: {
    id: 'scholar_9f_clue',
    npcId: 'npc_scholar',
    floor: 9,
    priority: 10,
    unlessFlag: 'scholar_9f_met',
    title: '囚室中的真相碎片',
    lines: [
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '谢天谢地，终于有人打开这扇铁门了！听着，骑士——外界都在传公主是被魔王掳走的，但那根本不是真相！',
      },
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '这座魔塔原是千年前初代骑士修建的封印牢笼。艾琳娜殿下翻阅禁典后，是主动登塔去加固即将松动的古老封印！',
      },
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '你若要继续向上，请务必记牢两件事：本层西北角有一处带裂纹的暗墙；更重要的是，12 层西南角裂纹暗室藏着一把【破墙镐】！',
      },
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '用那把破墙镐砸开 12 层东侧的【符文封印墙】，就能取出圣物【圣银十字架】——它能让你的攻击对亡灵与恶魔造成双倍有效伤害，是击败 14 层血月领主的关键！',
      },
    ],
    setFlags: ['scholar_9f_met'],
  },
  scholar_9f_repeat: {
    id: 'scholar_9f_repeat',
    npcId: 'npc_scholar',
    floor: 9,
    priority: 1,
    requiredFlag: 'scholar_9f_met',
    title: '王室学者的备忘',
    lines: [
      {
        speaker: '王室学者',
        speakerNpcId: 'npc_scholar',
        text: '千万记住：先在本层西北角寻找裂纹暗墙；到了 12 层，在西南角裂纹墙后拿【破墙镐】，再砸开东侧封印墙获取【圣银十字架】！',
      },
    ],
  },

  // =========================================================================
  // 13F — 秘法导师 (High-tier EXP Shop + Blood Lord Warning)
  // =========================================================================
  elder_13f_intro: {
    id: 'elder_13f_intro',
    npcId: 'npc_elder_2',
    floor: 13,
    priority: 10,
    unlessFlag: 'elder_13f_met',
    title: '秘法导师的告诫',
    lines: [
      {
        speaker: '秘法导师',
        speakerNpcId: 'npc_elder_2',
        text: '上方 14 层便是血月领主的王庭。他在开战瞬间便会吸取你四分之一的生命，若无 12 层封印墙后的【圣银十字架】，这场硬仗将极其惨烈。',
      },
      {
        speaker: '秘法导师',
        speakerNpcId: 'npc_elder_2',
        text: '若你已拿到圣银十字架，便在此处把积攒的经验尽数化作力量吧——11 层的血月祭坛也随时可通过风之罗盘返回。',
      },
    ],
    setFlags: ['elder_13f_met'],
    openShopId: 'shop_elder_2',
  },

  // =========================================================================
  // 15F — 古骑士残魂 (Deeper Truth + 16F & 20F Secret Hints)
  // =========================================================================
  knight_spirit_15f: {
    id: 'knight_spirit_15f',
    npcId: 'npc_knight_spirit',
    floor: 15,
    priority: 10,
    unlessFlag: 'knight_spirit_met',
    title: '黑曜圣殿的忠告',
    lines: [
      {
        speaker: '古骑士残魂',
        speakerNpcId: 'npc_knight_spirit',
        text: '止步吧，后来者……你踏入了黑曜圣殿。盘踞在 18 层王座上的那位，曾是我们誓死追随的初代守塔骑士团长。',
      },
      {
        speaker: '古骑士残魂',
        speakerNpcId: 'npc_knight_spirit',
        text: '千年来他以凡人之躯独镇封印，早已被魔影低语侵蚀得神智模糊，只剩下“绝不放任血脉苏醒”的执念……你若非与他一战不可，请做好觉悟。',
      },
      {
        speaker: '古骑士残魂',
        speakerNpcId: 'npc_knight_spirit',
        text: '收下我最后的指引：16 层东北角有道细微暗裂，里头封存着第一瓶【生命圣水】；17 层守着第二把【破墙镐】，留着它去砸开 20 层东侧的封印墙，便可拿到第二瓶圣水！',
      },
    ],
    setFlags: ['knight_spirit_met'],
  },
  knight_spirit_15f_repeat: {
    id: 'knight_spirit_15f_repeat',
    npcId: 'npc_knight_spirit',
    floor: 15,
    priority: 1,
    requiredFlag: 'knight_spirit_met',
    title: '古骑士残魂',
    lines: [
      {
        speaker: '古骑士残魂',
        speakerNpcId: 'npc_knight_spirit',
        text: '16 层东北裂纹墙后藏着【生命圣水】，17 层藏着【破墙镐】，20 层西壁有宝石暗室、东壁封印墙后还有第二瓶【生命圣水】。按 H 键可随时饮用圣水！',
      },
    ],
  },

  // =========================================================================
  // 18F — MAJOR TWIST CLIMAX (Boss Defeat + Princess Reveal)
  // =========================================================================
  boss_18f_aftermath: {
    id: 'boss_18f_aftermath',
    floor: 18,
    title: '碎裂的黑曜面甲',
    lines: [
      {
        speaker: '黑曜魔王',
        speakerNpcId: 'npc_knight_spirit',
        text: '咳……好沉重的一剑……原来，已经过去千年了吗……',
      },
      {
        speaker: '黑曜魔王',
        speakerNpcId: 'npc_knight_spirit',
        text: '黑曜面甲轰然崩裂，露出的竟是一张苍老而悲悯的人类骑士面庞。他的重剑化作余烬消散，前方高台上的公主正向你疾步走来——',
      },
    ],
  },
  princess_18f_twist: {
    id: 'princess_18f_twist',
    npcId: 'npc_princess',
    floor: 18,
    priority: 20,
    requiredFlag: 'boss_18f_defeated',
    unlessFlag: 'twist_18f_revealed',
    title: '伪终点的真相',
    lines: [
      {
        speaker: '王女艾琳娜',
        speakerNpcId: 'npc_princess',
        text: '住手……已经太迟了！你刚刚斩倒的根本不是什么魔王——他是千年前建造微光魔塔的初代守护骑士！',
      },
      {
        speaker: '王女艾琳娜',
        speakerNpcId: 'npc_princess',
        text: '王室血脉中世代封印着上古灾厄【初源魔影】。三天前封印松动，我独自登塔求他压制我体内的魔影；他把世人挡在门外，只是为了不让魔影逃出高塔……',
      },
      {
        speaker: '王女艾琳娜',
        speakerNpcId: 'npc_princess',
        text: '（整座圣殿骤然剧震！一道漆黑魔影从王座祭坛破封冲天，尖啸着直掠塔巅！）',
      },
      {
        speaker: '王女艾琳娜',
        speakerNpcId: 'npc_princess',
        text: '不好！守护骑士倒下后，初源魔影彻底挣脱并逃往 21 层封印之巅！我已为你解开北侧封印门——请先在 19 层与 20 层取得【终焉圣剑】与【神圣庇护】，并搜寻 20 层西壁暗纹与东侧封印宝库。我在塔顶等你！',
      },
    ],
    setFlags: ['twist_18f_revealed'],
    removeNpcOnComplete: true,
  },

  // =========================================================================
  // 21F — FINAL BOSS & DUAL ENDING CHOICE ('seal' vs 'dawn')
  // =========================================================================
  ending_21f_choice: {
    id: 'ending_21f_choice',
    npcId: 'npc_princess',
    floor: 21,
    priority: 30,
    requiredFlag: 'boss_21f_defeated',
    title: '封印之巅的抉择',
    lines: [
      {
        speaker: '王女艾琳娜',
        speakerNpcId: 'npc_princess',
        text: '初源魔影的核心终于在终焉圣剑与圣银微光下瓦解了……可只要王室血脉尚存，这缕残影仍有在百年后复燃的可能。',
      },
      {
        speaker: '王女艾琳娜',
        speakerNpcId: 'npc_princess',
        text: '勇者，我们眼前只剩两条路：以初代骑士之法重铸微光封印，由你我守望高塔直至岁月尽头；抑或燃尽全塔余烬，连同千年宿命与魔塔一起彻底斩断。',
      },
      {
        speaker: '王女艾琳娜',
        speakerNpcId: 'npc_princess',
        text: '请你做出最终的抉择吧——',
      },
    ],
    choices: [
      {
        id: 'choice_ending_seal',
        label: '重铸封印 · 守护结局（以微光延续千年守望）',
        setFlags: ['ending_seal_chosen'],
        triggerEnding: 'seal',
      },
      {
        id: 'choice_ending_dawn',
        label: '斩断宿命 · 破晓结局（焚尽魔塔迎来真正晨曦）',
        setFlags: ['ending_dawn_chosen'],
        triggerEnding: 'dawn',
      },
    ],
  },
  princess_21f_before_boss: {
    id: 'princess_21f_before_boss',
    npcId: 'npc_princess',
    floor: 21,
    priority: 5,
    unlessFlag: 'boss_21f_defeated',
    title: '塔顶的守望',
    lines: [
      {
        speaker: '王女艾琳娜',
        speakerNpcId: 'npc_princess',
        text: '初源魔影就在前方！它的攻击属于无视防御的【魔攻】，务必先饮用【生命圣水】或调配好最高攻击再迎战！',
      },
    ],
  },
};
