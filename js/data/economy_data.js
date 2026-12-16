(function (LS) {
  "use strict";

  LS.Data = LS.Data || {};

  LS.extend(LS.Data, {
    // 耗材、药材、酒水物价表（price 按“文”计价）
    ITEMS: [
      { id: "torch", name: "火折子", type: "explore", price: 45, desc: "深入 Z<0 幽暗古墓矿洞必备照明" },
      { id: "primer", name: "蒙学字卷", type: "book", price: 85, desc: "随身携带启蒙字卷，无私塾处亦可自修识字至35%" },
      { id: "wine", name: "烧刀子酒", type: "social", price: 85, desc: "烈酒一囊，茶肆酒馆请客结交与求教佳品" },
      { id: "shovel", name: "摸金铁锹", type: "explore", price: 180, desc: "下潜 Z=-1 古墓小副本破土掘道必备工具" },
      { id: "hook", name: "飞爪绳索", type: "explore", price: 260, desc: "攀登 Z>0 绝壁山巅时抵消轻功不足" },
      { id: "salve", name: "金疮药", type: "med", price: 280, desc: "自行敷治各部位外伤" },
      { id: "antipill", name: "避毒丹", type: "explore", price: 360, desc: "深入 Z<0 古墓瘴气毒窟或水下防毒侵袭" },
      { id: "herb", name: "野山灵药", type: "mat", price: 850, desc: "荒山采猎所得名贵药材，可高价售卖或寄拍" },
      { id: "calm", name: "清心安神丹", type: "med", price: 1200, desc: "平复幻毒与躁郁，压低走火入魔风险" },
      { id: "ore", name: "玄铁矿石", type: "mat", price: 1600, desc: "深窟采掘珍稀矿材，可售卖、寄拍或委托精锻神兵" },
      { id: "neidan", name: "九转护脉丹", type: "med", price: 1800, desc: "调理各部位沉重内伤" },
      { id: "detox", name: "五灵拔毒散", type: "med", price: 2000, desc: "拔除体内五类奇毒" },
      { id: "venom", name: "奇毒散包", type: "poison", price: 2200, desc: "黑市违禁毒物，可用于暗算或兵刃血槽喂毒" }
    ],

    // 每日食宿档位（「固定宿费 roomWen + 浮动口粮费 foodBaseWen × 当地粮价倍率 M_grain」）
    LODGINGS: [
      { id: "camp", name: "破庙糙食", roomWen: 0, foodBaseWen: 16, stamAdd: 12, starveRecover: 2, desc: "宿0文 + 口粮16文×粮价；自然回体+12，严冬酷暑易染寒暑毒、易招扒手" },
      { id: "inn", name: "大车店通铺", roomWen: 14, foodBaseWen: 16, stamAdd: 25, starveRecover: 4, desc: "宿14文 + 口粮16文×粮价；遮风挡雨，正常回体+25" },
      { id: "deluxe", name: "客栈上房", roomWen: 63, foodBaseWen: 32, stamAdd: 40, starveRecover: 7, desc: "宿63文 + 口粮32文×粮价；精力充沛回体+40，每日微调各部位轻伤" }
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

    // 四方商行 6 类大宗实物货殖（物理库存 stock / targetStock 驱动供需弹性价格）
    GOODS: [
      { id: "g_grain", name: "陈仓粮米", baseWen: 120, originTerrains: ["road", "wild"], spikeDis: ["famine", "war"], desc: "民以食为天，直接决定当地日常口粮开销；驿道农庄高产，遇大饥荒产出归零且消耗翻倍" },
      { id: "g_salt", name: "官引粗盐", baseWen: 250, originTerrains: ["water"], originCoords: ["3,-3"], spikeDis: ["blizzard"], desc: "水泽盐场与南津盐渡原产，内陆山地与边集常年消耗" },
      { id: "g_fur", name: "麻布皮毛", baseWen: 220, originTerrains: ["wild", "border"], originCoords: ["-4,4"], spikeDis: ["blizzard"], desc: "山野猎户与朔风边集盛产，州城消费量大" },
      { id: "g_herb", name: "百草药材", baseWen: 320, originTerrains: ["mountain", "wild"], spikeDis: ["plague", "war"], desc: "山林原产，逢瘴疫或兵祸伤兵满营时消耗翻倍" },
      { id: "g_iron", name: "生铁矿炭", baseWen: 380, originTerrains: ["mountain"], spikeDis: ["war"], desc: "山地矿窑冶炼，兵祸四起时军械消耗翻倍" },
      { id: "g_liquor", name: "香茶烈酒", baseWen: 460, originTerrains: ["town"], originCoords: ["0,0", "4,3"], spikeDis: ["blizzard"], desc: "繁华州城酒坊精酿，边集与水陆码头消耗颇巨" }
    ],

    // 贴合地貌、Z轴、灾情与「日常零工 ≈ 个人温饱支出（平年30文）」手停口停账本的日常营生表
    JOBS: [
      { id: "auto", name: "随遇而安（自动寻活）", mode: "auto", payStr: "依地界手艺择优", skill: "", minStam: 0, desc: "游历四方时自动挑选当地最稳妥或最对口的行当谋生" },
      { id: "merchant_run", name: "行商贩货（自动跑商）", mode: "trade", payStr: "赚取异地供需差价", skill: "shangjia", minStam: 10, desc: "核算滑点、路费与商税后自动低买高卖；周边缺口填平无利可图时自动停跑转做本地活计" },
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
      { id: "wild_mine", name: "荒岭刨矿伐薪", mode: "wild", payStr: "收获实物生铁矿炭", skill: "kance", minLv: 0, minStam: 15, allowWanted: true, desc: "刨掘露天矿砂烧炭，所得【生铁矿炭】装入货担回城售卖，偶得玄铁" }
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
    }
  });
})(window.LS = window.LS || {});
