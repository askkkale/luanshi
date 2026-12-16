(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};

  LS.extend(LS.Events, {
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
