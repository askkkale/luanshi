(function (LS) {
  "use strict";

  LS.World = LS.World || {};
  LS.Events = LS.Events || {};

  // 1. v2.1.3 五大商埠物理库存供需与「民户规模 + 四季波动」弹性价格引擎（彻底消灭 80 野市集与常数锁死）
  LS.extend(LS.World, {
    getMarketHubCoords: function () {
      var list = [];
      var keys = LS.Data.MARKET_HUBS || ["0,0", "4,3", "3,-3", "-4,4", "2,0"];
      for (var i = 0; i < keys.length; i++) {
        var parts = keys[i].split(",");
        list.push({ x: Number(parts[0]), y: Number(parts[1]), key: keys[i] });
      }
      return list;
    },

    isGoodOriginAt: function (x, y, gMeta) {
      if (!gMeta) return false;
      var coordKey = x + "," + y;
      return !!(gMeta.originCoords && gMeta.originCoords.indexOf(coordKey) !== -1);
    },

    getCityPopScale: function (x, y) {
      var key = x + "," + y;
      var lm = LS.Data.LANDMARKS && LS.Data.LANDMARKS[key];
      var baseH = (lm && lm.baseHouseholds) ? lm.baseHouseholds : 320;
      var nd = this.getSparseNode(x, y, 0, false);
      var curH = (nd && nd.households !== undefined) ? nd.households : baseH;
      return LS.State.clamp(curH / 420, 0.52, 2.35);
    },

    getTargetStock: function (x, y, goodId) {
      var gMeta = LS.Data.getGoodMeta(goodId);
      var popScale = this.getCityPopScale(x, y);
      if (this.isGoodOriginAt(x, y, gMeta)) {
        return Math.round(58 + 26 * popScale);
      }
      return Math.round(30 + 28 * popScale);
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
      if (!this.isMarketHubAt(x, y)) {
        var near = this.findNearestMarket(x, y);
        x = near.x;
        y = near.y;
      }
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
          var ratio = (dis && g.spikeDis.indexOf(dis.id) !== -1) ? 0.28 : (isOrig ? 1.28 : 0.78);
          var jitter = (self.coordHash(x + g.baseWen, y, 13) % 9) - 4;
          node.marketStock[g.id] = LS.State.clamp(Math.round(target * ratio + jitter), 2, Math.round(target * 2.2));
        }
      });
      return node;
    },

    findNearestMarket: function (x, y) {
      if (this.isMarketHubAt(x, y)) {
        return { x: x, y: y, dist: 0 };
      }
      var hubs = this.getMarketHubCoords();
      var best = { x: 0, y: 0, dist: 999 };
      for (var i = 0; i < hubs.length; i++) {
        var h = hubs[i];
        var d = Math.abs(h.x - x) + Math.abs(h.y - y);
        if (d < best.dist) {
          best = { x: h.x, y: h.y, dist: d };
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
      var hubs = this.getMarketHubCoords();
      var season = this.getSeason();

      for (var hi = 0; hi < hubs.length; hi++) {
        var cx = hubs[hi].x;
        var cy = hubs[hi].y;
        var nd = this.ensureMarketNode(cx, cy);
        var dis = this.getDisasterAt(cx, cy);
        var popScale = this.getCityPopScale(cx, cy);

        LS.Data.GOODS.forEach(function (g) {
          var target = Math.max(1, self.getTargetStock(cx, cy, g.id));
          var cur = Number(nd.marketStock[g.id]);
          if (isNaN(cur)) cur = target;
          var R = cur / target;
          var isOrig = self.isGoodOriginAt(cx, cy, g);
          var prod, cons;

          var seasonProdM = 1.0;
          var seasonConsM = 1.0;
          if (g.id === "g_grain") {
            if (season === "秋") seasonProdM = 1.32;
            else if (season === "冬") { seasonProdM = 0.82; seasonConsM = 1.12; }
          } else if (g.id === "g_fur" || g.id === "g_liquor") {
            if (season === "冬") seasonConsM = 1.34;
            else if (season === "夏" && g.id === "g_fur") seasonConsM = 0.78;
          } else if (g.id === "g_herb") {
            if (season === "春" || season === "夏") seasonConsM = 1.22;
            if (season === "夏") seasonProdM = 1.15;
          } else if (g.id === "g_salt" && season === "冬") {
            seasonConsM = 1.15;
          }

          if (isOrig) {
            prod = (2.45 - LS.State.clamp((R - 1.22) * 3.8, 0, 1.85)) * seasonProdM;
            cons = (0.38 + 0.32 * popScale) * seasonConsM;
          } else {
            var isStapleGrain = (g.id === "g_grain");
            var scaleBase = isStapleGrain ? (0.42 + 0.38 * popScale) : (0.32 + 0.16 * popScale);
            var ruralCap = isStapleGrain ? (1.05 + 0.62 * popScale) : (1.15 + 0.45 * popScale);
            var eqR = isStapleGrain ? 0.96 : 0.88;
            var ruralSupply = LS.State.clamp(
              (eqR - R) * (1.55 + 0.55 * popScale) + (R < 0.68 ? (0.68 - R) * (2.2 + 0.6 * popScale) : 0),
              0,
              ruralCap
            );
            prod = (scaleBase + ruralSupply) * seasonProdM;
            cons = (0.68 + 0.66 * popScale) * seasonConsM;
          }

          if (dis) {
            if (dis.id === "famine" && g.id === "g_grain") {
              prod = 0;
              cons *= 1.85;
            } else if (dis.id === "war" && (g.id === "g_iron" || g.id === "g_herb")) {
              prod *= 0.5;
              cons *= 1.8;
            } else if (dis.id === "plague" && g.id === "g_herb") {
              prod *= 0.5;
              cons *= 2.0;
            } else if (dis.id === "blizzard" && (g.id === "g_fur" || g.id === "g_liquor" || g.id === "g_salt")) {
              prod *= 0.65;
              cons *= 1.65;
            }
          }

          var next = LS.State.clamp(cur + prod - cons, 0, target * 2.2);
          nd.marketStock[g.id] = Math.round(next * 100) / 100;
        });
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
        } else if (mult <= 0.78) {
          tag = isOrig ? "产地丰盈" : "货满价平";
          tagCls = "tag-green";
        } else if (isOrig) {
          tag = "本埠特产";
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

  // 2. 四方商行逐件滑点买卖、车马钱庄银票与五大商埠跑商 AI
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
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "此处并非五大商埠大宗商行，无法进购货殖。");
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
        if (actor.isPlayer && !silent) LS.State.addLog("normal", "须前往五大商埠（洛州/万金/南津/朔风/赤砂）商行方可抛售大宗货物。");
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

    // v2.1.6 逐担边际最优批量寻优 q* ∈ [1, freeCap]：在边际进价+单担路税 >= 边际售价前自动截断，根治大骡车/重车巨贾满仓滑点停摆
    calcOptimalMarginalBatch: function (sx, sy, dx, dy, gMeta, freeCap, spendable, chargeUnitToll) {
      if (!gMeta || freeCap <= 0 || spendable < 30) return null;
      var srcNd = LS.World.ensureMarketNode(sx, sy);
      var dstNd = LS.World.ensureMarketNode(dx, dy);
      var srcTarget = LS.World.getTargetStock(sx, sy, gMeta.id);
      var dstTarget = LS.World.getTargetStock(dx, dy, gMeta.id);
      var simSrc = Number(srcNd.marketStock[gMeta.id]) || 0;
      var simDst = Number(dstNd.marketStock[gMeta.id]) || 0;
      var maxQty = Math.min(Math.round(freeCap), Math.floor(simSrc));
      if (maxQty <= 0) return null;

      var unitToll = chargeUnitToll ? 8 : 0;
      var cumCost = 0;
      var cumRev = 0;
      var bestQty = 0;
      var bestCost = 0;
      var bestRev = 0;
      var bestGross = -999999;

      for (var k = 1; k <= maxQty; k++) {
        var uBuy = LS.World.calcUnitBuyWen(gMeta, simSrc, srcTarget);
        if (cumCost + uBuy > spendable) break;
        var uSell = LS.World.calcUnitSellWen(gMeta, simDst, dstTarget);
        var marg = uSell - uBuy - unitToll;
        if (marg <= 2) break;
        cumCost += uBuy;
        cumRev += uSell;
        simSrc = Math.max(0, simSrc - 1);
        simDst = Math.min(dstTarget * 2.2, simDst + 1);
        var gross = cumRev - cumCost - k * unitToll;
        if (gross > bestGross) {
          bestGross = gross;
          bestQty = k;
          bestCost = cumCost;
          bestRev = cumRev;
        }
      }
      if (bestQty <= 0) return null;
      return { qty: bestQty, totalCost: bestCost, totalRev: bestRev, grossSpread: bestGross };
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
      var hubs = LS.World.getMarketHubCoords();
      var bestPlan = null;

      LS.Data.GOODS.forEach(function (g) {
        for (var hi = 0; hi < hubs.length; hi++) {
          var cx = hubs[hi].x;
          var cy = hubs[hi].y;
          if (cx === actor.x && cy === actor.y) continue;
          var payLzToll = (cx === 0 && cy === 0 && actor.factionId !== "gov_luozhou");
          var batch = self.calcOptimalMarginalBatch(actor.x, actor.y, cx, cy, g, freeCap, spendable, payLzToll);
          if (!batch) continue;
          var dist = Math.max(Math.abs(cx - actor.x), Math.abs(cy - actor.y));
          var baseToll = payLzToll ? 15 : 0;
          var wantedRisk = (cx === 0 && cy === 0 && LS.World.shouldAvoidLuozhouSurface && LS.World.shouldAvoidLuozhouSurface(actor))
            ? (1500 + (actor.bounty || 0) * 350)
            : 0;
          var fixedExpense = Math.ceil(dist * 1.15) * dailyTravelCost + baseToll + wantedRisk;
          var netProfit = batch.grossSpread - fixedExpense;
          var minWorth = Math.max(22, batch.qty * 4);

          if (netProfit >= minWorth && (!bestPlan || netProfit > bestPlan.netProfit)) {
            bestPlan = {
              goodId: g.id,
              qty: batch.qty,
              destX: cx,
              destY: cy,
              netProfit: netProfit
            };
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
      var hubs = LS.World.getMarketHubCoords();
      var bestSrc = null;

      for (var si = 0; si < hubs.length; si++) {
        var sx = hubs[si].x;
        var sy = hubs[si].y;
        if (sx === actor.x && sy === actor.y && actor.z === 0) continue;
        var distToSrc = Math.max(Math.abs(sx - actor.x), Math.abs(sy - actor.y));
        var srcWantedRisk = (sx === 0 && sy === 0 && LS.World.shouldAvoidLuozhouSurface && LS.World.shouldAvoidLuozhouSurface(actor))
          ? (1500 + (actor.bounty || 0) * 350)
          : 0;
        LS.Data.GOODS.forEach(function (g) {
          for (var di = 0; di < hubs.length; di++) {
            var dx = hubs[di].x;
            var dy = hubs[di].y;
            if (dx === sx && dy === sy) continue;
            var payLzToll = (dx === 0 && dy === 0 && actor.factionId !== "gov_luozhou");
            var batch = self.calcOptimalMarginalBatch(sx, sy, dx, dy, g, freeCap, spendable, payLzToll);
            if (!batch) continue;
            var distSell = Math.max(Math.abs(dx - sx), Math.abs(dy - sy));
            var baseToll = payLzToll ? 15 : 0;
            var dstWantedRisk = (dx === 0 && dy === 0 && LS.World.shouldAvoidLuozhouSurface && LS.World.shouldAvoidLuozhouSurface(actor))
              ? (1500 + (actor.bounty || 0) * 350)
              : 0;
            var fixedTripCost = Math.ceil((distToSrc + distSell) * 1.12) * dailyTravelCost + baseToll + srcWantedRisk + dstWantedRisk;
            var netProfit = batch.grossSpread - fixedTripCost;
            var grainBonus = (g.id === "g_grain" && LS.World.getLocalGrainMult(dx, dy) >= 1.32) ? 65 : 0;
            var score = netProfit + grainBonus;
            if (netProfit >= Math.max(20, batch.qty * 4) && (!bestSrc || score > bestSrc.score)) {
              bestSrc = { sx: sx, sy: sy, goodId: g.id, qty: batch.qty, destX: dx, destY: dy, netProfit: netProfit, score: score };
            }
          }
        });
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
      var hubs = LS.World.getMarketHubCoords();

      if (LS.State.getCargoUsed(actor) > 0) {
        var cargoIds = Object.keys(actor.cargo);
        var mainGid = cargoIds[0];
        var entry = actor.cargo[mainGid];

        var bestDest = null;
        for (var hi = 0; hi < hubs.length; hi++) {
          var cx = hubs[hi].x;
          var cy = hubs[hi].y;
          var dist = Math.max(Math.abs(cx - actor.x), Math.abs(cy - actor.y));
          var simS = self.simulateSell(cx, cy, mainGid, entry.qty);
          var toll = (dist > 0 && cx === 0 && cy === 0 && actor.factionId !== "gov_luozhou") ? (15 + entry.qty * 8) : 0;
          var wRisk = (dist > 0 && cx === 0 && cy === 0 && LS.World.shouldAvoidLuozhouSurface && LS.World.shouldAvoidLuozhouSurface(actor))
            ? (1500 + (actor.bounty || 0) * 350)
            : 0;
          var netVal = simS.totalRev - dist * dailyTravelCost - toll - wRisk;
          if (!bestDest || netVal > bestDest.netVal) {
            bestDest = { x: cx, y: cy, dist: dist, netVal: netVal, rawRev: simS.totalRev };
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
        LS.State.addLog("normal", "【商路平抑】眼下五大商埠货殖库存充裕，差价不足抵扣车马食宿与商税，今日暂歇跑商改做本地活计。");
      }
      return false;
    },

    stepMerchantDailyTravel: function (npc) {
      if (!npc || !npc.alive || npc.isPlayer || npc.prison || npc.cangue || (npc.cangueDays || 0) > 0) return false;
      if ((npc.stamina || 0) < 12) return false;
      if (LS.State.getCargoUsed(npc) > 0) {
        npc.merchantTargetSrc = null;
        return this.runAutoTradeStep(npc);
      }
      if (npc.merchantTargetSrc) {
        if (!LS.World.isMarketHubAt(npc.merchantTargetSrc.x, npc.merchantTargetSrc.y)) {
          npc.merchantTargetSrc = null;
          return this.runAutoTradeStep(npc);
        }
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
