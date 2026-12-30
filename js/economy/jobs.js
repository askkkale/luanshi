(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};

  LS.extend(LS.Events, {
    // =========================================================================
    // 本地招工榜筛选与「零工 ≈ 温饱」手停口停日结及门派月度当差
    // =========================================================================
    getAvailableJobs: function (actor) {
      if (!actor) return [];
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      var dis = LS.World.getDisasterAt(actor.x, actor.y);
      var inMarket = t.hasMarket && actor.z === 0;
      var inPost = !inMarket && t.hasPostStation && actor.z === 0;
      var inUnderworld = (t.hasMarket && actor.z < 0) || actor.factionId === "sect_jieqing" || actor.factionId === "sect_xuehou";
      var inWaterTop = t.id === "water" && actor.z === 0;
      var inWaterDeep = t.id === "water" && actor.z < 0;
      var inWild = !t.hasMarket && t.id !== "water";
      var wanted = (actor.bounty || 0) >= 3;
      var pwr = LS.Combat.calcPower(actor);
      var stam = actor.stamina !== undefined ? actor.stamina : 100;
      var litPct = LS.State.getLiteracyPct(actor);

      var list = [];
      LS.Data.JOBS.forEach(function (j) {
        if (j.mode === "auto") {
          list.push({ meta: j, enabled: true, reason: "" });
          return;
        }
        if (j.mode === "trade") {
          var canTrade = inMarket || LS.State.getCargoUsed(actor) > 0;
          if (canTrade) {
            list.push({ meta: j, enabled: stam >= (j.minStam || 0), reason: stam < (j.minStam || 0) ? "体力不足" : (inMarket ? "" : "押货赶赴商埠中") });
          }
          return;
        }
        if (j.mode === "market" && !inMarket) return;
        if (j.mode === "post" && !inPost) return;
        if (j.mode === "disaster" && (!inMarket || !dis)) return;
        if (j.mode === "underworld" && !inUnderworld) return;
        if (j.mode === "water_top" && !inWaterTop) return;
        if (j.mode === "water_deep" && !inWaterDeep) return;
        if (j.mode === "wild" && !inWild) return;

        var enabled = true;
        var reason = "";
        var skCheckVal = 0;
        var skLabel = "";
        if (Array.isArray(j.altSkills) && j.altSkills.length > 0) {
          j.altSkills.forEach(function (asid) {
            var alv = (actor.skills && actor.skills[asid]) ? actor.skills[asid].lv : 0;
            if (alv > skCheckVal) skCheckVal = alv;
          });
          skLabel = j.altSkills.map(function (asid) { return LS.Data.getSkillName(asid); }).join("或");
        } else if (j.skill && actor.skills && actor.skills[j.skill]) {
          skCheckVal = actor.skills[j.skill].lv;
          skLabel = LS.Data.getSkillName(j.skill);
        }

        if (j.closeOnDis && dis && j.closeOnDis.indexOf(dis.id) !== -1) {
          enabled = false;
          reason = "逢【" + dis.name + "】铺面暂歇";
        } else if (!j.allowWanted && wanted) {
          enabled = false;
          reason = "海捕通缉在身，东家不敢收留";
        } else if (j.minLv && skLabel && skCheckVal < j.minLv) {
          enabled = false;
          reason = "需" + skLabel + "≥" + j.minLv;
        } else if (j.minLit && litPct < j.minLit) {
          enabled = false;
          reason = "需识字≥" + j.minLit + "%";
        } else if (j.minAttr && (!actor.attrs || (actor.attrs[j.minAttr.id] || 0) < j.minAttr.val)) {
          enabled = false;
          reason = "需" + LS.Data.getSkillName(j.minAttr.id) + "≥" + j.minAttr.val;
        } else if (j.minPower && pwr < j.minPower) {
          enabled = false;
          reason = "需战力≥" + j.minPower;
        } else if (j.minStam && stam < j.minStam) {
          enabled = false;
          reason = "需体力≥" + j.minStam;
        }
        list.push({ meta: j, enabled: enabled, reason: reason });
      });
      return list;
    },

    pickBestAutoJob: function (actor, availList, disallowTrade) {
      var valid = availList.filter(function (x) {
        if (!x.enabled || x.meta.id === "auto") return false;
        if (disallowTrade && x.meta.id === "merchant_run") return false;
        return true;
      });
      if (!valid.length) return "street_odd";
      if (!disallowTrade &&
          (LS.State.getCargoUsed(actor) > 0 || (LS.State.getTotalWen(actor) >= 900 && actor.skills.shangjia.lv >= 22)) &&
          valid.some(function (x) { return x.meta.id === "merchant_run"; }) &&
          this.Commerce.hasProfitableTrade(actor)) {
        return "merchant_run";
      }
      var prof = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : {
        goodBias: 1, evilBias: 1, orderBias: 1, chaosBias: 1, socBias: 1, expBias: 1
      };
      var pool = [];
      valid.forEach(function (v) {
        var id = v.meta.id;
        if ((id === "dock_labor" || id === "street_odd") && actor.rankLv >= 3 && valid.length > 1) return;
        var w = 10;
        if (id === "master_doctor" || id === "master_smith" || id === "master_chef" || id === "master_architect") {
          w = 56 * (0.5 + 0.5 * prof.orderBias);
        } else if (id === "caravan_escort") {
          w = 44 * (0.55 + 0.45 * prof.expBias);
        } else if (id === "herb_clerk" || id === "smithy_hand" || id === "scribe_teller" || id === "farm_hand" ||
                   id === "kitchen_cook" || id === "build_mason" || id === "wheelwright" || id === "pawn_appraiser" ||
                   id === "shop_bookkeeper" || id === "street_diviner") {
          w = 35 * (0.5 + 0.5 * prof.orderBias);
        } else if (id === "poison_refiner") {
          w = 34 * (0.5 + 0.5 * prof.chaosBias);
        } else if (id === "mansion_guard" || id === "disaster_porridge" || id === "post_scout") {
          w = 29 * prof.orderBias * (0.6 + 0.4 * prof.goodBias);
        } else if (id === "black_bouncer" || id === "black_pit") {
          var capFit = id === "black_bouncer"
            ? LS.State.clamp(((actor.skills.qiaogong.lv || 0) + (actor.attrs.agi || 30) * 0.5) / 48, 0.16, 1.55)
            : LS.State.clamp(LS.Combat.calcPower(actor) / 62, 0.16, 1.55);
          w = 28 * prof.chaosBias * prof.evilBias * capFit * ((actor.bounty || 0) >= 3 ? 2.1 : 1.0);
        } else if (id === "disaster_corpse" || id === "water_diver") {
          w = 24 * prof.expBias * (id === "disaster_corpse" ? (0.6 + 0.6 * prof.goodBias) : prof.chaosBias);
        } else if (id === "wild_hunt" || id === "wild_mine" || id === "water_ferry") {
          w = 22 * prof.expBias * (1 + (actor.skills[v.meta.skill] ? actor.skills[v.meta.skill].lv / 60 : 0));
        } else if (id === "tavern_waiter" || id === "post_groom") {
          w = 15 * prof.socBias * prof.orderBias;
        } else if (id === "dock_labor") {
          w = 15 * prof.orderBias;
        } else {
          w = 6;
        }
        pool.push({ id: id, w: w });
      });
      var picked = (this.weightedPick && pool.length) ? this.weightedPick(pool) : null;
      return picked ? picked.id : valid[0].meta.id;
    },

    runWealthWork: function (actor, hereNpcs, forcedPrefix, forceLegalOnly, stepMult) {
      var mult = Math.max(1, Number(stepMult) || (actor.isPlayer ? 1 : 4));
      var style = forcedPrefix ? (forcedPrefix + this.stylizePrefix(actor)) : this.stylizePrefix(actor);
      var t = LS.World.getTerrainAt(actor.x, actor.y, actor.z);
      var dis = LS.World.getDisasterAt(actor.x, actor.y);
      var hOpts = { hungerPen: true };

      var nd = LS.World.getSparseNode(actor.x, actor.y, actor.z, false);
      if (!forcedPrefix && (!actor.jobId || actor.jobId === "auto") && !t.hasMarket && nd && nd.resource && nd.resource.stock > 0 && actor.stamina >= 18) {
        LS.World.harvestNodeResource(actor);
        return;
      }

      var avail = this.getAvailableJobs(actor);
      var hasExplicitPlayerJob = !!(actor.isPlayer && actor.jobId && actor.jobId !== "auto");
      var rawJobId = hasExplicitPlayerJob ? actor.jobId : (forcedPrefix ? "auto" : (actor.jobId || "auto"));
      var chosenId = rawJobId === "auto_merchant" ? "merchant_run" : rawJobId;
      var matched = avail.filter(function (x) { return x.meta.id === chosenId && x.enabled; })[0];
      if (!matched || chosenId === "auto") {
        if (!forcedPrefix && (rawJobId === "auto_merchant" || rawJobId === "merchant_run" || actor.roleTag === "四方行商") && actor.stamina >= 10) {
          if (this.Commerce.runAutoMerchantStep(actor)) return;
        }
        var disallowAutoCaravan = !!forcedPrefix ||
          (!!actor.jobSlotId && actor.roleTag !== "四方行商" && (!actor.isPlayer || rawJobId === "auto") && LS.State.getCargoUsed(actor) === 0);
        var fallbackId = this.pickBestAutoJob(actor, avail, disallowAutoCaravan);
        if (actor.isPlayer && !forcedPrefix && chosenId !== "auto" && chosenId !== fallbackId) {
          var oldMeta = LS.Data.getJobMeta(chosenId);
          var newMeta = LS.Data.getJobMeta(fallbackId);
          LS.State.addLog("normal", "此地暂无法从事「" + oldMeta.name + "」，改作「" + newMeta.name + "」。");
        }
        chosenId = fallbackId;
      }

      if (chosenId === "merchant_run") {
        var traded = this.Commerce.runAutoTradeStep(actor);
        if (traded) return;
        chosenId = this.pickBestAutoJob(actor, avail, true);
      }

      // v2.1.3_1 跨步长时间守恒：无常业底薪的后台流民/被逐弃徒（vagabond）按 4 日轮询步长全额结算工钱，已有九品常业底薪者按半额副业补贴
      var payMult = actor.isPlayer ? 1 : ((actor.occupationId === "vagabond" || !actor.occupationId) ? mult : Math.max(1, Math.round(mult * 0.5)));

      if (chosenId === "street_odd") {
        actor.stamina = Math.max(0, actor.stamina - Math.min(actor.stamina, 5));
        var oddPay = LS.State.randInt(14, 22) * payMult;
        LS.State.addWen(actor, oddPay);
        if (actor.rankLv >= 2 && hereNpcs && hereNpcs.length > 0 && Math.random() < 0.3) {
          actor.fame = Math.max(0, actor.fame - 4);
        }
        if (actor.isPlayer) {
          LS.State.addLog("normal", style + "你在街巷茶寮帮闲跑腿拾荒一日，混得零散铜钱 " + LS.State.fmtWen(oddPay) + "。");
        }
        return;
      }

      if (chosenId === "dock_labor") {
        actor.stamina = Math.max(0, actor.stamina - 14);
        var lChk = this.rollCheck(actor, actor.attrs.str + Math.round(actor.attrs.con * 0.4), 38, "脚行扛包", 0, hOpts);
        var wPay = (lChk.ok ? LS.State.randInt(22, 36) : 14) * payMult;
        LS.State.addWen(actor, wPay);
        if (actor.rankLv >= 3 && hereNpcs && hereNpcs.length > 0 && Math.random() < 0.35) {
          actor.fame = Math.max(0, actor.fame - 6);
          if (actor.isPlayer) LS.State.addLog("important", "【斯文扫地】你身为【" + actor.rank + "】竟在码头赤膊扛麻袋，被同格江湖客认出引为笑谈（声望 -6）！");
        } else if (actor.isPlayer) {
          LS.State.addLog("normal", style + "你在码头汗流浃背扛了一日大包，领到脚力钱 " + LS.State.fmtWen(wPay) + "。", lChk.tag);
        }
        if (lChk.fumble) LS.Combat.inflictWound(actor, LS.Data.BODY_PARTS[1], 5, 3, null);
        return;
      }

      if (chosenId === "tavern_waiter") {
        actor.stamina = Math.max(0, actor.stamina - 10);
        var wChk = this.rollCheck(actor, actor.skills.koucai.lv + Math.round(actor.attrs.agi * 0.4), 40, "茶寮跑堂", 0, hOpts);
        var tPay = (wChk.ok ? LS.State.randInt(22, 36) : 14) * payMult;
        LS.State.addWen(actor, tPay);
        LS.State.gainSkill(actor, "koucai", 1);
        var tipMsg = "";
        if (wChk.crit && Math.random() < 0.4) {
          var tip = LS.State.randInt(6, 14) * payMult;
          LS.State.addWen(actor, tip);
          tipMsg = "，豪客随手赏了茶钱 " + tip + "文";
        }
        if (actor.isPlayer) {
          LS.State.addLog("normal", style + "你在酒肆端茶跑堂一日，得工钱 " + LS.State.fmtWen(tPay) + tipMsg + "。", wChk.tag);
        }
        return;
      }

      if (chosenId === "herb_clerk" || chosenId === "master_doctor") {
        var isMasterDoc = chosenId === "master_doctor";
        actor.stamina = Math.max(0, actor.stamina - 10);
        var yChk = this.rollCheck(actor, actor.skills.yishu.lv + Math.round(actor.attrs.int * 0.35), isMasterDoc ? 62 : 46, isMasterDoc ? "名医坐馆" : "药铺切药", 0, hOpts);
        LS.State.gainSkill(actor, "yishu", isMasterDoc ? 1.15 : 0.8, isMasterDoc ? "craft_masterwork" : "craft_practice");
        var plagueMult = (dis && dis.id === "plague") ? 1.3 : 1.0;
        if (yChk.ok) {
          if (isMasterDoc && Math.random() < 0.16) actor.fame = (actor.fame || 0) + 1;
          var yBase = isMasterDoc ? LS.State.randInt(115, 210) : LS.State.randInt(45, 82);
          var yPay = Math.round(yBase * plagueMult) * payMult;
          LS.State.addWen(actor, yPay);
          if (actor.isPlayer) {
            LS.State.addLog("normal", style + "你在药铺" + (isMasterDoc ? "悬壶坐堂诊治疑难杂症" : "切脉抓方配药") + "一日，分得诊酬 " + LS.State.fmtWen(yPay) + (plagueMult > 1 ? "（疫病求医者众）" : "") + "。", yChk.tag);
          }
        } else {
          var lowPay = (isMasterDoc ? 48 : 20) * payMult;
          LS.State.addWen(actor, lowPay);
          if (actor.isPlayer) LS.State.addLog("normal", style + "今日求诊者寥寥，仅帮药柜分拣晒药领到补贴 " + LS.State.fmtWen(lowPay) + "。", yChk.tag);
        }
        return;
      }

      if (chosenId === "smithy_hand" || chosenId === "master_smith") {
        var isMasterSm = chosenId === "master_smith";
        actor.stamina = Math.max(0, actor.stamina - (isMasterSm ? 15 : 14));
        var dChk = this.rollCheck(actor, actor.skills.duanzao.lv + Math.round(actor.attrs.str * 0.4), isMasterSm ? 62 : 46, isMasterSm ? "名匠开炉" : "司炉打铁", 0, hOpts);
        LS.State.gainSkill(actor, "duanzao", isMasterSm ? 1.15 : 0.8, isMasterSm ? "craft_masterwork" : "craft_practice");
        var warMult = (dis && dis.id === "war") ? 1.28 : 1.0;
        if (dChk.ok) {
          if (isMasterSm && Math.random() < 0.14) actor.fame = (actor.fame || 0) + 1;
          var dBase = isMasterSm ? LS.State.randInt(110, 205) : LS.State.randInt(45, 82);
          var dPay = Math.round(dBase * warMult) * payMult;
          LS.State.addWen(actor, dPay);
          if (actor.isPlayer) {
            LS.State.addLog("normal", style + "你在铁匠铺" + (isMasterSm ? "掌锤精锻百炼兵甲" : "拉风箱挥锤司炉") + "一日，领工钱 " + LS.State.fmtWen(dPay) + "。", dChk.tag);
          }
        } else {
          var baseD = (dChk.fumble ? 0 : (isMasterSm ? 42 : 18)) * payMult;
          LS.State.addWen(actor, baseD);
          if (actor.isPlayer) {
            LS.State.addLog("normal", style + (dChk.fumble ? "火候失手烧废铁胚被扣光工钱，今日分文未得。" : ("炉火打杂一日，仅得粗工钱 " + LS.State.fmtWen(baseD) + "。")), dChk.tag);
          }
        }
        return;
      }

      if (chosenId === "scribe_teller") {
        actor.stamina = Math.max(0, actor.stamina - 8);
        var zChk = this.rollCheck(actor, Math.max(actor.skills.zaxue.lv, actor.skills.koucai.lv) + Math.round(actor.attrs.int * 0.4), 46, "代笔说书", 0, hOpts);
        LS.State.gainSkill(actor, "zaxue", 1);
        if (zChk.ok) {
          var zPay = LS.State.randInt(45, 78) * payMult;
          LS.State.addWen(actor, zPay);
          if (actor.isPlayer) LS.State.addLog("normal", style + "你在街口支摊代写家书兼茶楼说书，共收赏钱 " + LS.State.fmtWen(zPay) + "。", zChk.tag);
        } else {
          LS.State.addWen(actor, 16 * payMult);
          if (actor.isPlayer) LS.State.addLog("normal", style + "茶客寥落无人捧场，仅替老妇写了一封平安信收得 16文。", zChk.tag);
        }
        return;
      }

      if (chosenId === "mansion_guard" || chosenId === "caravan_escort" || chosenId === "post_scout") {
        var isEscort = chosenId === "caravan_escort";
        var isScout = chosenId === "post_scout";
        actor.stamina = Math.max(0, actor.stamina - (isEscort ? 16 : 14));
        var pwrVal = LS.Combat.calcPower(actor) + (isEscort ? Math.round((actor.skills.tongyu.lv || 0) * 0.35) : (isScout ? Math.round((actor.skills.kance.lv || 0) * 0.4) : 0));
        var gDiff = isEscort ? 86 : (isScout ? 56 : 62);
        var gLabel = isEscort ? "随车走镖" : (isScout ? "边驿斥候" : "护院看家");
        var gChk = this.rollCheck(actor, pwrVal, gDiff, gLabel, 0, hOpts);
        var bestC = LS.Combat.getBestCombatSkill(actor);
        LS.State.gainSkill(actor, bestC.id, isEscort ? 1.4 : 1);
        if (isEscort) LS.State.gainSkill(actor, "tongyu", 0.9);
        else if (isScout) LS.State.gainSkill(actor, "kance", 0.9);
        if (gChk.ok) {
          var gPay = (isEscort ? LS.State.randInt(85, 138) : (isScout ? LS.State.randInt(52, 88) : LS.State.randInt(54, 90))) * payMult;
          LS.State.addWen(actor, gPay);
          if (actor.isPlayer) {
            LS.State.addLog("normal", style + "你按刃当值「" + gLabel + "」一日，安然弹压险情，领到酬银 " + LS.State.fmtWen(gPay) + "。", gChk.tag);
          }
        } else {
          LS.Combat.inflictWound(actor, null, LS.State.randInt(7, isEscort ? 18 : 14), 0, null);
          var subP = (isEscort ? 36 : 24) * payMult;
          LS.State.addWen(actor, subP);
          if (actor.isPlayer && actor.alive) {
            LS.State.addLog("combat", style + "「" + gLabel + "」途中撞上悍匪滋事，你浴血挡架挂彩，仅领汤药补贴 " + LS.State.fmtWen(subP) + "！", gChk.tag);
          }
        }
        return;
      }

      if (chosenId === "post_groom") {
        actor.stamina = Math.max(0, actor.stamina - 10);
        var pgChk = this.rollCheck(actor, (actor.skills.cailie.lv || 0) + Math.round((actor.attrs.con || 35) * 0.45), 36, "急递喂马", 0, hOpts);
        LS.State.gainSkill(actor, "cailie", 0.7);
        var pgPay = (pgChk.ok ? LS.State.randInt(20, 34) : 13) * payMult;
        LS.State.addWen(actor, pgPay);
        if (actor.isPlayer) LS.State.addLog("normal", style + "你在官道急递铺铡草喂马、打扫马厩一日，得杂例钱 " + LS.State.fmtWen(pgPay) + "。", pgChk.tag);
        return;
      }

      var craftJobsMap = {
        farm_hand:        { sk: "nongshi",   attr: "con", diff: 46, stam: 12, minW: 44, maxW: 76, failW: 18, label: "庄田耕作", desc: "在城郊田庄扶犁理桑一日" },
        kitchen_cook:     { sk: "paochu",    attr: "agi", diff: 48, stam: 11, minW: 46, maxW: 80, failW: 18, label: "灶台掌勺", desc: "在酒楼后厨颠勺烹调菜肴一日" },
        master_chef:      { sk: "paochu",    attr: "agi", diff: 72, stam: 12, minW: 116, maxW: 208, failW: 46, master: true, label: "名厨华筵", desc: "执掌富商华筵大席烹出珍馐百味" },
        build_mason:      { sk: "yingzao",   attr: "str", diff: 48, stam: 13, minW: 46, maxW: 78, failW: 18, warBoost: true, label: "瓦木营造", desc: "替坊市商宅修墙架梁一日" },
        wheelwright:      { sk: "qiaogong",  alt: "jiguan", attr: "int", diff: 50, stam: 12, minW: 48, maxW: 84, failW: 18, label: "机巧修车", desc: "在车马行修造大车轴轮与机括器具" },
        master_architect: { sk: "jiguan",    alt: "yingzao", attr: "int", diff: 74, stam: 13, minW: 118, maxW: 212, failW: 48, master: true, label: "豪宅布机", desc: "替豪门巨室勘定暗室并布设护院机关" },
        pawn_appraiser:   { sk: "jianshang", attr: "int", diff: 50, stam: 9,  minW: 50, maxW: 86, failW: 18, label: "典当鉴宝", desc: "在当铺外柜辨验古玉旧兵成色一日" },
        shop_bookkeeper:  { sk: "suanchou",  attr: "int", diff: 50, stam: 9,  minW: 52, maxW: 88, failW: 20, label: "珠算清账", desc: "替商号拨盘核对进出流水账册一日" },
        poison_refiner:   { sk: "dushu",     attr: "int", diff: 54, stam: 11, minW: 55, maxW: 92, failW: 16, poisonRisk: true, label: "炙炼猛药", desc: "在药行秘房辨毒炮制虎狼猛药一日" },
        street_diviner:   { sk: "xuanshu",   attr: "int", diff: 52, stam: 9,  minW: 52, maxW: 90, failW: 15, tipBonus: true, label: "测字卜卦", desc: "在街口支起布幡为人批命卜卦一日" }
      };
      if (craftJobsMap[chosenId]) {
        var cj = craftJobsMap[chosenId];
        var useSk = cj.sk;
        if (cj.alt && actor.skills[cj.alt] && actor.skills[cj.alt].lv > (actor.skills[useSk] ? actor.skills[useSk].lv : 0)) {
          useSk = cj.alt;
        }
        actor.stamina = Math.max(0, actor.stamina - cj.stam);
        var cjVal = ((actor.skills[useSk] && actor.skills[useSk].lv) || 0) + Math.round(((actor.attrs && actor.attrs[cj.attr]) || 35) * 0.38);
        var cjChk = this.rollCheck(actor, cjVal, cj.diff, cj.label, 0, hOpts);
        LS.State.gainSkill(actor, useSk, cj.master ? 1.15 : 0.85, cj.master ? "craft_masterwork" : "craft_practice");
        var cjMult = (cj.warBoost && dis && (dis.id === "war" || dis.id === "blizzard")) ? 1.25 : 1.0;
        if (cjChk.ok) {
          if (cj.master && Math.random() < 0.14) actor.fame = (actor.fame || 0) + 1;
          var cjPay = Math.round(LS.State.randInt(cj.minW, cj.maxW) * cjMult) * payMult;
          if (cj.tipBonus && cjChk.crit) cjPay += LS.State.randInt(15, 35) * payMult;
          LS.State.addWen(actor, cjPay);
          if (actor.isPlayer) {
            LS.State.addLog("normal", style + "你" + cj.desc + "，收得酬劳 " + LS.State.fmtWen(cjPay) + "。", cjChk.tag);
          }
        } else {
          var cjLow = cj.failW * payMult;
          LS.State.addWen(actor, cjLow);
          if (cj.poisonRisk) {
            actor.poisons.stagnant = LS.State.clamp((actor.poisons.stagnant || 0) + 4, 0, 100);
            if (actor.isPlayer) LS.State.addLog("combat", style + "炮制毒药时失手吸入毒烟（郁毒+4），仅领补贴 " + LS.State.fmtWen(cjLow) + "。", cjChk.tag);
          } else if (actor.isPlayer) {
            LS.State.addLog("normal", style + "今日「" + cj.label + "」活计平平，仅得粗工补贴 " + LS.State.fmtWen(cjLow) + "。", cjChk.tag);
          }
        }
        return;
      }

      if (chosenId === "disaster_corpse") {
        actor.stamina = Math.max(0, actor.stamina - 14);
        var cPay = LS.State.randInt(110, 190) * payMult;
        LS.State.addWen(actor, cPay);
        var pChk = this.rollCheck(actor, actor.attrs.con + Math.round(actor.skills.yishu.lv * 0.4), 56, "避秽敛尸", 0, hOpts);
        if (!pChk.ok) {
          actor.poisons.blood = LS.State.clamp((actor.poisons.blood || 0) + 7, 0, 100);
          actor.poisons.erode = LS.State.clamp((actor.poisons.erode || 0) + 4, 0, 100);
          if (actor.isPlayer) LS.State.addLog("combat", style + "你在义庄搬运疫死饿殍领到凶险补贴 " + LS.State.fmtWen(cPay) + "，却不慎吸入尸瘴（血毒+7/蚀毒+4）！", pChk.tag);
        } else if (actor.isPlayer) {
          LS.State.addLog("normal", style + "你以药巾掩口替官府义庄掩埋荒冢遗骸，领到补贴 " + LS.State.fmtWen(cPay) + "（且积阴德）。", pChk.tag);
        }
        actor.hidden.karma = Math.max(0, actor.hidden.karma - 2);
        return;
      }

      if (chosenId === "disaster_porridge") {
        actor.freeMealTick = LS.State.current.tick;
        actor.freeMealUntilTick = LS.State.current.tick + mult - 1;
        actor.stamina = Math.max(0, actor.stamina - 13);
        var rChk = this.rollCheck(actor, LS.Combat.calcPower(actor) + Math.round(actor.skills.tongyu.lv * 0.4), 52, "粥棚弹压", 0, hOpts);
        var rPay = (rChk.ok ? LS.State.randInt(55, 85) : 28) * payMult;
        LS.State.addWen(actor, rPay);
        if (!rChk.ok) LS.Combat.inflictWound(actor, null, 7, 0, null);
        if (actor.isPlayer && actor.alive) {
          LS.State.addLog(rChk.ok ? "normal" : "combat", style + "你在官府赈灾粥棚值守一日（管饱免口粮费），" + (rChk.ok ? "喝退哄抢溃兵" : "混乱中被饥民冲撞挂彩") + "，领饷 " + LS.State.fmtWen(rPay) + "。", rChk.tag);
        }
        return;
      }

      if (chosenId === "black_bouncer") {
        actor.stamina = Math.max(0, actor.stamina - 12);
        var bChk = this.rollCheck(actor, actor.skills.qiaogong.lv + Math.round(actor.attrs.agi * 0.5), 48, "鬼市销赃", 0, hOpts);
        LS.State.gainSkill(actor, "qiaogong", 1);
        actor.hidden.karma = LS.State.clamp(actor.hidden.karma + 2, 0, 200);
        if (bChk.ok) {
          var bPay = LS.State.randInt(110, 185) * payMult;
          LS.State.addWen(actor, bPay);
          var jqBou = LS.State.getFaction("sect_jieqing");
          if (jqBou) {
            var jqCutB = Math.round(bPay * 0.22);
            jqBou.monthlyFlowWen = (jqBou.monthlyFlowWen || 0) + jqCutB;
            LS.State.addFactionWen(jqBou, jqCutB);
          }
          if (Math.random() < 0.25) actor.infamy += 2;
          if (actor.isPlayer) LS.State.addLog("normal", style + "你在暗渠鬼市替黑道坐馆看场分赃，分得黑钱 " + LS.State.fmtWen(bPay) + "。", bChk.tag);
        } else {
          actor.stamina = Math.max(0, actor.stamina - 6);
          LS.Combat.inflictWound(actor, null, LS.State.randInt(5, 11), 0, null);
          if (LS.World && LS.World.markHeatSpot) {
            LS.World.markHeatSpot(actor, actor.x, actor.y, actor.z, 8, 1);
          }
          if (actor.isPlayer && actor.alive) {
            LS.State.addLog("combat", style + "暗渠鬼市黑吃黑翻脸，坐馆恶徒将你推搡轰出黑摊，今日分文未得反受皮肉擦伤！", bChk.tag);
          }
        }
        return;
      }

      if (chosenId === "black_pit") {
        actor.stamina = Math.max(0, actor.stamina - 20);
        var pitChk = this.rollCheck(actor, LS.Combat.calcPower(actor), 60, "血笼黑拳", 0, hOpts);
        var bc = LS.Combat.getBestCombatSkill(actor);
        LS.State.gainSkill(actor, bc.id, 2);
        actor.hidden.karma = LS.State.clamp(actor.hidden.karma + 3, 0, 200);
        if (pitChk.ok) {
          var pitWin = LS.State.randInt(125, 220) * payMult;
          LS.State.addWen(actor, pitWin);
          var xhPit = LS.State.getFaction("sect_xuehou");
          if (xhPit) {
            var xhCutP = Math.round(pitWin * 0.35);
            xhPit.monthlyFlowWen = (xhPit.monthlyFlowWen || 0) + xhCutP;
            LS.State.addFactionWen(xhPit, xhCutP);
          }
          LS.Combat.inflictWound(actor, null, LS.State.randInt(4, 9), 0, null);
          if (actor.isPlayer && actor.alive) LS.State.addLog("combat", style + "你在地下铁笼浴血搏倒对手，庄家抛下赏钱 " + LS.State.fmtWen(pitWin) + "！", pitChk.tag);
        } else {
          LS.Combat.inflictWound(actor, null, LS.State.randInt(16, 28), LS.State.randInt(8, 16), null);
          if (actor.isPlayer && actor.alive) LS.State.addLog("combat", style + "你在地下黑拳惨遭重创抬出铁笼，分文未得且内外俱伤！", pitChk.tag);
        }
        return;
      }

      if (chosenId === "water_ferry") {
        actor.stamina = Math.max(0, actor.stamina - 12);
        var fChk = this.rollCheck(actor, actor.skills.cailie.lv + Math.round(actor.attrs.str * 0.4), 42, "渡口摇橹", 0, hOpts);
        LS.State.gainSkill(actor, "cailie", 1);
        var fPay = (fChk.ok ? LS.State.randInt(24, 42) : 14) * payMult;
        LS.State.addWen(actor, fPay);
        if (actor.isPlayer) LS.State.addLog("normal", style + "你在江河渡口撑船载客兼撒网卖鱼，收得铜钱 " + LS.State.fmtWen(fPay) + "。", fChk.tag);
        return;
      }

      if (chosenId === "water_diver") {
        actor.stamina = Math.max(0, actor.stamina - 18);
        var dvChk = this.rollCheck(actor, actor.attrs.con + Math.round(actor.skills.neigong.lv * 0.45), 56, "潜渊摸船", 0, hOpts);
        if (dvChk.ok) {
          var dvPay = (dvChk.crit ? LS.State.randInt(175, 220) : LS.State.randInt(115, 170)) * payMult;
          LS.State.addWen(actor, dvPay);
          if (actor.isPlayer) LS.State.addLog("important", style + "你闭气潜入水底沉船残骸，摸出旧钱器物折合 " + LS.State.fmtWen(dvPay) + "！", dvChk.tag);
        } else {
          actor.poisons.cold = LS.State.clamp((actor.poisons.cold || 0) + 5, 0, 100);
          if (actor.isPlayer) LS.State.addLog("normal", style + "水下暗流刺骨，摸索半日空手浮出水面（寒毒 +5）。", dvChk.tag);
        }
        return;
      }

      // 荒野猎兽采药 / 荒岭刨矿伐薪（4日步长守恒）
      var isMine = chosenId === "wild_mine";
      var wSk = isMine ? "kance" : "cailie";
      actor.stamina = Math.max(0, actor.stamina - (isMine ? 15 : 12));
      var wildChk = this.rollCheck(actor, actor.skills[wSk].lv + Math.round((isMine ? actor.attrs.str : actor.attrs.agi) * 0.4), 46, isMine ? "荒岭刨矿" : "山野采猎", 0, hOpts);
      LS.State.gainSkill(actor, wSk, mult >= 3 ? 2 : 1);

      if (!isMine && (wildChk.ok || (actor.starveDays || 0) >= 1)) {
        var curTickW = LS.State.current.tick;
        actor.wildForagedTick = curTickW;
        actor.wildForagedUntilTick = curTickW + mult - 1;
        actor.starveDays = Math.max(0, (actor.starveDays || 0) - mult);
      }

      if (wildChk.ok) {
        var prodGoodId = isMine ? "g_iron" : (Math.random() < 0.5 ? "g_fur" : "g_herb");
        var gMeta = LS.Data.getGoodMeta(prodGoodId);
        var yieldQty = (wildChk.crit ? 2 : 1) + (!actor.isPlayer && mult >= 4 ? 1 : 0);
        var added = LS.State.addCargo(actor, prodGoodId, yieldQty, 0);
        var bonusRare = "";
        if (wildChk.crit && Math.random() < 0.35) {
          var rareId = isMine ? "ore" : "herb";
          LS.State.addItem(actor, rareId, 1);
          bonusRare = "，更意外觅得珍品【" + LS.Data.getItemMeta(rareId).name + "×1】";
        }
        if (!actor.isPlayer && LS.State.getCargoUsed(actor) >= LS.State.getCargoMax(actor)) {
          var nearM = this.findNearestSafeMarketHub ? this.findNearestSafeMarketHub(actor) : LS.World.findNearestMarket(actor.x, actor.y);
          LS.World.moveToward(actor, nearM.x, nearM.y, 0);
        }
        if (actor.isPlayer) {
          if (added > 0) {
            LS.State.addLog("normal", style + "荒野无人发薪，你苦干一日" + (!isMine ? "猎得野味果腹并" : "") + "收获实物【" + gMeta.name + " ×" + added + "担】入货担" + bonusRare + "。", wildChk.tag);
          } else {
            LS.State.addLog("normal", style + (!isMine ? "你猎得野味填饱肚子，但" : "") + "货担已满（" + LS.State.getCargoUsed(actor) + "/" + LS.State.getCargoMax(actor) + "担），请回五大商埠商行变现！" + bonusRare, wildChk.tag);
          }
        }
      } else {
        if (wildChk.fumble) LS.Combat.inflictWound(actor, null, LS.State.randInt(6, 13), 0, null);
        if (actor.isPlayer && actor.alive) {
          LS.State.addLog(wildChk.fumble ? "combat" : "normal", style + (wildChk.fumble ? "深山劳作惊动凶兽毒虫，狼狈逃回并挂彩！" : (!isMine ? "山野寻觅半日仅采得些许野果充饥，未获整担皮毛药材。" : "荒岭刨掘一日未出好矿。")), wildChk.tag);
        }
      }
    },

    // 第二层：门派本分履职（为本派公库真实创收，按擅长权重抽签，拒绝死选第一）
    runFactionDutyStep: function (actor, fac, quota, stepMult) {
      var mult = stepMult || 1;
      var prevDuty = actor.monthDutyDays || 0;
      var daysAdded = Math.max(1, Math.min(mult, Math.max(1, (quota || 5) - prevDuty)));
      actor.stamina = Math.max(0, actor.stamina - 12);
      var bestC = LS.Combat.getBestCombatSkill(actor);
      var specialties = [
        { id: bestC.id, val: bestC.lv, label: "山门巡防督武", w: Math.pow(Math.max(8, bestC.lv), 1.6) },
        { id: "cailie", val: actor.skills.cailie.lv, label: "采办粮秣山货", w: Math.pow(Math.max(6, actor.skills.cailie.lv), 1.5) },
        { id: "duanzao", val: actor.skills.duanzao.lv, label: "武库锻修兵械", w: Math.pow(Math.max(6, actor.skills.duanzao.lv), 1.5) },
        { id: "yishu", val: actor.skills.yishu.lv, label: "药堂炮制丹散", w: Math.pow(Math.max(6, actor.skills.yishu.lv), 1.5) },
        { id: "shangjia", val: actor.skills.shangjia.lv, label: "堂口核算商账", w: Math.pow(Math.max(6, actor.skills.shangjia.lv), 1.5) },
        { id: "yingzao", val: actor.skills.yingzao.lv, label: "修缮寨墙殿宇", w: Math.pow(Math.max(6, actor.skills.yingzao.lv), 1.5) }
      ];
      var pickSp = this.weightedPick ? this.weightedPick(specialties) : specialties[0];

      var dChk = this.rollCheck(actor, pickSp.val + Math.round(actor.attrs.con * 0.35), 46, pickSp.label, 0, { hungerPen: true });
      var rawRev = dChk.ok
        ? (LS.State.randInt(75, 130) + Math.round(pickSp.val * 0.35))
        : LS.State.randInt(55, 76);
      var revWen = LS.State.clamp(rawRev, 55, 160) * daysAdded;
      var meritAdd = (dChk.ok ? LS.State.randInt(3, 4) : 2) * daysAdded;

      LS.State.addFactionWen(fac, revWen);
      actor.merit += meritAdd;
      actor.contrib = (actor.contrib || 0) + meritAdd * 2;
      actor.monthDutyDays = prevDuty + daysAdded;
      if (prevDuty < quota && actor.monthDutyDays >= quota && LS.State.current && LS.State.current.auditStats) {
        LS.State.current.auditStats.dutyCompleted = (LS.State.current.auditStats.dutyCompleted || 0) + 1;
      }
      LS.State.gainSkill(actor, pickSp.id, daysAdded >= 3 ? 2 : 1);

      if (actor.isPlayer) {
        LS.State.addLog(
          "normal",
          "【门派当差 (" + actor.monthDutyDays + "/" + quota + "日)】你在【" + fac.name + "】当值「" + pickSp.label +
          "」，为本派公库创收 " + LS.State.fmtWen(revWen) + "，获门派贡献 +" + (meritAdd * 2) + "。",
          dChk.tag
        );
      }
      LS.World.promoteInFaction(actor);
    }
  });
})(window.LS = window.LS || {});
