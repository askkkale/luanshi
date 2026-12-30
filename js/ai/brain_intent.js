(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};

  LS.extend(LS.Events, {
    runIntentBrain: function (actor, hereNpcs, stepMult) {
      if (!actor || !actor.alive) return;
      var mult = stepMult || 1;
      var sCur = LS.State.current;
      if (sCur && (actor.busyUntilTick || actor.busyTick || 0) >= sCur.tick) return;

      if (actor.prison) {
        if (actor.isPlayer && actor.autoDest) actor.autoDest = null;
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
        if (actor.isPlayer && actor.autoDest) actor.autoDest = null;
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

      // 名医、名匠与术士常驻五大商埠坐镇；v2.2.0 同步支持五岗坐班匠人与账房补修识字冲阶
      if (!actor.isPlayer && (actor.roleTag === "坐堂名医" || actor.roleTag === "铸兵名匠" || actor.roleTag === "隐世术士")) {
        if (!t.hasMarket || actor.z !== 0) {
          var nearM = LS.World.findNearestMarket(actor.x, actor.y);
          LS.World.moveToward(actor, nearM.x, nearM.y, 0);
          return;
        }
        if (actor.roleTag === "铸兵名匠" && this.Economy) {
          if (this.Economy.trySmithAcquireLocalOre) this.Economy.trySmithAcquireLocalOre(actor);
          if (this.Economy.tryMasterForgeDivineWeapon && this.Economy.tryMasterForgeDivineWeapon(actor)) return;
        }
        var craftSid = actor.roleTag === "坐堂名医" ? "yishu" : (actor.roleTag === "铸兵名匠" ? "duanzao" : "xuanshu");
        var curCraftLv = (actor.skills && actor.skills[craftSid]) ? actor.skills[craftSid].lv : 0;
        var reqCraftLit = curCraftLv >= 120 ? 58 : (curCraftLv >= 85 ? 40 : (curCraftLv >= 52 ? 24 : 10));
        if (LS.State.getLiteracyPct(actor) < reqCraftLit && LS.State.getTotalWen(actor) >= 1200) {
          this.studyLiteracy(actor, mult);
        }
        var craftRawExp = LS.State.calcMultipliedSkillExp(actor, craftSid, 8.5, { stepMult: mult });
        LS.State.gainSkillExp(actor, craftSid, craftRawExp, { breakContext: "craft_masterwork" });
        var curTickC = sCur ? sCur.tick : 1;
        if (LS.State.isAtBreakGate(actor, craftSid) && (!actor.breakCd || (actor.breakCd[craftSid] || 0) <= curTickC)) {
          if (LS.State.getTotalWen(actor) >= 28000 && this.Economy && this.Economy.buyClinicTonic) {
            this.Economy.buyClinicTonic(actor, "poxuan", craftSid, true);
          }
          LS.State.trySkillBreakthrough(actor, craftSid, "craft_masterwork", { silentFail: true });
        }
        if (Math.random() < 0.36) {
          intent = Math.random() < 0.55 ? "martial" : "social";
        }
      } else if (!actor.isPlayer && actor.jobSlotId && t.hasMarket && actor.z === 0 &&
                 LS.State.getLiteracyPct(actor) < (actor.jobRoleType === "laborer" ? 24 : 30) &&
                 LS.State.getTotalWen(actor) >= 650 && Math.random() < 0.26) {
        this.studyLiteracy(actor, mult);
      } else if (!actor.isPlayer && actor.skills && actor.skills.duanzao && actor.skills.duanzao.lv >= 96 &&
                 ((t.hasMarket && actor.z === 0) || (actor.x === -4 && actor.y === 4 && actor.z === 0))) {
        if (this.Economy && this.Economy.trySmithAcquireLocalOre) this.Economy.trySmithAcquireLocalOre(actor);
        if (this.Economy && this.Economy.tryMasterForgeDivineWeapon && this.Economy.tryMasterForgeDivineWeapon(actor)) {
          return;
        }
      }

      if (!actor.isPlayer && actor.roleTag === "四方行商") {
        actor.intent = "wealth";
        actor.jobId = "auto_merchant";
        actor.lodging = "inn";
        intent = "wealth";
      }

      // v2.1.3 全图通用局部「躲风声」与洛州通缉避祸
      if (this.tryEvadeLocalHeat(actor)) {
        return;
      }

      // 已受聘挂职的角色（含挂机主角）在受聘城池无风声与通缉风险时优先返城坐班，避免旷职逾 18 日被除名（玩家携本金商货跑商或敛财期未临近除名时不抢方向盘）
      var playerCarryingTradeCargo = false;
      if (actor.isPlayer && actor.cargo) {
        playerCarryingTradeCargo = Object.keys(actor.cargo).some(function (gid) {
          return actor.cargo[gid] && actor.cargo[gid].qty > 0 && (actor.cargo[gid].avgCost || 0) > 0;
        });
      }
      var allowPlayerReturnWork = !actor.isPlayer || (
        !actor.autoDest &&
        (!playerCarryingTradeCargo || (actor.jobAbsentDays || 0) >= 15) &&
        ((intent !== "wander" && intent !== "wealth") || (actor.jobAbsentDays || 0) >= 12)
      );
      if (allowPlayerReturnWork &&
          actor.jobSlotId && !actor.partyLeaderId && LS.Industry && LS.Industry.getIndustryById) {
        var myIndSlot = LS.Industry.getIndustryById(actor.jobSlotId);
        if (myIndSlot && (actor.x !== myIndSlot.x || actor.y !== myIndSlot.y || actor.z !== 0)) {
          var slotHeat = (LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(actor, myIndSlot.x, myIndSlot.y, 0) : 0;
          var slotWanted = (myIndSlot.x === 0 && myIndSlot.y === 0 && (actor.bounty || 0) >= 3 && actor.factionId !== "gov_luozhou");
          if (slotHeat <= 0 && !slotWanted && (actor.stamina || 0) >= 14) {
            if (actor.isPlayer && (actor.jobAbsentDays || 0) >= 1 && Math.random() < 0.35) {
              LS.State.addLog("normal", "【返城复工】外头风声稍定，你动身赶回 " + myIndSlot.cityName + "【" + myIndSlot.name + "】继续坐班当值。");
            }
            var retSteps = actor.isPlayer ? 1 : Math.min(mult, 3);
            for (var rsi = 0; rsi < retSteps; rsi++) {
              if (actor.x === myIndSlot.x && actor.y === myIndSlot.y && actor.z === 0) break;
              if ((actor.stamina || 0) < 12) break;
              if (!LS.World.moveToward(actor, myIndSlot.x, myIndSlot.y, 0)) break;
            }
            return;
          }
        }
      }

      if (!actor.isPlayer && !actor.partyLeaderId && Array.isArray(actor.tattoos) && actor.tattoos.indexOf("黥面罪徒") !== -1 &&
          LS.State.getTotalWen(actor) >= 9800 && (actor.stamina || 0) >= 24 && LS.State.totalWounds(actor).sum < 40) {
        if (actor.x === 0 && actor.y === 0 && actor.z === -1) {
          if (this.Economy && this.Economy.removeTattooByDarkDoctor && this.Economy.removeTattooByDarkDoctor(actor)) return;
        } else if (Math.random() < 0.65) {
          var dkNd = LS.World.getSparseNode(0, 0, -1, true);
          dkNd.unlockedZ = true;
          if ((actor.x !== 0 || actor.y !== 0) && actor.z === 0 && Math.abs(actor.x) <= 1 && Math.abs(actor.y) <= 1 &&
              LS.World.enterCanalFromOutskirts) {
            LS.World.enterCanalFromOutskirts(actor, false);
          } else {
            LS.World.moveToward(actor, 0, 0, -1);
          }
          return;
        }
      }

      var soldIdleCargo = this.tryLiquidateIdleCargo(actor);
      var upPoolCheck = this.pickSpecializedMartialPool(actor);
      var lackMainBookNow = (LS.State.getBestBookBonus(actor, upPoolCheck.main) <= 0 && LS.State.getTotalWen(actor) >= 760);
      var needStarterWeapon = (actor.weaponId === "w_dagger" && LS.State.getTotalWen(actor) >= 900);
      if (!(actor.isPlayer && actor.autoDest) && (soldIdleCargo || Math.random() < ((needStarterWeapon || lackMainBookNow) ? 0.72 : 0.28))) {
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

      // v2.1.5_1 玩家主动路引行旅提权：仅次于生死急救，不被休整意图、中度伤毒、门派应卯或迫于生计卡在原地；抵达或受阻当场自动暂停
      if (actor.isPlayer && actor.autoDest) {
        if (actor.x === actor.autoDest.x && actor.y === actor.autoDest.y && actor.z === actor.autoDest.z) {
          actor.autoDest = null;
          LS.State.addLog("wealth", "【行旅抵达】你已按路引抵达 (" + actor.x + "," + actor.y + "," + actor.z + ") · " + LS.World.getZoneTitle(actor.x, actor.y, actor.z) + "（已自动暂停）。");
          if (LS.World && LS.World.setSpeed && sCur && sCur.speed > 0) LS.World.setSpeed(0);
          return;
        }
        if ((actor.stamina || 0) < 14) {
          actor.activeOverrideTag = "行旅歇脚";
          this.runRestRecoveryStep(actor, t, mult);
          return;
        }
        actor.activeOverrideTag = "路引行旅";
        var movedOk = LS.World.moveToward(actor, actor.autoDest.x, actor.autoDest.y, actor.autoDest.z, { playerAutoTravel: true });
        if (!movedOk && !actor.travel) {
          actor.autoDest = null;
          if (LS.World && LS.World.setSpeed && sCur && sCur.speed > 0) LS.World.setSpeed(0);
          if (actor.alive && !actor.prison) {
            LS.State.addLog("wealth", "【行旅受阻·已暂停】前路层级或关卡受阻未能继续推进，已为你暂停定向赶路。");
          }
        }
        return;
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
        // v2.1.4 下半月（或上月已缺勤）对有考勤定额的基层门人（Lv0~2）按大五自律倾向产生温和回山应卯牵引
        if ((!actor.isPlayer || !actor.autoDest) && !actor.partyLeaderId && dutyFac && quota > 0 &&
            (actor.monthDutyDays || 0) < quota &&
            (actor.x !== dutyFac.x || actor.y !== dutyFac.y || actor.z !== dutyFac.z) &&
            ((sCur && sCur.day >= 16) || (actor.consecutiveNoDutyMonths || 0) >= 1) &&
            (actor.stamina || 0) >= 16) {
          var hqHeat = (LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(actor, dutyFac.x, dutyFac.y, dutyFac.z) : 0;
          if (hqHeat === 0) {
            var dProf = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : { orderBias: 1, chaosBias: 1 };
            var backProb = LS.State.clamp(0.16 + 0.42 * dProf.orderBias - 0.14 * dProf.chaosBias + ((actor.consecutiveNoDutyMonths || 0) >= 1 ? 0.18 : 0), 0.06, 0.72);
            if (Math.random() < backProb) {
              if (LS.World.moveToward(actor, dutyFac.x, dutyFac.y, dutyFac.z)) return;
            }
          }
        }
      }

      var highDrainIntent = intent === "martial" || intent === "wander" || intent === "power";
      var needDetoxRest = this.needsPoisonRecovery(actor);
      if (intent === "survive" || needDetoxRest || this.hasMediumWound(actor) || (highDrainIntent && (actor.stamina || 0) < 25)) {
        actor.activeOverrideTag = intent === "survive" ? "" : (needDetoxRest ? "运功逼毒" : "歇息调养");
        this.runRestRecoveryStep(actor, t, mult);
        return;
      }

      if ((!actor.isPlayer || !actor.autoDest) && !LS.State.isChild(actor) && !actor.jobSlotId && LS.Combat.canInitiateCombat(actor)) {
        var chaseProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(actor) : { evilBias: 1, emoMult: 1, expBias: 1, calmBias: 1 };
        var chaseChance = LS.State.clamp(0.11 * (0.58 * chaseProf.evilBias + 0.42 * chaseProf.expBias) * chaseProf.emoMult, 0.025, 0.32);
        if (Math.random() < chaseChance) {
          var myChasePow = this.calcActorTeamPower ? this.calcActorTeamPower(actor) : LS.Combat.calcPower(actor);
          var chasePool = [{ nem: null, w: 14 * (chaseProf.calmBias || 1) }];
          var relKeys = Object.keys(actor.relLedger || {});
          for (var rk = 0; rk < relKeys.length; rk++) {
            var relObj = actor.relLedger[relKeys[rk]];
            if (relObj && relObj.hatred >= 58) {
              var nem = LS.State.findActor(relKeys[rk]);
              if (nem && nem.alive && !nem.prison && (nem.x !== actor.x || nem.y !== actor.y || nem.z !== actor.z)) {
                var oppChasePow = this.calcActorTeamPower ? this.calcActorTeamPower(nem) : LS.Combat.calcPower(nem);
                var powR = myChasePow / Math.max(15, oppChasePow);
                var powM = Math.pow(LS.State.clamp(powR, 0.12, 1.45), 2.5);
                var nemHeat = (LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(actor, nem.x, nem.y, nem.z) : 0;
                var heatM = nemHeat >= 2 ? 0.18 : (nemHeat === 1 ? 0.45 : 1.0);
                var inGovTrap = (nem.x === 0 && nem.y === 0 && nem.z === 0 && (actor.bounty || 0) >= 3 && actor.factionId !== "gov_luozhou");
                var trapM = inGovTrap ? 0.05 : 1.0;
                var cw = (10 + (relObj.hatred - 55) * 0.28) * powM * heatM * trapM * chaseProf.emoMult;
                if (cw > 0.15) chasePool.push({ nem: nem, w: cw });
              }
            }
          }
          if (chasePool.length > 1) {
            var pickedChase = this.weightedPick ? this.weightedPick(chasePool) : chasePool[0];
            if (pickedChase && pickedChase.nem) {
              var targetNem = pickedChase.nem;
              if (actor.isPlayer) {
                LS.State.addLog("combat", "【寻仇追索】探得血仇宿敌【" + targetNem.name + "】在 (" + targetNem.x + "," + targetNem.y + "," + targetNem.z + ") 一带出没，你衡量实力后按刃动身追索！");
              } else if (targetNem.isPlayer && this.tryEmitPlayerOmenWarning) {
                this.tryEmitPlayerOmenWarning(actor, targetNem, "hunt");
              }
              LS.World.moveToward(actor, targetNem.x, targetNem.y, targetNem.z);
              return;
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
        var hasPrimerNow = !!(actor.bag && actor.bag.primer > 0);
        if ((hasPrimerNow ? litPct < 35 : litPct < 25) &&
            (hasPrimerNow || (actor.skills[spec.main] && actor.skills[spec.main].lv >= 28)) &&
            Math.random() < 0.30 && this.studyLiteracy(actor, mult)) {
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

        // v2.1.5 卡在 [30/60/95/130/170] 破阶关口时，若同格有造诣高出 15 级以上的前辈师友，按概率优先上前求教破阶
        var hasGateSkill = watchSkills.some(function (sid) { return LS.State.isAtBreakGate && LS.State.isAtBreakGate(actor, sid); });
        if (hasGateSkill && hereNpcs.length > 0 && LS.Combat.findBreakableSkillsFromMaster && Math.random() < 0.48) {
          for (var bi = 0; bi < hereNpcs.length; bi++) {
            var bMaster = hereNpcs[bi];
            if (bMaster.alive && (bMaster.busyUntilTick || 0) < (sCur ? sCur.tick : 0) &&
                LS.Combat.findBreakableSkillsFromMaster(actor, bMaster).length > 0) {
              if (LS.Combat.askBreakthroughGuide(actor, bMaster, null)) return;
            }
          }
        }

        // v2.1.3_2/4 无门派散人（含挂机主角）在非商埠格卡入无谱迷障、缺入门兵刃、需入城求书认字或携满无本猎物时，主动赶赴最近安全商埠
        if ((!t.hasMarket || actor.z !== 0) && !LS.State.isChild(actor) && !actor.factionId && !actor.partyLeaderId &&
            (!actor.isPlayer || !actor.autoDest) && (actor.stamina || 0) >= 16) {
          var freeLootCnt = 0;
          if (actor.cargo) {
            Object.keys(actor.cargo).forEach(function (cg) {
              if (actor.cargo[cg] && actor.cargo[cg].qty > 0 && (actor.cargo[cg].avgCost || 0) === 0) {
                freeLootCnt += actor.cargo[cg].qty;
              }
            });
          }
          var mTotalW = LS.State.getTotalWen(actor) + freeLootCnt * 220;
          var mMainLv = (actor.skills[spec.main] && actor.skills[spec.main].lv) || 0;
          var mBookBonus = LS.State.getBestBookBonus(actor, spec.main);
          var needHubForStarterBook = (mBookBonus <= 0 && mMainLv >= 22 && mTotalW >= 800);
          var needHubForWeapon = (actor.weaponId === "w_dagger" && mTotalW >= 1050);
          var needHubForLit = (!!needLitBook && (!(actor.bag && actor.bag.primer > 0) || litPct >= 35) && mTotalW >= 850);
          var needHubForAdvBook = (mBookBonus > 0 && mBookBonus <= 12 && mMainLv >= 36 && mTotalW >= 3800);
          var needHubForCargo = (freeLootCnt >= 3);
          if (needHubForStarterBook || needHubForWeapon || needHubForLit || needHubForAdvBook || needHubForCargo) {
            var safeHub = this.findNearestSafeMarketHub(actor);
            if (safeHub && (safeHub.x !== actor.x || safeHub.y !== actor.y || actor.z !== 0)) {
              if (actor.isPlayer && Math.random() < 0.45) {
                var goReason = needHubForStarterBook
                  ? ("苦练「" + LS.Data.getSkillName(spec.main) + "」渐入无谱迷障")
                  : (needHubForLit
                    ? "为赴城中私塾进学参悟秘籍"
                    : ((needHubForWeapon || needHubForAdvBook) ? "为寻访书肆铁铺添置良兵秘谱" : "为将行囊猎获山货入城变现添置资粮"));
                LS.State.addLog("normal", "【入城求道】荒驿无书肆铁坊，" + goReason + "，你动身赶往商埠 (" + safeHub.x + "," + safeHub.y + ")。");
              }
              if (LS.World.moveToward(actor, safeHub.x, safeHub.y, 0)) return;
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

        // v2.1.5 演武：内功滞后自动补修筑基 + 满槽自动闭关冲阶/积淀 + 每日多系数连乘稳定获取经验
        var curTickM = sCur ? sCur.tick : 1;
        var nonGated = uncapped.filter(function (sid) { return !LS.State.isAtBreakGate(actor, sid); });
        var mainCurLv = (actor.skills[spec.main] && actor.skills[spec.main].lv) || 0;
        var ngCurLv = (actor.skills.neigong && actor.skills.neigong.lv) || 0;
        var trainId;
        if (focusId && uncapped.indexOf(focusId) !== -1) {
          trainId = focusId;
        } else if (nonGated.indexOf("neigong") !== -1 && mainCurLv > ngCurLv * 1.35 + 20 && Math.random() < 0.68) {
          trainId = "neigong";
        } else if (nonGated.indexOf(spec.main) !== -1 && Math.random() < 0.64) {
          trainId = spec.main;
        } else if (nonGated.length > 0 && Math.random() < 0.72) {
          trainId = LS.State.pick(nonGated);
        } else {
          trainId = uncapped.indexOf(spec.main) !== -1 ? spec.main : LS.State.pick(uncapped);
        }

        // 若当前选中项（或玩家专修项）正卡在待破阶关口且调息冷却已毕，挂机自动尝试闭关冲阶
        var readyGates = uncapped.filter(function (sid) {
          return LS.State.isAtBreakGate(actor, sid) && (!actor.breakCd || (actor.breakCd[sid] || 0) <= curTickM);
        });
        if (actor.isPlayer && readyGates.length > 0 && (actor.stamina || 0) >= 16) {
          var pickGate = (focusId && readyGates.indexOf(focusId) !== -1)
            ? focusId
            : (readyGates.indexOf(spec.main) !== -1 ? spec.main : readyGates[0]);
          if (focusId === pickGate || Math.random() < 0.58) {
            LS.State.trySkillBreakthrough(actor, pickGate, "seclusion", { silentFail: false });
            return;
          }
        }

        var totalApt = LS.State.getTotalAptitude(actor, trainId);
        var intVal = (actor.attrs && actor.attrs.int) || 35;
        var bonVal = (actor.attrs && actor.attrs.bon) || 35;
        var capNow = LS.State.getEffectiveSkillCap(actor, trainId);
        var wasAtGate = LS.State.isAtBreakGate(actor, trainId);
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
        var chkMult = chk.ok ? (chk.crit ? 1.28 : 1.0) : 0.72;
        var waveMult = 0.88 + Math.random() * 0.24;
        var epiphanyHit = (intVal >= 70 && Math.random() < 0.04 * mult);
        if (epiphanyHit) waveMult *= 1.55;

        var totalRawExp = LS.State.calcMultipliedSkillExp(actor, trainId, 15, {
          focusMult: staffTrainMult,
          stateMult: chkMult * hMult * lodBonus * waveMult,
          stepMult: mult
        });
        actor.stamina = Math.max(0, actor.stamina - 12);
        var expRes = LS.State.gainSkillExp(actor, trainId, totalRawExp);

        // 后台 NPC 4日步长守恒：演武入槽后若有就绪的破阶关口，顺带执行一次闭关冲阶检定
        if (!actor.isPlayer) {
          for (var gi = 0; gi < watchSkills.length; gi++) {
            var gSid = watchSkills[gi];
            if (LS.State.isAtBreakGate(actor, gSid) && (!actor.breakCd || (actor.breakCd[gSid] || 0) <= curTickM)) {
              LS.State.trySkillBreakthrough(actor, gSid, "seclusion", { silentFail: true });
              break;
            }
          }
          return;
        }

        var skObj = actor.skills[trainId];
        var skName = LS.Data.getSkillName(trainId);
        var tierStr = LS.State.getSkillTierLabel(trainId, skObj.lv);
        var reqNext = LS.State.getSkillExpReq(skObj.lv);
        var curExp = (actor.skillExp && actor.skillExp[trainId]) || 0;
        var halfTag = staffTrainMult < 1 ? "【半日当值·半日演武】" : "";

        if (expRes.atGate && !wasAtGate) {
          LS.State.addLog(
            "important",
            style + halfTag + "【触及破阶玄关】你的「" + skName + "」已修至 " + skObj.lv + " 级满经验（【" + tierStr +
            "】关口），需借强敌实战、名师指点或闭关冲阶方可迈入下一阶（继续演练可按 20% 转化为冲关成功率积淀）！",
            chk.tag
          );
        } else if (expRes.atGate) {
          var bInfo = LS.State.calcBreakthroughProb(actor, trainId, "seclusion");
          var boostPct = Math.round((bInfo.accumMult - 1) * 100);
          LS.State.addLog(
            "normal",
            style + halfTag + "你揣摩「" + skName + "」" + skObj.lv + " 级破阶关窍，溢出经验按 20% 化为破境积淀 +" +
            expRes.accumAdded + "（当前冲关加成 +" + boostPct + "% · 预估闭关破阶率 " + Math.max(1, Math.round(bInfo.prob * 100)) + "%）。",
            chk.tag
          );
        } else {
          LS.State.addLog(
            "martial",
            style + halfTag + (epiphanyHit ? "【灵光顿悟】" : "") +
            "你演练「" + skName + "」（" + tierStr + "），经验 +" + expRes.expAdded +
            (expRes.lvGained > 0
              ? ("，晋升至 " + skObj.lv + "/" + capNow + " 级！")
              : ("（" + skObj.lv + "/" + capNow + " 级 · 进度 " + curExp + "/" + reqNext + "）。")),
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
          LS.State.gainSkill(actor, "koucai", 0.45);
          if (chkS.ok) {
            var favGain = Math.max(5, 8 + Math.round(affAdd * 0.6));
            LS.State.adjustRel(partner, actor, { favor: favGain }, null, { casual: true, note: "茶肆纵论天下风闻" });
            LS.State.adjustRel(actor, partner, { favor: Math.max(4, favGain - 2) }, null, { casual: true, note: "茶肆纵论天下风闻" });
            if (actor.isPlayer) {
              LS.State.addLog("social", style + "你与【" + partner.name + "】（" + partner.stance + "·" + partner.rank + "）茶肆纵论天下，相谈甚欢（好感提升）。", chkS.tag);
            }
          } else {
            if (actor.isPlayer) {
              LS.State.addLog("social", style + "你上前与【" + partner.name + "】攀谈，奈何话不投机，对方冷淡拱手别过。", chkS.tag);
            }
          }
        } else {
          var nearHubS = this.findNearestSafeMarketHub ? this.findNearestSafeMarketHub(actor) : LS.World.findNearestMarket(actor.x, actor.y);
          if (nearHubS && (nearHubS.x !== actor.x || nearHubS.y !== actor.y)) {
            LS.World.moveToward(actor, nearHubS.x, nearHubS.y, 0);
          } else {
            var dx = actor.x > 0 ? -1 : (actor.x < 0 ? 1 : LS.State.pick([-1, 1]));
            var dy = actor.y > 0 ? -1 : (actor.y < 0 ? 1 : 0);
            LS.World.moveActor(actor, dx, dy, actor.z !== 0 ? -actor.z : 0, false);
          }
        }
        return;
      }

      if (intent === "power") {
        if (!actor.factionId) {
          var indepRole = !actor.isPlayer && (!!actor.outsideSect || actor.roleTag === "坐堂名医" || actor.roleTag === "铸兵名匠" || actor.roleTag === "隐世术士");
          if (indepRole && Math.random() < 0.94) {
            actor.intent = actor.outsideSect ? "wander" : "wealth";
            return;
          }
          var seniorShopRole = !actor.isPlayer && ((Array.isArray(actor.estates) && actor.estates.length > 0) || actor.jobRoleType === "manager");
          var formalShopRole = !actor.isPlayer && !!actor.jobSlotId && (actor.jobRoleType === "accountant" || actor.jobRoleType === "staff");
          if ((seniorShopRole && Math.random() < 0.90) || (formalShopRole && Math.random() < 0.72)) {
            actor.intent = Math.random() < 0.65 ? "wealth" : "martial";
            return;
          }
          var canJoinFac = function (f) {
            if (!f) return false;
            if (f.maleOnly && actor.gender === "女") return false;
            if (Array.isArray(actor.expelledFactions) && actor.expelledFactions.indexOf(f.id) !== -1) return false;
            if (f.righteous || f.line === "court") {
              if (Array.isArray(actor.tattoos) && actor.tattoos.indexOf("黥面罪徒") !== -1) return false;
              if ((actor.bounty || 0) >= 3 || (actor.infamy || 0) >= 45) return false;
            }
            if (LS.World.checkFactionSkillThreshold && !LS.World.checkFactionSkillThreshold(actor, f)) return false;
            if (LS.World.getRankSlotInfo) {
              var sl0 = LS.World.getRankSlotInfo(f, 0);
              if (sl0.holders.length >= sl0.cap) {
                var minP = 9999;
                sl0.holders.forEach(function (h) {
                  if (!h.isPlayer) minP = Math.min(minP, LS.Combat.calcPower(h));
                });
                if (LS.Combat.calcPower(actor) < Math.ceil(minP * 1.15)) return false;
              }
            }
            return true;
          };
          var hereFac = LS.World.getFactionAt(actor.x, actor.y, actor.z);
          if (hereFac && canJoinFac(hereFac)) {
            LS.World.joinFaction(actor, hereFac.id);
          } else if (h.explore >= 62 && LS.World.checkFoundingRequirements && LS.World.checkFoundingRequirements(actor, false).ok) {
            LS.World.foundOrClaimEmpire(actor, "", false);
          } else {
            var eligibleFacs = (LS.State.current.factions || []).filter(canJoinFac);
            if (eligibleFacs.length > 0) {
              var targetFac = LS.State.pick(eligibleFacs);
              LS.World.moveToward(actor, targetFac.x, targetFac.y, targetFac.z);
            } else if (!actor.isPlayer) {
              actor.intent = "martial";
            }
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
        if (mChk.ok) {
          var pCapNow = (LS.World && LS.World.calcFactionPowerCap) ? LS.World.calcFactionPowerCap(myFac) : 600;
          if (myFac.power < pCapNow && Math.random() < LS.State.clamp(1 - myFac.power / Math.max(1, pCapNow), 0.05, 1.0)) {
            myFac.power += 1;
          }
        }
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
          var facLead = LS.State.findActor(myFac.leaderId);
          if (facLead && facLead.alive) {
            var coupProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(actor) : { evilBias: 0.5, expBias: 0.5 };
            var myCoupPow = this.calcActorTeamPower ? this.calcActorTeamPower(actor) : LS.Combat.calcPower(actor);
            var leadCoupPow = Math.max(30, this.calcActorTeamPower ? this.calcActorTeamPower(facLead) : LS.Combat.calcPower(facLead));
            var winConfM = LS.State.clamp(Math.pow(myCoupPow / leadCoupPow, 4.5), 0.0003, 1.65);
            var relToLead = LS.State.getRel(actor, facLead.id, facLead.name);
            var leadFav = relToLead.favor || 0;
            var loyaltyM = leadFav >= 45 ? 0.16 : (leadFav >= 20 ? 0.45 : 1.0);
            if ((relToLead.hatred || 0) >= 50) loyaltyM = 1.35;
            var coupChance = LS.State.clamp(0.055 * coupProf.evilBias * coupProf.expBias * winConfM * loyaltyM, 0.00004, 0.18);
            if (Math.random() < coupChance) {
              LS.World.challengeFactionLeader(actor, myFac.id);
            }
          }
        }
        return;
      }

      if (!actor.isPlayer && actor.factionId) {
        var homeFac = LS.State.getFaction(actor.factionId);
        var homeHeat = (homeFac && LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(actor, homeFac.x, homeFac.y, homeFac.z) : 0;
        if (homeFac && homeHeat === 0 && (actor.x !== homeFac.x || actor.y !== homeFac.y || actor.z !== homeFac.z) && Math.random() < 0.42) {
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
      var activeSubTomb = (!actor.isPlayer && actor.z === -1 && LS.State.current && Array.isArray(LS.State.current.graves))
        ? LS.State.current.graves.some(function (g) {
            return !g.looted && g.x === actor.x && g.y === actor.y && g.z === -1 && (g.depth || 0) > 0;
          })
        : false;
      var zExploreProb = LS.State.clamp(0.10 * expProf.expBias * (actor.isPlayer ? 1.2 : 0.85), 0.02, 0.28);
      if (!activeSubTomb && Math.random() < zExploreProb) {
        var zRange = LS.World.getAllowedZRange(actor.x, actor.y);
        if (zRange.max > actor.z && Math.random() < 0.5) dz = 1;
        else if (zRange.min < actor.z) dz = -1;
      }
      if (dz === 0 && actor.z !== 0 && !activeSubTomb && !LS.World.canMoveHorizontalAtZ(actor.x, actor.y, actor.x, actor.y, actor.z)) {
        LS.World.moveActor(actor, 0, 0, actor.z > 0 ? -1 : 1, false);
        return;
      }
      if (activeSubTomb && (actor.stamina || 0) >= 22 && !this.hasCriticalWoundOrPoison(actor)) {
        return;
      }
      // 漫游选方向时避开尚在躲风声期内的 heatSpot 格子与身背海捕时的洛州地面关卡
      if (dz === 0) {
        var wanderSteps = [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
        var avoidLzW = (LS.World && LS.World.shouldAvoidLuozhouSurface) ? LS.World.shouldAvoidLuozhouSurface(actor) : false;
        var wPool = [];
        wanderSteps.forEach(function (st) {
          var nx = LS.State.clamp(actor.x + st[0], -6, 6);
          var ny = LS.State.clamp(actor.y + st[1], -6, 6);
          if (nx === actor.x && ny === actor.y) return;
          var hLv = (LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(actor, nx, ny, actor.z) : 0;
          var lzM = (nx === 0 && ny === 0 && actor.z === 0 && avoidLzW) ? 0.03 : 1.0;
          var w = (hLv >= 2 ? 0.05 : (hLv === 1 ? 0.20 : 1.0)) * lzM;
          wPool.push({ dx: st[0], dy: st[1], w: w });
        });
        if (wPool.length > 0 && this.weightedPick) {
          var wp = this.weightedPick(wPool);
          LS.World.moveActor(actor, wp.dx, wp.dy, 0, false);
          return;
        }
      }
      var rdx = dz === 0 ? LS.State.pick([-1, 0, 1]) : 0;
      var rdy = (dz === 0 && rdx === 0) ? LS.State.pick([-1, 1]) : (dz === 0 ? LS.State.pick([-1, 0, 1]) : 0);
      LS.World.moveActor(actor, rdx, rdy, dz, false);
    },

    // =========================================================================
    // 每日世界事件主入口（v2.1.3 前置重置瞬时状态标签，根治 51 名 NPC 跨日焊死旧当差标签）
    // =========================================================================
    clearTransientStatusTag: function (actor) {
      if (!actor) return;
      if (!actor.alive) {
        actor.activeOverrideTag = "";
        actor.seekingLivelihood = false;
        return;
      }
      if (!actor.prison && !actor.cangue && (actor.cangueDays || 0) <= 0) {
        actor.activeOverrideTag = "";
      }
      var curTick = LS.State.current ? (LS.State.current.tick || 0) : 0;
      if (actor.heatSpot && curTick > (actor.heatSpot.untilTick || 0)) {
        actor.heatSpot = null;
      }
      if (actor.schemingTargetId) {
        var scRef = LS.State.findActor(actor.schemingTargetId);
        if (curTick > (actor.schemingUntilTick || 0) || !scRef || !scRef.alive || scRef.prison) {
          actor.schemingTargetId = null;
          actor.schemingUntilTick = 0;
        }
      }
    },

    // v2.1.6 仇家寻仇与暗算铺垫前兆风声（全连续概率感知，同源 18 日冷却，零天眼硬开关）
    tryEmitPlayerOmenWarning: function (npc, player, mode) {
      var s = LS.State.current;
      if (!s || !npc || !player || !npc.alive || !player.alive || player.prison || npc.prison) return false;
      if (!player.omenCd || typeof player.omenCd !== "object") player.omenCd = {};
      var cdKey = mode + "_" + npc.id;
      if ((player.omenCd[cdKey] || 0) > s.tick) return false;

      var pt = LS.World.getTerrainAt(player.x, player.y, player.z);
      var inHub = !!(pt && pt.hasMarket && player.z === 0);
      var localFriends = 0;
      for (var i = 0; i < (s.npcs || []).length; i++) {
        var fn = s.npcs[i];
        if (!fn || !fn.alive || fn.prison || fn.x !== player.x || fn.y !== player.y) continue;
        var rl = player.relLedger && player.relLedger[fn.id];
        if (rl && ((rl.favor || 0) >= 22 || !!rl.title)) localFriends++;
      }
      var wil = (player.attrs && player.attrs.wil) || 40;
      var koucai = (player.skills && player.skills.koucai) ? player.skills.koucai.lv : 0;
      var prob = LS.State.clamp(0.12 + wil * 0.0035 + koucai * 0.0025 + (inHub ? 0.20 : 0) + Math.min(0.18, localFriends * 0.045), 0.06, 0.78);
      if (Math.random() >= prob) return false;

      player.omenCd[cdKey] = s.tick + 18;
      var nearMkt = LS.World.findNearestMarket(npc.x, npc.y);
      var nearName = (LS.Data.LANDMARKS && LS.Data.LANDMARKS[nearMkt.x + "," + nearMkt.y])
        ? LS.Data.LANDMARKS[nearMkt.x + "," + nearMkt.y].name
        : "荒驿";
      var warnMsg = mode === "scheme"
        ? ("【风雨欲来】茶肆熟识酒保低声示警：近日曾与你周旋的【" + npc.name + "】暗中打探奇毒与僻巷退路，恐对你心怀阴谋算计！")
        : ("【风雨欲来】江湖眼线暗中传话：仇家【" + npc.name + "】（" + npc.rank + "）近日现身" + nearName + "一带打听你的落脚处，似欲提刃寻仇！");
      player._activeOmen = {
        tick: s.tick,
        untilTick: s.tick + 12,
        npcId: npc.id,
        npcName: npc.name,
        mode: mode,
        text: warnMsg
      };
      LS.State.addLog("social", warnMsg);
      return true;
    },

    tryEmitKinDistressLetter: function (npc, player) {
      var s = LS.State.current;
      if (!s || !npc || !player || !npc.alive || !player.alive || npc.prison || player.prison) return false;
      if (npc.partyLeaderId === player.id || player.partyLeaderId === npc.id) return false;
      if (LS.State.totalWounds(npc).sum < 78 || LS.State.getTotalWen(npc) >= 550) return false;
      var rP = player.relLedger && player.relLedger[npc.id];
      var rN = npc.relLedger && npc.relLedger[player.id];
      var isClose = /义亲|结义|伴侣|师徒|亲子|义子|义父|生父|生母/.test(((rP && rP.title) || "") + "|" + ((rN && rN.title) || "")) ||
        ((rP && (rP.favor || 0) >= 58) && (!rN || (rN.hatred || 0) < 20));
      if (!isClose) return false;
      if (!player.omenCd || typeof player.omenCd !== "object") player.omenCd = {};
      var dKey = "kin_hurt_" + npc.id;
      if ((player.omenCd[dKey] || 0) > s.tick) return false;
      if ((s.urgentBox || []).some(function (u) { return u.type === "kin_injured" && u.npcId === npc.id; })) return false;

      player.omenCd[dKey] = s.tick + 45;
      LS.State.recordIntelLoc(player, npc, "重伤飞鸽求援");
      var relTitle = (rP && rP.title) || (rN && rN.title) || "莫逆挚友";
      this.pushUrgent({
        type: "kin_injured",
        npcId: npc.id,
        title: "【故交急信】" + relTitle + "【" + npc.name + "】重伤困顿飞鸽求援！",
        desc: "【" + npc.name + "】在 (" + npc.x + "," + npc.y + "," + npc.z + ") · " + LS.World.getZoneTitle(npc.x, npc.y, npc.z) + " 身负重创且囊空如洗无力延医，飞鸽托信望你施援。",
        options: ["加急汇寄药资（或动身赶赴接应）", "修书宽慰，暂不远赴"]
      });
      return true;
    },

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
      if (!p.alive) return;

      LS.Combat.tickDailyPhysiology(p);
      if (!p.alive) return;
      this.clearTransientStatusTag(p);
      this.refreshResultTraits(p);

      var tileBuckets = Object.create(null);
      var addBucketActor = function (ac) {
        if (!ac || !ac.alive || ac.prison) return;
        var bk = ac.x + "," + ac.y + "," + (ac.z || 0);
        var arrB = tileBuckets[bk];
        if (!arrB) {
          tileBuckets[bk] = [ac];
        } else if (arrB.indexOf(ac) === -1) {
          arrB.push(ac);
        }
      };
      for (var bi0 = 0; bi0 < s.npcs.length; bi0++) {
        addBucketActor(s.npcs[bi0]);
      }

      var pKey0 = p.x + "," + p.y + "," + (p.z || 0);
      var pBucket0 = tileBuckets[pKey0];
      var hereNpcs = [];
      if (pBucket0) {
        for (var pbi = 0; pbi < pBucket0.length; pbi++) {
          var candP = pBucket0[pbi];
          if (candP.alive && !candP.prison && candP.x === p.x && candP.y === p.y && candP.z === p.z) {
            hereNpcs.push(candP);
          }
        }
      }

      var pPassive = (LS.Industry && LS.Industry.getExpectedDailyPassiveWen) ? LS.Industry.getExpectedDailyPassiveWen(p) : 0;
      var playerInSurvivalEmergency =
        !!p.prison || !!p.cangue || (p.cangueDays || 0) > 0 ||
        this.hasCriticalWoundOrPoison(p) ||
        p.seekingLivelihood ||
        (!this.isAtFundedSectHQ(p) && ((p.starveDays || 0) >= 1 || (LS.State.getTotalWen(p) + pPassive) < LS.World.calcLodgingCost("inn", p.x, p.y, true)));

      var triggered = false;
      if (!skipPlayerIntent && p.alive && LS.Schedule && LS.Schedule.runPlayerScheduledDay) {
        LS.Schedule.runPlayerScheduledDay(p, hereNpcs);
      } else {
        if (!skipPlayerIntent && p.alive && !playerInSurvivalEmergency) {
          triggered = this.runInternalTrigger(p, hereNpcs);
          if (!triggered && p.alive) {
            var sRoll = Math.random();
            if (p.intent === "social") {
              if (sRoll < 0.30) triggered = this.runSocialTrigger(p, hereNpcs, false);
            } else if (sRoll < 0.095) {
              triggered = this.runSocialTrigger(p, hereNpcs, false);
            } else if (sRoll < 0.22) {
              triggered = this.runSocialTrigger(p, hereNpcs, true);
            }
          }
          if (!triggered && p.alive && !p.prison) triggered = this.runEnvironmentTrigger(p);
        }
        if (!skipPlayerIntent && p.alive && !triggered) {
          this.runIntentBrain(p, hereNpcs);
        }
      }
      if (p.alive) {
        this.refreshResultTraits(p);
        addBucketActor(p);
        if (p.partyMembers && p.partyMembers.length) {
          for (var pmi = 0; pmi < p.partyMembers.length; pmi++) {
            addBucketActor(LS.State.findActor(p.partyMembers[pmi]));
          }
        }
      }

      for (var i = 0; i < s.npcs.length; i++) {
        var npc = s.npcs[i];
        if (!npc.alive) continue;
        LS.Combat.tickDailyPhysiology(npc);
        if (!npc.alive) continue;

        if ((i + s.tick) % 4 === 0) {
          // v2.1.3 在进入社交/环境触发器之前先行清空上一轮遗留的瞬时当差/调养标签
          this.clearTransientStatusTag(npc);
          if (p.alive && !p.prison) {
            if (npc.schemingTargetId === p.id && (npc.schemingUntilTick || 0) >= s.tick) {
              this.tryEmitPlayerOmenWarning(npc, p, "scheme");
            } else {
              var nRelP = npc.relLedger && npc.relLedger[p.id];
              var hasHeavyMalice = nRelP && ((nRelP.hatred || 0) >= 44 || (nRelP.covet || 0) >= 46 || (nRelP.leverage || 0) >= 35);
              if (hasHeavyMalice && Math.abs(npc.x - p.x) + Math.abs(npc.y - p.y) <= 2) {
                this.tryEmitPlayerOmenWarning(npc, p, (nRelP.hatred || 0) >= 44 ? "hunt" : "scheme");
              }
            }
            this.tryEmitKinDistressLetter(npc, p);
          }
          if (npc.seekingLivelihood && (npc.starveDays || 0) === 0 &&
              LS.State.getTotalWen(npc) >= LS.World.getSurvivalExitWen(npc.x, npc.y, npc)) {
            npc.seekingLivelihood = false;
          }
          this.refreshResultTraits(npc);
          this.updateNpcDynamicIntent(npc);
          var prevNX = npc.x, prevNY = npc.y, prevNZ = npc.z;
          var bArr = tileBuckets[prevNX + "," + prevNY + "," + (prevNZ || 0)];
          var peers = [];
          if (bArr) {
            for (var kbi = 0; kbi < bArr.length; kbi++) {
              var o = bArr[kbi];
              if (o !== npc && o.alive && !o.prison && o.x === prevNX && o.y === prevNY && o.z === prevNZ) {
                peers.push(o);
              }
            }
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
          if (npc.alive && !npc.prison && (npc.x !== prevNX || npc.y !== prevNY || npc.z !== prevNZ)) {
            addBucketActor(npc);
            if (npc.partyMembers && npc.partyMembers.length) {
              for (var nmi = 0; nmi < npc.partyMembers.length; nmi++) {
                addBucketActor(LS.State.findActor(npc.partyMembers[nmi]));
              }
            }
          }
        }
      }
    }
  });
})(window.LS = window.LS || {});
