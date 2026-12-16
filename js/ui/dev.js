(function (LS) {
  "use strict";

  // ===========================================================================
  // 开发者控制台调试命令集 (F12 输入 dev.help() 即可随时调测)
  // ===========================================================================
  LS.Dev = {
    help: function () {
      var msg = [
        "=== 《乱世》EA v2.0.1 洛州界开发者控制台命令 (window.dev) ===",
        "dev.money(10)                    -> 增减主角纹银（单位：两，传 10 即 +10两=10000文）",
        "dev.wen(500)                     -> 增减主角铜钱（单位：文）",
        "dev.lit(60)                      -> 设定主角识字百分比 (0~100)",
        "dev.book('m_shaolin_qz1', 80)    -> 赐予主角指定九品秘籍并设参悟百分比",
        "dev.contrib(300)                 -> 增减主角门派贡献度",
        "dev.starve(5)                    -> 设定主角断粮饥饿天数（测试三阶饥饿与求生接管）",
        "dev.auction(false)               -> 立即开启新一期商行雅拍（传 true 则开暗渠鬼市暗拍）",
        "dev.tp(x, y, z)                  -> 无视阻碍瞬移至指定三维坐标",
        "dev.heal()                       -> 一键清空饥饿、内外伤、奇毒、暗疾并满体力",
        "dev.skill('jianfa', 100)         -> 设定单项武艺等级（或 dev.allSkills(80)）",
        "dev.item('shovel', 3)            -> 往行囊添加物品 (primer/shovel/hook/torch/antipill/salve/neidan/detox/calm/venom/ore/herb/wine)",
        "dev.skip(30)                     -> 后台快速推演 N 天",
        "dev.summon('名字或ID')           -> 将指定 NPC 拉到主角当前同格",
        "dev.rel('名字或ID', {favor:80})  -> 修改指定 NPC 对主角的关系 (favor/hatred/fear/grace)",
        "dev.orphan(5)                    -> 立即模拟一封仇敌遗孤急报 (指定孩童年龄)",
        "dev.dump()                       -> 打印当前世界生态统计简报与完整存档对象"
      ].join("\n");
      console.log(msg);
      return "已输出命令列表";
    },
    lit: function (pct) {
      var p = LS.State.current.player;
      p.literacyExp = LS.State.literacyPctToExp(LS.State.clamp(Number(pct) || 0, 0, 100));
      LS.State.save(); LS.UI.renderAll();
      return "当前识字：" + LS.State.getLiteracyPct(p) + "%";
    },
    book: function (idOrName, pct) {
      var p = LS.State.current.player;
      var m = LS.Data.getManualMeta(idOrName);
      if (!m) return "未找到秘籍：" + idOrName;
      LS.State.acquireManual(p, m, { initPct: LS.State.clamp(Number(pct) || 0, 0, 100) });
      LS.State.save(); LS.UI.renderAll();
      return "已收录《" + m.name + "》(" + LS.State.getBookPct(p, m.id) + "%)";
    },
    contrib: function (val) {
      var p = LS.State.current.player;
      p.contrib = Math.max(0, (p.contrib || 0) + Math.round(Number(val) || 0));
      LS.State.save(); LS.UI.renderAll();
      return "当前门派贡献：" + p.contrib;
    },
    _findNpc: function (q) {
      var s = LS.State.current;
      if (!s || !q) return null;
      for (var i = 0; i < s.npcs.length; i++) {
        if (s.npcs[i].id === q || s.npcs[i].name.indexOf(q) !== -1) return s.npcs[i];
      }
      return null;
    },
    money: function (liang) {
      var p = LS.State.current.player;
      LS.State.addWen(p, Math.round((Number(liang) || 0) * 1000));
      LS.State.save(); LS.UI.renderAll();
      return "当前随身现钱：" + LS.State.fmtWen(p.wen);
    },
    wen: function (w) {
      var p = LS.State.current.player;
      LS.State.addWen(p, Math.round(Number(w) || 0));
      LS.State.save(); LS.UI.renderAll();
      return "当前随身现钱：" + LS.State.fmtWen(p.wen);
    },
    auction: function (isBlack) {
      LS.Events.Auction.openNewSession(!!isBlack, false);
      LS.State.save(); LS.UI.renderAll();
      return "已开启拍卖会：" + (LS.State.current.auction ? LS.State.current.auction.title : "");
    },
    tp: function (x, y, z) {
      var p = LS.State.current.player;
      p.travel = null;
      p.x = LS.State.clamp(Number(x) || 0, -6, 6);
      p.y = LS.State.clamp(Number(y) || 0, -6, 6);
      p.z = LS.State.clamp(Number(z) || 0, -2, 2);
      LS.State.save(); LS.UI.renderAll();
      return "已瞬移至 (" + p.x + "," + p.y + "," + p.z + ") " + LS.World.getZoneTitle(p.x, p.y, p.z);
    },
    starve: function (days) {
      var p = LS.State.current.player;
      p.starveDays = Math.max(0, Math.round(Number(days) || 0));
      LS.Events.refreshResultTraits(p);
      LS.State.save(); LS.UI.renderAll();
      return "当前断粮天数：" + p.starveDays + " / " + LS.World.getMaxStarveDays(p);
    },
    heal: function () {
      var p = LS.State.current.player;
      p.alive = true;
      p.stamina = 100;
      p.starveDays = 0;
      p.seekingLivelihood = false;
      p.activeOverrideTag = "";
      p.chronics = [];
      p.hidden.chronicProg = 0;
      LS.Data.BODY_PARTS.forEach(function (bp) { p.wounds[bp.id].ext = 0; p.wounds[bp.id].int = 0; });
      LS.Data.POISONS.forEach(function (po) { p.poisons[po.id] = 0; });
      LS.Events.refreshResultTraits(p);
      LS.State.save(); LS.UI.renderAll();
      return "已满血满状态清饥饿除暗疾";
    },
    skill: function (id, lv) {
      var p = LS.State.current.player;
      if (!p.skills[id]) return "未知技艺ID：" + id;
      p.skills[id].lv = LS.State.clamp(Number(lv) || 0, 0, 220);
      LS.State.save(); LS.UI.renderAll();
      return LS.Data.getSkillName(id) + " -> " + p.skills[id].lv;
    },
    allSkills: function (lv) {
      var p = LS.State.current.player;
      var v = LS.State.clamp(Number(lv) || 60, 0, 220);
      Object.keys(p.skills).forEach(function (k) { p.skills[k].lv = v; });
      LS.State.save(); LS.UI.renderAll();
      return "全部26项技艺已设为 " + v;
    },
    item: function (id, count) {
      LS.State.addItem(LS.State.current.player, id, Number(count) || 1);
      LS.State.save(); LS.UI.renderAll();
      return "已添加 " + id + " x" + (Number(count) || 1);
    },
    skip: function (days) {
      var d = Math.min(3650, Math.max(1, Number(days) || 1));
      for (var i = 0; i < d; i++) {
        if (!LS.State.current.player.alive) break;
        LS.World.stepDay(false);
      }
      return "已推演至 " + LS.State.formatDate();
    },
    summon: function (nameOrId) {
      var n = this._findNpc(nameOrId);
      if (!n) return "未找到NPC：" + nameOrId;
      var p = LS.State.current.player;
      n.x = p.x; n.y = p.y; n.z = p.z;
      LS.State.save(); LS.UI.renderAll();
      return "已将【" + n.name + "】召唤至 (" + p.x + "," + p.y + "," + p.z + ")";
    },
    rel: function (nameOrId, delta, title) {
      var n = this._findNpc(nameOrId);
      if (!n) return "未找到NPC：" + nameOrId;
      var p = LS.State.current.player;
      LS.State.adjustRel(n, p, delta || {}, title);
      LS.State.adjustRel(p, n, delta || {}, title);
      LS.State.save(); LS.UI.renderAll();
      return "已更新与【" + n.name + "】的关系";
    },
    orphan: function (age) {
      var p = LS.State.current.player;
      var cAge = LS.State.clamp(Number(age) || 5, 2, 12);
      LS.Events.pushUrgent({
        type: "orphan_aftermath",
        parentId: "dev_enemy",
        parentName: "萧铁山",
        childAge: cAge,
        x: p.x, y: p.y, z: p.z,
        title: "仇敌【萧铁山】伏诛后遗下一名 " + cAge + " 岁幼童",
        desc: "测试急报：瓦砾旁蜷缩着一名 " + cAge + " 岁孩童，正是仇敌骨肉。",
        options: ["隐瞒身世收养膝下", "留些碎银托付乡邻寺庙", "拂袖离去任其自生自灭"]
      });
      LS.UI.renderAll();
      return "已塞入遗孤测试急报（" + cAge + "岁）";
    },
    dump: function () {
      var brief = LS.State.buildWorldBriefing();
      console.log(brief);
      console.log("完整世界状态对象：", LS.State.current);
      return brief;
    }
  };
  window.dev = LS.Dev;

  window.addEventListener("DOMContentLoaded", function () {
    LS.UI.init();
    if (window.console && console.info) {
      console.info("《乱世》EA v2.0.1 洛州界（模块化 + 移动端四主屏）已就绪。按 F12 在控制台输入 dev.help() 可查看调试命令。");
    }
  });
})(window.LS = window.LS || {});
