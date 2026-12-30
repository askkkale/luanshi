(function (LS) {
  "use strict";

  // ===========================================================================
  // EA v2.2.1 27 处实体产业红契双向流转系统（自 industry.js 无损拆出并扩展）
  // 包含：官牙空契认购、向在位东家连续议价盘入、82% 折价急售官牙、东家委托送拍、困顿 NPC 卖铺自救与身后承继
  // ===========================================================================
  LS.Industry = LS.Industry || {};

  LS.extend(LS.Industry, {
    buyDeed: function (actor, indId) {
      var ind = this.getIndustryById(indId);
      if (!actor || !actor.alive || !ind) return false;
      if (actor.x !== ind.x || actor.y !== ind.y || actor.z !== 0) {
        if (actor.isPlayer) LS.State.addLog("normal", "置办产业地契须亲赴 (" + ind.x + "," + ind.y + ",0) " + ind.cityName + " 官牙立契过户。");
        return false;
      }
      if (ind.ownerId) {
        return this.buyOwnedDeed(actor, indId);
      }
      if (ind.inAuction) {
        if (actor.isPlayer) {
          LS.State.addLog("normal", "【" + ind.name + "】正由官牙移交【奇珍拍卖会】公开竞拍，请赴拍卖席举牌竞夺！");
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
      this._emitPeerIndustryEcho(actor, ind);
      if (actor.isPlayer) {
        LS.State.addLog(
          "important",
          "【置契当东家】你斥资 " + LS.State.fmtWen(costWen) + " 自官牙盘下" + ind.cityName + "【" + ind.name +
          "】地契！东家不占日常精力，铺面每晚自动汇入净利（当前行情约 " + LS.State.fmtWen(estNet) + "/日）" +
          (ind.type === "smithy" ? "，且可在自家铁坊免租炉费亲手锻打高品兵甲" : "") + "！"
        );
      }
      return true;
    },

    _emitPeerIndustryEcho: function (actor, ind) {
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
    },

    // v2.2.1 计算向在位东家协议盘入有主红契的实时转让底价
    calcOwnerDeedAskPrice: function (ind, buyer) {
      if (!ind || !ind.ownerId || ind.inAuction) return { ok: false, askWen: 0, reason: "非有主在营铺面" };
      var owner = LS.State.findActor(ind.ownerId);
      if (!owner || !owner.alive) return { ok: false, askWen: 0, reason: "原东家不在人世" };
      if (buyer && owner.id === buyer.id) return { ok: false, askWen: 0, reason: "已是自家产业" };

      var baseWen = (ind.deedPriceTaels || 35) * 1000;
      var div = this.calcEstateDailyNetWen(ind);
      var netMult = LS.State.clamp(div.netWen / Math.max(95, ind.baseDailyWen || 140), 0.80, 1.50);
      var oProf = (LS.Events && LS.Events.getPersonalityProfile)
        ? LS.Events.getPersonalityProfile(owner)
        : { greedBias: 1.0, orderBias: 1.0 };
      var greedMult = 0.96 + 0.28 * (oProf.greedBias || 1.0);

      var oCash = LS.State.getTotalWen(owner);
      var oWound = LS.State.totalWounds(owner).sum;
      var inDistress = !!owner.prison || (owner.starveDays || 0) >= 2 || (oWound >= 55 && oCash < 1800) || oCash < 450;
      var distressMult = inDistress ? 0.78 : (oCash < 3200 ? 0.92 : 1.08);

      var relMult = 1.05;
      if (buyer) {
        var rl = LS.State.getRel(owner, buyer.id, buyer.name);
        if ((rl.hatred || 0) >= 45 && (rl.fear || 0) < 38) {
          return { ok: false, askWen: 0, owner: owner, reason: "东家【" + owner.name + "】与你结有深仇，断不肯将字号卖予你" };
        }
        relMult = LS.State.clamp(
          1.06 - (rl.favor || 0) * 0.0022 - (rl.grace || 0) * 0.0026 - (rl.fear || 0) * 0.0030 + (rl.hatred || 0) * 0.0040,
          0.76,
          1.42
        );
      }
      var askWen = Math.max(Math.round(baseWen * 0.72), Math.round((baseWen * netMult * greedMult * distressMult * relMult) / 100) * 100);
      return { ok: true, askWen: askWen, owner: owner, inDistress: inDistress, reason: "" };
    },

    buyOwnedDeed: function (buyer, indId) {
      var ind = this.getIndustryById(indId);
      if (!buyer || !buyer.alive || !ind || !ind.ownerId || ind.inAuction) return false;
      if (buyer.x !== ind.x || buyer.y !== ind.y || buyer.z !== 0) {
        if (buyer.isPlayer) LS.State.addLog("normal", "协议盘入有主铺面须亲赴 (" + ind.x + "," + ind.y + ",0) " + ind.cityName + " 与东家牙行立契交割。");
        return false;
      }
      if ((buyer.bounty || 0) >= 10) {
        if (buyer.isPlayer) LS.State.addLog("normal", "你身背重案海捕文书，官牙岂敢为你办理红契过户！");
        return false;
      }
      var quote = this.calcOwnerDeedAskPrice(ind, buyer);
      if (!quote.ok || !quote.owner) {
        if (buyer.isPlayer) LS.State.addLog("normal", "【议价未成】" + (quote.reason || "东家暂不愿割爱此铺") + "。");
        return false;
      }
      var seller = quote.owner;
      var priceWen = quote.askWen;
      if (!LS.State.payWen(buyer, priceWen, true)) {
        if (buyer.isPlayer) {
          LS.State.addLog("normal", "东家【" + seller.name + "】开价 " + LS.State.fmtWen(priceWen) + " 方愿出让【" + ind.name + "】红契（支持直扣银票），你的资财不足。");
        }
        return false;
      }

      var taxWen = Math.round(priceWen * 0.05);
      var sellerNet = priceWen - taxWen;
      var gov = LS.State.getFaction("gov_luozhou");
      if (gov && taxWen > 0) LS.State.addFactionWen(gov, taxWen);
      if (seller.prison || sellerNet >= 8000) {
        seller.bankWen = (seller.bankWen || 0) + sellerNet;
      } else {
        LS.State.addWen(seller, sellerNet);
      }

      if (Array.isArray(seller.estates)) {
        seller.estates = seller.estates.filter(function (eid) { return eid !== ind.id; });
      }
      if (buyer.jobSlotId === ind.id) {
        this.resignStaff(buyer, true);
      }
      ind.ownerId = buyer.id;
      ind.ownerName = buyer.name;
      if (!Array.isArray(buyer.estates)) buyer.estates = [];
      if (buyer.estates.indexOf(ind.id) === -1) buyer.estates.push(ind.id);
      seller.occupationId = this.deriveNpcOccupation(seller);
      buyer.occupationId = this.deriveNpcOccupation(buyer);

      LS.State.adjustRel(seller, buyer, { favor: quote.inDistress ? 10 : 4, grace: quote.inDistress ? 6 : 0 }, null, { note: "出价盘受名下铺面红契" });
      LS.State.recordLife(buyer, "斥资" + LS.State.fmtWen(priceWen) + "自【" + seller.name + "】手中盘下" + ind.cityName + "【" + ind.name + "】红契", { social: 4 }, true);
      LS.State.recordLife(seller, "以" + LS.State.fmtWen(priceWen) + "将" + ind.cityName + "【" + ind.name + "】红契转让予【" + buyer.name + "】", null, false);
      if (LS.State.pushRumor) {
        LS.State.pushRumor(ind.cityKey, "坊间传闻：【" + buyer.name + "】出资 " + LS.State.fmtWen(priceWen) + " 从【" + seller.name + "】手中盘下了" + ind.cityName + "【" + ind.name + "】红契，原班伙计留用易主经营！", "industry");
      }
      if (buyer.isPlayer || seller.isPlayer) {
        LS.State.addLog(
          "important",
          "【红契易主过户】【" + buyer.name + "】付清 " + LS.State.fmtWen(priceWen) + "（官牙抽 5% 契税，【" + seller.name +
          "】实入 " + LS.State.fmtWen(sellerNet) + "），正式接掌" + ind.cityName + "【" + ind.name + "】红契（在岗五岗班底原班留任）！"
        );
      }
      return true;
    },

    // 东家主动折价 82% 急售官牙即刻回笼银票（玩家与困顿 NPC 同权）
    sellDeedToBroker: function (owner, indId, silent, distressReason) {
      var ind = this.getIndustryById(indId);
      if (!owner || !owner.alive || !ind || ind.ownerId !== owner.id || ind.inAuction) return false;
      if (!silent && !owner.prison && (owner.x !== ind.x || owner.y !== ind.y || owner.z !== 0)) {
        if (owner.isPlayer) LS.State.addLog("normal", "折价退契须亲赴 " + ind.cityName + " 官府牙行柜上画押交割。");
        return false;
      }
      var prosp = LS.State.clamp(this.getCityProsperityMult(ind.x, ind.y), 0.82, 1.15);
      var payoutWen = Math.round((ind.deedPriceTaels || 32) * 1000 * 0.82 * prosp);
      ind.ownerId = null;
      ind.ownerName = "官府牙行";
      ind.inAuction = false;
      if (Array.isArray(owner.estates)) {
        owner.estates = owner.estates.filter(function (eid) { return eid !== ind.id; });
      }
      if (owner.prison || payoutWen >= 6000) {
        owner.bankWen = (owner.bankWen || 0) + payoutWen;
      } else {
        LS.State.addWen(owner, payoutWen);
      }
      owner.occupationId = this.deriveNpcOccupation(owner);

      var whyStr = distressReason ? ("因「" + distressReason + "」") : "";
      LS.State.recordLife(owner, whyStr + "将" + ind.cityName + "【" + ind.name + "】红契折价售回官牙，得银" + LS.State.fmtWen(payoutWen), null, true);
      if (LS.State.pushRumor) {
        LS.State.pushRumor(ind.cityKey, "传闻东家【" + owner.name + "】" + (distressReason ? "急需现银周转，" : "") + "已将" + ind.cityName + "【" + ind.name + "】红契折价退售官牙挂牌！", "industry");
      }
      if (owner.isPlayer && !silent) {
        LS.State.addLog("important", "【红契急售回款】你将" + ind.cityName + "【" + ind.name + "】红契按八二折急售予官府牙行，当场回笼银票 " + LS.State.fmtWen(payoutWen) + "！");
      }
      return true;
    },

    // 东家主动将名下铺面红契委托送交奇珍雅拍竞价变现
    consignDeedToAuction: function (owner, indId) {
      var s = LS.State.current;
      var ind = this.getIndustryById(indId);
      if (!s || !owner || !owner.alive || !ind || ind.ownerId !== owner.id || ind.inAuction) return false;
      var t = LS.World.getTerrainAt(owner.x, owner.y, owner.z);
      if (!t.hasMarket || owner.z !== 0) {
        if (owner.isPlayer) LS.State.addLog("normal", "须在五大商埠商行方可委托上拍名下铺面红契。");
        return false;
      }
      var startW = Math.round((ind.deedPriceTaels || 35) * 1000 * 0.85);
      var deedLot = {
        id: "lot_odeed_" + s.tick + "_" + ind.id,
        kind: "deed",
        refId: ind.id,
        isBlackOnly: false,
        name: "寄拍红契【" + ind.cityName + "·" + ind.name + "】",
        originDesc: "现任东家【" + owner.name + "】公开挂牌出让之在营字号红契",
        startWen: startW,
        bidWen: startW,
        stepWen: Math.max(800, Math.round(startW * 0.12)),
        bidderId: null,
        bidderName: "暂无举牌",
        sellerId: owner.id,
        sellerName: owner.name
      };
      ind.ownerId = null;
      ind.ownerName = "东家委托雅拍";
      ind.inAuction = true;
      if (Array.isArray(owner.estates)) {
        owner.estates = owner.estates.filter(function (eid) { return eid !== ind.id; });
      }
      owner.occupationId = this.deriveNpcOccupation(owner);

      if (s.auction && !s.auction.isBlack && s.auction.lots.length < 6) {
        s.auction.lots.push(deedLot);
      } else {
        if (!Array.isArray(s.seizedMarketPool)) s.seizedMarketPool = [];
        s.seizedMarketPool.unshift(deedLot);
      }
      if (owner.isPlayer) {
        LS.State.addLog("important", "【红契送拍】你已将【" + ind.cityName + "·" + ind.name + "】红契送交四方商行雅拍（起拍价 " + LS.State.fmtWen(startW) + "，落槌扣 8% 佣金入银票，流拍则原契退回）。");
      }
      return true;
    },

    tryNpcDistressSellDeed: function (actor, needWen, reason) {
      if (!actor || actor.isPlayer || !actor.alive || !Array.isArray(actor.estates) || !actor.estates.length) return false;
      if (LS.State.getTotalWen(actor) >= (needWen || 1500)) return true;
      var cands = actor.estates.map(function (eid) { return LS.Industry.getIndustryById(eid); }).filter(Boolean);
      if (!cands.length) return false;
      cands.sort(function (a, b) { return (a.deedPriceTaels || 30) - (b.deedPriceTaels || 30); });
      return this.sellDeedToBroker(actor, cands[0].id, true, reason || "囊中困顿变卖产业救急");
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
      var cityInds = this.getIndustriesAt(actor.x, actor.y);
      var cityVacant = cityInds.filter(function (ind) { return !ind.ownerId && !ind.inAuction; });
      var allVacant = allInds.filter(function (ind) { return !ind.ownerId && !ind.inAuction; });

      var pool = [];
      var self = this;
      if (allVacant.length > 2 && cityVacant.length > (cityInds.length >= 5 ? 1 : 0)) {
        cityVacant.forEach(function (ind) {
          var costW = (ind.deedPriceTaels || 35) * 1000;
          if (totalW < costW + 15000) return;
          var fit = 1.0;
          if (ind.type === "clinic" && actor.skills.yishu.lv >= 45) fit = 2.6;
          else if (ind.type === "smithy" && actor.skills.duanzao.lv >= 45) fit = 2.6;
          else if (ind.type === "pawn" && actor.skills.jianshang && actor.skills.jianshang.lv >= 42) fit = 2.5;
          else if (ind.type === "escort" && LS.Combat.calcPower(actor) >= 135) fit = 2.4;
          else if ((ind.type === "tavern" || ind.type === "trade_depot" || ind.type === "farm") && actor.skills.shangjia.lv >= 35) fit = 1.8;
          pool.push({ ind: ind, owned: false, w: 12 * fit });
        });
      }
      // 巨富 NPC 遇到同城陷入重度困顿的 NPC 东家时，亦按连续概率协议盘入其有主铺面（不强抢玩家名下地产）
      if (totalW >= 58000) {
        cityInds.forEach(function (ind) {
          if (!ind.ownerId || ind.inAuction) return;
          var ow = LS.State.findActor(ind.ownerId);
          if (!ow || ow.isPlayer || ow.id === actor.id) return;
          var q = self.calcOwnerDeedAskPrice(ind, actor);
          if (q.ok && q.inDistress && totalW >= q.askWen + 18000) {
            pool.push({ ind: ind, owned: true, w: 8 });
          }
        });
      }
      if (!pool.length) return false;
      var picked = (LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(pool) : pool[0];
      if (!picked || !picked.ind) return false;
      return picked.owned ? this.buyOwnedDeed(actor, picked.ind.id) : this.buyDeed(actor, picked.ind.id);
    },

    confiscateOrTransferEstates: function (actor, partyHeir, reason) {
      return this.transferEstatesOnDeath(actor, partyHeir, reason);
    }
  });
})(window.LS = window.LS || {});
