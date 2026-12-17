(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};

  LS.extend(LS.Events, {
    // v2.1.1 NPC动态志向流转（全因素大五加权抽签 + 16~36日短期惯性，彻底取代死板 if/else if）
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
          orderBias: 1, expBias: 1, socBias: 1, greedBias: 1, evilBias: 1, goodBias: 1
        };
        var curIntent = npc.intent || "martial";
        var inInertia = (npc.goalUntilTick || 0) > tick;
        var inertiaM = function (id) { return (inInertia && curIntent === id) ? 3.2 : 1.0; };
        var isCraft = (npc.roleTag === "坐堂名医" || npc.roleTag === "铸兵名匠" || (npc.skills && npc.skills.shangjia && npc.skills.shangjia.lv >= 40));
        var isPoor = LS.State.getTotalWen(npc) < 1200;

        var pool = [
          { id: "martial", w: 22 * prof.orderBias * (pwr < 75 ? 1.45 : 0.85) * (npc.factionId ? 1.2 : 1.0) * inertiaM("martial") },
          { id: "wealth",  w: 18 * prof.greedBias * (isCraft ? 1.85 : 1.0) * (isPoor ? 1.55 : 0.85) * inertiaM("wealth") },
          { id: "power",   w: 14 * (0.5 + 0.5 * prof.expBias + 0.35 * prof.socBias) * (npc.factionId ? 1.75 : (pwr >= 80 ? 0.95 : 0.45)) * inertiaM("power") },
          { id: "wander",  w: 16 * prof.expBias * (0.55 + 0.45 * (2.0 - prof.orderBias)) * (!npc.factionId ? 1.4 : 0.65) * inertiaM("wander") },
          { id: "social",  w: 16 * prof.socBias * (0.65 + 0.45 * prof.goodBias) * inertiaM("social") }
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
        if ((actor.starveDays || 0) >= 3 || LS.State.getWen(actor) < oneCampMeal) {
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

    runSurvivalLivelihoodStep: function (actor, hereNpcs, customPrefix) {
      var h = actor.hidden;
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      var dis = LS.World.getDisasterAt(actor.x, actor.y);
      var inMarket = t.hasMarket && actor.z === 0;
      var prefix = customPrefix || "【迫于生计】";

      if (inMarket) {
        if ((actor.bankWen || 0) >= 100) {
          var drawAmt = Math.min(actor.bankWen, 450);
          actor.bankWen -= drawAmt;
          LS.State.addWen(actor, drawAmt);
          if (actor.isPlayer) {
            LS.State.addLog("normal", prefix + "囊中告罄，你赴四方钱庄支取 " + LS.State.fmtWen(drawAmt) + " 充作伙食盘缠。");
          }
          if ((actor.starveDays || 0) === 0 && actor.wen >= LS.World.getSurvivalExitWen(actor.x, actor.y, actor)) {
            actor.seekingLivelihood = false;
            actor.activeOverrideTag = "";
          }
          return;
        }
        if (LS.State.getCargoUsed(actor) > 0) {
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
            if ((actor.starveDays || 0) === 0 && actor.wen >= LS.World.getSurvivalExitWen(actor.x, actor.y, actor)) {
              actor.seekingLivelihood = false;
              actor.activeOverrideTag = "";
            }
            return;
          }
        }
      }

      if (actor.z !== 0 && !(t.hasMarket && actor.z < 0) && !(t.id === "water" && actor.z < 0 && actor.stamina >= 18)) {
        LS.World.moveActor(actor, 0, 0, actor.z > 0 ? -1 : 1, false);
        if (actor.isPlayer) {
          LS.State.addLog("normal", prefix + "此层级无处谋食，先行返回地表寻觅活计。");
        }
        return;
      }

      var myFacS = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
      if (!actor.isPlayer && (actor.starveDays || 0) >= 1) {
        var adultTargets = (hereNpcs || []).filter(function (o) {
          return !LS.State.isChild(o) && !o.prison && (!actor.factionId || o.factionId !== actor.factionId) && LS.State.getWen(o) >= 200;
        });
        if (adultTargets.length > 0) {
          var sProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(actor) : { evilBias: 0.5, chaosBias: 0.5 };
          var sectResist = (myFacS && myFacS.righteous) ? 0.14 : 1.0;
          var starvePush = 0.55 + Math.min(1.6, (actor.starveDays || 1) * 0.28);
          var crimeProb = LS.State.clamp(0.06 * sProf.evilBias * sProf.chaosBias * sectResist * starvePush, 0.004, 0.55);
          if (Math.random() < crimeProb) {
            var victim = LS.State.pick(adultTargets);
            var robProb = LS.State.clamp(0.18 * sProf.evilBias * (!inMarket ? 2.2 : 0.35), 0.05, 0.80);
            if (!inMarket && LS.Combat.canInitiateCombat(actor) && LS.Combat.calcPower(actor) >= LS.Combat.calcPower(victim) && Math.random() < robProb) {
              actor.infamy += 8;
              var mugRes = LS.Combat.resolveDuel(actor, victim, true, !victim.isPlayer);
              if (mugRes.win) LS.Combat.lootVictim(actor, victim, !victim.isPlayer);
            } else {
              LS.Combat.stealFromNpc(actor, victim);
            }
            return;
          }
        }
      }

      if (inMarket && (actor.bounty || 0) >= 35 && !dis) {
        var zAllow = LS.World.getAllowedZRange(actor.x, actor.y);
        if (zAllow.min <= -1 && actor.stamina >= 16) {
          if (actor.isPlayer) {
            LS.State.addLog("normal", prefix + "海捕通缉在身，城中正经东家不敢收留，遂潜入城下暗渠觅黑活糊口。");
          }
          LS.World.moveActor(actor, 0, 0, -1, false);
          return;
        }
        if (actor.stamina >= 14) {
          var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (var di = 0; di < dirs.length; di++) {
            var wx = LS.State.clamp(actor.x + dirs[di][0], -6, 6);
            var wy = LS.State.clamp(actor.y + dirs[di][1], -6, 6);
            if (wx === actor.x && wy === actor.y) continue;
            if (!LS.World.getTerrainAt(wx, wy, 0).hasMarket) {
              if (actor.isPlayer) {
                LS.State.addLog("normal", prefix + "城中通缉风声紧迫、正经铺面拒收，遂退往城外山野采猎果腹。");
              }
              LS.World.moveActor(actor, dirs[di][0], dirs[di][1], 0, false);
              return;
            }
          }
        }
      }

      if (inMarket && actor.stamina >= 14) {
        var localCampWen = LS.World.calcLodgingCost("camp", actor.x, actor.y, true);
        var localHalfWen = Math.max(10, Math.ceil(localCampWen * 0.5));
        if (localCampWen >= 28 && ((actor.starveDays || 0) >= 1 || LS.State.getWen(actor) < localHalfWen)) {
          var fDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (var fi = 0; fi < fDirs.length; fi++) {
            var fx = LS.State.clamp(actor.x + fDirs[fi][0], -6, 6);
            var fy = LS.State.clamp(actor.y + fDirs[fi][1], -6, 6);
            if (fx === actor.x && fy === actor.y) continue;
            var ft = LS.World.getTerrainAt(fx, fy, 0);
            if (!ft.hasMarket || LS.World.calcLodgingCost("camp", fx, fy, true) <= 22) {
              if (actor.isPlayer) {
                LS.State.addLog("normal", prefix + "城中米珠薪桂（糙饼涨至 " + localCampWen + "文/日），打零工难抵口粮，遂出城逃荒寻觅生路。");
              }
              LS.World.moveActor(actor, fDirs[fi][0], fDirs[fi][1], 0, false);
              return;
            }
          }
        }
      }

      if (t.hasMarket || t.id === "water") {
        this.runWealthWork(actor, hereNpcs, prefix, true);
        return;
      }

      actor.stamina = Math.max(0, actor.stamina - Math.min(actor.stamina, 8));
      actor.wildForagedTick = LS.State.current.tick;
      actor.starveDays = Math.max(0, (actor.starveDays || 0) - 1);
      var fChk = this.rollCheck(actor, actor.skills.cailie.lv + Math.round(actor.attrs.agi * 0.4), 45, "山野觅食", 0, { hungerPen: true });
      LS.State.gainSkill(actor, "cailie", 1);

      var extraLootMsg = "";
      if (fChk.ok) {
        var fgId = Math.random() < 0.5 ? "g_fur" : "g_herb";
        var fgMeta = LS.Data.getGoodMeta(fgId);
        var gotBag = LS.State.addCargo(actor, fgId, 1, 0);
        if (gotBag > 0 && fgMeta) {
          extraLootMsg = "，余获【" + fgMeta.name + "×1担】收入货担";
        }
      }

      var nearMkt = null;
      var bestMDist = 999;
      for (var mx = -6; mx <= 6; mx++) {
        for (var my = -6; my <= 6; my++) {
          if (!LS.World.getTerrainAt(mx, my, 0).hasMarket) continue;
          if (LS.World.calcLodgingCost("camp", mx, my, true) >= 28 && (actor.starveDays || 0) > 0 && LS.State.getCargoUsed(actor) === 0) continue;
          var md = Math.abs(mx - actor.x) + Math.abs(my - actor.y);
          if (md < bestMDist) {
            bestMDist = md;
            nearMkt = { x: mx, y: my };
          }
        }
      }
      var movedStep = false;
      if (nearMkt && actor.stamina >= 20 && (nearMkt.x !== actor.x || nearMkt.y !== actor.y)) {
        movedStep = LS.World.moveToward(actor, nearMkt.x, nearMkt.y, 0);
      }
      if (actor.isPlayer) {
        LS.State.addLog(
          "normal",
          prefix + "荒野无铺面发铜钱，你在山林采挖野果猎食充饥（当日果腹，饥饿缓解）" + extraLootMsg +
          (movedStep ? ("，并顺路向市集 (" + nearMkt.x + "," + nearMkt.y + ") 靠拢。") : "。"),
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

    tryWealthyUpgrade: function (actor) {
      if (!actor || !actor.alive || LS.State.isChild(actor) || actor.seekingLivelihood) return;
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket || actor.z !== 0) return;
      var totalW = LS.State.getTotalWen(actor);

      if (totalW >= 25000 && actor.lodging !== "deluxe") {
        actor.lodging = "deluxe";
        if (actor.isPlayer) LS.State.addLog("normal", "【改善起居】囊中宽裕，你改住「客栈上房」以酒肉热汤调养精气。");
      } else if (totalW >= 3500 && actor.lodging === "camp") {
        actor.lodging = "inn";
      }

      if (totalW < 5500) return;

      var pool = this.pickSpecializedMartialPool(actor);
      var betterW = LS.Data.WEAPONS.filter(function (w) {
        return (w.skill === pool.main || w.skill === pool.sub) && w.power > (actor.weaponBonus || 0) && totalW >= w.price * 2.4;
      });
      if (betterW.length > 0) {
        betterW.sort(function (a, b) { return b.power - a.power; });
        this.Economy.buyGear(actor, betterW[0].id, false);
        return;
      }

      var betterA = LS.Data.ARMORS.filter(function (a) {
        return a.def > (actor.armorBonus || 0) && a.agiPen <= 8 && totalW >= a.price * 2.6;
      });
      if (betterA.length > 0) {
        betterA.sort(function (a, b) { return b.def - a.def; });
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

      // 0A. 州狱服刑与枷号示众态自决分支
      if (actor.prison) {
        actor.activeOverrideTag = actor.prison.executionDays ? ("死牢候斩 余" + actor.prison.executionDays + "日") : ("身陷囹圄 余" + actor.prison.daysLeft + "日");
        if (LS.World && LS.World.runPrisonAiStep) {
          LS.World.runPrisonAiStep(actor);
        } else if (LS.Combat.expelPoisonByQi) {
          LS.Combat.expelPoisonByQi(actor, !actor.isPlayer);
        }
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
        intent = "wealth";
      }

      if (Math.random() < 0.18) {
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
          if ((actor.starveDays || 0) === 0 && (atMessHall || expectedPassive >= innOneDay + 6 || LS.State.getWen(actor) >= exitWen)) {
            actor.seekingLivelihood = false;
            if (actor.isPlayer) {
              LS.State.addLog("normal", "【生计稍缓】口粮盘缠已稳（现钱 " + LS.State.fmtWen(actor.wen) + (expectedPassive > 0 ? (" · 日进" + LS.State.fmtWen(expectedPassive)) : "") + "），遂回归本心继续「" + (LS.Data.INTENTS.filter(function (x) { return x.id === intent; })[0] || { name: "修行" }).name + "」。");
            }
          }
        }
        if (!atMessHall && ((actor.starveDays || 0) >= 1 || (LS.State.getWen(actor) + expectedPassive) < innOneDay)) {
          actor.seekingLivelihood = true;
        }
        if (actor.seekingLivelihood) {
          actor.activeOverrideTag = woundedForaging ? "迫于生计·带伤觅食" : "迫于生计";
          this.runSurvivalLivelihoodStep(actor, hereNpcs, "【" + actor.activeOverrideTag + "】");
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

      if (!actor.isPlayer && !LS.State.isChild(actor) && LS.Combat.canInitiateCombat(actor)) {
        var chaseProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(actor) : { evilBias: 1, emoMult: 1, expBias: 1 };
        var chaseChance = LS.State.clamp(0.08 * (0.55 * chaseProf.evilBias + 0.45 * chaseProf.expBias) * chaseProf.emoMult, 0.02, 0.28);
        if (Math.random() < chaseChance) {
          var relKeys = Object.keys(actor.relLedger || {});
          for (var rk = 0; rk < relKeys.length; rk++) {
            var relObj = actor.relLedger[relKeys[rk]];
            if (relObj && relObj.hatred >= 68) {
              var nem = LS.State.findActor(relKeys[rk]);
              if (nem && nem.alive && !nem.prison && (nem.x !== actor.x || nem.y !== actor.y || nem.z !== actor.z)) {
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
        if (!actor.isPlayer && actor.factionId && !actor.partyLeaderId) {
          var mFac = LS.State.getFaction(actor.factionId);
          if (mFac && (actor.x !== mFac.x || actor.y !== mFac.y || actor.z !== mFac.z) && Math.random() < 0.58) {
            LS.World.moveToward(actor, mFac.x, mFac.y, mFac.z);
            return;
          }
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
        var maxRatio = (h.discipline <= 30) ? 1.75 : 1.38;
        var adultPeers = hereNpcs.filter(function (x) {
          if (LS.State.isChild(x) || x.id === actor.partyLeaderId) return false;
          var oppPow = LS.Combat.calcPower(x);
          if (oppPow > Math.max(Math.round(myPow * maxRatio), myPow + 22)) return false;
          if ((actor.isPlayer || h.discipline >= 45) && (x.weaponPoison || (x.infamy || 0) >= 45)) return false;
          return true;
        });
        var allowSpar = (!actor.isPlayer || actor.trainFocus !== "solo") && LS.Combat.canInitiateSpar(actor);
        var sparProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(actor) : { socBias: 1, chaosBias: 1 };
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

        var trainId = focusId && uncapped.indexOf(focusId) !== -1
          ? focusId
          : (uncapped.indexOf(spec.main) !== -1 && Math.random() < 0.45 ? spec.main : LS.State.pick(uncapped));
        var totalApt = LS.State.getTotalAptitude(actor, trainId);
        var capNow = LS.State.getEffectiveSkillCap(actor, trainId);
        var chk = this.rollCheck(
          actor,
          Math.round(actor.attrs.bon * 0.45 + totalApt * 0.45),
          50,
          LS.Data.getSkillName(trainId) + "演武",
          0,
          { hungerPen: true, noCrit: hStage >= 2 }
        );
        var hMult = hStage === 2 ? 0.5 : (hStage === 1 ? 0.85 : 1.0);
        var lodBonus = (actor.lodging === "deluxe" && t.hasMarket) ? 1.12 : 1.0;
        var staffTrainMult = (LS.Industry && LS.Industry.getActiveStaffTrainMult) ? LS.Industry.getActiveStaffTrainMult(actor) : 1.0;
        var chkMult = chk.ok ? (chk.crit ? 1.35 : 1.0) : 0.65;
        var rawExp = Math.max(4, Math.round(totalApt * 0.50 * chkMult * hMult * lodBonus * staffTrainMult * mult));
        var expRes = LS.State.gainSkillExp(actor, trainId, rawExp);
        actor.stamina = Math.max(0, actor.stamina - 12);
        // v2.1.1_2 演武改走低概率磨砺心性（4% 概率自律 +1，与游历放纵的反向概率动态平衡）
        if (Math.random() < 0.04) LS.State.recordLife(actor, null, { discipline: 1 });
        if (actor.isPlayer) {
          var skObj = actor.skills[trainId];
          var reqNext = LS.State.getSkillExpReq(skObj.lv);
          var curExp = (actor.skillExp && actor.skillExp[trainId]) || 0;
          LS.State.addLog(
            expRes.lvGained > 0 ? "important" : "normal",
            style + (staffTrainMult < 1 ? "【半日当值·半日演武】" : "") + "你演练「" + LS.Data.getSkillName(trainId) + "」（总天赋 " + totalApt + "），熟练度 +" + expRes.expAdded +
            (expRes.lvGained > 0 ? ("，豁然晋升至 " + skObj.lv + "/" + capNow + " 级！") : ("（" + skObj.lv + "/" + capNow + " 级 · 进度 " + curExp + "/" + reqNext + "）。")),
            chk.tag
          );
        }
        return;
      }

      if (intent === "wealth") {
        this.runWealthWork(actor, hereNpcs);
        return;
      }

      if (intent === "social") {
        if (hereNpcs.length > 0) {
          var partner = LS.State.pick(hereNpcs);
          var scA = LS.State.calcStanceScore ? LS.State.calcStanceScore(actor.hidden) : 50;
          var scB = LS.State.calcStanceScore ? LS.State.calcStanceScore(partner.hidden) : 50;
          var affAdd = Math.round(LS.State.clamp(10 - Math.abs(scA - scB) * 0.25, -2, 10));
          var chkS = this.rollCheck(actor, actor.skills.koucai.lv + Math.round(actor.attrs.cha * 0.45) + affAdd, 48, "口才结交");
          LS.State.gainSkill(actor, "koucai", 2);
          if (chkS.ok) {
            var favGain = Math.max(5, 8 + Math.round(affAdd * 0.6));
            LS.State.adjustRel(partner, actor, { favor: favGain });
            LS.State.adjustRel(actor, partner, { favor: Math.max(4, favGain - 2) });
            var sDrift = {};
            if (Math.random() < 0.18) sDrift.social = 1;
            if (Math.random() < 0.10) sDrift.kindness = 1;
            if (sDrift.social || sDrift.kindness) LS.State.recordLife(actor, null, sDrift);
            if (actor.isPlayer) {
              LS.State.addLog("normal", style + "你与【" + partner.name + "】（" + partner.stance + "·" + partner.rank + "）茶肆纵论天下，相谈甚欢（好感提升）。", chkS.tag);
            }
          } else {
            var sfDrift = {};
            if (Math.random() < 0.18) sfDrift.social = -1;
            if (Math.random() < 0.14) sfDrift.sensitivity = 1;
            if (sfDrift.social || sfDrift.sensitivity) LS.State.recordLife(actor, null, sfDrift);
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

        actor.stamina = Math.max(0, actor.stamina - 12);
        var pSkill = myFac.line === "court"
          ? (actor.skills.tongyu.lv >= actor.skills.koucai.lv ? "tongyu" : "koucai")
          : LS.Combat.getBestCombatSkill(actor).id;
        var mChk = this.rollCheck(actor, actor.skills[pSkill].lv + 12, 52, LS.Data.getSkillName(pSkill) + "办差", 0, { hungerPen: true });
        var addMerit = mChk.ok ? LS.State.randInt(10, 22) : LS.State.randInt(2, 6);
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
      if (Math.random() < 0.04) {
        LS.State.recordLife(actor, null, { explore: 1, discipline: -1 });
      }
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
        (!this.isAtFundedSectHQ(p) && ((p.starveDays || 0) >= 1 || (LS.State.getWen(p) + pPassive) < LS.World.calcLodgingCost("inn", p.x, p.y, true)));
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
            (!LS.State.isChild(npc) && !this.isAtFundedSectHQ(npc) && ((npc.starveDays || 0) >= 1 || (LS.State.getWen(npc) + nPassive) < LS.World.calcLodgingCost("inn", npc.x, npc.y, true)));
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
