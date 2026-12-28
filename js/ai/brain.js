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
        var powerJoinDamp = hasIndepIdentity ? (isPoor ? 0.12 : 0.025) : 1.0;
        var staffWanderDamp = npc.jobSlotId ? 0.20 : 1.0;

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
        var bestCraft = Math.max(actor.skills.yishu.lv || 0, actor.skills.duanzao.lv || 0, actor.skills.zaxue.lv || 0);

        var survPool = [];
        var estLaborNet = Math.max(2, 29 + bestCraft * 0.45 - localCampWen);
        var laborMarginM = LS.State.clamp(estLaborNet / 14, 0.36, 1.35);
        if (!actor.jobSlotId && !actor.factionId && LS.Industry && LS.Industry.getIndustriesAt) {
          var canStaff = LS.Industry.getIndustriesAt(actor.x, actor.y).some(function (ind) {
            return LS.Industry.checkStaffEligibility(actor, ind).ok ||
              (LS.Industry.checkApprenticeEligibility && LS.Industry.checkApprenticeEligibility(actor, ind).ok);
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
      var scored = LS.Data.COMBAT_SKILLS.map(function (sid) {
        var apt = LS.State.getTotalAptitude(actor, sid);
        var curLv = (actor.skills[sid] && actor.skills[sid].lv) || 0;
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
        var sectAdd = (fac && Array.isArray(fac.coreSkills) && fac.coreSkills.indexOf(sid) !== -1) ? 14 : 0;
        var wMatch = LS.Data.getWeaponSkillMatchRatio ? LS.Data.getWeaponSkillMatchRatio(wMeta, sid) : ((wMeta && wMeta.skill === sid) ? 1 : 0);
        var wAdd = (wMatch >= 0.99 && actor.weaponId !== "w_dagger") ? (8 + Math.round(wBonus * 0.65)) : 0;
        var score = apt + curLv * 0.65 + bookPot * 0.60 + sectAdd + wAdd;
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
      if (!actor || !actor.alive || LS.State.isChild(actor) || actor.seekingLivelihood) return;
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
          !(actor.estates && actor.estates.length) && !isCaravan && totalW < 6500 && LS.Industry && LS.Industry.tryAutoApplyLocalStaff) {
        var sProfU = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : { orderBias: 1 };
        if (Math.random() < LS.State.clamp(0.28 * sProfU.orderBias, 0.08, 0.55)) {
          if (LS.Industry.tryAutoApplyLocalStaff(actor)) return;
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
    },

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

      // 名医与名匠常驻五大商埠坐镇；v2.1.6 补齐 4 日步长百工主业经验、识字补修与名匠玄铁悬购链条
      if (!actor.isPlayer && (actor.roleTag === "坐堂名医" || actor.roleTag === "铸兵名匠")) {
        if (!t.hasMarket || actor.z !== 0) {
          var nearM = LS.World.findNearestMarket(actor.x, actor.y);
          LS.World.moveToward(actor, nearM.x, nearM.y, 0);
          return;
        }
        if (actor.roleTag === "铸兵名匠" && this.Economy) {
          if (this.Economy.trySmithAcquireLocalOre) this.Economy.trySmithAcquireLocalOre(actor);
          if (this.Economy.tryMasterForgeDivineWeapon && this.Economy.tryMasterForgeDivineWeapon(actor)) return;
        }
        var craftSid = actor.roleTag === "坐堂名医" ? "yishu" : "duanzao";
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
            LS.World.moveToward(actor, myIndSlot.x, myIndSlot.y, 0);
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
              LS.State.addLog("normal", style + "你与【" + partner.name + "】（" + partner.stance + "·" + partner.rank + "）茶肆纵论天下，相谈甚欢（好感提升）。", chkS.tag);
            }
          } else {
            if (actor.isPlayer) {
              LS.State.addLog("normal", style + "你上前与【" + partner.name + "】攀谈，奈何话不投机，对方冷淡拱手别过。", chkS.tag);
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
      if (!skipPlayerIntent && p.alive && !playerInSurvivalEmergency) {
        triggered = this.runInternalTrigger(p, hereNpcs);
        if (!triggered && p.alive) {
          // v2.1.5_2 玩家与后台 NPC 4日步长时间守恒：非「结交」意图下主动发起人际推演压至 9.5%/日（年均~34次，对齐 NPC 的 30.6次/年），另保留 12.5%/日 被动奇遇/他人来访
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
              if (nRelP && (nRelP.hatred || 0) >= 44 && Math.abs(npc.x - p.x) + Math.abs(npc.y - p.y) <= 2) {
                this.tryEmitPlayerOmenWarning(npc, p, "hunt");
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
