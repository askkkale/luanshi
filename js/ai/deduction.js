(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};

  LS.extend(LS.Events, {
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
    getBestStealableManualInfo: function (target, viewer, preSpec) {
      if (!target || !target.bookProgress) return { grade: 0, valueWen: 0, fitMult: 0, effVal: 0 };
      var keys = Object.keys(target.bookProgress);
      if (!keys.length) return { grade: 0, valueWen: 0, fitMult: 0, effVal: 0 };
      var gradeValMap = { 1: 140000, 2: 85000, 3: 46000, 4: 22000, 5: 10500, 6: 4800, 7: 2200, 8: 850, 9: 350 };
      var vSpec = preSpec || null;
      var isCivilian = !!(viewer && (viewer.roleTag === "四方行商" || viewer.roleTag === "坐堂名医" || viewer.roleTag === "铸兵名匠"));
      var best = { grade: 0, valueWen: 0, fitMult: 0, effVal: 0 };
      var vbp = viewer && viewer.bookProgress;
      var vBestBySk = null;
      for (var i = 0; i < keys.length; i++) {
        var m = LS.Data.getManualMeta(keys[i]);
        if (!m || (vbp && vbp[m.id])) continue;
        if (!vSpec) {
          vSpec = (viewer && this.pickSpecializedMartialPool) ? this.pickSpecializedMartialPool(viewer) : { main: "quanzhang", sub: "qinggong" };
        }
        if (!vBestBySk) {
          vBestBySk = {};
          if (vbp) {
            var vks = Object.keys(vbp);
            for (var j = 0; j < vks.length; j++) {
              var vm = LS.Data.getManualMeta(vks[j]);
              if (vm && (!vBestBySk[vm.skill] || vm.grade < vBestBySk[vm.skill])) {
                vBestBySk[vm.skill] = vm.grade;
              }
            }
          }
        }
        var baseVal = gradeValMap[m.grade] || (m.price || 600);
        var viewerBestG = vBestBySk[m.skill] || 10;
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
      // v2.2.1 取消玩家在职时的 0/1 道德空气墙，让明面排程之外的 S_auto 余暇自走自然涌现善举、闲趣与手痒小恶；同时用审慎度压住商埠有饭碗者无脑当街拔刀生死劫道
      var playerLockedLegal = false;
      // v2.1.5_4 消除治安 turfDet 与身份包袱 statusBag 在 skipW 分母与 turfOpenM/turfCovertM 分子中的双重重复扣账
      var skipW = 24 * (0.55 + 0.55 * prof.d) * (0.65 + 0.50 * (prof.loneBias || 1)) * (0.65 + 0.45 * (prof.steadyBias || 1)) *
        (0.70 + 0.40 * (prof.calmBias || 1)) * (1 + turfDet / 280);
      pool.push({ act: "skip", target: null, w: skipW, cat: "skip" });

      // 同格若存在挨饿孤童且自身散钱宽裕，纳入「一饭之恩」零和接济候选（孩童绝不进入攻击/偷窃池）
      if (myCash >= 260) {
        var hungryKids = (peers || []).filter(function (k) {
          return k && k.alive && !k.prison && LS.State.isChild(k) && ((k.starveDays || 0) >= 1 || LS.State.getTotalWen(k) < 48);
        });
        if (hungryKids.length > 0) {
          var kidPick = LS.State.pick(hungryKids);
          var mealKidW = 8.2 * prof.goodBias * (0.65 + 0.35 * prof.socBias) * getCdM(kidPick.id, "one_meal");
          pool.push({ act: "one_meal", target: kidPick, w: mealKidW, cat: "pos" });
        }
      }

      var peerNorm = 1 / Math.max(1, Math.pow(sample.length, 0.65));
      var crimePeerNorm = 1 / Math.max(1, Math.pow(sample.length, 0.85));
      var actorStealSpec = null;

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
        if (!actorStealSpec && target.bookProgress && self.pickSpecializedMartialPool) {
          actorStealSpec = self.pickSpecializedMartialPool(actor);
        }
        var bookInfo = self.getBestStealableManualInfo(target, actor, actorStealSpec);
        var bestStealGrade = bookInfo.grade;
        var hasBook = bestStealGrade > 0;
        var sameShop = !!(actor.jobSlotId && actor.jobSlotId === target.jobSlotId);
        var peerColleague = sameShop || self.hasSameCityShopRivalry(actor, target) ||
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

        // v2.2.1 五项市井善举（悬壶义诊 / 百工搭手 / 美言解围 / 喝止欺凌 / 一饭之恩）
        if (hatred < 22 && actor.skills.yishu && actor.skills.yishu.lv >= 16 && (tWounds >= 14 || tPoisons >= 10)) {
          var clinW = 8.4 * prof.goodBias * (0.60 + 0.45 * prof.orderBias) * (1 + actor.skills.yishu.lv / 80) *
            getCdM(target.id, "charity_clinic") * peerNorm;
          pool.push({ act: "charity_clinic", target: target, w: clinW, cat: "pos" });
        }
        if (hatred < 20 && (
          ((actor.skills.duanzao.lv >= 16 || actor.skills.qiaogong.lv >= 16) && ((target.weaponDur || 100) < 88 || (target.armorDur || 100) < 88)) ||
          ((actor.skills.suanchou && actor.skills.suanchou.lv >= 16) && LS.State.getLiteracyPct(target) < 22)
        )) {
          var crAstW = 6.2 * prof.goodBias * prof.socBias * colleagueBondM * getCdM(target.id, "craft_assist") * peerNorm;
          pool.push({ act: "craft_assist", target: target, w: crAstW, cat: "pos" });
        }
        if (hatred < 15 && (favor >= 14 || sameShop || sameSect) && (target.jobSlotId || target.factionId)) {
          var prPeerW = 5.4 * prof.goodBias * prof.socBias * colleagueBondM * getCdM(target.id, "praise_peer") * peerNorm;
          pool.push({ act: "praise_peer", target: target, w: prPeerW, cat: "pos" });
        }
        if (hatred < 20 && (tCangue || (tWounds >= 24 && tTotalWen < 200))) {
          var stBulW = 7.6 * prof.goodBias * (0.55 + 0.45 * prof.orderBias) * (0.7 + 0.3 * prof.emoMult) *
            getCdM(target.id, "stop_bully") * peerNorm;
          pool.push({ act: "stop_bully", target: target, w: stBulW, cat: "pos" });
        }
        if (hatred < 18 && myCash >= 260 && ((target.starveDays || 0) >= 1 || tTotalWen < 48)) {
          var mealW = 7.8 * prof.goodBias * (0.6 + 0.4 * prof.socBias) * getCdM(target.id, "one_meal") * peerNorm;
          pool.push({ act: "one_meal", target: target, w: mealW, cat: "pos" });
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
          var tPartyLead = LS.State.getPartyLeader(target);
          var deepBondOk = (grace >= 8 || (theirRel.grace || 0) >= 8 || sameSect || (actorPartyLead && tPartyLead && actorPartyLead.id === tPartyLead.id));
          if (favor >= 62 && (theirRel.favor || 0) >= 54 && deepBondOk && hatred < 15 && (theirRel.hatred || 0) < 15 && !myRel.title && !theirRel.title) {
            var swA = LS.State.countLivingSworn ? LS.State.countLivingSworn(actor) : 0;
            var swB = LS.State.countLivingSworn ? LS.State.countLivingSworn(target) : 0;
            var swDamp = 1 / (Math.pow(1 + swA, 2.1) * Math.pow(1 + swB, 2.1));
            var swW = 5.2 * prof.goodBias * prof.socBias * affM * swDamp * getCdM(target.id, "npc_sworn") * peerNorm;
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
        var sameShopRival = false;
        if (sameShop && myJobInd && LS.Industry && LS.Industry.getActorPostType) {
          var myPt = LS.Industry.getActorPostType(actor, myJobInd);
          var tgPt = LS.Industry.getActorPostType(target, myJobInd);
          sameShopRival = ((myPt === "apprentice" || myPt === "laborer") && (tgPt === "apprentice" || tgPt === "staff" || tgPt === "accountant" || tgPt === "guard")) ||
            ((myPt === "staff" || myPt === "accountant") && tgPt === "manager");
        }

        // v2.2.1 同格照面自然滋生五维单向暗恶意（觊觎/嫉恨/猜忌/轻慢）
        if (LS.State.nurtureCoPresentMalice) {
          LS.State.nurtureCoPresentMalice(actor, target, {
            hasBook: hasBook,
            bestStealGrade: bestStealGrade,
            sameShopRival: sameShopRival,
            sectRival: sectRival,
            peerColleague: peerColleague,
            myPow: myPow,
            oppPow: oppPow
          });
        }
        var myCovet = myRel.covet || 0;
        var myEnvy = myRel.envy || 0;
        var mySusp = myRel.suspicion || 0;
        var myScorn = myRel.scorn || 0;
        var myLev = myRel.leverage || 0;

        var revDrive = hatred >= 18
          ? ((0.42 + Math.pow(hatred / 25, 1.58)) * (0.72 + 0.48 * (prof.sensBias || 1)))
          : (0.008 + hatred * 0.009);
        var baseRivDrive = sectRival
          ? (0.68 * prof.expBias * (0.65 + 0.45 * (prof.sensBias || 1)))
          : (sameShopRival
            ? (0.44 * prof.expBias * (0.55 + 0.45 * prof.greedBias) * (0.65 + 0.45 * (prof.sensBias || 1)))
            : (peerColleague ? (0.20 * prof.greedBias * (0.65 + 0.45 * (prof.sensBias || 1))) : 0.008));
        var rivDrive = baseRivDrive + (myEnvy > 0 ? (myEnvy * 0.014 * (0.65 + 0.45 * (prof.sensBias || 1))) : 0);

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

        var covetBoost = 1 + myCovet / 42;
        var openGreedDrive = Math.max(0.006, cashGreedDrive * covetBoost, (hasBook && bestStealGrade <= 5) ? bookGreedDrive * covetBoost * 0.45 : bookGreedDrive * 0.08);
        var greedDrive = Math.max(0.006, cashGreedDrive * covetBoost, bookGreedDrive * covetBoost * 0.88);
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
        if (tCangue && !playerLockedLegal && (hatred >= 20 || myEnvy >= 20 || myScorn >= 20 || sectRival || peerColleague)) {
          var mockW = 8.5 * Math.max(revDrive, rivDrive, myScorn * 0.015) * prof.evilBias * (0.65 + 0.55 * (prof.sensBias || 1)) * moralResist * bondResist *
            getCdM(target.id, "cangue_mock") * crimePeerNorm;
          pool.push({ act: "cangue_mock", target: target, w: mockW, cat: "scheme" });
        }

        // 1B) 捏把柄私下敲诈封口费（leverage >= 18）与恃强欺生敲诈（scorn >= 20）
        if (myLev >= 18) {
          var levW = 9.2 * (0.45 + myLev / 45) * prof.greedBias * (0.45 + 0.65 * prof.evilBias) * bondResist *
            getCdM(target.id, "leverage_blackmail") * crimePeerNorm;
          pool.push({ act: "leverage_blackmail", target: target, w: levW, cat: "scheme" });
        }
        if (myScorn >= 20 && myTeamPow >= oppTeamPow * 1.15) {
          var scBulW = 7.4 * (0.35 + myScorn / 50) * prof.evilBias * prof.chaosBias * moralResist * bondResist *
            getCdM(target.id, "scorn_bully") * crimePeerNorm;
          pool.push({ act: "scorn_bully", target: target, w: scBulW, cat: "scheme" });
        }

        // 2) 明火执仗（v2.2.1 商埠闹市有稳当饭碗且非绝境/非血仇者叠加悟性定力审慎阻尼，恶念优先分流向暗窃进谗而非当街拔刀送死）
        if (LS.Combat.canInitiateCombat(actor) && (!playerLockedLegal || hatred >= 45)) {
          var openMotive = (revDrive >= openGreedDrive) ? "revenge" : "greed";
          var openHeatM = (hatred >= 65) ? 0.72 : heatCrimeDamp;
          var urbanSettledDamp = (t.hasMarket && z === 0 && hasSteadyLivelihood && !inDesperation && hatred < 48)
            ? LS.State.clamp(0.24 * (1.25 - prudence / 108), 0.025, 0.25)
            : 1.0;
          var openW = 13.5 * hostileDrive * viciousUseBias * ruleUseBias * prof.emoMult *
            moralResist * bondResist * turfOpenM * openPowM * vulnM * openHeatM * urbanSettledDamp *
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

          if (validPeers.length >= 2 && (hatred >= 15 || myEnvy >= 16 || mySusp >= 22 || sectRival || peerColleague)) {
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
      if (act === "charity_clinic") {
        return LS.Events.Economy.charityClinic(actor, target);
      }
      if (act === "craft_assist") {
        return LS.Events.Economy.craftAssistPeer(actor, target);
      }
      if (act === "praise_peer") {
        return LS.Events.Economy.praiseToBoss(actor, target);
      }
      if (act === "stop_bully") {
        return LS.Events.Economy.stopStreetBully(actor, target);
      }
      if (act === "one_meal") {
        return LS.Events.Economy.oneMealGrace(actor, target);
      }
      if (act === "leverage_blackmail") {
        return LS.Events.Economy.blackmailByLeverage(actor, target);
      }
      if (act === "scorn_bully") {
        return LS.Events.Economy.scornBullyExtort(actor, target);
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
