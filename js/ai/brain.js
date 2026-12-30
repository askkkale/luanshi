(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};

  LS.extend(LS.Events, {
    // NPC动态志向流转（全因素大五五维联动抽签 + 专职/外派身份保护 + 挂职坐班权重）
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
        var npcTotalW = LS.State.getTotalWen(npc);
        var isPoor = npcTotalW < 1200;
        var isAffluentWarrior = !isCraft && ((Array.isArray(npc.estates) && npc.estates.length > 0) || npcTotalW >= 25000);
        var hasIndepIdentity = !npc.factionId && (!!npc.outsideSect || npc.roleTag === "坐堂名医" || npc.roleTag === "铸兵名匠" || npc.roleTag === "隐世术士");
        var isShopSenior = !npc.factionId && ((Array.isArray(npc.estates) && npc.estates.length > 0) || npc.jobRoleType === "manager");
        var isShopFormal = !npc.factionId && !!npc.jobSlotId && (npc.jobRoleType === "accountant" || npc.jobRoleType === "staff" || npc.jobRoleType === "guard");
        var powerJoinDamp = hasIndepIdentity
          ? (isPoor ? 0.12 : 0.025)
          : (isShopSenior ? (isPoor ? 0.18 : 0.04) : (isShopFormal ? (isPoor ? 0.42 : 0.15) : 1.0));
        var staffWanderDamp = npc.jobSlotId ? ((npc.jobRoleType === "manager" || npc.jobRoleType === "accountant") ? 0.08 : 0.20) : 1.0;

        var pool = [
          { id: "martial", w: 22 * prof.orderBias * (0.75 + 0.30 * prof.loneBias) * (pwr < 75 ? 1.45 : (isAffluentWarrior ? 1.35 : 0.88)) * (npc.factionId ? 1.2 : 1.0) * inertiaM("martial") },
          { id: "wealth",  w: 18 * prof.greedBias * (0.75 + 0.30 * prof.calmBias) * (isCraft ? 1.85 : 1.0) * (isPoor ? 1.65 : (isAffluentWarrior ? 0.45 : 0.85)) * inertiaM("wealth") },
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

    needsPoisonRecovery: function (actor) {
      if (!actor || !actor.poisons) return false;
      return (actor.poisons.stagnant || 0) >= 15 || (actor.poisons.erode || 0) >= 6 || LS.State.totalPoisons(actor) >= 25;
    },

    hasCriticalWoundOrPoison: function (actor) {
      var w = actor.wounds;
      if (w.head.ext >= 65 || w.head.int >= 65 || w.torso.ext >= 65 || w.torso.int >= 65) return true;
      for (var i = 0; i < LS.Data.POISONS.length; i++) {
        if ((actor.poisons[LS.Data.POISONS[i].id] || 0) >= 40) return true;
      }
      return false;
    },

    // v2.1.3 全图通用局部「躲风声」撤离本能（覆盖 heatSpot 败露热度与洛州通缉犯避祸，玩家挂机与 NPC 同权）
    tryEvadeLocalHeat: function (actor) {
      if (!actor || !actor.alive || actor.prison || actor.cangue || (actor.cangueDays || 0) > 0 || actor.partyLeaderId) return false;
      if (actor.isPlayer && actor.autoDest) return false;
      if ((actor.stamina || 0) < 12) return false;

      var x = actor.x, y = actor.y, z = actor.z;
      var heatLv = (LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(actor, x, y, z) : 0;
      var wantedInLuozhou = ((actor.bounty || 0) >= 3 && actor.factionId !== "gov_luozhou" && x === 0 && y === 0 && z === 0);
      if (heatLv <= 0 && !wantedInLuozhou) return false;
      // 已断粮 >= 2 日且非身处洛州地面衙门口时，优先果腹谋生再谈异地避风头
      if ((actor.starveDays || 0) >= 2 && !wantedInLuozhou) return false;

      var effLv = Math.max(heatLv, wantedInLuozhou ? 2 : 1);
      var threatPow = 65;
      if (x === 0 && y === 0 && z === 0) {
        var govF = LS.State.getFaction("gov_luozhou");
        threatPow = govF ? Math.max(85, Math.round(govF.power * 0.45)) : 115;
      } else {
        var hereFac = LS.World.getFactionAt(x, y, z);
        if (hereFac) {
          threatPow = Math.max(80, Math.round(hereFac.power * 0.42));
        } else if (z === 0 && LS.Industry && LS.Industry.getActiveShopDefendersAt) {
          var defs = LS.Industry.getActiveShopDefendersAt(x, y, 0);
          if (defs.length > 0) {
            var maxDef = 60;
            defs.forEach(function (d) {
              var dp = LS.Combat.calcPower(d);
              if (dp > maxDef) maxDef = dp;
            });
            threatPow = maxDef;
          }
        }
      }

      var myPow = LS.Combat.calcPower(actor);
      if (myPow >= threatPow * (effLv >= 2 ? 1.25 : 1.10)) return false;

      var prof = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : { sensBias: 1, calmBias: 1, chaosBias: 1 };
      var cautionM = 0.72 + 0.25 * (prof.sensBias || 1) + 0.18 * (prof.calmBias || 1);
      var evadeProb = LS.State.clamp((0.46 + 0.20 * effLv) * cautionM, 0.25, 0.92);
      if (Math.random() >= evadeProb) return false;

      // 在洛州孤城地面：可潜入 (0,0,-1) 暗渠鬼市，若下潜受阻则立即改走四门出城，绝不原地坐毙
      if (x === 0 && y === 0 && z === 0) {
        if (Math.random() < 0.52) {
          var darkNd = LS.World.getSparseNode(0, 0, -1, true);
          darkNd.unlockedZ = true;
          if (LS.World.moveActor(actor, 0, 0, -1, false)) {
            if (actor.isPlayer) {
              LS.State.addLog("normal", "【暂避风声】洛州街面风声紧迫，你悄然掀开暗巷石板潜入 (0,0,-1) 城底暗渠避祸。");
            }
            return true;
          }
        }
        var gateDir = LS.State.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
        if (actor.isPlayer) {
          LS.State.addLog("normal", "【暂避风声】洛州城内捕快四出盘查，你压低斗笠混出城门赶赴城郊暂避锋芒。");
        }
        return LS.World.moveActor(actor, gateDir[0], gateDir[1], 0, false);
      }

      // 在 (0,0,-1) 洛州暗渠且身背官府海捕或地面有风声：严禁往上爬回 (0,0,0) 州衙口，一律顺排污暗河直潜城郊！
      if (x === 0 && y === 0 && z === -1 &&
          ((actor.bounty || 0) >= 3 || (LS.World.getHeatLevelAt && LS.World.getHeatLevelAt(actor, 0, 0, 0) > 0))) {
        return LS.World.escapeCanalToOutskirts(actor, 0, 0, false);
      }

      if (z !== 0) {
        if (actor.isPlayer) {
          LS.State.addLog("normal", "【暂避风声】此处耳目惊动不宜久留，你先行撤返地表转移落脚处。");
        }
        return LS.World.moveActor(actor, 0, 0, z > 0 ? -1 : 1, false);
      }

      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(function (d) {
        var nx = LS.State.clamp(x + d[0], -6, 6);
        var ny = LS.State.clamp(y + d[1], -6, 6);
        return (nx !== x || ny !== y);
      });
      if (!dirs.length) return false;
      var avoidLz = (LS.World && LS.World.shouldAvoidLuozhouSurface) ? LS.World.shouldAvoidLuozhouSurface(actor) : ((actor.bounty || 0) >= 3 && actor.factionId !== "gov_luozhou");
      var dirPool = dirs.map(function (d) {
        var nx = LS.State.clamp(x + d[0], -6, 6);
        var ny = LS.State.clamp(y + d[1], -6, 6);
        var nh = (LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(actor, nx, ny, 0) : 0;
        var lzMult = (nx === 0 && ny === 0 && avoidLz) ? 0.03 : 1.0;
        var hMult = nh >= 2 ? 0.12 : (nh === 1 ? 0.35 : 1.0);
        return { d: d, w: lzMult * hMult };
      });
      var pickedEv = this.weightedPick ? this.weightedPick(dirPool) : dirPool[0];
      var pickDir = pickedEv ? pickedEv.d : LS.State.pick(dirs);
      if (actor.isPlayer) {
        LS.State.addLog("normal", "【暂避风声】本地风声正紧，你压低斗笠悄然离开此地暂避锋芒。");
      }
      return LS.World.moveActor(actor, pickDir[0], pickDir[1], 0, false);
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
      if (t.hasMarket && actor.z <= 0 && totalMoney < 1500) {
        if (!actor.isPlayer && Array.isArray(actor.estates) && actor.estates.length > 0 && LS.Industry && LS.Industry.tryNpcDistressSellDeed) {
          LS.Industry.tryNpcDistressSellDeed(actor, 2400, "重伤奇毒危及性命变卖恒产延医");
          totalMoney = LS.State.getTotalWen(actor);
        } else if (actor.isPlayer && (wTotals.sum >= 85 || pTotals >= 58 || actor.wounds.head.int >= 52 || actor.wounds.torso.int >= 52) &&
                   LS.Inventory && LS.Inventory.tryDesperateUnlockLiquidation) {
          LS.Inventory.tryDesperateUnlockLiquidation(actor, 1500, "重创奇毒垂死筹钱延医", 2.25);
          totalMoney = LS.State.getTotalWen(actor);
        }
      }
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
        var hasShelter = (t.hasMarket || t.hasPostStation) && actor.z === 0;
        var oneCampMeal = LS.World.calcLodgingCost("camp", actor.x, actor.y, hasShelter);
        if ((actor.starveDays || 0) >= 3 || LS.State.getTotalWen(actor) < oneCampMeal) {
          return false;
        }
      }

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

      if (actor.isPlayer && actor.jobId && actor.jobId !== "auto") {
        if (actor.intent !== "wealth" && !actor.jobSlotId && !actor.factionId && LS.Industry && LS.Industry.tryAutoApplyLocalStaff) {
          if (LS.Industry.tryAutoApplyLocalStaff(actor)) return;
        }
        if (t.hasMarket || t.id === "water") {
          this.runWealthWork(actor, hereNpcs, prefix, false, mult);
          return;
        }
      }

      var sProf = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : {
        goodBias: 1, evilBias: 0.6, orderBias: 1, chaosBias: 0.8, socBias: 1, loneBias: 1, expBias: 1, emoMult: 1
      };
      var myFacS = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
      var sectResist = (myFacS && (myFacS.righteous || myFacS.line === "court")) ? 0.14 : 1.0;
      var heatHere = (LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(actor, actor.x, actor.y, actor.z) : 0;
      var heatDamp = heatHere >= 2 ? 0.15 : (heatHere === 1 ? 0.35 : 1.0);
      var adultTargets = (hereNpcs || []).filter(function (o) {
        if (!o || !o.alive || LS.State.isChild(o) || o.prison || o.partyLeaderId === actor.id || actor.partyLeaderId === o.id) return false;
        if (actor.factionId && o.factionId === actor.factionId) return false;
        var r = actor.relLedger && actor.relLedger[o.id];
        if (r && /伴侣|义亲|师徒|亲子|义子|义父|生父|生母/.test(r.title || "") && (r.hatred || 0) < 40) return false;
        return LS.State.getWen(o) >= 180;
      });

      var stDaysSurv = actor.starveDays || 0;
      var survEvil = stDaysSurv >= 2 ? sProf.evilBias : (sProf.viciousBias !== undefined ? sProf.viciousBias : sProf.evilBias);
      var survLaw = stDaysSurv >= 2 ? sProf.chaosBias : (sProf.lawBreakBias !== undefined ? sProf.lawBreakBias : sProf.chaosBias);

      if (inMarket) {
        var ndSec = LS.World.getSparseNode(actor.x, actor.y, 0, false);
        var localSec = (ndSec && ndSec.security !== undefined) ? ndSec.security : 75;
        var secDamp = Math.max(0.16, 1 - localSec / 125);
        var localCampWen = LS.World.calcLodgingCost("camp", actor.x, actor.y, true);
        var starvePush = stDaysSurv === 0 ? 0.22 : (0.60 + Math.min(2.6, stDaysSurv * 0.55));
        var wantedB = actor.bounty || 0;
        var zAllow = LS.World.getAllowedZRange(actor.x, actor.y);
        var bestCraft = Math.max(
          actor.skills.yishu.lv || 0,
          actor.skills.duanzao.lv || 0,
          actor.skills.zaxue.lv || 0,
          (actor.skills.nongshi && actor.skills.nongshi.lv) || 0,
          (actor.skills.paochu && actor.skills.paochu.lv) || 0,
          (actor.skills.suanchou && actor.skills.suanchou.lv) || 0,
          (actor.skills.jianshang && actor.skills.jianshang.lv) || 0,
          actor.skills.yingzao.lv || 0,
          actor.skills.qiaogong.lv || 0
        );

        var survPool = [];
        var estLaborNet = Math.max(2, 29 + bestCraft * 0.45 - localCampWen);
        var laborMarginM = LS.State.clamp(estLaborNet / 14, 0.36, 1.35);
        if (!actor.jobSlotId && !actor.factionId && LS.Industry && LS.Industry.getIndustriesAt) {
          var canStaff = LS.Industry.getIndustriesAt(actor.x, actor.y).some(function (ind) {
            return LS.Industry.hasVacantEligiblePost
              ? LS.Industry.hasVacantEligiblePost(actor, ind)
              : (LS.Industry.checkStaffEligibility(actor, ind).ok ||
                 (LS.Industry.checkApprenticeEligibility && LS.Industry.checkApprenticeEligibility(actor, ind).ok));
          });
          if (canStaff) {
            var staffGrainBoost = localCampWen >= 24 ? 1.55 : 1.15;
            survPool.push({ act: "apply_staff", w: 32 * sProf.orderBias * (0.65 + 0.45 * sProf.goodBias) * staffGrainBoost });
          }
        }
        if (wantedB < 35) {
          survPool.push({
            act: "legal_work",
            w: 24 * sProf.orderBias * (0.65 + 0.45 * sProf.goodBias) * (1 + bestCraft / 60) * laborMarginM * (wantedB >= 3 ? 0.45 : 1.0)
          });
        }
        if (actor.stamina >= 14) {
          var huntDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(function (d) {
            var wx = LS.State.clamp(actor.x + d[0], -6, 6);
            var wy = LS.State.clamp(actor.y + d[1], -6, 6);
            return (wx !== actor.x || wy !== actor.y) && !LS.World.getTerrainAt(wx, wy, 0).hasMarket;
          });
          if (huntDirs.length > 0) {
            var grainPush = localCampWen >= 26 ? 2.35 : (localCampWen >= 21 ? 1.40 : 0.95);
            survPool.push({
              act: "go_hunt",
              dirs: huntDirs,
              w: 15 * sProf.expBias * (0.65 + 0.45 * (sProf.loneBias || 1)) * (1 + (actor.skills.cailie.lv || 0) / 36) * grainPush * ((wantedB >= 8 || heatHere > 0) ? 2.2 : 1.0)
            });
          }
        }
        if (zAllow.min <= -1 && actor.stamina >= 15 && !dis) {
          var uwFitM = LS.State.clamp(Math.max((actor.skills.qiaogong.lv || 0) + (actor.attrs.agi || 30) * 0.45, LS.Combat.calcPower(actor) * 0.85) / 52, 0.18, 1.45);
          survPool.push({
            act: "go_underworld",
            w: 14 * sProf.chaosBias * sProf.evilBias * (0.6 + 0.5 * sProf.expBias) * uwFitM * ((wantedB >= 3 || heatHere > 0) ? 2.4 : 1.0)
          });
        }
        if (adultTargets.length > 0) {
          var stealSkillM = 0.65 + Math.min(1.2, ((actor.skills.qinggong.lv || 0) + (actor.skills.zaxue.lv || 0)) / 90);
          survPool.push({
            act: "crime",
            w: 10 * survEvil * survLaw * sProf.emoMult * starvePush * secDamp * sectResist * stealSkillM * heatDamp
          });
        }
        if (LS.Events.Auction && LS.Events.Auction.findConsignableManual && actor.stamina >= 15 && LS.State.getTotalWen(actor) >= 150) {
          var cmMarket = LS.Events.Auction.findConsignableManual(actor, false);
          if (cmMarket) {
            var isExSectBook = !!(cmMarket.factionId && LS.State.getFaction(cmMarket.factionId) && cmMarket.grade <= 5);
            survPool.push({
              act: "consign_manual",
              manualId: cmMarket.id,
              w: 9.5 * sProf.chaosBias * sProf.greedBias * (0.45 + 0.35 * starvePush) * (isExSectBook ? survLaw : 0.90)
            });
          }
        }

        var sPick = (this.weightedPick && survPool.length) ? this.weightedPick(survPool) : { act: "legal_work" };
        if (sPick && sPick.act === "apply_staff" && LS.Industry.tryAutoApplyLocalStaff(actor)) {
          return;
        }
        if (sPick && sPick.act === "consign_manual" && sPick.manualId &&
            LS.Events.Auction.consignManual(actor, sPick.manualId, { allowQueueIfClosed: true, forceDark: false })) {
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

      if ((t.hasMarket && actor.z < 0) || t.id === "water") {
        if (actor.x === 0 && actor.y === 0 && actor.z === -1 && (actor.starveDays || 0) >= 2 &&
            ((actor.skills.qiaogong.lv || 0) < 16 && LS.Combat.calcPower(actor) < 56 || heatHere > 0) &&
            (actor.stamina || 0) >= 10 && LS.World.escapeCanalToOutskirts) {
          LS.World.escapeCanalToOutskirts(actor, 0, 0, false);
          return;
        }
        if (actor.x === 0 && actor.y === 0 && actor.z === -1 && (stDaysSurv >= 1 || LS.State.getTotalWen(actor) < 380) &&
            actor.stamina >= 15 && LS.State.getTotalWen(actor) >= 150 &&
            LS.Events.Auction && LS.Events.Auction.findConsignableManual) {
          var cmDark = LS.Events.Auction.findConsignableManual(actor, true);
          if (cmDark) {
            var ownSectLeak = (actor.factionId && cmDark.factionId === actor.factionId && cmDark.grade <= 5);
            var darkBookP = LS.State.clamp(0.16 * sProf.chaosBias * sProf.greedBias * (ownSectLeak ? (survLaw * sectResist) : 0.95), 0.01, 0.55);
            if (Math.random() < darkBookP &&
                LS.Events.Auction.consignManual(actor, cmDark.id, { allowQueueIfClosed: true, forceDark: true })) {
              return;
            }
          }
        }
        if (adultTargets.length > 0) {
          var uwPush = stDaysSurv === 0 ? 0.38 : (0.75 + stDaysSurv * 0.35);
          var uwCrimeP = LS.State.clamp(0.08 * survEvil * survLaw * sectResist * heatDamp * uwPush, 0.004, 0.48);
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

      if (adultTargets.length > 0) {
        var wildStarvePush = stDaysSurv === 0 ? 0.34 : (0.65 + Math.min(2.4, stDaysSurv * 0.45));
        var wildCrimeProb = LS.State.clamp(0.09 * survEvil * survLaw * sectResist * heatDamp * wildStarvePush, 0.004, 0.52);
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

      var cargoNow = LS.State.getCargoUsed(actor);
      var cargoCap = LS.State.getCargoMax(actor);
      var readyToSell = cargoNow >= Math.min(3, cargoCap) || this.hasCriticalWoundOrPoison(actor);
      var movedStep = false;
      var nearMkt = null;
      if (readyToSell) {
        nearMkt = this.findNearestSafeMarketHub ? this.findNearestSafeMarketHub(actor) : LS.World.findNearestMarket(actor.x, actor.y);
        if (nearMkt && actor.stamina >= 16 && (nearMkt.x !== actor.x || nearMkt.y !== actor.y)) {
          movedStep = LS.World.moveToward(actor, nearMkt.x, nearMkt.y, 0);
        }
      }
      if (actor.isPlayer) {
        LS.State.addLog(
          "normal",
          prefix + "你在山野设套猎兽采药果腹（当日野味充饥，饥饿缓解）" + extraLootMsg +
          (movedStep ? ("，货担渐满遂向商埠 (" + nearMkt.x + "," + nearMkt.y + ") 返程准备变现。") : "。"),
          fChk.tag
        );
      }
    },

    // v2.1.3 挂机选主修同时纳入「已有造诣等级 × 0.65 + 本门看家武学 + 手持良兵神兵加权」
    pickSpecializedMartialPool: function (actor) {
      var wMeta = LS.Data.getWeaponMeta(actor.weaponId);
      var wBonus = Math.max(actor.weaponBonus || 0, wMeta ? (wMeta.power || 0) : 0);
      var fac = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
      var bestBookBonusBySk = {};
      var bestBookPotBySk = {};
      var bp = actor.bookProgress;
      if (bp) {
        var bKeys = Object.keys(bp);
        for (var bi = 0; bi < bKeys.length; bi++) {
          var bid = bKeys[bi];
          var m = LS.Data.getManualMeta(bid);
          if (!m) continue;
          var skId = m.skill;
          var rule = LS.Data.getGradeRule(m.grade);
          var pot = rule.bonuses[2];
          if (pot > (bestBookPotBySk[skId] || 0)) bestBookPotBySk[skId] = pot;
          var st = bp[bid];
          var pct = st ? (Math.round(LS.State.clamp((st.exp / rule.expCap) * 100, 0, 100) * 10) / 10) : 0;
          var unl = pct >= 100 ? rule.bonuses[2] : (pct >= 70 ? rule.bonuses[1] : (pct >= 30 ? rule.bonuses[0] : 0));
          if (unl > (bestBookBonusBySk[skId] || 0)) bestBookBonusBySk[skId] = unl;
        }
      }
      var D = LS.Data;
      var hasMatchFn = !!D.getWeaponSkillMatchRatio;
      var cList = D.COMBAT_SKILLS;
      var scored = new Array(cList.length);
      for (var i = 0; i < cList.length; i++) {
        var sid = cList[i];
        var skObj = actor.skills && actor.skills[sid];
        var apt = skObj ? ((skObj.apt || 20) + (bestBookBonusBySk[sid] || 0)) : 20;
        var curLv = (skObj && skObj.lv) || 0;
        var bookPot = bestBookPotBySk[sid] || 0;
        var sectAdd = (fac && Array.isArray(fac.coreSkills) && fac.coreSkills.indexOf(sid) !== -1) ? 14 : 0;
        var wMatch = hasMatchFn ? D.getWeaponSkillMatchRatio(wMeta, sid) : ((wMeta && wMeta.skill === sid) ? 1 : 0);
        var wAdd = (wMatch >= 0.99 && actor.weaponId !== "w_dagger") ? (8 + Math.round(wBonus * 0.65)) : 0;
        scored[i] = { id: sid, score: apt + curLv * 0.65 + bookPot * 0.60 + sectAdd + wAdd };
      }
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
        if (focusList.indexOf(m.skill) === -1) return false;
        if (actor.bookProgress && actor.bookProgress[m.id]) return false;
        if (actor.bookProgress) {
          var hasEqualOrBetter = Object.keys(actor.bookProgress).some(function (bid) {
            var em = LS.Data.getManualMeta(bid);
            return em && em.skill === m.skill && em.grade <= m.grade;
          });
          if (hasEqualOrBetter && m.grade >= 7) return false;
        }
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

    findNearestSafeMarketHub: function (actor) {
      var hubs = (LS.World && LS.World.getMarketHubCoords)
        ? LS.World.getMarketHubCoords()
        : [{ x: 0, y: 0 }, { x: 4, y: 3 }, { x: 3, y: -3 }, { x: -4, y: 4 }, { x: 2, y: 0 }];
      var best = null;
      var bestScore = 9999;
      var avoidLz = (LS.World && LS.World.shouldAvoidLuozhouSurface)
        ? LS.World.shouldAvoidLuozhouSurface(actor)
        : ((actor.bounty || 0) >= 3 && actor.factionId !== "gov_luozhou");
      for (var i = 0; i < hubs.length; i++) {
        var h = hubs[i];
        var dist = Math.abs(h.x - actor.x) + Math.abs(h.y - actor.y);
        var heat = (LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(actor, h.x, h.y, 0) : 0;
        var wantedTrap = (h.x === 0 && h.y === 0 && avoidLz);
        var score = dist + heat * 9 + (wantedTrap ? 24 : 0);
        if (score < bestScore) {
          bestScore = score;
          best = { x: h.x, y: h.y, dist: dist };
        }
      }
      return best || { x: 2, y: 0, dist: Math.abs(2 - actor.x) + Math.abs(0 - actor.y) };
    },

    // v2.1.3_4 非专职行商在商埠地面时自动变现闲置的山野自采货担（保留百炼深锻所需 1 担生铁），避免背着猎物白交商税或带入大牢
    tryLiquidateIdleCargo: function (actor) {
      if (!actor || !actor.alive || LS.State.isChild(actor)) return false;
      if (actor.isPlayer && actor.autoDest) return false;
      var isProtectedTrade = (actor.roleTag === "四方行商" || actor.jobId === "auto_merchant" || actor.jobId === "merchant_run");
      if (isProtectedTrade) return false;
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket || actor.z !== 0) return false;
      if (!actor.cargo || LS.State.getCargoUsed(actor) <= 0 || !this.Commerce) return false;

      var keepOneIron = (actor.weaponId !== "w_dagger" && (actor.weaponBonus || 0) >= 15 && (actor.weaponBonus || 0) < 24 &&
        !(actor.bag && (actor.bag.ore || 0) > 0));
      var soldAny = false;
      var self = this;
      Object.keys(actor.cargo).forEach(function (gid) {
        var entry = actor.cargo[gid];
        if (!entry || entry.qty <= 0) return;
        if (actor.isPlayer && LS.Inventory && LS.Inventory.isItemLocked(actor, "cargo:" + gid)) return;
        var isFreeForaged = (entry.avgCost || 0) === 0;
        var isStrandedNpcCargo = (!actor.isPlayer && actor.intent !== "wealth");
        if (!isFreeForaged && !isStrandedNpcCargo) return;
        var sellQty = entry.qty;
        if (gid === "g_iron" && keepOneIron) {
          sellQty = Math.max(0, entry.qty - 1);
        }
        if (sellQty > 0 && self.Commerce.sellGood(actor, gid, sellQty, !actor.isPlayer)) {
          soldAny = true;
        }
      });
      return soldAny;
    },

    // v2.1.3 两段式购置兵刃（900文先配对口九~八品入门粗器，宽裕后再换当地匠师解锁的七~六品良兵）
    tryWealthyUpgrade: function (actor) {
      if (!actor || !actor.alive || actor.isPlayer || LS.State.isChild(actor) || actor.seekingLivelihood) return;
      if (!actor.isPlayer && actor.x === 0 && actor.y === 0 && actor.z === -1) {
        var dkTotalW = LS.State.getTotalWen(actor);
        var dkProf = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : { evilBias: 0.5, chaosBias: 0.5, greedBias: 1, lawBreakBias: 0.5 };
        if ((!actor.bag || !actor.bag.venom) && dkTotalW >= 3600) {
          var buyVenomProb = LS.State.clamp(0.22 * dkProf.evilBias * dkProf.chaosBias, 0.005, 0.42);
          if (Math.random() < buyVenomProb && LS.State.payWen(actor, 2200, true)) {
            LS.State.addItem(actor, "venom", 1);
            var jqShop = LS.State.getFaction("sect_jieqing");
            if (jqShop) LS.State.addFactionWen(jqShop, 900);
            if (actor.weaponId && actor.weaponId !== "w_dagger" && !actor.weaponPoison && Math.random() < 0.35) {
              if (this.Economy && this.Economy.coatWeaponPoison) this.Economy.coatWeaponPoison(actor);
            }
            return;
          }
        }
        if (dkTotalW >= 150 && dkTotalW < 2800 && (actor.stamina || 0) >= 18 &&
            LS.Events.Auction && LS.Events.Auction.findConsignableManual) {
          var dkBook = LS.Events.Auction.findConsignableManual(actor, true);
          if (dkBook) {
            var dkOwnLeak = !!(actor.factionId && dkBook.factionId === actor.factionId && dkBook.grade <= 5);
            var dkFac = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
            var dkSectRes = (dkFac && (dkFac.righteous || dkFac.line === "court")) ? 0.12 : 0.45;
            var dkCopyP = LS.State.clamp(0.06 * dkProf.chaosBias * dkProf.greedBias * (dkOwnLeak ? ((dkProf.lawBreakBias || 0.5) * dkSectRes) : 0.85), 0.002, 0.16);
            if (Math.random() < dkCopyP &&
                LS.Events.Auction.consignManual(actor, dkBook.id, { allowQueueIfClosed: true, forceDark: true })) {
              return;
            }
          }
        }
      }
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket || actor.z !== 0) return;
      var totalW = LS.State.getTotalWen(actor);
      var isCaravan = (actor.roleTag === "四方行商" || actor.jobId === "auto_merchant");

      if (!actor.isPlayer && !isCaravan && totalW >= 150 && totalW < 2600 && (actor.stamina || 0) >= 18 &&
          LS.Events.Auction && LS.Events.Auction.findConsignableManual) {
        var mkBook = LS.Events.Auction.findConsignableManual(actor, false);
        if (mkBook) {
          var cProfM = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : { chaosBias: 0.8, greedBias: 1, lawBreakBias: 0.5 };
          var isExBook = !!(mkBook.factionId && LS.State.getFaction(mkBook.factionId) && mkBook.grade <= 5);
          var mkCopyP = LS.State.clamp(0.05 * cProfM.chaosBias * cProfM.greedBias * (isExBook ? (cProfM.lawBreakBias || 0.5) : 0.70), 0.002, 0.12);
          if (Math.random() < mkCopyP &&
              LS.Events.Auction.consignManual(actor, mkBook.id, { allowQueueIfClosed: true, forceDark: false })) {
            return;
          }
        }
      }

      if (isCaravan) {
        actor.lodging = "inn";
      } else if (totalW >= 25000 && actor.lodging !== "deluxe") {
        actor.lodging = "deluxe";
        if (actor.isPlayer) LS.State.addLog("normal", "【改善起居】囊中宽裕，你改住「客栈上房」以酒肉热汤调养精气。");
      } else if (totalW >= 3500 && actor.lodging === "camp") {
        actor.lodging = "inn";
      }

      if (!actor.isPlayer && !isCaravan && totalW >= 45000 && LS.Industry && LS.Industry.tryNpcBuyVacantDeed) {
        var uProf = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : { orderBias: 1, socBias: 1 };
        if (Math.random() < LS.State.clamp(0.18 * uProf.orderBias * (0.6 + 0.45 * uProf.socBias), 0.04, 0.36)) {
          if (LS.Industry.tryNpcBuyVacantDeed(actor)) return;
        }
      }

      if ((!actor.isPlayer || actor.intent !== "wealth" || actor.jobId === "auto") && !actor.factionId && !actor.jobSlotId &&
          !(actor.estates && actor.estates.length) && !isCaravan && totalW < 45000 && LS.Industry && LS.Industry.tryAutoApplyLocalStaff) {
        var sProfU = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : { orderBias: 1 };
        var formalOnlyU = totalW >= 6500;
        if (Math.random() < LS.State.clamp((formalOnlyU ? 0.34 : 0.28) * sProfU.orderBias, 0.08, 0.58)) {
          if (LS.Industry.tryAutoApplyLocalStaff(actor, { formalOnly: formalOnlyU })) return;
        }
      }

      var pool = this.pickSpecializedMartialPool(actor);
      var curWMeta = LS.Data.getWeaponMeta(actor.weaponId || "w_dagger");
      var hasMainMatchWeapon = !!(curWMeta && actor.weaponId !== "w_dagger" && LS.Data.getWeaponSkillMatchRatio(curWMeta, pool.main) >= 0.99);
      var smithCtx = (this.Economy && this.Economy.getLocalSmithContext) ? this.Economy.getLocalSmithContext(actor) : { shelfDuanzao: 25 };

      // 第一段：手里还没有对口兵器时，攒满 900 文即优先在铁匠铺配一把百文级九~八品对口入门兵刃（粗钢腰刀/白蜡棍/粗铁剑/护腕/短弓等；身家丰厚的行商亦配一把防身）
      var canBuyStarter = !hasMainMatchWeapon && ((!isCaravan && totalW >= 900) || (isCaravan && actor.weaponId === "w_dagger" && totalW >= 6500));
      if (canBuyStarter) {
        var starterCands = LS.Data.WEAPONS.filter(function (w) {
          if (w.smithySold === false || w.id === "w_dagger" || (w.reqDuanzao || 0) > smithCtx.shelfDuanzao) return false;
          if (LS.Data.getWeaponSkillMatchRatio(w, pool.main) < 0.99) return false;
          if (LS.State.isShaolinWeaponForbidden && LS.State.isShaolinWeaponForbidden(actor, w)) return false;
          return totalW >= w.price + 400;
        });
        if (starterCands.length > 0) {
          starterCands.sort(function (a, b) {
            return LS.State.calcWeaponFitScore(actor, b, b.power) - LS.State.calcWeaponFitScore(actor, a, a.power);
          });
          if (this.Economy.buyGear(actor, starterCands[0].id, false)) return;
        }
      }

      var mainLv = (actor.skills[pool.main] && actor.skills[pool.main].lv) || 0;
      var bestMainGrade = 10;
      Object.keys(actor.bookProgress || {}).forEach(function (bid) {
        var bm = LS.Data.getManualMeta(bid);
        if (bm && bm.skill === pool.main && bm.grade < bestMainGrade) bestMainGrade = bm.grade;
      });

      // 主修尚无对口秘籍的散人/挂机主角：可在坊市旧书摊购入九品筑基秘谱引路（已入无谱迷障时门槛放宽至 760文）
      var starterBookMinW = mainLv >= 22 ? 760 : 1150;
      if (bestMainGrade > 9 && totalW >= starterBookMinW && !isCaravan) {
        var basicBooks = LS.Data.MANUALS.filter(function (m) {
          return !m.factionId && m.grade === 9 && (m.skill === pool.main || m.skill === "neigong");
        });
        if (basicBooks.length > 0) {
          var mainBooks = basicBooks.filter(function (m) { return m.skill === pool.main; });
          var bPick = mainBooks.length > 0 ? LS.State.pick(mainBooks) : LS.State.pick(basicBooks);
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

      // 散人进阶求书：无门派散人（含挂机主角）主修过 28 级且攒够银两后，可在商埠书肆淘购 8~6 品对口流落秘谱（含军伍流落枪弩谱）破境
      if (!actor.factionId && !isCaravan && totalW >= 2400 && mainLv >= 28 && bestMainGrade >= 7) {
        var advBooks = LS.Data.MANUALS.filter(function (m) {
          if (m.evil || m.grade < 6 || m.grade >= bestMainGrade) return false;
          if (m.factionId === "sect_shaolin") return false;
          if (actor.bookProgress && actor.bookProgress[m.id]) return false;
          if (m.skill !== pool.main && m.skill !== "neigong" && m.skill !== "qinggong") return false;
          return totalW >= Math.round((m.price || 2400) * 1.55);
        });
        if (advBooks.length > 0) {
          advBooks.sort(function (a, b) {
            var ma = a.skill === pool.main ? 0 : 1;
            var mb = b.skill === pool.main ? 0 : 1;
            return ma !== mb ? (ma - mb) : (b.grade - a.grade);
          });
          var advPick = advBooks[0];
          var advCost = advPick.price || (LS.Data.getGradeRule(advPick.grade).price || 2400);
          if (LS.State.payWen(actor, advCost, true)) {
            var alr = LS.State.acquireManual(actor, advPick, { initPct: 0 });
            if (actor.isPlayer) {
              LS.State.addLog("important", "【书肆淘谱】你斥资 " + LS.State.fmtWen(advCost) + " 于商埠古书肆淘得" + LS.Data.getGradeRule(advPick.grade).name + "秘籍《" + alr.label + "》，武道前路豁然开阔！");
            }
            return;
          }
        }
      }

      // 第二段：已有入门家伙后，总资达 max(3200, 价×1.8) 再升阶七~六品制式良兵
      if (totalW >= 3200 && !isCaravan) {
        var curFit = LS.State.calcWeaponFitScore(actor, actor.weaponId || "w_dagger", actor.weaponBonus || 0);
        var betterW = LS.Data.WEAPONS.filter(function (w) {
          if (w.smithySold === false || (w.reqDuanzao || 0) > smithCtx.shelfDuanzao) return false;
          if (LS.State.isShaolinWeaponForbidden && LS.State.isShaolinWeaponForbidden(actor, w)) return false;
          var skMatch = (LS.Data.getWeaponSkillMatchRatio(w, pool.main) >= 0.99) ||
            (LS.Data.getWeaponSkillMatchRatio(w, pool.sub) >= 0.99 && actor.skills[pool.sub] && actor.skills[pool.sub].lv >= 25);
          if (!skMatch || totalW < Math.max(3200, Math.round(w.price * 1.8))) return false;
          return w.power > (actor.weaponBonus || 0) && LS.State.calcWeaponFitScore(actor, w, w.power) > curFit + 3;
        });
        if (betterW.length > 0) {
          betterW.sort(function (a, b) {
            return LS.State.calcWeaponFitScore(actor, b, b.power) - LS.State.calcWeaponFitScore(actor, a, a.power);
          });
          if (this.Economy.buyGear(actor, betterW[0].id, false)) return;
        }
      }

      // 高资产武人（含挂机主角）或携矿匠师在商埠时，小概率委托/亲手开炉淬炼随身良兵（严格遵从底胚胎骨上限）
      if (!isCaravan && actor.weaponId !== "w_dagger" && totalW >= 5200 && Math.random() < 0.22) {
        var curWB = actor.weaponBonus || 0;
        var wForgeCap = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(actor.weaponId, false) : 20;
        var canForgeMat = curWB < 15 || (curWB < 24 && ((actor.cargo && actor.cargo.g_iron && actor.cargo.g_iron.qty > 0) || (actor.bag && actor.bag.ore > 0))) || ((actor.bag && actor.bag.ore > 0));
        if (canForgeMat && curWB < wForgeCap) {
          var fMode = (actor.skills.duanzao && actor.skills.duanzao.lv >= 48) ? (smithCtx.ownBigFurnace ? "own" : "rent") : "master";
          if (this.Economy.forgeGear(actor, false, fMode)) return;
        }
      }

      if (totalW < 4200) return;

      var preferLight = (actor.factionId === "sect_shaolin" || actor.factionId === "sect_wudang" ||
        actor.factionId === "sect_baihua" || actor.factionId === "sect_jieqing" ||
        (actor.skills.qinggong && actor.skills.qinggong.lv >= 55));
      var maxPen = preferLight ? 3 : 8;
      var curArmorMeta = LS.Data.getArmorMeta(actor.armorId || "a_cloth");
      var curArmorScore = (actor.armorBonus || 0) - (curArmorMeta ? (curArmorMeta.agiPen || 0) * (preferLight ? 1.8 : 0.4) : 0);
      var betterA = LS.Data.ARMORS.filter(function (a) {
        if (a.smithySold === false || (a.reqDuanzao || 0) > smithCtx.shelfDuanzao) return false;
        if (a.agiPen > maxPen || totalW < a.price * 2.2) return false;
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
        this.Economy.buyItem(actor, "salve", !actor.isPlayer);
      } else if (LS.State.getLiteracyPct(actor) < 20 && (actor.bag.primer || 0) < 1 && totalW >= 1500) {
        this.Economy.buyItem(actor, "primer", !actor.isPlayer);
      }

      // v2.1.6 散人闲置玄铁变现 & 富裕武人购服医馆【培元固本汤 / 通玄破障散】消金池
      if (!actor.isPlayer && !isCaravan && this.Economy) {
        var myDlv = (actor.skills && actor.skills.duanzao) ? actor.skills.duanzao.lv : 0;
        if (actor.roleTag !== "铸兵名匠" && myDlv < 45 && actor.bag && (actor.bag.ore || 0) >= 1) {
          var myWM = LS.Data.getWeaponMeta(actor.weaponId || "w_dagger");
          var needSelfOre = (myWM && myWM.tier === 3 && (actor.weaponBonus || 0) < 36);
          if (!needSelfOre || actor.bag.ore >= 2) {
            this.Economy.sellItem(actor, "ore", true);
          }
        }
        if (this.Economy.buyClinicTonic) {
          var sUp = LS.State.current;
          var curT = sUp ? sUp.tick : 1;
          var hasGateNow = pool.all.some(function (sid) {
            return LS.State.isAtBreakGate(actor, sid) && (!actor.poxuanCd || (actor.poxuanCd[sid] || 0) <= curT);
          });
          if (hasGateNow && totalW >= 32000 && Math.random() < 0.45) {
            this.Economy.buyClinicTonic(actor, "poxuan", null, true);
          } else if (totalW >= 28000 && (actor.tonicUntilTick || 0) < curT && (actor.intent === "martial" || actor.factionId) && Math.random() < 0.38) {
            this.Economy.buyClinicTonic(actor, "peiyuan", null, true);
          }
        }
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
    }
  });
})(window.LS = window.LS || {});
