(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};
  LS.Events.Auction = LS.Events.Auction || {};

  // =========================================================================
  // 洛州四方奇珍拍卖会 & 暗渠鬼市暗拍（v2.1.3 废除无主凭空刷百炼武器，接入真实名匠寄拍与神兵出世）
  // =========================================================================
  LS.extend(LS.Events.Auction, {
    openNewSession: function (isBlack, silent) {
      var s = LS.State.current;
      if (!s) return;
      var dark = isBlack !== undefined ? !!isBlack : (s.month % 2 === 0 && Math.random() < 0.35);
      var hostCities = dark
        ? [{ x: 0, y: 0, z: -1, title: "洛州暗渠·鬼市暗拍" }, { x: 4, y: 3, z: 0, title: "万金总号·秘宝夜拍" }]
        : [{ x: 0, y: 0, z: 0, title: "洛州镇守府·官牙雅拍" }, { x: 4, y: 3, z: 0, title: "万金总号·万商雅拍" }, { x: 3, y: -3, z: 0, title: "南津盐渡·江淮商拍" }];
      var venue = LS.State.pick(hostCities);
      if (venue.z < 0) {
        var un = LS.World.getSparseNode(venue.x, venue.y, venue.z, true);
        un.unlockedZ = true;
      }

      var lots = [];
      var seq = 1;

      // 1. 优先装载真实产出的神兵出世拍品、无主充公铺面红契、或州狱证物房贪墨赃物
      if (Array.isArray(s.seizedMarketPool) && s.seizedMarketPool.length > 0) {
        var remainPool = [];
        for (var pi = 0; pi < s.seizedMarketPool.length; pi++) {
          var sLot = s.seizedMarketPool[pi];
          var matchVenue = dark ? !!sLot.isBlackOnly : !sLot.isBlackOnly;
          if (matchVenue && lots.length < 4) {
            lots.push(sLot);
          } else {
            remainPool.push(sLot);
          }
        }
        s.seizedMarketPool = remainPool;
      }

      // 2. 商行/鬼市常规征集秘谱（v2.1.6_5 严守因果守恒：绝不凭空刷出本土现存在世山门/官府<=5品不传秘籍、少林度牒秘传或三品绝学；若待拍库已有真实流出秘卷则不再叠刷）
      var hasManualLotAlready = lots.some(function (l) { return l.kind === "manual"; });
      if (!hasManualLotAlready) {
        var highManuals = LS.Data.MANUALS.filter(function (m) {
          if (m.grade < 4 || m.grade > 6) return false;
          if (LS.State.isProtectedLocalSectManual && LS.State.isProtectedLocalSectManual(m)) return false;
          if (dark) {
            return !!(m.evil || m.grade <= 5 || (m.factionId && !LS.State.getFaction(m.factionId)));
          }
          return !m.evil;
        });
        if (highManuals.length > 0) {
          var mWeightPool = highManuals.map(function (m) {
            var gw = m.grade === 6 ? 48 : (m.grade === 5 ? 24 : 8);
            return { item: m, w: gw };
          });
          var mPickedObj = (LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(mWeightPool) : mWeightPool[0];
          var mPick = mPickedObj ? mPickedObj.item : highManuals[0];
          var mStart = Math.round(mPick.price * 0.55);
          var isOutsideM = !!(mPick.factionId && !LS.State.getFaction(mPick.factionId));
          lots.push({
            id: "lot_" + s.tick + "_" + (seq++),
            kind: "manual",
            refId: mPick.id,
            name: "《" + mPick.name + "》" + (isOutsideM ? "流落孤本" : "旧藏善本"),
            originDesc: dark
              ? (mPick.evil ? "外州异客流落黑市之违禁诡道秘谱" : "过境游侠典当黑市之外州流落抄本")
              : (isOutsideM ? "四方行商自外州搜罗入洛之流落秘谱" : "退隐武人典当商行之坊间旧藏善本"),
            startWen: mStart,
            bidWen: mStart,
            stepWen: Math.max(500, Math.round(mStart * 0.15)),
            bidderId: null,
            bidderName: "暂无举牌",
            sellerId: null,
            sellerName: dark ? "鬼市书侩" : "商行征集"
          });
        }
      }

      // 3. 兵甲席位：v2.1.5 压低频次至 30%、须在世三阶以上良匠（duanzao >= 72）实付 1600文 炉料成本，且严格封顶底胚锻造上限
      var hasWeaponLotAlready = lots.some(function (l) { return l.kind === "weapon"; });
      if (!hasWeaponLotAlready && lots.length < 5) {
        var realSmiths = (s.npcs || []).filter(function (n) {
          return n && n.alive && !n.prison && !LS.State.isChild(n) &&
            n.skills && n.skills.duanzao && n.skills.duanzao.lv >= 72 &&
            LS.State.getTotalWen(n) >= 6500;
        });
        if (realSmiths.length > 0 && Math.random() < 0.30) {
          var sellerSmith = LS.State.pick(realSmiths);
          if (LS.State.payWen(sellerSmith, 1600, true)) {
            var useArmor = Math.random() < 0.35;
            if (useArmor) {
              var aPool = LS.Data.ARMORS.filter(function (a) { return a.tier === 1 || a.tier === 2; });
              var aPick = LS.State.pick(aPool);
              var aCap = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(aPick, true) : 22;
              var aBonus = Math.min(aCap, aPick.def + LS.State.randInt(2, 4));
              var aStart = Math.round(aPick.price * 0.70);
              lots.push({
                id: "lot_" + s.tick + "_" + (seq++),
                kind: "armor",
                refId: aPick.id,
                bonus: aBonus,
                name: "精工【" + aPick.name + "(+" + aBonus + ")】",
                originDesc: "匠师【" + sellerSmith.name + "】精工编缀之护身甲胄",
                startWen: aStart,
                bidWen: aStart,
                stepWen: Math.max(400, Math.round(aStart * 0.15)),
                bidderId: null,
                bidderName: "暂无举牌",
                sellerId: sellerSmith.id,
                sellerName: sellerSmith.name
              });
            } else {
              var wPool = LS.Data.WEAPONS.filter(function (w) { return w.tier === 1 || w.tier === 2; });
              var wPick = LS.State.pick(wPool);
              var wCap = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(wPick, false) : 20;
              var wBonus = Math.min(wCap, wPick.power + LS.State.randInt(3, 6));
              var wGrade = LS.Data.getGearGradeNameByBonus(wBonus, false);
              var wCustom = (wPick.name.indexOf("百炼") === -1 && wPick.name.indexOf("玄铁") === -1)
                ? ("百炼·" + wPick.name)
                : wPick.name;
              var wStart = Math.max(2800, Math.round(Math.max(wPick.price, wBonus * 420) * 0.72));
              lots.push({
                id: "lot_" + s.tick + "_" + (seq++),
                kind: "weapon",
                refId: wPick.id,
                bonus: wBonus,
                customName: wCustom,
                name: wGrade + "【" + wCustom + "(+" + wBonus + ")】",
                originDesc: "匠师【" + sellerSmith.name + "】（锻造" + sellerSmith.skills.duanzao.lv + "）炉火百炼寄拍之利器",
                startWen: wStart,
                bidWen: wStart,
                stepWen: Math.max(400, Math.round(wStart * 0.15)),
                bidderId: null,
                bidderName: "暂无举牌",
                sellerId: sellerSmith.id,
                sellerName: sellerSmith.name
              });
            }
          }
        }
      }

      // 4. 奇珍丹矿木匣
      if (lots.length < 6) {
        var packItem = dark ? "venom" : LS.State.pick(["neidan", "detox", "ore", "herb"]);
        var iMeta = LS.Data.getItemMeta(packItem);
        var packCnt = (packItem === "ore" || packItem === "herb") ? 3 : 2;
        var iStart = Math.round(iMeta.price * packCnt * 0.65);
        lots.push({
          id: "lot_" + s.tick + "_" + (seq++),
          kind: "item",
          refId: packItem,
          count: packCnt,
          name: "【" + iMeta.name + " ×" + packCnt + "】木匣",
          originDesc: dark ? "南疆诡道药师私下寄售之违禁奇物" : "深山老药农矿客采掘封蜡之珍品",
          startWen: iStart,
          bidWen: iStart,
          stepWen: Math.max(250, Math.round(iStart * 0.15)),
          bidderId: null,
          bidderName: "暂无举牌",
          sellerId: null,
          sellerName: "商行征集"
        });
      }

      s.auction = {
        id: "auc_" + s.tick,
        title: venue.title,
        isBlack: dark,
        x: venue.x,
        y: venue.y,
        z: venue.z,
        endTick: s.tick + 8,
        lots: lots
      };

      this.runNpcBiddingRound(true);

      if (!silent) {
        LS.State.addLog(
          "world",
          "【雅拍开槌】" + venue.title + "于坐标 (" + venue.x + "," + venue.y + "," + venue.z + ") 挂牌开拍（共 " +
          lots.length + " 件奇珍，8日后落槌定音，可在【百业 -> 钱庄雅拍】席位参拍或寄售）！"
        );
        var pl = s.player;
        if (pl && pl.alive && LS.Events && LS.Events.pickSpecializedMartialPool) {
          var pSpec = LS.Events.pickSpecializedMartialPool(pl);
          var hitNames = [];
          lots.forEach(function (lt) {
            if (lt.kind === "manual") {
              var mm = LS.Data.getManualMeta(lt.refId);
              if (mm && mm.grade <= 6 && !(pl.bookProgress && pl.bookProgress[mm.id]) &&
                  (mm.skill === pSpec.main || mm.skill === pSpec.sub || mm.skill === "neigong")) {
                hitNames.push(lt.name + "(" + LS.Data.getGradeRule(mm.grade).name + ")");
              }
            } else if (lt.kind === "weapon") {
              var wm = LS.Data.getWeaponMeta(lt.refId);
              if (wm && LS.Data.getWeaponSkillMatchRatio(wm, pSpec.main) >= 0.99 && (lt.bonus || 0) >= (pl.weaponBonus || 0) + 5) {
                hitNames.push(lt.name);
              }
            }
          });
          if (hitNames.length > 0) {
            LS.State.addLog("important", "【拍场奇珍提醒】本期" + venue.title + "现世契合你主修的破境珍品：" + hitNames.join("、") + "（五大商埠商行均可银票举牌）！");
          }
        }
      }
    },

    runNpcBiddingRound: function (quiet) {
      var s = LS.State.current;
      if (!s || !s.auction || !s.auction.lots.length) return;
      var richNpcs = s.npcs.filter(function (n) {
        return n.alive && !n.prison && !LS.State.isChild(n) && LS.State.getTotalWen(n) >= 3500;
      });
      if (!richNpcs.length) return;

      s.auction.lots.forEach(function (lot) {
        if (Math.random() > 0.55) return;
        var nextBid = lot.bidderId ? (lot.bidWen + lot.stepWen) : lot.startWen;
        var candPool = [];

        for (var i = 0; i < richNpcs.length; i++) {
          var cand = richNpcs[i];
          if (cand.id === lot.bidderId || cand.id === lot.sellerId) continue;
          var isCaravan = (cand.roleTag === "四方行商" || cand.jobId === "auto_merchant");
          var reserveReq = isCaravan ? 5500 : (lot.kind === "deed" ? 3000 : 1000);
          var budget = LS.State.getTotalWen(cand);
          if (budget < nextBid + reserveReq) continue;

          var maxWilling = lot.startWen * (isCaravan ? 1.35 : (cand.hidden.discipline <= 35 ? 2.55 : 1.95));
          var fitWeight = 1.0;
          var cProf = (LS.Events && LS.Events.getPersonalityProfile)
            ? LS.Events.getPersonalityProfile(cand)
            : { goodBias: 1, evilBias: 0.5, viciousBias: 0.3, lawBreakBias: 0.5, orderBias: 1, chaosBias: 1 };
          var cFac = cand.factionId ? LS.State.getFaction(cand.factionId) : null;
          var isOrthodoxCand = !!(cFac && (cFac.righteous || cFac.line === "court"));
          var venueMult = 1.0;
          if (s.auction.isBlack) {
            if (isOrthodoxCand) {
              venueMult = LS.State.clamp(0.16 * cProf.lawBreakBias * cProf.chaosBias * (cand.factionId === "sect_shaolin" ? 0.30 : 0.65), 0.003, 0.45);
            } else if (cFac && !cFac.righteous) {
              venueMult = 1.45;
            } else {
              venueMult = LS.State.clamp(0.45 + 0.55 * cProf.chaosBias + ((cand.bounty || 0) >= 3 ? 0.35 : 0), 0.25, 1.45);
            }
          } else if ((cand.bounty || 0) >= 15) {
            venueMult = s.auction.title.indexOf("官牙") !== -1 ? 0.06 : 0.40;
          }

          if (lot.kind === "weapon") {
            if (isCaravan) continue;
            var wm = LS.Data.getWeaponMeta(lot.refId);
            if (LS.State.isShaolinWeaponForbidden && LS.State.isShaolinWeaponForbidden(cand, wm)) continue;
            var fit = LS.State.calcWeaponFitScore(cand, wm, lot.bonus || wm.power);
            var curFit = LS.State.calcWeaponFitScore(cand, cand.weaponId || "w_dagger", cand.weaponBonus || 0);
            if (fit <= curFit + 4) continue;
            if ((lot.bonus || 0) >= 25) maxWilling = lot.startWen * 2.45;
            fitWeight = 1.2 + Math.min(3.5, (fit - curFit) / 10);
          } else if (lot.kind === "manual") {
            var mm = LS.Data.getManualMeta(lot.refId);
            if (!mm) continue;
            if (cand.bookProgress && cand.bookProgress[mm.id]) continue;
            var bestSameGrade = 10;
            Object.keys(cand.bookProgress || {}).forEach(function (bid) {
              var em = LS.Data.getManualMeta(bid);
              if (em && em.skill === mm.skill && em.grade < bestSameGrade) bestSameGrade = em.grade;
            });
            if (LS.Events.pickSpecializedMartialPool) {
              var sp = LS.Events.pickSpecializedMartialPool(cand);
              if (mm.skill === sp.main || mm.skill === "neigong") {
                fitWeight = 2.8;
              } else if (sp.all.indexOf(mm.skill) !== -1) {
                fitWeight = 1.9;
              } else if (isCaravan) {
                continue;
              } else {
                var skApt = (cand.skills && cand.skills[mm.skill]) ? (cand.skills[mm.skill].apt || 30) : 30;
                fitWeight = skApt >= 68 ? 0.18 : 0.035;
                maxWilling *= 0.76;
              }
            }
            // 已拥有同系更高品或同品秘籍时大幅收敛心理溢价与举牌权重，避免多金长老囤积低阶重复武谱
            if (bestSameGrade < mm.grade) {
              fitWeight *= 0.025;
              maxWilling *= 0.62;
            } else if (bestSameGrade === mm.grade) {
              fitWeight *= 0.12;
              maxWilling *= 0.75;
            }
            // 少林佛门兵戒连续阻尼（非燃木刀僧极少竞夺刀剑暗器弓弩谱）
            if (cand.factionId === "sect_shaolin" && ["jianfa", "anqi", "gongnu", "daofa"].indexOf(mm.skill) !== -1) {
              var monkBladeOk = (mm.skill === "daofa" && cand.skills && cand.skills.daofa && cand.skills.daofa.lv >= 45);
              if (!monkBladeOk) {
                fitWeight *= (mm.skill === "daofa" ? 0.06 : 0.018);
                maxWilling *= 0.65;
              }
            }
            // 诡道邪功大五正邪连续亲和与戒律阻尼（严禁0/1硬锁，保留极低堕魔灰区）
            if (mm.evil) {
              var vBias = cProf.viciousBias !== undefined ? cProf.viciousBias : cProf.evilBias;
              var evilAff = (0.55 * cProf.evilBias + 0.45 * vBias) / Math.max(0.28, cProf.goodBias);
              if (isOrthodoxCand) {
                fitWeight *= LS.State.clamp(evilAff * (cand.factionId === "sect_shaolin" ? 0.015 : 0.06), 0.0005, 0.14);
                maxWilling *= 0.60;
              } else if (cFac && !cFac.righteous) {
                fitWeight *= LS.State.clamp(0.90 + evilAff * 0.75, 0.95, 2.40);
                maxWilling *= 1.15;
              } else {
                fitWeight *= LS.State.clamp(0.20 + evilAff * 0.80, 0.03, 2.15);
              }
            }
          } else if (lot.kind === "item") {
            if ((lot.refId === "neidan" || lot.refId === "detox") &&
                (LS.State.totalWounds(cand).sum >= 30 || LS.State.totalPoisons(cand) >= 20)) {
              maxWilling = lot.startWen * 3.2;
              fitWeight = 2.8;
            } else if (lot.refId === "ore" && (cand.roleTag === "铸兵名匠" || cand.skills.duanzao.lv >= 45)) {
              maxWilling = lot.startWen * 2.8;
              fitWeight = 2.5;
            } else if (lot.refId === "venom" && isOrthodoxCand) {
              fitWeight *= LS.State.clamp(0.08 * cProf.lawBreakBias, 0.005, 0.18);
              maxWilling *= 0.65;
            }
          } else if (lot.kind === "deed") {
            if (cand.factionId === "sect_shaolin" || isCaravan) continue;
            maxWilling = lot.startWen * 2.15;
          }

          if (nextBid <= maxWilling) {
            var envyBoost = 1.0;
            if (lot.bidderId && cand.relLedger && cand.relLedger[lot.bidderId] && (cand.relLedger[lot.bidderId].envy || 0) >= 22) {
              envyBoost = 1.38;
            }
            var w = fitWeight * venueMult * envyBoost * (0.6 + Math.min(2.2, budget / Math.max(5000, nextBid * 1.5)));
            if (w > 0.0001) {
              candPool.push({ cand: cand, w: w });
            }
          }
        }

        if (!candPool.length) return;
        var pickedObj = (LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(candPool) : candPool[0];
        var winnerCand = pickedObj ? pickedObj.cand : null;
        if (winnerCand) {
          lot.previousBidderId = lot.bidderId;
          lot.bidWen = nextBid;
          lot.bidderId = winnerCand.id;
          lot.bidderName = winnerCand.name;
          if (!quiet && lot.previousBidderId === s.player.id) {
            LS.State.addLog("important", "【拍场竞价】【" + winnerCand.name + "】举牌加价至 " + LS.State.fmtWen(nextBid) + "，压过了你对" + lot.name + "的出价！");
          }
        }
      });
    },

    playerBid: function (lotId, multStep) {
      var s = LS.State.current;
      var p = s.player;
      if (!s || !s.auction || !p || !p.alive) return false;
      var auc = s.auction;
      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var canRemote = (t.hasMarket && p.z === 0 && !auc.isBlack) || (p.x === auc.x && p.y === auc.y && p.z === auc.z);
      if (!canRemote) {
        LS.State.addLog("normal", auc.isBlack
          ? ("鬼市暗拍规矩森严，须亲赴 (" + auc.x + "," + auc.y + "," + auc.z + ") 现场方可举牌！")
          : "须身处五大商埠四方商行分号，方可凭银票传讯举牌参拍。");
        return false;
      }
      var lot = auc.lots.filter(function (l) { return l.id === lotId; })[0];
      if (!lot) return false;
      if (lot.sellerId === p.id) {
        LS.State.addLog("normal", "这是你自己委托商行寄拍之物，不可自买自抬。");
        return false;
      }
      var step = lot.stepWen * (multStep || 1);
      var nextBid = lot.bidderId ? (lot.bidWen + step) : lot.startWen;
      if (LS.State.getTotalWen(p) < nextBid) {
        LS.State.addLog("normal", "你的随身现钱与钱庄银票合计不足 " + LS.State.fmtWen(nextBid) + "，商行验资未过。");
        return false;
      }
      lot.previousBidderId = lot.bidderId;
      lot.bidWen = nextBid;
      lot.bidderId = p.id;
      lot.bidderName = p.name;
      LS.State.addLog("normal", "【举牌叫价】你对" + lot.name + "举牌出价 " + LS.State.fmtWen(nextBid) + "（落槌前请备足钱钞，若落槌时不足将视作违约流拍）！");
      return true;
    },

    consignItem: function (actor, itemId) {
      if (actor && actor.isPlayer && LS.Inventory && LS.Inventory.isItemLocked(actor, "item:" + itemId)) {
        LS.State.addLog("normal", "该物品已在行囊中加锁保护，请先解锁后再委托寄拍。");
        return false;
      }
      var s = LS.State.current;
      if (!s || !s.auction) {
        LS.State.addLog("normal", "当前暂无正在征集拍品的商行雅拍。");
        return false;
      }
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket) {
        LS.State.addLog("normal", "须身处五大商埠商行方可办理珍品寄拍。");
        return false;
      }
      var meta = LS.Data.getItemMeta(itemId);
      if (!meta || meta.price < 600 || itemId === "anvil_kit") {
        LS.State.addLog("normal", "商行雅拍门槛颇高，寻常工具杂物不予收拍（仅收灵药、玄铁、名贵丹药或违禁奇毒）。");
        return false;
      }
      if (s.auction.lots.length >= 6) {
        LS.State.addLog("normal", "本期雅拍席位拍品已满，请待下期开槌。");
        return false;
      }
      if (!LS.State.consumeItem(actor, itemId, 1)) return false;
      var startW = Math.round(meta.price * 0.85);
      s.auction.lots.push({
        id: "lot_p_" + s.tick + "_" + LS.State.randInt(10, 99),
        kind: "item",
        refId: itemId,
        count: 1,
        name: "寄拍【" + meta.name + " ×1】",
        originDesc: "江湖客【" + actor.name + "】委托上拍之珍藏",
        startWen: startW,
        bidWen: startW,
        stepWen: Math.max(150, Math.round(startW * 0.18)),
        bidderId: null,
        bidderName: "暂无举牌",
        sellerId: actor.id,
        sellerName: actor.name
      });
      LS.State.addLog("important", "【委托寄拍】你已将【" + meta.name + "】送交商行雅拍（起拍价 " + LS.State.fmtWen(startW) + "，成交后商行抽佣 8%，流拍则原物退回）。");
      return true;
    },

    consignWeapon: function (actor) {
      if (actor && actor.isPlayer && LS.Inventory && LS.Inventory.isItemLocked(actor, "equipped:weapon")) {
        LS.State.addLog("normal", "当前随身兵刃已加锁保护，请先解锁后再寄拍。");
        return false;
      }
      var s = LS.State.current;
      if (!s || !s.auction) return false;
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      if (!t.hasMarket) {
        LS.State.addLog("normal", "须在五大商埠商行方可寄拍兵刃。");
        return false;
      }
      var wMeta = LS.Data.getWeaponMeta(actor.weaponId);
      if (!wMeta || actor.weaponId === "w_dagger" || (wMeta.price < 1500 && (actor.weaponBonus || 0) < 12)) {
        LS.State.addLog("normal", "随身仅是粗铁凡兵，上不得雅拍台面。");
        return false;
      }
      if (s.auction.lots.length >= 6) {
        LS.State.addLog("normal", "本期拍品已满。");
        return false;
      }
      var oldName = actor.weaponName;
      var oldBonus = actor.weaponBonus || wMeta.power;
      var oldLegacy = actor.weaponLegacyTag || "";
      var estVal = Math.max(wMeta.price, oldBonus * 750);
      var startW = Math.round(estVal * 0.75);

      LS.State.equipWeapon(actor, "w_dagger");

      s.auction.lots.push({
        id: "lot_pw_" + s.tick + "_" + LS.State.randInt(10, 99),
        kind: "weapon",
        refId: wMeta.id,
        bonus: oldBonus,
        customName: oldName,
        legacyTag: oldLegacy,
        name: "寄拍名兵【" + oldName + "(+" + oldBonus + ")】",
        originDesc: "【" + actor.name + "】解佩寄售之随身利器",
        startWen: startW,
        bidWen: startW,
        stepWen: Math.max(300, Math.round(startW * 0.18)),
        bidderId: null,
        bidderName: "暂无举牌",
        sellerId: actor.id,
        sellerName: actor.name
      });
      LS.State.addLog("important", "【解兵寄拍】你将佩兵【" + oldName + "】送入雅拍（起拍价 " + LS.State.fmtWen(startW) + "），暂换粗铁短刃防身。");
      return true;
    },

    findConsignableManual: function (actor, isDarkVenue) {
      var s = LS.State.current;
      if (!s || !actor || !actor.bookProgress) return null;
      var tick = s.tick || 1;
      var cands = [];
      Object.keys(actor.bookProgress).forEach(function (bid) {
        var mm = LS.Data.getManualMeta(bid);
        if (!mm || mm.grade > 6) return;
        if (LS.State.getBookPct(actor, bid) < 50) return;
        if (actor.consignBookCd && (actor.consignBookCd[bid] || 0) > tick) return;
        if (!isDarkVenue) {
          if (mm.evil) return;
          if (actor.factionId && mm.factionId === actor.factionId && mm.grade <= 5) return;
        }
        cands.push(mm);
      });
      if (!cands.length) return null;
      cands.sort(function (a, b) { return a.grade - b.grade; });
      return cands[0];
    },

    consignManual: function (actor, manualId, opts) {
      var s = LS.State.current;
      if (!s || !actor || !actor.alive || LS.State.isChild(actor) || actor.prison) return false;
      var o = opts || {};
      var allowQueue = !!o.allowQueueIfClosed;
      var meta = LS.Data.getManualMeta(manualId);
      if (!meta || !actor.bookProgress || !actor.bookProgress[meta.id]) return false;
      if (meta.grade > 6) {
        if (actor.isPlayer) LS.State.addLog("normal", "七至九品寻常入门武谱坊间随处可见，唯六品及以内珍本方可送拍。");
        return false;
      }
      var pct = LS.State.getBookPct(actor, meta.id);
      if (pct < 50) {
        if (actor.isPlayer) LS.State.addLog("normal", "你对《" + meta.name + "》参悟尚不足五成（当前 " + pct + "%），难以默写手抄成卷。");
        return false;
      }
      if (actor.consignBookCd && (actor.consignBookCd[meta.id] || 0) > s.tick) {
        if (actor.isPlayer) {
          LS.State.addLog("normal", "《" + meta.name + "》手抄本近期方才流出，须过 " + (actor.consignBookCd[meta.id] - s.tick) + " 日待市面消化后方可再抄。");
        }
        return false;
      }

      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      var inMarketHub = !!(t && t.hasMarket && actor.z === 0);
      var inDarkCanal = (actor.x === 0 && actor.y === 0 && actor.z === -1);
      var useDark = false;
      var pushToActive = false;

      if (s.auction && !o.forceDark && s.auction.lots.length < 6) {
        useDark = !!s.auction.isBlack;
        if (useDark) {
          var atDarkVenue = (actor.x === s.auction.x && actor.y === s.auction.y && actor.z === s.auction.z) || inDarkCanal;
          if (!atDarkVenue) {
            if (actor.isPlayer) LS.State.addLog("normal", "本期为暗拍，须亲赴会场 (" + s.auction.x + "," + s.auction.y + "," + s.auction.z + ") 或洛州暗渠鬼市方可寄拍秘卷。");
            return false;
          }
        } else if (!inMarketHub) {
          if (actor.isPlayer) LS.State.addLog("normal", "须身处五大商埠四方商行分号方可委托寄拍手抄秘谱。");
          return false;
        }
        pushToActive = true;
      } else if (allowQueue) {
        useDark = !!(o.forceDark || inDarkCanal || meta.evil || (actor.factionId && meta.factionId === actor.factionId && meta.grade <= 5));
        if (useDark && !inDarkCanal && !inMarketHub) return false;
        if (!useDark && !inMarketHub) return false;
        var qManuals = (s.seizedMarketPool || []).filter(function (lt) { return lt && lt.kind === "manual"; }).length;
        if (qManuals >= 4) return false;
      } else {
        if (actor.isPlayer) {
          LS.State.addLog("normal", s.auction ? "本期拍品席位已满，请待下期开槌。" : "当前暂无正在挂牌征集的雅拍场次。");
        }
        return false;
      }

      var ownSectSecret = !!(actor.factionId && meta.factionId === actor.factionId && meta.grade <= 5);
      if (!useDark) {
        if (meta.evil) {
          if (actor.isPlayer) LS.State.addLog("normal", "官牙与四方商行明拍严禁收受诡道魔功，此类违禁秘卷唯暗渠鬼市暗拍敢接。");
          return false;
        }
        if (ownSectSecret) {
          if (actor.isPlayer) LS.State.addLog("normal", "《" + meta.name + "》乃本门五品以上不传之秘，四方商行惧得罪贵派掌门不敢明收（唯暗拍敢收蒙面私抄本）。");
          return false;
        }
      }

      if ((actor.stamina || 0) < 15) {
        if (actor.isPlayer) LS.State.addLog("normal", "默写手抄高阶秘谱耗费心神，当前体力不足 15。");
        return false;
      }
      if (!LS.State.payWen(actor, 150, true)) {
        if (actor.isPlayer) LS.State.addLog("normal", "购置纸墨装帧手抄秘卷需 150文，囊中不足。");
        return false;
      }

      actor.stamina = Math.max(0, (actor.stamina || 0) - 15);
      if (!actor.consignBookCd) actor.consignBookCd = {};
      actor.consignBookCd[meta.id] = s.tick + 180;

      var exSectFac = (!ownSectSecret && meta.factionId && meta.grade <= 5) ? LS.State.getFaction(meta.factionId) : null;
      var maskedSeller = useDark && (ownSectSecret || meta.evil || (actor.bounty || 0) >= 3);
      var startW = Math.max(1200, Math.round((meta.price || 8500) * 0.48));
      var lotObj = {
        id: "lot_pm_" + s.tick + "_" + LS.State.randInt(10, 99),
        kind: "manual",
        refId: meta.id,
        isBlackOnly: useDark,
        name: "手抄秘卷《" + meta.name + "》",
        originDesc: maskedSeller
          ? ("鬼市蒙面客私下默写流出之" + (ownSectSecret ? "门中不传秘谱" : "手抄秘卷"))
          : ((exSectFac ? ("流落江湖的【" + exSectFac.name.split("·")[0] + "】旧传，由【" + actor.name + "】手抄寄拍") : ("【" + actor.name + "】亲笔默写寄售之手抄秘谱"))),
        startWen: startW,
        bidWen: startW,
        stepWen: Math.max(300, Math.round(startW * 0.16)),
        bidderId: null,
        bidderName: "暂无举牌",
        sellerId: actor.id,
        sellerName: maskedSeller ? "鬼市蒙面客" : actor.name
      };

      if (pushToActive && s.auction && !!s.auction.isBlack === useDark && s.auction.lots.length < 6) {
        s.auction.lots.push(lotObj);
      } else {
        if (!Array.isArray(s.seizedMarketPool)) s.seizedMarketPool = [];
        s.seizedMarketPool.push(lotObj);
      }

      if (actor.isPlayer) {
        LS.State.addLog("important", "【手抄寄拍】你耗 150文 纸墨默写出《" + meta.name + "》手抄秘卷送交" + (useDark ? "暗拍" : "商行雅拍") + "（起拍价 " + LS.State.fmtWen(startW) + "，成交后抽佣 8% 入钱庄银票）。");
      }

      if (ownSectSecret) {
        var leakP = LS.State.clamp(0.36 - (actor.skills.qinggong.lv || 0) * 0.0018 - (actor.attrs.agi || 30) * 0.0012, 0.10, 0.40);
        if (Math.random() < leakP && LS.World && LS.World.enforceSectDiscipline) {
          LS.World.enforceSectDiscipline(actor, "私抄本门不传秘谱《" + meta.name + "》暗售牟利", 3);
        }
      } else if (exSectFac && !useDark) {
        var secLead = exSectFac.leaderId ? LS.State.findActor(exSectFac.leaderId) : null;
        if (secLead && secLead.alive) {
          LS.State.adjustRel(secLead, actor, { hatred: 36, favor: -35 }, null, {
            note: "公然私售本门秘传《" + meta.name + "》",
            heavyNote: true
          });
        }
      }
      return true;
    },

    deliverLot: function (winner, lot) {
      if (!winner || !winner.alive) return;
      if (lot.kind === "manual") {
        var mm = LS.Data.getManualMeta(lot.refId);
        if (mm) LS.State.acquireManual(winner, mm, { initPct: 0 });
      } else if (lot.kind === "weapon") {
        var wm = LS.Data.getWeaponMeta(lot.refId);
        if (wm) {
          LS.State.tryAutoEquipWeapon(winner, wm, lot.customName || wm.name, lot.bonus || wm.power, { sellIfUnfit: true, legacyTag: lot.legacyTag || "" });
        }
      } else if (lot.kind === "armor") {
        var am = LS.Data.getArmorMeta(lot.refId);
        if (am) {
          if (winner.isPlayer && LS.Inventory && LS.Inventory.receiveArmor) {
            LS.Inventory.receiveArmor(winner, am, lot.customName || am.name, lot.bonus || am.def, {});
          } else if ((lot.bonus || am.def) >= (winner.armorBonus || 0)) {
            LS.State.equipArmor(winner, am, am.name, lot.bonus || am.def);
          }
        }
      } else if (lot.kind === "item") {
        LS.State.addItem(winner, lot.refId, lot.count || 1);
      } else if (lot.kind === "deed" && LS.Industry) {
        var ind = LS.Industry.getIndustryById(lot.refId);
        if (ind) {
          if (winner.jobSlotId === ind.id) LS.Industry.resignStaff(winner, true);
          ind.ownerId = winner.id;
          ind.ownerName = winner.name;
          ind.inAuction = false;
          if (!Array.isArray(winner.estates)) winner.estates = [];
          if (winner.estates.indexOf(ind.id) === -1) winner.estates.push(ind.id);
        }
      }
    },

    settleSession: function () {
      var self = this;
      var s = LS.State.current;
      if (!s || !s.auction) return;
      var auc = s.auction;
      var summary = [];

      auc.lots.forEach(function (lot) {
        var buyer = lot.bidderId ? LS.State.findActor(lot.bidderId) : null;
        var seller = lot.sellerId ? LS.State.findActor(lot.sellerId) : null;

        if (buyer && buyer.alive && LS.State.payWen(buyer, lot.bidWen, true)) {
          self.deliverLot(buyer, lot);
          summary.push(lot.name + "由【" + buyer.name + "】以 " + LS.State.fmtWen(lot.bidWen) + " 竞得");

          if (lot.kind === "weapon" && (lot.bonus || 0) >= 25) {
            LS.State.pushRumor(auc.x + "," + auc.y, "雅拍锤音落定，" + lot.name + "最终由【" + buyer.name + "】豪掷 " + LS.State.fmtWen(lot.bidWen) + " 收入囊中！", "divine");
          }

          if (auc.isBlack) {
            var jqAuc = LS.State.getFaction("sect_jieqing");
            if (jqAuc) {
              var darkCut = Math.round(lot.bidWen * 0.06);
              jqAuc.monthlyFlowWen = (jqAuc.monthlyFlowWen || 0) + darkCut;
              LS.State.addFactionWen(jqAuc, darkCut);
            }
          } else {
            var govAuc = LS.State.getFaction("gov_luozhou");
            if (govAuc) LS.State.addFactionWen(govAuc, Math.round(lot.bidWen * 0.04));
          }

          if (seller && seller.alive) {
            var netGain = Math.round(lot.bidWen * 0.92);
            seller.bankWen = (seller.bankWen || 0) + netGain;
            if (seller.isPlayer) {
              LS.State.addLog("important", "【寄拍成交】你寄售的" + lot.name + "由【" + buyer.name + "】以 " + LS.State.fmtWen(lot.bidWen) + " 拍走，扣 8% 佣金后净入 " + LS.State.fmtWen(netGain) + " 已存入你的四方钱庄银票！");
            }
          }

          if (buyer.isPlayer) {
            LS.State.recordLife(buyer, "于" + auc.title + "豪掷" + LS.State.fmtWen(lot.bidWen) + "竞得" + lot.name, { social: 2 }, true);
            LS.State.addLog("important", "【雅拍落槌】恭喜！你以 " + LS.State.fmtWen(lot.bidWen) + " 成功拍下" + lot.name + "，宝物已交付到手！");
            var isNearbyFreeVillain = function (cand, maxKind) {
              if (!cand || !cand.alive || cand.isPlayer || LS.State.isChild(cand) || cand.prison || cand.cangue || (cand.cangueDays || 0) > 0) return false;
              if (cand.partyLeaderId || cand.roleTag === "四方行商" || cand.jobSlotId) return false;
              var dM = Math.abs(cand.x - buyer.x) + Math.abs(cand.y - buyer.y);
              return dM <= 1 && cand.hidden.kindness <= maxKind;
            };
            var rival = lot.previousBidderId ? LS.State.findActor(lot.previousBidderId) : null;
            if (!isNearbyFreeVillain(rival, 34)) {
              var lurkers = s.npcs.filter(function (n) {
                return isNearbyFreeVillain(n, 26) && LS.Combat.calcPower(n) >= 60;
              });
              rival = lurkers.length ? LS.State.pick(lurkers) : null;
            }
            if (rival && lot.bidWen >= 5000 && Math.random() < 0.45) {
              rival.x = buyer.x; rival.y = buyer.y; rival.z = buyer.z;
              LS.Events.pushUrgent({
                type: "auction_ambush",
                npcId: rival.id,
                lotName: lot.name,
                title: "雅拍散场夜巷杀机：【" + rival.name + "】尾随截杀夺宝！",
                desc: "你在拍场一掷千金竞得" + lot.name + "惹来贪婪恶狼，竞拍失利的【" + rival.name + "】（战力 " + LS.Combat.calcPower(rival) + "）蒙面堵在暗巷口欲黑吃黑！",
                options: ["拔刃护宝迎战", "施展轻功翻墙甩脱"]
              });
            }
          }
        } else {
          if (lot.kind === "deed" && LS.Industry) {
            var uInd = LS.Industry.getIndustryById(lot.refId);
            if (uInd) {
              uInd.inAuction = false;
              if (seller && seller.alive) {
                uInd.ownerId = seller.id;
                uInd.ownerName = seller.name;
                if (!Array.isArray(seller.estates)) seller.estates = [];
                if (seller.estates.indexOf(uInd.id) === -1) seller.estates.push(uInd.id);
              } else {
                uInd.ownerId = null;
                uInd.ownerName = "官府牙行";
              }
            }
          }
          if (seller && seller.alive) {
            if (lot.kind !== "deed") self.deliverLot(seller, lot);
            if (seller.isPlayer) {
              LS.State.addLog("normal", "【寄拍流拍】你寄售的" + lot.name + "无人应价（或买主违约），商行已将原物/红契退回。");
            }
          }
        }
      });

      if (summary.length) {
        LS.State.addLog("world", "【" + auc.title + "落槌】本期成交：" + summary.join("；") + "。");
      }
      s.auction = null;
    },

    tickDaily: function () {
      var s = LS.State.current;
      if (!s) return;
      if (s.gen >= 2 && s.tick % 24 === 12 && LS.Events.Economy && LS.Events.Economy.buildPastGenLoreText) {
        var lore = LS.Events.Economy.buildPastGenLoreText();
        if (lore) LS.State.pushRumor("0,0", lore, "legacy");
      }
      if (!s.auction) {
        // v2.1.6_5 重磅雅拍提前放风（严守因果守恒：绝不凭空刷本土现存门派三四品真传；仅对待拍库真实神兵/红契/流出秘卷或低频外州搜罗孤本放风）
        if (s.tick % 15 === 10) {
          var hasHeavy = (s.seizedMarketPool || []).some(function (lt) {
            return (lt.kind === "weapon" && (lt.bonus || 0) >= 25) || lt.kind === "deed" || lt.kind === "manual";
          });
          if (!hasHeavy && Math.random() < 0.14) {
            var prePool = LS.Data.MANUALS.filter(function (m) {
              return !m.evil && (m.grade === 4 || m.grade === 5) &&
                (!LS.State.isProtectedLocalSectManual || !LS.State.isProtectedLocalSectManual(m));
            });
            if (prePool.length > 0) {
              var preM = LS.State.pick(prePool);
              var preStart = Math.round((preM.price || 16000) * 0.55);
              if (!Array.isArray(s.seizedMarketPool)) s.seizedMarketPool = [];
              s.seizedMarketPool.push({
                id: "lot_pre_" + s.tick + "_" + LS.State.randInt(10, 99),
                kind: "manual",
                refId: preM.id,
                isBlackOnly: false,
                name: "《" + preM.name + "》外州孤本",
                originDesc: "四方商行跨州商队自外州重金搜罗入洛之流落秘谱",
                startWen: preStart,
                bidWen: preStart,
                stepWen: Math.max(500, Math.round(preStart * 0.15)),
                bidderId: null,
                bidderName: "暂无举牌",
                sellerId: null,
                sellerName: "商行征集"
              });
            }
          }
          var heavyLot = (s.seizedMarketPool || []).filter(function (lt) {
            return !lt.isBlackOnly && ((lt.kind === "weapon" && (lt.bonus || 0) >= 25) || lt.kind === "deed" || lt.kind === "manual");
          })[0];
          if (heavyLot) {
            LS.State.pushRumor("4,3", "【大潮放风】四方商行放出风声：六日后开槌的新一期雅拍将有压轴奇珍" + heavyLot.name + "（起拍约 " + LS.State.fmtWen(heavyLot.startWen) + "）登台竞价！", "divine");
          }
        }
        if (s.tick % 15 === 1) {
          this.openNewSession(undefined, false);
        }
        return;
      }
      if (s.tick >= s.auction.endTick) {
        this.settleSession();
      } else {
        this.runNpcBiddingRound(false);
      }
    }
  });
})(window.LS = window.LS || {});
