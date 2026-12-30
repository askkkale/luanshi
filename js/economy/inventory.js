(function (LS) {
  "use strict";

  // ===========================================================================
  // EA v2.2.1 极简行囊系统（闲置兵甲收纳、一键整理、🔒锁定与生死绝境破锁连续判定、筋骨货担运力）
  // ===========================================================================
  LS.Inventory = LS.Inventory || {};

  var _uidSeq = 1;

  LS.extend(LS.Inventory, {
    ensurePlayerBagState: function (actor) {
      if (!actor) return;
      if (!actor.bag || typeof actor.bag !== "object") actor.bag = {};
      if (!Array.isArray(actor.gearBag)) actor.gearBag = [];
      if (!actor.lockedItems || typeof actor.lockedItems !== "object") actor.lockedItems = {};
    },

    // 货担容量与角色膂力(str)+体魄(con)深度挂钩
    calcCargoMax: function (actor) {
      if (!actor) return 5;
      var strV = (actor.attrs && actor.attrs.str) || 35;
      var conV = (actor.attrs && actor.attrs.con) || 35;
      var bodyVal = strV * 0.55 + conV * 0.45;
      var cid = actor.cartId || "cart_none";
      if (cid === "cart_caravan") return 68 + Math.round(bodyVal / 8);
      if (cid === "cart_mule") return 30 + Math.round(bodyVal / 9);
      if (cid === "cart_barrow") return 10 + Math.round(bodyVal / 7);
      return LS.State.clamp(Math.round(1 + bodyVal / 11), 3, 9);
    },

    _nextGearUid: function () {
      var s = LS.State.current;
      var tk = s ? s.tick : 1;
      return "gb_" + tk + "_" + (_uidSeq++) + "_" + LS.State.randInt(10, 99);
    },

    isItemLocked: function (actor, lockKey) {
      if (!actor || !actor.lockedItems) return false;
      return !!actor.lockedItems[lockKey];
    },

    toggleLock: function (actor, lockKey, gearUid) {
      if (!actor) return false;
      this.ensurePlayerBagState(actor);
      if (gearUid) {
        for (var i = 0; i < actor.gearBag.length; i++) {
          if (actor.gearBag[i] && actor.gearBag[i].uid === gearUid) {
            actor.gearBag[i].locked = !actor.gearBag[i].locked;
            return actor.gearBag[i].locked;
          }
        }
        return false;
      }
      if (!lockKey) return false;
      if (actor.lockedItems[lockKey]) {
        delete actor.lockedItems[lockKey];
        return false;
      }
      actor.lockedItems[lockKey] = 1;
      return true;
    },

    stashCurrentEquippedToBag: function (actor, isArmor) {
      if (!actor) return null;
      this.ensurePlayerBagState(actor);
      if (isArmor) {
        if (!actor.armorId || actor.armorId === "a_cloth") return null;
        var aMeta = LS.Data.getArmorMeta(actor.armorId);
        var wasALocked = this.isItemLocked(actor, "equipped:armor");
        var entryA = {
          uid: this._nextGearUid(),
          id: actor.armorId,
          isArmor: true,
          name: actor.armorName || (aMeta ? aMeta.name : "护甲"),
          bonus: actor.armorBonus !== undefined ? actor.armorBonus : (aMeta ? aMeta.def : 2),
          dur: actor.armorDur !== undefined ? actor.armorDur : 100,
          poison: null,
          legacyTag: "",
          locked: wasALocked
        };
        delete actor.lockedItems["equipped:armor"];
        actor.gearBag.unshift(entryA);
        LS.State.equipArmor(actor, "a_cloth");
        return entryA;
      }
      if (!actor.weaponId || actor.weaponId === "w_dagger") return null;
      var wMeta = LS.Data.getWeaponMeta(actor.weaponId);
      var wasWLocked = this.isItemLocked(actor, "equipped:weapon");
      var entryW = {
        uid: this._nextGearUid(),
        id: actor.weaponId,
        isArmor: false,
        name: actor.weaponName || (wMeta ? wMeta.name : "兵刃"),
        bonus: actor.weaponBonus !== undefined ? actor.weaponBonus : (wMeta ? wMeta.power : 4),
        dur: actor.weaponDur !== undefined ? actor.weaponDur : 100,
        poison: actor.weaponPoison || null,
        legacyTag: actor.weaponLegacyTag || "",
        locked: wasWLocked || !!actor.weaponLegacyTag
      };
      delete actor.lockedItems["equipped:weapon"];
      actor.gearBag.unshift(entryW);
      LS.State.equipWeapon(actor, "w_dagger");
      actor.weaponPoison = null;
      return entryW;
    },

    unequipToBag: function (actor, isArmor) {
      var stashed = this.stashCurrentEquippedToBag(actor, !!isArmor);
      if (!stashed) {
        if (actor && actor.isPlayer) LS.State.addLog("normal", isArmor ? "当前仅穿粗布短打，无需卸下。" : "当前仅持随身短刃，无需卸下。");
        return false;
      }
      if (actor.isPlayer) {
        LS.State.addLog("normal", "【卸装入囊】已将【" + stashed.name + "(+" + stashed.bonus + ")】卸下收入行囊兵甲匣。");
      }
      return true;
    },

    equipFromBag: function (actor, uid) {
      if (!actor) return false;
      this.ensurePlayerBagState(actor);
      var idx = -1;
      for (var i = 0; i < actor.gearBag.length; i++) {
        if (actor.gearBag[i] && actor.gearBag[i].uid === uid) { idx = i; break; }
      }
      if (idx === -1) return false;
      var g = actor.gearBag[idx];
      if (!g.isArmor && LS.State.isShaolinWeaponForbidden && LS.State.isShaolinWeaponForbidden(actor, g.id)) {
        if (actor.isPlayer) LS.State.addLog("normal", "【佛门戒律】身在少林僧门，不可违规佩带锋刃杀器【" + g.name + "】！");
        return false;
      }
      actor.gearBag.splice(idx, 1);
      this.stashCurrentEquippedToBag(actor, !!g.isArmor);
      if (g.isArmor) {
        LS.State.equipArmor(actor, g.id, g.name, g.bonus);
        actor.armorDur = g.dur !== undefined ? g.dur : 100;
        if (g.locked) actor.lockedItems["equipped:armor"] = 1;
      } else {
        LS.State.equipWeapon(actor, g.id, g.name, g.bonus, g.legacyTag || "");
        actor.weaponDur = g.dur !== undefined ? g.dur : 100;
        actor.weaponPoison = g.poison || null;
        if (g.locked) actor.lockedItems["equipped:weapon"] = 1;
      }
      if (actor.isPlayer) {
        LS.State.addLog("normal", "【佩带兵甲】已换上【" + g.name + "(+" + g.bonus + ")】。");
      }
      return true;
    },

    receiveWeapon: function (actor, metaOrId, customName, customBonus, opts) {
      if (!actor) return { equipped: false, stored: false, soldWen: 0, label: "" };
      var o = opts || {};
      var meta = typeof metaOrId === "string" ? LS.Data.getWeaponMeta(metaOrId) : metaOrId;
      if (!meta || meta.id === "w_dagger") return { equipped: false, stored: false, soldWen: 0, label: "" };
      this.ensurePlayerBagState(actor);
      var maxB = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(meta, false) : 36;
      var bonus = Math.min(maxB, customBonus !== undefined ? customBonus : (meta.power || 4));
      var name = customName || meta.name;
      var legacyTag = o.legacyTag || "";
      var monkForbid = LS.State.isShaolinWeaponForbidden && LS.State.isShaolinWeaponForbidden(actor, meta);

      if ((!actor.weaponId || actor.weaponId === "w_dagger") && !monkForbid) {
        LS.State.equipWeapon(actor, meta, name, bonus, legacyTag);
        actor.weaponDur = o.dur !== undefined ? o.dur : 100;
        actor.weaponPoison = o.poison || null;
        if (legacyTag) actor.lockedItems["equipped:weapon"] = 1;
        return { equipped: true, stored: false, soldWen: 0, label: "兵刃【" + name + "(+" + bonus + ")】" };
      }

      if (o.equipNow && !monkForbid) {
        this.stashCurrentEquippedToBag(actor, false);
        LS.State.equipWeapon(actor, meta, name, bonus, legacyTag);
        actor.weaponDur = o.dur !== undefined ? o.dur : 100;
        actor.weaponPoison = o.poison || null;
        if (legacyTag) actor.lockedItems["equipped:weapon"] = 1;
        return { equipped: true, stored: true, soldWen: 0, label: "兵刃【" + name + "(+" + bonus + ")】（旧兵已收归行囊）" };
      }

      actor.gearBag.unshift({
        uid: this._nextGearUid(),
        id: meta.id,
        isArmor: false,
        name: name,
        bonus: bonus,
        dur: o.dur !== undefined ? o.dur : 100,
        poison: o.poison || null,
        legacyTag: legacyTag,
        locked: !!legacyTag || !!o.locked
      });
      return { equipped: false, stored: true, soldWen: 0, label: "兵刃【" + name + "(+" + bonus + ")】（已收入行囊）" };
    },

    receiveArmor: function (actor, metaOrId, customName, customBonus, opts) {
      if (!actor) return { equipped: false, stored: false, label: "" };
      var o = opts || {};
      var meta = typeof metaOrId === "string" ? LS.Data.getArmorMeta(metaOrId) : metaOrId;
      if (!meta || meta.id === "a_cloth") return { equipped: false, stored: false, label: "" };
      this.ensurePlayerBagState(actor);
      var maxB = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(meta, true) : 36;
      var bonus = Math.min(maxB, customBonus !== undefined ? customBonus : (meta.def || 2));
      var name = customName || meta.name;

      if (!actor.armorId || actor.armorId === "a_cloth" || o.equipNow) {
        if (actor.armorId && actor.armorId !== "a_cloth") this.stashCurrentEquippedToBag(actor, true);
        LS.State.equipArmor(actor, meta, name, bonus);
        actor.armorDur = o.dur !== undefined ? o.dur : 100;
        return { equipped: true, stored: true, label: "护甲【" + name + "(+" + bonus + ")】" };
      }

      actor.gearBag.unshift({
        uid: this._nextGearUid(),
        id: meta.id,
        isArmor: true,
        name: name,
        bonus: bonus,
        dur: o.dur !== undefined ? o.dur : 100,
        poison: null,
        legacyTag: "",
        locked: !!o.locked
      });
      return { equipped: false, stored: true, label: "护甲【" + name + "(+" + bonus + ")】（已收入行囊）" };
    },

    estimateGearSellWen: function (actor, g) {
      if (!g) return 0;
      var meta = g.isArmor ? LS.Data.getArmorMeta(g.id) : LS.Data.getWeaponMeta(g.id);
      var baseP = Math.max(meta ? (meta.price || 300) : 300, (g.bonus || 4) * (g.isArmor ? 240 : 280));
      var sj = (actor && actor.skills && actor.skills.shangjia) ? actor.skills.shangjia.lv : 0;
      var durM = Math.max(0.35, (g.dur !== undefined ? g.dur : 100) / 100);
      return Math.max(50, Math.round(baseP * (0.56 + sj * 0.0022) * durM));
    },

    sellGearFromBag: function (actor, uid, silent) {
      if (!actor) return false;
      this.ensurePlayerBagState(actor);
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket) {
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "须在商埠铁铺或鬼市方可售卖闲置兵甲。");
        return false;
      }
      var idx = -1;
      for (var i = 0; i < actor.gearBag.length; i++) {
        if (actor.gearBag[i] && actor.gearBag[i].uid === uid) { idx = i; break; }
      }
      if (idx === -1) return false;
      var g = actor.gearBag[idx];
      if (g.locked) {
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "【行囊已锁】【" + g.name + "】已上锁保护，请先解锁后再售卖。");
        return false;
      }
      actor.gearBag.splice(idx, 1);
      var price = this.estimateGearSellWen(actor, g);
      LS.State.addWen(actor, price);
      LS.State.gainSkill(actor, "shangjia", 0.8);
      if (actor.isPlayer && !silent) {
        LS.State.addLog("wealth", "【售卖闲置兵甲】你将行囊中的【" + g.name + "(+" + g.bonus + ")】售予铁铺当行，得钱 " + LS.State.fmtWen(price) + "。");
      }
      return true;
    },

    consignGearFromBag: function (actor, uid) {
      var s = LS.State.current;
      if (!s || !s.auction || !actor) return false;
      this.ensurePlayerBagState(actor);
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket) {
        if (actor.isPlayer) LS.State.addLog("normal", "须在商埠商行方可寄拍行囊兵甲。");
        return false;
      }
      if (s.auction.lots.length >= 6) {
        if (actor.isPlayer) LS.State.addLog("normal", "本期雅拍席位已满，请待下期。");
        return false;
      }
      var idx = -1;
      for (var i = 0; i < actor.gearBag.length; i++) {
        if (actor.gearBag[i] && actor.gearBag[i].uid === uid) { idx = i; break; }
      }
      if (idx === -1) return false;
      var g = actor.gearBag[idx];
      if (g.locked) {
        if (actor.isPlayer) LS.State.addLog("normal", "【" + g.name + "】已上锁保护，不可直接寄拍。");
        return false;
      }
      var meta = g.isArmor ? LS.Data.getArmorMeta(g.id) : LS.Data.getWeaponMeta(g.id);
      if ((g.bonus || 0) < 12 && (!meta || (meta.price || 0) < 1500)) {
        if (actor.isPlayer) LS.State.addLog("normal", "寻常粗铁凡甲难登雅拍台面，可直接售予铁铺。");
        return false;
      }
      actor.gearBag.splice(idx, 1);
      var estVal = Math.max(meta ? meta.price : 1600, (g.bonus || 12) * 720);
      var startW = Math.round(estVal * 0.75);
      s.auction.lots.push({
        id: "lot_gb_" + s.tick + "_" + LS.State.randInt(10, 99),
        kind: g.isArmor ? "armor" : "weapon",
        refId: g.id,
        bonus: g.bonus,
        customName: g.name,
        legacyTag: g.legacyTag || "",
        name: "寄拍" + (g.isArmor ? "宝甲" : "名兵") + "【" + g.name + "(+" + g.bonus + ")】",
        originDesc: "【" + actor.name + "】自随身行囊委托上拍之利器",
        startWen: startW,
        bidWen: startW,
        stepWen: Math.max(300, Math.round(startW * 0.18)),
        bidderId: null,
        bidderName: "暂无举牌",
        sellerId: actor.id,
        sellerName: actor.name
      });
      if (actor.isPlayer) {
        LS.State.addLog("important", "【行囊寄拍】已将【" + g.name + "(+" + g.bonus + ")】送交商行雅拍（起拍价 " + LS.State.fmtWen(startW) + "）。");
      }
      return true;
    },

    // 一键整理：清理 0 数残键，行囊兵甲按「已锁优先 → 兵刃优先于护甲 → 锋芒防护降序」归整，行囊杂物按锁定与类别排序
    organizeBag: function (actor, silent) {
      if (!actor) return false;
      this.ensurePlayerBagState(actor);
      var self = this;

      actor.gearBag = actor.gearBag.filter(function (g) { return g && g.id; });
      actor.gearBag.sort(function (a, b) {
        var la = a.locked ? 1 : 0;
        var lb = b.locked ? 1 : 0;
        if (la !== lb) return lb - la;
        var aa = a.isArmor ? 1 : 0;
        var ab = b.isArmor ? 1 : 0;
        if (aa !== ab) return aa - ab;
        return (b.bonus || 0) - (a.bonus || 0);
      });

      var bagKeys = Object.keys(actor.bag).filter(function (k) { return (actor.bag[k] || 0) > 0; });
      bagKeys.sort(function (a, b) {
        var la = self.isItemLocked(actor, "item:" + a) ? 1 : 0;
        var lb = self.isItemLocked(actor, "item:" + b) ? 1 : 0;
        if (la !== lb) return lb - la;
        var ma = LS.Data.getItemMeta(a);
        var mb = LS.Data.getItemMeta(b);
        var ta = ma.type === "med" ? 0 : (ma.price >= 1000 ? 1 : 2);
        var tb = mb.type === "med" ? 0 : (mb.price >= 1000 ? 1 : 2);
        if (ta !== tb) return ta - tb;
        return (mb.price || 0) - (ma.price || 0);
      });
      var newBag = {};
      bagKeys.forEach(function (k) { newBag[k] = actor.bag[k]; });
      actor.bag = newBag;

      if (actor.cargo && typeof actor.cargo === "object") {
        Object.keys(actor.cargo).forEach(function (gk) {
          if (!actor.cargo[gk] || actor.cargo[gk].qty <= 0) delete actor.cargo[gk];
        });
      }
      if (actor.isPlayer && !silent) {
        LS.State.addLog("normal", "【整理行囊】已将兵甲匣（" + actor.gearBag.length + "件）与随身丹药奇物按锁印及品阶归整妥当。");
      }
      return true;
    },

    // 生死绝境破锁连续判定：先卖未锁闲置，若仍不足活命则对上锁珍藏做 weightedPick(忍痛典卖 vs 死守不卖)
    tryDesperateUnlockLiquidation: function (actor, targetNeedWen, crisisReason, urgencyMult) {
      var s = LS.State.current;
      if (!s || !actor || !actor.alive) return false;
      this.ensurePlayerBagState(actor);
      if (LS.State.getTotalWen(actor) >= targetNeedWen) return true;

      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      var canTradeHere = !!(t.hasMarket || actor.prison);
      if (!canTradeHere) return false;

      var self = this;
      // 第一步：优先变卖未上锁的闲置兵甲与非救命高价杂物
      for (var gi = actor.gearBag.length - 1; gi >= 0; gi--) {
        if (LS.State.getTotalWen(actor) >= targetNeedWen) return true;
        var ug = actor.gearBag[gi];
        if (ug && !ug.locked) {
          var uVal = this.estimateGearSellWen(actor, ug);
          actor.gearBag.splice(gi, 1);
          LS.State.addWen(actor, uVal);
          if (actor.isPlayer) {
            LS.State.addLog("wealth", "【救急变卖】为筹措救命之资（" + crisisReason + "），你将未上锁的闲置【" + ug.name + "】折价售得 " + LS.State.fmtWen(uVal) + "。");
          }
        }
      }
      ["ore", "herb", "wine", "primer"].forEach(function (ik) {
        while (LS.State.getTotalWen(actor) < targetNeedWen && (actor.bag[ik] || 0) > 0 && !self.isItemLocked(actor, "item:" + ik)) {
          LS.State.consumeItem(actor, ik, 1);
          var im = LS.Data.getItemMeta(ik);
          var iw = Math.max(15, Math.round(im.price * 0.68));
          LS.State.addWen(actor, iw);
        }
      });
      if (LS.State.getTotalWen(actor) >= targetNeedWen) return true;

      // 第二步：仍不足活命时，收集已上锁的高价值藏品按大五与执念做生死取舍抽签
      if ((actor._desperateLockCdTick || 0) > s.tick) return false;
      var lockedCands = [];
      Object.keys(actor.bag).forEach(function (ik) {
        if ((actor.bag[ik] || 0) > 0 && self.isItemLocked(actor, "item:" + ik)) {
          var im = LS.Data.getItemMeta(ik);
          if ((im.price || 0) >= 180) {
            lockedCands.push({ kind: "bag_item", id: ik, label: im.name, valWen: Math.round(im.price * 0.72), obsessM: 1.0 });
          }
        }
      });
      actor.gearBag.forEach(function (lg) {
        if (lg && lg.locked) {
          lockedCands.push({
            kind: "bag_gear",
            uid: lg.uid,
            gear: lg,
            label: lg.name + "(+" + lg.bonus + ")",
            valWen: self.estimateGearSellWen(actor, lg),
            obsessM: lg.legacyTag ? 2.35 : ((lg.bonus || 0) >= 24 ? 1.75 : 1.15)
          });
        }
      });
      if (!actor.prison && actor.weaponId && actor.weaponId !== "w_dagger" && this.isItemLocked(actor, "equipped:weapon")) {
        var ewVal = this.estimateGearSellWen(actor, { id: actor.weaponId, isArmor: false, bonus: actor.weaponBonus, dur: actor.weaponDur });
        lockedCands.push({
          kind: "equipped_weapon",
          label: actor.weaponName + "(+" + (actor.weaponBonus || 0) + ")",
          valWen: ewVal,
          obsessM: actor.weaponLegacyTag ? 2.45 : ((actor.weaponBonus || 0) >= 24 ? 1.85 : 1.25)
        });
      }
      if (!lockedCands.length) return false;

      // 先从执念最轻、最易割舍的锁物开始抉择
      lockedCands.sort(function (a, b) { return a.obsessM - b.obsessM; });
      var prof = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(actor) : { calmBias: 1, chaosBias: 1, orderBias: 1 };
      var urgM = LS.State.clamp(Number(urgencyMult) || 1.65, 1.10, 2.80);
      var wilM = 0.70 + (((actor.attrs && actor.attrs.wil) || 40) / 100) * 0.75;
      var soldLockedAny = false;

      for (var ci = 0; ci < lockedCands.length; ci++) {
        if (LS.State.getTotalWen(actor) >= targetNeedWen) break;
        var cand = lockedCands[ci];
        var wSell = 18 * urgM * (0.55 * (prof.calmBias || 1) + 0.45 * (prof.chaosBias || 1));
        var wKeep = 14 * (prof.orderBias || 1) * wilM * cand.obsessM;
        var pickRes = (LS.Events && LS.Events.weightedPick)
          ? LS.Events.weightedPick([{ sell: true, w: wSell }, { sell: false, w: wKeep }])
          : { sell: wSell >= wKeep };

        if (pickRes && pickRes.sell) {
          soldLockedAny = true;
          if (cand.kind === "bag_item") {
            LS.State.consumeItem(actor, cand.id, 1);
            if ((actor.bag[cand.id] || 0) <= 0) delete actor.lockedItems["item:" + cand.id];
          } else if (cand.kind === "bag_gear") {
            actor.gearBag = actor.gearBag.filter(function (x) { return x && x.uid !== cand.uid; });
            if ((cand.gear.bonus || 0) >= 14 || cand.gear.legacyTag) {
              this._pushPawnedGearToAuctionPool(actor, cand.gear);
            }
          } else if (cand.kind === "equipped_weapon") {
            var pawnGear = {
              id: actor.weaponId,
              isArmor: false,
              name: actor.weaponName,
              bonus: actor.weaponBonus,
              legacyTag: actor.weaponLegacyTag || ""
            };
            delete actor.lockedItems["equipped:weapon"];
            LS.State.equipWeapon(actor, "w_dagger");
            actor.weaponPoison = null;
            if ((pawnGear.bonus || 0) >= 14 || pawnGear.legacyTag) {
              this._pushPawnedGearToAuctionPool(actor, pawnGear);
            }
          }
          LS.State.addWen(actor, cand.valWen);
          LS.State.recordLife(
            actor,
            "生死绝境（" + crisisReason + "）之下，忍痛破锁典卖珍藏【" + cand.label + "】换得救命钱" + LS.State.fmtWen(cand.valWen),
            null,
            true
          );
          if (actor.isPlayer) {
            LS.State.addLog(
              "important",
              "【绝境破锁典卖】性命悬于一线（" + crisisReason + "）！你权衡生死忍痛解开锁印，将珍藏【" + cand.label +
              "】典卖换回救命银 " + LS.State.fmtWen(cand.valWen) + "（重器将流入商行雅拍，日后赚回身家犹可拍回）！"
            );
          }
        } else {
          actor._desperateLockCdTick = s.tick + 4;
          if (actor.isPlayer) {
            LS.State.addLog("combat", "【宁死守宝】纵临「" + crisisReason + "」绝境，你死死攥紧上锁珍藏【" + cand.label + "】，宁死不肯典卖！");
          }
          break;
        }
      }
      return soldLockedAny && LS.State.getTotalWen(actor) >= targetNeedWen;
    },

    _pushPawnedGearToAuctionPool: function (seller, g) {
      var s = LS.State.current;
      if (!s || !g) return;
      if (!Array.isArray(s.seizedMarketPool)) s.seizedMarketPool = [];
      var meta = g.isArmor ? LS.Data.getArmorMeta(g.id) : LS.Data.getWeaponMeta(g.id);
      var startW = Math.max(1200, Math.round(Math.max(meta ? meta.price : 1500, (g.bonus || 14) * 620) * 0.68));
      s.seizedMarketPool.unshift({
        id: "lot_pawn_" + s.tick + "_" + LS.State.randInt(10, 99),
        kind: g.isArmor ? "armor" : "weapon",
        refId: g.id,
        bonus: g.bonus,
        customName: g.name,
        legacyTag: g.legacyTag || "",
        isBlackOnly: false,
        name: "当铺绝当【" + g.name + "(+" + g.bonus + ")】",
        originDesc: "【" + (seller ? seller.name : "落难武人") + "】落难急用忍痛典卖之珍藏器物",
        startWen: startW,
        bidWen: startW,
        stepWen: Math.max(250, Math.round(startW * 0.15)),
        bidderId: null,
        bidderName: "暂无举牌",
        sellerId: null,
        sellerName: "典当宝斋"
      });
    }
  });
})(window.LS = window.LS || {});
