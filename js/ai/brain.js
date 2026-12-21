(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};

  LS.extend(LS.Events, {
    // v2.1.2 NPC动态志向流转（全因素大五五维联动抽签 + 专职/外派身份保护 + 挂职坐班权重）
    updateNpcDynamicIntent: function (npc) {
      if (!npc || !npc.alive || npc.isPlayer) return;
      var s = LS.State.current;
      var tick = s ? s.tick : 1;
      if (LS.State.isChild(npc)) {
        npc.intent = npc.factionId ? "martial" : "survive";
        return;
      }
      if (npc.roleTag === "四方行商") {
        npc.intent = "wealth";
        npc.jobId = "auto_merchant";
        return;
      }
      // 短期念头惯性：未到 goalUntilTick 时大概率保持当前志向
      if ((npc.goalUntilTick || 0) > tick && Math.random() < 0.82) return;
      if ((npc.goalUntilTick || 0) <= tick || Math.random() < 0.20) {
        var pwr = LS.Combat.calcPower(npc);
        var prof = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(npc) : {
          orderBias: 1, chaosBias: 1, expBias: 1, steadyBias: 1, socBias: 1, loneBias: 1, sensBias: 1, calmBias: 1, greedBias: 1, evilBias: 1, goodBias: 1
        };
        var curIntent = npc.intent || "martial";
        var inInertia = (npc.goalUntilTick || 0) > tick;
        var inertiaM = function (id) { return (inInertia && curIntent === id) ? 3.0 : 1.0; };
        var isCraft = (npc.roleTag === "坐堂名医" || npc.roleTag === "铸兵名匠" || npc.roleTag === "隐世术士" || (npc.skills && npc.skills.shangjia && npc.skills.shangjia.lv >= 40));
        var isPoor = LS.State.getTotalWen(npc) < 1200;
        // 已有外州师承的九派游侠与城内名医/名匠/术士：极强软抑制本地“考公”投靠，保留独立江湖层次
        var hasIndepIdentity = !npc.factionId && (!!npc.outsideSect || npc.roleTag === "坐堂名医" || npc.roleTag === "铸兵名匠" || npc.roleTag === "隐世术士");
        var powerJoinDamp = hasIndepIdentity ? (isPoor ? 0.12 : 0.025) : 1.0;
        var staffWanderDamp = npc.jobSlotId ? 0.20 : 1.0;

        var pool = [
          { id: "martial", w: 22 * prof.orderBias * (0.75 + 0.30 * prof.loneBias) * (pwr < 75 ? 1.45 : 0.85) * (npc.factionId ? 1.2 : 1.0) * inertiaM("martial") },
          { id: "wealth",  w: 18 * prof.greedBias * (0.75 + 0.30 * prof.calmBias) * (isCraft ? 1.95 : 1.0) * (isPoor ? 1.65 : 0.85) * inertiaM("wealth") },
          { id: "power",   w: 13 * (0.45 + 0.45 * prof.expBias + 0.35 * prof.socBias + 0.20 * prof.sensBias) * (npc.factionId ? 1.75 : (pwr >= 80 ? 0.65 : 0.25)) * powerJoinDamp * inertiaM("power") },
          { id: "wander",  w: 15 * prof.expBias * (0.55 + 0.45 * prof.chaosBias) * (0.70 + 0.35 * prof.loneBias) * (!npc.factionId ? 1.35 : 0.60) * staffWanderDamp * inertiaM("wander") },
          { id: "social",  w: 16 * prof.socBias * (0.60 + 0.40 * prof.goodBias) * (0.75 + 0.30 * prof.sensBias) * inertiaM("social") }
        ];
        var picked = LS.Events.weightedPick ? LS.Events.weightedPick(pool) : pool[0];
        if (picked) {
          npc.intent = picked.id;
          npc.goalUntilTick = tick + LS.State.randInt(16, 36);
        }
      }
    },

    // =========================================================================
    // 全员内置「三层求生挂机决策大脑」（玩家与全图320+具名NPC 100% 同构共用）
    // =========================================================================
    isAtFundedSectHQ: function (actor) {
      if (!actor || !actor.factionId) return false;
      var fac = LS.State.getFaction(actor.factionId);
      if (!fac || actor.x !== fac.x || actor.y !== fac.y) return false;
      var mg = LS.World.getLocalGrainMult(actor.x, actor.y);
      var messCost = Math.max(5, Math.round(LS.Data.MESS_HALL.treasuryFoodBaseWen * mg));
      return LS.State.getFactionTotalWen(fac) >= messCost;
    },

    hasMediumWound: function (actor) {
      var w = actor.wounds;
      for (var i = 0; i < LS.Data.BODY_PARTS.length; i++) {
        var bp = w[LS.Data.BODY_PARTS[i].id];
        if (bp && (bp.ext >= 40 || bp.int >= 40)) return true;
      }
      return false;
    },

    // v2.1.0 郁毒 >= 15 或全身总毒 >= 25 纳入第二层调养，切断郁毒锁死内伤自愈的死区
    needsPoisonRecovery: function (actor) {
      if (!actor || !actor.poisons) return false;
      return (actor.poisons.stagnant || 0) >= 15 || LS.State.totalPoisons(actor) >= 25;
    },

    hasCriticalWoundOrPoison: function (actor) {
      var w = actor.wounds;
      if (w.head.ext >= 65 || w.head.int >= 65 || w.torso.ext >= 65 || w.torso.int >= 65) return true;
      for (var i = 0; i < LS.Data.POISONS.length; i++) {
        if ((actor.poisons[LS.Data.POISONS[i].id] || 0) >= 40) return true;
      }
      return false;
    },

    runEmergencyLayer: function (actor, t, stepMult) {
      var mult = Math.max(1, Number(stepMult) || 1);
      var wTotals = LS.State.totalWounds(actor);
      var pTotals = LS.State.totalPoisons(actor);
      var style = "【保命急救】" + this.stylizePrefix(actor);

      if ((actor.bag.detox || 0) > 0 && pTotals >= 35) {
        this.Economy.useBagMed(actor, "detox", !actor.isPlayer);
        return true;
      }
      if ((actor.bag.calm || 0) > 0 && (actor.poisons.illusion || 0) >= 35) {
        this.Economy.useBagMed(actor, "calm", !actor.isPlayer);
        return true;
      }
      if ((actor.bag.neidan || 0) > 0 && (actor.wounds.head.int >= 45 || actor.wounds.torso.int >= 45 || wTotals.int >= 55)) {
        this.Economy.useBagMed(actor, "neidan", !actor.isPlayer);
        return true;
      }
      if ((actor.bag.salve || 0) > 0 && (actor.wounds.head.ext >= 45 || actor.wounds.torso.ext >= 45 || wTotals.ext >= 35)) {
        this.Economy.useBagMed(actor, "salve", !actor.isPlayer);
        return true;
      }

      var totalMoney = LS.State.getTotalWen(actor);
      if (t.hasMarket && actor.z <= 0) {
        if (totalMoney >= 2200) {
          this.Economy.clinicTreat(actor, "all", !actor.isPlayer);
          return true;
        }
        if (pTotals >= 40 && totalMoney >= 1500) {
          this.Economy.clinicTreat(actor, "poison", !actor.isPlayer);
          return true;
        }
        if (wTotals.int >= 50 && totalMoney >= 1200) {
          this.Economy.clinicTreat(actor, "int", !actor.isPlayer);
          return true;
        }
        if (wTotals.ext >= 45 && totalMoney >= 450) {
          this.Economy.clinicTreat(actor, "ext", !actor.isPlayer);
          return true;
        }
      }

      if (!LS.State.isChild(actor) && !this.isAtFundedSectHQ(actor)) {
        var inMktTown = t.hasMarket && actor.z === 0;
        var oneCampMeal = LS.World.calcLodgingCost("camp", actor.x, actor.y, inMktTown);
        if ((actor.starveDays || 0) >= 3 || LS.State.getTotalWen(actor) < oneCampMeal) {
          return false;
        }
      }

      // v2.1.1 急救运功按 stepMult 步长守恒缩放，并与动态高危排毒打通（治好后台毒师4日步长压不住血毒）
      var extRec = 5 * mult;
      var intRec = 4 * mult;
      LS.Data.BODY_PARTS.forEach(function (bp) {
        actor.wounds[bp.id].ext = Math.max(0, actor.wounds[bp.id].ext - extRec);
        actor.wounds[bp.id].int = Math.max(0, actor.wounds[bp.id].int - intRec);
      });
      if (pTotals > 0 && LS.Combat && LS.Combat.expelPoisonByQi) {
        LS.Combat.expelPoisonByQi(actor, true, mult);
      } else {
        LS.Data.POISONS.forEach(function (po) {
          if ((actor.poisons[po.id] || 0) > 0) actor.poisons[po.id] = Math.max(0, actor.poisons[po.id] - 3 * mult);
        });
      }
      if (LS.Combat.getHungerStage(actor) < 3) {
        actor.stamina = Math.min(100, actor.stamina + 22);
      }
      if (actor.isPlayer) {
        LS.State.addLog("combat", style + "伤毒危及性命，你闭门谢客全力运功压制伤毒，伤情稍缓。");
      }
      return true;
    },

    runSurvivalLivelihoodStep: function (actor, hereNpcs, customPrefix, stepMult) {
      var mult = Math.max(1, Number(stepMult) || (actor.isPlayer ? 1 : 4));
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      var dis = LS.World.getDisasterAt(actor.x, actor.y);
      var inMarket = t.hasMarket && actor.z === 0;
      var prefix = customPrefix || "【迫于生计】";

      // 0. 若总资产（现钱+银票）已达退出线且无饥饿，直接解除迫于生计状态
      var exitTarget = LS.World.getSurvivalExitWen(actor.x, actor.y, actor);
      if ((actor.starveDays || 0) === 0 && LS.State.getTotalWen(actor) >= exitTarget) {
        if (inMarket && actor.wen < 120 && (actor.bankWen || 0) >= 200) {
          var drawQuick = Math.min(actor.bankWen, 450);
          actor.bankWen -= drawQuick;
          LS.State.addWen(actor, drawQuick);
        }
        actor.seekingLivelihood = false;
        actor.activeOverrideTag = "";
        return;
      }

      if (inMarket && LS.State.getCargoUsed(actor) > 0) {
        // 四方行商与专职跑商在途护货锁：未陷入二阶深饥时绝不在半途市集亏税贱卖整车商货
        var isProtectedMerchant = (actor.roleTag === "四方行商" || actor.jobId === "auto_merchant" || actor.jobId === "merchant_run") && (actor.starveDays || 0) < 6;
        if (isProtectedMerchant) {
          if (this.Commerce.runAutoTradeStep(actor)) return;
        } else {
          var beforeWen = LS.State.getWen(actor);
          this.Commerce.sellAllGoods(actor, true);
          var gainedWen = Math.max(0, LS.State.getWen(actor) - beforeWen);
          if (actor.isPlayer) {
            LS.State.addLog("normal", prefix + "你将货担所携物资在当地商行变现，换回口粮钱 " + LS.State.fmtWen(gainedWen) + "。");
          }
          if ((actor.starveDays || 0) === 0 && LS.State.getTotalWen(actor) >= exitTarget) {
            actor.seekingLivelihood = false;
            actor.activeOverrideTag = "";
          }
          return;
        }
      }

      if (actor.z !== 0 && !(t.hasMarket && actor.z < 0) && !(t.id === "water" && actor.z < 0 && actor.stamina >= 18)) {
        LS.World.moveActor(actor, 0, 0, actor.z > 0 ? -1 : 1, false);
        if (actor.isPlayer) {
          LS.State.addLog("normal", prefix + "此层级无处谋食，先行返回地表寻觅活计。");
        }
        return;
      }

      // 玩家若手动锁定了具体合法营生（非 auto），尊重玩家选择直接干该活计
      if (actor.isPlayer && actor.jobId && actor.jobId !== "auto") {
        if (t.hasMarket || t.id === "water") {
          this.runWealthWork(actor, hereNpcs, prefix, false, mult);
          return;
        }
      }

      // v2.1.2 真穷求生全因素概率分流（玩家挂机与 NPC 100% 同权：打工/挂职 vs 出城打猎 vs 潜入暗渠黑活 vs 铤而走险偷抢）
      var sProf = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : {
        goodBias: 1, evilBias: 0.6, orderBias: 1, chaosBias: 0.8, socBias: 1, loneBias: 1, expBias: 1, emoMult: 1
      };
      var myFacS = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
      var sectResist = (myFacS && (myFacS.righteous || myFacS.line === "court")) ? 0.14 : 1.0;
      var adultTargets = (hereNpcs || []).filter(function (o) {
        if (!o || !o.alive || LS.State.isChild(o) || o.prison || o.partyLeaderId === actor.id || actor.partyLeaderId === o.id) return false;
        if (actor.factionId && o.factionId === actor.factionId) return false;
        var r = actor.relLedger && actor.relLedger[o.id];
        if (r && /伴侣|义亲|师徒|亲子|义子|义父|生父|生母/.test(r.title || "") && (r.hatred || 0) < 40) return false;
        return LS.State.getWen(o) >= 180;
      });

      if (inMarket) {
        var ndSec = LS.World.getSparseNode(actor.x, actor.y, 0, false);
        var localSec = (ndSec && ndSec.security !== undefined) ? ndSec.security : 75;
        var secDamp = Math.max(0.20, 1 - localSec / 135);
        var localCampWen = LS.World.calcLodgingCost("camp", actor.x, actor.y, true);
        var starvePush = 0.65 + Math.min(2.4, (actor.starveDays || 0) * 0.38);
        var wantedB = actor.bounty || 0;
        var zAllow = LS.World.getAllowedZRange(actor.x, actor.y);
        var bestCraft = Math.max(actor.skills.yishu.lv || 0, actor.skills.duanzao.lv || 0, actor.skills.zaxue.lv || 0);

        var survPool = [];
        // 选项 1：应聘同城老字号空余挂职（稳拿日例56~72文）
        if (!actor.jobSlotId && !actor.factionId && LS.Industry && LS.Industry.getIndustriesAt) {
          var canStaff = LS.Industry.getIndustriesAt(actor.x, actor.y).some(function (ind) {
            return LS.Industry.checkStaffEligibility(actor, ind).ok;
          });
          if (canStaff) {
            survPool.push({ act: "apply_staff", w: 28 * sProf.orderBias * (0.65 + 0.45 * sProf.goodBias) });
          }
        }
        // 选项 2：留城卖力/靠手艺挣钱
        if (wantedB < 35) {
          survPool.push({
            act: "legal_work",
            w: 24 * sProf.orderBias * (0.65 + 0.45 * sProf.goodBias) * (1 + bestCraft / 60) * (wantedB >= 3 ? 0.45 : 1.0)
          });
        }
        // 选项 3：出城进山野打猎/河边打鱼（高探索/高采猎/高粮价或有通缉在身时权重显著拉高）
        if (actor.stamina >= 14) {
          var huntDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(function (d) {
            var wx = LS.State.clamp(actor.x + d[0], -6, 6);
            var wy = LS.State.clamp(actor.y + d[1], -6, 6);
            return (wx !== actor.x || wy !== actor.y) && !LS.World.getTerrainAt(wx, wy, 0).hasMarket;
          });
          if (huntDirs.length > 0) {
            var grainPush = localCampWen >= 26 ? 2.1 : (localCampWen >= 21 ? 1.25 : 0.95);
            survPool.push({
              act: "go_hunt",
              dirs: huntDirs,
              w: 14 * sProf.expBias * (0.65 + 0.45 * (sProf.loneBias || 1)) * (1 + (actor.skills.cailie.lv || 0) / 36) * grainPush * (wantedB >= 8 ? 2.0 : 1.0)
            });
          }
        }
        // 选项 4：潜入城下暗渠鬼市干黑活/打黑拳
        if (zAllow.min <= -1 && actor.stamina >= 15 && !dis) {
          survPool.push({
            act: "go_underworld",
            w: 15 * sProf.chaosBias * sProf.evilBias * (0.6 + 0.5 * sProf.expBias) * (wantedB >= 3 ? 2.8 : 1.0)
          });
        }
        // 选项 5：铤而走险在城中顺手牵羊摸包
        if (adultTargets.length > 0) {
          var stealSkillM = 0.65 + Math.min(1.2, ((actor.skills.qiaogong.lv || 0) + (actor.skills.qinggong.lv || 0)) / 90);
          survPool.push({
            act: "crime",
            w: 11 * sProf.evilBias * sProf.chaosBias * sProf.emoMult * starvePush * secDamp * sectResist * stealSkillM
          });
        }

        var sPick = (this.weightedPick && survPool.length) ? this.weightedPick(survPool) : { act: "legal_work" };
        if (sPick && sPick.act === "apply_staff" && LS.Industry.tryAutoApplyLocalStaff(actor)) {
          return;
        }
        if (sPick && sPick.act === "go_underworld") {
          if (actor.isPlayer) {
            LS.State.addLog("normal", prefix + "囊中空瘪不耐微薄苦力，你一不做二不休潜入城下暗渠寻觅黑活快钱！");
          }
          LS.World.moveActor(actor, 0, 0, -1, false);
          return;
        }
        if (sPick && sPick.act === "go_hunt" && sPick.dirs && sPick.dirs.length) {
          var hd = LS.State.pick(sPick.dirs);
          if (actor.isPlayer) {
            LS.State.addLog("normal", prefix + "你不愿困守城中扛包度日，提步出城赶赴山野准备打猎采药谋生。");
          }
          LS.World.moveActor(actor, hd[0], hd[1], 0, false);
          return;
        }
        if (sPick && sPick.act === "crime" && adultTargets.length > 0) {
          var victimM = LS.State.pick(adultTargets);
          LS.Combat.stealFromNpc(actor, victimM);
          return;
        }
        this.runWealthWork(actor, hereNpcs, prefix, false, mult);
        return;
      }

      // 城下暗渠或江河水面：走对应黑活/渔船/水鬼谋生（允许按大五概率偷抢同格目标）
      if ((t.hasMarket && actor.z < 0) || t.id === "water") {
        if (adultTargets.length > 0) {
          var uwCrimeP = LS.State.clamp(0.08 * sProf.evilBias * sProf.chaosBias * sectResist * (0.7 + (actor.starveDays || 0) * 0.3), 0.005, 0.48);
          if (Math.random() < uwCrimeP) {
            var uwVic = LS.State.pick(adultTargets);
            if (LS.Combat.canInitiateCombat(actor) && LS.Combat.calcPower(actor) >= LS.Combat.calcPower(uwVic) && Math.random() < 0.45) {
              actor.infamy += 8;
              if (actor.isPlayer) LS.State.addLog("combat", prefix + "饥寒交迫之下恶向胆边生，你拔刃向同处的【" + uwVic.name + "】劫掠钱粮！");
              var uwRes = LS.Combat.resolveDuel(actor, uwVic, true, !actor.isPlayer && !uwVic.isPlayer);
              if (uwRes.win && actor.alive) LS.Combat.lootVictim(actor, uwVic, !actor.isPlayer);
            } else {
              LS.Combat.stealFromNpc(actor, uwVic);
            }
            return;
          }
        }
        this.runWealthWork(actor, hereNpcs, prefix, false, mult);
        return;
      }

      // 荒野/山地：按大五概率拦路劫道，或执行步长守恒的山野打猎攒皮毛药材变现
      if (adultTargets.length > 0) {
        var wildStarvePush = 0.65 + Math.min(2.2, (actor.starveDays || 0) * 0.35);
        var wildCrimeProb = LS.State.clamp(0.09 * sProf.evilBias * sProf.chaosBias * sectResist * wildStarvePush, 0.004, 0.52);
        if (Math.random() < wildCrimeProb) {
          var victim = LS.State.pick(adultTargets);
          var robProb = LS.State.clamp(0.32 * sProf.evilBias, 0.06, 0.82);
          if (LS.Combat.canInitiateCombat(actor) && LS.Combat.calcPower(actor) >= LS.Combat.calcPower(victim) * 0.95 && Math.random() < robProb) {
            actor.infamy += 8;
            if (actor.isPlayer) LS.State.addLog("combat", prefix + "荒山野岭四下无人，你饿红了眼拔刀拦住【" + victim.name + "】劫道夺粮！");
            var mugRes = LS.Combat.resolveDuel(actor, victim, true, !actor.isPlayer && !victim.isPlayer);
            if (mugRes.win && actor.alive) LS.Combat.lootVictim(actor, victim, !actor.isPlayer);
          } else {
            LS.Combat.stealFromNpc(actor, victim);
          }
          return;
        }
      }

      actor.stamina = Math.max(0, actor.stamina - Math.min(actor.stamina, 10));
      var curTickH = LS.State.current.tick;
      actor.wildForagedTick = curTickH;
      actor.wildForagedUntilTick = curTickH + mult - 1;
      actor.starveDays = Math.max(0, (actor.starveDays || 0) - mult);
      var fChk = this.rollCheck(actor, actor.skills.cailie.lv + Math.round(actor.attrs.agi * 0.4), 44, "山野打猎", 0, { hungerPen: true });
      LS.State.gainSkill(actor, "cailie", mult >= 3 ? 2 : 1);

      var extraLootMsg = "";
      if (fChk.ok) {
        var fgId = Math.random() < 0.5 ? "g_fur" : "g_herb";
        var fgMeta = LS.Data.getGoodMeta(fgId);
        var bagQty = (fChk.crit ? 2 : 1) + (!actor.isPlayer && mult >= 4 ? 1 : 0);
        var gotBag = LS.State.addCargo(actor, fgId, bagQty, 0);
        if (gotBag > 0 && fgMeta) {
          extraLootMsg = "，余获【" + fgMeta.name + "×" + gotBag + "担】收入货担";
        }
      }

      // 攒够至少 3 担山货（或货担已满 / 带重伤）再返城商行变现，形成真实的「进山打猎攒货 → 回城卖货」猎户涌现循环
      var cargoNow = LS.State.getCargoUsed(actor);
      var cargoCap = LS.State.getCargoMax(actor);
      var readyToSell = cargoNow >= Math.min(3, cargoCap) || this.hasCriticalWoundOrPoison(actor);
      var movedStep = false;
      var nearMkt = null;
      if (readyToSell) {
        var bestMDist = 999;
        for (var mx = -6; mx <= 6; mx++) {
          for (var my = -6; my <= 6; my++) {
            if (!LS.World.getTerrainAt(mx, my, 0).hasMarket) continue;
            var md = Math.abs(mx - actor.x) + Math.abs(my - actor.y);
            if (md < bestMDist) {
              bestMDist = md;
              nearMkt = { x: mx, y: my };
            }
          }
        }
        if (nearMkt && actor.stamina >= 16 && (nearMkt.x !== actor.x || nearMkt.y !== actor.y)) {
          movedStep = LS.World.moveToward(actor, nearMkt.x, nearMkt.y, 0);
        }
      }
      if (actor.isPlayer) {
        LS.State.addLog(
          "normal",
          prefix + "你在山野设套猎兽采药果腹（当日野味充饥，饥饿缓解）" + extraLootMsg +
          (movedStep ? ("，货担渐满遂向市集 (" + nearMkt.x + "," + nearMkt.y + ") 返程准备变现。") : "。"),
          fChk.tag
        );
      }
    },

    pickSpecializedMartialPool: function (actor) {
      var wMeta = LS.Data.getWeaponMeta(actor.weaponId);
      var wSkill = wMeta ? wMeta.skill : "";
      var scored = LS.Data.COMBAT_SKILLS.map(function (sid) {
        var apt = LS.State.getTotalAptitude(actor, sid);
        var bookPot = 0;
        if (actor.bookProgress) {
          Object.keys(actor.bookProgress).forEach(function (bid) {
            var m = LS.Data.getManualMeta(bid);
            if (m && m.skill === sid) {
              var b = LS.Data.getGradeRule(m.grade).bonuses[2];
              if (b > bookPot) bookPot = b;
            }
          });
        }
        var score = apt + bookPot * 0.6 + (sid === wSkill ? 12 : 0);
        return { id: sid, score: score };
      });
      scored.sort(function (a, b) { return b.score - a.score; });
      return {
        main: scored[0].id,
        sub: scored[1].id,
        all: [scored[0].id, scored[1].id, "neigong", "qinggong", "huti"]
      };
    },

    studyLiteracy: function (actor, stepMult) {
      var mult = stepMult || 1;
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      var inMarket = t.hasMarket && actor.z === 0;
      var atSect = this.isAtFundedSectHQ(actor);
      var hasPrimer = (actor.bag && (actor.bag.primer || 0) > 0);
      if ((actor.stamina || 0) < 12) return false;

      var mode = "";
      var baseGain = 0;
      var capPct = 100;
      var intVal = (actor.attrs && actor.attrs.int) ? actor.attrs.int : 35;

      if (atSect) {
        mode = "门派传功堂启蒙";
        baseGain = 4 + intVal * 0.20;
      } else if (inMarket && LS.State.payWen(actor, 12 * mult, false)) {
        mode = "城镇私塾听学";
        baseGain = 5 + intVal * 0.22;
      } else if (hasPrimer && LS.State.getLiteracyPct(actor) < 35) {
        mode = "蒙学字卷自修";
        baseGain = 2 + intVal * 0.14;
        capPct = 35;
      } else {
        return false;
      }

      var hStage = LS.Combat.getHungerStage(actor);
      var hMult = hStage >= 2 ? 0.5 : (hStage === 1 ? 0.85 : 1.0);
      var staffMult = (LS.Industry && LS.Industry.getActiveStaffTrainMult) ? LS.Industry.getActiveStaffTrainMult(actor) : 1.0;
      var expAdd = Math.max(1, Math.round(baseGain * mult * hMult * staffMult));
      var res = LS.State.addLiteracyExp(actor, expAdd, capPct);
      actor.stamina = Math.max(0, actor.stamina - 8);
      if (actor.isPlayer) {
        LS.State.addLog("normal", "【" + mode + (staffMult < 1 ? "·半日挂职" : "") + "】你静心研读字墨，识字进度升至 " + res.nextPct + "%（" + LS.State.getLiteracyTitle(res.nextPct) + "）。");
      }
      return true;
    },

    studyManual: function (actor, manualMeta, stepMult) {
      var mult = stepMult || 1;
      if (!actor || !manualMeta || (actor.stamina || 0) < 14) return false;
      var rule = LS.Data.getGradeRule(manualMeta.grade);
      var litPct = LS.State.getLiteracyPct(actor);
      if (litPct < rule.litReq) return false;
      var totalApt = LS.State.getTotalAptitude(actor, manualMeta.skill);
      if (totalApt < rule.aptReq) return false;

      var curPct = LS.State.getBookPct(actor, manualMeta.id);
      var selfMax = LS.State.getBookSelfMaxPct(actor, manualMeta);
      if (curPct >= selfMax) return false;

      var decay = curPct >= 80 ? 0.45 : (curPct >= 50 ? 0.70 : 1.0);
      var litBonus = litPct >= 90 ? 1.15 : 1.0;
      var hStage = LS.Combat.getHungerStage(actor);
      var hMult = hStage >= 2 ? 0.5 : (hStage === 1 ? 0.85 : 1.0);
      var staffMult = (LS.Industry && LS.Industry.getActiveStaffTrainMult) ? LS.Industry.getActiveStaffTrainMult(actor) : 1.0;
      var intVal = (actor.attrs && actor.attrs.int) ? actor.attrs.int : 35;
      var expAdd = Math.max(2, Math.round((4 + intVal * 0.30) * decay * litBonus * hMult * staffMult * mult));

      var res = LS.State.addBookExp(actor, manualMeta, expAdd, selfMax);
      actor.stamina = Math.max(0, actor.stamina - 10);
      if (actor.isPlayer) {
        var stuckTip = res.nextPct >= selfMax && selfMax < 100 ? "（悟性所限已至自修瓶颈，须求名师点拨或生死恶战破障）" : "";
        LS.State.addLog(
          res.stageUnlocked ? "important" : "normal",
          "【研读秘籍" + (staffMult < 1 ? "·半日挂职" : "") + "】你静坐参悟" + rule.name + "《" + manualMeta.name + "》，进度进至 " + res.nextPct + "%" +
          (res.stageUnlocked ? ("，豁然解锁" + res.stageUnlocked + "！") : ("。" + stuckTip))
        );
      }
      return true;
    },

    // v2.1.2 后台门派 NPC 与挂机主角自动赴本门藏经阁按主修方向请书（受身份品级+五品以上长老审批双层门禁约束）
    tryAutoRedeemVaultManual: function (actor) {
      if (!actor || !actor.alive || LS.State.isChild(actor) || !actor.factionId || actor.prison) return false;
      var curC = actor.contrib !== undefined ? actor.contrib : (actor.merit || 0);
      if (curC < 15) return false;
      var fac = LS.State.getFaction(actor.factionId);
      if (!fac || actor.x !== fac.x || actor.y !== fac.y) return false;
      var s = LS.State.current;
      var tick = s ? s.tick : 1;
      var hasInspector = !!(fac.inspectorNpcId && LS.State.findActor(fac.inspectorNpcId));
      var spec = this.pickSpecializedMartialPool(actor);
      var focusList = spec.all.concat(fac.coreSkills || []);

      var cands = LS.Data.MANUALS.filter(function (m) {
        if (m.factionId ? (m.factionId !== fac.id) : (m.grade < 8)) return false;
        if (actor.bookProgress && actor.bookProgress[m.id]) return false;
        if (!fac.isHQ && m.grade <= 3 && !hasInspector) return false;
        var r = LS.Data.getGradeRule(m.grade);
        if ((actor.rankLv || 0) < r.minRankLv || curC < (r.contrib || 15)) return false;
        if (actor.vaultDenyCd && (actor.vaultDenyCd[m.id] || 0) > tick) return false;
        return true;
      });
      if (!cands.length) return false;

      cands.sort(function (a, b) {
        var fitA = focusList.indexOf(a.skill) !== -1 ? 1 : 0;
        var fitB = focusList.indexOf(b.skill) !== -1 ? 1 : 0;
        if (fitA !== fitB) return fitB - fitA;
        return a.grade - b.grade;
      });
      return LS.Combat.redeemFactionManual(actor, cands[0].id);
    },

    tryWealthyUpgrade: function (actor) {
      if (!actor || !actor.alive || LS.State.isChild(actor) || actor.seekingLivelihood) return;
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket || actor.z !== 0) return;
      var totalW = LS.State.getTotalWen(actor);
      var isCaravan = (actor.roleTag === "四方行商" || actor.jobId === "auto_merchant");

      // v2.1.2 四方行商差旅固定住大车店通铺，绝不升上房把路费算炸
      if (isCaravan) {
        actor.lodging = "inn";
      } else if (totalW >= 25000 && actor.lodging !== "deluxe") {
        actor.lodging = "deluxe";
        if (actor.isPlayer) LS.State.addLog("normal", "【改善起居】囊中宽裕，你改住「客栈上房」以酒肉热汤调养精气。");
      } else if (totalW >= 3500 && actor.lodging === "camp") {
        actor.lodging = "inn";
      }

      // 富豪 NPC 按概率认购当地官牙闲置红契（保留每城与全局空铺余地）
      if (!actor.isPlayer && !isCaravan && totalW >= 45000 && LS.Industry && LS.Industry.tryNpcBuyVacantDeed) {
        var uProf = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : { orderBias: 1, socBias: 1 };
        if (Math.random() < LS.State.clamp(0.18 * uProf.orderBias * (0.6 + 0.45 * uProf.socBias), 0.04, 0.36)) {
          if (LS.Industry.tryNpcBuyVacantDeed(actor)) return;
        }
      }

      // 无业低资产散人（及未锁具体职业的挂机主角）在城中顺道应聘老字号空余挂职
      if ((!actor.isPlayer || actor.jobId === "auto") && !actor.factionId && !actor.jobSlotId &&
          !(actor.estates && actor.estates.length) && !isCaravan && totalW < 6500 && LS.Industry && LS.Industry.tryAutoApplyLocalStaff) {
        var sProfU = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : { orderBias: 1 };
        if (Math.random() < LS.State.clamp(0.28 * sProfU.orderBias, 0.08, 0.55)) {
          if (LS.Industry.tryAutoApplyLocalStaff(actor)) return;
        }
      }

      var pool = this.pickSpecializedMartialPool(actor);
      // 0 秘籍散人/挂机主角攒够 1800文 后可在坊市书肆购入第一册九品基础秘籍引路破瓶颈
      if ((!actor.bookProgress || Object.keys(actor.bookProgress).length === 0) && totalW >= 1800 && !isCaravan) {
        var basicBooks = LS.Data.MANUALS.filter(function (m) {
          return !m.factionId && m.grade === 9 && (m.skill === pool.main || m.skill === "neigong");
        });
        if (basicBooks.length > 0) {
          var bPick = LS.State.pick(basicBooks);
          var bPrice = (LS.Data.getGradeRule(9).price || 600);
          if (LS.State.payWen(actor, bPrice, true)) {
            var blr = LS.State.acquireManual(actor, bPick, { initPct: 0 });
            if (actor.isPlayer) {
              LS.State.addLog("important", "【坊市购书】你花费 " + LS.State.fmtWen(bPrice) + " 于旧书摊购得九品筑基秘谱《" + blr.label + "》，自此习武终有法门引路！");
            }
            return;
          }
        }
      }

      if (totalW < 5500) return;

      var curFit = LS.State.calcWeaponFitScore(actor, actor.weaponId || "w_dagger", actor.weaponBonus || 0);
      var betterW = LS.Data.WEAPONS.filter(function (w) {
        var skMatch = (w.skill === pool.main) || (w.skill === pool.sub && actor.skills[pool.sub] && actor.skills[pool.sub].lv >= 25) ||
          ((pool.main === "zhizhua" || pool.main === "tuijiao") && w.id === "w_gloves");
        if (!skMatch || totalW < w.price * 2.4) return false;
        return w.power > (actor.weaponBonus || 0) && LS.State.calcWeaponFitScore(actor, w, w.power) > curFit + 4;
      });
      if (betterW.length > 0) {
        betterW.sort(function (a, b) {
          return LS.State.calcWeaponFitScore(actor, b, b.power) - LS.State.calcWeaponFitScore(actor, a, a.power);
        });
        this.Economy.buyGear(actor, betterW[0].id, false);
        return;
      }

      var preferLight = (actor.factionId === "sect_shaolin" || actor.factionId === "sect_wudang" ||
        actor.factionId === "sect_baihua" || actor.factionId === "sect_jieqing" ||
        (actor.skills.qinggong && actor.skills.qinggong.lv >= 55));
      var maxPen = preferLight ? 3 : 8;
      var curArmorMeta = LS.Data.getArmorMeta(actor.armorId || "a_cloth");
      var curArmorScore = (actor.armorBonus || 0) - (curArmorMeta ? (curArmorMeta.agiPen || 0) * (preferLight ? 1.8 : 0.4) : 0);
      var betterA = LS.Data.ARMORS.filter(function (a) {
        if (a.agiPen > maxPen || totalW < a.price * 2.6) return false;
        var sc = a.def - (a.agiPen || 0) * (preferLight ? 1.8 : 0.4);
        return sc > curArmorScore + 2;
      });
      if (betterA.length > 0) {
        betterA.sort(function (a, b) {
          var sa = a.def - (a.agiPen || 0) * (preferLight ? 1.8 : 0.4);
          var sb = b.def - (b.agiPen || 0) * (preferLight ? 1.8 : 0.4);
          return sb - sa;
        });
        this.Economy.buyGear(actor, betterA[0].id, true);
        return;
      }

      if ((actor.bag.salve || 0) < 1 && totalW >= 2000) {
        this.Economy.buyItem(actor, "salve");
      } else if (LS.State.getLiteracyPct(actor) < 20 && (actor.bag.primer || 0) < 1 && totalW >= 1500) {
        this.Economy.buyItem(actor, "primer");
      }
    },

    runRestRecoveryStep: function (actor, t, stepMult) {
      var mult = Math.max(1, Number(stepMult) || 1);
      if (this.needsPoisonRecovery(actor)) {
        if ((actor.bag.detox || 0) > 0) {
          this.Economy.useBagMed(actor, "detox", !actor.isPlayer);
          return;
        }
        if ((actor.bag.calm || 0) > 0 && (actor.poisons.illusion || 0) >= 18) {
          this.Economy.useBagMed(actor, "calm", !actor.isPlayer);
          return;
        }
        if (t.hasMarket && actor.z <= 0 && LS.State.getTotalWen(actor) >= 2100) {
          this.Economy.clinicTreat(actor, "poison", !actor.isPlayer);
          return;
        }
        if (LS.Combat.expelPoisonByQi && LS.Combat.expelPoisonByQi(actor, !actor.isPlayer, mult)) {
          return;
        }
      }

      var wTotals = LS.State.totalWounds(actor);
      if ((actor.bag.salve || 0) > 0 && wTotals.ext >= 25) {
        this.Economy.useBagMed(actor, "salve", !actor.isPlayer);
        return;
      }
      if ((actor.bag.neidan || 0) > 0 && wTotals.int >= 25) {
        this.Economy.useBagMed(actor, "neidan", !actor.isPlayer);
        return;
      }
      if (t.hasMarket && actor.z <= 0 && LS.State.getTotalWen(actor) >= 2600 && wTotals.sum >= 45) {
        this.Economy.clinicTreat(actor, "all", !actor.isPlayer);
        return;
      }

      var recStam = LS.State.randInt(18, 28);
      if (LS.Combat.getHungerStage(actor) === 3) {
        actor.stamina = Math.min(15, actor.stamina + 4);
      } else {
        actor.stamina = LS.State.clamp(actor.stamina + recStam, 0, 100);
      }
      var restExt = 3 * mult;
      var restInt = 2 * mult;
      LS.Data.BODY_PARTS.forEach(function (bp) {
        actor.wounds[bp.id].ext = Math.max(0, actor.wounds[bp.id].ext - restExt);
        actor.wounds[bp.id].int = Math.max(0, actor.wounds[bp.id].int - restInt);
      });
      if (actor.isPlayer) {
        LS.State.addLog("normal", "【歇息调养】你暂缓奔波劳碌，闭门调息养精蓄锐（体力恢复，各处伤势微缓）。");
      }
    },

    runIntentBrain: function (actor, hereNpcs, stepMult) {
      if (!actor || !actor.alive) return;
      var mult = stepMult || 1;
      var sCur = LS.State.current;
      if (sCur && (actor.busyUntilTick || actor.busyTick || 0) >= sCur.tick) return;

      // 0A. 州狱服刑与枷号示众态自决分支（后台囚犯已由 tickPunishmentsDaily 每日推进，防轮询日重跑）
      if (actor.prison) {
        actor.activeOverrideTag = actor.prison.executionDays ? ("死牢候斩 余" + actor.prison.executionDays + "日") : ("身陷囹圄 余" + actor.prison.daysLeft + "日");
        if (actor.isPlayer || actor._ranPrisonAiTick !== (sCur ? sCur.tick : -1)) {
          if (LS.World && LS.World.runPrisonAiStep) {
            LS.World.runPrisonAiStep(actor);
          } else if (LS.Combat.expelPoisonByQi) {
            LS.Combat.expelPoisonByQi(actor, !actor.isPlayer);
          }
        }
        if (!actor.prison) actor.activeOverrideTag = "";
        return;
      }
      if (actor.cangue || (actor.cangueDays || 0) > 0) {
        var cLeft = actor.cangue ? actor.cangue.daysLeft : actor.cangueDays;
        actor.activeOverrideTag = "枷号示众 余" + cLeft + "日";
        if (actor.isPlayer) {
          LS.State.addLog("combat", "【枷号示众】你项戴沉重官枷锁在坊市街口示众（尚余 " + cLeft + " 日），忍受风吹日晒与路人指点。");
        }
        return;
      }

      var h = actor.hidden;
      var intent = actor.intent || "wander";
      var style = this.stylizePrefix(actor);
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      actor.activeOverrideTag = "";

      if (!actor.isPlayer && actor.partyLeaderId) {
        var pLead = LS.State.findActor(actor.partyLeaderId);
        if (pLead && pLead.alive) {
          if (pLead.prison) {
            // 五人同道「候监」不散队：暂留洛州孤城地面，重情义同道自主推演代赎或劫狱
            actor.awaitingJailedLeader = true;
            actor.x = 0; actor.y = 0; actor.z = 0;
            t = LS.World.getTerrainAt(0, 0, 0);
            if (LS.World && LS.World.tryCompanionRescueLeader && LS.World.tryCompanionRescueLeader(actor, pLead)) {
              return;
            }
          } else {
            actor.awaitingJailedLeader = false;
            actor.x = pLead.x; actor.y = pLead.y; actor.z = pLead.z;
            t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
            if (!this.hasCriticalWoundOrPoison(actor)) {
              actor.seekingLivelihood = false;
              intent = "martial";
            }
          }
        }
      }

      // 名医与名匠已享有九品常业/老字号分红托底，仅在偏离城镇时自动返城坐镇，平时自由修习医锻武艺与交际
      if (!actor.isPlayer && (actor.roleTag === "坐堂名医" || actor.roleTag === "铸兵名匠")) {
        if (!t.hasMarket || actor.z !== 0) {
          var nearM = LS.World.findNearestMarket(actor.x, actor.y);
          LS.World.moveToward(actor, nearM.x, nearM.y, 0);
          return;
        }
        if (Math.random() < 0.55) {
          LS.State.gainSkill(actor, actor.roleTag === "坐堂名医" ? "yishu" : "duanzao", 2);
          intent = Math.random() < 0.6 ? "martial" : "social";
        }
      }

      if (!actor.isPlayer && actor.roleTag === "四方行商") {
        actor.intent = "wealth";
        actor.jobId = "auto_merchant";
        actor.lodging = "inn";
        intent = "wealth";
      }

      // v2.1.2 州城通缉犯自主“避风头”本能：在 (0,0,0) 洛州地面且战力未碾压镇守府时，大概率潜入暗渠或撤出城门
      if ((!actor.isPlayer || !actor.autoDest) && !actor.partyLeaderId && (actor.bounty || 0) >= 10 &&
          actor.factionId !== "gov_luozhou" && actor.x === 0 && actor.y === 0 && actor.z === 0) {
        var govFacChk = LS.State.getFaction("gov_luozhou");
        var govThreatPow = govFacChk ? Math.max(85, Math.round(govFacChk.power * 0.45)) : 115;
        if (LS.Combat.calcPower(actor) < govThreatPow * 1.15) {
          var evProf = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : { chaosBias: 1, calmBias: 1 };
          var evadeProb = LS.State.clamp(0.74 * (0.75 + 0.35 * (evProf.calmBias || 1)), 0.42, 0.90);
          if (Math.random() < evadeProb && actor.stamina >= 14) {
            if (Math.random() < 0.60) {
              var darkNode0 = LS.World.getSparseNode(0, 0, -1, true);
              darkNode0.unlockedZ = true;
              if (actor.isPlayer) LS.State.addLog("normal", "【暂避风头】洛州城内海捕风声鹤唳，你悄然掀开石板潜入 (0,0,-1) 城底暗渠避祸。");
              LS.World.moveActor(actor, 0, 0, -1, false);
            } else {
              var outDir = LS.State.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
              if (actor.isPlayer) LS.State.addLog("normal", "【暂避风头】洛州衙门捕快四处盘查，你压低斗笠混出城门暂避锋芒。");
              LS.World.moveActor(actor, outDir[0], outDir[1], 0, false);
            }
            return;
          }
        }
      }

      // v2.1.2 已受聘挂职的 NPC 日常优先留守受聘城镇坐班（防止乱跑逾18日被按旷工集中开除）
      if (!actor.isPlayer && actor.jobSlotId && !actor.partyLeaderId && LS.Industry && LS.Industry.getIndustryById) {
        var myIndSlot = LS.Industry.getIndustryById(actor.jobSlotId);
        if (myIndSlot && (actor.x !== myIndSlot.x || actor.y !== myIndSlot.y || actor.z !== 0)) {
          LS.World.moveToward(actor, myIndSlot.x, myIndSlot.y, 0);
          return;
        }
      }

      // v2.1.2 身家充裕的后台【黥面罪徒】按概率赴 (0,0,-1) 洛州暗渠寻鬼手邪医刮骨销印
      if (!actor.isPlayer && !actor.partyLeaderId && Array.isArray(actor.tattoos) && actor.tattoos.indexOf("黥面罪徒") !== -1 &&
          LS.State.getTotalWen(actor) >= 9800 && (actor.stamina || 0) >= 24 && LS.State.totalWounds(actor).sum < 40 && Math.random() < 0.35) {
        if (actor.x === 0 && actor.y === 0 && actor.z === -1) {
          if (this.Economy && this.Economy.removeTattooByDarkDoctor && this.Economy.removeTattooByDarkDoctor(actor)) return;
        } else {
          var dkNd = LS.World.getSparseNode(0, 0, -1, true);
          dkNd.unlockedZ = true;
          LS.World.moveToward(actor, 0, 0, -1);
          return;
        }
      }

      if (Math.random() < 0.22) {
        this.tryWealthyUpgrade(actor);
      }

      var woundedForaging = false;
      if (this.hasCriticalWoundOrPoison(actor)) {
        if (this.runEmergencyLayer(actor, t, mult)) {
          actor.activeOverrideTag = "保命急救";
          return;
        }
        woundedForaging = true;
        actor.seekingLivelihood = true;
      }

      if (!LS.State.isChild(actor)) {
        var atMessHall = this.isAtFundedSectHQ(actor);
        var exitWen = LS.World.getSurvivalExitWen(actor.x, actor.y, actor);
        var innOneDay = LS.World.calcLodgingCost("inn", actor.x, actor.y, true);
        var expectedPassive = (LS.Industry && LS.Industry.getExpectedDailyPassiveWen)
          ? LS.Industry.getExpectedDailyPassiveWen(actor)
          : 0;

        if (actor.seekingLivelihood && !woundedForaging) {
          if ((actor.starveDays || 0) === 0 && (atMessHall || expectedPassive >= innOneDay + 6 || LS.State.getTotalWen(actor) >= exitWen)) {
            actor.seekingLivelihood = false;
            if (actor.isPlayer) {
              LS.State.addLog("normal", "【生计稍缓】口粮盘缠已稳（总资 " + LS.State.fmtWen(LS.State.getTotalWen(actor)) + (expectedPassive > 0 ? (" · 日进" + LS.State.fmtWen(expectedPassive)) : "") + "），遂回归本心继续「" + (LS.Data.INTENTS.filter(function (x) { return x.id === intent; })[0] || { name: "修行" }).name + "」。");
            }
          }
        }
        if (!atMessHall && ((actor.starveDays || 0) >= 1 || (LS.State.getTotalWen(actor) + expectedPassive) < innOneDay)) {
          actor.seekingLivelihood = true;
        }
        if (actor.seekingLivelihood) {
          actor.activeOverrideTag = woundedForaging ? "迫于生计·带伤觅食" : "迫于生计";
          this.runSurvivalLivelihoodStep(actor, hereNpcs, "【" + actor.activeOverrideTag + "】", mult);
          return;
        }
      }

      if (!LS.State.isChild(actor) && actor.factionId) {
        var dutyFac = LS.State.getFaction(actor.factionId);
        var quota = LS.State.getDutyQuota(actor);
        if (dutyFac && actor.x === dutyFac.x && actor.y === dutyFac.y && (actor.monthDutyDays || 0) < quota) {
          if (actor.stamina < 18) {
            actor.activeOverrideTag = "歇息调养";
            this.runRestRecoveryStep(actor, t, mult);
            return;
          }
          actor.activeOverrideTag = "门派当差 " + Math.min(quota, (actor.monthDutyDays || 0) + mult) + "/" + quota + "日";
          this.runFactionDutyStep(actor, dutyFac, quota, mult);
          return;
        }
      }

      var highDrainIntent = intent === "martial" || intent === "wander" || intent === "power";
      var needDetoxRest = this.needsPoisonRecovery(actor);
      if (intent === "survive" || needDetoxRest || this.hasMediumWound(actor) || (highDrainIntent && (actor.stamina || 0) < 25)) {
        actor.activeOverrideTag = intent === "survive" ? "" : (needDetoxRest ? "运功逼毒" : "歇息调养");
        this.runRestRecoveryStep(actor, t, mult);
        return;
      }

      // v2.1.2 解除挂机主角不主动寻仇的特殊限制：玩家未设手动赶路目标且未绑死铺面坐班时，与 NPC 同按大五追索死仇
      if ((!actor.isPlayer || !actor.autoDest) && !LS.State.isChild(actor) && !actor.jobSlotId && LS.Combat.canInitiateCombat(actor)) {
        var chaseProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(actor) : { evilBias: 1, emoMult: 1, expBias: 1 };
        var chaseChance = LS.State.clamp(0.08 * (0.55 * chaseProf.evilBias + 0.45 * chaseProf.expBias) * chaseProf.emoMult, 0.02, 0.28);
        if (Math.random() < chaseChance) {
          var relKeys = Object.keys(actor.relLedger || {});
          for (var rk = 0; rk < relKeys.length; rk++) {
            var relObj = actor.relLedger[relKeys[rk]];
            if (relObj && relObj.hatred >= 68) {
              var nem = LS.State.findActor(relKeys[rk]);
              if (nem && nem.alive && !nem.prison && (nem.x !== actor.x || nem.y !== actor.y || nem.z !== actor.z)) {
                if (actor.isPlayer) {
                  LS.State.addLog("combat", "【寻仇追索】探得血仇宿敌【" + nem.name + "】在 (" + nem.x + "," + nem.y + "," + nem.z + ") 一带出没，你按刃动身追索！");
                }
                LS.World.moveToward(actor, nem.x, nem.y, nem.z);
                return;
              }
            }
          }
        }
      }

      if (intent === "martial") {
        var hStage = LS.Combat.getHungerStage(actor);
        if (hStage >= 3) {
          if (actor.isPlayer) {
            LS.State.addLog("combat", "【饿殍乏力】你腹中空空如也、四肢发软，根本无力演武苦修！");
          }
          return;
        }
        if (!actor.isPlayer && actor.factionId && !actor.partyLeaderId && !actor.jobSlotId) {
          var mFac = LS.State.getFaction(actor.factionId);
          if (mFac && (actor.x !== mFac.x || actor.y !== mFac.y || actor.z !== mFac.z) && Math.random() < 0.58) {
            LS.World.moveToward(actor, mFac.x, mFac.y, mFac.z);
            return;
          }
        }

        // 门派少年日常分流（早课启蒙识字 / 山门洒扫杂役 / 演武习艺），不再 100% 闷头纯刷武功
        if (!actor.isPlayer && LS.State.isChild(actor) && actor.factionId) {
          var kidRoll = Math.random();
          if (kidRoll < 0.34 && LS.State.getLiteracyPct(actor) < 48 && this.studyLiteracy(actor, mult)) {
            return;
          }
          if (kidRoll >= 0.34 && kidRoll < 0.58) {
            actor.stamina = LS.State.clamp((actor.stamina || 60) + 18, 0, 100);
            LS.State.gainSkill(actor, Math.random() < 0.5 ? "zaxue" : "cailie", 1);
            actor.contrib = (actor.contrib || 0) + 2;
            return;
          }
        }

        // 门派成员（含挂机主角）贡献充裕时按主修方向自动赴本门藏经阁请书
        if (actor.factionId && (actor.contrib || 0) >= 15 && Math.random() < (actor.isPlayer ? 0.35 : 0.48)) {
          if (this.tryAutoRedeemVaultManual(actor)) return;
        }

        var spec = this.pickSpecializedMartialPool(actor);
        var focusId = (actor.trainFocus && actor.trainFocus !== "auto" && actor.trainFocus !== "solo" && actor.skills[actor.trainFocus])
          ? actor.trainFocus
          : null;
        var watchSkills = focusId ? [focusId, "neigong", "qinggong", "huti"] : spec.all;

        var litPct = LS.State.getLiteracyPct(actor);
        var needLitBook = null;
        var readableBook = null;
        var stuckBook = null;
        if (actor.bookProgress) {
          Object.keys(actor.bookProgress).forEach(function (bid) {
            var meta = LS.Data.getManualMeta(bid);
            if (!meta || watchSkills.indexOf(meta.skill) === -1) return;
            var rule = LS.Data.getGradeRule(meta.grade);
            var totalApt = LS.State.getTotalAptitude(actor, meta.skill);
            if (totalApt < rule.aptReq) return;
            var curPct = LS.State.getBookPct(actor, bid);
            var selfMax = LS.State.getBookSelfMaxPct(actor, meta);
            if (litPct < rule.litReq) {
              if (!needLitBook || meta.grade > needLitBook.grade) needLitBook = meta;
            } else if (curPct < selfMax) {
              if (!readableBook || meta.grade < readableBook.grade) readableBook = meta;
            } else if (curPct < 100) {
              if (!stuckBook || meta.grade < stuckBook.grade) stuckBook = meta;
            }
          });
        }

        if (needLitBook && this.studyLiteracy(actor, mult)) {
          return;
        }
        if (readableBook && this.studyManual(actor, readableBook, mult)) {
          return;
        }
        if (stuckBook && hereNpcs.length > 0 && Math.random() < 0.45) {
          for (var mi = 0; mi < hereNpcs.length; mi++) {
            var candM = hereNpcs[mi];
            if (candM.alive && (candM.busyUntilTick || candM.busyTick || 0) < (sCur ? sCur.tick : 0) && LS.State.getBookPct(candM, stuckBook.id) > LS.State.getBookPct(actor, stuckBook.id)) {
              if (LS.Combat.askTeachManual(actor, candM, stuckBook.id)) return;
            }
          }
        }

        var myPow = LS.Combat.calcPower(actor);
        var sparProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(actor) : { socBias: 1, chaosBias: 1, orderBias: 1, goodBias: 1 };
        var maxRatio = 1.32 + 0.36 * sparProf.chaosBias;
        var adultPeers = hereNpcs.filter(function (x) {
          if (LS.State.isChild(x) || x.id === actor.partyLeaderId) return false;
          var oppPow = LS.Combat.calcPower(x);
          if (oppPow > Math.max(Math.round(myPow * maxRatio), myPow + 22)) return false;
          if (x.weaponPoison || (x.infamy || 0) >= 45) {
            var avoidProb = LS.State.clamp(0.32 * sparProf.orderBias * sparProf.goodBias, 0.04, 0.88);
            if (Math.random() < avoidProb) return false;
          }
          return true;
        });
        var allowSpar = (!actor.isPlayer || actor.trainFocus !== "solo") && LS.Combat.canInitiateSpar(actor);
        var sparChance = LS.State.clamp(0.14 * (0.65 * sparProf.socBias + 0.35 * sparProf.chaosBias), 0.04, 0.36);
        if (allowSpar && !LS.State.isChild(actor) && adultPeers.length > 0 && Math.random() < sparChance) {
          var opp = LS.State.pick(adultPeers);
          LS.Combat.resolveDuel(actor, opp, false, !actor.isPlayer && !opp.isPlayer);
          return;
        }

        if ((actor.stamina || 0) < 20) {
          actor.activeOverrideTag = "歇息调养";
          this.runRestRecoveryStep(actor, t, mult);
          return;
        }

        var uncapped = watchSkills.filter(function (sid) {
          return actor.skills[sid] && actor.skills[sid].lv < LS.State.getEffectiveSkillCap(actor, sid);
        });
        if (!uncapped.length) {
          if (litPct < 20 && this.studyLiteracy(actor, mult)) return;
          if (actor.isPlayer && Math.random() < 0.25) {
            var mCap = LS.State.getEffectiveSkillCap(actor, spec.main);
            LS.State.addLog("normal", "【触及天赋上限】主修「" + LS.Data.getSkillName(spec.main) + "」及筑基武艺均已练至当前上限（" + mCap + "级），须参悟更高品阶秘籍方能破境！");
          }
          this.runRestRecoveryStep(actor, t, mult);
          return;
        }

        // v2.1.2 演武改「概率 × 数值」：不禁止少年天才，按悟性、资质、有无秘籍引路与当前境界算练出心得概率，再算熟练度
        var trainId = focusId && uncapped.indexOf(focusId) !== -1
          ? focusId
          : (uncapped.indexOf(spec.main) !== -1 && Math.random() < 0.45 ? spec.main : LS.State.pick(uncapped));
        var totalApt = LS.State.getTotalAptitude(actor, trainId);
        var innateApt = (actor.skills[trainId] && actor.skills[trainId].apt) || 30;
        var curLv = (actor.skills[trainId] && actor.skills[trainId].lv) || 0;
        var bookBonus = LS.State.getBestBookBonus(actor, trainId);
        var intVal = (actor.attrs && actor.attrs.int) || 35;
        var bonVal = (actor.attrs && actor.attrs.bon) || 35;
        var capNow = LS.State.getEffectiveSkillCap(actor, trainId);
        var chk = this.rollCheck(
          actor,
          Math.round(bonVal * 0.40 + totalApt * 0.45 + intVal * 0.15),
          50,
          LS.Data.getSkillName(trainId) + "演武",
          0,
          { hungerPen: true, noCrit: hStage >= 2 }
        );
        var hMult = hStage === 2 ? 0.5 : (hStage === 1 ? 0.85 : 1.0);
        var lodBonus = (actor.lodging === "deluxe" && t.hasMarket) ? 1.12 : 1.0;
        var staffTrainMult = (LS.Industry && LS.Industry.getActiveStaffTrainMult) ? LS.Industry.getActiveStaffTrainMult(actor) : 1.0;
        var chkMult = chk.ok ? (chk.crit ? 1.35 : 1.0) : 0.70;

        var talentProb = 0.24 + (intVal / 100) * 0.34 + (innateApt / 100) * 0.26 + (bonVal / 100) * 0.12;
        var realmDamp;
        if (bookBonus > 0) {
          var smoothSpan = 28 + bookBonus * 1.45;
          realmDamp = curLv <= smoothSpan ? 0.96 : (1 / (1 + (curLv - smoothSpan) / 42));
        } else {
          // 无秘籍纯空练：22级后出心得概率随等级陡降，凡人易卡瓶颈，绝顶天才仍能凭高概率与顿悟突围
          realmDamp = curLv <= 22 ? 0.92 : (1 / (1 + Math.pow((curLv - 22) / 13, 1.90)));
        }
        var insightProb = LS.State.clamp(talentProb * realmDamp * hMult, 0.025, 0.95);

        var totalRawExp = 0;
        var epiphanyHit = false;
        for (var stepIdx = 0; stepIdx < mult; stepIdx++) {
          if (Math.random() < insightProb) {
            var unitExp = (3.5 + totalApt * 0.36 + intVal * 0.12) * (0.72 + Math.random() * 0.58) * chkMult * hMult * lodBonus * staffTrainMult;
            if (intVal >= 72 && Math.random() < 0.06) {
              unitExp *= 1.75;
              epiphanyHit = true;
            }
            totalRawExp += Math.max(2, Math.round(unitExp));
          }
        }
        actor.stamina = Math.max(0, actor.stamina - 12);

        if (totalRawExp <= 0) {
          if (actor.isPlayer) {
            var bottleneckHint = (bookBonus <= 0 && curLv >= 26)
              ? "苦无秘籍总纲引路、拳脚渐入迷障（宜寻一册对口秘籍参悟破障）"
              : "武道关隘幽微难测";
            LS.State.addLog(
              "normal",
              style + (staffTrainMult < 1 ? "【半日当值·半日演武】" : "") + "你苦练「" + LS.Data.getSkillName(trainId) + "」一日，奈何" + bottleneckHint + "，今日未得寸进（" + curLv + "/" + capNow + " 级）。",
              chk.tag
            );
          }
          return;
        }

        var expRes = LS.State.gainSkillExp(actor, trainId, totalRawExp);
        if (actor.isPlayer) {
          var skObj = actor.skills[trainId];
          var reqNext = LS.State.getSkillExpReq(skObj.lv);
          var curExp = (actor.skillExp && actor.skillExp[trainId]) || 0;
          LS.State.addLog(
            (expRes.lvGained > 0 || epiphanyHit) ? "important" : "normal",
            style + (staffTrainMult < 1 ? "【半日当值·半日演武】" : "") + (epiphanyHit ? "【灵光顿悟】" : "") +
            "你演练「" + LS.Data.getSkillName(trainId) + "」有所心得（总天赋 " + totalApt + "），熟练度 +" + expRes.expAdded +
            (expRes.lvGained > 0 ? ("，豁然晋升至 " + skObj.lv + "/" + capNow + " 级！") : ("（" + skObj.lv + "/" + capNow + " 级 · 进度 " + curExp + "/" + reqNext + "）。")),
            chk.tag
          );
        }
        return;
      }

      if (intent === "wealth") {
        this.runWealthWork(actor, hereNpcs, "", false, mult);
        return;
      }

      if (intent === "social") {
        if (hereNpcs.length > 0) {
          var partner = LS.State.pick(hereNpcs);
          var scA = LS.State.calcStanceScore ? LS.State.calcStanceScore(actor.hidden) : 50;
          var scB = LS.State.calcStanceScore ? LS.State.calcStanceScore(partner.hidden) : 50;
          var affAdd = Math.round(LS.State.clamp(10 - Math.abs(scA - scB) * 0.25, -2, 10));
          var chkS = this.rollCheck(actor, actor.skills.koucai.lv + Math.round(actor.attrs.cha * 0.45) + affAdd, 48, "口才结交");
          LS.State.gainSkill(actor, "koucai", 1);
          if (chkS.ok) {
            var favGain = Math.max(5, 8 + Math.round(affAdd * 0.6));
            LS.State.adjustRel(partner, actor, { favor: favGain });
            LS.State.adjustRel(actor, partner, { favor: Math.max(4, favGain - 2) });
            if (actor.isPlayer) {
              LS.State.addLog("normal", style + "你与【" + partner.name + "】（" + partner.stance + "·" + partner.rank + "）茶肆纵论天下，相谈甚欢（好感提升）。", chkS.tag);
            }
          } else {
            if (actor.isPlayer) {
              LS.State.addLog("normal", style + "你上前与【" + partner.name + "】攀谈，奈何话不投机，对方冷淡拱手别过。", chkS.tag);
            }
          }
        } else {
          var dx = actor.x > 0 ? -1 : (actor.x < 0 ? 1 : LS.State.pick([-1, 1]));
          var dy = actor.y > 0 ? -1 : (actor.y < 0 ? 1 : 0);
          LS.World.moveActor(actor, dx, dy, actor.z !== 0 ? -actor.z : 0, false);
        }
        return;
      }

      if (intent === "power") {
        if (!actor.factionId) {
          // 独立名医/名匠/术士与外州过境游侠非到穷途极少放弃本行去本地考公入派
          var indepRole = !actor.isPlayer && (!!actor.outsideSect || actor.roleTag === "坐堂名医" || actor.roleTag === "铸兵名匠" || actor.roleTag === "隐世术士");
          if (indepRole && Math.random() < 0.94) {
            actor.intent = actor.outsideSect ? "wander" : "wealth";
            return;
          }
          var hereFac = LS.World.getFactionAt(actor.x, actor.y, actor.z);
          if (hereFac) {
            LS.World.joinFaction(actor, hereFac.id);
          } else if (LS.State.getTotalWen(actor) >= 50000 && LS.Combat.calcPower(actor) >= 95 && h.explore >= 65) {
            LS.World.foundOrClaimEmpire(actor, "", false);
          } else {
            var targetFac = LS.State.pick(LS.State.current.factions);
            LS.World.moveToward(actor, targetFac.x, targetFac.y, targetFac.z);
          }
          return;
        }

        var myFac = LS.State.getFaction(actor.factionId);
        if (!myFac) { actor.factionId = null; return; }

        if (!actor.isPlayer && (actor.x !== myFac.x || actor.y !== myFac.y || actor.z !== myFac.z) && Math.random() < 0.68) {
          LS.World.moveToward(actor, myFac.x, myFac.y, myFac.z);
          return;
        }

        if ((actor.contrib || 0) >= 30 && Math.random() < 0.35 && this.tryAutoRedeemVaultManual(actor)) {
          return;
        }

        actor.stamina = Math.max(0, actor.stamina - 12);
        var pSkill = myFac.line === "court"
          ? (actor.skills.tongyu.lv >= actor.skills.koucai.lv ? "tongyu" : "koucai")
          : LS.Combat.getBestCombatSkill(actor).id;
        var mChk = this.rollCheck(actor, actor.skills[pSkill].lv + 12, 52, LS.Data.getSkillName(pSkill) + "办差", 0, { hungerPen: true });
        var addMerit = mChk.ok ? LS.State.randInt(8, 16) : LS.State.randInt(2, 5);
        actor.merit += addMerit;
        actor.contrib = (actor.contrib || 0) + addMerit;
        actor.fame += mChk.ok ? 3 : 0;
        myFac.power += mChk.ok ? 2 : 0;
        if (actor.x === myFac.x && actor.y === myFac.y) {
          actor.monthDutyDays = (actor.monthDutyDays || 0) + mult;
          LS.State.addFactionWen(myFac, (mChk.ok ? 65 : 35) * mult);
        }
        LS.State.gainSkill(actor, pSkill, 2);
        if (actor.isPlayer) {
          LS.State.addLog("normal", style + "你为【" + myFac.name + "】操办要务，积攒门派贡献 +" + addMerit + "（当前贡献 " + actor.contrib + "）。", mChk.tag);
        }
        LS.World.promoteInFaction(actor);

        if (!actor.isPlayer && actor.rankLv >= 4 && myFac.leaderId !== actor.id && LS.Combat.canInitiateCombat(actor)) {
          var coupProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(actor) : { evilBias: 0.5, expBias: 0.5 };
          var coupChance = LS.State.clamp(0.04 * coupProf.evilBias * coupProf.expBias, 0.005, 0.22);
          if (Math.random() < coupChance) {
            LS.World.challengeFactionLeader(actor, myFac.id);
          }
        }
        return;
      }

      if (actor.isPlayer && actor.autoDest) {
        if (actor.x === actor.autoDest.x && actor.y === actor.autoDest.y && actor.z === actor.autoDest.z) {
          LS.State.addLog("important", "【行旅抵达】你已按计划抵达目的地 (" + actor.x + "," + actor.y + "," + actor.z + ") · " + LS.World.getZoneTitle(actor.x, actor.y, actor.z) + "。");
          actor.autoDest = null;
        } else {
          LS.World.moveToward(actor, actor.autoDest.x, actor.autoDest.y, actor.autoDest.z);
          return;
        }
      }
      if (!actor.isPlayer && actor.factionId) {
        var homeFac = LS.State.getFaction(actor.factionId);
        if (homeFac && (actor.x !== homeFac.x || actor.y !== homeFac.y || actor.z !== homeFac.z) && Math.random() < 0.42) {
          LS.World.moveToward(actor, homeFac.x, homeFac.y, homeFac.z);
          return;
        }
      }
      var expProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(actor) : { expBias: 1 };
      if (Math.random() < LS.State.clamp(0.18 * expProf.expBias, 0.05, 0.42)) {
        LS.World.surveyCurrentNode(actor);
        return;
      }
      if (!actor.isPlayer && LS.State.isChild(actor) && actor.factionId) {
        return;
      }
      var dz = 0;
      // v2.1.1 开放高探索后台 NPC 同步进行立体 Z 轴上下探秘（万物同权）
      var zExploreProb = LS.State.clamp(0.10 * expProf.expBias * (actor.isPlayer ? 1.2 : 0.85), 0.02, 0.28);
      if (Math.random() < zExploreProb) {
        var zRange = LS.World.getAllowedZRange(actor.x, actor.y);
        if (zRange.max > actor.z && Math.random() < 0.5) dz = 1;
        else if (zRange.min < actor.z) dz = -1;
      }
      if (dz === 0 && actor.z !== 0 && !LS.World.canMoveHorizontalAtZ(actor.x, actor.y, actor.x, actor.y, actor.z)) {
        LS.World.moveActor(actor, 0, 0, actor.z > 0 ? -1 : 1, false);
        return;
      }
      var rdx = dz === 0 ? LS.State.pick([-1, 0, 1]) : 0;
      var rdy = (dz === 0 && rdx === 0) ? LS.State.pick([-1, 1]) : (dz === 0 ? LS.State.pick([-1, 0, 1]) : 0);
      LS.World.moveActor(actor, rdx, rdy, dz, false);
    },

    // =========================================================================
    // 每日世界事件主入口（玩家 + 后台320+具名NPC真正同权同视野演进）
    // =========================================================================
    runDailyTick: function (skipPlayerIntent) {
      var s = LS.State.current;
      var p = s.player;
      if (!s || !p || !p.alive) return;

      if (p.bodyguardId) {
        var bg = LS.State.findActor(p.bodyguardId);
        if (!bg || !bg.alive || s.tick > (p.bodyguardUntil || 0)) {
          if (bg && bg.alive) {
            LS.State.addLog("normal", "护卫期满，【" + bg.name + "】向你抱拳作别。");
          }
          p.bodyguardId = null;
          p.bodyguardUntil = 0;
        } else {
          bg.x = p.x; bg.y = p.y; bg.z = p.z;
        }
      }

      this.tickUrgentExpirations();

      LS.Combat.tickDailyPhysiology(p);
      if (!p.alive) return;
      this.refreshResultTraits(p);

      var hereNpcs = s.npcs.filter(function (n) {
        return n.alive && !n.prison && n.x === p.x && n.y === p.y && n.z === p.z;
      });

      var pPassive = (LS.Industry && LS.Industry.getExpectedDailyPassiveWen) ? LS.Industry.getExpectedDailyPassiveWen(p) : 0;
      var urgentOverride = !!p.prison || !!p.cangue || (p.cangueDays || 0) > 0 ||
        this.hasCriticalWoundOrPoison(p) || p.seekingLivelihood ||
        (!this.isAtFundedSectHQ(p) && ((p.starveDays || 0) >= 1 || (LS.State.getTotalWen(p) + pPassive) < LS.World.calcLodgingCost("inn", p.x, p.y, true)));
      var triggered = false;
      if (!urgentOverride) {
        if (Math.random() < 0.32) triggered = this.runInternalTrigger(p, hereNpcs);
        if (!triggered && p.alive && !p.prison && Math.random() < 0.34) triggered = this.runEnvironmentTrigger(p);
        if (!triggered && p.alive && !p.prison && hereNpcs.length > 0 && Math.random() < 0.38) triggered = this.runSocialTrigger(p, hereNpcs);
      }
      if (!skipPlayerIntent && p.alive && !triggered) {
        this.runIntentBrain(p, hereNpcs);
      }
      if (p.alive) this.refreshResultTraits(p);

      for (var i = 0; i < s.npcs.length; i++) {
        var npc = s.npcs[i];
        if (!npc.alive) continue;
        LS.Combat.tickDailyPhysiology(npc);
        if (!npc.alive) continue;

        if ((i + s.tick) % 4 === 0) {
          this.refreshResultTraits(npc);
          this.updateNpcDynamicIntent(npc);
          var peers = s.npcs.filter(function (o) {
            return o.alive && !o.prison && o.id !== npc.id && o.x === npc.x && o.y === npc.y && o.z === npc.z;
          });
          if (p.alive && !p.prison && p.x === npc.x && p.y === npc.y && p.z === npc.z) {
            peers.push(p);
          }
          var nPassive = (LS.Industry && LS.Industry.getExpectedDailyPassiveWen) ? LS.Industry.getExpectedDailyPassiveWen(npc) : 0;
          var npcUrgent = !!npc.prison || !!npc.cangue || (npc.cangueDays || 0) > 0 ||
            this.hasCriticalWoundOrPoison(npc) || npc.seekingLivelihood ||
            (!LS.State.isChild(npc) && !this.isAtFundedSectHQ(npc) && ((npc.starveDays || 0) >= 1 || (LS.State.getTotalWen(npc) + nPassive) < LS.World.calcLodgingCost("inn", npc.x, npc.y, true)));
          var npcTriggered = false;
          if (!npcUrgent && npc.roleTag !== "四方行商") {
            if (peers.length > 0 && Math.random() < 0.34) {
              npcTriggered = this.runSocialTrigger(npc, peers);
            }
            if (!npcTriggered && npc.alive && !npc.prison) {
              npcTriggered = this.runEnvironmentTrigger(npc);
            }
          }
          if (!npcTriggered && npc.alive) {
            this.runIntentBrain(npc, peers, 4);
          }
        }
      }
    }
  });
})(window.LS = window.LS || {});
