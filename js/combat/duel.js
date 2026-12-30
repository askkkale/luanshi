(function (LS) {
  "use strict";

  LS.Combat = LS.Combat || {};

  LS.extend(LS.Combat, {
    // v2.1.3 计算指定外功招式下随身兵器的真实有效锋芒（对口/护腕指虎 100%，近战刀剑枪锤互借 40%，空手/无弓/无暗器为 0）
    getWeaponEffectForSkill: function (actor, skillId) {
      if (!actor || !skillId) return { effWeapon: 0, ratio: 0, wMeta: null };
      var wMeta = LS.Data.getWeaponMeta(actor.weaponId);
      if (!wMeta) return { effWeapon: 0, ratio: 0, wMeta: null };
      var ratio = LS.Data.getWeaponSkillMatchRatio ? LS.Data.getWeaponSkillMatchRatio(wMeta, skillId) : (wMeta.skill === skillId ? 1.0 : 0);
      if (ratio <= 0) return { effWeapon: 0, ratio: 0, wMeta: wMeta };
      var wBase = Math.max(actor.weaponBonus || 0, wMeta.power || 0);
      var wDurRatio = (actor.weaponDur !== undefined && actor.weaponDur <= 15) ? 0.5 : 1.0;
      return {
        effWeapon: Math.round(wBase * ratio * wDurRatio),
        ratio: ratio,
        wMeta: wMeta
      };
    },

    // v2.1.5 内功根基托底：外功超出「内功×1.45 + 28」的虚高部分在实战选招与面板战力中按 48% 折算（28级内新手期无损）
    getQiSupportedSkillLv: function (actor, rawLv) {
      var lv = Math.max(0, Number(rawLv) || 0);
      var ngLv = (actor && actor.skills && actor.skills.neigong) ? (actor.skills.neigong.lv || 0) : 0;
      var qiSupport = ngLv * 1.45 + 28;
      if (lv <= qiSupport) return lv;
      return Math.round(qiSupport + (lv - qiSupport) * 0.48);
    },

    // v2.1.5 实战选招与面板战力彻底合一：按「内功托底后有效武学等级 × 1.05 + 匹配兵刃有效锋芒」择优出招
    getBestCombatSkill: function (actor) {
      var bestId = "quanzhang";
      var bestLv = 0;
      var bestEffLv = 0;
      var bestScore = -1;
      var bestEffW = 0;
      var bestRatio = 0;

      var sks = actor && actor.skills;
      var ngLv = (sks && sks.neigong) ? (sks.neigong.lv || 0) : 0;
      var qiSupport = ngLv * 1.45 + 28;
      var D = LS.Data;
      var wMeta = actor ? D.getWeaponMeta(actor.weaponId) : null;
      var wBase = wMeta ? Math.max(actor.weaponBonus || 0, wMeta.power || 0) : 0;
      var wDurRatio = (actor && actor.weaponDur !== undefined && actor.weaponDur <= 15) ? 0.5 : 1.0;
      var hasMatchFn = !!D.getWeaponSkillMatchRatio;
      var cList = D.COMBAT_SKILLS;

      for (var i = 0; i < cList.length; i++) {
        var id = cList[i];
        var lv = (sks && sks[id]) ? sks[id].lv : 0;
        var rawLv = Math.max(0, Number(lv) || 0);
        var effLv = rawLv <= qiSupport ? rawLv : Math.round(qiSupport + (rawLv - qiSupport) * 0.48);
        var ratio = wMeta ? (hasMatchFn ? D.getWeaponSkillMatchRatio(wMeta, id) : (wMeta.skill === id ? 1.0 : 0)) : 0;
        var effW = ratio > 0 ? Math.round(wBase * ratio * wDurRatio) : 0;
        var score = effLv * 1.05 + effW;
        if (score > bestScore || (score === bestScore && lv > bestLv)) {
          bestScore = score;
          bestId = id;
          bestLv = lv;
          bestEffLv = effLv;
          bestEffW = effW;
          bestRatio = ratio > 0 ? ratio : 0;
        }
      }

      return {
        id: bestId,
        name: LS.Data.getSkillName(bestId),
        lv: Math.max(0, bestLv),
        effLv: Math.max(0, bestEffLv),
        effWeapon: bestEffW,
        matchRatio: bestRatio
      };
    },

    calcWoundPoisonPenalty: function (actor) {
      var w = actor.wounds;
      var armSum = w.larm.ext + w.larm.int + w.rarm.ext + w.rarm.int;
      var legSum = w.lleg.ext + w.lleg.int + w.rleg.ext + w.rleg.int;
      var coreSum = (w.head.ext + w.head.int) * 1.25 + (w.torso.ext + w.torso.int) * 1.1;

      var isWinter = LS.World && LS.World.getSeason && LS.World.getSeason() === "冬";
      var coldPen = (actor.poisons.cold || 0) * (isWinter ? 0.65 : 0.35);
      var stagPen = (actor.poisons.stagnant || 0) * 0.35;
      var chronicPen = (actor.chronics ? actor.chronics.length : 0) * 6;

      return Math.round(armSum * 0.45 + legSum * 0.3 + coreSum * 0.4 + coldPen + stagPen + chronicPen);
    },

    getHungerStage: function (actor) {
      var sd = (actor && actor.starveDays) || 0;
      if (sd >= 9) return 3;
      if (sd >= 4) return 2;
      if (sd >= 1) return 1;
      return 0;
    },

    getHungerPowerMult: function (actor) {
      var st = this.getHungerStage(actor);
      if (st === 3) return 0.35;
      if (st === 2) return 0.60;
      if (st === 1) return 0.85;
      return 1.0;
    },

    getSparBlockReason: function (actor) {
      if (!actor || !actor.alive) return "角色已无法行动。";
      if (actor.prison) return "身陷囹圄铁锁加身，岂容寻常比武演练。";
      if (actor.cangue || (actor.cangueDays || 0) > 0) return "项戴官府沉重木枷示众，动弹不得！";
      if ((actor.starveDays || 0) >= 9) {
        return "你已断粮 " + actor.starveDays + " 日（饿殍濒死），连兵刃都握不稳，无法发起交锋！";
      }
      if ((actor.starveDays || 0) >= 4) {
        return "你已饿肚 " + actor.starveDays + " 日（饥寒交迫），气血虚浮，无法主动找人比武切磋！";
      }
      if ((actor.stamina || 0) < 35) {
        return "精力不济（主动切磋需体力 ≥ 35，当前 " + actor.stamina + "），宜先歇息调养。";
      }
      if ((actor.poisons.stagnant || 0) >= 15 || LS.State.totalPoisons(actor) >= 28) {
        return "体内郁毒/奇毒淤积（郁毒 " + (actor.poisons.stagnant || 0) + "），强提真气过招极易震伤经脉，宜先闭门运功逼毒。";
      }
      var w = actor.wounds;
      if (w.head.ext >= 25 || w.head.int >= 25 || w.torso.ext >= 25 || w.torso.int >= 25) {
        return "头胸要害尚带伤势（单项 ≥ 25），强行切磋易崩裂旧创，宜先调治。";
      }
      return "";
    },

    canInitiateSpar: function (actor) {
      return this.getSparBlockReason(actor) === "";
    },

    canAcceptSpar: function (defender, attacker) {
      if (!defender || !defender.alive || !this.canInitiateSpar(defender)) return false;
      if (!attacker) return true;
      var rel = LS.State.getRel(defender, attacker.id, attacker.name);
      if ((rel.hatred || 0) >= 25) return false;
      var defAlert = (defender.attrs.wil || 35) + (defender.attrs.int || 35);
      if (attacker.schemingTargetId === defender.id && defAlert >= 115 && (rel.favor || 0) < 25) {
        return false;
      }
      if ((attacker.infamy || 0) >= 45 && (rel.favor || 0) < 28) {
        var dProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(defender) : { orderBias: 1, goodBias: 1, chaosBias: 1 };
        var rejectProb = LS.State.clamp(0.28 * dProf.orderBias * dProf.goodBias * (1.25 - 0.30 * dProf.chaosBias), 0.04, 0.86);
        if (Math.random() < rejectProb) return false;
      }
      return true;
    },

    canInitiateCombat: function (actor) {
      return !!(actor && actor.alive && (actor.starveDays || 0) < 9);
    },

    // EA 综合战力（与 getBestCombatSkill 完全同源，空手/不对口绝不白蹭背后长枪锋芒）
    calcPower: function (actor) {
      if (!actor) return 5;
      var best = this.getBestCombatSkill(actor);
      var manualBonus = actor.manuals ? Math.min(28, actor.manuals.length * 5) : 0;

      var aMeta = LS.Data.getArmorMeta(actor.armorId);
      var aBase = Math.max(actor.armorBonus || 0, aMeta ? aMeta.def : 0);
      var aDurRatio = (actor.armorDur !== undefined && actor.armorDur <= 15) ? 0.5 : 1.0;
      var effArmor = Math.round(aBase * aDurRatio);
      var agiPen = aMeta ? (aMeta.agiPen || 0) : 0;

      var effCombatLv = best.effLv !== undefined ? best.effLv : best.lv;
      var raw =
        effCombatLv * 1.05 +
        actor.skills.neigong.lv * 0.65 +
        Math.max(0, actor.skills.qinggong.lv - agiPen) * 0.3 +
        actor.skills.huti.lv * 0.28 +
        actor.skills.jueji.lv * 0.25 +
        (actor.attrs.str + Math.max(5, actor.attrs.agi - Math.round(agiPen * 0.5))) * 0.36 +
        best.effWeapon +
        effArmor +
        manualBonus -
        this.calcWoundPoisonPenalty(actor);
      var hungerMult = this.getHungerPowerMult(actor);
      var res = Math.max(4, Math.round(Math.max(4, raw) * hungerMult));
      if (LS.State.isChild(actor)) {
        var youthScale = LS.State.clamp(0.52 + Math.max(0, (actor.age || 12) - 8) * 0.055, 0.50, 0.92);
        res = Math.max(4, Math.round(res * youthScale));
      }
      return res;
    },

    getAttackPoisonType: function (actor) {
      if (actor.weaponPoison) {
        var bestNow = this.getBestCombatSkill(actor);
        if (bestNow.matchRatio > 0) return actor.weaponPoison;
      }
      if (actor.bookProgress) {
        var bKeys = Object.keys(actor.bookProgress);
        for (var i = 0; i < bKeys.length; i++) {
          var meta = LS.Data.getManualMeta(bKeys[i]);
          if (meta && meta.poison && meta.evil && LS.State.getBookPct(actor, meta.id) >= 30) {
            return meta.poison;
          }
        }
      }
      if (actor.skills.dushu && actor.skills.dushu.lv >= 45) {
        var pProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(actor) : { evilBias: 0.5 };
        var pProb = LS.State.clamp(0.05 + 0.28 * pProf.evilBias, 0.05, 0.65);
        if (Math.random() < pProb) {
          return LS.State.pick(LS.Data.POISONS).id;
        }
      }
      return null;
    },

    // 施加部位伤势（支持 opts.deferKill 以便生死战一击致死时「先搜尸 75%、再立冢 25%」，严守铜钱与兵刃守恒）
    inflictWound: function (victim, partObj, extAdd, intAdd, attacker, opts) {
      if (!victim || !victim.alive) return { chronicAdded: "", killed: false, fatalPending: false };
      var part = partObj || LS.State.pick(LS.Data.BODY_PARTS);
      var w = victim.wounds[part.id];
      var armorMit = Math.min(0.4, (victim.armorBonus || 0) * 0.015);
      var hutiMit = Math.min(0.35, victim.skills.huti.lv * 0.0025);

      var finalExt = Math.max(0, Math.round(extAdd * (1 - armorMit)));
      var finalInt = Math.max(0, Math.round(intAdd * (1 - hutiMit)));
      w.ext = LS.State.clamp(w.ext + finalExt, 0, 120);
      w.int = LS.State.clamp(w.int + finalInt, 0, 120);

      var chronicAdded = "";
      if (w.ext >= 48 && victim.chronics.indexOf(part.chronicOut) === -1 && Math.random() < 0.65) {
        victim.chronics.push(part.chronicOut);
        victim.hidden.chronicProg = LS.State.clamp(victim.hidden.chronicProg + 14, 0, 100);
        chronicAdded = part.chronicOut;
      } else if (w.int >= 45 && victim.chronics.indexOf(part.chronicIn) === -1 && Math.random() < 0.65) {
        victim.chronics.push(part.chronicIn);
        victim.hidden.chronicProg = LS.State.clamp(victim.hidden.chronicProg + 16, 0, 100);
        chronicAdded = part.chronicIn;
      }

      if (chronicAdded) {
        LS.State.recordLife(victim, part.name + "重创落下暗疾【" + chronicAdded + "】", { sensitivity: 5 }, true);
      }

      var totals = LS.State.totalWounds(victim);
      var maxTolerance = 135 + victim.attrs.con * 1.8;
      var fatalCore = (victim.wounds.head.ext + victim.wounds.head.int >= 115) ||
                      (victim.wounds.torso.ext + victim.wounds.torso.int >= 125);
      if (fatalCore || totals.sum >= maxTolerance) {
        if (attacker) {
          var guards = LS.State.getPartyMembers(victim, true).filter(function (m) {
            if (m.id === victim.id || m.id === attacker.id || !m.alive || LS.State.isChild(m)) return false;
            if (m.x !== victim.x || m.y !== victim.y || m.z !== victim.z) return false;
            var r = LS.State.getRel(m, victim.id, victim.name);
            return (r.favor >= 55 || m.hidden.kindness >= 65);
          });
          if (guards.length > 0 && Math.random() < 0.42) {
            var savior = guards[0];
            w.ext = Math.max(20, w.ext - finalExt);
            w.int = Math.max(20, w.int - finalInt);
            victim.wounds.head.ext = Math.min(85, victim.wounds.head.ext);
            victim.wounds.head.int = Math.min(85, victim.wounds.head.int);
            victim.wounds.torso.ext = Math.min(90, victim.wounds.torso.ext);
            victim.wounds.torso.int = Math.min(90, victim.wounds.torso.int);
            LS.State.adjustRel(victim, savior, { favor: 25, grace: 30 });
            if (victim.isPlayer || savior.isPlayer || attacker.isPlayer) {
              LS.State.addLog("important", "【同道挡刀】千钧一发之际，同道【" + savior.name + "】飞身扑上，硬替【" + victim.name + "】挡下致命杀招！");
            }
            savior.wounds.torso.ext = LS.State.clamp(savior.wounds.torso.ext + Math.max(18, finalExt), 0, 120);
            savior.wounds.torso.int = LS.State.clamp(savior.wounds.torso.int + Math.max(10, finalInt), 0, 120);
            if (savior.wounds.torso.ext + savior.wounds.torso.int >= 125) {
              LS.State.killActor(savior, "舍身替同道【" + victim.name + "】挡下【" + attacker.name + "】致命一击", attacker);
            }
            return { part: part, ext: 0, int: 0, chronicAdded: chronicAdded, killed: false, fatalPending: false };
          }
        }
        var cause = attacker
          ? ("与【" + attacker.name + "】死斗，" + part.name + "重创不治")
          : (part.name + "伤势崩裂身亡");
        if (opts && opts.deferKill) {
          return { part: part, ext: finalExt, int: finalInt, chronicAdded: chronicAdded, killed: false, fatalPending: true, fatalCause: cause };
        }
        LS.State.killActor(victim, cause, attacker || null);
        return { part: part, ext: finalExt, int: finalInt, chronicAdded: chronicAdded, killed: true, fatalPending: false };
      }

      return { part: part, ext: finalExt, int: finalInt, chronicAdded: chronicAdded, killed: false, fatalPending: false };
    },

    // =========================================================================
    // EA 核心对决结算（v2.1.3 拆分独立 subduingCapture 缉捕分支、修正一击致死先搜尸后立冢、补齐 townDuels 统计）
    // =========================================================================
    resolveDuel: function (attacker, defender, lethal, silentNpcDuel, duelOpts) {
      var opts = duelOpts || {};
      if (!attacker || !defender || !attacker.alive || !defender.alive) {
        return { win: false, diff: 0 };
      }

      var isCapture = !!opts.subduingCapture;
      var isGentlemanSpar = !lethal && !opts.hiddenPoisonScheme && !isCapture;
      if (!lethal && !isCapture) {
        if (!this.canInitiateSpar(attacker)) {
          if (attacker.isPlayer && !silentNpcDuel) {
            LS.State.addLog("normal", this.getSparBlockReason(attacker));
          }
          return { win: false, diff: 0, blocked: true };
        }
        if (!opts.skipDefenderCheck && !this.canAcceptSpar(defender, attacker)) {
          if (attacker.isPlayer && !silentNpcDuel) {
            LS.State.addLog("normal", "【抱恙婉拒】【" + defender.name + "】气血未平或心存戒备，拱手谢绝了你的切磋之请。");
          }
          return { win: false, diff: 0, blocked: true };
        }
      }

      var sGuard = LS.State.current;
      if (sGuard && sGuard.auditStats) {
        var duelTer = (LS.World && LS.World.getTerrainAt) ? LS.World.getTerrainAt(attacker.x, attacker.y, attacker.z) : null;
        if (duelTer && duelTer.hasMarket && attacker.z === 0) {
          sGuard.auditStats.townDuels = (sGuard.auditStats.townDuels || 0) + 1;
        }
      }

      if (lethal || isCapture) {
        [attacker, defender].forEach(function (ac) {
          if (ac.poisons.stagnant >= 15) {
            var backfire = Math.max(3, Math.round(ac.poisons.stagnant * 0.28));
            ac.wounds.torso.int = LS.State.clamp(ac.wounds.torso.int + backfire, 0, 120);
            if (ac.isPlayer && !silentNpcDuel) {
              LS.State.addLog("combat", "【郁毒反噬】你强提真气拼命迎敌，体内郁毒冲撞经脉，躯干内伤 +" + backfire + "！");
            }
          }
        });
      }

      var baseA = this.calcPower(attacker);
      var baseB = this.calcPower(defender);
      var partyNoteA = "";
      var partyNoteB = "";
      if ((lethal || isCapture) && sGuard) {
        var usedHelperIds = {};
        usedHelperIds[attacker.id] = true;
        usedHelperIds[defender.id] = true;
        var teamA = lethal ? LS.State.getPartyMembers(attacker, true).filter(function (m) {
          return m.id !== attacker.id && m.id !== defender.id && m.alive && !LS.State.isChild(m) && m.x === attacker.x && m.y === attacker.y;
        }) : [];
        var namesA = [];
        if (teamA.length > 0) {
          var addA = 0;
          teamA.forEach(function (m) {
            usedHelperIds[m.id] = true;
            addA += Math.round(LS.Combat.calcPower(m) * 0.42);
            namesA.push(m.name);
          });
          baseA += addA;
        }
        var teamB = lethal ? LS.State.getPartyMembers(defender, true).filter(function (m) {
          return m.id !== defender.id && m.id !== attacker.id && m.alive && !LS.State.isChild(m) && m.x === defender.x && m.y === defender.y;
        }) : [];
        var namesB = [];
        if (teamB.length > 0) {
          var addB = 0;
          teamB.forEach(function (m) {
            usedHelperIds[m.id] = true;
            addB += Math.round(LS.Combat.calcPower(m) * 0.42);
            namesB.push(m.name);
          });
          baseB += addB;
        }

        // v2.1.4 同格非同队的重关系（义亲/伴侣/师徒/莫逆）狭路拔刀助拳
        var cellPeers = ([sGuard.player].concat(sGuard.npcs || [])).filter(function (m) {
          return m && m.alive && !m.prison && !m.cangue && (m.cangueDays || 0) <= 0 &&
            !LS.State.isChild(m) && !usedHelperIds[m.id] &&
            m.x === attacker.x && m.y === attacker.y && m.z === attacker.z;
        });
        var tryBondAssist = function (side, opp, nameArr) {
          var addedPow = 0;
          var helpedCnt = 0;
          for (var bi = 0; bi < cellPeers.length && helpedCnt < 2; bi++) {
            var ally = cellPeers[bi];
            if (usedHelperIds[ally.id]) continue;
            if (isCapture && opp.factionId === "gov_luozhou" && ally.factionId === "gov_luozhou") continue;
            var rSide = LS.State.getRel(ally, side.id, side.name);
            var rOpp = LS.State.getRel(ally, opp.id, opp.name);
            if ((rSide.hatred || 0) >= 20) continue;
            var hasHeavyTitle = /义亲|结义|伴侣|师徒|亲子|义子|义父|生父|生母/.test(rSide.title || "");
            if (!hasHeavyTitle && (rSide.favor || 0) < 68) continue;
            if (/义亲|结义|伴侣|师徒|亲子|义子|义父/.test(rOpp.title || "") || (rOpp.favor || 0) >= 65) continue;
            var mProf = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(ally) : { goodBias: 1, socBias: 1, chaosBias: 1 };
            var prob = LS.State.clamp(0.45 * (0.55 * mProf.goodBias + 0.45 * mProf.socBias) * (isCapture && opp.factionId === "gov_luozhou" ? (0.55 * mProf.chaosBias) : 1.15), 0.12, 0.88);
            if (Math.random() < prob) {
              usedHelperIds[ally.id] = true;
              helpedCnt++;
              addedPow += Math.round(LS.Combat.calcPower(ally) * 0.36);
              nameArr.push(ally.name);
              LS.State.adjustRel(side, ally, { favor: 10, grace: 12 }, null, { note: "危难之际拔刀助拳", heavyNote: true });
              if (sGuard.auditStats) sGuard.auditStats.allyAssists = (sGuard.auditStats.allyAssists || 0) + 1;
            }
          }
          return addedPow;
        };
        baseB += tryBondAssist(defender, attacker, namesB);
        if (lethal) baseA += tryBondAssist(attacker, defender, namesA);
        if (namesA.length > 0) partyNoteA = "（同道/故交" + namesA.join("、") + "并肩助拳）";
        if (namesB.length > 0) partyNoteB = "（同道/故交" + namesB.join("、") + "挺身护阵）";
      } else if (sGuard) {
        if (attacker.isPlayer && attacker.bodyguardId && attacker.bodyguardId !== defender.id) {
          var bgA = LS.State.findActor(attacker.bodyguardId);
          if (bgA && bgA.alive && sGuard.tick <= (attacker.bodyguardUntil || 0)) {
            baseA += Math.round(this.calcPower(bgA) * 0.32);
          }
        }
        if (defender.isPlayer && defender.bodyguardId && defender.bodyguardId !== attacker.id) {
          var bgB = LS.State.findActor(defender.bodyguardId);
          if (bgB && bgB.alive && sGuard.tick <= (defender.bodyguardUntil || 0)) {
            baseB += Math.round(this.calcPower(bgB) * 0.38);
          }
        }
      }

      var hidA = Math.round((attacker.hidden.luck - 50) * 0.22 + Math.min(14, attacker.hidden.karma * 0.12));
      var hidB = Math.round((defender.hidden.luck - 50) * 0.22 + Math.min(14, defender.hidden.karma * 0.12));
      if (attacker.poisons.illusion >= 20) hidA += LS.State.randInt(-18, 20);
      if (defender.poisons.illusion >= 20) hidB += LS.State.randInt(-18, 20);

      var rollA = baseA + hidA + LS.State.randInt(1, 32);
      var rollB = baseB + hidB + LS.State.randInt(1, 32);

      var diff = rollA - rollB;
      var win = diff >= 0;
      var absDiff = Math.abs(diff);

      var winner = win ? attacker : defender;
      var loser = win ? defender : attacker;
      var tierLabel = absDiff < 14 ? "险胜" : (absDiff < 34 ? "大胜" : "碾压");

      var wSkill = this.getBestCombatSkill(winner);
      var lSkill = this.getBestCombatSkill(loser);

      var loseExt = absDiff < 14 ? LS.State.randInt(8, 16) : (absDiff < 34 ? LS.State.randInt(16, 28) : LS.State.randInt(26, 44));
      var loseInt = winner.skills.neigong.lv >= 40
        ? (absDiff < 14 ? LS.State.randInt(4, 10) : LS.State.randInt(10, 24))
        : LS.State.randInt(0, 6);
      // 唯有出招真正用上了随身兵器（matchRatio > 0）才触发兵器的利刃/重钝伤势特性
      var winWeapon = wSkill.matchRatio > 0 ? LS.Data.getWeaponMeta(winner.weaponId) : null;
      if (winWeapon && winWeapon.style === "blunt") {
        loseInt += 5;
        loseExt = Math.max(4, loseExt - 3);
      } else if (winWeapon && winWeapon.style === "sharp") {
        loseExt += 3;
      }
      if (isGentlemanSpar) {
        loseExt = Math.min(20, Math.round(loseExt * 0.55));
        loseInt = Math.min(10, Math.round(loseInt * 0.50));
      } else if (!lethal) {
        loseExt = Math.min(26, Math.round(loseExt * 0.70));
        loseInt = Math.min(22, Math.round(loseInt * 0.75) + (opts.hiddenPoisonScheme ? 6 : 0));
      }
      if (attacker.weaponDur !== undefined && this.getBestCombatSkill(attacker).matchRatio > 0) {
        attacker.weaponDur = Math.max(0, attacker.weaponDur - (lethal ? 4 : 1));
      }
      if (defender.armorDur !== undefined) {
        defender.armorDur = Math.max(0, defender.armorDur - (lethal ? 4 : 1));
      }

      var hitRes = this.inflictWound(loser, null, loseExt, loseInt, lethal ? winner : null, { deferKill: !!lethal });
      var winScratch = null;
      if (absDiff < 14 && winner.alive && !hitRes.fatalPending) {
        winScratch = this.inflictWound(winner, null, LS.State.randInt(3, isGentlemanSpar ? 6 : 10), LS.State.randInt(0, isGentlemanSpar ? 2 : 5), null);
      }

      var poisonNote = "";
      var allowPoisonAttach = lethal || (opts.hiddenPoisonScheme && winner === attacker);
      var pType = allowPoisonAttach ? (opts.schemePoisonType || this.getAttackPoisonType(winner) || (opts.hiddenPoisonScheme ? "stagnant" : null)) : null;
      if (pType && loser.alive && !hitRes.fatalPending) {
        var pMeta = LS.Data.POISONS.filter(function (x) { return x.id === pType; })[0];
        var pDose = LS.State.randInt(10, 20) + Math.round((winner.skills.dushu ? winner.skills.dushu.lv : 0) * 0.18);
        loser.poisons[pType] = LS.State.clamp((loser.poisons[pType] || 0) + pDose, 0, 100);
        poisonNote = opts.hiddenPoisonScheme
          ? ("，拆招间阴劲暗吐渗入【" + (pMeta ? pMeta.name : pType) + " +" + pDose + "】")
          : ("，掌兵淬毒渗入【" + (pMeta ? pMeta.name : pType) + " +" + pDose + "】");
      }

      attacker.stamina = Math.max(0, attacker.stamina - 18);
      defender.stamina = Math.max(0, defender.stamina - 14);
      if (this.getHungerStage(attacker) === 3) attacker.stamina = Math.min(15, attacker.stamina);
      if (this.getHungerStage(defender) === 3) defender.stamina = Math.min(15, defender.stamina);

      var winPowNow = this.calcPower(winner);
      var losePowNow = this.calcPower(loser);
      var wOppRatio = LS.State.clamp(losePowNow / Math.max(20, winPowNow), 0.18, 1.60);
      var lOppRatio = LS.State.clamp(winPowNow / Math.max(20, losePowNow), 0.25, 1.60);
      var wDuelExp = LS.State.calcMultipliedSkillExp(winner, wSkill.id, (lethal ? 18 : 7) * wOppRatio, { focusMult: 1.0 });
      LS.State.gainSkillExp(winner, wSkill.id, wDuelExp);
      if (loser.alive && !hitRes.fatalPending) {
        var lDuelExp = LS.State.calcMultipliedSkillExp(loser, lSkill.id, (lethal ? 13 : 5.5) * lOppRatio, { focusMult: 1.0 });
        LS.State.gainSkillExp(loser, lSkill.id, lDuelExp);
      }

      // v2.1.5 散人/武人正面击败成名高手获江湖声望（同目标 30 日冷却防互刷）
      var curTickD = (LS.State.current && LS.State.current.tick) ? LS.State.current.tick : 1;
      if (!isCapture && winner.alive && (losePowNow >= 155 || (loser.rankLv || 0) >= 2 || (loser.fame || 0) >= 75) && losePowNow >= winPowNow * 0.85) {
        if (!winner.fameDuelCd) winner.fameDuelCd = {};
        if ((winner.fameDuelCd[loser.id] || 0) <= curTickD) {
          winner.fameDuelCd[loser.id] = curTickD + 30;
          var fameWin = lethal ? LS.State.clamp(Math.round(losePowNow / 45), 3, 10) : LS.State.clamp(Math.round(losePowNow / 68), 2, 6);
          winner.fame = (winner.fame || 0) + fameWin;
        }
      }

      var selfCombat = this;
      [attacker, defender].forEach(function (ac) {
        var opp = ac === attacker ? defender : attacker;
        if (!ac || !ac.alive || (ac === loser && hitRes.fatalPending)) return;
        var myPow = selfCombat.calcPower(ac);
        var oppPow = selfCombat.calcPower(opp);

        // v2.1.5 强敌交锋 / 生死恶战临阵破阶契机
        if (oppPow >= myPow * (lethal ? 0.78 : 0.90) && LS.State.isAtBreakGate && LS.State.trySkillBreakthrough) {
          var myBestId = selfCombat.getBestCombatSkill(ac).id;
          var checkGates = [myBestId, "neigong", "qinggong", "huti"];
          for (var gi = 0; gi < checkGates.length; gi++) {
            if (LS.State.isAtBreakGate(ac, checkGates[gi])) {
              LS.State.trySkillBreakthrough(ac, checkGates[gi], lethal ? "lethal_duel" : "strong_spar", { silentFail: true });
              break;
            }
          }
        }

        if (!ac.bookProgress) return;
        var fierce = (lethal && oppPow >= myPow * 0.85) || (hitRes && ac === loser && (hitRes.ext + hitRes.int) >= 38);
        if (!fierce) return;
        var stuckIds = Object.keys(ac.bookProgress).filter(function (bid) {
          var meta = LS.Data.getManualMeta(bid);
          if (!meta) return false;
          var pct = LS.State.getBookPct(ac, bid);
          var maxSelf = LS.State.getBookSelfMaxPct(ac, meta);
          return pct >= maxSelf && pct < 100;
        });
        if (!stuckIds.length) return;
        var breakChance = 0.25 + (ac.hidden.discipline || 50) * 0.0025 + (ac.hidden.curve === "late" ? 0.15 : 0);
        if (Math.random() < breakChance) {
          var bMeta = LS.Data.getManualMeta(LS.State.pick(stuckIds));
          if (bMeta) {
            var bRule = LS.Data.getGradeRule(bMeta.grade);
            var addE = Math.max(30, Math.round(bRule.expCap * (0.015 + Math.random() * 0.015)));
            var br = LS.State.addBookExp(ac, bMeta, addE, 100);
            if (ac.isPlayer && !silentNpcDuel) {
              LS.State.addLog("important", "【生死印证·破障】刀口舔血间灵光乍现，你强行冲破《" + bMeta.name + "》瓶颈，参悟进至 " + br.nextPct + "%" + (br.stageUnlocked ? ("，解锁" + br.stageUnlocked) : "") + "！");
            }
          }
        }
      });

      // v2.1.3 独立缉捕关系分支：彻底禁止官差/护院抓贼加切磋好感
      if (lethal) {
        LS.State.adjustRel(loser, winner, { hatred: 42, fear: absDiff >= 30 ? 25 : 10 });
        LS.State.adjustRel(winner, loser, { hatred: 12 });
      } else if (isCapture) {
        var defKind = (defender.hidden && defender.hidden.kindness !== undefined) ? defender.hidden.kindness : 45;
        var defSens = (defender.hidden && defender.hidden.sensitivity !== undefined) ? defender.hidden.sensitivity : 45;
        var resentAdd = defKind < 40 ? Math.round(14 + defSens * 0.12) : 8;
        LS.State.adjustRel(attacker, defender, { favor: -8, hatred: 6 });
        LS.State.adjustRel(defender, attacker, {
          favor: -14,
          fear: win ? (absDiff >= 24 ? 20 : 12) : 4,
          hatred: resentAdd
        });
      } else {
        var armHurt = hitRes.ext + hitRes.int >= 24;
        var lProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(loser) : { kindness: 50, sensitivity: 45 };
        var soreLoser = armHurt || (lProf.sensitivity >= 62 && lProf.kindness < 45 && Math.random() < 0.35);
        LS.State.adjustRel(loser, winner, {
          favor: soreLoser ? -6 : (lProf.kindness >= 50 ? 6 : 4),
          fear: absDiff >= 30 ? 12 : 3,
          hatred: soreLoser ? (armHurt ? 10 : 6) : 0
        }, null, { casual: !soreLoser, note: soreLoser ? "切磋落败心怀芥蒂" : "武道切磋折服其技" });
        LS.State.adjustRel(winner, loser, { favor: 4 }, null, { casual: true, note: "点到为止拆招切磋" });
      }

      var stealNote = "";
      if (!isCapture) {
        [attacker, defender].forEach(function (observer) {
          var opp = observer === attacker ? defender : attacker;
          if (!observer.alive || (observer === loser && hitRes.fatalPending) || !opp.manuals || !opp.manuals.length) return;
          var oProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(observer) : { chaosBias: 1, expBias: 1, evilBias: 1 };
          var baseChance = Math.max(0.002, (observer.attrs.int - 50) * 0.0025 + (observer.hidden.luck - 50) * 0.001);
          var modeScale = lethal ? 1.0 : 0.25;
          var maxCap = lethal ? 0.09 : 0.025;
          var stealChance = LS.State.clamp(baseChance * modeScale * (0.45 + 0.35 * oProf.chaosBias + 0.25 * oProf.expBias), 0.001, maxCap);
          if (Math.random() < stealChance) {
            var targetMName = LS.State.pick(opp.manuals).replace("·残篇", "");
            var mMeta = LS.Data.getManualMeta(targetMName);
            if (mMeta && observer.manuals.indexOf(mMeta.name) === -1 && observer.manuals.indexOf(mMeta.name + "·残篇") === -1) {
              if (!lethal && mMeta.grade <= 3 && Math.random() >= 0.06) return;
              if (!lethal && mMeta.grade <= 5 && Math.random() >= 0.35) return;
              var lr = LS.State.learnManual(observer, mMeta, true);
              observer.infamy += 3;
              LS.State.adjustRel(opp, observer, { hatred: 24, favor: -22 });
              LS.State.recordLife(observer, "交锋之际临阵偷学【" + opp.name + "】的《" + lr.label + "》", null, true);
              var sameSectSteal = !!(observer.factionId && observer.factionId === opp.factionId);
              if (sameSectSteal && mMeta.grade <= 4 && LS.World && LS.World.enforceSectDiscipline) {
                LS.World.enforceSectDiscipline(observer, "交锋之际私偷同门绝学《" + mMeta.name + "》", 2);
              }
              if (observer.isPlayer || opp.isPlayer) {
                stealNote = "【临阵偷师】" + observer.name + "目光如电，竟从招式拆解中偷学得《" + lr.label + "》！";
              }
            }
          }
        });
      }

      // v2.1.3 统一一击致死与战后处决的搜尸/立冢时序：一律先搜尸 75% 再立冢封存余下 25%，严防双份复制或队友吞钱
      var aftermathNote = "";
      if (lethal && hitRes.fatalPending) {
        var directLoot = this.lootVictim(winner, loser, true);
        if (directLoot) aftermathNote = " 战后自尸身搜得" + directLoot + "。";
      } else if (lethal && loser.alive && absDiff >= 16) {
        var wProf = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(winner) : { kindness: 50, goodBias: 1, evilBias: 1, viciousBias: 0.5, orderBias: 1, chaosBias: 1, greedBias: 1, emoMult: 1 };
        var wFac = winner.factionId ? LS.State.getFaction(winner.factionId) : null;
        var wRighteous = !!(wFac && (wFac.righteous || wFac.line === "court"));
        var sameSectFight = !!(winner.factionId && winner.factionId === loser.factionId);
        var relWL = LS.State.getRel(winner, loser.id, loser.name);
        var hatredVal = relWL.hatred || 0;
        var hasBloodHatred = hatredVal >= 56;
        var ruthBias = hasBloodHatred ? wProf.evilBias : (wProf.viciousBias !== undefined ? wProf.viciousBias : wProf.evilBias);
        var hatredMult = hatredVal < 22
          ? (0.05 + (hatredVal / 22) * 0.22)
          : (0.27 + Math.pow((hatredVal - 22) / 26, 1.48));
        var karmaMult = 0.85 + Math.min(1.2, (winner.hidden.karma || 0) / 90);
        var madMult = (winner.poisons && winner.poisons.illusion >= 24) ? 2.4 : 1.0;
        var sectTabooMult = (wRighteous && sameSectFight)
          ? 0.12
          : (wRighteous ? 0.36 : ((sameSectFight && !hasBloodHatred) ? 0.20 : 1.0));
        var marginKillScale = absDiff >= 34 ? 1.0 : (absDiff >= 24 ? 0.76 : 0.52);

        // v2.1.5_4 战后处决接入现场目击耳目与属地算账；v2.1.6 邪派驻地内无血仇同门相争不触发荒野灭口 silencingDrive
        var sAft = LS.State.current;
        var wx = winner.x, wy = winner.y, wz = winner.z;
        var wt = (LS.World && LS.World.getTerrainAt) ? LS.World.getTerrainAt(wx, wy, wz) : null;
        var wTurf = (LS.World && LS.World.getFactionAt) ? LS.World.getFactionAt(wx, wy, wz) : null;
        var isPublicScene = !!(wt && wt.hasMarket && wz === 0) || !!(wTurf && (wTurf.line === "court" || wTurf.righteous));
        var isOwnSectHQFight = !!(sameSectFight && wTurf && wTurf.id === winner.factionId);
        var wLead = LS.State.getPartyLeader ? LS.State.getPartyLeader(winner) : winner;
        var thirdWitnessCnt = 0;
        if (sAft) {
          var checkAll = (sAft.player && sAft.player.alive ? [sAft.player] : []).concat(sAft.npcs || []);
          for (var wi = 0; wi < checkAll.length; wi++) {
            var cw = checkAll[wi];
            if (!cw || !cw.alive || cw.prison || cw.id === winner.id || cw.id === loser.id) continue;
            if (cw.x === wx && cw.y === wy && cw.z === wz) {
              var cwLead = LS.State.getPartyLeader ? LS.State.getPartyLeader(cw) : cw;
              if (!wLead || !cwLead || cwLead.id !== wLead.id) {
                thirdWitnessCnt++;
                break;
              }
            }
          }
        }
        var silencingDrive = (!isPublicScene && !isOwnSectHQFight && thirdWitnessCnt === 0 && wProf.kindness < 38)
          ? LS.State.clamp((38 - wProf.kindness) * 0.022, 0, 0.62)
          : 0;
        var killMotiveMult = Math.max(hatredMult, silencingDrive);
        var witnessKillMult = (isPublicScene || isOwnSectHQFight || thirdWitnessCnt > 0)
          ? (hasBloodHatred ? 0.92 : (hatredVal >= 40 ? 0.44 : 0.14))
          : ((wProf.kindness < 38 || hasBloodHatred) ? 1.95 : 0.55);

        var aftPool = [
          {
            act: "spare",
            w: 33 * wProf.goodBias * wProf.orderBias * (wRighteous && sameSectFight ? 3.2 : ((sameSectFight && !hasBloodHatred) ? 2.1 : 1.0))
          }
        ];
        if (!loser.isPlayer || absDiff >= 46) {
          aftPool.push({
            act: "execute",
            w: 21 * marginKillScale * ruthBias * wProf.chaosBias * wProf.emoMult * killMotiveMult * karmaMult * madMult * sectTabooMult * witnessKillMult
          });
        }
        var hasUnlearnedBook = (loser.manuals || []).some(function (mn) {
          var bm = LS.Data.getManualMeta(mn.replace("·残篇", ""));
          return bm && !(winner.bookProgress && winner.bookProgress[bm.id]);
        });
        if (hasUnlearnedBook) {
          var tortTaboo = (wRighteous && sameSectFight) ? 0.08 : (wRighteous ? 0.28 : ((sameSectFight && !hasBloodHatred) ? 0.16 : 1.0));
          aftPool.push({
            act: "torture",
            w: 6.5 * ruthBias * wProf.greedBias * (isPublicScene ? 0.18 : 0.85) * tortTaboo
          });
        }
        var aftPicked = LS.Events.weightedPick ? LS.Events.weightedPick(aftPool) : { act: "spare" };
        if (aftPicked && aftPicked.act === "execute") {
          var lootStr = this.lootVictim(winner, loser, true);
          aftermathNote = " " + winner.name + "眼神阴鸷不留活口，当场结果性命" + (lootStr ? ("并搜尸夺走" + lootStr) : "") + "！";
          hitRes.fatalPending = true;
          hitRes.fatalCause = "败于【" + winner.name + "】之手，遭痛下杀手斩杀";
          winner.infamy += 12;
        } else if (aftPicked && aftPicked.act === "torture") {
          var tort = this.tortureForManual(winner, loser, true);
          if (tort) aftermathNote = " " + tort;
        }
      }

      var sCur = LS.State.current;
      var playerWatching =
        sCur && sCur.player && sCur.player.alive &&
        !attacker.isPlayer && !defender.isPlayer &&
        sCur.player.x === attacker.x && sCur.player.y === attacker.y && sCur.player.z === attacker.z;

      var willDieNow = !!hitRes.fatalPending || !loser.alive;
      var capLabel = opts.captureLabel || "出手拿人";

      // 先写交锋日志再触发 killActor 立冢日志，确保时间流「先见交锋败亡、后见命陨立冢」顺序自然
      if (!silentNpcDuel && (attacker.isPlayer || defender.isPlayer)) {
        var playerWon = attacker.isPlayer ? (attacker === winner) : (defender === winner);
        var mySkTag = attacker.isPlayer ? (attacker === winner ? wSkill : lSkill) : (defender === winner ? wSkill : lSkill);
        var oppSkTag = attacker.isPlayer ? (attacker === winner ? lSkill : wSkill) : (defender === winner ? lSkill : wSkill);
        var checkTag = "[" + mySkTag.name + " vs " + oppSkTag.name + "：" + (playerWon ? "胜" : "败") + "·" + tierLabel + "]";
        var msg;
        if (isCapture) {
          msg =
            "【" + capLabel + "】" + attacker.name + " 上前擒拿 " + defender.name + "！" +
            (win
              ? (attacker.name + "以「" + wSkill.name + "」" + tierLabel + "将其当场制伏，伤及 " + defender.name + " 的" + hitRes.part.name + "（外+" + hitRes.ext + (hitRes.int > 0 ? "/内+" + hitRes.int : "") + "）。")
              : (defender.name + "施展「" + wSkill.name + "」" + tierLabel + "悍然拒捕，反伤 " + attacker.name + " 的" + hitRes.part.name + "（外+" + hitRes.ext + (hitRes.int > 0 ? "/内+" + hitRes.int : "") + "）夺路挣脱！"));
        } else {
          var modeStr = lethal ? "生死搏杀" : "比武切磋";
          msg =
            "【" + modeStr + "】" + attacker.name + partyNoteA + " 与 " + defender.name + partyNoteB + " 拆招交锋！" +
            winner.name + "以「" + wSkill.name + "」" + tierLabel + "，重创 " + loser.name + " 的" +
            hitRes.part.name + "（外+" + hitRes.ext + (hitRes.int > 0 ? "/内+" + hitRes.int : "") + "）" +
            poisonNote +
            (hitRes.chronicAdded ? ("，致其落下暗疾【" + hitRes.chronicAdded + "】") : "") +
            (winScratch ? ("；" + winner.name + "亦受反震微伤") : "") +
            "。" + aftermathNote + (stealNote ? (" " + stealNote) : "");
        }
        LS.State.addLog("combat", msg, checkTag);
      } else if (playerWatching) {
        // v2.1.4_1 降噪：无关路人之间的普通无死伤切磋不再刷入玩家日志流（仅保留当街缉捕、生死血斗/命案、或玩家同道/至亲名分参与的交手）
        var pRef = sCur.player;
        var isCloseToPlayer = function (npc) {
          if (!npc || !pRef) return false;
          if (npc.partyLeaderId === pRef.id || pRef.partyLeaderId === npc.id) return true;
          var rl = pRef.relLedger && pRef.relLedger[npc.id];
          return !!(rl && /义亲|结义|伴侣|师徒|亲子|义子|义父|生父|生母/.test(rl.title || ""));
        };
        if (isCapture || lethal || willDieNow || isCloseToPlayer(attacker) || isCloseToPlayer(defender)) {
          var watchMsg = isCapture
            ? ("【同格目击】街角突发拿人风波：【" + attacker.name + "】（" + capLabel + "）出手擒拿【" + defender.name + "】，最终【" + winner.name + "】以「" + wSkill.name + "」" + (win ? "将其制伏拿下。" : "拒捕震退对方。"))
            : ("【同格目击】" + (lethal ? "街角突发血斗！" : "同道故交切磋：") +
               "【" + attacker.name + "】与【" + defender.name + "】交手，最终【" + winner.name + "】以「" + wSkill.name + "」" + tierLabel +
               (willDieNow ? ("，【" + loser.name + "】竟当场横死！") : ("，伤及对方" + hitRes.part.name + "。")));
          LS.State.addLog("combat", watchMsg);
        }
      }

      if (hitRes.fatalPending && loser.alive) {
        LS.State.killActor(loser, hitRes.fatalCause || ("与【" + winner.name + "】死斗重创不治"), winner);
      } else if (loser && loser.alive && winner && winner.alive && LS.State.flipScornToRespect) {
        // v2.2.1 正面击败曾轻慢自己之人（或同格旁观轻慢者见识实力），当场清零轻慢并翻转为畏惧（前倨后恭）
        LS.State.flipScornToRespect(loser, winner, Math.min(36, 14 + Math.round(absDiff * 0.45)));
        if (sCur) {
          var myWinPow = this.calcPower(winner);
          var peersWatch = ([sCur.player].concat(sCur.npcs || []));
          for (var pwi = 0; pwi < peersWatch.length; pwi++) {
            var pw = peersWatch[pwi];
            if (!pw || !pw.alive || pw.prison || pw.id === winner.id || pw.id === loser.id) continue;
            if (pw.x === winner.x && pw.y === winner.y && pw.z === winner.z && pw.relLedger && pw.relLedger[winner.id] && (pw.relLedger[winner.id].scorn || 0) >= 18) {
              if (myWinPow >= this.calcPower(pw) * 0.92) {
                LS.State.flipScornToRespect(pw, winner, 16);
              }
            }
          }
        }
      }

      [attacker, defender].forEach(function (ac) {
        if (!ac || !ac.alive || !ac.bookProgress || Math.random() >= 0.08) return;
        var bKeys = Object.keys(ac.bookProgress);
        for (var bi = 0; bi < bKeys.length; bi++) {
          var bm = LS.Data.getManualMeta(bKeys[bi]);
          if (bm && bm.grade <= 3 && bm.factionId && ac.factionId !== bm.factionId && LS.State.getBookPct(ac, bm.id) >= 30) {
            var sFac = LS.State.getFaction(bm.factionId);
            var sLead = sFac ? LS.State.findActor(sFac.leaderId) : null;
            if (sLead && sLead.alive) {
              LS.State.adjustRel(sLead, ac, { hatred: 45, favor: -40 }, "偷学本门绝学");
              if (ac.isPlayer) {
                LS.State.addLog("combat", "【绝学外泄】你在交锋中施展《" + bm.name + "》走漏风声，【" + sFac.name + "】获悉外人偷习镇派绝学，已将你记入刑堂追缴名册！");
              }
              var pRef = ac.birthParentId ? LS.State.findActor(ac.birthParentId) : (ac.adoptedById ? LS.State.findActor(ac.adoptedById) : null);
              if (pRef && pRef.alive && pRef.factionId === bm.factionId && LS.World && LS.World.enforceSectDiscipline) {
                LS.World.enforceSectDiscipline(pRef, "私向派外子嗣偷传镇派《" + bm.name + "》", 2);
              }
            }
            break;
          }
        }
      });

      return {
        win: win,
        diff: diff,
        tier: tierLabel,
        winner: winner,
        loser: loser,
        killed: !loser.alive
      };
    },

    lootVictim: function (looter, victim, silent) {
      if (!looter || !victim) return "";
      var loots = [];
      var vWen = LS.State.getWen(victim);
      var takeWen = Math.min(vWen, Math.max(0, Math.round(vWen * 0.75)));
      if (takeWen > 0) {
        LS.State.payWen(victim, takeWen, false);
        LS.State.addWen(looter, takeWen);
        loots.push(LS.State.fmtWen(takeWen));
      }
      if (victim.cargo) {
        Object.keys(victim.cargo).forEach(function (gid) {
          var entry = victim.cargo[gid];
          if (entry && entry.qty > 0) {
            var gotQty = LS.State.addCargo(looter, gid, entry.qty, 0);
            LS.State.removeCargo(victim, gid, entry.qty);
            var gm = LS.Data.getGoodMeta(gid);
            if (gotQty > 0 && gm) loots.push(gm.name + "×" + gotQty + "担");
          }
        });
      }
      if (victim.manuals && victim.manuals.length > 0 && Math.random() < 0.5) {
        var mName = LS.State.pick(victim.manuals).replace("·残篇", "");
        var meta = LS.Data.getManualMeta(mName);
        if (meta) {
          var lr = LS.State.acquireManual(looter, meta, { initPct: 0, stolen: true });
          loots.push("《" + lr.label + "》");
        }
      }
      if (victim.weaponId && victim.weaponId !== "w_dagger" && Math.random() < 0.55) {
        var wRes = LS.State.tryAutoEquipWeapon(looter, victim.weaponId, victim.weaponName, victim.weaponBonus, { sellIfUnfit: true, legacyTag: victim.weaponLegacyTag || "" });
        if (wRes.equipped || wRes.soldWen > 0) {
          LS.State.equipWeapon(victim, "w_dagger");
          if (wRes.label) loots.push(wRes.label);
        }
      }
      looter.hidden.karma = LS.State.clamp(looter.hidden.karma + 6, 0, 200);
      if (!silent && looter.isPlayer && loots.length) {
        LS.State.addLog("important", "【搜尸夺宝】你从【" + victim.name + "】身上搜出：" + loots.join("、") + "！");
      }
      return loots.join("、");
    }
  });
})(window.LS = window.LS || {});
