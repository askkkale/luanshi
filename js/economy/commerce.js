(function (LS) {
  "use strict";

  LS.World = LS.World || {};
  LS.Events = LS.Events || {};

  // 1. 商行物理库存供需与弹性价格引擎（挂载于 LS.World）
  LS.extend(LS.World, {
    isGoodOriginAt: function (x, y, gMeta) {
      if (!gMeta) return false;
      var coordKey = x + "," + y;
      if (gMeta.originCoords && gMeta.originCoords.indexOf(coordKey) !== -1) return true;
      var t = this.getTerrainAt(x, y, 0);
      if (gMeta.originTerrains && gMeta.originTerrains.indexOf(t.id) !== -1) return true;

      var nearWater = false, nearMountain = false, nearWild = false;
      for (var dx = -1; dx <= 1; dx++) {
        for (var dy = -1; dy <= 1; dy++) {
          if (x + dx < -6 || x + dx > 6 || y + dy < -6 || y + dy > 6) continue;
          var nt = this.getTerrainAt(x + dx, y + dy, 0).id;
          if (nt === "water") nearWater = true;
          if (nt === "mountain") nearMountain = true;
          if (nt === "wild") nearWild = true;
        }
      }
      if (gMeta.id === "g_salt" && nearWater) return true;
      if (gMeta.id === "g_iron" && nearMountain && t.id !== "border") return true;
      if (gMeta.id === "g_herb" && nearMountain && t.id !== "town") return true;
      if (gMeta.id === "g_fur" && nearWild && t.id === "road") return true;
      return false;
    },

    getTargetStock: function (x, y, goodId) {
      var gMeta = LS.Data.getGoodMeta(goodId);
      if (this.isGoodOriginAt(x, y, gMeta)) return 80;
      var lm = LS.Data.LANDMARKS && LS.Data.LANDMARKS[x + "," + y];
      var t = this.getTerrainAt(x, y, 0);
      // v2.1.2 扩容消费大城目标仓容，减缓单车倾销滑点跳水，恢复跨城商队运粮利润
      if ((lm && lm.isMajorConsumer) || t.id === "town") return 52;
      return 44;
    },

    calcGoodMultiplier: function (stock, targetStock) {
      var R = Math.max(0, Number(stock) || 0) / Math.max(1, Number(targetStock) || 40);
      return LS.State.clamp(1.4 / (R + 0.4), 0.45, 2.60);
    },

    calcUnitBuyWen: function (gMeta, stock, targetStock) {
      var mult = this.calcGoodMultiplier(stock, targetStock);
      return Math.max(10, Math.round(gMeta.baseWen * mult * 1.06));
    },

    calcUnitSellWen: function (gMeta, stock, targetStock) {
      var mult = this.calcGoodMultiplier(stock, targetStock);
      var buyP = this.calcUnitBuyWen(gMeta, stock, targetStock);
      var sellP = Math.max(8, Math.round(gMeta.baseWen * mult * 0.94));
      return Math.min(sellP, buyP - 2);
    },

    ensureMarketNode: function (x, y) {
      var self = this;
      var node = this.getSparseNode(x, y, 0, true);
      if (node.stockMonth !== undefined) delete node.stockMonth;
      var dis = this.getDisasterAt(x, y);
      if (!node.marketStock) {
        node.marketStock = {};
      }
      LS.Data.GOODS.forEach(function (g) {
        if (node.marketStock[g.id] === undefined || node.marketStock[g.id] === null) {
          var target = self.getTargetStock(x, y, g.id);
          var isOrig = self.isGoodOriginAt(x, y, g);
          var ratio = (dis && g.spikeDis.indexOf(dis.id) !== -1) ? 0.25 : (isOrig ? 1.15 : 0.95);
          var jitter = (self.coordHash(x + g.baseWen, y, 13) % 7) - 3;
          node.marketStock[g.id] = LS.State.clamp(Math.round(target * ratio + jitter), 2, Math.round(target * 2.2));
        }
      });
      return node;
    },

    findNearestMarket: function (x, y) {
      if (this.getTerrainAt(x, y, 0).hasMarket) {
        return { x: x, y: y, dist: 0 };
      }
      var best = { x: 0, y: 0, dist: 999 };
      for (var cx = -6; cx <= 6; cx++) {
        for (var cy = -6; cy <= 6; cy++) {
          if (!this.getTerrainAt(cx, cy, 0).hasMarket) continue;
          var d = Math.abs(cx - x) + Math.abs(cy - y);
          if (d < best.dist) {
            best = { x: cx, y: cy, dist: d };
          }
        }
      }
      return best;
    },

    getLocalGrainMult: function (x, y) {
      var mkt = this.findNearestMarket(x, y);
      var nd = this.ensureMarketNode(mkt.x, mkt.y);
      var target = this.getTargetStock(mkt.x, mkt.y, "g_grain");
      var st = nd.marketStock.g_grain !== undefined ? nd.marketStock.g_grain : target;
      var mult = this.calcGoodMultiplier(st, target);
      var localDis = this.getDisasterAt(x, y);
      if (localDis && localDis.id === "famine" && (mkt.x !== x || mkt.y !== y)) {
        mult = Math.max(mult, 1.85);
      }
      return Math.round(mult * 100) / 100;
    },

    tickMarketStocksDaily: function () {
      var self = this;
      for (var cx = -6; cx <= 6; cx++) {
        for (var cy = -6; cy <= 6; cy++) {
          if (!this.getTerrainAt(cx, cy, 0).hasMarket) continue;
          var nd = this.ensureMarketNode(cx, cy);
          var dis = this.getDisasterAt(cx, cy);
          LS.Data.GOODS.forEach(function (g) {
            var target = Math.max(1, self.getTargetStock(cx, cy, g.id));
            var cur = Number(nd.marketStock[g.id]);
            if (isNaN(cur)) cur = target;
            var R = cur / target;
            var isOrig = self.isGoodOriginAt(cx, cy, g);
            var prod, cons;

            if (isOrig) {
              prod = 2.2 - LS.State.clamp((R - 1.18) * 4.2, 0, 1.65);
              cons = 0.55;
            } else {
              var lmCur = LS.Data.LANDMARKS && LS.Data.LANDMARKS[cx + "," + cy];
              var isMajor = !!(lmCur && lmCur.isMajorConsumer);
              var ruralSupply = LS.State.clamp((0.95 - R) * 1.32 + (R < 0.72 ? (0.72 - R) * 2.2 : 0), 0, 1.05);
              prod = (isMajor ? 0.50 : 0.58) + ruralSupply;
              cons = isMajor ? 1.46 : 1.28;
            }

            if (dis) {
              if (dis.id === "famine" && g.id === "g_grain") {
                prod = 0;
                cons *= 1.8;
              } else if (dis.id === "war" && (g.id === "g_iron" || g.id === "g_herb")) {
                prod *= 0.5;
                cons *= 1.8;
              } else if (dis.id === "plague" && g.id === "g_herb") {
                prod *= 0.5;
                cons *= 2.0;
              }
            }

            var next = LS.State.clamp(cur + prod - cons, 0, target * 2.2);
            nd.marketStock[g.id] = Math.round(next * 100) / 100;
          });
        }
      }
    },

    getMarketQuotes: function (x, y) {
      var self = this;
      var dis = this.getDisasterAt(x, y);
      var node = this.ensureMarketNode(x, y);

      return LS.Data.GOODS.map(function (g) {
        var target = self.getTargetStock(x, y, g.id);
        var rawStock = node.marketStock[g.id] !== undefined ? node.marketStock[g.id] : target;
        var intStock = Math.max(0, Math.floor(rawStock));
        var mult = self.calcGoodMultiplier(rawStock, target);
        var buyWen = self.calcUnitBuyWen(g, rawStock, target);
        var sellWen = self.calcUnitSellWen(g, rawStock, target);
        var isOrig = self.isGoodOriginAt(x, y, g);

        var tag = "供需均衡";
        var tagCls = "";
        if (mult >= 1.75) {
          tag = (dis && g.spikeDis.indexOf(dis.id) !== -1) ? (dis.name + "奇缺") : "仓廪告急";
          tagCls = "tag-red";
        } else if (mult >= 1.18) {
          tag = "存货紧俏";
          tagCls = "tag-gold";
        } else if (mult <= 0.72) {
          tag = isOrig ? "产地积压" : "货满价平";
          tagCls = "tag-green";
        } else if (isOrig) {
          tag = "本地特产";
          tagCls = "tag-green";
        }

        return {
          id: g.id,
          name: g.name,
          baseWen: g.baseWen,
          buyWen: buyWen,
          sellWen: sellWen,
          stock: intStock,
          rawStock: rawStock,
          targetStock: target,
          mult: Math.round(mult * 100) / 100,
          tag: tag,
          tagCls: tagCls,
          desc: g.desc
        };
      });
    }
  });

  // 2. 四方商行逐件滑点买卖、车马钱庄银票与防亏跑商 AI（挂载于 LS.Events.Commerce）
  LS.Events.Commerce = LS.Events.Commerce || {};
  LS.extend(LS.Events.Commerce, {
    simulateBuy: function (x, y, goodId, maxQty, maxBudgetWen) {
      var gMeta = LS.Data.getGoodMeta(goodId);
      if (!gMeta) return { qty: 0, totalCost: 0 };
      var nd = LS.World.ensureMarketNode(x, y);
      var target = LS.World.getTargetStock(x, y, goodId);
      var simStock = Number(nd.marketStock[goodId]) || 0;
      var count = 0;
      var totalCost = 0;
      var limit = Math.max(0, Math.round(maxQty || 0));
      var budget = maxBudgetWen !== undefined ? maxBudgetWen : 999999999;

      while (count < limit && Math.floor(simStock) >= 1) {
        var unitBuy = LS.World.calcUnitBuyWen(gMeta, simStock, target);
        if (totalCost + unitBuy > budget) break;
        totalCost += unitBuy;
        simStock = Math.max(0, simStock - 1);
        count += 1;
      }
      return { qty: count, totalCost: totalCost, endStock: simStock };
    },

    simulateSell: function (x, y, goodId, qty) {
      var gMeta = LS.Data.getGoodMeta(goodId);
      if (!gMeta) return { qty: 0, totalRev: 0 };
      var nd = LS.World.ensureMarketNode(x, y);
      var target = LS.World.getTargetStock(x, y, goodId);
      var simStock = Number(nd.marketStock[goodId]) || 0;
      var count = Math.max(0, Math.round(qty || 0));
      var totalRev = 0;
      var firstUnit = LS.World.calcUnitSellWen(gMeta, simStock, target);
      var lastUnit = firstUnit;

      for (var i = 0; i < count; i++) {
        var unitSell = LS.World.calcUnitSellWen(gMeta, simStock, target);
        lastUnit = unitSell;
        totalRev += unitSell;
        simStock = Math.min(target * 2.2, simStock + 1);
      }
      return { qty: count, totalRev: totalRev, firstUnit: firstUnit, lastUnit: lastUnit, endStock: simStock };
    },

    buyGood: function (actor, goodId, qty, silent) {
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket || actor.z < 0) {
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "此处并非地表坊市商行，无法进购大宗货殖。");
        return false;
      }
      var gMeta = LS.Data.getGoodMeta(goodId);
      if (!gMeta) return false;
      var nd = LS.World.ensureMarketNode(actor.x, actor.y);
      var curStock = Math.floor(Number(nd.marketStock[goodId]) || 0);
      if (curStock <= 0) {
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "本地商行该货品已售罄断货，需待产地自然产出或外地商队运货入仓。");
        return false;
      }
      var freeCap = LS.State.getCargoMax(actor) - LS.State.getCargoUsed(actor);
      if (freeCap <= 0) {
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "你的货担/车马运力已满（可在商行车马行添置独轮车或骡车扩容）！");
        return false;
      }

      var wantQty = Math.min(qty || 1, curStock, freeCap);
      var sim = this.simulateBuy(actor.x, actor.y, goodId, wantQty, LS.State.getTotalWen(actor));
      if (sim.qty <= 0) {
        var firstPrice = LS.World.calcUnitBuyWen(gMeta, nd.marketStock[goodId], LS.World.getTargetStock(actor.x, actor.y, goodId));
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "钱钞不足以购入 1 担【" + gMeta.name + "】（当前首担价 " + LS.State.fmtWen(firstPrice) + "）。");
        return false;
      }

      LS.State.payWen(actor, sim.totalCost, true);
      var govBuyTax = LS.State.getFaction("gov_luozhou");
      if (govBuyTax) {
        var buyTaxWen = Math.max(1, Math.round(sim.totalCost * 0.035 * (govBuyTax.taxRateMult || 1.0)));
        LS.State.addFactionWen(govBuyTax, buyTaxWen);
      }
      var avgBuy = Math.round(sim.totalCost / sim.qty);
      LS.State.addCargo(actor, goodId, sim.qty, avgBuy);
      nd.marketStock[goodId] = Math.round(sim.endStock * 100) / 100;

      var dis = LS.World.getDisasterAt(actor.x, actor.y);
      if (dis && dis.id === "famine" && goodId === "g_grain" && nd.marketStock[goodId] <= 2) {
        actor.infamy += 6;
        if (actor.isPlayer && !silent) {
          LS.State.addLog("combat", "【囤粮招怨】你在大饥荒之年将城中余粮搜刮见底，当地口粮价格飙升，街巷饥民怒目而视（恶名 +6）！");
        }
      }
      if (actor.isPlayer && !silent) {
        LS.State.addLog(
          "normal",
          "【商行进货】按逐担滑点均价 " + LS.State.fmtWen(avgBuy) + " 购入【" + gMeta.name + " ×" + sim.qty +
          "担】，共付 " + LS.State.fmtWen(sim.totalCost) + "（仓余 " + Math.floor(nd.marketStock[goodId]) + " 担）。"
        );
      }
      return true;
    },

    sellGood: function (actor, goodId, qty, silent) {
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket || actor.z < 0) {
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "须返回有坊市商行的城镇驿道方可抛售大宗货物。");
        return false;
      }
      var entry = actor.cargo && actor.cargo[goodId];
      if (!entry || entry.qty <= 0) return false;
      var gMeta = LS.Data.getGoodMeta(goodId);
      if (!gMeta) return false;

      var avgCost = entry.avgCost || 0;
      var actual = Math.min(entry.qty, qty || entry.qty);
      var nd = LS.World.ensureMarketNode(actor.x, actor.y);
      var sim = this.simulateSell(actor.x, actor.y, goodId, actual);

      var revenue = sim.totalRev;
      var avgSell = Math.round(revenue / actual);
      var netProfit = revenue - actual * avgCost;
      LS.State.removeCargo(actor, goodId, actual);
      LS.State.addWen(actor, revenue);
      var govSellTax = LS.State.getFaction("gov_luozhou");
      if (govSellTax) {
        var sellTaxWen = Math.max(1, Math.round(revenue * 0.035 * (govSellTax.taxRateMult || 1.0)));
        LS.State.addFactionWen(govSellTax, sellTaxWen);
      }
      nd.marketStock[goodId] = Math.round(sim.endStock * 100) / 100;
      if (netProfit > 0) LS.State.gainSkill(actor, "shangjia", actual >= 5 ? 2 : 1);

      if (actor.isPlayer && !silent) {
        var slipNote = (actual > 1 && sim.firstUnit !== sim.lastUnit)
          ? ("（入仓平抑：首担" + sim.firstUnit + "文→末担" + sim.lastUnit + "文）")
          : "";
        var profStr = avgCost > 0
          ? (netProfit >= 0 ? ("，净赚差价 +" + LS.State.fmtWen(netProfit)) : ("，亏折本金 -" + LS.State.fmtWen(Math.abs(netProfit))))
          : "（山野自采无本净入）";
        LS.State.addLog(
          Math.abs(netProfit) >= 1200 ? "important" : "normal",
          "【商行出货】以均价 " + LS.State.fmtWen(avgSell) + " 售入仓库【" + gMeta.name + " ×" + actual + "担】" + slipNote +
          "，收回 " + LS.State.fmtWen(revenue) + profStr + "！"
        );
      }
      return true;
    },

    sellAllGoods: function (actor, silent) {
      if (!actor || !actor.cargo) return false;
      var keys = Object.keys(actor.cargo);
      if (!keys.length) return false;
      var soldAny = false;
      var self = this;
      keys.forEach(function (gid) {
        if (self.sellGood(actor, gid, 999, silent)) soldAny = true;
      });
      return soldAny;
    },

    buyCart: function (actor, cartId) {
      var meta = LS.Data.getCartMeta(cartId);
      if (!meta) return false;
      var curMeta = LS.Data.getCartMeta(actor.cartId || "cart_none");
      if (actor.cartId === meta.id) {
        LS.State.addLog("normal", "你当前已在使用【" + meta.name + "】。");
        return false;
      }
      var tradeIn = curMeta ? Math.round(curMeta.price * 0.45) : 0;
      var netCost = Math.max(0, meta.price - tradeIn);
      if (!LS.State.payWen(actor, netCost, true)) {
        LS.State.addLog("normal", "添置【" + meta.name + "】需补 " + LS.State.fmtWen(netCost) + "，盘缠不足。");
        return false;
      }
      actor.cartId = meta.id;
      LS.State.addLog("important", "【车马置办】花费 " + LS.State.fmtWen(netCost) + " 换置【" + meta.name + "】，货担运力上限提升至 " + LS.State.getCargoMax(actor) + " 担（日耗草料车费 " + meta.upkeepWen + "文）。");
      return true;
    },

    bankDeposit: function (actor, amountWen) {
      var cash = LS.State.getWen(actor);
      var amt = amountWen === "all" ? Math.max(0, cash - 300) : Math.min(cash, Math.max(0, Number(amountWen) || 0));
      if (amt < 200) {
        LS.State.addLog("normal", "钱庄兑票至少需存入 200文（且建议留 300文 随身铜钱付每日食宿过路费）。");
        return false;
      }
      var fee = Math.max(2, Math.round(amt * 0.01));
      var net = amt - fee;
      LS.State.payWen(actor, amt, false);
      actor.bankWen = (actor.bankWen || 0) + net;
      LS.State.addLog("normal", "【钱庄存票】存入现钱 " + LS.State.fmtWen(amt) + "（扣汇水火耗 " + LS.State.fmtWen(fee) + "），兑得四方通兑银票 " + LS.State.fmtWen(net) + "，不怕扒手摸包。");
      return true;
    },

    bankWithdraw: function (actor, amountWen) {
      var curBank = actor.bankWen || 0;
      var amt = amountWen === "all" ? curBank : Math.min(curBank, Math.max(0, Number(amountWen) || 0));
      if (amt <= 0) {
        LS.State.addLog("normal", "你在四方钱庄并无银票存款可取。");
        return false;
      }
      actor.bankWen -= amt;
      LS.State.addWen(actor, amt);
      LS.State.addLog("normal", "【钱庄兑现】凭票支取现银铜钱 " + LS.State.fmtWen(amt) + "。");
      return true;
    },

    evaluateBestBuyPlan: function (actor) {
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket || actor.z !== 0) return null;
      var freeCap = LS.State.getCargoMax(actor) - LS.State.getCargoUsed(actor);
      if (freeCap <= 0) return null;

      var isCaravan = (actor.roleTag === "四方行商" || actor.jobId === "auto_merchant");
      if (!actor.isPlayer && isCaravan) actor.lodging = "inn";
      var lodTier = isCaravan ? "inn" : (actor.lodging || "inn");
      var dailyFood = LS.World.calcLodgingCost(lodTier, actor.x, actor.y, true);
      var cartMeta = LS.Data.getCartMeta(actor.cartId || "cart_none");
      var dailyTravelCost = dailyFood + (cartMeta ? cartMeta.upkeepWen : 0);
      var reserveWen = Math.max(120, dailyTravelCost * 3);
      var spendable = LS.State.getTotalWen(actor) - reserveWen;
      if (spendable < 80) return null;

      var self = this;
      var bestPlan = null;

      LS.Data.GOODS.forEach(function (g) {
        var buySim = self.simulateBuy(actor.x, actor.y, g.id, freeCap, spendable);
        if (buySim.qty <= 0) return;

        for (var cx = -6; cx <= 6; cx++) {
          for (var cy = -6; cy <= 6; cy++) {
            if (cx === actor.x && cy === actor.y) continue;
            if (!LS.World.getTerrainAt(cx, cy, 0).hasMarket) continue;
            var dist = Math.max(Math.abs(cx - actor.x), Math.abs(cy - actor.y));
            var sellSim = self.simulateSell(cx, cy, g.id, buySim.qty);
            var tollEst = (cx === 0 && cy === 0 && actor.factionId !== "gov_luozhou") ? (15 + buySim.qty * 8) : 0;
            var tripExpense = Math.ceil(dist * 1.2) * dailyTravelCost + tollEst;
            var netProfit = sellSim.totalRev - buySim.totalCost - tripExpense;
            var minWorth = Math.max(25, buySim.qty * 6);

            if (netProfit >= minWorth && (!bestPlan || netProfit > bestPlan.netProfit)) {
              bestPlan = {
                goodId: g.id,
                qty: buySim.qty,
                destX: cx,
                destY: cy,
                netProfit: netProfit
              };
            }
          }
        }
      });
      return bestPlan;
    },

    evaluateBestRemoteSource: function (actor) {
      var freeCap = LS.State.getCargoMax(actor) - LS.State.getCargoUsed(actor);
      if (freeCap <= 0) return null;
      var isCaravan = (actor.roleTag === "四方行商" || actor.jobId === "auto_merchant");
      if (!actor.isPlayer && isCaravan) actor.lodging = "inn";
      var lodTier = isCaravan ? "inn" : (actor.lodging || "inn");
      var dailyFood = LS.World.calcLodgingCost(lodTier, actor.x, actor.y, true);
      var cartMeta = LS.Data.getCartMeta(actor.cartId || "cart_none");
      var dailyTravelCost = dailyFood + (cartMeta ? cartMeta.upkeepWen : 0);
      var reserveWen = Math.max(120, dailyTravelCost * 3);
      var spendable = LS.State.getTotalWen(actor) - reserveWen;
      if (spendable < 120) return null;

      var self = this;
      var bestSrc = null;
      for (var sx = -6; sx <= 6; sx++) {
        for (var sy = -6; sy <= 6; sy++) {
          if (sx === actor.x && sy === actor.y && actor.z === 0) continue;
          if (!LS.World.getTerrainAt(sx, sy, 0).hasMarket) continue;
          var distToSrc = Math.max(Math.abs(sx - actor.x), Math.abs(sy - actor.y));
          LS.Data.GOODS.forEach(function (g) {
            var buySim = self.simulateBuy(sx, sy, g.id, freeCap, spendable);
            if (buySim.qty <= 0) return;
            for (var dx = -6; dx <= 6; dx++) {
              for (var dy = -6; dy <= 6; dy++) {
                if (dx === sx && dy === sy) continue;
                if (!LS.World.getTerrainAt(dx, dy, 0).hasMarket) continue;
                var distSell = Math.max(Math.abs(dx - sx), Math.abs(dy - sy));
                var sellSim = self.simulateSell(dx, dy, g.id, buySim.qty);
                var tollEst = (dx === 0 && dy === 0 && actor.factionId !== "gov_luozhou") ? (15 + buySim.qty * 8) : 0;
                var totalTripCost = Math.ceil((distToSrc + distSell) * 1.15) * dailyTravelCost + tollEst;
                var netProfit = sellSim.totalRev - buySim.totalCost - totalTripCost;
                var grainBonus = (g.id === "g_grain" && LS.World.getLocalGrainMult(dx, dy) >= 1.32) ? 65 : 0;
                var score = netProfit + grainBonus;
                if (netProfit >= Math.max(22, buySim.qty * 5) && (!bestSrc || score > bestSrc.score)) {
                  bestSrc = { sx: sx, sy: sy, goodId: g.id, destX: dx, destY: dy, netProfit: netProfit, score: score };
                }
              }
            }
          });
        }
      }
      return bestSrc;
    },

    hasProfitableTrade: function (actor) {
      if (!actor) return false;
      if (LS.State.getCargoUsed(actor) > 0) return true;
      if (this.evaluateBestBuyPlan(actor)) return true;
      if (actor.roleTag === "四方行商" || actor.jobId === "merchant_run" || actor.jobId === "auto_merchant") {
        return !!this.evaluateBestRemoteSource(actor);
      }
      return false;
    },

    runAutoMerchantStep: function (actor) {
      return this.runAutoTradeStep(actor);
    },

    runAutoTradeStep: function (actor) {
      var self = this;
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      var inMarket = t.hasMarket && actor.z === 0;
      var isCaravan = (actor.roleTag === "四方行商" || actor.jobId === "auto_merchant");
      if (!actor.isPlayer && isCaravan) actor.lodging = "inn";
      var cartMeta = LS.Data.getCartMeta(actor.cartId || "cart_none");
      var dailyTravelCost = LS.World.calcLodgingCost(isCaravan ? "inn" : (actor.lodging || "inn"), actor.x, actor.y, true) + (cartMeta ? cartMeta.upkeepWen : 0);

      if (LS.State.getCargoUsed(actor) > 0) {
        var cargoIds = Object.keys(actor.cargo);
        var mainGid = cargoIds[0];
        var entry = actor.cargo[mainGid];

        var bestDest = null;
        for (var cx = -6; cx <= 6; cx++) {
          for (var cy = -6; cy <= 6; cy++) {
            if (!LS.World.getTerrainAt(cx, cy, 0).hasMarket) continue;
            var dist = Math.max(Math.abs(cx - actor.x), Math.abs(cy - actor.y));
            var simS = self.simulateSell(cx, cy, mainGid, entry.qty);
            var toll = (dist > 0 && cx === 0 && cy === 0 && actor.factionId !== "gov_luozhou") ? (15 + entry.qty * 8) : 0;
            var netVal = simS.totalRev - dist * dailyTravelCost - toll;
            if (!bestDest || netVal > bestDest.netVal) {
              bestDest = { x: cx, y: cy, dist: dist, netVal: netVal, rawRev: simS.totalRev };
            }
          }
        }

        if (inMarket) {
          var localRev = self.simulateSell(actor.x, actor.y, mainGid, entry.qty).totalRev;
          var costBasis = entry.qty * (entry.avgCost || 0);
          if (entry.avgCost === 0 || !bestDest || (bestDest.x === actor.x && bestDest.y === actor.y) ||
              bestDest.netVal <= localRev + 20 || localRev >= costBasis * 1.18) {
            self.sellAllGoods(actor, !actor.isPlayer);
            return true;
          }
        }

        if (bestDest && (bestDest.x !== actor.x || bestDest.y !== actor.y || actor.z !== 0)) {
          LS.World.moveToward(actor, bestDest.x, bestDest.y, 0);
          return true;
        }
        if (inMarket) {
          self.sellAllGoods(actor, !actor.isPlayer);
          return true;
        }
      }

      if (inMarket) {
        var plan = this.evaluateBestBuyPlan(actor);
        if (plan && this.buyGood(actor, plan.goodId, plan.qty, !actor.isPlayer)) {
          return true;
        }
      }

      if (actor.stamina >= 12 && (actor.roleTag === "四方行商" || actor.jobId === "merchant_run" || actor.jobId === "auto_merchant")) {
        var remoteSrc = this.evaluateBestRemoteSource(actor);
        if (remoteSrc) {
          actor.merchantTargetSrc = { x: remoteSrc.sx, y: remoteSrc.sy, goodId: remoteSrc.goodId };
          LS.World.moveToward(actor, remoteSrc.sx, remoteSrc.sy, 0);
          if (actor.isPlayer && LS.State.current.tick % 3 === 0) {
            var rgMeta = LS.Data.getGoodMeta(remoteSrc.goodId);
            LS.State.addLog("normal", "【寻源进货】本地无可套利特产，你驱车赶赴 (" + remoteSrc.sx + "," + remoteSrc.sy + ") 准备收购低价【" + (rgMeta ? rgMeta.name : "货殖") + "】。");
          }
          return true;
        }
      }

      if (inMarket && actor.isPlayer && (actor.jobId === "merchant_run" || actor.jobId === "auto_merchant") && LS.State.current.tick % 4 === 0) {
        LS.State.addLog("normal", "【商路平抑】眼下四方市集货殖库存充裕，差价不足抵扣车马食宿与商税，今日暂歇跑商改做本地活计。");
      }
      return false;
    },

    // v2.1.0 四方行商每日步进 1 格（修复旧版 4 日挪 1 格导致的 60 天天价路费断链）
    stepMerchantDailyTravel: function (npc) {
      if (!npc || !npc.alive || npc.isPlayer || npc.prison || npc.cangue || (npc.cangueDays || 0) > 0) return false;
      if ((npc.stamina || 0) < 12) return false;
      if (LS.State.getCargoUsed(npc) > 0) {
        npc.merchantTargetSrc = null;
        return this.runAutoTradeStep(npc);
      }
      if (npc.merchantTargetSrc) {
        if (npc.x === npc.merchantTargetSrc.x && npc.y === npc.merchantTargetSrc.y && npc.z === 0) {
          npc.merchantTargetSrc = null;
          return this.runAutoTradeStep(npc);
        }
        return LS.World.moveToward(npc, npc.merchantTargetSrc.x, npc.merchantTargetSrc.y, 0);
      }
      return false;
    }
  });
})(window.LS = window.LS || {});
