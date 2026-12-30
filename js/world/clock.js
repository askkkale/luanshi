(function (LS) {
  "use strict";

  LS.World = LS.World || {};

  LS.extend(LS.World, {
    timer: null,

    // =========================================================================
    // 单机世界时钟主循环（1 Tick = 1 日）
    // =========================================================================
    stepDay: function (skipPlayerAction, batchSilent) {
      var s = LS.State.current;
      if (!s || !s.player || !s.player.alive) {
        this.setSpeed(0);
        return;
      }

      if (!s.destinyConfirmed) {
        s.destinyConfirmed = true;
        if (s._preDestinyBase) delete s._preDestinyBase;
      }
      s.tick += 1;
      s.day += 1;

      var p = s.player;
      if (p.travel) {
        p.travel.daysLeft -= 1;
        p.stamina = Math.max(10, p.stamina - 8);
        if (p.travel.daysLeft <= 0) {
          p.x = p.travel.tx;
          p.y = p.travel.ty;
          p.z = p.travel.tz;
          p.travel = null;
          LS.State.syncPartyPosition(p);
          LS.State.addLog("normal", "跋涉抵达 (" + p.x + "," + p.y + "," + p.z + ") · " + this.getZoneTitle(p.x, p.y, p.z) + "。");
          if (p.autoDest && p.x === p.autoDest.x && p.y === p.autoDest.y && p.z === p.autoDest.z) {
            p.autoDest = null;
            LS.State.addLog("wealth", "【行旅抵达】你已按路引抵达 (" + p.x + "," + p.y + "," + p.z + ") · " + this.getZoneTitle(p.x, p.y, p.z) + "（已自动暂停）。");
            if (s.speed > 0) this.setSpeed(0);
          }
        } else if (!skipPlayerAction) {
          LS.State.addLog("normal", "行旅跋涉途中（距目的地尚余 " + p.travel.daysLeft + " 日）...");
        }
      }

      // 清理任期届满的外州总坛巡察长老 & 推进十月怀胎分娩
      for (var ni = s.npcs.length - 1; ni >= 0; ni--) {
        var npcI = s.npcs[ni];
        if (npcI.isInspector && s.tick >= (npcI.leaveTick || 0)) {
          var iFac = LS.State.getFaction(npcI.factionId);
          if (iFac && iFac.inspectorNpcId === npcI.id) iFac.inspectorNpcId = null;
          LS.State.addLog("world", "【巡察返宗】外州总坛巡察长老【" + npcI.name + "】视察期满，动身返回总坛。");
          s.npcs.splice(ni, 1);
        }
      }
      var allPreg = [p].concat(s.npcs);
      allPreg.forEach(function (mom) {
        if (mom && mom.alive && mom.pregnancy && s.tick >= mom.pregnancy.dueTick) {
          var preg = mom.pregnancy;
          mom.pregnancy = null;
          s.npcSeq = (s.npcSeq || 450) + 1;
          var baby = LS.State.createActor("npc_" + s.npcSeq, 1, false, "child");
          var father = LS.State.findActor(preg.fatherId);
          var surname = (preg.forced ? mom.name : (father ? father.name : mom.name)).charAt(0);
          baby.name = surname + baby.name.slice(1);
          baby.x = mom.x; baby.y = mom.y; baby.z = mom.z;
          baby.rank = "亲生幼童"; baby.roleTag = "亲生幼童";
          baby.birthParentId = preg.fatherId || null;
          baby.birthParentName = father ? father.name : (preg.fatherName || "生父");
          LS.Data.MARTIAL_ALL_SKILLS.forEach(function (sk) {
            if (mom.skills[sk] && baby.skills[sk]) {
              var fApt = (father && father.skills[sk]) ? father.skills[sk].apt : 45;
              baby.skills[sk].apt = LS.State.clamp(Math.round((mom.skills[sk].apt + fApt) * 0.5) + LS.State.randInt(-10, 12), 18, 96);
            }
          });
          LS.State.adjustRel(mom, baby, { favor: 60 }, "亲子");
          LS.State.adjustRel(baby, mom, { favor: 60, grace: 50 }, "生母");
          if (father && father.alive) {
            LS.State.adjustRel(father, baby, { favor: preg.forced ? 15 : 55 }, "亲子");
            LS.State.adjustRel(baby, father, { favor: preg.forced ? 0 : 50, hatred: preg.forced ? 25 : 0 }, preg.forced ? "孽缘生父" : "生父");
          }
          s.npcs.push(baby);
          if (s.auditStats) s.auditStats.birthsTotal = (s.auditStats.birthsTotal || 0) + 1;
          LS.State.joinParty(mom, baby, "亲子", 0);
          LS.State.recordLife(mom, "十月怀胎诞下" + (baby.gender === "男" ? "麟儿" : "千金") + "【" + baby.name + "】", { kindness: preg.forced ? -2 : 4 }, true);
          if (mom.isPlayer || (father && father.isPlayer)) {
            LS.State.addLog("important", "【喜得麟儿】" + mom.name + "历经十月怀胎，诞下" + baby.gender + "婴【" + baby.name + "】（已自动随队抚养）！");
          }
        }
      });

      var isNewMonth = false;
      var isNewYear = false;
      if (s.day > 30) {
        s.day = 1;
        s.month += 1;
        isNewMonth = true;
      }
      if (s.month > 12) {
        s.month = 1;
        s.year += 1;
        isNewYear = true;
      }

      if (isNewYear) {
        p.age += 1;
        s.npcs.forEach(function (n) {
          if (!n.alive) return;
          n.age += 1;
          if (n.age === 16 && (n.rank === "少年" || n.rank === "流民孤童" || n.rank === "市井小童" || n.rank === "药铺学徒" || n.rank === "分舵学徒" || n.rank === "小沙弥" || n.rank === "军营小厮" || n.rank === "山门学徒")) {
            var cFac = n.factionId ? LS.State.getFaction(n.factionId) : null;
            n.rank = cFac ? LS.Data.getRankTitle(cFac, 0) : "散人";
            n.roleTag = "";
            if (cFac && (!n.bookProgress || Object.keys(n.bookProgress).length === 0) && LS.State.grantInitialFactionManuals) {
              LS.State.grantInitialFactionManuals(n, cFac);
            }
            if (LS.State.deriveOccupationId) n.occupationId = LS.State.deriveOccupationId(n);
            if (n.adoptedById === p.id) {
              LS.State.addLog("important", "【少年及冠】你收养的【" + n.name + "】年满十六岁，已然长成少年侠客模样。");
            }
          }
        });
        LS.State.addLog("world", "【岁律更新】乱世第 " + s.year + " 年春正月至，你年满 " + p.age + " 岁。");
      }

      if (isNewMonth && p.alive) {
        // v2.1.6_3 初一清晨推进新月天下大势与外州总坛巡察下州（与上月末大潮预告严格对齐，绝不混入上月月报）
        this.evolveFactionsMonthly();
      }

      this.tickMarketStocksDaily();
      if (this.tickPunishmentsDaily) {
        this.tickPunishmentsDaily();
      }
      // 每日推进非轮询日的在途「四方行商」移动 1 格，保证跨城粮道畅通不亏路费
      if (LS.Events && LS.Events.Commerce && LS.Events.Commerce.stepMerchantDailyTravel) {
        for (var mi = 0; mi < s.npcs.length; mi++) {
          var mNpc = s.npcs[mi];
          if (mNpc && mNpc.alive && mNpc.roleTag === "四方行商" && ((mi + s.tick) % 4 !== 0)) {
            LS.Events.Commerce.stepMerchantDailyTravel(mNpc);
          }
        }
      }
      LS.Events.runDailyTick(!!skipPlayerAction || !!p.travel);

      if (p.alive) {
        this.runDailyLiving();
        if (LS.Events && LS.Events.Auction && LS.Events.Auction.tickDaily) {
          LS.Events.Auction.tickDaily();
        }
        // v2.1.6 周期性天下大潮提前半月放风预告（年中/岁末校考 & 外州总坛巡察下州）
        if (s.day === 15) {
          var upcomingM = (s.month % 12) + 1;
          if (upcomingM === 6 || upcomingM === 12) {
            var examName = upcomingM === 12 ? "腊月岁末大比" : "仲夏年中校考";
            LS.State.pushRumor("0,0", "【大潮放风】半月后逢各派与洛州镇守府「" + examName + "」，功勋与武艺充足的外门及基层子弟可登台较艺夺席晋升！", "sect");
          }
          (s.factions || []).forEach(function (fc) {
            if (fc && !fc.isHQ && fc.inspectMonth === upcomingM) {
              var cityK = (fc.z >= 0) ? (fc.x + "," + fc.y) : "0,0";
              LS.State.pushRumor(cityK, "【大潮放风】传闻外州总坛巡察长老将于下月初驾临【" + fc.name + "】视察半月，届时携二三品镇派真传考校门人！", "sect");
            }
          });
        }
      }

      // v2.1.6_3 / v2.2.0 每月 30 日（晦日）日落：先执行27铺人事考评与查账，再统一结算月俸保养并归档当月《江湖月报》
      if (p.alive && s.day === 30) {
        if (LS.Industry && LS.Industry.runMonthlyShopEvaluations) {
          LS.Industry.runMonthlyShopEvaluations();
        }
        this.runMonthlyEconomy();
        if (p.alive && LS.State.generateMonthlyReport) {
          LS.State.generateMonthlyReport(s, !!batchSilent);
          var nextSnapMonth = (s.month % 12) + 1;
          var nextSnapYear = (s.month === 12) ? (s.year + 1) : s.year;
          s.monthStartSnap = LS.State.captureMonthStartSnap(s, nextSnapYear, nextSnapMonth);
        }
      }

      if (!batchSilent) {
        LS.State.save();
        if (LS.UI && LS.UI.renderAll) {
          LS.UI.renderAll();
        }
      }
    },

    setSpeed: function (sp) {
      var self = this;
      if (!LS.State.current) return;
      LS.State.current.speed = sp;
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
      var intervals = { 1: 1350, 3: 420, 9: 85 };
      if (intervals[sp] && LS.State.current.player && LS.State.current.player.alive) {
        this.timer = setInterval(function () {
          self.stepDay(false);
        }, intervals[sp]);
      }
      if (LS.UI && LS.UI.updateSpeedButtons) {
        LS.UI.updateSpeedButtons();
      }
    }
  });
})(window.LS = window.LS || {});
