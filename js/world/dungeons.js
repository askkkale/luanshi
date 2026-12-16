(function (LS) {
  "use strict";

  LS.World = LS.World || {};

  LS.extend(LS.World, {
    // =========================================================================
    // Z=-1 古墓三层探索小副本（拒绝一键挖坟提款，支持逐层推进与随时撤退）
    // （后续 v1.4.2 新增【洛州州狱】服刑/保释/三层越狱/劫狱亦统一收纳于此模块）
    // =========================================================================
    exploreTombDungeon: function (actor, graveId) {
      var s = LS.State.current;
      if (!actor || !actor.alive || !s) return false;
      var g = null;
      for (var i = 0; i < s.graves.length; i++) {
        if (s.graves[i].id === graveId && !s.graves[i].looted) { g = s.graves[i]; break; }
      }
      if (!g) return false;
      if (g.x !== actor.x || g.y !== actor.y) {
        if (actor.isPlayer) LS.State.addLog("normal", "须抵达 (" + g.x + "," + g.y + ") 处方可探查此墓。");
        return false;
      }
      if (!g.isDungeon) {
        return LS.State.digGrave(actor, graveId);
      }
      if (actor.z !== -1) {
        if (actor.isPlayer) LS.State.addLog("normal", "【古墓入口】此墓沉于地底 (Z=-1)，须先勘测地脉并潜入地底方可探索。");
        return false;
      }
      var curDepth = g.depth || 0;
      if (curDepth === 0) {
        if ((actor.bag.torch || 0) < 1 || (actor.bag.shovel || 0) < 1) {
          if (actor.isPlayer) LS.State.addLog("normal", "探入地底古墓须备齐【火折子】与【摸金铁锹】（可在坊市购置）。");
          return false;
        }
        LS.State.consumeItem(actor, "torch", 1);
        LS.State.consumeItem(actor, "shovel", 1);
      }
      actor.stamina = Math.max(0, actor.stamina - 16);

      // 第一层：外围墓道（轻功+感知躲暗沟瘴气）
      if (curDepth === 0) {
        var c1 = LS.Events.rollCheck(actor, Math.round(actor.skills.qinggong.lv * 0.6 + actor.attrs.agi * 0.5), 46, "墓道潜行");
        if (!c1.ok) {
          actor.poisons.erode = LS.State.clamp((actor.poisons.erode || 0) + 8, 0, 100);
          LS.Combat.inflictWound(actor, LS.Data.BODY_PARTS[4], 10, 4, null);
          if (actor.isPlayer) LS.State.addLog("combat", "【古墓·一层受阻】外围墓道砖石塌陷，阴瘴涌出，你脚踝受创且染上尸瘴（蚀毒+8）！", c1.tag);
          return false;
        }
        g.depth = 1;
        var smallWen = LS.State.randInt(180, 520);
        LS.State.addWen(actor, smallWen);
        if (actor.isPlayer) LS.State.addLog("important", "【古墓·一层贯通】你借火折避开外围暗沟，摸得零碎陪葬铜钱 " + LS.State.fmtWen(smallWen) + "，前方即是「机关耳室」（可继续深入或撤退）。", c1.tag);
        return true;
      }

      // 第二层：机关耳室（硬检定机关术 + 护体/医毒抗尸毒）
      if (curDepth === 1) {
        var jigVal = Math.round(actor.skills.jiguan.lv * 0.85 + actor.attrs.int * 0.35);
        var c2 = LS.Events.rollCheck(actor, jigVal, 62, "破解连弩流沙机关");
        LS.State.gainSkill(actor, "jiguan", 2);
        if (!c2.ok) {
          var part = LS.State.pick(LS.Data.BODY_PARTS);
          LS.Combat.inflictWound(actor, part, LS.State.randInt(16, 28), LS.State.randInt(8, 16), null);
          var hasAnti = LS.State.consumeItem(actor, "antipill", 1);
          if (!hasAnti) {
            actor.poisons.blood = LS.State.clamp((actor.poisons.blood || 0) + 14, 0, 100);
            actor.poisons.cold = LS.State.clamp((actor.poisons.cold || 0) + 10, 0, 100);
          }
          if (actor.isPlayer && actor.alive) {
            LS.State.addLog("combat", "【古墓·二层触机】机关耳室连弩齐发，你未能拆解断龙桩，" + part.name + "重创" + (hasAnti ? "（避毒丹挡下尸毒）" : "且尸毒入血") + "！", c2.tag);
          }
          return false;
        }
        g.depth = 2;
        if (actor.isPlayer) LS.State.addLog("important", "【古墓·二层破机】你拆解连弩翻板，安全穿过机关耳室，【" + g.name + "】的主墓棺椁已近在眼前！", c2.tag);
        return true;
      }

      // 第三层：主墓棺椁（可能遭遇黑道同行抢宝，破棺起出孤本与名器）
      if (Math.random() < 0.35) {
        var sNpcs = s.npcs.filter(function (n) { return n.alive && n.age >= 18 && !n.partyLeaderId && n.hidden.kindness < 45; });
        if (sNpcs.length > 0) {
          var rival = LS.State.pick(sNpcs);
          rival.x = actor.x; rival.y = actor.y; rival.z = -1;
          if (actor.isPlayer) LS.State.addLog("combat", "【墓室狭路】刚撬开棺盖，暗处窜出同样摸金的【" + rival.name + "】拔刃抢宝！");
          var dres = LS.Combat.resolveDuel(actor, rival, true, !actor.isPlayer);
          if (!actor.alive || !dres.win) return false;
        }
      }

      if (actor.factionId) {
        var aFac = LS.State.getFaction(actor.factionId);
        if (aFac && aFac.righteous && Math.random() < 0.45) {
          this.enforceSectDiscipline(actor, "私掘【" + g.name + "】古墓", 1);
        }
      }
      return LS.State.digGrave(actor, graveId);
    }
  });
})(window.LS = window.LS || {});
