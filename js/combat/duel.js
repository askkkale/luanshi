(function (LS) {
  "use strict";

  LS.Combat = LS.Combat || {};

  LS.extend(LS.Combat, {
    // 找出角色最高外功武学ID与等级
    getBestCombatSkill: function (actor) {
      var bestId = "quanzhang";
      var bestLv = -1;
      LS.Data.COMBAT_SKILLS.forEach(function (id) {
        if (actor.skills[id] && actor.skills[id].lv > bestLv) {
          bestLv = actor.skills[id].lv;
          bestId = id;
        }
      });
      return { id: bestId, name: LS.Data.getSkillName(bestId), lv: Math.max(0, bestLv) };
    },

    // 计算当前伤毒战力惩罚（臂伤拖累出招、腿伤与寒毒拖累身法、头躯干重创大幅压制）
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

    // 饥饿三阶判定（0:正常, 1:腹中饥馁1~3日, 2:饥寒交迫4~8日, 3:饿殍濒死>=9日）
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

    // 校验是否满足「主动发起比武切磋」硬门槛（体力>=35、头/躯干伤<40、饥饿未入二阶）
    getSparBlockReason: function (actor) {
      if (!actor || !actor.alive) return "角色已无法行动。";
      if ((actor.starveDays || 0) >= 9) {
        return "你已断粮 " + actor.starveDays + " 日（饿殍濒死），连兵刃都握不稳，无法发起交锋！";
      }
      if ((actor.starveDays || 0) >= 4) {
        return "你已饿肚 " + actor.starveDays + " 日（饥寒交迫），气血虚浮，无法主动找人比武切磋！";
      }
      if ((actor.stamina || 0) < 35) {
        return "精力不济（主动切磋需体力 ≥ 35，当前 " + actor.stamina + "），宜先歇息调养。";
      }
      var w = actor.wounds;
      if (w.head.ext >= 40 || w.head.int >= 40 || w.torso.ext >= 40 || w.torso.int >= 40) {
        return "头胸要害伤势较重（单项 ≥ 40），强行切磋极易崩裂旧创，宜先调治。";
      }
      return "";
    },

    canInitiateSpar: function (actor) {
      return this.getSparBlockReason(actor) === "";
    },

    canInitiateCombat: function (actor) {
      return !!(actor && actor.alive && (actor.starveDays || 0) < 9);
    },

    // EA 综合战力（实体兵甲与对应武艺匹配度 + 耐久 + 重甲身法惩罚 + 饥饿三阶折减乘区）
    calcPower: function (actor) {
      if (!actor) return 5;
      var best = this.getBestCombatSkill(actor);
      var manualBonus = actor.manuals ? Math.min(28, actor.manuals.length * 5) : 0;

      var wMeta = LS.Data.getWeaponMeta(actor.weaponId);
      var wBase = Math.max(actor.weaponBonus || 0, wMeta ? wMeta.power : 0);
      var wSkillLv = (wMeta && actor.skills[wMeta.skill]) ? actor.skills[wMeta.skill].lv : 0;
      var wMatchRatio = (wMeta && (wMeta.skill === best.id || wSkillLv >= 25)) ? 1.0 : 0.65;
      var wDurRatio = (actor.weaponDur !== undefined && actor.weaponDur <= 15) ? 0.5 : 1.0;
      var effWeapon = Math.round(wBase * wMatchRatio * wDurRatio);

      var aMeta = LS.Data.getArmorMeta(actor.armorId);
      var aBase = Math.max(actor.armorBonus || 0, aMeta ? aMeta.def : 0);
      var aDurRatio = (actor.armorDur !== undefined && actor.armorDur <= 15) ? 0.5 : 1.0;
      var effArmor = Math.round(aBase * aDurRatio);
      var agiPen = aMeta ? (aMeta.agiPen || 0) : 0;

      var raw =
        best.lv * 1.05 +
        actor.skills.neigong.lv * 0.65 +
        Math.max(0, actor.skills.qinggong.lv - agiPen) * 0.3 +
        actor.skills.huti.lv * 0.28 +
        actor.skills.jueji.lv * 0.25 +
        (actor.attrs.str + Math.max(5, actor.attrs.agi - Math.round(agiPen * 0.5))) * 0.36 +
        effWeapon +
        effArmor +
        manualBonus -
        this.calcWoundPoisonPenalty(actor);
      var hungerMult = this.getHungerPowerMult(actor);
      var res = Math.max(4, Math.round(Math.max(4, raw) * hungerMult));
      if (LS.State.isChild(actor)) res = Math.min(res, 28);
      return res;
    },

    // 发现角色身上自带的毒属性（来自所习毒功、随身涂毒兵器或高毒术）
    getAttackPoisonType: function (actor) {
      if (actor.weaponPoison) return actor.weaponPoison;
      if (actor.manuals && actor.manuals.length) {
        for (var i = 0; i < actor.manuals.length; i++) {
          var clean = actor.manuals[i].replace("·残篇", "");
          var meta = LS.Data.getManualMeta(clean);
          if (meta && meta.poison) return meta.poison;
        }
      }
      if (actor.skills.dushu && actor.skills.dushu.lv >= 45 && Math.random() < 0.45) {
        return LS.State.pick(LS.Data.POISONS).id;
      }
      return null;
    },

    // 施加部位伤势，并判定重创是否衍生五官/脏腑/经脉暗疾，或伤重毙命
    inflictWound: function (victim, partObj, extAdd, intAdd, attacker) {
      if (!victim || !victim.alive) return { chronicAdded: "", killed: false };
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
            return { part: part, ext: 0, int: 0, chronicAdded: chronicAdded, killed: false };
          }
        }
        var cause = attacker
          ? ("与【" + attacker.name + "】死斗，" + part.name + "重创不治")
          : (part.name + "伤势崩裂身亡");
        LS.State.killActor(victim, cause, attacker || null);
        return { part: part, ext: finalExt, int: finalInt, chronicAdded: chronicAdded, killed: true };
      }

      return { part: part, ext: finalExt, int: finalInt, chronicAdded: chronicAdded, killed: false };
    },

    // =========================================================================
    // EA 核心比大小对决结算
    // =========================================================================
    resolveDuel: function (attacker, defender, lethal, silentNpcDuel) {
      if (!attacker || !defender || !attacker.alive || !defender.alive) {
        return { win: false, diff: 0 };
      }

      if (!lethal && !this.canInitiateSpar(attacker)) {
        if (attacker.isPlayer && !silentNpcDuel) {
          LS.State.addLog("normal", this.getSparBlockReason(attacker));
        }
        return { win: false, diff: 0, blocked: true };
      }

      [attacker, defender].forEach(function (ac) {
        if (ac.poisons.stagnant >= 15) {
          var backfire = Math.max(3, Math.round(ac.poisons.stagnant * 0.28));
          ac.wounds.torso.int = LS.State.clamp(ac.wounds.torso.int + backfire, 0, 120);
          if (ac.isPlayer && !silentNpcDuel) {
            LS.State.addLog("combat", "【郁毒反噬】你强提真气迎敌，体内郁毒冲撞经脉，躯干内伤 +" + backfire + "！");
          }
        }
      });

      var baseA = this.calcPower(attacker);
      var baseB = this.calcPower(defender);
      var sGuard = LS.State.current;
      var partyNoteA = "";
      var partyNoteB = "";
      if (lethal && sGuard) {
        var teamA = LS.State.getPartyMembers(attacker, true).filter(function (m) {
          return m.id !== attacker.id && m.id !== defender.id && m.alive && !LS.State.isChild(m) && m.x === attacker.x && m.y === attacker.y;
        });
        if (teamA.length > 0) {
          var addA = 0;
          teamA.forEach(function (m) { addA += Math.round(LS.Combat.calcPower(m) * 0.42); });
          baseA += addA;
          partyNoteA = "（同道" + teamA.map(function (m) { return m.name; }).join("、") + "并肩助战）";
        }
        var teamB = LS.State.getPartyMembers(defender, true).filter(function (m) {
          return m.id !== defender.id && m.id !== attacker.id && m.alive && !LS.State.isChild(m) && m.x === defender.x && m.y === defender.y;
        });
        if (teamB.length > 0) {
          var addB = 0;
          teamB.forEach(function (m) { addB += Math.round(LS.Combat.calcPower(m) * 0.42); });
          baseB += addB;
          partyNoteB = "（同道" + teamB.map(function (m) { return m.name; }).join("、") + "挺身护阵）";
        }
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
      var winWeapon = LS.Data.getWeaponMeta(winner.weaponId);
      if (winWeapon && winWeapon.style === "blunt") {
        loseInt += 5;
        loseExt = Math.max(4, loseExt - 3);
      } else if (winWeapon && winWeapon.style === "sharp") {
        loseExt += 3;
      }
      if (!lethal) {
        loseExt = Math.round(loseExt * 0.65);
        loseInt = Math.round(loseInt * 0.6);
      }
      if (attacker.weaponDur !== undefined) attacker.weaponDur = Math.max(0, attacker.weaponDur - (lethal ? 4 : 1));
      if (defender.armorDur !== undefined) defender.armorDur = Math.max(0, defender.armorDur - (lethal ? 4 : 1));

      var hitRes = this.inflictWound(loser, null, loseExt, loseInt, lethal ? winner : null);
      var winScratch = null;
      if (absDiff < 14 && winner.alive) {
        winScratch = this.inflictWound(winner, null, LS.State.randInt(4, 10), LS.State.randInt(0, 5), null);
      }

      var poisonNote = "";
      var pType = this.getAttackPoisonType(winner);
      if (pType && loser.alive) {
        var pMeta = LS.Data.POISONS.filter(function (x) { return x.id === pType; })[0];
        var pDose = LS.State.randInt(8, 18) + Math.round((winner.skills.dushu ? winner.skills.dushu.lv : 0) * 0.15);
        loser.poisons[pType] = LS.State.clamp((loser.poisons[pType] || 0) + pDose, 0, 100);
        poisonNote = "，掌兵淬毒渗入【" + (pMeta ? pMeta.name : pType) + " +" + pDose + "】";
      }

      attacker.stamina = Math.max(0, attacker.stamina - 18);
      defender.stamina = Math.max(0, defender.stamina - 14);
      if (this.getHungerStage(attacker) === 3) attacker.stamina = Math.min(15, attacker.stamina);
      if (this.getHungerStage(defender) === 3) defender.stamina = Math.min(15, defender.stamina);

      var wTotalApt = LS.State.getTotalAptitude(winner, wSkill.id);
      var lTotalApt = LS.State.getTotalAptitude(loser, lSkill.id);
      LS.State.gainSkillExp(winner, wSkill.id, Math.round(wTotalApt * (lethal ? 0.65 : 0.45)));
      if (loser.alive) LS.State.gainSkillExp(loser, lSkill.id, Math.round(lTotalApt * 0.35));

      var selfCombat = this;
      [attacker, defender].forEach(function (ac) {
        var opp = ac === attacker ? defender : attacker;
        if (!ac || !ac.alive || !ac.bookProgress) return;
        var myPow = selfCombat.calcPower(ac);
        var oppPow = selfCombat.calcPower(opp);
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

      if (lethal) {
        LS.State.adjustRel(loser, winner, { hatred: 42, fear: absDiff >= 30 ? 25 : 10 });
        LS.State.adjustRel(winner, loser, { hatred: 12 });
      } else {
        var armHurt = hitRes.ext + hitRes.int >= 24;
        LS.State.adjustRel(loser, winner, { favor: armHurt ? -8 : 5, fear: absDiff >= 30 ? 12 : 3, hatred: armHurt ? 10 : 0 });
        LS.State.adjustRel(winner, loser, { favor: 4 });
      }

      var stealNote = "";
      [attacker, defender].forEach(function (observer) {
        var opp = observer === attacker ? defender : attacker;
        if (!observer.alive || !opp.manuals || !opp.manuals.length) return;
        var stealChance = (observer.attrs.int - 52) * 0.008 + (observer.hidden.luck - 50) * 0.003;
        if (observer.hidden.discipline <= 45) stealChance += 0.04;
        if (stealChance > 0.04 && Math.random() < stealChance) {
          var targetMName = LS.State.pick(opp.manuals).replace("·残篇", "");
          var mMeta = LS.Data.getManualMeta(targetMName);
          if (mMeta && observer.manuals.indexOf(mMeta.name) === -1 && observer.manuals.indexOf(mMeta.name + "·残篇") === -1) {
            var lr = LS.State.learnManual(observer, mMeta, true);
            observer.infamy += 3;
            LS.State.adjustRel(opp, observer, { hatred: 28, favor: -25 });
            LS.State.recordLife(observer, "交锋之际临阵偷学【" + opp.name + "】的《" + lr.label + "》", { explore: 3, kindness: -2 }, true);
            if (observer.isPlayer || opp.isPlayer) {
              stealNote = "【临阵偷师】" + observer.name + "目光如电，竟从招式拆解中偷学得《" + lr.label + "》！";
            }
          }
        }
      });

      var aftermathNote = "";
      if (lethal && loser.alive && absDiff >= 34) {
        var ruthless = winner.hidden.kindness <= 26 || winner.stance === "唯我" || winner.poisons.illusion >= 30;
        if (ruthless && (!loser.isPlayer || absDiff >= 48)) {
          var lootStr = this.lootVictim(winner, loser, true);
          LS.State.killActor(loser, "败于【" + winner.name + "】之手，遭痛下杀手斩杀", winner);
          winner.infamy += 12;
          aftermathNote = " " + winner.name + "眼神阴鸷不留活口，当场结果性命" + (lootStr ? ("并搜尸夺走" + lootStr) : "") + "！";
        } else if (winner.hidden.kindness <= 40 && loser.manuals.length > 0 && Math.random() < 0.45) {
          var tort = this.tortureForManual(winner, loser, true);
          if (tort) aftermathNote = " " + tort;
        }
      } else if (lethal && !loser.alive) {
        var corpseLoot = this.lootVictim(winner, loser, true);
        if (corpseLoot) aftermathNote = " 战后自尸身搜得" + corpseLoot + "。";
      }

      var sCur = LS.State.current;
      var playerWatching =
        sCur && sCur.player && sCur.player.alive &&
        !attacker.isPlayer && !defender.isPlayer &&
        sCur.player.x === attacker.x && sCur.player.y === attacker.y && sCur.player.z === attacker.z;

      if (!silentNpcDuel && (attacker.isPlayer || defender.isPlayer)) {
        var modeStr = lethal ? "生死搏杀" : "比武切磋";
        var checkTag = "[" + wSkill.name + " vs " + lSkill.name + "：" + (attacker === winner ? "胜" : "败") + "·" + tierLabel + "]";
        var msg =
          "【" + modeStr + "】" + attacker.name + partyNoteA + " 与 " + defender.name + partyNoteB + " 拆招交锋！" +
          winner.name + "以「" + wSkill.name + "」" + tierLabel + "，重创 " + loser.name + " 的" +
          hitRes.part.name + "（外+" + hitRes.ext + (hitRes.int > 0 ? "/内+" + hitRes.int : "") + "）" +
          poisonNote +
          (hitRes.chronicAdded ? ("，致其落下暗疾【" + hitRes.chronicAdded + "】") : "") +
          (winScratch ? ("；" + winner.name + "亦受反震微伤") : "") +
          "。" + aftermathNote + (stealNote ? (" " + stealNote) : "");
        LS.State.addLog("combat", msg, checkTag);
      } else if (playerWatching) {
        var watchMsg =
          "【同格目击】" + (lethal ? "街角突发血斗！" : "不远处有人切磋过招：") +
          "【" + attacker.name + "】与【" + defender.name + "】交手，最终【" + winner.name + "】以「" + wSkill.name + "」" + tierLabel +
          (!loser.alive ? ("，【" + loser.name + "】竟当场横死！") : ("，伤及对方" + hitRes.part.name + "。"));
        LS.State.addLog("combat", watchMsg);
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

    // 杀人摸尸 / 打晕搜刮（含搜刮随身铜钱纹银、货担物资与秘籍）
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
      if ((victim.weaponBonus || 0) > (looter.weaponBonus || 0) && victim.weaponId && victim.weaponId !== "w_dagger" && Math.random() < 0.45) {
        LS.State.equipWeapon(looter, victim.weaponId, victim.weaponName, victim.weaponBonus);
        LS.State.equipWeapon(victim, "w_dagger");
        loots.push("兵刃【" + looter.weaponName + "】");
      }
      looter.hidden.karma = LS.State.clamp(looter.hidden.karma + 6, 0, 200);
      if (!silent && looter.isPlayer && loots.length) {
        LS.State.addLog("important", "【搜尸夺宝】你从【" + victim.name + "】身上搜出：" + loots.join("、") + "！");
      }
      return loots.join("、");
    }
  });
})(window.LS = window.LS || {});
