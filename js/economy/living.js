(function (LS) {
  "use strict";

  LS.World = LS.World || {};

  LS.extend(LS.World, {
    // =========================================================================
    // 每日食宿、粮价联动、商埠/官道驿站分层、门派公厨扣库与三阶饥饿生理结算
    // =========================================================================
    getMaxStarveDays: function (actor) {
      var con = (actor && actor.attrs && actor.attrs.con) ? actor.attrs.con : 20;
      return 12 + Math.floor(con / 5);
    },

    calcLodgingCost: function (lodId, x, y, hasInnShelter) {
      var mg = this.getLocalGrainMult(x, y);
      if (!hasInnShelter) {
        return Math.max(6, Math.round(16 * mg));
      }
      var meta = LS.Data.getLodgingMeta(lodId || "inn");
      return (meta.roomWen || 0) + Math.max(6, Math.round((meta.foodBaseWen || 16) * mg));
    },

    getSurvivalExitWen: function (x, y, actor) {
      var ac = actor || (LS.State.current && LS.State.current.player) || null;
      var campFour = this.calcLodgingCost("camp", x, y, true) * 4;
      var lodId = (ac && ac.lodging) ? ac.lodging : "inn";
      if (lodId === "deluxe" && ac) {
        var delCost = this.calcLodgingCost("deluxe", x, y, true);
        if (LS.State.getTotalWen(ac) < delCost * 10) lodId = "inn";
      }
      var lodOne = this.calcLodgingCost(lodId, x, y, true);
      var baseExit = Math.max(campFour, Math.round(lodOne * 3.5), 140);
      if (ac) {
        var hasWoundOrPoison = (LS.State.totalPoisons(ac) >= 15 || LS.State.totalWounds(ac).sum >= 25);
        var noMed = !ac.bag || ((ac.bag.salve || 0) <= 0 && (ac.bag.detox || 0) <= 0 && (ac.bag.neidan || 0) <= 0);
        if (hasWoundOrPoison && noMed) {
          baseExit += 120;
        }
      }
      return baseExit;
    },

    applyFedStamina: function (actor, baseStamAdd) {
      var sd = actor.starveDays || 0;
      var maxE = (LS.Schedule && LS.Schedule.calcMaxEnergy) ? LS.Schedule.calcMaxEnergy(actor) : 100;
      var add = baseStamAdd;
      if (sd >= 9) {
        actor.stamina = Math.min(15, actor.stamina);
        return;
      }
      if (sd >= 4) {
        add = 0;
      } else if (sd >= 1) {
        add = Math.round(baseStamAdd * 0.5);
      }
      // 玩家按起居档位清晨回满当日动态精力上限（住上房 120、通铺/公厨 100、破庙荒野 80，受饥伤微调）
      if (actor.isPlayer && sd === 0 && add >= 12) {
        actor.stamina = maxE;
      } else {
        actor.stamina = LS.State.clamp(actor.stamina + add, 0, maxE);
      }
    },

    runDailyLiving: function () {
      var self = this;
      var s = LS.State.current;
      if (!s) return;
      var season = this.getSeason();
      var isExtremeWeather = season === "冬" || season === "夏";

      if (LS.Industry && LS.Industry.settleDailyIndustries) {
        LS.Industry.settleDailyIndustries();
      }

      var allActors = [s.player].concat(s.npcs);

      allActors.forEach(function (a) {
        if (!a || !a.alive) return;
        if (a.partyLeaderId) {
          var pld = LS.State.findActor(a.partyLeaderId);
          if (!pld || !pld.alive) {
            a.partyLeaderId = null;
          } else if (!pld.prison) {
            if (!a.isPlayer && !LS.State.isChild(a) && !a.prison && LS.Industry && LS.Industry.calcNpcDailyOccupationWen) {
              var mateOccWen = LS.Industry.calcNpcDailyOccupationWen(a);
              if (mateOccWen > 0) LS.State.addWen(a, mateOccWen);
              var mateTer = self.getTerrainAt(a.x, a.y, a.z);
              if (mateTer && mateTer.hasMarket && a.z === 0 && a.wen >= 6500 && a.hidden && a.hidden.discipline >= 38) {
                var mateBank = Math.round((a.wen - 3000) * 0.5);
                if (mateBank >= 300) {
                  LS.State.payWen(a, mateBank, false);
                  a.bankWen = (a.bankWen || 0) + mateBank;
                }
              }
            }
            return;
          }
        }
        if (LS.State.isChild(a)) {
          if (a.factionId) {
            var kFac = LS.State.getFaction(a.factionId);
            if (kFac && a.x === kFac.x && a.y === kFac.y) {
              var kMg = self.getLocalGrainMult(a.x, a.y);
              LS.State.payFactionWen(kFac, Math.max(3, Math.round(6 * kMg)));
            }
          }
          a.stamina = LS.State.clamp(a.stamina + 16, 0, 100);
          return;
        }

        var prevStarve = a.starveDays || 0;
        var t = self.getTerrainAt(a.x, a.y, a.z);
        var inMarketTown = !!(t.hasMarket && a.z === 0);
        var inPostStation = !!(!inMarketTown && t.hasPostStation && a.z === 0);
        var hasShelter = inMarketTown || inPostStation;
        var mg = self.getLocalGrainMult(a.x, a.y);
        var cartMeta = LS.Data.getCartMeta(a.cartId || "cart_none");
        var cartWen = cartMeta ? cartMeta.upkeepWen : 0;

        // 0A. 洛州州狱服刑保底
        if (a.prison) {
          var cleanCell = !!a.prison.bribedEntry;
          a.starveDays = cleanCell ? Math.max(0, prevStarve - 2) : prevStarve;
          self.applyFedStamina(a, cleanCell ? 20 : 12);
          if (!cleanCell && Math.random() < 0.16) {
            a.poisons.cold = LS.State.clamp((a.poisons.cold || 0) + 1, 0, 100);
          }
          if (a.isPlayer) {
            a.lastLivingStr = (cleanCell ? "州狱净食 0文 (已孝敬牢头)" : "州狱霉米牢饭 0文 (饥饿未恶化·阴湿渗寒)") +
              (a._todayEstateWen > 0 ? (" ｜ 恒产分红 +" + LS.State.fmtWen(a._todayEstateWen) + " 入银票") : "");
          }
          return;
        }

        // 0B. 后台具名 NPC 九品常业身份日收原子结算 + 全员商埠超额现钱稳健兑银票防盗
        if (!a.isPlayer && LS.Industry && LS.Industry.calcNpcDailyOccupationWen) {
          var occWen = LS.Industry.calcNpcDailyOccupationWen(a);
          if (occWen > 0) {
            LS.State.addWen(a, occWen);
          }
        }
        if (inMarketTown && a.wen >= 6500 && a.hidden && (a.isPlayer || a.hidden.discipline >= 38)) {
          var moveBank = Math.round((a.wen - 3200) * 0.5);
          if (moveBank >= 400 && LS.State.payWen(a, moveBank, false)) {
            var netBank = Math.max(1, Math.round(moveBank * 0.99));
            a.bankWen = (a.bankWen || 0) + netBank;
            if (a.isPlayer) {
              LS.State.addLog("normal", "【钱庄兑票】随身散钱颇丰恐招扒手，你顺道将 " + LS.State.fmtWen(moveBank) + " 存入四方钱庄兑成贴身银票（扣 1% 汇水火耗，实入 " + LS.State.fmtWen(netBank) + "）。");
            }
          }
        }

        // 0C. 量入为出
        if (!a.isPlayer && a.roleTag === "四方行商") {
          a.lodging = "inn";
        } else if (a.lodging === "deluxe") {
          var deluxeDay = self.calcLodgingCost("deluxe", a.x, a.y, true);
          if (LS.State.getTotalWen(a) < deluxeDay * 10) {
            a.lodging = "inn";
            if (a.isPlayer) {
              LS.State.addLog("normal", "【量入为出】囊中总资产已不足十日上房之资，自动退掉客栈上房改住「大车店通铺」。");
            }
          }
        } else if (!a.isPlayer && a.lodging === "inn" && a.occupationId === "vagabond" && LS.State.getTotalWen(a) < 85) {
          a.lodging = "camp";
        } else if (!a.isPlayer && a.lodging === "camp" && LS.State.getTotalWen(a) >= 420) {
          a.lodging = "inn";
        }

        var passiveNotes = [];
        if (a._todayJobSlotWen > 0) passiveNotes.push("挂职+" + LS.State.fmtWen(a._todayJobSlotWen));
        if (a._todayEstateWen > 0) passiveNotes.push("恒产+" + LS.State.fmtWen(a._todayEstateWen));
        if (a.isPlayer && s.monthStartSnap) {
          s.monthStartSnap.estateSumWen = (s.monthStartSnap.estateSumWen || 0) + (a._todayEstateWen || 0);
          s.monthStartSnap.wageSumWen = (s.monthStartSnap.wageSumWen || 0) + (a._todayJobSlotWen || 0);
        }

        // v2.1.6 高净资豪客日常车马随从、茶酒应酬与院落修缮开支（抑制长线无上限屯银破千两，50%回流地方税库）
        var preWealthWen = LS.State.getTotalWen(a);
        var socialUpkeepWen = 0;
        if (preWealthWen > 36000) {
          var rawUpkeep = Math.min(165, Math.round((preWealthWen - 36000) * 0.00045));
          if (rawUpkeep >= 3 && LS.State.payWen(a, rawUpkeep, true)) {
            socialUpkeepWen = rawUpkeep;
            var govUpk = LS.State.getFaction("gov_luozhou");
            if (govUpk) LS.State.addFactionWen(govUpk, Math.round(rawUpkeep * 0.5));
          }
        }
        if (a.isPlayer && socialUpkeepWen >= 15) {
          passiveNotes.push("应酬家养-" + LS.State.fmtWen(socialUpkeepWen));
        }
        var passiveSuffix = passiveNotes.length ? (" ｜ " + passiveNotes.join(" · ")) : "";

        // 1. 官粥棚包饭差事
        if ((a.freeMealUntilTick || a.freeMealTick || 0) >= s.tick) {
          if (cartWen > 0) LS.State.payWen(a, cartWen, true);
          a.starveDays = Math.max(0, prevStarve - 2);
          self.applyFedStamina(a, 18);
          if (a.isPlayer) {
            a.lastLivingStr = "官粥棚管饭 0文" + (cartWen > 0 ? (" (车马-" + cartWen + "文)") : "");
          }
          if (prevStarve !== a.starveDays && LS.Events && LS.Events.refreshResultTraits) LS.Events.refreshResultTraits(a);
          return;
        }

        // 2. 荒野山野采猎果腹
        if ((a.wildForagedUntilTick || a.wildForagedTick || 0) >= s.tick) {
          if (cartWen > 0) LS.State.payWen(a, cartWen, true);
          a.starveDays = Math.max(0, prevStarve - 1);
          self.applyFedStamina(a, 14);
          if (a.isPlayer) {
            a.lastLivingStr = "山野采猎野味果腹 0文" + (a.starveDays > 0 ? (" (余饥 " + a.starveDays + " 日)") : "");
          }
          if (isExtremeWeather && Math.random() < 0.08) {
            a.poisons.cold = LS.State.clamp((a.poisons.cold || 0) + 2, 0, 100);
          }
          if (LS.Events && LS.Events.refreshResultTraits) LS.Events.refreshResultTraits(a);
          return;
        }

        // 3. 门派驻地公厨管饭
        if (a.factionId) {
          var fac = LS.State.getFaction(a.factionId);
          if (fac && a.x === fac.x && a.y === fac.y) {
            var messCost = Math.max(5, Math.round(LS.Data.MESS_HALL.treasuryFoodBaseWen * mg));
            if (LS.State.payFactionWen(fac, messCost)) {
              if (cartWen > 0) LS.State.payWen(a, cartWen, true);
              a.starveDays = Math.max(0, prevStarve - LS.Data.MESS_HALL.starveRecover);
              self.applyFedStamina(a, LS.Data.MESS_HALL.stamAdd);
              if (a.isPlayer) {
                a.lastLivingStr = "本派公厨管饱 (个人0文 / 公库-" + messCost + "文，粮价" + mg.toFixed(2) + "x)" + passiveSuffix;
              }
              if (prevStarve !== a.starveDays && LS.Events && LS.Events.refreshResultTraits) LS.Events.refreshResultTraits(a);
              return;
            } else if (a.isPlayer && s.day % 5 === 1) {
              LS.State.addLog("combat", "【山门断炊】【" + fac.name + "】公库银粮耗尽，公厨无米下锅，只得自掏腰包觅食！");
            }
          }
        }

        // 4. 个人（及同道全队共锅）结算食宿（商埠支持上房/通铺/破庙，官道驿站支持通铺歇脚/露宿，荒野仅干粮露宿）
        var followers = LS.State.getPartyMembers(a, false);
        var adultFollowers = followers.filter(function (f) { return !LS.State.isChild(f); });
        var childFollowers = followers.filter(function (f) { return LS.State.isChild(f); });
        var partyMult = 1 + adultFollowers.length + childFollowers.length * 0.5;

        var tierOrder = ["camp"];
        if (!a.seekingLivelihood) {
          if (inMarketTown) {
            if (a.lodging === "deluxe") tierOrder = ["deluxe", "inn", "camp"];
            else if (a.lodging === "inn") tierOrder = ["inn", "camp"];
          } else if (inPostStation) {
            if (a.lodging === "deluxe" || a.lodging === "inn") tierOrder = ["inn", "camp"];
          }
        }

        var singleCampShare = self.calcLodgingCost("camp", a.x, a.y, hasShelter);
        if (adultFollowers.length > 0 && LS.State.getTotalWen(a) < singleCampShare * partyMult * 3) {
          adultFollowers.forEach(function (fm) {
            if ((fm.partyWageWen || 0) <= 0 && LS.State.getTotalWen(fm) >= singleCampShare * 2) {
              if (LS.State.payWen(fm, singleCampShare, true)) {
                LS.State.addWen(a, singleCampShare);
              }
            }
          });
        }

        var isLiveInApprentice = !!(inMarketTown && a.jobSlotId && a.jobRoleType !== "laborer" &&
          LS.Industry && LS.Industry.isWorkingRetainerToday && LS.Industry.isWorkingRetainerToday(a) &&
          LS.Industry.getActorPostType && LS.Industry.getActorPostType(a, LS.Industry.getIndustryById(a.jobSlotId)) === "apprentice");
        var chosenTier = null;
        var chosenFoodCost = 0;
        var totalAssetsNow = LS.State.getTotalWen(a);
        for (var ti = 0; ti < tierOrder.length; ti++) {
          var tid = tierOrder[ti];
          var fc = Math.round(self.calcLodgingCost(tid, a.x, a.y, hasShelter) * partyMult);
          if (isLiveInApprentice && tid === "inn") {
            fc = Math.max(6, fc - 14);
          }
          var needTotal = tid === "camp" ? fc : (fc + cartWen);
          if (totalAssetsNow >= needTotal) {
            chosenTier = tid;
            chosenFoodCost = fc;
            break;
          }
        }

        if (chosenTier) {
          var usedBankNote = LS.State.getWen(a) < chosenFoodCost;
          LS.State.payWen(a, chosenFoodCost, true);
          var paidCart = 0;
          if (cartWen > 0 && LS.State.payWen(a, cartWen, true)) {
            paidCart = cartWen;
          }
          var usedMeta = LS.Data.getLodgingMeta(chosenTier);
          a.starveDays = Math.max(0, prevStarve - (usedMeta.starveRecover || 2));
          self.applyFedStamina(a, usedMeta.stamAdd || 12);

          var wagePaidTotal = 0;
          followers.forEach(function (fm) {
            fm.starveDays = Math.max(0, (fm.starveDays || 0) - (usedMeta.starveRecover || 2));
            self.applyFedStamina(fm, usedMeta.stamAdd || 12);
            if (fm.partyWageWen > 0) {
              if (LS.State.payWen(a, fm.partyWageWen, true)) {
                LS.State.addWen(fm, fm.partyWageWen);
                wagePaidTotal += fm.partyWageWen;
              } else {
                LS.State.leaveParty(fm);
                if (a.isPlayer) LS.State.addLog("combat", "【护卫散去】无力支付日薪 " + LS.State.fmtWen(fm.partyWageWen) + "，雇佣护卫【" + fm.name + "】拂袖离队！");
              }
            }
          });

          if (a.isPlayer) {
            var tierLabel = !hasShelter ? "行旅干粮折耗" : (inPostStation && chosenTier === "inn" ? "官驿通铺歇脚" : (isLiveInApprentice && chosenTier === "inn" ? "铺面后堂宿铺" : usedMeta.name));
            if (inMarketTown && chosenTier !== a.lodging) {
              tierLabel += a.seekingLivelihood ? "(谋生节流)" : "(余钱降级)";
            }
            if (usedBankNote) tierLabel += "(划银票)";
            a.lastLivingStr = tierLabel + (followers.length ? ("·" + (followers.length + 1) + "人共锅") : "") +
              " -" + LS.State.fmtWen(chosenFoodCost + paidCart + wagePaidTotal) +
              " (粮价" + mg.toFixed(2) + "x" + (a.starveDays > 0 ? ("·余饥" + a.starveDays + "日") : "") + ")" + passiveSuffix;
          }

          if ((chosenTier === "camp" || !hasShelter) && (isExtremeWeather || t.id === "water") && Math.random() < 0.09) {
            a.poisons.cold = LS.State.clamp((a.poisons.cold || 0) + 2, 0, 100);
            if (a.isPlayer && Math.random() < 0.4) {
              LS.State.addLog("normal", "夜宿破庙荒野寒暑侵衣，骨节隐隐发凉（寒毒 +2）。");
            }
          }
          if (inMarketTown && chosenTier === "deluxe") {
            LS.Data.BODY_PARTS.forEach(function (bp) {
              if (a.wounds[bp.id].ext > 0) a.wounds[bp.id].ext = Math.max(0, a.wounds[bp.id].ext - 1);
              if (a.wounds[bp.id].int > 0 && Math.random() < 0.35) a.wounds[bp.id].int = Math.max(0, a.wounds[bp.id].int - 1);
            });
          }
        } else {
          var minFoodPrice = self.calcLodgingCost("camp", a.x, a.y, hasShelter);
          var needCampCost = Math.round(minFoodPrice * partyMult);
          var halfCost = Math.max(10, Math.ceil(needCampCost * 0.5));
          // v2.2.1 断粮濒死前：困顿 NPC 东家自动卖铺换粮，玩家在饿殍险境下触发破锁典卖求生抽签
          if (LS.State.getTotalWen(a) < halfCost) {
            if (!a.isPlayer && prevStarve >= 2 && Array.isArray(a.estates) && a.estates.length > 0 &&
                LS.Industry && LS.Industry.tryNpcDistressSellDeed) {
              LS.Industry.tryNpcDistressSellDeed(a, needCampCost * 6, "断粮饥馑急售铺面换粮");
            } else if (a.isPlayer && prevStarve >= Math.max(5, self.getMaxStarveDays(a) - 4) &&
                       LS.Inventory && LS.Inventory.tryDesperateUnlockLiquidation) {
              LS.Inventory.tryDesperateUnlockLiquidation(a, needCampCost * 4, "断粮垂死饥馑求生", 2.45);
            }
          }
          var curCash = LS.State.getTotalWen(a);

          if (curCash >= halfCost) {
            LS.State.payWen(a, halfCost, true);
            a.starveDays = prevStarve;
            self.applyFedStamina(a, 4);

            var wagePaidHalf = 0;
            followers.forEach(function (fm) {
              self.applyFedStamina(fm, 4);
              if (fm.partyWageWen > 0) {
                if (LS.State.payWen(a, fm.partyWageWen, true)) {
                  LS.State.addWen(fm, fm.partyWageWen);
                  wagePaidHalf += fm.partyWageWen;
                } else {
                  LS.State.leaveParty(fm);
                  if (a.isPlayer) LS.State.addLog("combat", "【护卫散去】无力支付日薪 " + LS.State.fmtWen(fm.partyWageWen) + "，雇佣护卫【" + fm.name + "】拂袖离队！");
                }
              }
            });

            if (a.isPlayer) {
              a.lastLivingStr = "杂糠半饱 -" + LS.State.fmtWen(halfCost + wagePaidHalf) +
                " (粮价" + mg.toFixed(2) + "x · 饥饿未恶化" + (a.starveDays > 0 ? ("·余饥" + a.starveDays + "日") : "") + ")";
            }
          } else {
            a.starveDays = prevStarve + 1;
            var maxStarve = self.getMaxStarveDays(a);

            if (a.starveDays >= 9) {
              a.stamina = Math.min(15, Math.max(0, a.stamina - 8));
              a.wounds.torso.int = LS.State.clamp(a.wounds.torso.int + 4, 0, 120);
            } else if (a.starveDays >= 4) {
              a.stamina = Math.max(0, a.stamina - 8);
            }

            if (a.isPlayer) {
              var stageName = a.starveDays >= 9 ? "饿殍濒死" : (a.starveDays >= 4 ? "饥寒交迫" : "腹中饥馁");
              a.lastLivingStr = "断粮【" + stageName + "】(已饿 " + a.starveDays + "/" + maxStarve + " 日 · 余钱" + curCash + "文 / 杂糠需" + halfCost + "文)";
              if (a.starveDays === 1 || a.starveDays === 4 || a.starveDays === 9 || a.starveDays % 3 === 0) {
                LS.State.addLog(
                  "combat",
                  "【" + stageName + "】随身仅余 " + curCash + "文（全饱糙饼需 " + needCampCost + "文 / 半饱杂糠需 " + halfCost + "文），已断粮 " + a.starveDays + "/" + maxStarve + " 日" +
                  (a.starveDays >= 9 ? "（脏腑亏空内伤+4，体力锁死15）！" : (a.starveDays >= 4 ? "（气力大损，无法主动切磋）！" : "！"))
                );
              }
            }

            if (a.starveDays >= maxStarve || (a.wounds.torso.ext + a.wounds.torso.int >= 125)) {
              LS.State.killActor(a, "乱世饥馑断粮 " + a.starveDays + " 日，饿殍于道", null);
              return;
            }
          }
        }

        if (prevStarve !== a.starveDays && LS.Events && LS.Events.refreshResultTraits) {
          LS.Events.refreshResultTraits(a);
        }
      });
    }
  });
})(window.LS = window.LS || {});
