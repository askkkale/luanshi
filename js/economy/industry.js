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
        if (jInd && this.getActorPostType) {
          var pt = this.getActorPostType(actor, jInd);
          if (pt === "manager") return "shop_manager";
          if (pt === "accountant") return "accountant";
          if (pt === "guard") return "escort_guard";
          if (pt === "staff") {
            var tm = LS.Data.getIndustryTypeMeta(jInd.type);
            return (tm && tm.staffOccId) ? tm.staffOccId : "artisan";
          }
          if (pt === "apprentice") return "laborer";
        }
      }
      var sk = actor.skills || {};
      var pwr = (LS.Combat && LS.Combat.calcPower) ? LS.Combat.calcPower(actor) : 30;
      if (sk.yishu && sk.yishu.lv >= 32) return "doctor_staff";
      if (sk.suanchou && sk.suanchou.lv >= 32) return "accountant";
      if (sk.jianshang && sk.jianshang.lv >= 32) return "appraiser";
      if (sk.paochu && sk.paochu.lv >= 32) return "chef_waiter";
      if ((sk.duanzao && sk.duanzao.lv >= 30) ||
          (sk.nongshi && sk.nongshi.lv >= 32) ||
          (sk.yingzao && sk.yingzao.lv >= 32) ||
          (sk.shangjia && sk.shangjia.lv >= 34) ||
          (sk.xuanshu && sk.xuanshu.lv >= 32)) {
        return "artisan";
      }
      if (pwr >= 72 && actor.hidden && actor.hidden.discipline >= 42) {
        return "escort_guard";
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
            accountantId: null,
            guardId: null,
            staffIds: [],
            apprenticeIds: [],
            maxStaff: tMeta.maxStaff || 2,
            maxApprentices: tMeta.maxApprentices || 3,
            deedPriceTaels: tpl.deedPriceTaels || tMeta.deedPriceTaels,
            baseDailyWen: tpl.baseDailyWen || tMeta.baseDailyWen,
            inAuction: false,
            lastNetWen: tpl.baseDailyWen || tMeta.baseDailyWen,
            embezzledPoolWen: 0,
            lastAuditTick: 0,
            auditTightUntilTick: 0,
            stock: {}
          };
        } else {
          cur.cityKey = tpl.cityKey;
          cur.cityName = tpl.cityName;
          cur.x = tpl.x;
          cur.y = tpl.y;
          cur.maxStaff = cur.maxStaff || tMeta.maxStaff || 2;
          cur.maxApprentices = cur.maxApprentices || tMeta.maxApprentices || 3;
          if (cur.managerId === undefined) cur.managerId = null;
          if (cur.accountantId === undefined) cur.accountantId = null;
          if (cur.guardId === undefined) cur.guardId = null;
          if (!Array.isArray(cur.staffIds)) cur.staffIds = [];
          if (!Array.isArray(cur.apprenticeIds)) cur.apprenticeIds = [];
          if (cur.embezzledPoolWen === undefined) cur.embezzledPoolWen = 0;
          if (cur.lastAuditTick === undefined) cur.lastAuditTick = 0;
          if (cur.auditTightUntilTick === undefined) cur.auditTightUntilTick = 0;
          if (!cur.stock) cur.stock = {};
        }
        built.push(cur);
      });
      s.industries = built;

      if (isFresh && Array.isArray(s.npcs)) {
        this._bindInitialOldBrandOwners(s);
        this._seedInitialShopRosters(s);
      }
      this.reconcileIndustryLinks(s);
    },
    ensureWorldIndustries: function (worldState) {
      return this.initWorldIndustries(worldState);
    },

    _seedInitialShopRosters: function (s) {
      var usedStaff = {};
      var freePool = function (ind, minAge) {
        return (s.npcs || []).filter(function (n) {
          if (!n || !n.alive || n.age < (minAge || 16) || n.factionId || n.outsideSect) return false;
          if ((n.estates && n.estates.length) || n.jobSlotId || usedStaff[n.id] || n.partyLeaderId) return false;
          if (n.roleTag === "四方行商" || n.roleTag === "坐堂名医" || n.roleTag === "铸兵名匠" || n.roleTag === "隐世术士") return false;
          if ((n.bounty || 0) >= 3) return false;
          return true;
        }).sort(function (a, b) {
          var sa = (a.x === ind.x && a.y === ind.y) ? 1 : 0;
          var sb = (b.x === ind.x && b.y === ind.y) ? 1 : 0;
          return sb - sa;
        });
      };

      var placeWorker = function (ind, n, postType, tenure) {
        usedStaff[n.id] = true;
        n.x = ind.x; n.y = ind.y; n.z = 0;
        n.jobSlotId = ind.id;
        n.jobRoleType = postType;
        n.jobTenureDays = tenure || LS.State.randInt(40, 260);
        if (postType === "manager") ind.managerId = n.id;
        else if (postType === "accountant") ind.accountantId = n.id;
        else if (postType === "guard") ind.guardId = n.id;
        else if (postType === "staff") ind.staffIds.push(n.id);
        else ind.apprenticeIds.push(n.id);
      };

      s.industries.forEach(function (ind, idx) {
        if (!ind.ownerId && idx % 2 === 1) return;
        var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
        var litNeed = Math.max(12, tMeta.staffMinLit || 12);

        // 1. 看家专席 (1 ~ 2 人)
        var staffTarget = (ind.ownerId && idx % 3 === 0) ? 2 : 1;
        for (var si = 0; si < staffTarget; si++) {
          var scands = freePool(ind, 20);
          if (!scands.length) break;
          var sw = scands[0];
          if (tMeta.staffSkill === "combat") {
            var mainC = LS.Combat ? LS.Combat.getBestCombatSkill(sw).id : "changbing";
            LS.State.ensureSkillLvWithAptFloor(sw, mainC, Math.max(sw.skills[mainC].lv, LS.State.randInt(36, 54)));
            LS.State.ensureSkillLvWithAptFloor(sw, "neigong", Math.max(sw.skills.neigong.lv, LS.State.randInt(24, 38)));
            LS.State.ensureSkillLvWithAptFloor(sw, "tongyu", Math.max(sw.skills.tongyu.lv, 20));
            LS.State.equipMatchingStarterWeapon(sw, 1);
          } else {
            LS.State.ensureSkillLvWithAptFloor(sw, tMeta.staffSkill, Math.max(sw.skills[tMeta.staffSkill].lv, LS.State.randInt(35, 56)));
            if (tMeta.staffMinSub) {
              LS.State.ensureSkillLvWithAptFloor(sw, tMeta.staffMinSub.id, Math.max(sw.skills[tMeta.staffMinSub.id].lv, tMeta.staffMinSub.val + 2));
            }
            if (tMeta.staffMinAttr && sw.attrs) {
              sw.attrs[tMeta.staffMinAttr.id] = Math.max(sw.attrs[tMeta.staffMinAttr.id] || 35, tMeta.staffMinAttr.val + 2);
            }
          }
          if (LS.State.getLiteracyPct(sw) < litNeed) {
            sw.literacyExp = LS.State.literacyPctToExp(litNeed + LS.State.randInt(2, 12));
          }
          placeWorker(ind, sw, "staff", LS.State.randInt(160, 420));
        }

        // 2. 账房先生 (老字号约 65% 配齐在岗账房)
        if (ind.ownerId && idx % 3 !== 2) {
          var acands = freePool(ind, 22);
          if (acands.length > 0) {
            var aw = acands[0];
            LS.State.ensureSkillLvWithAptFloor(aw, "suanchou", Math.max(aw.skills.suanchou.lv, LS.State.randInt(34, 54)));
            if (LS.State.getLiteracyPct(aw) < 26) {
              aw.literacyExp = LS.State.literacyPctToExp(LS.State.randInt(28, 48));
            }
            placeWorker(ind, aw, "accountant", LS.State.randInt(180, 480));
          }
        }

        // 3. 大掌柜 (繁华老字号约 45% 配有坐镇大掌柜)
        if (ind.ownerId && idx % 2 === 0) {
          var mcands = freePool(ind, 28);
          if (mcands.length > 0) {
            var mw = mcands[0];
            LS.State.ensureSkillLvWithAptFloor(mw, "shangjia", Math.max(mw.skills.shangjia.lv, LS.State.randInt(48, 68)));
            LS.State.ensureSkillLvWithAptFloor(mw, "koucai", Math.max(mw.skills.koucai.lv, LS.State.randInt(30, 48)));
            if (LS.State.getLiteracyPct(mw) < 30) {
              mw.literacyExp = LS.State.literacyPctToExp(LS.State.randInt(32, 55));
            }
            placeWorker(ind, mw, "manager", LS.State.randInt(320, 720));
          }
        }

        // 4. 护院武师 (约 50% 配有在岗护院)
        if (ind.ownerId && idx % 2 === 1) {
          var gcands = freePool(ind, 20);
          if (gcands.length > 0) {
            var gw = gcands[0];
            var gSk = LS.Combat ? LS.Combat.getBestCombatSkill(gw).id : "daofa";
            LS.State.ensureSkillLvWithAptFloor(gw, gSk, Math.max(gw.skills[gSk].lv, LS.State.randInt(32, 48)));
            LS.State.ensureSkillLvWithAptFloor(gw, "neigong", Math.max(gw.skills.neigong.lv, LS.State.randInt(22, 34)));
            LS.State.equipMatchingStarterWeapon(gw, 1);
            placeWorker(ind, gw, "guard", LS.State.randInt(120, 360));
          }
        }

        // 5. 学徒小工 (1 ~ 2 人，留足空位供玩家入行与同铺竞争)
        var appCnt = ind.ownerId ? (idx % 2 === 0 ? 2 : 1) : 1;
        for (var ai = 0; ai < appCnt; ai++) {
          var apcands = freePool(ind, 16);
          if (!apcands.length) break;
          var apw = apcands[0];
          apw.jobSubIdx = ai % 2;
          var apSk = (tMeta.appRoles && tMeta.appRoles[apw.jobSubIdx]) ? tMeta.appRoles[apw.jobSubIdx].skill : tMeta.apprenticeSkill;
          LS.State.ensureSkillLvWithAptFloor(apw, apSk, Math.max(apw.skills[apSk].lv, LS.State.randInt(12, 24)));
          placeWorker(ind, apw, "apprentice", LS.State.randInt(20, 135));
        }
      });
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

        // v2.2.0 五岗全量对账（现役门派/官府人员不得兼职私人铺面雇工，杜绝一仆二主或同铺重席）
        var checkEmpValid = function (eid) {
          if (!eid || validStaffSlot[eid]) return null;
          var emp = actorMap[eid];
          if (!emp || !emp.alive || emp.factionId || emp.id === ind.ownerId) return null;
          return emp;
        };

        var mgr = checkEmpValid(ind.managerId);
        if (mgr) {
          validStaffSlot[mgr.id] = ind.id;
          mgr.jobSlotId = ind.id;
          mgr.jobRoleType = "manager";
        } else {
          ind.managerId = null;
        }

        var acc = checkEmpValid(ind.accountantId);
        if (acc) {
          validStaffSlot[acc.id] = ind.id;
          acc.jobSlotId = ind.id;
          acc.jobRoleType = "accountant";
        } else {
          ind.accountantId = null;
        }

        var grd = checkEmpValid(ind.guardId);
        if (grd) {
          validStaffSlot[grd.id] = ind.id;
          grd.jobSlotId = ind.id;
          grd.jobRoleType = "guard";
        } else {
          ind.guardId = null;
        }

        var cleanStaff = [];
        (ind.staffIds || []).forEach(function (sid) {
          var st = checkEmpValid(sid);
          if (st && cleanStaff.length < (ind.maxStaff || 2)) {
            cleanStaff.push(sid);
            validStaffSlot[sid] = ind.id;
            st.jobSlotId = ind.id;
            st.jobRoleType = "staff";
          }
        });
        ind.staffIds = cleanStaff;

        var cleanApps = [];
        (ind.apprenticeIds || []).forEach(function (aid) {
          var ap = checkEmpValid(aid);
          if (ap && cleanApps.length < (ind.maxApprentices || 3)) {
            cleanApps.push(aid);
            validStaffSlot[aid] = ind.id;
            ap.jobSlotId = ind.id;
            ap.jobRoleType = "apprentice";
          }
        });
        ind.apprenticeIds = cleanApps;
      });

      allActors.forEach(function (a) {
        if (a.jobSlotId && validStaffSlot[a.id] !== a.jobSlotId) {
          a.jobSlotId = validStaffSlot[a.id] || null;
          if (!a.jobSlotId) a.jobRoleType = "";
        }
        a.occupationId = LS.Industry.deriveNpcOccupation(a);
      });
      this._rebuildIndustryFastIndex(s);
    },

    _rebuildIndustryFastIndex: function (s) {
      if (!s || !Array.isArray(s.industries)) return;
      var byId = {};
      var byCity = {};
      for (var i = 0; i < s.industries.length; i++) {
        var ind = s.industries[i];
        if (!ind) continue;
        byId[ind.id] = ind;
        var ck = ind.x + "," + ind.y;
        if (!byCity[ck]) byCity[ck] = [];
        byCity[ck].push(ind);
      }
      Object.defineProperty(s, "_indById", { value: byId, writable: true, configurable: true, enumerable: false });
      Object.defineProperty(s, "_indByCity", { value: byCity, writable: true, configurable: true, enumerable: false });
    },

    getIndustryById: function (indId) {
      var s = LS.State.current;
      if (!s || !Array.isArray(s.industries) || !indId) return null;
      if (!s._indById || !s._indById[indId]) {
        this._rebuildIndustryFastIndex(s);
      }
      return (s._indById && s._indById[indId]) || null;
    },

    getIndustriesAt: function (x, y) {
      var s = LS.State.current;
      if (!s || !Array.isArray(s.industries)) return [];
      if (!s._indByCity) {
        this._rebuildIndustryFastIndex(s);
      }
      return (s._indByCity && s._indByCity[x + "," + y]) ? s._indByCity[x + "," + y] : [];
    },

    getActiveShopDefendersAt: function (x, y, z) {
      if (z !== 0) return [];
      var inds = this.getIndustriesAt(x, y);
      var guards = [];
      inds.forEach(function (ind) {
        var pushIfHere = function (aid) {
          if (!aid) return;
          var ac = LS.State.findActor(aid);
          if (ac && ac.alive && !ac.prison && ac.x === x && ac.y === y && ac.z === 0 && guards.indexOf(ac) === -1) {
            guards.push(ac);
          }
        };
        pushIfHere(ind.ownerId);
        pushIfHere(ind.guardId);
        var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
        if (tMeta.staffSkill === "combat") {
          pushIfHere(ind.managerId);
          (ind.staffIds || []).forEach(pushIfHere);
        }
      });
      return guards;
    },

    // v2.2.0 四维经营账本（招牌口碑 × 账目清明 × 堂口安靖 × 掌柜统筹）
    calcEstateDailyNetWen: function (ind) {
      var s = LS.State.current;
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
          } else if ((ind.type === "smithy" || ind.type === "escort") && dis.id === "war") {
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

      var isOnSite = function (aid) {
        if (!aid) return null;
        var a = LS.State.findActor(aid);
        return (a && a.alive && !a.prison && a.x === ind.x && a.y === ind.y && a.z === 0 && !a.travel) ? a : null;
      };

      // 1. 招牌口碑（看家专席 + 学徒帮手）
      var repAdd = 0;
      var onSiteStaff = 0;
      (ind.staffIds || []).forEach(function (sid) {
        var st = isOnSite(sid);
        if (st) {
          onSiteStaff++;
          var skV = tMeta.staffSkill === "combat"
            ? ((LS.Combat ? LS.Combat.calcPower(st) : 60) * 0.45)
            : ((st.skills && st.skills[tMeta.staffSkill]) ? st.skills[tMeta.staffSkill].lv : 30);
          repAdd += LS.State.clamp(0.05 + skV * 0.0012, 0.05, 0.14);
        }
      });
      var onSiteApp = 0;
      (ind.apprenticeIds || []).forEach(function (aid) {
        if (isOnSite(aid)) onSiteApp++;
      });
      var repMult = (onSiteStaff === 0 ? 0.92 : (1.0 + Math.min(0.24, repAdd))) + onSiteApp * 0.022;

      // 2. 账目清明度（无账房默认 8% 采买滴漏；高算筹账房止损并增效）
      var acc = isOnSite(ind.accountantId);
      var tightBonus = (s && (ind.auditTightUntilTick || 0) >= s.tick) ? 0.05 : 0;
      var ledgerMult = acc
        ? Math.min(1.10, 0.98 + ((acc.skills.suanchou && acc.skills.suanchou.lv) || 30) * 0.0014 + tightBonus)
        : Math.min(1.0, 0.92 + tightBonus);

      // 3. 堂口安靖度（护院武师在灾年或低治安时护场止损）
      var nd = (LS.World && LS.World.getSparseNode) ? LS.World.getSparseNode(ind.x, ind.y, 0, false) : null;
      var sec = (nd && nd.security !== undefined) ? nd.security : 85;
      var grd = isOnSite(ind.guardId);
      var hasArmedGuard = !!grd || (tMeta.staffSkill === "combat" && onSiteStaff > 0);
      var secMult = hasArmedGuard ? 1.04 : ((dis || sec < 68) ? 0.91 : 0.99);

      // 4. 大掌柜统筹增幅
      var mgr = isOnSite(ind.managerId);
      var mgrMult = mgr
        ? (1.08 + Math.min(0.10, (((mgr.skills.shangjia && mgr.skills.shangjia.lv) || 40) + ((mgr.skills.koucai && mgr.skills.koucai.lv) || 25)) * 0.0008))
        : 1.0;

      var staffBoost = LS.State.clamp(repMult * ledgerMult * secMult * mgrMult, 0.72, 1.58);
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
        disMult: disMult,
        repMult: Math.round(repMult * 100),
        ledgerMult: Math.round(ledgerMult * 100),
        secMult: Math.round(secMult * 100),
        mgrMult: Math.round(mgrMult * 100)
      };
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

      var settleSingleWorker = function (ind, empId, postType, tMeta) {
        var emp = LS.State.findActor(empId);
        if (!emp || !emp.alive || emp.id === ind.ownerId || emp.factionId) {
          if (emp && emp.jobSlotId === ind.id) {
            emp.jobSlotId = null;
            emp.jobRoleType = "";
          }
          return false;
        }
        var roleLabel = self.getActorJobRoleTitle ? self.getActorJobRoleTitle(emp) : "雇工";
        if (emp.prison || (emp.bounty || 0) >= 12) {
          emp.jobSlotId = null;
          emp.jobRoleType = "";
          emp.jobTenureDays = 0;
          emp.occupationId = self.deriveNpcOccupation(emp);
          if (emp.isPlayer) {
            LS.State.addLog("combat", "【铺面解聘】因你身陷官司刑名，【" + ind.name + "】已将你的「" + roleLabel + "」差事除名。");
          }
          return false;
        }
        if (emp.x === ind.x && emp.y === ind.y && emp.z === 0 && !emp.travel) {
          emp.jobAbsentDays = 0;
          emp.jobTenureDays = (emp.jobTenureDays || 0) + 1;
          var wage = self.calcPostDailyWage ? self.calcPostDailyWage(ind, emp, postType) : 45;
          LS.State.addWen(emp, wage);
          emp._todayJobSlotWen = (emp._todayJobSlotWen || 0) + wage;

          if (postType === "apprentice") {
            var appSk = self.getApprenticePracticeSkill ? self.getApprenticePracticeSkill(emp, ind) : (tMeta.apprenticeSkill || "zaxue");
            var appExp = LS.State.calcMultipliedSkillExp(emp, appSk, 5.6, { focusMult: 1.0, stepMult: 1 });
            LS.State.gainSkillExp(emp, appSk, appExp);
            if (!emp.isPlayer && LS.State.isAtBreakGate(emp, appSk) && (!emp.breakCd || (emp.breakCd[appSk] || 0) <= s.tick)) {
              LS.State.trySkillBreakthrough(emp, appSk, "craft_practice", { silentFail: true });
            }
          } else {
            var pracSk = postType === "manager"
              ? "shangjia"
              : (postType === "accountant"
                ? "suanchou"
                : ((postType === "guard" || tMeta.staffSkill === "combat")
                  ? (LS.Combat ? LS.Combat.getBestCombatSkill(emp).id : "changbing")
                  : tMeta.staffSkill));
            if (Math.random() < 0.32) {
              LS.State.gainSkill(emp, pracSk, 0.85);
              if (!emp.isPlayer && LS.State.isAtBreakGate(emp, pracSk) && (!emp.breakCd || (emp.breakCd[pracSk] || 0) <= s.tick)) {
                LS.State.trySkillBreakthrough(emp, pracSk, "craft_masterwork", { silentFail: true });
              }
              if (postType === "staff" && tMeta.staffSkill !== "combat" && Math.random() < 0.12) {
                emp.fame = (emp.fame || 0) + 1;
              }
            }
          }
          return true;
        }
        emp.jobAbsentDays = (emp.jobAbsentDays || 0) + 1;
        var maxAbs = postType === "apprentice" ? 15 : 18;
        if (emp.jobAbsentDays > maxAbs) {
          emp.jobSlotId = null;
          emp.jobRoleType = "";
          emp.jobTenureDays = 0;
          emp.jobAbsentDays = 0;
          emp.occupationId = self.deriveNpcOccupation(emp);
          if (emp.isPlayer) {
            LS.State.addLog("normal", "【旷职除名】你离城旷职逾" + maxAbs + "日，【" + ind.name + "】已另招他人接替「" + roleLabel + "」一职。");
          }
          return false;
        }
        return true;
      };

      s.industries.forEach(function (ind) {
        var owner = ind.ownerId ? LS.State.findActor(ind.ownerId) : null;
        if (ind.ownerId) {
          if (!owner || !owner.alive) {
            self.transferEstatesOnDeath(owner || { id: ind.ownerId, name: ind.ownerName }, null);
            owner = null;
          } else {
            var res = self.calcEstateDailyNetWen(ind);
            var actualOwnerNet = res.netWen;

            // NPC 账房连续概率做假账抹零（严格零和：东家少拿多少，账房私囊多进多少）
            if (ind.accountantId && (ind.auditTightUntilTick || 0) < s.tick) {
              var acc = LS.State.findActor(ind.accountantId);
              if (acc && acc.alive && !acc.isPlayer && !acc.prison && acc.x === ind.x && acc.y === ind.y && acc.z === 0) {
                var aProf = (LS.Events && LS.Events.getPersonalityProfile)
                  ? LS.Events.getPersonalityProfile(acc)
                  : { lawBreakBias: 0.4, viciousBias: 0.3, greedBias: 1.0 };
                var relOw = LS.State.getRel(acc, owner.id, owner.name);
                var loyDamp = (relOw.favor || 0) >= 40 ? 0.12 : ((relOw.favor || 0) >= 18 ? 0.42 : ((relOw.hatred || 0) >= 20 ? 1.65 : 1.0));
                var skimP = LS.State.clamp(0.11 * (aProf.lawBreakBias || 0.5) * (aProf.viciousBias || 0.3) * (aProf.greedBias || 1.0) * loyDamp, 0.0005, 0.24);
                if (Math.random() < skimP && actualOwnerNet > 36) {
                  var skimW = Math.min(actualOwnerNet - 20, LS.State.randInt(14, Math.max(24, Math.round(actualOwnerNet * 0.32))));
                  if (skimW > 0) {
                    actualOwnerNet -= skimW;
                    LS.State.addWen(acc, skimW);
                    ind.embezzledPoolWen = (ind.embezzledPoolWen || 0) + skimW;
                  }
                }
              }
            }

            ind.lastNetWen = actualOwnerNet;
            if (gov && res.taxWen > 0) {
              LS.State.addFactionWen(gov, res.taxWen);
            }
            if (owner.prison) {
              owner.bankWen = (owner.bankWen || 0) + actualOwnerNet;
            } else {
              LS.State.addWen(owner, actualOwnerNet);
            }
            owner._todayEstateWen = (owner._todayEstateWen || 0) + actualOwnerNet;

            if (ind.type === "smithy" && !owner.prison) {
              owner.weaponDur = Math.min(100, (owner.weaponDur || 100) + 2);
              owner.armorDur = Math.min(100, (owner.armorDur || 100) + 2);
            } else if (ind.type === "tavern" && owner.isPlayer && s.tick % 15 === 0 && s.rumors && s.rumors.length > 0) {
              LS.State.addLog("world", "【酒肆耳目】你名下【" + ind.name + "】跑堂伙计呈来近日茶客风闻：「" + s.rumors[0].text + "」");
            }
          }
        }

        var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
        if (ind.managerId && !settleSingleWorker(ind, ind.managerId, "manager", tMeta)) ind.managerId = null;
        if (ind.accountantId && !settleSingleWorker(ind, ind.accountantId, "accountant", tMeta)) ind.accountantId = null;
        if (ind.guardId && !settleSingleWorker(ind, ind.guardId, "guard", tMeta)) ind.guardId = null;

        var keptStaff = [];
        (ind.staffIds || []).forEach(function (sid) {
          if (settleSingleWorker(ind, sid, "staff", tMeta)) keptStaff.push(sid);
        });
        ind.staffIds = keptStaff;

        var keptApps = [];
        (ind.apprenticeIds || []).forEach(function (aid) {
          if (settleSingleWorker(ind, aid, "apprentice", tMeta)) keptApps.push(aid);
        });
        ind.apprenticeIds = keptApps;
      });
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
        else if (ind.type === "pawn" && actor.skills.jianshang && actor.skills.jianshang.lv >= 42) fit = 2.5;
        else if (ind.type === "escort" && LS.Combat.calcPower(actor) >= 135) fit = 2.4;
        else if ((ind.type === "tavern" || ind.type === "trade_depot" || ind.type === "farm") && actor.skills.shangjia.lv >= 35) fit = 1.8;
        pool.push({ ind: ind, w: 12 * fit });
      });
      if (!pool.length) return false;
      var picked = (LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(pool) : pool[0];
      return picked && picked.ind ? this.buyDeed(actor, picked.ind.id) : false;
    },

    confiscateOrTransferEstates: function (actor, partyHeir, reason) {
      return this.transferEstatesOnDeath(actor, partyHeir, reason);
    }
  });
  if (LS.State && !LS.State.deriveOccupationId) {
    LS.State.deriveOccupationId = function (actor) {
      return LS.Industry.deriveNpcOccupation(actor);
    };
  }
})(window.LS = window.LS || {});
