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

    // v2.2.0 四级阶梯街头与山野招工榜（零门槛苦力兜底 → 初阶手艺 → 中阶走镖 → 三阶名家坐馆，全面覆盖30项技艺与官道驿站）
    JOBS: [
      { id: "auto", name: "随遇而安（自动寻活）", mode: "auto", payStr: "依地界手艺择优", skill: "", minStam: 0, desc: "游历四方时自动挑选当地最稳妥或最对口的行当谋生" },
      { id: "merchant_run", name: "行商贩货（自动跑商）", mode: "trade", payStr: "赚取异地供需差价", skill: "shangjia", minStam: 10, desc: "在五大商埠间核算滑点、路费与商税后自动低买高卖；无利可图时转做本地活计" },

      // --- 第一档：零门槛体力苦力层（保底层流民不断粮，手停口停） ---
      { id: "street_odd", name: "市井帮闲·茶寮讨食", mode: "market", payStr: "14~22文/日", skill: "", minLv: 0, minStam: 0, allowWanted: true, loseFaceRank: 2, desc: "零体力门槛兜底活计，跑腿拾荒混口残羹，平年仅够破庙啃饼吊命，荒年必饿" },
      { id: "dock_labor", name: "码头脚行扛大包", mode: "market", payStr: "22~36文/日", skill: "str", minLv: 0, minStam: 12, allowWanted: false, loseFaceRank: 3, desc: "无门槛卖力气（均值29文，与平年30文通铺精准抵平，手停口停；唯有住破庙方能抠出余钱）" },
      { id: "tavern_waiter", name: "酒肆茶寮跑堂", mode: "market", payStr: "22~36文/日", skill: "koucai", minLv: 0, minStam: 10, allowWanted: false, closeOnDis: ["famine", "war"], desc: "无门槛端茶伺候酒客兼磨口才，手停口停，灾荒兵祸时关张" },
      { id: "post_groom", name: "急递铺喂马杂当", mode: "post", payStr: "20~34文/日", skill: "cailie", minLv: 0, minStam: 10, allowWanted: false, desc: "官道与边塞驿站零门槛杂活，铡草刷马跑腿糊口，略练采猎脚力" },

      // --- 第二档：初阶百工手艺层（需20~26级专长及对应文理/体魄，摆脱手停口停） ---
      { id: "farm_hand", name: "郊庄雇工·春耕秋收", mode: "market", payStr: "44~76文/日", skill: "nongshi", minLv: 20, minStam: 12, allowWanted: false, desc: "受雇城郊田庄耕种灌溉、打理桑麻，稳赚工钱并精进农桑" },
      { id: "kitchen_cook", name: "酒楼灶台·帮厨掌勺", mode: "market", payStr: "46~80文/日", skill: "paochu", minLv: 22, minStam: 11, allowWanted: false, closeOnDis: ["famine"], desc: "替酒楼客栈颠勺烹菜、看顾火候，精进庖厨手艺" },
      { id: "build_mason", name: "瓦木匠作·修缮屋宇", mode: "market", payStr: "46~78文/日", skill: "yingzao", minLv: 22, minStam: 13, allowWanted: false, desc: "替坊市商宅修墙架梁，逢兵祸冰灾抢修时工钱上浮" },
      { id: "herb_clerk", name: "药铺切药抓方", mode: "market", payStr: "48~84文/日", skill: "yishu", minLv: 24, minLit: 10, minStam: 10, allowWanted: false, desc: "需医术≥24且识字≥10%认得药名方帖，干一日可支撑脱产练武一两日" },
      { id: "smithy_hand", name: "铁匠铺司炉打铁", mode: "market", payStr: "48~84文/日", skill: "duanzao", minLv: 24, minAttr: { id: "str", val: 32 }, minStam: 14, allowWanted: false, desc: "需锻造≥24且气力≥32，挥锤司炉赚取稳当工钱并精进锻造" },
      { id: "wheelwright", name: "车马行·机巧修造", mode: "market", payStr: "48~84文/日", skill: "qiaogong", altSkills: ["qiaogong", "jiguan"], minLv: 24, minStam: 12, allowWanted: false, desc: "需巧工或机关≥24，替行商大车修轴卯榫、打造机括器具" },
      { id: "scribe_teller", name: "书摊代笔·茶馆说书", mode: "market", payStr: "48~82文/日", skill: "zaxue", minLv: 24, minLit: 22, minStam: 8, allowWanted: false, closeOnDis: ["famine", "war"], desc: "需杂学≥24且识字≥22%，替百姓代写书契或茶楼说书，兵荒马乱时歇业" },
      { id: "pawn_appraiser", name: "当铺外柜·估衣验货", mode: "market", payStr: "50~86文/日", skill: "jianshang", minLv: 24, minLit: 18, minStam: 9, allowWanted: false, desc: "需鉴宝≥24且识字≥18%，替典当行辨验旧兵玉器成色" },
      { id: "shop_bookkeeper", name: "商号替班·珠算清账", mode: "market", payStr: "52~88文/日", skill: "suanchou", minLv: 24, minLit: 22, minStam: 9, allowWanted: false, desc: "需算筹≥24且识字≥22%，替各字号打打算盘核对流水日清月结" },
      { id: "poison_refiner", name: "药行辨毒·炙炼猛药", mode: "market", payStr: "55~92文/日", skill: "dushu", minLv: 26, minStam: 11, allowWanted: false, desc: "需毒术≥26，炮制乌头砒霜等以毒攻毒药引，酬劳优厚但失手微染轻毒" },
      { id: "street_diviner", name: "街口支摊·测字卜卦", mode: "market", payStr: "52~90文/日", skill: "xuanshu", minLv: 26, minLit: 20, minStam: 9, allowWanted: false, desc: "需玄术≥26且识字≥20%，为人批命卜问吉凶，偶获豪客厚赏卦金" },
      { id: "post_scout", name: "边驿斥候·巡路护道", mode: "post", payStr: "52~88文/日", skill: "kance", minLv: 18, minPower: 60, minStam: 14, allowWanted: false, desc: "官道与塞外军驿进阶武差（需勘测≥18且战力≥60），探查匪踪护送公文" },
      { id: "mansion_guard", name: "大户短期护院·看家", mode: "market", payStr: "54~90文/日", skill: "combat", minPower: 68, minStam: 14, allowWanted: false, desc: "涉险武行短工（需战力≥68），拒收通缉犯；偶遇宵小劫匪需拔刀护主" },

      // --- 第三档：破一阶干将层（跨30级玄关或百战好手） ---
      { id: "caravan_escort", name: "镖局挂单·随车走镖", mode: "market", payStr: "85~138文/日", skill: "tongyu", minLv: 18, minPower: 98, minStam: 16, allowWanted: false, desc: "需战力≥98且统御≥18，随商队武装押护红货重车，酬金丰厚但常遇悍匪劫镖" },

      // --- 第四档：三阶名家坐馆层（须破60级二阶玄关达三阶良师≥65级） ---
      { id: "master_doctor", name: "名医悬壶坐馆", mode: "market", payStr: "120~220文/日", skill: "yishu", minLv: 65, minLit: 30, minStam: 10, allowWanted: false, desc: "需医术≥65(三阶良师)且识字≥30%，诊金丰厚，足可常住客栈上房酒肉滋补" },
      { id: "master_smith", name: "名匠开炉精锻", mode: "market", payStr: "118~215文/日", skill: "duanzao", minLv: 65, minLit: 24, minStam: 15, allowWanted: false, desc: "需锻造≥65(三阶良师)且识字≥24%，替豪客军镇锻打百炼兵刃，日入过百文" },
      { id: "master_chef", name: "名厨包办华筵", mode: "market", payStr: "116~208文/日", skill: "paochu", minLv: 65, minLit: 20, minStam: 12, allowWanted: false, closeOnDis: ["famine"], desc: "需庖厨≥65(三阶良师)且识字≥20%，执掌官绅富商大宴席面，赏银丰厚" },
      { id: "master_architect", name: "巧圣豪宅布机", mode: "market", payStr: "118~212文/日", skill: "jiguan", altSkills: ["jiguan", "yingzao"], minLv: 65, minLit: 28, minStam: 13, allowWanted: false, desc: "需机关或营造≥65(三阶良师)且识字≥28%，替豪门巨室修筑藏宝暗室与护院机括" },

      // --- 特殊凶险/黑市/山野行当 ---
      { id: "disaster_corpse", name: "义庄敛尸掩埋", mode: "disaster", payStr: "110~190文/日", skill: "con", minLv: 0, minStam: 14, allowWanted: true, desc: "仅在灾荒/兵祸/瘴疫之地急招，凶险补贴丰厚但极易染上血毒与蚀毒" },
      { id: "disaster_porridge", name: "官粥棚护粮弹压", mode: "disaster", payStr: "55~85文+管饭", skill: "combat", minPower: 48, minStam: 13, allowWanted: false, desc: "灾年看守赈灾粥棚（需战力≥48），免当日口粮费，需弹压哄抢溃兵流民" },
      { id: "black_bouncer", name: "暗渠鬼市看场销赃", mode: "underworld", payStr: "110~185文/日", skill: "qiaogong", minLv: 0, minStam: 12, allowWanted: true, desc: "城下暗渠黑活，不问通缉案底，来钱快但损心性添恶名" },
      { id: "black_pit", name: "地下血笼生死黑拳", mode: "underworld", payStr: "胜场 125~220文", skill: "combat", minPower: 45, minStam: 20, allowWanted: true, desc: "暗渠黑市赌命血战（需战力≥45），赢则获厚赏，败则分文无收且受重创" },
      { id: "water_ferry", name: "江河渡口撑船打鱼", mode: "water_top", payStr: "24~42文/日", skill: "cailie", minLv: 0, minStam: 12, allowWanted: true, desc: "靠水吃水，摇橹渡客兼撒网捕鱼换取零散铜钱" },
      { id: "water_diver", name: "水鬼潜渊摸沉船", mode: "water_deep", payStr: "出货折 115~220文", skill: "con", minLv: 0, minStam: 18, allowWanted: true, desc: "水底无人发日薪，全凭闭气摸沉船旧钱河珠，不出货则空手染寒" },
      { id: "wild_hunt", name: "山野设套猎兽采药", mode: "wild", payStr: "果腹+皮毛/药材", skill: "cailie", minLv: 0, minStam: 12, allowWanted: true, desc: "荒山无人发铜钱，猎得野味可填饱当日肚子，余获【皮毛/药材】入货担回城变现" },
      { id: "wild_mine", name: "荒岭刨矿伐薪", mode: "wild", payStr: "收获实物生铁矿炭", skill: "kance", minLv: 0, minStam: 15, allowWanted: true, desc: "刨掘露天矿砂烧炭，所得【生铁矿炭】装入货担回城售卖或开炉精锻，偶得玄铁" }
    ],

    // v2.2.0 后台众生「九品 15 类社会行业身份 → 统一常业收支基准表」
    NPC_OCCUPATIONS: [
      { id: "child",            grade: 9, name: "未冠少年", baseWen: 0,   industryKind: "none",  targetLodging: "inn",    desc: "年未及冠，随长辈或山门抚养" },
      { id: "vagabond",         grade: 9, name: "无业流民", baseWen: 0,   industryKind: "none",  targetLodging: "camp",   desc: "流民、被逐弃徒或亡命散人，无恒产托底，手停口停" },
      { id: "laborer",          grade: 8, name: "市井小工", baseWen: 34,  industryKind: "civic", targetLodging: "inn",    desc: "铺面学徒、码头长工、跑堂杂当，太平年月勉强糊口稳住通铺" },
      { id: "sect_outer",       grade: 8, name: "外门行伍", baseWen: 32,  industryKind: "sect",  targetLodging: "inn",    desc: "宗门外门杂役或州衙白役，驻地享公厨，在外领微薄杂例" },
      { id: "artisan",          grade: 7, name: "百工良匠", baseWen: 68,  industryKind: "craft", targetLodging: "inn",    desc: "铁坊掌炉、农桑庄头、营造巧匠，稳住通铺且有余钱置装" },
      { id: "doctor_staff",     grade: 7, name: "杏林良医", baseWen: 70,  industryKind: "craft", targetLodging: "inn",    desc: "药庐坐堂大夫与医毒好手，悬壶诊病生计宽裕" },
      { id: "accountant",       grade: 7, name: "算筹账房", baseWen: 68,  industryKind: "craft", targetLodging: "inn",    desc: "字号账房先生，精于珠算账册、执掌银钱出入" },
      { id: "chef_waiter",      grade: 7, name: "名厨酒保", baseWen: 66,  industryKind: "craft", targetLodging: "inn",    desc: "酒楼掌勺大厨与茶肆主理，熟稔食饮与市井人情" },
      { id: "appraiser",        grade: 7, name: "朝奉鉴师", baseWen: 68,  industryKind: "craft", targetLodging: "inn",    desc: "典当宝斋朝奉先生，擅辨古卷神兵真伪成色" },
      { id: "escort_guard",     grade: 7, name: "护院镖师", baseWen: 68,  industryKind: "craft", targetLodging: "inn",    desc: "镖局走镖好手与字号护院武师，凭刀口武艺安身" },
      { id: "shop_manager",     grade: 6, name: "字号掌柜", baseWen: 96,  industryKind: "craft", targetLodging: "deluxe", desc: "受东家托付统管一铺生意与人事考评的首席大掌柜" },
      { id: "deacon",           grade: 6, name: "执事游侠", baseWen: 68,  industryKind: "sect",  targetLodging: "inn",    desc: "内门执事、捕头队正及名门过境游侠，生计宽裕" },
      { id: "caravan_merchant", grade: 5, name: "四方行商", baseWen: 62,  industryKind: "trade", targetLodging: "inn",    desc: "沿途捎带书信零货保底脚力钱抵平骡车食宿，跨城贩货赚取超额纯利" },
      { id: "master_artisan",   grade: 5, name: "坐堂名家", baseWen: 115, industryKind: "craft", targetLodging: "deluxe", desc: "红契东家、坐堂名医、铸兵名匠、隐世术士，家资丰厚" },
      { id: "hall_chief",       grade: 4, name: "堂主都尉", baseWen: 120, industryKind: "sect",  targetLodging: "deluxe", desc: "护法堂主、一方分舵主、都尉统制，享高阶俸例" },
      { id: "grandmaster",      grade: 2, name: "宗师权贵", baseWen: 172, industryKind: "sect",  targetLodging: "deluxe", desc: "首座长老、方丈掌门、洛州镇守使，公库供养家资雄厚" }
    ],

    // v2.2.1 7 大实体字号 × 五岗编制（大掌柜1 / 账房1 / 看家专席2 / 护院1 / 小工与三路学徒3）配置表
    INDUSTRY_TYPES: [
      {
        id: "clinic", name: "济世药庐", deedPriceTaels: 42, baseDailyWen: 168, maxStaff: 2, maxApprentices: 3,
        managerRole: "药庐掌柜", managerWageWen: 118,
        accountantRole: "药庐账房", accountantWageWen: 70,
        staffRole: "坐堂大夫", staffSkill: "yishu", staffMinLv: 42, staffMinLit: 18, staffMinPower: 0, staffWageWen: 78, staffOccId: "doctor_staff",
        guardRole: "护堂武师", guardMinPower: 78, guardWageWen: 62,
        laborerRole: "药堂杂役", laborerSkill: "yishu", laborerWageWen: 33,
        apprenticeRole: "悬壶医徒", apprenticeSkill: "yishu", apprenticeWageWen: 25,
        appRoles: [
          { title: "悬壶医徒", skill: "yishu" },
          { title: "炙药毒徒", skill: "dushu" },
          { title: "药房算徒", skill: "suanchou" }
        ],
        appEntryReq: { skills: [{ id: "yishu", lv: 10 }, { id: "dushu", lv: 10 }, { id: "suanchou", lv: 10 }], minLit: 10, label: "需医术≥10、毒术≥10、算筹≥10或识字≥10%" },
        ownerRoles: ["doctor"], boomDis: ["plague"], slumpDis: [],
        desc: "设掌柜、账房、坐堂大夫、护堂武师及半日杂役/全天三路学徒；医毒同源分修，逢【瘴疫】流水翻倍"
      },
      {
        id: "smithy", name: "百炼铁坊", deedPriceTaels: 40, baseDailyWen: 162, maxStaff: 2, maxApprentices: 3,
        managerRole: "铁坊掌柜", managerWageWen: 116,
        accountantRole: "铁坊账房", accountantWageWen: 68,
        staffRole: "掌炉匠师", staffSkill: "duanzao", staffMinLv: 42, staffMinLit: 12, staffMinAttr: { id: "str", val: 36 }, staffMinPower: 0, staffWageWen: 77, staffOccId: "artisan",
        guardRole: "看炉护院", guardMinPower: 78, guardWageWen: 62,
        laborerRole: "铁坊粗工", laborerSkill: "duanzao", laborerWageWen: 34,
        apprenticeRole: "司炉铁徒", apprenticeSkill: "duanzao", apprenticeWageWen: 25,
        appRoles: [
          { title: "司炉铁徒", skill: "duanzao" },
          { title: "捶铁巧徒", skill: "qiaogong" },
          { title: "铁坊算徒", skill: "suanchou" }
        ],
        appEntryReq: { skills: [{ id: "duanzao", lv: 10 }, { id: "qiaogong", lv: 10 }, { id: "suanchou", lv: 10 }], attr: { id: "str", val: 40 }, label: "需锻造≥10、巧工≥10或气力≥40" },
        ownerRoles: ["smith"], boomDis: ["war"], slumpDis: ["famine"],
        desc: "设掌柜、账房、掌炉匠师、看炉护院及半日粗工/全天三路学徒；东家、掌柜与掌炉享免租大炉；逢【兵祸】军械订单激增"
      },
      {
        id: "tavern", name: "客栈酒肆", deedPriceTaels: 35, baseDailyWen: 146, maxStaff: 2, maxApprentices: 3,
        managerRole: "酒楼掌柜", managerWageWen: 112,
        accountantRole: "酒楼账房", accountantWageWen: 66,
        staffRole: "掌勺庖厨", staffSkill: "paochu", staffMinLv: 42, staffMinLit: 10, staffMinPower: 0, staffWageWen: 72, staffOccId: "chef_waiter",
        guardRole: "镇店护院", guardMinPower: 78, guardWageWen: 62,
        laborerRole: "跑堂短工", laborerSkill: "koucai", laborerWageWen: 32,
        apprenticeRole: "掌灶厨徒", apprenticeSkill: "paochu", apprenticeWageWen: 24,
        appRoles: [
          { title: "掌灶厨徒", skill: "paochu" },
          { title: "茶博士徒", skill: "koucai" },
          { title: "柜房算徒", skill: "suanchou" }
        ],
        appEntryReq: { skills: [{ id: "koucai", lv: 10 }, { id: "paochu", lv: 10 }, { id: "suanchou", lv: 10 }], attr: { id: "agi", val: 38 }, label: "需口才≥10、庖厨≥10或敏捷≥38" },
        ownerRoles: ["seer", "charlatan", null], boomDis: [], slumpDis: ["famine", "war"],
        desc: "设掌柜、账房、掌勺庖厨、镇店护院及半日跑堂/全天三路学徒；名厨坐镇招徕八方酒客，兼通坊间茶肆耳目风声"
      },
      {
        id: "trade_depot", name: "货栈盐庄", deedPriceTaels: 33, baseDailyWen: 138, maxStaff: 2, maxApprentices: 3,
        managerRole: "栈房掌柜", managerWageWen: 110,
        accountantRole: "货栈账房", accountantWageWen: 68,
        staffRole: "行商买办", staffSkill: "shangjia", staffMinLv: 42, staffMinLit: 16, staffMinPower: 0, staffWageWen: 72, staffOccId: "artisan",
        guardRole: "押栈护院", guardMinPower: 78, guardWageWen: 62,
        laborerRole: "栈房脚夫", laborerSkill: "shangjia", laborerWageWen: 33,
        apprenticeRole: "商路学徒", apprenticeSkill: "shangjia", apprenticeWageWen: 25,
        appRoles: [
          { title: "商路学徒", skill: "shangjia" },
          { title: "理货算徒", skill: "suanchou" },
          { title: "验货学徒", skill: "jianshang" }
        ],
        appEntryReq: { skills: [{ id: "shangjia", lv: 10 }, { id: "suanchou", lv: 10 }, { id: "jianshang", lv: 10 }], minLit: 8, label: "需商贾≥10、算筹≥10或识字≥8%" },
        ownerRoles: ["merchant", null], boomDis: ["blizzard"], slumpDis: ["war"],
        desc: "设掌柜、账房、行商买办、押栈护院及半日脚夫/全天三路学徒；吞吐五城大宗盐粮百货，商旅往来抽成不断"
      },
      {
        id: "farm", name: "城郊良田", deedPriceTaels: 28, baseDailyWen: 120, maxStaff: 2, maxApprentices: 3,
        managerRole: "总管庄头", managerWageWen: 105,
        accountantRole: "仓廪账房", accountantWageWen: 64,
        staffRole: "农桑把式", staffSkill: "nongshi", staffMinLv: 40, staffMinSub: { id: "yingzao", val: 16 }, staffMinPower: 0, staffWageWen: 68, staffOccId: "artisan",
        guardRole: "护庄武师", guardMinPower: 76, guardWageWen: 60,
        laborerRole: "田庄短工", laborerSkill: "nongshi", laborerWageWen: 31,
        apprenticeRole: "农桑学徒", apprenticeSkill: "nongshi", apprenticeWageWen: 23,
        appRoles: [
          { title: "农桑学徒", skill: "nongshi" },
          { title: "修堰匠徒", skill: "yingzao" },
          { title: "仓廪算徒", skill: "suanchou" }
        ],
        appEntryReq: { skills: [{ id: "nongshi", lv: 10 }, { id: "cailie", lv: 10 }, { id: "yingzao", lv: 10 }], attr: { id: "con", val: 38 }, label: "需农桑≥10、采猎≥10或体魄≥38" },
        ownerRoles: ["merchant", null], boomDis: ["famine"], slumpDis: ["blizzard"],
        desc: "设总管庄头、仓廪账房、农桑把式、护庄武师及半日短工/全天三路学徒；旱涝保收，逢【大饥荒】粮贵田租翻倍"
      },
      {
        id: "escort", name: "威远镖局", deedPriceTaels: 40, baseDailyWen: 158, maxStaff: 2, maxApprentices: 3,
        managerRole: "坐镇总镖头", managerWageWen: 122,
        accountantRole: "镖局账房", accountantWageWen: 68,
        staffRole: "走镖镖师", staffSkill: "combat", staffMinLv: 0, staffMinPower: 96, staffMinSub: { id: "tongyu", val: 20 }, staffWageWen: 80, staffOccId: "escort_guard",
        guardRole: "镇局武师", guardMinPower: 82, guardWageWen: 66,
        laborerRole: "喂马杂役", laborerSkill: "qinggong", laborerWageWen: 35,
        apprenticeRole: "趟子学徒", apprenticeSkill: "tongyu", apprenticeWageWen: 26,
        appRoles: [
          { title: "趟子学徒", skill: "tongyu" },
          { title: "轻骑学徒", skill: "qinggong" },
          { title: "镖账学徒", skill: "suanchou" }
        ],
        appEntryReq: { skills: [{ id: "tongyu", lv: 10 }, { id: "qinggong", lv: 12 }, { id: "suanchou", lv: 10 }], minPower: 52, label: "需战力≥52、统御≥10或轻功≥12" },
        ownerRoles: [null], boomDis: ["war", "blizzard"], slumpDis: ["famine"],
        desc: "设坐镇总镖头、镖局账房、走镖镖师、镇局武师及半日杂役/全天三路学徒；乱世兵祸商旅畏途时押镖红利飙升"
      },
      {
        id: "pawn", name: "典当宝斋", deedPriceTaels: 41, baseDailyWen: 160, maxStaff: 2, maxApprentices: 3,
        managerRole: "大朝奉掌柜", managerWageWen: 118,
        accountantRole: "宝斋账房", accountantWageWen: 70,
        staffRole: "鉴宝朝奉", staffSkill: "jianshang", staffMinLv: 42, staffMinLit: 22, staffMinPower: 0, staffWageWen: 76, staffOccId: "appraiser",
        guardRole: "护库武师", guardMinPower: 80, guardWageWen: 64,
        laborerRole: "扫洒小工", laborerSkill: "jianshang", laborerWageWen: 32,
        apprenticeRole: "鉴宝学徒", apprenticeSkill: "jianshang", apprenticeWageWen: 25,
        appRoles: [
          { title: "鉴宝学徒", skill: "jianshang" },
          { title: "典契算徒", skill: "suanchou" },
          { title: "修器学徒", skill: "qiaogong" }
        ],
        appEntryReq: { skills: [{ id: "jianshang", lv: 10 }, { id: "suanchou", lv: 10 }, { id: "qiaogong", lv: 10 }], minLit: 16, label: "需识字≥16%、鉴宝≥10或算筹≥10" },
        ownerRoles: ["seer", "merchant", null], boomDis: ["famine"], slumpDis: ["war"],
        desc: "设大朝奉掌柜、宝斋账房、鉴宝朝奉、护库武师及半日小工/全天三路学徒；专营器物古籍典当估鉴，荒年典当者众"
      }
    ],

    // v2.2.0 五大商埠 27 处定额实体铺面槽位（保留原 23 处 ID 兼容旧档，新增镖局与典当宝斋 4 处）
    CITY_INDUSTRY_SLOTS: [
      { id: "ind_lz_clinic1", cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "clinic",      name: "回春堂大药庐", deedPriceTaels: 45, baseDailyWen: 175, initNpcOwned: true },
      { id: "ind_lz_smithy1", cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "smithy",      name: "洛阳百炼兵坊", deedPriceTaels: 44, baseDailyWen: 170, initNpcOwned: true },
      { id: "ind_lz_tavern1", cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "tavern",      name: "醉仙望洛酒楼", deedPriceTaels: 38, baseDailyWen: 152, initNpcOwned: true },
      { id: "ind_lz_farm1",   cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "farm",        name: "洛水南岸良庄", deedPriceTaels: 28, baseDailyWen: 118, initNpcOwned: true },
      { id: "ind_lz_clinic2", cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "clinic",      name: "保和济世药铺", deedPriceTaels: 42, baseDailyWen: 162, initNpcOwned: true },
      { id: "ind_lz_escort1", cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "escort",      name: "威远河洛总镖局", deedPriceTaels: 42, baseDailyWen: 164, initNpcOwned: true },
      { id: "ind_lz_pawn1",   cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "pawn",        name: "博古通典当宝斋", deedPriceTaels: 40, baseDailyWen: 158, initNpcOwned: false },
      { id: "ind_lz_farm2",   cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "farm",        name: "洛郊东廓官庄", deedPriceTaels: 28, baseDailyWen: 115, initNpcOwned: false },
      { id: "ind_lz_smithy2", cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "smithy",      name: "城西老铁匠铺", deedPriceTaels: 40, baseDailyWen: 156, initNpcOwned: false },
      { id: "ind_lz_tavern2", cityKey: "0,0",  cityName: "洛州孤城", x: 0,  y: 0,  type: "tavern",      name: "迎风悦来客栈", deedPriceTaels: 35, baseDailyWen: 140, initNpcOwned: false },

      { id: "ind_bj_smithy1", cityKey: "-4,4", cityName: "朔风边集", x: -4, y: 4,  type: "smithy",      name: "朔风军械铁坊", deedPriceTaels: 38, baseDailyWen: 150, initNpcOwned: true },
      { id: "ind_bj_depot1",  cityKey: "-4,4", cityName: "朔风边集", x: -4, y: 4,  type: "trade_depot", name: "塞北皮毛货栈", deedPriceTaels: 32, baseDailyWen: 132, initNpcOwned: true },
      { id: "ind_bj_escort1", cityKey: "-4,4", cityName: "朔风边集", x: -4, y: 4,  type: "escort",      name: "镇北铁骑镖局", deedPriceTaels: 36, baseDailyWen: 146, initNpcOwned: false },
      { id: "ind_bj_farm1",   cityKey: "-4,4", cityName: "朔风边集", x: -4, y: 4,  type: "farm",        name: "关外屯垦牧庄", deedPriceTaels: 25, baseDailyWen: 106, initNpcOwned: false },
      { id: "ind_bj_tavern1", cityKey: "-4,4", cityName: "朔风边集", x: -4, y: 4,  type: "tavern",      name: "饮马边风酒肆", deedPriceTaels: 30, baseDailyWen: 122, initNpcOwned: false },

      { id: "ind_yd_clinic1", cityKey: "3,-3", cityName: "南津盐渡", x: 3,  y: -3, type: "clinic",      name: "药谷悬壶药庐", deedPriceTaels: 40, baseDailyWen: 156, initNpcOwned: true },
      { id: "ind_yd_depot1",  cityKey: "3,-3", cityName: "南津盐渡", x: 3,  y: -3, type: "trade_depot", name: "南津官引盐栈", deedPriceTaels: 35, baseDailyWen: 142, initNpcOwned: true },
      { id: "ind_yd_tavern1", cityKey: "3,-3", cityName: "南津盐渡", x: 3,  y: -3, type: "tavern",      name: "临江听涛酒楼", deedPriceTaels: 32, baseDailyWen: 130, initNpcOwned: true },
      { id: "ind_yd_farm1",   cityKey: "3,-3", cityName: "南津盐渡", x: 3,  y: -3, type: "farm",        name: "南津圩田鱼庄", deedPriceTaels: 26, baseDailyWen: 110, initNpcOwned: false },

      { id: "ind_wj_tavern1", cityKey: "4,3",  cityName: "万金商镇", x: 4,  y: 3,  type: "tavern",      name: "万金销金大楼", deedPriceTaels: 42, baseDailyWen: 168, initNpcOwned: true },
      { id: "ind_wj_clinic1", cityKey: "4,3",  cityName: "万金商镇", x: 4,  y: 3,  type: "clinic",      name: "千金养生药堂", deedPriceTaels: 40, baseDailyWen: 158, initNpcOwned: true },
      { id: "ind_wj_pawn1",   cityKey: "4,3",  cityName: "万金商镇", x: 4,  y: 3,  type: "pawn",        name: "万金汇通聚宝斋", deedPriceTaels: 42, baseDailyWen: 165, initNpcOwned: true },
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
