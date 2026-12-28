(function (LS) {
  "use strict";

  // ===========================================================================
  // 双轨身份常业账本 & 五大商埠 23 处定额实体产业系统
  // ===========================================================================
  LS.Industry = LS.Industry || {};

  LS.extend(LS.Industry, {
    deriveNpcOccupation: function (actor) {
      if (!actor) return "vagabond";
      if (LS.State.isChild(actor)) return "child";

      if (actor.factionId) {
        if (actor.rankLv >= 4) return "grandmaster";
        if (actor.rankLv === 3) return "hall_chief";
        if (actor.rankLv >= 1) return "deacon";
        return "sect_outer";
      }

      if (actor.roleTag === "四方行商" || actor.jobId === "auto_merchant") {
        return "caravan_merchant";
      }
      if ((Array.isArray(actor.estates) && actor.estates.length > 0) ||
          actor.roleTag === "坐堂名医" || actor.roleTag === "铸兵名匠" || actor.roleTag === "隐世术士") {
        return "master_artisan";
      }
      if (actor.outsideSect) {
        return "deacon";
      }
      if (actor.rank === "被逐弃徒" || actor.rank === "被黜叛徒" || actor.rank === "叛逃弃徒" || (actor.bounty || 0) >= 15) {
        return "vagabond";
      }
      if (actor.jobSlotId) {
        var jInd = this.getIndustryById(actor.jobSlotId);
        if (jInd && this.getActorStaffTier(actor, jInd) === "formal") {
          return "artisan";
        }
      }
      var sk = actor.skills || {};
      var pwr = (LS.Combat && LS.Combat.calcPower) ? LS.Combat.calcPower(actor) : 30;
      if ((sk.yishu && sk.yishu.lv >= 28) ||
          (sk.duanzao && sk.duanzao.lv >= 26) ||
          (sk.shangjia && sk.shangjia.lv >= 32) ||
          (sk.xuanshu && sk.xuanshu.lv >= 30) ||
          (pwr >= 58 && actor.hidden && actor.hidden.discipline >= 42)) {
        return "artisan";
      }
      if (actor.hidden && actor.hidden.discipline < 30 && actor.hidden.kindness < 32) {
        return "vagabond";
      }
      if (actor.origin === "流民孤儿" && LS.State.getTotalWen(actor) < 120 && actor.hidden && actor.hidden.discipline < 40) {
        return "vagabond";
      }
      return "laborer";
    },

    getCityProsperityMult: function (x, y) {
      var mkt = (LS.World && LS.World.findNearestMarket) ? LS.World.findNearestMarket(x, y) : { x: 0, y: 0 };
      var key = mkt.x + "," + mkt.y;
      var lm = (LS.Data.LANDMARKS && LS.Data.LANDMARKS[key]) ? LS.Data.LANDMARKS[key] : null;
      var baseH = (lm && lm.baseHouseholds) ? lm.baseHouseholds : 300;
      var nd = (LS.World && LS.World.getSparseNode) ? LS.World.getSparseNode(mkt.x, mkt.y, 0, false) : null;
      var curH = (nd && nd.households !== undefined) ? nd.households : baseH;
      var sec = (nd && nd.security !== undefined) ? nd.security : 85;

      var popRatio = LS.State.clamp(curH / Math.max(1, baseH), 0.45, 1.35);
      var secRatio = LS.State.clamp(0.65 + (sec / 100) * 0.45, 0.65, 1.12);
      return Math.round(LS.State.clamp(popRatio * secRatio, 0.42, 1.40) * 100) / 100;
    },

    // v2.1.3 修复外州九派过境游侠（无本土 factionId 但有 outsideSect）日收乘 0 导致断粮挨饿的问题
    calcNpcDailyOccupationWen: function (npc) {
      if (!npc || !npc.alive || npc.isPlayer || LS.State.isChild(npc)) return 0;
      npc.occupationId = this.deriveNpcOccupation(npc);
      if (npc.prison || npc.cangue || (npc.cangueDays || 0) > 0) return 0;
      if (npc.jobSlotId && this.isWorkingRetainerToday(npc)) return 0;

      var occ = LS.Data.getOccupationMeta(npc.occupationId);
      if (!occ || occ.baseWen <= 0) return 0;

      var base = occ.baseWen;
      if (Array.isArray(npc.estates) && npc.estates.length > 0 && occ.id === "master_artisan") {
        base = Math.round(base * 0.30);
      }

      var t = LS.World.getTerrainAt(npc.x, npc.y, npc.z);
      var inMarket = !!(t && t.hasMarket && npc.z === 0);
      var dis = LS.World.getDisasterAt(npc.x, npc.y);
      var prosperity = this.getCityProsperityMult(npc.x, npc.y);

      var dutyMult = 1.0;
      if (occ.industryKind === "trade") {
        dutyMult = 1.0;
      } else if (occ.industryKind === "sect") {
        var fac = LS.State.getFaction(npc.factionId);
        if (!fac) {
          dutyMult = npc.outsideSect ? (inMarket ? 0.85 : 0.60) : 0;
        } else if (npc.x === fac.x && npc.y === fac.y) {
          dutyMult = 0.28;
        } else {
          dutyMult = 0.78;
        }
      } else {
        dutyMult = inMarket ? 1.0 : 0.25;
      }

      if (LS.Events && LS.Events.hasCriticalWoundOrPoison && LS.Events.hasCriticalWoundOrPoison(npc)) {
        dutyMult *= 0.4;
      }

      var disMult = 1.0;
      if (dis) {
        if (dis.id === "plague" && (npc.roleTag === "坐堂名医" || (npc.skills.yishu && npc.skills.yishu.lv >= 40))) {
          disMult = 1.65;
        } else if (dis.id === "war" && (npc.roleTag === "铸兵名匠" || (npc.skills.duanzao && npc.skills.duanzao.lv >= 40))) {
          disMult = 1.55;
        } else if (dis.id === "famine" || dis.id === "war") {
          disMult = occ.industryKind === "civic" ? 0.50 : (occ.industryKind === "trade" ? 1.05 : 0.72);
        } else {
          disMult = 0.85;
        }
      }

      return Math.max(0, Math.round(base * prosperity * disMult * dutyMult));
    },

    initWorldIndustries: function (worldState) {
      var s = worldState || LS.State.current;
      if (!s) return;
      if (!Array.isArray(s.industries)) s.industries = [];
      if (!Array.isArray(s.rumors)) s.rumors = [];
      if (s.stats !== undefined) delete s.stats;

      var existingMap = {};
      s.industries.forEach(function (ind) {
        if (ind && ind.id) existingMap[ind.id] = ind;
      });

      var isFresh = s.industries.length === 0;
      var slots = LS.Data.CITY_INDUSTRY_SLOTS || [];
      var built = [];

      slots.forEach(function (tpl) {
        var tMeta = LS.Data.getIndustryTypeMeta(tpl.type);
        var cur = existingMap[tpl.id];
        if (!cur) {
          cur = {
            id: tpl.id,
            cityKey: tpl.cityKey,
            cityName: tpl.cityName,
            x: tpl.x,
            y: tpl.y,
            type: tpl.type,
            name: tpl.name,
            ownerId: null,
            ownerName: "官府牙行",
            managerId: null,
            staffIds: [],
            apprenticeIds: [],
            maxStaff: tMeta.maxStaff || 2,
            maxApprentices: tMeta.maxApprentices || 3,
            deedPriceTaels: tpl.deedPriceTaels || tMeta.deedPriceTaels,
            baseDailyWen: tpl.baseDailyWen || tMeta.baseDailyWen,
            inAuction: false,
            lastNetWen: tpl.baseDailyWen || tMeta.baseDailyWen,
            stock: {}
          };
        } else {
          cur.cityKey = tpl.cityKey;
          cur.cityName = tpl.cityName;
          cur.x = tpl.x;
          cur.y = tpl.y;
          cur.maxStaff = cur.maxStaff || tMeta.maxStaff || 2;
          cur.maxApprentices = cur.maxApprentices || tMeta.maxApprentices || 3;
          if (!Array.isArray(cur.staffIds)) cur.staffIds = [];
          if (!Array.isArray(cur.apprenticeIds)) cur.apprenticeIds = [];
          if (!cur.stock) cur.stock = {};
        }
        built.push(cur);
      });
      s.industries = built;

      if (isFresh && Array.isArray(s.npcs)) {
        this._bindInitialOldBrandOwners(s);
        var usedStaff = {};
        s.industries.forEach(function (ind) {
          if (!ind.ownerId || ind.staffIds.length >= 1) return;
          var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
          var cands = s.npcs.filter(function (n) {
            if (!n || !n.alive || n.age < 18 || n.factionId || (n.estates && n.estates.length) || n.jobSlotId || usedStaff[n.id]) return false;
            if (n.roleTag === "四方行商" || n.roleTag === "坐堂名医" || n.roleTag === "铸兵名匠" || n.partyLeaderId) return false;
            if ((n.bounty || 0) >= 3 || n.x !== ind.x || n.y !== ind.y) return false;
            if (tMeta.staffSkill === "combat") return (n.attrs.str + n.attrs.agi) >= 65;
            return n.skills && n.skills[tMeta.staffSkill] && n.skills[tMeta.staffSkill].lv >= tMeta.staffMinLv;
          });
          if (cands.length > 0) {
            usedStaff[cands[0].id] = true;
            ind.staffIds.push(cands[0].id);
            cands[0].jobSlotId = ind.id;
          }
        });
      }
      this.reconcileIndustryLinks(s);
    },
    ensureWorldIndustries: function (worldState) {
      return this.initWorldIndustries(worldState);
    },

    _bindInitialOldBrandOwners: function (s) {
      var npcs = s.npcs || [];
      var usedCounts = {};
      s.industries.forEach(function (ind) {
        var tpl = (LS.Data.CITY_INDUSTRY_SLOTS || []).filter(function (x) { return x.id === ind.id; })[0];
        if (!tpl || !tpl.initNpcOwned || ind.ownerId) return;

        var cands = npcs.filter(function (n) {
          if (!n || !n.alive || LS.State.isChild(n) || n.factionId === "sect_shaolin" || n.factionId === "gov_luozhou") return false;
          if ((usedCounts[n.id] || 0) >= 1) return false;
          if (ind.type === "clinic") return n.roleTag === "坐堂名医" || (n.skills.yishu && n.skills.yishu.lv >= 55);
          if (ind.type === "smithy") return n.roleTag === "铸兵名匠" || (n.skills.duanzao && n.skills.duanzao.lv >= 55);
          if (ind.type === "tavern") return n.roleTag === "隐世术士" || (!n.factionId && n.skills.koucai && n.skills.koucai.lv >= 35 && LS.State.getTotalWen(n) >= 4000);
          return !n.factionId && n.roleTag !== "四方行商" && ((n.skills.shangjia && n.skills.shangjia.lv >= 30) || LS.State.getTotalWen(n) >= 5000);
        });

        if (!cands.length) {
          cands = npcs.filter(function (n) {
            return n && n.alive && !LS.State.isChild(n) && !n.factionId && n.roleTag !== "四方行商" && (usedCounts[n.id] || 0) < 1;
          });
        }

        cands.sort(function (a, b) {
          var sameA = (a.x === ind.x && a.y === ind.y) ? 1 : 0;
          var sameB = (b.x === ind.x && b.y === ind.y) ? 1 : 0;
          if (sameA !== sameB) return sameB - sameA;
          return LS.State.getTotalWen(b) - LS.State.getTotalWen(a);
        });

        if (cands.length > 0) {
          var chosen = cands[0];
          usedCounts[chosen.id] = (usedCounts[chosen.id] || 0) + 1;
          chosen.x = ind.x;
          chosen.y = ind.y;
          chosen.z = 0;
          ind.ownerId = chosen.id;
          ind.ownerName = chosen.name;
          if (!Array.isArray(chosen.estates)) chosen.estates = [];
          if (chosen.estates.indexOf(ind.id) === -1) chosen.estates.push(ind.id);
          if (LS.State.getTotalWen(chosen) < 12000) {
            chosen.bankWen = (chosen.bankWen || 0) + LS.State.randInt(8000, 18000);
          }
        }
      });
    },

    reconcileIndustryLinks: function (worldState) {
      var s = worldState || LS.State.current;
      if (!s || !Array.isArray(s.industries)) return;
      var allActors = [s.player].concat(s.npcs || []).filter(Boolean);
      var actorMap = {};
      allActors.forEach(function (a) {
        actorMap[a.id] = a;
        a.estates = [];
      });

      var validStaffSlot = {};
      s.industries.forEach(function (ind) {
        if (ind.ownerId) {
          var ow = actorMap[ind.ownerId];
          if (ow && ow.alive) {
            ind.ownerName = ow.name;
            ow.estates.push(ind.id);
          } else {
            ind.ownerId = null;
            ind.ownerName = ind.inAuction ? "官府罚没待拍" : "官府牙行";
          }
        } else {
          ind.ownerName = ind.inAuction ? "官府罚没待拍" : "官府牙行";
        }

        // v2.1.4_2 现役门派/官府人员不得兼职私人铺面雇工，同步对账正式席 staffIds 与小工席 apprenticeIds
        var cleanStaff = [];
        (ind.staffIds || []).forEach(function (sid) {
          var st = actorMap[sid];
          if (st && st.alive && !st.factionId && st.id !== ind.ownerId && cleanStaff.indexOf(sid) === -1 && !validStaffSlot[sid]) {
            cleanStaff.push(sid);
            validStaffSlot[sid] = ind.id;
            st.jobSlotId = ind.id;
          }
        });
        ind.staffIds = cleanStaff;

        var cleanApps = [];
        (ind.apprenticeIds || []).forEach(function (aid) {
          var ap = actorMap[aid];
          if (ap && ap.alive && !ap.factionId && ap.id !== ind.ownerId && cleanApps.indexOf(aid) === -1 && !validStaffSlot[aid]) {
            cleanApps.push(aid);
            validStaffSlot[aid] = ind.id;
            ap.jobSlotId = ind.id;
          }
        });
        ind.apprenticeIds = cleanApps;
      });

      allActors.forEach(function (a) {
        if (a.jobSlotId && validStaffSlot[a.id] !== a.jobSlotId) {
          a.jobSlotId = validStaffSlot[a.id] || null;
        }
        a.occupationId = LS.Industry.deriveNpcOccupation(a);
      });
    },

    getIndustryById: function (indId) {
      var s = LS.State.current;
      if (!s || !Array.isArray(s.industries)) return null;
      for (var i = 0; i < s.industries.length; i++) {
        if (s.industries[i].id === indId) return s.industries[i];
      }
      return null;
    },

    getIndustriesAt: function (x, y) {
      var s = LS.State.current;
      if (!s || !Array.isArray(s.industries)) return [];
      return s.industries.filter(function (ind) {
        return ind.x === x && ind.y === y;
      });
    },

    getActiveShopDefendersAt: function (x, y, z) {
      if (z !== 0) return [];
      var inds = this.getIndustriesAt(x, y);
      var guards = [];
      inds.forEach(function (ind) {
        if (ind.ownerId) {
          var ow = LS.State.findActor(ind.ownerId);
          if (ow && ow.alive && !ow.prison && ow.x === x && ow.y === y && ow.z === 0) guards.push(ow);
        }
        (ind.staffIds || []).forEach(function (sid) {
          var st = LS.State.findActor(sid);
          var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
          if (st && st.alive && !st.prison && st.x === x && st.y === y && st.z === 0 && tMeta.staffSkill === "combat") {
            guards.push(st);
          }
        });
      });
      return guards;
    },

    calcEstateDailyNetWen: function (ind) {
      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      var prosperity = this.getCityProsperityMult(ind.x, ind.y);
      var dis = LS.World.getDisasterAt(ind.x, ind.y);
      var disMult = 1.0;

      if (dis) {
        if (tMeta.boomDis && tMeta.boomDis.indexOf(dis.id) !== -1) {
          if (ind.type === "farm" && dis.id === "famine") {
            disMult = Math.max(1.85, LS.World.getLocalGrainMult(ind.x, ind.y));
          } else if (ind.type === "clinic" && dis.id === "plague") {
            disMult = 2.0;
          } else if (ind.type === "smithy" && dis.id === "war") {
            disMult = 1.85;
          } else {
            disMult = 1.55;
          }
        } else if (tMeta.slumpDis && tMeta.slumpDis.indexOf(dis.id) !== -1) {
          disMult = 0.55;
        } else {
          disMult = 0.85;
        }
      }

      var onSiteStaff = 0;
      (ind.staffIds || []).forEach(function (sid) {
        var st = LS.State.findActor(sid);
        if (st && st.alive && !st.prison && st.x === ind.x && st.y === ind.y && st.z === 0) onSiteStaff++;
      });
      var onSiteApp = 0;
      (ind.apprenticeIds || []).forEach(function (aid) {
        var ap = LS.State.findActor(aid);
        if (ap && ap.alive && !ap.prison && ap.x === ind.x && ap.y === ind.y && ap.z === 0) onSiteApp++;
      });
      var staffBoost = 1 + onSiteStaff * 0.08 + onSiteApp * 0.03;

      var gross = Math.round((ind.baseDailyWen || tMeta.baseDailyWen) * prosperity * disMult * staffBoost);
      var gov = LS.State.getFaction("gov_luozhou");
      var taxRate = 0.08 * (gov ? (gov.taxRateMult || 1.0) : 1.0);
      var taxWen = Math.max(4, Math.round(gross * taxRate));
      var netWen = Math.max(18, gross - taxWen);

      return {
        gross: gross,
        taxWen: taxWen,
        netWen: netWen,
        prosperity: prosperity,
        disMult: disMult
      };
    },

    getActorStaffTier: function (actor, ind) {
      if (!actor || !ind) return "";
      if (Array.isArray(ind.staffIds) && ind.staffIds.indexOf(actor.id) !== -1) return "formal";
      if (Array.isArray(ind.apprenticeIds) && ind.apprenticeIds.indexOf(actor.id) !== -1) return "apprentice";
      return "";
    },

    getActorJobRoleTitle: function (actor) {
      if (!actor || !actor.jobSlotId) return "";
      var ind = this.getIndustryById(actor.jobSlotId);
      if (!ind) return "";
      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      var tier = this.getActorStaffTier(actor, ind);
      return tier === "apprentice" ? (tMeta.apprenticeRole || "铺面小工") : (tMeta.staffRole || "铺面把式");
    },

    calcApprenticeDailyWage: function (ind, actor) {
      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      var base = tMeta.apprenticeWageWen || 34;
      var skId = tMeta.apprenticeSkill || "zaxue";
      var skLv = (actor && actor.skills && actor.skills[skId]) ? actor.skills[skId].lv : 0;
      var bonus = Math.min(9, Math.floor(skLv / 5));
      var dis = LS.World.getDisasterAt(ind.x, ind.y);
      var disMult = (dis && tMeta.boomDis && tMeta.boomDis.indexOf(dis.id) !== -1) ? 1.15 : 1.0;
      return Math.round((base + bonus) * disMult);
    },

    calcStaffDailyWage: function (ind, actor) {
      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      if (this.getActorStaffTier(actor, ind) === "apprentice") {
        return this.calcApprenticeDailyWage(ind, actor);
      }
      var base = tMeta.staffWageWen || 58;
      var bonus = 0;
      if (tMeta.staffSkill === "combat") {
        var pwr = LS.Combat ? LS.Combat.calcPower(actor) : 42;
        bonus = Math.min(28, Math.max(0, Math.round((pwr - 42) * 0.35)));
      } else if (actor.skills && actor.skills[tMeta.staffSkill]) {
        bonus = Math.min(32, Math.max(0, Math.round((actor.skills[tMeta.staffSkill].lv - (tMeta.staffMinLv || 20)) * 0.4)));
      }
      var dis = LS.World.getDisasterAt(ind.x, ind.y);
      var disMult = (dis && tMeta.boomDis && tMeta.boomDis.indexOf(dis.id) !== -1) ? 1.25 : 1.0;
      return Math.round((base + bonus) * disMult);
    },

    calcFormalDailyWageEst: function (ind, actor) {
      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      var base = tMeta.staffWageWen || 58;
      var bonus = 0;
      if (tMeta.staffSkill === "combat") {
        var pwr = LS.Combat ? LS.Combat.calcPower(actor) : 42;
        bonus = Math.min(28, Math.max(0, Math.round((pwr - 42) * 0.35)));
      } else if (actor && actor.skills && actor.skills[tMeta.staffSkill]) {
        bonus = Math.min(32, Math.max(0, Math.round((actor.skills[tMeta.staffSkill].lv - (tMeta.staffMinLv || 20)) * 0.4)));
      }
      var dis = LS.World.getDisasterAt(ind.x, ind.y);
      var disMult = (dis && tMeta.boomDis && tMeta.boomDis.indexOf(dis.id) !== -1) ? 1.25 : 1.0;
      return Math.round((base + bonus) * disMult);
    },

    getExpectedDailyPassiveWen: function (actor) {
      if (!actor || !actor.alive || actor.prison || (actor.cangueDays || 0) > 0) return 0;
      var sum = 0;
      var self = this;
      if (!actor.isPlayer) {
        sum += this.calcNpcDailyOccupationWen(actor);
      }
      if (actor.jobSlotId) {
        var jInd = this.getIndustryById(actor.jobSlotId);
        if (jInd && actor.x === jInd.x && actor.y === jInd.y && actor.z === 0 && !actor.travel) {
          sum += this.calcStaffDailyWage(jInd, actor);
        }
      }
      if (Array.isArray(actor.estates) && actor.estates.length > 0) {
        actor.estates.forEach(function (eid) {
          var eInd = self.getIndustryById(eid);
          if (eInd && eInd.ownerId === actor.id) {
            sum += self.calcEstateDailyNetWen(eInd).netWen;
          }
        });
      }
      return sum;
    },

    isWorkingRetainerToday: function (actor) {
      if (!actor || !actor.alive || !actor.jobSlotId || actor.prison || (actor.cangueDays || 0) > 0 || actor.travel) return false;
      var ind = this.getIndustryById(actor.jobSlotId);
      if (!ind) return false;
      return actor.x === ind.x && actor.y === ind.y && actor.z === 0;
    },

    settleDailyIndustries: function () {
      var self = this;
      var s = LS.State.current;
      if (!s || !Array.isArray(s.industries)) return;

      var allActors = [s.player].concat(s.npcs || []);
      allActors.forEach(function (a) {
        if (a) {
          a._todayEstateWen = 0;
          a._todayJobSlotWen = 0;
        }
      });

      var gov = LS.State.getFaction("gov_luozhou");

      s.industries.forEach(function (ind) {
        if (ind.ownerId) {
          var owner = LS.State.findActor(ind.ownerId);
          if (!owner || !owner.alive) {
            self.transferEstatesOnDeath(owner || { id: ind.ownerId, name: ind.ownerName }, null);
          } else {
            var res = self.calcEstateDailyNetWen(ind);
            ind.lastNetWen = res.netWen;
            if (gov && res.taxWen > 0) {
              LS.State.addFactionWen(gov, res.taxWen);
            }
            if (owner.prison) {
              owner.bankWen = (owner.bankWen || 0) + res.netWen;
            } else {
              LS.State.addWen(owner, res.netWen);
            }
            owner._todayEstateWen = (owner._todayEstateWen || 0) + res.netWen;

            if (ind.type === "smithy" && !owner.prison) {
              owner.weaponDur = Math.min(100, (owner.weaponDur || 100) + 2);
              owner.armorDur = Math.min(100, (owner.armorDur || 100) + 2);
            } else if (ind.type === "tavern" && owner.isPlayer && s.tick % 15 === 0 && s.rumors && s.rumors.length > 0) {
              LS.State.addLog("world", "【酒肆耳目】你名下【" + ind.name + "】跑堂伙计呈来近日茶客风闻：「" + s.rumors[0].text + "」");
            }
          }
        }

        var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
        var keptStaff = [];
        (ind.staffIds || []).forEach(function (sid) {
          var st = LS.State.findActor(sid);
          if (!st || !st.alive || st.id === ind.ownerId || st.factionId) {
            if (st && st.jobSlotId === ind.id) st.jobSlotId = null;
            return;
          }
          if (st.prison || (st.bounty || 0) >= 12) {
            st.jobSlotId = null;
            st.occupationId = self.deriveNpcOccupation(st);
            if (st.isPlayer) {
              LS.State.addLog("combat", "【铺面解聘】因你身陷官司刑名，【" + ind.name + "】掌柜已将你的「" + tMeta.staffRole + "」挂职除名。");
            }
            return;
          }
          if (st.x === ind.x && st.y === ind.y && st.z === 0 && !st.travel) {
            st.jobAbsentDays = 0;
            var wage = self.calcStaffDailyWage(ind, st);
            LS.State.addWen(st, wage);
            st._todayJobSlotWen = (st._todayJobSlotWen || 0) + wage;
            if (Math.random() < 0.25) {
              var pracSk = tMeta.staffSkill === "combat" ? LS.Combat.getBestCombatSkill(st).id : tMeta.staffSkill;
              LS.State.gainSkill(st, pracSk, 0.8);
              if (tMeta.staffSkill !== "combat" && Math.random() < 0.14) {
                st.fame = (st.fame || 0) + 1;
              }
            }
            keptStaff.push(sid);
          } else {
            st.jobAbsentDays = (st.jobAbsentDays || 0) + 1;
            if (st.jobAbsentDays > 18) {
              st.jobSlotId = null;
              st.jobAbsentDays = 0;
              st.occupationId = self.deriveNpcOccupation(st);
              if (st.isPlayer) {
                LS.State.addLog("normal", "【挂职除名】你离城旷职逾十八日，【" + ind.name + "】已另聘他人接替「" + tMeta.staffRole + "」一席。");
              }
            } else {
              keptStaff.push(sid);
            }
          }
        });
        ind.staffIds = keptStaff;

        var keptApps = [];
        (ind.apprenticeIds || []).forEach(function (aid) {
          var ap = LS.State.findActor(aid);
          if (!ap || !ap.alive || ap.id === ind.ownerId || ap.factionId) {
            if (ap && ap.jobSlotId === ind.id) ap.jobSlotId = null;
            return;
          }
          if (ap.prison || (ap.bounty || 0) >= 12) {
            ap.jobSlotId = null;
            if (ap.isPlayer) {
              LS.State.addLog("combat", "【铺面解雇】因你身陷官司刑名，【" + ind.name + "】掌柜已将你的「" + (tMeta.apprenticeRole || "小工") + "」差事辞退。");
            }
            return;
          }
          if (ap.x === ind.x && ap.y === ind.y && ap.z === 0 && !ap.travel) {
            ap.jobAbsentDays = 0;
            var aWage = self.calcApprenticeDailyWage(ind, ap);
            LS.State.addWen(ap, aWage);
            ap._todayJobSlotWen = (ap._todayJobSlotWen || 0) + aWage;
            var appSk = tMeta.apprenticeSkill || "zaxue";
            var appExp = LS.State.calcMultipliedSkillExp(ap, appSk, 9, { focusMult: 1.0, stepMult: 1 });
            LS.State.gainSkillExp(ap, appSk, appExp);

            // 学徒技艺或战力达标且本铺正式席位有空缺时，当场自动转正升任正式把式/护院
            var canPromoteFormal = ind.staffIds.length < (ind.maxStaff || 2);
            if (canPromoteFormal) {
              if (tMeta.staffSkill === "combat") {
                canPromoteFormal = (LS.Combat ? LS.Combat.calcPower(ap) : 0) >= (tMeta.staffMinPower || 42);
              } else {
                canPromoteFormal = ((ap.skills && ap.skills[tMeta.staffSkill]) ? ap.skills[tMeta.staffSkill].lv : 0) >= (tMeta.staffMinLv || 20);
              }
            }
            if (canPromoteFormal) {
              ind.staffIds.push(aid);
              ap.occupationId = self.deriveNpcOccupation(ap);
              LS.State.recordLife(ap, "于" + ind.cityName + "【" + ind.name + "】历练成材，由「" + tMeta.apprenticeRole + "」转正升任「" + tMeta.staffRole + "」", { discipline: 2 }, false);
              if (ap.isPlayer) {
                LS.State.addLog("important", "【学成转正】你在【" + ind.name + "】勤谨帮工、技艺达标，获掌柜提拔由「" + tMeta.apprenticeRole + "」正式升任高薪「" + tMeta.staffRole + "」！");
              }
            } else {
              keptApps.push(aid);
            }
          } else {
            ap.jobAbsentDays = (ap.jobAbsentDays || 0) + 1;
            if (ap.jobAbsentDays > 15) {
              ap.jobSlotId = null;
              ap.jobAbsentDays = 0;
              if (ap.isPlayer) {
                LS.State.addLog("normal", "【小工除名】你离城旷工逾十五日，【" + ind.name + "】已另招他人顶替「" + (tMeta.apprenticeRole || "小工") + "」一职。");
              }
            } else {
              keptApps.push(aid);
            }
          }
        });
        ind.apprenticeIds = keptApps;
      });
    },

    checkApprenticeEligibility: function (actor, ind) {
      if (!actor || !actor.alive || !ind) return { ok: false, reason: "铺面不存在" };
      if (LS.State.isChild(actor)) return { ok: false, reason: "年未及冠" };
      if (actor.factionId) return { ok: false, reason: "已有宗门或官职在身，不便受雇私人字号" };
      if (actor.prison || (actor.cangueDays || 0) > 0) return { ok: false, reason: "戴罪受刑之身" };
      if ((actor.bounty || 0) >= 3) return { ok: false, reason: "海捕通缉在身，铺面不敢收留" };
      if (Array.isArray(actor.tattoos) && actor.tattoos.indexOf("黥面罪徒") !== -1) return { ok: false, reason: "面上刺有罪印，正经字号拒聘" };
      if (ind.ownerId === actor.id) return { ok: false, reason: "你已是本铺东家" };
      if ((ind.staffIds || []).indexOf(actor.id) !== -1) return { ok: false, reason: "已是本铺正式把式" };
      if ((ind.apprenticeIds || []).indexOf(actor.id) !== -1) return { ok: false, reason: "已在此当小工/学徒" };
      if ((ind.apprenticeIds || []).length >= (ind.maxApprentices || 3)) return { ok: false, reason: "小工/学徒席已满" };
      return { ok: true, reason: "" };
    },

    checkStaffEligibility: function (actor, ind) {
      if (!actor || !actor.alive || !ind) return { ok: false, reason: "铺面不存在" };
      if (LS.State.isChild(actor)) return { ok: false, reason: "年未及冠" };
      if (actor.factionId) return { ok: false, reason: "已有宗门或官职在身，不便受雇私人字号" };
      if (actor.prison || (actor.cangueDays || 0) > 0) return { ok: false, reason: "戴罪受刑之身" };
      if ((actor.bounty || 0) >= 3) return { ok: false, reason: "海捕通缉在身，铺面不敢收留" };
      if (Array.isArray(actor.tattoos) && actor.tattoos.indexOf("黥面罪徒") !== -1) return { ok: false, reason: "面上刺有罪印，正经字号拒聘" };
      if (ind.ownerId === actor.id) return { ok: false, reason: "你已是本铺东家" };
      if ((ind.staffIds || []).indexOf(actor.id) !== -1) return { ok: false, reason: "已在此受聘正式席" };
      if ((ind.staffIds || []).length >= (ind.maxStaff || 2)) return { ok: false, reason: "正式席位已满" };

      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      if (tMeta.staffSkill === "combat") {
        var pwr = LS.Combat ? LS.Combat.calcPower(actor) : 0;
        if (pwr < (tMeta.staffMinPower || 42)) {
          return { ok: false, reason: "需综合战力≥" + (tMeta.staffMinPower || 42) };
        }
      } else {
        var lv = (actor.skills && actor.skills[tMeta.staffSkill]) ? actor.skills[tMeta.staffSkill].lv : 0;
        if (lv < (tMeta.staffMinLv || 20)) {
          return { ok: false, reason: "需" + LS.Data.getSkillName(tMeta.staffSkill) + "≥" + (tMeta.staffMinLv || 20) };
        }
      }
      return { ok: true, reason: "" };
    },

    applyStaff: function (actor, indId, asApprentice) {
      var ind = this.getIndustryById(indId);
      if (!actor || !ind) return false;
      if (actor.x !== ind.x || actor.y !== ind.y || actor.z !== 0) {
        if (actor.isPlayer) LS.State.addLog("normal", "须亲赴 (" + ind.x + "," + ind.y + ",0) " + ind.cityName + " 方可登门应聘。");
        return false;
      }
      var wantApp = !!asApprentice;
      var chk = wantApp ? this.checkApprenticeEligibility(actor, ind) : this.checkStaffEligibility(actor, ind);
      if (!chk.ok) {
        if (actor.isPlayer) LS.State.addLog("normal", "【应聘未果】【" + ind.name + "】掌柜拱手婉拒：" + chk.reason + "。");
        return false;
      }
      if (actor.jobSlotId) {
        this.resignStaff(actor, true);
      }
      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      if (wantApp) {
        if (!Array.isArray(ind.apprenticeIds)) ind.apprenticeIds = [];
        ind.apprenticeIds.push(actor.id);
        actor.jobSlotId = ind.id;
        actor.jobAbsentDays = 0;
        actor.occupationId = this.deriveNpcOccupation(actor);
        var aWage = this.calcApprenticeDailyWage(ind, actor);
        LS.State.recordLife(actor, "入" + ind.cityName + "【" + ind.name + "】充任「" + tMeta.apprenticeRole + "」学艺谋生", null, false);
        if (actor.isPlayer) {
          LS.State.addLog(
            "important",
            "【入铺帮工】你受雇为【" + ind.name + "】的「" + tMeta.apprenticeRole +
            "」（零门槛稳拿日例约 " + LS.State.fmtWen(aWage) + " 糊口，每晚固定习练「" + LS.Data.getSkillName(tMeta.apprenticeSkill) + "」技艺，达标且有空缺时可自动转正为高薪「" + tMeta.staffRole + "」）！"
          );
        }
        return true;
      }
      ind.staffIds.push(actor.id);
      actor.jobSlotId = ind.id;
      actor.jobAbsentDays = 0;
      actor.occupationId = this.deriveNpcOccupation(actor);
      var wage = this.calcStaffDailyWage(ind, actor);
      LS.State.recordLife(actor, "受聘于" + ind.cityName + "【" + ind.name + "】任「" + tMeta.staffRole + "」", { discipline: 2 }, false);
      if (actor.isPlayer) {
        LS.State.addLog(
          "important",
          "【受聘挂职】你正式受聘为【" + ind.name + "】的「" + tMeta.staffRole +
          "」（驻留本城期间每晚稳领日例约 " + LS.State.fmtWen(wage) + " 保住食宿；挂机练武读书分半日心神按 0.78x 结算；若铺面遇宵小闹事须出手护场）！"
        );
      }
      return true;
    },

    resignStaff: function (actor, silent) {
      if (!actor || !actor.jobSlotId) return false;
      var ind = this.getIndustryById(actor.jobSlotId);
      var oldName = ind ? ind.name : "原铺面";
      var oldRole = this.getActorJobRoleTitle(actor) || "挂职差事";
      if (ind && Array.isArray(ind.staffIds)) {
        var idx = ind.staffIds.indexOf(actor.id);
        if (idx !== -1) ind.staffIds.splice(idx, 1);
      }
      if (ind && Array.isArray(ind.apprenticeIds)) {
        var aIdx = ind.apprenticeIds.indexOf(actor.id);
        if (aIdx !== -1) ind.apprenticeIds.splice(aIdx, 1);
      }
      actor.jobSlotId = null;
      actor.jobAbsentDays = 0;
      actor.occupationId = this.deriveNpcOccupation(actor);
      if (actor.isPlayer && !silent) {
        LS.State.addLog("normal", "【辞去差事】你向【" + oldName + "】辞去「" + oldRole + "」，恢复全天自由修行之身。");
      }
      return true;
    },

    buyDeed: function (actor, indId) {
      var ind = this.getIndustryById(indId);
      if (!actor || !actor.alive || !ind) return false;
      if (actor.x !== ind.x || actor.y !== ind.y || actor.z !== 0) {
        if (actor.isPlayer) LS.State.addLog("normal", "置办产业地契须亲赴 (" + ind.x + "," + ind.y + ",0) " + ind.cityName + " 官牙立契过户。");
        return false;
      }
      if (ind.ownerId || ind.inAuction) {
        if (actor.isPlayer) {
          LS.State.addLog("normal", ind.inAuction
            ? ("【" + ind.name + "】正由官牙移交【奇珍拍卖会】公开竞拍，请赴拍卖席举牌竞夺！")
            : ("【" + ind.name + "】已有东家【" + ind.ownerName + "】执掌地契，暂非闲置官产。"));
        }
        return false;
      }
      if ((actor.bounty || 0) >= 10) {
        if (actor.isPlayer) LS.State.addLog("normal", "你身背重案海捕文书，官府牙行岂敢为你办理红契过户！");
        return false;
      }
      var costWen = (ind.deedPriceTaels || 30) * 1000;
      if (!LS.State.payWen(actor, costWen, true)) {
        if (actor.isPlayer) LS.State.addLog("normal", "认购【" + ind.name + "】红契需纹银 " + LS.State.fmtWen(costWen) + "（支持直扣钱庄银票），囊中不足。");
        return false;
      }

      var gov = LS.State.getFaction("gov_luozhou");
      if (gov) {
        LS.State.addFactionWen(gov, Math.round(costWen * 0.45));
      }
      if (actor.jobSlotId === ind.id) {
        this.resignStaff(actor, true);
      }
      ind.ownerId = actor.id;
      ind.ownerName = actor.name;
      if (!Array.isArray(actor.estates)) actor.estates = [];
      if (actor.estates.indexOf(ind.id) === -1) actor.estates.push(ind.id);
      actor.occupationId = this.deriveNpcOccupation(actor);

      var estNet = this.calcEstateDailyNetWen(ind).netWen;
      LS.State.recordLife(actor, "斥资" + LS.State.fmtWen(costWen) + "盘下" + ind.cityName + "【" + ind.name + "】红契，自立为东家", { social: 4 }, true);
      if (LS.State.pushRumor) {
        LS.State.pushRumor(ind.cityKey, "传闻【" + actor.name + "】在" + ind.cityName + "豪掷 " + (ind.deedPriceTaels || 30) + " 两纹银盘下【" + ind.name + "】，正式立号当起了东家。", "industry");
      }
      var sCurD = LS.State.current;
      var plD = sCurD && sCurD.player;
      if (!actor.isPlayer && plD && plD.alive) {
        var peerSameCity = (Array.isArray(plD.estates) && plD.estates.some(function (eid) {
          var pInd = LS.Industry.getIndustryById(eid);
          return pInd && pInd.x === ind.x && pInd.y === ind.y && pInd.type === ind.type;
        })) || (plD.jobSlotId && (function () {
          var jInd = LS.Industry.getIndustryById(plD.jobSlotId);
          return jInd && jInd.x === ind.x && jInd.y === ind.y && jInd.type === ind.type;
        })());
        if (peerSameCity) {
          LS.State.addLog("wealth", "【同业风声】【" + actor.name + "】盘下了同城同行字号" + ind.cityName + "【" + ind.name + "】，日后客源与匠师招揽免不得一番同业较量！");
        }
      }
      if (actor.isPlayer) {
        LS.State.addLog(
          "important",
          "【置契当东家】你斥资 " + LS.State.fmtWen(costWen) + " 自官牙盘下" + ind.cityName + "【" + ind.name +
          "】地契！今后无论闭关苦修或游历四方皆享 100% 满效率，铺面每晚自动汇入净利（当前行情约 " + LS.State.fmtWen(estNet) + "/日）" +
          (ind.type === "smithy" ? "，且可在自家铁坊免租炉费亲手锻打高品兵甲" : "") + "！"
        );
      }
      return true;
    },

    findValidHeirForActor: function (deadActor, preferredHeir) {
      var s = LS.State.current;
      if (!s || !deadActor) return preferredHeir || null;
      var allAlive = ([s.player].concat(s.npcs || [])).filter(function (x) {
        return x && x.alive && x.id !== deadActor.id;
      });
      var directChildren = allAlive.filter(function (x) {
        if (x.birthParentId === deadActor.id || x.adoptedById === deadActor.id) return true;
        var r = deadActor.relLedger && deadActor.relLedger[x.id];
        return r && /亲子|义子/.test(r.title || "") && (r.hatred || 0) < 45;
      });
      if (directChildren.length > 0) {
        directChildren.sort(function (a, b) { return (b.isPlayer ? 100 : b.age) - (a.isPlayer ? 100 : a.age); });
        return directChildren[0];
      }
      if (preferredHeir && preferredHeir.alive) return preferredHeir;
      var kin = allAlive.filter(function (x) {
        var r = deadActor.relLedger && deadActor.relLedger[x.id];
        return r && /伴侣|师徒|义亲/.test(r.title || "") && (r.hatred || 0) < 35;
      });
      if (!kin.length) return null;
      kin.sort(function (a, b) { return (b.isPlayer ? 100 : 0) - (a.isPlayer ? 100 : 0); });
      return kin[0];
    },

    transferEstatesOnDeath: function (deadActor, preferredHeir, forceConfiscateReason) {
      var s = LS.State.current;
      if (!s || !deadActor || !Array.isArray(s.industries)) return;

      if (deadActor.jobSlotId) {
        this.resignStaff(deadActor, true);
      }

      var owned = s.industries.filter(function (ind) {
        return ind.ownerId === deadActor.id;
      });
      if (!owned.length) return;

      var heir = forceConfiscateReason ? null : this.findValidHeirForActor(deadActor, preferredHeir);
      if (heir) {
        if (!Array.isArray(heir.estates)) heir.estates = [];
        var names = [];
        owned.forEach(function (ind) {
          ind.ownerId = heir.id;
          ind.ownerName = heir.name;
          ind.inAuction = false;
          if (heir.jobSlotId === ind.id) {
            LS.Industry.resignStaff(heir, true);
          }
          if (heir.estates.indexOf(ind.id) === -1) heir.estates.push(ind.id);
          names.push("【" + ind.name + "】");
        });
        deadActor.estates = [];
        LS.State.recordLife(heir, "承继先人【" + deadActor.name + "】名下恒产" + names.join("、"), { social: 3 }, true);
        if (deadActor.isPlayer || heir.isPlayer) {
          LS.State.addLog("important", "【家族恒产承继】【" + deadActor.name + "】名下" + names.join("、") + "红契已由传人【" + heir.name + "】合法袭承！");
        }
      } else {
        if (!Array.isArray(s.seizedMarketPool)) s.seizedMarketPool = [];
        var cNames = [];
        owned.forEach(function (ind) {
          ind.ownerId = null;
          ind.ownerName = "官府罚没待拍";
          ind.inAuction = true;
          var startW = Math.round((ind.deedPriceTaels || 35) * 1000 * 0.65);
          var reasonDesc = forceConfiscateReason || ("原东家【" + deadActor.name + "】无嗣身故，官府罚没充公上拍");
          var deedLot = {
            id: "lot_deed_" + s.tick + "_" + ind.id,
            kind: "deed",
            refId: ind.id,
            isBlackOnly: false,
            name: "红契【" + ind.cityName + "·" + ind.name + "】",
            originDesc: reasonDesc,
            startWen: startW,
            bidWen: startW,
            stepWen: Math.max(800, Math.round(startW * 0.12)),
            bidderId: null,
            bidderName: "暂无举牌",
            sellerId: null,
            sellerName: "洛州官牙"
          };
          if (s.auction && !s.auction.isBlack && s.auction.lots.length < 6) {
            s.auction.lots.push(deedLot);
          } else {
            s.seizedMarketPool.push(deedLot);
          }
          cNames.push(ind.cityName + "【" + ind.name + "】");
        });
        deadActor.estates = [];
        var msg = deadActor.name + (forceConfiscateReason ? ("因「" + forceConfiscateReason + "」被抄没家产") : "无嗣身故") + "，名下" + cNames.join("、") + "已移交【奇珍拍卖会】公开竞拍";
        if (LS.State.pushRumor) {
          LS.State.pushRumor(owned[0].cityKey, "坊间传闻：" + msg + "！", "industry");
        }
        LS.State.addLog("world", "【无主产罚没】" + msg + "！");
      }
    },

    tryAutoApplyLocalStaff: function (actor) {
      if (!actor || !actor.alive || LS.State.isChild(actor) || actor.prison || actor.cangue || (actor.cangueDays || 0) > 0) return false;
      if (actor.jobSlotId || (actor.estates && actor.estates.length > 0) || actor.factionId || actor.partyLeaderId) return false;
      if (actor.roleTag === "四方行商" || actor.roleTag === "坐堂名医" || actor.roleTag === "铸兵名匠" || actor.roleTag === "隐世术士") return false;
      if (actor.z !== 0) return false;
      var localInds = this.getIndustriesAt(actor.x, actor.y);
      if (!localInds.length) return false;

      var self = this;
      var pool = [];
      localInds.forEach(function (ind) {
        var chkF = self.checkStaffEligibility(actor, ind);
        if (chkF.ok) {
          var wage = self.calcFormalDailyWageEst(ind, actor);
          var ownerBoost = ind.ownerId ? 1.45 : 0.90;
          pool.push({ ind: ind, asApp: false, w: wage * ownerBoost * 1.4 });
          return;
        }
        var chkA = self.checkApprenticeEligibility(actor, ind);
        if (chkA.ok) {
          var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
          var appWage = self.calcApprenticeDailyWage(ind, actor);
          var skFit = (actor.skills && actor.skills[tMeta.apprenticeSkill] && actor.skills[tMeta.apprenticeSkill].apt >= 60) ? 1.35 : 1.0;
          pool.push({ ind: ind, asApp: true, w: appWage * skFit * (ind.ownerId ? 1.2 : 0.85) });
        }
      });
      if (!pool.length) return false;
      var picked = (LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(pool) : pool[0];
      return picked && picked.ind ? this.applyStaff(actor, picked.ind.id, picked.asApp) : false;
    },

    tryNpcBuyVacantDeed: function (actor) {
      var s = LS.State.current;
      if (!s || !actor || actor.isPlayer || !actor.alive || LS.State.isChild(actor) || actor.prison) return false;
      if (actor.factionId === "sect_shaolin" || actor.roleTag === "四方行商" || (actor.bounty || 0) >= 10 || actor.z !== 0) return false;
      var curEstCnt = Array.isArray(actor.estates) ? actor.estates.length : 0;
      var totalW = LS.State.getTotalWen(actor);
      if (curEstCnt >= 2 || (curEstCnt === 1 && totalW < 110000) || totalW < 42000) return false;

      var allInds = s.industries || [];
      var allVacant = allInds.filter(function (ind) { return !ind.ownerId && !ind.inAuction; });
      if (allVacant.length <= 2) return false;

      var cityInds = this.getIndustriesAt(actor.x, actor.y);
      var cityVacant = cityInds.filter(function (ind) { return !ind.ownerId && !ind.inAuction; });
      if (!cityVacant.length) return false;
      if (cityInds.length >= 5 && cityVacant.length <= 1) return false;

      var pool = [];
      cityVacant.forEach(function (ind) {
        var costW = (ind.deedPriceTaels || 35) * 1000;
        if (totalW < costW + 15000) return;
        var fit = 1.0;
        if (ind.type === "clinic" && actor.skills.yishu.lv >= 45) fit = 2.6;
        else if (ind.type === "smithy" && actor.skills.duanzao.lv >= 45) fit = 2.6;
        else if ((ind.type === "tavern" || ind.type === "trade_depot" || ind.type === "farm") && actor.skills.shangjia.lv >= 35) fit = 1.8;
        pool.push({ ind: ind, w: 12 * fit });
      });
      if (!pool.length) return false;
      var picked = (LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(pool) : pool[0];
      return picked && picked.ind ? this.buyDeed(actor, picked.ind.id) : false;
    },

    confiscateOrTransferEstates: function (actor, partyHeir, reason) {
      return this.transferEstatesOnDeath(actor, partyHeir, reason);
    },
    getActiveStaffTrainMult: function (actor) {
      if (!this.isWorkingRetainerToday(actor)) return 1.0;
      var ind = this.getIndustryById(actor.jobSlotId);
      return this.getActorStaffTier(actor, ind) === "apprentice" ? 0.75 : 0.78;
    }
  });
  if (LS.State && !LS.State.deriveOccupationId) {
    LS.State.deriveOccupationId = function (actor) {
      return LS.Industry.deriveNpcOccupation(actor);
    };
  }
})(window.LS = window.LS || {});
