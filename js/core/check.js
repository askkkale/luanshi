(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};

  LS.extend(LS.Events, {
    // =========================================================================
    // 0. v2.1.1 全因素连续概率权重底座（废除硬开关，大五五维为唯一真相源）
    // =========================================================================
    curve: function (val, minM, maxM, invert) {
      var n = LS.State.clamp((Number(val) || 0) / 100, 0, 1);
      if (invert) n = 1 - n;
      return minM + (maxM - minM) * n;
    },

    weightedPick: function (pool) {
      if (!Array.isArray(pool) || !pool.length) return null;
      var total = 0;
      var valid = [];
      for (var i = 0; i < pool.length; i++) {
        var it = pool[i];
        var w = (it && it.w > 0) ? Number(it.w) : 0;
        if (w > 0) {
          total += w;
          valid.push({ item: it, w: w });
        }
      }
      if (!valid.length || total <= 0) return null;
      var r = Math.random() * total;
      var acc = 0;
      for (var j = 0; j < valid.length; j++) {
        acc += valid[j].w;
        if (r <= acc) return valid[j].item;
      }
      return valid[valid.length - 1].item;
    },

    getPersonalityProfile: function (actor) {
      var h = (actor && actor.hidden) ? actor.hidden : {};
      var kind = LS.State.clamp(h.kindness !== undefined ? h.kindness : 50, 0, 100);
      var disc = LS.State.clamp(h.discipline !== undefined ? h.discipline : 50, 0, 100);
      var soc = LS.State.clamp(h.social !== undefined ? h.social : 50, 0, 100);
      var exp = LS.State.clamp(h.explore !== undefined ? h.explore : 50, 0, 100);
      var sens = LS.State.clamp(h.sensitivity !== undefined ? h.sensitivity : 45, 0, 100);
      // 彻底淘汰独立 hidden.greed：贪财倾向由低自律、低仁善与探索求变联合衍生
      var greedComposite = LS.State.clamp((100 - disc) * 0.42 + (100 - kind) * 0.38 + exp * 0.20, 0, 100);
      var invK = 1 - kind / 100;
      var invD = 1 - disc / 100;
      var score = (LS.State && LS.State.calcStanceScore) ? LS.State.calcStanceScore(h) : 50;
      return {
        kindness: kind,
        discipline: disc,
        social: soc,
        explore: exp,
        sensitivity: sens,
        k: kind / 100,
        d: disc / 100,
        s: soc / 100,
        e: exp / 100,
        n: sens / 100,
        goodBias: this.curve(kind, 0.14, 1.90, false),
        // v2.1.5_2 拉陡中善与守纪区间非线性阻尼，同时保留低仁善低自律恶徒的强攻击性（全域>0零硬开关）
        evilBias: 0.018 + 2.25 * Math.pow(invK, 2.20),
        viciousBias: 0.005 + 2.55 * Math.pow(invK, 3.00),
        lawBreakBias: 0.028 + 2.20 * Math.pow(invD, 2.20),
        orderBias: this.curve(disc, 0.25, 1.82, false),
        chaosBias: this.curve(disc, 0.22, 1.88, true),
        socBias: this.curve(soc, 0.30, 1.85, false),
        loneBias: this.curve(soc, 0.35, 1.75, true),
        expBias: this.curve(exp, 0.30, 1.88, false),
        steadyBias: this.curve(exp, 0.35, 1.75, true),
        sensBias: this.curve(sens, 0.32, 1.85, false),
        calmBias: this.curve(sens, 0.35, 1.75, true),
        greedBias: this.curve(greedComposite, 0.24, 1.95, false),
        emoMult: 0.65 + 0.75 * (sens / 100),
        stanceScore: score
      };
    },

    // =========================================================================
    // 1. 统一判定管线（明面属性/造诣 + 环境/伤毒修正 + 后台暗数隐性修正 + 骰子 vs 难度）
    // 日志严格半透明：只输出明面参与项与成败，绝不暴露后台暗数与具体阈值
    // =========================================================================
    rollCheck: function (actor, attrOrSkillVal, difficulty, label, envPenalty, opts) {
      var h = actor.hidden;
      var luckMod = Math.round((h.luck - 50) * 0.24);
      var woundPen = Math.round(LS.State.totalWounds(actor).sum * 0.08);
      var envMod = envPenalty || 0;
      var hungerPen = (opts && opts.hungerPen && (actor.starveDays || 0) >= 1) ? 2 : 0;
      var dice = LS.State.randInt(1, 32) - hungerPen;
      var total = attrOrSkillVal + luckMod - woundPen - envMod + dice;
      var diff = total - difficulty;
      var ok = diff >= 0;
      var allowCrit = !(opts && opts.noCrit);
      var isCrit = allowCrit && diff >= 22;
      var crit = isCrit ? "·大成" : (diff <= -22 ? "·惨败" : "");
      return {
        ok: ok,
        diff: diff,
        crit: isCrit,
        fumble: diff <= -22,
        tag: "[" + label + "判定：" + (ok ? "成" : "败") + crit + "]"
      };
    },

    // =========================================================================
    // 2. 结果型特质词条动态显影/消退 + 文风改写与路人风评
    // =========================================================================
    refreshResultTraits: function (actor) {
      if (!actor || !actor.alive) return;
      var prev = actor.traits ? actor.traits.slice() : [];
      var next = [];
      LS.Data.RESULT_TRAITS.forEach(function (rt) {
        if (rt.test(actor)) next.push(rt.name);
      });
      actor.traits = next;

      if (actor.isPlayer && LS.State.current && LS.State.current.tick > 1) {
        next.forEach(function (tName) {
          if (prev.indexOf(tName) === -1) {
            LS.State.addLog("important", "【词条显影】历经世事浸染，你身上自然显影出「" + tName + "」之名！");
          }
        });
        prev.forEach(function (oldName) {
          if (next.indexOf(oldName) === -1) {
            LS.State.addLog("normal", "【词条消退】心境与际遇迁转，你身上的「" + oldName + "」风评悄然淡去。");
          }
        });
      }
    },

    // 根据结果词条改写角色日常日志文风前缀
    stylizePrefix: function (actor) {
      if (!actor.traits || !actor.traits.length) return "";
      for (var i = 0; i < LS.Data.RESULT_TRAITS.length; i++) {
        var rt = LS.Data.RESULT_TRAITS[i];
        if (actor.traits.indexOf(rt.name) !== -1 && Math.random() < 0.45) {
          return "（" + rt.style + "）";
        }
      }
      return "";
    },

    getPublicRumor: function (actor) {
      var rumors = [];
      LS.Data.RESULT_TRAITS.forEach(function (rt) {
        if (actor.traits && actor.traits.indexOf(rt.name) !== -1) {
          rumors.push(rt.rumor);
        }
      });
      if (actor.bounty > 0) rumors.push("官府与仇家正悬赏 " + actor.bounty + " 两缉拿此人");
      if (!rumors.length) return "此人在江湖中声名不显，言行尚无奇处";
      return "坊间风评：" + rumors.join("；") + "。";
    }
  });
})(window.LS = window.LS || {});
