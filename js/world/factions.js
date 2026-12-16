(function (LS) {
  "use strict";

  LS.World = LS.World || {};

  LS.extend(LS.World, {
    // =========================================================================
    // 正道门规惩戒（偷窃、盗墓、滥杀、采花败露 -> 扣贡献 / 逐出山门 / 刑堂追杀）
    // =========================================================================
    enforceSectDiscipline: function (actor, reason, severity) {
      if (!actor || !actor.factionId) return;
      var fac = LS.State.getFaction(actor.factionId);
      if (!fac || !fac.righteous) return;
      var sev = severity || 1;
      var dropContrib = sev >= 2 ? 120 : 45;
      actor.contrib = Math.max(0, (actor.contrib || 0) - dropContrib);
      actor.merit = Math.max(0, (actor.merit || 0) - dropContrib);
      actor.fame = Math.max(0, (actor.fame || 0) - sev * 15);
      actor.infamy = (actor.infamy || 0) + sev * 12;

      var expel = (sev >= 2 && actor.hidden.karma >= 45) || (actor.hidden.karma >= 85);
      if (fac.leaderId === actor.id) {
        if (actor.hidden.karma >= 100) {
          fac.leaderId = null;
          actor.factionId = null;
          actor.rankLv = -1;
          actor.rank = "被黜叛徒";
          actor.bounty = Math.min(200, (actor.bounty || 0) + 25);
          LS.State.addLog("world", "【清理门户】【" + fac.name + "】掌权者【" + actor.name + "】因「" + reason + "」恶行败露，遭本门长老会联名废黜逐出！");
          this.electFactionLeader(fac, "前任掌门恶行败露遭废黜");
        }
        return;
      }

      if (expel) {
        actor.factionId = null;
        actor.rankLv = -1;
        actor.rank = "被逐弃徒";
        actor.bounty = Math.min(200, (actor.bounty || 0) + 12);
        var leader = LS.State.findActor(fac.leaderId);
        if (leader && leader.alive) LS.State.adjustRel(leader, actor, { hatred: 55, favor: -60 }, "叛徒");
        LS.State.recordLife(actor, "因「" + reason + "」触犯门规，被【" + fac.name + "】革职逐出山门", { social: -6 }, true);
        if (actor.isPlayer) {
          LS.State.addLog("combat", "【门规逐出】你因「" + reason + "」事发，【" + fac.name + "】刑堂当众将你革籍逐出山门，并悬赏缉拿！");
        }
      } else if (actor.isPlayer) {
        LS.State.addLog("combat", "【门规惩戒】你因「" + reason + "」走漏风声，遭【" + fac.name + "】刑堂记过重罚（贡献 -" + dropContrib + "，再犯必逐）！");
      }
    },

    // =========================================================================
    // 月度双轨结算：江湖门派停发银两死工资（走贡献度），洛州镇守府保留30日备荒后发铜钱军饷
    // =========================================================================
    runMonthlyEconomy: function () {
      var s = LS.State.current;
      var allActors = [s.player].concat(s.npcs);

      var facCounts = {};
      allActors.forEach(function (a) {
        if (a && a.alive && a.factionId) {
          facCounts[a.factionId] = (facCounts[a.factionId] || 0) + 1;
        }
      });

      allActors.forEach(function (a) {
        if (!a || !a.alive) return;
        LS.State.pruneRelLedger(a);
        if (LS.State.isChild(a)) {
          a.monthDutyDays = 0;
          return;
        }

        var salaryWen = 0;
        var dutyDone = a.monthDutyDays || 0;
        var quota = LS.State.getDutyQuota(a);
        if (a.factionId && a.rankLv >= 0) {
          var fac = LS.State.getFaction(a.factionId);
          if (fac && fac.line === "court") {
            var rankTable = LS.Data.RANKS.court;
            var rMeta = rankTable[LS.State.clamp(a.rankLv, 0, rankTable.length - 1)];
            var reserveWen = (facCounts[fac.id] || 15) * 12 * 30;
            var curTreasury = LS.State.getFactionTotalWen(fac);
            if (quota > 0 && dutyDone === 0 && fac.leaderId !== a.id) {
              if (a.isPlayer) {
                LS.State.addLog("normal", "【考勤停饷】你上月未替【" + fac.name + "】当差一日，军需官停发本月军饷。");
              }
            } else if (curTreasury - rMeta.pay >= reserveWen && LS.State.payFactionWen(fac, rMeta.pay)) {
              salaryWen = rMeta.pay;
              LS.State.addWen(a, salaryWen);
            } else if (curTreasury > reserveWen) {
              var halfPay = Math.round(rMeta.pay * 0.5);
              if (LS.State.payFactionWen(fac, halfPay)) {
                salaryWen = halfPay;
                LS.State.addWen(a, halfPay);
              }
            } else if (a.isPlayer) {
              LS.State.addLog("combat", "【州库吃紧】【" + fac.name + "】须优先留存军营口粮备荒，本月暂欠军饷（折记军功 +10）！");
              a.contrib = (a.contrib || 0) + 10;
              a.merit = (a.merit || 0) + 10;
            }
          }
        }
        a.monthDutyDays = 0;

        var troopWen = a.troops > 0 ? a.troops * 600 : 0;
        var gearWen = Math.round(((a.weaponBonus || 0) + (a.armorBonus || 0)) * 5);
        var needWen = troopWen + gearWen;

        if (LS.State.payWen(a, needWen, true)) {
          if (a.isPlayer && (salaryWen > 0 || troopWen > 0 || gearWen >= 60)) {
            LS.State.addLog(
              "normal",
              "【月度账目】" +
              (salaryWen > 0 ? ("上月当差 " + dutyDone + " 日，领势力月俸 +" + LS.State.fmtWen(salaryWen) + "；") : "") +
              "兵甲油石保养耗 " + LS.State.fmtWen(gearWen) +
              (troopWen > 0 ? ("，发放部曲月饷 " + LS.State.fmtWen(troopWen)) : "") + "。"
            );
          }
        } else if (a.troops > 0) {
          LS.State.addWen(a, -999999);
          var rebelDmg = LS.State.randInt(10, 24);
          a.wounds.torso.ext += rebelDmg;
          a.troops = Math.floor(a.troops * 0.3);
          if (a.isPlayer) {
            LS.State.addLog("combat", "【欠饷哗变】无力发放部曲月饷，帐下私兵哄抢哗变，打伤你的躯干（外伤+" + rebelDmg + "）后溃散大半！");
          }
        }
      });
    },

    // =========================================================================
    // 乱世势力演进（篡位夺权、欠饷兵变、招安入朝、失势落草、天灾轮转）
    // =========================================================================
    electFactionLeader: function (fac, reasonStr) {
      var s = LS.State.current;
      var members = [];
      if (s.player.alive && s.player.factionId === fac.id) members.push(s.player);
      s.npcs.forEach(function (n) {
        if (n.alive && n.factionId === fac.id) members.push(n);
      });

      if (members.length === 0) {
        var freshLeader = LS.State.createActor("npc_" + (++s.npcSeq), LS.State.randInt(30, 50), false, "elder");
        freshLeader.factionId = fac.id;
        freshLeader.x = fac.x; freshLeader.y = fac.y; freshLeader.z = fac.z;
        s.npcs.push(freshLeader);
        members.push(freshLeader);
      }

      members.sort(function (a, b) {
        var scoreA = LS.Combat.calcPower(a) + a.skills.tongyu.lv * 0.8 + a.merit * 0.25;
        var scoreB = LS.Combat.calcPower(b) + b.skills.tongyu.lv * 0.8 + b.merit * 0.25;
        return scoreB - scoreA;
      });

      var winner = members[0];
      var topLv = fac.isHQ ? 5 : (fac.maxRankLv || 3);
      fac.leaderId = winner.id;
      winner.rankLv = topLv;
      winner.rank = LS.Data.getRankTitle(fac, topLv);
      LS.State.recordLife(winner, "接掌【" + fac.name + "】成为" + winner.rank, { discipline: 4, social: 5 }, true);
      LS.State.addLog("world", "【势力更迭】" + reasonStr + "，【" + winner.name + "】凭实力与威望接掌【" + fac.name + "】，位登" + winner.rank + "！");
    },

    getRankSlotInfo: function (fac, lv) {
      var s = LS.State.current;
      var capTable = fac.line === "court" ? LS.Data.RANK_CAPS.court : (fac.isHQ ? LS.Data.RANK_CAPS.hq : LS.Data.RANK_CAPS.branch);
      var cap = capTable[lv] !== undefined ? capTable[lv] : 99;
      var holders = [];
      if (s) {
        var all = [s.player].concat(s.npcs);
        all.forEach(function (a) {
          if (a && a.alive && a.factionId === fac.id && a.rankLv === lv && !a.isInspector) holders.push(a);
        });
      }
      return { cap: cap, holders: holders };
    },

    spawnBranchInspector: function (fac) {
      var s = LS.State.current;
      if (!s || !fac || fac.isHQ) return;
      s.npcSeq = (s.npcSeq || 400) + 1;
      var ins = LS.State.createActor("npc_" + s.npcSeq, LS.State.randInt(42, 62), false, "inspector");
      ins.factionId = fac.id;
      ins.rankLv = 4;
      ins.rank = fac.name.split("·")[0] + "·总坛巡察长老";
      ins.roleTag = "总坛巡察使";
      ins.isInspector = true;
      ins.leaveTick = s.tick + 15;
      ins.x = fac.x; ins.y = fac.y; ins.z = fac.z;
      var highManuals = LS.Data.MANUALS.filter(function (m) { return m.factionId === fac.id && m.grade <= 3 && m.grade >= 2; });
      highManuals.forEach(function (hm) {
        LS.State.acquireManual(ins, hm, { initPct: LS.State.randInt(80, 100) });
      });
      fac.inspectorNpcId = ins.id;
      s.npcs.push(ins);
      LS.State.addLog("world", "【总坛巡察】【" + fac.name + "】迎来外州总坛巡察长老【" + ins.name + "】下州视察半月（15日），分舵核心弟子可趁机求教三品以上真传！");
    },

    evolveFactionsMonthly: function () {
      var self = this;
      var s = LS.State.current;

      Object.keys(s.nodes).forEach(function (k) {
        if (s.nodes[k].disasterMonths > 0) {
          s.nodes[k].disasterMonths -= 1;
          if (s.nodes[k].disasterMonths <= 0) {
            delete s.nodes[k].disasterId;
            delete s.nodes[k].disasterMonths;
          }
        }
      });
      if (Math.random() < 0.30) {
        var dx = LS.State.randInt(-6, 6);
        var dy = LS.State.randInt(-6, 6);
        var dis = LS.State.pick(LS.Data.DISASTERS);
        var nd = this.getSparseNode(dx, dy, 0, true);
        nd.disasterId = dis.id;
        nd.disasterMonths = LS.State.randInt(2, 5);
        LS.State.addLog("world", "【天灾兵祸】坐标 (" + dx + "," + dy + ",0) 一带爆发【" + dis.name + "】：" + dis.desc + "。");
      }

      var totalHouseholds = 0;
      var avgSecurity = 0;
      var lmKeys = Object.keys(LS.Data.LANDMARKS);
      var govFac = LS.State.getFaction("gov_luozhou");
      var govLeader = govFac ? LS.State.findActor(govFac.leaderId) : null;
      var isGreedyGov = govLeader && govLeader.hidden && (govLeader.hidden.greed || 50) >= 65 && govLeader.hidden.kindness < 35;
      var isKindGov = govLeader && govLeader.hidden && govLeader.hidden.kindness >= 65;

      lmKeys.forEach(function (xy) {
        var nd = self.getSparseNode(Number(xy.split(",")[0]), Number(xy.split(",")[1]), 0, true);
        if (nd.households === undefined) nd.households = LS.Data.LANDMARKS[xy].baseHouseholds || 300;
        if (nd.security === undefined) nd.security = 85;
        var hasDis = !!nd.disasterId;
        if (hasDis) {
          nd.households = Math.max(80, Math.round(nd.households * (isKindGov ? 0.98 : 0.94)));
          nd.security = Math.max(30, nd.security - 5);
        } else if (isGreedyGov) {
          nd.households = Math.max(100, Math.round(nd.households * 0.96));
          nd.security = Math.max(35, nd.security - 3);
        } else {
          var capH = Math.round((LS.Data.LANDMARKS[xy].baseHouseholds || 300) * 1.4);
          nd.households = Math.min(capH, Math.round(nd.households * 1.015) + 2);
          nd.security = Math.min(100, nd.security + 2);
        }
        totalHouseholds += nd.households;
        avgSecurity += nd.security;
      });
      avgSecurity = lmKeys.length ? Math.round(avgSecurity / lmKeys.length) : 80;

      for (var i = 0; i < s.factions.length; i++) {
        var fac = s.factions[i];
        var leader = LS.State.findActor(fac.leaderId);
        if (!leader || !leader.alive || leader.factionId !== fac.id) {
          this.electFactionLeader(fac, "【" + fac.name + "】群龙无首");
          leader = LS.State.findActor(fac.leaderId);
        }

        if (!fac.isHQ && fac.inspectMonth && s.month === fac.inspectMonth) {
          this.spawnBranchInspector(fac);
        }

        var localDis = this.getDisasterAt(fac.x, fac.y);
        var disFactor = localDis ? 0.45 : 1.0;
        var inflowWen = 0;

        if (fac.line === "court") {
          fac.taxRateMult = isGreedyGov ? 1.45 : (isKindGov && localDis ? 0.55 : 1.0);
          var rawTax = Math.round(totalHouseholds * 14 * (avgSecurity / 100) * disFactor * fac.taxRateMult);
          if (isGreedyGov && leader && leader.alive) {
            var embezzle = Math.round(rawTax * 0.22);
            LS.State.addWen(leader, embezzle);
            inflowWen = rawTax - embezzle;
            if (Math.random() < 0.25) {
              LS.State.addLog("world", "【酷吏横征】洛州镇守使【" + leader.name + "】加征重税并暗中中饱私囊，城中民户怨声载道、流民外逃！");
            }
          } else {
            inflowWen = rawTax;
            if (isKindGov && localDis && Math.random() < 0.35) {
              LS.State.addLog("world", "【清官赈灾】洛州镇守使【" + leader.name + "】逢灾减免丁税、开仓施粥，勉力稳住了洛州民心。");
            }
          }
        } else if (fac.id === "sect_shaolin") {
          inflowWen = Math.round((16000 + totalHouseholds * 6) * (avgSecurity / 100) * disFactor);
        } else if (fac.id === "sect_wudang") {
          inflowWen = Math.round((8500 + totalHouseholds * 3.2) * (avgSecurity / 100) * disFactor);
        } else if (fac.id === "sect_zhujian") {
          inflowWen = Math.round(11000 * disFactor + (fac.monthlyFlowWen || 0));
        } else if (fac.id === "sect_baihua") {
          inflowWen = Math.round(10500 * disFactor + (fac.monthlyFlowWen || 0));
        } else if (fac.id === "sect_jieqing") {
          inflowWen = Math.round(9500 + (fac.monthlyFlowWen || 0));
        } else if (fac.id === "sect_xuehou") {
          inflowWen = Math.round(9200 * (1.2 - avgSecurity / 250) + (fac.monthlyFlowWen || 0));
        } else {
          inflowWen = Math.round(8000 * disFactor);
        }
        fac.monthlyFlowWen = 0;

        var upkeepWen = Math.round(fac.power * (fac.line === "court" ? 45 : 28));
        var netWen = inflowWen - upkeepWen;
        var curPoolWen = LS.State.getFactionTotalWen(fac);

        if (curPoolWen + netWen < 0) {
          fac.wealth = 0;
          fac.treasuryWen = 0;
          fac.unpaidMonths = (fac.unpaidMonths || 0) + 1;
          fac.power = Math.max(60, fac.power - 16);
          fac.basePop = Math.max(40, (fac.basePop || 200) - LS.State.randInt(12, 30));
          if (fac.unpaidMonths >= 3) {
            fac.unpaidMonths = 0;
            LS.State.addLog("world", "【公库吃紧】【" + fac.name + "】连月入不敷出，外门丁口流散，战力有所跌落。");
          }
        } else {
          LS.State.addFactionWen(fac, netWen);
          fac.unpaidMonths = 0;
          if (fac.wealth > 3200 && fac.power < 420) {
            LS.State.addFactionWen(fac, -120000);
            fac.power += 10;
            fac.basePop = Math.min(1800, (fac.basePop || 200) + LS.State.randInt(10, 28));
          }
        }

        if (Math.random() < (fac.righteous ? 0.03 : 0.08) && leader && !leader.isPlayer) {
          var challengers = s.npcs.filter(function (n) {
            if (!n.alive || n.factionId !== fac.id || n.id === leader.id || n.rankLv < 2 || n.isInspector) return false;
            var rel = LS.State.getRel(n, leader.id, leader.name);
            return (rel.hatred >= 40 || n.hidden.kindness <= 24);
          });
          if (challengers.length > 0) {
            var ch = challengers[0];
            var res = LS.Combat.resolveDuel(ch, leader, !fac.righteous, true);
            if (res.win) {
              var topLv = fac.isHQ ? 5 : (fac.maxRankLv || 3);
              leader.rankLv = Math.max(1, topLv - 2);
              leader.rank = LS.Data.getRankTitle(fac, leader.rankLv);
              fac.leaderId = ch.id;
              ch.rankLv = topLv;
              ch.rank = LS.Data.getRankTitle(fac, topLv);
              LS.State.adjustRel(leader, ch, { hatred: 65, favor: -55 }, "死仇");
              LS.State.addLog("world", "【内部夺权】【" + fac.name + "】易主！【" + ch.name + "】击败【" + leader.name + "】，接任「" + ch.rank + "」！");
            }
          }
        }
      }

      if (s.factions.length >= 2 && Math.random() < 0.22) {
        var fA = LS.State.pick(s.factions);
        var enemies = s.factions.filter(function (f) { return f.id !== fA.id && fA.diplomacy[f.id] === "敌对"; });
        if (enemies.length > 0) {
          var fB = LS.State.pick(enemies);
          var rollA = fA.power + LS.State.randInt(-40, 40);
          var rollB = fB.power + LS.State.randInt(-40, 40);
          var winF = rollA >= rollB ? fA : fB;
          var loseF = rollA >= rollB ? fB : fA;
          var loot = Math.min(loseF.wealth, LS.State.randInt(60, 180));
          LS.State.addFactionWen(loseF, -loot * 1000);
          LS.State.addFactionWen(winF, loot * 1000);
          loseF.power = Math.max(55, loseF.power - LS.State.randInt(10, 20));
          winF.prestige += 10;
          LS.State.addLog("world", "【势力火并】【" + winF.name + "】与宿敌【" + loseF.name + "】激战，夺得银粮 " + loot + " 两！");
        }
      }
    },

    // =========================================================================
    // 玩家势力与朝堂/江湖无空气墙晋升（含少林禁女眷、金字塔定员编制、看家本领与夺席）
    // =========================================================================
    joinFaction: function (actor, factionId) {
      var fac = LS.State.getFaction(factionId);
      if (!actor || !fac) return false;
      if (actor.factionId === fac.id) return false;

      if (fac.maleOnly && actor.gender === "女") {
        if (actor.isPlayer) LS.State.addLog("normal", "【门规婉拒】【" + fac.name + "】乃佛门清净僧院，历来仅收男弟子剃度，恕难录用女施主。");
        return false;
      }

      if (actor.factionId) {
        var oldFac = LS.State.getFaction(actor.factionId);
        if (oldFac) {
          oldFac.diplomacy[fac.id] = "敌对";
          var oldLeader = LS.State.findActor(oldFac.leaderId);
          if (oldLeader) LS.State.adjustRel(oldLeader, actor, { hatred: 45, favor: -50 });
          if (actor.isPlayer) LS.State.addLog("important", "你叛出【" + oldFac.name + "】，原门派高层对你怀恨在心！");
        }
      }

      actor.factionId = fac.id;
      actor.rankLv = 0;
      actor.rank = LS.Data.getRankTitle(fac, 0);
      actor.merit = 0;
      actor.contrib = 0;
      actor.monthDutyDays = 0;
      LS.State.recordLife(actor, "投效【" + fac.name + "】，任" + actor.rank, { social: 4, discipline: 3 }, true);
      if (actor.isPlayer) {
        LS.State.addLog("important", "【投效势力】你正式拜入【" + fac.name + "】（" + fac.tag + "），当前身份：「" + actor.rank + "」。");
      }
      return true;
    },

    promoteInFaction: function (actor) {
      if (!actor || !actor.factionId) return false;
      var fac = LS.State.getFaction(actor.factionId);
      if (!fac) return false;
      var maxLv = fac.isHQ ? 4 : Math.min(3, fac.maxRankLv || 3);
      if (actor.rankLv >= maxLv) return false;

      var nextLv = actor.rankLv + 1;
      var ranks = LS.Data.RANKS[fac.line];
      var nextMeta = ranks[nextLv];
      var contribVal = actor.contrib !== undefined ? actor.contrib : actor.merit;
      if (contribVal < nextMeta.needMerit) return false;

      var curPow = LS.Combat ? LS.Combat.calcPower(actor) : 30;
      if (nextLv >= 2 && curPow < (nextMeta.needPower || 0)) return false;

      var slot = this.getRankSlotInfo(fac, nextLv);
      if (slot.holders.length >= slot.cap) {
        var s = LS.State.current;
        if (fac.righteous && !actor.isPlayer && s.month !== 12) return false;
        slot.holders.sort(function (a, b) { return LS.Combat.calcPower(a) - LS.Combat.calcPower(b); });
        var weakest = slot.holders[0];
        if (!weakest || weakest.id === actor.id) return false;
        var res = LS.Combat.resolveDuel(actor, weakest, !fac.righteous, !actor.isPlayer && !weakest.isPlayer);
        if (!res.win) {
          if (actor.isPlayer) LS.State.addLog("normal", "【夺席未果】【" + fac.name + "】「" + LS.Data.getRankTitle(fac, nextLv) + "」定员已满（" + slot.cap + "席），你挑战末位【" + weakest.name + "】失利，暂未能上位。");
          return false;
        }
        if (weakest.alive) {
          weakest.rankLv = Math.max(0, nextLv - 1);
          weakest.rank = LS.Data.getRankTitle(fac, weakest.rankLv);
        }
        if (actor.isPlayer || weakest.isPlayer) {
          LS.State.addLog("important", "【夺席上位】席位已满，【" + actor.name + "】在考校较艺中击败【" + weakest.name + "】，成功顶替晋升为「" + LS.Data.getRankTitle(fac, nextLv) + "」！");
        }
      }

      actor.contrib = Math.max(0, contribVal - Math.round(nextMeta.needMerit * 0.4));
      actor.rankLv = nextLv;
      actor.rank = LS.Data.getRankTitle(fac, nextLv);
      if (!fac.isHQ && nextLv === 3) fac.leaderId = actor.id;
      actor.fame += 12;
      LS.State.recordLife(actor, "于【" + fac.name + "】晋升为「" + actor.rank + "」", { discipline: 3, social: 3 }, true);
      if (actor.isPlayer) {
        LS.State.addLog("important", "【功勋晋升】你在【" + fac.name + "】正式晋升为「" + actor.rank + "」" + (fac.line === "court" ? ("（月饷 " + LS.State.fmtWen(nextMeta.pay) + "）") : "（解锁更高品阶藏经阁权限）") + "！");
      }
      return true;
    },

    challengeFactionLeader: function (actor, factionId) {
      var fac = LS.State.getFaction(factionId || actor.factionId);
      if (!actor || !fac) return;
      if (fac.maleOnly && actor.gender === "女") {
        if (actor.isPlayer) LS.State.addLog("normal", "【" + fac.name + "】乃佛门清净僧寺，女施主纵武功盖世亦不可入寺接任方丈。");
        return;
      }
      var leader = LS.State.findActor(fac.leaderId);
      if (!leader || leader.id === actor.id) return;

      var isSame = actor.factionId === fac.id;
      if (actor.isPlayer) {
        LS.State.addLog("important", isSame
          ? ("【逼宫夺位】你向【" + fac.name + "】掌权者【" + leader.name + "】公然发难，争夺魁首大位！")
          : ("【踢馆夺权】你强闯【" + fac.name + "】驻地，向魁首【" + leader.name + "】发起踢馆较战！"));
      }

      var res = LS.Combat.resolveDuel(actor, leader, !fac.righteous);
      if (res.win) {
        actor.factionId = fac.id;
        var topLv = fac.isHQ ? 5 : (fac.maxRankLv || 3);
        var demoteLv = Math.max(1, topLv - 2);
        if (leader.alive) {
          leader.rankLv = demoteLv;
          leader.rank = LS.Data.getRankTitle(fac, demoteLv);
          LS.State.adjustRel(leader, actor, { hatred: 75, fear: 45 }, "死仇");
        }
        fac.leaderId = actor.id;
        actor.rankLv = topLv;
        actor.rank = LS.Data.getRankTitle(fac, topLv);
        actor.fame += 65;
        LS.State.recordLife(actor, "击败【" + leader.name + "】，夺取【" + fac.name + "】掌权大位", { explore: 4, kindness: -4 }, true);
        if (actor.isPlayer) {
          LS.State.addLog("important", "【执掌大权】你击败【" + leader.name + "】，正式执掌【" + fac.name + "】，登临「" + actor.rank + "」！");
        }
      } else {
        LS.State.adjustRel(leader, actor, { hatred: 55 });
        if (isSame) {
          actor.factionId = null;
          actor.rankLv = -1;
          actor.rank = "叛逃弃徒";
          actor.bounty = Math.min(200, (actor.bounty || 0) + 15);
          if (actor.isPlayer) {
            LS.State.addLog("combat", "逼宫败北！你被逐出【" + fac.name + "】并遭 15 两悬赏通缉！");
          }
        }
      }
    },

    foundOrClaimEmpire: function (actor, customName, asEmperor) {
      var s = LS.State.current;
      if (!actor || !actor.alive) return false;
      var needWen = asEmperor ? 150000 : 50000;
      if (!LS.State.payWen(actor, needWen, true)) {
        if (actor.isPlayer) LS.State.addLog("normal", "钱粮不足（需 " + LS.State.fmtWen(needWen) + "），难以聚众立旗。");
        return false;
      }

      var fac = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
      var isLeader = fac && fac.leaderId === actor.id;

      if (!isLeader) {
        var fName = (customName || (actor.name.charAt(0) + (asEmperor ? "朝" : "氏山庄"))).slice(0, 8);
        var line = asEmperor ? "court" : "jianghu";
        fac = {
          id: "player_fac_" + s.tick,
          name: fName,
          line: line,
          tag: asEmperor ? "自立皇朝" : "自立宗门",
          x: actor.x,
          y: actor.y,
          z: actor.z,
          wealth: Math.round(needWen / 100),
          treasuryWen: 500,
          power: 110 + actor.troops * 4 + Math.round(LS.Combat.calcPower(actor) * 0.8),
          prestige: actor.fame + (asEmperor ? 120 : 50),
          basePop: 60 + actor.troops * 6,
          leaderId: actor.id,
          diplomacy: {},
          unpaidMonths: 0
        };
        s.factions.push(fac);
        actor.factionId = fac.id;
      } else if (customName) {
        fac.name = customName.slice(0, 8);
      }

      if (asEmperor) {
        fac.line = "court";
        fac.tag = "称帝皇朝";
        actor.rankLv = 5;
        actor.rank = "开国皇帝";
        var legit = fac.prestige + fac.power;
        var hostileNames = [];
        s.factions.forEach(function (other) {
          if (other.id === fac.id) return;
          if (other.line === "court" || legit < 620) {
            other.diplomacy[fac.id] = "敌对";
            fac.diplomacy[other.id] = "敌对";
            hostileNames.push(other.name);
          }
        });
        LS.State.recordLife(actor, "于 (" + actor.x + "," + actor.y + "," + actor.z + ") 登基称帝，建国号【" + fac.name + "】", { explore: 8, discipline: -4 }, true);
        LS.State.addLog(
          "important",
          "【登基称帝】你无视天下礼法，于 (" + actor.x + "," + actor.y + "," + actor.z + ") 筑坛称帝，定号【" + fac.name + "】！" +
          (hostileNames.length ? ("大义未稳，【" + hostileNames.slice(0, 4).join("】【") + "】等势力斥你为僭越逆贼，宣布敌对讨伐！") : "威加海内，四方震慑！")
        );
      } else {
        actor.rankLv = 5;
        actor.rank = LS.Data.RANKS[fac.line][5].title;
        LS.State.recordLife(actor, "于 (" + actor.x + "," + actor.y + "," + actor.z + ") 开山立柜，创建【" + fac.name + "】", { social: 6 }, true);
        LS.State.addLog("important", "【开宗立派】你在 (" + actor.x + "," + actor.y + "," + actor.z + ") 自立旗号创建【" + fac.name + "】，自任「" + actor.rank + "」！");
      }
      return true;
    }
  });
})(window.LS = window.LS || {});
