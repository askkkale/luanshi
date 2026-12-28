(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};

  // T0 即时当面危机事件（未开急报暂停时当场按大五+战力差+伤势直决，绝不在信箱干等 30 天）
  var T0_URGENT_TYPES = [
    "nemesis_hunt", "npc_extort", "auction_ambush", "scheme_detected",
    "orphan_truth", "dying_elder", "orphan_aftermath", "npc_peddle", "secret_map"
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
    },

    // =========================================================================
    // 2. 内在心魔与环境触发器（v2.1.3 下调老山客残图售价至 1.8~2.4 两，归还勘测与奇遇价值）
    // =========================================================================
    runInternalTrigger: function (actor, hereNpcs) {
      var h = actor.hidden;

      var madnessRisk = (h.sensitivity >= 74 || actor.poisons.illusion >= 24 || h.karma >= 80);
      if (madnessRisk && Math.random() < 0.14) {
        var wilChk = this.rollCheck(actor, actor.attrs.wil + Math.round(actor.skills.neigong.lv * 0.25), 68, "定力镇魔");
        if (wilChk.ok) {
          if (h.sensitivity > 74) h.sensitivity = LS.State.clamp(h.sensitivity - 3, 68, 100);
          if (actor.isPlayer) {
            LS.State.addLog("normal", "行功之际心魔翻涌，你强守灵台清明压下躁血。", wilChk.tag);
          }
        } else {
          LS.Combat.inflictWound(actor, LS.Data.BODY_PARTS[0], 0, LS.State.randInt(10, 22), null);
          if (!actor.alive) return true;
          if (hereNpcs.length > 0 && (actor.poisons.illusion >= 20 || h.sensitivity >= 82)) {
            var victim = LS.State.pick(hereNpcs);
            actor.infamy += 8;
            if (actor.isPlayer) {
              LS.State.addLog("combat", "【走火入魔·连锁发狂】你镇魔失败双目赤红，幻象丛生之下竟挥刃扑向身旁的【" + victim.name + "】！", wilChk.tag);
            }
            LS.Combat.resolveDuel(actor, victim, true, !actor.isPlayer && !victim.isPlayer);
          } else if (actor.isPlayer) {
            LS.State.addLog("combat", "【心魔反噬】你运功岔气走火入魔，呕出一口逆血，头部识海受创！", wilChk.tag);
          }
        }
        return true;
      }

      if (h.luck <= 26 && Math.random() < 0.1) {
        var agiChk = this.rollCheck(actor, actor.attrs.agi + Math.round(actor.skills.qinggong.lv * 0.3), 58, "敏捷避祸");
        if (!agiChk.ok) {
          var part = LS.State.pick(LS.Data.BODY_PARTS);
          LS.Combat.inflictWound(actor, part, LS.State.randInt(8, 18), 0, null);
          if (actor.isPlayer && actor.alive) {
            LS.State.addLog("combat", "乱世祸从天降，流矢飞石擦身而过，你闪避不及伤及" + part.name + "！", agiChk.tag);
          }
        } else if (actor.isPlayer) {
          LS.State.addLog("normal", "街角冷箭骤发，你警觉侧身险险避过一场无妄血光。", agiChk.tag);
        }
        return true;
      }

      if (actor.attrs.int >= 62 && h.discipline >= 60 && Math.random() < 0.08) {
        var best = LS.Combat.getBestCombatSkill(actor);
        var g = LS.State.gainSkill(actor, best.id, 4);
        if (actor.isPlayer) {
          LS.State.addLog("important", "【武道顿悟】观天地风雷有所触动，你的「" + best.name + "」豁然贯通（造诣 +" + g + "）！");
        }
        return true;
      }
      return false;
    },

    runEnvironmentTrigger: function (actor) {
      var x = actor.x, y = actor.y, z = actor.z;
      var dis = LS.World.getDisasterAt(x, y);

      if (dis && Math.random() < 0.22) {
        if (dis.id === "plague") {
          var conChk = this.rollCheck(actor, actor.attrs.con + Math.round(actor.skills.yishu.lv * 0.4), 60, "体魄抗疫");
          if (!conChk.ok) {
            actor.poisons.blood = LS.State.clamp(actor.poisons.blood + 10, 0, 100);
            actor.poisons.erode = LS.State.clamp(actor.poisons.erode + 6, 0, 100);
            if (actor.isPlayer) LS.State.addLog("combat", "【瘴疫侵体】此地疫气弥漫，你不慎染上血毒与阴损蚀毒！", conChk.tag);
          }
          return true;
        }
        if (dis.id === "war") {
          var bandChk = this.rollCheck(actor, LS.Combat.calcPower(actor), 64, "武力震慑溃兵");
          if (bandChk.ok) {
            var lootW = LS.State.randInt(180, 680);
            LS.State.addWen(actor, lootW);
            if (actor.isPlayer) LS.State.addLog("combat", "几名乱世溃兵妄图抢掠，被你反手击溃，缴获散钱 " + LS.State.fmtWen(lootW) + "。", bandChk.tag);
          } else {
            var lostW = Math.min(LS.State.getWen(actor), LS.State.randInt(150, 950));
            LS.State.payWen(actor, lostW, false);
            var lostCargoNote = "";
            if (LS.State.getCargoUsed(actor) > 0 && Math.random() < 0.55) {
              var cKeys = Object.keys(actor.cargo);
              if (cKeys.length) {
                var cId = LS.State.pick(cKeys);
                var cLost = LS.State.removeCargo(actor, cId, Math.max(1, Math.round(actor.cargo[cId].qty * 0.4)));
                var gm = LS.Data.getGoodMeta(cId);
                if (cLost > 0 && gm) lostCargoNote = "、被抢走货担【" + gm.name + "×" + cLost + "担】";
              }
            }
            LS.Combat.inflictWound(actor, null, 10, 0, null);
            if (actor.isPlayer && actor.alive) {
              LS.State.addLog("combat", "遭大股流寇溃兵冲击，损失盘缠 " + LS.State.fmtWen(lostW) + lostCargoNote + "并挂彩受伤！", bandChk.tag);
            }
          }
          return true;
        }
      }

      var gravesHere = LS.State.current.graves.filter(function (g) {
        return !g.looted && g.x === x && g.y === y && g.z === z;
      });
      if (!actor.isPlayer && gravesHere.length === 0 && z === 0 && (actor.stamina || 0) >= 28 && !LS.State.isChild(actor)) {
        var subTomb = LS.State.current.graves.filter(function (g) {
          return !g.looted && g.isDungeon && g.x === x && g.y === y && g.z === -1;
        })[0];
        if (subTomb) {
          var dProf = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : { expBias: 1, evilBias: 0.6, chaosBias: 1 };
          var dFac = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
          var dRightDamp = (dFac && (dFac.righteous || dFac.line === "court")) ? 0.16 : 1.0;
          var diveTombP = LS.State.clamp(0.08 * dProf.expBias * (0.35 + 0.75 * dProf.evilBias) * dProf.chaosBias * dRightDamp, 0.004, 0.30);
          if (Math.random() < diveTombP) {
            var subNdT = LS.World.getSparseNode(x, y, -1, true);
            if (!subNdT.unlockedZ) {
              var kChk = this.rollCheck(actor, Math.round((actor.skills.kance.lv || 0) + (actor.attrs.int || 35) * 0.4), 46, "寻穴定墓");
              if (!kChk.ok) return false;
              subNdT.unlockedZ = true;
              subNdT.tombDungeonId = subTomb.id;
            }
            if (LS.World.moveActor(actor, 0, 0, -1, false)) return true;
          }
        }
      }
      if (gravesHere.length > 0) {
        if (actor.isPlayer) {
          var g0 = gravesHere[0];
          LS.State.addLog("important", g0.isDungeon
            ? ("幽暗处隐现【" + g0.name + "】的地底古墓墓门（当前进度 " + (g0.depth || 0) + "/3 层，可在【舆图】下方「同格荒冢碑林」卡片逐层探索）！")
            : ("荒草间矗立着【" + g0.name + "】的无主孤冢（可在【舆图】下方「同格荒冢碑林」卡片亲手挖掘）！"));
          return true;
        } else {
          var tProf = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : { expBias: 1, evilBias: 0.6, chaosBias: 1 };
          var aFacT = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
          var rightDamp = (aFacT && (aFacT.righteous || aFacT.line === "court")) ? 0.22 : 1.0;
          var targetG = gravesHere[0];
          var depthBoost = (targetG.depth || 0) > 0 ? 3.2 : (z < 0 ? 2.1 : 1.0);
          var tombProb = LS.State.clamp(0.065 * depthBoost * tProf.expBias * (0.40 + 0.75 * tProf.evilBias) * tProf.chaosBias * rightDamp, 0.005, 0.68);
          if (Math.random() < tombProb) {
            if (targetG.isDungeon && (targetG.depth || 0) === 0) {
              var needTorch = (actor.bag.torch || 0) < 1;
              var needShovel = (actor.bag.shovel || 0) < 1;
              var toolFee = (needTorch ? 45 : 0) + (needShovel ? 180 : 0);
              if (toolFee > 0) {
                if (!LS.State.payWen(actor, toolFee, true)) return false;
                if (needTorch) LS.State.addItem(actor, "torch", 1);
                if (needShovel) LS.State.addItem(actor, "shovel", 1);
              }
            }
            var stepOk = LS.World.exploreTombDungeon(actor, targetG.id);
            // 后台 NPC 4日步长守恒：若首层破关顺利且体力伤势完好，同一4日轮询内可顺势再探一层
            if (stepOk && !targetG.looted && actor.alive && (actor.stamina || 0) >= 26 && !this.hasCriticalWoundOrPoison(actor)) {
              LS.World.exploreTombDungeon(actor, targetG.id);
            }
            if (targetG.looted) {
              LS.State.addLog("world", "【古墓遭掘】传闻【" + actor.name + "】深入 (" + x + "," + y + "," + z + ") 破解墓室机关，掘空了【" + targetG.name + "】的古墓秘藏！");
              if (targetG.isPlayerGen && LS.State.current.player.alive) {
                LS.State.adjustRel(LS.State.current.player, actor, { hatred: 65 }, "盗墓仇敌");
              }
            }
            return true;
          }
        }
      }

      if (actor.isPlayer) {
        var curTer = LS.World.getTerrainAt(x, y, z);
        var isWildOrDeep = !curTer || !curTer.hasMarket || z !== 0;
        var sCurEnv = LS.State.current;
        var tickNow = sCurEnv ? sCurEnv.tick : 1;
        if (isWildOrDeep && tickNow >= (actor.dyingElderCdTick || 0) && Math.random() < 0.003) {
          actor.dyingElderCdTick = tickNow + 270;
          this.pushUrgent({
            type: "dying_elder",
            title: "荒僻险地偶遇重伤垂死的白发武者",
            desc: "你在人迹罕至处撞见一名浑身浴血的老武者靠石喘息，怀中似揣着一册秘籍。救人需耗九转护脉丹或高明医术；趁火打劫须防其临终反扑，且损阴德结恶名。",
            options: ["耗丹药/医术救治", "多一事不如少一事", "趁火打劫杀人夺经"]
          });
          return true;
        }
        if (isWildOrDeep && tickNow >= (actor.secretMapCdTick || 0) && Math.random() < 0.0045) {
          var realMapSpots = [];
          for (var mx = -6; mx <= 6; mx++) {
            for (var my = -6; my <= 6; my++) {
              [-2, -1, 1, 2].forEach(function (mz) {
                var exNd = LS.World.getSparseNode(mx, my, mz, false);
                if (exNd && exNd.resource) {
                  if (exNd.resource.stock > 0) realMapSpots.push({ x: mx, y: my, z: mz });
                  return;
                }
                if (LS.World.getPotentialResource(mx, my, mz)) {
                  realMapSpots.push({ x: mx, y: my, z: mz });
                }
              });
            }
          }
          if (realMapSpots.length > 0) {
            var spPick = LS.State.pick(realMapSpots);
            var askPrice = LS.State.randInt(18, 24) * 100;
            actor.secretMapCdTick = tickNow + 160;
            this.pushUrgent({
              type: "secret_map",
              price: askPrice,
              title: "落魄老山客兜售深层秘藏残图",
              desc: "一名满身泥腥的老山客神神秘秘凑近，愿以 " + LS.State.fmtWen(askPrice) + " 捡漏价出售一处深层矿脉或古墓的堪舆残图。",
              tx: spPick.x,
              ty: spPick.y,
              tz: spPick.z,
              options: ["花 " + LS.State.fmtWen(askPrice) + " 买下残图", "挥手驱离"]
            });
            return true;
          }
        }
      }
      return false;
    },

    // =========================================================================
    // 3. 全因素连续概率人际与阴谋推演引擎
    // （v2.1.3 拆分图钱摸包/江湖盗书与边际家产连续衰减、去巧工扒手化、schemingTargetId 逾期自清、闹市杀人立案修复）
    // =========================================================================
    calcActorTeamPower: function (actor) {
      if (!actor || !actor.alive) return 5;
      var sum = LS.Combat.calcPower(actor);
      var mates = LS.State.getPartyMembers(actor, true).filter(function (m) {
        return m.id !== actor.id && m.alive && !m.prison && !LS.State.isChild(m) && m.x === actor.x && m.y === actor.y;
      });
      mates.forEach(function (m) {
        sum += Math.round(LS.Combat.calcPower(m) * 0.42);
      });
      return sum;
    },

    // v2.1.5_2 综合评估目标怀揣秘籍的黑市估值与对观察者主辅修/破阶的契合度（消除富豪或外系武人为九品烂大街杂书当街动刀摸包）
    getBestStealableManualInfo: function (target, viewer) {
      if (!target || !target.bookProgress) return { grade: 0, valueWen: 0, fitMult: 0, effVal: 0 };
      var gradeValMap = { 1: 140000, 2: 85000, 3: 46000, 4: 22000, 5: 10500, 6: 4800, 7: 2200, 8: 850, 9: 350 };
      var vSpec = (viewer && this.pickSpecializedMartialPool) ? this.pickSpecializedMartialPool(viewer) : { main: "quanzhang", sub: "qinggong" };
      var isCivilian = !!(viewer && (viewer.roleTag === "四方行商" || viewer.roleTag === "坐堂名医" || viewer.roleTag === "铸兵名匠"));
      var best = { grade: 0, valueWen: 0, fitMult: 0, effVal: 0 };
      var keys = Object.keys(target.bookProgress);
      for (var i = 0; i < keys.length; i++) {
        var m = LS.Data.getManualMeta(keys[i]);
        if (!m || (viewer && viewer.bookProgress && viewer.bookProgress[m.id])) continue;
        var baseVal = gradeValMap[m.grade] || (m.price || 600);
        var viewerBestG = 10;
        if (viewer && viewer.bookProgress) {
          var vks = Object.keys(viewer.bookProgress);
          for (var j = 0; j < vks.length; j++) {
            var vm = LS.Data.getManualMeta(vks[j]);
            if (vm && vm.skill === m.skill && vm.grade < viewerBestG) viewerBestG = vm.grade;
          }
        }
        var improvesGuide = m.grade < viewerBestG;
        var fitMult;
        if (isCivilian) {
          fitMult = m.grade <= 4 ? 0.25 : 0.04;
        } else if (m.skill === vSpec.main) {
          var mainUrgent = viewerBestG >= 10 || (LS.State.isAtBreakGate && LS.State.isAtBreakGate(viewer, m.skill));
          fitMult = improvesGuide ? (mainUrgent ? 1.85 : 1.40) : 0.16;
        } else if (m.skill === vSpec.sub || m.skill === "neigong" || m.skill === "qinggong" || m.skill === "huti") {
          fitMult = improvesGuide ? 0.88 : 0.14;
        } else {
          fitMult = m.grade <= 4 ? 0.38 : 0.10;
        }
        var effVal = Math.round(baseVal * fitMult);
        if (effVal > best.effVal) {
          best = { grade: m.grade, valueWen: baseVal, fitMult: fitMult, effVal: effVal };
        }
      }
      return best;
    },

    hasSameCityShopRivalry: function (a, b) {
      if (!a || !b || !Array.isArray(a.estates) || !a.estates.length || !Array.isArray(b.estates) || !b.estates.length) return false;
      if (!LS.Industry || !LS.Industry.getIndustryById) return false;
      for (var i = 0; i < a.estates.length; i++) {
        var ia = LS.Industry.getIndustryById(a.estates[i]);
        if (!ia) continue;
        for (var j = 0; j < b.estates.length; j++) {
          var ib = LS.Industry.getIndustryById(b.estates[j]);
          if (ib && ia.cityKey === ib.cityKey && ia.type === ib.type) return true;
        }
      }
      return false;
    },

    deduceSocialAction: function (actor, peers) {
      var s = LS.State.current;
      if (!s || !actor || !actor.alive || actor.prison || actor.cangue || (actor.cangueDays || 0) > 0 || LS.State.isChild(actor)) {
        return false;
      }

      var self = this;
      var tick = s.tick || 1;

      // v2.1.3 敬酒铺垫（schemingTargetId）到期或目标已死/在押时自动清空解锁，根除终身无法新铺垫 Bug
      if (actor.schemingTargetId) {
        var scRef = LS.State.findActor(actor.schemingTargetId);
        if (tick > (actor.schemingUntilTick || 0) || !scRef || !scRef.alive || scRef.prison) {
          actor.schemingTargetId = null;
          actor.schemingUntilTick = 0;
        }
      }

      var validPeers = (peers || []).filter(function (o) {
        if (!o || !o.alive || o.id === actor.id || o.prison || LS.State.isChild(o)) return false;
        if (o.partyLeaderId === actor.id || actor.partyLeaderId === o.id) return false;
        if (actor.partyLeaderId && actor.partyLeaderId === o.partyLeaderId) return false;
        return true;
      });
      if (!validPeers.length) return false;

      if (!actor.socialCd || typeof actor.socialCd !== "object") actor.socialCd = {};

      var shuffle = function (arr) {
        var copy = arr.slice();
        for (var i = copy.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
        }
        return copy;
      };
      var priorityList = [];
      var priorityIds = {};
      if (actor.schemingTargetId && (actor.schemingUntilTick || 0) >= tick) {
        for (var si = 0; si < validPeers.length; si++) {
          if (validPeers[si].id === actor.schemingTargetId) {
            priorityList.push(validPeers[si]);
            priorityIds[validPeers[si].id] = true;
            break;
          }
        }
      }
      if (actor.x === 0 && actor.y === 0 && actor.z === 0 && actor.factionId === "gov_luozhou") {
        var wantedPeers = shuffle(validPeers.filter(function (o) {
          return !priorityIds[o.id] && (o.bounty || 0) >= 3 && o.factionId !== "gov_luozhou";
        }));
        for (var wi = 0; wi < Math.min(3, wantedPeers.length); wi++) {
          priorityList.push(wantedPeers[wi]);
          priorityIds[wantedPeers[wi].id] = true;
        }
      }
      var knownList = [];
      var otherList = [];
      validPeers.forEach(function (o) {
        if (priorityIds[o.id]) return;
        var r = actor.relLedger && actor.relLedger[o.id];
        if (r && ((r.favor || 0) >= 15 || (r.hatred || 0) >= 15 || (r.grace || 0) >= 15 || r.title)) {
          knownList.push(o);
        } else {
          otherList.push(o);
        }
      });
      var sample = priorityList.slice(0, 4);
      var actorFacPre = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
      var canHuntWanted = (actor.factionId === "gov_luozhou") || !!(actorFacPre && actorFacPre.righteous);
      if (canHuntWanted && sample.length < 4) {
        var minHuntB = (actor.factionId === "gov_luozhou") ? 3 : 6;
        var extraWanted = shuffle(validPeers.filter(function (o) {
          return !priorityIds[o.id] && (o.bounty || 0) >= minHuntB && (!actor.factionId || o.factionId !== actor.factionId);
        }));
        for (var ewi = 0; ewi < Math.min(2, extraWanted.length) && sample.length < 4; ewi++) {
          sample.push(extraWanted[ewi]);
          priorityIds[extraWanted[ewi].id] = true;
        }
      }
      var remSlots = 6 - sample.length;
      var kTake = Math.min(2, remSlots, knownList.length);
      sample = sample.concat(shuffle(knownList).slice(0, kTake));
      sample = sample.concat(shuffle(otherList).slice(0, Math.max(0, 6 - sample.length)));
      if (sample.length < 6) {
        var pickedIds = {};
        sample.forEach(function (o) { pickedIds[o.id] = true; });
        shuffle(validPeers).forEach(function (o) {
          if (sample.length < 6 && !pickedIds[o.id]) {
            sample.push(o);
            pickedIds[o.id] = true;
          }
        });
      }

      var prof = this.getPersonalityProfile(actor);
      var actorFac = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
      var isRighteousMember = !!(actorFac && (actorFac.righteous || actorFac.line === "court"));
      var myPow = LS.Combat.calcPower(actor);
      var myTeamPow = this.calcActorTeamPower(actor);
      var myBestSk = LS.Combat.getBestCombatSkill(actor);
      var myCash = LS.State.getWen(actor);
      var myTotalWen = LS.State.getTotalWen(actor);
      var myEstateCnt = (actor.estates && actor.estates.length) ? actor.estates.length : 0;
      var myPassiveDaily = (LS.Industry && LS.Industry.getExpectedDailyPassiveWen) ? LS.Industry.getExpectedDailyPassiveWen(actor) : 0;
      var myJobInd = (actor.jobSlotId && LS.Industry && LS.Industry.getIndustryById) ? LS.Industry.getIndustryById(actor.jobSlotId) : null;
      var myJobTier = (myJobInd && LS.Industry.getActorStaffTier) ? LS.Industry.getActorStaffTier(actor, myJobInd) : null;
      var isDignifiedOwnerOrMaster = myEstateCnt > 0 || actor.roleTag === "坐堂名医" || actor.roleTag === "铸兵名匠" || actor.roleTag === "隐世术士";
      var myAnchorWealth = Math.max(
        320,
        myTotalWen + myEstateCnt * 24000 + (actor.jobSlotId ? (myJobTier === "formal" ? 3400 : 2100) : 0) + myPassiveDaily * 32 + (isRighteousMember ? 1600 : 0)
      );
      var myStanceScore = prof.stanceScore;

      var x = actor.x, y = actor.y, z = actor.z;
      var t = LS.World.getTerrainAt(x, y, z);
      var turfFac = LS.World.getFactionAt(x, y, z);
      var localHeatLv = (LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(actor, x, y, z) : 0;
      var heatCrimeDamp = localHeatLv >= 2 ? 0.10 : (localHeatLv === 1 ? 0.25 : 1.0);
      var turfDet = 0;
      if (x === 0 && y === 0 && z === 0) {
        var nd0 = LS.World.getSparseNode(0, 0, 0, false);
        var sec0 = (nd0 && nd0.security !== undefined) ? nd0.security : 80;
        var cops0 = LS.World.getGovOfficersAt ? LS.World.getGovOfficersAt(0, 0, 0).length : 0;
        turfDet = LS.State.clamp(Math.round(sec0 * 0.48) + Math.min(5, cops0) * 10, 0, 92);
      } else if (turfFac && turfFac.line === "jianghu") {
        var turfLead = turfFac.leaderId ? LS.State.findActor(turfFac.leaderId) : null;
        var hasChiefOnDuty = !!(turfLead && turfLead.alive);
        turfDet = (actor.factionId === turfFac.id)
          ? (turfFac.righteous ? 58 : (hasChiefOnDuty ? 52 : 34))
          : (turfFac.righteous ? 48 : (hasChiefOnDuty ? 38 : 28));
      } else if (t.hasMarket && z === 0) {
        turfDet = 26;
      }

      // v2.1.5_2 将正规铺面挂职（jobSlotId）纳入身份饭碗顾忌，并区分良民审慎自律与无业凶徒贪婪本性
      var statusBag =
        (isRighteousMember ? 28 : (actorFac && turfFac && actorFac.id === turfFac.id ? 10 : 0)) +
        (myEstateCnt > 0 ? 28 : 0) +
        (actor.jobSlotId ? (myJobTier === "formal" ? 20 : 14) : 0) +
        (isDignifiedOwnerOrMaster ? 16 : 0) +
        ((actor.fame || 0) >= 45 ? 12 : 0);
      var prudence = (((actor.attrs && actor.attrs.int) || 35) * 0.45) + (prof.discipline * 0.55);
      var prudenceScale = 0.62 + (prudence / 100) * 0.82;
      var hasSteadyLivelihood = !!(actor.jobSlotId || myEstateCnt > 0 || isDignifiedOwnerOrMaster || isRighteousMember);
      var focusRestraint = (actor.starveDays || 0) >= 1
        ? 1.0
        : (hasSteadyLivelihood && (actor.intent === "martial" || actor.intent === "wealth")
          ? 0.62
          : (actor.intent === "survive" ? 0.55 : 0.92));
      var madnessMult = 1 +
        ((actor.poisons && actor.poisons.illusion >= 15) ? (actor.poisons.illusion / 32) : 0) +
        ((actor.hidden && actor.hidden.karma >= 85 && actor.hidden.sensitivity >= 75) ? 0.35 : 0);
      var lawUseBiasBase = prof.lawBreakBias !== undefined ? prof.lawBreakBias : prof.chaosBias;
      var myWoundSum = LS.State.totalWounds(actor).sum;

      var getCdM = function (tid, act) {
        var last = actor.socialCd[tid + ":" + act];
        if (!last) return 1.0;
        var diffD = tick - last;
        if (diffD >= 30) return 1.0;
        return 0.08 + 0.92 * (Math.max(0, diffD) / 30);
      };
      var setCd = function (tid, act) {
        actor.socialCd[tid + ":" + act] = tick;
      };

      var hasLivingSpouse = function (ac) {
        var ks = Object.keys(ac.relLedger || {});
        for (var i = 0; i < ks.length; i++) {
          var rl = ac.relLedger[ks[i]];
          if (rl && rl.title && rl.title.indexOf("伴侣") !== -1) {
            var sp = LS.State.findActor(ks[i]);
            if (sp && sp.alive) return true;
          }
        }
        return false;
      };
      var actorHasSpouse = !actor.isPlayer && hasLivingSpouse(actor);
      var actorPartyLead = LS.State.getPartyLeader(actor);
      var actorPartyCnt = LS.State.getPartyMembers(actorPartyLead, true).length;
      var poisonSrc = LS.Combat.getAttackPoisonType(actor) || (actor.skills.dushu.lv >= 18 ? "stagnant" : null);

      var pool = [];
      var playerLockedLegal = !!(actor.isPlayer && actor.jobId && actor.jobId !== "auto");
      // v2.1.5_4 消除治安 turfDet 与身份包袱 statusBag 在 skipW 分母与 turfOpenM/turfCovertM 分子中的双重重复扣账
      var skipW = 24 * (0.55 + 0.55 * prof.d) * (0.65 + 0.50 * (prof.loneBias || 1)) * (0.65 + 0.45 * (prof.steadyBias || 1)) *
        (0.70 + 0.40 * (prof.calmBias || 1)) * (1 + turfDet / 280);
      pool.push({ act: "skip", target: null, w: skipW, cat: "skip" });

      var peerNorm = 1 / Math.max(1, Math.pow(sample.length, 0.65));
      var crimePeerNorm = 1 / Math.max(1, Math.pow(sample.length, 0.85));

      sample.forEach(function (target) {
        var myRel = LS.State.getRel(actor, target.id, target.name);
        var theirRel = LS.State.getRel(target, actor.id, actor.name);
        var favor = myRel.favor || 0;
        var hatred = myRel.hatred || 0;
        var grace = myRel.grace || 0;
        var sameSect = !!(actor.factionId && actor.factionId === target.factionId);
        var oppPow = LS.Combat.calcPower(target);
        var oppTeamPow = self.calcActorTeamPower(target);
        var tStanceScore = LS.State.calcStanceScore ? LS.State.calcStanceScore(target.hidden) : 50;
        var affM = self.curve(100 - Math.abs(myStanceScore - tStanceScore) * 1.6, 0.45, 1.55, false);

        var tWounds = LS.State.totalWounds(target).sum;
        var tPoisons = LS.State.totalPoisons(target);
        var tCangue = !!(target.cangue || (target.cangueDays || 0) > 0);
        var tCash = LS.State.getWen(target);
        var tTotalWen = LS.State.getTotalWen(target);
        var bookInfo = self.getBestStealableManualInfo(target, actor);
        var bestStealGrade = bookInfo.grade;
        var hasBook = bestStealGrade > 0;
        var peerColleague = self.hasSameCityShopRivalry(actor, target) ||
          ((actor.roleTag === "坐堂名医" || actor.roleTag === "铸兵名匠") && target.roleTag === actor.roleTag);
        var colleagueBondM = (peerColleague && hatred < 15) ? (0.80 + 0.65 * prof.goodBias * prof.socBias) : 1.0;

        // --- A. 正向与正常社交 ---
        if (hatred < 65) {
          var befW = 5.6 * prof.goodBias * prof.socBias * affM * colleagueBondM *
            (hatred >= 15 ? 0.25 : 1.0) * (favor >= 25 ? 1.25 : 1.0) * (sameSect ? 1.25 : 1.0) *
            getCdM(target.id, "befriend") * peerNorm;
          pool.push({ act: "befriend", target: target, w: befW, cat: "pos" });
        }

        if ((!actor.isPlayer || actor.trainFocus !== "solo") &&
            oppPow >= myPow * 0.65 && oppPow <= Math.max(myPow * 1.42, myPow + 22) &&
            LS.Combat.canInitiateSpar(actor) && LS.Combat.canAcceptSpar(target, actor)) {
          var sparW = 7.2 * (0.45 + 0.45 * prof.socBias + 0.25 * prof.expBias) * (actor.intent === "martial" ? 1.55 : 0.85) *
            (hatred >= 20 ? 0.22 : 1.0) * getCdM(target.id, "spar") * peerNorm;
          pool.push({ act: "spar", target: target, w: sparW, cat: "pos" });
        }

        if (tWounds >= 20 || (tTotalWen < 120 && myCash >= 300)) {
          var helpBond = 0.25 + (Math.max(0, favor) + grace) / 40 + (sameSect ? 0.45 : 0);
          var helpW = 9.5 * prof.goodBias * (0.65 + 0.40 * prof.socBias) * helpBond * (hatred >= 25 ? 0.15 : 1.0) *
            getCdM(target.id, "grace_help") * peerNorm;
          pool.push({ act: "grace_help", target: target, w: helpW, cat: "pos" });
        }

        var tSkLv = (target.skills && myBestSk && target.skills[myBestSk.id]) ? target.skills[myBestSk.id].lv : 0;
        if (myBestSk && myBestSk.lv >= 22 && myBestSk.lv >= tSkLv + 12 && hatred < 20) {
          var mentW = 4.6 * prof.goodBias * prof.socBias * colleagueBondM * (sameSect ? 1.85 : 0.72) *
            (favor >= 18 ? 1.45 : 0.70) * getCdM(target.id, "mentor") * peerNorm;
          pool.push({ act: "mentor", target: target, w: mentW, cat: "pos" });
        }

        var maxHat = Math.max(hatred, theirRel.hatred || 0);
        var bloodFeud = /血仇|杀父|血辱|叛徒|贪墨死仇/.test((myRel.title || "") + (theirRel.title || ""));
        if (maxHat >= 12 && maxHat <= 55 && !bloodFeud) {
          var recW = 11 * prof.goodBias * prof.socBias * (prof.calmBias || (1.35 - 0.45 * prof.n)) *
            getCdM(target.id, "reconcile") * peerNorm;
          pool.push({ act: "reconcile", target: target, w: recW, cat: "pos" });
        }

        if (!actor.isPlayer && !target.isPlayer) {
          if (favor >= 50 && (theirRel.favor || 0) >= 40 && hatred < 15 && (theirRel.hatred || 0) < 15 && !myRel.title && !theirRel.title) {
            var swW = 10 * prof.goodBias * prof.socBias * affM * getCdM(target.id, "npc_sworn") * peerNorm;
            pool.push({ act: "npc_sworn", target: target, w: swW, cat: "pos" });
          }
          if (!actorHasSpouse && favor >= 56 && (theirRel.favor || 0) >= 46 && hatred < 15 && (theirRel.hatred || 0) < 15 &&
              LS.State.canBeLovers(actor, target) && !/亲子|生父|生母|义父|义子|伴侣|仇/.test((myRel.title || "") + (theirRel.title || "")) &&
              !hasLivingSpouse(target)) {
            var vowM = (actor.factionId === "sect_shaolin" || target.factionId === "sect_shaolin") ? 0.14 : 1.0;
            var romW = 9 * prof.socBias * (0.65 + 0.45 * (prof.sensBias || 1)) * affM * vowM * getCdM(target.id, "npc_romance") * peerNorm;
            pool.push({ act: "npc_romance", target: target, w: romW, cat: "pos" });
          }
          if (actor.roleTag !== "四方行商" && target.roleTag !== "四方行商" && actorPartyCnt < 3 &&
              !target.partyLeaderId && (!target.partyMembers || !target.partyMembers.length) &&
              !(target.factionId && actorPartyLead && Array.isArray(actorPartyLead.expelledFactions) && actorPartyLead.expelledFactions.indexOf(target.factionId) !== -1) &&
              (favor >= 46 || /义亲|伴侣/.test(myRel.title || "")) && hatred < 15) {
            var ptyW = 8.5 * prof.socBias * (0.6 + 0.55 * prof.expBias) * getCdM(target.id, "npc_party") * peerNorm;
            pool.push({ act: "npc_party", target: target, w: ptyW, cat: "pos" });
          }
        }

        // --- B. 公职捕盗 / 侠义拿人（洛州基层白役/队正巡街权重更高，高官不抢街头毛贼） ---
        if ((target.bounty || 0) >= 3 && !sameSect) {
          var isLuozhouCop = (x === 0 && y === 0 && z === 0 && actor.factionId === "gov_luozhou");
          var copRankScale = 1.0;
          if (actor.factionId === "gov_luozhou") {
            var rLv = actor.rankLv || 0;
            copRankScale = (target.bounty < 15)
              ? (rLv <= 1 ? 1.35 : (rLv === 2 ? 0.75 : (rLv <= 4 ? 0.25 : 0.06)))
              : (rLv >= 2 ? 1.35 : 0.95);
          }
          var hunterM = (isLuozhouCop ? 5.6 : (actor.factionId === "gov_luozhou" ? 3.6 : (isRighteousMember ? 1.85 : 0.45))) * copRankScale;
          var capPowM = myTeamPow >= oppTeamPow * 0.80 ? 1.55 : 0.22;
          var dutyW = 11.0 * (0.50 + Math.min(2.6, target.bounty / 11)) * prof.orderBias * hunterM * capPowM *
            getCdM(target.id, "duty") * peerNorm;
          pool.push({ act: "duty", target: target, w: dutyW, cat: "open" });
        }

        // --- C. 敌对与阴谋动作（v2.1.5_2 有因方起恶：五维作恶动因 + 身家饭碗边际算账 + 恶徒贪婪底色 + 审慎度属地威慑 + 去人头叠票） ---
        var sectRival = false;
        if (sameSect && actorFac && actor.rankLv >= 1 && target.rankLv === actor.rankLv + 1) {
          var slotInfo = LS.World.getRankSlotInfo(actorFac, target.rankLv);
          sectRival = slotInfo.holders.length >= slotInfo.cap;
        }

        var revDrive = hatred >= 18
          ? ((0.42 + Math.pow(hatred / 25, 1.58)) * (0.72 + 0.48 * (prof.sensBias || 1)))
          : (0.008 + hatred * 0.009);
        var rivDrive = sectRival
          ? (0.68 * prof.expBias * (0.65 + 0.45 * (prof.sensBias || 1)))
          : (peerColleague ? (0.20 * prof.greedBias * (0.65 + 0.45 * (prof.sensBias || 1))) : 0.008);

        var stDays = actor.starveDays || 0;
        var severeWoundNeed = (myWoundSum >= 55 && myTotalWen < 450) ? 1.65 : 1.0;
        var basePovertyM = stDays >= 1
          ? (1.65 + Math.min(3.6, stDays * 0.80))
          : ((myTotalWen < 220 && myPassiveDaily < 15)
            ? 1.35
            : (1 / (1 + Math.pow(myAnchorWealth / 2800, 1.32))));
        var villainGreedFloor = (!hasSteadyLivelihood && prof.kindness < 42)
          ? LS.State.clamp((42 - prof.kindness) * 0.034, 0, 0.88)
          : 0;
        var desperationMult = Math.max(basePovertyM, villainGreedFloor) * severeWoundNeed;

        var relCashRatio = tCash / Math.max(360, myAnchorWealth * (villainGreedFloor > 0 ? 0.35 : 0.92));
        var cashGreedDrive = tCash >= 130
          ? LS.State.clamp(
              (0.014 + Math.pow(LS.State.clamp(relCashRatio, 0, 2.8), 1.15) * 1.55) *
              (0.22 + 0.95 * desperationMult) * prof.greedBias,
              0.002,
              2.25
            )
          : 0.002;
        var effBookRatio = hasBook ? (bookInfo.effVal / Math.max(850, myAnchorWealth * (villainGreedFloor > 0 ? 0.60 : 0.92))) : 0;
        var bookGreedDrive = hasBook
          ? LS.State.clamp(
              Math.pow(LS.State.clamp(effBookRatio, 0, 3.0), 1.25) *
              (0.38 + 0.65 * prof.expBias) * prof.greedBias *
              (bestStealGrade >= 8 && myTotalWen >= 850 ? 0.14 : 1.0),
              0.002,
              2.15
            )
          : 0;

        var openGreedDrive = Math.max(0.006, cashGreedDrive, (hasBook && bestStealGrade <= 5) ? bookGreedDrive * 0.45 : bookGreedDrive * 0.08);
        var greedDrive = Math.max(0.006, cashGreedDrive, bookGreedDrive * 0.88);
        var hostileDrive = Math.max(revDrive, rivDrive * 0.38, openGreedDrive);

        var inDesperation = hatred >= 58 || stDays >= 3;
        var viciousUseBias = (inDesperation
          ? Math.max(prof.evilBias, 0.36)
          : (prof.viciousBias !== undefined ? prof.viciousBias : prof.evilBias)) * madnessMult;
        var ruleUseBias = inDesperation ? Math.max(lawUseBiasBase, 0.52) : (lawUseBiasBase * focusRestraint);

        var moralResist = isRighteousMember
          ? (0.26 * (sameSect ? 0.30 : 1.0))
          : ((sameSect && hatred < 35 && !sectRival) ? 0.22 : 1.0);
        if (hatred >= 65) moralResist = Math.max(moralResist, 0.65);
        var relTitlesBoth = (myRel.title || "") + "|" + (theirRel.title || "");
        var isHeavyBond = /伴侣|义亲|结义|师徒|师父|徒弟|亲子|义子|义父|生父|生母|救命恩人/.test(relTitlesBoth);
        var bondResist = (isHeavyBond && hatred < 45)
          ? 0.012
          : (favor >= 50 ? 0.08 : (favor >= 30 ? 0.22 : (favor >= 15 ? 0.55 : 1.0)));

        var localDet = turfDet;
        if (t.hasMarket && z === 0 && !(x === 0 && y === 0)) {
          var shopDefs = (LS.Industry && LS.Industry.getActiveShopDefendersAt) ? LS.Industry.getActiveShopDefendersAt(x, y, 0).length : 0;
          localDet = LS.State.clamp(20 + Math.min(4, shopDefs) * 10, 0, 62);
        }
        var crowdWitnesses = Math.min(8, Math.max(0, validPeers.length - 1));
        var wildBoldness = (z < 0 && !turfFac)
          ? 1.75
          : (localDet === 0 ? (crowdWitnesses <= 1 ? 1.70 : 1.32) : 1.0);
        var openDetEff = Math.min(96, (localDet + crowdWitnesses * 3.0) * prudenceScale * 0.80);
        var turfOpenM = Math.max(0.018, Math.pow(1 - openDetEff / 102, 1.85)) * Math.max(0.12, 1 - statusBag / 82) * wildBoldness;
        if (hatred >= 58) turfOpenM = Math.max(turfOpenM, hatred >= 75 ? 0.34 : 0.22);
        var covertDetEff = Math.min(90, (localDet * 0.66 + crowdWitnesses * 1.5) * prudenceScale * 0.72);
        var turfCovertM = Math.max(0.07, Math.pow(1 - covertDetEff / 112, 1.38)) * Math.max(0.14, 1 - statusBag / 86) * (z < 0 ? 1.30 : 1.0);
        var vulnM = (tCangue ? 1.85 : 1.0) * (tWounds >= 45 ? 1.40 : 1.0) * (tPoisons >= 25 ? 1.25 : 1.0);
        var powRatio = myTeamPow / Math.max(10, oppTeamPow);
        var openPowM = LS.State.clamp(powRatio * 0.88, 0.14, 2.15);
        var covertPowM = powRatio < 1.0 ? 1.38 : 0.75;
        var hasPaved = (actor.schemingTargetId === target.id && (actor.schemingUntilTick || 0) >= tick);

        // 1) 戴枷落井下石
        if (tCangue && !playerLockedLegal && (hatred >= 20 || sectRival || peerColleague)) {
          var mockW = 8.5 * Math.max(revDrive, rivDrive) * prof.evilBias * (0.65 + 0.55 * (prof.sensBias || 1)) * moralResist * bondResist *
            getCdM(target.id, "cangue_mock") * crimePeerNorm;
          pool.push({ act: "cangue_mock", target: target, w: mockW, cat: "scheme" });
        }

        // 2) 明火执仗
        if (LS.Combat.canInitiateCombat(actor) && (!playerLockedLegal || hatred >= 45)) {
          var openMotive = (revDrive >= openGreedDrive) ? "revenge" : "greed";
          var openHeatM = (hatred >= 65) ? 0.72 : heatCrimeDamp;
          var openW = 13.5 * hostileDrive * viciousUseBias * ruleUseBias * prof.emoMult *
            moralResist * bondResist * turfOpenM * openPowM * vulnM * openHeatM *
            getCdM(target.id, "open_strike") * crimePeerNorm;
          pool.push({ act: "open_strike", target: target, motive: openMotive, w: openW, cat: "open" });
        }

        // 3) 顺手牵羊（拆开图钱摸包与对口秘籍窃取，叠加东家/名家/高净资连续体面阻尼）
        if ((tCash >= 150 || hasBook) && !playerLockedLegal) {
          var wealthStealDamp = 1 / (1 + Math.pow(myTotalWen / 5200, 2.6));
          var dignityCashResist = (isDignifiedOwnerOrMaster ? 0.02 : 1.0) * ((actor.fame || 0) >= 55 ? 0.25 : 1.0) * wealthStealDamp;
          var dignityBookResist = (isDignifiedOwnerOrMaster ? 0.04 : 1.0) * ((actor.fame || 0) >= 75 ? 0.35 : 1.0) * wealthStealDamp;
          var stealSpecDrive = Math.max(cashGreedDrive * dignityCashResist, bookGreedDrive * dignityBookResist);
          var stSkillM = self.curve(
            actor.skills.qinggong.lv * 0.55 + actor.attrs.agi * 0.35 + actor.skills.zaxue.lv * 0.22 + actor.skills.qiaogong.lv * 0.08,
            0.22,
            1.75,
            false
          );
          var stealW = 10.0 * stealSpecDrive * viciousUseBias * ruleUseBias * (0.65 + 0.45 * prof.expBias) *
            moralResist * bondResist * turfCovertM * stSkillM * heatCrimeDamp *
            getCdM(target.id, "steal") * crimePeerNorm;
          pool.push({ act: "steal", target: target, w: stealW, cat: "scheme" });
        }

        // 4) 暗中阴谋池
        if (!playerLockedLegal) {
          var schemeBaseDrive = Math.max(revDrive, rivDrive, greedDrive * 0.36);
          var canFollowScheme = !!poisonSrc || (actor.bag && actor.bag.venom > 0) || actor.skills.dushu.lv >= 18 || validPeers.length >= 2 || myTotalWen >= 16500;

          var targetWary = ((theirRel.hatred || 0) >= 15 || (theirRel.favor || 0) < 18);
          if (!hasPaved && !actor.schemingTargetId && canFollowScheme && targetWary && myCash >= 120) {
            var paveSkM = self.curve(actor.skills.koucai.lv * 0.55 + actor.attrs.int * 0.45, 0.22, 1.75, false);
            var paveW = 5.2 * schemeBaseDrive * viciousUseBias * ruleUseBias * (0.55 + 0.55 * (prof.calmBias || 1)) *
              moralResist * bondResist * turfCovertM * covertPowM * paveSkM *
              getCdM(target.id, "pave_toast") * crimePeerNorm;
            pool.push({ act: "pave_toast", target: target, w: paveW, cat: "scheme" });
          }

          if (poisonSrc && LS.Combat.canInitiateSpar(actor) && LS.Combat.canAcceptSpar(target, actor)) {
            var spSkM = self.curve(actor.skills.dushu.lv * 0.65 + actor.attrs.int * 0.35, 0.28, 1.90, false);
            var spW = 7.6 * schemeBaseDrive * (hasPaved ? 3.5 : 0.72) * viciousUseBias * ruleUseBias *
              moralResist * bondResist * turfCovertM * spSkM * heatCrimeDamp *
              getCdM(target.id, "scheme_spar") * crimePeerNorm;
            pool.push({ act: "scheme_spar", target: target, w: spW, cat: "scheme" });
          }

          if ((actor.bag && actor.bag.venom > 0) || actor.skills.dushu.lv >= 18) {
            var tpSkM = self.curve(actor.skills.dushu.lv * 0.70 + ((actor.bag && actor.bag.venom > 0) ? 25 : 0), 0.28, 1.90, false);
            var tpW = 7.0 * schemeBaseDrive * (hasPaved ? 3.6 : 0.76) * viciousUseBias * ruleUseBias *
              moralResist * bondResist * turfCovertM * covertPowM * tpSkM * heatCrimeDamp *
              getCdM(target.id, "tea_poison") * crimePeerNorm;
            pool.push({ act: "tea_poison", target: target, w: tpW, cat: "scheme" });
          }

          if (validPeers.length >= 2 && (hatred >= 15 || sectRival || peerColleague)) {
            var disSkM = self.curve(actor.skills.koucai.lv * 0.70 + actor.attrs.int * 0.30, 0.18, 1.65, false);
            var colleagueGossipM = (peerColleague && hatred < 35) ? 1.75 : 1.0;
            var disW = 5.4 * Math.max(revDrive, rivDrive) * (hasPaved ? 2.8 : 0.85) * prof.evilBias * prof.socBias * colleagueGossipM *
              moralResist * bondResist * turfCovertM * disSkM *
              getCdM(target.id, "discord") * crimePeerNorm;
            pool.push({ act: "discord", target: target, w: disW, cat: "scheme" });
          }

          if (myTotalWen >= 16500 && (hatred >= 38 || sectRival) &&
              (!LS.Events.Economy || !LS.Events.Economy.getAssassinChannel || LS.Events.Economy.getAssassinChannel(actor, target).ok)) {
            var orthodoxElderDamp = (isRighteousMember && (actor.rankLv || 0) >= 3 && hatred < 80)
              ? (actor.factionId === "sect_shaolin" ? 0.14 : 0.26)
              : (isRighteousMember ? 0.55 : 1.0);
            var assW = 6.0 * Math.max(revDrive, rivDrive) * (hasPaved ? 2.6 : 0.78) * viciousUseBias *
              moralResist * orthodoxElderDamp * bondResist * (localDet >= 40 ? 1.25 : 0.65) * covertPowM *
              getCdM(target.id, "assassin") * crimePeerNorm;
            pool.push({ act: "assassin", target: target, w: assW, cat: "scheme" });
          }
        }
      });

      var chosen = this.weightedPick(pool);
      if (!chosen || chosen.act === "skip" || !chosen.target) {
        if (s.auditStats) s.auditStats.socialSkip = (s.auditStats.socialSkip || 0) + 1;
        return false;
      }

      var target = chosen.target;
      var act = chosen.act;
      var silent = !actor.isPlayer && !target.isPlayer;
      var hasPavedNow = (actor.schemingTargetId === target.id && (actor.schemingUntilTick || 0) >= tick);
      setCd(target.id, act);

      if (s.auditStats) {
        if (chosen.cat === "pos") s.auditStats.socialPositive = (s.auditStats.socialPositive || 0) + 1;
        else if (chosen.cat === "open") s.auditStats.socialOpen = (s.auditStats.socialOpen || 0) + 1;
        else if (chosen.cat === "scheme") {
          s.auditStats.socialScheme = (s.auditStats.socialScheme || 0) + 1;
          s.auditStats.schemes = (s.auditStats.schemes || 0) + 1;
        }
      }

      if (act === "befriend") {
        LS.Events.Economy.npcBefriend(actor, target);
        return true;
      }
      if (act === "spar") {
        if (target.isPlayer) {
          LS.State.addLog("combat", "【同格邀战】【" + actor.name + "】（" + actor.rank + "）见你武骨不俗，拱手邀你点到为止拆招切磋！");
        }
        LS.Combat.resolveDuel(actor, target, false, silent);
        return true;
      }
      if (act === "grace_help") {
        if (LS.State.totalWounds(target).sum >= 20) {
          LS.Data.BODY_PARTS.forEach(function (bp) {
            target.wounds[bp.id].ext = Math.max(0, target.wounds[bp.id].ext - 6);
          });
          LS.State.adjustRel(target, actor, { grace: 10, favor: 8 }, null, { note: "带伤蒙其赠药包扎", heavyNote: true });
          if (target.isPlayer) {
            LS.State.addLog("important", "【故友赠药】【" + actor.name + "】见你带伤在身，慨然解囊赠药替你包扎外伤。");
          } else if (actor.isPlayer) {
            LS.State.addLog("normal", "【仗义施药】你见【" + target.name + "】带伤在身，取出伤药替其敷治包扎（对方深感大恩）。");
          }
        } else if (LS.State.getWen(actor) >= 300) {
          var giftW = Math.min(200, Math.round(LS.State.getWen(actor) * 0.2));
          if (giftW > 0 && LS.State.payWen(actor, giftW, false)) {
            LS.State.addWen(target, giftW);
            LS.State.adjustRel(target, actor, { grace: 10, favor: 10 }, null, { note: "落魄蒙其解囊接济", heavyNote: true });
            if (target.isPlayer) {
              LS.State.addLog("important", "【雪中送炭】【" + actor.name + "】见你囊中羞涩，顺手接济了 " + LS.State.fmtWen(giftW) + " 盘缠。");
            } else if (actor.isPlayer) {
              LS.State.addLog("normal", "【解囊接济】你见【" + target.name + "】落魄缺钱，顺手接济 " + LS.State.fmtWen(giftW) + "。");
            }
          }
        }
        return true;
      }
      if (act === "mentor") {
        LS.Events.Economy.npcMentor(actor, target);
        return true;
      }
      if (act === "reconcile") {
        LS.Events.Economy.npcReconcile(actor, target);
        return true;
      }
      if (act === "npc_sworn") {
        LS.Events.Economy.npcSwornBond(actor, target);
        return true;
      }
      if (act === "npc_romance") {
        LS.Events.Economy.npcRomanceBond(actor, target);
        return true;
      }
      if (act === "npc_party") {
        LS.Events.Economy.npcFormParty(actor, target);
        return true;
      }

      if (act === "duty") {
        var dutyCapLabel = actor.factionId === "gov_luozhou" ? "官差缉盗" : "侠义拿人";
        if (target.isPlayer) {
          LS.State.addLog("combat", "【海捕拿人】【" + actor.name + "】（" + actor.rank + "）认出你身背 " + target.bounty + " 两海捕文书，厉喝一声挺兵锁拿！");
        } else if (actor.isPlayer) {
          LS.State.addLog("combat", "【缉盗领赏】你撞见通缉要犯【" + target.name + "】（花红 " + target.bounty + " 两），当即挺身出手拿人！");
        }
        var oldBounty = target.bounty || 3;
        var capRes = LS.Combat.resolveDuel(actor, target, false, silent, {
          subduingCapture: true,
          captureLabel: dutyCapLabel,
          skipDefenderCheck: true
        });
        if (capRes.win && actor.alive && target.alive) {
          var rewardWen = Math.min(40, oldBounty) * 1000;
          var govF = LS.State.getFaction("gov_luozhou");
          if (govF && LS.State.getFactionTotalWen(govF) >= rewardWen + 12000) {
            LS.State.payFactionWen(govF, rewardWen);
          } else {
            rewardWen = Math.round(rewardWen * 0.4);
          }
          LS.State.addWen(actor, rewardWen);
          actor.fame = (actor.fame || 0) + 6;
          if (actor.factionId === "gov_luozhou") {
            actor.merit = (actor.merit || 0) + 12;
            actor.contrib = (actor.contrib || 0) + 12;
          }
          if (actor.isPlayer) {
            LS.State.addLog("important", "【活捉解狱】你将通缉犯【" + target.name + "】制伏锁入【洛州州狱】，领得官府花红赏银 " + LS.State.fmtWen(rewardWen) + "！");
          }
          if (LS.World && LS.World.arrestActor) {
            LS.World.arrestActor(target, 12 + Math.min(36, oldBounty), "身背海捕悬赏遭【" + actor.name + "】活捉归案", {
              isDeathRow: oldBounty >= 45,
              tattoo: oldBounty >= 30
            });
          }
        } else if (target.alive && LS.World && LS.World.markHeatSpot) {
          LS.World.markHeatSpot(target, target.x, target.y, target.z, 18, 2);
        }
        return true;
      }

      if (act === "open_strike") {
        var motive = chosen.motive || "revenge";
        var feudReasonStr = this.getFeudReasonLabel(actor, target);
        if (actor.isPlayer && motive === "revenge") {
          this.pushUrgent({
            type: "nemesis_hunt",
            npcId: target.id,
            feudReason: feudReasonStr,
            title: "狭路撞见宿敌【" + target.name + "】（" + feudReasonStr + "）",
            desc: "仇家【" + target.name + "】（" + target.rank + "，预估战力 " + LS.Combat.calcPower(target) + "）就在眼前！",
            options: ["拔刃生死决战", "破财 3 两赔礼缓颊", "施展轻功抽身遁走"]
          });
          return true;
        }
        if (actor.isPlayer && motive === "greed") {
          LS.State.addLog("combat", "【恶念劫道】见【" + target.name + "】钱袋丰厚，你按捺不住心底凶性，拔刃拦路劫掠！");
        }
        if (target.isPlayer) {
          if (motive === "revenge") {
            this.pushUrgent({
              type: "nemesis_hunt",
              npcId: actor.id,
              feudReason: feudReasonStr,
              title: "仇家【" + actor.name + "】因「" + feudReasonStr + "」截路寻仇！",
              desc: "宿敌【" + actor.name + "】（" + actor.rank + "，预估战力 " + myPow + "）因「" + feudReasonStr + "」杀气腾腾将你当场堵住！",
              options: ["拔刃生死决战", "破财 3 两赔礼缓颊", "施展轻功抽身遁走"]
            });
            return true;
          }
          if (motive === "greed" && LS.State.getWen(target) >= 3000) {
            var extFee = Math.min(8000, Math.max(600, Math.round(LS.State.getWen(target) * 0.18)));
            this.pushUrgent({
              type: "npc_extort",
              npcId: actor.id,
              fee: extFee,
              title: "恶客【" + actor.name + "】见你财露白，按刀拦路勒索！",
              desc: "你随身揣着现钱 " + LS.State.fmtWen(target.wen) + " 未兑银票，【" + actor.name + "】（战力 " + myPow + "）狞笑索讨买路钱 " + LS.State.fmtWen(extFee) + "！",
              options: ["拔刃拒付，手底下见真章", "破财付 " + LS.State.fmtWen(extFee) + " 消灾"]
            });
            return true;
          }
        }
        actor.infamy = (actor.infamy || 0) + (motive === "greed" ? 8 : 4);
        var duelRes = LS.Combat.resolveDuel(actor, target, true, silent);
        if (duelRes.win && motive === "greed" && actor.alive && target.alive) {
          LS.Combat.lootVictim(actor, target, silent);
        }
        // v2.1.3 修掉 && target.alive 漏立案漏洞：闹市/山门当街砍死人照常触发重案缉捕；荒野暗渠无第三人目击则死无对证
        if (actor.alive && LS.World && LS.World.handleCrimeExposed) {
          var killedNow = !target.alive;
          var witnessesNow = validPeers.filter(function (w) {
            return w.alive && w.id !== actor.id && w.id !== target.id;
          });
          var isPublicTurf = (t.hasMarket && z === 0) || !!(turfFac && turfFac.line === "jianghu");
          if (isPublicTurf || !killedNow || witnessesNow.length > 0) {
            LS.World.handleCrimeExposed(
              actor,
              target,
              killedNow ? "murder" : "robbery",
              killedNow ? "闹市当众杀人行凶" : (motive === "greed" ? "当街拦路劫掠" : "当众拔刃伤人")
            );
          }
        }
        return true;
      }

      if (act === "cangue_mock") {
        target.fame = Math.max(0, (target.fame || 0) - 6);
        target.poisons.stagnant = LS.State.clamp((target.poisons.stagnant || 0) + 12, 0, 100);
        if (target.isPlayer) {
          LS.State.addLog("combat", "【戴枷受辱】你项戴木枷动弹不得，仇家【" + actor.name + "】路过冷笑羞辱，趁乱弹入一缕阴损郁毒（郁毒+12，声望-6）！");
        }
        return true;
      }

      if (act === "steal") {
        LS.Combat.stealFromNpc(actor, target);
        return true;
      }

      if (act === "pave_toast") {
        LS.State.payWen(actor, 120, false);
        actor.schemingTargetId = target.id;
        actor.schemingUntilTick = tick + 25;

        var alertVal = (target.attrs.wil || 35) + (target.attrs.int || 35) + Math.round(Math.max(target.skills.yishu.lv, target.skills.dushu.lv) * 0.4);
        if (alertVal >= 105) {
          if (target.isPlayer) {
            LS.State.addLog(
              "combat",
              "【笑里藏刀·灵台警兆】【" + actor.name + "】满面春风端来烈酒向你赔笑示好，你却敏锐瞥见其笑意未达眼底、袖底指节暗扣——酒香中似有一丝异样苦涩！"
            );
            this.pushUrgent({
              type: "scheme_detected",
              npcId: actor.id,
              title: "灵台警兆：【" + actor.name + "】虚情敬酒似藏阴谋！",
              desc: "凭你过人的定力与洞察（定力" + target.attrs.wil + "+悟性" + target.attrs.int + "），一眼看穿【" + actor.name + "】殷勤劝酒背后暗藏杀机！",
              options: ["当场掀翻酒盏冷笑揭穿", "不动声色暗泼酒水、暗自戒备"]
            });
          } else {
            actor.schemingTargetId = null;
            actor.schemingUntilTick = 0;
            LS.State.adjustRel(target, actor, { hatred: 16, favor: -14 });
            if (actor.isPlayer) {
              LS.State.addLog("combat", "【笑里藏刀被看破】你端酒向【" + target.name + "】虚情示好，不料对方目光如炬冷冷看穿了你的城府！");
            }
          }
        } else {
          LS.State.adjustRel(target, actor, { favor: 14, hatred: -12 });
          if (target.isPlayer) {
            LS.State.addLog("normal", "【把酒言欢】【" + actor.name + "】主动买来好酒熟肉与你把盏言欢，言辞恳切热络（你对其好感略增）。");
          } else if (actor.isPlayer) {
            LS.State.addLog("normal", "【虚与委蛇】你花 120文 置酒向【" + target.name + "】赔笑示好，成功麻痹了其戒心。");
          }
        }
        return true;
      }

      if (act === "scheme_spar") {
        actor.schemingTargetId = null;
        actor.schemingUntilTick = 0;
        if (!LS.Combat.canAcceptSpar(target, actor)) {
          if (target.isPlayer && ((target.attrs.wil || 35) + (target.attrs.int || 35) >= 105)) {
            LS.State.addLog("normal", "【冷言谢绝】【" + actor.name + "】笑吟吟邀你切磋拆招，你心知其不怀好意，托辞抱恙一口回绝。");
          }
          return true;
        }
        if (target.isPlayer) {
          var hint = ((target.attrs.wil || 35) + (target.attrs.int || 35) >= 105)
            ? "（你瞥见其指缝隐泛乌青，心头警铃微作！）"
            : "";
          LS.State.addLog("combat", "【切磋邀约】【" + actor.name + "】拱手笑道：「久仰阁下武艺，不妨点到为止印证几招？」" + hint);
        }
        LS.Combat.resolveDuel(actor, target, false, silent, {
          hiddenPoisonScheme: true,
          schemePoisonType: poisonSrc || "stagnant",
          skipDefenderCheck: true
        });
        if (!actor.alive || !target.alive) return true;

        var stealth = Math.round(actor.skills.dushu.lv * 0.55 + actor.attrs.int * 0.45 + (hasPavedNow ? 14 : 0));
        var witnessAdd = Math.min(20, validPeers.length * 4);
        var detect = Math.round(target.attrs.wil * 0.45 + Math.max(target.skills.yishu.lv, target.skills.dushu.lv) * 0.45 + target.attrs.int * 0.25 + witnessAdd);
        var expChk = this.rollCheck(actor, stealth, detect, "借武藏毒隐蔽");

        actor.hidden.karma = LS.State.clamp(actor.hidden.karma + 8, 0, 200);
        if (!expChk.ok) {
          actor.infamy = (actor.infamy || 0) + 14;
          LS.State.adjustRel(target, actor, { hatred: 55, favor: -60 }, "死仇");
          if (actor.factionId && LS.World && LS.World.enforceSectDiscipline) {
            LS.World.enforceSectDiscipline(actor, "借同道切磋暗施阴毒败露", 2);
          }
          if (target.isPlayer) {
            LS.State.addLog("combat", "【阴招败露】拆招收手之际你察觉经脉麻痒发黑，当众喝破【" + actor.name + "】借切磋暗施奇毒的下作行径！", expChk.tag);
          }
          if (LS.World && LS.World.handleCrimeExposed) {
            LS.World.handleCrimeExposed(actor, target, "scheme_spar", "借比武切磋暗施奇毒败露");
          }
        } else {
          LS.State.recordLife(actor, "借比武切磋神不知鬼不觉令【" + target.name + "】暗染奇毒内伤", { kindness: -5 }, false);
        }
        return true;
      }

      if (act === "tea_poison") {
        if (hasPavedNow) {
          actor.schemingTargetId = null;
          actor.schemingUntilTick = 0;
        }
        LS.Combat.poisonNpc(actor, target);
        return true;
      }

      if (act === "discord") {
        if (hasPavedNow) {
          actor.schemingTargetId = null;
          actor.schemingUntilTick = 0;
        }
        LS.Events.Economy.sowDiscord(actor, target);
        return true;
      }

      if (act === "assassin") {
        if (hasPavedNow) {
          actor.schemingTargetId = null;
          actor.schemingUntilTick = 0;
        }
        LS.Events.Economy.hireAssassin(actor, target);
        return true;
      }

      return false;
    },

    runSocialTrigger: function (actor, hereNpcs, passiveOnly) {
      if (!hereNpcs || !hereNpcs.length || actor.prison || actor.cangue || (actor.cangueDays || 0) > 0) return false;
      var other = LS.State.pick(hereNpcs);
      var myRel = LS.State.getRel(actor, other.id, other.name);

      if (!actor.isPlayer && actor.age >= 16 && actor.secretKillerId && !actor.truthRevealed) {
        var killerRef = LS.State.findActor(actor.secretKillerId);
        var nearParentGrave = LS.State.current.graves.some(function (g) {
          return g.ownerId === actor.birthParentId && Math.abs(g.x - actor.x) <= 1 && Math.abs(g.y - actor.y) <= 1;
        });
        if (killerRef && killerRef.alive && !killerRef.prison && (nearParentGrave || Math.random() < 0.015)) {
          if (killerRef.isPlayer) {
            if (Math.abs(actor.x - killerRef.x) + Math.abs(actor.y - killerRef.y) <= 1 && actor.z === killerRef.z) {
              actor.truthRevealed = true;
              actor.x = killerRef.x; actor.y = killerRef.y; actor.z = killerRef.z;
              this.pushUrgent({
                type: "orphan_truth",
                npcId: actor.id,
                title: "义子【" + actor.name + "】查知当年灭门身世真相！",
                desc: "【" + actor.name + "】自当年旧迹与孤冢碑文中查悉生父【" + actor.birthParentName + "】竟死于你手，红着眼提刃站在你面前质问！",
                options: ["坦承往事因果，听凭其决断恩仇", "先下手弹压清理门户"]
              });
              return true;
            }
          } else {
            actor.truthRevealed = true;
            LS.State.adjustRel(actor, killerRef, { hatred: 70 }, "杀父仇人");
            if (actor.x === killerRef.x && actor.y === killerRef.y && actor.z === killerRef.z) {
              LS.Combat.resolveDuel(actor, killerRef, true, true);
            }
            return true;
          }
        }
      }

      if (actor.isPlayer && !actor.factionId && other.factionId && other.rankLv >= 3 && actor.fame >= 15 && Math.random() < 0.22) {
        var fac = LS.State.getFaction(other.factionId);
        if (fac && (!fac.righteous || ((actor.bounty || 0) < 3 && (actor.infamy || 0) < 45))) {
          if (LS.State.current) other.busyTick = LS.State.current.tick;
          this.pushUrgent({
            type: "faction_invite",
            factionId: fac.id,
            npcId: other.id,
            title: "【" + fac.name + "】" + other.rank + "【" + other.name + "】当面招揽入幕",
            desc: "你正在此地与【" + other.name + "】同处，对方赏识你的身手声名，当面邀你加入【" + fac.name + "】（" + fac.tag + "），并奉上 2 两安家银。",
            options: ["欣然拜入麾下", "婉言谢绝"]
          });
          return true;
        }
      }

      var theirRelToMe = LS.State.getRel(other, actor.id, actor.name);
      if (actor.isPlayer && !LS.State.isChild(actor) && !LS.State.isChild(other) &&
          myRel.favor >= 55 && (theirRelToMe.favor || 0) >= 55 &&
          (myRel.hatred || 0) < 10 && (theirRelToMe.hatred || 0) < 10 &&
          !myRel.title && !theirRelToMe.title &&
          (((myRel.grace || 0) + (theirRelToMe.grace || 0)) >= 10 || (myRel.met || 0) >= 4) &&
          Math.random() < 0.24) {
        if (LS.State.current) other.busyTick = LS.State.current.tick;
        this.pushUrgent({
          type: "sworn_offer",
          npcId: other.id,
          title: "【" + other.name + "】当面邀你义结金兰",
          desc: "你与同处的【" + other.name + "】历经数番深交意气相投，对方当面拱手提议撮土为香，结为异姓生死义亲。",
          options: ["撮土为香结拜", "婉拒名分"]
        });
        return true;
      }

      if (!actor.isPlayer && other.isPlayer && !LS.State.isChild(actor) && LS.State.getWen(actor) < 450 && actor.manuals.length > 0 && Math.random() < 0.14) {
        var peddlePool = actor.manuals.map(function (mn) { return LS.Data.getManualMeta(mn); }).filter(function (m) {
          return m && m.grade >= 6;
        });
        if (peddlePool.length > 0) {
          var sellM = peddlePool[0];
          var askP = Math.max(350, Math.round(sellM.price * 0.32));
          this.pushUrgent({
            type: "npc_peddle",
            npcId: actor.id,
            manualId: sellM.id,
            price: askP,
            title: "盘缠告罄的【" + actor.name + "】向你私下兜售武学抄本",
            desc: "【" + actor.name + "】囊中羞涩，凑近低声询问你是否愿以 " + LS.State.fmtWen(askP) + " 买下其手抄《" + sellM.name + "·残篇》。",
            options: ["花 " + LS.State.fmtWen(askP) + " 买下残篇", "摆手婉拒"]
          });
          return true;
        }
      }

      if (!passiveOnly && this.deduceSocialAction(actor, hereNpcs)) {
        return true;
      }
      if (actor.isPlayer && !LS.State.isChild(other) && Math.random() < (passiveOnly ? 0.58 : 0.36)) {
        return this.deduceSocialAction(other, [actor].concat(hereNpcs.filter(function (x) { return x.id !== other.id; })));
      }
      return false;
    }
  });
})(window.LS = window.LS || {});
