(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};
  LS.Events.Economy = LS.Events.Economy || {};
  LS.Events.Auction = LS.Events.Auction || {};

  // =========================================================================
  // 核心经济消费出口（医馆丹药、茶肆寻仇与结交、九品铁铺与三路开炉检定、名匠神兵出世、捐官销案）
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

    // v2.1.6 医馆武道进补消金池：【培元固本汤】(3600文·15日经验×1.25) 与 【通玄破障散】(8800文·满槽待破阶+35%积淀)
    buyClinicTonic: function (actor, tonicId, targetSkillId, silent) {
      var s = LS.State.current;
      if (!s || !actor || !actor.alive || actor.prison) return false;
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket || actor.z !== 0) {
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "须在五大商埠医馆方可配制名贵药膳灵散。");
        return false;
      }
      var baihua = LS.State.getFaction("sect_baihua");
      if (tonicId === "peiyuan") {
        if ((actor.tonicUntilTick || 0) >= s.tick + 4) {
          if (actor.isPlayer && !silent) LS.State.addLog("normal", "你体内【培元固本汤】药力尚充盈（余 " + (actor.tonicUntilTick - s.tick) + " 日），无需重复进补。");
          return false;
        }
        var pCost = 3600;
        if (!LS.State.payWen(actor, pCost, true)) {
          if (actor.isPlayer && !silent) LS.State.addLog("normal", "配制【培元固本汤】需银 " + LS.State.fmtWen(pCost) + "（支持银票），囊中不足。");
          return false;
        }
        if (baihua) {
          var bhCut1 = Math.round(pCost * 0.25);
          baihua.monthlyFlowWen = (baihua.monthlyFlowWen || 0) + bhCut1;
          LS.State.addFactionWen(baihua, bhCut1);
        }
        actor.tonicUntilTick = s.tick + 15;
        actor.stamina = Math.min(100, (actor.stamina || 50) + 18);
        actor.wounds.torso.int = Math.max(0, (actor.wounds.torso.int || 0) - 6);
        if (actor.isPlayer && !silent) {
          LS.State.addLog("martial", "【药膳进补】耗资 " + LS.State.fmtWen(pCost) + " 饮下名医熬制的【培元固本汤】，丹田暖流充盈（未来 15 日武学演武与内功修习经验 ×1.25）！");
        }
        return true;
      }
      if (tonicId === "poxuan") {
        if (!actor.poxuanCd) actor.poxuanCd = {};
        var gateCands = Object.keys(actor.skills || {}).filter(function (sid) {
          return LS.State.isAtBreakGate(actor, sid) && (actor.poxuanCd[sid] || 0) <= s.tick;
        });
        var chosenSid = (targetSkillId && gateCands.indexOf(targetSkillId) !== -1) ? targetSkillId : (gateCands[0] || null);
        if (!chosenSid) {
          if (actor.isPlayer && !silent) {
            LS.State.addLog("normal", "当前并无满槽待破阶（或已过15日散药期）的武艺/百工可借【通玄破障散】催动。");
          }
          return false;
        }
        var xCost = 8800;
        if (!LS.State.payWen(actor, xCost, true)) {
          if (actor.isPlayer && !silent) LS.State.addLog("normal", "求购【通玄破障散】需银 " + LS.State.fmtWen(xCost) + "（支持银票），囊中不足。");
          return false;
        }
        if (baihua) {
          var bhCut2 = Math.round(xCost * 0.25);
          baihua.monthlyFlowWen = (baihua.monthlyFlowWen || 0) + bhCut2;
          LS.State.addFactionWen(baihua, bhCut2);
        }
        actor.poxuanCd[chosenSid] = s.tick + 15;
        var gateLv = actor.skills[chosenSid].lv;
        var reqE = LS.State.getSkillExpReq(gateLv);
        var addAcc = Math.max(25, Math.round(reqE * 0.35));
        if (!actor.breakAccum) actor.breakAccum = {};
        actor.breakAccum[chosenSid] = Math.min(reqE * 2, (actor.breakAccum[chosenSid] || 0) + addAcc);
        if (actor.isPlayer && !silent) {
          var bInfo = LS.State.calcBreakthroughProb(actor, chosenSid, "seclusion");
          LS.State.addLog(
            "important",
            "【灵散助破】豪掷 " + LS.State.fmtWen(xCost) + " 服下【通玄破障散】冲击「" + LS.Data.getSkillName(chosenSid) +
            "」" + gateLv + " 级玄关，破境积淀暴增 +" + addAcc + "（当前闭关破阶率升至 " + Math.max(1, Math.round(bInfo.prob * 100)) + "%）！"
          );
        }
        return true;
      }
      return false;
    },

    // v2.1.6 高阶名匠溢价(1.35x)主动向商埠散人悬购闲置【玄铁矿石】，打通跨年神兵出炉实物供应链
    trySmithAcquireLocalOre: function (smith) {
      var s = LS.State.current;
      if (!s || !smith || !smith.alive || smith.isPlayer || smith.prison) return false;
      var dlv = (smith.skills && smith.skills.duanzao) ? smith.skills.duanzao.lv : 0;
      if (dlv < 85 || ((smith.bag && smith.bag.ore) || 0) >= 2) return false;
      var offerWen = Math.round(LS.Data.getItemMeta("ore").price * 1.35);
      if (LS.State.getTotalWen(smith) < Math.max(18000, offerWen + 10000)) return false;

      var sellers = (s.npcs || []).filter(function (n) {
        if (!n || !n.alive || n.prison || n.id === smith.id || !n.bag || (n.bag.ore || 0) < 1) return false;
        if (n.roleTag === "铸兵名匠" || (n.skills && n.skills.duanzao && n.skills.duanzao.lv >= 48)) return false;
        var wm = LS.Data.getWeaponMeta(n.weaponId || "w_dagger");
        if (wm && wm.tier === 3 && (n.weaponBonus || 0) < 36 && n.bag.ore <= 1) return false;
        var nt = LS.World.getTerrainAt(n.x, n.y, n.z);
        return (n.x === smith.x && n.y === smith.y && n.z === 0) || !!(nt && nt.hasMarket && n.z === 0);
      });
      if (!sellers.length) return false;
      sellers.sort(function (a, b) {
        var sa = (a.x === smith.x && a.y === smith.y) ? 1 : 0;
        var sb = (b.x === smith.x && b.y === smith.y) ? 1 : 0;
        return sb - sa;
      });
      var seller = sellers[0];
      if (!LS.State.payWen(smith, offerWen, true)) return false;
      if (!LS.State.consumeItem(seller, "ore", 1)) {
        LS.State.addWen(smith, offerWen);
        return false;
      }
      LS.State.addWen(seller, offerWen);
      LS.State.addItem(smith, "ore", 1);
      return true;
    },

    // v2.1.6 跨世留痕：生成茶肆路人议论前世名宿、自创山门或先人遗兵流转的江湖掌故
    buildPastGenLoreText: function () {
      var s = LS.State.current;
      if (!s || (s.gen || 1) < 2) return "";
      var pool = [];
      var chrons = Array.isArray(s.dynastyChronicles) ? s.dynastyChronicles : [];
      chrons.forEach(function (dc) {
        if (!dc) return;
        if ((dc.fame || 0) >= 50 || (dc.infamy || 0) >= 50 || (dc.power || 0) >= 150 || (dc.bestSkillLv || 0) >= 60) {
          pool.push("白头茶客抚须感叹：「犹记第" + dc.gen + "世那位【" + dc.name + "】，一手" + dc.bestSkillName + "修至" + dc.bestSkillTier + "，当年在" + dc.factionName + "何等风流，惜哉" + dc.age + "岁殁于" + dc.cause + "！」");
        }
      });
      var allAlive = ([s.player].concat(s.npcs || [])).filter(function (a) { return a && a.alive && a.weaponLegacyTag; });
      allAlive.forEach(function (holder) {
        pool.push("邻桌刀客压低嗓音：「听说" + holder.weaponLegacyTag + "【" + holder.weaponName + "(+" + (holder.weaponBonus || 0) + ")】如今落在【" + holder.name + "】腰间，锋芒依旧慑人！」");
      });
      (s.factions || []).forEach(function (fc) {
        if (fc && /^custom_fac_|^player_fac_/.test(fc.id)) {
          var ld = fc.leaderId ? LS.State.findActor(fc.leaderId) : null;
          pool.push("说书先生拍醒惊堂木：「前人开山所立的【" + fc.name + "】历经岁月更迭，如今由" + (ld ? ("【" + ld.name + "】") : "后辈") + "执掌门户，兵威尚存 " + fc.power + "！」");
        }
      });
      return pool.length ? LS.State.pick(pool) : "";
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
      if (actor && actor.isPlayer && LS.Inventory && LS.Inventory.isItemLocked(actor, "item:" + itemId)) {
        if (!silent) {
          var lm = LS.Data.getItemMeta(itemId);
          LS.State.addLog("normal", "【行囊已锁】【" + (lm ? lm.name : itemId) + "】已被你加锁保护，请先解锁后再出售。");
        }
        return false;
      }
      if (!LS.State.consumeItem(actor, itemId, 1)) return false;
      var meta = LS.Data.getItemMeta(itemId);
      var price = Math.max(15, Math.round(meta.price * (0.68 + actor.skills.shangjia.lv * 0.0025)));
      LS.State.addWen(actor, price);
      LS.State.gainSkill(actor, "shangjia", 1);

      // v2.1.5 玄铁实物守恒流转：商埠售出的【玄铁矿石】优先由当世高阶铁匠实付铜钱收购入囊，供后续「神兵出世」真实消耗
      var s = LS.State.current;
      if (itemId === "ore" && s && Array.isArray(s.npcs)) {
        var smithBuyers = s.npcs.filter(function (n) {
          return n && n.alive && !n.prison && n.id !== actor.id &&
            (n.roleTag === "铸兵名匠" || (n.skills && n.skills.duanzao && n.skills.duanzao.lv >= 80)) &&
            ((n.bag && n.bag.ore) || 0) < 3 && LS.State.getTotalWen(n) >= price + 6000;
        });
        if (smithBuyers.length > 0) {
          smithBuyers.sort(function (a, b) {
            var localA = (a.x === actor.x && a.y === actor.y) ? 1 : 0;
            var localB = (b.x === actor.x && b.y === actor.y) ? 1 : 0;
            if (localA !== localB) return localB - localA;
            return (b.skills.duanzao.lv || 0) - (a.skills.duanzao.lv || 0);
          });
          var buyerSmith = smithBuyers[0];
          if (LS.State.payWen(buyerSmith, price, true)) {
            LS.State.addItem(buyerSmith, "ore", 1);
          }
        }
      }

      if (actor.isPlayer && !silent) {
        LS.State.addLog("normal", "售出【" + meta.name + " ×1】，得钱 " + LS.State.fmtWen(price) + "。");
      }
      return true;
    },

    // v2.1.4 异格飞鸽问讯（至亲/同门 30文）与茶肆/驿站眼线定向打听行踪
    canUsePigeonWith: function (actor, target) {
      if (!actor || !target || !target.alive || actor.id === target.id) return false;
      if (actor.factionId && actor.factionId === target.factionId) return true;
      var rA = LS.State.getRel(actor, target.id, target.name);
      var rB = LS.State.getRel(target, actor.id, actor.name);
      if ((rA.hatred || 0) >= 25 || (rB.hatred || 0) >= 25) return false;
      return /义亲|结义|伴侣|师徒|亲子|义子|义父|生父|生母/.test((rA.title || "") + "|" + (rB.title || "")) ||
        ((rA.favor || 0) >= 60 && (rB.favor || 0) >= 55);
    },

    pigeonAskLocation: function (actor, target) {
      if (!actor || !target || !target.alive) return false;
      if (!this.canUsePigeonWith(actor, target)) {
        if (actor.isPlayer) LS.State.addLog("normal", "你与【" + target.name + "】尚无师徒、结义、伴侣或同门之谊，不便飞鸽传书问讯。");
        return false;
      }
      var fee = 30;
      if (!LS.State.payWen(actor, fee, true)) {
        if (actor.isPlayer) LS.State.addLog("normal", "托驿站信鸽传书需脚力钱 30文。");
        return false;
      }
      var s = LS.State.current;
      var r1 = LS.State.ensureRel(actor, target.id, target.name);
      var r2 = LS.State.ensureRel(target, actor.id, actor.name);
      r1.lastTick = s ? s.tick : 1;
      r2.lastTick = s ? s.tick : 1;
      LS.State.recordIntelLoc(actor, target, "飞鸽回信");
      var locStr = target.prison
        ? "身陷 (0,0,0)【洛州州狱】羁押"
        : ("正在 (" + target.x + "," + target.y + "," + target.z + ") · " + LS.World.getZoneTitle(target.x, target.y, target.z));
      if (actor.isPlayer) {
        LS.State.addLog("important", "【飞鸽回音】耗 30文 传书问候，【" + target.name + "】回信报平安：眼下" + locStr + "（旧情已保鲜）。");
      }
      return true;
    },

    calcInquireLocationFee: function (target) {
      if (!target) return 600;
      var base = 450 + (target.rankLv >= 3 ? 250 : 0) + (target.z < 0 && !target.prison ? 350 : 0);
      var repDisc = Math.min(220, Math.round(((target.fame || 0) + (target.infamy || 0)) * 1.2));
      return LS.State.clamp(base - repDisc, 300, 1200);
    },

    inquirePersonLocation: function (actor, target) {
      if (!actor || !target || !target.alive) return false;
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      var atInfoSpot = (actor.z === 0 && (t.hasMarket || t.hasPostStation)) || (actor.x === 0 && actor.y === 0 && actor.z === -1);
      if (!atInfoSpot) {
        if (actor.isPlayer) LS.State.addLog("normal", "荒郊野岭无处打听人踪，须在五大商埠茶肆、官道驿站或城底鬼市方可寻眼线打听！");
        return false;
      }
      var fee = this.calcInquireLocationFee(target);
      if (!LS.State.payWen(actor, fee, true)) {
        if (actor.isPlayer) LS.State.addLog("normal", "向茶博士/眼线打听【" + target.name + "】下落需茶水钱 " + LS.State.fmtWen(fee) + "。");
        return false;
      }
      if (!target.prison && target.z < 0 && (target.skills.qinggong.lv || 0) >= 75) {
        var chk = LS.Events.rollCheck(actor, 60 + Math.round((actor.skills.koucai.lv || 0) * 0.35), Math.round(target.skills.qinggong.lv * 0.65 + 22), "眼线追索隐匿行迹");
        if (!chk.ok) {
          if (actor.isPlayer) {
            LS.State.addLog("normal", "【行踪诡秘】眼线收下 " + LS.State.fmtWen(fee) + " 探查半晌，只查得【" + target.name + "】身法高绝，似潜匿于某处地底暗渠或幽窟之中，未能锁死确切落脚点。", chk.tag);
          }
          return false;
        }
      }
      LS.State.recordIntelLoc(actor, target, "茶肆眼线");
      var nearHub = LS.World.findNearestMarket(target.x, target.y);
      var nearLm = LS.Data.LANDMARKS && LS.Data.LANDMARKS[nearHub.x + "," + nearHub.y];
      var areaHint = target.prison
        ? "正被关押于 (0,0,0)【洛州州狱】"
        : ("近日落脚于坐标 (" + target.x + ", " + target.y + ", " + target.z + ") · " + LS.World.getZoneTitle(target.x, target.y, target.z) + (nearLm && (nearHub.x !== target.x || nearHub.y !== target.y) ? ("（邻近" + nearLm.name + "）") : ""));
      if (actor.isPlayer) {
        LS.State.addLog("important", "【眼线寻踪】花 " + LS.State.fmtWen(fee) + " 向茶肆眼线打听得悉：【" + target.name + "】（" + target.rank + "）" + areaHint + "！");
      }
      return true;
    },

    // v2.1.3 茶肆瘦身：删去真矿/墓与遗冢全图扫描，保留追查仇家行踪并同步写入探知缓存
    buyIntel: function (actor, intelType) {
      if (intelType !== "enemy") {
        if (actor.isPlayer) {
          LS.State.addLog("normal", "茶肆酒博士摇头道：「深山矿脉与前辈遗冢全凭机缘勘测或山客奇遇，小店只替客官留心江湖仇家的落脚风声。」");
        }
        return false;
      }
      var cost = 1500;
      if (LS.State.getTotalWen(actor) < cost) {
        LS.State.addLog("normal", "买消息的茶钱不足（需 " + LS.State.fmtWen(cost) + "）。");
        return false;
      }
      var s = LS.State.current;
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
        LS.State.recordIntelLoc(actor, en, "茶肆仇踪");
        var nearHub = LS.World.findNearestMarket(en.x, en.y);
        var nearLm = LS.Data.LANDMARKS && LS.Data.LANDMARKS[nearHub.x + "," + nearHub.y];
        var areaHint = en.prison
          ? "已被官府锁入 (0,0,0)【洛州州狱】"
          : ("近日现身于坐标 (" + en.x + ", " + en.y + ", " + en.z + ")" + (nearLm ? ("（毗邻" + nearLm.name + "）") : ""));
        LS.State.addLog("important", "【茶肆眼线·仇踪】耗资 " + LS.State.fmtWen(cost) + " 查得消息：仇家【" + en.name + "】（" + en.rank + "）" + areaHint + "！");
      }
      return true;
    },

    teahouseMingle: function (actor) {
      var s = LS.State.current;
      if (!s || !actor || !actor.alive) return false;
      if ((actor.stamina || 0) < 6) {
        if (actor.isPlayer) LS.State.addLog("normal", "你眼下神思疲惫，不妨先歇息养神再来茶肆会友。");
        return false;
      }
      var peers = s.npcs.filter(function (n) {
        if (!n.alive || n.prison || LS.State.isChild(n) || n.id === actor.id) return false;
        if (n.x !== actor.x || n.y !== actor.y || n.z !== actor.z) return false;
        var r = actor.relLedger && actor.relLedger[n.id];
        return !r || (r.hatred || 0) < 35;
      });
      var usedWine = LS.State.consumeItem(actor, "wine", 1);
      var teaCost = peers.length > 0 ? 80 : 25;
      if (!usedWine && !LS.State.payWen(actor, teaCost, true)) {
        if (actor.isPlayer) LS.State.addLog("normal", "茶钱不足（需 " + LS.State.fmtWen(teaCost) + " 或随身带酒）。");
        return false;
      }
      actor.stamina = Math.max(0, actor.stamina - 6);
      var pastLore = (s.gen >= 2 && Math.random() < 0.35 && this.buildPastGenLoreText) ? this.buildPastGenLoreText() : "";
      if (peers.length > 0) {
        var target = LS.State.pick(peers);
        this.npcBefriend(actor, target);
        if (actor.isPlayer && pastLore) {
          LS.State.addLog("world", "【茶肆掌故】" + pastLore);
        } else if (actor.isPlayer && s.rumors && s.rumors.length > 0 && Math.random() < 0.55) {
          var rm = LS.State.pick(s.rumors.slice(0, 6));
          LS.State.addLog("world", "【邻座茶话】席间茶客低声议论：「" + rm.text + "」");
        }
        return true;
      }
      LS.State.gainSkill(actor, "koucai", 1);
      if (actor.isPlayer) {
        var rText = pastLore
          ? pastLore
          : ((s.rumors && s.rumors.length > 0)
            ? ("掌柜添上一壶热茶，低声聊道：「" + LS.State.pick(s.rumors.slice(0, 6)).text + "」")
            : "今日茶楼清静无人同席，你独饮一壶粗茶歇脚听风。");
        LS.State.addLog(pastLore ? "world" : "normal", (pastLore ? "【茶肆掌故】" : "【茶肆听风】") + rText);
      }
      return true;
    },

    // =========================================================================
    // v2.1.3 铁匠铺当地锻造造诣检索、九品货架解锁与「委托/借炉/自家炉」三路耗材检定开炉
    // =========================================================================
    getLocalSmithContext: function (actor) {
      var s = LS.State.current;
      var x = actor ? actor.x : 0;
      var y = actor ? actor.y : 0;
      var z = actor ? actor.z : 0;
      var t = LS.World.getTerrainAt(x, y, z);
      var inMarket = !!(t && t.hasMarket && z === 0);
      var atSwordFurnace = (x === -4 && y === 4 && z === 0);
      var hasAnvilKit = !!(actor && actor.bag && actor.bag.anvil_kit > 0);

      // 检查玩家/角色是否拥有当地百炼铁坊红契、或受聘为该坊掌炉、或是铸剑山庄门人在本门剑炉
      var localSmithies = (LS.Industry && LS.Industry.getIndustriesAt)
        ? LS.Industry.getIndustriesAt(x, y).filter(function (ind) { return ind.type === "smithy"; })
        : [];
      var ownBigFurnace = false;
      var furnaceTitle = "";
      if (z === 0 && actor) {
        for (var i = 0; i < localSmithies.length; i++) {
          var sm = localSmithies[i];
          if (sm.ownerId === actor.id) {
            ownBigFurnace = true;
            furnaceTitle = "自家【" + sm.name + "】百炼大炉";
            break;
          }
          if (actor.jobSlotId === sm.id && (sm.managerId === actor.id || (Array.isArray(sm.staffIds) && sm.staffIds.indexOf(actor.id) !== -1))) {
            ownBigFurnace = true;
            furnaceTitle = "在职【" + sm.name + "】官炉";
            break;
          }
        }
        if (!ownBigFurnace && atSwordFurnace && actor.factionId === "sect_zhujian") {
          ownBigFurnace = true;
          furnaceTitle = "本门【铸剑山庄·洛州剑炉】";
        }
      }

      // 检索同格在场的最高匠师（名匠、铁坊东家/掌炉、铸剑山庄门人、高锻造散人）
      var bestSmithNpc = null;
      var bestNpcLv = 0;
      if (s && z === 0) {
        var allHere = ([s.player].concat(s.npcs || [])).filter(function (a) {
          return a && a.alive && !a.prison && !a.cangue && (a.cangueDays || 0) <= 0 &&
            (!actor || a.id !== actor.id) && !LS.State.isChild(a) &&
            a.x === x && a.y === y && a.z === 0;
        });
        allHere.forEach(function (a) {
          var dlv = (a.skills && a.skills.duanzao) ? a.skills.duanzao.lv : 0;
          var isProSmith = (a.roleTag === "铸兵名匠" || a.factionId === "sect_zhujian" || dlv >= 24);
          if (isProSmith && dlv > bestNpcLv) {
            bestNpcLv = dlv;
            bestSmithNpc = a;
          }
        });
      }

      // 无具名匠师在场时，商埠普通小铁铺仅有一名凡铁匠徒坐摊（duanzao=18，仅能打卖九~八品凡铁，无法解锁七~六品良兵）
      var townApprenticeLv = atSwordFurnace ? 38 : (inMarket ? 18 : 0);
      var masterDuanzao = Math.max(townApprenticeLv, bestNpcLv);
      var selfDuanzao = (actor && actor.skills && actor.skills.duanzao) ? actor.skills.duanzao.lv : 0;
      var shelfDuanzao = Math.max(masterDuanzao, (inMarket || atSwordFurnace) ? selfDuanzao : 0);

      return {
        inMarket: inMarket,
        atSwordFurnace: atSwordFurnace,
        canRentFurnace: inMarket || atSwordFurnace,
        ownBigFurnace: ownBigFurnace,
        furnaceTitle: furnaceTitle,
        hasAnvilKit: hasAnvilKit,
        bestSmithNpc: bestSmithNpc,
        masterDuanzao: masterDuanzao,
        selfDuanzao: selfDuanzao,
        shelfDuanzao: shelfDuanzao
      };
    },

    buyGear: function (actor, gearId, isArmor) {
      var dis = LS.World.getDisasterAt(actor.x, actor.y);
      var meta = isArmor ? LS.Data.getArmorMeta(gearId) : LS.Data.getWeaponMeta(gearId);
      if (!meta) return false;
      if (meta.smithySold === false) {
        if (actor.isPlayer) {
          LS.State.addLog("normal", "【传世重器不直售】【" + meta.name + "】乃三品以上神兵宝甲，寻常铁铺绝无现货，唯待名匠出炉竞拍或携玄铁重铸！");
        }
        return false;
      }
      var ctx = this.getLocalSmithContext(actor);
      if (!ctx.inMarket && !ctx.atSwordFurnace) {
        if (actor.isPlayer) LS.State.addLog("normal", "此处并无铁匠铺货架可购置兵甲。");
        return false;
      }
      var reqLv = meta.reqDuanzao || 0;
      if (ctx.shelfDuanzao < reqLv) {
        if (actor.isPlayer) {
          LS.State.addLog("normal", "【匠艺未达】本地坐镇铁匠最高锻造仅 " + ctx.shelfDuanzao + " 级，尚无力开炉打造【" + meta.name + "】（需当地匠师或自身锻造 ≥ " + reqLv + "）。");
        }
        return false;
      }
      if ((isArmor && actor.armorId === meta.id) || (!isArmor && actor.weaponId === meta.id)) {
        if (actor.isPlayer) LS.State.addLog("normal", "你身上已装备着【" + meta.name + "】。");
        return false;
      }
      var rawPrice = Math.round(meta.price * (dis ? 1.4 : 1));
      // v2.2.1 玩家购置新兵甲严禁自动折抵吞掉旧装备（旧装备完整卸入行囊 gearBag 保留，后台 NPC 保持折抵精简）
      var isPlayerBagMode = !!(actor.isPlayer && LS.Inventory && LS.Inventory.stashCurrentEquippedToBag);
      var oldMeta = isArmor ? LS.Data.getArmorMeta(actor.armorId) : LS.Data.getWeaponMeta(actor.weaponId);
      var oldDur = isArmor ? (actor.armorDur || 80) : (actor.weaponDur || 80);
      var tradeIn = (!isPlayerBagMode && oldMeta && oldMeta.price > 150)
        ? Math.max(40, Math.round(oldMeta.price * 0.4 * (oldDur / 100)))
        : 0;
      var netCost = Math.max(50, rawPrice - tradeIn);
      if (!LS.State.payWen(actor, netCost, true)) {
        if (actor.isPlayer) {
          LS.State.addLog("normal", "购置【" + meta.name + "】需纹银 " + LS.State.fmtWen(netCost) + "（支持钱庄银票），囊中羞涩。");
        }
        return false;
      }
      if (ctx.bestSmithNpc && ctx.bestSmithNpc.alive) {
        LS.State.addWen(ctx.bestSmithNpc, Math.round(netCost * 0.25));
      }
      var zhujian = LS.State.getFaction("sect_zhujian");
      if (zhujian) {
        var cutZ = Math.round(netCost * 0.18);
        zhujian.monthlyFlowWen = (zhujian.monthlyFlowWen || 0) + cutZ;
        LS.State.addFactionWen(zhujian, cutZ);
      }
      if (isArmor) {
        var stashedA = isPlayerBagMode ? LS.Inventory.stashCurrentEquippedToBag(actor, true) : null;
        LS.State.equipArmor(actor, meta);
        if (actor.isPlayer) {
          LS.State.addLog("important", "【购置护甲】耗资 " + LS.State.fmtWen(netCost) + " 购入并穿戴【" + meta.name + "（防护+" + meta.def + (meta.agiPen ? "，身法-" + meta.agiPen : "") + "）】" + (stashedA ? ("（原【" + stashedA.name + "】已收归行囊）") : "") + "。");
        }
      } else {
        var stashedW = isPlayerBagMode ? LS.Inventory.stashCurrentEquippedToBag(actor, false) : null;
        LS.State.equipWeapon(actor, meta);
        if (actor.isPlayer) {
          LS.State.addLog("important", "【购置兵刃】耗资 " + LS.State.fmtWen(netCost) + " 购入并佩上【" + meta.name + "（" + LS.Data.getSkillName(meta.skill) + "系·威力+" + meta.power + "）】" + (stashedW ? ("（原【" + stashedW.name + "】已收归行囊）") : "") + "。");
        }
      }
      return true;
    },

    repairGear: function (actor) {
      var wLoss = 100 - (actor.weaponDur !== undefined ? actor.weaponDur : 100);
      var aLoss = 100 - (actor.armorDur !== undefined ? actor.armorDur : 100);
      if (wLoss <= 0 && aLoss <= 0) {
        if (actor.isPlayer) LS.State.addLog("normal", "随身兵刃与甲胄完好如初，无需修补。");
        return false;
      }
      var ctx = this.getLocalSmithContext(actor);
      if (!ctx.canRentFurnace && !ctx.ownBigFurnace && !ctx.hasAnvilKit) {
        if (actor.isPlayer) LS.State.addLog("normal", "荒郊野外无铁砧炉火，须返回商埠铁铺或随身备有【行军风箱铁砧】方可修补兵甲。");
        return false;
      }
      var selfRepair = ctx.ownBigFurnace || (!ctx.canRentFurnace && ctx.hasAnvilKit);
      var cost = selfRepair
        ? Math.max(15, Math.round((wLoss + aLoss) * 2))
        : Math.max(40, Math.round((wLoss + aLoss) * 6 - actor.skills.duanzao.lv * 1.5));
      if (!LS.State.payWen(actor, cost, true)) {
        if (actor.isPlayer) LS.State.addLog("normal", "修补打磨兵甲需炭火工料钱 " + LS.State.fmtWen(cost) + "。");
        return false;
      }
      actor.weaponDur = 100;
      actor.armorDur = 100;
      LS.State.gainSkill(actor, "duanzao", 1);
      if (actor.isPlayer) {
        LS.State.addLog("normal", (selfRepair ? "你支起炉砧亲手淬火磨刃，仅耗炭料 " : "花费 ") + LS.State.fmtWen(cost) + (selfRepair ? "" : " 请铁匠重新开刃固甲") + "，随身兵甲耐久恢复至 100%。");
      }
      return true;
    },

    coatWeaponPoison: function (actor) {
      if (actor && actor.isPlayer && LS.Inventory && LS.Inventory.isItemLocked(actor, "item:venom")) {
        LS.State.addLog("normal", "【行囊已锁】【奇毒散包】已加锁，请先解锁后再涂抹兵刃。");
        return false;
      }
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

    // v2.1.5 三路开炉检定 + 兵甲底胚 tier 精锻上限封顶
    forgeGear: function (actor, isArmor, forgeMode) {
      if (!actor || !actor.alive) return false;
      var mode = forgeMode || "master";
      var ctx = this.getLocalSmithContext(actor);
      var curLv = isArmor ? (actor.armorBonus || 0) : (actor.weaponBonus || 0);
      var gearMeta = isArmor ? LS.Data.getArmorMeta(actor.armorId) : LS.Data.getWeaponMeta(actor.weaponId);
      var maxCap = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(gearMeta, isArmor) : 23;
      if (curLv >= maxCap) {
        if (actor.isPlayer) {
          var tierTip = (gearMeta && (gearMeta.tier || 0) < 3)
            ? "（受限于当前底胚胎骨材质，欲求更高锋芒防护须换更高品阶良兵或三品神兵底胚）"
            : "";
          LS.State.addLog("normal", "【胎骨已极】此器已臻本阶底胚炉火极限（+" + curLv + "/" + maxCap + "）" + tierTip + "。");
        }
        return false;
      }

      var usingSmallKitOnly = false;
      if (mode === "master") {
        if (!ctx.canRentFurnace) {
          if (actor.isPlayer) LS.State.addLog("normal", "此处并无铁匠铺可委托代打。");
          return false;
        }
      } else if (mode === "rent") {
        if (!ctx.canRentFurnace) {
          if (actor.isPlayer) LS.State.addLog("normal", "此处并无商埠铁坊或剑炉可供租借开炉。");
          return false;
        }
        if ((actor.stamina || 0) < 16) {
          if (actor.isPlayer) LS.State.addLog("normal", "亲手轮锤开炉至少需体力 ≥ 16。");
          return false;
        }
      } else if (mode === "own") {
        if (!ctx.ownBigFurnace && !ctx.hasAnvilKit) {
          if (actor.isPlayer) LS.State.addLog("normal", "你在本地既无自家【百炼铁坊】或本门剑炉，行囊中也未备【行军风箱铁砧】，无法自起炉火。");
          return false;
        }
        if (!ctx.ownBigFurnace && ctx.hasAnvilKit) {
          usingSmallKitOnly = true;
          if (curLv >= 10) {
            if (actor.isPlayer) {
              LS.State.addLog("normal", "【便携小炉受限】【行军风箱铁砧】火力有限，至多将凡铁粗器锤炼至 +10（八品），更高品阶须借商埠大炉或盘下铁坊红契！");
            }
            return false;
          }
        }
        if ((actor.stamina || 0) < 15) {
          if (actor.isPlayer) LS.State.addLog("normal", "亲手开炉至少需体力 ≥ 15。");
          return false;
        }
      }

      // 材料门槛：<= +14 九~七品初锻仅需铜钱；+15 ~ +23 六~四品百炼深锻需 1担生铁矿炭 或 1块玄铁矿石；>= +24 三~一品重铸必耗玄铁矿石
      var oreLocked = !!(actor.isPlayer && LS.Inventory && LS.Inventory.isItemLocked(actor, "item:ore"));
      var hasOre = !oreLocked && (actor.bag && (actor.bag.ore || 0) > 0);
      var hasIronCargo = (actor.cargo && actor.cargo.g_iron && actor.cargo.g_iron.qty > 0);
      var matType = "none";
      if (curLv >= 24) {
        if (!hasOre) {
          if (actor.isPlayer) LS.State.addLog("normal", "【神兵重铸缺材】欲将兵甲自 +" + curLv + " 推入三～一品神兵之境，非熔入【玄铁矿石 ×1】不可！");
          return false;
        }
        matType = "ore";
      } else if (curLv >= 15) {
        if (!hasIronCargo && !hasOre) {
          if (actor.isPlayer) LS.State.addLog("normal", "【百炼深锻缺材】兵甲已达 +" + curLv + "（六～四品百炼关隘），须备货担【生铁矿炭 ×1担】或行囊【玄铁矿石 ×1】方可继续开炉！");
          return false;
        }
        matType = (curLv >= 21 && hasOre) ? "ore" : (hasIronCargo ? "iron" : "ore");
      } else if (hasOre && curLv >= 12 && mode !== "master") {
        // 允许自锻时提前掺玄铁冲高品，但不强制
        matType = "none";
      }

      // 匠师手艺硬上限检查：凡匠打不出神兵
      var effSmithLv = mode === "master" ? ctx.masterDuanzao : ctx.selfDuanzao;
      var reqSmithForStage = curLv >= 24 ? 80 : (curLv >= 18 ? 50 : (curLv >= 11 ? 24 : 0));
      if (mode === "master" && effSmithLv < reqSmithForStage) {
        if (actor.isPlayer) {
          LS.State.addLog("normal", "【铁匠不敢接活】本地匠师最高锻造仅 " + effSmithLv + " 级，面对 +" + curLv + " 的深锻直摇头（需匠师锻造 ≥ " + reqSmithForStage + "，可赴名匠坐镇之城或亲手苦修锻造自打）！");
        }
        return false;
      }

      var baseFee = Math.max(380, 420 + curLv * 185);
      var cost = mode === "master"
        ? baseFee
        : (mode === "rent" ? Math.max(160, Math.round(baseFee * 0.36)) : (ctx.ownBigFurnace ? 140 : 80));
      if (!LS.State.payWen(actor, cost, true)) {
        if (actor.isPlayer) {
          var feeLabel = mode === "master" ? "委托精锻工钱" : (mode === "rent" ? "租炉炭火费" : "炉炭辅料钱");
          LS.State.addLog("normal", feeLabel + "不足（需 " + LS.State.fmtWen(cost) + "）。");
        }
        return false;
      }

      if (mode === "master" && ctx.bestSmithNpc && ctx.bestSmithNpc.alive) {
        LS.State.addWen(ctx.bestSmithNpc, Math.round(cost * 0.70));
      }
      var zhujian = LS.State.getFaction("sect_zhujian");
      if (zhujian && mode !== "own") {
        var cutF = Math.round(cost * 0.15);
        zhujian.monthlyFlowWen = (zhujian.monthlyFlowWen || 0) + cutF;
        LS.State.addFactionWen(zhujian, cutF);
      }

      if (mode !== "master") {
        actor.stamina = Math.max(0, actor.stamina - 15);
      }

      var furnaceBonus = ctx.ownBigFurnace ? 8 : (ctx.atSwordFurnace ? 6 : (usingSmallKitOnly ? -4 : 0));
      var matBonus = matType === "ore" ? 10 : (matType === "iron" ? 4 : 0);
      var checkActor = (mode === "master" && ctx.bestSmithNpc) ? ctx.bestSmithNpc : actor;
      var skillRollVal = Math.round(effSmithLv + (mode === "master" ? 10 : (actor.attrs.str * 0.22)) + furnaceBonus + matBonus);
      var diff = 34 + Math.round(curLv * 2.15);
      var checkLabel = mode === "master"
        ? ((ctx.bestSmithNpc ? (ctx.bestSmithNpc.name + "代打") : "铁铺匠徒代打"))
        : (mode === "rent" ? "借炉亲手自锻" : (usingSmallKitOnly ? "行军铁砧自锻" : "自家大炉精锻"));

      var chk = LS.Events.rollCheck(checkActor, skillRollVal, diff, checkLabel);
      if (mode !== "master") {
        LS.State.gainSkill(actor, "duanzao", chk.ok ? 2.5 : 1.5, "craft_masterwork");
      } else if (ctx.bestSmithNpc) {
        LS.State.gainSkill(ctx.bestSmithNpc, "duanzao", 1, "craft_masterwork");
      }

      if (!chk.ok) {
        // 失败惩罚：工钱/租炉费不退；生铁矿炭直接烧损，玄铁矿石仅在惨败时炸炉烧毁；兵甲折损耐久
        var matLostStr = "";
        if (matType === "iron") {
          LS.State.removeCargo(actor, "g_iron", 1);
          matLostStr = "，投入炉中的 1 担【生铁矿炭】化作废渣";
        } else if (matType === "ore" && chk.fumble) {
          LS.State.consumeItem(actor, "ore", 1);
          matLostStr = "，猛火炸炉竟将珍贵的【玄铁矿石】烧裂损毁";
        }
        var durDrop = chk.fumble ? 20 : 9;
        if (isArmor) actor.armorDur = Math.max(15, (actor.armorDur || 100) - durDrop);
        else actor.weaponDur = Math.max(15, (actor.weaponDur || 100) - durDrop);
        if (actor.isPlayer) {
          LS.State.addLog(
            "combat",
            "【开炉失手】耗费 " + LS.State.fmtWen(cost) + " 淬火锻打失利（火候未合" + matLostStr + "，兵甲耐久 -" + durDrop + "%）！",
            chk.tag
          );
        }
        return false;
      }

      // 检定成功：实扣材料并提升锋芒/防护
      var matUsedStr = "";
      if (matType === "ore") {
        LS.State.consumeItem(actor, "ore", 1);
        matUsedStr = "熔入【玄铁矿石】";
      } else if (matType === "iron") {
        LS.State.removeCargo(actor, "g_iron", 1);
        matUsedStr = "添入整担【生铁矿炭】百炼折打";
      } else {
        matUsedStr = "反复锤炼开刃";
      }

      var add = LS.State.randInt(2, 3) + (chk.crit ? 2 : 0) + (matType === "ore" ? 2 : 0) + Math.min(3, Math.floor(effSmithLv / 45));
      if (usingSmallKitOnly) {
        add = Math.max(1, Math.min(add, 10 - curLv));
      }
      if (isArmor) {
        actor.armorBonus = Math.min(maxCap, curLv + add);
        actor.armorDur = 100;
        var aGrade = LS.Data.getGearGradeNameByBonus(actor.armorBonus, true);
        if (matType === "ore" && (actor.armorName || "").indexOf("玄铁") === -1) {
          actor.armorName = "玄铁·" + (actor.armorName || "护身甲");
        }
        if (actor.isPlayer) {
          LS.State.addLog("important", "【甲胄精锻·" + aGrade + "】耗资 " + LS.State.fmtWen(cost) + " " + matUsedStr + "，【" + (actor.armorName || "护身甲") + "】防护精进至 +" + actor.armorBonus + "！", chk.tag);
        }
      } else {
        actor.weaponBonus = Math.min(maxCap, curLv + add);
        actor.weaponDur = 100;
        var wGrade = LS.Data.getGearGradeNameByBonus(actor.weaponBonus, false);
        if (matType === "ore" && actor.weaponName.indexOf("玄铁") === -1) {
          actor.weaponName = "玄铁·" + actor.weaponName;
        } else if (matType === "iron" && actor.weaponBonus >= 16 && actor.weaponName.indexOf("百炼") === -1 && actor.weaponName.indexOf("玄铁") === -1) {
          actor.weaponName = "百炼·" + actor.weaponName;
        }
        if (actor.isPlayer) {
          LS.State.addLog("important", "【兵刃精锻·" + wGrade + "】耗资 " + LS.State.fmtWen(cost) + " " + matUsedStr + "，【" + actor.weaponName + "】锋芒增至 +" + actor.weaponBonus + "！", chk.tag);
        }
        if (mode !== "master" && curLv < 18 && actor.weaponBonus >= 18) {
          actor.fame = (actor.fame || 0) + 5;
        }
      }
      return true;
    },

    // v2.1.5 神兵稀缺守恒：唯四阶名匠（duanzao >= 100）且行囊实有【玄铁矿石】方可开炉，全州长冷却控产（年均 1~3 柄）
    tryMasterForgeDivineWeapon: function (smith) {
      var s = LS.State.current;
      if (!s || !smith || !smith.alive || smith.isPlayer || smith.prison || smith.cangue || (smith.cangueDays || 0) > 0) return false;
      var dlv = (smith.skills && smith.skills.duanzao) ? smith.skills.duanzao.lv : 0;
      if (dlv < 100 || (smith.starveDays || 0) > 0 || (smith.stamina || 0) < 40) return false;
      if (s.tick < (smith.divineForgeCdTick || 0) || s.tick < (s.nextDivineWeaponTick || 0)) return false;
      if (!smith.bag || (smith.bag.ore || 0) < 1) return false;
      if (LS.State.getTotalWen(smith) < 12000) return false;

      var inMarket = LS.World.isMarketHubAt(smith.x, smith.y) && smith.z === 0;
      var atSwordFurnace = (smith.x === -4 && smith.y === 4 && smith.z === 0);
      if (!inMarket && !atSwordFurnace) return false;

      smith.divineForgeCdTick = s.tick + LS.State.randInt(210, 320);
      if (!LS.State.payWen(smith, 1800, true)) return false;
      if (!LS.State.consumeItem(smith, "ore", 1)) return false;
      smith.stamina = Math.max(10, smith.stamina - 24);
      var chk = LS.Events.rollCheck(smith, dlv + Math.round((smith.attrs.str || 45) * 0.20), 128, "宗师熔玄铁铸神兵");
      LS.State.gainSkill(smith, "duanzao", 2, "craft_masterwork");
      if (!chk.ok) return false;
      var extantDiv = ([s.player].concat(s.npcs || [])).filter(function (a) {
        return a && a.alive && (a.weaponBonus || 0) >= 25;
      }).length;
      s.nextDivineWeaponTick = s.tick + LS.State.randInt(135, 195) + extantDiv * 14;

      var divPool = LS.Data.WEAPONS.filter(function (w) { return w.tier === 3; });
      if (!divPool.length) return false;
      var tpl = LS.State.pick(divPool);
      var prefix = LS.State.pick(LS.Data.DIVINE_PREFIXES || ["赤霄", "龙渊", "太阿", "寒星"]);
      var divBonus = tpl.power + LS.State.randInt(1, chk.crit ? 8 : 5);
      var gradeName = LS.Data.getGearGradeNameByBonus(divBonus, false);
      var customName = prefix + "·" + tpl.name;

      if (s.auditStats) {
        s.auditStats.divineForged = (s.auditStats.divineForged || 0) + 1;
      }

      var bestSk = LS.Combat.getBestCombatSkill(smith);
      var selfFit = LS.Data.getWeaponSkillMatchRatio(tpl, bestSk.id) >= 0.99 && bestSk.lv >= 65 && divBonus >= (smith.weaponBonus || 0) + 8;
      if (selfFit && Math.random() < 0.28) {
        LS.State.equipWeapon(smith, tpl, customName, divBonus);
        LS.State.recordLife(smith, "炉火纯青亲手铸出" + gradeName + "神兵【" + customName + "(+" + divBonus + ")】并佩于腰间", { explore: 2 }, true);
        LS.State.pushRumor(smith.x + "," + smith.y, "【神兵出世】名匠【" + smith.name + "】闭关开炉，铸成" + gradeName + "神兵【" + customName + "(+" + divBonus + ")】自佩腰间，锋芒惊动四方！", "divine");
        return true;
      }

      var estVal = Math.max(tpl.price || 22000, divBonus * 840);
      var startW = Math.round(estVal * 0.55);
      var divLot = {
        id: "lot_div_" + s.tick + "_" + LS.State.randInt(10, 99),
        kind: "weapon",
        refId: tpl.id,
        bonus: divBonus,
        customName: customName,
        isBlackOnly: false,
        name: gradeName + "神兵【" + customName + "(+" + divBonus + ")】",
        originDesc: "当世名匠【" + smith.name + "】（锻造" + dlv + "）亲手淬炼出炉之传世神兵",
        startWen: startW,
        bidWen: startW,
        stepWen: Math.max(800, Math.round(startW * 0.15)),
        bidderId: null,
        bidderName: "暂无举牌",
        sellerId: smith.id,
        sellerName: smith.name
      };

      if (!Array.isArray(s.seizedMarketPool)) s.seizedMarketPool = [];
      if (s.auction && !s.auction.isBlack && s.auction.lots.length < 6) {
        s.auction.lots.unshift(divLot);
      } else {
        s.seizedMarketPool.unshift(divLot);
      }
      smith.fame = (smith.fame || 0) + 12;
      LS.State.recordLife(smith, "开炉铸出" + gradeName + "神兵【" + customName + "(+" + divBonus + ")】送交雅拍，名动河洛", { social: 2 }, true);
      LS.State.pushRumor(smith.x + "," + smith.y, "【神兵出世】名匠【" + smith.name + "】炉火纯青，铸成" + gradeName + "神兵【" + customName + "(+" + divBonus + ")】，已送入商行雅拍竞价！", "divine");
      return true;
    },

    buyBlackMarketManual: function (actor) {
      if (!(actor.x === 0 && actor.y === 0 && actor.z === -1)) {
        if (actor.isPlayer) LS.State.addLog("normal", "唯有潜入 (0,0,-1) 洛州城底暗渠鬼市，方可向黑市书贩淘买违禁古卷。");
        return false;
      }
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
      var bmPool = LS.Data.MANUALS.filter(function (x) {
        return x.grade >= 4 && x.grade <= 8 &&
          (!LS.State.isProtectedLocalSectManual || !LS.State.isProtectedLocalSectManual(x));
      });
      var appLv = (actor.skills && actor.skills.jianshang) ? (actor.skills.jianshang.lv || 0) : 0;
      var m;
      if (bmPool.length > 0 && LS.Events && LS.Events.weightedPick) {
        var bmWeights = bmPool.map(function (bk) {
          var w = bk.grade <= 5 ? (10 + appLv * 0.45) : (bk.grade === 6 ? (22 + appLv * 0.25) : 28);
          return { item: bk, w: w };
        });
        var pickedBm = LS.Events.weightedPick(bmWeights);
        m = pickedBm ? pickedBm.item : LS.State.pick(bmPool);
      } else {
        m = LS.State.pick(bmPool.length ? bmPool : LS.Data.MANUALS.filter(function (x) { return x.grade >= 7 && !x.factionId; }));
      }
      if (appLv > 0) LS.State.gainSkill(actor, "jianshang", 1.5);
      var lr = LS.State.acquireManual(actor, m, { initPct: 0, stolen: true });
      LS.State.recordLife(actor, "于暗渠鬼市斥资" + LS.State.fmtWen(cost) + "淘得" + LS.Data.getGradeRule(m.grade).name + "《" + lr.label + "》", { explore: 2 }, true);
      LS.State.addLog("important", "【鬼市淘经】花费 " + LS.State.fmtWen(cost) + "，从暗渠黑市淘得" + LS.Data.getGradeRule(m.grade).name + "《" + lr.label + "》（已入行囊供研读参悟）！");
      return true;
    },

    // v2.1.4 同日重复社交互动边际递减锁（1次满额 -> 2次35% -> 3次起婉拒，根除单日连点刷满生死之交）
    consumeDailySocialQuota: function (actor, target, kind) {
      if (!actor || !target || !actor.isPlayer) return 1.0;
      var s = LS.State.current;
      var tick = (s && s.tick) ? s.tick : 1;
      if (!actor.socialCd || typeof actor.socialCd !== "object") actor.socialCd = {};
      var key = "day_" + kind + "_" + target.id;
      var prev = actor.socialCd[key];
      var cnt = 0;
      if (typeof prev === "string" && prev.indexOf(tick + ":") === 0) {
        cnt = Number(prev.split(":")[1]) || 0;
      }
      if (cnt >= 2) return 0;
      actor.socialCd[key] = tick + ":" + (cnt + 1);
      return cnt === 0 ? 1.0 : 0.35;
    },

    giftNpc: function (actor, target, amountWen) {
      if (!actor || !target || !target.alive) return false;
      var amt = amountWen || 1000;
      var rel = LS.State.getRel(target, actor.id, actor.name);
      var qMult = this.consumeDailySocialQuota(actor, target, "gift");
      if (qMult <= 0) {
        if (actor.isPlayer) LS.State.addLog("normal", "【" + target.name + "】拱手道：「今日已受阁下厚意，再收便成贪得无厌了，改日再叙。」");
        return false;
      }
      var th = target.hidden || {};
      var targetWealth = LS.State.getTotalWen(target);
      var isUprightRich = (targetWealth >= 18000 || target.rankLv >= 3) && (th.kindness || 50) >= 58 && (th.discipline || 50) >= 58 && (rel.favor || 0) < 40;
      if (isUprightRich) {
        if (actor.isPlayer) {
          LS.State.addLog("normal", "【无功不受】【" + target.name + "】正色推回银两：「无功不受禄，阁下若欲论交不在黄白之物，还请收回。」");
        }
        return false;
      }
      if (!LS.State.payWen(actor, amt, true)) {
        LS.State.addLog("normal", "盘缠不足 " + LS.State.fmtWen(amt) + "，拿不出像样贺礼。");
        return false;
      }
      LS.State.addWen(target, amt);
      var inNeed = targetWealth < 450 || (target.starveDays || 0) >= 1;
      var baseFav = Math.max(5, Math.round((amt / 100) * (inNeed ? 1.65 : 1.05) + actor.skills.koucai.lv * 0.10));
      var gainFav = Math.max(2, Math.round(baseFav * qMult));
      var graceAdd = inNeed ? Math.max(6, Math.round(14 * qMult)) : Math.max(2, Math.round(5 * qMult));
      LS.State.adjustRel(target, actor, { favor: gainFav, hatred: -Math.round(gainFav * 0.7), grace: graceAdd }, null, {
        note: inNeed ? "困顿之际蒙赠银接济" : "收受厚礼结交",
        heavyNote: inNeed
      });
      LS.State.addLog(
        inNeed ? "important" : "normal",
        inNeed
          ? ("【雪中送炭】见【" + target.name + "】囊中羞涩，你慨然送上 " + LS.State.fmtWen(amt) + " 救急，对方大为动容铭记恩情（好感 +" + gainFav + "，恩情 +" + graceAdd + "）！")
          : ("【赠礼结欢】向【" + target.name + "】奉上 " + LS.State.fmtWen(amt) + " 礼金，对方笑纳（好感 +" + gainFav + "）。")
      );
      return true;
    },

    chatRumor: function (actor, target) {
      if (!actor || !target || !target.alive) return false;
      var rel = LS.State.getRel(target, actor.id, actor.name);
      if (rel.hatred >= 45) {
        LS.State.addLog("normal", "【" + target.name + "】冷眼斜睨你一眼，拂袖不发一言。");
        return false;
      }
      var qMult = this.consumeDailySocialQuota(actor, target, "chat");
      if (qMult <= 0) {
        LS.State.addLog("normal", "你今日已与【" + target.name + "】寒暄良久，对方正忙于手头事务，且改日再聊。");
        return false;
      }
      actor.stamina = Math.max(0, actor.stamina - 6);
      LS.State.gainSkill(actor, "koucai", 1);
      var scA = LS.State.calcStanceScore ? LS.State.calcStanceScore(actor.hidden) : 50;
      var scB = LS.State.calcStanceScore ? LS.State.calcStanceScore(target.hidden) : 50;
      var stanceGap = Math.abs(scA - scB);
      var chatFav = stanceGap >= 38 && (target.hidden.social || 50) < 35 ? 1 : Math.max(1, Math.round(4 * qMult));
      LS.State.adjustRel(target, actor, { favor: chatFav }, null, { casual: true, note: "市井攀谈闲话风闻" });
      LS.State.adjustRel(actor, target, { favor: Math.max(1, chatFav - 1) }, null, { casual: true, note: "市井攀谈闲话风闻" });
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
        pieces.push("提及门中气象：「本座效力的【" + fac.name + "】驻地在 (" + fac.x + "," + fac.y + ")，在册外门丁口约 " + (fac.basePop || 0) + " 人」");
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
        pieces.push("随口聊起五大商埠特产各异，赤砂产粮、南津产盐药、朔风产铁皮、洛州万金多茶酒");
      }
      var tone = (target.hidden.social || 50) >= 65 ? "爽朗健谈，" : ((target.hidden.social || 50) <= 32 ? "言辞简淡，" : "");
      var capTip = (rel.favor || 0) >= 28 ? "（萍水闲谈已臻熟络上限，欲再深交须把酒赠物或共历患难）" : "";
      LS.State.addLog("normal", "【闲聊打听】你与【" + target.name + "】（" + target.stance + "）攀谈片刻，对方" + tone + LS.State.pick(pieces) + "。" + capTip);
      return true;
    },

    drinkWithNpc: function (actor, target) {
      if (!actor || !target || !target.alive) return false;
      var qMult = this.consumeDailySocialQuota(actor, target, "drink");
      if (qMult <= 0) {
        LS.State.addLog("normal", "【" + target.name + "】摆手笑道：「今日酒兴已足，再饮便要误事，改日再与阁下痛饮！」");
        return false;
      }
      if (LS.State.isChild(target)) {
        if (LS.State.getWen(actor) >= 15) LS.State.payWen(actor, 15, false);
        var kFav = Math.max(2, Math.round(8 * qMult));
        LS.State.adjustRel(target, actor, { favor: kFav, grace: Math.round(4 * qMult) }, null, { note: "街头买糖葫芦相赠" });
        LS.State.addLog("normal", "【" + target.name + "】年纪尚幼不宜饮酒，你花 15文 买了几串糖葫芦塞给对方（好感+" + kFav + "）。");
        return true;
      }
      if (target.factionId === "sect_shaolin" && (target.hidden.discipline || 50) >= 38) {
        if (!LS.State.payWen(actor, 35, true)) {
          LS.State.addLog("normal", "【" + target.name + "】合十谢绝酒肉，你连一壶清茶钱（35文）也凑不出。");
          return false;
        }
        var teaFav = Math.max(2, Math.round(7 * qMult));
        LS.State.adjustRel(target, actor, { favor: teaFav, grace: 2 }, null, { note: "以茶代酒清谈禅武" });
        LS.State.adjustRel(actor, target, { favor: Math.max(2, teaFav - 2) }, null, { note: "以茶代酒清谈禅武" });
        LS.State.addLog("normal", "【以茶代酒】【" + target.name + "】合十道：「佛门弟子严守酒戒，不敢破荤。」你遂改花 35文 点来山泉清茶素点对坐论武（好感 +" + teaFav + "）。");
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
      var socMult = (target.hidden.social || 50) >= 62 ? 1.28 : ((target.hidden.discipline || 50) >= 75 ? 0.72 : 1.0);
      var favAdd = Math.max(2, Math.round((10 + bonus + Math.round(actor.skills.koucai.lv * 0.1)) * socMult * qMult));
      LS.State.adjustRel(target, actor, { favor: favAdd, hatred: -Math.round(10 * qMult), grace: Math.max(1, Math.round(4 * qMult)) }, null, {
        note: "酒肆把盏痛饮论交"
      });
      LS.State.adjustRel(actor, target, { favor: Math.max(2, Math.round(6 * qMult)) }, null, {
        note: "酒肆把盏痛饮论交"
      });
      LS.State.gainSkill(actor, "koucai", 1);
      LS.State.addLog("normal", "【把酒言欢】你" + (usedBagWine ? "解下随身【烧刀子酒】" : "花 120文 叫来好酒熟肉") + "与【" + target.name + "】" + (socMult > 1.1 ? "豪饮击节、一见如故" : "对酌畅谈") + "（好感 +" + favAdd + "）。");
      return true;
    },

    giftBagItem: function (actor, target, itemId) {
      if (!actor || !target || !target.alive) return false;
      if (itemId === "wine" && target.factionId === "sect_shaolin" && (target.hidden.discipline || 50) >= 38) {
        LS.State.addLog("normal", "【佛门戒酒】【" + target.name + "】合十推辞：「贫僧严守清规戒律，烈酒万不可收，施主请留步。」");
        return false;
      }
      var qMult = this.consumeDailySocialQuota(actor, target, "item");
      if (qMult <= 0) {
        LS.State.addLog("normal", "【" + target.name + "】拱手婉谢：「今日已受阁下馈赠，不敢再三叨扰。」");
        return false;
      }
      if (!LS.State.consumeItem(actor, itemId, 1)) {
        LS.State.addLog("normal", "行囊中并无该物品可赠。");
        return false;
      }
      var meta = LS.Data.getItemMeta(itemId);
      LS.State.addItem(target, itemId, 1);
      var mult = 1.0;
      var noteLabel = "获赠【" + meta.name + "】";
      if ((itemId === "herb" || itemId === "neidan") && target.skills.yishu.lv >= 35) { mult = 1.85; noteLabel = "获赠灵药正合医道"; }
      else if ((itemId === "ore" || itemId === "anvil_kit") && (target.skills.duanzao.lv >= 30 || target.weaponBonus >= 12)) { mult = 1.95; noteLabel = "获赠精铁矿材大喜"; }
      else if (itemId === "wine" && target.hidden.social >= 52) { mult = 1.65; noteLabel = "获赠美酒投契豪情"; }
      else if ((itemId === "salve" || itemId === "neidan") && LS.State.totalWounds(target).sum >= 18) { mult = 2.15; noteLabel = "带伤获赠良药救治"; }
      else if ((itemId === "detox" || itemId === "antipill") && LS.State.totalPoisons(target) >= 12) { mult = 2.10; noteLabel = "染毒获赠解药之恩"; }
      else if (itemId === "primer" && LS.State.getLiteracyPct(target) < 35) { mult = 1.80; noteLabel = "获赠蒙学字卷启蒙"; }
      var fav = Math.max(3, Math.min(45, Math.round((meta.price / 75) * mult * qMult)));
      var grc = Math.max(2, Math.round(fav * (mult >= 1.8 ? 0.55 : 0.35)));
      LS.State.adjustRel(target, actor, { favor: fav, grace: grc, hatred: -Math.round(fav * 0.4) }, null, {
        note: noteLabel,
        heavyNote: mult >= 1.8
      });
      LS.State.addLog("normal", "【投其所好】你将【" + meta.name + "】赠予【" + target.name + "】，" + (mult > 1.3 ? "正投其所急所好，对方大喜铭感" : "对方拱手致谢") + "（好感 +" + fav + "，恩情 +" + grc + "）。");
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
      if (!(actor.x === 0 && actor.y === 0 && actor.z === 0)) {
        if (actor.isPlayer) LS.State.addLog("normal", "捐官晋职须亲赴 (0,0,0) 洛州孤城镇守府吏房打点关节！");
        return false;
      }
      var fac = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
      if (!fac || fac.line !== "court") {
        var courtFacs = LS.State.current.factions.filter(function (f) { return f.line === "court"; });
        fac = courtFacs.length ? courtFacs[0] : LS.State.current.factions[0];
      }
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
      // v2.1.3 捐官入仕同步辞去私人铺面受聘挂职并清空旧外州游侠标签（个人东家红契产权保留）
      if (actor.jobSlotId && LS.Industry && LS.Industry.resignStaff) {
        LS.Industry.resignStaff(actor, true);
      }
      actor.outsideSect = "";
      if (/游侠$/.test(actor.roleTag || "")) actor.roleTag = "";

      if (isExpelled) {
        actor.expelledFactions = actor.expelledFactions.filter(function (fid) { return fid !== fac.id; });
      }
      if (hasBounty) actor.bounty = 0;
      if (actor.factionId !== fac.id) {
        actor.factionId = fac.id;
        actor.rankLv = 0;
        actor.monthDutyDays = 0;
      }
      if (actor.partyLeaderId) {
        var cLead = LS.State.findActor(actor.partyLeaderId);
        if (cLead && Array.isArray(cLead.expelledFactions) && cLead.expelledFactions.indexOf(fac.id) !== -1) {
          LS.State.leaveParty(actor);
        }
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
      if (!(actor.x === 0 && actor.y === 0 && actor.z === 0)) {
        if (actor.isPlayer) LS.State.addLog("normal", "打点州衙胥吏撤下海捕文书，须亲至 (0,0,0) 洛州孤城寻门路！");
        return false;
      }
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
      if (actor.heatSpot && actor.heatSpot.x === 0 && actor.heatSpot.y === 0) actor.heatSpot = null;
      LS.State.addLog("important", "【贿赂销案】塞出 " + LS.State.fmtWen(cost) + " 买通洛州胥吏捕头，你的海捕通缉文书已被悄悄撤下。");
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
})(window.LS = window.LS || {});
