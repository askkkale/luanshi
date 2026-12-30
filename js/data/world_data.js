(function (LS) {
  "use strict";

  LS.extend = LS.extend || function (target, source) {
    if (!target || !source) return target;
    for (var k in source) {
      if (Object.prototype.hasOwnProperty.call(source, k)) {
        target[k] = source[k];
      }
    }
    return target;
  };

  LS.Data = LS.Data || {};

  LS.extend(LS.Data, {
    VERSION: "EA v2.2.1_2",
    SAVE_KEY: "luanshi_ea_v2_2_1_save",
    LEGACY_SAVE_KEYS: ["luanshi_ea_v2_2_0_save", "luanshi_ea_v2_1_6_save", "luanshi_ea_v2_1_5_save", "luanshi_ea_v2_1_4_save", "luanshi_ea_v2_1_3_save"],
    SEASONS: ["春", "夏", "秋", "冬"],
    STANCES: ["刚正", "仁厚", "中庸", "叛逆", "唯我"],

    // v2.1.6 半透明黑盒档位称号（风云榜严禁直接暴露 NPC 精确银票余额、精确战力与大五暗数）
    getBlackBoxWealthLabel: function (totalWen, estateCnt) {
      var w = Number(totalWen) || 0;
      var ec = Number(estateCnt) || 0;
      if (w >= 320000 || (ec >= 2 && w >= 180000)) return { label: "富甲河洛", cls: "gold", rank: 6 };
      if (w >= 140000 || (ec >= 2 && w >= 85000)) return { label: "豪商巨室", cls: "gold", rank: 5 };
      if (w >= 65000 || (ec >= 1 && w >= 35000)) return { label: "腰缠万贯", cls: "green", rank: 4 };
      if (w >= 26000 || ec >= 1) return { label: "殷实东家", cls: "green", rank: 3 };
      if (w >= 8000) return { label: "颇有余财", cls: "blue", rank: 2 };
      if (w >= 1200) return { label: "衣食自足", cls: "muted", rank: 1 };
      return { label: "囊中羞涩", cls: "muted", rank: 0 };
    },

    getBlackBoxProwessLabel: function (powerVal, bestTierIdx) {
      var p = Number(powerVal) || 0;
      var t = Number(bestTierIdx) || 0;
      if (p >= 430 || t >= 5) return { label: "化境绝顶", cls: "gold" };
      if (p >= 330 || t >= 4) return { label: "登峰宗师", cls: "gold" };
      if (p >= 235 || t >= 3) return { label: "一方名宿", cls: "green" };
      if (p >= 155 || t >= 2) return { label: "江湖好手", cls: "blue" };
      if (p >= 95 || t >= 1) return { label: "登堂武人", cls: "muted" };
      return { label: "初涉拳脚", cls: "muted" };
    },

    // v2.1.3 全州唯一真实拥有完整六货大宗商行、钱庄、铁铺开炉与定额铺面的五大商埠坐标
    MARKET_HUBS: ["0,0", "4,3", "3,-3", "-4,4", "2,0"],

    INTENTS: [
      { id: "martial", name: "练武", desc: "苦修武艺、寻人切磋或伺机偷师" },
      { id: "wealth", name: "敛财", desc: "采猎行商、勘测矿脉或劫掠摸金" },
      { id: "social", name: "交友", desc: "茶馆结交、拜师投靠、送礼或寻仇" },
      { id: "wander", name: "游历", desc: "四方漫游、探秘高空地底与前世遗冢" },
      { id: "power", name: "争权", desc: "攒势力功劳、朝堂买官弹劾或踢馆夺位" },
      { id: "survive", name: "苟活", desc: "低调休养、求医拔毒、避开战祸" }
    ],

    // 垂直剖面地貌（v2.1.3 普通官道/边塞收拢为极简驿站 hasPostStation，大宗坊市严格限五大商埠地标）
    TERRAINS: [
      {
        id: "town", name: "州城重镇", danger: 12, foodCost: 8, hasMarket: true, hasPostStation: false, zMin: 0, zMax: 0,
        zNames: { "-2": "前朝皇陵暗道", "-1": "城下黑市暗渠", "0": "州城街市茶馆", "1": "钟鼓飞檐高塔", "2": "镇城烽火绝顶" }
      },
      {
        id: "road", name: "驿路官道", danger: 20, foodCost: 6, hasMarket: false, hasPostStation: true, zMin: 0, zMax: 0,
        zNames: { "-2": "地下溶洞暗河", "-1": "废弃驿站地窖", "0": "官道驿站茶寮", "1": "峭壁栈道", "2": "鹰愁崖巅" }
      },
      {
        id: "wild", name: "荒原乱林", danger: 32, foodCost: 5, hasMarket: false, hasPostStation: false, zMin: 0, zMax: 0,
        zNames: { "-2": "幽深古墓地宫", "-1": "荒野蛇虫矿洞", "0": "荒草乱木林", "1": "古木悬崖洞", "2": "孤峰绝壁" }
      },
      {
        id: "mountain", name: "崇山峻岭", danger: 45, foodCost: 6, hasMarket: false, hasPostStation: false, zMin: 0, zMax: 2,
        zNames: { "-2": "地脉寒玉深窟", "-1": "深山采药废弃坑", "0": "苍莽山麓", "1": "云海绝壁栈", "2": "万仞雪山巅" }
      },
      {
        id: "water", name: "大泽江河", danger: 36, foodCost: 5, hasMarket: false, hasPostStation: false, zMin: -1, zMax: 0,
        zNames: { "-2": "江心水下沉船", "-1": "暗流漩涡水窟", "0": "江河渡口芦荡", "1": "跨江铁索悬桥", "2": "临江望江危崖" }
      },
      {
        id: "border", name: "边塞苦寒", danger: 48, foodCost: 8, hasMarket: false, hasPostStation: true, zMin: 0, zMax: 1,
        zNames: { "-2": "流沙掩埋古城", "-1": "边军藏兵地道", "0": "塞外军驿戍堡", "1": "塞外狼烟箭楼", "2": "黑风天险断崖" }
      }
    ],

    // 首张单图「洛州界」特殊聚落地标（isMarketHub=true 的五大商埠开启完整坊市）
    LANDMARKS: {
      "0,0": { name: "洛州孤城", terrainId: "town", isMarketHub: true, isMajorConsumer: true, baseHouseholds: 1000, desc: "河洛残州治所，洛州镇守府衙署所在，城下暗渠潜藏界青门分堂" },
      "1,2": { name: "嵩山古刹", terrainId: "mountain", isMarketHub: false, isMajorConsumer: false, baseHouseholds: 220, desc: "河洛腹地禅武圣地，少林派嵩山总坛所在，香火僧田绵延山麓" },
      "-4,4": { name: "朔风边集", terrainId: "border", isMarketHub: true, isMajorConsumer: false, baseHouseholds: 340, desc: "北境边贸与富铁矿镇，盛产皮毛生铁，铸剑山庄洛州剑炉设于此地" },
      "3,-3": { name: "南津盐渡", terrainId: "town", isMarketHub: true, isMajorConsumer: true, baseHouseholds: 480, desc: "水陆盐漕商埠，主产官盐百草，百花谷济世药庐设于渡口药谷" },
      "4,3": { name: "万金商镇", terrainId: "town", isMarketHub: true, isMajorConsumer: true, baseHouseholds: 520, desc: "河洛繁华自由商镇，佳酿茶酒云集，四方商行、钱庄雅拍昼夜不歇" },
      "2,0": { name: "赤砂漕渡", terrainId: "road", isMarketHub: true, isMajorConsumer: false, baseHouseholds: 260, desc: "东翼漕运粮仓渡口，河洛陈仓粮米集散之地" }
    },

    // 开局7大本土驻地：1 本地官府 + 1 本州唯一总坛(少林) + 5 外州驻洛分驻地(封顶Lv3分舵主)
    INITIAL_FACTIONS: [
      { id: "gov_luozhou", name: "洛州镇守府", line: "court", tag: "州郡官府", isHQ: true, maxRankLv: 5, maleOnly: false, righteous: true, coreSkills: ["changbing", "tongyu"], inspectMonth: 0, x: 0, y: 0, z: 0, wealth: 2800, treasuryWen: 500, power: 285, prestige: 240, basePop: 580, desc: "洛州地方军政衙门，截流商税与编户丁税发放官兵军饷，掌管海捕与赈灾粥棚" },
      { id: "sect_shaolin", name: "少林派·嵩山总坛", line: "jianghu", tag: "本州总坛·正道", isHQ: true, maxRankLv: 5, maleOnly: true, righteous: true, coreSkills: ["quanzhang", "changbing", "huti"], inspectMonth: 0, x: 1, y: 2, z: 0, wealth: 2600, treasuryWen: 500, power: 340, prestige: 380, basePop: 520, desc: "河洛唯一宗门总坛，仅收男弟子剃度；九品至一品佛门拳棍护体与内功全齐" },
      { id: "sect_wudang", name: "武当派·洛州行宫", line: "jianghu", tag: "外州分舵·正道", isHQ: false, maxRankLv: 3, maleOnly: false, righteous: true, coreSkills: ["jianfa", "quanzhang", "neigong"], inspectMonth: 3, x: -3, y: 1, z: 1, wealth: 1400, treasuryWen: 500, power: 230, prestige: 270, basePop: 220, desc: "道门名宗驻洛别院，常驻九至四品道家剑拳；每年三月总坛遣巡察长老下州半月" },
      { id: "sect_zhujian", name: "铸剑山庄·洛州剑炉", line: "jianghu", tag: "外州分舵·中立", isHQ: false, maxRankLv: 3, maleOnly: false, righteous: true, coreSkills: ["jianfa", "daofa", "duanzao"], inspectMonth: 5, x: -4, y: 4, z: 0, wealth: 1800, treasuryWen: 500, power: 220, prestige: 240, basePop: 240, desc: "设于北境铁矿旁的铸兵分炉，分润全州铁匠铺供货流水；每年五月总坛长老巡炉" },
      { id: "sect_baihua", name: "百花谷·济世药庐", line: "jianghu", tag: "外州分舵·正道", isHQ: false, maxRankLv: 3, maleOnly: false, righteous: true, coreSkills: ["yishu", "zhizhua", "anqi"], inspectMonth: 7, x: 3, y: -3, z: 0, wealth: 1650, treasuryWen: 500, power: 205, prestige: 265, basePop: 210, desc: "南津药谷中的医毒分驻地，分润全州医馆药材流水；每年七月总坛长老下州授业" },
      { id: "sect_jieqing", name: "界青门·暗渠分堂", line: "jianghu", tag: "外州分舵·诡道", isHQ: false, maxRankLv: 3, maleOnly: false, righteous: false, coreSkills: ["anqi", "jianfa", "qinggong"], inspectMonth: 9, x: 0, y: 0, z: -1, wealth: 1950, treasuryWen: 500, power: 240, prestige: 120, basePop: 190, desc: "潜伏洛州城下暗渠的刺客分堂，抽成鬼市暗拍与买凶暗杀；每年九月总坛长老巡察" },
      { id: "sect_xuehou", name: "血吼教·赤砂分坛", line: "jianghu", tag: "外州分舵·邪道", isHQ: false, maxRankLv: 3, maleOnly: false, righteous: false, coreSkills: ["daofa", "tuijiao", "quanzhang"], inspectMonth: 11, x: -5, y: -4, z: -1, wealth: 1600, treasuryWen: 500, power: 245, prestige: 95, basePop: 210, desc: "盘踞荒泽险地的凶悍邪派分坛，收取渡口黑道供奉；每年冬月总坛长老下州校武" }
    ],

    // 其余九派（在洛州不设驻地，以过境游侠/弃徒及流落秘籍形式现世）
    OUTSIDE_SECTS: [
      { id: "sect_emei", name: "峨眉派", femaleOnly: true, coreSkills: ["jianfa", "zhizhua", "huti"] },
      { id: "sect_shixiang", name: "狮相门", femaleOnly: false, coreSkills: ["daofa", "changbing", "zhongbing"] },
      { id: "sect_wuxian", name: "五仙教", femaleOnly: false, coreSkills: ["dushu", "zhizhua", "anqi"] },
      { id: "sect_xuannv", name: "璇女派", femaleOnly: true, coreSkills: ["qinggong", "zhizhua", "anqi"] },
      { id: "sect_ranshan", name: "然山派", femaleOnly: false, coreSkills: ["jianfa", "xuanshu", "neigong"] },
      { id: "sect_jingang", name: "金刚宗", femaleOnly: false, coreSkills: ["zhongbing", "quanzhang", "huti"] },
      { id: "sect_kongsang", name: "空桑派", femaleOnly: false, coreSkills: ["yishu", "dushu", "tuijiao"] },
      { id: "sect_fulong", name: "伏龙坛", femaleOnly: false, coreSkills: ["daofa", "quanzhang", "neigong"] },
      { id: "sect_yuanshan", name: "元山派", femaleOnly: false, coreSkills: ["daofa", "jianfa", "huti"] }
    ],

    // 金字塔定员编制上限表（v2.1.4_2 补齐 Lv0 在册具名外门/白役定员上限，根治单城 58 名官差无限膨胀扎堆）
    RANK_CAPS: {
      hq:     { 5: 1, 4: 3, 3: 6, 2: 10, 1: 14, 0: 16 },
      branch: { 5: 0, 4: 0, 3: 1, 2: 3,  1: 5,  0: 8 },
      court:  { 5: 1, 4: 2, 3: 3, 2: 4,  1: 10, 0: 16 }
    },

    // v2.1.4 公开通衢与山门常识路引（仅标坐标与原产低价特产，不透视异地实时库存倍率；暗渠与血吼地底据点初始隐藏）
    PUBLIC_WAYPOINTS: [
      { x: 0, y: 0, z: 0, isHub: true, name: "洛州孤城", spec: "原产香茶·烈酒 ｜ 州衙州狱" },
      { x: 2, y: 0, z: 0, isHub: true, name: "赤砂漕渡", spec: "原产粮米 ｜ 东翼漕仓" },
      { x: 3, y: -3, z: 0, isHub: true, name: "南津盐渡", spec: "原产粗盐·药材 ｜ 百花药庐" },
      { x: -4, y: 4, z: 0, isHub: true, name: "朔风边集", spec: "原产皮毛·生铁 ｜ 铸剑分炉" },
      { x: 4, y: 3, z: 0, isHub: true, name: "万金商镇", spec: "原产香茶·烈酒 ｜ 商行总号" },
      { x: 1, y: 2, z: 0, isHub: false, name: "嵩山古刹", spec: "少林派·嵩山总坛" },
      { x: -3, y: 1, z: 0, isHub: false, name: "武当山麓", spec: "攀Z+1抵武当洛州行宫" }
    ],

    // 江湖（停发银两月俸，内行贡献度）与州郡官府（截流收税发铜钱军饷）双轨职级阶梯（v2.1.4 高层免打卡、基层弹性考勤）
    RANKS: {
      jianghu: [
        { lv: 0, title: "外门弟子", needMerit: 0,   needPower: 0,   pay: 0, dutyQuota: 6 },
        { lv: 1, title: "入室弟子", needMerit: 120, needPower: 35,  pay: 0, dutyQuota: 4 },
        { lv: 2, title: "内堂执事", needMerit: 240, needPower: 68,  pay: 0, dutyQuota: 3 },
        { lv: 3, title: "护法堂主", needMerit: 400, needPower: 112, pay: 0, dutyQuota: 0 },
        { lv: 4, title: "传功长老", needMerit: 620, needPower: 165, pay: 0, dutyQuota: 0 },
        { lv: 5, title: "掌权宗主", needMerit: 900, needPower: 210, pay: 0, dutyQuota: 0 }
      ],
      court: [
        { lv: 0, title: "州衙白役",     needMerit: 0,   needPower: 0,   pay: 150,  dutyQuota: 6 },
        { lv: 1, title: "从八品队正",   needMerit: 120, needPower: 35,  pay: 350,  dutyQuota: 4 },
        { lv: 2, title: "正七品都尉",   needMerit: 240, needPower: 68,  pay: 700,  dutyQuota: 3 },
        { lv: 3, title: "兵马统制",     needMerit: 400, needPower: 112, pay: 1200, dutyQuota: 0 },
        { lv: 4, title: "洛州镇守副使", needMerit: 600, needPower: 160, pay: 1600, dutyQuota: 0 },
        { lv: 5, title: "洛州镇守使",   needMerit: 880, needPower: 200, pay: 2000, dutyQuota: 0 }
      ]
    },

    // 区域动态天灾与兵祸（拉高物价、险峻度与致病率）
    DISASTERS: [
      { id: "famine", name: "大饥荒", costMult: 2, dangerAdd: 12, desc: "赤地千里，粮价翻倍，饿殍遍野" },
      { id: "war", name: "兵祸过境", costMult: 2, dangerAdd: 22, desc: "溃兵流寇四起劫掠，百业萧条" },
      { id: "plague", name: "瘴疫流行", costMult: 1.5, dangerAdd: 16, desc: "疫气弥漫，易染血毒与蚀毒" },
      { id: "blizzard", name: "酷寒冰灾", costMult: 1.5, dangerAdd: 15, desc: "风雪封路，寒毒与旧伤极易崩发" }
    ],

    // 隐蔽深层资源类型（需勘测发现，具真实储量，挖空变性）
    RESOURCES: [
      { id: "iron_vein", name: "玄铁富矿脉", item: "ore", minZ: -2, maxZ: -1, skill: "kance", diff: 58 },
      { id: "herb_valley", name: "幽谷灵药圃", item: "herb", minZ: 1, maxZ: 2, skill: "cailie", diff: 54 },
      { id: "ancient_tomb", name: "前朝秘藏古墓", item: "manual_or_silver", minZ: -2, maxZ: -1, skill: "jiguan", diff: 68 }
    ],

    getRankTitle: function (fac, lv) {
      if (!fac) return "散人";
      var arr = this.RANKS[fac.line] || this.RANKS.jianghu;
      var idx = Math.max(0, Math.min(arr.length - 1, lv || 0));
      var base = arr[idx].title;
      if (fac.line === "jianghu" && !fac.isHQ && idx === 3) return "洛州分舵主";
      if (fac.id === "sect_shaolin") {
        var sTitles = ["沙弥", "武僧", "执事僧", "罗汉堂首座", "达摩院长老", "少林方丈"];
        return sTitles[idx] || base;
      }
      return base;
    }
  });
})(window.LS = window.LS || {});
