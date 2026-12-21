(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};
  LS.Events.Economy = LS.Events.Economy || {};
  LS.Events.Auction = LS.Events.Auction || {};

  // =========================================================================
  // 核心经济消费出口（医馆丹药、杂货情报、铁匠铺兵甲精锻、人情送礼、捐官销案与消煞）
  // =========================================================================
  LS.extend(LS.Events.Economy, {
    useBagMed: function (actor, itemId, silent) {
      if (!LS.State.consumeItem(actor, itemId, 1)) {
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "行囊中没有该丹药。");
        return false;
      }
      var meta = LS.Data.getItemMeta(itemId);
      if (itemId === "salve") {
        LS.Data.BODY_PARTS.forEach(function (bp) {
          actor.wounds[bp.id].ext = Math.max(0, actor.wounds[bp.id].ext - 16);
        });
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "敷上【" + meta.name + "】，全身各处外伤明显收敛。");
      } else if (itemId === "neidan") {
        LS.Data.BODY_PARTS.forEach(function (bp) {
          actor.wounds[bp.id].int = Math.max(0, actor.wounds[bp.id].int - 20);
        });
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "服下【" + meta.name + "】，五脏经脉内伤平复大半。");
      } else if (itemId === "detox") {
        LS.Data.POISONS.forEach(function (po) {
          actor.poisons[po.id] = Math.max(0, actor.poisons[po.id] - 24);
        });
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "服下【" + meta.name + "】，逼出一滩乌血，体内诸毒大减。");
      } else if (itemId === "calm") {
        actor.poisons.illusion = 0;
        if (actor.hidden && actor.hidden.sensitivity > 68) {
          actor.hidden.sensitivity = Math.max(60, actor.hidden.sensitivity - 10);
        }
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "服下【" + meta.name + "】，识海清凉，幻毒与躁郁心魔尽数平息。");
      }
      return true;
    },

    clinicTreat: function (actor, mode, silent) {
      var costMap = { ext: 450, int: 1200, poison: 1500, chronic: 4800, all: 2200 };
      var cost = costMap[mode] || 800;
      if (!LS.State.payWen(actor, cost, true)) {
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "诊金不足（需 " + LS.State.fmtWen(cost) + "）。");
        return false;
      }
      var baihua = LS.State.getFaction("sect_baihua");
      if (baihua) {
        var cutB = Math.round(cost * 0.25);
        baihua.monthlyFlowWen = (baihua.monthlyFlowWen || 0) + cutB;
        LS.State.addFactionWen(baihua, cutB);
      }
      if (mode === "ext" || mode === "all") {
        LS.Data.BODY_PARTS.forEach(function (bp) { actor.wounds[bp.id].ext = Math.max(0, actor.wounds[bp.id].ext - 35); });
      }
      if (mode === "int" || mode === "all") {
        LS.Data.BODY_PARTS.forEach(function (bp) { actor.wounds[bp.id].int = Math.max(0, actor.wounds[bp.id].int - 30); });
      }
      if (mode === "poison" || mode === "all") {
        LS.Data.POISONS.forEach(function (po) { actor.poisons[po.id] = Math.max(0, actor.poisons[po.id] - 32); });
      }
      if (mode === "chronic") {
        actor.hidden.chronicProg = Math.max(0, actor.hidden.chronicProg - 30);
        if (actor.chronics.length > 0 && Math.random() < 0.45) {
          var cured = actor.chronics.pop();
          if (actor.isPlayer) LS.State.addLog("important", "【名医拔病】耗资 " + LS.State.fmtWen(cost) + " 施以金针重药，竟根除了缠绵已久的暗疾【" + cured + "】！");
          return true;
        }
      }
      if (actor.isPlayer && !silent) {
        LS.State.addLog("normal", "【医馆求诊】花费 " + LS.State.fmtWen(cost) + " 诊金请郎中施药调治，伤毒大为好转。");
      }
      return true;
    },

    buyItem: function (actor, itemId, silent) {
      var meta = LS.Data.getItemMeta(itemId);
      var dis = LS.World.getDisasterAt(actor.x, actor.y);
      var price = Math.round(meta.price * (dis ? 1.5 : 1));
      if (!LS.State.payWen(actor, price, true)) {
        if (actor.isPlayer && !silent) {
          LS.State.addLog("normal", "盘缠不足（需 " + LS.State.fmtWen(price) + "）。");
        }
        return false;
      }
      LS.State.addItem(actor, itemId, 1);
      if (actor.isPlayer && !silent) {
        LS.State.addLog("normal", "购入【" + meta.name + " ×1】，耗资 " + LS.State.fmtWen(price) + "。");
      }
      return true;
    },

    sellItem: function (actor, itemId, silent) {
      if (!LS.State.consumeItem(actor, itemId, 1)) return false;
      var meta = LS.Data.getItemMeta(itemId);
      var price = Math.max(15, Math.round(meta.price * (0.68 + actor.skills.shangjia.lv * 0.0025)));
      LS.State.addWen(actor, price);
      LS.State.gainSkill(actor, "shangjia", 1);
      if (actor.isPlayer && !silent) {
        LS.State.addLog("normal", "售出【" + meta.name + " ×1】，得钱 " + LS.State.fmtWen(price) + "。");
      }
      return true;
    },

    buyIntel: function (actor, intelType) {
      // v2.1.2 茶馆情报提价且只检索地图真实存在的遗冢/矿脉/古墓，严禁凭空造墓！真无风闻只收300文跑腿茶钱
      var costMap = { grave: 2500, vein: 3000, enemy: 1500 };
      var cost = costMap[intelType] || 2000;
      if (LS.State.getTotalWen(actor) < cost) {
        LS.State.addLog("normal", "买消息的茶钱不足（需 " + LS.State.fmtWen(cost) + "）。");
        return false;
      }
      var s = LS.State.current;

      if (intelType === "grave") {
        var unlooted = s.graves.filter(function (g) { return !g.looted; });
        if (!unlooted.length) {
          LS.State.payWen(actor, 300, true);
          LS.State.addLog("normal", "包打听跑了一圈仅收了 300文 跑腿茶钱，低声道：「如今世面上暂未听说哪处还有未掘的前辈遗冢。」");
        } else {
          LS.State.payWen(actor, cost, true);
          var g = LS.State.pick(unlooted);
          var gw = g.wen !== undefined ? g.wen : (g.silver || 0) * 1000;
          LS.State.addLog("important", "【情报·遗冢】耗资 " + LS.State.fmtWen(cost) + " 买通耳目：【" + g.name + "】之" + (g.isDungeon ? "地底古墓" : "无主遗冢") + "位于 (" + g.x + ", " + g.y + ", " + g.z + ")，内藏遗产约 " + LS.State.fmtWen(gw) + "！");
        }
      } else if (intelType === "vein") {
        var realSpots = [];
        for (var cx = -6; cx <= 6; cx++) {
          for (var cy = -6; cy <= 6; cy++) {
            [-2, -1, 1, 2].forEach(function (cz) {
              var existing = LS.World.getSparseNode(cx, cy, cz, false);
              if (existing && existing.resource) {
                if (existing.resource.stock > 0) {
                  realSpots.push({ x: cx, y: cy, z: cz, meta: existing.resource, existing: true });
                }
                return;
              }
              var pot = LS.World.getPotentialResource(cx, cy, cz);
              if (pot) {
                realSpots.push({ x: cx, y: cy, z: cz, meta: pot, existing: false });
              }
            });
          }
        }
        if (!realSpots.length) {
          LS.State.payWen(actor, 300, true);
          LS.State.addLog("normal", "老矿工咂了口粗茶（仅收茶钱 300文）叹道：「洛州境内的前朝野墓与深层富矿早已被掘得干干净净，眼下实在没有新矿口风声。」");
        } else {
          LS.State.payWen(actor, cost, true);
          var tombsOnly = realSpots.filter(function (sp) { return sp.meta.id === "ancient_tomb"; });
          var pickSp = (tombsOnly.length > 0 && Math.random() < 0.45) ? LS.State.pick(tombsOnly) : LS.State.pick(realSpots);
          var nd = LS.World.getSparseNode(pickSp.x, pickSp.y, pickSp.z, true);
          nd.unlockedZ = true;
          if (!nd.resource) {
            var trueStock = pickSp.meta.id === "ancient_tomb" ? LS.State.randInt(1, 2) : LS.State.randInt(3, 6);
            nd.resource = { id: pickSp.meta.id, name: pickSp.meta.name, item: pickSp.meta.item, skill: pickSp.meta.skill, stock: trueStock };
          }
          LS.State.addLog("important", "【情报·秘藏】斥资 " + LS.State.fmtWen(cost) + " 自老山客口中问出真迹：坐标 (" + pickSp.x + ", " + pickSp.y + ", " + pickSp.z + ") 确实潜藏【" + nd.resource.name + "】（余量 " + nd.resource.stock + "）！");
        }
      } else if (intelType === "enemy") {
        var enemies = s.npcs.filter(function (n) {
          if (!n.alive) return false;
          var r = actor.relLedger[n.id];
          var r2 = n.relLedger[actor.id];
          return (r && r.hatred >= 30) || (r2 && r2.hatred >= 30);
        });
        if (!enemies.length) {
          LS.State.payWen(actor, 300, true);
          LS.State.addLog("normal", "眼线收了 300文 茶钱回报：「眼下江湖中并无死仇大敌在暗处盯梢你。」");
        } else {
          LS.State.payWen(actor, cost, true);
          var en = LS.State.pick(enemies);
          LS.State.addLog("important", "【情报·仇踪】耗资 " + LS.State.fmtWen(cost) + " 查清踪迹：仇家【" + en.name + "】（" + en.rank + "）近日现身于坐标 (" + en.x + ", " + en.y + ", " + en.z + ")！");
        }
      }
      return true;
    },

    buyGear: function (actor, gearId, isArmor) {
      var dis = LS.World.getDisasterAt(actor.x, actor.y);
      var meta = isArmor ? LS.Data.getArmorMeta(gearId) : LS.Data.getWeaponMeta(gearId);
      if (!meta) return false;
      if ((isArmor && actor.armorId === meta.id) || (!isArmor && actor.weaponId === meta.id)) {
        if (actor.isPlayer) LS.State.addLog("normal", "你身上已装备着【" + meta.name + "】。");
        return false;
      }
      var oldMeta = isArmor ? LS.Data.getArmorMeta(actor.armorId) : LS.Data.getWeaponMeta(actor.weaponId);
      var oldDur = isArmor ? (actor.armorDur || 80) : (actor.weaponDur || 80);
      var tradeIn = (oldMeta && oldMeta.price > 150) ? Math.max(40, Math.round(oldMeta.price * 0.4 * (oldDur / 100))) : 0;
      var rawPrice = Math.round(meta.price * (dis ? 1.4 : 1));
      var netCost = Math.max(50, rawPrice - tradeIn);
      if (!LS.State.payWen(actor, netCost, true)) {
        if (actor.isPlayer) LS.State.addLog("normal", "换购【" + meta.name + "】需补 " + LS.State.fmtWen(netCost) + "（原价 " + LS.State.fmtWen(rawPrice) + "，旧物折抵 " + LS.State.fmtWen(tradeIn) + "），囊中羞涩。");
        return false;
      }
      var zhujian = LS.State.getFaction("sect_zhujian");
      if (zhujian) {
        var cutZ = Math.round(netCost * 0.20);
        zhujian.monthlyFlowWen = (zhujian.monthlyFlowWen || 0) + cutZ;
        LS.State.addFactionWen(zhujian, cutZ);
      }
      if (isArmor) {
        LS.State.equipArmor(actor, meta);
        if (actor.isPlayer) LS.State.addLog("important", "【购置护甲】以旧甲折抵 " + LS.State.fmtWen(tradeIn) + "，实付 " + LS.State.fmtWen(netCost) + " 换上【" + meta.name + "（防护+" + meta.def + (meta.agiPen ? "，身法-" + meta.agiPen : "") + "）】。");
      } else {
        LS.State.equipWeapon(actor, meta);
        if (actor.isPlayer) LS.State.addLog("important", "【购置兵刃】以旧兵折抵 " + LS.State.fmtWen(tradeIn) + "，实付 " + LS.State.fmtWen(netCost) + " 购入【" + meta.name + "（" + LS.Data.getSkillName(meta.skill) + "系·威力+" + meta.power + "）】。");
      }
      return true;
    },

    repairGear: function (actor) {
      var wLoss = 100 - (actor.weaponDur !== undefined ? actor.weaponDur : 100);
      var aLoss = 100 - (actor.armorDur !== undefined ? actor.armorDur : 100);
      if (wLoss <= 0 && aLoss <= 0) {
        LS.State.addLog("normal", "随身兵刃与甲胄完好如初，无需修补。");
        return false;
      }
      var cost = Math.max(40, Math.round((wLoss + aLoss) * 6 - actor.skills.duanzao.lv * 1.5));
      if (!LS.State.payWen(actor, cost, true)) {
        LS.State.addLog("normal", "铁匠铺修补打磨兵甲需工料钱 " + LS.State.fmtWen(cost) + "。");
        return false;
      }
      actor.weaponDur = 100;
      actor.armorDur = 100;
      LS.State.gainSkill(actor, "duanzao", 1);
      LS.State.addLog("normal", "花费 " + LS.State.fmtWen(cost) + " 请铁匠重新开刃固甲，随身兵甲耐久恢复至 100%。");
      return true;
    },

    coatWeaponPoison: function (actor) {
      if (!LS.State.consumeItem(actor, "venom", 1)) {
        LS.State.addLog("normal", "行囊中缺少【奇毒散包】，无法为兵刃喂毒。");
        return false;
      }
      var pObj = LS.State.pick(LS.Data.POISONS);
      actor.weaponPoison = pObj.id;
      actor.hidden.karma = LS.State.clamp(actor.hidden.karma + 4, 0, 200);
      LS.State.gainSkill(actor, "dushu", 2);
      LS.State.addLog("important", "【兵刃喂毒】你将奇毒细细涂抹于【" + actor.weaponName + "】血槽之中，交锋时将附带【" + pObj.name + "】！");
      return true;
    },

    forgeGear: function (actor, isArmor) {
      var curLv = isArmor ? (actor.armorBonus || 0) : (actor.weaponBonus || 0);
      var hasOre = (actor.bag.ore || 0) > 0;
      if (!hasOre && curLv >= 22) {
        LS.State.addLog("normal", "凡火已难寸进，需自备【玄铁矿石】方可委托名匠继续深锻。");
        return false;
      }
      var cost = Math.max(900, 1200 + curLv * 240 - (hasOre ? 600 : 0));
      if (!LS.State.payWen(actor, cost, true)) {
        LS.State.addLog("normal", "委托炉火精锻需工钱 " + LS.State.fmtWen(cost) + "。");
        return false;
      }
      if (hasOre) LS.State.consumeItem(actor, "ore", 1);
      var add = LS.State.randInt(2, 5) + (hasOre ? 4 : 0) + Math.round(actor.skills.duanzao.lv * 0.06);
      LS.State.gainSkill(actor, "duanzao", 2);
      if (isArmor) {
        actor.armorBonus = Math.min(45, curLv + add);
        actor.armorDur = 100;
        LS.State.addLog("important", "【甲胄精锻】耗资 " + LS.State.fmtWen(cost) + (hasOre ? " 熔入玄铁矿石" : "") + "，【" + (actor.armorName || "护身甲") + "】防护精进至 +" + actor.armorBonus + "！");
      } else {
        actor.weaponBonus = Math.min(50, curLv + add);
        actor.weaponDur = 100;
        if (hasOre && actor.weaponName.indexOf("玄铁") === -1) {
          actor.weaponName = "玄铁·" + actor.weaponName;
        }
        LS.State.addLog("important", "【兵刃定制精锻】耗资 " + LS.State.fmtWen(cost) + (hasOre ? " 掺入玄铁重铸" : " 反复锻打") + "，【" + actor.weaponName + "】锋芒增至 +" + actor.weaponBonus + "！");
      }
      return true;
    },

    buyBlackMarketManual: function (actor) {
      var cost = 12500;
      if (!LS.State.payWen(actor, cost, true)) {
        LS.State.addLog("normal", "鬼市古卷开价 " + LS.State.fmtWen(cost) + "，囊中盘缠不足。");
        return false;
      }
      var jqFac = LS.State.getFaction("sect_jieqing");
      if (jqFac) {
        var jqCut = Math.round(cost * 0.30);
        jqFac.monthlyFlowWen = (jqFac.monthlyFlowWen || 0) + jqCut;
        LS.State.addFactionWen(jqFac, jqCut);
      }
      var bmPool = LS.Data.MANUALS.filter(function (x) { return x.grade >= 4 && x.grade <= 8; });
      var m = LS.State.pick(bmPool.length ? bmPool : LS.Data.MANUALS);
      var lr = LS.State.acquireManual(actor, m, { initPct: 0, stolen: true });
      LS.State.recordLife(actor, "于鬼市斥资" + LS.State.fmtWen(cost) + "淘得" + LS.Data.getGradeRule(m.grade).name + "《" + lr.label + "》", { explore: 2 }, true);
      LS.State.addLog("important", "【鬼市淘经】花费 " + LS.State.fmtWen(cost) + "，从暗市淘得" + LS.Data.getGradeRule(m.grade).name + "《" + lr.label + "》（已入行囊供研读参悟）！");
      return true;
    },

    giftNpc: function (actor, target, amountWen) {
      var amt = amountWen || 1000;
      if (!LS.State.payWen(actor, amt, true)) {
        LS.State.addLog("normal", "盘缠不足 " + LS.State.fmtWen(amt) + "，拿不出像样贺礼。");
        return false;
      }
      LS.State.addWen(target, amt);
      var gainFav = Math.max(6, Math.round((amt / 100) * 1.2 + actor.skills.koucai.lv * 0.12));
      LS.State.adjustRel(target, actor, { favor: gainFav, hatred: -Math.round(gainFav * 0.7), grace: 6 });
      LS.State.addLog("normal", "【赠礼结欢】向【" + target.name + "】奉上 " + LS.State.fmtWen(amt) + " 礼金，对方笑纳（好感 +" + gainFav + "，怨气消减）。");
      return true;
    },

    chatRumor: function (actor, target) {
      if (!actor || !target || !target.alive) return false;
      actor.stamina = Math.max(0, actor.stamina - 6);
      LS.State.gainSkill(actor, "koucai", 1);
      var rel = LS.State.getRel(target, actor.id, actor.name);
      if (rel.hatred >= 45) {
        LS.State.addLog("normal", "【" + target.name + "】冷眼斜睨你一眼，拂袖不发一言。");
        return false;
      }
      LS.State.adjustRel(target, actor, { favor: 3 });
      var pieces = [];
      if (LS.State.current && Array.isArray(LS.State.current.rumors) && LS.State.current.rumors.length > 0) {
        var rPick = LS.State.pick(LS.State.current.rumors.slice(0, 6));
        pieces.push("压低声音聊起茶肆风闻：「" + rPick.text + "」");
      }
      if (target.lifeLedger && target.lifeLedger.length > 0) {
        pieces.push("谈及自身近况：「前些时日曾" + target.lifeLedger[0].text + "」");
      }
      var fac = LS.State.getFaction(target.factionId);
      if (fac) {
        pieces.push("提及门中虚实：「本座效力的【" + fac.name + "】眼下账面银粮约 " + fac.wealth + " 两，在册外门丁口 " + (fac.basePop || 0) + " 人」");
      }
      var disList = Object.keys(LS.State.current.nodes).filter(function (k) {
        return LS.State.current.nodes[k].disasterId;
      });
      if (disList.length > 0) {
        var dk = LS.State.pick(disList);
        var dObj = LS.World.getDisasterAt(Number(dk.split(",")[0]), Number(dk.split(",")[1]));
        pieces.push("谈及各地货殖行情：「听说坐标 (" + dk + ") 一带正闹【" + (dObj ? dObj.name : "灾祸") + "】，粮药生铁价涨数倍，胆大行商可去搏一票」");
      }
      if (!pieces.length) {
        pieces.push("随口聊起近日商行每旬皆有奇珍雅拍，闲钱多了不妨存兑银票免招扒手");
      }
      LS.State.addLog("normal", "【闲聊打听】你与【" + target.name + "】攀谈片刻，对方" + LS.State.pick(pieces) + "。");
      return true;
    },

    drinkWithNpc: function (actor, target) {
      if (!actor || !target || !target.alive) return false;
      if (LS.State.isChild(target)) {
        if (LS.State.getWen(actor) >= 15) LS.State.payWen(actor, 15, false);
        LS.State.adjustRel(target, actor, { favor: 8, grace: 4 });
        LS.State.addLog("normal", "【" + target.name + "】年纪尚幼不宜饮酒，你花 15文 买了几串糖葫芦塞给对方（好感+8）。");
        return true;
      }
      var usedBagWine = LS.State.consumeItem(actor, "wine", 1);
      if (!usedBagWine) {
        if (!LS.State.payWen(actor, 120, false)) {
          LS.State.addLog("normal", "行囊无酒且随身铜钱不足 120文，请不起酒肉。");
          return false;
        }
      }
      var scA = LS.State.calcStanceScore ? LS.State.calcStanceScore(actor.hidden) : 50;
      var scB = LS.State.calcStanceScore ? LS.State.calcStanceScore(target.hidden) : 50;
      var bonus = Math.round(LS.State.clamp(8 - Math.abs(scA - scB) * 0.25, -2, 8));
      var favAdd = 10 + bonus + Math.round(actor.skills.koucai.lv * 0.1);
      LS.State.adjustRel(target, actor, { favor: favAdd, hatred: -12, grace: 5 });
      LS.State.adjustRel(actor, target, { favor: 6 });
      LS.State.gainSkill(actor, "koucai", 1);
      LS.State.addLog("normal", "【把酒言欢】你" + (usedBagWine ? "解下随身【烧刀子酒】" : "花 120文 叫来好酒熟肉") + "与【" + target.name + "】痛饮畅谈，关系大为亲近（好感 +" + favAdd + "）。");
      return true;
    },

    giftBagItem: function (actor, target, itemId) {
      if (!LS.State.consumeItem(actor, itemId, 1)) {
        LS.State.addLog("normal", "行囊中并无该物品可赠。");
        return false;
      }
      var meta = LS.Data.getItemMeta(itemId);
      LS.State.addItem(target, itemId, 1);
      var mult = 1.0;
      if (itemId === "herb" && target.skills.yishu.lv >= 40) mult = 1.8;
      if (itemId === "ore" && (target.skills.duanzao.lv >= 35 || target.weaponBonus >= 12)) mult = 1.8;
      if (itemId === "wine" && target.hidden.social >= 50) mult = 1.6;
      if ((itemId === "salve" || itemId === "neidan") && LS.State.totalWounds(target).sum >= 20) mult = 2.0;
      var fav = Math.max(6, Math.min(45, Math.round((meta.price / 80) * mult)));
      LS.State.adjustRel(target, actor, { favor: fav, grace: Math.round(fav * 0.4), hatred: -Math.round(fav * 0.4) });
      LS.State.addLog("normal", "【投其所好】你将【" + meta.name + "】赠予【" + target.name + "】，" + (mult > 1.2 ? "正合其心意，对方大喜过望" : "对方拱手致谢") + "（好感 +" + fav + "）。");
      return true;
    },

    tradeWithNpc: function (actor, target) {
      if (!actor || !target || !target.alive) return false;
      var rel = LS.State.getRel(target, actor.id, actor.name);
      if (rel.hatred >= 35) {
        LS.State.addLog("normal", "【" + target.name + "】与你有隙，一口回绝交易。");
        return false;
      }
      var bookKeys = Object.keys(target.bookProgress || {});
      if (bookKeys.length > 0) {
        var sellable = bookKeys.map(function (bid) { return LS.Data.getManualMeta(bid); }).filter(function (m) {
          return m && m.grade >= 6 && !(actor.bookProgress && actor.bookProgress[m.id]);
        });
        if (!sellable.length) {
          var hasHigh = bookKeys.some(function (bid) { var m = LS.Data.getManualMeta(bid); return m && m.grade <= 5; });
          LS.State.addLog("normal", hasHigh
            ? ("【法不轻传】【" + target.name + "】正色道：「五品以上武学干系师门身家性命，岂可作市井买卖！」")
            : ("【" + target.name + "】所怀基础秘籍你均已收录，无可交易之书。"));
          return false;
        }
        var mm = sellable[0];
        var discount = Math.max(0.55, 1.0 - rel.favor * 0.004 - actor.skills.shangjia.lv * 0.002);
        var price = Math.max(450, Math.round(mm.price * 0.65 * discount));
        if (!LS.State.payWen(actor, price, true)) {
          LS.State.addLog("normal", "【" + target.name + "】愿以 " + LS.State.fmtWen(price) + " 转让" + LS.Data.getGradeRule(mm.grade).name + "《" + mm.name + "》手抄卷，可惜你钱钞不足。");
          return false;
        }
        LS.State.addWen(target, price);
        var lr = LS.State.acquireManual(actor, mm, { initPct: 0 });
        LS.State.gainSkill(actor, "shangjia", 2);
        LS.State.addLog("important", "【私下求购】经讨价还价，你付 " + LS.State.fmtWen(price) + " 自【" + target.name + "】手中购得" + LS.Data.getGradeRule(mm.grade).name + "《" + lr.label + "》抄本！");
        return true;
      }
      LS.State.addLog("normal", "【" + target.name + "】拍了拍行囊，表示身上并无多余秘籍奇物可卖。");
      return false;
    },

    hireBodyguard: function (actor, target) {
      if (!actor || !target || !target.alive) return false;
      if (LS.State.isChild(target)) {
        LS.State.addLog("normal", "对方尚是少年孩童，怎堪充任护卫。");
        return false;
      }
      if (target.rankLv >= 3) {
        LS.State.addLog("normal", "【" + target.name + "】身为一方高层人物，岂肯屈尊做人随扈保镖。");
        return false;
      }
      var rel = LS.State.getRel(target, actor.id, actor.name);
      if (rel.hatred >= 20) {
        LS.State.addLog("normal", "【" + target.name + "】对你心怀芥蒂，不肯受雇。");
        return false;
      }
      var pwr = LS.Combat.calcPower(target);
      var fee = Math.max(1800, Math.round(pwr * 42 - rel.favor * 15));
      if (!LS.State.payWen(actor, fee, true)) {
        LS.State.addLog("normal", "雇佣【" + target.name + "】随行护镖一月需酬劳 " + LS.State.fmtWen(fee) + "。");
        return false;
      }
      LS.State.addWen(target, fee);
      actor.bodyguardId = target.id;
      actor.bodyguardUntil = LS.State.current.tick + 30;
      LS.State.adjustRel(target, actor, { favor: 8 });
      LS.State.addLog("important", "【雇佣护镖】你付酬 " + LS.State.fmtWen(fee) + " 聘请【" + target.name + "】（战力 " + pwr + "）随行护卫 30 日，押货遇袭时将出手助拳！");
      return true;
    },

    buyCourtRank: function (actor) {
      var fac = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
      if (!fac || fac.line !== "court") {
        var courtFacs = LS.State.current.factions.filter(function (f) { return f.line === "court"; });
        fac = courtFacs.length ? courtFacs[0] : LS.State.current.factions[0];
      }
      // v2.1.2 捐官补齐身家案底审查：杜绝刺字犯与通缉叛徒在清官眼皮底下花钱直接穿官服
      var hasTattoo = Array.isArray(actor.tattoos) && actor.tattoos.indexOf("黥面罪徒") !== -1;
      if (hasTattoo) {
        if (actor.isPlayer) LS.State.addLog("combat", "【黥面拒捐】你颊上刺有显眼的【黥面罪徒】官印，纵使拿银子开路也穿不得朝廷官服（须先赴洛州暗渠寻邪医刮骨销印）！");
        return false;
      }
      var isExpelled = Array.isArray(actor.expelledFactions) && actor.expelledFactions.indexOf(fac.id) !== -1;
      var hasBounty = (actor.bounty || 0) >= 3;
      var corruptGov = LS.World.isCorruptGovernor && LS.World.isCorruptGovernor();
      var cost = 25000;
      if (isExpelled || hasBounty) {
        if (!corruptGov) {
          if (actor.isPlayer) LS.State.addLog("combat", "【吏房严拒】当任镇守使治军严整，查出你身负海捕通缉或叛籍案底，当场将捐官银票退回并喝令逐客！");
          return false;
        }
        cost = 48000;
      }
      if (!LS.State.payWen(actor, cost, true)) {
        if (actor.isPlayer) LS.State.addLog("normal", "打点州府关节捐官晋职需孝敬银 " + LS.State.fmtWen(cost) + (cost > 25000 ? "（含贪官抹除案底黑钱）" : "") + "。");
        return false;
      }
      if (isExpelled) {
        actor.expelledFactions = actor.expelledFactions.filter(function (fid) { return fid !== fac.id; });
      }
      if (hasBounty) actor.bounty = 0;
      if (actor.factionId !== fac.id) {
        actor.factionId = fac.id;
        actor.rankLv = 0;
        actor.monthDutyDays = 0;
      }
      if (corruptGov && cost > 25000 && fac.leaderId) {
        var gLead = LS.State.findActor(fac.leaderId);
        if (gLead && gLead.alive) LS.State.addWen(gLead, 18000);
        LS.State.addFactionWen(fac, cost - 18000);
      } else {
        LS.State.addFactionWen(fac, cost);
      }
      actor.merit += 85;
      actor.contrib = (actor.contrib || 0) + 85;
      var slotInfo = LS.World.getRankSlotInfo(fac, actor.rankLv + 1);
      if (actor.rankLv < 2 && slotInfo.holders.length < slotInfo.cap) {
        actor.rankLv += 1;
        actor.rank = LS.Data.getRankTitle(fac, actor.rankLv);
      } else {
        actor.rank = LS.Data.getRankTitle(fac, actor.rankLv);
      }
      if (LS.State.deriveOccupationId) actor.occupationId = LS.State.deriveOccupationId(actor);
      LS.State.recordLife(actor, "豪掷" + LS.State.fmtWen(cost) + "于【" + fac.name + "】捐官晋职为「" + actor.rank + "」", { social: 4, discipline: -3 }, true);
      if (actor.isPlayer) LS.State.addLog("important", "【买官捐职】打点州府关节献上 " + LS.State.fmtWen(cost) + "，你在【" + fac.name + "】直接获授「" + actor.rank + "」官身！");
      return true;
    },

    bribeBounty: function (actor) {
      if (!actor.bounty && actor.infamy <= 0) {
        LS.State.addLog("normal", "你身上并无官府通缉或恶名案底。");
        return false;
      }
      var cost = Math.max(2500, Math.round((actor.bounty || 0) * 1200 + (actor.infamy || 0) * 60));
      if (!LS.State.payWen(actor, cost, true)) {
        LS.State.addLog("normal", "上下打点销案需 " + LS.State.fmtWen(cost) + "。");
        return false;
      }
      var govBribe = LS.State.getFaction("gov_luozhou");
      if (govBribe) LS.State.addFactionWen(govBribe, Math.round(cost * 0.6));
      actor.bounty = 0;
      actor.infamy = Math.max(0, actor.infamy - 20);
      LS.State.addLog("important", "【贿赂销案】塞出 " + LS.State.fmtWen(cost) + " 买通胥吏捕头，你的海捕通缉文书已被悄悄撤下。");
      return true;
    },

    recruitTroops: function (actor) {
      var cost = 8000;
      if (!LS.State.payWen(actor, cost, true)) {
        LS.State.addLog("normal", "招募 5 名流民私兵需安家甲械钱 " + LS.State.fmtWen(cost) + "。");
        return false;
      }
      actor.troops = (actor.troops || 0) + 5;
      if (actor.factionId) {
        var fac = LS.State.getFaction(actor.factionId);
        if (fac) fac.power += 10;
      }
      LS.State.gainSkill(actor, "tongyu", 2);
      LS.State.addLog("important", "【蓄养私兵】耗资 " + LS.State.fmtWen(cost) + " 招募 5 名悍卒部曲（当前私兵 " + actor.troops + " 人，每月需付月饷 " + LS.State.fmtWen(actor.troops * 600) + "）！");
      return true;
    },

    expiateKarma: function (player) {
      var cost = 4500;
      if (!LS.State.payWen(player, cost, true)) {
        LS.State.addLog("normal", "斋僧赈济设坛需香油善款 " + LS.State.fmtWen(cost) + "。");
        return false;
      }
      player.infamy = Math.max(0, player.infamy - 25);
      player.fame += 10;
      player.hidden.karma = Math.max(0, player.hidden.karma - 28);
      player.hidden.sensitivity = Math.max(10, player.hidden.sensitivity - 16);
      player.hidden.luck = LS.State.clamp(player.hidden.luck + 4, 1, 100);
      LS.State.recordLife(player, "散财" + LS.State.fmtWen(cost) + "设粥棚赈济流民，涤荡血煞恶名", { kindness: 5, sensitivity: -8 }, true);
      LS.State.addLog("important", "【斋醮赈济】你散钱 " + LS.State.fmtWen(cost) + " 设粥棚施粮、延请高僧超度亡魂，坊间恶名消减，心头血煞亦随之涤荡一轻。");
      return true;
    },

    // v2.1.0 暗渠鬼市邪医「刮骨易容」（挨一刀头部重创，洗除【黥面罪徒】官府刺字）
    removeTattooByDarkDoctor: function (actor) {
      if (!actor || !actor.alive) return false;
      if (!Array.isArray(actor.tattoos) || actor.tattoos.indexOf("黥面罪徒") === -1) {
        if (actor.isPlayer) LS.State.addLog("normal", "你面上清白并无官府刺配墨印，何须受那刮骨剥皮之苦。");
        return false;
      }
      if (!(actor.x === 0 && actor.y === 0 && actor.z === -1)) {
        if (actor.isPlayer) LS.State.addLog("normal", "唯有潜入 (0,0,-1) 洛州城底暗渠鬼市，方寻得着敢替逃犯刮骨销印的鬼手邪医。");
        return false;
      }
      var cost = 6800;
      if (!LS.State.payWen(actor, cost, true)) {
        if (actor.isPlayer) LS.State.addLog("normal", "暗渠邪医开价 " + LS.State.fmtWen(cost) + " 方肯动刀易容，盘缠不足。");
        return false;
      }
      var jqFac = LS.State.getFaction("sect_jieqing");
      if (jqFac) LS.State.addFactionWen(jqFac, Math.round(cost * 0.25));
      actor.tattoos = actor.tattoos.filter(function (t) { return t !== "黥面罪徒"; });
      LS.Combat.inflictWound(actor, LS.Data.BODY_PARTS[0], 26, 6, null);
      if (actor.alive) {
        LS.State.recordLife(actor, "于洛州暗渠鬼市忍痛让邪医刮皮销骨，洗去面上【黥面罪徒】刺字", { explore: 2 }, true);
        if (LS.Events && LS.Events.refreshResultTraits) LS.Events.refreshResultTraits(actor);
        if (actor.isPlayer) {
          LS.State.addLog("important", "【刮骨易容】花费 " + LS.State.fmtWen(cost) + "，暗渠邪医以寒刃生生剜去你颊上刺字敷以秘药（头部外伤+26），【黥面罪徒】罪印终告洗除！");
        }
      }
      return true;
    }
  });

  // =========================================================================
  // 洛州四方奇珍拍卖会 & 暗渠鬼市暗拍（每10日一轮，NPC真实财力同台竞价）
  // =========================================================================
  LS.extend(LS.Events.Auction, {
    openNewSession: function (isBlack, silent) {
      var s = LS.State.current;
      if (!s) return;
      var dark = isBlack !== undefined ? !!isBlack : (s.month % 2 === 0 && Math.random() < 0.35);
      var hostCities = dark
        ? [{ x: 0, y: 0, z: -1, title: "洛州暗渠·鬼市暗拍" }, { x: 4, y: 3, z: 0, title: "万金总号·秘宝夜拍" }]
        : [{ x: 0, y: 0, z: 0, title: "洛州镇守府·官牙雅拍" }, { x: 4, y: 3, z: 0, title: "万金总号·万商雅拍" }, { x: 3, y: -3, z: 0, title: "南津盐渡·江淮商拍" }];
      var venue = LS.State.pick(hostCities);
      if (venue.z < 0) {
        var un = LS.World.getSparseNode(venue.x, venue.y, venue.z, true);
        un.unlockedZ = true;
      }

      var lots = [];
      var seq = 1;

      var highManuals = LS.Data.MANUALS.filter(function (m) { return dark ? m.evil || m.tier >= 2 : m.tier >= 2; });
      var mPick = LS.State.pick(highManuals.length ? highManuals : LS.Data.MANUALS);
      var mStart = Math.round(mPick.price * 0.55);
      lots.push({
        id: "lot_" + s.tick + "_" + (seq++),
        kind: "manual",
        refId: mPick.id,
        name: "《" + mPick.name + "》全本真迹",
        originDesc: dark ? "摸金客自前朝荒冢秘窟盗出之血迹孤本" : "没落世家典当抵债之家传秘谱",
        startWen: mStart,
        bidWen: mStart,
        stepWen: Math.max(500, Math.round(mStart * 0.15)),
        bidderId: null,
        bidderName: "暂无举牌",
        sellerId: null,
        sellerName: "商行征集"
      });

      var useArmor = Math.random() < 0.4;
      if (useArmor) {
        var aPool = LS.Data.ARMORS.filter(function (a) { return a.tier >= 2; });
        var aPick = LS.State.pick(aPool);
        var aStart = Math.round(aPick.price * 0.6);
        lots.push({
          id: "lot_" + s.tick + "_" + (seq++),
          kind: "armor",
          refId: aPick.id,
          bonus: aPick.def + LS.State.randInt(2, 6),
          name: "名匠【" + aPick.name + "】",
          originDesc: "边关败落将门流出的护身重宝",
          startWen: aStart,
          bidWen: aStart,
          stepWen: Math.max(400, Math.round(aStart * 0.15)),
          bidderId: null,
          bidderName: "暂无举牌",
          sellerId: null,
          sellerName: "商行征集"
        });
      } else {
        var wPool = LS.Data.WEAPONS.filter(function (w) { return w.tier >= 2; });
        var wPick = LS.State.pick(wPool);
        var wStart = Math.round(wPick.price * 0.6);
        lots.push({
          id: "lot_" + s.tick + "_" + (seq++),
          kind: "weapon",
          refId: wPick.id,
          bonus: wPick.power + LS.State.randInt(2, 6),
          name: "百炼【" + wPick.name + "】",
          originDesc: "塞外炉火名匠耗时半载淬炼出炉",
          startWen: wStart,
          bidWen: wStart,
          stepWen: Math.max(400, Math.round(wStart * 0.15)),
          bidderId: null,
          bidderName: "暂无举牌",
          sellerId: null,
          sellerName: "商行征集"
        });
      }

      var packItem = dark ? "venom" : LS.State.pick(["neidan", "detox", "ore", "herb"]);
      var iMeta = LS.Data.getItemMeta(packItem);
      var packCnt = (packItem === "ore" || packItem === "herb") ? 3 : 2;
      var iStart = Math.round(iMeta.price * packCnt * 0.65);
      lots.push({
        id: "lot_" + s.tick + "_" + (seq++),
        kind: "item",
        refId: packItem,
        count: packCnt,
        name: "【" + iMeta.name + " ×" + packCnt + "】木匣",
        originDesc: dark ? "南疆诡道药师私下寄售之违禁奇物" : "深山老药农采掘封蜡之珍品",
        startWen: iStart,
        bidWen: iStart,
        stepWen: Math.max(250, Math.round(iStart * 0.15)),
        bidderId: null,
        bidderName: "暂无举牌",
        sellerId: null,
        sellerName: "商行征集"
      });

      // 接入充公无主铺面红契（入官牙雅拍）与州狱证物房贪墨私吞神兵/秘籍（入暗渠鬼市暗拍）
      if (Array.isArray(s.seizedMarketPool) && s.seizedMarketPool.length > 0) {
        var remainPool = [];
        for (var pi = 0; pi < s.seizedMarketPool.length; pi++) {
          var sLot = s.seizedMarketPool[pi];
          var matchVenue = dark ? !!sLot.isBlackOnly : !sLot.isBlackOnly;
          if (matchVenue && lots.length < 6) {
            lots.unshift(sLot);
          } else {
            remainPool.push(sLot);
          }
        }
        s.seizedMarketPool = remainPool;
      }

      s.auction = {
        id: "auc_" + s.tick,
        title: venue.title,
        isBlack: dark,
        x: venue.x,
        y: venue.y,
        z: venue.z,
        endTick: s.tick + 8,
        lots: lots
      };

      this.runNpcBiddingRound(true);

      if (!silent) {
        LS.State.addLog(
          "world",
          "【雅拍开槌】" + venue.title + "于坐标 (" + venue.x + "," + venue.y + "," + venue.z + ") 挂牌开拍（共 " +
          lots.length + " 件奇珍，8日后落槌定音，可在中栏下方「敛财 -> 奇珍拍卖」席位参拍或寄售）！"
        );
      }
    },

    runNpcBiddingRound: function (quiet) {
      var s = LS.State.current;
      if (!s || !s.auction || !s.auction.lots.length) return;
      var richNpcs = s.npcs.filter(function (n) {
        return n.alive && !LS.State.isChild(n) && LS.State.getTotalWen(n) >= 3500;
      });
      if (!richNpcs.length) return;

      s.auction.lots.forEach(function (lot) {
        if (Math.random() > 0.45) return;
        var cand = LS.State.pick(richNpcs);
        if (cand.id === lot.bidderId || cand.id === lot.sellerId) return;
        var budget = LS.State.getTotalWen(cand);
        var nextBid = lot.bidderId ? (lot.bidWen + lot.stepWen) : lot.startWen;
        var maxWilling = lot.startWen * (cand.hidden.discipline <= 35 ? 2.6 : 1.95);
        if (lot.kind === "item" && (lot.refId === "neidan" || lot.refId === "detox") &&
            (LS.State.totalWounds(cand).sum >= 30 || LS.State.totalPoisons(cand) >= 20)) {
          maxWilling = lot.startWen * 3.2;
        }
        if (lot.kind === "deed") {
          maxWilling = lot.startWen * 2.15;
          if (cand.factionId === "sect_shaolin" || cand.roleTag === "四方行商") return;
        }
        if (budget >= nextBid + (lot.kind === "deed" ? 3000 : 800) && nextBid <= maxWilling) {
          lot.previousBidderId = lot.bidderId;
          lot.bidWen = nextBid;
          lot.bidderId = cand.id;
          lot.bidderName = cand.name;
          if (!quiet && lot.previousBidderId === s.player.id) {
            LS.State.addLog("important", "【拍场竞价】【" + cand.name + "】举牌加价至 " + LS.State.fmtWen(nextBid) + "，压过了你对" + lot.name + "的出价！");
          }
        }
      });
    },

    playerBid: function (lotId, multStep) {
      var s = LS.State.current;
      var p = s.player;
      if (!s || !s.auction || !p || !p.alive) return false;
      var auc = s.auction;
      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var canRemote = (t.hasMarket && p.z === 0 && !auc.isBlack) || (p.x === auc.x && p.y === auc.y && p.z === auc.z);
      if (!canRemote) {
        LS.State.addLog("normal", auc.isBlack
          ? ("鬼市暗拍规矩森严，须亲赴 (" + auc.x + "," + auc.y + "," + auc.z + ") 现场方可举牌！")
          : "须身处有四方商行分号的城镇驿道，方可凭银票传讯举牌参拍。");
        return false;
      }
      var lot = auc.lots.filter(function (l) { return l.id === lotId; })[0];
      if (!lot) return false;
      if (lot.sellerId === p.id) {
        LS.State.addLog("normal", "这是你自己委托商行寄拍之物，不可自买自抬。");
        return false;
      }
      var step = lot.stepWen * (multStep || 1);
      var nextBid = lot.bidderId ? (lot.bidWen + step) : lot.startWen;
      if (LS.State.getTotalWen(p) < nextBid) {
        LS.State.addLog("normal", "你的随身现钱与钱庄银票合计不足 " + LS.State.fmtWen(nextBid) + "，商行验资未过。");
        return false;
      }
      lot.previousBidderId = lot.bidderId;
      lot.bidWen = nextBid;
      lot.bidderId = p.id;
      lot.bidderName = p.name;
      LS.State.addLog("normal", "【举牌叫价】你对" + lot.name + "举牌出价 " + LS.State.fmtWen(nextBid) + "（落槌前请备足钱钞，若落槌时不足将视作违约流拍）！");
      return true;
    },

    consignItem: function (actor, itemId) {
      var s = LS.State.current;
      if (!s || !s.auction) {
        LS.State.addLog("normal", "当前暂无正在征集拍品的商行雅拍。");
        return false;
      }
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket) {
        LS.State.addLog("normal", "须身处城镇坊市商行方可办理珍品寄拍。");
        return false;
      }
      var meta = LS.Data.getItemMeta(itemId);
      if (!meta || meta.price < 600) {
        LS.State.addLog("normal", "商行雅拍门槛颇高，寻常廉价杂物不予收拍（仅收灵药、玄铁、名贵丹药或违禁奇毒）。");
        return false;
      }
      if (s.auction.lots.length >= 6) {
        LS.State.addLog("normal", "本期雅拍席位拍品已满，请待下期开槌。");
        return false;
      }
      if (!LS.State.consumeItem(actor, itemId, 1)) return false;
      var startW = Math.round(meta.price * 0.85);
      s.auction.lots.push({
        id: "lot_p_" + s.tick + "_" + LS.State.randInt(10, 99),
        kind: "item",
        refId: itemId,
        count: 1,
        name: "寄拍【" + meta.name + " ×1】",
        originDesc: "江湖客【" + actor.name + "】委托上拍之珍藏",
        startWen: startW,
        bidWen: startW,
        stepWen: Math.max(150, Math.round(startW * 0.18)),
        bidderId: null,
        bidderName: "暂无举牌",
        sellerId: actor.id,
        sellerName: actor.name
      });
      LS.State.addLog("important", "【委托寄拍】你已将【" + meta.name + "】送交商行雅拍（起拍价 " + LS.State.fmtWen(startW) + "，成交后商行抽佣 8%，流拍则原物退回）。");
      return true;
    },

    consignWeapon: function (actor) {
      var s = LS.State.current;
      if (!s || !s.auction) return false;
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket) {
        LS.State.addLog("normal", "须在城镇坊市商行方可寄拍兵刃。");
        return false;
      }
      var wMeta = LS.Data.getWeaponMeta(actor.weaponId);
      if (!wMeta || actor.weaponId === "w_dagger" || (wMeta.price < 1500 && (actor.weaponBonus || 0) < 12)) {
        LS.State.addLog("normal", "随身仅是粗铁凡兵，上不得雅拍台面。");
        return false;
      }
      if (s.auction.lots.length >= 6) {
        LS.State.addLog("normal", "本期拍品已满。");
        return false;
      }
      var oldName = actor.weaponName;
      var oldBonus = actor.weaponBonus || wMeta.power;
      var estVal = Math.max(wMeta.price, oldBonus * 750);
      var startW = Math.round(estVal * 0.75);

      LS.State.equipWeapon(actor, "w_dagger");

      s.auction.lots.push({
        id: "lot_pw_" + s.tick + "_" + LS.State.randInt(10, 99),
        kind: "weapon",
        refId: wMeta.id,
        bonus: oldBonus,
        customName: oldName,
        name: "寄拍名兵【" + oldName + "(+" + oldBonus + ")】",
        originDesc: "【" + actor.name + "】解佩寄售之随身利器",
        startWen: startW,
        bidWen: startW,
        stepWen: Math.max(300, Math.round(startW * 0.18)),
        bidderId: null,
        bidderName: "暂无举牌",
        sellerId: actor.id,
        sellerName: actor.name
      });
      LS.State.addLog("important", "【解兵寄拍】你将佩兵【" + oldName + "】送入雅拍（起拍价 " + LS.State.fmtWen(startW) + "），暂换粗铁短刃防身。");
      return true;
    },

    deliverLot: function (winner, lot) {
      if (!winner || !winner.alive) return;
      if (lot.kind === "manual") {
        var mm = LS.Data.getManualMeta(lot.refId);
        if (mm) LS.State.acquireManual(winner, mm, { initPct: 0 });
      } else if (lot.kind === "weapon") {
        var wm = LS.Data.getWeaponMeta(lot.refId);
        if (wm) {
          LS.State.tryAutoEquipWeapon(winner, wm, lot.customName || wm.name, lot.bonus || wm.power, { sellIfUnfit: true });
        }
      } else if (lot.kind === "armor") {
        var am = LS.Data.getArmorMeta(lot.refId);
        if (am && (lot.bonus || am.def) >= (winner.armorBonus || 0)) {
          LS.State.equipArmor(winner, am, am.name, lot.bonus || am.def);
        }
      } else if (lot.kind === "item") {
        LS.State.addItem(winner, lot.refId, lot.count || 1);
      } else if (lot.kind === "deed" && LS.Industry) {
        var ind = LS.Industry.getIndustryById(lot.refId);
        if (ind) {
          if (winner.jobSlotId === ind.id) LS.Industry.resignStaff(winner, true);
          ind.ownerId = winner.id;
          ind.ownerName = winner.name;
          ind.inAuction = false;
          if (!Array.isArray(winner.estates)) winner.estates = [];
          if (winner.estates.indexOf(ind.id) === -1) winner.estates.push(ind.id);
        }
      }
    },

    settleSession: function () {
      var self = this;
      var s = LS.State.current;
      if (!s || !s.auction) return;
      var auc = s.auction;
      var summary = [];

      auc.lots.forEach(function (lot) {
        var buyer = lot.bidderId ? LS.State.findActor(lot.bidderId) : null;
        var seller = lot.sellerId ? LS.State.findActor(lot.sellerId) : null;

        if (buyer && buyer.alive && LS.State.payWen(buyer, lot.bidWen, true)) {
          self.deliverLot(buyer, lot);
          summary.push(lot.name + "由【" + buyer.name + "】以 " + LS.State.fmtWen(lot.bidWen) + " 竞得");

          if (auc.isBlack) {
            var jqAuc = LS.State.getFaction("sect_jieqing");
            if (jqAuc) {
              var darkCut = Math.round(lot.bidWen * 0.06);
              jqAuc.monthlyFlowWen = (jqAuc.monthlyFlowWen || 0) + darkCut;
              LS.State.addFactionWen(jqAuc, darkCut);
            }
          } else {
            var govAuc = LS.State.getFaction("gov_luozhou");
            if (govAuc) LS.State.addFactionWen(govAuc, Math.round(lot.bidWen * 0.04));
          }

          if (seller && seller.alive) {
            var netGain = Math.round(lot.bidWen * 0.92);
            seller.bankWen = (seller.bankWen || 0) + netGain;
            if (seller.isPlayer) {
              LS.State.addLog("important", "【寄拍成交】你寄售的" + lot.name + "由【" + buyer.name + "】以 " + LS.State.fmtWen(lot.bidWen) + " 拍走，扣 8% 佣金后净入 " + LS.State.fmtWen(netGain) + " 已存入你的四方钱庄银票！");
            }
          }

          if (buyer.isPlayer) {
            LS.State.recordLife(buyer, "于" + auc.title + "豪掷" + LS.State.fmtWen(lot.bidWen) + "竞得" + lot.name, { social: 2 }, true);
            LS.State.addLog("important", "【雅拍落槌】恭喜！你以 " + LS.State.fmtWen(lot.bidWen) + " 成功拍下" + lot.name + "，宝物已交付到手！");
            // v2.1.2 拍卖落槌夜巷截杀防瞬移：仅抽同格或邻近1格内未入狱戴枷的闲散恶人
            var isNearbyFreeVillain = function (cand, maxKind) {
              if (!cand || !cand.alive || cand.isPlayer || LS.State.isChild(cand) || cand.prison || cand.cangue || (cand.cangueDays || 0) > 0) return false;
              if (cand.partyLeaderId || cand.roleTag === "四方行商" || cand.jobSlotId) return false;
              var dM = Math.abs(cand.x - buyer.x) + Math.abs(cand.y - buyer.y);
              return dM <= 1 && cand.hidden.kindness <= maxKind;
            };
            var rival = lot.previousBidderId ? LS.State.findActor(lot.previousBidderId) : null;
            if (!isNearbyFreeVillain(rival, 34)) {
              var lurkers = s.npcs.filter(function (n) {
                return isNearbyFreeVillain(n, 26) && LS.Combat.calcPower(n) >= 60;
              });
              rival = lurkers.length ? LS.State.pick(lurkers) : null;
            }
            if (rival && lot.bidWen >= 5000 && Math.random() < 0.45) {
              rival.x = buyer.x; rival.y = buyer.y; rival.z = buyer.z;
              LS.Events.pushUrgent({
                type: "auction_ambush",
                npcId: rival.id,
                lotName: lot.name,
                title: "雅拍散场夜巷杀机：【" + rival.name + "】尾随截杀夺宝！",
                desc: "你在拍场一掷千金竞得" + lot.name + "惹来贪婪恶狼，竞拍失利的【" + rival.name + "】（战力 " + LS.Combat.calcPower(rival) + "）蒙面堵在暗巷口欲黑吃黑！",
                options: ["拔刃护宝迎战", "施展轻功翻墙甩脱"]
              });
            }
          }
        } else {
          if (lot.kind === "deed" && LS.Industry) {
            var uInd = LS.Industry.getIndustryById(lot.refId);
            if (uInd) {
              uInd.inAuction = false;
              uInd.ownerId = null;
              uInd.ownerName = "官府牙行";
            }
          }
          if (seller && seller.alive) {
            self.deliverLot(seller, lot);
            if (seller.isPlayer) {
              LS.State.addLog("normal", "【寄拍流拍】你寄售的" + lot.name + "无人应价（或买主违约），商行已将原物退回。");
            }
          }
        }
      });

      if (summary.length) {
        LS.State.addLog("world", "【" + auc.title + "落槌】本期成交：" + summary.join("；") + "。");
      }
      s.auction = null;
    },

    tickDaily: function () {
      var s = LS.State.current;
      if (!s) return;
      if (!s.auction) {
        if (s.tick % 10 === 1) {
          this.openNewSession(undefined, false);
        }
        return;
      }
      if (s.tick >= s.auction.endTick) {
        this.settleSession();
      } else {
        this.runNpcBiddingRound(false);
      }
    }
  });
})(window.LS = window.LS || {});
