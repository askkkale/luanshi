(function (LS) {
  "use strict";

  LS.World = LS.World || {};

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

    getTerrainAt: function (x, y, z) {
      var s = LS.State.current;
      var lm = LS.Data.LANDMARKS && LS.Data.LANDMARKS[x + "," + y];
      if (lm && lm.terrainId) {
        return this.getTerrainById(lm.terrainId);
      }
      // 太华山固定为崇山峻岭
      if (x === -3 && y === 1) return this.getTerrainById("mountain");
      if (s && s.factions) {
        for (var i = 0; i < s.factions.length; i++) {
          var f = s.factions[i];
          if (f.x === x && f.y === y && f.line === "court") {
            return LS.Data.TERRAINS[0];
          }
        }
      }
      var idx = this.coordHash(x, y, 0) % LS.Data.TERRAINS.length;
      return LS.Data.TERRAINS[idx];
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

    // 读取稀疏节点（仅在有天灾、已勘测资源或特殊痕迹时落盘存储）
    getSparseNode: function (x, y, z, createIfMissing) {
      var s = LS.State.current;
      var key = this.nodeKey(x, y, z);
      if (!s.nodes[key] && createIfMissing) {
        s.nodes[key] = {};
      }
      return s.nodes[key] || null;
    },

    // 计算当前坐标潜藏资源（v2.1.2 大幅压低天然古墓密度，整州地底仅留零星真古墓，市集城池正下方不出野古墓）
    getPotentialResource: function (x, y, z) {
      var h = this.coordHash(x, y, z);
      if (z < 0) {
        var surfT = this.getTerrainAt(x, y, 0);
        var roll = h % 100;
        if (!surfT.hasMarket && roll < 4) {
          return LS.Data.RESOURCES[2];
        }
        if (roll >= 4 && roll < 22) {
          return LS.Data.RESOURCES[0];
        }
        return null;
      }
      if (z > 0 && h % 100 < 32) {
        return LS.Data.RESOURCES[1];
      }
      if (z === 0 && h % 100 < 12) {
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

    // 计算当前 (x, y) 合法可到达的 Z 轴区间（地貌固有 + 势力驻地 + 勘测解锁）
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

    // 判断是否允许在非地表层级 (Z != 0) 直接横向跨格（防止凌空虚渡与穿山）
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

    // NPC/自动寻路向目标三维坐标移动一步（先返 Z=0 再横移，到达后再攀爬/潜入）
    moveToward: function (actor, tx, ty, tz) {
      if (!actor || !actor.alive) return false;
      if (actor.x === tx && actor.y === ty && actor.z === tz) return false;
      if (actor.x !== tx || actor.y !== ty) {
        if (actor.z !== 0) {
          return this.moveActor(actor, 0, 0, actor.z > 0 ? -1 : 1, false);
        }
        var dx = tx > actor.x ? 1 : (tx < actor.x ? -1 : 0);
        var dy = ty > actor.y ? 1 : (ty < actor.y ? -1 : 0);
        return this.moveActor(actor, dx, dy, 0, false);
      }
      var dz = tz > actor.z ? 1 : -1;
      return this.moveActor(actor, 0, 0, dz, false);
    },

    // (X, Y, Z) 立体移动判定（含合法Z轴校验、垂直封闭规则、腿伤/重甲拖慢与攀爬潜入判定）
    moveActor: function (actor, dx, dy, dz, isManual) {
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

      // 物理规则1：禁止在非地表层级无依托凌空/穿山横移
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

      // 物理规则2：目标坐标的 Z 层必须合法存在（地貌固有、势力驻地或已勘测解锁）
      if (nz !== 0) {
        var allowed = this.getAllowedZRange(nx, ny);
        if (nz < allowed.min || nz > allowed.max) {
          if (actor.isPlayer && isManual) {
            LS.State.addLog(
              "normal",
              nz > 0
                ? "此地地势平缓并无高崖塔楼可供攀登。"
                : "此地地表坚实，未发现通往地底或水下的入口（可尝试先勘测地脉）。"
            );
            LS.UI.renderAll();
          }
          return false;
        }
      }

      var legPen = this.getLegPenalty(actor);
      var targetTerrain = this.getTerrainAt(nx, ny, nz);
      var danger = this.getEffectiveDanger(nx, ny, nz);

      // 1. Z 轴向上攀登判定 (Z > actor.z 且 nz > 0)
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

      // 2. Z 轴向下潜入判定 (dz < 0 且 nz < 0)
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

      // 3. 平面跨格耗时、官道关卡盘查/过路费与腿伤判定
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
            var guardOfficer = officersAtGate.length > 0 ? officersAtGate[0] : LS.State.findActor(tollFac.leaderId);
            if (guardOfficer && guardOfficer.alive && LS.Combat.calcPower(guardOfficer) >= LS.Combat.calcPower(actor) * 0.78) {
              if (actor.isPlayer) {
                LS.State.addLog("combat", "【关卡盘查】行经【" + tollFac.name + "】城门关卡时，守关武官【" + guardOfficer.name + "】认出你的海捕画像，鸣锣围捕！");
              }
              var gRes = LS.Combat.resolveDuel(guardOfficer, actor, false, !actor.isPlayer, { subduingCapture: true, skipDefenderCheck: true });
              if (gRes.win && actor.alive && this.arrestActor) {
                this.arrestActor(actor, 12 + Math.min(36, actor.bounty || 0), "闯越城门关卡被识破海捕通缉落网", {
                  isDeathRow: (actor.bounty || 0) >= 65
                });
                return false;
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

      if (actor.isPlayer && extraDays > 0 && isManual) {
        actor.travel = {
          tx: nx, ty: ny, tz: nz,
          daysLeft: extraDays,
          reason: legPen >= 18 ? "腿伤跛行" : "山川险阻"
        };
        LS.State.addLog(
          "normal",
          "启程赶往 (" + nx + "," + ny + "," + nz + ") " + targetTerrain.name + "，因" + actor.travel.reason +
          "，预计需跋涉 " + (extraDays + 1) + " 日。"
        );
        this.stepDay(true);
        return true;
      }

      actor.x = nx;
      actor.y = ny;
      actor.z = nz;
      actor.stamina = Math.max(10, actor.stamina - (6 + Math.round(legPen * 0.15)));
      LS.State.syncPartyPosition(actor);

      if (actor.isPlayer && dz === 0) {
        var dis = this.getDisasterAt(nx, ny);
        LS.State.addLog(
          "normal",
          "行至 (" + nx + "," + ny + "," + nz + ") · " + this.getZoneTitle(nx, ny, nz) +
          (dis ? ("（此地正逢【" + dis.name + "】！）") : "。")
        );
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

    // 勘测当前地块隐蔽资源（矿脉、药圃、古墓）
    surveyCurrentNode: function (actor) {
      if (!actor || !actor.alive) return;
      var pot = this.getPotentialResource(actor.x, actor.y, actor.z);
      var node = this.getSparseNode(actor.x, actor.y, actor.z, true);
      actor.stamina = Math.max(0, actor.stamina - 14);

      var checkVal = Math.round(actor.skills.kance.lv + actor.attrs.int * 0.45);
      var diff = pot ? pot.diff : 55;
      var chk = LS.Events.rollCheck(actor, checkVal, diff, "勘测地脉");
      LS.State.gainSkill(actor, "kance", 2);

      if (pot && chk.ok && !node.resource) {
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
          LS.State.addLog("important", "【勘测破隐】你细致踏勘山川脉络，在当前坐标发现了隐蔽的【" + pot.name + "】（储量 " + node.resource.stock + "）！", chk.tag);
        }
      } else if (node.resource && node.resource.stock > 0) {
        if (actor.isPlayer) {
          LS.State.addLog("normal", "此地【" + node.resource.name + "】尚余储量 " + node.resource.stock + "，可直接开采发掘。", chk.tag);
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
            LS.State.addLog("important", "【寻穴定墓】你在地表断碑荒草下探出通往地底 (Z=-1) 的隐秘墓道——正是【" + buriedTomb.name + "】之古墓入口（备好火折子与摸金铁锹即可下潜探索）！", chk.tag);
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
            LS.State.addLog("important", "【发现秘道】你在地表杂草碎石间探出一条通往地底 (Z=-1) 的隐蔽入口，隐约透出【" + subPot.name + "】气息！", chk.tag);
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

    // 开采/发掘已显影的节点资源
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
      if (res.item === "manual_or_silver") {
        // v2.1.2 古墓产出压实：银钱800~3500文，秘籍掉率30%且按品阶分梯队权重（禁白爆1~2品绝世神功）
        var wenGain = LS.State.randInt(800, 3500);
        LS.State.addWen(actor, wenGain);
        var extraMsg = "前朝陪葬金银折合 " + LS.State.fmtWen(wenGain);
        if (Math.random() < 0.30) {
          var tierRoll = Math.random();
          var allowedGrades = tierRoll < 0.65 ? [7, 8, 9] : (tierRoll < 0.92 ? [5, 6] : [3, 4]);
          var isFrag = tierRoll >= 0.65 ? true : (Math.random() < 0.45);
          var tPool = LS.Data.MANUALS.filter(function (x) { return allowedGrades.indexOf(x.grade) !== -1; });
          var m = LS.State.pick(tPool.length ? tPool : LS.Data.MANUALS.filter(function (x) { return x.grade >= 5; }));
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
    }
  });
})(window.LS = window.LS || {});
