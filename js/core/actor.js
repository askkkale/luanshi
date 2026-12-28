(function (LS) {
  "use strict";

  LS.State = LS.State || {};

  LS.extend(LS.State, {
    // =========================================================================
    // 1. 识字文理熟练度系统（literacyExp -> 0.0% ~ 100.0%）
    // =========================================================================
    getLiteracyPct: function (actor) {
      if (!actor) return 0;
      var exp = Math.max(0, Number(actor.literacyExp) || 0);
      var tiers = LS.Data.LITERACY_TIERS;
      var rem = exp;
      for (var i = 0; i < tiers.length; i++) {
        var t = tiers[i];
        var spanPct = t.maxPct - t.minPct;
        if (rem <= t.expSpan) {
          var pct = t.minPct + (rem / t.expSpan) * spanPct;
          return Math.round(this.clamp(pct, 0, 100) * 10) / 10;
        }
        rem -= t.expSpan;
      }
      return 100.0;
    },

    literacyPctToExp: function (targetPct) {
      var p = this.clamp(Number(targetPct) || 0, 0, 100);
      var tiers = LS.Data.LITERACY_TIERS;
      var sum = 0;
      for (var i = 0; i < tiers.length; i++) {
        var t = tiers[i];
        if (p <= t.maxPct) {
          var ratio = (p - t.minPct) / Math.max(1, t.maxPct - t.minPct);
          return Math.round(sum + ratio * t.expSpan);
        }
        sum += t.expSpan;
      }
      return sum;
    },

    getLiteracyTitle: function (pct) {
      if (pct >= 90) return "大儒宿学";
      if (pct >= 70) return "博通经史";
      if (pct >= 40) return "通晓文理";
      if (pct >= 10) return "粗识字墨";
      return "目不识丁";
    },

    addLiteracyExp: function (actor, deltaExp, maxCapPct) {
      if (!actor || deltaExp <= 0) return { prevPct: 0, nextPct: 0, gained: 0 };
      var prevPct = this.getLiteracyPct(actor);
      var capPct = maxCapPct !== undefined ? maxCapPct : 100;
      if (prevPct >= capPct) return { prevPct: prevPct, nextPct: prevPct, gained: 0 };
      var capExp = this.literacyPctToExp(capPct);
      actor.literacyExp = Math.min(capExp, Math.max(0, (actor.literacyExp || 0) + deltaExp));
      var nextPct = this.getLiteracyPct(actor);
      return { prevPct: prevPct, nextPct: nextPct, gained: Math.round((nextPct - prevPct) * 10) / 10 };
    },

    // =========================================================================
    // 2. 太吾九品秘籍参悟与三段后天天赋加成（同系只取最高一本，不叠加）
    // =========================================================================
    getBookState: function (actor, manualId) {
      if (!actor) return null;
      if (!actor.bookProgress) actor.bookProgress = {};
      return actor.bookProgress[manualId] || null;
    },

    getBookPct: function (actor, manualId) {
      var st = this.getBookState(actor, manualId);
      if (!st) return 0;
      var meta = LS.Data.getManualMeta(manualId);
      if (!meta) return 0;
      var rule = LS.Data.getGradeRule(meta.grade);
      return Math.round(this.clamp((st.exp / rule.expCap) * 100, 0, 100) * 10) / 10;
    },

    getBookSelfMaxPct: function (actor, manualMeta) {
      if (!actor || !manualMeta) return 25;
      var rule = LS.Data.getGradeRule(manualMeta.grade);
      var intVal = (actor.attrs && actor.attrs.int) ? actor.attrs.int : 30;
      if (intVal >= rule.intReq) return 100;
      return this.clamp(Math.round(100 - (rule.intReq - intVal) * 1.5), 25, 99);
    },

    getBookUnlockedBonus: function (actor, manualMeta) {
      if (!actor || !manualMeta) return 0;
      var pct = this.getBookPct(actor, manualMeta.id);
      var rule = LS.Data.getGradeRule(manualMeta.grade);
      if (pct >= 100) return rule.bonuses[2];
      if (pct >= 70) return rule.bonuses[1];
      if (pct >= 30) return rule.bonuses[0];
      return 0;
    },

    getBestBookBonus: function (actor, skillId) {
      if (!actor || !actor.bookProgress) return 0;
      var best = 0;
      var keys = Object.keys(actor.bookProgress);
      for (var i = 0; i < keys.length; i++) {
        var meta = LS.Data.getManualMeta(keys[i]);
        if (meta && meta.skill === skillId) {
          var b = this.getBookUnlockedBonus(actor, meta);
          if (b > best) best = b;
        }
      }
      return best;
    },

    getTotalAptitude: function (actor, skillId) {
      if (!actor || !actor.skills || !actor.skills[skillId]) return 20;
      var innate = actor.skills[skillId].apt || 20;
      if (LS.Data.MARTIAL_ALL_SKILLS.indexOf(skillId) !== -1) {
        return innate + this.getBestBookBonus(actor, skillId);
      }
      return innate;
    },

    getEffectiveSkillCap: function (actor, skillId) {
      if (!actor || !actor.skills || !actor.skills[skillId]) return 40;
      var isMartial = LS.Data.MARTIAL_ALL_SKILLS.indexOf(skillId) !== -1;
      if (!isMartial) {
        return this.clamp(Math.floor((actor.skills[skillId].apt || 30) * 1.65 + 18), 36, 210);
      }
      var totalApt = this.getTotalAptitude(actor, skillId);
      return this.clamp(Math.floor(totalApt * 1.55 + 18), 36, 220);
    },

    // v2.1.3 预设身份赋级时同步托底对应资质，杜绝出现 lv > getEffectiveSkillCap 的越界数据
    ensureSkillLvWithAptFloor: function (actor, skillId, targetLv) {
      if (!actor || !actor.skills || !actor.skills[skillId]) return;
      var sk = actor.skills[skillId];
      var isMartial = LS.Data.MARTIAL_ALL_SKILLS.indexOf(skillId) !== -1;
      var ratio = isMartial ? 1.55 : 1.65;
      var bookB = isMartial ? this.getBestBookBonus(actor, skillId) : 0;
      var minApt = Math.max(18, Math.ceil(Math.max(0, targetLv - 18) / ratio) - bookB + 2);
      if (sk.apt < minApt) sk.apt = this.clamp(minApt, 18, 99);
      var cap = this.getEffectiveSkillCap(actor, skillId);
      sk.lv = this.clamp(targetLv, 0, cap);
    },

    // v2.1.6 平滑 60~120 级中生代升级经验坡度，同时保持 120+ 宗师化境长线高度
    getSkillExpReq: function (lv) {
      var L = Math.max(0, Math.floor(lv || 0));
      var highExtra = L > 60 ? Math.floor(((L - 60) * (L - 60)) / 7.5) : 0;
      var grandExtra = L > 120 ? Math.floor(((L - 120) * (L - 120)) / 10) : 0;
      return 32 + Math.floor(2.6 * L) + Math.floor((L * L) / 9) + highExtra + grandExtra;
    },

    getSkillTierIndex: function (lv) {
      var L = Number(lv) || 0;
      var gates = LS.Data.SKILL_TIER_GATES || [30, 60, 95, 130, 170];
      for (var i = 0; i < gates.length; i++) {
        if (L <= gates[i]) return i;
      }
      return gates.length;
    },

    getSkillTierLabel: function (skillId, lv) {
      var idx = this.getSkillTierIndex(lv);
      var isMartial = LS.Data.MARTIAL_ALL_SKILLS.indexOf(skillId) !== -1;
      var names = isMartial ? LS.Data.MARTIAL_TIER_NAMES : LS.Data.CRAFT_TIER_NAMES;
      return (names && names[idx]) ? names[idx] : ("第" + (idx + 1) + "阶");
    },

    isAtBreakGate: function (actor, skillId) {
      if (!actor || !actor.skills || !actor.skills[skillId]) return false;
      var sk = actor.skills[skillId];
      var gates = LS.Data.SKILL_TIER_GATES || [30, 60, 95, 130, 170];
      if (gates.indexOf(sk.lv) === -1) return false;
      if (sk.lv >= this.getEffectiveSkillCap(actor, skillId)) return false;
      var curExp = (actor.skillExp && actor.skillExp[skillId]) || 0;
      return curExp >= this.getSkillExpReq(sk.lv);
    },

    getBestManualGuideInfo: function (actor, skillId) {
      var baseNoBook = 20;
      if (!actor || !actor.bookProgress) return { bestGrade: 10, guideLv: baseNoBook, gradeBoost: 0.85, bestPct: 0 };
      var bestGuide = baseNoBook;
      var bestGrade = 10;
      var bestPct = 0;
      var table = LS.Data.MANUAL_GUIDE_LEVELS || { 10: 20, 9: 36, 8: 56, 7: 78, 6: 102, 5: 128, 4: 152, 3: 178, 2: 200, 1: 220 };
      var keys = Object.keys(actor.bookProgress);
      for (var i = 0; i < keys.length; i++) {
        var meta = LS.Data.getManualMeta(keys[i]);
        if (!meta || meta.skill !== skillId) continue;
        var pct = this.getBookPct(actor, meta.id);
        var fullGuide = table[meta.grade] || 36;
        var ratio = pct >= 100
          ? 1.0
          : (pct >= 70 ? (0.86 + ((pct - 70) / 30) * 0.14) : (pct >= 30 ? (0.62 + ((pct - 30) / 40) * 0.24) : (0.28 + (pct / 30) * 0.34)));
        var effGuide = Math.round(baseNoBook + (fullGuide - baseNoBook) * ratio);
        if (effGuide > bestGuide || (effGuide === bestGuide && meta.grade < bestGrade)) {
          bestGuide = effGuide;
          bestGrade = meta.grade;
          bestPct = pct;
        }
      }
      var boost = bestGrade <= 9 ? (0.98 + (10 - bestGrade) * 0.052) : 0.85;
      return { bestGrade: bestGrade, guideLv: bestGuide, gradeBoost: boost, bestPct: bestPct };
    },

    // v2.1.5 多维连续系数连乘经验算子（基准值 × 先天资质 × 六维属性 × 秘籍/识字引路 × 内功托底 × 心神专注 × 身心状态）
    calcMultipliedSkillExp: function (actor, skillId, baseExp, opts) {
      if (!actor || !actor.skills || !actor.skills[skillId]) return 0;
      var o = opts || {};
      var sk = actor.skills[skillId];
      var curLv = sk.lv || 0;
      var isMartial = LS.Data.MARTIAL_ALL_SKILLS.indexOf(skillId) !== -1;
      var innateApt = sk.apt || 30;
      var mApt = this.clamp(0.52 + (innateApt / 100) * 0.88, 0.50, 1.42);

      var at = actor.attrs || {};
      var attrScore = isMartial
        ? ((at.bon || 40) * 0.44 + (at.int || 40) * 0.34 + ((skillId === "qinggong" || skillId === "anqi") ? (at.agi || 40) : (at.str || 40)) * 0.22)
        : ((at.int || 40) * 0.54 + ((skillId === "duanzao" || skillId === "yingzao" || skillId === "cailie") ? (at.str || 40) : ((skillId === "koucai" || skillId === "shangjia") ? (at.cha || 40) : (at.bon || 40))) * 0.46);
      var mAttr = this.clamp(0.74 + (attrScore / 100) * 0.54, 0.72, 1.28);

      var mGuide = 1.0;
      if (isMartial) {
        var gInfo = this.getBestManualGuideInfo(actor, skillId);
        if (curLv <= gInfo.guideLv) {
          mGuide = gInfo.gradeBoost;
        } else {
          mGuide = Math.max(0.08, gInfo.gradeBoost / (1 + Math.pow((curLv - gInfo.guideLv) / 12, 1.75)));
        }
      } else {
        var litPct = this.getLiteracyPct(actor);
        var litGuide = 26 + litPct * 1.55;
        var litBoost = 0.92 + (litPct / 100) * 0.32;
        if (curLv <= litGuide) {
          mGuide = litBoost;
        } else {
          mGuide = Math.max(0.12, litBoost / (1 + Math.pow((curLv - litGuide) / 15, 1.65)));
        }
      }

      var mQi = 1.0;
      if (isMartial && skillId !== "neigong") {
        var ngLv = (actor.skills.neigong && actor.skills.neigong.lv) || 0;
        var qiSup = ngLv * 1.35 + 24;
        if (curLv <= qiSup) {
          mQi = 1.0 + Math.min(0.16, Math.max(0, ngLv - curLv) * 0.003);
        } else {
          mQi = this.clamp(1 / (1 + (curLv - qiSup) / 22), 0.28, 1.0);
        }
      }

      var mFocus = o.focusMult !== undefined
        ? o.focusMult
        : ((LS.Industry && LS.Industry.getActiveStaffTrainMult) ? LS.Industry.getActiveStaffTrainMult(actor) : 1.0);
      var mState = o.stateMult !== undefined ? o.stateMult : 1.0;
      var sNow = this.current;
      var mTonic = (isMartial && sNow && (actor.tonicUntilTick || 0) >= (sNow.tick || 0)) ? 1.25 : 1.0;
      var mult = Math.max(1, Number(o.stepMult) || 1);
      var raw = (Number(baseExp) || 10) * mApt * mAttr * mGuide * mQi * mFocus * mState * mTonic * mult;
      return Math.max(1, Math.round(raw));
    },

    acquireManual: function (actor, manualMeta, opts) {
      if (!actor || !manualMeta) return { added: false, label: "" };
      if (!actor.bookProgress) actor.bookProgress = {};
      if (!actor.manuals) actor.manuals = [];
      var already = !!actor.bookProgress[manualMeta.id];
      var rule = LS.Data.getGradeRule(manualMeta.grade);
      if (!already) {
        var initExp = (opts && opts.initPct) ? Math.round(rule.expCap * (opts.initPct / 100)) : 0;
        actor.bookProgress[manualMeta.id] = {
          exp: initExp,
          stolen: !!(opts && opts.stolen),
          secretTaught: !!(opts && opts.secretTaught)
        };
        if (actor.manuals.indexOf(manualMeta.name) === -1) {
          actor.manuals.push(manualMeta.name);
        }
      } else if (opts && opts.initPct) {
        var targetExp = Math.round(rule.expCap * (opts.initPct / 100));
        if (actor.bookProgress[manualMeta.id].exp < targetExp) {
          actor.bookProgress[manualMeta.id].exp = targetExp;
        }
      }
      if (manualMeta.evil && !already) {
        actor.hidden.karma = this.clamp(actor.hidden.karma + 3, 0, 200);
        actor.hidden.sensitivity = this.clamp(actor.hidden.sensitivity + 2, 0, 100);
      }
      if (manualMeta.poison && !actor.weaponPoison && this.getBookPct(actor, manualMeta.id) >= 30) {
        actor.weaponPoison = manualMeta.poison;
      }
      return { added: !already, label: manualMeta.name, gain: 0 };
    },

    addBookExp: function (actor, manualMeta, deltaExp, maxCapPct) {
      if (!actor || !manualMeta || deltaExp <= 0) return { prevPct: 0, nextPct: 0, stageUnlocked: "" };
      if (!actor.bookProgress || !actor.bookProgress[manualMeta.id]) {
        this.acquireManual(actor, manualMeta);
      }
      var rule = LS.Data.getGradeRule(manualMeta.grade);
      var st = actor.bookProgress[manualMeta.id];
      var prevPct = this.getBookPct(actor, manualMeta.id);
      var capPct = maxCapPct !== undefined ? this.clamp(maxCapPct, 0, 100) : 100;
      if (prevPct >= capPct) return { prevPct: prevPct, nextPct: prevPct, stageUnlocked: "" };
      var capExp = Math.round(rule.expCap * (capPct / 100));
      st.exp = Math.min(capExp, st.exp + Math.round(deltaExp));
      var nextPct = this.getBookPct(actor, manualMeta.id);
      var stageUnlocked = "";
      if (prevPct < 30 && nextPct >= 30) stageUnlocked = "入门篇(+" + rule.bonuses[0] + "天赋)";
      else if (prevPct < 70 && nextPct >= 70) stageUnlocked = "精义篇(+" + rule.bonuses[1] + "天赋)";
      else if (prevPct < 100 && nextPct >= 100) stageUnlocked = "化境篇(+" + rule.bonuses[2] + "天赋)";
      if (manualMeta.poison && !actor.weaponPoison && nextPct >= 30) {
        actor.weaponPoison = manualMeta.poison;
      }
      return { prevPct: prevPct, nextPct: nextPct, stageUnlocked: stageUnlocked };
    },

    // =========================================================================
    // 3. 统一兵甲原子替换接口、去自锁兵刃适配评分与佛门钝器偏好
    // =========================================================================
    equipWeapon: function (actor, weaponMetaOrId, customName, customBonus, legacyTag) {
      if (!actor) return;
      var meta = typeof weaponMetaOrId === "string" ? LS.Data.getWeaponMeta(weaponMetaOrId) : weaponMetaOrId;
      if (!meta) meta = LS.Data.WEAPONS[0];
      var maxB = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(meta, false) : 36;
      actor.weaponId = meta.id;
      actor.weaponName = customName || meta.name;
      actor.weaponBonus = Math.min(maxB, customBonus !== undefined ? customBonus : meta.power);
      actor.weaponDur = 100;
      actor.weaponLegacyTag = (meta.id === "w_dagger") ? "" : (legacyTag || "");
    },

    // 计算角色不依赖当前手持武器的「裸武学主修/副修方向」，根除换武器时的自锁循环
    getBareCombatFocus: function (actor) {
      var self = this;
      var fac = (actor && actor.factionId) ? this.getFaction(actor.factionId) : null;
      var scored = LS.Data.COMBAT_SKILLS.map(function (sid) {
        var sk = (actor && actor.skills && actor.skills[sid]) ? actor.skills[sid] : { lv: 0, apt: 25 };
        var apt = self.getTotalAptitude(actor, sid);
        var bookPot = 0;
        if (actor && actor.bookProgress) {
          Object.keys(actor.bookProgress).forEach(function (bid) {
            var m = LS.Data.getManualMeta(bid);
            if (m && m.skill === sid) {
              var b = LS.Data.getGradeRule(m.grade).bonuses[2];
              if (b > bookPot) bookPot = b;
            }
          });
        }
        var sectAdd = (fac && Array.isArray(fac.coreSkills) && fac.coreSkills.indexOf(sid) !== -1) ? 14 : 0;
        return {
          id: sid,
          lv: sk.lv || 0,
          score: apt * 0.85 + (sk.lv || 0) * 0.72 + bookPot * 0.55 + sectAdd
        };
      });
      scored.sort(function (a, b) { return b.score - a.score; });
      return {
        main: scored[0].id,
        sub: scored[1].id,
        bestBareLvId: LS.Data.COMBAT_SKILLS.slice().sort(function (a, b) {
          return ((actor.skills[b] && actor.skills[b].lv) || 0) - ((actor.skills[a] && actor.skills[a].lv) || 0);
        })[0]
      };
    },

    // v2.1.3 兵刃适配度综合评分（去自锁 + 实战匹配折减严格对齐 + 少林僧侣空手/棍杖钝器偏好）
    calcWeaponFitScore: function (actor, weaponMetaOrId, customBonus) {
      if (!actor) return 0;
      var meta = typeof weaponMetaOrId === "string" ? LS.Data.getWeaponMeta(weaponMetaOrId) : weaponMetaOrId;
      if (!meta) meta = LS.Data.WEAPONS[0];
      var bonus = customBonus !== undefined ? customBonus : (meta.power || 0);
      var focus = this.getBareCombatFocus(actor);

      // 找出该武器可完美适配或应急兼容的最高武艺
      var candSkills = [meta.skill];
      if (Array.isArray(meta.compatSkills)) {
        meta.compatSkills.forEach(function (cs) {
          if (candSkills.indexOf(cs) === -1) candSkills.push(cs);
        });
      }
      var bestSkId = meta.skill;
      var bestSkLv = -1;
      candSkills.forEach(function (cs) {
        var lv = (actor.skills && actor.skills[cs]) ? actor.skills[cs].lv : 0;
        if (lv > bestSkLv) { bestSkLv = lv; bestSkId = cs; }
      });
      var sk = (actor.skills && actor.skills[bestSkId]) ? actor.skills[bestSkId] : { lv: 0, apt: 25 };

      var isMain = candSkills.indexOf(focus.main) !== -1 || candSkills.indexOf(focus.bestBareLvId) !== -1;
      var isSub = candSkills.indexOf(focus.sub) !== -1;
      var matchRatio = isMain ? 1.0 : ((isSub || (sk.lv || 0) >= 22) ? 0.92 : (LS.Data.getWeaponSkillMatchRatio(meta, focus.main) || 0.22));
      var effBonus = bonus * matchRatio;
      var mainBonus = isMain ? 26 : (isSub ? 10 : ((sk.lv || 0) >= 25 ? 8 : 0));

      var sectBonus = 0;
      if (actor.factionId) {
        var fac = this.getFaction(actor.factionId);
        if (fac && Array.isArray(fac.coreSkills)) {
          var hitCore = candSkills.some(function (cs) { return fac.coreSkills.indexOf(cs) !== -1; });
          if (hitCore) sectBonus += 12;
        }
        if (actor.factionId === "sect_shaolin") {
          var monkBladeMaster = (meta.skill === "daofa" && actor.skills.daofa && actor.skills.daofa.lv >= 45 && focus.bestBareLvId === "daofa");
          if (meta.style === "blunt") sectBonus += 16;
          else if (meta.style === "sharp" && !monkBladeMaster) sectBonus -= 26;
        }
      }
      return effBonus * 2.1 + (sk.lv || 0) * 0.95 + (sk.apt || 25) * 0.28 + mainBonus + sectBonus;
    },

    isShaolinWeaponForbidden: function (actor, weaponMetaOrId) {
      if (!actor || actor.factionId !== "sect_shaolin") return false;
      var meta = typeof weaponMetaOrId === "string" ? LS.Data.getWeaponMeta(weaponMetaOrId) : weaponMetaOrId;
      if (!meta || meta.id === "w_dagger" || meta.style !== "sharp") return false;
      var isBladeMaster = (meta.skill === "daofa" && actor.skills && actor.skills.daofa && actor.skills.daofa.lv >= 45);
      return !isBladeMaster;
    },

    equipMatchingStarterWeapon: function (actor, maxTier) {
      if (!actor) return;
      var capTier = maxTier !== undefined ? maxTier : 1;
      var isShaolin = actor.factionId === "sect_shaolin";
      var self = this;
      var focus = this.getBareCombatFocus(actor);
      var targetSk = (actor.skills[focus.bestBareLvId] && actor.skills[focus.bestBareLvId].lv >= 12) ? focus.bestBareLvId : focus.main;
      var pool = LS.Data.WEAPONS.filter(function (w) {
        if (w.tier > capTier || w.id === "w_dagger") return false;
        if (self.isShaolinWeaponForbidden(actor, w)) return false;
        return LS.Data.getWeaponSkillMatchRatio(w, targetSk) >= 0.99;
      });
      if (!pool.length) {
        pool = LS.Data.WEAPONS.filter(function (w) {
          return w.tier <= capTier && w.id !== "w_dagger" && (!isShaolin || w.style === "blunt");
        });
      }
      if (pool.length > 0) {
        pool.sort(function (a, b) { return b.power - a.power; });
        this.equipWeapon(actor, pool[0]);
      }
    },

    tryAutoEquipWeapon: function (actor, weaponMetaOrId, customName, customBonus, opts) {
      if (!actor) return { equipped: false, soldWen: 0, label: "" };
      var meta = typeof weaponMetaOrId === "string" ? LS.Data.getWeaponMeta(weaponMetaOrId) : weaponMetaOrId;
      if (!meta || meta.id === "w_dagger") return { equipped: false, soldWen: 0, label: "" };
      var bonus = customBonus !== undefined ? customBonus : (meta.power || 0);
      var labelName = customName || meta.name;
      var monkForbidden = (!actor.isPlayer || (opts && opts.sellIfUnfit)) && this.isShaolinWeaponForbidden(actor, meta);
      var curScore = this.calcWeaponFitScore(actor, actor.weaponId || "w_dagger", actor.weaponBonus || 0);
      var newScore = this.calcWeaponFitScore(actor, meta, bonus);
      var incomingLegacy = (opts && opts.legacyTag) ? opts.legacyTag : "";
      if (!monkForbidden && newScore > curScore + 1) {
        this.equipWeapon(actor, meta, labelName, bonus, incomingLegacy);
        return { equipped: true, soldWen: 0, label: "兵刃【" + labelName + "(+" + bonus + ")】" };
      }
      if (opts && opts.sellIfUnfit) {
        var estPrice = Math.max(meta.price || 300, bonus * 240);
        var sellWen = Math.max(120, Math.round(estPrice * 0.55));
        this.addWen(actor, sellWen);
        return {
          equipped: false,
          soldWen: sellWen,
          label: "不趁手兵刃【" + labelName + "】转卖折现 " + this.fmtWen(sellWen)
        };
      }
      return { equipped: false, soldWen: 0, label: "" };
    },

    equipArmor: function (actor, armorMetaOrId, customName, customBonus) {
      if (!actor) return;
      var meta = typeof armorMetaOrId === "string" ? LS.Data.getArmorMeta(armorMetaOrId) : armorMetaOrId;
      if (!meta) meta = LS.Data.ARMORS[0];
      var maxB = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(meta, true) : 36;
      actor.armorId = meta.id;
      actor.armorName = customName || meta.name;
      actor.armorBonus = Math.min(maxB, customBonus !== undefined ? customBonus : meta.def);
      actor.armorDur = 100;
    },

    // =========================================================================
    // 4. 五人同道队伍系统（玩家与NPC同权，每队上限5人含队长）
    // =========================================================================
    getPartyLeader: function (actor) {
      if (!actor) return null;
      if (!actor.partyLeaderId) return actor;
      var ld = this.findActor(actor.partyLeaderId);
      if (!ld || !ld.alive) {
        actor.partyLeaderId = null;
        return actor;
      }
      return ld;
    },

    getPartyMembers: function (actor, includeLeader) {
      var ld = this.getPartyLeader(actor);
      if (!ld) return [];
      var list = includeLeader ? [ld] : [];
      var ids = ld.partyMembers || [];
      var cleanIds = [];
      for (var i = 0; i < ids.length; i++) {
        var m = this.findActor(ids[i]);
        if (m && m.alive && m.id !== ld.id && m.partyLeaderId === ld.id) {
          cleanIds.push(m.id);
          list.push(m);
        }
      }
      ld.partyMembers = cleanIds;
      return list;
    },

    joinParty: function (leader, member, roleLabel, wageWen) {
      if (!leader || !member || leader.id === member.id || !leader.alive || !member.alive) return false;
      var trueLeader = this.getPartyLeader(leader);
      var current = this.getPartyMembers(trueLeader, true);
      if (current.length >= 5) return false;
      if (member.partyLeaderId === trueLeader.id) return true;
      if (member.factionId && Array.isArray(trueLeader.expelledFactions) && trueLeader.expelledFactions.indexOf(member.factionId) !== -1) {
        if (this.isChild(member)) {
          member.factionId = null;
          member.rankLv = -1;
          member.rank = roleLabel || "随行幼辈";
        } else {
          return false;
        }
      }
      if (member.partyLeaderId) this.leaveParty(member);
      if (member.partyMembers && member.partyMembers.length) {
        var self = this;
        member.partyMembers.slice().forEach(function (cid) {
          var cm = self.findActor(cid);
          if (cm) cm.partyLeaderId = null;
        });
        member.partyMembers = [];
      }
      if (!trueLeader.partyMembers) trueLeader.partyMembers = [];
      trueLeader.partyMembers.push(member.id);
      member.partyLeaderId = trueLeader.id;
      member.partyRole = roleLabel || "同道";
      member.partyWageWen = wageWen || 0;
      member.x = trueLeader.x;
      member.y = trueLeader.y;
      member.z = trueLeader.z;
      return true;
    },

    leaveParty: function (member) {
      if (!member || !member.partyLeaderId) return false;
      var ld = this.findActor(member.partyLeaderId);
      if (ld && ld.partyMembers) {
        var idx = ld.partyMembers.indexOf(member.id);
        if (idx !== -1) ld.partyMembers.splice(idx, 1);
      }
      member.partyLeaderId = null;
      member.partyRole = "";
      member.partyWageWen = 0;
      return true;
    },

    syncPartyPosition: function (leader) {
      if (!leader || !leader.alive || leader.prison || leader.cangue || (leader.cangueDays || 0) > 0 || !leader.partyMembers || !leader.partyMembers.length) return;
      var mems = this.getPartyMembers(leader, false);
      mems.forEach(function (m) {
        if (m.prison || m.cangue || (m.cangueDays || 0) > 0) return;
        var moved = (m.x !== leader.x || m.y !== leader.y || m.z !== leader.z);
        m.awaitingJailedLeader = false;
        m.x = leader.x;
        m.y = leader.y;
        m.z = leader.z;
        if (moved && m.activeOverrideTag && !/囹圄|死牢|枷号/.test(m.activeOverrideTag)) {
          m.activeOverrideTag = "";
        }
      });
    },

    generateSecularMaleName: function () {
      var D = LS.Data;
      var useCommon = Math.random() < 0.38;
      return this.pick(D.SURNAMES) + (useCommon ? this.pick(D.COMMON_MALE) : (this.pick(D.GIVEN_MALE_A) + this.pick(D.GIVEN_MALE_B)));
    },

    syncActorRenamedAcrossWorld: function (actor, oldName, newName) {
      if (!actor || !newName || oldName === newName) return;
      var s = this.current;
      if (!s) return;
      var all = [s.player].concat(s.npcs || []);
      for (var i = 0; i < all.length; i++) {
        var ac = all[i];
        if (ac && ac.relLedger && ac.relLedger[actor.id]) {
          ac.relLedger[actor.id].name = newName;
        }
      }
      if (Array.isArray(s.industries)) {
        s.industries.forEach(function (ind) {
          if (ind && ind.ownerId === actor.id) ind.ownerName = newName;
        });
      }
      if (s.auction && Array.isArray(s.auction.lots)) {
        s.auction.lots.forEach(function (lot) {
          if (lot.sellerId === actor.id) lot.sellerName = newName;
          if (lot.bidderId === actor.id) lot.bidderName = newName;
        });
      }
    },

    ordainShaolinMonk: function (actor, customMonkName, silentLog) {
      if (!actor) return;
      if (!actor.secularName || actor.secularName.charAt(0) === "释") {
        actor.secularName = (actor.name && actor.name.charAt(0) !== "释") ? actor.name : this.generateSecularMaleName();
      }
      if (actor.name.charAt(0) !== "释" || customMonkName) {
        var oldName = actor.name;
        var dharma = customMonkName || ("释" + this.pick(LS.Data.MONK_NAMES));
        actor.name = dharma;
        this.syncActorRenamedAcrossWorld(actor, oldName, dharma);
        if (!silentLog && this.current && this.current.tick > 1) {
          this.recordLife(actor, "落发剃度入【少林派·嵩山总坛】，俗名【" + actor.secularName + "】，赐法号【" + dharma + "】", null, true);
          if (actor.isPlayer) {
            this.addLog("important", "【剃度赐号】你于嵩山佛前落发受戒，俗名【" + actor.secularName + "】封存度牒，获赐法号【" + dharma + "】！");
          }
        }
      }
    },

    returnMonkToSecular: function (actor, silentLog) {
      if (!actor || !actor.name || actor.name.charAt(0) !== "释") return false;
      var oldMonk = actor.name;
      var sec = (actor.secularName && actor.secularName.charAt(0) !== "释") ? actor.secularName : this.generateSecularMaleName();
      actor.name = sec;
      actor.secularName = "";
      this.syncActorRenamedAcrossWorld(actor, oldMonk, sec);
      if (!silentLog && this.current && this.current.tick > 1) {
        this.recordLife(actor, "离寺蓄发还俗，舍法号【" + oldMonk + "】复归俗名【" + sec + "】", null, false);
        if (actor.isPlayer) {
          this.addLog("important", "【蓄发还俗】你既脱离少林佛门，遂蓄发舍去法号【" + oldMonk + "】，复归俗家本名【" + sec + "】！");
        }
      }
      return true;
    },

    calibrateRighteousHidden: function (actor, fac) {
      if (!actor || !actor.hidden || !fac || !fac.righteous) return;
      if (fac.line === "court" && Math.random() < 0.35) {
        actor.stance = this.deriveStanceFromHidden(actor.hidden, null);
        return;
      }
      if (actor.hidden.kindness < 32) actor.hidden.kindness = this.randInt(34, 78);
      else if (actor.hidden.kindness > 88) actor.hidden.kindness = 88;
      if (actor.hidden.discipline < 30) actor.hidden.discipline = this.randInt(34, 76);
      actor.stance = this.deriveStanceFromHidden(actor.hidden, null);
    },

    deriveOccupationId: function (actor) {
      if (LS.Industry && LS.Industry.deriveNpcOccupation) {
        return LS.Industry.deriveNpcOccupation(actor);
      }
      if (!actor || this.isChild(actor)) return "child";
      if (actor.roleTag === "四方行商") return "caravan_merchant";
      if (actor.factionId) return actor.rankLv >= 4 ? "grandmaster" : (actor.rankLv === 3 ? "hall_chief" : (actor.rankLv >= 1 ? "deacon" : "sect_outer"));
      return "laborer";
    },

    canBeLovers: function (a, b) {
      if (!a || !b || a.id === b.id) return false;
      if (a.age < 16 || b.age < 16) return false;
      var sameSex = a.gender === b.gender;
      var okA = a.orientation === "双性恋" || (sameSex ? a.orientation === "同性恋" : a.orientation === "异性恋");
      var okB = b.orientation === "双性恋" || (sameSex ? b.orientation === "同性恋" : b.orientation === "异性恋");
      return okA && okB;
    },

    pruneRelLedger: function (actor) {
      if (!actor || !actor.relLedger) return;
      var s = this.current;
      var keys = Object.keys(actor.relLedger);
      for (var i = 0; i < keys.length; i++) {
        var rid = keys[i];
        var r = actor.relLedger[rid];
        if (!r) { delete actor.relLedger[rid]; continue; }
        var isZero = (r.favor || 0) === 0 && (r.hatred || 0) === 0 && (r.fear || 0) === 0 && (r.grace || 0) === 0 && !r.title;
        if (isZero) {
          delete actor.relLedger[rid];
          continue;
        }
        if (s) {
          var ref = this.findActor(rid);
          var isDead = !ref || ref.alive === false;
          var keepTitle = r.title && /亲|结义|伴侣|师|徒|仇|孽缘|子|父|母|恩/.test(r.title);
          if (isDead && !keepTitle && (r.hatred || 0) < 50 && (r.favor || 0) < 60 && (r.grace || 0) < 15) {
            delete actor.relLedger[rid];
          }
        }
      }
    },

    // 创建角色（v2.1.3 清理 WEAPONS.slice 硬编码、过滤名宿违和出身、预设技能资质托底）
    createActor: function (id, age, isPlayer, rolePreset, forcedGender) {
      var randInt = this.randInt;
      var clamp = this.clamp;
      var pick = this.pick;
      var D = LS.Data;
      var actualAge = age !== undefined && age !== null ? age : 16;
      var isMinor = actualAge < 16;

      var isDignifiedPreset = (rolePreset === "leader" || rolePreset === "branch_chief" || rolePreset === "elder" ||
        rolePreset === "inspector" || rolePreset === "monk" || rolePreset === "doctor" || rolePreset === "seer");
      var originPool = isDignifiedPreset
        ? D.ORIGINS.filter(function (o) { return o.title !== "市井泼皮"; })
        : D.ORIGINS;
      var origin = pick(originPool.length ? originPool : D.ORIGINS);

      var gender = forcedGender || (Math.random() < 0.5 ? "男" : "女");
      var oRoll = Math.random();
      var orientation = isPlayer ? "双性恋" : (oRoll < 0.86 ? "异性恋" : (oRoll < 0.95 ? "双性恋" : "同性恋"));
      var useCommon = !rolePreset && (isMinor || Math.random() < 0.42);
      var name;
      var secularName = "";
      if (rolePreset === "monk") {
        gender = "男";
        secularName = pick(D.SURNAMES) + (Math.random() < 0.38 ? pick(D.COMMON_MALE) : (pick(D.GIVEN_MALE_A) + pick(D.GIVEN_MALE_B)));
        name = "释" + pick(D.MONK_NAMES);
      } else if (gender === "女") {
        name = pick(D.SURNAMES) + (useCommon ? pick(D.COMMON_FEMALE) : (pick(D.GIVEN_FEMALE_A) + pick(D.GIVEN_FEMALE_B)));
      } else {
        name = pick(D.SURNAMES) + (useCommon ? pick(D.COMMON_MALE) : (pick(D.GIVEN_MALE_A) + pick(D.GIVEN_MALE_B)));
      }

      var attrs = {};
      D.ATTRS.forEach(function (a) {
        var baseA = isMinor ? randInt(16, 58) : randInt(24, 76);
        attrs[a.id] = baseA;
      });

      var curve = pick(["early", "steady", "late"]);
      var ageYears = Math.max(0, actualAge - 16);
      var ageCapMinor = isMinor ? (20 + Math.max(0, actualAge - 8) * 10) : 220;

      var skills = {};
      var skillExp = {};
      D.SKILL_GROUPS.forEach(function (g) {
        g.items.forEach(function (s) {
          var apt = randInt(18, 92);
          var isMartial = D.MARTIAL_ALL_SKILLS.indexOf(s.id) !== -1;
          var baseLv = isMinor
            ? randInt(0, Math.max(2, Math.floor(actualAge * 0.5)))
            : ((origin.bonus[s.id] || 0) + randInt(0, 8));
          if (ageYears > 0) {
            baseLv += Math.round(ageYears * (apt / 190) * (Math.random() * 0.7 + 0.2));
          }
          var maxInit = isMartial ? Math.min(ageCapMinor, Math.floor(apt * 1.5)) : Math.min(ageCapMinor, Math.floor(apt * 1.6));
          skills[s.id] = { apt: apt, lv: clamp(baseLv, 0, maxInit) };
          skillExp[s.id] = 0;
        });
      });

      var initLitPct = isMinor
        ? randInt(0, 12)
        : (origin.title === "破落书生" ? randInt(32, 55) : (origin.title === "道观火工" || origin.title === "药铺杂役" ? randInt(12, 26) : randInt(0, 14)));
      if (ageYears > 6 && !isPlayer) initLitPct = clamp(initLitPct + randInt(4, Math.min(35, ageYears)), 0, 85);

      var wounds = {};
      D.BODY_PARTS.forEach(function (bp) {
        wounds[bp.id] = { ext: 0, int: 0 };
      });

      var poisons = {};
      D.POISONS.forEach(function (p) {
        poisons[p.id] = 0;
      });

      var hidden = {
        luck: randInt(12, 90),
        explore: randInt(20, 80),
        discipline: randInt(20, 80),
        social: randInt(20, 80),
        kindness: randInt(20, 80),
        sensitivity: randInt(15, 75),
        maxAge: clamp(54 + Math.round((attrs.bon + attrs.con) * 0.25) + randInt(-8, 14), 48, 98),
        chronicProg: 0,
        curve: curve,
        affinity: randInt(1, 100),
        karma: 0,
        lecherCount: 0
      };

      var starterWeapons = D.WEAPONS.filter(function (w) { return w.tier <= 1 && (!rolePreset || rolePreset !== "monk" || w.style === "blunt"); });
      var initW = (isMinor || isPlayer) ? D.WEAPONS[0] : (Math.random() < 0.42 && starterWeapons.length ? pick(starterWeapons) : D.WEAPONS[0]);
      var initA = D.ARMORS[0];

      var initWen = isMinor
        ? randInt(15, 160)
        : (randInt(origin.wen[0], origin.wen[1]) + (ageYears > 0 ? randInt(120, ageYears * 450) : 0));

      var actor = {
        id: id,
        isPlayer: !!isPlayer,
        alive: true,
        name: name,
        secularName: secularName,
        gender: gender,
        orientation: orientation,
        age: actualAge,
        origin: isMinor ? "乱世少年" : origin.title,
        roleTag: isMinor ? "江湖少年" : "",
        outsideSect: "",
        x: 0,
        y: 0,
        z: 0,
        travel: null,
        autoDest: null,
        stamina: 100,
        wen: initWen,
        bankWen: 0,
        silver: Math.floor(initWen / 1000),
        lodging: "inn",
        jobId: "auto",
        trainFocus: "auto",
        cartId: "cart_none",
        cargo: {},
        freeMealTick: 0,
        wildForagedTick: 0,
        wildForagedUntilTick: 0,
        seekingLivelihood: false,
        monthDutyDays: 0,
        consecutiveNoDutyMonths: 0,
        busyTick: 0,
        activeOverrideTag: "",
        lastLivingStr: "",
        occupationId: isMinor ? "child" : "vagabond",
        jobSlotId: null,
        jobAbsentDays: 0,
        estates: [],
        prison: null,
        cangue: null,
        cangueDays: 0,
        tattoos: [],
        expelledFactions: [],
        promoteCdTick: 0,
        schemingTargetId: null,
        schemingUntilTick: 0,
        merchantTargetSrc: null,
        heatSpot: null,
        divineForgeCdTick: 0,
        awaitingJailedLeader: false,
        socialCd: {},
        goalUntilTick: 0,
        dyingElderCdTick: 0,
        literacyExp: this.literacyPctToExp(initLitPct),
        fame: 0,
        infamy: 0,
        bounty: 0,
        stance: this.deriveStanceFromHidden(hidden, null),
        factionId: null,
        rank: isMinor ? "少年" : "散人",
        rankLv: -1,
        merit: 0,
        contrib: 0,
        troops: 0,
        intent: isPlayer ? "wealth" : (isMinor ? pick(["martial", "wander", "survive"]) : pick(["martial", "wealth", "social", "wander", "power", "survive"])),
        starveDays: 0,
        weaponId: initW.id,
        weaponName: initW.name,
        weaponBonus: initW.power,
        weaponDur: 100,
        weaponLegacyTag: "",
        tonicUntilTick: 0,
        poxuanCd: {},
        consignBookCd: {},
        omenCd: {},
        sameSectAbuseCnt: 0,
        armorId: initA.id,
        armorName: initA.name,
        armorBonus: initA.def,
        armorDur: 100,
        weaponPoison: null,
        partyLeaderId: null,
        partyMembers: [],
        partyRole: "",
        partyWageWen: 0,
        pregnancy: null,
        birthParentId: null,
        birthParentName: "",
        secretKillerId: null,
        adoptedById: null,
        truthRevealed: false,
        attrs: attrs,
        skills: skills,
        skillExp: skillExp,
        breakAccum: {},
        breakCd: {},
        fameDuelCd: {},
        bookProgress: {},
        teachCd: {},
        wounds: wounds,
        poisons: poisons,
        chronics: [],
        traits: [],
        manuals: [],
        bag: isPlayer ? { hook: 1, torch: 1, salve: 1, wine: 1 } : {},
        hidden: hidden,
        lifeLedger: [],
        relLedger: {},
        mapNotes: isPlayer ? [] : undefined,
        intelLocs: isPlayer ? {} : undefined
      };

      var tier12W = D.WEAPONS.filter(function (w) { return w.tier === 1 || w.tier === 2; });
      var tier3W = D.WEAPONS.filter(function (w) { return w.tier === 3; });
      var midArmors = D.ARMORS.filter(function (a) { return a.tier === 2; });

      // 按预设身份微调后台生态人物（全部同步托底资质，按 tier 选装，杜绝下标错位）
      if (rolePreset === "leader" || rolePreset === "branch_chief") {
        var isHQLead = rolePreset === "leader";
        actor.attrs.str = clamp(actor.attrs.str + 16, 48, 95);
        actor.attrs.wil = clamp(actor.attrs.wil + 18, 52, 95);
        actor.attrs.int = clamp(actor.attrs.int + 16, 55, 95);
        actor.literacyExp = this.literacyPctToExp(isHQLead ? randInt(78, 95) : randInt(52, 72));
        actor.skills.neigong.apt = clamp(actor.skills.neigong.apt + 18, 60, 95);
        this.ensureSkillLvWithAptFloor(actor, "tongyu", randInt(55, 95));
        this.addWen(actor, isHQLead ? randInt(15000, 45000) : randInt(8000, 26000));
        actor.bankWen = isHQLead ? randInt(25000, 80000) : randInt(12000, 40000);
        actor.fame += isHQLead ? randInt(90, 220) : randInt(45, 110);
        this.equipWeapon(actor, isHQLead && tier3W.length ? pick(tier3W) : (tier12W.length ? pick(tier12W) : D.WEAPONS[0]));
        this.equipArmor(actor, isHQLead && midArmors.length ? pick(midArmors) : "a_leather");
      } else if (rolePreset === "elder" || rolePreset === "inspector") {
        actor.attrs.int = clamp(actor.attrs.int + 14, 52, 95);
        actor.literacyExp = this.literacyPctToExp(randInt(68, 88));
        actor.skills.neigong.apt = clamp(actor.skills.neigong.apt + 14, 55, 92);
        this.ensureSkillLvWithAptFloor(actor, "tongyu", randInt(38, 75));
        this.addWen(actor, randInt(8000, 28000));
        actor.bankWen = randInt(10000, 40000);
        actor.fame += randInt(35, 110);
        if (tier12W.length) this.equipWeapon(actor, pick(tier12W));
        this.equipArmor(actor, "a_leather");
      } else if (rolePreset === "doctor" || rolePreset === "grand_doctor") {
        var isGrandDoc = rolePreset === "grand_doctor";
        actor.roleTag = "坐堂名医";
        actor.intent = "wealth";
        actor.jobId = "master_doctor";
        actor.skills.yishu.apt = isGrandDoc ? randInt(82, 98) : randInt(60, 84);
        this.ensureSkillLvWithAptFloor(actor, "yishu", isGrandDoc ? randInt(98, 112) : randInt(52, 78));
        actor.literacyExp = this.literacyPctToExp(isGrandDoc ? randInt(58, 82) : randInt(32, 54));
        actor.hidden.kindness = clamp(actor.hidden.kindness + 18, 45, 95);
        this.addWen(actor, isGrandDoc ? randInt(18000, 42000) : randInt(9000, 22000));
      } else if (rolePreset === "smith" || rolePreset === "grand_smith") {
        var isGrandSmith = rolePreset === "grand_smith";
        actor.roleTag = "铸兵名匠";
        actor.intent = "wealth";
        actor.jobId = "master_smith";
        actor.skills.duanzao.apt = isGrandSmith ? randInt(84, 98) : randInt(60, 84);
        this.ensureSkillLvWithAptFloor(actor, "duanzao", isGrandSmith ? randInt(100, 114) : randInt(52, 80));
        actor.literacyExp = this.literacyPctToExp(isGrandSmith ? randInt(56, 78) : randInt(28, 50));
        if (isGrandSmith) actor.bag.ore = 1;
        this.addWen(actor, isGrandSmith ? randInt(18000, 38000) : randInt(8000, 22000));
      } else if (rolePreset === "seer" || rolePreset === "grand_seer") {
        var isGrandSeer = rolePreset === "grand_seer";
        actor.roleTag = "隐世术士";
        actor.skills.xuanshu.apt = isGrandSeer ? randInt(82, 99) : randInt(60, 85);
        this.ensureSkillLvWithAptFloor(actor, "xuanshu", isGrandSeer ? randInt(96, 110) : randInt(50, 76));
        actor.attrs.int = clamp(actor.attrs.int + 18, 55, 96);
        actor.literacyExp = this.literacyPctToExp(isGrandSeer ? randInt(68, 92) : randInt(42, 66));
        this.addWen(actor, randInt(9000, 28000));
      } else if (rolePreset === "merchant" || rolePreset === "auto_merchant") {
        actor.roleTag = "四方行商";
        actor.rank = "四方行商";
        actor.intent = "wealth";
        actor.jobId = "auto_merchant";
        actor.skills.shangjia.apt = randInt(70, 96);
        this.ensureSkillLvWithAptFloor(actor, "shangjia", randInt(45, 90));
        this.ensureSkillLvWithAptFloor(actor, "koucai", Math.max(actor.skills.koucai.lv, randInt(32, 68)));
        actor.cartId = Math.random() < 0.55 ? "cart_mule" : "cart_barrow";
        this.addWen(actor, randInt(1500, 3200));
        actor.bankWen = randInt(1000, 2800);
      } else if (rolePreset === "charlatan") {
        actor.roleTag = "江湖术医";
        this.ensureSkillLvWithAptFloor(actor, "yishu", randInt(6, 24));
        this.ensureSkillLvWithAptFloor(actor, "xuanshu", randInt(6, 24));
        this.ensureSkillLvWithAptFloor(actor, "koucai", randInt(48, 85));
        actor.hidden.kindness = randInt(15, 45);
      } else if (rolePreset === "child") {
        actor.roleTag = pick(["流民孤童", "市井小童", "药铺学徒"]);
        actor.rank = actor.roleTag;
      } else if (!isPlayer && !isMinor) {
        if (Math.random() < 0.25) {
          var selfCr = this;
          var lowPool = D.MANUALS.filter(function (m) {
            return m.grade >= 7 && !m.evil && (!selfCr.isProtectedLocalSectManual || !selfCr.isProtectedLocalSectManual(m));
          });
          if (lowPool.length) this.acquireManual(actor, pick(lowPool), { initPct: randInt(25, 85) });
        }
        if (Math.random() < 0.45) {
          this.equipMatchingStarterWeapon(actor, 0);
        }
        if (actor.skills.shangjia.lv >= 35 && Math.random() < 0.35) {
          this.addWen(actor, randInt(15000, 60000));
          actor.cartId = "cart_mule";
        }
      }

      actor.stance = this.deriveStanceFromHidden(actor.hidden, null);
      if (LS.Events && LS.Events.refreshResultTraits) {
        LS.Events.refreshResultTraits(actor);
      }
      return actor;
    },

    // 大五五维计算立场总分 (0~100) 并单向映射至五立场（纯外显标签，含 ±2 防抖回滞）
    calcStanceScore: function (h) {
      if (!h) return 50;
      var k = this.clamp(h.kindness !== undefined ? h.kindness : 50, 0, 100);
      var d = this.clamp(h.discipline !== undefined ? h.discipline : 50, 0, 100);
      var e = this.clamp(h.explore !== undefined ? h.explore : 50, 0, 100);
      var n = this.clamp(h.sensitivity !== undefined ? h.sensitivity : 45, 0, 100);
      var s = this.clamp(h.social !== undefined ? h.social : 50, 0, 100);
      return 0.42 * k + 0.28 * d + 0.12 * (100 - e) + 0.10 * (100 - n) + 0.08 * s;
    },

    deriveStanceFromHidden: function (h, prevStance) {
      var sc = this.calcStanceScore(h);
      if (typeof prevStance === "string" && prevStance) {
        if (prevStance === "刚正" && sc >= 62) return "刚正";
        if (prevStance === "仁厚" && sc >= 53 && sc < 66) return "仁厚";
        if (prevStance === "中庸" && sc >= 44 && sc < 57) return "中庸";
        if (prevStance === "叛逆" && sc >= 35 && sc < 48) return "叛逆";
        if (prevStance === "唯我" && sc < 39) return "唯我";
      }
      if (sc >= 64) return "刚正";
      if (sc >= 55) return "仁厚";
      if (sc >= 46) return "中庸";
      if (sc >= 37) return "叛逆";
      return "唯我";
    },

    applyDampedTraitDrift: function (curVal, delta) {
      var v = this.clamp(curVal !== undefined ? curVal : 50, 0, 100);
      var d = Number(delta) || 0;
      if (d === 0) return v;
      if ((v - 50) * d > 0) {
        var dist = (v - 50) / 55;
        var damp = this.clamp(1 - dist * dist * 0.65, 0.25, 1.0);
        var scaled = d * damp;
        var absS = Math.abs(scaled);
        var whole = Math.floor(absS);
        var frac = absS - whole;
        var step = whole + (Math.random() < frac ? 1 : 0);
        d = d > 0 ? step : -step;
      }
      return this.clamp(v + d, 0, 100);
    },

    recordLife: function (actor, text, drift, isMajor) {
      if (!actor || !actor.alive) return;
      var clamp = this.clamp;
      var s = this.current;
      var dateStr = this.formatDate(s);

      if (drift) {
        var h = actor.hidden;
        if (drift.explore) h.explore = this.applyDampedTraitDrift(h.explore, drift.explore);
        if (drift.discipline) h.discipline = this.applyDampedTraitDrift(h.discipline, drift.discipline);
        if (drift.social) h.social = this.applyDampedTraitDrift(h.social, drift.social);
        if (drift.kindness) h.kindness = this.applyDampedTraitDrift(h.kindness, drift.kindness);
        if (drift.sensitivity) h.sensitivity = this.applyDampedTraitDrift(h.sensitivity, drift.sensitivity);
        if (drift.luck) h.luck = clamp(h.luck + drift.luck, 1, 100);
        if (drift.karma) h.karma = clamp(h.karma + drift.karma, 0, 200);

        var nextStance = this.deriveStanceFromHidden(h, actor.stance);
        if (nextStance !== actor.stance) {
          var oldStance = actor.stance;
          actor.stance = nextStance;
          var flipMsg = "历经世事磨砺，心性暗移，表层立场由【" + oldStance + "】翻面为【" + nextStance + "】";
          actor.lifeLedger.unshift({ tick: s ? s.tick : 1, date: dateStr, text: flipMsg, major: true });
          if (actor.isPlayer) {
            this.addLog("important", "【立场翻面】你" + flipMsg + "！");
          }
        }
      }

      if (text) {
        actor.lifeLedger.unshift({
          tick: s ? s.tick : 1,
          date: dateStr,
          text: text,
          major: !!isMajor
        });
        var cap = actor.isPlayer ? 120 : 28;
        if (actor.lifeLedger.length > cap) {
          var kept = [];
          for (var i = 0; i < actor.lifeLedger.length; i++) {
            if (kept.length < cap || (actor.isPlayer && actor.lifeLedger[i].major && kept.length < 180)) {
              kept.push(actor.lifeLedger[i]);
            }
          }
          actor.lifeLedger = kept;
        }
      }
    },

    // v2.1.4 只读查询关系不污染 relLedger，并补充 lastTick/met/note 默认字段
    getRel: function (actor, targetId, targetName) {
      if (actor && actor.relLedger && actor.relLedger[targetId]) {
        if (targetName) actor.relLedger[targetId].name = targetName;
        return actor.relLedger[targetId];
      }
      return {
        id: targetId,
        name: targetName || "无名氏",
        favor: 0,
        hatred: 0,
        fear: 0,
        grace: 0,
        title: "",
        lastTick: 0,
        met: 0,
        note: "",
        loc: null
      };
    },

    ensureRel: function (actor, targetId, targetName) {
      if (!actor.relLedger) actor.relLedger = {};
      var curTick = (this.current && this.current.tick) ? this.current.tick : 1;
      if (!actor.relLedger[targetId]) {
        actor.relLedger[targetId] = {
          id: targetId,
          name: targetName || "无名氏",
          favor: 0,
          hatred: 0,
          fear: 0,
          grace: 0,
          title: "",
          lastTick: curTick,
          met: 0,
          note: "",
          loc: null
        };
      } else if (targetName) {
        actor.relLedger[targetId].name = targetName;
      }
      return actor.relLedger[targetId];
    },

    updateRelNote: function (r, noteStr, forceHigh) {
      if (!r || !noteStr) return;
      var clean = String(noteStr).slice(0, 18);
      var staleFeudNote = ((r.hatred || 0) === 0 && (r.favor || 0) > 0 && /交恶|深隙|结怨|芥蒂/.test(r.note || ""));
      if (!r.note || forceHigh || staleFeudNote) {
        r.note = clean;
        return;
      }
      var heavyRe = /救命|代赎|劫狱|血仇|杀父|死仇|叛徒|结义|白首|拜师|授徒|师徒|伴侣|同门|赐兵|赐甲|传功|赠药|接济|因果/;
      if (!heavyRe.test(r.note) || heavyRe.test(clean)) {
        r.note = clean;
      }
    },

    // v2.1.4 泛交 ~28 软上限阻尼 + 活跃照面 lastTick/met 记录 + 结缘印记自动演进
    adjustRel: function (actor, target, delta, newTitle, opts) {
      if (!actor || !target || actor.id === target.id) return;
      var clamp = this.clamp;
      var s = this.current;
      var curTick = (s && s.tick) ? s.tick : 1;
      var r = this.ensureRel(actor, target.id, target.name);
      var emo = (s && s.tick > 1 && actor.hidden)
        ? (0.65 + 0.70 * (clamp(actor.hidden.sensitivity !== undefined ? actor.hidden.sensitivity : 45, 0, 100) / 100))
        : 1.0;

      if (!(opts && opts.noTouch)) {
        r.lastTick = curTick;
        r.met = clamp((r.met || 0) + 1, 1, 20);
        if (actor.isPlayer && actor.x === target.x && actor.y === target.y && actor.z === target.z && !target.prison) {
          r.loc = [target.x, target.y, target.z];
        }
      }

      if (delta && delta.favor) {
        var rawFav = delta.favor;
        if (opts && opts.casual && rawFav > 0) {
          var curF = r.favor || 0;
          if (curF >= 28) {
            rawFav = 0;
          } else if (curF >= 20) {
            rawFav = Math.max(1, Math.round(rawFav * 0.45));
          }
        }
        if (rawFav !== 0) {
          var fAdj = Math.round(rawFav * emo);
          if (fAdj === 0) fAdj = rawFav > 0 ? 1 : -1;
          if (opts && opts.casual && rawFav > 0 && (r.favor || 0) < 28) {
            r.favor = clamp(Math.min(29, (r.favor || 0) + fAdj), -100, 100);
          } else {
            r.favor = clamp((r.favor || 0) + fAdj, -100, 100);
          }
        }
      }
      if (delta && delta.hatred) {
        var hAdj = Math.round(delta.hatred * (delta.hatred > 0 ? emo : (1 / Math.max(0.7, emo))));
        if (hAdj === 0) hAdj = delta.hatred > 0 ? 1 : -1;
        r.hatred = clamp((r.hatred || 0) + hAdj, 0, 150);
      }
      if (delta && delta.fear) r.fear = clamp((r.fear || 0) + delta.fear, 0, 100);
      if (delta && delta.grace) r.grace = clamp((r.grace || 0) + delta.grace, 0, 100);
      if (newTitle) r.title = newTitle;
      if (!r.title && r.hatred >= 65) r.title = "死仇";
      else if (r.title === "死仇" && r.hatred < 30) r.title = "";

      if (opts && opts.note) {
        this.updateRelNote(r, opts.note, !!(opts.heavyNote || newTitle || (delta && (delta.grace >= 8 || delta.hatred >= 25))));
      } else if (newTitle) {
        this.updateRelNote(r, "结下「" + newTitle + "」因果", true);
      } else if (delta && curTick > 1) {
        if (delta.grace >= 10) this.updateRelNote(r, "曾蒙仗义施援之恩", true);
        else if (delta.hatred >= 30) this.updateRelNote(r, "江湖交恶结下深隙", true);
        else if (!r.note && delta.favor >= 8) this.updateRelNote(r, "市井论交渐生好感", false);
        else if (!r.note && delta.favor > 0) this.updateRelNote(r, "萍水照面点头之交", false);
      }

      if ((r.favor || 0) === 0 && (r.hatred || 0) === 0 && (r.fear || 0) === 0 && (r.grace || 0) === 0 && !r.title) {
        delete actor.relLedger[target.id];
      }
    },

    calcBreakthroughProb: function (actor, skillId, contextMode) {
      if (!actor || !actor.skills || !actor.skills[skillId]) {
        return { prob: 0, accumMult: 1, baseP: 0, guideM: 1, foundM: 1, mindM: 1, ctxM: 1, req: 100 };
      }
      var sk = actor.skills[skillId];
      var gateLv = sk.lv || 30;
      var isMartial = LS.Data.MARTIAL_ALL_SKILLS.indexOf(skillId) !== -1;
      var baseMap = { 30: 0.36, 60: 0.22, 95: 0.12, 130: 0.065, 170: 0.035 };
      var baseP = baseMap[gateLv] || 0.15;

      var guideM = 1.0;
      if (isMartial) {
        var gInfo = this.getBestManualGuideInfo(actor, skillId);
        var gap = gInfo.guideLv - gateLv;
        guideM = gap >= 0
          ? this.clamp(1.0 + gap * 0.012, 1.0, 1.50)
          : this.clamp(Math.pow(0.5, Math.abs(gap) / 14), 0.04, 1.0);
      } else {
        var litMap = { 30: 10, 60: 24, 95: 40, 130: 58, 170: 78 };
        var litGap = this.getLiteracyPct(actor) - (litMap[gateLv] || 20);
        guideM = litGap >= 0
          ? this.clamp(1.0 + litGap * 0.01, 1.0, 1.45)
          : this.clamp(Math.pow(0.5, Math.abs(litGap) / 12), 0.08, 1.0);
      }

      var foundM = 1.0;
      if (isMartial && skillId !== "neigong") {
        var targetQi = Math.round((gateLv - 15) * 0.68);
        var ngLv = (actor.skills.neigong && actor.skills.neigong.lv) || 0;
        foundM = ngLv >= targetQi
          ? this.clamp(1.0 + (ngLv - targetQi) * 0.008, 1.0, 1.35)
          : this.clamp(Math.pow(0.5, (targetQi - ngLv) / 14), 0.12, 1.0);
      } else {
        foundM = this.clamp(0.75 + ((sk.apt || 40) / 100) * 0.55, 0.72, 1.30);
      }

      var at = actor.attrs || {};
      var disc = (actor.hidden && actor.hidden.discipline !== undefined) ? actor.hidden.discipline : 50;
      var mindM = this.clamp(0.72 + ((at.int || 40) / 100) * 0.34 + ((at.wil || 40) / 100) * 0.24 + (disc / 100) * 0.14, 0.75, 1.45);
      var ctxM = contextMode === "lethal_duel"
        ? 2.60
        : (contextMode === "master_guide" ? 2.25 : ((contextMode === "strong_spar" || contextMode === "craft_masterwork") ? 1.55 : 1.0));
      var req = this.getSkillExpReq(gateLv);
      var accum = (actor.breakAccum && actor.breakAccum[skillId]) || 0;
      var accumMult = 1.0 + Math.min(1.50, accum / Math.max(1, req));
      var prob = this.clamp(baseP * guideM * foundM * mindM * ctxM * accumMult, 0.008, 0.92);

      return {
        prob: prob,
        accumMult: accumMult,
        baseP: baseP,
        guideM: guideM,
        foundM: foundM,
        mindM: mindM,
        ctxM: ctxM,
        req: req
      };
    },

    trySkillBreakthrough: function (actor, skillId, contextMode, opts) {
      if (!this.isAtBreakGate(actor, skillId)) return { ok: false, notAtGate: true };
      var sk = actor.skills[skillId];
      var gateLv = sk.lv;
      var s = this.current;
      var tick = s ? s.tick : 1;
      if (!actor.breakCd) actor.breakCd = {};

      if (contextMode === "seclusion" || contextMode === "craft_practice") {
        if ((actor.breakCd[skillId] || 0) > tick) {
          if (actor.isPlayer && !(opts && opts.silentFail)) {
            this.addLog("normal", "【调息待冲】前次冲击「" + LS.Data.getSkillName(skillId) + "」玄关余劲未平，尚需调息 " + (actor.breakCd[skillId] - tick) + " 日方可再冲。");
          }
          return { ok: false, onCd: true };
        }
        if (contextMode === "seclusion") {
          if ((actor.stamina || 0) < 15) {
            if (actor.isPlayer && !(opts && opts.silentFail)) {
              this.addLog("normal", "精力不足（闭关冲阶需体力 ≥ 15）。");
            }
            return { ok: false, lowStam: true };
          }
          actor.stamina = Math.max(0, actor.stamina - 14);
        }
        actor.breakCd[skillId] = tick + 4;
      }

      var info = this.calcBreakthroughProb(actor, skillId, contextMode);
      var ok = Math.random() < info.prob;
      var pctTag = "[破阶率 " + Math.max(1, Math.round(info.prob * 100)) + "% · " + (ok ? "成" : "败") + "]";

      if (ok) {
        sk.lv = Math.min(this.getEffectiveSkillCap(actor, skillId), gateLv + 1);
        actor.skillExp[skillId] = 0;
        if (actor.breakAccum) delete actor.breakAccum[skillId];
        if (actor.breakCd) delete actor.breakCd[skillId];

        var newTierLabel = this.getSkillTierLabel(skillId, sk.lv);
        var fameAdd = gateLv >= 170 ? 55 : (gateLv >= 130 ? 30 : (gateLv >= 95 ? 15 : (gateLv >= 60 ? 5 : 0)));
        if (fameAdd > 0) actor.fame = (actor.fame || 0) + fameAdd;
        if (s && s.auditStats) s.auditStats.tierBreakthroughs = (s.auditStats.tierBreakthroughs || 0) + 1;

        if (gateLv >= 95 || (actor.isPlayer && gateLv >= 60)) {
          this.recordLife(
            actor,
            "「" + LS.Data.getSkillName(skillId) + "」冲破瓶颈迈入【" + newTierLabel + "】之境（" + sk.lv + "级）",
            gateLv >= 95 ? { discipline: 2 } : null,
            gateLv >= 95
          );
        }
        if (actor.isPlayer) {
          var ctxDesc = contextMode === "lethal_duel"
            ? "生死搏杀间勘破玄关，"
            : (contextMode === "master_guide" ? "蒙前辈拆解关窍，" : (contextMode === "strong_spar" ? "强敌拆招印证之下灵台顿明，" : ""));
          this.addLog(
            "important",
            "【破阶晋境】" + ctxDesc + "你的「" + LS.Data.getSkillName(skillId) + "」一举冲破 " + gateLv +
            " 级关隘，正式踏入【" + newTierLabel + "】（升至 " + sk.lv + " 级" + (fameAdd > 0 ? (" · 声望 +" + fameAdd) : "") + "）！",
            pctTag
          );
        }
        return { ok: true, prob: info.prob, newLv: sk.lv, tierLabel: newTierLabel };
      }

      var backlashNote = "";
      if (contextMode === "seclusion" && gateLv >= 95 && info.foundM < 0.60 && Math.random() < 0.24) {
        actor.wounds.torso.int = this.clamp(actor.wounds.torso.int + 7, 0, 110);
        actor.poisons.stagnant = this.clamp((actor.poisons.stagnant || 0) + 5, 0, 100);
        backlashNote = "，且因内功根基虚浮引动真气逆乱（躯干内伤+7/郁毒+5）";
      }
      if (actor.isPlayer && !(opts && opts.silentFail)) {
        var lackHint = info.guideM < 0.65
          ? "（所参秘籍/文理品阶尚浅，难窥高阶堂奥）"
          : (info.foundM < 0.65 ? "（内功根基尚浅，真气难继）" : "（火候尚差一线，溢出经验正按20%化为破境积淀）");
        this.addLog(
          backlashNote ? "combat" : "normal",
          "【冲阶未果】你凝神冲击「" + LS.Data.getSkillName(skillId) + "」" + gateLv + " 级玄关未能功成" + backlashNote + lackHint + "。",
          pctTag
        );
      }
      return { ok: false, prob: info.prob };
    },

    // v2.1.5 经验注入：逢 [30, 60, 95, 130, 170] 关口满槽停驻待破阶，溢出经验按 20% 转化为下次冲关成功率积淀
    gainSkillExp: function (actor, skillId, rawExp, opts) {
      if (!actor || !actor.skills || !actor.skills[skillId] || rawExp <= 0) {
        return { expAdded: 0, lvGained: 0, capped: false, atGate: false, accumAdded: 0, brokeThrough: false };
      }
      var sk = actor.skills[skillId];
      var cap = this.getEffectiveSkillCap(actor, skillId);
      if (sk.lv >= cap) return { expAdded: 0, lvGained: 0, capped: true, atGate: false, accumAdded: 0, brokeThrough: false };
      if (!actor.skillExp) actor.skillExp = {};
      if (!actor.breakAccum) actor.breakAccum = {};

      var curveMult = 1.0;
      if (!(opts && opts.preCurved)) {
        if (actor.hidden.curve === "early") {
          curveMult = actor.age < 24 ? 1.20 : (actor.age > 38 ? 0.85 : 1.0);
        } else if (actor.hidden.curve === "late") {
          curveMult = actor.age < 24 ? 0.82 : (actor.age > 32 ? 1.25 : 1.05);
        } else {
          curveMult = actor.age >= 45 ? 0.92 : 1.0;
        }
      }

      var expAdded = Math.max(1, Math.round(rawExp * curveMult));
      var remExp = expAdded;
      var lvGained = 0;
      var accumAdded = 0;
      var brokeThrough = false;
      var gates = LS.Data.SKILL_TIER_GATES || [30, 60, 95, 130, 170];

      while (sk.lv < cap && remExp > 0) {
        var req = this.getSkillExpReq(sk.lv);
        var curE = actor.skillExp[skillId] || 0;
        var isGateLv = gates.indexOf(sk.lv) !== -1;

        if (isGateLv) {
          if (curE + remExp >= req) {
            var overflow = (curE + remExp) - req;
            actor.skillExp[skillId] = req;
            remExp = 0;
            if (overflow > 0) {
              var addAcc = Math.max(1, Math.round(overflow * 0.20));
              actor.breakAccum[skillId] = Math.min(req * 2, (actor.breakAccum[skillId] || 0) + addAcc);
              accumAdded += addAcc;
            }
            break;
          } else {
            actor.skillExp[skillId] = curE + remExp;
            remExp = 0;
            break;
          }
        } else {
          if (curE + remExp >= req) {
            remExp = (curE + remExp) - req;
            actor.skillExp[skillId] = 0;
            sk.lv += 1;
            lvGained += 1;
          } else {
            actor.skillExp[skillId] = curE + remExp;
            remExp = 0;
            break;
          }
        }
      }

      if (sk.lv >= cap) {
        actor.skillExp[skillId] = 0;
        delete actor.breakAccum[skillId];
      }

      var atGateNow = this.isAtBreakGate(actor, skillId);
      if (atGateNow && LS.Data.MARTIAL_ALL_SKILLS.indexOf(skillId) === -1 && !(opts && opts.noAutoCraftBreak)) {
        var sCur = this.current;
        var tickNow = sCur ? sCur.tick : 1;
        if (!actor.breakCd || (actor.breakCd[skillId] || 0) <= tickNow) {
          var bRes = this.trySkillBreakthrough(actor, skillId, (opts && opts.breakContext) || "craft_practice", { silentFail: true });
          if (bRes && bRes.ok) {
            lvGained += 1;
            brokeThrough = true;
            atGateNow = false;
          }
        }
      }

      return {
        expAdded: expAdded,
        lvGained: lvGained,
        capped: sk.lv >= cap,
        atGate: atGateNow,
        accumAdded: accumAdded,
        brokeThrough: brokeThrough
      };
    },

    gainSkill: function (actor, skillId, baseGain, breakCtx) {
      var sk = actor && actor.skills ? actor.skills[skillId] : null;
      if (!sk) return 0;
      var units = Math.max(0.5, Number(baseGain) || 1);
      var expVal = this.calcMultipliedSkillExp(actor, skillId, 5.5 * units, { focusMult: 1.0, stepMult: 1 });
      var res = this.gainSkillExp(actor, skillId, expVal, { breakContext: breakCtx || "craft_practice" });
      return res.lvGained;
    },

    learnManual: function (actor, manualObj, isFragment) {
      if (!manualObj) return { added: false, gain: 0, label: "" };
      return this.acquireManual(actor, manualObj, { initPct: isFragment ? 10 : 0 });
    },

    // 自动拼装死后《本纪》
    generateBiography: function (actor, cause) {
      var D = LS.Data;
      var s = this.current;
      var fac = this.getFaction(actor.factionId);
      var bestSkillId = "quanzhang";
      var bestLv = -1;
      D.SKILL_GROUPS.forEach(function (g) {
        g.items.forEach(function (it) {
          if (actor.skills[it.id].lv > bestLv) {
            bestLv = actor.skills[it.id].lv;
            bestSkillId = it.id;
          }
        });
      });

      var traitBios = [];
      D.RESULT_TRAITS.forEach(function (rt) {
        if (actor.traits.indexOf(rt.name) !== -1) traitBios.push(rt.bio);
      });

      var relNotes = [];
      Object.keys(actor.relLedger).forEach(function (rid) {
        var r = actor.relLedger[rid];
        if (r.title) relNotes.push("与【" + r.name + "】结为" + r.title);
        else if (r.hatred >= 60) relNotes.push("与【" + r.name + "】结下血海深仇");
        else if (r.favor >= 65) relNotes.push("与【" + r.name + "】引为莫逆之交");
      });

      var majorDeeds = actor.lifeLedger
        .filter(function (e) { return e.major; })
        .slice(0, 6)
        .reverse()
        .map(function (e) { return e.date + "，" + e.text; });

      var p1 = "【" + actor.name + "】者，出身微末，本为乱世" + actor.origin + "。十六岁踏足红尘，秉持「" + actor.stance + "」之风。" +
        (fac ? ("生前曾入【" + fac.name + "】，官居/位列「" + actor.rank + "」。") : "一生未受宗门庙堂羁绊，以布衣散人行于天地。");
      var p2 = "其人尤擅「" + D.getSkillName(bestSkillId) + "」（造诣 " + bestLv + "）" +
        (actor.manuals.length ? ("，兼修《" + actor.manuals.slice(0, 3).join("》《") + "》") : "") +
        "。" + (traitBios.length ? ("时人观其一生：" + traitBios.join("，") + "。") : "平生行事低调内敛，未显奇癖。") +
        "声望达 " + actor.fame + "，恶名累 " + actor.infamy + "。";
      var p3 = majorDeeds.length
        ? ("稽其生平要事：" + majorDeeds.join("；") + "。")
        : "生平多在市井山野间奔波求存，随波逐流于烽火乱世。";
      var p4 = (relNotes.length ? ("人际恩怨：" + relNotes.slice(0, 4).join("，") + "。") : "") +
        this.formatDate(s) + "，因「" + cause + "」殒命于坐标 (" + actor.x + ", " + actor.y + ", " + actor.z + ")，享年 " + actor.age + " 岁。后人敛其遗物，立无主孤冢于荒烟之中。";

      return [p1, p2, p3, p4].join("\n\n");
    },

    // 统一死亡与立冢逻辑（v2.1.4 支持秘密刺杀解耦当街 killer 误传并准确计入命案统计）
    killActor: function (actor, cause, killer, opts) {
      if (!actor || !actor.alive) return null;
      var randInt = this.randInt;
      var clamp = this.clamp;
      var s = this.current;

      var fullCause = cause || "横死乱世";
      if (killer && killer.alive) {
        var relKA = this.getRel(killer, actor.id, actor.name);
        if ((relKA.hatred || 0) >= 55 && fullCause.indexOf("仇") === -1 && fullCause.indexOf("怨") === -1) {
          fullCause = "旧怨血仇难解，" + fullCause;
        }
      }

      actor.alive = false;
      actor.travel = null;
      actor.seekingLivelihood = false;
      actor.activeOverrideTag = "";
      actor.heatSpot = null;
      actor.cangue = null;
      actor.cangueDays = 0;
      actor.schemingTargetId = null;
      actor.schemingUntilTick = 0;
      actor.cargo = {};

      if (s && actor.isPlayer && actor.weaponId && actor.weaponId !== "w_dagger" && (actor.weaponBonus || 0) >= 18 && !actor.weaponLegacyTag) {
        actor.weaponLegacyTag = "第" + (s.gen || 1) + "世【" + actor.name + "】遗兵";
      }
      var dyingLegacyTag = (actor.weaponId && actor.weaponId !== "w_dagger") ? (actor.weaponLegacyTag || "") : "";

      if (actor.prison) {
        var deadSeized = actor.prison.seizedItems || [];
        if (s && deadSeized.length > 0) {
          if (!Array.isArray(s.seizedMarketPool)) s.seizedMarketPool = [];
          var govF = this.getFaction("gov_luozhou");
          var govL = govF && govF.leaderId ? this.findActor(govF.leaderId) : null;
          deadSeized.forEach(function (sit) {
            if ((sit.kind === "weapon" && (sit.bonus || 0) >= 10) ||
                (sit.kind === "armor" && (sit.bonus || 0) >= 9) ||
                sit.kind === "manual_copy") {
              var lKind = sit.kind === "manual_copy" ? "manual" : sit.kind;
              var deadM = lKind === "manual" ? LS.Data.getManualMeta(sit.id) : null;
              var isEvilDeadM = !!(deadM && deadM.evil);
              var bPrice = lKind === "weapon"
                ? Math.max(LS.Data.getWeaponMeta(sit.id).price, (sit.bonus || 10) * 650)
                : (lKind === "armor" ? Math.max(LS.Data.getArmorMeta(sit.id).price, (sit.bonus || 9) * 600) : (sit.price || 14000));
              var stW = Math.max(1000, Math.round(bPrice * 0.55));
              s.seizedMarketPool.push({
                id: "lot_dead_" + s.tick + "_" + randInt(100, 999),
                kind: lKind,
                refId: sit.id,
                bonus: sit.bonus,
                customName: sit.name,
                legacyTag: sit.legacyTag || "",
                isBlackOnly: isEvilDeadM,
                name: (isEvilDeadM ? "暗拍秘赃【" : "充公遗物【") + sit.name + (sit.bonus ? ("(+" + sit.bonus + ")") : "") + "】",
                originDesc: isEvilDeadM
                  ? ("州狱亡故囚徒【" + actor.name + "】遗留之违禁邪谱，遭狱吏私下倒卖流入黑市")
                  : ("洛州州狱亡故囚徒【" + actor.name + "】留于证物房之无主遗物"),
                startWen: stW,
                bidWen: stW,
                stepWen: Math.max(250, Math.round(stW * 0.15)),
                bidderId: null,
                bidderName: "暂无举牌",
                sellerId: govL ? govL.id : null,
                sellerName: isEvilDeadM ? "州狱暗桩" : "洛州官牙"
              });
            }
          });
        }
        actor.prison = null;
      }

      if (killer && killer.alive) {
        killer.hidden.karma = clamp(killer.hidden.karma + 12, 0, 200);
        this.recordLife(killer, "手刃【" + actor.name + "】", { kindness: -6, sensitivity: 4, karma: 10 }, true);
      }

      this.recordLife(actor, "因「" + fullCause + "」身死道消", null, true);
      var bio = this.generateBiography(actor, fullCause);

      var grave = null;
      this.syncMoney(actor);
      var totalLeaveWen = actor.wen + (actor.bankWen || 0);

      var partyAll = this.getPartyMembers(actor, true).filter(function (m) { return m.id !== actor.id && m.alive; });
      var partyOnSite = partyAll.filter(function (m) {
        return !m.prison && m.x === actor.x && m.y === actor.y && m.z === actor.z;
      });
      if (actor.partyLeaderId) this.leaveParty(actor);
      if (actor.partyMembers && actor.partyMembers.length) {
        var selfRef = this;
        actor.partyMembers.slice().forEach(function (cid) {
          var cm = selfRef.findActor(cid);
          if (cm) cm.partyLeaderId = null;
        });
        actor.partyMembers = [];
      }

      if (killer && killer.alive && partyAll.length > 0) {
        partyAll.forEach(function (pm) {
          LS.State.adjustRel(pm, killer, { hatred: 75, favor: -60 }, "血仇");
        });
      }

      var inheritedBy = null;
      if (partyOnSite.length > 0) {
        inheritedBy = partyOnSite[0];
        if (totalLeaveWen > 0) this.addWen(inheritedBy, totalLeaveWen);
        if (actor.manuals && actor.manuals.length) {
          actor.manuals.forEach(function (mName) {
            var meta = LS.Data.getManualMeta(mName);
            if (meta) LS.State.acquireManual(inheritedBy, meta);
          });
        }
        if (actor.weaponId && actor.weaponId !== "w_dagger") {
          this.tryAutoEquipWeapon(inheritedBy, actor.weaponId, actor.weaponName, actor.weaponBonus, { sellIfUnfit: true, legacyTag: dyingLegacyTag });
        }
        if (actor.bag) {
          Object.keys(actor.bag).forEach(function (iid) {
            if (actor.bag[iid] > 0) LS.State.addItem(inheritedBy, iid, actor.bag[iid]);
          });
        }
        actor.wen = 0; actor.bankWen = 0; actor.silver = 0;
        this.recordLife(inheritedBy, "收敛同道【" + actor.name + "】遗骨与全部遗物", { kindness: 2 }, true);
        if (actor.isPlayer || inheritedBy.isPlayer) {
          this.addLog("important", "【同道承遗】【" + actor.name + "】身陨，随身银钱、秘籍与兵甲尽由在场同道【" + inheritedBy.name + "】现场收敛承继！");
        }
      }

      if (LS.Industry && LS.Industry.transferEstatesOnDeath) {
        LS.Industry.transferEstatesOnDeath(actor, inheritedBy);
      }
      if (s && ((killer && killer.alive) || (opts && opts.countKillStat)) && s.auditStats) {
        s.auditStats.totalKills = (s.auditStats.totalKills || 0) + 1;
        var kTer = (LS.World && LS.World.getTerrainAt) ? LS.World.getTerrainAt(actor.x, actor.y, actor.z) : null;
        if (kTer && kTer.hasMarket && actor.z === 0) {
          s.auditStats.townKills = (s.auditStats.townKills || 0) + 1;
        } else {
          s.auditStats.wildKills = (s.auditStats.wildKills || 0) + 1;
        }
      }

      var bestCombat = "quanzhang";
      var bestVal = 0;
      LS.Data.COMBAT_SKILLS.forEach(function (cid) {
        if (actor.skills[cid].lv > bestVal) {
          bestVal = actor.skills[cid].lv;
          bestCombat = cid;
        }
      });
      var woundPenPre = (LS.Combat && LS.Combat.calcWoundPoisonPenalty) ? LS.Combat.calcWoundPoisonPenalty(actor) : 0;
      var actorPower = (LS.Combat ? LS.Combat.calcPower(actor) : 30) + woundPenPre;
      var worth = Math.floor(totalLeaveWen / 250) + (actor.manuals ? actor.manuals.length * 42 : 0) + (actor.fame || 0) + ((actor.weaponBonus || 0) >= 10 ? 60 : 0);
      if ((!inheritedBy && !this.isChild(actor) && (actor.isPlayer || bestVal >= 32 || actorPower >= 88 || worth >= 115 || totalLeaveWen >= 450 || (actor.rankLv || 0) >= 1)) || actor.isPlayer) {

        var keepWeapon = !inheritedBy && actor.weaponId && actor.weaponId !== "w_dagger" && (actor.weaponBonus || 0) > 4;
        var resolvedWName = keepWeapon ? (actor.weaponName || LS.Data.getWeaponMeta(actor.weaponId).name) : "";
        var graveManuals = [];
        if (!inheritedBy && Array.isArray(actor.manuals) && actor.manuals.length) {
          graveManuals = actor.manuals.slice().sort(function (ma, mb) {
            var ga = LS.Data.getManualMeta(String(ma || "").replace("·残篇", ""));
            var gb = LS.Data.getManualMeta(String(mb || "").replace("·残篇", ""));
            return ((ga ? ga.grade : 9) - (gb ? gb.grade : 9));
          }).slice(0, 3);
        }

        grave = {
          id: "grave_" + s.tick + "_" + randInt(100, 999),
          tick: s.tick,
          ownerId: actor.id,
          name: actor.name,
          origin: actor.origin,
          isPlayerGen: actor.isPlayer ? s.gen : 0,
          age: actor.age,
          stance: actor.stance,
          x: actor.x,
          y: actor.y,
          z: actor.isPlayer ? actor.z : -1,
          isDungeon: !actor.isPlayer,
          depth: 0,
          maxDepth: 3,
          deathDate: this.formatDate(s),
          cause: fullCause,
          wen: inheritedBy ? 0 : Math.max(0, totalLeaveWen),
          silver: inheritedBy ? 0 : Math.floor(totalLeaveWen / 1000),
          manuals: graveManuals,
          bag: inheritedBy ? {} : JSON.parse(JSON.stringify(actor.bag || {})),
          weaponId: keepWeapon ? actor.weaponId : "w_dagger",
          weaponName: resolvedWName,
          weaponBonus: keepWeapon ? (actor.weaponBonus || 0) : 0,
          weaponLegacyTag: keepWeapon ? dyingLegacyTag : "",
          echoSkill: bestCombat,
          echoGain: Math.max(2, Math.round(bestVal * 0.15)),
          bio: bio,
          looted: !!inheritedBy,
          lootedBy: inheritedBy ? inheritedBy.name : "",
          lootedById: inheritedBy ? inheritedBy.id : null
        };
        s.graves.unshift(grave);
        while (s.graves.length > 35) {
          var evIdx = -1;
          for (var gi = s.graves.length - 1; gi >= 0; gi--) {
            if (s.graves[gi].looted && !s.graves[gi].isPlayerGen) { evIdx = gi; break; }
          }
          if (evIdx === -1) {
            for (var gj = s.graves.length - 1; gj >= 0; gj--) {
              if (!s.graves[gj].isPlayerGen && !s.graves[gj].isDungeon) { evIdx = gj; break; }
            }
          }
          if (evIdx === -1 && s.graves.length > 44) {
            for (var gk = s.graves.length - 1; gk >= 0; gk--) {
              if (!s.graves[gk].isPlayerGen) { evIdx = gk; break; }
            }
          }
          if (evIdx === -1) break;
          var evicted = s.graves.splice(evIdx, 1)[0];
          if (evicted && evicted.isDungeon && s.nodes) {
            var evNode = s.nodes[evicted.x + "," + evicted.y + ",-1"];
            if (evNode && evNode.tombDungeonId === evicted.id) delete evNode.tombDungeonId;
          }
        }
        if (grave.isDungeon && LS.World && LS.World.getSparseNode) {
          var subNd = LS.World.getSparseNode(grave.x, grave.y, -1, true);
          subNd.tombDungeonId = grave.id;
        }
        actor.wen = 0;
        actor.bankWen = 0;
        actor.silver = 0;
      }

      if (killer && killer.alive && !(actor.bounty >= 3)) {
        var myRelK = this.getRel(killer, actor.id, actor.name);
        var isCourtKiller = (killer.factionId === "gov_luozhou");
        var isOutlawVictim = (actor.factionId === "sect_xuehou" || actor.factionId === "sect_jieqing" ||
          (actor.infamy || 0) >= 24 || (actor.hidden && (actor.hidden.karma || 0) >= 45));
        if (!(isCourtKiller && isOutlawVictim)) {
          var witnesses = s ? ([s.player].concat(s.npcs || [])).filter(function (w) {
            return w && w.alive && w.id !== killer.id && w.id !== actor.id &&
              w.partyLeaderId !== killer.id && killer.partyLeaderId !== w.id &&
              w.x === actor.x && w.y === actor.y && w.z === actor.z;
          }) : [];
          var kSurfT = (LS.World && LS.World.getTerrainAt) ? LS.World.getTerrainAt(actor.x, actor.y, actor.z) : null;
          var inPublicTown = (actor.z === 0 && ((actor.x === 0 && actor.y === 0) || !!(kSurfT && kSurfT.hasMarket)));
          if (witnesses.length > 0 || inPublicTown) {
            var isVengeanceKill = (myRelK.hatred || 0) >= 50;
            if (isCourtKiller && !isVengeanceKill && LS.World && LS.World.enforceSectDiscipline) {
              LS.World.enforceSectDiscipline(killer, "知法犯法无故滥杀【" + actor.name + "】", 3, true);
            }
            if (killer.factionId !== "gov_luozhou") {
              var rawBounty = actor.rankLv >= 3 ? randInt(16, 45) : (actor.factionId ? randInt(9, 22) : randInt(6, 14));
              var bountyAdd = isVengeanceKill ? Math.max(6, Math.round(rawBounty * 0.65)) : rawBounty;
              killer.bounty = clamp((killer.bounty || 0) + bountyAdd, 0, 200);
            }
            if (LS.World && LS.World.markHeatSpot) {
              LS.World.markHeatSpot(killer, actor.x, actor.y, actor.z, 24, 2);
            }
            if (LS.World && LS.World.getSparseNode) {
              var crimeNd = LS.World.getSparseNode(actor.x, actor.y, 0, false);
              if (crimeNd && crimeNd.security !== undefined) {
                crimeNd.security = Math.max(20, crimeNd.security - 4);
              }
            }
            if (killer.factionId) {
              var kFac = this.getFaction(killer.factionId);
              var sameSectKill = (actor.factionId && actor.factionId === killer.factionId);
              if (kFac && kFac.righteous && LS.World && LS.World.enforceSectDiscipline) {
                LS.World.enforceSectDiscipline(
                  killer,
                  (sameSectKill ? "同室操戈弑杀同门【" : (isVengeanceKill ? "当众私斗手刃【" : "无故滥杀【")) + actor.name + "】",
                  sameSectKill ? 3 : (isVengeanceKill ? 1 : 2)
                );
              }
            }
          }
        }
        // v2.1.6 邪派帮规底线：对外劫掠不问，但在非正式夺位/夺席下无血仇(hatred<45)残杀同门教众，同样受本教帮规惩治
        if (killer.factionId && actor.factionId === killer.factionId) {
          var eFacSame = this.getFaction(killer.factionId);
          if (eFacSame && !eFacSame.righteous && eFacSame.line !== "court" && !eFacSame._inCoupDuel && !eFacSame._inSlotTrial) {
            var relSameEvil = this.getRel(killer, actor.id, actor.name);
            if ((relSameEvil.hatred || 0) < 45 && LS.World && LS.World.enforceSectDiscipline) {
              LS.World.enforceSectDiscipline(killer, "同室操戈无故虐杀本教同门【" + actor.name + "】", 3);
            }
          }
        }
      }

      if (actor.factionId) {
        var fac = this.getFaction(actor.factionId);
        if (fac && fac.leaderId === actor.id && !fac._inCoupDuel) {
          fac.leaderId = null;
          if (LS.World && LS.World.electFactionLeader) {
            LS.World.electFactionLeader(fac, "前任掌权者【" + actor.name + "】身死");
          }
        }
      }

      if (actor.isPlayer) {
        if (s) {
          if (!Array.isArray(s.dynastyChronicles)) s.dynastyChronicles = [];
          var pChronFac = actor.factionId ? this.getFaction(actor.factionId) : null;
          s.dynastyChronicles.unshift({
            gen: s.gen || 1,
            tick: s.tick || 1,
            name: actor.name,
            secularName: actor.secularName || "",
            gender: actor.gender || "男",
            origin: actor.origin || "散人",
            age: actor.age || 16,
            stance: actor.stance || "中庸",
            deathDate: this.formatDate(s),
            cause: fullCause,
            factionName: pChronFac ? pChronFac.name : "布衣散人",
            rank: actor.rank || "散人",
            bestSkillName: LS.Data.getSkillName(bestCombat),
            bestSkillLv: bestVal,
            bestSkillTier: this.getSkillTierLabel(bestCombat, bestVal),
            power: actorPower,
            fame: actor.fame || 0,
            infamy: actor.infamy || 0,
            weaponName: (actor.weaponId && actor.weaponId !== "w_dagger") ? (actor.weaponName || "") : "",
            weaponBonus: (actor.weaponId && actor.weaponId !== "w_dagger") ? (actor.weaponBonus || 0) : 0,
            legacyTag: dyingLegacyTag || "",
            graveId: grave ? grave.id : "",
            x: actor.x, y: actor.y, z: actor.z,
            bio: bio
          });
          if (s.dynastyChronicles.length > 24) s.dynastyChronicles.length = 24;
        }
        if (LS.World && LS.World.setSpeed) LS.World.setSpeed(0);
        this.addLog(
          "important",
          "【命陨立冢】第 " + s.gen + " 世【" + actor.name + "】因「" + fullCause + "」殒命于 (" + actor.x + "," + actor.y + "," + actor.z + ")，享年 " + actor.age + " 岁！原地已立无主遗冢。"
        );
        this.save();
        if (LS.UI && LS.UI.showBiographyModal && grave) {
          LS.UI.showBiographyModal(grave, true);
        }
      } else {
        if (actor.rankLv >= 4 || (s.player && s.player.relLedger[actor.id])) {
          this.addLog("world", "江湖传闻：【" + actor.name + "】（" + actor.rank + "）因「" + fullCause + "」身死于 (" + actor.x + "," + actor.y + "," + actor.z + ")。");
        }
        if (killer && killer.isPlayer && actor.age >= 24 && LS.Events && LS.Events.pushUrgent && Math.random() < 0.32) {
          var childAge = randInt(2, 11);
          LS.Events.pushUrgent({
            type: "orphan_aftermath",
            parentId: actor.id,
            parentName: actor.name,
            childAge: childAge,
            x: actor.x,
            y: actor.y,
            z: actor.z,
            title: "仇敌【" + actor.name + "】伏诛后遗下一名 " + childAge + " 岁幼童",
            desc: "血战落幕，瓦砾旁蜷缩着一名约莫 " + childAge + " 岁的孩童，正是【" + actor.name + "】的骨肉。" +
              (childAge <= 5 ? "孩童尚在懵懂之龄，只怯生生抓着衣角啼哭。" : "孩童眼中惊恐未褪，死死盯着你手中兵刃。"),
            options: ["隐瞒身世收养膝下", "留些碎银托付乡邻寺庙", "拂袖离去任其自生自灭"]
          });
        }
        this.replenishNpcPool();
      }
      return grave;
    },

    digGrave: function (actor, graveId) {
      var s = this.current;
      if (!actor || !actor.alive) return false;
      var g = null;
      for (var i = 0; i < s.graves.length; i++) {
        if (s.graves[i].id === graveId && !s.graves[i].looted) {
          g = s.graves[i];
          break;
        }
      }
      if (!g) return false;
      if (g.x !== actor.x || g.y !== actor.y || g.z !== actor.z) return false;

      g.looted = true;
      g.lootedBy = actor.name;
      g.lootedById = actor.id;

      var gains = [];
      var graveWen = g.wen !== undefined ? g.wen : Math.round((g.silver || 0) * 1000);
      if (graveWen > 0) {
        this.addWen(actor, graveWen);
        gains.push(this.fmtWen(graveWen));
      }
      if (g.manuals && g.manuals.length) {
        var selfDig = this;
        var spDig = (!actor.isPlayer && LS.Events && LS.Events.pickSpecializedMartialPool)
          ? LS.Events.pickSpecializedMartialPool(actor)
          : null;
        var queuedManualCnt = (s && Array.isArray(s.seizedMarketPool))
          ? s.seizedMarketPool.filter(function (lt) { return lt && lt.kind === "manual"; }).length
          : 0;
        g.manuals.forEach(function (mName) {
          var isFrag = mName.indexOf("残篇") !== -1;
          var cleanName = mName.replace("·残篇", "");
          var meta = LS.Data.getManualMeta(cleanName);
          if (!meta) return;
          if (!actor.isPlayer && !isFrag && meta.grade <= 6 && s && queuedManualCnt < 5) {
            var alreadyHas = !!(actor.bookProgress && actor.bookProgress[meta.id]);
            var offSpec = spDig ? (spDig.all.indexOf(meta.skill) === -1) : false;
            var moralRepel = !!(meta.evil && actor.hidden && actor.hidden.kindness >= 56);
            var shaolinForbid = (actor.factionId === "sect_shaolin" &&
              ["jianfa", "anqi", "gongnu", "daofa"].indexOf(meta.skill) !== -1 &&
              !(meta.skill === "daofa" && actor.skills && actor.skills.daofa && actor.skills.daofa.lv >= 45));
            if (alreadyHas || offSpec || moralRepel || shaolinForbid) {
              var darkTombLot = !!(meta.evil || (actor.bounty || 0) >= 3 || (actor.hidden && actor.hidden.kindness < 42));
              var tStartW = Math.max(1500, Math.round((meta.price || 12000) * 0.55));
              if (!Array.isArray(s.seizedMarketPool)) s.seizedMarketPool = [];
              s.seizedMarketPool.push({
                id: "lot_tomb_" + s.tick + "_" + selfDig.randInt(10, 99),
                kind: "manual",
                refId: meta.id,
                isBlackOnly: darkTombLot,
                name: "古墓遗卷《" + meta.name + "》",
                originDesc: "摸金客【" + actor.name + "】掘开已故【" + g.name + "】孤冢盗出寄售之随葬秘谱",
                startWen: tStartW,
                bidWen: tStartW,
                stepWen: Math.max(350, Math.round(tStartW * 0.15)),
                bidderId: null,
                bidderName: "暂无举牌",
                sellerId: actor.id,
                sellerName: darkTombLot ? "蒙面摸金客" : actor.name
              });
              queuedManualCnt++;
              gains.push("遗卷《" + meta.name + "》（已送" + (darkTombLot ? "鬼市暗拍" : "商行雅拍") + "）");
              return;
            }
          }
          var res = LS.State.learnManual(actor, meta, isFrag);
          gains.push("秘籍《" + res.label + "》");
        });
      }
      if (g.weaponBonus > 4 && g.weaponId && g.weaponId !== "w_dagger" && g.weaponName) {
        var gLegacy = g.weaponLegacyTag || (g.isPlayerGen && g.weaponBonus >= 18 ? ("第" + g.isPlayerGen + "世【" + g.name + "】遗兵") : "");
        var gWRes = this.tryAutoEquipWeapon(actor, g.weaponId || "w_iron_sword", g.weaponName, g.weaponBonus, { sellIfUnfit: true, legacyTag: gLegacy });
        if (gWRes.label) gains.push(gWRes.label);
      }
      if (g.bag) {
        Object.keys(g.bag).forEach(function (itemId) {
          var cnt = g.bag[itemId];
          if (cnt > 0) {
            LS.State.addItem(actor, itemId, cnt);
            gains.push(LS.Data.getItemMeta(itemId).name + "×" + cnt);
          }
        });
      }
      var skGain = this.gainSkill(actor, g.echoSkill || "quanzhang", g.echoGain || 4);
      gains.push(LS.Data.getSkillName(g.echoSkill || "quanzhang") + "余韵 +" + skGain);

      if (!g.isPlayerGen) {
        actor.infamy += 4;
        actor.hidden.karma = this.clamp(actor.hidden.karma + 6, 0, 200);
      }

      var summary = (g.isPlayerGen && actor.isPlayer)
        ? ("启开前世（第" + g.isPlayerGen + "世【" + g.name + "】）遗冢承接宿命遗泽，获：" + gains.join("、"))
        : ("掘开【" + g.name + "】之无主遗冢，获：" + gains.join("、"));
      this.recordLife(actor, summary, { explore: 4, kindness: g.isPlayerGen ? 0 : -3 }, true);
      if (actor.isPlayer) {
        this.addLog("important", "【掘冢承遗】你在 (" + g.x + "," + g.y + "," + g.z + ") " + summary + "！");
      }
      this.save();
      return true;
    },

    reincarnatePlayer: function (heirId) {
      var s = this.current;
      var oldPlayer = s.player;
      s.gen += 1;
      s.urgentBox = [];

      var heir = heirId ? this.findActor(heirId) : null;
      if (heir && heir.alive && !heir.isPlayer) {
        var idx = s.npcs.indexOf(heir);
        if (idx !== -1) s.npcs.splice(idx, 1);
        heir.isPlayer = true;
        heir.orientation = "双性恋";
        if (!Array.isArray(heir.mapNotes)) heir.mapNotes = (oldPlayer && Array.isArray(oldPlayer.mapNotes)) ? oldPlayer.mapNotes.slice(0, 20) : [];
        if (!heir.intelLocs || typeof heir.intelLocs !== "object") heir.intelLocs = {};
        if (!heir.omenCd || typeof heir.omenCd !== "object") heir.omenCd = {};
        if (heir.age < 16) {
          heir.age = 16;
          if (heir.rank === "少年" || heir.rank === "流民孤童" || heir.rank === "市井小童" || heir.rank === "亲生幼童") {
            heir.rank = heir.factionId ? LS.Data.getRankTitle(this.getFaction(heir.factionId), 0) : "散人";
          }
          heir.roleTag = "";
        }
        // v2.1.6 传人薪火恩怨延续：按 65% 承继先人未泯血仇(hatred>=60)与大恩(grace>=25)
        var selfRefH = this;
        var inheritedFeuds = 0;
        var inheritedGraces = 0;
        if (oldPlayer && oldPlayer.relLedger) {
          Object.keys(oldPlayer.relLedger).forEach(function (rid) {
            if (rid === heir.id) return;
            var targetN = selfRefH.findActor(rid);
            if (!targetN || !targetN.alive) return;
            var oldR = oldPlayer.relLedger[rid];
            if (!oldR) return;
            if ((oldR.hatred || 0) >= 60) {
              var inhHat = Math.round(oldR.hatred * 0.65);
              var curHR = selfRefH.ensureRel(heir, targetN.id, targetN.name);
              if ((curHR.hatred || 0) < inhHat) {
                curHR.hatred = inhHat;
                if (!curHR.title) curHR.title = "先人血仇";
                curHR.note = "承先人【" + oldPlayer.name + "】未泯血仇";
                inheritedFeuds++;
              }
            } else if ((oldR.grace || 0) >= 25) {
              var inhGrc = Math.round(oldR.grace * 0.65);
              var curGR = selfRefH.ensureRel(heir, targetN.id, targetN.name);
              if ((curGR.grace || 0) < inhGrc) {
                curGR.grace = inhGrc;
                curGR.favor = Math.max(curGR.favor || 0, 28);
                if (!curGR.title) curGR.title = "先人旧恩";
                curGR.note = "感念其对先人【" + oldPlayer.name + "】大恩";
                inheritedGraces++;
              }
            }
          });
        }
        s.player = heir;
        if (this.deriveOccupationId) heir.occupationId = this.deriveOccupationId(heir);
        var legacySuffix = (inheritedFeuds || inheritedGraces)
          ? ("（承继先人血仇 " + inheritedFeuds + " 桩、旧恩 " + inheritedGraces + " 桩）")
          : "";
        this.recordLife(heir, "承继先人【" + (oldPlayer ? oldPlayer.name : "故人") + "】遗志，执掌第 " + s.gen + " 世命途" + legacySuffix, null, true);
        this.addLog(
          "important",
          "【薪火相传 · 第 " + s.gen + " 世】先人已矣，你正式接管【" + heir.name + "】（" + heir.age + "岁·" + heir.rank + "）于 (" + heir.x + "," + heir.y + "," + heir.z + ") 续写乱世" + legacySuffix + "！"
        );
      } else {
        var nextPlayer = this.createActor("player_" + s.gen + "_" + s.tick, 16, true);
        nextPlayer.x = this.randInt(-4, 4);
        nextPlayer.y = this.randInt(-4, 4);
        nextPlayer.z = 0;
        s.player = nextPlayer;

        var t = LS.World ? LS.World.getTerrainAt(nextPlayer.x, nextPlayer.y, 0) : { name: "乱世荒野" };
        var unlooted = s.graves.filter(function (g) { return !g.looted; }).length;
        this.recordLife(nextPlayer, "十六岁以" + nextPlayer.origin + "之身踏入乱世", null, true);
        this.addLog(
          "important",
          "【轮回重开 · 第 " + s.gen + " 世】乱世岁月未曾停歇，16岁的" + nextPlayer.origin + "【" + nextPlayer.name +
          "】于 (" + nextPlayer.x + "," + nextPlayer.y + ",0) " + t.name + "踏入江湖！（世间现存 " + unlooted + " 座未掘遗冢）"
        );
      }

      if (this.captureMonthStartSnap) {
        s.monthStartSnap = this.captureMonthStartSnap(s);
      }
      this.save();
      if (LS.UI && LS.UI.renderIntentBar) {
        LS.UI.renderIntentBar();
        LS.UI.renderAll();
      }
    },

    recruitFromBasePop: function (actor) {
      var randInt = this.randInt;
      var clamp = this.clamp;
      var pick = this.pick;
      var s = this.current;
      if (!actor || !actor.factionId) return false;
      var fac = this.getFaction(actor.factionId);
      if (!fac) return false;
      if ((fac.basePop || 0) <= 50) {
        if (actor.isPlayer) this.addLog("normal", "【" + fac.name + "】眼下外门丁口凋敝（仅余 " + (fac.basePop || 0) + " 人），暂难抽调良才。");
        return false;
      }
      if (actor.rankLv < 2 && actor.merit < 20) {
        if (actor.isPlayer) this.addLog("normal", "需至少位列执事/都尉或消耗 20 点功劳，方可自外门选拔良才。");
        return false;
      }
      var sl0Check = (LS.World && LS.World.getRankSlotInfo) ? LS.World.getRankSlotInfo(fac, 0) : { cap: 16, holders: [] };
      var facKids = (s.npcs || []).filter(function (n) { return n && n.alive && n.factionId === fac.id && LS.State.isChild(n); }).length;
      var adultFull = sl0Check.holders.length >= sl0Check.cap;
      if (adultFull && facKids >= 6) {
        if (actor.isPlayer) this.addLog("normal", "【编制已满】【" + fac.name + "】当前在册外门（" + sl0Check.holders.length + "/" + sl0Check.cap + "人）与少年学徒（" + facKids + "人）均已满额，暂无需再从外门抽调。");
        return false;
      }
      if (actor.rankLv < 2) actor.merit -= 20;
      fac.basePop -= 1;
      s.npcSeq = (s.npcSeq || 400) + 1;
      var isYoung = adultFull ? true : (facKids >= 6 ? false : (Math.random() < 0.45));
      var forcedG = fac.maleOnly ? "男" : null;
      var recruit = this.createActor("npc_" + s.npcSeq, isYoung ? randInt(12, 15) : randInt(16, 22), false, isYoung ? "child" : (fac.id === "sect_shaolin" ? "monk" : null), forcedG);
      if (fac.id === "sect_shaolin") this.ordainShaolinMonk(recruit, null, true);
      recruit.attrs.bon = clamp(recruit.attrs.bon + randInt(12, 24), 52, 96);
      recruit.attrs.int = clamp(recruit.attrs.int + randInt(8, 20), 48, 95);
      var mainSk = (fac.coreSkills && fac.coreSkills.length && LS.Data.COMBAT_SKILLS.indexOf(fac.coreSkills[0]) !== -1) ? fac.coreSkills[0] : pick(LS.Data.COMBAT_SKILLS);
      recruit.skills[mainSk].apt = randInt(72, 98);
      recruit.factionId = fac.id;
      recruit.rankLv = 0;
      recruit.rank = isYoung ? (fac.line === "court" ? "亲卫少年" : (fac.id === "sect_shaolin" ? "小沙弥" : "内门剑童")) : LS.Data.getRankTitle(fac, 0);
      recruit.roleTag = isYoung ? recruit.rank : "";
      recruit.x = fac.x;
      recruit.y = fac.y;
      recruit.z = fac.z;
      this.calibrateRighteousHidden(recruit, fac);
      if (!isYoung) this.grantInitialFactionManuals(recruit, fac);
      recruit.occupationId = this.deriveOccupationId(recruit);
      this.adjustRel(recruit, actor, { favor: 32, grace: 24 }, isYoung ? "师徒" : "同门");
      this.adjustRel(actor, recruit, { favor: 25 }, isYoung ? "师徒" : "同门");
      this.recordLife(recruit, "获【" + actor.name + "】慧眼识珠，自【" + fac.name + "】外门人海中提拔入室", { discipline: 4 }, true);
      s.npcs.push(recruit);
      if (actor.isPlayer) {
        this.addLog(
          "important",
          "【外门选苗】你在【" + fac.name + "】演武场校阅外门弟子，物色出根骨奇佳的 " + recruit.age + " 岁苗子【" + recruit.name +
          "】（根骨 " + recruit.attrs.bon + " · " + LS.Data.getSkillName(mainSk) + "资质 " + recruit.skills[mainSk].apt + "），正式录入门墙！"
        );
      }
      return recruit;
    },

    replenishNpcPool: function () {
      var randInt = this.randInt;
      var pick = this.pick;
      var s = this.current;
      if (!s) return;
      var aliveList = [];
      var importantDead = [];
      var pRel = s.player ? s.player.relLedger : {};
      for (var i = 0; i < s.npcs.length; i++) {
        var n = s.npcs[i];
        if (n.alive) aliveList.push(n);
        else if (pRel[n.id] && importantDead.length < 24) importantDead.push(n);
      }
      var merchantCount = aliveList.filter(function (x) { return x.roleTag === "四方行商"; }).length;
      var outsideCount = aliveList.filter(function (x) { return !!x.outsideSect; }).length;
      var marketHubs = [
        { x: 0, y: 0 }, { x: -4, y: 4 }, { x: 3, y: -3 }, { x: 4, y: 3 }, { x: 2, y: 0 }
      ];
      while (aliveList.length < 320) {
        s.npcSeq = (s.npcSeq || 360) + 1;
        var needMerchant = merchantCount < 12;
        if (!needMerchant && outsideCount < 16 && Math.random() < 0.16 && LS.Data.OUTSIDE_SECTS && LS.Data.OUTSIDE_SECTS.length) {
          var oSect = pick(LS.Data.OUTSIDE_SECTS);
          var oFg = oSect.femaleOnly ? "女" : null;
          var wFresh = this.createActor("npc_" + s.npcSeq, randInt(20, 44), false, null, oFg);
          wFresh.outsideSect = oSect.name;
          wFresh.roleTag = oSect.name + "游侠";
          wFresh.rank = wFresh.roleTag;
          var oManuals = LS.Data.MANUALS.filter(function (m) { return m.factionId === oSect.id && m.grade >= 4; });
          if (oManuals.length) {
            var om = pick(oManuals);
            this.acquireManual(wFresh, om, { initPct: randInt(35, 85) });
            if (wFresh.skills[om.skill]) {
              wFresh.skills[om.skill].apt = Math.max(wFresh.skills[om.skill].apt, randInt(58, 86));
              var capO = this.getEffectiveSkillCap(wFresh, om.skill);
              wFresh.skills[om.skill].lv = Math.max(wFresh.skills[om.skill].lv, this.clamp(randInt(30, 64), 20, capO));
            }
          }
          this.equipMatchingStarterWeapon(wFresh, 1);
          var wHub = marketHubs[outsideCount % marketHubs.length];
          wFresh.x = wHub.x; wFresh.y = wHub.y; wFresh.z = 0;
          wFresh.occupationId = this.deriveOccupationId(wFresh);
          outsideCount++;
          aliveList.push(wFresh);
          continue;
        }
        var roleRoll = Math.random();
        var preset = needMerchant
          ? "merchant"
          : (roleRoll < 0.03 ? "doctor" : (roleRoll < 0.05 ? "smith" : (roleRoll < 0.08 ? "seer" : (roleRoll < 0.13 ? "charlatan" : (roleRoll < 0.25 ? "child" : null)))));
        var age = preset === "merchant"
          ? randInt(22, 52)
          : ((preset === "doctor" || preset === "seer" || preset === "smith") ? randInt(30, 56) : (preset === "child" ? randInt(6, 14) : randInt(16, 30)));
        var fresh = this.createActor("npc_" + s.npcSeq, age, false, preset);
        if (preset === "merchant") {
          var mHub = marketHubs[merchantCount % marketHubs.length];
          fresh.x = mHub.x;
          fresh.y = mHub.y;
          fresh.z = 0;
          merchantCount++;
        } else {
          fresh.x = randInt(-6, 6);
          fresh.y = randInt(-6, 6);
          fresh.z = 0;
        }
        if (!preset && Math.random() < 0.30 && s.factions.length > 0) {
          var eligible = s.factions.filter(function (f) {
            if (f.maleOnly && fresh.gender !== "男") return false;
            var capTbl = f.line === "court" ? LS.Data.RANK_CAPS.court : (f.isHQ ? LS.Data.RANK_CAPS.hq : LS.Data.RANK_CAPS.branch);
            var cap0 = capTbl[0] !== undefined ? capTbl[0] : 16;
            var cur0 = aliveList.filter(function (x) { return x.factionId === f.id && x.rankLv === 0 && x.age >= 16; }).length;
            return cur0 < cap0;
          });
          if (eligible.length) {
            var fac = pick(eligible);
            if (fac.id === "sect_shaolin") this.ordainShaolinMonk(fresh, null, true);
            fresh.factionId = fac.id;
            fresh.rankLv = 0;
            fresh.rank = LS.Data.getRankTitle(fac, 0);
            this.calibrateRighteousHidden(fresh, fac);
            this.grantInitialFactionManuals(fresh, fac);
            if (Math.random() < 0.76) {
              fresh.x = fac.x;
              fresh.y = fac.y;
              fresh.z = fac.z;
            }
          }
        } else if (preset === "child" && Math.random() < 0.25 && s.factions.length > 0) {
          var kElig = s.factions.filter(function (f) {
            if (f.maleOnly && fresh.gender !== "男") return false;
            var kidCnt = aliveList.filter(function (x) { return x.factionId === f.id && x.age < 16; }).length;
            return kidCnt < 5;
          });
          if (kElig.length) {
            var kFac = pick(kElig);
            if (kFac.id === "sect_shaolin") this.ordainShaolinMonk(fresh, null, true);
            fresh.factionId = kFac.id;
            fresh.rankLv = 0;
            fresh.rank = kFac.line === "court" ? "军营小厮" : (kFac.id === "sect_shaolin" ? "小沙弥" : "山门学徒");
            fresh.roleTag = fresh.rank;
            fresh.x = kFac.x; fresh.y = kFac.y; fresh.z = kFac.z;
          }
        }
        fresh.occupationId = this.deriveOccupationId(fresh);
        aliveList.push(fresh);
      }
      s.npcs = aliveList.concat(importantDead);
    },

    // v2.1.5 全阶门派初始武库与内外修为同步校准（根治镇守使/长老零内功空心化，精准对齐六阶江湖战力金字塔）
    grantInitialFactionManuals: function (actor, fac) {
      if (!actor || !fac) return;
      var rLv = Math.max(0, actor.rankLv || 0);
      var minG = rLv >= 5 ? 1 : (rLv >= 4 ? 2 : (rLv >= 3 ? 4 : (rLv >= 2 ? 5 : (rLv >= 1 ? 7 : 8))));
      if (!fac.isHQ && minG < 4) minG = 4;
      var pool = LS.Data.getManualsByFaction(fac.id, minG).slice();
      if (!pool.length) {
        pool = LS.Data.MANUALS.filter(function (m) { return !m.factionId && m.grade >= Math.max(7, minG); });
      }
      if (rLv >= 2) pool.sort(function (a, b) { return a.grade - b.grade; });
      else pool.sort(function (a, b) { return b.grade - a.grade; });

      var outerPool = pool.filter(function (m) { return LS.Data.COMBAT_SKILLS.indexOf(m.skill) !== -1; });
      var ngPool = pool.filter(function (m) { return m.skill === "neigong"; });
      if (!ngPool.length) {
        ngPool = LS.Data.MANUALS.filter(function (m) {
          return m.skill === "neigong" && !m.evil && (!m.factionId || (rLv >= 3 && m.grade >= Math.max(4, minG) && m.grade <= 7));
        }).sort(function (a, b) { return rLv >= 2 ? (a.grade - b.grade) : (b.grade - a.grade); });
      }
      var bodyPool = pool.filter(function (m) { return m.skill === "qinggong" || m.skill === "huti"; });
      if (!bodyPool.length) {
        bodyPool = LS.Data.MANUALS.filter(function (m) { return (m.skill === "qinggong" || m.skill === "huti") && !m.factionId; });
      }

      var chosen = [];
      if (outerPool.length > 0) chosen.push(outerPool[0]);
      if (ngPool.length > 0 && rLv >= 1) chosen.push(ngPool[0]);
      if (rLv >= 3 && bodyPool.length > 0) chosen.push(bodyPool[0]);
      if (rLv >= 4 && outerPool.length > 1) chosen.push(outerPool[1]);
      if (!chosen.length && pool.length > 0) chosen.push(pool[0]);

      var rankBands = {
        0: { main: [18, 29], ng: [12, 22], body: [10, 20], pct: [20, 50] },
        1: { main: [36, 54], ng: [26, 40], body: [22, 36], pct: [35, 68] },
        2: { main: [63, 84], ng: [48, 66], body: [40, 58], pct: [52, 85] },
        3: { main: [97, 120], ng: [74, 94], body: [56, 78], pct: [68, 95] },
        4: { main: [132, 156], ng: [106, 132], body: [82, 108], pct: [78, 100] },
        5: { main: [171, 194], ng: [142, 174], body: [110, 138], pct: [88, 100] }
      };
      var band = rankBands[this.clamp(rLv, 0, 5)] || rankBands[0];
      var self = this;

      chosen.forEach(function (m) {
        var initPct = self.randInt(band.pct[0], band.pct[1]);
        if (actor.skills[m.skill] && rLv >= 2) {
          var gRule = LS.Data.getGradeRule(m.grade);
          actor.skills[m.skill].apt = Math.max(actor.skills[m.skill].apt, Math.min(97, gRule.aptReq + self.randInt(2, 14)));
        }
        self.acquireManual(actor, m, { initPct: initPct });
        var targetRange = m.skill === "neigong" ? band.ng : ((m.skill === "qinggong" || m.skill === "huti") ? band.body : band.main);
        self.ensureSkillLvWithAptFloor(actor, m.skill, Math.max(actor.skills[m.skill].lv, self.randInt(targetRange[0], targetRange[1])));
      });

      // 确保中高层即便本门缺内轻护专属秘谱，内功与轻功/护体根基亦与职级匹配，绝不空心
      this.ensureSkillLvWithAptFloor(actor, "neigong", Math.max(actor.skills.neigong.lv, this.randInt(band.ng[0], band.ng[1])));
      if (rLv >= 2) {
        var bodySk = (fac.id === "sect_shaolin" || fac.line === "court") ? "huti" : "qinggong";
        this.ensureSkillLvWithAptFloor(actor, bodySk, Math.max(actor.skills[bodySk].lv, this.randInt(band.body[0], band.body[1])));
      }

      if (rLv >= 2) {
        var maxTier = rLv >= 5 ? 3 : 2;
        this.equipMatchingStarterWeapon(actor, maxTier);
        var preferLight = (fac.id === "sect_shaolin" || fac.id === "sect_wudang" || fac.id === "sect_baihua" || fac.id === "sect_jieqing" || (actor.skills.qinggong && actor.skills.qinggong.lv >= 55));
        if (rLv >= 4) {
          this.equipArmor(actor, preferLight ? "a_soft" : "a_chain");
        } else {
          this.equipArmor(actor, "a_leather");
        }
      } else if (!this.isChild(actor)) {
        this.equipMatchingStarterWeapon(actor, rLv >= 1 ? 1 : 0);
      }
    }
  });
})(window.LS = window.LS || {});
