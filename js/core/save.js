(function (LS) {
  "use strict";

  function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
  function clamp(val, min, max) { return Math.max(min, Math.min(max, val)); }
  function pick(arr) { return arr[randInt(0, arr.length - 1)]; }

  LS.State = LS.State || {};

  LS.extend(LS.State, {
    normalizeActor: function (a, actorNameMap, skIds, migTick) {
      if (!a) return;
      var self = this;
      var wasPacked = Array.isArray(a._sk);
      a.isPlayer = !!a.isPlayer;
      if (a.alive === undefined) a.alive = true;
      a.secularName = a.secularName || a.sn || "";
      if (a.sn !== undefined) delete a.sn;
      if (a.isPlayer) {
        if (!Array.isArray(a.mapNotes)) a.mapNotes = [];
        if (!a.intelLocs || typeof a.intelLocs !== "object") a.intelLocs = {};
      }
      this.syncMoney(a);
      if (!a.gender) a.gender = Math.random() < 0.5 ? "男" : "女";
      if (!a.orientation) {
        if (a.isPlayer) {
          a.orientation = "双性恋";
        } else {
          var r = Math.random();
          a.orientation = r < 0.86 ? "异性恋" : (r < 0.95 ? "双性恋" : "同性恋");
        }
      }
      if (!a.origin) a.origin = "乱世散人";
      if (a.roleTag === undefined) a.roleTag = "";
      if (a.outsideSect === undefined) a.outsideSect = "";
      a.x = Number(a.x) || 0;
      a.y = Number(a.y) || 0;
      a.z = Number(a.z) || 0;
      if (a.travel === undefined) a.travel = null;
      if (a.autoDest === undefined) a.autoDest = null;
      if (a.stamina === undefined) a.stamina = 100;

      if (!a.weaponId) a.weaponId = "w_dagger";
      if (!a.armorId) a.armorId = "a_cloth";
      var wMeta = LS.Data.getWeaponMeta(a.weaponId);
      var aMeta = LS.Data.getArmorMeta(a.armorId);
      if (a.weaponDur === undefined) a.weaponDur = 100;
      if (a.armorDur === undefined) a.armorDur = 100;
      if (!a.weaponName) a.weaponName = wMeta.name;
      else a.weaponName = String(a.weaponName).replace(/^百炼·(?=百炼)/, "").replace(/^玄铁·(?=玄铁)/, "");
      if (!a.armorName) a.armorName = aMeta.name;
      if (a.weaponBonus === undefined) a.weaponBonus = wMeta.power || 0;
      if (a.armorBonus === undefined) a.armorBonus = aMeta.def || 0;
      if (a.weaponPoison === undefined) a.weaponPoison = null;
      if (!a.weaponLegacyTag || a.weaponId === "w_dagger") a.weaponLegacyTag = "";

      if (!a.lodging) a.lodging = "inn";
      if (!a.jobId) a.jobId = "auto";
      if (!a.trainFocus) a.trainFocus = "auto";
      if (!a.cartId) a.cartId = "cart_none";
      if (!a.cargo || typeof a.cargo !== "object") a.cargo = {};
      if (a.freeMealTick === undefined) a.freeMealTick = 0;
      if (a.seekingLivelihood === undefined) a.seekingLivelihood = false;
      if (a.monthDutyDays === undefined) a.monthDutyDays = 0;
      if (a.consecutiveNoDutyMonths === undefined) a.consecutiveNoDutyMonths = 0;
      if (a.wildForagedTick === undefined) a.wildForagedTick = 0;
      if (a.wildForagedUntilTick === undefined) a.wildForagedUntilTick = a.wildForagedTick || 0;
      if (a.busyTick === undefined) a.busyTick = 0;
      if (a.activeOverrideTag === undefined) a.activeOverrideTag = "";
      if (a.lastLivingStr === undefined) a.lastLivingStr = "";
      if (a.literacyExp === undefined) a.literacyExp = this.literacyPctToExp(15);

      if (a.fame === undefined) a.fame = 0;
      if (a.infamy === undefined) a.infamy = 0;
      if (a.bounty === undefined) a.bounty = 0;
      if (a.factionId === undefined) a.factionId = null;
      if (!a.rank) a.rank = this.isChild(a) ? "少年" : "散人";
      if (a.rankLv === undefined) a.rankLv = a.factionId ? 0 : -1;
      if (a.merit === undefined) a.merit = 0;
      if (a.contrib === undefined) a.contrib = wasPacked ? 0 : Math.round((a.merit || 0) * 0.5);
      if (a.troops === undefined) a.troops = 0;
      if (!a.intent) a.intent = "survive";
      if (a.starveDays === undefined) a.starveDays = 0;

      if (a.partyLeaderId === undefined) a.partyLeaderId = null;
      if (!Array.isArray(a.partyMembers)) a.partyMembers = [];
      if (a.partyRole === undefined) a.partyRole = "";
      if (a.partyWageWen === undefined) a.partyWageWen = 0;
      if (a.awaitingJailedLeader === undefined) a.awaitingJailedLeader = false;
      if (a.pregnancy === undefined) a.pregnancy = null;
      if (a.birthParentId === undefined) a.birthParentId = null;
      if (a.birthParentName === undefined) a.birthParentName = "";
      if (a.secretKillerId === undefined) a.secretKillerId = null;
      if (a.adoptedById === undefined) a.adoptedById = null;
      if (a.truthRevealed === undefined) a.truthRevealed = false;

      if (!Array.isArray(a.estates)) a.estates = [];
      if (a.jobSlotId === undefined) a.jobSlotId = null;
      if (a.jobRoleType === undefined) a.jobRoleType = "";
      if (a.jobSubIdx === undefined) a.jobSubIdx = 0;
      if (a.jobTenureDays === undefined) a.jobTenureDays = 0;
      if (a.jobPerf === undefined) a.jobPerf = 0;
      if (a.shopAuditCdTick === undefined) a.shopAuditCdTick = 0;
      if (a.jobAbsentDays === undefined) a.jobAbsentDays = 0;
      if (a.prison === undefined) a.prison = null;
      if (a.cangue === undefined) a.cangue = null;
      if (a.cangueDays === undefined) a.cangueDays = 0;
      if (!Array.isArray(a.tattoos)) a.tattoos = [];
      if (!Array.isArray(a.expelledFactions)) a.expelledFactions = [];
      if (a.promoteCdTick === undefined) a.promoteCdTick = 0;
      if (a.schemingTargetId === undefined) a.schemingTargetId = null;
      if (a.schemingUntilTick === undefined) a.schemingUntilTick = 0;
      if (a.merchantTargetSrc === undefined) a.merchantTargetSrc = null;
      if (a.heatSpot === undefined) a.heatSpot = null;
      if (a.divineForgeCdTick === undefined) a.divineForgeCdTick = 0;
      if (!a.socialCd || typeof a.socialCd !== "object") a.socialCd = {};
      if (a.goalUntilTick === undefined) a.goalUntilTick = 0;
      if (a.dyingElderCdTick === undefined) a.dyingElderCdTick = 0;
      if (!a.vaultDenyCd || typeof a.vaultDenyCd !== "object") a.vaultDenyCd = {};
      if (!a.teachCd || typeof a.teachCd !== "object") a.teachCd = {};
      if (!a.breakAccum || typeof a.breakAccum !== "object") a.breakAccum = {};
      if (!a.breakCd || typeof a.breakCd !== "object") a.breakCd = {};
      if (!a.fameDuelCd || typeof a.fameDuelCd !== "object") a.fameDuelCd = {};
      if (a.tonicUntilTick === undefined) a.tonicUntilTick = 0;
      if (!a.poxuanCd || typeof a.poxuanCd !== "object") a.poxuanCd = {};
      if (!a.consignBookCd || typeof a.consignBookCd !== "object") a.consignBookCd = {};
      if (!a.omenCd || typeof a.omenCd !== "object") a.omenCd = {};
      if (a.sameSectAbuseCnt === undefined) a.sameSectAbuseCnt = 0;

      var canonSk = skIds || this.getCanonicalSkillIds();
      if (Array.isArray(a._sk)) {
        var unpackedSk = {};
        for (var si = 0; si < canonSk.length; si++) {
          var sid = canonSk[si];
          unpackedSk[sid] = {
            apt: Number(a._sk[si * 2]) || 30,
            lv: Number(a._sk[si * 2 + 1]) || 0
          };
        }
        a.skills = unpackedSk;
        delete a._sk;
      } else if (!a.skills || typeof a.skills !== "object") {
        a.skills = {};
      }
      var allCanonSk = this.getCanonicalSkillIds();
      var rawExp = (a.skillExp && typeof a.skillExp === "object") ? a.skillExp : {};
      var fullExp = {};
      var idSeed = 0;
      for (var hi = 0; hi < String(a.id || "a").length; hi++) {
        idSeed = (idSeed * 31 + String(a.id || "a").charCodeAt(hi)) % 997;
      }
      for (var ci = 0; ci < allCanonSk.length; ci++) {
        var cSid = allCanonSk[ci];
        if (!a.skills[cSid]) {
          var hVal = (idSeed + ci * 37) % 53;
          var migApt = clamp(28 + hVal, 24, 84);
          var migLv = 0;
          if ((a.age || 16) >= 16) {
            if (cSid === "suanchou" && ((a.skills.shangjia && a.skills.shangjia.lv >= 25) || a.origin === "破落书生")) {
              migLv = Math.min(42, Math.round(((a.skills.shangjia ? a.skills.shangjia.lv : 18) * 0.55) + 6));
            } else if (cSid === "jianshang" && (a.origin === "破落书生" || a.roleTag === "隐世术士" || (a.skills.zaxue && a.skills.zaxue.lv >= 26))) {
              migLv = Math.min(40, Math.round(((a.skills.zaxue ? a.skills.zaxue.lv : 16) * 0.5) + 5));
            } else if (cSid === "paochu" && (a.origin === "药铺杂役" || a.origin === "道观火工" || (a.skills.koucai && a.skills.koucai.lv >= 24))) {
              migLv = Math.min(36, 8 + (hVal % 14));
            } else if (cSid === "nongshi" && (a.origin === "流民孤儿" || (a.skills.cailie && a.skills.cailie.lv >= 20))) {
              migLv = Math.min(38, Math.round(((a.skills.cailie ? a.skills.cailie.lv : 14) * 0.55) + 4));
            } else {
              migLv = hVal % 7;
            }
          }
          a.skills[cSid] = { apt: migApt, lv: 0 };
          if (migLv > 0 && this.ensureSkillLvWithAptFloor) {
            this.ensureSkillLvWithAptFloor(a, cSid, migLv);
          }
        }
        fullExp[cSid] = Math.max(0, Math.round(Number(rawExp[cSid]) || 0));
      }
      if (a.skills.yishu && a.skills.dushu) {
        var syncMedApt = Math.max(a.skills.yishu.apt || 28, a.skills.dushu.apt || 28);
        a.skills.yishu.apt = syncMedApt;
        a.skills.dushu.apt = syncMedApt;
      }
      a.skillExp = fullExp;

      var rawBP = (a.bookProgress && typeof a.bookProgress === "object") ? a.bookProgress : {};
      var fullBP = {};
      Object.keys(rawBP).forEach(function (bid) {
        var v = rawBP[bid];
        if (typeof v === "number") {
          fullBP[bid] = { exp: Math.max(0, Math.round(v)), stolen: false, secretTaught: false };
        } else if (Array.isArray(v)) {
          var fl = Number(v[1]) || 0;
          fullBP[bid] = { exp: Math.max(0, Math.round(Number(v[0]) || 0)), stolen: !!(fl & 1), secretTaught: !!(fl & 2) };
        } else if (v && typeof v === "object") {
          fullBP[bid] = { exp: Math.max(0, Math.round(Number(v.exp) || 0)), stolen: !!v.stolen, secretTaught: !!v.secretTaught };
        }
      });
      a.bookProgress = fullBP;

      var rawW = (a.wounds && typeof a.wounds === "object") ? a.wounds : {};
      var fullW = {};
      LS.Data.BODY_PARTS.forEach(function (bp) {
        var curW = rawW[bp.id];
        if (Array.isArray(curW)) {
          fullW[bp.id] = { ext: Math.max(0, Number(curW[0]) || 0), int: Math.max(0, Number(curW[1]) || 0) };
        } else if (curW && typeof curW === "object") {
          fullW[bp.id] = { ext: Math.max(0, Number(curW.ext) || 0), int: Math.max(0, Number(curW.int) || 0) };
        } else {
          fullW[bp.id] = { ext: 0, int: 0 };
        }
      });
      a.wounds = fullW;

      var rawP = (a.poisons && typeof a.poisons === "object") ? a.poisons : {};
      var fullP = {};
      LS.Data.POISONS.forEach(function (po) {
        fullP[po.id] = Math.max(0, Number(rawP[po.id]) || 0);
      });
      a.poisons = fullP;

      if (!Array.isArray(a.chronics)) a.chronics = [];
      if (!Array.isArray(a.traits)) a.traits = [];
      if (!a.bag || typeof a.bag !== "object") a.bag = {};
      if (a.isPlayer) {
        if (!Array.isArray(a.gearBag)) a.gearBag = [];
        if (!a.lockedItems || typeof a.lockedItems !== "object") a.lockedItems = {};
        if (a.schedule === undefined) a.schedule = null;
      }

      if (a.hidden && typeof a.hidden === "object") {
        if (a.hidden.greed !== undefined) delete a.hidden.greed;
        if (a.hidden.chronicProg === undefined) a.hidden.chronicProg = 0;
        if (a.hidden.karma === undefined) a.hidden.karma = 0;
        if (a.hidden.lecherCount === undefined) a.hidden.lecherCount = 0;
      }

      if (Array.isArray(a.lifeLedger)) {
        a.lifeLedger = a.lifeLedger.map(function (e) {
          if (Array.isArray(e)) {
            var et = Number(e[0]) || 1;
            return { tick: et, date: self.tickToDate(et), text: String(e[1] || ""), major: !!e[2] };
          }
          return e;
        }).filter(Boolean);
      } else {
        a.lifeLedger = [];
      }

      if (a.relLedger && typeof a.relLedger === "object") {
        var normRel = {};
        var defLastT = migTick || (this.current && this.current.tick) || 1;
        Object.keys(a.relLedger).forEach(function (rid) {
          var rv = a.relLedger[rid];
          if (!rv || typeof rv !== "object") return;
          var fv = Number(rv.favor !== undefined ? rv.favor : rv.f) || 0;
          var hv = Number(rv.hatred !== undefined ? rv.hatred : rv.h) || 0;
          var ev = Number(rv.fear !== undefined ? rv.fear : rv.e) || 0;
          var gv = Number(rv.grace !== undefined ? rv.grace : rv.g) || 0;
          var cv = Number(rv.covet !== undefined ? rv.covet : rv.cv) || 0;
          var envV = Number(rv.envy !== undefined ? rv.envy : rv.ev2) || 0;
          var spV = Number(rv.suspicion !== undefined ? rv.suspicion : rv.sp) || 0;
          var scV = Number(rv.scorn !== undefined ? rv.scorn : rv.sc) || 0;
          var lvV = Number(rv.leverage !== undefined ? rv.leverage : rv.lv) || 0;
          var lnV = rv.leverageNote || rv.ln || "";
          var tv = rv.title || rv.t || "";
          var estMet = clamp(1 + Math.floor((Math.abs(fv) + hv + gv) / 12), 1, 8);
          var rawMet = Number(rv.met !== undefined ? rv.met : rv.m);
          var noteVal = rv.note || rv.k || (tv ? ("结下「" + tv + "」因果") : "");
          if (!a.isPlayer && hv > 0 && !cv && !spV && !envV && /家藏旧谱.*暗起贪念/.test(noteVal)) {
            cv = Math.max(36, hv || 36);
            hv = 0;
          } else if (!a.isPlayer && hv > 0 && !spV && /盘查盯梢/.test(noteVal)) {
            spV = Math.max(36, hv || 36);
            hv = 0;
          }
          if (tv && /师徒|伴侣|义亲|结义/.test(tv) && /茶肆|点到为止|闲话/.test(noteVal)) {
            noteVal = "结下「" + tv + "」因果";
          } else if (hv === 0 && fv > 5 && /交恶|深隙/.test(noteVal)) {
            noteVal = "前嫌渐消重归和睦";
          }
          normRel[rid] = {
            id: rid,
            name: rv.name || rv.n || (actorNameMap && actorNameMap[rid]) || "故人",
            favor: fv,
            hatred: hv,
            fear: ev,
            grace: gv,
            covet: cv,
            envy: envV,
            suspicion: spV,
            scorn: scV,
            leverage: lvV,
            leverageNote: lnV,
            title: tv,
            lastTick: Number(rv.lastTick !== undefined ? rv.lastTick : rv.l) || defLastT,
            met: rawMet > 0 ? rawMet : (wasPacked ? 1 : estMet),
            note: noteVal,
            loc: Array.isArray(rv.loc || rv.c) ? (rv.loc || rv.c) : null
          };
        });
        a.relLedger = normRel;
      } else {
        a.relLedger = {};
      }

      if (!a.alive) {
        a.seekingLivelihood = false;
        a.activeOverrideTag = "";
        a.heatSpot = null;
        a.prison = null;
        a.cangue = null;
        a.cangueDays = 0;
        a.schemingTargetId = null;
        a.schemingUntilTick = 0;
        a.cargo = {};
      }
      if (a.factionId && a.outsideSect) {
        a.outsideSect = "";
        if (/游侠$/.test(a.roleTag || "")) a.roleTag = "";
      }
      if (a.hidden && this.deriveStanceFromHidden) {
        a.stance = this.deriveStanceFromHidden(a.hidden, a.stance || null);
      }
      if (this.deriveOccupationId) {
        a.occupationId = this.deriveOccupationId(a);
      } else if (LS.Industry && LS.Industry.deriveNpcOccupation) {
        a.occupationId = LS.Industry.deriveNpcOccupation(a);
      }
      if (!Array.isArray(a.manuals)) {
        a.manuals = [];
        Object.keys(a.bookProgress).forEach(function (bid) {
          var bm = LS.Data.getManualMeta(bid);
          if (bm && a.manuals.indexOf(bm.name) === -1) a.manuals.push(bm.name);
        });
      } else {
        a.manuals.forEach(function (mn) {
          var meta = LS.Data.getManualMeta(mn);
          if (meta && !a.bookProgress[meta.id]) {
            self.acquireManual(a, meta, { initPct: mn.indexOf("残篇") !== -1 ? 35 : 75 });
          }
        });
      }
      this.pruneRelLedger(a);
    },

    migrateLegacyWorld: function (parsed) {
      if (!parsed) return;
      var self = this;
      var savedSkIds = Array.isArray(parsed._skIds) ? parsed._skIds : null;
      delete parsed._fmt;
      delete parsed._skIds;

      if (Array.isArray(parsed.logs)) {
        parsed.logs = parsed.logs.map(function (lg) {
          var item = lg;
          if (Array.isArray(lg)) {
            var lt = Number(lg[0]) || 1;
            item = { tick: lt, time: self.tickToDate(lt), tag: lg[1] || "normal", text: String(lg[2] || ""), check: lg[3] || "" };
          }
          if (item && self.classifyLogEntry) {
            var cls = self.classifyLogEntry(item.tag, item.text, item.check);
            item.cat = cls.cat;
            item.major = cls.major;
          }
          return item;
        }).filter(Boolean);
      } else {
        parsed.logs = [];
      }

      if (Array.isArray(parsed.factions)) {
        parsed.factions.forEach(function (f) {
          if (f.isHQ === undefined) f.isHQ = (f.id === "gov_luozhou" || f.id === "sect_shaolin" || f.id === "sect_songyang");
          if (f.maxRankLv === undefined) f.maxRankLv = f.isHQ ? 5 : 3;
          if (f.righteous === undefined) f.righteous = (f.id !== "sect_xuehou" && f.id !== "sect_jieqing" && f.id !== "cult_youming");
          if (f.taxRateMult === undefined) f.taxRateMult = 1.0;
          self.syncFactionTreasury(f);
        });
      }
      var facMap = {};
      if (Array.isArray(parsed.factions)) {
        parsed.factions.forEach(function (f) { facMap[f.id] = f; });
      }
      var allActors = [parsed.player].concat(parsed.npcs || []);
      var actorMapMig = {};
      var actorNameMap = {};
      allActors.forEach(function (a) {
        if (a && a.id) {
          // v2.1.6_3 必须在任何 normalizeActor / pruneRelLedger 运行前预先还原全部存活标志，严防把未归一化的活人误判为亡者删光人脉！
          if (a.alive === undefined) a.alive = true;
          actorMapMig[a.id] = a;
          if (a.name) actorNameMap[a.id] = a.name;
        }
      });

      var prevCurrent = this.current;
      this.current = parsed;
      this.rebuildActorIndex(parsed);
      var migTick = parsed.tick || 1;
      allActors.forEach(function (a) {
        if (!a) return;
        self.normalizeActor(a, actorNameMap, savedSkIds, migTick);
        if (a.alive) {
          if (a.prison) {
            if (!Array.isArray(a.prison.seizedItems)) a.prison.seizedItems = [];
            if (a.cargo && typeof a.cargo === "object") {
              Object.keys(a.cargo).forEach(function (gid) {
                var ce = a.cargo[gid];
                if (ce && ce.qty > 0) {
                  var gm = LS.Data.getGoodMeta(gid);
                  a.prison.seizedItems.push({
                    kind: "cargo",
                    id: gid,
                    name: (gm ? gm.name : gid) + "×" + ce.qty + "担",
                    count: ce.qty,
                    avgCost: ce.avgCost || 0
                  });
                }
              });
              a.cargo = {};
            }
            a.activeOverrideTag = a.prison.executionDays
              ? ("死牢候斩 余" + a.prison.executionDays + "日")
              : ("身陷囹圄 余" + a.prison.daysLeft + "日");
          } else if (a.cangue || (a.cangueDays || 0) > 0) {
            var cLeftM = a.cangue ? a.cangue.daysLeft : a.cangueDays;
            a.activeOverrideTag = "枷号示众 余" + cLeftM + "日";
          }
          if (a.schemingTargetId) {
            var scTargetM = actorMapMig[a.schemingTargetId];
            if (migTick > (a.schemingUntilTick || 0) || !scTargetM || !scTargetM.alive || scTargetM.prison) {
              a.schemingTargetId = null;
              a.schemingUntilTick = 0;
            }
          }
          if (a.heatSpot && migTick > (a.heatSpot.untilTick || 0)) {
            a.heatSpot = null;
          }
        }
        if (!a.isPlayer && a.factionId && facMap[a.factionId] && facMap[a.factionId].righteous &&
            (a.bounty || 0) < 3 && (!a.hidden || (a.hidden.karma || 0) < 35) && self.calibrateRighteousHidden) {
          self.calibrateRighteousHidden(a, facMap[a.factionId]);
        }
        if (a.lodging === "deluxe" && self.getTotalWen(a) < 1000) {
          a.lodging = "inn";
        }
        if (a.factionId && a.partyLeaderId) {
          var migLead = actorMapMig[a.partyLeaderId];
          if (migLead && Array.isArray(migLead.expelledFactions) && migLead.expelledFactions.indexOf(a.factionId) !== -1) {
            self.leaveParty(a);
          }
        }
        if (!a.isPlayer && !self.isChild(a) && self.isShaolinWeaponForbidden && self.isShaolinWeaponForbidden(a, a.weaponId)) {
          self.equipMatchingStarterWeapon(a, a.rankLv >= 2 ? 2 : 1);
        }
        // v2.1.4 佛门法号与俗名双向迁移：在寺僧补齐俗名，已离寺在俗弃僧自动复归俗名
        if (a.factionId === "sect_shaolin") {
          if (a.gender === "男") self.ordainShaolinMonk(a, a.name && a.name.charAt(0) === "释" ? a.name : null, true);
        } else if (a.alive && a.name && a.name.charAt(0) === "释" && self.returnMonkToSecular) {
          self.returnMonkToSecular(a, true);
        }
      });
      if (Array.isArray(parsed.factions)) {
        parsed.factions.forEach(function (f) {
          if (!f) return;
          if (f.inspectorNpcId === undefined) f.inspectorNpcId = null;
          if (f.monthlyFlowWen === undefined) f.monthlyFlowWen = 0;
          if (!f.desc) f.desc = "江湖宗师自立开山门庭，广纳四方豪杰。";
          if (/^释氏/.test(f.name || "")) {
            var fLeadRef = f.leaderId ? actorMapMig[f.leaderId] : null;
            var sur = (fLeadRef && fLeadRef.name && fLeadRef.name.charAt(0) !== "释") ? fLeadRef.name.charAt(0) : "赤砂";
            f.name = sur.length === 1 ? (sur + "氏山庄") : (sur + "武宗");
          }
        });
      }
      if (parsed.player && Array.isArray(parsed.player.lifeLedger)) {
        parsed.player.lifeLedger.forEach(function (le) {
          var mRes = le && le.text && le.text.match(/于 \((-?\d+),(-?\d+),(-?\d+)\) 勘测发现【([^】]+)】/);
          if (mRes) {
            var rx = Number(mRes[1]), ry = Number(mRes[2]), rz = Number(mRes[3]);
            var rNd = parsed.nodes && parsed.nodes[rx + "," + ry + "," + rz];
            var st = (rNd && rNd.resource) ? rNd.resource.stock : 0;
            self.recordMapNote(parsed.player, rx, ry, rz, mRes[4], "resource", { stock: st, depleted: st <= 0 });
          }
        });
      }
      if (!parsed.nodes) parsed.nodes = {};
      // v2.1.3 清理旧版非五大商埠的野市集残留库存
      var hubSet = {};
      (LS.Data.MARKET_HUBS || []).forEach(function (hk) { hubSet[hk + ",0"] = true; });
      Object.keys(parsed.nodes).forEach(function (nk) {
        var nd = parsed.nodes[nk];
        if (!nd) {
          delete parsed.nodes[nk];
          return;
        }
        if (nd.marketStock && !hubSet[nk]) {
          delete nd.marketStock;
        }
        if (Object.keys(nd).length === 0) {
          delete parsed.nodes[nk];
        }
      });
      Object.keys(LS.Data.LANDMARKS).forEach(function (xy) {
        var key = xy + ",0";
        if (!parsed.nodes[key]) parsed.nodes[key] = {};
        if (parsed.nodes[key].households === undefined) parsed.nodes[key].households = LS.Data.LANDMARKS[xy].baseHouseholds || 300;
        if (parsed.nodes[key].security === undefined) parsed.nodes[key].security = 85;
      });

      if (!Array.isArray(parsed.rumors)) parsed.rumors = [];
      if (!Array.isArray(parsed.seizedMarketPool)) parsed.seizedMarketPool = [];
      var defAudit = this.defaultAuditStats();
      if (!parsed.auditStats) {
        parsed.auditStats = defAudit;
      } else {
        Object.keys(defAudit).forEach(function (k) {
          if (parsed.auditStats[k] === undefined) parsed.auditStats[k] = defAudit[k];
        });
      }
      if (parsed.stats) {
        if (parsed.stats.killCount && !parsed.auditStats.totalKills) {
          parsed.auditStats.totalKills = parsed.stats.killCount;
        }
        delete parsed.stats;
      }
      if (Array.isArray(parsed.graves)) {
        parsed.graves.forEach(function (g) {
          if (!g) return;
          if (!g.tick) {
            var mGt = String(g.id || "").match(/^grave_(\d+)_/);
            g.tick = mGt ? (Number(mGt[1]) || 1) : 1;
          }
          if (!g.weaponName || g.weaponId === "w_dagger") {
            g.weaponName = "";
            g.weaponBonus = 0;
            g.weaponLegacyTag = "";
          } else if (!g.weaponLegacyTag && g.isPlayerGen && (g.weaponBonus || 0) >= 18) {
            g.weaponLegacyTag = "第" + g.isPlayerGen + "世【" + g.name + "】遗兵";
          }
        });
      }
      if (!Array.isArray(parsed.monthlyReports)) parsed.monthlyReports = [];
      if (!Array.isArray(parsed.dynastyChronicles)) parsed.dynastyChronicles = [];
      parsed.autoPauseMonthlyReport = !!parsed.autoPauseMonthlyReport;
      parsed.silentMonthlyReport = !!parsed.silentMonthlyReport;
      parsed.unreadMonthlyReport = !!parsed.unreadMonthlyReport;
      if (Array.isArray(parsed.graves)) {
        parsed.graves.forEach(function (g) {
          if (!g || !g.isPlayerGen) return;
          var exists = parsed.dynastyChronicles.some(function (dc) { return dc && (dc.graveId === g.id || dc.gen === g.isPlayerGen); });
          if (!exists) {
            parsed.dynastyChronicles.push({
              gen: g.isPlayerGen,
              tick: g.tick || 1,
              name: g.name,
              gender: "男",
              origin: g.origin || "散人",
              age: g.age || 16,
              stance: g.stance || "中庸",
              deathDate: g.deathDate || "往昔岁月",
              cause: g.cause || "殒命乱世",
              factionName: "前尘旧籍",
              rank: "前世先人",
              bestSkillName: LS.Data.getSkillName(g.echoSkill || "quanzhang"),
              bestSkillLv: Math.max(20, (g.echoGain || 4) * 6),
              bestSkillTier: "前世遗韵",
              power: 100,
              fame: 0,
              infamy: 0,
              weaponName: g.weaponName || "",
              weaponBonus: g.weaponBonus || 0,
              legacyTag: g.weaponLegacyTag || "",
              graveId: g.id,
              x: g.x, y: g.y, z: g.z,
              bio: g.bio || ""
            });
          }
        });
      }
      if (LS.Industry && LS.Industry.ensureWorldIndustries) {
        LS.Industry.ensureWorldIndustries(parsed);
      }
      // v2.1.5+ 旧档平滑迁移：校准超底胚锻造上限的伪神兵、补齐高层空心内功修为并归整破阶关口经验槽
      var isPre215 = !/^ea_v2_1_[56]/.test(String(parsed.version || ""));
      var gates215 = LS.Data.SKILL_TIER_GATES || [30, 60, 95, 130, 170];
      allActors.forEach(function (a) {
        if (!a) return;
        if (LS.Data.getGearForgeMaxBonus) {
          var maxWB = LS.Data.getGearForgeMaxBonus(a.weaponId || "w_dagger", false);
          if ((a.weaponBonus || 0) > maxWB) a.weaponBonus = maxWB;
          var maxAB = LS.Data.getGearForgeMaxBonus(a.armorId || "a_cloth", true);
          if ((a.armorBonus || 0) > maxAB) a.armorBonus = maxAB;
        }
        if (!a.isPlayer && a.alive && a.factionId && a.rankLv >= 3 && a.skills && a.skills.neigong) {
          var floorNg = isPre215
            ? (a.rankLv >= 5 ? 148 : (a.rankLv === 4 ? 112 : 78))
            : (a.rankLv >= 5 ? 115 : (a.rankLv === 4 ? 80 : 50));
          if ((a.skills.neigong.lv || 0) < floorNg) {
            if (a.factionId === "gov_luozhou") {
              var govNgM = LS.Data.getManualMeta(a.rankLv >= 4 ? "m_gov_ng4" : "m_gov_ng6");
              if (govNgM) self.acquireManual(a, govNgM, { initPct: 80 });
            }
            self.ensureSkillLvWithAptFloor(a, "neigong", floorNg);
          }
        }
        if (a.skills && a.skillExp) {
          gates215.forEach(function (glv) {
            Object.keys(a.skills).forEach(function (sid) {
              if (a.skills[sid].lv === glv) {
                var rMax = self.getSkillExpReq(glv);
                if ((a.skillExp[sid] || 0) > rMax) a.skillExp[sid] = rMax;
              }
            });
          });
        }
        if (self.deriveOccupationId) a.occupationId = self.deriveOccupationId(a);
      });
      if (parsed.player && parsed.player.autoDest &&
          parsed.player.x === parsed.player.autoDest.x &&
          parsed.player.y === parsed.player.autoDest.y &&
          parsed.player.z === parsed.player.autoDest.z) {
        parsed.player.autoDest = null;
      }
      if (!parsed.monthStartSnap && parsed.player) {
        parsed.monthStartSnap = this.captureMonthStartSnap(parsed);
      }
      parsed.destinyConfirmed = parsed.destinyConfirmed !== undefined ? !!parsed.destinyConfirmed : true;
      this.current = prevCurrent;
      parsed.version = "ea_v2_2_0";
    },

    // v2.1.4 无损脱水序列化（支持双名字 sn、关系积淀 l/m/k/c、玩家坐标手札 mapNotes 与探知 intelLocs）
    packActorForSave: function (a, skIds, actorNameMap, curTick) {
      if (!a) return null;
      var self = this;
      var out = { id: a.id };
      if (a.isPlayer) out.isPlayer = true;
      if (a.alive === false) out.alive = false;
      out.name = a.name;
      if (a.secularName && a.secularName !== a.name) out.sn = a.secularName;
      out.gender = a.gender || "男";
      out.orientation = a.orientation || (a.isPlayer ? "双性恋" : "异性恋");
      out.age = a.age;
      out.origin = a.origin;
      if (a.roleTag) out.roleTag = a.roleTag;
      if (a.outsideSect) out.outsideSect = a.outsideSect;
      out.x = a.x || 0;
      out.y = a.y || 0;
      if (a.z) out.z = a.z;
      if (a.travel) out.travel = a.travel;
      if (a.autoDest) out.autoDest = a.autoDest;
      if (a.stamina !== undefined && a.stamina !== 100) out.stamina = a.stamina;

      out.wen = Math.max(0, Math.round(a.wen || 0));
      if (a.bankWen > 0) out.bankWen = Math.round(a.bankWen);
      if (a.lodging && a.lodging !== "inn") out.lodging = a.lodging;
      if (a.jobId && a.jobId !== "auto") out.jobId = a.jobId;
      if (a.trainFocus && a.trainFocus !== "auto") out.trainFocus = a.trainFocus;
      if (a.cartId && a.cartId !== "cart_none") out.cartId = a.cartId;
      if (a.cargo && Object.keys(a.cargo).length > 0) out.cargo = a.cargo;
      if (a.freeMealTick && a.freeMealTick >= curTick) out.freeMealTick = a.freeMealTick;
      if (a.freeMealUntilTick && a.freeMealUntilTick >= curTick) out.freeMealUntilTick = a.freeMealUntilTick;
      if (a.wildForagedTick && a.wildForagedTick >= curTick) out.wildForagedTick = a.wildForagedTick;
      if (a.wildForagedUntilTick && a.wildForagedUntilTick >= curTick) out.wildForagedUntilTick = a.wildForagedUntilTick;
      if (a.seekingLivelihood) out.seekingLivelihood = true;
      if (a.monthDutyDays > 0) out.monthDutyDays = a.monthDutyDays;
      if (a.consecutiveNoDutyMonths > 0) out.consecutiveNoDutyMonths = a.consecutiveNoDutyMonths;
      if (a.busyTick && a.busyTick >= curTick) out.busyTick = a.busyTick;
      if (a.busyUntilTick && a.busyUntilTick >= curTick) out.busyUntilTick = a.busyUntilTick;
      if (a.activeOverrideTag) out.activeOverrideTag = a.activeOverrideTag;
      if (a.isPlayer && a.lastLivingStr) out.lastLivingStr = a.lastLivingStr;
      if (a.occupationId) out.occupationId = a.occupationId;
      if (a.jobSlotId) out.jobSlotId = a.jobSlotId;
      if (a.jobRoleType) out.jobRoleType = a.jobRoleType;
      if (a.jobSubIdx > 0) out.jobSubIdx = a.jobSubIdx;
      if (a.jobTenureDays > 0) out.jobTenureDays = a.jobTenureDays;
      if (a.jobPerf) out.jobPerf = Math.round(a.jobPerf * 10) / 10;
      if (a.shopAuditCdTick && a.shopAuditCdTick > curTick) out.shopAuditCdTick = a.shopAuditCdTick;
      if (a.jobAbsentDays > 0) out.jobAbsentDays = a.jobAbsentDays;
      if (Array.isArray(a.estates) && a.estates.length > 0) out.estates = a.estates;

      if (a.prison) out.prison = a.prison;
      if (a.cangue) out.cangue = a.cangue;
      if (a.cangueDays > 0) out.cangueDays = a.cangueDays;
      if (a.arrestCount > 0) out.arrestCount = a.arrestCount;
      if (Array.isArray(a.tattoos) && a.tattoos.length > 0) out.tattoos = a.tattoos;
      if (Array.isArray(a.expelledFactions) && a.expelledFactions.length > 0) out.expelledFactions = a.expelledFactions;
      if (a.promoteCdTick && a.promoteCdTick > curTick) out.promoteCdTick = a.promoteCdTick;
      if (a.schemingTargetId && (a.schemingUntilTick || 0) >= curTick) {
        out.schemingTargetId = a.schemingTargetId;
        out.schemingUntilTick = a.schemingUntilTick;
      }
      if (a.merchantTargetSrc) out.merchantTargetSrc = a.merchantTargetSrc;
      if (a.heatSpot && (a.heatSpot.untilTick || 0) >= curTick) out.heatSpot = a.heatSpot;
      if (a.divineForgeCdTick && a.divineForgeCdTick > curTick) out.divineForgeCdTick = a.divineForgeCdTick;
      if (a.awaitingJailedLeader) out.awaitingJailedLeader = true;
      if (a.socialCd && typeof a.socialCd === "object") {
        var cleanSCd = {};
        var hasSCd = false;
        Object.keys(a.socialCd).forEach(function (ck) {
          if (curTick - (a.socialCd[ck] || 0) <= 45) {
            cleanSCd[ck] = a.socialCd[ck];
            hasSCd = true;
          }
        });
        if (hasSCd) out.socialCd = cleanSCd;
      }
      if (a.goalUntilTick && a.goalUntilTick > curTick) out.goalUntilTick = a.goalUntilTick;
      if (a.dyingElderCdTick && a.dyingElderCdTick > curTick) out.dyingElderCdTick = a.dyingElderCdTick;
      if (a.vaultDenyCd && typeof a.vaultDenyCd === "object") {
        var cleanVCd = {};
        var hasVCd = false;
        Object.keys(a.vaultDenyCd).forEach(function (vk) {
          if ((a.vaultDenyCd[vk] || 0) > curTick) {
            cleanVCd[vk] = a.vaultDenyCd[vk];
            hasVCd = true;
          }
        });
        if (hasVCd) out.vaultDenyCd = cleanVCd;
      }
      if (a.teachCd && typeof a.teachCd === "object") {
        var cleanTCd = {};
        var hasTCd = false;
        Object.keys(a.teachCd).forEach(function (tk) {
          if ((a.teachCd[tk] || 0) > curTick) {
            cleanTCd[tk] = a.teachCd[tk];
            hasTCd = true;
          }
        });
        if (hasTCd) out.teachCd = cleanTCd;
      }
      if (a.isInspector) {
        out.isInspector = true;
        out.leaveTick = a.leaveTick || 0;
      }
      if (a.bodyguardId && (a.bodyguardUntil || 0) > curTick) {
        out.bodyguardId = a.bodyguardId;
        out.bodyguardUntil = a.bodyguardUntil;
      }

      out.literacyExp = a.literacyExp || 0;
      if (a.fame) out.fame = a.fame;
      if (a.infamy) out.infamy = a.infamy;
      if (a.bounty) out.bounty = a.bounty;
      if (a.isPlayer && a.stance) out.stance = a.stance;
      if (a.factionId) out.factionId = a.factionId;
      out.rank = a.rank || "散人";
      if (a.rankLv !== undefined && a.rankLv !== (a.factionId ? 0 : -1)) out.rankLv = a.rankLv;
      if (a.merit) out.merit = a.merit;
      if (a.contrib || a.merit) out.contrib = a.contrib || 0;
      if (a.troops) out.troops = a.troops;
      out.intent = a.intent || "survive";
      if (a.starveDays > 0) out.starveDays = a.starveDays;

      var wId = a.weaponId || "w_dagger";
      var wMeta = LS.Data.getWeaponMeta(wId);
      if (wId !== "w_dagger") out.weaponId = wId;
      if (a.weaponName && a.weaponName !== wMeta.name) out.weaponName = a.weaponName;
      if ((a.weaponBonus || 0) !== (wMeta.power || 0)) out.weaponBonus = a.weaponBonus || 0;
      if (a.weaponDur !== undefined && a.weaponDur !== 100) out.weaponDur = a.weaponDur;
      if (a.weaponLegacyTag && wId !== "w_dagger") out.weaponLegacyTag = a.weaponLegacyTag;
      if (a.tonicUntilTick && a.tonicUntilTick >= curTick) out.tonicUntilTick = a.tonicUntilTick;
      if (a.sameSectAbuseCnt > 0) out.sameSectAbuseCnt = a.sameSectAbuseCnt;

      var aId = a.armorId || "a_cloth";
      var aMeta = LS.Data.getArmorMeta(aId);
      if (aId !== "a_cloth") out.armorId = aId;
      if (a.armorName && a.armorName !== aMeta.name) out.armorName = a.armorName;
      if ((a.armorBonus || 0) !== (aMeta.def || 0)) out.armorBonus = a.armorBonus || 0;
      if (a.armorDur !== undefined && a.armorDur !== 100) out.armorDur = a.armorDur;
      if (a.weaponPoison) out.weaponPoison = a.weaponPoison;

      if (a.partyLeaderId) out.partyLeaderId = a.partyLeaderId;
      if (Array.isArray(a.partyMembers) && a.partyMembers.length > 0) out.partyMembers = a.partyMembers;
      if (a.partyRole) out.partyRole = a.partyRole;
      if (a.partyWageWen > 0) out.partyWageWen = a.partyWageWen;
      if (a.pregnancy) out.pregnancy = a.pregnancy;
      if (a.birthParentId) out.birthParentId = a.birthParentId;
      if (a.birthParentName) out.birthParentName = a.birthParentName;
      if (a.secretKillerId) out.secretKillerId = a.secretKillerId;
      if (a.adoptedById) out.adoptedById = a.adoptedById;
      if (a.truthRevealed) out.truthRevealed = true;

      out.attrs = a.attrs;
      var skFlat = [];
      for (var si = 0; si < skIds.length; si++) {
        var skObj = (a.skills && a.skills[skIds[si]]) || { apt: 30, lv: 0 };
        skFlat.push(skObj.apt || 0, skObj.lv || 0);
      }
      out._sk = skFlat;

      if (a.skillExp && typeof a.skillExp === "object") {
        var pExp = {};
        var hasExp = false;
        Object.keys(a.skillExp).forEach(function (ek) {
          var ev = Math.round(Number(a.skillExp[ek]) || 0);
          if (ev > 0) { pExp[ek] = ev; hasExp = true; }
        });
        if (hasExp) out.skillExp = pExp;
      }
      if (a.breakAccum && typeof a.breakAccum === "object") {
        var pAcc = {};
        var hasAcc = false;
        Object.keys(a.breakAccum).forEach(function (bk) {
          var bv = Math.round(Number(a.breakAccum[bk]) || 0);
          if (bv > 0) { pAcc[bk] = bv; hasAcc = true; }
        });
        if (hasAcc) out.breakAccum = pAcc;
      }
      if (a.breakCd && typeof a.breakCd === "object") {
        var pBCd = {};
        var hasBCd = false;
        Object.keys(a.breakCd).forEach(function (ck) {
          if ((a.breakCd[ck] || 0) > curTick) { pBCd[ck] = a.breakCd[ck]; hasBCd = true; }
        });
        if (hasBCd) out.breakCd = pBCd;
      }
      if (a.fameDuelCd && typeof a.fameDuelCd === "object") {
        var pFCd = {};
        var hasFCd = false;
        Object.keys(a.fameDuelCd).forEach(function (fk) {
          if ((a.fameDuelCd[fk] || 0) > curTick) { pFCd[fk] = a.fameDuelCd[fk]; hasFCd = true; }
        });
        if (hasFCd) out.fameDuelCd = pFCd;
      }
      if (a.poxuanCd && typeof a.poxuanCd === "object") {
        var pPCd = {};
        var hasPCd = false;
        Object.keys(a.poxuanCd).forEach(function (pk) {
          if ((a.poxuanCd[pk] || 0) > curTick) { pPCd[pk] = a.poxuanCd[pk]; hasPCd = true; }
        });
        if (hasPCd) out.poxuanCd = pPCd;
      }
      if (a.consignBookCd && typeof a.consignBookCd === "object") {
        var pCCd = {};
        var hasCCd = false;
        Object.keys(a.consignBookCd).forEach(function (bk) {
          if ((a.consignBookCd[bk] || 0) > curTick) { pCCd[bk] = a.consignBookCd[bk]; hasCCd = true; }
        });
        if (hasCCd) out.consignBookCd = pCCd;
      }
      if (a.isPlayer && a.omenCd && typeof a.omenCd === "object") {
        var pOCd = {};
        var hasOCd = false;
        Object.keys(a.omenCd).forEach(function (ok) {
          if ((a.omenCd[ok] || 0) > curTick) { pOCd[ok] = a.omenCd[ok]; hasOCd = true; }
        });
        if (hasOCd) out.omenCd = pOCd;
      }

      var bpKeys = a.bookProgress ? Object.keys(a.bookProgress) : [];
      if (bpKeys.length > 0) {
        var pBooks = {};
        for (var bi = 0; bi < bpKeys.length; bi++) {
          var bid = bpKeys[bi];
          var bst = a.bookProgress[bid];
          if (!bst) continue;
          var bExp = Math.max(0, Math.round(Number(bst.exp) || 0));
          var bFl = (bst.stolen ? 1 : 0) | (bst.secretTaught ? 2 : 0);
          pBooks[bid] = bFl ? [bExp, bFl] : bExp;
        }
        out.bookProgress = pBooks;
      }
      if (Array.isArray(a.manuals) && a.manuals.length > 0) {
        var derivedM = [];
        for (var mi = 0; mi < bpKeys.length; mi++) {
          var mMeta = LS.Data.getManualMeta(bpKeys[mi]);
          if (mMeta && derivedM.indexOf(mMeta.name) === -1) derivedM.push(mMeta.name);
        }
        var sameM = (derivedM.length === a.manuals.length);
        if (sameM) {
          for (var mj = 0; mj < derivedM.length; mj++) {
            if (derivedM[mj] !== a.manuals[mj]) { sameM = false; break; }
          }
        }
        if (!sameM) out.manuals = a.manuals;
      }

      if (a.wounds && typeof a.wounds === "object") {
        var pWounds = {};
        var hasWound = false;
        LS.Data.BODY_PARTS.forEach(function (bp) {
          var wv = a.wounds[bp.id];
          if (wv && (wv.ext > 0 || wv.int > 0)) {
            pWounds[bp.id] = [wv.ext || 0, wv.int || 0];
            hasWound = true;
          }
        });
        if (hasWound) out.wounds = pWounds;
      }

      if (a.poisons && typeof a.poisons === "object") {
        var pPoisons = {};
        var hasPoison = false;
        LS.Data.POISONS.forEach(function (po) {
          var pv = a.poisons[po.id] || 0;
          if (pv > 0) { pPoisons[po.id] = pv; hasPoison = true; }
        });
        if (hasPoison) out.poisons = pPoisons;
      }

      if (Array.isArray(a.chronics) && a.chronics.length > 0) out.chronics = a.chronics;
      if (Array.isArray(a.traits) && a.traits.length > 0) out.traits = a.traits;
      if (a.bag && Object.keys(a.bag).length > 0) out.bag = a.bag;
      if (a.isPlayer) {
        if (Array.isArray(a.gearBag) && a.gearBag.length > 0) out.gearBag = a.gearBag;
        if (a.lockedItems && Object.keys(a.lockedItems).length > 0) {
          var pLocks = {};
          var hasLock = false;
          Object.keys(a.lockedItems).forEach(function (lk) {
            if (a.lockedItems[lk]) { pLocks[lk] = 1; hasLock = true; }
          });
          if (hasLock) out.lockedItems = pLocks;
        }
        if (a.schedule && typeof a.schedule === "object") out.schedule = a.schedule;
      }

      if (a.hidden && typeof a.hidden === "object") {
        var ph = {};
        Object.keys(a.hidden).forEach(function (hk) {
          if (hk === "greed") return;
          var hv = a.hidden[hk];
          if ((hk === "chronicProg" || hk === "karma" || hk === "lecherCount") && !hv) return;
          ph[hk] = hv;
        });
        out.hidden = ph;
      }

      if (Array.isArray(a.lifeLedger) && a.lifeLedger.length > 0) {
        out.lifeLedger = a.lifeLedger.map(function (e) {
          if (!e) return null;
          if (self.tickToDate(e.tick) === e.date) {
            return e.major ? [e.tick, e.text, 1] : [e.tick, e.text];
          }
          return e;
        }).filter(Boolean);
      }

      if (a.relLedger && typeof a.relLedger === "object") {
        this.pruneRelLedger(a);
        var pRel = {};
        var hasRel = false;
        Object.keys(a.relLedger).forEach(function (rid) {
          var rv = a.relLedger[rid];
          if (!rv) return;
          var fv = rv.favor || 0;
          var hv = rv.hatred || 0;
          var ev = rv.fear || 0;
          var gv = rv.grace || 0;
          var cv = rv.covet || 0;
          var envV = rv.envy || 0;
          var spV = rv.suspicion || 0;
          var scV = rv.scorn || 0;
          var lvV = rv.leverage || 0;
          var tv = rv.title || "";
          if (!fv && !hv && !ev && !gv && !cv && !envV && !spV && !scV && !lvV && !tv) return;
          var item = {};
          if (fv) item.f = fv;
          if (hv) item.h = hv;
          if (ev) item.e = ev;
          if (gv) item.g = gv;
          if (cv) item.cv = cv;
          if (envV) item.ev2 = envV;
          if (spV) item.sp = spV;
          if (scV) item.sc = scV;
          if (lvV) item.lv = lvV;
          if (lvV && rv.leverageNote) item.ln = rv.leverageNote;
          if (tv) item.t = tv;
          if (rv.lastTick) item.l = rv.lastTick;
          if ((rv.met || 1) > 1) item.m = rv.met;
          if (rv.note) item.k = rv.note;
          if (a.isPlayer && Array.isArray(rv.loc)) item.c = rv.loc;
          if (!actorNameMap[rid] && rv.name) item.n = rv.name;
          pRel[rid] = item;
          hasRel = true;
        });
        if (hasRel) out.relLedger = pRel;
      }

      if (a.isPlayer) {
        if (Array.isArray(a.mapNotes) && a.mapNotes.length > 0) out.mapNotes = a.mapNotes;
        if (a.intelLocs && typeof a.intelLocs === "object") {
          var pIntel = {};
          var hasIntel = false;
          Object.keys(a.intelLocs).forEach(function (tid) {
            var il = a.intelLocs[tid];
            if (il && curTick - (il.tick || 0) <= 60) {
              pIntel[tid] = il;
              hasIntel = true;
            }
          });
          if (hasIntel) out.intelLocs = pIntel;
        }
      }

      return out;
    },

    packWorldForSave: function (world) {
      var s = world || this.current;
      if (!s) return null;
      var self = this;
      var skIds = this.getCanonicalSkillIds();
      var curTick = s.tick || 1;
      var actorNameMap = {};
      if (s.player && s.player.id) actorNameMap[s.player.id] = s.player.name;
      (s.npcs || []).forEach(function (n) {
        if (n && n.id) actorNameMap[n.id] = n.name;
      });

      var packedLogs = (s.logs || []).map(function (lg) {
        if (!lg) return null;
        if (self.tickToDate(lg.tick) === lg.time) {
          return lg.check ? [lg.tick, lg.tag || "normal", lg.text || "", lg.check] : [lg.tick, lg.tag || "normal", lg.text || ""];
        }
        return lg;
      }).filter(Boolean);

      var packed = {
        version: s.version || "ea_v2_2_1",
        _fmt: 1,
        _skIds: skIds,
        gen: s.gen || 1,
        npcSeq: s.npcSeq || 360,
        tick: curTick,
        year: s.year || 1,
        month: s.month || 1,
        day: s.day || 1,
        speed: 0,
        destinyConfirmed: !!s.destinyConfirmed,
        autoPauseUrgent: !!s.autoPauseUrgent
      };
      if (s.autoPauseMonthlyReport) packed.autoPauseMonthlyReport = true;
      if (s.silentMonthlyReport) packed.silentMonthlyReport = true;
      if (s.unreadMonthlyReport) packed.unreadMonthlyReport = true;
      if (s.nextDivineWeaponTick) packed.nextDivineWeaponTick = s.nextDivineWeaponTick;
      packed.player = this.packActorForSave(s.player, skIds, actorNameMap, curTick);
      packed.npcs = (s.npcs || []).map(function (n) {
        return self.packActorForSave(n, skIds, actorNameMap, curTick);
      }).filter(Boolean);
      packed.factions = s.factions || [];
      packed.nodes = s.nodes || {};
      packed.industries = s.industries || [];
      packed.rumors = s.rumors || [];
      packed.seizedMarketPool = s.seizedMarketPool || [];
      packed.auditStats = s.auditStats || this.defaultAuditStats();
      packed.graves = s.graves || [];
      packed.urgentBox = s.urgentBox || [];
      packed.auction = s.auction || null;
      if (s.monthStartSnap) packed.monthStartSnap = s.monthStartSnap;
      if (Array.isArray(s.monthlyReports) && s.monthlyReports.length > 0) packed.monthlyReports = s.monthlyReports.slice(0, 12);
      if (Array.isArray(s.dynastyChronicles) && s.dynastyChronicles.length > 0) packed.dynastyChronicles = s.dynastyChronicles.slice(0, 24);
      packed.logs = packedLogs;
      return packed;
    },

    formatPackedWorldJson: function (packed) {
      if (!packed) return "";
      var lineArrayKeys = {
        npcs: true,
        factions: true,
        industries: true,
        rumors: true,
        seizedMarketPool: true,
        graves: true,
        urgentBox: true,
        monthlyReports: true,
        dynastyChronicles: true,
        logs: true
      };
      var keys = Object.keys(packed).filter(function (k) { return packed[k] !== undefined; });
      var lines = ["{"];
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var v = packed[k];
        var comma = (i < keys.length - 1) ? "," : "";
        var keyPrefix = "  " + JSON.stringify(k) + ": ";
        if (lineArrayKeys[k] && Array.isArray(v)) {
          if (v.length === 0) {
            lines.push(keyPrefix + "[]" + comma);
          } else {
            lines.push(keyPrefix + "[");
            for (var j = 0; j < v.length; j++) {
              var itemComma = (j < v.length - 1) ? "," : "";
              lines.push("    " + JSON.stringify(v[j]) + itemComma);
            }
            lines.push("  ]" + comma);
          }
        } else if (k === "nodes" && v && typeof v === "object" && !Array.isArray(v)) {
          var nKeys = Object.keys(v);
          if (nKeys.length === 0) {
            lines.push(keyPrefix + "{}" + comma);
          } else {
            lines.push(keyPrefix + "{");
            for (var ni = 0; ni < nKeys.length; ni++) {
              var nk = nKeys[ni];
              var nComma = (ni < nKeys.length - 1) ? "," : "";
              lines.push("    " + JSON.stringify(nk) + ": " + JSON.stringify(v[nk]) + nComma);
            }
            lines.push("  }" + comma);
          }
        } else {
          lines.push(keyPrefix + JSON.stringify(v) + comma);
        }
      }
      lines.push("}");
      return lines.join("\n");
    },

    getApproxSaveBytes: function () {
      if (this._lastSavedBytes) return this._lastSavedBytes;
      if (LS.Storage && LS.Storage.lastBytes) return LS.Storage.lastBytes;
      try {
        var raw = localStorage.getItem(LS.Data.SAVE_KEY);
        if (raw) return raw.length;
      } catch (e) {}
      return 0;
    },

    _hydrateRawSave: function (raw) {
      if (!raw || typeof raw !== "string") return null;
      try {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.player && Array.isArray(parsed.factions)) {
          this.migrateLegacyWorld(parsed);
          this.current = parsed;
          this.current.speed = 0;
          this.save({ forceMirror: true });
          return this.current;
        }
      } catch (e) {}
      return null;
    },

    // v2.1.6_3 异步大容量启动入口（浏览器端优先读取 IndexedDB 并自动与 localStorage 对比择新；Node 端无 IDB 时同步直通）
    bootWorld: function (onReady) {
      var self = this;
      if (LS.Storage && LS.Storage.loadBestRaw) {
        LS.Storage.loadBestRaw(LS.Data.SAVE_KEY, LS.Data.LEGACY_SAVE_KEYS, function (res) {
          var world = (res && res.raw) ? self._hydrateRawSave(res.raw) : null;
          if (!world) {
            world = self.createNewWorld();
          }
          if (onReady) onReady(world);
        });
        return;
      }
      var syncWorld = this.loadOrInit();
      if (onReady) onReady(syncWorld);
    },

    loadOrInit: function () {
      try {
        var raw = localStorage.getItem(LS.Data.SAVE_KEY);
        if (!raw && Array.isArray(LS.Data.LEGACY_SAVE_KEYS)) {
          for (var ki = 0; ki < LS.Data.LEGACY_SAVE_KEYS.length; ki++) {
            raw = localStorage.getItem(LS.Data.LEGACY_SAVE_KEYS[ki]);
            if (raw) break;
          }
        }
        var world = this._hydrateRawSave(raw);
        if (world) return world;
      } catch (e) {}
      return this.createNewWorld();
    },

    save: function (opts) {
      if (!this.current) return false;
      var self = this;
      var onQuotaFail = function () {
        if (!self._quotaWarned && self.current) {
          self._quotaWarned = true;
          if (LS.World && LS.World.setSpeed) LS.World.setSpeed(0);
          self.addLog("combat", "【本地存储告警】浏览器磁盘存储配额已满，时间已自动暂停！请点击右上角【存档/设置】下载 .json 存档文件妥善备份。");
          if (LS.UI && LS.UI.renderAll) LS.UI.renderAll();
        }
      };
      try {
        var json = JSON.stringify(this.packWorldForSave(this.current));
        this._lastSavedBytes = json.length;
        if (LS.Storage && LS.Storage.saveRaw) {
          var ok = LS.Storage.saveRaw(
            LS.Data.SAVE_KEY,
            json,
            { gen: this.current.gen || 1, tick: this.current.tick || 1 },
            {
              forceMirror: !!(opts && opts.forceMirror),
              legacyKeys: LS.Data.LEGACY_SAVE_KEYS,
              onQuotaError: onQuotaFail
            }
          );
          if (ok) this._quotaWarned = false;
          return ok;
        }
        localStorage.setItem(LS.Data.SAVE_KEY, json);
        this._quotaWarned = false;
        return true;
      } catch (e) {
        onQuotaFail();
        return false;
      }
    },

    exportSaveBase64: function () {
      if (!this.current) return "";
      var json = JSON.stringify(this.packWorldForSave(this.current));
      if (typeof Buffer !== "undefined") {
        return Buffer.from(json, "utf8").toString("base64");
      }
      if (typeof TextEncoder !== "undefined" && typeof window !== "undefined" && window.btoa) {
        var bytes = new TextEncoder().encode(json);
        var chunks = [];
        var step = 32768;
        for (var i = 0; i < bytes.length; i += step) {
          chunks.push(String.fromCharCode.apply(null, bytes.subarray(i, i + step)));
        }
        return window.btoa(chunks.join(""));
      }
      return window.btoa(unescape(encodeURIComponent(json)));
    },

    importSaveBase64: function (b64Str) {
      var clean = (b64Str || "").trim();
      if (!clean) return false;
      var json;
      if (typeof Buffer !== "undefined") {
        json = Buffer.from(clean, "base64").toString("utf8");
      } else if (typeof TextDecoder !== "undefined" && typeof window !== "undefined" && window.atob) {
        var bin = window.atob(clean);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        json = new TextDecoder("utf-8").decode(arr);
      } else {
        json = decodeURIComponent(escape(window.atob(clean)));
      }
      return this.importSaveJson(json);
    },

    exportSaveJson: function () {
      if (!this.current) return "";
      return this.formatPackedWorldJson(this.packWorldForSave(this.current));
    },

    importSaveJson: function (jsonStr) {
      var clean = (jsonStr || "").trim();
      if (!clean) return false;
      var parsed = JSON.parse(clean);
      if (!parsed || !parsed.player || !Array.isArray(parsed.npcs)) return false;
      this.migrateLegacyWorld(parsed);
      parsed.speed = 0;
      this.current = parsed;
      this.save({ forceMirror: true });
      return true;
    },

    buildWorldBriefing: function () {
      var self = this;
      var s = this.current;
      if (!s) return "";
      var p = s.player;
      var aliveNpcs = s.npcs.filter(function (n) { return n.alive; });
      var children = aliveNpcs.filter(function (n) { return n.age < 16; });
      var freeFolk = aliveNpcs.filter(function (n) { return !n.factionId; });
      var totalWen = aliveNpcs.reduce(function (sum, n) { return sum + self.getTotalWen(n); }, 0);
      var avgWen = aliveNpcs.length ? Math.round(totalWen / aliveNpcs.length) : 0;
      var cartMeta = LS.Data.getCartMeta(p.cartId);
      var quota = this.getDutyQuota(p);
      var litPct = this.getLiteracyPct(p);
      var partyList = this.getPartyMembers(p, false);
      var merchantNpcs = aliveNpcs.filter(function (n) { return n.roleTag === "四方行商"; });
      var jailedNpcs = aliveNpcs.filter(function (n) { return !!n.prison; });
      var ownedInd = (s.industries || []).filter(function (sl) { return !!sl.ownerId; }).length;
      var lines = [
        "=== 《乱世》" + (LS.Data.VERSION || "EA v2.1.4") + " 洛州界世界与角色简报 ===",
        "时间：" + this.formatDate(s) + " (第" + s.gen + "世 / Tick " + s.tick + ")",
        "主角：" + p.name + (p.secularName && p.secularName !== p.name ? ("（俗名:" + p.secularName + "）") : "") + "（" + (p.gender || "男") + " · " + p.age + "岁 · " + p.origin + " · 立场:" + p.stance + "）",
        "坐标：(" + p.x + "," + p.y + "," + p.z + ") | 随身现钱：" + this.fmtWen(p.wen) + " | 钱庄银票：" + this.fmtWen(p.bankWen || 0) +
          (p.estates && p.estates.length ? (" | 名下恒产：" + p.estates.length + "处") : "") +
          (p.jobSlotId ? " | 已受聘挂职" : ""),
        "识字/秘籍：识字 " + litPct.toFixed(1) + "% | 收录秘籍 " + Object.keys(p.bookProgress || {}).length + " 册 | 同道队伍：" + (partyList.length + 1) + "/5 人",
        "饥饿/体力：已饿 " + (p.starveDays || 0) + " 日 / 体力 " + p.stamina + (p.factionId ? (" | 本月当差：" + (p.monthDutyDays || 0) + "/" + quota + "日 | 贡献：" + (p.contrib || 0)) : ""),
        "运力与货担：" + (cartMeta ? cartMeta.name : "肩挑") + " (" + this.getCargoUsed(p) + "/" + this.getCargoMax(p) + "担) | 战力：" + (LS.Combat ? LS.Combat.calcPower(p) : 0),
        "兵甲：" + p.weaponName + "(+" + (p.weaponBonus || 0) + "·耐久" + p.weaponDur + "%) / " + (p.armorName || "粗布短打") + "(+" + (p.armorBonus || 0) + "·耐久" + p.armorDur + "%)",
        "声望/恶名/悬赏：" + p.fame + " / " + p.infamy + " / " + (p.bounty || 0) + "两" + (p.prison ? (" | 州狱服刑余" + p.prison.daysLeft + "日") : ""),
        "全图活人：" + aliveNpcs.length + " 人（自由散人 " + freeFolk.length + " 人，四方行商 " + merchantNpcs.length + " 人，少年 " + children.length + " 人，州狱在押 " + (jailedNpcs.length + (p.prison ? 1 : 0)) + " 人），NPC人均身家：" + this.fmtWen(avgWen),
        "定额铺面：已置业 " + ownedInd + "/" + ((s.industries || []).length) + " 处 | 未掘遗冢：" + s.graves.filter(function (g) { return !g.looted; }).length + " 座",
        "",
        "--- 洛州势力格局 ---"
      ];
      s.factions.forEach(function (f) {
        var hqCount = aliveNpcs.filter(function (n) { return n.x === f.x && n.y === f.y && n.z === f.z; }).length;
        lines.push("【" + f.name + "】(" + f.x + "," + f.y + "," + f.z + ") 公库:" + self.fmtWen(self.getFactionTotalWen(f)) + " 战力:" + f.power + " 外门/丁口:" + (f.basePop || 0) + " 驻地具名:" + hqCount + "人");
      });
      return lines.join("\n");
    }
  });
})(window.LS = window.LS || {});
