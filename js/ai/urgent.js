(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};

  // T0 即时当面危机事件（未开急报暂停时当场按大五+战力差+伤势直决，绝不在信箱干等 30 天）
  var T0_URGENT_TYPES = [
    "nemesis_hunt", "npc_extort", "auction_ambush", "scheme_detected",
    "orphan_truth", "dying_elder", "orphan_aftermath", "npc_peddle", "secret_map",
    "leverage_blackmail", "scorn_bully"
  ];

  LS.extend(LS.Events, {
    isImmediateUrgentType: function (type) {
      return T0_URGENT_TYPES.indexOf(type) !== -1;
    },

    getFeudReasonLabel: function (attacker, defender) {
      if (!attacker || !defender) return "江湖旧怨";
      var rA = LS.State.getRel(attacker, defender.id, defender.name);
      var rD = LS.State.getRel(defender, attacker.id, attacker.name);
      if (rA && rA.title) return rA.title;
      if (rD && rD.title) return rD.title;
      var h = Math.max((rA && rA.hatred) || 0, (rD && rD.hatred) || 0);
      return h >= 70 ? "不共戴天血仇" : "昔日结怨难平";
    },

    // =========================================================================
    // 1. 急报箱（v2.1.3 时效分轨：T0 当面危机挂机直决 / 暂停即决 + 现场同格校验；T1 慢书信保留 15~25 日）
    // =========================================================================
    pushUrgent: function (item) {
      var s = LS.State.current;
      if (!s || !s.player || !s.player.alive) return;
      var p = s.player;
      var isT0 = this.isImmediateUrgentType(item.type);

      item.id = "urg_" + s.tick + "_" + LS.State.randInt(100, 999);
      item.isT0 = isT0;
      item.ux = item.x !== undefined ? item.x : p.x;
      item.uy = item.y !== undefined ? item.y : p.y;
      item.uz = item.z !== undefined ? item.z : p.z;

      // T0 当面遭遇且玩家未开启「遇急报自动暂停」：时间向前不停留，当场结合心性与战力伤势直决！
      if (isT0 && !s.autoPauseUrgent) {
        var autoOpt = this.pickAutoOptionByPersonality(p, item);
        this.executeUrgentDecision(item, autoOpt, true, "【当场遭遇·心性直决】");
        return;
      }

      if (s.urgentBox.length >= 5) return;
      for (var i = 0; i < s.urgentBox.length; i++) {
        if (s.urgentBox[i].type === item.type) return;
      }

      item.expireTick = isT0 ? (s.tick + 1) : (s.tick + (item.type === "player_jailed" ? 10 : 20));
      s.urgentBox.push(item);

      LS.State.addLog(
        "important",
        isT0
          ? ("【当面危机·已暂停】眼前突发：「" + item.title + "」（请即刻点右上角急报拍板；若继续推进时间将当场按心性局势自决）。")
          : ("【江湖急报】收到一封待决急报：「" + item.title + "」（可点右上角急报箱拍板，逾期将按你心性自行决断）。")
      );
      if (s.autoPauseUrgent && LS.World) {
        LS.World.setSpeed(0);
      }
    },

    // v2.1.3 急报自决全面接入「敌我队伍战力比 + 自身当前伤毒状态」连续乘数，拒绝带重伤无脑送头
    pickAutoOptionByPersonality: function (player, urg) {
      var prof = this.getPersonalityProfile ? this.getPersonalityProfile(player) : {
        goodBias: 1, evilBias: 1, orderBias: 1, chaosBias: 1, socBias: 1, expBias: 1, greedBias: 1, emoMult: 1
      };
      var totalW = LS.State.getTotalWen(player);
      var cashW = LS.State.getWen(player);
      var target = urg.npcId ? LS.State.findActor(urg.npcId) : null;

      var myTeamPow = this.calcActorTeamPower ? this.calcActorTeamPower(player) : LS.Combat.calcPower(player);
      var oppTeamPow = target ? (this.calcActorTeamPower ? this.calcActorTeamPower(target) : LS.Combat.calcPower(target)) : 55;
      var powRatio = myTeamPow / Math.max(10, oppTeamPow);
      var wSum = LS.State.totalWounds(player).sum;
      var pSum = LS.State.totalPoisons(player);
      var severeHurt = (player.wounds.head.ext >= 24 || player.wounds.head.int >= 24 ||
        player.wounds.torso.ext >= 24 || player.wounds.torso.int >= 24 || wSum >= 44 || pSum >= 24 || (player.starveDays || 0) >= 4);

      var fightFitM = LS.State.clamp(Math.pow(powRatio, 1.70) * (severeHurt ? 0.26 : 1.0), 0.05, 2.60);
      var evadeNeedM = LS.State.clamp((1 / Math.max(0.35, powRatio)) * (severeHurt ? 1.95 : 1.0), 0.45, 3.50);

      var pool = null;

      if (urg.type === "nemesis_hunt") {
        pool = [
          { opt: 0, w: 18 * fightFitM * (0.5 * prof.evilBias + 0.5 * prof.orderBias) * prof.emoMult },
          { opt: 1, w: totalW >= 3000 ? (17 * evadeNeedM * prof.socBias * prof.goodBias) : 0 },
          { opt: 2, w: 18 * evadeNeedM * (0.55 * prof.chaosBias + 0.45 * (prof.calmBias || 1)) }
        ];
      } else if (urg.type === "faction_invite") {
        pool = [
          { opt: 0, w: 20 * prof.socBias * prof.orderBias },
          { opt: 1, w: 16 * prof.expBias * prof.chaosBias }
        ];
      } else if (urg.type === "secret_map") {
        var askMapWen = urg.price || 2200;
        pool = [
          { opt: 0, w: totalW >= askMapWen + 500 ? (20 * prof.expBias * prof.greedBias) : 0 },
          { opt: 1, w: 18 * prof.orderBias }
        ];
      } else if (urg.type === "sworn_offer") {
        pool = [
          { opt: 0, w: 22 * prof.socBias * prof.goodBias },
          { opt: 1, w: 14 * (2.0 - prof.socBias * 0.5) }
        ];
      } else if (urg.type === "dying_elder") {
        var canSave = (player.bag && player.bag.neidan > 0) || (player.skills && player.skills.yishu && player.skills.yishu.lv >= 45);
        pool = [
          { opt: 0, w: canSave ? (28 * prof.goodBias * prof.orderBias) : 0 },
          { opt: 1, w: 20 * (0.6 * prof.orderBias + 0.4 * prof.goodBias) * (severeHurt ? 1.6 : 1.0) },
          { opt: 2, w: 15 * prof.evilBias * prof.greedBias * prof.chaosBias * (severeHurt ? 0.35 : 1.0) }
        ];
      } else if (urg.type === "orphan_aftermath") {
        pool = [
          { opt: 0, w: 22 * prof.goodBias * prof.socBias },
          { opt: 1, w: totalW >= 800 ? (18 * prof.goodBias * prof.orderBias) : 0 },
          { opt: 2, w: 14 * prof.evilBias * prof.chaosBias }
        ];
      } else if (urg.type === "orphan_truth") {
        pool = [
          { opt: 0, w: 22 * prof.goodBias * prof.orderBias },
          { opt: 1, w: 18 * fightFitM * prof.evilBias * prof.emoMult }
        ];
      } else if (urg.type === "npc_extort") {
        pool = [
          { opt: 0, w: 19 * fightFitM * (0.5 * prof.orderBias + 0.5 * prof.evilBias) * prof.emoMult },
          { opt: 1, w: cashW >= (urg.fee || 500) ? (18 * evadeNeedM * (0.5 * prof.goodBias + 0.5 * (prof.calmBias || 1))) : 0 }
        ];
      } else if (urg.type === "leverage_blackmail") {
        pool = [
          { opt: 0, w: totalW >= (urg.fee || 400) ? (20 * evadeNeedM * (0.55 * (prof.calmBias || 1) + 0.45 * prof.orderBias)) : 0 },
          { opt: 1, w: 16 * fightFitM * prof.evilBias * prof.emoMult },
          { opt: 2, w: 11 * prof.chaosBias }
        ];
      } else if (urg.type === "scorn_bully") {
        pool = [
          { opt: 0, w: 21 * fightFitM * (0.5 + 0.5 * prof.emoMult) },
          { opt: 1, w: cashW >= (urg.fee || 60) ? (14 * evadeNeedM * (prof.calmBias || 1)) : 0 }
        ];
      } else if (urg.type === "npc_peddle") {
        pool = [
          { opt: 0, w: totalW >= (urg.price || 400) + 400 ? (20 * prof.expBias) : 0 },
          { opt: 1, w: 16 * prof.orderBias }
        ];
      } else if (urg.type === "auction_ambush") {
        pool = [
          { opt: 0, w: 19 * fightFitM * (0.5 * prof.orderBias + 0.5 * prof.evilBias) * prof.emoMult },
          { opt: 1, w: 18 * evadeNeedM * (0.55 * prof.chaosBias + 0.45 * prof.expBias) }
        ];
      } else if (urg.type === "player_jailed") {
        pool = [
          { opt: 0, w: totalW >= (urg.fee || 200) * 2 ? (22 * prof.orderBias) : 6 },
          { opt: 1, w: 14 * prof.chaosBias }
        ];
      } else if (urg.type === "evidence_embezzled" || urg.type === "gear_embezzled") {
        pool = [
          { opt: 0, w: 18 * prof.chaosBias * prof.emoMult },
          { opt: 1, w: 18 * prof.orderBias }
        ];
      } else if (urg.type === "kin_jailed" || urg.type === "kin_injured") {
        pool = [
          { opt: 0, w: 24 * prof.goodBias * prof.socBias },
          { opt: 1, w: 14 * (1.8 - prof.goodBias * 0.6) * (severeHurt ? 1.8 : 1.0) }
        ];
      } else if (urg.type === "scheme_detected") {
        pool = [
          { opt: 0, w: 20 * (0.5 * prof.orderBias + 0.5 * prof.evilBias) * prof.emoMult },
          { opt: 1, w: 18 * prof.goodBias * (1.5 - prof.emoMult * 0.4) }
        ];
      }
      if (pool) {
        var picked = this.weightedPick ? this.weightedPick(pool) : pool[0];
        if (picked !== null && picked !== undefined) return picked.opt;
      }
      return 0;
    },

    // 校验当面事件（含当面结义/招揽）结算时的物理现场有效性（防隔空爆头、防人已走远仍隔空烧黄纸结拜）
    validateUrgentScene: function (player, urg, target) {
      if (!urg) return { valid: true };
      var isFaceBondOffer = (urg.type === "sworn_offer" || urg.type === "faction_invite");
      if (!urg.isT0 && !isFaceBondOffer) return { valid: true };
      if (player.prison) {
        return { valid: false, msg: "你已被收押入州狱，此前的城外纠葛与邀约暂告错开。" };
      }
      var needTargetSameCell = (urg.type === "nemesis_hunt" || urg.type === "npc_extort" ||
        urg.type === "auction_ambush" || urg.type === "scheme_detected" ||
        urg.type === "orphan_truth" || urg.type === "npc_peddle" || isFaceBondOffer);
      if (needTargetSameCell) {
        if (!target || !target.alive) {
          return { valid: false, msg: "【时过境迁】对方已不在人世，先前的会面随之烟消云散。" };
        }
        if (target.prison) {
          return { valid: false, msg: "【世事无常】【" + target.name + "】已被锁入洛州州狱，眼下无从会面。" };
        }
        if (target.x !== player.x || target.y !== player.y || target.z !== player.z) {
          return {
            valid: false,
            msg: isFaceBondOffer
              ? ("【错身而过】【" + target.name + "】已动身离开此地（不再同格），先前的当面邀约暂且作罢，待他日江湖重逢再议。")
              : ("【错身避开】你与【" + target.name + "】已不在同一地界，先前的截堵不攻自解。")
          };
        }
        return { valid: true };
      }
      if (urg.ux !== undefined && (player.x !== urg.ux || player.y !== urg.uy || player.z !== urg.uz)) {
        return { valid: false, msg: "【行迹已远】你已离开事发之地，先前的奇遇偶遇随之散去。" };
      }
      return { valid: true };
    },

    resolveUrgent: function (urgentId, optIdx, isAuto) {
      var s = LS.State.current;
      var p = s.player;
      if (!s || !p || !p.alive) return;
      var idx = -1;
      for (var i = 0; i < s.urgentBox.length; i++) {
        if (s.urgentBox[i].id === urgentId) { idx = i; break; }
      }
      if (idx === -1) return;
      var urg = s.urgentBox.splice(idx, 1)[0];
      var prefix = isAuto ? "【急报逾期·心性自决】" : "【急报拍板】";
      this.executeUrgentDecision(urg, optIdx, isAuto, prefix);
      LS.State.save();
      if (LS.UI && LS.UI.renderAll) LS.UI.renderAll();
    },

    executeUrgentDecision: function (urg, optIdx, isAuto, customPrefix) {
      var s = LS.State.current;
      var p = s ? s.player : null;
      if (!s || !p || !p.alive || !urg) return;
      var prefix = customPrefix || (isAuto ? "【心性自决】" : "【急报拍板】");
      var target = urg.npcId ? LS.State.findActor(urg.npcId) : null;

      var sceneChk = this.validateUrgentScene(p, urg, target);
      if (!sceneChk.valid) {
        LS.State.addLog("normal", sceneChk.msg);
        return;
      }

      if (urg.type === "nemesis_hunt") {
        var feudTag = urg.feudReason || this.getFeudReasonLabel(target, p);
        if (optIdx === 0 && target && target.alive) {
          LS.State.addLog("combat", prefix + "因「" + feudTag + "」遭仇家【" + target.name + "】当面截堵叫阵，你拔刃迎战！");
          LS.Combat.resolveDuel(p, target, true);
        } else if (optIdx === 1 && target && target.alive && LS.State.payWen(p, 3000, true)) {
          LS.State.addWen(target, 3000);
          LS.State.adjustRel(target, p, { hatred: -30, favor: 10 });
          LS.State.recordLife(p, "破财3两纹银与仇家【" + target.name + "】暂缓干戈", { social: 3, sensitivity: -2 }, false);
          LS.State.addLog("important", prefix + "面对因「" + feudTag + "」寻来的【" + target.name + "】，你奉上 3 两赔礼周旋，对方冷哼一声暂且罢手。");
        } else {
          var chk = this.rollCheck(p, p.skills.qinggong.lv + p.attrs.agi * 0.4, 56, "轻功遁走");
          if (chk.ok) {
            p.x = LS.State.clamp(p.x + LS.State.pick([-1, 1]), -6, 6);
            LS.State.syncPartyPosition(p);
            LS.State.addLog("normal", prefix + "仇家【" + target.name + "】（" + feudTag + "）拦路寻仇，你见势不妙施展身法甩开耳目遁往邻区。", chk.tag);
          } else if (target && target.alive) {
            LS.State.addLog("combat", prefix + "仇家【" + target.name + "】（" + feudTag + "）死死封住去路，你想抽身退避未果，被迫拔刃死战！", chk.tag);
            LS.Combat.resolveDuel(target, p, true);
          }
        }
      } else if (urg.type === "faction_invite") {
        var fac = LS.State.getFaction(urg.factionId);
        if (optIdx === 0 && fac) {
          if (LS.World.joinFaction(p, fac.id, { invitedByElder: true })) {
            LS.State.addWen(p, 2000);
            p.merit += 20;
            LS.State.addLog("important", prefix + "你应允招揽特许拜入【" + fac.name + "】，获安家费 2 两与初功 20 点。");
          }
        } else {
          LS.State.recordLife(p, "婉拒【" + (fac ? fac.name : "大派") + "】招揽，坚守自在之身", { explore: 3, social: -2 }, false);
          LS.State.addLog("normal", prefix + "你婉拒了势力招揽，继续逍遥乱世。");
        }
      } else if (urg.type === "secret_map") {
        var mapCost = urg.price || 2200;
        if (optIdx === 0 && LS.State.payWen(p, mapCost, true)) {
          var rx = urg.tx, ry = urg.ty, rz = urg.tz;
          var potMap = LS.World.getPotentialResource(rx, ry, rz);
          var nd = LS.World.getSparseNode(rx, ry, rz, true);
          nd.unlockedZ = true;
          if (!nd.resource && potMap) {
            var mapStock = potMap.id === "ancient_tomb" ? LS.State.randInt(1, 2) : LS.State.randInt(3, 6);
            nd.resource = { id: potMap.id, name: potMap.name, item: potMap.item, skill: potMap.skill, stock: mapStock };
          }
          if (nd.resource && nd.resource.stock > 0) {
            if (LS.State.recordMapNote) {
              LS.State.recordMapNote(p, rx, ry, rz, nd.resource.name + "(残图)", "resource", { stock: nd.resource.stock, depleted: false });
            }
            LS.State.addLog("important", prefix + "你花费 " + LS.State.fmtWen(mapCost) + " 自老山客手中买下羊皮残图，按图核实 (" + rx + "," + ry + "," + rz + ") 确藏有【" + nd.resource.name + "】（余量 " + nd.resource.stock + "，已记入舆图手札）！");
          } else {
            LS.State.addLog("normal", prefix + "你花 " + LS.State.fmtWen(mapCost) + " 买下残图核对山川，却发现 (" + rx + "," + ry + "," + rz + ") 处秘藏早已被前人捷足先登掘空了！");
          }
        } else {
          LS.State.addLog("normal", prefix + "你置之一笑，未买老山客兜售的残图。");
        }
      } else if (urg.type === "sworn_offer") {
        if (optIdx === 0 && target && target.alive) {
          LS.State.adjustRel(p, target, { favor: 25, grace: 15 }, "义亲", { note: "撮土为香生死结义", heavyNote: true });
          LS.State.adjustRel(target, p, { favor: 25, grace: 15 }, "义亲", { note: "撮土为香生死结义", heavyNote: true });
          LS.State.recordLife(p, "与【" + target.name + "】斩鸡头烧黄纸结为异姓生死义亲", { social: 6, kindness: 4 }, true);
          LS.State.recordLife(target, "与【" + p.name + "】斩鸡头烧黄纸结为异姓生死义亲", { social: 4, kindness: 3 }, true);
          LS.State.addLog("important", prefix + "你与【" + target.name + "】当面撮土为香义结金兰，今后乱世守望相助！");
        } else {
          LS.State.addLog("normal", prefix + "你淡然推辞了结拜之议。");
        }
      } else if (urg.type === "dying_elder") {
        var lowManuals = LS.Data.MANUALS.filter(function (x) {
          return x.grade >= 7 && (!LS.State.isProtectedLocalSectManual || !LS.State.isProtectedLocalSectManual(x));
        });
        var midManuals = LS.Data.MANUALS.filter(function (x) {
          return (x.grade === 5 || x.grade === 6) && (!LS.State.isProtectedLocalSectManual || !LS.State.isProtectedLocalSectManual(x));
        });
        if (optIdx === 0 && (p.bag.neidan > 0 || p.skills.yishu.lv >= 45)) {
          if (p.bag.neidan > 0) LS.State.consumeItem(p, "neidan", 1);
          var savePool = (Math.random() < 0.72 || !midManuals.length) ? lowManuals : midManuals;
          var m = LS.State.pick(savePool.length ? savePool : LS.Data.MANUALS);
          var lr = LS.State.learnManual(p, m, false);
          p.fame += 16;
          LS.State.recordLife(p, "荒野救治垂死前辈，获赠《" + lr.label + "》", { kindness: 7, karma: -8 }, true);
          LS.State.addLog("important", prefix + "你竭力施救垂死老者，对方感念大恩，临别赠你《" + lr.label + "》！");
        } else if (optIdx === 2) {
          var elderChk = this.rollCheck(p, LS.Combat.calcPower(p), 52, "防备老者临终反扑");
          var woundNote = "";
          if (!elderChk.ok) {
            LS.Combat.inflictWound(p, LS.Data.BODY_PARTS[1], LS.State.randInt(10, 18), LS.State.randInt(6, 12), null);
            p.poisons.stagnant = LS.State.clamp((p.poisons.stagnant || 0) + 12, 0, 100);
            woundNote = "（老者回光返照拼死反扑，震伤你的躯干并透入残毒！）";
          }
          if (p.alive) {
            var gainW = LS.State.randInt(400, 1800);
            LS.State.addWen(p, gainW);
            p.infamy += 14;
            var robPool = (Math.random() < 0.82 || !midManuals.length) ? lowManuals : midManuals;
            var m2 = LS.State.pick(robPool.length ? robPool : LS.Data.MANUALS);
            var lr2 = LS.State.learnManual(p, m2, true);
            LS.State.recordLife(p, "荒僻处趁人之危结果重伤老者，夺钱" + LS.State.fmtWen(gainW) + "与《" + lr2.label + "》", { kindness: -10, karma: 14 }, true);
            LS.State.addLog("combat", prefix + "你心狠手辣趁火打劫，夺得 " + LS.State.fmtWen(gainW) + " 及血迹斑斑的《" + lr2.label + "》！" + woundNote, elderChk.tag);
            var selfEv = this;
            var witnesses = s.npcs.filter(function (o) {
              return o.alive && !o.prison && !o.cangue && (o.cangueDays || 0) <= 0 &&
                !LS.State.isChild(o) && o.partyLeaderId !== p.id && p.partyLeaderId !== o.id &&
                o.x === p.x && o.y === p.y && o.z === p.z;
            });
            if (witnesses.length > 0) {
              var courtCops = (LS.World && LS.World.getPresentCourtOfficers)
                ? LS.World.getPresentCourtOfficers(p.x, p.y, p.z).filter(function (o) {
                    return o.id !== p.id && o.partyLeaderId !== p.id;
                  })
                : [];
              if (courtCops.length > 0 && LS.World && LS.World.handleCrimeExposed) {
                LS.World.handleCrimeExposed(p, null, "murder", "荒僻处残害垂死老者夺财遭巡检官差撞破", { thirdPartySpotted: true });
              } else {
                // 荒野无官差在场：不越权签发朝廷海捕，改为散播凶名、挂本地风声，并按目击者大五与战力比抽签触发「路见不平·侠义惩凶」
                p.infamy += 8;
                if (LS.World && LS.World.markHeatSpot) {
                  LS.World.markHeatSpot(p, p.x, p.y, p.z, 12, 1);
                }
                var myTeamP = selfEv.calcActorTeamPower ? selfEv.calcActorTeamPower(p) : LS.Combat.calcPower(p);
                var heroPool = [{ hero: null, w: 14 }];
                witnesses.forEach(function (wNpc) {
                  var wProf = selfEv.getPersonalityProfile
                    ? selfEv.getPersonalityProfile(wNpc)
                    : { goodBias: 1, orderBias: 1 };
                  if (wProf.goodBias >= 0.95) {
                    LS.State.adjustRel(wNpc, p, { favor: -Math.round(12 * wProf.goodBias), hatred: Math.round(6 * wProf.goodBias) });
                  }
                  var wPow = selfEv.calcActorTeamPower ? selfEv.calcActorTeamPower(wNpc) : LS.Combat.calcPower(wNpc);
                  var powM = Math.pow(LS.State.clamp(wPow / Math.max(15, myTeamP), 0.18, 1.85), 2.0);
                  var relToP = LS.State.getRel(wNpc, p.id, p.name);
                  var bondDamp = (relToP.favor || 0) >= 35 ? 0.25 : 1.0;
                  var hw = 15 * wProf.goodBias * (0.55 + 0.45 * wProf.orderBias) * powM * bondDamp;
                  if (hw > 0.2) heroPool.push({ hero: wNpc, w: hw });
                });
                var pickedHero = selfEv.weightedPick ? selfEv.weightedPick(heroPool) : heroPool[0];
                if (pickedHero && pickedHero.hero) {
                  var hero = pickedHero.hero;
                  LS.State.addLog("combat", "【路见不平】同处的【" + hero.name + "】（" + hero.rank + "）撞见你残害垂死老者夺财，怒喝一声挺身仗义出手！");
                  var heroRes = LS.Combat.resolveDuel(hero, p, false, false, {
                    subduingCapture: true,
                    captureLabel: "侠义惩凶",
                    skipDefenderCheck: true
                  });
                  if (heroRes.win && p.alive) {
                    p.wounds.rleg.ext = LS.State.clamp(p.wounds.rleg.ext + 14, 0, 115);
                    var buryFee = Math.min(LS.State.getWen(p), Math.min(gainW, LS.State.randInt(180, 520)));
                    if (buryFee > 0) LS.State.payWen(p, buryFee, false);
                    hero.fame = (hero.fame || 0) + 8;
                    LS.State.addLog("combat", "【侠义惩凶】【" + hero.name + "】一招制住你重创腿筋，逼你吐出 " + LS.State.fmtWen(buryFee) + " 不义之财就地安葬老者遗骸，冷哼一声拂袖而去！");
                  } else if (p.alive) {
                    p.infamy += 6;
                    LS.State.addLog("combat", "【逞凶震退】你悍然挥兵震退仗义出手的【" + hero.name + "】，凶名愈盛（恶名 +6）！");
                  }
                } else {
                  LS.State.addLog("normal", "【旁人侧目】不远处的【" + witnesses[0].name + "】等人瞥见你杀人夺宝的狠辣行径，忌惮之下未敢多管闲事，但你的恶名已随之传开（恶名 +8）。");
                }
              }
            }
          }
        } else {
          LS.State.addLog("normal", prefix + "乱世凶险莫测，你未敢轻举妄动，悄然绕道离去。");
        }
      } else if (urg.type === "orphan_aftermath") {
        if (optIdx === 0) {
          s.npcSeq = (s.npcSeq || 450) + 1;
          var orphan = LS.State.createActor("npc_" + s.npcSeq, urg.childAge || 6, false, "child");
          var pSurname = (urg.parentName || "").charAt(0);
          if (pSurname) orphan.name = pSurname + orphan.name.slice(1);
          orphan.x = p.x; orphan.y = p.y; orphan.z = p.z;
          orphan.factionId = p.factionId || null;
          orphan.rankLv = p.factionId ? 0 : -1;
          orphan.rank = "义子";
          orphan.roleTag = "膝下养子";
          orphan.birthParentId = urg.parentId || null;
          orphan.birthParentName = urg.parentName || "亡故武人";
          orphan.secretKillerId = p.id;
          orphan.adoptedById = p.id;
          orphan.truthRevealed = false;
          if ((urg.childAge || 6) <= 5) {
            LS.State.adjustRel(orphan, p, { favor: 45, grace: 40 }, "义父");
          } else {
            LS.State.adjustRel(orphan, p, { favor: 8, grace: 18, hatred: 34, fear: 32 }, "义父");
          }
          LS.State.adjustRel(p, orphan, { favor: 30 }, "义子");
          LS.State.recordLife(orphan, "家门喋血后为【" + p.name + "】收于膝下抚养", null, true);
          LS.State.recordLife(p, "斩杀【" + orphan.birthParentName + "】后一念不忍，将其 " + orphan.age + " 岁遗孤【" + orphan.name + "】隐瞒身世收为义子", { kindness: 5, sensitivity: 3 }, true);
          s.npcs.push(orphan);
          LS.State.joinParty(p, orphan, "义子", 0);
          LS.State.addLog("important", prefix + "你拭去兵刃血迹，将这名 " + orphan.age + " 岁稚童揽入怀中隐瞒身世收为义子，取名/留名【" + orphan.name + "】带入同道队伍抚养。");
        } else if (optIdx === 1 && LS.State.payWen(p, 800, true)) {
          LS.State.recordLife(p, "留钱800文将【" + urg.parentName + "】遗孤托付古寺抚养", { kindness: 4, karma: -4 }, false);
          LS.State.addLog("normal", prefix + "你留下 800 文香油钱，将孩童托付给附近寺庙僧侣照看，转身隐入风尘。");
        } else {
          LS.State.recordLife(p, "对【" + urg.parentName + "】遗孤漠然置之，拂袖离去", { kindness: -4 }, false);
          LS.State.addLog("normal", prefix + "乱世人命如草芥，你未再多看那孩童一眼，收刀漠然离去。");
        }
      } else if (urg.type === "orphan_truth" && target && target.alive) {
        var oRel = LS.State.getRel(target, p.id, p.name);
        if (optIdx === 0) {
          if (oRel.grace + oRel.favor >= oRel.hatred + 25 && target.hidden.kindness >= 38) {
            LS.State.adjustRel(target, p, { hatred: -40, grace: 15, favor: 10 }, "义父");
            LS.State.recordLife(target, "知晓生父【" + target.birthParentName + "】死因真相，痛哭一场后念及多年养育大恩，放下了对【" + p.name + "】的仇怨", { kindness: 6, sensitivity: -6 }, true);
            LS.State.addLog("important", prefix + "你坦然闭目受戮，【" + target.name + "】颤抖举刀良久，终究掷刀跪地痛哭，念及多年养育之恩放下了这段血仇！");
          } else {
            LS.State.adjustRel(target, p, { hatred: 65 }, "杀父仇人");
            LS.State.recordLife(target, "知晓灭门身世真相，与养父【" + p.name + "】恩断义绝拔刃复仇", { sensitivity: 12, kindness: -6 }, true);
            LS.State.addLog("combat", prefix + "【" + target.name + "】双目泣血厉啸：「杀父之仇不共戴天！」当场挥刃向你劈来！");
            LS.Combat.resolveDuel(target, p, true, false);
          }
        } else {
          LS.State.adjustRel(target, p, { hatred: 75, favor: -50 }, "杀父仇人");
          LS.State.addLog("combat", prefix + "你冷声弹压欲清理门户，【" + target.name + "】彻底决裂挺兵死斗！");
          LS.Combat.resolveDuel(p, target, true, false);
        }
      } else if (urg.type === "npc_extort" && target && target.alive) {
        if (optIdx === 1 && LS.State.payWen(p, urg.fee, false)) {
          LS.State.addWen(target, urg.fee);
          LS.State.addLog("normal", prefix + "你破财消灾丢出 " + LS.State.fmtWen(urg.fee) + " 买路钱，【" + target.name + "】掂了掂钱袋狞笑退开。");
        } else {
          LS.State.addLog("combat", prefix + "你冷笑拒绝勒索，与【" + target.name + "】当街拔刃相向！");
          LS.Combat.resolveDuel(target, p, true, false);
        }
      } else if (urg.type === "npc_peddle" && target && target.alive) {
        if (optIdx === 0 && LS.State.payWen(p, urg.price, true)) {
          LS.State.addWen(target, urg.price);
          var pm = LS.Data.getManualMeta(urg.manualId);
          if (pm) {
            var plr = LS.State.learnManual(p, pm, true);
            LS.State.addLog("important", prefix + "你掏出 " + LS.State.fmtWen(urg.price) + " 买下【" + target.name + "】怀中旧卷，习得《" + plr.label + "》！");
          }
        } else {
          LS.State.addLog("normal", prefix + "你摇了摇头，回绝了【" + target.name + "】兜售的旧书。");
        }
      } else if (urg.type === "auction_ambush" && target && target.alive) {
        if (optIdx === 0) {
          LS.State.addLog("combat", prefix + "夜巷杀机骤现！你护紧刚拍下的【" + (urg.lotName || "奇珍") + "】，拔刃迎击眼红截道的【" + target.name + "】！");
          LS.Combat.resolveDuel(target, p, true, false);
        } else {
          var escChk = this.rollCheck(p, p.skills.qinggong.lv + p.attrs.agi * 0.45, 56, "夜巷脱身");
          if (escChk.ok) {
            LS.State.addLog("normal", prefix + "你借夜色矮墙飞身掠出重围，将尾随觊觎的【" + target.name + "】甩在身后。", escChk.tag);
          } else {
            LS.State.addLog("combat", prefix + "【" + target.name + "】早堵死了巷口退路，狞笑着扑上抢宝！", escChk.tag);
            LS.Combat.resolveDuel(target, p, true, false);
          }
        }
      } else if (urg.type === "player_jailed") {
        if (!p.prison) return;
        if (urg.isDeathRow) {
          if (optIdx === 1 && LS.World && LS.World.bribeDeathRow) {
            LS.World.bribeDeathRow(p);
          } else if (optIdx === 0 && LS.World && LS.World.attemptPrisonBreak) {
            LS.World.attemptPrisonBreak(p, "canal");
          } else if (LS.Combat && LS.Combat.expelPoisonByQi) {
            LS.Combat.expelPoisonByQi(p, false);
          }
        } else {
          if (optIdx === 0 && LS.World && LS.World.payJailerBribe) {
            if (!LS.World.payJailerBribe(p)) {
              LS.State.addLog("normal", prefix + "囊中钱钞不足孝敬牢头，只得咬牙硬挺。");
            }
          } else if (optIdx === 1 && LS.World && LS.World.bailPrisoner) {
            LS.World.bailPrisoner(p, p);
          } else if (LS.World && LS.World.isCorruptGovernor && LS.World.isCorruptGovernor()) {
            p.wounds.torso.ext = LS.State.clamp(p.wounds.torso.ext + 8, 0, 110);
            LS.State.addLog("combat", prefix + "你冷脸拒交开光照常例钱，恶牢头恼羞成怒赏了你几记杀威水火棍（躯干外伤+8）！");
          } else {
            LS.State.addLog("normal", prefix + "你冷哼一声盘膝入定，牢头讨了个没趣骂骂咧咧走开。");
          }
        }
      } else if (urg.type === "evidence_embezzled" || urg.type === "gear_embezzled") {
        if (target && target.alive) {
          LS.State.adjustRel(p, target, { hatred: 75, favor: -70 }, "贪墨死仇");
        }
        LS.State.addLog(
          "important",
          prefix + (optIdx === 0
            ? "你将贪官与恶牢头死死记入血仇账本，准备破狱钻入 (0,0,-1) 暗渠鬼市寻回【" + (urg.itemName || "爱物") + "】！"
            : "你强压胸中怒火，决意先脱困出狱再赴鬼市与州衙算总账。")
        );
      } else if (urg.type === "kin_jailed") {
        if (optIdx === 0 && target && target.alive && target.prison) {
          if (p.x === 0 && p.y === 0 && p.z === 0) {
            LS.State.addLog("important", prefix + "你现已在洛州孤城，可直接在【百业 -> 本地坊市 · 洛州州狱】或人物名刺中代缴赎银保释或拔刀劫牢救出【" + target.name + "】！");
            if (!isAuto && LS.UI && LS.UI.openPrisonModal) setTimeout(function () { LS.UI.openPrisonModal(); }, 30);
          } else {
            p.autoDest = { x: 0, y: 0, z: 0 };
            LS.State.addLog("important", prefix + "情义重于泰山！你已设定目标赶赴 (0,0,0) 洛州孤城州狱，准备营救【" + target.name + "】！");
          }
        } else {
          LS.State.addLog("normal", prefix + "你权衡自身处境险恶，暂未贸然前往洛州州狱涉险。");
        }
      } else if (urg.type === "kin_injured") {
        if (optIdx === 0 && target && target.alive) {
          var aidWen = Math.min(1800, Math.max(0, LS.State.getTotalWen(p) - 400));
          if (aidWen >= 600 && LS.State.payWen(p, aidWen, true)) {
            LS.State.addWen(target, aidWen);
            LS.Data.BODY_PARTS.forEach(function (bp) {
              target.wounds[bp.id].ext = Math.max(0, target.wounds[bp.id].ext - 18);
              target.wounds[bp.id].int = Math.max(0, target.wounds[bp.id].int - 14);
            });
            LS.State.adjustRel(target, p, { favor: 18, grace: 22 }, null, { note: "重伤困顿蒙其汇银施药" });
            LS.State.addLog("important", prefix + "你托驿使加急汇去药资 " + LS.State.fmtWen(aidWen) + " 接济【" + target.name + "】延医抓药，对方伤势大缓、铭记厚恩！");
          } else {
            p.autoDest = { x: target.x, y: target.y, z: target.z, label: target.name };
            LS.State.addLog("important", prefix + "你囊中余钱暂紧，遂亲自启程赶赴 (" + target.x + "," + target.y + "," + target.z + ") 接应重伤的【" + target.name + "】！");
          }
        } else {
          LS.State.addLog("normal", prefix + "你修书一封嘱【" + (target ? target.name : "故人") + "】安心静养，暂未汇银远赴。");
        }
      } else if (urg.type === "scheme_detected" && target && target.alive) {
        target.schemingTargetId = null;
        target.schemingUntilTick = 0;
        if (optIdx === 0) {
          LS.State.adjustRel(target, p, { hatred: 35, fear: 15, favor: -35 });
          LS.State.adjustRel(p, target, { hatred: 35, favor: -35 });
          LS.State.addLog("combat", prefix + "你一把掀翻酒盏冷笑揭穿【" + target.name + "】笑里藏刀的伎俩，对方脸色铁青拂袖退去！");
        } else {
          LS.State.adjustRel(p, target, { hatred: 25, favor: -20 });
          LS.State.addLog("normal", prefix + "你不动声色借故泼去毒酒，暗中将【" + target.name + "】列入重点提防名册。");
        }
      } else if (urg.type === "leverage_blackmail" && target && target.alive) {
        var hFee = urg.fee || 400;
        LS.State.adjustRel(target, p, { leverage: -100 }, null, { leverageNote: "", noTouch: true });
        if (optIdx === 0 && LS.State.payWen(p, hFee, true)) {
          LS.State.addWen(target, hFee);
          LS.State.addLog("social", prefix + "【买断阴私】你破财交付 " + LS.State.fmtWen(hFee) + " 封口银，【" + target.name + "】收钱颌首，焚毁字据不再提「" + (urg.secretStr || "旧事") + "」。");
        } else if (optIdx === 1) {
          LS.State.adjustRel(target, p, { hatred: 32, favor: -35 });
          LS.State.addLog("combat", prefix + "你岂肯受小人拿捏，当即按刃上前与【" + target.name + "】翻脸搏杀！");
          LS.Combat.resolveDuel(p, target, true, false);
        } else {
          p.infamy = (p.infamy || 0) + 8;
          if (p.jobSlotId && LS.Industry && LS.Industry.getIndustryById) {
            var pInd = LS.Industry.getIndustryById(p.jobSlotId);
            var pBoss = pInd && LS.Industry.getShopExaminer ? LS.Industry.getShopExaminer(pInd) : null;
            if (pBoss && pBoss.alive) {
              LS.State.adjustRel(pBoss, p, { suspicion: 28, favor: -18, hatred: 12 }, null, { note: "听闻外人抖落其阴私劣迹" });
            }
          }
          LS.State.addLog("combat", prefix + "你冷脸拒付封口钱，【" + target.name + "】怀恨将你「" + (urg.secretStr || "阴私") + "」四处张扬，令你恶名+8且招致掌事猜忌！");
        }
      } else if (urg.type === "scorn_bully" && target && target.alive) {
        var bFee = urg.fee || 60;
        if (optIdx === 1 && LS.State.payWen(p, bFee, false)) {
          LS.State.addWen(target, bFee);
          LS.State.addLog("normal", prefix + "你暂忍一时丢出 " + LS.State.fmtWen(bFee) + " 碎银，【" + target.name + "】嗤笑一声侧身放行。");
        } else {
          LS.State.addLog("combat", prefix + "人善被人骑！你沉喝一声挥兵迎向欺上门来的【" + target.name + "】！");
          var bRes = LS.Combat.resolveDuel(p, target, false, false);
          if (bRes.win && target.alive && LS.State.flipScornToRespect) {
            LS.State.flipScornToRespect(target, p, 22);
          }
        }
      }
    },

    tickUrgentExpirations: function () {
      var s = LS.State.current;
      if (!s || !s.urgentBox.length) return;
      var p = s.player;
      for (var i = s.urgentBox.length - 1; i >= 0; i--) {
        var u = s.urgentBox[i];
        if (u.type === "player_jailed" && p && !p.prison) {
          s.urgentBox.splice(i, 1);
          continue;
        }
        if (u.type === "kin_jailed" && u.npcId) {
          var kn = LS.State.findActor(u.npcId);
          if (!kn || !kn.alive || !kn.prison) {
            s.urgentBox.splice(i, 1);
            continue;
          }
        }
        if (u.type === "kin_injured" && u.npcId) {
          var inNpc = LS.State.findActor(u.npcId);
          if (!inNpc || !inNpc.alive || LS.State.totalWounds(inNpc).sum < 35) {
            s.urgentBox.splice(i, 1);
            continue;
          }
        }
        // 当面结义/招揽若对方或主角已离开同格，自动销单不再留死信
        if ((u.type === "sworn_offer" || u.type === "faction_invite") && u.npcId && p) {
          var fn = LS.State.findActor(u.npcId);
          if (!fn || !fn.alive || fn.prison || p.prison || fn.x !== p.x || fn.y !== p.y || fn.z !== p.z) {
            s.urgentBox.splice(i, 1);
            continue;
          }
        }
        if (s.tick >= u.expireTick) {
          var autoOpt = this.pickAutoOptionByPersonality(s.player, u);
          this.resolveUrgent(u.id, autoOpt, true);
        }
      }
    }
  });
})(window.LS = window.LS || {});
