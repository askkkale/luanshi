(function (LS) {
  "use strict";

  LS.World = LS.World || {};

  LS.extend(LS.World, {
    // =========================================================================
    // 每日食宿、粮价联动、门派公厨扣库与三阶饥饿生理结算
    // =========================================================================
    getMaxStarveDays: function (actor) {
      var con = (actor && actor.attrs && actor.attrs.con) ? actor.attrs.con : 20;
      return 12 + Math.floor(con / 5);
    },

    calcLodgingCost: function (lodId, x, y, inMarketTown) {
      var mg = this.getLocalGrainMult(x, y);
      if (!inMarketTown) {
        return Math.max(6, Math.round(16 * mg));
      }
      var meta = LS.Data.getLodgingMeta(lodId || "inn");
      return (meta.roomWen || 0) + Math.max(6, Math.round((meta.foodBaseWen || 16) * mg));
    },

    getSurvivalExitWen: function (x, y) {
      var mg = this.getLocalGrainMult(x, y);
      var campOne = Math.max(6, Math.round(16 * mg));
      return Math.max(campOne * 3, Math.round(50 * Math.min(1, mg)));
    },

    applyFedStamina: function (actor, baseStamAdd) {
      var sd = actor.starveDays || 0;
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
      actor.stamina = LS.State.clamp(actor.stamina + add, 0, 100);
    },

    runDailyLiving: function () {
      var self = this;
      var s = LS.State.current;
      if (!s) return;
      var season = this.getSeason();
      var isExtremeWeather = season === "冬" || season === "夏";
      var allActors = [s.player].concat(s.npcs);

      allActors.forEach(function (a) {
        if (!a || !a.alive) return;
        if (a.partyLeaderId) {
          var pld = LS.State.findActor(a.partyLeaderId);
          if (pld && pld.alive) return;
          a.partyLeaderId = null;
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
        var inMarketTown = t.hasMarket && a.z === 0;
        var mg = self.getLocalGrainMult(a.x, a.y);
        var cartMeta = LS.Data.getCartMeta(a.cartId || "cart_none");
        var cartWen = cartMeta ? cartMeta.upkeepWen : 0;

        // 1. 官粥棚包饭差事
        if (a.freeMealTick === s.tick) {
          if (cartWen > 0 && LS.State.getWen(a) >= cartWen) LS.State.payWen(a, cartWen, false);
          a.starveDays = Math.max(0, prevStarve - 2);
          self.applyFedStamina(a, 18);
          if (a.isPlayer) {
            a.lastLivingStr = "官粥棚管饭 0文" + (cartWen > 0 ? (" (车马-" + cartWen + "文)") : "");
          }
          if (prevStarve !== a.starveDays && LS.Events && LS.Events.refreshResultTraits) LS.Events.refreshResultTraits(a);
          return;
        }

        // 2. 荒野山野觅食果腹（已于白昼猎食充饥）
        if (a.wildForagedTick === s.tick) {
          if (cartWen > 0 && LS.State.getWen(a) >= cartWen) LS.State.payWen(a, cartWen, false);
          self.applyFedStamina(a, 12);
          if (a.isPlayer) {
            a.lastLivingStr = "山野觅食果腹 0文" + (a.starveDays > 0 ? (" (余饥 " + a.starveDays + " 日)") : "");
          }
          if (isExtremeWeather && Math.random() < 0.08) {
            a.poisons.cold = LS.State.clamp((a.poisons.cold || 0) + 2, 0, 100);
          }
          if (LS.Events && LS.Events.refreshResultTraits) LS.Events.refreshResultTraits(a);
          return;
        }

        // 3. 门派驻地公厨管饭（实扣本派公库 12文 × 当地粮价倍率）
        if (a.factionId) {
          var fac = LS.State.getFaction(a.factionId);
          if (fac && a.x === fac.x && a.y === fac.y) {
            var messCost = Math.max(5, Math.round(LS.Data.MESS_HALL.treasuryFoodBaseWen * mg));
            if (LS.State.payFactionWen(fac, messCost)) {
              if (cartWen > 0 && LS.State.getWen(a) >= cartWen) LS.State.payWen(a, cartWen, false);
              a.starveDays = Math.max(0, prevStarve - LS.Data.MESS_HALL.starveRecover);
              self.applyFedStamina(a, LS.Data.MESS_HALL.stamAdd);
              if (a.isPlayer) {
                a.lastLivingStr = "本派公厨管饱 (个人0文 / 公库-" + messCost + "文，粮价" + mg.toFixed(2) + "x)";
              }
              if (prevStarve !== a.starveDays && LS.Events && LS.Events.refreshResultTraits) LS.Events.refreshResultTraits(a);
              return;
            } else if (a.isPlayer && s.day % 5 === 1) {
              LS.State.addLog("combat", "【山门断炊】【" + fac.name + "】公库银粮耗尽，公厨无米下锅，只得自掏腰包觅食！");
            }
          }
        }

        // 4. 个人（及同道全队共锅）铜钱结算食宿
        var followers = LS.State.getPartyMembers(a, false);
        var adultFollowers = followers.filter(function (f) { return !LS.State.isChild(f); });
        var childFollowers = followers.filter(function (f) { return LS.State.isChild(f); });
        var partyMult = 1 + adultFollowers.length + childFollowers.length * 0.5;

        var tierOrder = ["camp"];
        if (inMarketTown && !a.seekingLivelihood) {
          if (a.lodging === "deluxe") tierOrder = ["deluxe", "inn", "camp"];
          else if (a.lodging === "inn") tierOrder = ["inn", "camp"];
        }

        var chosenTier = null;
        var chosenFoodCost = 0;
        for (var ti = 0; ti < tierOrder.length; ti++) {
          var tid = tierOrder[ti];
          var fc = Math.round(self.calcLodgingCost(tid, a.x, a.y, inMarketTown) * partyMult);
          var needTotal = tid === "camp" ? fc : (fc + cartWen);
          if (LS.State.getWen(a) >= needTotal) {
            chosenTier = tid;
            chosenFoodCost = fc;
            break;
          }
        }

        if (chosenTier) {
          LS.State.payWen(a, chosenFoodCost, false);
          var paidCart = 0;
          if (cartWen > 0 && LS.State.getWen(a) >= cartWen) {
            LS.State.payWen(a, cartWen, false);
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
            var tierLabel = !inMarketTown ? "野宿糙粮" : usedMeta.name;
            if (inMarketTown && chosenTier !== a.lodging) {
              tierLabel += a.seekingLivelihood ? "(谋生节流)" : "(余钱降级)";
            }
            a.lastLivingStr = tierLabel + (followers.length ? ("·" + (followers.length + 1) + "人共锅") : "") +
              " -" + LS.State.fmtWen(chosenFoodCost + paidCart + wagePaidTotal) +
              " (粮价" + mg.toFixed(2) + "x" + (a.starveDays > 0 ? ("·余饥" + a.starveDays + "日") : "") + ")";
          }

          if ((chosenTier === "camp" || !inMarketTown) && (isExtremeWeather || t.id === "water") && Math.random() < 0.09) {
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
            a.hidden.sensitivity = Math.max(10, a.hidden.sensitivity - 1);
          }
        } else {
          // 5. 买不起全额破庙糙食：绝不没收清零随身血汗钱！先检查是否够买「半份杂糠饼」吊命缓冲
          var minFoodPrice = self.calcLodgingCost("camp", a.x, a.y, inMarketTown);
          var needCampCost = Math.round(minFoodPrice * partyMult);
          var halfCost = Math.max(10, Math.ceil(needCampCost * 0.5));
          var curCash = LS.State.getWen(a);

          if (curCash >= halfCost) {
            LS.State.payWen(a, halfCost, false);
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
