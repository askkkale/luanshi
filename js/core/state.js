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

    // 货担容量与大宗实物货殖读写
    getCargoMax: function (actor) {
      if (!actor) return 5;
      var cart = LS.Data.getCartMeta(actor.cartId || "cart_none");
      var strBonus = Math.max(0, Math.floor(((actor.attrs && actor.attrs.str) || 30) / 35));
      return (cart ? cart.cap : 5) + strBonus;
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
        divineForged: 0, peacefulLeftSect: 0, allyAssists: 0, unmotivatedAssassins: 0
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
        version: "ea_v2_1_6",
        gen: 1,
        npcSeq: seq,
        tick: 1,
        year: 1,
        month: 1,
        day: 1,
        speed: 0,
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
      this.current.monthStartSnap = this.captureMonthStartSnap(this.current);

      this.recordLife(player, "十六岁以" + player.origin + "之身于洛州孤城踏入乱世", null, true);
      this.addLog(
        "important",
        "【" + (D.VERSION || "EA v2.1.5") + "】中枢失鹿，河洛残破。16岁的" + player.origin + "【" + player.name + "】（" + player.gender + " · 立场:" + player.stance +
        "）怀揣 " + this.fmtWen(player.wen) + " 盘缠踏入洛州孤城。洛州境内五大商埠互通有无，少林嵩山总坛屹立，武当、铸剑、百花、界青、血吼五派各设分驻地，同台 " + npcs.length + " 名具名众生各有际遇。"
      );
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
      for (var ci = 0; ci < allCanonSk.length; ci++) {
        var cSid = allCanonSk[ci];
        if (!a.skills[cSid]) a.skills[cSid] = { apt: 30, lv: 0 };
        fullExp[cSid] = Math.max(0, Math.round(Number(rawExp[cSid]) || 0));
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
          var tv = rv.title || rv.t || "";
          var estMet = clamp(1 + Math.floor((Math.abs(fv) + hv + gv) / 12), 1, 8);
          var rawMet = Number(rv.met !== undefined ? rv.met : rv.m);
          var noteVal = rv.note || rv.k || (tv ? ("结下「" + tv + "」因果") : "");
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
      this.current = prevCurrent;
      parsed.version = "ea_v2_1_6";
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
        var pRel = {};
        var hasRel = false;
        Object.keys(a.relLedger).forEach(function (rid) {
          var rv = a.relLedger[rid];
          if (!rv) return;
          var fv = rv.favor || 0;
          var hv = rv.hatred || 0;
          var ev = rv.fear || 0;
          var gv = rv.grace || 0;
          var tv = rv.title || "";
          if (!fv && !hv && !ev && !gv && !tv) return;
          var item = {};
          if (fv) item.f = fv;
          if (hv) item.h = hv;
          if (ev) item.e = ev;
          if (gv) item.g = gv;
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
        version: s.version || "ea_v2_1_6",
        _fmt: 1,
        _skIds: skIds,
        gen: s.gen || 1,
        npcSeq: s.npcSeq || 360,
        tick: curTick,
        year: s.year || 1,
        month: s.month || 1,
        day: s.day || 1,
        speed: 0,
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
            snapText = "坐镇" + locTitle + "打理名下" + (firstInd ? ("【" + firstInd.name + "】") : "字号") + (cn.estates.length > 1 ? ("等" + cn.estates.length + "处恒产") : "");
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
          /(演武|破阶率)/.test(chk) ||
          /【(触及破阶玄关|破阶晋境|冲阶未果|调息待冲|触及天赋上限|灵光顿悟|武道顿悟|研读秘籍|生死印证·破障|名师喂招|前辈指点|指点后进|坊市购书|书肆淘谱|鬼市淘经|藏经阁请书|私下求购)】/.test(txt) ||
          /(演练「|苦练「|破阶关窍|识字进度升至|传功堂启蒙|私塾听学|蒙学字卷自修|当前无法认字|暂无法自修《|参悟进至|习得《)/.test(txt)) {
        cat = "martial";
      } else if (rawTag === "social" ||
          /(口才结交|巧言离间)/.test(chk) ||
          /【(江湖急报|茶肆相交|闲聊打听|把酒言欢|以茶代酒|清茶论禅|虚与委蛇|冷言谢绝|投其所好|赠礼结欢|故友赠药|仗义施药|雪中送炭|解囊接济|同道同行|雇为护卫|雇佣护镖|同道赐|同道授经|同道承遗|同道挡刀|义结金兰|磕头拜师|喜结连理|春宵一刻|孽缘缠绵|采花孽缘|珠胎暗结|喜得麟儿|少年及冠|收徒抚孤|飞鸽回音|眼线寻踪|茶肆眼线|挑拨离间|冰释前嫌|顺手牵羊|灵目瞥见|暗施奇毒|拷问夺经|买凶|招揽贤才|投效势力|剃度赐号|蓄发还俗|功勋晋升|夺席上位|逼宫夺位|踢馆夺权|执掌大权|开宗立派|买官捐职|贿赂销案|塞钱消灾|蓄养私兵|斋醮赈济|探监代赎|死罪活免|破财保释|立场翻面|词条显影|起卦问数)】/.test(txt) ||
          /(茶肆纵论天下|话不投机|护卫期满|拱手作别|门派贡献|势力招揽|结拜之议|遗孤|叛出【)/.test(txt)) {
        cat = "social";
      } else {
        cat = "wealth";
      }

      var major = false;
      if (/【(当面危机|江湖急报|破阶晋境|触及破阶玄关|生死印证·破障|磕头拜师|义结金兰|喜结连理|珠胎暗结|喜得麟儿|少年及冠|收徒抚孤|同道同行|同道挡刀|同道承遗|家族恒产承继|学成转正|投效势力|剃度赐号|蓄发还俗|功勋晋升|夺席上位|逼宫夺位|踢馆夺权|执掌大权|开宗立派|买官捐职|立场翻面|词条显影|刺配黥面|刮骨易容|死罪活免|拔刀劫狱|探监代赎|破财保释|名医拔病|买凶得手|古墓摸金|掘冢承遗|雅拍落槌)】/.test(txt) ||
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
