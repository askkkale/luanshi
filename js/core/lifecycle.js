(function (LS) {
  "use strict";

  LS.State = LS.State || {};

  LS.extend(LS.State, {
    // 自动拼装死后《本纪》
    generateBiography: function (actor, cause) {
      var D = LS.Data;
      var s = this.current;
      var fac = this.getFaction(actor.factionId);
      var bestSkillId = "quanzhang";
      var bestLv = -1;
      D.SKILL_GROUPS.forEach(function (g) {
        g.items.forEach(function (it) {
          if (actor.skills[it.id].lv > bestLv) {
            bestLv = actor.skills[it.id].lv;
            bestSkillId = it.id;
          }
        });
      });

      var traitBios = [];
      D.RESULT_TRAITS.forEach(function (rt) {
        if (actor.traits.indexOf(rt.name) !== -1) traitBios.push(rt.bio);
      });

      var relNotes = [];
      Object.keys(actor.relLedger).forEach(function (rid) {
        var r = actor.relLedger[rid];
        if (r.title) relNotes.push("与【" + r.name + "】结为" + r.title);
        else if (r.hatred >= 60) relNotes.push("与【" + r.name + "】结下血海深仇");
        else if (r.favor >= 65) relNotes.push("与【" + r.name + "】引为莫逆之交");
      });

      var majorDeeds = actor.lifeLedger
        .filter(function (e) { return e.major; })
        .slice(0, 6)
        .reverse()
        .map(function (e) { return e.date + "，" + e.text; });

      var p1 = "【" + actor.name + "】者，出身微末，本为乱世" + actor.origin + "。十六岁踏足红尘，秉持「" + actor.stance + "」之风。" +
        (fac ? ("生前曾入【" + fac.name + "】，官居/位列「" + actor.rank + "」。") : "一生未受宗门庙堂羁绊，以布衣散人行于天地。");
      var p2 = "其人尤擅「" + D.getSkillName(bestSkillId) + "」（造诣 " + bestLv + "）" +
        (actor.manuals.length ? ("，兼修《" + actor.manuals.slice(0, 3).join("》《") + "》") : "") +
        "。" + (traitBios.length ? ("时人观其一生：" + traitBios.join("，") + "。") : "平生行事低调内敛，未显奇癖。") +
        "声望达 " + actor.fame + "，恶名累 " + actor.infamy + "。";
      var p3 = majorDeeds.length
        ? ("稽其生平要事：" + majorDeeds.join("；") + "。")
        : "生平多在市井山野间奔波求存，随波逐流于烽火乱世。";
      var p4 = (relNotes.length ? ("人际恩怨：" + relNotes.slice(0, 4).join("，") + "。") : "") +
        this.formatDate(s) + "，因「" + cause + "」殒命于坐标 (" + actor.x + ", " + actor.y + ", " + actor.z + ")，享年 " + actor.age + " 岁。后人敛其遗物，立无主孤冢于荒烟之中。";

      return [p1, p2, p3, p4].join("\n\n");
    },

    // 统一死亡与立冢逻辑（v2.1.4 支持秘密刺杀解耦当街 killer 误传并准确计入命案统计）
    killActor: function (actor, cause, killer, opts) {
      if (!actor || !actor.alive) return null;
      var randInt = this.randInt;
      var clamp = this.clamp;
      var s = this.current;

      var fullCause = cause || "横死乱世";
      if (killer && killer.alive) {
        var relKA = this.getRel(killer, actor.id, actor.name);
        if ((relKA.hatred || 0) >= 55 && fullCause.indexOf("仇") === -1 && fullCause.indexOf("怨") === -1) {
          fullCause = "旧怨血仇难解，" + fullCause;
        }
      }

      actor.alive = false;
      actor.travel = null;
      actor.seekingLivelihood = false;
      actor.activeOverrideTag = "";
      actor.heatSpot = null;
      actor.cangue = null;
      actor.cangueDays = 0;
      actor.schemingTargetId = null;
      actor.schemingUntilTick = 0;
      actor.cargo = {};

      if (s && actor.isPlayer && actor.weaponId && actor.weaponId !== "w_dagger" && (actor.weaponBonus || 0) >= 18 && !actor.weaponLegacyTag) {
        actor.weaponLegacyTag = "第" + (s.gen || 1) + "世【" + actor.name + "】遗兵";
      }
      var dyingLegacyTag = (actor.weaponId && actor.weaponId !== "w_dagger") ? (actor.weaponLegacyTag || "") : "";

      if (actor.prison) {
        var deadSeized = actor.prison.seizedItems || [];
        if (s && deadSeized.length > 0) {
          if (!Array.isArray(s.seizedMarketPool)) s.seizedMarketPool = [];
          var govF = this.getFaction("gov_luozhou");
          var govL = govF && govF.leaderId ? this.findActor(govF.leaderId) : null;
          deadSeized.forEach(function (sit) {
            if ((sit.kind === "weapon" && (sit.bonus || 0) >= 10) ||
                (sit.kind === "armor" && (sit.bonus || 0) >= 9) ||
                sit.kind === "manual_copy") {
              var lKind = sit.kind === "manual_copy" ? "manual" : sit.kind;
              var deadM = lKind === "manual" ? LS.Data.getManualMeta(sit.id) : null;
              var isEvilDeadM = !!(deadM && deadM.evil);
              var bPrice = lKind === "weapon"
                ? Math.max(LS.Data.getWeaponMeta(sit.id).price, (sit.bonus || 10) * 650)
                : (lKind === "armor" ? Math.max(LS.Data.getArmorMeta(sit.id).price, (sit.bonus || 9) * 600) : (sit.price || 14000));
              var stW = Math.max(1000, Math.round(bPrice * 0.55));
              s.seizedMarketPool.push({
                id: "lot_dead_" + s.tick + "_" + randInt(100, 999),
                kind: lKind,
                refId: sit.id,
                bonus: sit.bonus,
                customName: sit.name,
                legacyTag: sit.legacyTag || "",
                isBlackOnly: isEvilDeadM,
                name: (isEvilDeadM ? "暗拍秘赃【" : "充公遗物【") + sit.name + (sit.bonus ? ("(+" + sit.bonus + ")") : "") + "】",
                originDesc: isEvilDeadM
                  ? ("州狱亡故囚徒【" + actor.name + "】遗留之违禁邪谱，遭狱吏私下倒卖流入黑市")
                  : ("洛州州狱亡故囚徒【" + actor.name + "】留于证物房之无主遗物"),
                startWen: stW,
                bidWen: stW,
                stepWen: Math.max(250, Math.round(stW * 0.15)),
                bidderId: null,
                bidderName: "暂无举牌",
                sellerId: govL ? govL.id : null,
                sellerName: isEvilDeadM ? "州狱暗桩" : "洛州官牙"
              });
            }
          });
        }
        actor.prison = null;
      }

      if (killer && killer.alive) {
        killer.hidden.karma = clamp(killer.hidden.karma + 12, 0, 200);
        this.recordLife(killer, "手刃【" + actor.name + "】", { kindness: -6, sensitivity: 4, karma: 10 }, true);
      }

      this.recordLife(actor, "因「" + fullCause + "」身死道消", null, true);
      var bio = this.generateBiography(actor, fullCause);

      var grave = null;
      this.syncMoney(actor);
      var totalLeaveWen = actor.wen + (actor.bankWen || 0);

      var partyAll = this.getPartyMembers(actor, true).filter(function (m) { return m.id !== actor.id && m.alive; });
      var partyOnSite = partyAll.filter(function (m) {
        return !m.prison && m.x === actor.x && m.y === actor.y && m.z === actor.z;
      });
      if (actor.partyLeaderId) this.leaveParty(actor);
      if (actor.partyMembers && actor.partyMembers.length) {
        var selfRef = this;
        actor.partyMembers.slice().forEach(function (cid) {
          var cm = selfRef.findActor(cid);
          if (cm) cm.partyLeaderId = null;
        });
        actor.partyMembers = [];
      }

      if (killer && killer.alive && partyAll.length > 0) {
        partyAll.forEach(function (pm) {
          LS.State.adjustRel(pm, killer, { hatred: 75, favor: -60 }, "血仇");
        });
      }

      var inheritedBy = null;
      if (partyOnSite.length > 0) {
        inheritedBy = partyOnSite[0];
        if (totalLeaveWen > 0) this.addWen(inheritedBy, totalLeaveWen);
        if (actor.manuals && actor.manuals.length) {
          actor.manuals.forEach(function (mName) {
            var meta = LS.Data.getManualMeta(mName);
            if (meta) LS.State.acquireManual(inheritedBy, meta);
          });
        }
        if (actor.weaponId && actor.weaponId !== "w_dagger") {
          this.tryAutoEquipWeapon(inheritedBy, actor.weaponId, actor.weaponName, actor.weaponBonus, { sellIfUnfit: true, legacyTag: dyingLegacyTag });
        }
        if (actor.bag) {
          Object.keys(actor.bag).forEach(function (iid) {
            if (actor.bag[iid] > 0) LS.State.addItem(inheritedBy, iid, actor.bag[iid]);
          });
        }
        actor.wen = 0; actor.bankWen = 0; actor.silver = 0;
        this.recordLife(inheritedBy, "收敛同道【" + actor.name + "】遗骨与全部遗物", { kindness: 2 }, true);
        if (actor.isPlayer || inheritedBy.isPlayer) {
          this.addLog("important", "【同道承遗】【" + actor.name + "】身陨，随身银钱、秘籍与兵甲尽由在场同道【" + inheritedBy.name + "】现场收敛承继！");
        }
      }

      if (LS.Industry && LS.Industry.transferEstatesOnDeath) {
        LS.Industry.transferEstatesOnDeath(actor, inheritedBy);
      }
      if (s && ((killer && killer.alive) || (opts && opts.countKillStat)) && s.auditStats) {
        s.auditStats.totalKills = (s.auditStats.totalKills || 0) + 1;
        var kTer = (LS.World && LS.World.getTerrainAt) ? LS.World.getTerrainAt(actor.x, actor.y, actor.z) : null;
        if (kTer && kTer.hasMarket && actor.z === 0) {
          s.auditStats.townKills = (s.auditStats.townKills || 0) + 1;
        } else {
          s.auditStats.wildKills = (s.auditStats.wildKills || 0) + 1;
        }
      }

      var bestCombat = "quanzhang";
      var bestVal = 0;
      LS.Data.COMBAT_SKILLS.forEach(function (cid) {
        if (actor.skills[cid].lv > bestVal) {
          bestVal = actor.skills[cid].lv;
          bestCombat = cid;
        }
      });
      var woundPenPre = (LS.Combat && LS.Combat.calcWoundPoisonPenalty) ? LS.Combat.calcWoundPoisonPenalty(actor) : 0;
      var actorPower = (LS.Combat ? LS.Combat.calcPower(actor) : 30) + woundPenPre;
      var worth = Math.floor(totalLeaveWen / 250) + (actor.manuals ? actor.manuals.length * 42 : 0) + (actor.fame || 0) + ((actor.weaponBonus || 0) >= 10 ? 60 : 0);
      if ((!inheritedBy && !this.isChild(actor) && (actor.isPlayer || bestVal >= 32 || actorPower >= 88 || worth >= 115 || totalLeaveWen >= 450 || (actor.rankLv || 0) >= 1)) || actor.isPlayer) {

        var keepWeapon = !inheritedBy && actor.weaponId && actor.weaponId !== "w_dagger" && (actor.weaponBonus || 0) > 4;
        var resolvedWName = keepWeapon ? (actor.weaponName || LS.Data.getWeaponMeta(actor.weaponId).name) : "";
        var graveManuals = [];
        if (!inheritedBy && Array.isArray(actor.manuals) && actor.manuals.length) {
          graveManuals = actor.manuals.slice().sort(function (ma, mb) {
            var ga = LS.Data.getManualMeta(String(ma || "").replace("·残篇", ""));
            var gb = LS.Data.getManualMeta(String(mb || "").replace("·残篇", ""));
            return ((ga ? ga.grade : 9) - (gb ? gb.grade : 9));
          }).slice(0, 3);
        }

        grave = {
          id: "grave_" + s.tick + "_" + randInt(100, 999),
          tick: s.tick,
          ownerId: actor.id,
          name: actor.name,
          origin: actor.origin,
          isPlayerGen: actor.isPlayer ? s.gen : 0,
          age: actor.age,
          stance: actor.stance,
          x: actor.x,
          y: actor.y,
          z: actor.isPlayer ? actor.z : -1,
          isDungeon: !actor.isPlayer,
          depth: 0,
          maxDepth: 3,
          deathDate: this.formatDate(s),
          cause: fullCause,
          wen: inheritedBy ? 0 : Math.max(0, totalLeaveWen),
          silver: inheritedBy ? 0 : Math.floor(totalLeaveWen / 1000),
          manuals: graveManuals,
          bag: inheritedBy ? {} : JSON.parse(JSON.stringify(actor.bag || {})),
          weaponId: keepWeapon ? actor.weaponId : "w_dagger",
          weaponName: resolvedWName,
          weaponBonus: keepWeapon ? (actor.weaponBonus || 0) : 0,
          weaponLegacyTag: keepWeapon ? dyingLegacyTag : "",
          echoSkill: bestCombat,
          echoGain: Math.max(2, Math.round(bestVal * 0.15)),
          bio: bio,
          looted: !!inheritedBy,
          lootedBy: inheritedBy ? inheritedBy.name : "",
          lootedById: inheritedBy ? inheritedBy.id : null
        };
        s.graves.unshift(grave);
        while (s.graves.length > 35) {
          var evIdx = -1;
          for (var gi = s.graves.length - 1; gi >= 0; gi--) {
            if (s.graves[gi].looted && !s.graves[gi].isPlayerGen) { evIdx = gi; break; }
          }
          if (evIdx === -1) {
            for (var gj = s.graves.length - 1; gj >= 0; gj--) {
              if (!s.graves[gj].isPlayerGen && !s.graves[gj].isDungeon) { evIdx = gj; break; }
            }
          }
          if (evIdx === -1 && s.graves.length > 44) {
            for (var gk = s.graves.length - 1; gk >= 0; gk--) {
              if (!s.graves[gk].isPlayerGen) { evIdx = gk; break; }
            }
          }
          if (evIdx === -1) break;
          var evicted = s.graves.splice(evIdx, 1)[0];
          if (evicted && evicted.isDungeon && s.nodes) {
            var evNode = s.nodes[evicted.x + "," + evicted.y + ",-1"];
            if (evNode && evNode.tombDungeonId === evicted.id) delete evNode.tombDungeonId;
          }
        }
        if (grave.isDungeon && LS.World && LS.World.getSparseNode) {
          var subNd = LS.World.getSparseNode(grave.x, grave.y, -1, true);
          subNd.tombDungeonId = grave.id;
        }
        actor.wen = 0;
        actor.bankWen = 0;
        actor.silver = 0;
      }

      if (killer && killer.alive && !(actor.bounty >= 3)) {
        var myRelK = this.getRel(killer, actor.id, actor.name);
        var isCourtKiller = (killer.factionId === "gov_luozhou");
        var isOutlawVictim = (actor.factionId === "sect_xuehou" || actor.factionId === "sect_jieqing" ||
          (actor.infamy || 0) >= 24 || (actor.hidden && (actor.hidden.karma || 0) >= 45));
        if (!(isCourtKiller && isOutlawVictim)) {
          var witnesses = s ? ([s.player].concat(s.npcs || [])).filter(function (w) {
            return w && w.alive && w.id !== killer.id && w.id !== actor.id &&
              w.partyLeaderId !== killer.id && killer.partyLeaderId !== w.id &&
              w.x === actor.x && w.y === actor.y && w.z === actor.z;
          }) : [];
          var kSurfT = (LS.World && LS.World.getTerrainAt) ? LS.World.getTerrainAt(actor.x, actor.y, actor.z) : null;
          var inPublicTown = (actor.z === 0 && ((actor.x === 0 && actor.y === 0) || !!(kSurfT && kSurfT.hasMarket)));
          if (witnesses.length > 0 || inPublicTown) {
            var isVengeanceKill = (myRelK.hatred || 0) >= 50;
            if (isCourtKiller && !isVengeanceKill && LS.World && LS.World.enforceSectDiscipline) {
              LS.World.enforceSectDiscipline(killer, "知法犯法无故滥杀【" + actor.name + "】", 3, true);
            }
            if (killer.factionId !== "gov_luozhou") {
              var rawBounty = actor.rankLv >= 3 ? randInt(16, 45) : (actor.factionId ? randInt(9, 22) : randInt(6, 14));
              var bountyAdd = isVengeanceKill ? Math.max(6, Math.round(rawBounty * 0.65)) : rawBounty;
              killer.bounty = clamp((killer.bounty || 0) + bountyAdd, 0, 200);
            }
            if (LS.World && LS.World.markHeatSpot) {
              LS.World.markHeatSpot(killer, actor.x, actor.y, actor.z, 24, 2);
            }
            if (LS.World && LS.World.getSparseNode) {
              var crimeNd = LS.World.getSparseNode(actor.x, actor.y, 0, false);
              if (crimeNd && crimeNd.security !== undefined) {
                crimeNd.security = Math.max(20, crimeNd.security - 4);
              }
            }
            if (killer.factionId) {
              var kFac = this.getFaction(killer.factionId);
              var sameSectKill = (actor.factionId && actor.factionId === killer.factionId);
              if (kFac && kFac.righteous && LS.World && LS.World.enforceSectDiscipline) {
                LS.World.enforceSectDiscipline(
                  killer,
                  (sameSectKill ? "同室操戈弑杀同门【" : (isVengeanceKill ? "当众私斗手刃【" : "无故滥杀【")) + actor.name + "】",
                  sameSectKill ? 3 : (isVengeanceKill ? 1 : 2)
                );
              }
            }
          }
        }
        // v2.1.6 邪派帮规底线：对外劫掠不问，但在非正式夺位/夺席下无血仇(hatred<45)残杀同门教众，同样受本教帮规惩治
        if (killer.factionId && actor.factionId === killer.factionId) {
          var eFacSame = this.getFaction(killer.factionId);
          if (eFacSame && !eFacSame.righteous && eFacSame.line !== "court" && !eFacSame._inCoupDuel && !eFacSame._inSlotTrial) {
            var relSameEvil = this.getRel(killer, actor.id, actor.name);
            if ((relSameEvil.hatred || 0) < 45 && LS.World && LS.World.enforceSectDiscipline) {
              LS.World.enforceSectDiscipline(killer, "同室操戈无故虐杀本教同门【" + actor.name + "】", 3);
            }
          }
        }
      }

      if (actor.factionId) {
        var fac = this.getFaction(actor.factionId);
        if (fac && fac.leaderId === actor.id && !fac._inCoupDuel) {
          fac.leaderId = null;
          if (LS.World && LS.World.electFactionLeader) {
            LS.World.electFactionLeader(fac, "前任掌权者【" + actor.name + "】身死");
          }
        }
      }

      if (actor.isPlayer) {
        if (s) {
          if (!Array.isArray(s.dynastyChronicles)) s.dynastyChronicles = [];
          var pChronFac = actor.factionId ? this.getFaction(actor.factionId) : null;
          s.dynastyChronicles.unshift({
            gen: s.gen || 1,
            tick: s.tick || 1,
            name: actor.name,
            secularName: actor.secularName || "",
            gender: actor.gender || "男",
            origin: actor.origin || "散人",
            age: actor.age || 16,
            stance: actor.stance || "中庸",
            deathDate: this.formatDate(s),
            cause: fullCause,
            factionName: pChronFac ? pChronFac.name : "布衣散人",
            rank: actor.rank || "散人",
            bestSkillName: LS.Data.getSkillName(bestCombat),
            bestSkillLv: bestVal,
            bestSkillTier: this.getSkillTierLabel(bestCombat, bestVal),
            power: actorPower,
            fame: actor.fame || 0,
            infamy: actor.infamy || 0,
            weaponName: (actor.weaponId && actor.weaponId !== "w_dagger") ? (actor.weaponName || "") : "",
            weaponBonus: (actor.weaponId && actor.weaponId !== "w_dagger") ? (actor.weaponBonus || 0) : 0,
            legacyTag: dyingLegacyTag || "",
            graveId: grave ? grave.id : "",
            x: actor.x, y: actor.y, z: actor.z,
            bio: bio
          });
          if (s.dynastyChronicles.length > 24) s.dynastyChronicles.length = 24;
        }
        if (LS.World && LS.World.setSpeed) LS.World.setSpeed(0);
        this.addLog(
          "important",
          "【命陨立冢】第 " + s.gen + " 世【" + actor.name + "】因「" + fullCause + "」殒命于 (" + actor.x + "," + actor.y + "," + actor.z + ")，享年 " + actor.age + " 岁！原地已立无主遗冢。"
        );
        this.save();
        if (LS.UI && LS.UI.showBiographyModal && grave) {
          LS.UI.showBiographyModal(grave, true);
        }
      } else {
        if (actor.rankLv >= 4 || (s.player && s.player.relLedger[actor.id])) {
          this.addLog("world", "江湖传闻：【" + actor.name + "】（" + actor.rank + "）因「" + fullCause + "」身死于 (" + actor.x + "," + actor.y + "," + actor.z + ")。");
        }
        if (killer && killer.isPlayer && actor.age >= 24 && LS.Events && LS.Events.pushUrgent && Math.random() < 0.32) {
          var childAge = randInt(2, 11);
          LS.Events.pushUrgent({
            type: "orphan_aftermath",
            parentId: actor.id,
            parentName: actor.name,
            childAge: childAge,
            x: actor.x,
            y: actor.y,
            z: actor.z,
            title: "仇敌【" + actor.name + "】伏诛后遗下一名 " + childAge + " 岁幼童",
            desc: "血战落幕，瓦砾旁蜷缩着一名约莫 " + childAge + " 岁的孩童，正是【" + actor.name + "】的骨肉。" +
              (childAge <= 5 ? "孩童尚在懵懂之龄，只怯生生抓着衣角啼哭。" : "孩童眼中惊恐未褪，死死盯着你手中兵刃。"),
            options: ["隐瞒身世收养膝下", "留些碎银托付乡邻寺庙", "拂袖离去任其自生自灭"]
          });
        }
        this.replenishNpcPool();
      }
      return grave;
    },

    digGrave: function (actor, graveId) {
      var s = this.current;
      if (!actor || !actor.alive) return false;
      var g = null;
      for (var i = 0; i < s.graves.length; i++) {
        if (s.graves[i].id === graveId && !s.graves[i].looted) {
          g = s.graves[i];
          break;
        }
      }
      if (!g) return false;
      if (g.x !== actor.x || g.y !== actor.y || g.z !== actor.z) return false;

      g.looted = true;
      g.lootedBy = actor.name;
      g.lootedById = actor.id;

      var gains = [];
      var graveWen = g.wen !== undefined ? g.wen : Math.round((g.silver || 0) * 1000);
      if (graveWen > 0) {
        this.addWen(actor, graveWen);
        gains.push(this.fmtWen(graveWen));
      }
      if (g.manuals && g.manuals.length) {
        var selfDig = this;
        var spDig = (!actor.isPlayer && LS.Events && LS.Events.pickSpecializedMartialPool)
          ? LS.Events.pickSpecializedMartialPool(actor)
          : null;
        var queuedManualCnt = (s && Array.isArray(s.seizedMarketPool))
          ? s.seizedMarketPool.filter(function (lt) { return lt && lt.kind === "manual"; }).length
          : 0;
        g.manuals.forEach(function (mName) {
          var isFrag = mName.indexOf("残篇") !== -1;
          var cleanName = mName.replace("·残篇", "");
          var meta = LS.Data.getManualMeta(cleanName);
          if (!meta) return;
          if (!actor.isPlayer && !isFrag && meta.grade <= 6 && s && queuedManualCnt < 5) {
            var alreadyHas = !!(actor.bookProgress && actor.bookProgress[meta.id]);
            var offSpec = spDig ? (spDig.all.indexOf(meta.skill) === -1) : false;
            var moralRepel = !!(meta.evil && actor.hidden && actor.hidden.kindness >= 56);
            var shaolinForbid = (actor.factionId === "sect_shaolin" &&
              ["jianfa", "anqi", "gongnu", "daofa"].indexOf(meta.skill) !== -1 &&
              !(meta.skill === "daofa" && actor.skills && actor.skills.daofa && actor.skills.daofa.lv >= 45));
            if (alreadyHas || offSpec || moralRepel || shaolinForbid) {
              var darkTombLot = !!(meta.evil || (actor.bounty || 0) >= 3 || (actor.hidden && actor.hidden.kindness < 42));
              var tStartW = Math.max(1500, Math.round((meta.price || 12000) * 0.55));
              if (!Array.isArray(s.seizedMarketPool)) s.seizedMarketPool = [];
              s.seizedMarketPool.push({
                id: "lot_tomb_" + s.tick + "_" + selfDig.randInt(10, 99),
                kind: "manual",
                refId: meta.id,
                isBlackOnly: darkTombLot,
                name: "古墓遗卷《" + meta.name + "》",
                originDesc: "摸金客【" + actor.name + "】掘开已故【" + g.name + "】孤冢盗出寄售之随葬秘谱",
                startWen: tStartW,
                bidWen: tStartW,
                stepWen: Math.max(350, Math.round(tStartW * 0.15)),
                bidderId: null,
                bidderName: "暂无举牌",
                sellerId: actor.id,
                sellerName: darkTombLot ? "蒙面摸金客" : actor.name
              });
              queuedManualCnt++;
              gains.push("遗卷《" + meta.name + "》（已送" + (darkTombLot ? "鬼市暗拍" : "商行雅拍") + "）");
              return;
            }
          }
          var res = LS.State.learnManual(actor, meta, isFrag);
          gains.push("秘籍《" + res.label + "》");
        });
      }
      if (g.weaponBonus > 4 && g.weaponId && g.weaponId !== "w_dagger" && g.weaponName) {
        var gLegacy = g.weaponLegacyTag || (g.isPlayerGen && g.weaponBonus >= 18 ? ("第" + g.isPlayerGen + "世【" + g.name + "】遗兵") : "");
        var gWRes = this.tryAutoEquipWeapon(actor, g.weaponId || "w_iron_sword", g.weaponName, g.weaponBonus, { sellIfUnfit: true, legacyTag: gLegacy });
        if (gWRes.label) gains.push(gWRes.label);
      }
      if (g.bag) {
        Object.keys(g.bag).forEach(function (itemId) {
          var cnt = g.bag[itemId];
          if (cnt > 0) {
            LS.State.addItem(actor, itemId, cnt);
            gains.push(LS.Data.getItemMeta(itemId).name + "×" + cnt);
          }
        });
      }
      var skGain = this.gainSkill(actor, g.echoSkill || "quanzhang", g.echoGain || 4);
      gains.push(LS.Data.getSkillName(g.echoSkill || "quanzhang") + "余韵 +" + skGain);

      if (!g.isPlayerGen) {
        actor.infamy += 4;
        actor.hidden.karma = this.clamp(actor.hidden.karma + 6, 0, 200);
      }

      var summary = (g.isPlayerGen && actor.isPlayer)
        ? ("启开前世（第" + g.isPlayerGen + "世【" + g.name + "】）遗冢承接宿命遗泽，获：" + gains.join("、"))
        : ("掘开【" + g.name + "】之无主遗冢，获：" + gains.join("、"));
      this.recordLife(actor, summary, { explore: 4, kindness: g.isPlayerGen ? 0 : -3 }, true);
      if (actor.isPlayer) {
        this.addLog("important", "【掘冢承遗】你在 (" + g.x + "," + g.y + "," + g.z + ") " + summary + "！");
      }
      this.save();
      return true;
    },

    reincarnatePlayer: function (heirId) {
      var s = this.current;
      var oldPlayer = s.player;
      s.gen += 1;
      s.urgentBox = [];

      var heir = heirId ? this.findActor(heirId) : null;
      if (heir && heir.alive && !heir.isPlayer) {
        var idx = s.npcs.indexOf(heir);
        if (idx !== -1) s.npcs.splice(idx, 1);
        heir.isPlayer = true;
        heir.orientation = "双性恋";
        if (!Array.isArray(heir.mapNotes)) heir.mapNotes = (oldPlayer && Array.isArray(oldPlayer.mapNotes)) ? oldPlayer.mapNotes.slice(0, 20) : [];
        if (!heir.intelLocs || typeof heir.intelLocs !== "object") heir.intelLocs = {};
        if (!heir.omenCd || typeof heir.omenCd !== "object") heir.omenCd = {};
        if (heir.age < 16) {
          heir.age = 16;
          if (heir.rank === "少年" || heir.rank === "流民孤童" || heir.rank === "市井小童" || heir.rank === "亲生幼童") {
            heir.rank = heir.factionId ? LS.Data.getRankTitle(this.getFaction(heir.factionId), 0) : "散人";
          }
          heir.roleTag = "";
        }
        // v2.1.6 传人薪火恩怨延续：按 65% 承继先人未泯血仇(hatred>=60)与大恩(grace>=25)
        var selfRefH = this;
        var inheritedFeuds = 0;
        var inheritedGraces = 0;
        if (oldPlayer && oldPlayer.relLedger) {
          Object.keys(oldPlayer.relLedger).forEach(function (rid) {
            if (rid === heir.id) return;
            var targetN = selfRefH.findActor(rid);
            if (!targetN || !targetN.alive) return;
            var oldR = oldPlayer.relLedger[rid];
            if (!oldR) return;
            if ((oldR.hatred || 0) >= 60) {
              var inhHat = Math.round(oldR.hatred * 0.65);
              var curHR = selfRefH.ensureRel(heir, targetN.id, targetN.name);
              if ((curHR.hatred || 0) < inhHat) {
                curHR.hatred = inhHat;
                if (!curHR.title) curHR.title = "先人血仇";
                curHR.note = "承先人【" + oldPlayer.name + "】未泯血仇";
                inheritedFeuds++;
              }
            } else if ((oldR.grace || 0) >= 25) {
              var inhGrc = Math.round(oldR.grace * 0.65);
              var curGR = selfRefH.ensureRel(heir, targetN.id, targetN.name);
              if ((curGR.grace || 0) < inhGrc) {
                curGR.grace = inhGrc;
                curGR.favor = Math.max(curGR.favor || 0, 28);
                if (!curGR.title) curGR.title = "先人旧恩";
                curGR.note = "感念其对先人【" + oldPlayer.name + "】大恩";
                inheritedGraces++;
              }
            }
          });
        }
        s.player = heir;
        s.destinyConfirmed = true;
        if (this.deriveOccupationId) heir.occupationId = this.deriveOccupationId(heir);
        var legacySuffix = (inheritedFeuds || inheritedGraces)
          ? ("（承继先人血仇 " + inheritedFeuds + " 桩、旧恩 " + inheritedGraces + " 桩）")
          : "";
        this.recordLife(heir, "承继先人【" + (oldPlayer ? oldPlayer.name : "故人") + "】遗志，执掌第 " + s.gen + " 世命途" + legacySuffix, null, true);
        this.addLog(
          "important",
          "【薪火相传 · 第 " + s.gen + " 世】先人已矣，你正式接管【" + heir.name + "】（" + heir.age + "岁·" + heir.rank + "）于 (" + heir.x + "," + heir.y + "," + heir.z + ") 续写乱世" + legacySuffix + "！"
        );
      } else {
        var nextPlayer = this.createActor("player_" + s.gen + "_" + s.tick, 16, true);
        nextPlayer.x = this.randInt(-4, 4);
        nextPlayer.y = this.randInt(-4, 4);
        nextPlayer.z = 0;
        s.player = nextPlayer;
        if (LS.Destiny && LS.Destiny.applyAutoDefaultDestiny) {
          s.destinyConfirmed = false;
          LS.Destiny.applyAutoDefaultDestiny(s, { keepUnconfirmedForUI: true, isReincarnate: true });
        } else {
          s.destinyConfirmed = true;
          var t = LS.World ? LS.World.getTerrainAt(nextPlayer.x, nextPlayer.y, 0) : { name: "乱世荒野" };
          var unlooted = s.graves.filter(function (g) { return !g.looted; }).length;
          this.recordLife(nextPlayer, "十六岁以" + nextPlayer.origin + "之身踏入乱世", null, true);
          this.addLog(
            "important",
            "【轮回重开 · 第 " + s.gen + " 世】乱世岁月未曾停歇，16岁的" + nextPlayer.origin + "【" + nextPlayer.name +
            "】于 (" + nextPlayer.x + "," + nextPlayer.y + ",0) " + t.name + "踏入江湖！（世间现存 " + unlooted + " 座未掘遗冢）"
          );
        }
      }

      if (this.captureMonthStartSnap) {
        s.monthStartSnap = this.captureMonthStartSnap(s);
      }
      this.save();
      if (LS.UI && LS.UI.renderIntentBar) {
        LS.UI.renderIntentBar();
        LS.UI.renderAll();
        if (!s.destinyConfirmed && typeof window !== "undefined" && typeof document !== "undefined" && LS.UI.openDestinyModal) {
          LS.UI.openDestinyModal(true);
        }
      }
    },

    recruitFromBasePop: function (actor) {
      var randInt = this.randInt;
      var clamp = this.clamp;
      var pick = this.pick;
      var s = this.current;
      if (!actor || !actor.factionId) return false;
      var fac = this.getFaction(actor.factionId);
      if (!fac) return false;
      if ((fac.basePop || 0) <= 50) {
        if (actor.isPlayer) this.addLog("normal", "【" + fac.name + "】眼下外门丁口凋敝（仅余 " + (fac.basePop || 0) + " 人），暂难抽调良才。");
        return false;
      }
      if (actor.rankLv < 2 && actor.merit < 20) {
        if (actor.isPlayer) this.addLog("normal", "需至少位列执事/都尉或消耗 20 点功劳，方可自外门选拔良才。");
        return false;
      }
      var sl0Check = (LS.World && LS.World.getRankSlotInfo) ? LS.World.getRankSlotInfo(fac, 0) : { cap: 16, holders: [] };
      var facKids = (s.npcs || []).filter(function (n) { return n && n.alive && n.factionId === fac.id && LS.State.isChild(n); }).length;
      var adultFull = sl0Check.holders.length >= sl0Check.cap;
      if (adultFull && facKids >= 6) {
        if (actor.isPlayer) this.addLog("normal", "【编制已满】【" + fac.name + "】当前在册外门（" + sl0Check.holders.length + "/" + sl0Check.cap + "人）与少年学徒（" + facKids + "人）均已满额，暂无需再从外门抽调。");
        return false;
      }
      if (actor.rankLv < 2) actor.merit -= 20;
      fac.basePop -= 1;
      s.npcSeq = (s.npcSeq || 400) + 1;
      var isYoung = adultFull ? true : (facKids >= 6 ? false : (Math.random() < 0.45));
      var forcedG = fac.maleOnly ? "男" : null;
      var recruit = this.createActor("npc_" + s.npcSeq, isYoung ? randInt(12, 15) : randInt(16, 22), false, isYoung ? "child" : (fac.id === "sect_shaolin" ? "monk" : null), forcedG);
      if (fac.id === "sect_shaolin") this.ordainShaolinMonk(recruit, null, true);
      recruit.attrs.bon = clamp(recruit.attrs.bon + randInt(12, 24), 52, 96);
      recruit.attrs.int = clamp(recruit.attrs.int + randInt(8, 20), 48, 95);
      var mainSk = (fac.coreSkills && fac.coreSkills.length && LS.Data.COMBAT_SKILLS.indexOf(fac.coreSkills[0]) !== -1) ? fac.coreSkills[0] : pick(LS.Data.COMBAT_SKILLS);
      recruit.skills[mainSk].apt = randInt(72, 98);
      recruit.factionId = fac.id;
      recruit.rankLv = 0;
      recruit.rank = isYoung ? (fac.line === "court" ? "亲卫少年" : (fac.id === "sect_shaolin" ? "小沙弥" : "内门剑童")) : LS.Data.getRankTitle(fac, 0);
      recruit.roleTag = isYoung ? recruit.rank : "";
      recruit.x = fac.x;
      recruit.y = fac.y;
      recruit.z = fac.z;
      this.calibrateRighteousHidden(recruit, fac);
      if (!isYoung) this.grantInitialFactionManuals(recruit, fac);
      recruit.occupationId = this.deriveOccupationId(recruit);
      this.adjustRel(recruit, actor, { favor: 32, grace: 24 }, isYoung ? "师徒" : "同门");
      this.adjustRel(actor, recruit, { favor: 25 }, isYoung ? "师徒" : "同门");
      this.recordLife(recruit, "获【" + actor.name + "】慧眼识珠，自【" + fac.name + "】外门人海中提拔入室", { discipline: 4 }, true);
      s.npcs.push(recruit);
      if (actor.isPlayer) {
        this.addLog(
          "important",
          "【外门选苗】你在【" + fac.name + "】演武场校阅外门弟子，物色出根骨奇佳的 " + recruit.age + " 岁苗子【" + recruit.name +
          "】（根骨 " + recruit.attrs.bon + " · " + LS.Data.getSkillName(mainSk) + "资质 " + recruit.skills[mainSk].apt + "），正式录入门墙！"
        );
      }
      return recruit;
    },

    replenishNpcPool: function () {
      var randInt = this.randInt;
      var pick = this.pick;
      var s = this.current;
      if (!s) return;
      var aliveList = [];
      var importantDead = [];
      var pRel = s.player ? s.player.relLedger : {};
      for (var i = 0; i < s.npcs.length; i++) {
        var n = s.npcs[i];
        if (n.alive) aliveList.push(n);
        else if (pRel[n.id] && importantDead.length < 24) importantDead.push(n);
      }
      var merchantCount = aliveList.filter(function (x) { return x.roleTag === "四方行商"; }).length;
      var outsideCount = aliveList.filter(function (x) { return !!x.outsideSect; }).length;
      var marketHubs = [
        { x: 0, y: 0 }, { x: -4, y: 4 }, { x: 3, y: -3 }, { x: 4, y: 3 }, { x: 2, y: 0 }
      ];
      while (aliveList.length < 320) {
        s.npcSeq = (s.npcSeq || 360) + 1;
        var needMerchant = merchantCount < 12;
        if (!needMerchant && outsideCount < 16 && Math.random() < 0.16 && LS.Data.OUTSIDE_SECTS && LS.Data.OUTSIDE_SECTS.length) {
          var oSect = pick(LS.Data.OUTSIDE_SECTS);
          var oFg = oSect.femaleOnly ? "女" : null;
          var wFresh = this.createActor("npc_" + s.npcSeq, randInt(20, 44), false, null, oFg);
          wFresh.outsideSect = oSect.name;
          wFresh.roleTag = oSect.name + "游侠";
          wFresh.rank = wFresh.roleTag;
          var oManuals = LS.Data.MANUALS.filter(function (m) { return m.factionId === oSect.id && m.grade >= 4; });
          if (oManuals.length) {
            var om = pick(oManuals);
            this.acquireManual(wFresh, om, { initPct: randInt(35, 85) });
            if (wFresh.skills[om.skill]) {
              wFresh.skills[om.skill].apt = Math.max(wFresh.skills[om.skill].apt, randInt(58, 86));
              var capO = this.getEffectiveSkillCap(wFresh, om.skill);
              wFresh.skills[om.skill].lv = Math.max(wFresh.skills[om.skill].lv, this.clamp(randInt(30, 64), 20, capO));
            }
          }
          this.equipMatchingStarterWeapon(wFresh, 1);
          var wHub = marketHubs[outsideCount % marketHubs.length];
          wFresh.x = wHub.x; wFresh.y = wHub.y; wFresh.z = 0;
          wFresh.occupationId = this.deriveOccupationId(wFresh);
          outsideCount++;
          aliveList.push(wFresh);
          continue;
        }
        var roleRoll = Math.random();
        var preset = needMerchant
          ? "merchant"
          : (roleRoll < 0.03 ? "doctor" : (roleRoll < 0.05 ? "smith" : (roleRoll < 0.08 ? "seer" : (roleRoll < 0.13 ? "charlatan" : (roleRoll < 0.25 ? "child" : null)))));
        var age = preset === "merchant"
          ? randInt(22, 52)
          : ((preset === "doctor" || preset === "seer" || preset === "smith") ? randInt(30, 56) : (preset === "child" ? randInt(6, 14) : randInt(16, 30)));
        var fresh = this.createActor("npc_" + s.npcSeq, age, false, preset);
        if (preset === "merchant") {
          var mHub = marketHubs[merchantCount % marketHubs.length];
          fresh.x = mHub.x;
          fresh.y = mHub.y;
          fresh.z = 0;
          merchantCount++;
        } else {
          fresh.x = randInt(-6, 6);
          fresh.y = randInt(-6, 6);
          fresh.z = 0;
        }
        if (!preset && Math.random() < 0.30 && s.factions.length > 0) {
          var eligible = s.factions.filter(function (f) {
            if (f.maleOnly && fresh.gender !== "男") return false;
            var capTbl = f.line === "court" ? LS.Data.RANK_CAPS.court : (f.isHQ ? LS.Data.RANK_CAPS.hq : LS.Data.RANK_CAPS.branch);
            var cap0 = capTbl[0] !== undefined ? capTbl[0] : 16;
            var cur0 = aliveList.filter(function (x) { return x.factionId === f.id && x.rankLv === 0 && x.age >= 16; }).length;
            return cur0 < cap0;
          });
          if (eligible.length) {
            var fac = pick(eligible);
            if (fac.id === "sect_shaolin") this.ordainShaolinMonk(fresh, null, true);
            fresh.factionId = fac.id;
            fresh.rankLv = 0;
            fresh.rank = LS.Data.getRankTitle(fac, 0);
            this.calibrateRighteousHidden(fresh, fac);
            this.grantInitialFactionManuals(fresh, fac);
            if (Math.random() < 0.76) {
              fresh.x = fac.x;
              fresh.y = fac.y;
              fresh.z = fac.z;
            }
          }
        } else if (preset === "child" && Math.random() < 0.25 && s.factions.length > 0) {
          var kElig = s.factions.filter(function (f) {
            if (f.maleOnly && fresh.gender !== "男") return false;
            var kidCnt = aliveList.filter(function (x) { return x.factionId === f.id && x.age < 16; }).length;
            return kidCnt < 5;
          });
          if (kElig.length) {
            var kFac = pick(kElig);
            if (kFac.id === "sect_shaolin") this.ordainShaolinMonk(fresh, null, true);
            fresh.factionId = kFac.id;
            fresh.rankLv = 0;
            fresh.rank = kFac.line === "court" ? "军营小厮" : (kFac.id === "sect_shaolin" ? "小沙弥" : "山门学徒");
            fresh.roleTag = fresh.rank;
            fresh.x = kFac.x; fresh.y = kFac.y; fresh.z = kFac.z;
          }
        }
        fresh.occupationId = this.deriveOccupationId(fresh);
        aliveList.push(fresh);
      }
      s.npcs = aliveList.concat(importantDead);
    },

    // v2.1.5 全阶门派初始武库与内外修为同步校准（根治镇守使/长老零内功空心化，精准对齐六阶江湖战力金字塔）
    grantInitialFactionManuals: function (actor, fac) {
      if (!actor || !fac) return;
      var rLv = Math.max(0, actor.rankLv || 0);
      var minG = rLv >= 5 ? 1 : (rLv >= 4 ? 2 : (rLv >= 3 ? 4 : (rLv >= 2 ? 5 : (rLv >= 1 ? 7 : 8))));
      if (!fac.isHQ && minG < 4) minG = 4;
      var pool = LS.Data.getManualsByFaction(fac.id, minG).slice();
      if (!pool.length) {
        pool = LS.Data.MANUALS.filter(function (m) { return !m.factionId && m.grade >= Math.max(7, minG); });
      }
      if (rLv >= 2) pool.sort(function (a, b) { return a.grade - b.grade; });
      else pool.sort(function (a, b) { return b.grade - a.grade; });

      var outerPool = pool.filter(function (m) { return LS.Data.COMBAT_SKILLS.indexOf(m.skill) !== -1; });
      var ngPool = pool.filter(function (m) { return m.skill === "neigong"; });
      if (!ngPool.length) {
        ngPool = LS.Data.MANUALS.filter(function (m) {
          return m.skill === "neigong" && !m.evil && (!m.factionId || (rLv >= 3 && m.grade >= Math.max(4, minG) && m.grade <= 7));
        }).sort(function (a, b) { return rLv >= 2 ? (a.grade - b.grade) : (b.grade - a.grade); });
      }
      var bodyPool = pool.filter(function (m) { return m.skill === "qinggong" || m.skill === "huti"; });
      if (!bodyPool.length) {
        bodyPool = LS.Data.MANUALS.filter(function (m) { return (m.skill === "qinggong" || m.skill === "huti") && !m.factionId; });
      }

      var chosen = [];
      if (outerPool.length > 0) chosen.push(outerPool[0]);
      if (ngPool.length > 0 && rLv >= 1) chosen.push(ngPool[0]);
      if (rLv >= 3 && bodyPool.length > 0) chosen.push(bodyPool[0]);
      if (rLv >= 4 && outerPool.length > 1) chosen.push(outerPool[1]);
      if (!chosen.length && pool.length > 0) chosen.push(pool[0]);

      var rankBands = {
        0: { main: [18, 29], ng: [12, 22], body: [10, 20], pct: [20, 50] },
        1: { main: [36, 54], ng: [26, 40], body: [22, 36], pct: [35, 68] },
        2: { main: [63, 84], ng: [48, 66], body: [40, 58], pct: [52, 85] },
        3: { main: [97, 120], ng: [74, 94], body: [56, 78], pct: [68, 95] },
        4: { main: [132, 156], ng: [106, 132], body: [82, 108], pct: [78, 100] },
        5: { main: [171, 194], ng: [142, 174], body: [110, 138], pct: [88, 100] }
      };
      var band = rankBands[this.clamp(rLv, 0, 5)] || rankBands[0];
      var self = this;

      chosen.forEach(function (m) {
        var initPct = self.randInt(band.pct[0], band.pct[1]);
        if (actor.skills[m.skill] && rLv >= 2) {
          var gRule = LS.Data.getGradeRule(m.grade);
          actor.skills[m.skill].apt = Math.max(actor.skills[m.skill].apt, Math.min(97, gRule.aptReq + self.randInt(2, 14)));
        }
        self.acquireManual(actor, m, { initPct: initPct });
        var targetRange = m.skill === "neigong" ? band.ng : ((m.skill === "qinggong" || m.skill === "huti") ? band.body : band.main);
        self.ensureSkillLvWithAptFloor(actor, m.skill, Math.max(actor.skills[m.skill].lv, self.randInt(targetRange[0], targetRange[1])));
      });

      // 确保中高层即便本门缺内轻护专属秘谱，内功与轻功/护体根基亦与职级匹配，绝不空心
      this.ensureSkillLvWithAptFloor(actor, "neigong", Math.max(actor.skills.neigong.lv, this.randInt(band.ng[0], band.ng[1])));
      if (rLv >= 2) {
        var bodySk = (fac.id === "sect_shaolin" || fac.line === "court") ? "huti" : "qinggong";
        this.ensureSkillLvWithAptFloor(actor, bodySk, Math.max(actor.skills[bodySk].lv, this.randInt(band.body[0], band.body[1])));
      }

      if (rLv >= 2) {
        var maxTier = rLv >= 5 ? 3 : 2;
        this.equipMatchingStarterWeapon(actor, maxTier);
        var preferLight = (fac.id === "sect_shaolin" || fac.id === "sect_wudang" || fac.id === "sect_baihua" || fac.id === "sect_jieqing" || (actor.skills.qinggong && actor.skills.qinggong.lv >= 55));
        if (rLv >= 4) {
          this.equipArmor(actor, preferLight ? "a_soft" : "a_chain");
        } else {
          this.equipArmor(actor, "a_leather");
        }
      } else if (!this.isChild(actor)) {
        this.equipMatchingStarterWeapon(actor, rLv >= 1 ? 1 : 0);
      }
    }
  });
})(window.LS = window.LS || {});
