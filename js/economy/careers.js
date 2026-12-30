(function (LS) {
  "use strict";

  // ===========================================================================
  // EA v2.2.0 铺面五岗职场系统（掌柜 / 账房 / 看家专席 / 护院 / 学徒小工）、考评争席与假账查核
  // ===========================================================================
  LS.Industry = LS.Industry || {};

  LS.extend(LS.Industry, {
    getActorPostType: function (actor, ind) {
      if (!actor || !ind) return "";
      if (ind.managerId === actor.id) return "manager";
      if (ind.accountantId === actor.id) return "accountant";
      if (Array.isArray(ind.staffIds) && ind.staffIds.indexOf(actor.id) !== -1) return "staff";
      if (ind.guardId === actor.id) return "guard";
      if (Array.isArray(ind.apprenticeIds) && ind.apprenticeIds.indexOf(actor.id) !== -1) {
        return actor.jobRoleType === "laborer" ? "laborer" : "apprentice";
      }
      return "";
    },

    getActorStaffTier: function (actor, ind) {
      var pt = this.getActorPostType(actor, ind);
      if (!pt) return "";
      return (pt === "apprentice" || pt === "laborer") ? "apprentice" : "formal";
    },

    getApprenticePracticeSkill: function (actor, ind) {
      var tMeta = LS.Data.getIndustryTypeMeta(ind ? ind.type : "clinic");
      if (actor && actor.jobRoleType === "laborer") {
        return tMeta.laborerSkill || tMeta.apprenticeSkill || "zaxue";
      }
      var sub = (actor && actor.jobSubIdx) || 0;
      if (Array.isArray(tMeta.appRoles) && tMeta.appRoles[sub]) {
        return tMeta.appRoles[sub].skill || tMeta.apprenticeSkill || "zaxue";
      }
      if (sub === 2) return "suanchou";
      return tMeta.apprenticeSkill || "zaxue";
    },

    getActorJobRoleTitle: function (actor) {
      if (!actor || !actor.jobSlotId) return "";
      var ind = this.getIndustryById(actor.jobSlotId);
      if (!ind) return "";
      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      var pt = this.getActorPostType(actor, ind);
      if (pt === "manager") return tMeta.managerRole || "大掌柜";
      if (pt === "accountant") return tMeta.accountantRole || "账房先生";
      if (pt === "staff") return tMeta.staffRole || "铺面把式";
      if (pt === "guard") return tMeta.guardRole || "护院武师";
      if (pt === "laborer") return tMeta.laborerRole || "杂役小工";
      if (pt === "apprentice") {
        var sub = actor.jobSubIdx || 0;
        if (Array.isArray(tMeta.appRoles) && tMeta.appRoles[sub]) {
          return tMeta.appRoles[sub].title;
        }
        return tMeta.apprenticeRole || "入室学徒";
      }
      return "";
    },

    getActiveStaffTrainMult: function (actor) {
      if (!this.isWorkingRetainerToday(actor)) return 1.0;
      var ind = this.getIndustryById(actor.jobSlotId);
      var pt = this.getActorPostType(actor, ind);
      if (pt === "manager") return 0.85;
      if (pt === "accountant" || pt === "guard") return 0.80;
      if (pt === "staff") return 0.78;
      if (pt === "apprentice") return 0.25;
      return 0.74;
    },

    calcLaborerDailyWage: function (ind, actor) {
      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      var base = tMeta.laborerWageWen || 33;
      var tenureB = actor ? Math.min(5, Math.floor((actor.jobTenureDays || 0) / 60)) : 0;
      var dis = LS.World.getDisasterAt(ind.x, ind.y);
      var disMult = (dis && tMeta.boomDis && tMeta.boomDis.indexOf(dis.id) !== -1) ? 1.15 : 1.0;
      return Math.round((base + tenureB) * disMult);
    },

    calcApprenticeDailyWage: function (ind, actor) {
      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      var base = tMeta.apprenticeWageWen || 25;
      var skId = this.getApprenticePracticeSkill(actor, ind);
      var skLv = (actor && actor.skills && actor.skills[skId]) ? actor.skills[skId].lv : 0;
      var tenureB = actor ? Math.min(6, Math.floor((actor.jobTenureDays || 0) / 60)) : 0;
      var bonus = Math.min(7, Math.floor(skLv / 7)) + tenureB;
      var dis = LS.World.getDisasterAt(ind.x, ind.y);
      var disMult = (dis && tMeta.boomDis && tMeta.boomDis.indexOf(dis.id) !== -1) ? 1.15 : 1.0;
      return Math.round((base + bonus) * disMult);
    },

    calcPostDailyWage: function (ind, actor, postType) {
      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      var pt = postType || this.getActorPostType(actor, ind) || "staff";
      if (pt === "laborer") return this.calcLaborerDailyWage(ind, actor);
      if (pt === "apprentice") return this.calcApprenticeDailyWage(ind, actor);
      var dis = LS.World.getDisasterAt(ind.x, ind.y);
      var disMult = (dis && tMeta.boomDis && tMeta.boomDis.indexOf(dis.id) !== -1) ? 1.22 : 1.0;
      var base = 68;
      var bonus = 0;

      if (pt === "manager") {
        base = tMeta.managerWageWen || 114;
        var mSk = (actor && actor.skills) ? Math.max(actor.skills.shangjia.lv || 0, (tMeta.staffSkill !== "combat" && actor.skills[tMeta.staffSkill]) ? actor.skills[tMeta.staffSkill].lv : 0) : 45;
        bonus = Math.min(42, Math.max(0, Math.round((mSk - 42) * 0.45)));
      } else if (pt === "accountant") {
        base = tMeta.accountantWageWen || 68;
        var scLv = (actor && actor.skills && actor.skills.suanchou) ? actor.skills.suanchou.lv : 32;
        bonus = Math.min(28, Math.max(0, Math.round((scLv - 32) * 0.42)));
      } else if (pt === "guard") {
        base = tMeta.guardWageWen || 62;
        var gPwr = (actor && LS.Combat) ? LS.Combat.calcPower(actor) : 78;
        bonus = Math.min(28, Math.max(0, Math.round((gPwr - (tMeta.guardMinPower || 78)) * 0.25)));
      } else {
        base = tMeta.staffWageWen || 72;
        if (tMeta.staffSkill === "combat") {
          var pwr = (actor && LS.Combat) ? LS.Combat.calcPower(actor) : 88;
          bonus = Math.min(32, Math.max(0, Math.round((pwr - (tMeta.staffMinPower || 88)) * 0.26)));
        } else if (actor && actor.skills && actor.skills[tMeta.staffSkill]) {
          bonus = Math.min(34, Math.max(0, Math.round((actor.skills[tMeta.staffSkill].lv - (tMeta.staffMinLv || 34)) * 0.42)));
        }
      }
      var tenBonus = actor ? Math.min(8, Math.floor((actor.jobTenureDays || 0) / 90)) : 0;
      return Math.round((base + bonus + tenBonus) * disMult);
    },

    calcStaffDailyWage: function (ind, actor) {
      return this.calcPostDailyWage(ind, actor, this.getActorPostType(actor, ind));
    },

    calcFormalDailyWageEst: function (ind, actor) {
      return this.calcPostDailyWage(ind, actor, "staff");
    },

    getShopExaminer: function (ind) {
      if (!ind) return null;
      var owner = ind.ownerId ? LS.State.findActor(ind.ownerId) : null;
      if (owner && owner.alive && !owner.prison && owner.x === ind.x && owner.y === ind.y && owner.z === 0) {
        return owner;
      }
      var mgr = ind.managerId ? LS.State.findActor(ind.managerId) : null;
      if (mgr && mgr.alive && !mgr.prison && mgr.x === ind.x && mgr.y === ind.y && mgr.z === 0) {
        return mgr;
      }
      return (owner && owner.alive) ? owner : null;
    },

    _checkBaseCommonEligibility: function (actor, ind) {
      if (!actor || !actor.alive || !ind) return { ok: false, reason: "铺面不存在" };
      if (LS.State.isChild(actor)) return { ok: false, reason: "年未及冠" };
      if (actor.factionId) return { ok: false, reason: "已有宗门或官职在身，不便受雇私人字号" };
      if (actor.prison || (actor.cangueDays || 0) > 0) return { ok: false, reason: "戴罪受刑之身" };
      if ((actor.bounty || 0) >= 3) return { ok: false, reason: "海捕通缉在身，铺面不敢收留" };
      if (Array.isArray(actor.tattoos) && actor.tattoos.indexOf("黥面罪徒") !== -1) return { ok: false, reason: "面上刺有罪印，正经字号拒聘" };
      if (ind.ownerId === actor.id) return { ok: false, reason: "你已是本铺东家" };
      return { ok: true, reason: "" };
    },

    checkLaborerEligibility: function (actor, ind) {
      var base = this._checkBaseCommonEligibility(actor, ind);
      if (!base.ok) return base;
      var curPt = this.getActorPostType(actor, ind);
      if (curPt === "laborer") return { ok: false, reason: "已在此当杂役小工" };
      if (curPt && curPt !== "apprentice") return { ok: false, reason: "已是本铺正式席位" };
      var alreadyInSlot = (curPt === "apprentice");
      if (!alreadyInSlot && (ind.apprenticeIds || []).length >= (ind.maxApprentices || 3)) {
        return { ok: false, reason: "小工/学徒额满(3/3)" };
      }
      return { ok: true, reason: "" };
    },

    checkApprenticeEligibility: function (actor, ind, opts) {
      var base = this._checkBaseCommonEligibility(actor, ind);
      if (!base.ok) return base;
      var curPt = this.getActorPostType(actor, ind);
      var reqSub = (opts && opts.subIdx !== undefined) ? Number(opts.subIdx) : -1;
      if (curPt === "apprentice" && (reqSub === -1 || (actor.jobSubIdx || 0) === reqSub)) {
        return { ok: false, reason: "已在此专修该学徒分支" };
      }
      if (curPt && curPt !== "laborer" && curPt !== "apprentice") return { ok: false, reason: "已是本铺正式席位" };
      var alreadyInSlot = (curPt === "laborer" || curPt === "apprentice");
      if (!alreadyInSlot && (ind.apprenticeIds || []).length >= (ind.maxApprentices || 3)) {
        return { ok: false, reason: "小工/学徒额满(3/3)" };
      }

      if (opts && opts.bypassSkillReq) return { ok: true, reason: "" };
      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      var req = tMeta.appEntryReq;
      if (!req) return { ok: true, reason: "" };

      var pass = false;
      var litPct = LS.State.getLiteracyPct(actor);
      if (req.minLit && litPct >= req.minLit) pass = true;
      if (!pass && req.minPower) {
        var pwr = LS.Combat ? LS.Combat.calcPower(actor) : 30;
        if (pwr >= req.minPower) pass = true;
      }
      if (!pass && req.attr && actor.attrs && (actor.attrs[req.attr.id] || 0) >= req.attr.val) pass = true;
      if (!pass && Array.isArray(req.skills)) {
        for (var i = 0; i < req.skills.length; i++) {
          var sr = req.skills[i];
          if (actor.skills && actor.skills[sr.id] && actor.skills[sr.id].lv >= sr.lv) {
            pass = true;
            break;
          }
        }
      }
      if (!pass) {
        return { ok: false, reason: req.label || "初阶根基未达入室学徒录用线（可先当半日杂役小工）" };
      }
      return { ok: true, reason: "" };
    },

    // v2.2.1 废除 150/300 日死工龄硬锁！三年全天实务仅作造诣等级标尺（专席/账房 40~42级二阶熟手，大掌柜商贾52或看家技65三阶），工龄化为掌事考评信任加分
    checkPostEligibility: function (actor, ind, postType, opts) {
      var pt = postType || "staff";
      if (pt === "laborer") return this.checkLaborerEligibility(actor, ind);
      if (pt === "apprentice") return this.checkApprenticeEligibility(actor, ind, opts);
      var base = this._checkBaseCommonEligibility(actor, ind);
      if (!base.ok) return base;

      var curPt = this.getActorPostType(actor, ind);
      if (curPt === pt) return { ok: false, reason: "已居此席" };

      var curCnt = pt === "staff"
        ? ((ind.staffIds && ind.staffIds.length) || 0)
        : (pt === "manager" ? (ind.managerId ? 1 : 0) : (pt === "accountant" ? (ind.accountantId ? 1 : 0) : (ind.guardId ? 1 : 0)));
      var cap = pt === "staff" ? (ind.maxStaff || 2) : 1;
      if (curCnt >= cap && opts && opts.skipDisplace) {
        return { ok: false, isFull: true, reason: "席位已满" };
      }

      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      var isInternal = (actor.jobSlotId === ind.id && !!curPt);
      var litPct = LS.State.getLiteracyPct(actor);
      var sk = actor.skills || {};
      var extExtra = isInternal ? 0 : 3;
      var pwr = -1;
      var getPwr = function () {
        if (pwr < 0) pwr = LS.Combat ? LS.Combat.calcPower(actor) : 30;
        return pwr;
      };

      // 校验主考厌恶封锁
      var ex = this.getShopExaminer(ind);
      if (ex && ex.id !== actor.id) {
        var exRel = LS.State.getRel(ex, actor.id, actor.name);
        if ((exRel.hatred || 0) >= 35 || (exRel.favor || 0) <= -30) {
          return { ok: false, reason: "掌事【" + ex.name + "】对你深怀恶感，绝不录用" };
        }
      }

      if (pt === "manager") {
        var sjReq = isInternal ? 50 : 54;
        var craftOk = (sk.shangjia && sk.shangjia.lv >= sjReq) ||
          (tMeta.staffSkill !== "combat" && sk[tMeta.staffSkill] && sk[tMeta.staffSkill].lv >= (isInternal ? 64 : 68)) ||
          (tMeta.staffSkill === "combat" && getPwr() >= (isInternal ? 146 : 158));
        if (!craftOk) {
          return { ok: false, reason: "需商贾≥" + sjReq + "或看家造诣达三阶良师" };
        }
        if ((sk.koucai ? sk.koucai.lv : 0) < 28 || litPct < 28) {
          return { ok: false, reason: "掌柜需口才≥28且识字≥28%" };
        }
      } else if (pt === "accountant") {
        var needSc = 42 + extExtra;
        if ((sk.suanchou ? sk.suanchou.lv : 0) < needSc || litPct < 24) {
          return { ok: false, reason: "需算筹≥" + needSc + "且识字≥24%" };
        }
      } else if (pt === "guard") {
        var needGP = (tMeta.guardMinPower || 78) + (isInternal ? 0 : 6);
        if (getPwr() < needGP) {
          return { ok: false, reason: "需综合战力≥" + needGP };
        }
      } else {
        // staff (看家专席)
        if (tMeta.staffSkill === "combat") {
          var needSP = (tMeta.staffMinPower || 96) + (isInternal ? 0 : 6);
          if (getPwr() < needSP) return { ok: false, reason: "需战力≥" + needSP };
        } else {
          var needLv = (tMeta.staffMinLv || 42) + extExtra;
          if (!sk[tMeta.staffSkill] || sk[tMeta.staffSkill].lv < needLv) {
            return { ok: false, reason: "需" + LS.Data.getSkillName(tMeta.staffSkill) + "≥" + needLv };
          }
        }
        if (tMeta.staffMinLit && litPct < tMeta.staffMinLit) {
          return { ok: false, reason: "需识字≥" + tMeta.staffMinLit + "%" };
        }
        if (tMeta.staffMinAttr && (!actor.attrs || (actor.attrs[tMeta.staffMinAttr.id] || 0) < tMeta.staffMinAttr.val)) {
          return { ok: false, reason: "需" + LS.Data.getSkillName(tMeta.staffMinAttr.id) + "≥" + tMeta.staffMinAttr.val };
        }
        if (tMeta.staffMinSub && (!sk[tMeta.staffMinSub.id] || sk[tMeta.staffMinSub.id].lv < tMeta.staffMinSub.val)) {
          return { ok: false, reason: "需" + LS.Data.getSkillName(tMeta.staffMinSub.id) + "≥" + tMeta.staffMinSub.val };
        }
      }

      // 检查编制是否已满，若已满则计算是否具备竞聘挤位资格（快速空位探测 skipDisplace 已前置短路）
      if (curCnt >= cap) {
        if (opts && opts.skipDisplace) {
          return { ok: false, isFull: true, reason: "席位已满" };
        }
        var holders = this.getPostHolders(ind, pt);
        if (holders.length >= cap) {
          var weakest = this.findWeakestPostHolder(ind, pt, ex);
          if (!weakest || (weakest.isPlayer && !actor.isPlayer && Math.random() < 0.35)) {
            return { ok: false, isFull: true, reason: "席位已满" };
          }
          var myEst = this.calcShopEvalScore(actor, ind, pt, ex, true);
          var weakEst = this.calcShopEvalScore(weakest, ind, pt, ex, true);
          if (myEst < Math.max(weakEst + 8, Math.ceil(weakEst * 1.15))) {
            return {
              ok: false,
              isFull: true,
              reason: "满席竞夺需考评压过在岗【" + weakest.name + "】(需≥" + Math.max(weakEst + 8, Math.ceil(weakEst * 1.15)) + "，现约" + myEst + ")"
            };
          }
          return { ok: true, isFull: true, canDisplace: true, targetHolder: weakest, reason: "满席·可竞聘顶替【" + weakest.name + "】" };
        }
      }
      return { ok: true, isFull: false, reason: "" };
    },

    hasVacantEligiblePost: function (actor, ind) {
      if (this.checkLaborerEligibility(actor, ind).ok) return true;
      if (this.checkApprenticeEligibility(actor, ind).ok) return true;
      var pts = ["staff", "accountant", "guard", "manager"];
      for (var i = 0; i < pts.length; i++) {
        if (this.checkPostEligibility(actor, ind, pts[i], { skipDisplace: true }).ok) return true;
      }
      return false;
    },

    checkStaffEligibility: function (actor, ind) {
      return this.checkPostEligibility(actor, ind, "staff");
    },

    getPostHolders: function (ind, postType) {
      if (!ind) return [];
      var ids = [];
      if (postType === "manager" && ind.managerId) ids = [ind.managerId];
      else if (postType === "accountant" && ind.accountantId) ids = [ind.accountantId];
      else if (postType === "guard" && ind.guardId) ids = [ind.guardId];
      else if (postType === "staff") ids = ind.staffIds || [];
      else if (postType === "apprentice") ids = ind.apprenticeIds || [];
      return ids.map(function (id) { return LS.State.findActor(id); }).filter(function (a) { return a && a.alive; });
    },

    calcShopEvalScore: function (actor, ind, postType, examiner, deterministic) {
      if (!actor || !ind) return 0;
      var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
      var sk = actor.skills || {};
      var litPct = LS.State.getLiteracyPct(actor);
      var pwr = LS.Combat ? LS.Combat.calcPower(actor) : 30;
      var craftScore = 0;

      if (postType === "manager") {
        var coreV = tMeta.staffSkill === "combat" ? (pwr * 0.48) : ((sk[tMeta.staffSkill] ? sk[tMeta.staffSkill].lv : 0) * 0.65);
        craftScore = (sk.shangjia ? sk.shangjia.lv : 0) * 0.65 + (sk.koucai ? sk.koucai.lv : 0) * 0.40 + (sk.tongyu ? sk.tongyu.lv : 0) * 0.25 + coreV * 0.45 + litPct * 0.22;
      } else if (postType === "accountant") {
        craftScore = (sk.suanchou ? sk.suanchou.lv : 0) * 1.15 + litPct * 0.42 + ((actor.attrs && actor.attrs.int) || 35) * 0.25;
      } else if (postType === "guard") {
        craftScore = pwr * 0.82 + (sk.tongyu ? sk.tongyu.lv : 0) * 0.25;
      } else {
        craftScore = tMeta.staffSkill === "combat"
          ? (pwr * 0.80 + (sk.tongyu ? sk.tongyu.lv : 0) * 0.35)
          : ((sk[tMeta.staffSkill] ? sk[tMeta.staffSkill].lv : 0) * 1.15 + litPct * 0.25);
      }

      var tenureScore = (actor.jobSlotId === ind.id)
        ? Math.min(24, (actor.jobTenureDays || 0) * 0.055 + Math.max(-10, actor.jobPerf || 0) * 0.25)
        : 0;

      var relScore = 0;
      if (examiner && examiner.id !== actor.id) {
        var exProf = (LS.Events && LS.Events.getPersonalityProfile)
          ? LS.Events.getPersonalityProfile(examiner)
          : { chaosBias: 1, greedBias: 1, sensBias: 1 };
        var rl = LS.State.getRel(examiner, actor.id, actor.name);
        var favWeight = 0.16 + 0.18 * ((exProf.chaosBias || 1) * 0.5 + (exProf.greedBias || 1) * 0.5);
        relScore = (rl.favor || 0) * favWeight + (rl.grace || 0) * 0.30 -
          (rl.hatred || 0) * (0.42 + 0.20 * (exProf.sensBias || 1)) -
          (rl.suspicion || 0) * 0.28 - (rl.scorn || 0) * 0.18;
      }

      var wPen = Math.round(LS.State.totalWounds(actor).sum * 0.16 + LS.State.totalPoisons(actor) * 0.15);
      var roll = deterministic ? 8 : LS.State.randInt(1, 16);
      return Math.round(craftScore + tenureScore + relScore - wPen + roll);
    },

    findWeakestPostHolder: function (ind, postType, examiner) {
      var self = this;
      var holders = this.getPostHolders(ind, postType);
      if (!holders.length) return null;
      var worst = holders[0];
      var worstSc = this.calcShopEvalScore(worst, ind, postType, examiner, true);
      for (var i = 1; i < holders.length; i++) {
        var sc = self.calcShopEvalScore(holders[i], ind, postType, examiner, true);
        if (sc < worstSc) {
          worst = holders[i];
          worstSc = sc;
        }
      }
      return worst;
    },

    _assignActorToPost: function (ind, actor, postType, subIdx) {
      // 先从本铺其他岗位移除（保留本铺累计工龄）
      var sameShop = actor.jobSlotId === ind.id;
      var keepTenure = sameShop ? (actor.jobTenureDays || 0) : 0;
      if (actor.jobSlotId && actor.jobSlotId !== ind.id) {
        this.resignStaff(actor, true);
      } else if (sameShop) {
        this._detachFromShopArrays(ind, actor.id);
      }

      if (postType === "manager") ind.managerId = actor.id;
      else if (postType === "accountant") {
        ind.accountantId = actor.id;
        ind.embezzledPoolWen = 0;
      } else if (postType === "guard") ind.guardId = actor.id;
      else if (postType === "staff") {
        if (!Array.isArray(ind.staffIds)) ind.staffIds = [];
        if (ind.staffIds.indexOf(actor.id) === -1) ind.staffIds.push(actor.id);
      } else {
        if (!Array.isArray(ind.apprenticeIds)) ind.apprenticeIds = [];
        if (ind.apprenticeIds.indexOf(actor.id) === -1) ind.apprenticeIds.push(actor.id);
      }

      actor.jobSlotId = ind.id;
      actor.jobRoleType = postType;
      actor.jobSubIdx = postType === "apprentice" ? LS.State.clamp(Number(subIdx) || 0, 0, 2) : 0;
      actor.jobTenureDays = keepTenure;
      actor.jobAbsentDays = 0;
      actor.occupationId = this.deriveNpcOccupation(actor);
      if (actor.isPlayer && LS.Schedule && LS.Schedule.onCareerChanged) {
        LS.Schedule.onCareerChanged(actor);
      }
    },

    _detachFromShopArrays: function (ind, actorId) {
      if (!ind) return;
      if (ind.managerId === actorId) ind.managerId = null;
      if (ind.accountantId === actorId) {
        ind.accountantId = null;
        ind.embezzledPoolWen = 0;
      }
      if (ind.guardId === actorId) ind.guardId = null;
      if (Array.isArray(ind.staffIds)) {
        var si = ind.staffIds.indexOf(actorId);
        if (si !== -1) ind.staffIds.splice(si, 1);
      }
      if (Array.isArray(ind.apprenticeIds)) {
        var ai = ind.apprenticeIds.indexOf(actorId);
        if (ai !== -1) ind.apprenticeIds.splice(ai, 1);
      }
    },

    applyOrChallengePost: function (actor, indId, postType, subIdx) {
      var ind = this.getIndustryById(indId);
      if (!actor || !ind) return false;
      var pt = postType || "staff";
      if (actor.x !== ind.x || actor.y !== ind.y || actor.z !== 0) {
        if (actor.isPlayer) LS.State.addLog("normal", "须亲赴 (" + ind.x + "," + ind.y + ",0) " + ind.cityName + " 方可登门应聘或竞夺席位。");
        return false;
      }
      var s = LS.State.current;
      if (pt !== "apprentice" && pt !== "laborer" && s && (actor.promoteCdTick || 0) > s.tick && actor.jobSlotId === ind.id) {
        if (actor.isPlayer) LS.State.addLog("normal", "距上次铺内竞聘考评未满二十日，请先踏实当值。");
        return false;
      }

      var chk = this.checkPostEligibility(actor, ind, pt, { subIdx: subIdx });
      if (!chk.ok) {
        if (actor.isPlayer) LS.State.addLog("normal", "【应聘未果】【" + ind.name + "】掌事拱手婉拒：" + chk.reason + "。");
        return false;
      }

      var ex = this.getShopExaminer(ind);
      var wasSameShop = (actor.jobSlotId === ind.id);
      var oldTitle = wasSameShop ? this.getActorJobRoleTitle(actor) : "";

      if (chk.isFull && chk.canDisplace && chk.targetHolder) {
        var incumbent = chk.targetHolder;
        var myRoll = this.calcShopEvalScore(actor, ind, pt, ex, false);
        var incRoll = this.calcShopEvalScore(incumbent, ind, pt, ex, false);
        if (s) actor.promoteCdTick = s.tick + 20;
        if (myRoll < incRoll + 5) {
          if (actor.isPlayer) {
            LS.State.addLog("normal", "【竞聘惜败】你在【" + ind.name + "】竞夺席位考评中（" + myRoll + " vs " + incRoll + "）未能压过在岗【" + incumbent.name + "】，二十日后再议。");
          }
          return false;
        }
        // 挤掉原在岗者（若小工席有空则降为小工，否则解聘）
        this._detachFromShopArrays(ind, incumbent.id);
        var demotedToApp = false;
        if (pt !== "apprentice" && (ind.apprenticeIds || []).length < (ind.maxApprentices || 3)) {
          ind.apprenticeIds.push(incumbent.id);
          incumbent.jobRoleType = "apprentice";
          incumbent.occupationId = this.deriveNpcOccupation(incumbent);
          demotedToApp = true;
        } else {
          incumbent.jobSlotId = null;
          incumbent.jobRoleType = "";
          incumbent.jobTenureDays = 0;
          incumbent.occupationId = this.deriveNpcOccupation(incumbent);
        }
        LS.State.adjustRel(incumbent, actor, { hatred: 30, favor: -28 }, null, { note: "铺面争席夺我饭碗", heavyNote: true });
        this._assignActorToPost(ind, actor, pt, subIdx);
        var newTitleD = this.getActorJobRoleTitle(actor);
        LS.State.recordLife(actor, "于" + ind.cityName + "【" + ind.name + "】考评压过【" + incumbent.name + "】，夺席出任「" + newTitleD + "」", { explore: 2 }, true);
        if (actor.isPlayer || incumbent.isPlayer) {
          LS.State.addLog(
            "important",
            "【竞聘夺席】【" + actor.name + "】在【" + ind.name + "】考评中力压【" + incumbent.name + "】，顶替出任「" + newTitleD + "」（【" + incumbent.name + "】" + (demotedToApp ? "被贬为小工" : "被辞退离铺") + "，心生怨怼）！"
          );
        }
        return true;
      }

      this._assignActorToPost(ind, actor, pt, subIdx);
      var newRole = this.getActorJobRoleTitle(actor);
      var wage = this.calcPostDailyWage(ind, actor, pt);
      if (pt === "laborer") {
        LS.State.recordLife(actor, "入" + ind.cityName + "【" + ind.name + "】受雇为半日「" + newRole + "」糊口习武", null, false);
        if (actor.isPlayer) {
          LS.State.addLog(
            "important",
            "【入铺当小工】你受雇为【" + ind.name + "】的「" + newRole + "」（半日干杂活占 45 精力，日薪约 " + LS.State.fmtWen(wage) + "，余下半天精力可在【日程】自由排练武读书）！"
          );
        }
      } else if (pt === "apprentice") {
        var pracSk = this.getApprenticePracticeSkill(actor, ind);
        LS.State.recordLife(actor, "入" + ind.cityName + "【" + ind.name + "】拜入「" + newRole + "」全天随师学艺", null, false);
        if (actor.isPlayer) {
          LS.State.addLog(
            "important",
            "【拜入入室学徒】你正式入【" + ind.name + "】任「" + newRole + "」（全天随师浸淫「" + LS.Data.getSkillName(pracSk) + "」实务与随堂识字，占当日 85% 精力，食宿津贴约 " + LS.State.fmtWen(wage) + "/日，手艺成材即可随时竞聘专席）！"
          );
        }
      } else {
        LS.State.recordLife(
          actor,
          wasSameShop
            ? ("于" + ind.cityName + "【" + ind.name + "】由「" + oldTitle + "」晋升为「" + newRole + "」")
            : ("受聘于" + ind.cityName + "【" + ind.name + "】任「" + newRole + "」"),
          { discipline: 2 },
          wasSameShop
        );
        if (actor.isPlayer) {
          LS.State.addLog(
            "important",
            "【" + (wasSameShop ? "职场晋升" : "受聘挂职") + "】你正式出任【" + ind.name + "】的「" + newRole +
            "」（在岗日例约 " + LS.State.fmtWen(wage) + "，修行心神折算 " + Math.round(this.getActiveStaffTrainMult(actor) * 100) + "%）！"
          );
        }
      }
      return true;
    },

    applyStaff: function (actor, indId, asApprentice) {
      return this.applyOrChallengePost(actor, indId, asApprentice ? "apprentice" : "staff", 0);
    },

    setApprenticeTrack: function (actor, subIdx) {
      if (!actor || !actor.jobSlotId) return false;
      var ind = this.getIndustryById(actor.jobSlotId);
      var pt = ind ? this.getActorPostType(actor, ind) : "";
      if (!ind || (pt !== "apprentice" && pt !== "laborer")) return false;
      if (subIdx === -1) {
        actor.jobRoleType = "laborer";
        actor.jobSubIdx = 0;
        if (actor.isPlayer) {
          LS.State.addLog("normal", "【转任半日小工】你在【" + ind.name + "】改为「" + this.getActorJobRoleTitle(actor) + "」（半日占 45 精力糊口，腾出余力演武读书）。");
        }
        return true;
      }
      var chk = this.checkApprenticeEligibility(actor, ind, { subIdx: subIdx });
      if (!chk.ok && pt === "laborer") {
        if (actor.isPlayer) LS.State.addLog("normal", "【转学徒未果】" + chk.reason + "。");
        return false;
      }
      actor.jobRoleType = "apprentice";
      actor.jobSubIdx = LS.State.clamp(Number(subIdx) || 0, 0, 2);
      var prac = this.getApprenticePracticeSkill(actor, ind);
      if (actor.isPlayer) {
        LS.State.addLog("normal", "【学徒专修切换】你在【" + ind.name + "】改任全天「" + this.getActorJobRoleTitle(actor) + "」，随堂专攻「" + LS.Data.getSkillName(prac) + "」。");
      }
      return true;
    },

    resignStaff: function (actor, silent) {
      if (!actor || !actor.jobSlotId) return false;
      var ind = this.getIndustryById(actor.jobSlotId);
      var oldName = ind ? ind.name : "原铺面";
      var oldRole = this.getActorJobRoleTitle(actor) || "挂职差事";
      if (ind) this._detachFromShopArrays(ind, actor.id);
      actor.jobSlotId = null;
      actor.jobRoleType = "";
      actor.jobSubIdx = 0;
      actor.jobTenureDays = 0;
      actor.jobPerf = 0;
      actor.jobAbsentDays = 0;
      actor.occupationId = this.deriveNpcOccupation(actor);
      if (actor.isPlayer && !silent) {
        LS.State.addLog("normal", "【辞去差事】你向【" + oldName + "】辞去「" + oldRole + "」，恢复全天自由修行之身。");
      }
      return true;
    },

    // 账房手动暗抹账尾（玩家任账房时可选邪道操作，严格零和从东家抽钱）
    skimShopLedger: function (actor) {
      var s = LS.State.current;
      if (!s || !actor || !actor.alive || !actor.jobSlotId) return false;
      var ind = this.getIndustryById(actor.jobSlotId);
      if (!ind || ind.accountantId !== actor.id) return false;
      if (actor.x !== ind.x || actor.y !== ind.y || actor.z !== 0) {
        if (actor.isPlayer) LS.State.addLog("normal", "须在本铺坐班方可动账册手脚。");
        return false;
      }
      if (!ind.ownerId) {
        if (actor.isPlayer) LS.State.addLog("normal", "此铺尚属官府牙行代管，胥吏每日封账无从下手。");
        return false;
      }
      var owner = LS.State.findActor(ind.ownerId);
      if (!owner || !owner.alive || LS.State.getTotalWen(owner) < 120) {
        if (actor.isPlayer) LS.State.addLog("normal", "东家账上余银枯竭，暂难抹账。");
        return false;
      }
      if ((actor.shopAuditCdTick || 0) > s.tick) {
        if (actor.isPlayer) LS.State.addLog("normal", "近日刚动过账册，连日改账必露马脚（需隔数日再动）。");
        return false;
      }
      if ((actor.stamina || 0) < 8) {
        if (actor.isPlayer) LS.State.addLog("normal", "心神疲惫，精力不足以伪造流水账目。");
        return false;
      }
      actor.stamina -= 8;
      actor.shopAuditCdTick = s.tick + 5;

      var inspector = (ind.managerId && ind.managerId !== actor.id) ? LS.State.findActor(ind.managerId) : owner;
      var myVal = Math.round((actor.skills.suanchou.lv || 0) * 0.80 + (actor.attrs.int || 35) * 0.45);
      var diff = Math.round(((inspector && inspector.skills && inspector.skills.suanchou ? inspector.skills.suanchou.lv : 20) * 0.65) +
        ((inspector && inspector.attrs ? inspector.attrs.int : 40) * 0.45) + 22);
      var chk = LS.Events.rollCheck(actor, myVal, diff, "做假平账");
      LS.State.gainSkill(actor, "suanchou", 1.5);
      actor.hidden.karma = LS.State.clamp((actor.hidden.karma || 0) + 3, 0, 200);

      if (chk.ok) {
        var amt = Math.min(LS.State.getTotalWen(owner), LS.State.randInt(55, 145));
        if (LS.State.payWen(owner, amt, true)) {
          LS.State.addWen(actor, amt);
          ind.embezzledPoolWen = (ind.embezzledPoolWen || 0) + amt;
          if (actor.isPlayer) {
            LS.State.addLog("wealth", "【暗抹账尾】你在【" + ind.name + "】进出流水上巧妙移花接木，神不知鬼不觉私吞了 " + LS.State.fmtWen(amt) + "（累计亏空 " + LS.State.fmtWen(ind.embezzledPoolWen) + "，小心东家查账）！", chk.tag);
          }
          return true;
        }
      }
      // 当场露馅
      this._punishCaughtAccountant(ind, owner, actor, chk.tag);
      return false;
    },

    _punishCaughtAccountant: function (ind, owner, acc, chkTag) {
      var stolen = ind.embezzledPoolWen || 0;
      var rec = Math.min(Math.max(stolen, 80), LS.State.getTotalWen(acc));
      if (rec > 0 && owner && owner.alive && LS.State.payWen(acc, rec, true)) {
        LS.State.addWen(owner, rec);
      }
      ind.embezzledPoolWen = 0;
      this.resignStaff(acc, true);
      acc.infamy = (acc.infamy || 0) + 8;
      if (stolen >= 320 && acc.factionId !== "gov_luozhou") {
        acc.bounty = Math.min(200, (acc.bounty || 0) + 4);
      }
      if (owner && owner.alive) {
        LS.State.adjustRel(owner, acc, { hatred: 42, favor: -45 }, null, { note: "任我账房做假账私吞店银", heavyNote: true });
      }
      LS.State.recordLife(acc, "于【" + ind.name + "】做假账贪墨败露，遭追赃开革", { kindness: -2, discipline: -3 }, false);
      if (acc.isPlayer || (owner && owner.isPlayer)) {
        LS.State.addLog(
          "important",
          "【假账败露】【" + ind.name + "】账房【" + acc.name + "】伪造流水贪墨店银被当场揪出，追回赃银 " + LS.State.fmtWen(rec) + " 并扫地出门" + (stolen >= 320 ? "（已报官挂捕 +4两）" : "") + "！",
          chkTag || ""
        );
      }
    },

    // 东家或大掌柜查核账册（揪出贪墨账房并压低跑冒滴漏）
    auditShopBooks: function (actor, indId, silent) {
      var s = LS.State.current;
      var ind = this.getIndustryById(indId);
      if (!s || !actor || !actor.alive || !ind) return false;
      var isOwner = ind.ownerId === actor.id;
      var isMgr = ind.managerId === actor.id;
      if (!isOwner && !isMgr) return false;
      if (!silent && (actor.x !== ind.x || actor.y !== ind.y || actor.z !== 0)) {
        if (actor.isPlayer) LS.State.addLog("normal", "须亲临 " + ind.cityName + "【" + ind.name + "】柜上方可查核底账。");
        return false;
      }
      if (!silent && (ind.lastAuditTick || 0) + 10 > s.tick) {
        if (actor.isPlayer) LS.State.addLog("normal", "【" + ind.name + "】旬日内刚盘过底账，无需频繁翻查。");
        return false;
      }
      if (!silent && (actor.stamina || 0) < 8) {
        if (actor.isPlayer) LS.State.addLog("normal", "体力不足 8，难以细盘整月流水账册。");
        return false;
      }
      if (!silent) actor.stamina -= 8;
      ind.lastAuditTick = s.tick;
      LS.State.gainSkill(actor, "suanchou", 1.5);

      var acc = ind.accountantId ? LS.State.findActor(ind.accountantId) : null;
      if (!acc || !acc.alive) {
        ind.accountantId = null;
        ind.embezzledPoolWen = 0;
      }
      var owner = ind.ownerId ? LS.State.findActor(ind.ownerId) : actor;
      if (acc && acc.alive && (ind.embezzledPoolWen || 0) >= 60) {
        var audVal = Math.round((actor.skills.suanchou.lv || 0) * 0.85 + (actor.attrs.int || 40) * 0.48 + Math.min(18, (ind.embezzledPoolWen || 0) / 35));
        var hideDiff = Math.round((acc.skills.suanchou.lv || 0) * 0.72 + (acc.attrs.int || 35) * 0.38 + 18);
        var chk = LS.Events.rollCheck(actor, audVal, hideDiff, "查核假账");
        if (chk.ok) {
          this._punishCaughtAccountant(ind, owner, acc, chk.tag);
          return true;
        }
      }
      ind.auditTightUntilTick = s.tick + 20;
      if (actor.isPlayer && !silent) {
        LS.State.addLog("wealth", "【查核账册】你逐笔盘清【" + ind.name + "】进出底账，未见明显亏空，伙计采买愈发谨严（20日内账目节流+5%）。");
      }
      return true;
    },

    ownerDismissStaff: function (owner, indId, targetId) {
      var ind = this.getIndustryById(indId);
      var target = LS.State.findActor(targetId);
      if (!owner || !ind || ind.ownerId !== owner.id || !target) return false;
      if (target.jobSlotId !== ind.id) return false;
      var oldTitle = this.getActorJobRoleTitle(target);
      this.resignStaff(target, true);
      LS.State.adjustRel(target, owner, { hatred: 22, favor: -26 }, null, { note: "无故开革我铺面差事" });
      if (owner.isPlayer) {
        LS.State.addLog("normal", "【东家裁撤】你将【" + ind.name + "】的「" + oldTitle + "」【" + target.name + "】辞退离铺（对方心生怨气）。");
      }
      return true;
    },

    ownerAppointManager: function (owner, indId, targetId) {
      var ind = this.getIndustryById(indId);
      var target = LS.State.findActor(targetId);
      if (!owner || !ind || ind.ownerId !== owner.id || !target || target.jobSlotId !== ind.id) return false;
      if (ind.managerId === target.id) return false;
      var oldMgr = ind.managerId ? LS.State.findActor(ind.managerId) : null;
      if (oldMgr && oldMgr.alive && oldMgr.id !== target.id) {
        this._detachFromShopArrays(ind, oldMgr.id);
        if ((ind.staffIds || []).length < (ind.maxStaff || 2)) {
          ind.staffIds.push(oldMgr.id);
          oldMgr.jobRoleType = "staff";
        } else {
          oldMgr.jobSlotId = null;
          oldMgr.jobRoleType = "";
        }
        oldMgr.occupationId = this.deriveNpcOccupation(oldMgr);
        LS.State.adjustRel(oldMgr, owner, { hatred: 18, favor: -20 }, null, { note: "撤我掌柜之职另委他人" });
      }
      this._assignActorToPost(ind, target, "manager", 0);
      LS.State.adjustRel(target, owner, { favor: 26, grace: 14 }, null, { note: "蒙东家信重拔擢为大掌柜" });
      if (owner.isPlayer) {
        var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
        LS.State.addLog("important", "【东家委任】你正式提拔【" + target.name + "】执掌【" + ind.name + "】「" + (tMeta.managerRole || "大掌柜") + "」大印！");
      }
      return true;
    },

    // 每月 30 日晦日：全州 27 处铺面人事考评、谗言开革、自动查账与多路竞聘夺席
    runMonthlyShopEvaluations: function () {
      var self = this;
      var s = LS.State.current;
      if (!s || !Array.isArray(s.industries)) return;

      s.industries.forEach(function (ind) {
        if (!ind.accountantId && (ind.embezzledPoolWen || 0) > 0) {
          ind.embezzledPoolWen = 0;
        }
        var ex = self.getShopExaminer(ind);
        // 1. 东家/大掌柜月度查账（若对账房已起猜忌 suspicion>=22，亏空满 60 文即高概率突击查核底账）
        if (ex && ind.accountantId) {
          var accRel = LS.State.getRel(ex, ind.accountantId, "");
          var suspVal = (accRel && accRel.suspicion) || 0;
          var minEmb = suspVal >= 22 ? 60 : 160;
          var audP = suspVal >= 22 ? LS.State.clamp(0.55 + suspVal * 0.008, 0.55, 0.94) : 0.65;
          if ((ind.embezzledPoolWen || 0) >= minEmb && Math.random() < audP) {
            self.auditShopBooks(ex, ind.id, true);
          } else if (suspVal > 0 && (ind.embezzledPoolWen || 0) === 0) {
            LS.State.adjustRel(ex, LS.State.findActor(ind.accountantId), { suspicion: -10 }, null, { noTouch: true });
          }
        }

        // 2. 遭东家/大掌柜深恶痛绝者（如被同僚进谗挑拨成功）按连续概率被开革腾位
        if (ex) {
          var allEmpIds = []
            .concat(ind.accountantId ? [ind.accountantId] : [])
            .concat(ind.staffIds || [])
            .concat(ind.guardId ? [ind.guardId] : [])
            .concat(ind.apprenticeIds || []);
          allEmpIds.forEach(function (eid) {
            if (eid === ex.id) return;
            var emp = LS.State.findActor(eid);
            if (!emp || !emp.alive) return;
            var rl = LS.State.getRel(ex, emp.id, emp.name);
            if ((rl.hatred || 0) >= 34 || (rl.favor || 0) <= -28) {
              var fireP = LS.State.clamp(0.26 + Math.max(0, (rl.hatred || 0) - 25) * 0.012, 0.18, 0.78);
              if (Math.random() < fireP) {
                var rTitle = self.getActorJobRoleTitle(emp);
                self.resignStaff(emp, true);
                if (emp.isPlayer || ex.isPlayer) {
                  LS.State.addLog("combat", "【晦日开革】【" + ind.name + "】掌事【" + ex.name + "】厌弃【" + emp.name + "】，借月底考评将其「" + rTitle + "」差事当场开革！");
                }
              }
            }
          });
        }

        // 3. 本铺学徒多路分流晋升考评（可争 staff / accountant / guard）
        var apps = self.getPostHolders(ind, "apprentice").filter(function (ap) {
          return ap.x === ind.x && ap.y === ind.y && ap.z === 0 && !ap.travel;
        });
        if (apps.length > 0) {
          if (!ind.accountantId && (ind.staffIds || []).length >= 1) {
            apps.forEach(function (ap) {
              if (!ap.isPlayer && ap.jobRoleType === "apprentice" && (ap.jobSubIdx || 0) !== 2 &&
                  ap.skills && ap.skills.suanchou && ap.skills.suanchou.apt >= 54 && Math.random() < 0.35) {
                ap.jobSubIdx = 2;
              }
            });
          }
          var targetPosts = ["staff", "accountant", "guard"];
          for (var pi = 0; pi < targetPosts.length; pi++) {
            var tPost = targetPosts[pi];
            var cands = [];
            apps.forEach(function (ap) {
              var apPt = self.getActorPostType(ap, ind);
              if (ap.jobSlotId !== ind.id || (apPt !== "apprentice" && apPt !== "laborer")) return;
              var el = self.checkPostEligibility(ap, ind, tPost);
              if (el.ok) {
                cands.push({ actor: ap, score: self.calcShopEvalScore(ap, ind, tPost, ex, false), el: el });
              }
            });
            if (cands.length > 0) {
              cands.sort(function (a, b) { return b.score - a.score; });
              self.applyOrChallengePost(cands[0].actor, ind.id, tPost, 0);
            }
          }
        }

        // 4. 本铺正式骨干竞逐唯一大掌柜席位
        var formals = []
          .concat(self.getPostHolders(ind, "staff"))
          .concat(self.getPostHolders(ind, "accountant"))
          .concat(self.getPostHolders(ind, "guard"))
          .filter(function (fm) { return fm.x === ind.x && fm.y === ind.y && fm.z === 0 && !fm.travel; });
        if (formals.length > 0) {
          var mCands = [];
          formals.forEach(function (fm) {
            var mel = self.checkPostEligibility(fm, ind, "manager");
            if (mel.ok && (!mel.isFull || Math.random() < 0.35)) {
              mCands.push({ actor: fm, score: self.calcShopEvalScore(fm, ind, "manager", ex, false) });
            }
          });
          if (mCands.length > 0) {
            mCands.sort(function (a, b) { return b.score - a.score; });
            self.applyOrChallengePost(mCands[0].actor, ind.id, "manager", 0);
          }
        }
      });
    },

    tryAutoApplyLocalStaff: function (actor, opts) {
      if (!actor || !actor.alive || LS.State.isChild(actor) || actor.prison || actor.cangue || (actor.cangueDays || 0) > 0) return false;
      if (actor.jobSlotId || (actor.estates && actor.estates.length > 0) || actor.factionId || actor.partyLeaderId) return false;
      if (actor.roleTag === "四方行商" || actor.roleTag === "坐堂名医" || actor.roleTag === "铸兵名匠" || actor.roleTag === "隐世术士") return false;
      if (actor.z !== 0) return false;
      var localInds = this.getIndustriesAt(actor.x, actor.y);
      if (!localInds.length) return false;

      var self = this;
      var pool = [];
      var formalOnly = !!(opts && opts.formalOnly);
      var postTypes = ["manager", "staff", "accountant", "guard"];

      var allowDisplace = !actor.isPlayer && Math.random() < 0.22;
      localInds.forEach(function (ind) {
        var ownerBoost = ind.ownerId ? 1.35 : 0.90;
        for (var i = 0; i < postTypes.length; i++) {
          var pt = postTypes[i];
          var chk = self.checkPostEligibility(actor, ind, pt, { skipDisplace: !allowDisplace });
          if (chk.ok) {
            var mgrBoost = (pt === "manager" && !chk.isFull) ? 1.45 : 1.0;
            var w = self.calcPostDailyWage(ind, actor, pt) * ownerBoost * (chk.isFull ? 0.55 : 1.35) * mgrBoost;
            pool.push({ ind: ind, pt: pt, sub: 0, w: w });
          }
        }
        if (formalOnly) return;
        var chkA = self.checkApprenticeEligibility(actor, ind);
        if (chkA.ok) {
          var tMeta = LS.Data.getIndustryTypeMeta(ind.type);
          var needAcc = !ind.accountantId;
          var wantAccTrack = actor.skills.suanchou &&
            ((needAcc && actor.skills.suanchou.apt >= 54 && LS.State.getLiteracyPct(actor) >= 14) ||
             (actor.skills.suanchou.apt >= 68 && LS.State.getLiteracyPct(actor) >= 18));
          var subPick = wantAccTrack
            ? 2
            : ((Array.isArray(tMeta.appRoles) && tMeta.appRoles[1] && actor.skills[tMeta.appRoles[1].skill] &&
                actor.skills[tMeta.appRoles[1].skill].apt > actor.skills[tMeta.appRoles[0].skill].apt) ? 1 : 0);
          var appW = self.calcApprenticeDailyWage(ind, actor) * (ind.ownerId ? 1.25 : 0.90) *
            (actor.age <= 26 ? 1.35 : 0.85) * (needAcc && subPick === 2 ? 1.65 : 1.0);
          pool.push({ ind: ind, pt: "apprentice", sub: subPick, w: appW });
        }
        var chkL = self.checkLaborerEligibility(actor, ind);
        if (chkL.ok) {
          var labW = self.calcLaborerDailyWage(ind, actor) * (ind.ownerId ? 1.10 : 0.85) * (chkA.ok ? 0.45 : 1.15);
          pool.push({ ind: ind, pt: "laborer", sub: 0, w: labW });
        }
      });
      if (!pool.length) return false;
      var picked = (LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(pool) : pool[0];
      return picked && picked.ind ? this.applyOrChallengePost(actor, picked.ind.id, picked.pt, picked.sub) : false;
    }
  });
})(window.LS = window.LS || {});
