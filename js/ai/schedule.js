(function (LS) {
  "use strict";

  // ===========================================================================
  // EA v2.2.1 每日动态精力与「明面安排 × 暗面自走」连续占比日程引擎
  // 1. 动态精力上限：上房120 / 通铺与山门公厨100 / 官驿95 / 破庙露宿80 + 体魄微调 - 饥伤毒折损 -> [25, 130]
  // 2. 身份必办占槽：全天入室学徒 85% | 半日小工 45 | 7品专席/账房/护院 35 | 6品大掌柜 25 | 5品东家 0
  // 3. 连续心神占比：alpha_base 由自律/探索派生 (12%~28%)，S_plan = (1-alpha_base)*r_plan，S_auto = 1 - S_plan
  // ===========================================================================
  LS.Schedule = LS.Schedule || {};

  var TASK_CATALOG = [
    { type: "study_manual", name: "研读秘籍", cost: 25, desc: "参悟未满武谱；读满或卡瓶颈时自动顺延演武并可停表" },
    { type: "train_martial", name: "演武修习", cost: 30, desc: "演练指定武学（或主修+补齐滞后内功），可叠排两轮苦修" },
    { type: "study_lit", name: "识字进学", cost: 25, desc: "私塾听学、山门启蒙或字卷研读，突破秘籍与百工识字关隘" },
    { type: "train_craft", name: "百工专修", cost: 30, desc: "自修选定的 18 项百工技艺（医/毒/锻/算/鉴/庖/农/巧等）" },
    { type: "work_job", name: "街头/山野营生", cost: 45, desc: "按招工榜选定活计打工、山野采猎刨矿或跨城跑商" },
    { type: "social_tea", name: "茶肆交游", cost: 25, desc: "寻同格人物品茗纵谈、结交人脉眼线" },
    { type: "spar_peer", name: "寻人切磋", cost: 25, desc: "与同格实力相近武人点到为止拆招印证" },
    { type: "faction_merit", name: "门派办差", cost: 35, desc: "为所属宗门/官衙操办差务攒贡献功绩并尝试晋升" },
    { type: "detox_rest", name: "运功逼毒调养", cost: 25, desc: "运气排解郁毒奇毒，加速内外伤势愈合" },
    { type: "wander_survey", name: "游历勘测", cost: 40, desc: "四方漫游并勘测当前地界深层矿脉秘道" }
  ];

  var _taskSeq = 1;

  LS.extend(LS.Schedule, {
    TASK_CATALOG: TASK_CATALOG,

    getTaskMeta: function (type) {
      for (var i = 0; i < TASK_CATALOG.length; i++) {
        if (TASK_CATALOG[i].type === type) return TASK_CATALOG[i];
      }
      return TASK_CATALOG[1];
    },

    calcMaxEnergy: function (actor) {
      if (!actor) return 100;
      var t = (LS.World && LS.World.getTerrainAt) ? LS.World.getTerrainAt(actor.x, actor.y, actor.z) : { hasMarket: true };
      var atMess = (LS.Events && LS.Events.isAtFundedSectHQ) ? LS.Events.isAtFundedSectHQ(actor) : false;
      var inMarket = !!(t && t.hasMarket && actor.z === 0);
      var inPost = !!(!inMarket && t && t.hasPostStation && actor.z === 0);
      var lod = actor.lodging || "inn";

      var base = 80;
      if (atMess) {
        base = 100;
      } else if (inMarket) {
        base = lod === "deluxe" ? 120 : (lod === "camp" ? 80 : 100);
      } else if (inPost) {
        base = lod === "camp" ? 80 : 95;
      }

      var con = (actor.attrs && actor.attrs.con) || 50;
      var conAdd = Math.round((con - 50) * 0.20);
      var hStage = (LS.Combat && LS.Combat.getHungerStage) ? LS.Combat.getHungerStage(actor) : 0;
      var hPen = hStage >= 3 ? 50 : (hStage === 2 ? 28 : (hStage === 1 ? 10 : 0));
      var wSum = LS.State.totalWounds ? LS.State.totalWounds(actor).sum : 0;
      var pSum = LS.State.totalPoisons ? LS.State.totalPoisons(actor) : 0;
      var wpPen = Math.min(45, Math.round(wSum * 0.22 + pSum * 0.30));

      return LS.State.clamp(base + conAdd - hPen - wpPen, 25, 130);
    },

    calcAlphaBase: function (actor) {
      var h = (actor && actor.hidden) || {};
      var disc = h.discipline !== undefined ? h.discipline : 50;
      var expl = h.explore !== undefined ? h.explore : 50;
      return LS.State.clamp(0.20 - (disc - 50) * 0.0012 + (expl - 50) * 0.0010, 0.12, 0.28);
    },

    ensureSchedule: function (actor) {
      if (!actor) return null;
      if (!actor.schedule || typeof actor.schedule !== "object" || !Array.isArray(actor.schedule.tasks)) {
        this.initDefaultSchedule(actor);
      }
      var sc = actor.schedule;
      if (sc.prioritizeSectDuty === undefined) sc.prioritizeSectDuty = true;
      if (sc.craftSkillId === undefined) sc.craftSkillId = "yishu";
      if (!sc.pauseOn || typeof sc.pauseOn !== "object") {
        sc.pauseOn = { manualDone: true, breakGate: true, lowFunds: true, heavyWound: true };
      }
      return sc;
    },

    initDefaultSchedule: function (actor) {
      if (!actor) return null;
      var bestCraft = "yishu";
      var bestLv = -1;
      (LS.Data.SKILL_GROUPS || []).forEach(function (g) {
        (g.items || []).forEach(function (it) {
          if (LS.Data.MARTIAL_ALL_SKILLS.indexOf(it.id) !== -1) return;
          var lv = (actor.skills && actor.skills[it.id]) ? actor.skills[it.id].lv : 0;
          if (lv > bestLv) { bestLv = lv; bestCraft = it.id; }
        });
      });

      var tasks = [];
      var mk = function (type) { return { id: "st_" + (_taskSeq++), type: type }; };
      var hasEstate = Array.isArray(actor.estates) && actor.estates.length > 0;
      var ind = (actor.jobSlotId && LS.Industry) ? LS.Industry.getIndustryById(actor.jobSlotId) : null;
      var pt = (ind && LS.Industry && LS.Industry.getActorPostType) ? LS.Industry.getActorPostType(actor, ind) : "";

      if (pt === "apprentice") {
        tasks = [];
      } else if (pt === "laborer" || pt === "staff" || pt === "accountant" || pt === "guard" || pt === "manager") {
        tasks = [mk("study_manual"), mk("train_martial")];
      } else if (actor.factionId || hasEstate) {
        tasks = [mk("study_manual"), mk("train_martial"), mk("train_martial")];
      } else {
        tasks = [mk("work_job"), mk("study_manual"), mk("train_martial")];
      }

      actor.schedule = {
        tasks: tasks,
        prioritizeSectDuty: true,
        craftSkillId: bestCraft,
        pauseOn: {
          manualDone: true,
          breakGate: true,
          lowFunds: true,
          heavyWound: true
        }
      };
      return actor.schedule;
    },

    onCareerChanged: function (actor) {
      if (!actor || !actor.isPlayer) return;
      var sc = this.ensureSchedule(actor);
      var ind = (actor.jobSlotId && LS.Industry) ? LS.Industry.getIndustryById(actor.jobSlotId) : null;
      var pt = (ind && LS.Industry && LS.Industry.getActorPostType) ? LS.Industry.getActorPostType(actor, ind) : "";
      if (pt) {
        sc.tasks = sc.tasks.filter(function (t) { return t && t.type !== "work_job"; });
        if (!sc.tasks.length && pt !== "apprentice") {
          sc.tasks.push({ id: "st_" + (_taskSeq++), type: "study_manual" });
          sc.tasks.push({ id: "st_" + (_taskSeq++), type: "train_martial" });
        }
      }
    },

    addTask: function (actor, type) {
      var sc = this.ensureSchedule(actor);
      if (!sc || sc.tasks.length >= 5) return false;
      sc.tasks.push({ id: "st_" + (_taskSeq++), type: type });
      this._syncLegacyIntentHint(actor, sc);
      return true;
    },

    removeTask: function (actor, idx) {
      var sc = this.ensureSchedule(actor);
      if (!sc || idx < 0 || idx >= sc.tasks.length) return false;
      sc.tasks.splice(idx, 1);
      this._syncLegacyIntentHint(actor, sc);
      return true;
    },

    moveTask: function (actor, idx, dir) {
      var sc = this.ensureSchedule(actor);
      var to = idx + dir;
      if (!sc || idx < 0 || idx >= sc.tasks.length || to < 0 || to >= sc.tasks.length) return false;
      var tmp = sc.tasks[idx];
      sc.tasks[idx] = sc.tasks[to];
      sc.tasks[to] = tmp;
      return true;
    },

    clearTasks: function (actor) {
      var sc = this.ensureSchedule(actor);
      if (sc) sc.tasks = [];
    },

    _syncLegacyIntentHint: function (actor, sc) {
      if (!actor || !sc || !sc.tasks.length) { actor.intent = "wander"; return; }
      var t0 = sc.tasks[0].type;
      if (t0 === "work_job") actor.intent = "wealth";
      else if (t0 === "social_tea") actor.intent = "social";
      else if (t0 === "faction_merit") actor.intent = "power";
      else if (t0 === "detox_rest") actor.intent = "survive";
      else if (t0 === "wander_survey") actor.intent = "wander";
      else actor.intent = "martial";
    },

    getMandatoryDutyInfo: function (actor, maxE) {
      var mE = maxE || this.calcMaxEnergy(actor);
      var sc = this.ensureSchedule(actor);
      if (actor.jobSlotId && LS.Industry && LS.Industry.getIndustryById) {
        var ind = LS.Industry.getIndustryById(actor.jobSlotId);
        if (ind) {
          var pt = LS.Industry.getActorPostType(actor, ind);
          var rTitle = LS.Industry.getActorJobRoleTitle(actor);
          var wage = LS.Industry.calcPostDailyWage(ind, actor, pt);
          var onSite = (actor.x === ind.x && actor.y === ind.y && actor.z === 0 && !actor.travel);
          var cost = pt === "apprentice"
            ? Math.round(mE * 0.85)
            : (pt === "laborer" ? Math.min(mE, 45) : (pt === "manager" ? Math.min(mE, 25) : Math.min(mE, 35)));
          return {
            kind: "shop_" + pt,
            ind: ind,
            postType: pt,
            onSite: onSite,
            title: ind.name + "·" + rTitle + (pt === "apprentice" ? "（全天随师学艺）" : (pt === "laborer" ? "（半日杂活）" : "（铺面坐班）")),
            cost: onSite ? cost : 0,
            plannedCost: cost,
            incomeEst: onSite ? wage : 0
          };
        }
      }
      if (actor.factionId && sc.prioritizeSectDuty !== false) {
        var fac = LS.State.getFaction(actor.factionId);
        var quota = LS.State.getDutyQuota(actor);
        if (fac && quota > 0 && (actor.monthDutyDays || 0) < quota) {
          var atHQ = (actor.x === fac.x && actor.y === fac.y && actor.z === fac.z);
          return {
            kind: "sect_duty",
            fac: fac,
            quota: quota,
            onSite: atHQ,
            title: fac.name.split("·")[0] + "·月度当差 (" + (actor.monthDutyDays || 0) + "/" + quota + "日)",
            cost: atHQ ? Math.min(mE, 50) : 0,
            plannedCost: Math.min(mE, 50),
            incomeEst: 0
          };
        }
      }
      if (Array.isArray(actor.estates) && actor.estates.length > 0 && LS.Industry) {
        var estIncome = LS.Industry.getExpectedDailyPassiveWen(actor);
        return {
          kind: "estate_owner",
          onSite: true,
          title: "红契东家（铺面自转·0精力占用）",
          cost: 0,
          plannedCost: 0,
          incomeEst: estIncome
        };
      }
      return { kind: "none", onSite: true, title: "自由之身（无坐班占槽）", cost: 0, plannedCost: 0, incomeEst: 0 };
    },

    computeSchedulePreview: function (actor) {
      var sc = this.ensureSchedule(actor);
      var maxE = this.calcMaxEnergy(actor);
      var duty = this.getMandatoryDutyInfo(actor, maxE);
      var rem = Math.max(0, maxE - duty.plannedCost);
      var fitted = [];
      var overflow = [];
      (sc.tasks || []).forEach(function (tk, idx) {
        var meta = LS.Schedule.getTaskMeta(tk.type);
        if (rem >= meta.cost) {
          rem -= meta.cost;
          fitted.push({ idx: idx, task: tk, meta: meta });
        } else {
          overflow.push({ idx: idx, task: tk, meta: meta });
        }
      });
      var usedE = maxE - rem;
      var rPlan = LS.State.clamp(usedE / Math.max(1, maxE), 0, 1);
      var alphaBase = this.calcAlphaBase(actor);
      var sPlan = (1 - alphaBase) * rPlan;
      var sAuto = 1 - sPlan;
      return {
        maxE: maxE,
        duty: duty,
        fitted: fitted,
        overflow: overflow,
        freeE: rem,
        usedE: usedE,
        rPlan: rPlan,
        alphaBase: alphaBase,
        sPlan: sPlan,
        sAuto: sAuto
      };
    },

    getShortSummaryText: function (actor) {
      var pv = this.computeSchedulePreview(actor);
      var names = [];
      if (pv.duty.plannedCost > 0) names.push(pv.duty.title.split("（")[0]);
      pv.fitted.forEach(function (f) {
        if (f.meta.type === "train_craft") {
          names.push("修" + LS.Data.getSkillName(actor.schedule.craftSkillId || "yishu"));
        } else {
          names.push(f.meta.name);
        }
      });
      if (!names.length) return "全留白自由闯荡 (精力" + pv.maxE + ")";
      return names.slice(0, 3).join(" + ") + " (" + pv.usedE + "/" + pv.maxE + ")";
    },

    _triggerPauseBreakpoint: function (reasonText) {
      var s = LS.State.current;
      if (!s || (s.speed || 0) <= 0) return;
      if (LS.World && LS.World.setSpeed) {
        LS.World.setSpeed(0);
      }
      LS.State.addLog("important", "【日程节点停表】" + reasonText + "（已自动暂停，可前往【日程】调整后续安排）。");
    },

    // =========================================================================
    // 每日玩家日程主执行器（明面排程 × 暗面大五自走穿插推演）
    // =========================================================================
    runPlayerScheduledDay: function (player, hereNpcs) {
      var s = LS.State.current;
      if (!s || !player || !player.alive) return;
      if ((player.busyUntilTick || player.busyTick || 0) >= s.tick) return;

      // 1. 囹圄、街头枷号、危重急救与主动路引行旅优先接管
      if (player.prison || player.cangue || (player.cangueDays || 0) > 0) {
        LS.Events.runIntentBrain(player, hereNpcs, 1);
        return;
      }

      player.activeOverrideTag = "";
      var t = LS.World.getTerrainAt(player.x, player.y, player.z);

      if (LS.Events.tryEvadeLocalHeat && LS.Events.tryEvadeLocalHeat(player)) {
        return;
      }
      LS.Events.tryLiquidateIdleCargo(player);

      if (LS.Events.hasCriticalWoundOrPoison(player)) {
        if (LS.Events.runEmergencyLayer(player, t, 1)) {
          player.activeOverrideTag = "保命急救";
          var scEm = this.ensureSchedule(player);
          if (scEm.pauseOn && scEm.pauseOn.heavyWound && (s.speed || 0) > 0) {
            this._triggerPauseBreakpoint("身负危重伤毒已转入保命急救");
          }
          return;
        }
      }

      if (player.autoDest) {
        LS.Events.runIntentBrain(player, hereNpcs, 1);
        return;
      }

      // 断粮绝境兜底求生（若日程未排营生且已断粮，切入迫于生计保命）
      var atMess = LS.Events.isAtFundedSectHQ(player);
      var passiveW = (LS.Industry && LS.Industry.getExpectedDailyPassiveWen) ? LS.Industry.getExpectedDailyPassiveWen(player) : 0;
      var hasShelter = (t.hasMarket || t.hasPostStation) && player.z === 0;
      var campOne = LS.World.calcLodgingCost("camp", player.x, player.y, hasShelter);
      if (!atMess && ((player.starveDays || 0) >= 1 || (LS.State.getTotalWen(player) + passiveW) < campOne)) {
        player.seekingLivelihood = true;
        player.activeOverrideTag = "迫于生计";
        LS.Events.runSurvivalLivelihoodStep(player, hereNpcs, "【迫于生计】", 1);
        return;
      }
      if (player.seekingLivelihood && (player.starveDays || 0) === 0 && (atMess || (LS.State.getTotalWen(player) + passiveW) >= campOne * 3)) {
        player.seekingLivelihood = false;
      }

      // 2. 计算今日可用动态精力与明暗连续份额
      var sc = this.ensureSchedule(player);
      var pv = this.computeSchedulePreview(player);
      player._lastScheduleRatio = {
        maxE: pv.maxE,
        usedE: pv.usedE,
        freeE: pv.freeE,
        alphaBase: pv.alphaBase,
        sPlan: pv.sPlan,
        sAuto: pv.sAuto
      };

      // 快照破阶关口与在修秘籍状态，用于日终检测新达成的停表节点
      var gatesBefore = {};
      Object.keys(player.skills || {}).forEach(function (sid) {
        if (LS.State.isAtBreakGate && LS.State.isAtBreakGate(player, sid)) gatesBefore[sid] = true;
      });
      var booksBefore = {};
      Object.keys(player.bookProgress || {}).forEach(function (bid) {
        var bm = LS.Data.getManualMeta(bid);
        if (bm) {
          var pctB = LS.State.getBookPct(player, bid);
          var maxB = LS.State.getBookSelfMaxPct(player, bm);
          booksBefore[bid] = (pctB >= 100 || pctB >= maxB);
        }
      });

      // 3. 晨间内在心魔/顿悟 + 前半段街巷自走呼吸（按 sAuto 连续缩放；若引发入狱/重伤/急报暂停则当场打断后续排程）
      if (LS.Events.runInternalTrigger(player, hereNpcs)) {
        if (!player.alive || player.prison || (s.speed === 0 && s.urgentBox.length > 0)) return;
      }
      var autoTriggeredMorning = false;
      var morningAutoProb = pv.sAuto * 0.34;
      if (Math.random() < morningAutoProb) {
        autoTriggeredMorning = LS.Events.runSocialTrigger(player, hereNpcs, Math.random() < 0.42);
        if (!autoTriggeredMorning && !player.prison && player.alive && Math.random() < 0.35) {
          autoTriggeredMorning = LS.Events.runEnvironmentTrigger(player);
        }
        if (!player.alive || player.prison || player.cangue || (player.cangueDays || 0) > 0 ||
            LS.Events.hasCriticalWoundOrPoison(player) || (s.speed === 0 && s.urgentBox.length > 0)) {
          return;
        }
      }

      // 4. 优先执行身份必办占槽（铺面返岗/学徒精修/宗门应卯）
      var planScale = LS.State.clamp(1 - pv.alphaBase * 0.35, 0.72, 0.96);
      if (pv.duty.kind.indexOf("shop_") === 0 && pv.duty.ind) {
        var myShop = pv.duty.ind;
        if (!pv.duty.onSite) {
          var shopHeat = (LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(player, myShop.x, myShop.y, 0) : 0;
          var shopWanted = (myShop.x === 0 && myShop.y === 0 && (player.bounty || 0) >= 3 && player.factionId !== "gov_luozhou");
          if (shopHeat <= 0 && !shopWanted) {
            LS.World.moveToward(player, myShop.x, myShop.y, 0);
            return;
          }
        } else if (pv.duty.postType === "apprentice") {
          player.activeOverrideTag = LS.Industry.getActorJobRoleTitle(player) + "·随师学艺";
          player.stamina = Math.max(8, (player.stamina || pv.maxE) - Math.round(pv.duty.cost * 0.25));
        } else {
          player.activeOverrideTag = LS.Industry.getActorJobRoleTitle(player) + "·在岗";
        }
      } else if (pv.duty.kind === "sect_duty" && pv.duty.fac) {
        var dFac = pv.duty.fac;
        if (!pv.duty.onSite) {
          var hqHeat = (LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(player, dFac.x, dFac.y, dFac.z) : 0;
          if (hqHeat === 0 && LS.World.moveToward(player, dFac.x, dFac.y, dFac.z)) {
            player.activeOverrideTag = "返山应卯";
            return;
          }
        } else {
          player.activeOverrideTag = "门派当差 " + Math.min(pv.duty.quota, (player.monthDutyDays || 0) + 1) + "/" + pv.duty.quota + "日";
          LS.Events.runFactionDutyStep(player, dFac, pv.duty.quota, 1);
        }
      }

      // 5. 逐项执行玩家排入的日程事项
      for (var i = 0; i < pv.fitted.length; i++) {
        if (!player.alive || player.prison || player.travel) break;
        var item = pv.fitted[i];
        this._executeSingleTask(player, hereNpcs, item.meta, sc, planScale);
      }

      // 6. 留白余力调息回血 + 傍晚街巷自走呼吸
      if (player.alive && !player.prison) {
        if (pv.freeE >= 15) {
          var healPts = Math.max(1, Math.round(pv.freeE / 18));
          LS.Data.BODY_PARTS.forEach(function (bp) {
            if (player.wounds[bp.id].ext > 0) player.wounds[bp.id].ext = Math.max(0, player.wounds[bp.id].ext - healPts);
            if (player.wounds[bp.id].int > 0 && pv.freeE >= 25) player.wounds[bp.id].int = Math.max(0, player.wounds[bp.id].int - Math.ceil(healPts * 0.6));
          });
          if (!pv.fitted.length && pv.duty.cost === 0 && Math.random() < 0.55) {
            // 日程全留空时，按大五自然闯荡
            LS.Events.runIntentBrain(player, hereNpcs, 1);
          }
        }
        if (!autoTriggeredMorning && player.alive && !player.prison) {
          var eveProb = pv.sAuto * (pv.freeE >= 25 ? 0.52 : 0.36);
          if (Math.random() < eveProb) {
            var hitSoc = LS.Events.runSocialTrigger(player, hereNpcs, Math.random() < 0.48);
            if (!hitSoc && player.alive && !player.prison && pv.freeE >= 20 && Math.random() < 0.28) {
              LS.Events.runEnvironmentTrigger(player);
            }
          }
        }
      }

      // 7. 校验关键节点断流停表
      if (player.alive && !player.prison && (s.speed || 0) > 0 && sc.pauseOn) {
        if (sc.pauseOn.manualDone) {
          var finishedBookName = "";
          Object.keys(player.bookProgress || {}).forEach(function (bid) {
            if (booksBefore[bid]) return;
            var bm = LS.Data.getManualMeta(bid);
            if (!bm) return;
            var pctN = LS.State.getBookPct(player, bid);
            var maxN = LS.State.getBookSelfMaxPct(player, bm);
            if (pctN >= 100) finishedBookName = "《" + bm.name + "》已参悟至 100% 化境";
            else if (pctN >= maxN && pctN > 0) finishedBookName = "《" + bm.name + "》已自修至当前悟性上限(" + pctN + "%)，需寻名师指点";
          });
          if (finishedBookName) {
            this._triggerPauseBreakpoint(finishedBookName);
            return;
          }
        }
        if (sc.pauseOn.breakGate) {
          var newGateSk = "";
          Object.keys(player.skills || {}).forEach(function (sid) {
            if (!gatesBefore[sid] && LS.State.isAtBreakGate && LS.State.isAtBreakGate(player, sid)) {
              newGateSk = "「" + LS.Data.getSkillName(sid) + "」已修满触及 " + player.skills[sid].lv + " 级破阶玄关";
            }
          });
          if (newGateSk) {
            this._triggerPauseBreakpoint(newGateSk);
            return;
          }
        }
        if (sc.pauseOn.lowFunds && !atMess) {
          var nextLodCost = LS.World.calcLodgingCost(player.lodging || "inn", player.x, player.y, hasShelter);
          if ((LS.State.getTotalWen(player) + passiveW) < nextLodCost) {
            this._triggerPauseBreakpoint("随身盘缠与银票已不足支付明日宿费(" + LS.State.fmtWen(nextLodCost) + ")");
            return;
          }
        }
        if (sc.pauseOn.heavyWound && this.calcMaxEnergy(player) < 58) {
          this._triggerPauseBreakpoint("伤毒或饥饿加重导致可用精力跌至 " + this.calcMaxEnergy(player));
        }
      }
    },

    _executeSingleTask: function (player, hereNpcs, meta, sc, planScale) {
      var type = meta.type;
      var t = LS.World.getTerrainAt(player.x, player.y, player.z);

      if (type === "study_manual") {
        var litPct = LS.State.getLiteracyPct(player);
        var readable = null;
        var needLit = null;
        Object.keys(player.bookProgress || {}).forEach(function (bid) {
          var bm = LS.Data.getManualMeta(bid);
          if (!bm) return;
          var rule = LS.Data.getGradeRule(bm.grade);
          if (LS.State.getTotalAptitude(player, bm.skill) < rule.aptReq) return;
          var curP = LS.State.getBookPct(player, bid);
          var maxP = LS.State.getBookSelfMaxPct(player, bm);
          if (curP >= maxP) return;
          if (litPct < rule.litReq) {
            if (!needLit || bm.grade > needLit.grade) needLit = bm;
          } else if (!readable || bm.grade < readable.grade) {
            readable = bm;
          }
        });
        if (readable && LS.Events.studyManual(player, readable, 1)) return;
        if (needLit && LS.Events.studyLiteracy(player, 1)) return;
        // 无可读秘籍时自动无缝顺延至主修演武，不空耗精力
        this._runScheduledMartial(player, meta.cost, planScale);
        return;
      }

      if (type === "train_martial") {
        this._runScheduledMartial(player, meta.cost, planScale);
        return;
      }

      if (type === "study_lit") {
        if (!LS.Events.studyLiteracy(player, 1)) {
          this._runScheduledMartial(player, meta.cost, planScale);
        }
        return;
      }

      if (type === "train_craft") {
        var cid = sc.craftSkillId || "yishu";
        if (!player.skills[cid]) cid = "yishu";
        var capC = LS.State.getEffectiveSkillCap(player, cid);
        if (player.skills[cid].lv >= capC) return;
        var chkC = LS.Events.rollCheck(
          player,
          Math.round((player.attrs.int || 40) * 0.55 + (player.skills[cid].apt || 40) * 0.45),
          48,
          LS.Data.getSkillName(cid) + "百工实务"
        );
        var rawC = LS.State.calcMultipliedSkillExp(player, cid, 13.5 * (meta.cost / 48) * planScale, {
          focusMult: 1.0,
          stateMult: chkC.ok ? (chkC.crit ? 1.25 : 1.0) : 0.75,
          stepMult: 1
        });
        player.stamina = Math.max(0, (player.stamina || 60) - 8);
        var resC = LS.State.gainSkillExp(player, cid, rawC, { breakContext: "craft_practice" });
        var skC = player.skills[cid];
        LS.State.addLog(
          "martial",
          "【百工专修】你凝神钻研「" + LS.Data.getSkillName(cid) + "」（" + LS.State.getSkillTierLabel(cid, skC.lv) +
          "），经验 +" + resC.expAdded + (resC.lvGained > 0 ? ("，晋升至 " + skC.lv + "/" + capC + " 级！") : ("（" + skC.lv + "/" + capC + " 级）。")),
          chkC.tag
        );
        return;
      }

      if (type === "work_job") {
        LS.Events.runWealthWork(player, hereNpcs, "", false, 1);
        return;
      }

      if (type === "social_tea") {
        if (hereNpcs.length > 0 && LS.Events.Economy && LS.Events.Economy.npcBefriend) {
          LS.Events.Economy.npcBefriend(player, LS.State.pick(hereNpcs));
        }
        return;
      }

      if (type === "spar_peer") {
        if (hereNpcs.length > 0 && LS.Combat.canInitiateSpar(player)) {
          var myP = LS.Combat.calcPower(player);
          var cands = hereNpcs.filter(function (x) {
            return !LS.State.isChild(x) && LS.Combat.canAcceptSpar(x, player) && LS.Combat.calcPower(x) <= Math.max(myP * 1.45, myP + 24);
          });
          if (cands.length > 0) {
            LS.Combat.resolveDuel(player, LS.State.pick(cands), false, false);
            return;
          }
        }
        this._runScheduledMartial(player, meta.cost, planScale);
        return;
      }

      if (type === "faction_merit") {
        var prevIt = player.intent;
        player.intent = "power";
        LS.Events.runIntentBrain(player, hereNpcs, 1);
        player.intent = prevIt;
        return;
      }

      if (type === "detox_rest") {
        LS.Events.runRestRecoveryStep(player, t, 1);
        return;
      }

      if (type === "wander_survey") {
        var prevW = player.intent;
        player.intent = "wander";
        LS.Events.runIntentBrain(player, hereNpcs, 1);
        player.intent = prevW;
      }
    },

    _runScheduledMartial: function (actor, energyCost, planScale) {
      var sCur = LS.State.current;
      var curTick = sCur ? sCur.tick : 1;
      var hStage = LS.Combat.getHungerStage(actor);
      if (hStage >= 3) return;

      var spec = LS.Events.pickSpecializedMartialPool(actor);
      var focusId = (actor.trainFocus && actor.trainFocus !== "auto" && actor.trainFocus !== "solo" && actor.skills[actor.trainFocus])
        ? actor.trainFocus
        : null;
      var watchSkills = focusId ? [focusId, "neigong", "qinggong", "huti"] : spec.all;
      var uncapped = watchSkills.filter(function (sid) {
        return actor.skills[sid] && actor.skills[sid].lv < LS.State.getEffectiveSkillCap(actor, sid);
      });
      if (!uncapped.length) return;

      var readyGates = uncapped.filter(function (sid) {
        return LS.State.isAtBreakGate(actor, sid) && (!actor.breakCd || (actor.breakCd[sid] || 0) <= curTick);
      });
      if (readyGates.length > 0 && (actor.stamina || 0) >= 15) {
        var pickGate = (focusId && readyGates.indexOf(focusId) !== -1) ? focusId : readyGates[0];
        if (focusId === pickGate || Math.random() < 0.55) {
          LS.State.trySkillBreakthrough(actor, pickGate, "seclusion", { silentFail: false });
          return;
        }
      }

      var nonGated = uncapped.filter(function (sid) { return !LS.State.isAtBreakGate(actor, sid); });
      var mainLv = (actor.skills[spec.main] && actor.skills[spec.main].lv) || 0;
      var ngLv = (actor.skills.neigong && actor.skills.neigong.lv) || 0;
      var trainId;
      if (focusId && uncapped.indexOf(focusId) !== -1) {
        trainId = focusId;
      } else if (nonGated.indexOf("neigong") !== -1 && mainLv > ngLv * 1.35 + 20 && Math.random() < 0.70) {
        trainId = "neigong";
      } else if (nonGated.indexOf(spec.main) !== -1 && Math.random() < 0.66) {
        trainId = spec.main;
      } else if (nonGated.length > 0) {
        trainId = LS.State.pick(nonGated);
      } else {
        trainId = uncapped[0];
      }

      var totalApt = LS.State.getTotalAptitude(actor, trainId);
      var intVal = (actor.attrs && actor.attrs.int) || 35;
      var bonVal = (actor.attrs && actor.attrs.bon) || 35;
      var capNow = LS.State.getEffectiveSkillCap(actor, trainId);
      var wasAtGate = LS.State.isAtBreakGate(actor, trainId);
      var chk = LS.Events.rollCheck(
        actor,
        Math.round(bonVal * 0.40 + totalApt * 0.45 + intVal * 0.15),
        50,
        LS.Data.getSkillName(trainId) + "演武",
        0,
        { hungerPen: true, noCrit: hStage >= 2 }
      );
      var hMult = hStage === 2 ? 0.5 : (hStage === 1 ? 0.85 : 1.0);
      var chkMult = chk.ok ? (chk.crit ? 1.28 : 1.0) : 0.72;
      var waveMult = 0.90 + Math.random() * 0.20;
      var epiphanyHit = (intVal >= 70 && Math.random() < 0.03);
      if (epiphanyHit) waveMult *= 1.50;

      // 按排入精力占全天苦修预算(54点)比例直接折算经验（不再重复叠乘 getActiveStaffTrainMult，因坐班精力已在预算前端实扣！）
      var baseForSlot = 15 * ((energyCost || 30) / 54) * (planScale || 0.92);
      var totalRawExp = LS.State.calcMultipliedSkillExp(actor, trainId, baseForSlot, {
        focusMult: 1.0,
        stateMult: chkMult * hMult * waveMult,
        stepMult: 1
      });
      actor.stamina = Math.max(0, (actor.stamina || 60) - 8);
      var expRes = LS.State.gainSkillExp(actor, trainId, totalRawExp);

      var skObj = actor.skills[trainId];
      var skName = LS.Data.getSkillName(trainId);
      var tierStr = LS.State.getSkillTierLabel(trainId, skObj.lv);
      var reqNext = LS.State.getSkillExpReq(skObj.lv);
      var curExp = (actor.skillExp && actor.skillExp[trainId]) || 0;

      if (expRes.atGate && !wasAtGate) {
        LS.State.addLog(
          "important",
          "【触及破阶玄关】你的「" + skName + "」已修至 " + skObj.lv + " 级满经验（【" + tierStr +
          "】关口），需借强敌实战、名师指点或闭关冲阶方可迈入下一阶！",
          chk.tag
        );
      } else if (expRes.atGate) {
        var bInfo = LS.State.calcBreakthroughProb(actor, trainId, "seclusion");
        LS.State.addLog(
          "martial",
          "你揣摩「" + skName + "」" + skObj.lv + " 级破阶关窍，溢出经验化为破境积淀 +" + expRes.accumAdded +
          "（预估闭关破阶率 " + Math.max(1, Math.round(bInfo.prob * 100)) + "%）。",
          chk.tag
        );
      } else {
        LS.State.addLog(
          "martial",
          (epiphanyHit ? "【灵光顿悟】" : "") + "你按日程演练「" + skName + "」（" + tierStr + "），经验 +" + expRes.expAdded +
          (expRes.lvGained > 0
            ? ("，晋升至 " + skObj.lv + "/" + capNow + " 级！")
            : ("（" + skObj.lv + "/" + capNow + " 级 · 进度 " + curExp + "/" + reqNext + "）。")),
          chk.tag
        );
      }
    }
  });
})(window.LS = window.LS || {});
