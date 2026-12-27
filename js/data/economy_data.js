(function (LS) {
  "use strict";

  LS.Data = LS.Data || {};

  LS.extend(LS.Data, {
    // 耗材、药材、酒水、便携工具物价表（price 按“文”计价）
    ITEMS: [
      { id: "torch", name: "火折子", type: "explore", price: 45, desc: "深入 Z<0 幽暗古墓矿洞必备照明" },
      { id: "primer", name: "蒙学字卷", type: "book", price: 85, desc: "随身携带启蒙字卷，无私塾处亦可自修识字至35%" },
      { id: "wine", name: "烧刀子酒", type: "social", price: 85, desc: "烈酒一囊，茶肆酒馆请客结交与求教佳品" },
      { id: "shovel", name: "摸金铁锹", type: "explore", price: 180, desc: "下潜 Z=-1 古墓小副本破土掘道必备工具" },
      { id: "hook", name: "飞爪绳索", type: "explore", price: 260, desc: "攀登 Z>0 绝壁山巅时抵消轻功不足" },
      { id: "salve", name: "金疮药", type: "med", price: 280, desc: "自行敷治各部位外伤" },
      { id: "antipill", name: "避毒丹", type: "explore", price: 360, desc: "深入 Z<0 古墓瘴气毒窟或水下防毒侵袭" },
      { id: "anvil_kit", name: "行军风箱铁砧", type: "tool", price: 680, desc: "便携小风箱与铁砧，荒野亦可修补兵甲耐久或自打九～八品凡铁粗器（≤+10）" },
      { id: "herb", name: "野山灵药", type: "mat", price: 850, desc: "荒山采猎所得名贵药材，可高价售卖或寄拍" },
      { id: "calm", name: "清心安神丹", type: "med", price: 1200, desc: "平复幻毒与躁郁，压低走火入魔风险" },
      { id: "ore", name: "玄铁矿石", type: "mat", price: 1600, desc: "深窟采掘珍稀矿材，高品百炼与重铸三～一品神兵必备引材" },
      { id: "neidan", name: "九转护脉丹", type: "med", price: 1800, desc: "调理各部位沉重内伤" },
      { id: "detox", name: "五灵拔毒散", type: "med", price: 2000, desc: "拔除体内五类奇毒" },
      { id: "venom", name: "奇毒散包", type: "poison", price: 2200, desc: "黑市违禁毒物，可用于暗算或兵刃血槽喂毒" }
    ],

    // v2.1.6 五大商埠医馆武道进补消金池（玩家与富裕 NPC 同权消费）
    CLINIC_TONICS: [
      { id: "peiyuan", name: "培元固本汤", price: 3600, days: 15, expMult: 1.25, desc: "名医配伍老山参茸温养气海，15日内武学演武与内功修习经验 ×1.25" },
      { id: "poxuan", name: "通玄破障散", price: 8800, cdDays: 15, accumRatio: 0.35, desc: "奇药引动周天冲刷玄关，对一项满槽待破阶技艺直接注入 35% 破境积淀（同项15日药力冷却）" }
    ],

    // 每日食宿档位（「固定宿费 roomWen + 浮动口粮费 foodBaseWen × 当地粮价倍率 M_grain」）
    LODGINGS: [
      { id: "camp", name: "破庙糙食", roomWen: 0, foodBaseWen: 16, stamAdd: 12, starveRecover: 2, desc: "宿0文 + 口粮16文×粮价；自然回体+12，严冬酷暑易染寒暑毒、易招扒手" },
      { id: "inn", name: "大车店通铺", roomWen: 14, foodBaseWen: 16, stamAdd: 25, starveRecover: 4, desc: "宿14文 + 口粮16文×粮价；商埠与官道驿站皆有，遮风挡雨回体+25" },
      { id: "deluxe", name: "客栈上房", roomWen: 63, foodBaseWen: 32, stamAdd: 40, starveRecover: 7, desc: "宿63文 + 口粮32文×粮价；仅五大商埠设有，回体+40且微调轻伤" }
    ],

    // 门派公厨参数（门人在本派驻地免个人餐费，实扣公库 12文 × M_grain）
    MESS_HALL: {
      treasuryFoodBaseWen: 12,
      stamAdd: 25,
      starveRecover: 4
    },

    // 行商车马运力阶梯（决定大宗货殖负重上限与每日草料脚夫开销）
    CARTS: [
      { id: "cart_none", name: "肩挑背扛", cap: 5, price: 0, upkeepWen: 0, desc: "仅凭双肩挑担，最多背负 5~7 担零散山货" },
      { id: "cart_barrow", name: "独轮木推车", cap: 16, price: 1500, upkeepWen: 8, desc: "小贩走街推车，运力 16 担，日耗车油杂费 8 文" },
      { id: "cart_mule", name: "健骡大货车", cap: 36, price: 6500, upkeepWen: 28, desc: "行商主力骡车，运力 36 担，日耗草料脚夫 28 文" },
      { id: "cart_caravan", name: "四轮镖局重车", cap: 75, price: 18000, upkeepWen: 75, desc: "跨州大商队重车，运力 75 担，日耗草料车夫 75 文" }
    ],

    // v2.1.3 五大商埠明确特产分工的 6 类大宗实物货殖（物理库存挂钩城池民户与四季供需）
    GOODS: [
      { id: "g_grain", name: "陈仓粮米", baseWen: 120, originCoords: ["2,0"], spikeDis: ["famine", "war"], desc: "民以食为天，决定日常口粮开销；赤砂漕渡主产、秋收丰沛，遇大饥荒产出归零且消耗翻倍" },
      { id: "g_salt", name: "官引粗盐", baseWen: 250, originCoords: ["3,-3"], spikeDis: ["blizzard"], desc: "南津盐渡原产，内陆州城与北境边集常年刚需消耗" },
      { id: "g_fur", name: "麻布皮毛", baseWen: 220, originCoords: ["-4,4"], spikeDis: ["blizzard"], desc: "朔风边集与山野猎户盛产，寒冬与繁华州城消费量大" },
      { id: "g_herb", name: "百草药材", baseWen: 320, originCoords: ["3,-3"], spikeDis: ["plague", "war"], desc: "南津药谷原产，春夏疫气及兵祸伤兵满营时消耗激增" },
      { id: "g_iron", name: "生铁矿炭", baseWen: 380, originCoords: ["-4,4"], spikeDis: ["war"], desc: "朔风边集北境铁矿冶炼，可供百炼深锻兵甲，兵祸时军械消耗翻倍" },
      { id: "g_liquor", name: "香茶烈酒", baseWen: 460, originCoords: ["0,0", "4,3"], spikeDis: ["blizzard"], desc: "洛州孤城与万金商镇酒坊精酿，苦寒边集与漕运码头消耗颇巨" }
    ],

    // 贴合地貌、Z轴、灾情与「日常零工 ≈ 个人温饱支出（平年30文）」手停口停账本的日常营生表
    JOBS: [
      { id: "auto", name: "随遇而安（自动寻活）", mode: "auto", payStr: "依地界手艺择优", skill: "", minStam: 0, desc: "游历四方时自动挑选当地最稳妥或最对口的行当谋生" },
      { id: "merchant_run", name: "行商贩货（自动跑商）", mode: "trade", payStr: "赚取异地供需差价", skill: "shangjia", minStam: 10, desc: "在五大商埠间核算滑点、路费与商税后自动低买高卖；无利可图时转做本地活计" },
      { id: "street_odd", name: "市井帮闲·茶寮讨食", mode: "market", payStr: "14~22文/日", skill: "", minLv: 0, minStam: 0, allowWanted: true, loseFaceRank: 2, desc: "零体力门槛兜底活计，跑腿拾荒混口残羹，平年仅够破庙啃饼吊命，荒年必饿" },
      { id: "dock_labor", name: "码头脚行扛大包", mode: "market", payStr: "22~36文/日", skill: "str", minLv: 0, minStam: 12, allowWanted: false, loseFaceRank: 3, desc: "无门槛卖力气（均值29文，与平年30文通铺精准抵平，手停口停；唯有住破庙方能抠出余钱）" },
      { id: "tavern_waiter", name: "酒肆茶寮跑堂", mode: "market", payStr: "22~36文/日", skill: "koucai", minLv: 0, minStam: 10, allowWanted: false, closeOnDis: ["famine", "war"], desc: "无门槛端茶伺候酒客，手停口停，灾荒兵祸时关张" },
      { id: "herb_clerk", name: "药铺切药抓方", mode: "market", payStr: "45~82文/日", skill: "yishu", minLv: 15, minStam: 10, allowWanted: false, desc: "初级医道手艺活，摆脱手停口停，干一日可支撑脱产练武一两日" },
      { id: "smithy_hand", name: "铁匠铺司炉打铁", mode: "market", payStr: "45~82文/日", skill: "duanzao", minLv: 14, minStam: 14, allowWanted: false, desc: "初级锻造手艺活，挥锤司炉赚取稳当工钱并精进锻造" },
      { id: "scribe_teller", name: "书摊代笔·茶馆说书", mode: "market", payStr: "45~78文/日", skill: "zaxue", minLv: 15, minStam: 8, allowWanted: false, closeOnDis: ["famine", "war"], desc: "初级文墨口才手艺，替百姓代写家书或茶楼说书，兵荒马乱时歇业" },
      { id: "mansion_guard", name: "大户短期护院·押车", mode: "market", payStr: "50~85文/日", skill: "combat", minPower: 38, minStam: 14, allowWanted: false, desc: "涉险武行短工，拒收官府通缉犯；偶遇宵小劫匪需拔刀护主" },
      { id: "master_doctor", name: "名医悬壶坐馆", mode: "market", payStr: "115~215文/日", skill: "yishu", minLv: 55, minStam: 10, allowWanted: false, desc: "高阶名家坐馆，诊金丰厚，足可常住客栈上房酒肉滋补" },
      { id: "master_smith", name: "名匠开炉精锻", mode: "market", payStr: "110~210文/日", skill: "duanzao", minLv: 55, minStam: 15, allowWanted: false, desc: "高阶名家坐馆，替豪客军镇锻打百炼兵刃，日入过百文" },
      { id: "disaster_corpse", name: "义庄敛尸掩埋", mode: "disaster", payStr: "110~190文/日", skill: "con", minLv: 0, minStam: 14, allowWanted: true, desc: "仅在灾荒/兵祸/瘴疫之地急招，凶险补贴丰厚但极易染上血毒与蚀毒" },
      { id: "disaster_porridge", name: "官粥棚护粮弹压", mode: "disaster", payStr: "55~85文+管饭", skill: "combat", minPower: 38, minStam: 13, allowWanted: false, desc: "灾年看守赈灾粥棚，免当日口粮费，需弹压哄抢溃兵流民" },
      { id: "black_bouncer", name: "暗渠鬼市看场销赃", mode: "underworld", payStr: "110~185文/日", skill: "qiaogong", minLv: 0, minStam: 12, allowWanted: true, desc: "城下暗渠黑活，不问通缉案底，来钱快但损心性添恶名" },
      { id: "black_pit", name: "地下血笼生死黑拳", mode: "underworld", payStr: "胜场 125~220文", skill: "combat", minPower: 35, minStam: 20, allowWanted: true, desc: "暗渠黑市赌命血战，赢则获厚赏，败则分文无收且受重创" },
      { id: "water_ferry", name: "江河渡口撑船打鱼", mode: "water_top", payStr: "24~42文/日", skill: "cailie", minLv: 0, minStam: 12, allowWanted: true, desc: "靠水吃水，摇橹渡客兼撒网捕鱼换取零散铜钱" },
      { id: "water_diver", name: "水鬼潜渊摸沉船", mode: "water_deep", payStr: "出货折 115~220文", skill: "con", minLv: 0, minStam: 18, allowWanted: true, desc: "水底无人发日薪，全凭闭气摸沉船旧钱河珠，不出货则空手染寒" },
      { id: "wild_hunt", name: "山野设套猎兽采药", mode: "wild", payStr: "果腹+皮毛/药材", skill: "cailie", minLv: 0, minStam: 12, allowWanted: true, desc: "荒山无人发铜钱，猎得野味可填饱当日肚子，余获【皮毛/药材】入货担回城变现" },
      { id: "wild_mine", name: "荒岭刨矿伐薪", mode: "wild", payStr: "收获实物生铁矿炭", skill: "kance", minLv: 0, minStam: 15, allowWanted: true, desc: "刨掘露天矿砂烧炭，所得【生铁矿炭】装入货担回城售卖或开炉精锻，偶得玄铁" }
    ],

    // 后台众生「九品社会身份 → 统一常业收支基准表」
    NPC_OCCUPATIONS: [
      { id: "child",            grade: 9, name: "未冠少年", baseWen: 0,   industryKind: "none",  targetLodging: "inn",    desc: "年未及冠，随长辈或山门抚养" },
      { id: "vagabond",         grade: 9, name: "无业流民", baseWen: 0,   industryKind: "none",  targetLodging: "camp",   desc: "流民、被逐弃徒或亡命散人，无恒产托底，手停口停" },
      { id: "laborer",          grade: 8, name: "市井苦力", baseWen: 34,  industryKind: "civic", targetLodging: "inn",    desc: "码头长工、茶寮伙计，太平年月勉强糊口稳住通铺" },
      { id: "sect_outer",       grade: 8, name: "外门行伍", baseWen: 32,  industryKind: "sect",  targetLodging: "inn",    desc: "宗门外门杂役或州衙白役，驻地享公厨，在外领微薄杂例" },
      { id: "artisan",          grade: 7, name: "匠师良医", baseWen: 68,  industryKind: "craft", targetLodging: "inn",    desc: "药铺良医、铁匠匠师、账房镖师，稳住通铺且有余钱置装" },
      { id: "deacon",           grade: 6, name: "执事游侠", baseWen: 68,  industryKind: "sect",  targetLodging: "inn",    desc: "内门执事、捕头队正及名门过境游侠，生计宽裕" },
      { id: "caravan_merchant", grade: 5, name: "四方行商", baseWen: 62,  industryKind: "trade", targetLodging: "inn",    desc: "沿途捎带书信零货保底脚力钱抵平骡车食宿，跨城贩货赚取超额纯利" },
      { id: "master_artisan",   grade: 5, name: "坐堂名家", baseWen: 115, industryKind: "craft", targetLodging: "deluxe", desc: "坐堂名医、铸兵名匠、隐世术士，字号分红丰厚" },
      { id: "hall_chief",       grade: 4, name: "堂主都尉", baseWen: 120, industryKind: "sect",  targetLodging: "deluxe", desc: "护法堂主、一方分舵主、都尉统制，享高阶俸例" },
      { id: "grandmaster",      grade: 2, name: "宗师权贵", baseWen: 172, industryKind: "sect",  targetLodging: "deluxe", desc: "首座长老、方丈掌门、洛州镇守使，公库供养家资雄厚" }
    ],

    // 城镇定额实体产业类型与各城固定槽位配置表（v2.1.4_2 增设零门槛「小工/学徒 → 正式把式/护院」双层雇佣阶梯）
    INDUSTRY_TYPES: [
      {
        id: "farm", name: "城郊良田", deedPriceTaels: 28, baseDailyWen: 115, maxStaff: 2, maxApprentices: 3,
        staffRole: "田庄护院", staffSkill: "combat", staffMinLv: 0, staffMinPower: 42, staffWageWen: 56,
        apprenticeRole: "田庄短工", apprenticeSkill: "cailie", apprenticeWageWen: 33,
        ownerRoles: ["merchant", null], boomDis: ["famine"], slumpDis: ["blizzard"],
        desc: "雇佃耕作旱涝有收；短工零门槛糊口兼练采猎，战力达标可转正护院；逢【大饥荒】田租翻倍"
      },
      {
        id: "clinic", name: "济世药庐", deedPriceTaels: 42, baseDailyWen: 165, maxStaff: 2, maxApprentices: 3,
        staffRole: "坐堂郎中", staffSkill: "yishu", staffMinLv: 22, staffMinPower: 0, staffWageWen: 72,
        apprenticeRole: "捣药学徒", apprenticeSkill: "yishu", apprenticeWageWen: 35,
        ownerRoles: ["doctor"], boomDis: ["plague"], slumpDis: [],
        desc: "捣药学徒零门槛稳领日例并日夜耳濡目染习练医术，医术≥22可转正坐堂郎中；逢【瘴疫】流水翻倍"
      },
      {
        id: "smithy", name: "百炼铁坊", deedPriceTaels: 40, baseDailyWen: 158, maxStaff: 2, maxApprentices: 3,
        staffRole: "掌炉匠师", staffSkill: "duanzao", staffMinLv: 20, staffMinPower: 0, staffWageWen: 70,
        apprenticeRole: "司炉小工", apprenticeSkill: "duanzao", apprenticeWageWen: 35,
        ownerRoles: ["smith"], boomDis: ["war"], slumpDis: ["famine"],
        desc: "司炉小工零门槛拉风箱糊口并日增锻造熟练，锻造≥20可转正掌炉（东家与正式掌炉享免租大炉）"
      },
      {
        id: "tavern", name: "客栈酒肆", deedPriceTaels: 35, baseDailyWen: 140, maxStaff: 2, maxApprentices: 3,
        staffRole: "酒楼护院", staffSkill: "combat", staffMinLv: 0, staffMinPower: 42, staffWageWen: 58,
        apprenticeRole: "跑堂伙计", apprenticeSkill: "koucai", apprenticeWageWen: 34,
        ownerRoles: ["seer", "charlatan", null], boomDis: [], slumpDis: ["famine", "war"],
        desc: "跑堂伙计零门槛迎客糊口兼练口才，战力达标可转正护院；兼通坊间茶肆耳目风声"
      },
      {
        id: "trade_depot", name: "货栈盐庄", deedPriceTaels: 32, baseDailyWen: 132, maxStaff: 2, maxApprentices: 3,
        staffRole: "货栈护院", staffSkill: "combat", staffMinLv: 0, staffMinPower: 42, staffWageWen: 58,
        apprenticeRole: "栈房小工", apprenticeSkill: "shangjia", apprenticeWageWen: 34,
        ownerRoles: ["merchant", null], boomDis: ["blizzard"], slumpDis: ["war"],
        desc: "栈房小工零门槛理货记账兼练商贾，战力达标可转正护院；商旅往来抽成不断"
      }
    ],

    // 五大商埠 23 处定额实体铺面槽位
    CITY_INDUSTRY_SLOTS: [
      { id: "ind_lz_clinic1", cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "clinic",      name: "回春堂大药庐", deedPriceTaels: 45, baseDailyWen: 175, initNpcOwned: true },
      { id: "ind_lz_smithy1", cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "smithy",      name: "洛阳百炼兵坊", deedPriceTaels: 44, baseDailyWen: 170, initNpcOwned: true },
      { id: "ind_lz_tavern1", cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "tavern",      name: "醉仙望洛酒楼", deedPriceTaels: 38, baseDailyWen: 152, initNpcOwned: true },
      { id: "ind_lz_farm1",   cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "farm",        name: "洛水南岸良庄", deedPriceTaels: 28, baseDailyWen: 118, initNpcOwned: true },
      { id: "ind_lz_clinic2", cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "clinic",      name: "保和济世药铺", deedPriceTaels: 42, baseDailyWen: 162, initNpcOwned: true },
      { id: "ind_lz_farm2",   cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "farm",        name: "洛郊东廓官庄", deedPriceTaels: 28, baseDailyWen: 115, initNpcOwned: false },
      { id: "ind_lz_smithy2", cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "smithy",      name: "城西老铁匠铺", deedPriceTaels: 40, baseDailyWen: 156, initNpcOwned: false },
      { id: "ind_lz_tavern2", cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "tavern",      name: "迎风悦来客栈", deedPriceTaels: 35, baseDailyWen: 140, initNpcOwned: false },

      { id: "ind_bj_smithy1", cityKey: "-4,4", cityName: "朔风边集", x: -4, y: 4,  type: "smithy",      name: "朔风军械铁坊", deedPriceTaels: 38, baseDailyWen: 150, initNpcOwned: true },
      { id: "ind_bj_depot1",  cityKey: "-4,4", cityName: "朔风边集", x: -4, y: 4,  type: "trade_depot", name: "塞北皮毛货栈", deedPriceTaels: 32, baseDailyWen: 132, initNpcOwned: true },
      { id: "ind_bj_farm1",   cityKey: "-4,4", cityName: "朔风边集", x: -4, y: 4,  type: "farm",        name: "关外屯垦牧庄", deedPriceTaels: 25, baseDailyWen: 106, initNpcOwned: false },
      { id: "ind_bj_tavern1", cityKey: "-4,4", cityName: "朔风边集", x: -4, y: 4,  type: "tavern",      name: "饮马边风酒肆", deedPriceTaels: 30, baseDailyWen: 122, initNpcOwned: false },

      { id: "ind_yd_clinic1", cityKey: "3,-3", cityName: "南津盐渡", x: 3,  y: -3, type: "clinic",      name: "药谷悬壶药庐", deedPriceTaels: 40, baseDailyWen: 156, initNpcOwned: true },
      { id: "ind_yd_depot1",  cityKey: "3,-3", cityName: "南津盐渡", x: 3,  y: -3, type: "trade_depot", name: "南津官引盐栈", deedPriceTaels: 35, baseDailyWen: 142, initNpcOwned: true },
      { id: "ind_yd_tavern1", cityKey: "3,-3", cityName: "南津盐渡", x: 3,  y: -3, type: "tavern",      name: "临江听涛酒楼", deedPriceTaels: 32, baseDailyWen: 130, initNpcOwned: true },
      { id: "ind_yd_farm1",   cityKey: "3,-3", cityName: "南津盐渡", x: 3,  y: -3, type: "farm",        name: "南津圩田鱼庄", deedPriceTaels: 26, baseDailyWen: 110, initNpcOwned: false },

      { id: "ind_wj_tavern1", cityKey: "4,3",  cityName: "万金商镇", x: 4,  y: 3,  type: "tavern",      name: "万金销金大楼", deedPriceTaels: 42, baseDailyWen: 168, initNpcOwned: true },
      { id: "ind_wj_clinic1", cityKey: "4,3",  cityName: "万金商镇", x: 4,  y: 3,  type: "clinic",      name: "千金养生药堂", deedPriceTaels: 40, baseDailyWen: 158, initNpcOwned: true },
      { id: "ind_wj_depot1",  cityKey: "4,3",  cityName: "万金商镇", x: 4,  y: 3,  type: "trade_depot", name: "四海通汇商栈", deedPriceTaels: 36, baseDailyWen: 146, initNpcOwned: false },
      { id: "ind_wj_smithy1", cityKey: "4,3",  cityName: "万金商镇", x: 4,  y: 3,  type: "smithy",      name: "精金百器铁坊", deedPriceTaels: 38, baseDailyWen: 150, initNpcOwned: false },

      { id: "ind_cs_depot1",  cityKey: "2,0",  cityName: "赤砂漕渡", x: 2,  y: 0,  type: "trade_depot", name: "赤砂漕运货栈", deedPriceTaels: 30, baseDailyWen: 122, initNpcOwned: true },
      { id: "ind_cs_tavern1", cityKey: "2,0",  cityName: "赤砂漕渡", x: 2,  y: 0,  type: "tavern",      name: "顺风帆影茶肆", deedPriceTaels: 28, baseDailyWen: 115, initNpcOwned: true },
      { id: "ind_cs_farm1",   cityKey: "2,0",  cityName: "赤砂漕渡", x: 2,  y: 0,  type: "farm",        name: "漕河滩涂良庄", deedPriceTaels: 25, baseDailyWen: 105, initNpcOwned: false }
    ],

    getItemMeta: function (itemId) {
      for (var i = 0; i < this.ITEMS.length; i++) {
        if (this.ITEMS[i].id === itemId) return this.ITEMS[i];
      }
      return { id: itemId, name: itemId, price: 10, desc: "" };
    },

    getLodgingMeta: function (id) {
      for (var i = 0; i < this.LODGINGS.length; i++) {
        if (this.LODGINGS[i].id === id) return this.LODGINGS[i];
      }
      return this.LODGINGS[1];
    },

    getCartMeta: function (id) {
      for (var i = 0; i < this.CARTS.length; i++) {
        if (this.CARTS[i].id === id) return this.CARTS[i];
      }
      return this.CARTS[0];
    },

    getGoodMeta: function (id) {
      for (var i = 0; i < this.GOODS.length; i++) {
        if (this.GOODS[i].id === id) return this.GOODS[i];
      }
      return null;
    },

    getJobMeta: function (id) {
      for (var i = 0; i < this.JOBS.length; i++) {
        if (this.JOBS[i].id === id) return this.JOBS[i];
      }
      return this.JOBS[0];
    },

    getOccupationMeta: function (id) {
      for (var i = 0; i < this.NPC_OCCUPATIONS.length; i++) {
        if (this.NPC_OCCUPATIONS[i].id === id) return this.NPC_OCCUPATIONS[i];
      }
      return this.NPC_OCCUPATIONS[1];
    },

    getIndustryTypeMeta: function (id) {
      for (var i = 0; i < this.INDUSTRY_TYPES.length; i++) {
        if (this.INDUSTRY_TYPES[i].id === id) return this.INDUSTRY_TYPES[i];
      }
      return this.INDUSTRY_TYPES[0];
    }
  });
})(window.LS = window.LS || {});
