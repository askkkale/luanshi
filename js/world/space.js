(function (LS) {
  "use strict";

  LS.World = LS.World || {};

  var NON_TOWN_TERRAINS = ["road", "wild", "mountain", "water", "border"];
  var HUB_TERRAIN_CACHE = {};
  var NON_HUB_TERRAIN_CACHE = {};

  LS.extend(LS.World, {
    nodeKey: function (x, y, z) {
      return x + "," + y + "," + z;
    },

    coordHash: function (x, y, z) {
      var zz = z || 0;
      var h = Math.imul(x * 374761393 + y * 668265263 + zz * 1442695041, 1274126177);
      return Math.abs(h ^ (h >>> 13));
    },

    getTerrainById: function (tid) {
      for (var i = 0; i < LS.Data.TERRAINS.length; i++) {
        if (LS.Data.TERRAINS[i].id === tid) return LS.Data.TERRAINS[i];
      }
      return LS.Data.TERRAINS[0];
    },

    // v2.1.3 严格判定五大真实商埠
    isMarketHubAt: function (x, y) {
      var lm = LS.Data.LANDMARKS && LS.Data.LANDMARKS[x + "," + y];
      return !!(lm && lm.isMarketHub);
    },

    getTerrainAt: function (x, y, z) {
      var lm = LS.Data.LANDMARKS && LS.Data.LANDMARKS[x + "," + y];
      if (lm && lm.terrainId) {
        var baseT = this.getTerrainById(lm.terrainId);
        if (lm.isMarketHub) {
          if (baseT.hasMarket) return baseT;
          if (!HUB_TERRAIN_CACHE[baseT.id]) {
            HUB_TERRAIN_CACHE[baseT.id] = {
              id: baseT.id,
              name: baseT.name,
              danger: baseT.danger,
              foodCost: baseT.foodCost,
              hasMarket: true,
              hasPostStation: false,
              zMin: baseT.zMin,
              zMax: baseT.zMax,
              zNames: baseT.zNames
            };
          }
          return HUB_TERRAIN_CACHE[baseT.id];
        } else {
          if (!baseT.hasMarket) return baseT;
          if (!NON_HUB_TERRAIN_CACHE[baseT.id]) {
            NON_HUB_TERRAIN_CACHE[baseT.id] = {
              id: baseT.id,
              name: baseT.name,
              danger: baseT.danger,
              foodCost: baseT.foodCost,
              hasMarket: false,
              hasPostStation: false,
              zMin: baseT.zMin,
              zMax: baseT.zMax,
              zNames: baseT.zNames
            };
          }
          return NON_HUB_TERRAIN_CACHE[baseT.id];
        }
      }
      // 太华山（武当洛州行宫）固定为崇山峻岭
      if (x === -3 && y === 1) return this.getTerrainById("mountain");
      // v2.1.3 非地标普通格严禁随机刷出无名 town，彻底消灭全图 ~80 个野市集
      var tid = NON_TOWN_TERRAINS[this.coordHash(x, y, 0) % NON_TOWN_TERRAINS.length];
      return this.getTerrainById(tid);
    },

    getZoneTitle: function (x, y, z) {
      var t = this.getTerrainAt(x, y, z);
      var sub = t.zNames[String(z)] || t.name;
      var lm = (z === 0 && LS.Data.LANDMARKS) ? LS.Data.LANDMARKS[x + "," + y] : null;
      var baseTitle = lm ? (lm.name + "·" + sub) : sub;
      var fac = this.getFactionAt(x, y, z);
      if (fac) return baseTitle + " · 【" + fac.name + "】驻地";
      return baseTitle;
    },

    getFactionAt: function (x, y, z) {
      var s = LS.State.current;
      if (!s) return null;
      for (var i = 0; i < s.factions.length; i++) {
        var f = s.factions[i];
        if (f.x === x && f.y === y && (z === undefined || f.z === z)) return f;
      }
      return null;
    },

    getSparseNode: function (x, y, z, createIfMissing) {
      var s = LS.State.current;
      var key = this.nodeKey(x, y, z);
      if (!s.nodes[key] && createIfMissing) {
        s.nodes[key] = {};
      }
      return s.nodes[key] || null;
    },

    // 计算当前坐标潜藏资源（压低天然古墓密度，五大商埠城池正下方不出野古墓）
    getPotentialResource: function (x, y, z) {
      var h = this.coordHash(x, y, z);
      if (z < 0) {
        var surfT = this.getTerrainAt(x, y, 0);
        var roll = h % 100;
        if (!surfT.hasMarket && roll < 3) {
          return LS.Data.RESOURCES[2];
        }
        if (roll >= 3 && roll < 19) {
          return LS.Data.RESOURCES[0];
        }
        return null;
      }
      if (z > 0 && h % 100 < 30) {
        return LS.Data.RESOURCES[1];
      }
      if (z === 0 && !this.isMarketHubAt(x, y) && h % 100 < 10) {
        return LS.Data.RESOURCES[1];
      }
      return null;
    },

    getDisasterAt: function (x, y) {
      var node = this.getSparseNode(x, y, 0, false);
      if (!node || !node.disasterId) return null;
      for (var i = 0; i < LS.Data.DISASTERS.length; i++) {
        if (LS.Data.DISASTERS[i].id === node.disasterId) return LS.Data.DISASTERS[i];
      }
      return null;
    },

    getEffectiveDanger: function (x, y, z) {
      var t = this.getTerrainAt(x, y, z);
      var season = this.getSeason();
      var d = t.danger + Math.abs(z) * 18;
      if (t.id === "water" && season === "夏") d += 12;
      if (t.id === "water" && season === "冬" && z === 0) d -= 8;
      if ((t.id === "mountain" || t.id === "border") && season === "冬") d += 14;
      var dis = this.getDisasterAt(x, y);
      if (dis) d += dis.dangerAdd;
      return Math.max(5, d);
    },

    getSeason: function () {
      var m = LS.State.current ? LS.State.current.month : 1;
      return LS.Data.SEASONS[Math.floor((m - 1) / 3) % 4];
    },

    getLegPenalty: function (actor) {
      var lw = actor.wounds.lleg;
      var rw = actor.wounds.rleg;
      var legSum = lw.ext + lw.int + rw.ext + rw.int;
      var coldPen = Math.round((actor.poisons.cold || 0) * (this.getSeason() === "冬" ? 0.6 : 0.3));
      var armorMeta = LS.Data.getArmorMeta(actor.armorId);
      var armorPen = armorMeta ? (armorMeta.agiPen || 0) : 0;
      return Math.round(legSum * 0.45) + coldPen + armorPen;
    },

    getAllowedZRange: function (x, y) {
      var t = this.getTerrainAt(x, y, 0);
      var minZ = t.zMin !== undefined ? t.zMin : 0;
      var maxZ = t.zMax !== undefined ? t.zMax : 0;
      var s = LS.State.current;
      if (s && s.factions) {
        for (var i = 0; i < s.factions.length; i++) {
          var f = s.factions[i];
          if (f.x === x && f.y === y) {
            if (f.z < minZ) minZ = f.z;
            if (f.z > maxZ) maxZ = f.z;
          }
        }
      }
      for (var z = -2; z <= 2; z++) {
        if (z === 0) continue;
        var nd = this.getSparseNode(x, y, z, false);
        if (nd && (nd.unlockedZ || nd.resource)) {
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
      }
      return { min: minZ, max: maxZ };
    },

    canMoveHorizontalAtZ: function (x, y, nx, ny, z) {
      if (z === 0) return true;
      var rangeNext = this.getAllowedZRange(nx, ny);
      if (z < rangeNext.min || z > rangeNext.max) return false;
      var tCur = this.getTerrainAt(x, y, 0);
      var tNext = this.getTerrainAt(nx, ny, 0);
      if (z > 0) {
        return z === 1 && tCur.id === "mountain" && tNext.id === "mountain";
      }
      return (tCur.id === "water" && tNext.id === "water") ||
        (!!this.getSparseNode(x, y, z, false) && !!this.getSparseNode(nx, ny, z, false));
    },

    // v2.1.3_1 洛州城底暗渠 (0,0,-1) 顺排污暗河水口直潜城郊四野（避开 (0,0,0) 州衙城门盘查）
    escapeCanalToOutskirts: function (actor, dx, dy, isManual) {
      if (!actor || !actor.alive || actor.prison || actor.cangue || (actor.cangueDays || 0) > 0) return false;
      if (!(actor.x === 0 && actor.y === 0 && actor.z === -1)) return false;
      var self = this;
      var tx = dx || 0;
      var ty = dy || 0;
      if (tx === 0 && ty === 0) {
        var candDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        var dPool = candDirs.map(function (d) {
          var h = self.getHeatLevelAt ? self.getHeatLevelAt(actor, d[0], d[1], 0) : 0;
          return { dx: d[0], dy: d[1], w: h >= 2 ? 0.1 : (h === 1 ? 0.35 : 1.0) };
        });
        var picked = (LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(dPool) : dPool[0];
        tx = picked ? picked.dx : 0;
        ty = picked ? picked.dy : -1;
      }
      var legPen = this.getLegPenalty(actor);
      actor.x = LS.State.clamp(tx, -1, 1);
      actor.y = LS.State.clamp(ty, -1, 1);
      actor.z = 0;
      actor.stamina = Math.max(8, actor.stamina - (8 + Math.round(legPen * 0.15)));
      LS.State.syncPartyPosition(actor);
      if (actor.isPlayer) {
        LS.State.addLog(
          "normal",
          "【暗渠出城】你顺着洛州城底排污暗河钻出锈铁水闸，避开城门官兵盘查悄然现身城郊 (" +
          actor.x + "," + actor.y + ",0) · " + this.getZoneTitle(actor.x, actor.y, 0) + "。"
        );
        if (isManual) this.stepDay(true);
      }
      return true;
    },

    shouldAvoidLuozhouSurface: function (actor) {
      if (!actor || actor.factionId === "gov_luozhou") return false;
      if ((actor.bounty || 0) >= 3) return true;
      var hLv = this.getHeatLevelAt ? this.getHeatLevelAt(actor, 0, 0, 0) : 0;
      return hLv >= 1;
    },

    isTransitDangerTile: function (actor, nx, ny, nz, tx, ty, tz) {
      if (nx === tx && ny === ty && nz === tz) return false;
      if (nx === 0 && ny === 0 && nz === 0 && this.shouldAvoidLuozhouSurface(actor)) return true;
      var hLv = this.getHeatLevelAt ? this.getHeatLevelAt(actor, nx, ny, nz) : 0;
      return hLv >= 2;
    },

    // v2.1.3_4 洛州城郊四野 (|x|<=1, |y|<=1, z=0) 顺排污暗河水闸直潜 (0,0,-1) 城底暗渠（与 escapeCanalToOutskirts 对称，避开地面州衙盘查）
    enterCanalFromOutskirts: function (actor, isManual) {
      if (!actor || !actor.alive || actor.prison || actor.cangue || (actor.cangueDays || 0) > 0) return false;
      if (actor.z !== 0 || (actor.x === 0 && actor.y === 0) || Math.abs(actor.x) > 1 || Math.abs(actor.y) > 1) return false;
      var darkNd = this.getSparseNode(0, 0, -1, true);
      darkNd.unlockedZ = true;
      var legPen = this.getLegPenalty(actor);
      actor.x = 0;
      actor.y = 0;
      actor.z = -1;
      actor.stamina = Math.max(8, actor.stamina - (8 + Math.round(legPen * 0.15)));
      LS.State.syncPartyPosition(actor);
      if (actor.isPlayer && LS.State.recordMapNote) {
        LS.State.recordMapNote(actor, 0, 0, -1, "洛州暗渠·鬼市/界青分堂", "secret_spot");
      }
      if (actor.isPlayer) {
        LS.State.addLog(
          "normal",
          "【暗河潜入】你避开洛州城门盘查耳目，自城郊芦苇暗涵钻入锈铁水闸，悄然潜入 (0,0,-1) 城底暗渠。"
        );
        if (isManual) this.stepDay(true);
      }
      return true;
    },

    moveToward: function (actor, tx, ty, tz, opts) {
      if (!actor || !actor.alive) return false;
      if (actor.x === tx && actor.y === ty && actor.z === tz) return false;

      if (tx === 0 && ty === 0 && tz === -1 && this.shouldAvoidLuozhouSurface(actor)) {
        if (actor.x === 0 && actor.y === 0 && actor.z === 0) {
          var dkNow = this.getSparseNode(0, 0, -1, true);
          dkNow.unlockedZ = true;
          return this.moveActor(actor, 0, 0, -1, false, opts);
        }
        if (actor.z !== 0) {
          return this.moveActor(actor, 0, 0, actor.z > 0 ? -1 : 1, false, opts);
        }
        if (Math.abs(actor.x) <= 1 && Math.abs(actor.y) <= 1) {
          var okCanal = this.enterCanalFromOutskirts(actor, false);
          if (okCanal && actor.isPlayer && actor.autoDest &&
              actor.x === actor.autoDest.x && actor.y === actor.autoDest.y && actor.z === actor.autoDest.z) {
            actor.autoDest = null;
            LS.State.addLog("wealth", "【行旅抵达】你已按路引抵达 (0,0,-1) · " + this.getZoneTitle(0, 0, -1) + "（已自动暂停）。");
            if (LS.State.current && LS.State.current.speed > 0) this.setSpeed(0);
          }
          return okCanal;
        }
      }

      if (actor.x !== tx || actor.y !== ty) {
        if (actor.z !== 0) {
          if (actor.x === 0 && actor.y === 0 && actor.z === -1 && this.shouldAvoidLuozhouSurface(actor)) {
            var edx = tx > 0 ? 1 : (tx < 0 ? -1 : 0);
            var edy = edx === 0 ? (ty > 0 ? 1 : -1) : 0;
            return this.escapeCanalToOutskirts(actor, edx, edy, false);
          }
          return this.moveActor(actor, 0, 0, actor.z > 0 ? -1 : 1, false, opts);
        }
        var dx = tx > actor.x ? 1 : (tx < actor.x ? -1 : 0);
        var dy = ty > actor.y ? 1 : (ty < actor.y ? -1 : 0);
        var nx = LS.State.clamp(actor.x + dx, -6, 6);
        var ny = LS.State.clamp(actor.y + dy, -6, 6);

        if (this.isTransitDangerTile(actor, nx, ny, 0, tx, ty, tz)) {
          var curCheb = Math.max(Math.abs(tx - actor.x), Math.abs(ty - actor.y));
          var curMan = Math.abs(tx - actor.x) + Math.abs(ty - actor.y);
          var stepDirs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];
          var bestStep = null;
          var bestScore = 99999;
          for (var si = 0; si < stepDirs.length; si++) {
            var sdx = stepDirs[si][0];
            var sdy = stepDirs[si][1];
            var cx = LS.State.clamp(actor.x + sdx, -6, 6);
            var cy = LS.State.clamp(actor.y + sdy, -6, 6);
            if (cx === actor.x && cy === actor.y) continue;
            if (this.isTransitDangerTile(actor, cx, cy, 0, tx, ty, tz)) continue;
            var cCheb = Math.max(Math.abs(tx - cx), Math.abs(ty - cy));
            var cMan = Math.abs(tx - cx) + Math.abs(ty - cy);
            if (cCheb > curCheb || (cCheb === curCheb && cMan > curMan)) continue;
            var cHeat = this.getHeatLevelAt ? this.getHeatLevelAt(actor, cx, cy, 0) : 0;
            var sc = cCheb * 12 + cMan * 3 + cHeat * 8;
            if (sc < bestScore) {
              bestScore = sc;
              bestStep = [sdx, sdy];
            }
          }
          if (bestStep) {
            dx = bestStep[0];
            dy = bestStep[1];
          }
        }
        return this.moveActor(actor, dx, dy, 0, false, opts);
      }
      var dz = tz > actor.z ? 1 : -1;
      return this.moveActor(actor, 0, 0, dz, false, opts);
    },

    moveActor: function (actor, dx, dy, dz, isManual, moveOpts) {
      var isAutoTravel = !!(moveOpts && moveOpts.playerAutoTravel);
      if (!actor || !actor.alive) return false;
      if (actor.prison) {
        if (actor.isPlayer && isManual) {
          LS.State.addLog("combat", "【铁窗锁身】你正被关押在【洛州州狱】中，唯有刑满、缴纳赎银保释或在【行事】台闯过三层越狱方可脱困！");
          LS.UI.renderAll();
        }
        return false;
      }
      if (actor.cangue || (actor.cangueDays || 0) > 0) {
        if (actor.isPlayer && isManual) {
          var cLeft = actor.cangue ? actor.cangue.daysLeft : actor.cangueDays;
          LS.State.addLog("combat", "【木枷锁颈】你正戴着官府沉重木枷在街头示众（尚余 " + cLeft + " 日），一步也挪动不得！");
          LS.UI.renderAll();
        }
        return false;
      }

      var nx = LS.State.clamp(actor.x + dx, -6, 6);
      var ny = LS.State.clamp(actor.y + dy, -6, 6);
      var nz = LS.State.clamp(actor.z + dz, -2, 2);
      if (nx === actor.x && ny === actor.y && nz === actor.z) {
        if (actor.isPlayer && isManual) {
          LS.State.addLog("normal", "已至地图边界，无法继续向该方向行进。");
          LS.UI.renderAll();
        }
        return false;
      }

      if ((dx !== 0 || dy !== 0) && actor.z !== 0) {
        if (!this.canMoveHorizontalAtZ(actor.x, actor.y, nx, ny, actor.z)) {
          if (actor.isPlayer && isManual) {
            LS.State.addLog(
              "normal",
              actor.z > 0
                ? "身处高处绝壁，四周并无相连山脊可横渡，须先返回地表 (Z=0) 方可前行。"
                : "身处地下幽窟，四周岩壁阻隔并无暗道相通，须先返回地表 (Z=0) 方可前行。"
            );
            LS.UI.renderAll();
          }
          return false;
        }
      }

      if (nz !== 0) {
        var allowed = this.getAllowedZRange(nx, ny);
        if (nz < allowed.min || nz > allowed.max) {
          if (actor.isPlayer && (isManual || isAutoTravel)) {
            LS.State.addLog(
              "wealth",
              nz > 0
                ? "此地地势平缓并无高崖塔楼可供攀登。"
                : "此地地表坚实，未发现通往地底或水下的入口（可尝试先勘测地脉）。"
            );
            if (isManual) LS.UI.renderAll();
          }
          return false;
        }
      }

      var legPen = this.getLegPenalty(actor);
      var targetTerrain = this.getTerrainAt(nx, ny, nz);
      var danger = this.getEffectiveDanger(nx, ny, nz);

      if (dz > 0 && nz > 0) {
        var usedHook = false;
        var climbPower = actor.skills.qinggong.lv + actor.attrs.agi * 0.45 - legPen;
        var climbDiff = 38 + nz * 24 + Math.round(targetTerrain.danger * 0.35);
        if (climbPower < climbDiff - 8 && (actor.bag.hook || 0) > 0) {
          LS.State.consumeItem(actor, "hook", 1);
          climbPower += 32;
          usedHook = true;
        }
        var cCheck = LS.Events.rollCheck(actor, Math.round(climbPower), climbDiff, usedHook ? "轻功+飞爪攀壁" : "轻功攀壁");
        if (!cCheck.ok) {
          var fallDmg = LS.State.randInt(8, 18 + nz * 6);
          var legPart = Math.random() < 0.5 ? "lleg" : "rleg";
          actor.wounds[legPart].ext += fallDmg;
          actor.stamina = Math.max(5, actor.stamina - 18);
          if (actor.isPlayer) {
            LS.State.addLog(
              "combat",
              "欲攀上 (" + nx + "," + ny + "," + nz + ")「" + (targetTerrain.zNames[String(nz)] || "高处") +
              "」，奈何" + (legPen >= 15 ? "腿伤拖累、" : "") + "失足滑落，摔伤双腿（外伤+" + fallDmg + "）！",
              cCheck.tag
            );
            if (isManual) this.stepDay(true);
          }
          return false;
        } else if (actor.isPlayer) {
          LS.State.addLog(
            "normal",
            (usedHook ? "抛出【飞爪绳索】借力，" : "提气施展轻功，") + "攀上 (" + nx + "," + ny + "," + nz + ") · " +
            this.getZoneTitle(nx, ny, nz) + "。",
            cCheck.tag
          );
        }
      }

      if (dz < 0 && nz < 0) {
        var isWater = targetTerrain.id === "water";
        var usedTorch = false;
        var usedAnti = false;
        var divePower = actor.attrs.con * 0.65 + actor.skills.neigong.lv * 0.55;
        var diveDiff = 36 + Math.abs(nz) * 23 + Math.round(targetTerrain.danger * 0.3);

        if (!isWater && (actor.bag.torch || 0) > 0) {
          LS.State.consumeItem(actor, "torch", 1);
          divePower += 24;
          usedTorch = true;
        }
        if ((actor.bag.antipill || 0) > 0 && divePower < diveDiff) {
          LS.State.consumeItem(actor, "antipill", 1);
          divePower += 22;
          usedAnti = true;
        }
        var label = isWater ? "闭气体魄潜行" : (usedTorch ? "体魄+火折探幽" : "摸黑强闯地窟");
        var dCheck = LS.Events.rollCheck(actor, Math.round(divePower), diveDiff, label);
        if (!dCheck.ok) {
          var pType = isWater ? "cold" : (Math.random() < 0.5 ? "blood" : "erode");
          var pAdd = usedAnti ? 4 : LS.State.randInt(8, 18);
          actor.poisons[pType] += pAdd;
          actor.wounds.torso.int += LS.State.randInt(5, 12);
          if (actor.isPlayer) {
            LS.State.addLog(
              "combat",
              "强行下潜 (" + nx + "," + ny + "," + nz + ")「" + (targetTerrain.zNames[String(nz)] || "深处") +
              "」受阻，阴瘴水压侵体（染毒+" + pAdd + "，躯干内伤加剧），被迫退回！",
              dCheck.tag
            );
            if (isManual) this.stepDay(true);
          }
          return false;
        } else if (actor.isPlayer) {
          var toolsUsed = [];
          if (usedTorch) toolsUsed.push("火折子");
          if (usedAnti) toolsUsed.push("避毒丹");
          LS.State.addLog(
            "normal",
            (toolsUsed.length ? "耗用【" + toolsUsed.join("、") + "】，" : "屏息凝神，") +
            "潜入 (" + nx + "," + ny + "," + nz + ") · " + this.getZoneTitle(nx, ny, nz) + "。",
            dCheck.tag
          );
        }
      }

      var extraDays = 0;
      if ((dx !== 0 || dy !== 0) && (danger >= 42 || legPen >= 18)) {
        var speedScore = actor.skills.qinggong.lv + actor.attrs.agi * 0.5 - legPen;
        if (speedScore < danger) extraDays = legPen >= 25 ? 2 : 1;
      }

      if ((dx !== 0 || dy !== 0) && nz === 0 && !LS.State.isChild(actor)) {
        var cargoCnt = LS.State.getCargoUsed(actor);
        if (cargoCnt >= Math.max(8, Math.round(LS.State.getCargoMax(actor) * 0.75)) && Math.random() < 0.35) {
          extraDays = Math.max(extraDays, 1);
        }
        var tollFac = this.getFactionAt(nx, ny, 0);
        if (tollFac && tollFac.line === "court" && actor.factionId !== tollFac.id) {
          var taxMult = tollFac.taxRateMult || 1.0;
          var baseToll = Math.round((tollFac.id === "gov_luozhou" ? 15 : 20) * taxMult);
          var cargoTax = Math.round(cargoCnt * 8 * taxMult);
          var tattooExtort = (Array.isArray(actor.tattoos) && actor.tattoos.indexOf("黥面罪徒") !== -1) ? 65 : 0;
          var tollFeeWen = baseToll + cargoTax + tattooExtort;
          if ((actor.bounty || 0) >= 3 && Math.random() < 0.35) {
            var officersAtGate = this.getGovOfficersAt ? this.getGovOfficersAt(nx, ny, 0) : [];
            var gatePool = officersAtGate.map(function (go) {
              var rw = go.rankLv <= 1 ? 12 : (go.rankLv === 2 ? 5 : (go.rankLv <= 4 ? 1.0 : 0.08));
              return { officer: go, w: rw };
            });
            var gPicked = (gatePool.length && LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(gatePool) : null;
            var guardOfficer = gPicked ? gPicked.officer : LS.State.findActor(tollFac.leaderId);
            if (guardOfficer && guardOfficer.alive && LS.Combat.calcPower(guardOfficer) >= LS.Combat.calcPower(actor) * 0.78) {
              if (actor.isPlayer) {
                LS.State.addLog("combat", "【关卡盘查】行经【" + tollFac.name + "】城门关卡时，守关差官【" + guardOfficer.name + "】认出你的海捕画像，鸣锣围捕！");
              }
              var gRes = LS.Combat.resolveDuel(guardOfficer, actor, false, !actor.isPlayer, {
                subduingCapture: true,
                captureLabel: "城门缉捕",
                skipDefenderCheck: true
              });
              if (gRes.win && actor.alive && this.arrestActor) {
                this.arrestActor(actor, 12 + Math.min(36, actor.bounty || 0), "闯越城门关卡被识破海捕通缉落网", {
                  isDeathRow: (actor.bounty || 0) >= 65
                });
                return false;
              }
              if (actor.alive && this.markHeatSpot) {
                this.markHeatSpot(actor, nx, ny, 0, 18, 2);
              }
              if (!actor.alive) return false;
            }
          } else if (LS.State.payWen(actor, tollFeeWen, false)) {
            LS.State.addFactionWen(tollFac, tollFeeWen - tattooExtort);
            if (actor.isPlayer) {
              LS.State.addLog(
                "normal",
                "途经【" + tollFac.name + "】设卡辖境，缴纳路引关津税 " + LS.State.fmtWen(tollFeeWen) +
                (cargoTax > 0 ? ("（含货担商税 " + LS.State.fmtWen(cargoTax) + "）") : "") +
                (tattooExtort > 0 ? "（守门兵丁见你颊上【黥面罪徒】刺字，趁机多敲诈了65文买路钱）" : "") + "。"
              );
            }
          }
        }
      }

      if (actor.isPlayer && extraDays > 0 && (isManual || isAutoTravel)) {
        actor.travel = {
          tx: nx, ty: ny, tz: nz,
          daysLeft: extraDays,
          reason: legPen >= 18 ? "腿伤跛行" : (extraDays > 0 && danger < 42 ? "重担负重" : "山川险阻")
        };
        LS.State.addLog(
          "wealth",
          "启程赶往 (" + nx + "," + ny + "," + nz + ") " + targetTerrain.name + "，因" + actor.travel.reason +
          "，预计需跋涉 " + (extraDays + 1) + " 日。"
        );
        if (isManual) this.stepDay(true);
        return true;
      }

      actor.x = nx;
      actor.y = ny;
      actor.z = nz;
      actor.stamina = Math.max(10, actor.stamina - (6 + Math.round(legPen * 0.15)));
      LS.State.syncPartyPosition(actor);
      if (actor.isPlayer && LS.State.recordMapNote) {
        if (nx === 0 && ny === 0 && nz === -1) LS.State.recordMapNote(actor, 0, 0, -1, "洛州暗渠·鬼市/界青分堂", "secret_spot");
        else if (nx === -5 && ny === -4 && nz === -1) LS.State.recordMapNote(actor, -5, -4, -1, "血吼教·赤砂地下分坛", "secret_spot");
        else if (nx === -3 && ny === 1 && nz === 1) LS.State.recordMapNote(actor, -3, 1, 1, "武当派·洛州云顶行宫", "secret_spot");
      }

      if (actor.isPlayer && dz === 0) {
        var dis = this.getDisasterAt(nx, ny);
        LS.State.addLog(
          "normal",
          "行至 (" + nx + "," + ny + "," + nz + ") · " + this.getZoneTitle(nx, ny, nz) +
          (dis ? ("（此地正逢【" + dis.name + "】！）") : "。")
        );
      }
      if (actor.isPlayer && actor.autoDest &&
          actor.x === actor.autoDest.x && actor.y === actor.autoDest.y && actor.z === actor.autoDest.z) {
        actor.autoDest = null;
        LS.State.addLog("wealth", "【行旅抵达】你已按路引抵达 (" + actor.x + "," + actor.y + "," + actor.z + ") · " + this.getZoneTitle(actor.x, actor.y, actor.z) + "（已自动暂停）。");
        if (LS.State.current && LS.State.current.speed > 0) {
          this.setSpeed(0);
        }
      }
      if (actor.isPlayer && isManual) {
        this.stepDay(true);
      }
      return true;
    },

    movePlayer: function (dx, dy, dz) {
      var p = LS.State.current.player;
      if (!p || !p.alive) return;
      if (p.travel) {
        LS.State.addLog("normal", "正在跋涉赶路途中（剩余 " + p.travel.daysLeft + " 日），暂无法改道。");
        LS.UI.renderAll();
        return;
      }
      this.moveActor(p, dx, dy, dz, true);
    },

    surveyCurrentNode: function (actor) {
      if (!actor || !actor.alive) return;
      var pot = this.getPotentialResource(actor.x, actor.y, actor.z);
      var existingNode = this.getSparseNode(actor.x, actor.y, actor.z, false);
      actor.stamina = Math.max(0, actor.stamina - 14);

      var checkVal = Math.round(actor.skills.kance.lv + actor.attrs.int * 0.45);
      var diff = pot ? pot.diff : 55;
      var chk = LS.Events.rollCheck(actor, checkVal, diff, "勘测地脉");
      LS.State.gainSkill(actor, "kance", 2);

      if (pot && chk.ok && (!existingNode || !existingNode.resource)) {
        var node = this.getSparseNode(actor.x, actor.y, actor.z, true);
        var initStock = pot.id === "ancient_tomb" ? LS.State.randInt(1, 2) : LS.State.randInt(3, 6);
        node.resource = {
          id: pot.id,
          name: pot.name,
          item: pot.item,
          skill: pot.skill,
          stock: initStock
        };
        LS.State.recordLife(actor, "于 (" + actor.x + "," + actor.y + "," + actor.z + ") 勘测发现【" + pot.name + "】", { explore: 3 }, true);
        if (actor.isPlayer) {
          if (LS.State.recordMapNote) {
            LS.State.recordMapNote(actor, actor.x, actor.y, actor.z, pot.name, "resource", { stock: node.resource.stock, depleted: false });
          }
          LS.State.addLog("important", "【勘测破隐】你细致踏勘山川脉络，在当前坐标发现了隐蔽的【" + pot.name + "】（储量 " + node.resource.stock + "，已记入舆图手札）！", chk.tag);
        }
      } else if (existingNode && existingNode.resource && existingNode.resource.stock > 0) {
        if (actor.isPlayer) {
          if (LS.State.recordMapNote) {
            LS.State.recordMapNote(actor, actor.x, actor.y, actor.z, existingNode.resource.name, "resource", { stock: existingNode.resource.stock, depleted: false });
          }
          LS.State.addLog("normal", "此地【" + existingNode.resource.name + "】尚余储量 " + existingNode.resource.stock + "，可直接开采发掘。", chk.tag);
        }
      } else if (actor.z === 0 && chk.ok) {
        var sCur = LS.State.current;
        var buriedTomb = (sCur && sCur.graves) ? sCur.graves.filter(function (g) {
          return !g.looted && g.isDungeon && g.x === actor.x && g.y === actor.y && g.z === -1;
        })[0] : null;
        var subPot = this.getPotentialResource(actor.x, actor.y, -1);
        var subNode = this.getSparseNode(actor.x, actor.y, -1, false);
        if (buriedTomb && (!subNode || !subNode.unlockedZ)) {
          var unT = this.getSparseNode(actor.x, actor.y, -1, true);
          unT.unlockedZ = true;
          unT.tombDungeonId = buriedTomb.id;
          if (actor.isPlayer) {
            if (LS.State.recordMapNote) {
              LS.State.recordMapNote(actor, actor.x, actor.y, -1, "【" + buriedTomb.name + "】古墓入口", "tomb", { stock: 1, depleted: false });
            }
            LS.State.addLog("important", "【寻穴定墓】你在地表断碑荒草下探出通往地底 (Z=-1) 的隐秘墓道——正是【" + buriedTomb.name + "】之古墓入口（已记入舆图手札，备好火折子与摸金铁锹即可下潜探索）！", chk.tag);
          }
        } else if (subPot && (!subNode || !subNode.unlockedZ)) {
          var un = this.getSparseNode(actor.x, actor.y, -1, true);
          un.unlockedZ = true;
          if (!un.resource) {
            var subStock = subPot.id === "ancient_tomb" ? LS.State.randInt(1, 2) : LS.State.randInt(3, 6);
            un.resource = {
              id: subPot.id,
              name: subPot.name,
              item: subPot.item,
              skill: subPot.skill,
              stock: subStock
            };
          }
          if (actor.isPlayer) {
            if (LS.State.recordMapNote && un.resource) {
              LS.State.recordMapNote(actor, actor.x, actor.y, -1, un.resource.name, "resource", { stock: un.resource.stock, depleted: un.resource.stock <= 0 });
            }
            LS.State.addLog("important", "【发现秘道】你在地表杂草碎石间探出一条通往地底 (Z=-1) 的隐蔽入口，隐约透出【" + subPot.name + "】气息（已记入舆图手札）！", chk.tag);
          }
        } else if (actor.isPlayer) {
          LS.State.addLog("normal", "四下勘测一番，未在当前层级察觉明显的矿脉或地窟入口。", chk.tag);
        }
      } else {
        if (actor.isPlayer) {
          LS.State.addLog("normal", "四下勘测一番，未在当前层级察觉明显的矿脉或古墓气息。", chk.tag);
        }
      }
    },

    harvestNodeResource: function (actor) {
      if (!actor || !actor.alive) return false;
      var node = this.getSparseNode(actor.x, actor.y, actor.z, false);
      if (!node || !node.resource || node.resource.stock <= 0) return false;
      var res = node.resource;
      actor.stamina = Math.max(0, actor.stamina - 16);

      var skId = res.skill || "cailie";
      var val = Math.round(actor.skills[skId].lv + actor.attrs.str * 0.35);
      var chk = LS.Events.rollCheck(actor, val, 48, LS.Data.getSkillName(skId));
      LS.State.gainSkill(actor, skId, 2);

      if (!chk.ok) {
        if (res.id === "ancient_tomb") {
          var part = LS.State.pick(LS.Data.BODY_PARTS);
          actor.wounds[part.id].ext += LS.State.randInt(8, 18);
          actor.poisons.blood += 6;
          if (actor.isPlayer) {
            LS.State.addLog("combat", "发掘【" + res.name + "】时误触毒弩暗桩，伤及" + part.name + "！", chk.tag);
          }
        } else if (actor.isPlayer) {
          LS.State.addLog("normal", "费力采掘【" + res.name + "】却一无所获。", chk.tag);
        }
        return false;
      }

      res.stock -= 1;
      if (actor.isPlayer && LS.State.syncMapNoteStock) {
        LS.State.syncMapNoteStock(actor, actor.x, actor.y, actor.z, res.stock);
      }
      if (res.item === "manual_or_silver") {
        var jsLv = (actor.skills && actor.skills.jianshang) ? (actor.skills.jianshang.lv || 0) : 0;
        var jsMult = 1 + Math.min(0.45, jsLv * 0.004);
        var wenGain = Math.round(LS.State.randInt(800, 3500) * jsMult);
        LS.State.addWen(actor, wenGain);
        if (jsLv > 0) LS.State.gainSkill(actor, "jianshang", 1.2);
        var extraMsg = "前朝陪葬金银折合 " + LS.State.fmtWen(wenGain);
        if (Math.random() < Math.min(0.48, 0.30 + jsLv * 0.0018)) {
          var tierRoll = Math.random();
          var allowedGrades = tierRoll < 0.65 ? [7, 8, 9] : (tierRoll < 0.92 ? [5, 6] : [3, 4]);
          var isFrag = tierRoll >= 0.65 ? true : (Math.random() < 0.45);
          var tPool = LS.Data.MANUALS.filter(function (x) {
            return allowedGrades.indexOf(x.grade) !== -1 &&
              (!LS.State.isProtectedLocalSectManual || !LS.State.isProtectedLocalSectManual(x));
          });
          var fallbackPool = LS.Data.MANUALS.filter(function (x) {
            return x.grade >= 5 && (!LS.State.isProtectedLocalSectManual || !LS.State.isProtectedLocalSectManual(x));
          });
          var m = LS.State.pick(tPool.length ? tPool : fallbackPool);
          var lr = LS.State.learnManual(actor, m, isFrag);
          extraMsg += "、古卷《" + lr.label + (isFrag ? "·残篇" : "") + "》";
        }
        actor.hidden.karma = LS.State.clamp(actor.hidden.karma + 4, 0, 200);
        if (actor.factionId) {
          var tFac = LS.State.getFaction(actor.factionId);
          if (tFac && tFac.righteous && Math.random() < 0.35 && this.enforceSectDiscipline) {
            this.enforceSectDiscipline(actor, "私掘前朝古墓摸金", 1);
          }
        }
        LS.State.recordLife(actor, "掘开前朝秘藏古墓，得" + extraMsg, { explore: 3, kindness: -2 }, true);
        if (actor.isPlayer) {
          LS.State.addLog("important", "【古墓摸金】破解墓道机关，获" + extraMsg + "！（余量 " + res.stock + "）", chk.tag);
        }
      } else {
        LS.State.addItem(actor, res.item, 1);
        var meta = LS.Data.getItemMeta(res.item);
        if (actor.isPlayer) {
          LS.State.addLog("normal", "成功自【" + res.name + "】采得【" + meta.name + " ×1】（余量 " + res.stock + "）。", chk.tag);
        }
      }
      if (res.stock <= 0 && actor.isPlayer) {
        LS.State.addLog("world", "此处的【" + res.name + "】已被彻底采掘枯竭。");
      }
      return true;
    },

    // v2.1.4 宗师级开山立派与筑坛称帝五大硬门槛校验（自 factions.js 无损迁入，玩家与 NPC 100% 同权）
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
