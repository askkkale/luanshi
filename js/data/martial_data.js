(function (LS) {
  "use strict";

  LS.Data = LS.Data || {};

  LS.extend(LS.Data, {
    // 6维基础属性 + 容貌
    ATTRS: [
      { id: "str", name: "气力" },
      { id: "con", name: "体魄" },
      { id: "agi", name: "敏捷" },
      { id: "bon", name: "根骨" },
      { id: "int", name: "悟性" },
      { id: "wil", name: "定力" },
      { id: "cha", name: "容貌" }
    ],

    // v2.2.0 30项武学与民生百工大表（4 + 9 + 5 + 5 + 7 = 30）
    SKILL_GROUPS: [
      {
        group: "内功与身法",
        items: [
          { id: "neigong", name: "内功" },
          { id: "qinggong", name: "轻功" },
          { id: "huti", name: "护体" },
          { id: "jueji", name: "绝技" }
        ]
      },
      {
        group: "外功与兵刃",
        items: [
          { id: "quanzhang", name: "拳掌" },
          { id: "zhizhua", name: "指爪" },
          { id: "tuijiao", name: "腿脚" },
          { id: "daofa", name: "刀法" },
          { id: "jianfa", name: "剑法" },
          { id: "changbing", name: "长兵" },
          { id: "zhongbing", name: "重兵/奇门" },
          { id: "anqi", name: "暗器" },
          { id: "gongnu", name: "弓弩" }
        ]
      },
      {
        group: "探索与工程",
        items: [
          { id: "kance", name: "勘测" },
          { id: "yingzao", name: "营造" },
          { id: "jiguan", name: "机关" },
          { id: "cailie", name: "采猎" },
          { id: "nongshi", name: "农桑" }
        ]
      },
      {
        group: "医毒与造物",
        items: [
          { id: "yishu", name: "医术" },
          { id: "dushu", name: "毒术" },
          { id: "duanzao", name: "锻造" },
          { id: "qiaogong", name: "巧工" },
          { id: "paochu", name: "庖厨" }
        ]
      },
      {
        group: "乱世与江湖",
        items: [
          { id: "tongyu", name: "统御" },
          { id: "shangjia", name: "商贾" },
          { id: "koucai", name: "口才" },
          { id: "zaxue", name: "杂学" },
          { id: "xuanshu", name: "玄术" },
          { id: "suanchou", name: "算筹" },
          { id: "jianshang", name: "鉴宝" }
        ]
      }
    ],

    COMBAT_SKILLS: ["quanzhang", "zhizhua", "tuijiao", "daofa", "jianfa", "changbing", "zhongbing", "anqi", "gongnu"],
    MELEE_BLADE_SKILLS: ["daofa", "jianfa", "changbing", "zhongbing"],
    MARTIAL_ALL_SKILLS: ["neigong", "qinggong", "huti", "quanzhang", "zhizhua", "tuijiao", "daofa", "jianfa", "changbing", "zhongbing", "anqi", "gongnu"],

    // v2.1.5 26项武学与百工统一「前紧后宽」六阶破阶关口（跨度 30 / 30 / 35 / 35 / 40 / 50）
    SKILL_TIER_GATES: [30, 60, 95, 130, 170],
    MARTIAL_TIER_NAMES: ["一阶·初窥", "二阶·登堂", "三阶·融通", "四阶·纯青", "五阶·登峰", "六阶·化境"],
    CRAFT_TIER_NAMES: ["一阶·粗通", "二阶·熟手", "三阶·良师", "四阶·名家", "五阶·宗师", "六阶·国手"],
    MANUAL_GUIDE_LEVELS: { 10: 20, 9: 36, 8: 56, 7: 78, 6: 102, 5: 128, 4: 152, 3: 178, 2: 200, 1: 220 },

    // 识字文理四阶分段表（累计熟练度 -> 0.0% ~ 100.0%）
    LITERACY_TIERS: [
      { minPct: 0, maxPct: 20, expSpan: 400, name: "目不识丁" },
      { minPct: 20, maxPct: 40, expSpan: 1200, name: "粗识字墨" },
      { minPct: 40, maxPct: 70, expSpan: 4500, name: "通晓文理" },
      { minPct: 70, maxPct: 90, expSpan: 8000, name: "博通经史" },
      { minPct: 90, maxPct: 100, expSpan: 6800, name: "大儒宿学" }
    ],

    // 太吾九品武学参悟与五品传授分水岭规则（9品最浅 -> 1品绝顶）
    GRADE_RULES: {
      9: { name: "九品", litReq: 0,  aptReq: 15,  expCap: 200,   intReq: 20, bonuses: [3, 6, 10],   price: 600,   contrib: 15,  minRankLv: 0, tuitionMin: 20,  tuitionMax: 60 },
      8: { name: "八品", litReq: 10, aptReq: 28,  expCap: 350,   intReq: 28, bonuses: [6, 12, 18],  price: 1600,  contrib: 30,  minRankLv: 0, tuitionMin: 50,  tuitionMax: 100 },
      7: { name: "七品", litReq: 15, aptReq: 42,  expCap: 600,   intReq: 36, bonuses: [9, 18, 26],  price: 3800,  contrib: 55,  minRankLv: 1, tuitionMin: 90,  tuitionMax: 160 },
      6: { name: "六品", litReq: 25, aptReq: 56,  expCap: 1000,  intReq: 45, bonuses: [12, 25, 35], price: 8500,  contrib: 95,  minRankLv: 2, tuitionMin: 200, tuitionMax: 400 },
      5: { name: "五品", litReq: 40, aptReq: 70,  expCap: 1800,  intReq: 55, bonuses: [16, 32, 45], price: 16000, contrib: 160, minRankLv: 2, tuitionMin: 0,   tuitionMax: 0 },
      4: { name: "四品", litReq: 55, aptReq: 84,  expCap: 3000,  intReq: 66, bonuses: [20, 40, 56], price: 28000, contrib: 260, minRankLv: 3, tuitionMin: 0,   tuitionMax: 0 },
      3: { name: "三品", litReq: 70, aptReq: 98,  expCap: 4800,  intReq: 76, bonuses: [24, 48, 68], price: 46000, contrib: 420, minRankLv: 4, tuitionMin: 0,   tuitionMax: 0 },
      2: { name: "二品", litReq: 80, aptReq: 112, expCap: 7000,  intReq: 86, bonuses: [28, 56, 80], price: 72000, contrib: 650, minRankLv: 4, tuitionMin: 0,   tuitionMax: 0 },
      1: { name: "一品", litReq: 90, aptReq: 126, expCap: 10000, intReq: 95, bonuses: [32, 65, 92], price: 110000,contrib: 950, minRankLv: 5, tuitionMin: 0,   tuitionMax: 0 }
    },

    // 6大部位与衍生暗疾映射
    BODY_PARTS: [
      { id: "head", name: "头部", chronicOut: "目翳耳鸣", chronicIn: "识海震荡" },
      { id: "torso", name: "躯干", chronicOut: "胸肋旧创", chronicIn: "心肺淤血" },
      { id: "larm", name: "左臂", chronicOut: "左腕筋损", chronicIn: "手厥阴滞" },
      { id: "rarm", name: "右臂", chronicOut: "右臂骨裂", chronicIn: "经脉逆乱" },
      { id: "lleg", name: "左腿", chronicOut: "左膝跛疾", chronicIn: "寒湿入髓" },
      { id: "rleg", name: "右腿", chronicOut: "右踝断筋", chronicIn: "足少阳损" }
    ],

    // 5类功能毒
    POISONS: [
      { id: "blood", name: "血毒", desc: "阻碍外伤愈合，重则伤口溃烂恶化" },
      { id: "stagnant", name: "郁毒", desc: "运功交手时诱发内伤反噬" },
      { id: "cold", name: "寒毒", desc: "压低敏捷身法筋骨，寒冬翻倍发作" },
      { id: "erode", name: "蚀毒", desc: "潜伏暗扣真实寿元并推高暗疾进度" },
      { id: "illusion", name: "幻毒", desc: "狂拉情绪敏感度，易发疯误杀或走火入魔" }
    ],

    // v2.1.3 九品实体兵刃库（tier 0: 九~八品市井粗器；tier 1~2: 七~六品制式良兵需匠师造诣解锁；tier 3: 三~二品传世神兵从铁铺彻底下架）
    WEAPONS: [
      // --- 九～八品（市井凡铁粗器，无锻造门槛，穷侠客起步配齐对口家伙） ---
      { id: "w_dagger", name: "粗铁短刃", skill: "daofa", power: 4, price: 240, grade: 9, tier: 0, reqDuanzao: 0, smithySold: true, style: "sharp", desc: "九品凡铁·市井防身铁刃，轻便但易卷口" },
      { id: "w_coarse_blade", name: "粗钢腰刀", skill: "daofa", power: 7, price: 460, grade: 8, tier: 0, reqDuanzao: 0, smithySold: true, style: "sharp", desc: "八品凡铁·厚背窄刃腰刀，寒门刀客起步趁手兵刃" },
      { id: "w_coarse_sword", name: "粗铁佩剑", skill: "jianfa", power: 6, price: 450, grade: 9, tier: 0, reqDuanzao: 0, smithySold: true, style: "sharp", desc: "九品凡铁·寒门剑客起步佩剑，胜在对路趁手" },
      { id: "w_wax_staff", name: "白蜡齐眉棍", skill: "changbing", power: 7, price: 460, grade: 8, tier: 0, reqDuanzao: 0, smithySold: true, style: "blunt", desc: "八品木铁·坚韧白蜡长棍，武僧与枪棒散人起步良器" },
      { id: "w_iron_mace", name: "熟铁骨朵", skill: "zhongbing", power: 7, price: 550, grade: 8, tier: 0, reqDuanzao: 0, smithySold: true, style: "blunt", desc: "八品凡铁·蒜头铁骨朵，沉实破甲，重兵初学趁手家伙" },
      { id: "w_wood_bow", name: "桑木短弓", skill: "gongnu", power: 7, price: 520, grade: 8, tier: 0, reqDuanzao: 0, smithySold: true, style: "sharp", desc: "八品竹木·山民猎手常备短弓，轻巧易开" },
      { id: "w_caltrops", name: "铁蒺藜囊", skill: "anqi", power: 6, price: 440, grade: 9, tier: 0, reqDuanzao: 0, smithySold: true, style: "sharp", desc: "九品凡铁·生铁棱角暗器囊，市井防身暗算" },
      { id: "w_wraps", name: "牛皮护腕", skill: "quanzhang", compatSkills: ["quanzhang", "zhizhua", "tuijiao"], power: 6, price: 420, grade: 9, tier: 0, reqDuanzao: 0, smithySold: true, style: "blunt", desc: "九品革铁·嵌铁铆牛皮护腕，拳掌指爪腿脚皆可护手增劲" },

      // --- 七～六品（江湖制式良兵，需当地铁铺在场匠师锻造 ≥ 25~35 解锁） ---
      { id: "w_iron_sword", name: "青锋铁剑", skill: "jianfa", power: 11, price: 1800, grade: 7, tier: 1, reqDuanzao: 25, smithySold: true, style: "sharp", desc: "七品良兵·江湖剑客常用佩剑，剑身轻灵" },
      { id: "w_steel_blade", name: "百炼雁翎刀", skill: "daofa", power: 12, price: 2400, grade: 7, tier: 1, reqDuanzao: 25, smithySold: true, style: "sharp", desc: "七品良兵·刀背厚重、劈砍凌厉，最易造成外伤" },
      { id: "w_spear", name: "红缨长枪", skill: "changbing", power: 13, price: 2600, grade: 7, tier: 1, reqDuanzao: 25, smithySold: true, style: "sharp", desc: "七品良兵·行伍制式长枪，一寸长一寸强" },
      { id: "w_brass_staff", name: "熟铜齐眉杖", skill: "changbing", power: 13, price: 2500, grade: 7, tier: 1, reqDuanzao: 25, smithySold: true, style: "blunt", desc: "七品良兵·沉实熟铜棍杖，佛门护法重钝伤内" },
      { id: "w_hammer", name: "镔铁八楞锤", skill: "zhongbing", power: 15, price: 3600, grade: 6, tier: 2, reqDuanzao: 35, smithySold: true, style: "blunt", desc: "六品精兵·沉重无比，击中极易震伤脏腑内脉" },
      { id: "w_darts", name: "透骨飞蝗针", skill: "anqi", power: 11, price: 2100, grade: 7, tier: 1, reqDuanzao: 25, smithySold: true, style: "sharp", desc: "七品良兵·细如牛毛，极便淬毒暗算" },
      { id: "w_bow", name: "角筋猎弓", skill: "gongnu", power: 13, price: 2800, grade: 7, tier: 1, reqDuanzao: 25, smithySold: true, style: "sharp", desc: "七品良兵·百步穿杨之利器，山野与临阵皆宜" },
      { id: "w_gloves", name: "精钢指虎", skill: "quanzhang", compatSkills: ["quanzhang", "zhizhua", "tuijiao"], power: 11, price: 2000, grade: 7, tier: 1, reqDuanzao: 25, smithySold: true, style: "blunt", desc: "七品良兵·护指增劲，拳掌指爪腿脚门人皆可用" },

      // --- 三品（传世玄铁神兵：铁匠铺货架绝不直售，唯名匠神兵出世竞拍、玄铁重铸或名宿传承可得） ---
      { id: "w_xuantie_sword", name: "玄铁寒锋剑", skill: "jianfa", power: 25, price: 22000, grade: 3, tier: 3, reqDuanzao: 85, smithySold: false, style: "sharp", desc: "三品神兵·掺入天外玄铁百炼而成，削铁如泥" },
      { id: "w_xuantie_blade", name: "断魂玄铁刀", skill: "daofa", power: 26, price: 25000, grade: 3, tier: 3, reqDuanzao: 85, smithySold: false, style: "sharp", desc: "三品神兵·刀身乌沉，势大力沉，江湖名匠手笔" },
      { id: "w_xuantie_spear", name: "破阵龙胆枪", skill: "changbing", power: 25, price: 24000, grade: 3, tier: 3, reqDuanzao: 85, smithySold: false, style: "sharp", desc: "三品神兵·边军猛将秘制长枪，贯甲透骨" },
      { id: "w_xuantie_staff", name: "降魔金刚禅杖", skill: "changbing", power: 25, price: 24000, grade: 3, tier: 3, reqDuanzao: 85, smithySold: false, style: "blunt", desc: "三品神兵·玄铁混铜精铸佛门重杖，一击震脉" },
      { id: "w_xuantie_hammer", name: "震岳玄铁重锤", skill: "zhongbing", power: 27, price: 26000, grade: 3, tier: 3, reqDuanzao: 85, smithySold: false, style: "blunt", desc: "三品神兵·重逾六十斤，触之筋骨俱裂" },
      { id: "w_xuantie_gloves", name: "乌金龙鳞护手", skill: "quanzhang", compatSkills: ["quanzhang", "zhizhua", "tuijiao"], power: 24, price: 21000, grade: 3, tier: 3, reqDuanzao: 85, smithySold: false, style: "blunt", desc: "三品神兵·天外乌金丝织就，空手搏刃不伤分毫" },
      { id: "w_xuantie_bow", name: "惊鸿铁胎宝弓", skill: "gongnu", power: 25, price: 23500, grade: 3, tier: 3, reqDuanzao: 85, smithySold: false, style: "sharp", desc: "三品神兵·铁胎蛟筋强弓，箭出如流星贯日" },
      { id: "w_xuantie_darts", name: "幽冥子母梭", skill: "anqi", power: 24, price: 21500, grade: 3, tier: 3, reqDuanzao: 85, smithySold: false, style: "sharp", desc: "三品神兵·机巧玄铁暗刃，破罡透甲" }
    ],

    // 神兵出世冠名词头库
    DIVINE_PREFIXES: ["赤霄", "龙渊", "太阿", "湛卢", "寒星", "裂云", "惊雷", "破军", "无相", "听雪", "断水", "吞山"],

    // 实体护甲库（九品化，重铠神甲不直售；v2.1.5 校准百炼锁子甲基础防御为六品 +15）
    ARMORS: [
      { id: "a_cloth", name: "粗布短打", def: 2, agiPen: 0, price: 120, grade: 9, tier: 0, reqDuanzao: 0, smithySold: true, desc: "九品布衣·寻常百姓衣衫，轻便无阻" },
      { id: "a_leather", name: "熟牛皮甲", def: 9, agiPen: 2, price: 1600, grade: 7, tier: 1, reqDuanzao: 20, smithySold: true, desc: "七品皮甲·猎户与镖师常备，可挡寻常刀锋" },
      { id: "a_chain", name: "百炼锁子甲", def: 15, agiPen: 7, price: 7800, grade: 6, tier: 2, reqDuanzao: 45, smithySold: true, desc: "六品精甲·行伍重甲防护稳健，需良匠开炉，略损身法" },
      { id: "a_soft", name: "金丝软甲", def: 18, agiPen: 1, price: 19500, grade: 4, tier: 2, reqDuanzao: 72, smithySold: true, desc: "四品宝甲·名师精织贴身轻软不碍轻功，价值不菲" },
      { id: "a_heavy", name: "玄铁明光重铠", def: 30, agiPen: 16, price: 28000, grade: 3, tier: 3, reqDuanzao: 96, smithySold: false, desc: "三品神铠·刀枪难入，铁铺不直售，极度拖累轻功攀爬" }
    ],

    // 太吾九品武学秘籍库（grade: 9最浅 ~ 1绝顶；factionId 为 null 表示江湖通传/散人孤本）
    MANUALS: [
      // --- 九品（江湖基础把式 / 各派入门，v2.1.3 补齐通传长兵谱《行伍枪棒术》） ---
      { id: "m_peiran", name: "沛然诀", skill: "neigong", grade: 9, factionId: null, power: 8, poison: null, evil: false },
      { id: "m_zongyue", name: "纵跃功", skill: "qinggong", grade: 9, factionId: null, power: 8, poison: null, evil: false },
      { id: "m_henglian", name: "粗浅横练", skill: "huti", grade: 9, factionId: null, power: 8, poison: null, evil: false },
      { id: "m_taizu", name: "太祖长拳", skill: "quanzhang", grade: 9, factionId: null, power: 9, poison: null, evil: false },
      { id: "m_yingzhua_9", name: "小擒拿手", skill: "zhizhua", grade: 9, factionId: null, power: 9, poison: null, evil: false },
      { id: "m_tantu_9", name: "十二路潭腿", skill: "tuijiao", grade: 9, factionId: null, power: 9, poison: null, evil: false },
      { id: "m_chaidao_9", name: "柴山十八路", skill: "daofa", grade: 9, factionId: null, power: 9, poison: null, evil: false },
      { id: "m_sanxian_9", name: "松风基础剑", skill: "jianfa", grade: 9, factionId: null, power: 9, poison: null, evil: false },
      { id: "m_qiangbang_9", name: "行伍枪棒术", skill: "changbing", grade: 9, factionId: null, power: 9, poison: null, evil: false },
      { id: "m_shaohuogun_9", name: "少林烧火棍", skill: "changbing", grade: 9, factionId: "sect_shaolin", power: 9, poison: null, evil: false },
      { id: "m_kaishan_9", name: "开山石杵法", skill: "zhongbing", grade: 9, factionId: null, power: 9, poison: null, evil: false },
      { id: "m_feishi_9", name: "甩手飞石术", skill: "anqi", grade: 9, factionId: null, power: 9, poison: null, evil: false },
      { id: "m_liegong_9", name: "猎户平射箭", skill: "gongnu", grade: 9, factionId: null, power: 9, poison: null, evil: false },

      // --- 八品（外门入门正统） ---
      { id: "m_shaolin_ng8", name: "少林禅定功", skill: "neigong", grade: 8, factionId: "sect_shaolin", power: 13, poison: null, evil: false },
      { id: "m_wudang_ng8", name: "武当混元功", skill: "neigong", grade: 8, factionId: "sect_wudang", power: 13, poison: null, evil: false },
      { id: "m_shaolin_qg8", name: "草上飞步", skill: "qinggong", grade: 8, factionId: "sect_shaolin", power: 13, poison: null, evil: false },
      { id: "m_shaolin_ht8", name: "铁布衫", skill: "huti", grade: 8, factionId: "sect_shaolin", power: 13, poison: null, evil: false },
      { id: "m_luohan_8", name: "少林长拳", skill: "quanzhang", grade: 8, factionId: "sect_shaolin", power: 14, poison: null, evil: false },
      { id: "m_baihua_zz8", name: "百花错指", skill: "zhizhua", grade: 8, factionId: "sect_baihua", power: 14, poison: null, evil: false },
      { id: "m_xuehou_tj8", name: "血吼扫堂腿", skill: "tuijiao", grade: 8, factionId: "sect_xuehou", power: 14, poison: null, evil: true },
      { id: "m_zhujian_df8", name: "铸剑断铁刀", skill: "daofa", grade: 8, factionId: "sect_zhujian", power: 14, poison: null, evil: false },
      { id: "m_wudang_jf8", name: "武当丹剑", skill: "jianfa", grade: 8, factionId: "sect_wudang", power: 14, poison: null, evil: false },
      { id: "m_gov_cb8", name: "行伍破甲枪", skill: "changbing", grade: 8, factionId: "gov_luozhou", power: 14, poison: null, evil: false },
      { id: "m_zhujian_zb8", name: "淬火重锤法", skill: "zhongbing", grade: 8, factionId: "sect_zhujian", power: 14, poison: null, evil: false },
      { id: "m_jieqing_aq8", name: "无影袖箭", skill: "anqi", grade: 8, factionId: "sect_jieqing", power: 14, poison: "blood", evil: true },
      { id: "m_baihua_gn8", name: "穿杨柳叶箭", skill: "gongnu", grade: 8, factionId: "sect_baihua", power: 14, poison: null, evil: false },

      // --- 七品（正式弟子中坚） ---
      { id: "m_shaolin_ng7", name: "罗汉伏魔功", skill: "neigong", grade: 7, factionId: "sect_shaolin", power: 18, poison: null, evil: false },
      { id: "m_jieqing_qg7", name: "踏雪无痕步", skill: "qinggong", grade: 7, factionId: "sect_jieqing", power: 18, poison: null, evil: false },
      { id: "m_shaolin_ht7", name: "金钟横练功", skill: "huti", grade: 7, factionId: "sect_shaolin", power: 18, poison: null, evil: false },
      { id: "m_shaolin_qz7", name: "大慈大悲掌", skill: "quanzhang", grade: 7, factionId: "sect_shaolin", power: 19, poison: null, evil: false },
      { id: "m_baihua_zz7", name: "金针渡劫指", skill: "zhizhua", grade: 7, factionId: "sect_baihua", power: 19, poison: null, evil: false },
      { id: "m_shaolin_tj7", name: "如影随形腿", skill: "tuijiao", grade: 7, factionId: "sect_shaolin", power: 19, poison: null, evil: false },
      { id: "m_wuhu_df7", name: "五虎断门刀", skill: "daofa", grade: 7, factionId: null, power: 19, poison: null, evil: false },
      { id: "m_xuehou_df7", name: "赤砂断魂刀", skill: "daofa", grade: 7, factionId: "sect_xuehou", power: 19, poison: "blood", evil: true },
      { id: "m_zhujian_jf7", name: "巨阙千钧剑", skill: "jianfa", grade: 7, factionId: "sect_zhujian", power: 19, poison: null, evil: false },
      { id: "m_shaolin_cb7", name: "韦陀伏魔棍", skill: "changbing", grade: 7, factionId: "sect_shaolin", power: 19, poison: null, evil: false },
      { id: "m_jingang_zb7", name: "开山八楞锤", skill: "zhongbing", grade: 7, factionId: "sect_jingang", power: 19, poison: "stagnant", evil: false },
      { id: "m_jieqing_aq7", name: "透骨飞蝗针", skill: "anqi", grade: 7, factionId: "sect_jieqing", power: 19, poison: "blood", evil: true },
      { id: "m_gov_gn7", name: "神机连珠弩谱", skill: "gongnu", grade: 7, factionId: "gov_luozhou", power: 19, poison: null, evil: false },

      // --- 六品（内门执事） ---
      { id: "m_wudang_ng6", name: "纯阳无极功", skill: "neigong", grade: 6, factionId: "sect_wudang", power: 24, poison: null, evil: false },
      { id: "m_gov_ng6", name: "军阵混元功", skill: "neigong", grade: 6, factionId: "gov_luozhou", power: 24, poison: null, evil: false },
      { id: "m_wudang_qg6", name: "梯云纵", skill: "qinggong", grade: 6, factionId: "sect_wudang", power: 24, poison: null, evil: false },
      { id: "m_yuanshan_ht6", name: "铁壁不动身", skill: "huti", grade: 6, factionId: "sect_yuanshan", power: 24, poison: null, evil: false },
      { id: "m_wudang_qz6", name: "武当绵掌", skill: "quanzhang", grade: 6, factionId: "sect_wudang", power: 25, poison: null, evil: false },
      { id: "m_wuxian_zz6", name: "摧心凝血爪", skill: "zhizhua", grade: 6, factionId: "sect_wuxian", power: 25, poison: "blood", evil: true },
      { id: "m_kongsang_tj6", name: "追风连环腿", skill: "tuijiao", grade: 6, factionId: "sect_kongsang", power: 25, poison: "stagnant", evil: false },
      { id: "m_shixiang_df6", name: "狮相霸王刀", skill: "daofa", grade: 6, factionId: "sect_shixiang", power: 25, poison: null, evil: false },
      { id: "m_wudang_jf6", name: "太乙清微剑", skill: "jianfa", grade: 6, factionId: "sect_wudang", power: 25, poison: null, evil: false },
      { id: "m_gov_cb6", name: "镇军破阵枪", skill: "changbing", grade: 6, factionId: "gov_luozhou", power: 25, poison: null, evil: false },
      { id: "m_zhujian_zb6", name: "天工锻岳杵", skill: "zhongbing", grade: 6, factionId: "sect_zhujian", power: 25, poison: null, evil: false },
      { id: "m_baihua_aq6", name: "满天花雨针", skill: "anqi", grade: 6, factionId: "sect_baihua", power: 25, poison: "cold", evil: false },
      { id: "m_baihua_gn6", name: "百步穿杨御射", skill: "gongnu", grade: 6, factionId: "sect_baihua", power: 25, poison: null, evil: false },

      // --- 五品（★法不轻传分水岭★ 禁铜钱买教） ---
      { id: "m_shaolin_ng5", name: "少林九阳功", skill: "neigong", grade: 5, factionId: "sect_shaolin", power: 30, poison: null, evil: false },
      { id: "m_baihua_ng5", name: "生生造化功", skill: "neigong", grade: 5, factionId: "sect_baihua", power: 30, poison: null, evil: false },
      { id: "m_jieqing_qg5", name: "掠影惊鸿身", skill: "qinggong", grade: 5, factionId: "sect_jieqing", power: 30, poison: null, evil: false },
      { id: "m_shaolin_ht5", name: "金刚不坏体", skill: "huti", grade: 5, factionId: "sect_shaolin", power: 30, poison: null, evil: false },
      { id: "m_shaolin_qz5", name: "大金刚拳", skill: "quanzhang", grade: 5, factionId: "sect_shaolin", power: 31, poison: null, evil: false },
      { id: "m_shaolin_zz5", name: "龙爪手", skill: "zhizhua", grade: 5, factionId: "sect_shaolin", power: 31, poison: null, evil: false },
      { id: "m_xuehou_tj5", name: "狂风断骨腿", skill: "tuijiao", grade: 5, factionId: "sect_xuehou", power: 31, poison: null, evil: true },
      { id: "m_xuehou_df5", name: "血吼狂刀", skill: "daofa", grade: 5, factionId: "sect_xuehou", power: 31, poison: "blood", evil: true },
      { id: "m_zhujian_jf5", name: "胜邪剑法", skill: "jianfa", grade: 5, factionId: "sect_zhujian", power: 31, poison: null, evil: false },
      { id: "m_shaolin_cb5", name: "达摩杖法", skill: "changbing", grade: 5, factionId: "sect_shaolin", power: 31, poison: null, evil: false },
      { id: "m_jingang_zb5", name: "降魔金刚杵", skill: "zhongbing", grade: 5, factionId: "sect_jingang", power: 31, poison: null, evil: false },
      { id: "m_jieqing_aq5", name: "幽冥透骨针", skill: "anqi", grade: 5, factionId: "sect_jieqing", power: 31, poison: "erode", evil: true },
      { id: "m_baihua_gn5", name: "御针惊鸿矢", skill: "gongnu", grade: 5, factionId: "sect_baihua", power: 31, poison: null, evil: false },

      // --- 四品（分舵主 / 堂主绝艺） ---
      { id: "m_wudang_ng4", name: "紫气东来功", skill: "neigong", grade: 4, factionId: "sect_wudang", power: 37, poison: null, evil: false },
      { id: "m_gov_ng4", name: "镇岳龙象功", skill: "neigong", grade: 4, factionId: "gov_luozhou", power: 37, poison: null, evil: false },
      { id: "m_xuehou_ng4", name: "血溟蚀心功", skill: "neigong", grade: 4, factionId: "sect_xuehou", power: 37, poison: "erode", evil: true },
      { id: "m_shaolin_qg4", name: "一苇渡江步", skill: "qinggong", grade: 4, factionId: "sect_shaolin", power: 37, poison: null, evil: false },
      { id: "m_shaolin_ht4", name: "菩提护体罡", skill: "huti", grade: 4, factionId: "sect_shaolin", power: 37, poison: null, evil: false },
      { id: "m_wudang_qz4", name: "太极拳", skill: "quanzhang", grade: 4, factionId: "sect_wudang", power: 38, poison: null, evil: false },
      { id: "m_baihua_zz4", name: "十二经大挪移指", skill: "zhizhua", grade: 4, factionId: "sect_baihua", power: 38, poison: null, evil: false },
      { id: "m_xuehou_tj4", name: "天魔裂地腿", skill: "tuijiao", grade: 4, factionId: "sect_xuehou", power: 38, poison: null, evil: true },
      { id: "m_zhujian_df4", name: "龙渊斩岳刀", skill: "daofa", grade: 4, factionId: "sect_zhujian", power: 38, poison: null, evil: false },
      { id: "m_wudang_jf4", name: "真武七截剑", skill: "jianfa", grade: 4, factionId: "sect_wudang", power: 38, poison: null, evil: false },
      { id: "m_shixiang_cb4", name: "霸王举鼎枪", skill: "changbing", grade: 4, factionId: "sect_shixiang", power: 38, poison: null, evil: false },
      { id: "m_zhujian_zb4", name: "干将镇岳锤", skill: "zhongbing", grade: 4, factionId: "sect_zhujian", power: 38, poison: null, evil: false },
      { id: "m_jieqing_aq4", name: "天罗地网刺", skill: "anqi", grade: 4, factionId: "sect_jieqing", power: 38, poison: "illusion", evil: true },
      { id: "m_gov_gn4", name: "破军落日弓", skill: "gongnu", grade: 4, factionId: "gov_luozhou", power: 38, poison: null, evil: false },

      // --- 三品（★镇派禁传★ 仅总坛长老/巡察使/亲子私传） ---
      { id: "m_shaolin_ng3", name: "少林洗髓经", skill: "neigong", grade: 3, factionId: "sect_shaolin", power: 45, poison: null, evil: false },
      { id: "m_xuannv_qg3", name: "望舒御风身", skill: "qinggong", grade: 3, factionId: "sect_xuannv", power: 45, poison: null, evil: false },
      { id: "m_shaolin_ht3", name: "摩诃迦罗护身", skill: "huti", grade: 3, factionId: "sect_shaolin", power: 45, poison: null, evil: false },
      { id: "m_shaolin_qz3", name: "般若金刚掌", skill: "quanzhang", grade: 3, factionId: "sect_shaolin", power: 46, poison: null, evil: false },
      { id: "m_shaolin_zz3", name: "拈花指", skill: "zhizhua", grade: 3, factionId: "sect_shaolin", power: 46, poison: null, evil: false },
      { id: "m_shaolin_tj3", name: "大智无定腿", skill: "tuijiao", grade: 3, factionId: "sect_shaolin", power: 46, poison: null, evil: false },
      { id: "m_xuehou_df3", name: "血童不死刀", skill: "daofa", grade: 3, factionId: "sect_xuehou", power: 46, poison: "blood", evil: true },
      { id: "m_zhujian_jf3", name: "鱼肠刺剑", skill: "jianfa", grade: 3, factionId: "sect_zhujian", power: 46, poison: null, evil: false },
      { id: "m_shaolin_cb3", name: "降魔禅杖", skill: "changbing", grade: 3, factionId: "sect_shaolin", power: 46, poison: null, evil: false },
      { id: "m_jingang_zb3", name: "大日如来杵", skill: "zhongbing", grade: 3, factionId: "sect_jingang", power: 46, poison: null, evil: false },
      { id: "m_jieqing_aq3", name: "错骨分筋暗针", skill: "anqi", grade: 3, factionId: "sect_jieqing", power: 46, poison: "erode", evil: true },
      { id: "m_baihua_gn3", name: "御神穿云箭", skill: "gongnu", grade: 3, factionId: "sect_baihua", power: 46, poison: null, evil: false },

      // --- 二品（镇派秘传绝学） ---
      { id: "m_wudang_ng2", name: "先天少阳功", skill: "neigong", grade: 2, factionId: "sect_wudang", power: 54, poison: null, evil: false },
      { id: "m_jieqing_qg2", name: "天蛇换骨身", skill: "qinggong", grade: 2, factionId: "sect_jieqing", power: 54, poison: null, evil: true },
      { id: "m_shaolin_ht2", name: "大日琉璃身", skill: "huti", grade: 2, factionId: "sect_shaolin", power: 54, poison: null, evil: false },
      { id: "m_fulong_qz2", name: "大拙手", skill: "quanzhang", grade: 2, factionId: "sect_fulong", power: 55, poison: null, evil: false },
      { id: "m_baihua_zz2", name: "生死八门指", skill: "zhizhua", grade: 2, factionId: "sect_baihua", power: 55, poison: null, evil: false },
      { id: "m_shaolin_df2", name: "燃木刀法", skill: "daofa", grade: 2, factionId: "sect_shaolin", power: 55, poison: null, evil: false },
      { id: "m_emei_jf2", name: "玉女冰心剑", skill: "jianfa", grade: 2, factionId: "sect_emei", power: 55, poison: "cold", evil: false },
      { id: "m_shaolin_cb2", name: "疯魔杖法", skill: "changbing", grade: 2, factionId: "sect_shaolin", power: 55, poison: null, evil: false },

      // --- 一品（绝世神功 · 直通 220 级大宗师极境） ---
      { id: "m_shaolin_ng1", name: "少林易筋经", skill: "neigong", grade: 1, factionId: "sect_shaolin", power: 65, poison: null, evil: false },
      { id: "m_shaolin_qz1", name: "如来神掌", skill: "quanzhang", grade: 1, factionId: "sect_shaolin", power: 66, poison: null, evil: false },
      { id: "m_wudang_jf1", name: "太极剑", skill: "jianfa", grade: 1, factionId: "sect_wudang", power: 66, poison: null, evil: false },
      { id: "m_zhujian_jf1", name: "工布独一剑", skill: "jianfa", grade: 1, factionId: "sect_zhujian", power: 66, poison: null, evil: false },
      { id: "m_xuehou_df1", name: "血吼神刀", skill: "daofa", grade: 1, factionId: "sect_xuehou", power: 66, poison: "blood", evil: true },
      { id: "m_shaolin_cb1", name: "天竺迦兰棍", skill: "changbing", grade: 1, factionId: "sect_shaolin", power: 66, poison: null, evil: false },
      { id: "m_baihua_zz1", name: "血朱花八法", skill: "zhizhua", grade: 1, factionId: "sect_baihua", power: 66, poison: null, evil: false },
      { id: "m_jieqing_aq1", name: "暗渊鬼神针", skill: "anqi", grade: 1, factionId: "sect_jieqing", power: 66, poison: "erode", evil: true }
    ],

    SURNAMES: ["陈", "沈", "陆", "裴", "萧", "顾", "林", "赵", "韩", "柳", "秦", "孟", "谢", "苏", "燕", "卫", "白", "周", "胡", "石", "温", "唐", "罗", "严"],
    GIVEN_MALE_A: ["长", "玄", "青", "破", "寒", "云", "铁", "无", "孤", "怀", "明", "修", "惊", "沧", "承", "定", "归", "凌", "景", "子"],
    GIVEN_MALE_B: ["风", "舟", "锋", "尘", "川", "岳", "生", "行", "安", "渊", "策", "鸿", "石", "松", "刃", "海", "野", "歌", "山", "远"],
    GIVEN_FEMALE_A: ["清", "素", "婉", "若", "秋", "凝", "芷", "微", "昭", "映", "霜", "语", "初", "南", "玉", "锦", "烟", "宁", "知", "云"],
    GIVEN_FEMALE_B: ["霜", "月", "兰", "雪", "音", "禾", "汐", "华", "瑶", "晴", "岚", "影", "竹", "莲", "晚", "舒", "棠", "羽", "柔", "歌"],
    COMMON_MALE: ["二狗", "铁柱", "小七", "阿牛", "石头", "麻子", "六子", "大锤", "木生", "虎子"],
    COMMON_FEMALE: ["三娘", "青儿", "草儿", "阿兰", "梅丫", "秀娘", "小满", "翠儿", "杏花", "玉娘"],
    MONK_NAMES: [
      "玄苦", "玄寂", "玄难", "玄慈", "玄悲", "玄痛", "玄渡", "玄生", "玄灭", "玄澄",
      "澄观", "澄心", "澄光", "澄明", "澄思", "澄净", "澄识", "澄志", "澄信", "澄行",
      "慧明", "慧能", "慧觉", "慧真", "慧轮", "慧方", "慧空", "慧镜", "慧可", "慧净",
      "净空", "净尘", "净善", "净本", "净思", "净隐", "净渊", "净松",
      "了凡", "了因", "了尘", "了悟", "了然", "了心", "了善", "了彻",
      "圆通", "圆觉", "圆音", "圆业", "圆真", "圆慈", "圆寂", "圆相",
      "法海", "法明", "法空", "法正", "法善", "法严", "法度", "法藏",
      "智远", "智清", "智广", "智善", "智渊", "智彻", "智光", "智藏",
      "空闻", "空性", "空见", "空智", "渡厄", "渡难", "渡劫", "无相", "道成", "弘忍"
    ],

    ORIGINS: [
      { title: "流民孤儿", wen: [140, 380], bonus: { cailie: 8, qinggong: 5, nongshi: 6 } },
      { title: "铁匠学徒", wen: [480, 1100], bonus: { duanzao: 12, zhongbing: 6, qiaogong: 4 } },
      { title: "药铺杂役", wen: [550, 1250], bonus: { yishu: 12, dushu: 5, paochu: 4 } },
      { title: "破落书生", wen: [720, 1650], bonus: { zaxue: 12, koucai: 10, suanchou: 10, jianshang: 8 } },
      { title: "边军遗孤", wen: [360, 880], bonus: { changbing: 10, tongyu: 8, neigong: 4 } },
      { title: "市井泼皮", wen: [260, 720], bonus: { anqi: 8, shangjia: 8, qiaogong: 6, jianshang: 5 } },
      { title: "道观火工", wen: [320, 820], bonus: { xuanshu: 10, neigong: 8, paochu: 4 } },
      { title: "矿洞苦力", wen: [220, 620], bonus: { kance: 12, yingzao: 6, zhongbing: 5 } }
    ],

    // 结果型特质词条定义（纯结果显影，无额外属性加成，数值回落后自动消退）
    RESULT_TRAITS: [
      { id: "t_wanderer", name: "风尘客", style: "向往险远", rumor: "常年浪迹绝险之地", bio: "生性喜探幽险，足迹遍及高崖地窟", test: function (p) { return p.hidden.explore >= 76; } },
      { id: "t_ascetic", name: "苦行僧", style: "克己寡欲", rumor: "自律近乎苛酷", bio: "严于律己，寒暑练功不辍", test: function (p) { return p.hidden.discipline >= 76; } },
      { id: "t_hedonist", name: "散漫客", style: "随性懒散", rumor: "行事散漫无拘", bio: "好逸恶劳，行事全凭一时兴起", test: function (p) { return p.hidden.discipline <= 24; } },
      { id: "t_social", name: "八面玲珑", style: "长袖善舞", rumor: "茶馆酒肆无处不识人", bio: "喜交天下豪杰三教九流", test: function (p) { return p.hidden.social >= 76; } },
      { id: "t_loner", name: "孤僻独行", style: "寡言冷漠", rumor: "独来独往不喜结交", bio: "性情孤高寡合，罕与人言", test: function (p) { return p.hidden.social <= 24; } },
      { id: "t_merciful", name: "菩萨心肠", style: "悲悯温厚", rumor: "见不得弱者受苦", bio: "乱世之中犹存仁悯之心", test: function (p) { return p.hidden.kindness >= 76; } },
      { id: "t_ruthless", name: "心狠手辣", style: "冷酷决绝", rumor: "出手狠辣不留活口", bio: "视人命如草芥，行事狠绝", test: function (p) { return p.hidden.kindness <= 22; } },
      { id: "t_paranoid", name: "心魔暗生", style: "惊疑躁郁", rumor: "神色癫狂喜怒无常", bio: "心神激荡易入魔障", test: function (p) { return p.hidden.sensitivity >= 78 || p.poisons.illusion >= 25; } },
      { id: "t_butcher", name: "煞星降世", style: "血气森然", rumor: "血债累累令人胆寒", bio: "一生杀伐过甚，煞气缠身", test: function (p) { return p.hidden.karma >= 65; } },
      { id: "t_crippled", name: "残躯病骨", style: "带病强撑", rumor: "满身旧伤暗疾缠绵", bio: "久经重创，暗疾入骨而行步维艰", test: function (p) { return p.chronics.length >= 2 || p.hidden.chronicProg >= 60; } },
      { id: "t_tycoon", name: "腰缠万贯", style: "财大气粗", rumor: "出手阔绰富甲一方", bio: "乱世敛财有术，家资丰厚", test: function (p) { return ((p.wen || 0) + (p.bankWen || 0)) >= 100000; } },
      { id: "t_starving", name: "饥寒交迫", style: "穷途潦倒", rumor: "衣衫褴褛食不果腹", bio: "屡陷困顿饥寒之境", test: function (p) { return (p.starveDays || 0) >= 4 || ((p.starveDays || 0) > 0 && p.traits && p.traits.indexOf("饥寒交迫") !== -1); } },
      { id: "t_lecher", name: "采花淫贼", style: "色胆包天", rumor: "行径下作恶名远扬", bio: "强逼良善，遭江湖正道唾弃", test: function (p) { return (p.hidden && (p.hidden.lecherCount || 0) >= 1); } },
      { id: "t_tattooed", name: "黥面罪徒", style: "刺字蒙羞", rumor: "面上刺有官府黑印，正道官门皆避之", bio: "曾犯重案遭官府刺配黥面", test: function (p) { return Array.isArray(p.tattoos) && p.tattoos.indexOf("黥面罪徒") !== -1; } }
    ],

    getSkillName: function (skillId) {
      for (var i = 0; i < this.SKILL_GROUPS.length; i++) {
        var items = this.SKILL_GROUPS[i].items;
        for (var j = 0; j < items.length; j++) {
          if (items[j].id === skillId) return items[j].name;
        }
      }
      for (var k = 0; k < this.ATTRS.length; k++) {
        if (this.ATTRS[k].id === skillId) return this.ATTRS[k].name;
      }
      return skillId;
    },

    getGradeRule: function (grade) {
      var g = Math.max(1, Math.min(9, Number(grade) || 9));
      return this.GRADE_RULES[g] || this.GRADE_RULES[9];
    },

    getGearGradeNameByBonus: function (bonus, isArmor) {
      var b = Number(bonus) || 0;
      if (isArmor) {
        if (b >= 36) return "一品";
        if (b >= 30) return "二品";
        if (b >= 25) return "三品";
        if (b >= 20) return "四品";
        if (b >= 15) return "五品";
        if (b >= 11) return "六品";
        if (b >= 8) return "七品";
        if (b >= 5) return "八品";
        return "九品";
      }
      if (b >= 35) return "一品";
      if (b >= 29) return "二品";
      if (b >= 24) return "三品";
      if (b >= 20) return "四品";
      if (b >= 16) return "五品";
      if (b >= 14) return "六品";
      if (b >= 10) return "七品";
      if (b >= 7) return "八品";
      return "九品";
    },

    // v2.1.3 计算某兵刃配合指定外功招式时的实战有效锋芒系数（1.0 对口 / 0.40 近战跨系应急 / 0.0 空手或远程不对口）
    getWeaponSkillMatchRatio: function (wMeta, skillId) {
      if (!wMeta || !skillId) return 0;
      if (wMeta.skill === skillId) return 1.0;
      if (Array.isArray(wMeta.compatSkills) && wMeta.compatSkills.indexOf(skillId) !== -1) return 1.0;
      if (this.MELEE_BLADE_SKILLS.indexOf(wMeta.skill) !== -1 && this.MELEE_BLADE_SKILLS.indexOf(skillId) !== -1) {
        return 0.40;
      }
      return 0;
    },

    getManualMeta: function (manualIdOrName) {
      if (!manualIdOrName) return null;
      var clean = String(manualIdOrName).replace("·残篇", "");
      for (var i = 0; i < this.MANUALS.length; i++) {
        var m = this.MANUALS[i];
        if (m.id === clean || m.name === clean) {
          var rule = this.getGradeRule(m.grade);
          if (m.price === undefined) m.price = rule.price;
          if (m.tier === undefined) m.tier = m.grade <= 3 ? 3 : (m.grade <= 6 ? 2 : 1);
          return m;
        }
      }
      return null;
    },

    getManualsByFaction: function (factionId, maxGradeAllowed) {
      var minG = maxGradeAllowed || 1;
      var list = [];
      for (var i = 0; i < this.MANUALS.length; i++) {
        var m = this.MANUALS[i];
        if (m.factionId === factionId && m.grade >= minG) {
          this.getManualMeta(m.id);
          list.push(m);
        }
      }
      return list;
    },

    getWeaponMeta: function (id) {
      for (var i = 0; i < this.WEAPONS.length; i++) {
        if (this.WEAPONS[i].id === id) return this.WEAPONS[i];
      }
      return this.WEAPONS[0];
    },

    getArmorMeta: function (id) {
      for (var i = 0; i < this.ARMORS.length; i++) {
        if (this.ARMORS[i].id === id) return this.ARMORS[i];
      }
      return this.ARMORS[0];
    },

    // v2.1.5 按兵甲底胚 tier 严格限定炉火精锻上限（杜绝凡兵猎弓敲成 +37 神兵）
    getGearForgeMaxBonus: function (metaOrId, isArmor) {
      var meta = typeof metaOrId === "string"
        ? (isArmor ? this.getArmorMeta(metaOrId) : this.getWeaponMeta(metaOrId))
        : metaOrId;
      var tier = meta && meta.tier !== undefined ? meta.tier : 0;
      if (isArmor) {
        if (tier >= 3) return 36;
        if (tier === 2) return 23;
        if (tier === 1) return 15;
        return 6;
      }
      if (tier >= 3) return 36;
      if (tier === 2) return 23;
      if (tier === 1) return 20;
      return 10;
    }
  });

  // 预计算补齐所有九品秘籍的 price 与 tier，防止直接遍历 MANUALS 时字段缺失产生 NaN
  LS.Data.MANUALS.forEach(function (m) {
    var r = LS.Data.GRADE_RULES[m.grade] || LS.Data.GRADE_RULES[9];
    if (m.price === undefined) m.price = r.price;
    if (m.tier === undefined) m.tier = m.grade <= 3 ? 3 : (m.grade <= 6 ? 2 : 1);
  });
})(window.LS = window.LS || {});
