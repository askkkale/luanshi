(function (LS) {
  "use strict";

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function pick(arr) {
    return arr[randInt(0, arr.length - 1)];
  }

  LS.State = LS.State || {};

  LS.extend(LS.State, {
    current: null,
    randInt: randInt,
    clamp: clamp,
    pick: pick,

    formatDate: function (s) {
      var st = s || this.current;
      if (!st) return "乱世元年1月1日";
      return "乱世" + st.year + "年" + st.month + "月" + st.day + "日";
    },

    isChild: function (actor) {
      return !!(actor && actor.age < 16);
    },

    // =========================================================================
    // 铜钱 / 纹银 / 钱庄银票统一货币换算（1 两纹银 = 1000 文铜钱）
    // =========================================================================
    fmtWen: function (wen) {
      var v = Math.round(Number(wen) || 0);
      if (v <= 0) return "0文";
      var liang = Math.floor(v / 1000);
      var rem = v % 1000;
      if (liang <= 0) return rem + "文";
      if (rem === 0) return liang + "两";
      return liang + "两" + rem + "文";
    },

    syncMoney: function (actor) {
      if (!actor) return;
      if (actor.wen === undefined || actor.wen === null) {
        actor.wen = Math.max(0, Math.round((actor.silver || 0) * 1000));
      }
      actor.wen = Math.max(0, Math.round(actor.wen));
      actor.bankWen = Math.max(0, Math.round(actor.bankWen || 0));
      actor.silver = Math.floor(actor.wen / 1000);
    },

    getWen: function (actor) {
      if (!actor) return 0;
      this.syncMoney(actor);
      return actor.wen;
    },

    getTotalWen: function (actor) {
      if (!actor) return 0;
      this.syncMoney(actor);
      return actor.wen + (actor.bankWen || 0);
    },

    addWen: function (actor, deltaWen) {
      if (!actor) return 0;
      this.syncMoney(actor);
      actor.wen = Math.max(0, actor.wen + Math.round(Number(deltaWen) || 0));
      actor.silver = Math.floor(actor.wen / 1000);
      return actor.wen;
    },

    // 支付铜钱/纹银；若 allowBank=true，随身现钱不足时自动划扣钱庄银票
    payWen: function (actor, costWen, allowBank) {
      if (!actor) return false;
      this.syncMoney(actor);
      var need = Math.max(0, Math.round(Number(costWen) || 0));
      if (need === 0) return true;
      if (actor.wen >= need) {
        actor.wen -= need;
        actor.silver = Math.floor(actor.wen / 1000);
        return true;
      }
      if (allowBank && (actor.wen + actor.bankWen) >= need) {
        var short = need - actor.wen;
        actor.wen = 0;
        actor.bankWen = Math.max(0, actor.bankWen - short);
        actor.silver = 0;
        return true;
      }
      return false;
    },

    // 势力公库铜钱池（wealth 存整两，treasuryWen 存 0~999 文零头，自动进退位换算，1文不差）
    syncFactionTreasury: function (fac) {
      if (!fac) return;
      if (fac.treasuryWen === undefined || fac.treasuryWen === null) fac.treasuryWen = 500;
      var total = Math.max(0, Math.round((Number(fac.wealth) || 0) * 1000 + (Number(fac.treasuryWen) || 0)));
      fac.wealth = Math.floor(total / 1000);
      fac.treasuryWen = total % 1000;
    },

    getFactionTotalWen: function (fac) {
      if (!fac) return 0;
      this.syncFactionTreasury(fac);
      return fac.wealth * 1000 + fac.treasuryWen;
    },

    addFactionWen: function (fac, deltaWen) {
      if (!fac) return 0;
      this.syncFactionTreasury(fac);
      var total = Math.max(0, fac.wealth * 1000 + fac.treasuryWen + Math.round(Number(deltaWen) || 0));
      fac.wealth = Math.floor(total / 1000);
      fac.treasuryWen = total % 1000;
      return total;
    },

    payFactionWen: function (fac, costWen) {
      if (!fac) return false;
      this.syncFactionTreasury(fac);
      var need = Math.max(0, Math.round(Number(costWen) || 0));
      if (need === 0) return true;
      var cur = fac.wealth * 1000 + fac.treasuryWen;
      if (cur < need) return false;
      this.addFactionWen(fac, -need);
      return true;
    },

    getDutyQuota: function (actor) {
      if (!actor || !actor.factionId || actor.rankLv < 0 || this.isChild(actor)) return 0;
      var fac = this.getFaction(actor.factionId);
      if (fac && fac.leaderId === actor.id) return 0;
      if (actor.rankLv >= 3) return 0;
      if (actor.rankLv === 2) return 3;
      if (actor.rankLv === 1) return 4;
      return 6;
    },

    // v2.1.4 玩家非全透明「舆图路引与坐标手札」及异格眼线探知缓存
    recordMapNote: function (actor, x, y, z, label, kind, extra) {
      if (!actor || !actor.isPlayer) return null;
      if (!Array.isArray(actor.mapNotes)) actor.mapNotes = [];
      var s = this.current;
      var curTick = (s && s.tick) ? s.tick : 1;
      var nx = Number(x) || 0;
      var ny = Number(y) || 0;
      var nz = Number(z) || 0;
      var kType = kind || "custom";
      var cleanLabel = String(label || ("标记 (" + nx + "," + ny + "," + nz + ")")).slice(0, 22);
      for (var i = 0; i < actor.mapNotes.length; i++) {
        var ex = actor.mapNotes[i];
        if (ex && ex.x === nx && ex.y === ny && ex.z === nz && ex.kind === kType) {
          ex.label = cleanLabel;
          ex.tick = curTick;
          if (extra && extra.stock !== undefined) ex.stock = extra.stock;
          if (extra && extra.depleted !== undefined) ex.depleted = !!extra.depleted;
          return ex;
        }
      }
      var item = {
        x: nx,
        y: ny,
        z: nz,
        label: cleanLabel,
        kind: kType,
        stock: (extra && extra.stock !== undefined) ? extra.stock : null,
        depleted: !!(extra && extra.depleted),
        tick: curTick
      };
      actor.mapNotes.unshift(item);
      if (actor.mapNotes.length > 28) actor.mapNotes.length = 28;
      return item;
    },

    syncMapNoteStock: function (actor, x, y, z, remStock) {
      if (!actor || !actor.isPlayer || !Array.isArray(actor.mapNotes)) return;
      for (var i = 0; i < actor.mapNotes.length; i++) {
        var ex = actor.mapNotes[i];
        if (ex && ex.x === x && ex.y === y && ex.z === z && (ex.kind === "resource" || ex.kind === "tomb")) {
          ex.stock = Math.max(0, Number(remStock) || 0);
          ex.depleted = ex.stock <= 0;
        }
      }
    },

    removeMapNote: function (actor, idx) {
      if (!actor || !actor.isPlayer || !Array.isArray(actor.mapNotes)) return false;
      if (idx < 0 || idx >= actor.mapNotes.length) return false;
      actor.mapNotes.splice(idx, 1);
      return true;
    },

    clearDepletedMapNotes: function (actor) {
      if (!actor || !actor.isPlayer || !Array.isArray(actor.mapNotes)) return 0;
      var before = actor.mapNotes.length;
      actor.mapNotes = actor.mapNotes.filter(function (n) { return n && !n.depleted; });
      return before - actor.mapNotes.length;
    },

    recordIntelLoc: function (viewer, target, viaLabel) {
      if (!viewer || !viewer.isPlayer || !target) return;
      if (!viewer.intelLocs || typeof viewer.intelLocs !== "object") viewer.intelLocs = {};
      var s = this.current;
      viewer.intelLocs[target.id] = {
        x: target.x,
        y: target.y,
        z: target.z,
        prison: !!target.prison,
        tick: (s && s.tick) ? s.tick : 1,
        via: viaLabel || "眼线探知"
      };
    },

    // v2.2.1 货担容量与角色膂力(str)+体魄(con)深度挂钩
    getCargoMax: function (actor) {
      if (!actor) return 5;
      if (LS.Inventory && LS.Inventory.calcCargoMax) {
        return LS.Inventory.calcCargoMax(actor);
      }
      var strV = (actor.attrs && actor.attrs.str) || 35;
      var conV = (actor.attrs && actor.attrs.con) || 35;
      var bodyVal = strV * 0.55 + conV * 0.45;
      var cid = actor.cartId || "cart_none";
      if (cid === "cart_caravan") return 68 + Math.round(bodyVal / 8);
      if (cid === "cart_mule") return 30 + Math.round(bodyVal / 9);
      if (cid === "cart_barrow") return 10 + Math.round(bodyVal / 7);
      return this.clamp(Math.round(1 + bodyVal / 11), 3, 9);
    },

    getCargoUsed: function (actor) {
      if (!actor || !actor.cargo) return 0;
      var sum = 0;
      Object.keys(actor.cargo).forEach(function (gid) {
        var entry = actor.cargo[gid];
        if (entry && entry.qty > 0) sum += entry.qty;
      });
      return sum;
    },

    addCargo: function (actor, goodId, qty, unitCostWen) {
      if (!actor || qty <= 0) return 0;
      if (!actor.cargo) actor.cargo = {};
      var free = Math.max(0, this.getCargoMax(actor) - this.getCargoUsed(actor));
      var actual = Math.min(free, Math.round(qty));
      if (actual <= 0) return 0;
      var cur = actor.cargo[goodId] || { qty: 0, avgCost: 0 };
      var totalCost = cur.qty * (cur.avgCost || 0) + actual * Math.max(0, Math.round(unitCostWen || 0));
      cur.qty += actual;
      cur.avgCost = Math.round(totalCost / cur.qty);
      actor.cargo[goodId] = cur;
      return actual;
    },

    removeCargo: function (actor, goodId, qty) {
      if (!actor || !actor.cargo || !actor.cargo[goodId]) return 0;
      var cur = actor.cargo[goodId];
      var take = Math.min(cur.qty, Math.max(0, Math.round(qty)));
      cur.qty -= take;
      if (cur.qty <= 0) delete actor.cargo[goodId];
      return take;
    },

    addItem: function (actor, itemId, count) {
      var n = count || 1;
      actor.bag[itemId] = (actor.bag[itemId] || 0) + n;
      if (actor.bag[itemId] <= 0) delete actor.bag[itemId];
    },

    consumeItem: function (actor, itemId, count) {
      var n = count || 1;
      if ((actor.bag[itemId] || 0) < n) return false;
      actor.bag[itemId] -= n;
      if (actor.bag[itemId] <= 0) delete actor.bag[itemId];
      return true;
    },

    totalWounds: function (actor) {
      var ext = 0;
      var inn = 0;
      LS.Data.BODY_PARTS.forEach(function (bp) {
        var w = actor.wounds[bp.id];
        ext += w.ext;
        inn += w.int;
      });
      return { ext: ext, int: inn, sum: ext + inn };
    },

    totalPoisons: function (actor) {
      var sum = 0;
      LS.Data.POISONS.forEach(function (po) {
        sum += actor.poisons[po.id] || 0;
      });
      return sum;
    },

    _actorMap: null,
    _actorMapRef: null,
    _actorMapArr: null,
    _actorMapLen: -1,
    _actorMapPlayer: null,
    _actorMapLastId: "",

    rebuildActorIndex: function (s) {
      if (!s) return null;
      var map = Object.create(null);
      if (s.player && s.player.id) map[s.player.id] = s.player;
      var arr = s.npcs || [];
      for (var i = 0; i < arr.length; i++) {
        var n = arr[i];
        if (n && n.id) map[n.id] = n;
      }
      this._actorMapRef = s;
      this._actorMapArr = arr;
      this._actorMapLen = arr.length;
      this._actorMapPlayer = s.player || null;
      this._actorMapLastId = arr.length > 0 && arr[arr.length - 1] ? (arr[arr.length - 1].id || "") : "";
      this._actorMap = map;
      return map;
    },

    findActor: function (id) {
      var s = this.current;
      if (!s || !id) return null;
      if (s.player && s.player.id === id) return s.player;
      var arr = s.npcs || [];
      var lastId = arr.length > 0 && arr[arr.length - 1] ? (arr[arr.length - 1].id || "") : "";
      var map = (this._actorMap &&
                 this._actorMapRef === s &&
                 this._actorMapArr === arr &&
                 this._actorMapLen === arr.length &&
                 this._actorMapPlayer === (s.player || null) &&
                 this._actorMapLastId === lastId)
        ? this._actorMap
        : this.rebuildActorIndex(s);
      return (map && map[id]) || null;
    },

    getFaction: function (factionId) {
      var s = this.current;
      if (!s || !factionId) return null;
      for (var i = 0; i < s.factions.length; i++) {
        if (s.factions[i].id === factionId) return s.factions[i];
      }
      return null;
    },

    defaultAuditStats: function () {
      return {
        flogged: 0, cangued: 0, jailedTotal: 0, tattooed: 0, executed: 0,
        embezzled: 0, prisonBreaks: 0, prisonBreakAttempts: 0, prisonRaids: 0, prisonRaidAttempts: 0,
        totalKills: 0, townKills: 0, wildKills: 0, townDuels: 0,
        schemes: 0, dutyCompleted: 0,
        socialPositive: 0, socialSkip: 0, socialOpen: 0, socialScheme: 0,
        npcSworn: 0, npcRomance: 0, npcParty: 0, sectPurged: 0, vaultRedeemed: 0,
        divineForged: 0, peacefulLeftSect: 0, allyAssists: 0, unmotivatedAssassins: 0,
        naturalOldDeaths: 0, chronicDeaths: 0, birthsTotal: 0
      };
    },

    createNewWorld: function () {
      var self = this;
      var D = LS.Data;
      var factions = D.INITIAL_FACTIONS.map(function (f) {
        var copy = JSON.parse(JSON.stringify(f));
        copy.leaderId = null;
        copy.diplomacy = {};
        copy.unpaidMonths = 0;
        copy.taxRateMult = 1.0;
        copy.inspectorNpcId = null;
        if (copy.treasuryWen === undefined) copy.treasuryWen = 500;
        return copy;
      });

      // 初始化洛州界外交敌对/结盟态势
      factions.forEach(function (f1) {
        factions.forEach(function (f2) {
          if (f1.id === f2.id) return;
          var rel = "中立";
          if ((f1.righteous && !f2.righteous) || (!f1.righteous && f2.righteous)) {
            if (f1.id === "sect_xuehou" || f2.id === "sect_xuehou") rel = "敌对";
          } else if ((f1.id === "sect_shaolin" && f2.id === "sect_wudang") ||
                     (f1.id === "sect_wudang" && f2.id === "sect_shaolin")) {
            rel = "结盟";
          }
          f1.diplomacy[f2.id] = rel;
        });
      });

      var npcs = [];
      var seq = 1;

      // 1. 洛州界「1 官府(18人) + 1 本州唯一总坛·少林(36人全男) + 5 外州驻洛分舵(各11人,封顶Lv3)」= 109 名在册众生
      var monkDeck = D.MONK_NAMES.slice();
      for (var mdi = monkDeck.length - 1; mdi > 0; mdi--) {
        var mdj = randInt(0, mdi);
        var mdt = monkDeck[mdi]; monkDeck[mdi] = monkDeck[mdj]; monkDeck[mdj] = mdt;
      }
      var monkIdx = 0;
      var nextMonkName = function () {
        if (monkIdx < monkDeck.length) return "释" + monkDeck[monkIdx++];
        return "释" + pick(D.MONK_NAMES);
      };

      factions.forEach(function (fac) {
        var isShaolin = fac.id === "sect_shaolin";
        var isGov = fac.id === "gov_luozhou";
        var isHQ = !!fac.isHQ;
        var forcedG = fac.maleOnly ? "男" : null;
        var basePreset = isShaolin ? "monk" : null;

        // 掌权者（总坛/官府为 Lv5，外州分舵封顶 Lv3 洛州分舵主）
        var topLv = isHQ ? 5 : 3;
        var leader = self.createActor("npc_" + (seq++), randInt(36, 56), false, isHQ ? "leader" : "branch_chief", forcedG);
        if (isShaolin) self.ordainShaolinMonk(leader, nextMonkName(), true);
        leader.factionId = fac.id;
        leader.rankLv = topLv;
        leader.rank = D.getRankTitle(fac, topLv);
        leader.merit = isHQ ? 920 : 420;
        leader.contrib = isHQ ? 680 : 300;
        leader.x = fac.x; leader.y = fac.y; leader.z = fac.z;
        self.grantInitialFactionManuals(leader, fac);
        fac.leaderId = leader.id;
        npcs.push(leader);

        if (isHQ) {
          var lv4Cnt = isGov ? 2 : 3;
          var lv3Cnt = isGov ? 3 : 6;
          var lv2Cnt = isGov ? 4 : 9;
          var lowCnt = isGov ? 5 : 12;
          var kidCnt = isGov ? 3 : 5;

          for (var e4 = 0; e4 < lv4Cnt; e4++) {
            var n4 = self.createActor("npc_" + (seq++), randInt(34, 54), false, "elder", forcedG);
            if (isShaolin) self.ordainShaolinMonk(n4, nextMonkName(), true);
            n4.factionId = fac.id; n4.rankLv = 4; n4.rank = D.getRankTitle(fac, 4);
            n4.merit = 640; n4.contrib = 450;
            n4.x = fac.x; n4.y = fac.y; n4.z = fac.z;
            self.grantInitialFactionManuals(n4, fac);
            self.adjustRel(n4, leader, { favor: randInt(10, 45), fear: randInt(10, 30) }, "同门");
            npcs.push(n4);
          }
          for (var e3 = 0; e3 < lv3Cnt; e3++) {
            var n3 = self.createActor("npc_" + (seq++), randInt(26, 46), false, "elder", forcedG);
            if (isShaolin) self.ordainShaolinMonk(n3, nextMonkName(), true);
            n3.factionId = fac.id; n3.rankLv = 3; n3.rank = D.getRankTitle(fac, 3);
            n3.merit = 410; n3.contrib = 260;
            n3.x = e3 < 4 ? fac.x : clamp(fac.x + randInt(-1, 1), -6, 6);
            n3.y = e3 < 4 ? fac.y : clamp(fac.y + randInt(-1, 1), -6, 6);
            n3.z = e3 < 4 ? fac.z : 0;
            self.grantInitialFactionManuals(n3, fac);
            npcs.push(n3);
          }
          for (var e2 = 0; e2 < lv2Cnt; e2++) {
            var n2 = self.createActor("npc_" + (seq++), randInt(20, 38), false, basePreset, forcedG);
            if (isShaolin) self.ordainShaolinMonk(n2, nextMonkName(), true);
            n2.factionId = fac.id; n2.rankLv = 2; n2.rank = D.getRankTitle(fac, 2);
            n2.merit = 240; n2.contrib = 130;
            n2.x = e2 < 5 ? fac.x : randInt(-5, 5); n2.y = e2 < 5 ? fac.y : randInt(-5, 5); n2.z = e2 < 5 ? fac.z : 0;
            self.grantInitialFactionManuals(n2, fac);
            npcs.push(n2);
          }
          for (var e0 = 0; e0 < lowCnt; e0++) {
            var n0 = self.createActor("npc_" + (seq++), randInt(16, 28), false, basePreset, forcedG);
            if (isShaolin) self.ordainShaolinMonk(n0, nextMonkName(), true);
            n0.factionId = fac.id; n0.rankLv = e0 < Math.floor(lowCnt * 0.4) ? 1 : 0; n0.rank = D.getRankTitle(fac, n0.rankLv);
            n0.merit = n0.rankLv * 120; n0.contrib = n0.rankLv ? 65 : 25;
            n0.x = e0 < 7 ? fac.x : randInt(-6, 6); n0.y = e0 < 7 ? fac.y : randInt(-6, 6); n0.z = e0 < 7 ? fac.z : 0;
            self.grantInitialFactionManuals(n0, fac);
            npcs.push(n0);
          }
          for (var c = 0; c < kidCnt; c++) {
            var kid = self.createActor("npc_" + (seq++), randInt(8, 15), false, "child", forcedG);
            if (isShaolin) self.ordainShaolinMonk(kid, nextMonkName(), true);
            kid.factionId = fac.id; kid.rankLv = 0;
            kid.rank = isGov ? "军营小厮" : "小沙弥";
            kid.roleTag = kid.rank;
            kid.x = fac.x; kid.y = fac.y; kid.z = fac.z;
            npcs.push(kid);
          }
        } else {
          // 外州驻洛分舵（11人）：1分舵主(已生成) + 3内门执事(Lv2) + 5外门弟子(Lv0~1) + 2少年学徒
          for (var b2 = 0; b2 < 3; b2++) {
            var bn2 = self.createActor("npc_" + (seq++), randInt(22, 40), false, null, forcedG);
            bn2.factionId = fac.id; bn2.rankLv = 2; bn2.rank = D.getRankTitle(fac, 2);
            bn2.merit = 120; bn2.contrib = 90;
            bn2.x = fac.x; bn2.y = fac.y; bn2.z = fac.z;
            self.grantInitialFactionManuals(bn2, fac);
            self.adjustRel(bn2, leader, { favor: randInt(15, 45) }, "同门");
            npcs.push(bn2);
          }
          for (var b0 = 0; b0 < 5; b0++) {
            var bn0 = self.createActor("npc_" + (seq++), randInt(16, 30), false, null, forcedG);
            bn0.factionId = fac.id; bn0.rankLv = b0 < 2 ? 1 : 0; bn0.rank = D.getRankTitle(fac, bn0.rankLv);
            bn0.merit = bn0.rankLv * 45; bn0.contrib = 30;
            if (b0 < 3) { bn0.x = fac.x; bn0.y = fac.y; bn0.z = fac.z; }
            else if (fac.z !== 0) { bn0.x = fac.x; bn0.y = fac.y; bn0.z = 0; }
            else { bn0.x = randInt(-6, 6); bn0.y = randInt(-6, 6); bn0.z = 0; }
            self.grantInitialFactionManuals(bn0, fac);
            npcs.push(bn0);
          }
          for (var bc = 0; bc < 2; bc++) {
            var bkid = self.createActor("npc_" + (seq++), randInt(9, 15), false, "child", forcedG);
            bkid.factionId = fac.id; bkid.rankLv = 0; bkid.rank = "分舵学徒"; bkid.roleTag = "分舵学徒";
            bkid.x = fac.x; bkid.y = fac.y; bkid.z = fac.z;
            npcs.push(bkid);
          }
        }
      });

      // 2. 注入自由江湖散人、百业名家与九派过境游侠 211 人 -> 全图精确 320 名具名NPC
      var freeHubs = [
        { x: 0, y: 0 }, { x: -4, y: 4 }, { x: 3, y: -3 }, { x: 4, y: 3 }, { x: 2, y: 0 }
      ];
      var specials = [
        { role: "grand_doctor", count: 1, minA: 48, maxA: 64 },
        { role: "doctor", count: 5, minA: 28, maxA: 48 },
        { role: "grand_smith", count: 1, minA: 48, maxA: 62 },
        { role: "smith", count: 4, minA: 28, maxA: 46 },
        { role: "grand_seer", count: 1, minA: 50, maxA: 66 },
        { role: "seer", count: 4, minA: 30, maxA: 50 },
        { role: "merchant", count: 12, minA: 22, maxA: 52 },
        { role: "charlatan", count: 12, minA: 20, maxA: 48 },
        { role: "outside_wanderer", count: 18, minA: 20, maxA: 44 },
        { role: null, count: 119, minA: 16, maxA: 48 },
        { role: "child", count: 34, minA: 6, maxA: 15 }
      ];
      specials.forEach(function (sp) {
        for (var k = 0; k < sp.count; k++) {
          if (sp.role === "outside_wanderer") {
            var oSect = D.OUTSIDE_SECTS[k % D.OUTSIDE_SECTS.length];
            var fg = oSect.femaleOnly ? "女" : null;
            var wn = self.createActor("npc_" + (seq++), randInt(sp.minA, sp.maxA), false, null, fg);
            wn.outsideSect = oSect.name;
            wn.roleTag = oSect.name + "游侠";
            wn.rank = wn.roleTag;
            var oManuals = D.MANUALS.filter(function (m) { return m.factionId === oSect.id && m.grade >= 4; });
            if (oManuals.length) {
              var omPick = pick(oManuals);
              self.acquireManual(wn, omPick, { initPct: randInt(40, 90) });
              if (wn.skills[omPick.skill]) {
                wn.skills[omPick.skill].apt = Math.max(wn.skills[omPick.skill].apt, randInt(58, 86));
                var omCap = self.getEffectiveSkillCap(wn, omPick.skill);
                wn.skills[omPick.skill].lv = Math.max(wn.skills[omPick.skill].lv, clamp(randInt(32, 68), 20, omCap));
              }
            }
            if (self.equipMatchingStarterWeapon) self.equipMatchingStarterWeapon(wn, 1);
            var hubW = freeHubs[k % freeHubs.length];
            wn.x = hubW.x; wn.y = hubW.y; wn.z = 0;
            npcs.push(wn);
            continue;
          }
          var n = self.createActor("npc_" + (seq++), randInt(sp.minA, sp.maxA), false, sp.role);
          if (sp.role === "doctor" || sp.role === "grand_doctor" || sp.role === "smith" || sp.role === "grand_smith" || sp.role === "merchant") {
            var hubD = freeHubs[k % freeHubs.length];
            n.x = hubD.x; n.y = hubD.y; n.z = 0;
          } else if (k === 0 && (sp.role === "seer" || sp.role === "grand_seer" || sp.role === "charlatan" || sp.role === "child")) {
            n.x = 0; n.y = 0; n.z = 0;
          } else {
            n.x = randInt(-6, 6);
            n.y = randInt(-6, 6);
            n.z = 0;
          }
          npcs.push(n);
        }
      });

      // 对开局全体在册成员统一校准正道/官府仁善底线与九品常业身份
      npcs.forEach(function (n) {
        if (n.factionId) {
          var nf = null;
          for (var fi = 0; fi < factions.length; fi++) {
            if (factions[fi].id === n.factionId) { nf = factions[fi]; break; }
          }
          if (nf && self.calibrateRighteousHidden) self.calibrateRighteousHidden(n, nf);
        }
        if (self.deriveOccupationId) n.occupationId = self.deriveOccupationId(n);
      });

      // 2B. 为开局部分后台 NPC 自动建立初始师徒/伴侣五人同道小队
      var pairedCount = 0;
      for (var pi = 0; pi < npcs.length && pairedCount < 18; pi++) {
        var leadN = npcs[pi];
        if (!leadN.alive || leadN.age < 26 || leadN.partyLeaderId || (leadN.partyMembers && leadN.partyMembers.length)) continue;
        for (var pj = pi + 1; pj < npcs.length; pj++) {
          var subN = npcs[pj];
          if (!subN.alive || subN.partyLeaderId || (subN.partyMembers && subN.partyMembers.length)) continue;
          if (leadN.factionId && subN.factionId === leadN.factionId && leadN.rankLv >= 2 && subN.rankLv <= 1 && subN.age < leadN.age - 8) {
            self.adjustRel(leadN, subN, { favor: 48 }, "师徒");
            self.adjustRel(subN, leadN, { favor: 52, grace: 25 }, "师徒");
            self.joinParty(leadN, subN, "徒弟", 0);
            pairedCount++;
            break;
          } else if (!leadN.factionId && !subN.factionId && !self.isChild(subN) && Math.abs(leadN.age - subN.age) <= 10 &&
                     leadN.factionId !== "sect_shaolin" && self.canBeLovers(leadN, subN)) {
            self.adjustRel(leadN, subN, { favor: 72 }, "伴侣");
            self.adjustRel(subN, leadN, { favor: 72 }, "伴侣");
            self.joinParty(leadN, subN, "伴侣", 0);
            pairedCount++;
            break;
          }
        }
      }

      // 2C. 为开局少量邪道/凶悍散人与商贾/正道门人埋入初始江湖旧怨火种（不写死剧本，仅作关系初值促发首年自然摩擦）
      var feudSeeded = 0;
      for (var fi1 = 0; fi1 < npcs.length && feudSeeded < 7; fi1++) {
        var aggN = npcs[fi1];
        if (!aggN.alive || self.isChild(aggN)) continue;
        var isEvilOrOutlaw = (aggN.factionId === "sect_xuehou" || aggN.factionId === "sect_jieqing" || (!aggN.factionId && aggN.hidden && aggN.hidden.kindness <= 28));
        if (!isEvilOrOutlaw) continue;
        for (var fi2 = npcs.length - 1; fi2 >= 0; fi2--) {
          var foeN = npcs[fi2];
          if (!foeN.alive || foeN.id === aggN.id || self.isChild(foeN) || foeN.factionId === aggN.factionId) continue;
          if (foeN.partyLeaderId === aggN.id || aggN.partyLeaderId === foeN.id) continue;
          if (foeN.roleTag === "四方行商" || (foeN.factionId && foeN.factionId !== "sect_xuehou" && foeN.factionId !== "sect_jieqing" && (foeN.rankLv || 0) <= 3)) {
            var initHat = randInt(44, 62);
            self.adjustRel(aggN, foeN, { hatred: initHat, favor: -36 }, null, { note: "早年江湖争利结下旧怨" });
            self.adjustRel(foeN, aggN, { hatred: randInt(38, 56), favor: -34 }, null, { note: "曾遭其横行欺压结怨" });
            feudSeeded++;
            break;
          }
        }
      }

      // 初始化各地标城池的基础编户民户数与治安度
      var nodes = {};
      Object.keys(D.LANDMARKS).forEach(function (xy) {
        var lm = D.LANDMARKS[xy];
        nodes[xy + ",0"] = {
          households: lm.baseHouseholds || 300,
          security: 85
        };
      });

      var player = this.createActor("player_1", 16, true);
      player.x = 0; player.y = 0; player.z = 0;

      this.current = {
        version: "ea_v2_2_1",
        gen: 1,
        npcSeq: seq,
        tick: 1,
        year: 1,
        month: 1,
        day: 1,
        speed: 0,
        destinyConfirmed: false,
        autoPauseUrgent: false,
        autoPauseMonthlyReport: false,
        silentMonthlyReport: false,
        unreadMonthlyReport: false,
        player: player,
        npcs: npcs,
        factions: factions,
        nodes: nodes,
        industries: [],
        rumors: [],
        seizedMarketPool: [],
        auditStats: this.defaultAuditStats(),
        graves: [],
        urgentBox: [],
        auction: null,
        monthStartSnap: null,
        monthlyReports: [],
        dynastyChronicles: [],
        logs: []
      };

      if (LS.Industry && LS.Industry.ensureWorldIndustries) {
        LS.Industry.ensureWorldIndustries(this.current);
      }

      if (LS.Events && LS.Events.Auction && LS.Events.Auction.openNewSession) {
        LS.Events.Auction.openNewSession(false, true);
      }

      if (LS.Destiny && LS.Destiny.applyAutoDefaultDestiny) {
        LS.Destiny.applyAutoDefaultDestiny(this.current, { keepUnconfirmedForUI: true });
      } else {
        this.current.monthStartSnap = this.captureMonthStartSnap(this.current);
        this.recordLife(player, "十六岁以" + player.origin + "之身于洛州孤城踏入乱世", null, true);
        this.addLog(
          "important",
          "【" + (D.VERSION || "EA v2.2.0") + "】中枢失鹿，河洛残破。16岁的" + player.origin + "【" + player.name + "】（" + player.gender + " · 立场:" + player.stance +
          "）怀揣 " + this.fmtWen(player.wen) + " 盘缠踏入洛州孤城。洛州境内五大商埠互通有无，少林嵩山总坛屹立，武当、铸剑、百花、界青、血吼五派各设分驻地，同台 " + npcs.length + " 名具名众生各有际遇。"
        );
      }
      this.save();
      return this.current;
    },

    getCanonicalSkillIds: function () {
      var ids = [];
      (LS.Data.SKILL_GROUPS || []).forEach(function (g) {
        (g.items || []).forEach(function (it) { ids.push(it.id); });
      });
      return ids;
    },

    tickToDate: function (tick) {
      var t0 = Math.max(0, (Number(tick) || 1) - 1);
      var y = Math.floor(t0 / 360) + 1;
      var m = (Math.floor(t0 / 30) % 12) + 1;
      var d = (t0 % 30) + 1;
      return "乱世" + y + "年" + m + "月" + d + "日";
    },

    calcStepDistance: function (x1, y1, z1, x2, y2, z2) {
      var xyDist = Math.max(Math.abs((x2 || 0) - (x1 || 0)), Math.abs((y2 || 0) - (y1 || 0)));
      if (xyDist === 0) return Math.abs((z2 || 0) - (z1 || 0));
      return Math.abs(z1 || 0) + xyDist + Math.abs(z2 || 0);
    },

    // v2.1.6_5 判定秘籍是否属本土现存在世势力严禁凭空外流之秘传（<=5品不传之秘、少林全品阶度牒秘传、本土邪派诡道秘谱）
    isProtectedLocalSectManual: function (manualMeta) {
      if (!manualMeta || !manualMeta.factionId) return false;
      var s = this.current;
      var facs = (s && Array.isArray(s.factions)) ? s.factions : (LS.Data.INITIAL_FACTIONS || []);
      var activeFac = null;
      for (var i = 0; i < facs.length; i++) {
        if (facs[i] && facs[i].id === manualMeta.factionId) {
          activeFac = facs[i];
          break;
        }
      }
      if (!activeFac) return false;
      if (manualMeta.grade <= 5) return true;
      if (manualMeta.factionId === "sect_shaolin") return true;
      if (manualMeta.evil) return true;
      return false;
    },

    formatActorStatusLabel: function (actor) {
      if (!actor) return "无派散人·散人";
      var pFac = actor.factionId ? this.getFaction(actor.factionId) : null;
      if (pFac) {
        return pFac.name.split("·")[0] + "·" + (actor.rank || "门人");
      }
      if (actor.jobSlotId && LS.Industry && LS.Industry.getIndustryById) {
        var jInd = LS.Industry.getIndustryById(actor.jobSlotId);
        if (jInd) {
          var jRole = LS.Industry.getActorJobRoleTitle ? LS.Industry.getActorJobRoleTitle(actor) : "受聘把式";
          return jInd.name + "·" + jRole;
        }
      }
      if (Array.isArray(actor.estates) && actor.estates.length > 0) {
        return "红契东家（" + actor.estates.length + "处恒产）";
      }
      return "无派散人·" + (actor.roleTag || actor.rank || "散人");
    },

    // v2.1.6 《江湖月报》月初快照采集与月末四大板块卷轴归档（滚动封顶12期，体积受控）
    captureMonthStartSnap: function (world, targetYear, targetMonth) {
      var s = world || this.current;
      if (!s || !s.player) return null;
      var p = s.player;
      var bestSkId = "quanzhang";
      var bestSkLv = -1;
      (LS.Data.COMBAT_SKILLS || []).forEach(function (cid) {
        var lv = (p.skills && p.skills[cid]) ? (p.skills[cid].lv || 0) : 0;
        if (lv > bestSkLv) { bestSkLv = lv; bestSkId = cid; }
      });
      var pFac = p.factionId ? this.getFaction(p.factionId) : null;
      return {
        tick: s.tick || 1,
        year: targetYear !== undefined ? targetYear : (s.year || 1),
        month: targetMonth !== undefined ? targetMonth : (s.month || 1),
        totalWen: this.getTotalWen(p),
        estateCnt: Array.isArray(p.estates) ? p.estates.length : 0,
        estateSumWen: 0,
        wageSumWen: 0,
        power: (LS.Combat && LS.Combat.calcPower) ? LS.Combat.calcPower(p) : 30,
        bestSkId: bestSkId,
        bestSkLv: Math.max(0, bestSkLv),
        neigongLv: (p.skills && p.skills.neigong) ? (p.skills.neigong.lv || 0) : 0,
        litPct: Math.round(this.getLiteracyPct(p) * 10) / 10,
        factionName: pFac ? pFac.name : "无派散人",
        rank: p.rank || "散人",
        statusLabel: this.formatActorStatusLabel(p),
        jobSlotId: p.jobSlotId || null,
        fame: p.fame || 0
      };
    },

    generateMonthlyReport: function (world, batchSilent) {
      var s = world || this.current;
      if (!s || !s.player || !s.player.alive) return null;
      var p = s.player;
      var snap = s.monthStartSnap || this.captureMonthStartSnap(s);
      var sinceTick = snap ? (snap.tick || Math.max(1, s.tick - 30)) : Math.max(1, s.tick - 30);
      var curWen = this.getTotalWen(p);
      var curPow = (LS.Combat && LS.Combat.calcPower) ? LS.Combat.calcPower(p) : 30;
      var bestSkId = "quanzhang";
      var bestSkLv = -1;
      (LS.Data.COMBAT_SKILLS || []).forEach(function (cid) {
        var lv = (p.skills && p.skills[cid]) ? (p.skills[cid].lv || 0) : 0;
        if (lv > bestSkLv) { bestSkLv = lv; bestSkId = cid; }
      });
      var curLit = Math.round(this.getLiteracyPct(p) * 10) / 10;
      var pFac = p.factionId ? this.getFaction(p.factionId) : null;
      var curFacName = pFac ? pFac.name : "无派散人";
      var prevSkLv = (snap && snap.bestSkId === bestSkId) ? (snap.bestSkLv || 0) : ((p.skills[bestSkId] && p.skills[bestSkId].lv) || 0);

      // 1. 本月身家净差
      var wealthSec = {
        netWen: curWen - (snap ? snap.totalWen : curWen),
        curWen: curWen,
        estateWen: snap ? (snap.estateSumWen || 0) : 0,
        wageWen: snap ? (snap.wageSumWen || 0) : 0,
        curEstates: Array.isArray(p.estates) ? p.estates.length : 0,
        powerDelta: curPow - (snap ? snap.power : curPow),
        curPower: curPow,
        skName: LS.Data.getSkillName(bestSkId),
        skLv: bestSkLv,
        skDelta: bestSkLv - prevSkLv,
        skTier: this.getSkillTierLabel ? this.getSkillTierLabel(bestSkId, bestSkLv) : "一阶",
        ngLv: (p.skills && p.skills.neigong) ? (p.skills.neigong.lv || 0) : 0,
        ngDelta: ((p.skills && p.skills.neigong) ? (p.skills.neigong.lv || 0) : 0) - (snap ? (snap.neigongLv || 0) : 0),
        litPct: curLit,
        litDelta: Math.round((curLit - (snap ? snap.litPct : curLit)) * 10) / 10,
        statusNow: this.formatActorStatusLabel(p),
        statusPrev: snap ? (snap.statusLabel || (snap.factionName + "·" + snap.rank)) : ""
      };

      // 2. 熟人回声（优先重关系/东家/深交/宿敌近30日变故，无大变故时兜底茶友/切磋熟人真实在场近况）
      var echoes = [];
      var self = this;
      var myJobInd = (p.jobSlotId && LS.Industry && LS.Industry.getIndustryById) ? LS.Industry.getIndustryById(p.jobSlotId) : null;
      var myBossId = myJobInd ? myJobInd.ownerId : null;
      var relMap = p.relLedger || {};
      var candNpcs = [];
      for (var ni = 0; ni < (s.npcs || []).length; ni++) {
        var n = s.npcs[ni];
        if (!n) continue;
        var rl = relMap[n.id];
        var nRl = n.relLedger && n.relLedger[p.id];
        var isMate = (n.partyLeaderId === p.id || p.partyLeaderId === n.id);
        var isBoss = (myBossId && n.id === myBossId);
        var titleStr = (rl && rl.title) || (nRl && nRl.title) || (isMate ? "同道" : (isBoss ? "东家" : ""));
        var fav = rl ? (rl.favor || 0) : 0;
        var grc = rl ? (rl.grace || 0) : 0;
        var fear = Math.max(rl ? (rl.fear || 0) : 0, nRl ? (nRl.fear || 0) : 0);
        var met = rl ? (rl.met || 1) : 1;
        var hat = Math.max(rl ? (rl.hatred || 0) : 0, nRl ? (nRl.hatred || 0) : 0);
        var isCore = isMate || isBoss || !!titleStr || grc >= 12 || fav >= 40 || hat >= 28;
        var isFamiliar = (fav >= 14 && met >= 2) || fav <= -8 || hat >= 12 || (fear >= 15 && met >= 2);
        if (!isCore && !isFamiliar) continue;
        var tagLabel = titleStr || (hat >= 35 ? "宿敌" : (hat >= 12 || fav <= -8 ? "冤家" : (grc >= 12 ? "恩人" : (fav >= 30 ? "挚友" : (fav >= 14 ? "茶友" : "旧识")))));
        var wScore = (isCore ? 60 : 0) + (isMate ? 110 : 0) + (titleStr ? 85 : 0) + (isBoss ? 55 : 0) +
          hat * 1.4 + grc * 1.5 + Math.max(0, fav) * 0.9 + Math.min(20, met * 3) + fear * 0.35;
        candNpcs.push({ npc: n, tag: tagLabel, wScore: wScore });
      }
      candNpcs.sort(function (a, b) { return b.wScore - a.wScore; });

      var isFogHiddenForPlayer = function (tx, ty, tz) {
        if ((tz || 0) >= 0) return false;
        if (p.x === tx && p.y === ty && (p.z || 0) === tz) return false;
        var ndKey = tx + "," + ty + "," + tz;
        if (s.nodes && s.nodes[ndKey] && s.nodes[ndKey].unlockedZ) return false;
        if (Array.isArray(p.mapNotes) && p.mapNotes.some(function (mn) { return mn && mn.x === tx && mn.y === ty && mn.z === tz; })) return false;
        return true;
      };

      var snapEchoCnt = 0;
      for (var ci = 0; ci < candNpcs.length && echoes.length < 3; ci++) {
        var cn = candNpcs[ci].npc;
        var cPrefix = "【" + candNpcs[ci].tag + "·" + cn.name + "】";
        var addedForCn = false;
        var led = cn.lifeLedger || [];
        for (var li = 0; li < led.length; li++) {
          var le = led[li];
          if (le && le.tick > sinceTick && le.text) {
            echoes.push(cPrefix + le.text);
            addedForCn = true;
            break;
          }
        }
        if (addedForCn) continue;
        if (!cn.alive) {
          var deadGr = (s.graves || []).filter(function (g) { return g && g.name === cn.name && (g.tick || 0) > sinceTick; })[0];
          if (deadGr) {
            echoes.push(cPrefix + "已于本月因「" + deadGr.cause + "」命陨乱世");
            continue;
          }
          continue;
        }
        if (cn.prison && (cn.prison.daysServed || 0) <= 30) {
          echoes.push(cPrefix + "现羁押于洛州州狱（余刑" + cn.prison.daysLeft + "日）");
          continue;
        }
        if ((cn.cangueDays || 0) > 0) {
          echoes.push(cPrefix + "现于街头项戴木枷示众（余" + cn.cangueDays + "日）");
          continue;
        }
        if (snapEchoCnt < 2) {
          var locTitle = isFogHiddenForPlayer(cn.x, cn.y, cn.z)
            ? "暗处秘境"
            : ((LS.World && LS.World.getZoneTitle) ? LS.World.getZoneTitle(cn.x, cn.y, cn.z) : ("(" + cn.x + "," + cn.y + ")"));
          var wSum = self.totalWounds ? self.totalWounds(cn).sum : 0;
          var pSum = self.totalPoisons ? self.totalPoisons(cn) : 0;
          var bestC = (LS.Combat && LS.Combat.getBestCombatSkill) ? LS.Combat.getBestCombatSkill(cn) : { id: "quanzhang", name: "拳掌", lv: 10 };
          var bestTier = self.getSkillTierLabel ? self.getSkillTierLabel(bestC.id, bestC.lv) : (bestC.lv + "级");
          var snapText = "";
          if (wSum >= 26 || pSum >= 16) {
            snapText = "身带伤毒旧创，近日在" + locTitle + "闭门调养";
          } else if (cn.roleTag === "四方行商") {
            var cUsed = self.getCargoUsed ? self.getCargoUsed(cn) : 0;
            snapText = cUsed > 0 ? ("押运 " + cUsed + " 担商货行经" + locTitle + "贩运套利") : ("驻足" + locTitle + "打探五城货殖行情");
          } else if (Array.isArray(cn.estates) && cn.estates.length > 0) {
            var firstInd = (LS.Industry && LS.Industry.getIndustryById) ? LS.Industry.getIndustryById(cn.estates[0]) : null;
            var moreEstStr = cn.estates.length > 1 ? ("等" + cn.estates.length + "处恒产") : "";
            if (firstInd && cn.x === firstInd.x && cn.y === firstInd.y && (cn.z || 0) === 0) {
              snapText = "坐镇" + firstInd.cityName + "打理名下【" + firstInd.name + "】" + moreEstStr;
            } else if (firstInd) {
              snapText = "现驻足" + locTitle + "（名下执掌" + firstInd.cityName + "【" + firstInd.name + "】" + moreEstStr + "）";
            } else {
              snapText = "坐镇" + locTitle + "打理名下字号" + moreEstStr;
            }
          } else if (cn.jobSlotId && LS.Industry && LS.Industry.getIndustryById) {
            var cInd = LS.Industry.getIndustryById(cn.jobSlotId);
            var cRole = LS.Industry.getActorJobRoleTitle ? LS.Industry.getActorJobRoleTitle(cn) : "把式";
            snapText = cInd ? ("在" + cInd.cityName + "【" + cInd.name + "】当值任「" + cRole + "」，主修「" + bestC.name + "」(" + bestTier + ")") : "";
          }
          if (!snapText) {
            var cFac = cn.factionId ? self.getFaction(cn.factionId) : null;
            snapText = cFac
              ? ("现驻" + locTitle + "（" + cFac.name.split("·")[0] + "·" + cn.rank + "），主修「" + bestC.name + "」已至" + bestTier)
              : ("现游历于" + locTitle + "，主修「" + bestC.name + "」已至" + bestTier);
          }
          echoes.push(cPrefix + snapText);
          snapEchoCnt++;
        }
      }
      if (!echoes.length) {
        echoes.push("本月尚未结交深厚故人，四方熟面孔各自安守生计。");
      }

      // 3. 五城风物与下月大潮预告
      var cities = [];
      var hubs = LS.Data.MARKET_HUBS || ["0,0", "4,3", "3,-3", "-4,4", "2,0"];
      for (var hi = 0; hi < hubs.length; hi++) {
        var hk = hubs[hi];
        var hp = hk.split(",");
        var hx = Number(hp[0]), hy = Number(hp[1]);
        var hName = (LS.Data.LANDMARKS && LS.Data.LANDMARKS[hk]) ? LS.Data.LANDMARKS[hk].name : hk;
        var gm = (LS.World && LS.World.getLocalGrainMult) ? LS.World.getLocalGrainMult(hx, hy) : 1.0;
        var dis = (LS.World && LS.World.getDisasterAt) ? LS.World.getDisasterAt(hx, hy) : null;
        if (dis) {
          cities.push(hName + "正逢【" + dis.name + "】，实时粮价 " + gm.toFixed(2) + "x");
        } else if (gm >= 1.32) {
          cities.push(hName + "粮米紧俏（粮价 " + gm.toFixed(2) + "x，宜运粮套利）");
        } else if (gm <= 0.78) {
          cities.push(hName + "陈粮丰裕价廉（粮价 " + gm.toFixed(2) + "x，宜低吸囤运）");
        }
      }
      var vacantShops = (s.industries || []).filter(function (ind) { return !ind.ownerId && !ind.inAuction; });
      if (vacantShops.length > 0) {
        cities.push("官牙空铺待售：" + vacantShops.slice(0, 2).map(function (x) {
          return x.cityName + "【" + x.name + "】(" + x.deedPriceTaels + "两)";
        }).join("、") + (vacantShops.length > 2 ? (" 等" + vacantShops.length + "处") : ""));
      }
      var repYear = s.year;
      var repMonth = s.month;
      var nextM = (repMonth % 12) + 1;
      if (nextM === 6 || nextM === 12) {
        cities.push("大潮预告：下月逢" + (nextM === 12 ? "腊月岁末大比" : "仲夏年中校考") + "，正道与州衙开启满席夺位较艺");
      }
      (s.factions || []).forEach(function (f) {
        if (!f.isHQ && f.inspectMonth === nextM) {
          cities.push("大潮预告：下月【" + f.name + "】将迎外州总坛巡察长老下州视察半月");
        }
      });
      if ((s.seizedMarketPool || []).some(function (lt) { return (lt.kind === "weapon" && (lt.bonus || 0) >= 25) || lt.kind === "manual"; })) {
        cities.push("拍场放风：四方商行待拍库已收拢重器秘谱，下期雅拍将现压轴奇珍");
      }
      if (!cities.length) {
        cities.push("五城粮道平稳，商埠百业井然。");
      }

      // 4. 江湖头版（过滤例行大潮放风与开槌预告，优先采集神兵、夺权、大案命案、刑狱贪墨与重拍落槌）
      var headlines = [];
      var pushHeadlineUnique = function (txt) {
        var clean = String(txt || "").replace(/^【茶肆风声】/, "");
        if (!clean || headlines.length >= 2) return;
        if (headlines.indexOf(clean) === -1) headlines.push(clean);
      };
      (s.rumors || []).forEach(function (rm) {
        if (headlines.length >= 2 || !rm || rm.tick <= sinceTick) return;
        if (/^【(大潮放风|雅拍开槌)】/.test(rm.text || "")) return;
        if (rm.category === "divine" || rm.category === "prison" || rm.category === "embezzle" || rm.category === "sect" || rm.category === "industry") {
          pushHeadlineUnique(rm.text);
        }
      });
      if (headlines.length < 2) {
        (s.logs || []).forEach(function (lg) {
          if (headlines.length >= 2 || !lg || lg.tick <= sinceTick) return;
          if (/【(内部夺权|势力更迭|势力火并|清理门户|神兵出世|无主产罚没|越狱|拔刀劫狱|死牢问斩|登基称帝|开宗立派)】/.test(lg.text || "")) {
            pushHeadlineUnique(lg.text);
          }
        });
      }
      if (headlines.length < 2) {
        (s.graves || []).forEach(function (g) {
          if (headlines.length >= 2 || !g || (g.tick || 0) <= sinceTick) return;
          var gLoc = isFogHiddenForPlayer(g.x, g.y, g.z)
            ? "暗处秘境"
            : ("(" + g.x + "," + g.y + "," + g.z + ")");
          pushHeadlineUnique("【" + g.name + "】因「" + g.cause + "」殒命于 " + gLoc + "，遗物封入孤冢。");
        });
      }
      if (headlines.length < 2) {
        (s.logs || []).forEach(function (lg) {
          if (headlines.length >= 2 || !lg || lg.tick <= sinceTick) return;
          if (lg.cat === "world" && /落槌】/.test(lg.text || "")) {
            pushHeadlineUnique(lg.text);
          }
        });
      }
      if (!headlines.length) {
        headlines.push("本月河洛风平浪静，各大山门闭门潜修。");
      }

      var rep = {
        id: "mr_" + s.tick,
        tick: s.tick,
        gen: s.gen || 1,
        year: repYear,
        month: repMonth,
        title: "乱世" + repYear + "年" + repMonth + "月 · 江湖月报",
        wealth: wealthSec,
        echoes: echoes.slice(0, 3),
        cities: cities.slice(0, 4),
        headlines: headlines.slice(0, 2)
      };
      if (!Array.isArray(s.monthlyReports)) s.monthlyReports = [];
      s.monthlyReports.unshift(rep);
      if (s.monthlyReports.length > 12) s.monthlyReports.length = 12;
      s.unreadMonthlyReport = true;

      var netSign = wealthSec.netWen >= 0 ? ("+" + this.fmtWen(wealthSec.netWen)) : ("-" + this.fmtWen(Math.abs(wealthSec.netWen)));
      this.addLog(
        "world",
        "【江湖月报】" + rep.title + "已成卷：本月净资 " + netSign + "（战力 " + (wealthSec.powerDelta >= 0 ? "+" : "") + wealthSec.powerDelta + "），可在【月报】卷轴展读详情。"
      );
      if (!batchSilent) {
        if (s.autoPauseMonthlyReport && LS.World && LS.World.setSpeed && s.speed > 0) {
          LS.World.setSpeed(0);
        }
        if (LS.UI && LS.UI.onMonthlyReportGenerated) {
          LS.UI.onMonthlyReportGenerated(rep);
        }
      }
      return rep;
    },

    // v2.1.5_1 七维日志分类与「真·命途大事」双命中识别（兼容新旧存档全部历史日志）
    classifyLogEntry: function (tag, text, checkStr) {
      var rawTag = tag || "normal";
      var txt = String(text || "");
      var chk = String(checkStr || "");

      if (rawTag === "world" || /^【(茶肆风声|江湖月报|大潮放风|前世回响|茶肆掌故|雅拍开槌|.*落槌】|岁律更新|巡察|天灾|古墓遭掘)/.test(txt)) {
        return { cat: "world", major: false };
      }

      var cat = "wealth";
      if (rawTag === "combat" ||
          /【(当面危机|枷号示众|寻仇追索|饿殍乏力|路见不平|侠义惩凶|逞凶震退|走火入魔|心魔反噬|瘴疫侵体|同格邀战|海捕拿人|缉盗领赏|活捉解狱|恶念劫道|戴枷受辱|笑里藏刀|切磋邀约|阴招败露|逼供未果|财物暗失|得手遭撞破|路人喝破扒手|行窃败露|捉贼拿赃|同格目击|暗算染毒|下毒遭瞥见|旁人示警|下毒败露|识破毒计|偷学追缴|强逼失手|采花恶行|名医拔病|医馆求诊|把脉问诊|兵刃喂毒|刮骨易容|搜尸夺宝|关卡盘查|铁窗锁身|木枷锁颈|刺配黥面|越狱|拔刀劫狱)】/.test(txt) ||
          /(交锋|拆招|拔刃|迎战|死战|外伤|内伤|逼毒|染毒|伤毒危及性命|敷上【|服下【|失足滑落|强行下潜.*受阻|误触毒弩)/.test(txt)) {
        cat = "combat";
      } else if (rawTag === "martial" ||
          /(演武|破阶率|百工实务)/.test(chk) ||
          /【(触及破阶玄关|破阶晋境|冲阶未果|调息待冲|触及天赋上限|灵光顿悟|武道顿悟|研读秘籍[^】]*|百工专修[^】]*|生死印证·破障|名师喂招|前辈指点|指点后进|坊市购书|书肆淘谱|鬼市淘经|藏经阁请书|私下求购)】/.test(txt) ||
          /(演练「|苦练「|专修「|破阶关窍|识字进度升至|传功堂启蒙|私塾听学|蒙学字卷自修|当前无法认字|暂无法自修《|参悟进至|习得《)/.test(txt)) {
        cat = "martial";
      } else if (rawTag === "social" ||
          /(口才结交|把酒结交|化解前嫌|巧言离间|美言解围|封口要挟)/.test(chk) ||
          /【(江湖急报|茶肆相交|闲聊打听|把酒言欢|以茶代酒|清茶论禅|虚与委蛇|冷言谢绝|投其所好|赠礼结欢|故友赠药|仗义施药|悬壶义诊|百工搭手|美言解围|喝止欺凌|仗义解围|一饭之恩|前倨后恭|把柄要挟|买断阴私|把柄变现|抖落阴私|欺生刁难|铺内欺生|暗处窥视|灵目握把柄|雪中送炭|解囊接济|同道同行|雇为护卫|雇佣护镖|同道赐|同道授经|同道承遗|同道挡刀|义结金兰|磕头拜师|喜结连理|春宵一刻|孽缘缠绵|采花孽缘|珠胎暗结|喜得麟儿|少年及冠|收徒抚孤|飞鸽回音|眼线寻踪|茶肆眼线|挑拨离间|冰释前嫌|顺手牵羊|灵目瞥见|暗施奇毒|拷问夺经|买凶|招揽贤才|投效势力|剃度赐号|蓄发还俗|功勋晋升|夺席上位|逼宫夺位|踢馆夺权|执掌大权|开宗立派|买官捐职|贿赂销案|塞钱消灾|蓄养私兵|斋醮赈济|探监代赎|死罪活免|破财保释|立场翻面|词条显影|起卦问数)】/.test(txt) ||
          /(茶肆纵论天下|搭话闲谈|投缘未深|话不投机|护卫期满|拱手作别|拱手别过|门派贡献|势力招揽|结拜之议|遗孤|叛出【)/.test(txt)) {
        cat = "social";
      } else {
        cat = "wealth";
      }

      var major = false;
      if (/【(当面危机|江湖急报|命盘落定|破阶晋境|触及破阶玄关|生死印证·破障|磕头拜师|义结金兰|喜结连理|珠胎暗结|喜得麟儿|少年及冠|收徒抚孤|同道同行|同道挡刀|同道承遗|家族恒产承继|学成转正|职场晋升|竞聘夺席|假账败露|投效势力|剃度赐号|蓄发还俗|功勋晋升|夺席上位|逼宫夺位|踢馆夺权|执掌大权|开宗立派|买官捐职|立场翻面|词条显影|刺配黥面|刮骨易容|死罪活免|拔刀劫狱|探监代赎|破财保释|名医拔病|买凶得手|古墓摸金|掘冢承遗|雅拍落槌)】/.test(txt) ||
          /(化境篇|筑坛称帝|叛出【|逐出山门|革除官身|锁入【洛州州狱】|打入死牢|身陨|殒命)/.test(txt)) {
        major = true;
      } else if (/【(书肆淘谱|鬼市淘经|藏经阁请书|私下求购)】/.test(txt) && /(五品|四品|三品|二品|一品)/.test(txt)) {
        major = true;
      } else if (/【(兵刃精锻|甲胄精锻)·(三品|二品|一品)】/.test(txt)) {
        major = true;
      } else if (rawTag === "important" &&
          !/演练「|【(灵光顿悟|武道顿悟|购置兵刃|购置护甲|兵刃精锻|甲胄精锻|兵刃喂毒|拍场奇珍提醒|拍场竞价|委托寄拍|解兵寄拍|手抄寄拍|寄拍成交|行旅抵达|车马置办|坊市购书|书肆淘谱|鬼市淘经|藏经阁请书|私下求购|飞鸽回音|眼线寻踪|茶肆眼线|挑拨离间|顺手牵羊|暗施奇毒|雇为护卫|雇佣护镖|同道赐|同道授经|把脉问诊|起卦问数|搜尸夺宝|古墓·一层|古墓·二层|勘测破隐|寻穴定墓|发现秘道|斯文扫地)】|沉船残骸|幽暗处隐现|荒草间矗立/.test(txt)) {
        major = true;
      }

      return { cat: cat, major: major };
    },

    addLog: function (tag, text, checkStr) {
      var s = this.current;
      if (!s) return;
      var cls = this.classifyLogEntry(tag, text, checkStr);
      s.logs.unshift({
        tick: s.tick,
        time: this.formatDate(s),
        tag: tag || "normal",
        cat: cls.cat,
        major: cls.major,
        text: text,
        check: checkStr || ""
      });
      if (s.logs.length > 320) {
        var dropIdx = -1;
        for (var i = s.logs.length - 1; i >= 120; i--) {
          var item = s.logs[i];
          if (item && !item.major && item.cat !== "world") {
            dropIdx = i;
            break;
          }
        }
        if (dropIdx !== -1) s.logs.splice(dropIdx, 1);
        else s.logs.length = 320;
      }
    },

    pushRumor: function (cityKey, text, category) {
      var s = this.current;
      if (!s || !text) return;
      if (!Array.isArray(s.rumors)) s.rumors = [];
      s.rumors.unshift({
        tick: s.tick,
        date: this.formatDate(s),
        cityKey: cityKey || "0,0",
        category: category || "jianghu",
        text: text
      });
      if (s.rumors.length > 32) s.rumors.length = 32;
      var p = s.player;
      if (p && p.alive && !p.prison) {
        var pKey = p.x + "," + p.y;
        var t = (LS.World && LS.World.getTerrainAt) ? LS.World.getTerrainAt(p.x, p.y, p.z) : null;
        if ((pKey === cityKey || (t && t.hasMarket && p.z === 0 && Math.random() < 0.45))) {
          this.addLog("world", /^【/.test(text) ? text : ("【茶肆风声】" + text));
        }
      }
    }
  });
})(window.LS = window.LS || {});
