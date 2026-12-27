(function (LS) {
  "use strict";

  LS.World = LS.World || {};

  LS.extend(LS.World, {
    // =========================================================================
    // 正道门规惩戒（偷窃、盗墓、滥杀、采花败露 -> 扣贡献 / 逐出山门 / 刑堂追杀）
    // =========================================================================
    resolveExpelledPartySplit: function (expelled, oldFac) {
      if (!expelled || !oldFac) return;
      var calcSplitChoice = function (member, rebel) {
        var mp = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(member) : {
          k: 0.5, d: 0.5, s: 0.5, e: 0.5, n: 0.45
        };
        var calmW = 0.45 + 0.95 * (1 - mp.n);
        var impulseW = 0.40 + 1.05 * mp.n;

        var stayRule = 26 * (0.35 + 1.35 * mp.d) * (0.55 + 0.85 * (1 - mp.e));
        var rankBenefit = 10 + Math.max(0, member.rankLv || 0) * 18 + Math.min(24, (member.contrib || 0) / 18) +
          Math.min(16, LS.State.getFactionTotalWen(oldFac) / 160000);
        var stayBenefit = rankBenefit * (0.65 + 0.75 * (1 - mp.k));
        var sectSoc = 8 * mp.s * ((member.rankLv || 0) >= 2 ? 1.3 : 0.8);
        var wStay = stayRule + stayBenefit * calmW + sectSoc + (oldFac.leaderId === member.id ? 180 : 6);

        var rel = LS.State.getRel(member, rebel.id, rebel.name);
        var fav = Math.max(0, rel.favor || 0);
        var grc = Math.max(0, rel.grace || 0);
        var isHeavyKin = /伴侣|亲子|生父|生母|义父|义子|义亲/.test(rel.title || "");
        var isMasterDisc = /师徒|师父|徒弟/.test(rel.title || "");
        var kinAdd = isHeavyKin ? 38 : (isMasterDisc ? 16 : 0);
        var bondPull = (fav * 0.35 + grc * 0.65 + kinAdd) * (0.28 + 1.25 * mp.k) * (0.55 + 0.85 * mp.s);

        var rebPow = LS.Combat ? LS.Combat.calcPower(rebel) : 40;
        var memPow = LS.Combat ? LS.Combat.calcPower(member) : 35;
        var thighRaw = Math.max(0, (rebPow - memPow) * 0.30) + Math.min(24, LS.State.getTotalWen(rebel) / 5000) +
          Math.min(16, (rebel.manuals ? rebel.manuals.length : 0) * 4);
        var thighPull = thighRaw * (0.55 + 0.85 * (1 - mp.k));
        var dareMult = (0.32 + 1.25 * (1 - mp.d)) * (0.38 + 1.20 * mp.e);
        var wFollow = (bondPull * impulseW + thighPull * calmW) * dareMult;

        var picked = (LS.Events && LS.Events.weightedPick)
          ? LS.Events.weightedPick([{ id: "stay", w: Math.max(1, wStay) }, { id: "follow", w: Math.max(0.2, wFollow) }])
          : { id: "stay" };
        return picked ? picked.id : "stay";
      };

      if (expelled.partyLeaderId) {
        var pLead = LS.State.findActor(expelled.partyLeaderId);
        if (pLead && pLead.alive && pLead.factionId === oldFac.id) {
          var leadPick = (oldFac.leaderId === pLead.id || pLead.isPlayer) ? "stay" : calcSplitChoice(pLead, expelled);
          if (leadPick === "follow") {
            if (!Array.isArray(pLead.expelledFactions)) pLead.expelledFactions = [];
            if (pLead.expelledFactions.indexOf(oldFac.id) === -1) pLead.expelledFactions.push(oldFac.id);
            pLead.factionId = null;
            pLead.rankLv = -1;
            pLead.rank = "随行弃徒";
            if (oldFac.id === "sect_shaolin" && LS.State.returnMonkToSecular) LS.State.returnMonkToSecular(pLead, false);
            if (oldFac.line === "court") pLead.bounty = Math.min(200, (pLead.bounty || 0) + 6);
            if (LS.State.deriveOccupationId) pLead.occupationId = LS.State.deriveOccupationId(pLead);
            LS.State.adjustRel(expelled, pLead, { favor: 22, grace: 28 });
            LS.State.recordLife(pLead, "护短情切，辞去【" + oldFac.name + "】职司随【" + expelled.name + "】一同离山", { discipline: -4, kindness: 2 }, true);
            this.resolveExpelledPartySplit(pLead, oldFac);
          } else {
            LS.State.leaveParty(expelled);
            LS.State.adjustRel(pLead, expelled, { favor: -24 });
            LS.State.adjustRel(expelled, pLead, { favor: -16 });
            LS.State.recordLife(pLead, "因【" + expelled.name + "】触犯门规被逐，忍痛割席留守【" + oldFac.name + "】", null, false);
          }
        }
      }

      if (expelled.partyMembers && expelled.partyMembers.length > 0) {
        var mems = LS.State.getPartyMembers(expelled, false).slice();
        mems.forEach(function (m) {
          if (!m || !m.alive || m.factionId !== oldFac.id) return;
          if (LS.State.isChild(m)) {
            var rChild = LS.State.getRel(m, expelled.id, expelled.name);
            var isDirectChild = (m.birthParentId === expelled.id || m.adoptedById === expelled.id || /亲子|义子/.test(rChild.title || ""));
            if (isDirectChild) {
              m.factionId = null;
              m.rankLv = -1;
              m.rank = "随行幼辈";
              if (oldFac.id === "sect_shaolin" && LS.State.returnMonkToSecular) LS.State.returnMonkToSecular(m, false);
              if (LS.State.deriveOccupationId) m.occupationId = LS.State.deriveOccupationId(m);
            } else {
              LS.State.leaveParty(m);
              m.x = oldFac.x; m.y = oldFac.y; m.z = oldFac.z;
            }
            return;
          }
          var choice = m.isPlayer ? "stay" : calcSplitChoice(m, expelled);
          if (choice === "stay") {
            LS.State.leaveParty(m);
            m.x = oldFac.x; m.y = oldFac.y; m.z = oldFac.z;
            LS.State.adjustRel(expelled, m, { favor: -26, hatred: 16 });
            LS.State.adjustRel(m, expelled, { favor: -18 });
            LS.State.recordLife(m, "【" + expelled.name + "】被逐出山门之际，权衡利害留守【" + oldFac.name + "】与之分道扬镳", null, false);
          } else {
            if (!Array.isArray(m.expelledFactions)) m.expelledFactions = [];
            if (m.expelledFactions.indexOf(oldFac.id) === -1) m.expelledFactions.push(oldFac.id);
            m.factionId = null;
            m.rankLv = -1;
            m.rank = "随行弃徒";
            if (oldFac.id === "sect_shaolin" && LS.State.returnMonkToSecular) LS.State.returnMonkToSecular(m, false);
            if (oldFac.line === "court") m.bounty = Math.min(200, (m.bounty || 0) + 6);
            if (LS.State.deriveOccupationId) m.occupationId = LS.State.deriveOccupationId(m);
            LS.State.adjustRel(expelled, m, { favor: 24, grace: 28 });
            LS.State.adjustRel(m, expelled, { favor: 18 });
            LS.State.recordLife(m, "重情弃职，主动脱离【" + oldFac.name + "】随【" + expelled.name + "】浪迹天涯", { discipline: -4, explore: 3 }, true);
          }
        });
      }
    },

    enforceSectDiscipline: function (actor, reason, severity, forceExpel) {
      if (!actor || !actor.factionId) return;
      var fac = LS.State.getFaction(actor.factionId);
      if (!fac) return;
      var isOrthodoxFac = !!(fac.righteous || fac.line === "court");
      var isSameSectAtrocity = /同室操戈|酷刑逼供同门/.test(String(reason || ""));
      if (!isOrthodoxFac && !isSameSectAtrocity) return;

      var sev = severity || 1;
      var dropContrib = sev >= 3 ? 300 : (sev >= 2 ? 120 : 45);
      actor.contrib = Math.max(0, (actor.contrib || 0) - dropContrib);
      actor.merit = Math.max(0, (actor.merit || 0) - dropContrib);
      if (isOrthodoxFac) {
        actor.fame = Math.max(0, (actor.fame || 0) - sev * 15);
      }
      actor.infamy = (actor.infamy || 0) + sev * 10;
      if (isSameSectAtrocity) {
        actor.sameSectAbuseCnt = (actor.sameSectAbuseCnt || 0) + 1;
      }

      var hasTattoo = isOrthodoxFac && Array.isArray(actor.tattoos) && actor.tattoos.indexOf("黥面罪徒") !== -1;
      var expel = isOrthodoxFac
        ? (!!forceExpel || (sev >= 3) || hasTattoo || (sev >= 2 && (actor.hidden.karma >= 40 || (actor.infamy || 0) >= 36)) || (actor.hidden.karma >= 85))
        : (!!forceExpel || (actor.sameSectAbuseCnt >= 2) || (sev >= 3 && Math.random() < 0.72));
      if (fac.leaderId === actor.id) {
        var deposeLeader = isOrthodoxFac
          ? (sev >= 3 || hasTattoo || actor.hidden.karma >= 100)
          : (actor.sameSectAbuseCnt >= 3);
        if (deposeLeader) {
          fac.leaderId = null;
          if (!Array.isArray(actor.expelledFactions)) actor.expelledFactions = [];
          if (actor.expelledFactions.indexOf(fac.id) === -1) actor.expelledFactions.push(fac.id);
          actor.factionId = null;
          actor.rankLv = -1;
          actor.rank = "被黜叛徒";
          if (fac.id === "sect_shaolin" && LS.State.returnMonkToSecular) LS.State.returnMonkToSecular(actor, false);
          if (fac.line === "court") {
            actor.bounty = Math.min(200, (actor.bounty || 0) + 25);
          }
          if (this.markHeatSpot) this.markHeatSpot(actor, fac.x, fac.y, fac.z, 26, 2);
          this.resolveExpelledPartySplit(actor, fac);
          actor.x = LS.State.clamp(fac.x + (fac.x >= 0 ? -1 : 1), -6, 6);
          actor.y = LS.State.clamp(fac.y + (fac.y >= 0 ? -1 : 1), -6, 6);
          actor.z = 0;
          LS.State.syncPartyPosition(actor);
          if (LS.State.deriveOccupationId) actor.occupationId = LS.State.deriveOccupationId(actor);
          LS.State.recordLife(actor, "因「" + reason + "」恶行败露，被联名废黜【" + fac.name + "】掌权之位并逐出山门", { social: -8, sensitivity: 5 }, true);
          LS.State.addLog("world", "【清理门户】【" + fac.name + "】掌权者【" + actor.name + "】因「" + reason + "」恶行败露，遭本门长老会联名废黜逐出山门！");
          this.electFactionLeader(fac, "前任掌门恶行败露遭废黜");
        }
        return;
      }

      if (expel) {
        var crippledNote = "";
        if (sev >= 3) {
          var s = LS.State.current;
          var eldersHere = s ? ([s.player].concat(s.npcs || [])).filter(function (e) {
            return e && e.alive && e.id !== actor.id && e.factionId === fac.id && e.rankLv >= 3 &&
              ((e.x === actor.x && e.y === actor.y) || (actor.x === fac.x && actor.y === fac.y));
          }) : [];
          if (eldersHere.length > 0) {
            actor.wounds.torso.int = LS.State.clamp(actor.wounds.torso.int + 32, 0, 110);
            actor.wounds.larm.int = LS.State.clamp(actor.wounds.larm.int + 16, 0, 110);
            actor.wounds.rarm.int = LS.State.clamp(actor.wounds.rarm.int + 16, 0, 110);
            if (actor.skills && actor.skills.neigong) {
              actor.skills.neigong.lv = Math.max(0, Math.round(actor.skills.neigong.lv * 0.65));
            }
            crippledNote = "，并由刑堂长老出手震碎气海经脉、废减本门内功修为";
            if (LS.State.pushRumor) {
              LS.State.pushRumor(fac.x + "," + fac.y, "【" + fac.name + "】刑堂动用大逆家法，将「" + reason + "」的叛徒【" + actor.name + "】废损内功逐出山门！", "sect");
            }
          }
        }
        if (!Array.isArray(actor.expelledFactions)) actor.expelledFactions = [];
        if (actor.expelledFactions.indexOf(fac.id) === -1) actor.expelledFactions.push(fac.id);
        actor.factionId = null;
        actor.rankLv = -1;
        actor.rank = "被逐弃徒";
        if (fac.id === "sect_shaolin" && LS.State.returnMonkToSecular) LS.State.returnMonkToSecular(actor, false);
        // v2.1.3_1 严格遵守属地管辖：仅官府革除叛吏才签发朝廷海捕文书，江湖门派家法绝不越权发官府悬赏
        if (fac.line === "court") {
          actor.bounty = Math.min(200, (actor.bounty || 0) + (sev >= 3 ? 16 : 8));
        }
        if (this.markHeatSpot) this.markHeatSpot(actor, fac.x, fac.y, fac.z, 24, 2);
        var leader = LS.State.findActor(fac.leaderId);
        if (leader && leader.alive) LS.State.adjustRel(leader, actor, { hatred: 55, favor: -60 }, "叛徒");
        this.resolveExpelledPartySplit(actor, fac);
        if (actor.x === fac.x && actor.y === fac.y) {
          actor.x = LS.State.clamp(fac.x + (fac.x >= 0 ? -1 : 1), -6, 6);
          actor.y = LS.State.clamp(fac.y + (fac.y >= 0 ? -1 : 1), -6, 6);
          actor.z = 0;
        }
        LS.State.syncPartyPosition(actor);
        if (LS.State.deriveOccupationId) actor.occupationId = LS.State.deriveOccupationId(actor);
        LS.State.recordLife(actor, "因「" + reason + "」触犯门规，被【" + fac.name + "】革职逐出山门" + crippledNote, { social: -6 }, true);
        if (actor.isPlayer) {
          LS.State.addLog("combat", "【门规逐出】你因「" + reason + "」事发，【" + fac.name + "】刑堂当众将你革籍驱离山门" + crippledNote + "！");
        }
      } else if (actor.isPlayer) {
        LS.State.addLog("combat", "【门规惩戒】你因「" + reason + "」走漏风声，遭【" + fac.name + "】刑堂戒尺记过重罚（贡献 -" + dropContrib + "，再犯必逐）！");
      }
    },

    // =========================================================================
    // 月度双轨结算（v2.1.4 大五认脸念旧记忆新陈代谢 + 高层免打卡与底层和平销籍还俗）
    // =========================================================================
    areActorsDailyCoPresent: function (a, b) {
      if (!a || !b || !a.alive || !b.alive || a.id === b.id || a.prison || b.prison) return false;
      if (a.partyLeaderId === b.id || b.partyLeaderId === a.id || (a.partyLeaderId && a.partyLeaderId === b.partyLeaderId)) {
        return true;
      }
      if (a.factionId && a.factionId === b.factionId) {
        var f = LS.State.getFaction(a.factionId);
        if (f && a.x === f.x && a.y === f.y && b.x === f.x && b.y === f.y) return true;
      }
      if (a.x === b.x && a.y === b.y && a.z === 0 && b.z === 0) {
        if (a.jobSlotId && (a.jobSlotId === b.jobSlotId || (Array.isArray(b.estates) && b.estates.indexOf(a.jobSlotId) !== -1))) return true;
        if (b.jobSlotId && Array.isArray(a.estates) && a.estates.indexOf(b.jobSlotId) !== -1) return true;
      }
      return false;
    },

    runMonthlyEconomy: function () {
      var self = this;
      var s = LS.State.current;
      var allActors = [s.player].concat(s.npcs);

      var facCounts = {};
      var actorMap = {};
      allActors.forEach(function (a) {
        if (a && a.id) actorMap[a.id] = a;
        if (a && a.alive && a.factionId) {
          facCounts[a.factionId] = (facCounts[a.factionId] || 0) + 1;
        }
      });

      allActors.forEach(function (a) {
        if (!a || !a.alive) return;
        if (a.socialCd && typeof a.socialCd === "object") {
          Object.keys(a.socialCd).forEach(function (ck) {
            if (ck.indexOf("day_") === 0) { delete a.socialCd[ck]; return; }
            if (s.tick - (a.socialCd[ck] || 0) > 45) delete a.socialCd[ck];
          });
        }
        if (a.relLedger) {
          var aProf = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(a) : { emoMult: 1.0 };
          var hatDecay = Math.max(2, Math.round(5 / Math.max(0.65, aProf.emoMult)));
          var ah = a.hidden || {};
          var nostalgia = 0.45 * (ah.social !== undefined ? ah.social : 50) +
            0.35 * (ah.kindness !== undefined ? ah.kindness : 50) +
            0.20 * (ah.sensitivity !== undefined ? ah.sensitivity : 45);
          var freshDays = Math.round(36 + 0.58 * nostalgia);
          var favDrop = LS.State.clamp(Math.round(4.2 - nostalgia * 0.028), 1, 4);

          Object.keys(a.relLedger).forEach(function (rid) {
            var rl = a.relLedger[rid];
            if (!rl) return;
            var permanentFeud = rl.title && /血仇|杀父|血辱|叛徒|贪墨死仇|监斩/.test(rl.title);
            if ((rl.hatred || 0) > 0 && !permanentFeud) {
              var effHatDrop = (rl.hatred >= 45) ? Math.max(1, Math.floor(hatDecay * 0.45)) : hatDecay;
              rl.hatred = Math.max(0, rl.hatred - effHatDrop);
              if (rl.title === "死仇" && rl.hatred < 30) rl.title = "";
            }

            var peerRef = actorMap[rid];
            if (peerRef && peerRef.alive && self.areActorsDailyCoPresent(a, peerRef)) {
              rl.lastTick = s.tick;
              return;
            }
            var sinceMet = s.tick - (rl.lastTick || 1);
            if (sinceMet > freshDays) {
              var hasTitle = !!rl.title;
              var hasGrace = (rl.grace || 0) >= 10;
              if (!hasTitle && !hasGrace) {
                var curF = rl.favor || 0;
                if (curF >= 60) {
                  rl.favor = Math.max(60, curF - 1);
                } else if (curF > 0) {
                  var metCnt = rl.met || 1;
                  var keepFloor = 0;
                  if ((metCnt >= 2 || curF >= 15) && nostalgia >= 48) {
                    keepFloor = LS.State.clamp(Math.round(10 + (nostalgia - 48) * 0.24 + Math.min(4, metCnt)), 12, 22);
                  }
                  if (curF > keepFloor) {
                    rl.favor = Math.max(keepFloor, curF - favDrop);
                  } else if (keepFloor === 0) {
                    rl.favor = Math.max(0, curF - favDrop);
                  }
                } else if (curF < 0 && (rl.hatred || 0) === 0) {
                  rl.favor = Math.min(0, curF + favDrop);
                }
              }
              if (!permanentFeud && (rl.hatred || 0) < 35 && (rl.fear || 0) > 0 && (!rl.title || !/死仇|欺门恶霸/.test(rl.title))) {
                rl.fear = Math.max(0, rl.fear - 2);
              }
            }
          });
        }
        LS.State.pruneRelLedger(a);
        if (LS.State.isChild(a)) {
          a.monthDutyDays = 0;
          return;
        }

        var dutyDonePre = a.monthDutyDays || 0;
        var quotaPre = LS.State.getDutyQuota(a);
        if (a.factionId && quotaPre > 0) {
          var dFacChk = LS.State.getFaction(a.factionId);
          if (dFacChk && dFacChk.leaderId !== a.id) {
            if (dutyDonePre === 0 && (a.x !== dFacChk.x || a.y !== dFacChk.y)) {
              a.consecutiveNoDutyMonths = (a.consecutiveNoDutyMonths || 0) + 1;
            } else {
              a.consecutiveNoDutyMonths = 0;
            }
          }
        } else {
          a.consecutiveNoDutyMonths = 0;
        }

        // v2.1.4 考勤去叛徒化：Lv1 连旷 >=3 月仅微扣闲置贡献；Lv0 底层外门连旷 >=5 月且低贡献按散漫倾向和平销籍还俗（不记黑册不结仇）
        if (a.factionId && a.rankLv === 1 && (a.consecutiveNoDutyMonths || 0) >= 3) {
          a.contrib = Math.max(0, (a.contrib || 0) - 15);
        } else if (!a.isPlayer && a.factionId && a.rankLv === 0 && (a.consecutiveNoDutyMonths || 0) >= 5 &&
                   (a.contrib || 0) < 40 && !a.partyLeaderId) {
          var lv0Prof = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(a) : { chaosBias: 1 };
          if (Math.random() < LS.State.clamp(0.28 * lv0Prof.chaosBias, 0.05, 0.50)) {
            var leftF = LS.State.getFaction(a.factionId);
            var wasSl = leftF && leftF.id === "sect_shaolin";
            a.factionId = null;
            a.rankLv = -1;
            a.rank = "散人";
            a.consecutiveNoDutyMonths = 0;
            if (wasSl && LS.State.returnMonkToSecular) LS.State.returnMonkToSecular(a, false);
            if (LS.State.deriveOccupationId) a.occupationId = LS.State.deriveOccupationId(a);
            LS.State.recordLife(a, "久在尘世游历无心门中杂役，自行向【" + (leftF ? leftF.name : "原派") + "】挂单销籍复归布衣", null, false);
            if (s.auditStats) s.auditStats.peacefulLeftSect = (s.auditStats.peacefulLeftSect || 0) + 1;
          }
        }

        if (!a.isPlayer && a.factionId && a.rankLv >= 0) {
          var auditFac = LS.State.getFaction(a.factionId);
          if (auditFac && auditFac.line === "court" && auditFac.leaderId === a.id && (a.bounty || 0) > 0) {
            if (a.hidden && (a.hidden.karma || 0) >= 100) {
              LS.World.enforceSectDiscipline(a, "身居镇守重臣却恶业滔天", 3, true);
            } else {
              a.bounty = 0;
            }
          }
          if (auditFac && (auditFac.righteous || auditFac.line === "court") && auditFac.leaderId !== a.id) {
            var fLead = LS.State.findActor(auditFac.leaderId);
            var leadHat = (fLead && fLead.alive) ? (LS.State.getRel(fLead, a.id, a.name).hatred || 0) : 0;
            var hasTattooM = Array.isArray(a.tattoos) && a.tattoos.indexOf("黥面罪徒") !== -1;
            var wantedM = (a.bounty || 0) >= 12 || (auditFac.line === "court" && (a.bounty || 0) >= 3);
            var recordM = (a.arrestCount || 0) >= 1 && (auditFac.line === "court" || (a.infamy || 0) >= 22);
            var highKarma = (a.hidden && (a.hidden.karma || 0) >= 85);
            var mProf = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(a) : { kindness: 50, discipline: 50 };
            var darkHeart = (mProf.kindness <= 28 && mProf.discipline <= 32);
            var purgeProb = 0;
            var purgeReason = "";
            var purgeSev = 2;
            if (hasTattooM) {
              purgeProb = 0.94;
              purgeReason = "身带官府【黥面罪徒】刺字，有辱门庭官箴";
              purgeSev = 3;
            } else if (wantedM) {
              purgeProb = 0.90;
              purgeReason = "身背官府海捕通缉，触犯法纪";
              purgeSev = 3;
            } else if (leadHat >= 60) {
              purgeProb = 0.65;
              purgeReason = "与掌权上司结下死仇、目无尊长";
              purgeSev = 3;
            } else if (highKarma) {
              purgeProb = 0.55;
              purgeReason = "煞气缠身恶业过重，有违正道门风";
              purgeSev = 3;
            } else if (recordM) {
              purgeProb = 0.72;
              purgeReason = "曾犯实罪锁拿入狱，案底败坏门风";
              purgeSev = 2;
            } else if (darkHeart && ((a.infamy || 0) >= 26 || (a.hidden && (a.hidden.karma || 0) >= 32))) {
              purgeProb = 0.35;
              purgeReason = "心性乖戾屡犯门规";
              purgeSev = 2;
            }
            if (purgeProb > 0) {
              var corruptCover = (auditFac.line === "court" && LS.World.isCorruptGovernor && LS.World.isCorruptGovernor() &&
                LS.State.getTotalWen(a) >= 4500 && Math.random() < 0.25);
              if (corruptCover) {
                LS.State.payWen(a, 3200, true);
                if (fLead && fLead.alive) LS.State.addWen(fLead, 3200);
              } else if (Math.random() < purgeProb) {
                LS.World.enforceSectDiscipline(a, purgeReason, purgeSev, true);
                if (s.auditStats) s.auditStats.sectPurged = (s.auditStats.sectPurged || 0) + 1;
              }
            }
          }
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
          } else if (fac && fac.line === "jianghu" && a.rankLv >= 1) {
            var stipendMap = { 1: 120, 2: 220, 3: 360, 4: 480, 5: 600 };
            var stipendWen = stipendMap[LS.State.clamp(a.rankLv, 1, 5)] || 120;
            var jReserve = (facCounts[fac.id] || 12) * 12 * 30;
            var jTreasury = LS.State.getFactionTotalWen(fac);
            if ((quota === 0 || dutyDone > 0 || fac.leaderId === a.id) && jTreasury - stipendWen >= jReserve) {
              if (LS.State.payFactionWen(fac, stipendWen)) {
                salaryWen = stipendWen;
                LS.State.addWen(a, stipendWen);
              }
            }
          }
        }
        a.monthDutyDays = 0;

        var troopWen = a.troops > 0 ? a.troops * 600 : 0;
        var gearWen = Math.round(((a.weaponBonus || 0) + (a.armorBonus || 0)) * 5);
        var needWen = troopWen + gearWen;

        if (LS.State.payWen(a, needWen, true)) {
          if (gearWen > 0) {
            if (a.weaponDur !== undefined) a.weaponDur = Math.min(100, a.weaponDur + 25);
            if (a.armorDur !== undefined) a.armorDur = Math.min(100, a.armorDur + 25);
          }
          if (a.isPlayer && (salaryWen > 0 || troopWen > 0 || gearWen >= 60)) {
            LS.State.addLog(
              "normal",
              "【月度账目】" +
              (salaryWen > 0 ? ("上月当差 " + dutyDone + " 日，领势力月俸 +" + LS.State.fmtWen(salaryWen) + "；") : "") +
              "兵甲油石保养耗 " + LS.State.fmtWen(gearWen) + "（耐久回补）" +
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

    electFactionLeader: function (fac, reasonStr) {
      var s = LS.State.current;
      var members = [];
      if (s.player.alive && s.player.factionId === fac.id) members.push(s.player);
      s.npcs.forEach(function (n) {
        if (n.alive && n.factionId === fac.id) members.push(n);
      });

      if (members.length === 0) {
        var forcedG = fac.maleOnly ? "男" : null;
        var freshLeader = LS.State.createActor("npc_" + (++s.npcSeq), LS.State.randInt(30, 50), false, fac.id === "sect_shaolin" ? "monk" : "elder", forcedG);
        freshLeader.factionId = fac.id;
        freshLeader.x = fac.x; freshLeader.y = fac.y; freshLeader.z = fac.z;
        LS.State.calibrateRighteousHidden(freshLeader, fac);
        LS.State.grantInitialFactionManuals(freshLeader, fac);
        s.npcs.push(freshLeader);
        members.push(freshLeader);
      }

      var topLv = fac.isHQ ? 5 : (fac.maxRankLv || 3);
      var elecPool = members.map(function (m) {
        var ngLv = (m.skills && m.skills.neigong) ? (m.skills.neigong.lv || 0) : 0;
        var ngFit = (topLv >= 3 && ngLv < 45) ? 0.18 : 1.0;
        var sc = Math.max(5, LS.Combat.calcPower(m) + ngLv * 0.65 + m.skills.tongyu.lv * 0.8 + (m.merit || 0) * 0.25 + Math.max(0, m.rankLv || 0) * 28);
        return { member: m, w: Math.pow(sc / 30, 2.2) * ngFit };
      });
      var picked = (LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(elecPool) : elecPool[0];
      var winner = picked ? picked.member : members[0];
      fac.leaderId = winner.id;
      winner.rankLv = topLv;
      winner.rank = LS.Data.getRankTitle(fac, topLv);
      if (!winner.isPlayer && topLv >= 3 && winner.skills && winner.skills.neigong) {
        var floorChiefNg = topLv >= 5 ? 115 : (topLv === 4 ? 80 : 50);
        if ((winner.skills.neigong.lv || 0) < floorChiefNg) {
          LS.State.ensureSkillLvWithAptFloor(winner, "neigong", floorChiefNg);
        }
      }
      if (LS.State.deriveOccupationId) winner.occupationId = LS.State.deriveOccupationId(winner);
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
          if (!a || !a.alive || a.factionId !== fac.id || a.rankLv !== lv || a.isInspector) return;
          if (lv === 0 && LS.State.isChild(a)) return;
          holders.push(a);
        });
      }
      return { cap: cap, holders: holders };
    },

    getFactionEntryReqDesc: function (fac) {
      if (!fac) return "";
      if (fac.id === "gov_luozhou" || fac.line === "court") return "战力≥48 或 长兵/弓弩/统御≥20";
      if (fac.id === "sect_shaolin") return "男身 · 拳掌/长兵/护体/内功≥20 或 根骨+定力≥115";
      if (fac.id === "sect_wudang") return "剑法/拳掌/内功≥20 或 悟性+定力≥115";
      if (fac.id === "sect_zhujian") return "剑法/刀法/重兵≥20 或 锻造≥16";
      if (fac.id === "sect_baihua") return "医术/毒术≥16 或 指爪/暗器≥20";
      if (fac.id === "sect_jieqing") return "轻功/暗器/剑法≥20";
      if (fac.id === "sect_xuehou") return "战力≥50 或 刀法/腿脚≥22 或 恶名≥20";
      var cs = (fac.coreSkills && fac.coreSkills[0]) ? LS.Data.getSkillName(fac.coreSkills[0]) : "武艺";
      return "战力≥45 或 " + cs + "≥20";
    },

    checkFactionSkillThreshold: function (actor, fac) {
      if (!actor || !fac) return false;
      if (LS.State.isChild(actor)) {
        return ((actor.attrs.bon || 30) + (actor.attrs.int || 30)) >= 115;
      }
      var sk = actor.skills || {};
      var pwr = LS.Combat ? LS.Combat.calcPower(actor) : 30;
      var lv = function (id) { return (sk[id] && sk[id].lv) || 0; };
      if (fac.id === "gov_luozhou" || fac.line === "court") {
        return pwr >= 48 || lv("changbing") >= 20 || lv("gongnu") >= 20 || lv("tongyu") >= 20;
      }
      if (fac.id === "sect_shaolin") {
        return lv("quanzhang") >= 20 || lv("changbing") >= 20 || lv("huti") >= 20 || lv("neigong") >= 20 ||
          ((actor.attrs.bon || 30) + (actor.attrs.wil || 30) >= 115);
      }
      if (fac.id === "sect_wudang") {
        return lv("jianfa") >= 20 || lv("quanzhang") >= 20 || lv("neigong") >= 20 ||
          ((actor.attrs.int || 30) + (actor.attrs.wil || 30) >= 115);
      }
      if (fac.id === "sect_zhujian") {
        return lv("jianfa") >= 20 || lv("daofa") >= 20 || lv("zhongbing") >= 20 || lv("duanzao") >= 16;
      }
      if (fac.id === "sect_baihua") {
        return lv("yishu") >= 16 || lv("dushu") >= 16 || lv("zhizhua") >= 20 || lv("anqi") >= 20;
      }
      if (fac.id === "sect_jieqing") {
        return lv("qinggong") >= 20 || lv("anqi") >= 20 || lv("jianfa") >= 20;
      }
      if (fac.id === "sect_xuehou") {
        return pwr >= 50 || lv("daofa") >= 22 || lv("tuijiao") >= 22 || (actor.infamy || 0) >= 20;
      }
      var mainCore = (fac.coreSkills && fac.coreSkills[0]) || "quanzhang";
      return pwr >= 45 || lv(mainCore) >= 20;
    },

    // v2.1.3 巡察长老生成校准：过滤违和出身、校准心性、补齐本门高阶武艺造诣与对口名兵轻甲
    spawnBranchInspector: function (fac) {
      var s = LS.State.current;
      if (!s || !fac || fac.isHQ) return;
      s.npcSeq = (s.npcSeq || 400) + 1;
      var forcedG = fac.maleOnly ? "男" : null;
      var ins = LS.State.createActor("npc_" + s.npcSeq, LS.State.randInt(42, 62), false, "inspector", forcedG);
      ins.factionId = fac.id;
      ins.rankLv = 4;
      ins.rank = fac.name.split("·")[0] + "·总坛巡察长老";
      ins.roleTag = "总坛巡察使";
      ins.isInspector = true;
      ins.leaveTick = s.tick + 15;
      ins.x = fac.x; ins.y = fac.y; ins.z = fac.z;

      LS.State.calibrateRighteousHidden(ins, fac);
      LS.State.grantInitialFactionManuals(ins, fac);

      var highManuals = LS.Data.MANUALS.filter(function (m) { return m.factionId === fac.id && m.grade <= 3 && m.grade >= 2; });
      highManuals.forEach(function (hm) {
        var gRule = LS.Data.getGradeRule(hm.grade);
        if (ins.skills[hm.skill]) {
          ins.skills[hm.skill].apt = Math.max(ins.skills[hm.skill].apt, Math.min(96, gRule.aptReq + LS.State.randInt(4, 14)));
        }
        LS.State.acquireManual(ins, hm, { initPct: LS.State.randInt(82, 100) });
        if (ins.skills[hm.skill]) {
          var capH = LS.State.getEffectiveSkillCap(ins, hm.skill);
          ins.skills[hm.skill].lv = Math.max(ins.skills[hm.skill].lv, LS.State.clamp(Math.round(capH * 0.78), 65, capH));
        }
      });
      if (Array.isArray(fac.coreSkills)) {
        fac.coreSkills.forEach(function (cs) {
          if (ins.skills[cs]) {
            ins.skills[cs].apt = Math.max(ins.skills[cs].apt, LS.State.randInt(78, 95));
            LS.State.ensureSkillLvWithAptFloor(ins, cs, Math.max(ins.skills[cs].lv, LS.State.randInt(132, 156)));
          }
        });
      }
      LS.State.ensureSkillLvWithAptFloor(ins, "neigong", Math.max(ins.skills.neigong.lv, LS.State.randInt(110, 136)));
      LS.State.ensureSkillLvWithAptFloor(ins, "qinggong", Math.max(ins.skills.qinggong.lv, LS.State.randInt(86, 112)));
      LS.State.equipMatchingStarterWeapon(ins, 2);
      var preferLight = (fac.id === "sect_wudang" || fac.id === "sect_baihua" || fac.id === "sect_jieqing" || ins.skills.qinggong.lv >= 55);
      LS.State.equipArmor(ins, preferLight ? "a_soft" : "a_chain");
      ins.occupationId = LS.State.deriveOccupationId(ins);

      fac.inspectorNpcId = ins.id;
      s.npcs.push(ins);
      LS.State.addLog("world", "【总坛巡察】【" + fac.name + "】迎来外州总坛巡察长老【" + ins.name + "】下州视察半月（15日），分舵核心弟子可趁机求教三品以上真传！");
    },

    // v2.1.4 势力常备兵威承载软上限（挂钩总坛/分舵规格、编户民户、外门丁口与公库财力）
    calcFactionPowerCap: function (fac) {
      if (!fac) return 300;
      var s = LS.State.current;
      var namedCnt = 0;
      if (s) {
        if (s.player && s.player.alive && s.player.factionId === fac.id) namedCnt++;
        for (var i = 0; i < (s.npcs || []).length; i++) {
          var n = s.npcs[i];
          if (n && n.alive && n.factionId === fac.id && !n.isInspector) namedCnt++;
        }
      }
      var basePop = fac.basePop || 150;
      var wealth = fac.wealth || 0;
      if (fac.line === "court") {
        var cNd = this.getSparseNode ? this.getSparseNode(fac.x, fac.y, 0, false) : null;
        var localH = (cNd && cNd.households !== undefined) ? cNd.households : 1000;
        return LS.State.clamp(Math.round(210 + localH * 0.34 + basePop * 0.22 + Math.min(160, wealth * 0.04)), 320, 860);
      }
      if (fac.isHQ) {
        return LS.State.clamp(Math.round(150 + basePop * 0.58 + namedCnt * 4.5 + Math.min(150, wealth * 0.045)), 200, 760);
      }
      return LS.State.clamp(Math.round(120 + basePop * 0.55 + namedCnt * 4.0 + Math.min(90, wealth * 0.035)), 180, 420);
    },

    evolveFactionsMonthly: function () {
      var self = this;
      var s = LS.State.current;

      Object.keys(s.nodes).forEach(function (k) {
        if (!s.nodes[k]) {
          delete s.nodes[k];
          return;
        }
        if (s.nodes[k].disasterMonths > 0) {
          s.nodes[k].disasterMonths -= 1;
          if (s.nodes[k].disasterMonths <= 0) {
            delete s.nodes[k].disasterId;
            delete s.nodes[k].disasterMonths;
          }
        }
        if (Object.keys(s.nodes[k]).length === 0) {
          delete s.nodes[k];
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
      var isGreedyGov = this.isCorruptGovernor ? this.isCorruptGovernor() : false;
      var isKindGov = !!(govLeader && govLeader.hidden && govLeader.hidden.kindness >= 65 && govLeader.hidden.discipline >= 50);

      lmKeys.forEach(function (xy) {
        var nd = self.getSparseNode(Number(xy.split(",")[0]), Number(xy.split(",")[1]), 0, true);
        var baseH = LS.Data.LANDMARKS[xy].baseHouseholds || 300;
        var capH = Math.round(baseH * 1.4);
        if (nd.households === undefined) nd.households = baseH;
        if (nd.security === undefined) nd.security = 85;
        var hasDis = !!nd.disasterId;
        var isCapital = (xy === "0,0");
        var isNonSectHub = (xy === "4,3" || xy === "2,0");
        if (hasDis) {
          nd.households = Math.max(80, Math.round(nd.households * (isKindGov && isCapital ? 0.98 : 0.94)));
          nd.security = Math.max(30, nd.security - 5);
        } else if (isGreedyGov && isCapital) {
          nd.households = Math.max(Math.round(baseH * 0.68), Math.round(nd.households * 0.975));
          nd.security = Math.max(58, nd.security - 2);
        } else if (isGreedyGov && isNonSectHub) {
          nd.households = Math.max(Math.round(baseH * 0.85), Math.round(nd.households * 0.995));
          nd.security = Math.max(68, nd.security - 1);
        } else {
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

        var pCap = this.calcFactionPowerCap(fac);
        if (fac.power > pCap) {
          var retire = Math.max(2, Math.round((fac.power - pCap) * 0.16));
          fac.power = Math.max(pCap, fac.power - retire);
        }

        // v2.1.4_2 旧档超编具名外门/白役月度温和轮换裁汰（平滑消解旧档洛州镇守府 58 人超编拥堵，不伤玩家与同道）
        var slot0M = this.getRankSlotInfo(fac, 0);
        if (slot0M.holders.length > slot0M.cap + 2) {
          var trimCands = slot0M.holders.filter(function (h) {
            return !h.isPlayer && !h.partyLeaderId && !(h.partyMembers && h.partyMembers.length) && !h.prison;
          });
          trimCands.sort(function (a, b) {
            return ((a.contrib || 0) + LS.Combat.calcPower(a)) - ((b.contrib || 0) + LS.Combat.calcPower(b));
          });
          var trimCnt = Math.min(3, slot0M.holders.length - slot0M.cap, trimCands.length);
          for (var ti = 0; ti < trimCnt; ti++) {
            var tr = trimCands[ti];
            var wasSlT = fac.id === "sect_shaolin";
            tr.factionId = null;
            tr.rankLv = -1;
            tr.rank = "散人";
            tr.consecutiveNoDutyMonths = 0;
            if (wasSlT && LS.State.returnMonkToSecular) LS.State.returnMonkToSecular(tr, true);
            if (LS.State.deriveOccupationId) tr.occupationId = LS.State.deriveOccupationId(tr);
            fac.basePop = Math.min(1800, (fac.basePop || 200) + 1);
            if (s.auditStats) s.auditStats.peacefulLeftSect = (s.auditStats.peacefulLeftSect || 0) + 1;
          }
        }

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
          if (fac.wealth > 3200 && fac.power < Math.min(420, pCap - 12)) {
            LS.State.addFactionWen(fac, -120000);
            fac.power += 10;
            fac.basePop = Math.min(1800, (fac.basePop || 200) + LS.State.randInt(10, 28));
          }
        }

        if (Math.random() < (fac.righteous ? 0.025 : 0.07) && leader && !leader.isPlayer) {
          var leadPowNow = Math.max(15, LS.Combat.calcPower(leader));
          var chPool = [];
          s.npcs.forEach(function (n) {
            if (!n.alive || n.factionId !== fac.id || n.id === leader.id || n.rankLv < 2 || n.isInspector || n.prison) return;
            var rel = LS.State.getRel(n, leader.id, leader.name);
            var cp = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(n) : { evilBias: 0.5, expBias: 0.5, chaosBias: 0.5 };
            var powR = LS.Combat.calcPower(n) / leadPowNow;
            if (powR < 0.80) return;
            var w = (0.18 + (rel.hatred || 0) / 38) * cp.evilBias * cp.expBias * cp.chaosBias * Math.min(2.2, powR);
            if (w > 0.05) chPool.push({ npc: n, w: w });
          });
          var chPick = (chPool.length > 0 && LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(chPool) : null;
          if (chPick && chPick.npc) {
            var ch = chPick.npc;
            fac._inCoupDuel = true;
            var res = LS.Combat.resolveDuel(ch, leader, !fac.righteous, true);
            delete fac._inCoupDuel;
            if (res.win && ch.alive) {
              var topLv = fac.isHQ ? 5 : (fac.maxRankLv || 3);
              if (leader.alive) {
                leader.rankLv = Math.max(1, topLv - 2);
                leader.rank = LS.Data.getRankTitle(fac, leader.rankLv);
                if (LS.State.deriveOccupationId) leader.occupationId = LS.State.deriveOccupationId(leader);
                LS.State.recordLife(leader, "于【" + fac.name + "】内部夺位之争中败于【" + ch.name + "】，降任「" + leader.rank + "」", { sensitivity: 4, social: -3 }, true);
                LS.State.adjustRel(leader, ch, { hatred: 65, favor: -55 }, "死仇");
              }
              fac.leaderId = ch.id;
              ch.rankLv = topLv;
              ch.rank = LS.Data.getRankTitle(fac, topLv);
              if (LS.State.deriveOccupationId) ch.occupationId = LS.State.deriveOccupationId(ch);
              LS.State.recordLife(ch, "于【" + fac.name + "】内部夺权击败【" + leader.name + "】，接任「" + ch.rank + "」", { explore: 3, discipline: -3 }, true);
              LS.State.addLog("world", "【内部夺权】【" + fac.name + "】易主！【" + ch.name + "】击败【" + leader.name + "】，接任「" + ch.rank + "」！");
            } else if (!leader.alive && (!fac.leaderId || fac.leaderId === leader.id)) {
              this.electFactionLeader(fac, "前任掌权者【" + leader.name + "】身死");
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
    // 玩家与 NPC 拜入势力（v2.1.4_2 增设各派入门校考硬门槛、Lv0 具名定员上限与满编演武夺额）
    // =========================================================================
    joinFaction: function (actor, factionId, opts) {
      var fac = LS.State.getFaction(factionId);
      if (!actor || !fac) return false;
      if (actor.factionId === fac.id) return false;
      var invitedByElder = !!(opts && opts.invitedByElder);

      if (fac.maleOnly && actor.gender === "女") {
        if (actor.isPlayer) LS.State.addLog("normal", "【门规婉拒】【" + fac.name + "】乃佛门清净僧院，历来仅收男弟子剃度，恕难录用女施主。");
        return false;
      }

      if (Array.isArray(actor.expelledFactions) && actor.expelledFactions.indexOf(fac.id) !== -1) {
        if (actor.isPlayer) LS.State.addLog("combat", "【刑堂轰离】你曾被【" + fac.name + "】革籍逐出山门，名列叛徒黑册，守山弟子横刃将你喝退！");
        return false;
      }
      var curLeader = fac.leaderId ? LS.State.findActor(fac.leaderId) : null;
      if (curLeader && curLeader.alive) {
        var lRel = LS.State.getRel(curLeader, actor.id, actor.name);
        if (lRel.title === "叛徒" || lRel.title === "死仇" || (lRel.hatred || 0) >= 45) {
          if (actor.isPlayer) LS.State.addLog("combat", "【掌门拒收】【" + fac.name + "】掌权者【" + curLeader.name + "】视你为寇仇叛逆，严令门人不得放你入山！");
          return false;
        }
      }

      if (fac.righteous || fac.line === "court") {
        if (Array.isArray(actor.tattoos) && actor.tattoos.indexOf("黥面罪徒") !== -1) {
          if (actor.isPlayer) LS.State.addLog("combat", "【黥面拒录】你面上刺有官府【黥面罪徒】黑印，【" + fac.name + "】岂肯收留戴罪刺配之人（唯赴城底暗渠寻邪医刮骨易容可洗除）！");
          return false;
        }
        if ((actor.bounty || 0) >= 3) {
          if (actor.isPlayer) LS.State.addLog("combat", "【案底拒录】你身背 " + actor.bounty + " 两官府海捕悬赏，【" + fac.name + "】岂容通缉重犯混入门墙！");
          return false;
        }
        if ((actor.infamy || 0) >= 45) {
          if (actor.isPlayer) LS.State.addLog("normal", "【恶名拒录】你江湖恶名过盛（恶名 " + actor.infamy + " ≥ 45），【" + fac.name + "】爱惜清誉不予收录。");
          return false;
        }
      }

      if (!invitedByElder && !this.checkFactionSkillThreshold(actor, fac)) {
        if (actor.isPlayer) {
          LS.State.addLog("normal", "【校考未过】【" + fac.name + "】考校执事摇头道：「本门不收毫无根基之辈（入门需：" + this.getFactionEntryReqDesc(fac) + "，或获本门堂主以上高层特许引荐）。」");
        }
        return false;
      }

      var s = LS.State.current;
      var slot0 = this.getRankSlotInfo(fac, 0);
      if (!LS.State.isChild(actor) && slot0.holders.length >= slot0.cap && !invitedByElder) {
        var replaceable = slot0.holders.filter(function (h) {
          return h && h.alive && !h.isPlayer && !h.prison && !h.partyLeaderId && (h.promoteCdTick || 0) <= (s ? s.tick : 0);
        });
        if (!replaceable.length || (s && (actor.promoteCdTick || 0) > s.tick)) {
          if (actor.isPlayer) {
            LS.State.addLog("normal", "【满编停招】【" + fac.name + "】当前在册「" + LS.Data.getRankTitle(fac, 0) + "」编制已满（" + slot0.holders.length + "/" + slot0.cap + "人），近期暂不扩招。");
          }
          return false;
        }
        replaceable.sort(function (a, b) { return LS.Combat.calcPower(a) - LS.Combat.calcPower(b); });
        var weakest0 = replaceable[0];
        var myPwr0 = LS.Combat.calcPower(actor);
        var needPwr0 = Math.ceil(LS.Combat.calcPower(weakest0) * 1.15);
        if (myPwr0 < needPwr0) {
          if (actor.isPlayer) {
            LS.State.addLog("normal", "【满编停招】【" + fac.name + "】在册「" + LS.Data.getRankTitle(fac, 0) + "」已满编（" + slot0.holders.length + "/" + slot0.cap + "人）；欲校场夺额顶替末席【" + weakest0.name + "】，须战力 ≥ " + needPwr0 + "（当前 " + myPwr0 + "）。");
          }
          return false;
        }
        if (!actor.isPlayer && Math.random() >= 0.22) return false;
        if (s) actor.promoteCdTick = s.tick + 20;
        var trialRes = LS.Combat.resolveDuel(actor, weakest0, false, !actor.isPlayer && !weakest0.isPlayer, { skipDefenderCheck: true });
        if (!trialRes.win || !actor.alive) {
          if (actor.isPlayer) {
            LS.State.addLog("normal", "【夺额失利】你在【" + fac.name + "】入门夺额较艺中未能胜过守席【" + weakest0.name + "】，暂未获录用。");
          }
          return false;
        }
        if (weakest0.alive) {
          var wasSl0 = fac.id === "sect_shaolin";
          weakest0.factionId = null;
          weakest0.rankLv = -1;
          weakest0.rank = "散人";
          weakest0.consecutiveNoDutyMonths = 0;
          if (wasSl0 && LS.State.returnMonkToSecular) LS.State.returnMonkToSecular(weakest0, false);
          if (LS.State.deriveOccupationId) weakest0.occupationId = LS.State.deriveOccupationId(weakest0);
          fac.basePop = Math.min(1800, (fac.basePop || 200) + 1);
          LS.State.recordLife(weakest0, "于【" + fac.name + "】满编校考中败于新锐【" + actor.name + "】，退回外院复归散人", null, false);
        }
      }

      if (actor.factionId) {
        var oldFac = LS.State.getFaction(actor.factionId);
        actor.factionId = null;
        if (oldFac) {
          if (oldFac.id === "sect_shaolin" && LS.State.returnMonkToSecular) {
            LS.State.returnMonkToSecular(actor, false);
          }
          if (!Array.isArray(actor.expelledFactions)) actor.expelledFactions = [];
          if (actor.expelledFactions.indexOf(oldFac.id) === -1) actor.expelledFactions.push(oldFac.id);
          oldFac.diplomacy[fac.id] = "敌对";
          var oldLeader = LS.State.findActor(oldFac.leaderId);
          if (oldLeader) LS.State.adjustRel(oldLeader, actor, { hatred: 50, favor: -55 }, "叛徒");
          this.resolveExpelledPartySplit(actor, oldFac);
          if (actor.isPlayer) LS.State.addLog("important", "你叛出【" + oldFac.name + "】，已被记入原派叛徒名册！");
        }
      }
      if (actor.partyLeaderId) {
        var curPLead = LS.State.findActor(actor.partyLeaderId);
        if (curPLead && Array.isArray(curPLead.expelledFactions) && curPLead.expelledFactions.indexOf(fac.id) !== -1) {
          LS.State.leaveParty(actor);
        }
      }

      // v2.1.3 入派/入仕自动辞去私人铺面受聘挂职（个人名下 estates 东家红契产权保留），并清理外州游侠旧头衔
      if (actor.jobSlotId && LS.Industry && LS.Industry.resignStaff) {
        LS.Industry.resignStaff(actor, true);
      }
      var oldOutside = actor.outsideSect || "";
      if (oldOutside) {
        actor.outsideSect = "";
      }
      if (/游侠$/.test(actor.roleTag || "")) {
        actor.roleTag = "";
      }

      actor.factionId = fac.id;
      actor.rankLv = 0;
      actor.rank = LS.Data.getRankTitle(fac, 0);
      actor.merit = 0;
      actor.contrib = 0;
      actor.monthDutyDays = 0;
      if (fac.id === "sect_shaolin" && LS.State.ordainShaolinMonk) {
        LS.State.ordainShaolinMonk(actor, null, false);
      }
      if (!actor.isPlayer && fac.id === "sect_shaolin" && LS.State.isShaolinWeaponForbidden &&
          LS.State.isShaolinWeaponForbidden(actor, actor.weaponId)) {
        LS.State.equipMatchingStarterWeapon(actor, 1);
      }
      if (LS.State.deriveOccupationId) actor.occupationId = LS.State.deriveOccupationId(actor);
      var joinLifeStr = (oldOutside ? ("别过旧门【" + oldOutside + "】改投【") : "投效【") + fac.name + "】，任" + actor.rank;
      LS.State.recordLife(actor, joinLifeStr, { social: 4, discipline: 3 }, true);
      if (actor.isPlayer) {
        LS.State.addLog("important", "【投效势力】你正式拜入【" + fac.name + "】（" + fac.tag + "），当前身份：「" + actor.rank + "」。");
      }
      return true;
    },

    promoteInFaction: function (actor) {
      if (!actor || !actor.factionId || actor.prison) return false;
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
      if (nextLv >= 1 && curPow < (nextMeta.needPower || 0)) return false;
      if (nextLv >= 3) {
        var reqNg = nextLv >= 5 ? 110 : (nextLv === 4 ? 75 : 45);
        var curNg = (actor.skills && actor.skills.neigong) ? (actor.skills.neigong.lv || 0) : 0;
        if (curNg < reqNg) {
          if (actor.isPlayer) {
            LS.State.addLog("martial", "【内息未固】晋升「" + LS.Data.getRankTitle(fac, nextLv) + "」须内功造诣达 " + reqNg + " 级以上方可镇服堂口（当前 " + curNg + " 级）。");
          }
          return false;
        }
      }

      var s = LS.State.current;
      var slot = this.getRankSlotInfo(fac, nextLv);
      if (slot.holders.length >= slot.cap) {
        var isOrthodox = !!(fac.righteous || fac.line === "court");
        if (!actor.isPlayer && isOrthodox && s.month !== 6 && s.month !== 12) return false;
        if ((actor.promoteCdTick || 0) > s.tick) {
          if (actor.isPlayer) {
            LS.State.addLog("normal", "【考校冷却】距上次同门夺席考校未满三十日（尚余 " + (actor.promoteCdTick - s.tick) + " 日），暂不可再行挑战。");
          }
          return false;
        }
        var eligibleHolders = slot.holders.filter(function (h) {
          return h && h.alive && h.id !== actor.id && !h.prison && (h.promoteCdTick || 0) <= s.tick;
        });
        if (!eligibleHolders.length) {
          if (actor.isPlayer) LS.State.addLog("normal", "【席位保护】当前在位同门刚历经考校未满三十日，暂不受理夺席较艺。");
          return false;
        }
        var weakPool = eligibleHolders.map(function (h) {
          var hp = Math.max(10, LS.Combat.calcPower(h));
          return { holder: h, w: 1000 / (hp * hp) };
        });
        var wPicked = (LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(weakPool) : weakPool[0];
        var weakest = wPicked ? wPicked.holder : eligibleHolders[0];
        var weakestPow = Math.max(15, LS.Combat.calcPower(weakest));
        var reqBeatPow = Math.ceil(weakestPow * 1.12);
        if (curPow < reqBeatPow) {
          if (actor.isPlayer) {
            LS.State.addLog("normal", "【资望未足】「" + LS.Data.getRankTitle(fac, nextLv) + "」定员已满，满编夺席须战力明显强于守位者【" + weakest.name + "】（需战力 ≥ " + reqBeatPow + "，当前 " + curPow + "）。");
          }
          return false;
        }
        if (!actor.isPlayer) {
          var pProf = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(actor) : { evilBias: 0.5, expBias: 1.0, orderBias: 1.0 };
          var powAdv = LS.State.clamp(curPow / weakestPow, 0.85, 1.55);
          var grabProb = isOrthodox
            ? LS.State.clamp(0.18 * pProf.expBias * (0.55 + 0.50 * (pProf.orderBias || 1.0)) * powAdv, 0.035, 0.52)
            : LS.State.clamp(0.12 * pProf.expBias * (0.50 + 0.55 * pProf.evilBias) * powAdv, 0.02, 0.42);
          if (Math.random() >= grabProb) return false;
        }
        actor.promoteCdTick = s.tick + 60;
        fac._inSlotTrial = true;
        var res = LS.Combat.resolveDuel(actor, weakest, false, !actor.isPlayer && !weakest.isPlayer, { skipDefenderCheck: true });
        delete fac._inSlotTrial;
        if (!res.win) {
          if (actor.isPlayer) LS.State.addLog("normal", "【夺席未果】【" + fac.name + "】「" + LS.Data.getRankTitle(fac, nextLv) + "」定员已满（" + slot.cap + "席），你较艺挑战【" + weakest.name + "】失利，六十日后再议。");
          return false;
        }
        if (weakest.alive) {
          weakest.rankLv = Math.max(0, nextLv - 1);
          weakest.rank = LS.Data.getRankTitle(fac, weakest.rankLv);
          weakest.promoteCdTick = s.tick + 60;
          if (LS.State.deriveOccupationId) weakest.occupationId = LS.State.deriveOccupationId(weakest);
          LS.State.recordLife(weakest, "于【" + fac.name + "】满编考校较艺中不敌【" + actor.name + "】，让出席位降任「" + weakest.rank + "」", null, false);
        }
        if (actor.isPlayer || weakest.isPlayer) {
          LS.State.addLog("important", "【夺席上位】席位已满，【" + actor.name + "】在同门考校较艺中胜过【" + weakest.name + "】，顶替晋升为「" + LS.Data.getRankTitle(fac, nextLv) + "」！");
        }
      }

      actor.contrib = Math.max(0, contribVal - Math.round(nextMeta.needMerit * 0.4));
      actor.rankLv = nextLv;
      actor.rank = LS.Data.getRankTitle(fac, nextLv);
      actor.promoteCdTick = s.tick + 30;
      if (!fac.isHQ && nextLv === 3) fac.leaderId = actor.id;
      actor.fame += 12;
      if (LS.State.deriveOccupationId) actor.occupationId = LS.State.deriveOccupationId(actor);
      LS.State.recordLife(actor, "于【" + fac.name + "】晋升为「" + actor.rank + "」", { discipline: 3, social: 3 }, true);
      if (actor.isPlayer) {
        LS.State.addLog("important", "【功勋晋升】你在【" + fac.name + "】正式晋升为「" + actor.rank + "」" + (fac.line === "court" ? ("（月饷 " + LS.State.fmtWen(nextMeta.pay) + "）") : "（享月度堂口盘缠津贴并解锁更高品阶藏经阁权限）") + "！");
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

      fac._inCoupDuel = true;
      var res = LS.Combat.resolveDuel(actor, leader, !fac.righteous);
      delete fac._inCoupDuel;
      if (res.win && actor.alive) {
        if (actor.jobSlotId && LS.Industry && LS.Industry.resignStaff) {
          LS.Industry.resignStaff(actor, true);
        }
        actor.outsideSect = "";
        if (/游侠$/.test(actor.roleTag || "")) actor.roleTag = "";
        if (actor.factionId === "sect_shaolin" && fac.id !== "sect_shaolin" && LS.State.returnMonkToSecular) {
          LS.State.returnMonkToSecular(actor, false);
        }
        actor.factionId = fac.id;
        if (fac.id === "sect_shaolin" && LS.State.ordainShaolinMonk) {
          LS.State.ordainShaolinMonk(actor, null, false);
        }
        var topLv = fac.isHQ ? 5 : (fac.maxRankLv || 3);
        var demoteLv = Math.max(1, topLv - 2);
        if (leader.alive) {
          leader.rankLv = demoteLv;
          leader.rank = LS.Data.getRankTitle(fac, demoteLv);
          if (LS.State.deriveOccupationId) leader.occupationId = LS.State.deriveOccupationId(leader);
          LS.State.recordLife(leader, "掌权之位遭【" + actor.name + "】踢馆击败夺取，降任【" + fac.name + "】「" + leader.rank + "」", { sensitivity: 5, social: -4 }, true);
          LS.State.adjustRel(leader, actor, { hatred: 75, fear: 45 }, "死仇");
        }
        fac.leaderId = actor.id;
        actor.rankLv = topLv;
        actor.rank = LS.Data.getRankTitle(fac, topLv);
        if (!actor.isPlayer && topLv >= 3 && actor.skills && actor.skills.neigong) {
          var coupNgFloor = topLv >= 5 ? 115 : (topLv === 4 ? 80 : 50);
          if ((actor.skills.neigong.lv || 0) < coupNgFloor) {
            LS.State.ensureSkillLvWithAptFloor(actor, "neigong", coupNgFloor);
          }
        }
        actor.fame += 65;
        if (LS.State.deriveOccupationId) actor.occupationId = LS.State.deriveOccupationId(actor);
        LS.State.recordLife(actor, "击败【" + leader.name + "】，夺取【" + fac.name + "】掌权大位", { explore: 4, kindness: -4 }, true);
        if (actor.isPlayer) {
          LS.State.addLog("important", "【执掌大权】你击败【" + leader.name + "】，正式执掌【" + fac.name + "】，登临「" + actor.rank + "」！");
        }
      } else {
        if (!leader.alive && (!fac.leaderId || fac.leaderId === leader.id)) {
          this.electFactionLeader(fac, "前任掌权者【" + leader.name + "】身死");
        }
        if (leader.alive) LS.State.adjustRel(leader, actor, { hatred: 55 });
        if (isSame && actor.alive) {
          if (!Array.isArray(actor.expelledFactions)) actor.expelledFactions = [];
          if (actor.expelledFactions.indexOf(fac.id) === -1) actor.expelledFactions.push(fac.id);
          actor.factionId = null;
          actor.rankLv = -1;
          actor.rank = "叛逃弃徒";
          if (fac.id === "sect_shaolin" && LS.State.returnMonkToSecular) LS.State.returnMonkToSecular(actor, false);
          if (fac.line === "court") {
            actor.bounty = Math.min(200, (actor.bounty || 0) + 15);
          }
          this.resolveExpelledPartySplit(actor, fac);
          if (this.markHeatSpot) this.markHeatSpot(actor, fac.x, fac.y, fac.z, 24, 2);
          if (LS.State.deriveOccupationId) actor.occupationId = LS.State.deriveOccupationId(actor);
          if (actor.isPlayer) {
            LS.State.addLog("combat", "逼宫败北！你被逐出【" + fac.name + "】" + (fac.line === "court" ? "并遭 15 两海捕悬赏通缉！" : "，列为本门叛徒！"));
          }
        }
      }
    },

    // v2.1.4 宗师级开山立派与筑坛称帝五大硬门槛校验（玩家与 NPC 100% 同权）
    checkFoundingRequirements: function (actor, asEmperor) {
      var s = LS.State.current;
      var reasons = [];
      var needWen = asEmperor ? 320000 : 130000;
      if (!s || !actor || !actor.alive) return { ok: false, reasons: ["角色未在世"], needWen: needWen };
      var curFac = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
      var isLeader = !!(curFac && curFac.leaderId === actor.id);
      var pwr = LS.Combat ? LS.Combat.calcPower(actor) : 0;
      var totalW = LS.State.getTotalWen(actor);

      if (asEmperor) {
        if (!isLeader) reasons.push("须先执掌一方势力魁首");
        if (pwr < 210) reasons.push("个人战力≥210(当前" + pwr + ")");
        var tyLv = (actor.skills && actor.skills.tongyu) ? actor.skills.tongyu.lv : 0;
        if (tyLv < 70) reasons.push("统御≥70(当前" + tyLv + ")");
        if (!curFac || curFac.power < 450) reasons.push("麾下兵威≥450");
        if (!curFac || (curFac.prestige || 0) < 260) reasons.push("势力威望≥260");
        if (totalW < needWen) reasons.push("国库资粮≥320两");
        return { ok: reasons.length === 0, reasons: reasons, needWen: needWen };
      }

      if (actor.factionId && !isLeader) reasons.push("须为无派自由之身");
      if (!isLeader) {
        if (actor.z < 0) reasons.push("须在地表或山巅(Z≥0)选址");
        var cellOccupied = (s.factions || []).some(function (f) { return f.x === actor.x && f.y === actor.y; });
        if (cellOccupied) reasons.push("此坐标已有现存势力驻地");
        var customCnt = (s.factions || []).filter(function (f) { return /^player_fac_|^custom_fac_/.test(f.id); }).length;
        if (customCnt >= 2 || (s.factions || []).length >= 9) reasons.push("洛州新兴自立山门已达格局上限");
        var tHere = this.getTerrainAt ? this.getTerrainAt(actor.x, actor.y, actor.z) : null;
        if (tHere && tHere.hasMarket && (actor.bounty || 0) >= 3) reasons.push("身背官府海捕不可在商埠立旗");
      }
      if (pwr < 175) reasons.push("宗师战力≥175(当前" + pwr + ")");
      var maxSkLv = 0;
      LS.Data.MARTIAL_ALL_SKILLS.forEach(function (sid) {
        var lv = (actor.skills && actor.skills[sid]) ? actor.skills[sid].lv : 0;
        if (lv > maxSkLv) maxSkLv = lv;
      });
      if (maxSkLv < 110) reasons.push("最高武学造诣≥110级(当前" + maxSkLv + ")");
      var hasUpperManual = Object.keys(actor.bookProgress || {}).some(function (bid) {
        var bm = LS.Data.getManualMeta(bid);
        return bm && bm.grade <= 4 && LS.State.getBookPct(actor, bid) >= 60;
      });
      if (!hasUpperManual) reasons.push("须参悟至少1门四品以上绝学达60%");
      if (Math.max(actor.fame || 0, actor.infamy || 0) < 100) reasons.push("声望或凶名≥100");
      var adultMates = LS.State.getPartyMembers(actor, false).filter(function (m) { return !LS.State.isChild(m); }).length;
      var hasLocalEstate = Array.isArray(actor.estates) && actor.estates.some(function (eid) {
        var ind = LS.Industry && LS.Industry.getIndustryById ? LS.Industry.getIndustryById(eid) : null;
        return ind && ind.x === actor.x && ind.y === actor.y;
      });
      if (adultMates < 1 && (actor.troops || 0) < 8 && !hasLocalEstate) {
        reasons.push("需成年追随同道≥1人、部曲≥8人或当地恒产");
      }
      if (totalW < needWen) reasons.push("开山基业银≥130两");
      return { ok: reasons.length === 0, reasons: reasons, needWen: needWen };
    },

    generateFoundedFactionName: function (actor, asEmperor) {
      var rawBaseName = (actor.name && actor.name.charAt(0) !== "释")
        ? actor.name
        : (actor.secularName && actor.secularName.charAt(0) !== "释" ? actor.secularName : "");
      var surname = rawBaseName ? rawBaseName.charAt(0) : "";
      var lm = LS.Data.LANDMARKS && LS.Data.LANDMARKS[actor.x + "," + actor.y];
      var geoPrefix = lm ? lm.name.slice(0, 2) : (actor.z > 0 ? "云峰" : (actor.y >= 3 ? "朔北" : (actor.y <= -3 ? "南津" : "河洛")));
      if (asEmperor) {
        return ((surname && Math.random() < 0.5 ? ("大" + surname) : geoPrefix) + "朝").slice(0, 8);
      }
      var bestC = LS.Combat.getBestCombatSkill(actor);
      var styleMap = {
        jianfa: "剑宗", daofa: "刀门", changbing: "枪会", zhongbing: "霸武堂",
        quanzhang: "武馆", zhizhua: "玄指门", tuijiao: "神行堂", anqi: "影堂", gongnu: "神射营"
      };
      var suffix = styleMap[bestC.id] || "武院";
      if (surname && Math.random() < 0.45) {
        return (surname + "氏山庄").slice(0, 8);
      }
      return (geoPrefix + suffix).slice(0, 8);
    },

    foundOrClaimEmpire: function (actor, customName, asEmperor) {
      var s = LS.State.current;
      if (!actor || !actor.alive) return false;
      var fac = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
      var isLeader = !!(fac && fac.leaderId === actor.id);

      if (!(isLeader && !asEmperor && customName)) {
        var req = this.checkFoundingRequirements(actor, !!asEmperor);
        if (!req.ok) {
          if (actor.isPlayer) {
            LS.State.addLog("normal", "【立旗未果】尚缺开山建号之资望：" + req.reasons.join("；") + "。");
          }
          return false;
        }
        if (!LS.State.payWen(actor, req.needWen, true)) {
          if (actor.isPlayer) LS.State.addLog("normal", "钱粮不足（需 " + LS.State.fmtWen(req.needWen) + "），难以聚众立旗。");
          return false;
        }
      }

      if (actor.name && actor.name.charAt(0) === "释" && actor.factionId !== "sect_shaolin" && LS.State.returnMonkToSecular) {
        LS.State.returnMonkToSecular(actor, false);
      }
      if (actor.jobSlotId && LS.Industry && LS.Industry.resignStaff) {
        LS.Industry.resignStaff(actor, true);
      }
      actor.outsideSect = "";
      if (/游侠$/.test(actor.roleTag || "")) actor.roleTag = "";

      if (!isLeader) {
        var fName = (customName || this.generateFoundedFactionName(actor, !!asEmperor)).slice(0, 8);
        var line = asEmperor ? "court" : "jianghu";
        var bestC = LS.Combat.getBestCombatSkill(actor);
        var dip = {};
        (s.factions || []).forEach(function (ofac) {
          dip[ofac.id] = "中立";
          if (ofac.diplomacy) ofac.diplomacy["custom_fac_" + s.tick] = "中立";
        });
        fac = {
          id: "custom_fac_" + s.tick,
          name: fName,
          line: line,
          tag: asEmperor ? "自立皇朝" : "自立宗门",
          isHQ: true,
          maxRankLv: 5,
          maleOnly: false,
          righteous: (actor.hidden && actor.hidden.kindness >= 52 && (actor.infamy || 0) < 35),
          coreSkills: [bestC.id, "neigong"],
          inspectMonth: 0,
          x: actor.x,
          y: actor.y,
          z: actor.z,
          wealth: 65,
          treasuryWen: 500,
          power: Math.min(260, 130 + (actor.troops || 0) * 4 + Math.round(LS.Combat.calcPower(actor) * 0.45)),
          prestige: Math.max(80, (actor.fame || 0) + (asEmperor ? 120 : 50)),
          basePop: 80 + (actor.troops || 0) * 6,
          desc: "由一代宗师【" + actor.name + "】于洛州开山立柜之新兴门庭。",
          leaderId: actor.id,
          diplomacy: dip,
          unpaidMonths: 0,
          taxRateMult: 1.0,
          inspectorNpcId: null,
          monthlyFlowWen: 0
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
        if (LS.State.deriveOccupationId) actor.occupationId = LS.State.deriveOccupationId(actor);
        LS.State.recordLife(actor, "于 (" + actor.x + "," + actor.y + "," + actor.z + ") 登基称帝，建国号【" + fac.name + "】", { explore: 8, discipline: -4 }, true);
        LS.State.addLog(
          "important",
          "【登基称帝】你无视天下礼法，于 (" + actor.x + "," + actor.y + "," + actor.z + ") 筑坛称帝，定号【" + fac.name + "】！" +
          (hostileNames.length ? ("大义未稳，【" + hostileNames.slice(0, 4).join("】【") + "】等势力斥你为僭越逆贼，宣布敌对讨伐！") : "威加海内，四方震慑！")
        );
      } else {
        actor.rankLv = 5;
        actor.rank = LS.Data.RANKS[fac.line][5].title;
        if (LS.State.deriveOccupationId) actor.occupationId = LS.State.deriveOccupationId(actor);
        LS.State.recordLife(actor, "于 (" + actor.x + "," + actor.y + "," + actor.z + ") 开山立柜，创建【" + fac.name + "】", { social: 6 }, true);
        LS.State.pushRumor(actor.x + "," + actor.y, "【开宗立派】一代宗师【" + actor.name + "】豪掷百两于 (" + actor.x + "," + actor.y + ") 开山立柜创建【" + fac.name + "】，震动河洛武林！", "sect");
        if (actor.isPlayer) {
          LS.State.addLog("important", "【开宗立派】你在 (" + actor.x + "," + actor.y + "," + actor.z + ") 自立旗号创建【" + fac.name + "】，自任「" + actor.rank + "」！");
        }
      }
      return true;
    }
  });
})(window.LS = window.LS || {});
