(function (LS) {
  "use strict";

  // ===========================================================================
  // EA v2.2.1 独立【日程（挂机）】工作台视图（ui_schedule.js）
  // 展示每日动态精力条、身份必办占槽、自选功课队列、「明面正课 × 街巷自走」连续占比与停表节点
  // ===========================================================================
  LS.UI = LS.UI || {};

  function esc(str) { return LS.UI.esc(str); }

  LS.extend(LS.UI, {
    openSchedulePage: function () {
      if (this.isMobile()) {
        this.setMobileScreen("schedule");
      } else {
        this.setDeskModule("schedule");
      }
    },

    buildScheduleModuleHtml: function (s, p) {
      if (!LS.Schedule) return "<div class='card'>日程模块未就绪</div>";
      var sc = LS.Schedule.ensureSchedule(p);
      var pv = LS.Schedule.computeSchedulePreview(p);
      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var hasShelter = (t.hasMarket || t.hasPostStation) && p.z === 0;
      var atMess = LS.Events.isAtFundedSectHQ(p);
      var dailyLodCost = atMess ? 0 : LS.World.calcLodgingCost(p.lodging || "inn", p.x, p.y, hasShelter);
      if (!atMess && pv.duty.postType === "apprentice" && pv.duty.onSite && (p.lodging || "inn") === "inn") {
        dailyLodCost = Math.max(6, dailyLodCost - 14);
      }
      var passiveIn = (LS.Industry && LS.Industry.getExpectedDailyPassiveWen) ? LS.Industry.getExpectedDailyPassiveWen(p) : 0;
      var netFixed = passiveIn - dailyLodCost;
      var netFixedStr = netFixed === 0 ? "0文" : ((netFixed > 0 ? "+" : "-") + LS.State.fmtWen(Math.abs(netFixed)));
      var totalWallet = LS.State.getTotalWen(p);
      var runwayHtml = "";
      if (atMess) {
        runwayHtml = "<span class='green'>山门公厨管饱 · 宿食无忧</span>";
      } else if (netFixed >= 0) {
        runwayHtml = "<span class='green'>进项足以抵支 · 衣食无虞</span>";
      } else {
        var coverDays = Math.floor(totalWallet / Math.max(1, -netFixed));
        var covCls = coverDays <= 3 ? "red" : (coverDays <= 10 ? "gold" : "green");
        runwayHtml = "现存钱钞约可支应 <strong class='" + covCls + "'>" + coverDays + " 日</strong> 食宿";
      }

      var dutyPct = Math.min(100, Math.round((pv.duty.plannedCost / Math.max(1, pv.maxE)) * 100));
      var taskE = Math.max(0, pv.usedE - pv.duty.plannedCost);
      var taskPct = Math.min(100 - dutyPct, Math.round((taskE / Math.max(1, pv.maxE)) * 100));
      var freePct = Math.max(0, 100 - dutyPct - taskPct);

      var lodMeta = LS.Data.getLodgingMeta(p.lodging || "inn");
      var spd = s.speed || 0;

      // 1. 顶部精力总览与启停卡
      var overviewBody =
        "<div style='display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px'>" +
        "<div>今日可用精力上限：<strong class='gold' style='font-size:15px'>" + pv.maxE + "</strong> " +
        "<span class='muted' style='font-size:11.5px'>（起居：" + (atMess ? "山门公厨100" : (esc(lodMeta.name) + (p.lodging === "deluxe" ? " 120" : (p.lodging === "camp" ? " 80" : " 100")))) + " · 随体魄及饥伤动态浮动）</span></div>" +
        "<div class='btn-grid'>" +
        "<button class='btn btn-sm " + (spd === 0 ? "btn-gold" : "") + "' onclick='LS.World.setSpeed(0)'>⏸ 暂停</button>" +
        "<button class='btn btn-sm " + (spd === 1 ? "btn-gold" : "") + "' onclick='LS.World.setSpeed(1)'>▶ 1x挂机</button>" +
        "<button class='btn btn-sm " + (spd === 3 ? "btn-gold" : "") + "' onclick='LS.World.setSpeed(3)'>▶▶ 3x挂机</button>" +
        "<button class='btn btn-sm " + (spd === 9 ? "btn-gold" : "") + "' onclick='LS.World.setSpeed(9)'>⚡ 极速挂机</button>" +
        "<button class='btn btn-sm' onclick='LS.UI.schedResetDefault()'>恢复推荐排程</button>" +
        "<button class='btn btn-sm' onclick='LS.UI.schedClearAll()'>全留白自由闯荡</button>" +
        "</div></div>" +
        "<div class='sched-energy-bar'>" +
        (dutyPct > 0 ? ("<div class='seb-seg duty' style='width:" + dutyPct + "%' title='当差本分 " + pv.duty.plannedCost + "精力'>当值 " + pv.duty.plannedCost + "</div>") : "") +
        (taskPct > 0 ? ("<div class='seb-seg plan' style='width:" + taskPct + "%' title='自选功课 " + taskE + "精力'>功课 " + taskE + "</div>") : "") +
        (freePct > 0 ? ("<div class='seb-seg free' style='width:" + freePct + "%' title='闲暇留白 " + pv.freeE + "精力'>留白 " + pv.freeE + "</div>") : "") +
        "</div>" +
        "<div class='kv-grid' style='margin-top:7px;font-size:11.5px'>" +
        "<div>日常固定收支：<strong class='" + (netFixed >= 0 ? "green" : "gold") + "'>" + netFixedStr + "/日</strong> <span class='muted'>(坐班恒产+" + LS.State.fmtWen(passiveIn) + " / 食宿-" + LS.State.fmtWen(dailyLodCost) + ")</span></div>" +
        "<div>盘缠食宿余裕：" + runwayHtml + "</div>" +
        "</div>";

      // 2. 当前排程队列与专修方向卡
      var quota = p.factionId ? LS.State.getDutyQuota(p) : 0;
      var sectChkHtml = (p.factionId && quota > 0)
        ? ("<label style='font-size:11.5px;cursor:pointer;display:inline-flex;align-items:center;gap:4px;margin-left:8px'><input type='checkbox' " +
           (sc.prioritizeSectDuty !== false ? "checked" : "") +
           " onchange='LS.UI.schedToggleSectDuty(this.checked)' /> 未满月度应卯(" + (p.monthDutyDays || 0) + "/" + quota + "日)时优先拨 50 精力当差</label>")
        : "";

      var dutyRowHtml =
        "<div class='sched-row mandatory'>" +
        "<div><span class='tag tag-gold'>当差本分</span> <strong>" + esc(pv.duty.title) + "</strong>" + sectChkHtml + "</div>" +
        "<span class='gold'>耗 " + pv.duty.plannedCost + " 精力</span></div>";

      var fittedMap = {};
      pv.fitted.forEach(function (f) { fittedMap[f.idx] = true; });

      var queueHtml = (sc.tasks && sc.tasks.length) ? sc.tasks.map(function (tk, idx) {
        var meta = LS.Schedule.getTaskMeta(tk.type);
        var isFit = !!fittedMap[idx];
        var extraLabel = "";
        if (tk.type === "train_craft") {
          extraLabel = " · 专攻【" + esc(LS.Data.getSkillName(sc.craftSkillId || "yishu")) + "】";
        } else if (tk.type === "train_martial") {
          var tf = p.trainFocus || "auto";
          extraLabel = " · " + (tf === "auto" ? "主修+补齐内功" : (tf === "solo" ? "闭门主修" : ("专修【" + esc(LS.Data.getSkillName(tf)) + "】")));
        } else if (tk.type === "work_job") {
          var jm = LS.Data.JOBS.filter(function (j) { return j.id === (p.jobId || "auto"); })[0];
          extraLabel = " · " + esc(jm ? jm.name : "择优合法活计");
        }
        return "<div class='sched-row " + (isFit ? "active" : "overflow") + "'>" +
          "<div><span class='tag " + (isFit ? "tag-green" : "tag-red") + "'>" + (isFit ? ("序" + (idx + 1) + "·执行") : "超额暂搁") + "</span> " +
          "<strong>" + esc(meta.name) + "</strong><span class='gold'>" + extraLabel + "</span>" +
          "<div class='muted' style='font-size:11px'>" + esc(meta.desc) + "</div></div>" +
          "<div style='display:flex;align-items:center;gap:4px;flex-shrink:0'>" +
          "<span class='blue' style='font-size:11.5px;margin-right:4px'>-" + meta.cost + "精力</span>" +
          "<button class='btn btn-sm' " + (idx === 0 ? "disabled" : "") + " onclick='LS.UI.schedMoveTask(" + idx + ",-1)'>↑</button>" +
          "<button class='btn btn-sm' " + (idx === sc.tasks.length - 1 ? "disabled" : "") + " onclick='LS.UI.schedMoveTask(" + idx + ",1)'>↓</button>" +
          "<button class='btn btn-sm btn-danger' onclick='LS.UI.schedRemTask(" + idx + ")'>×</button>" +
          "</div></div>";
      }).join("") : "<div class='muted' style='padding:8px 4px;font-size:12px'>当前未排任何自选功课，闲余精力皆随性游历街巷、静养调息。</div>";

      // 武学与 18 项百工科目快捷选择器
      var craftItems = [];
      (LS.Data.SKILL_GROUPS || []).forEach(function (g) {
        (g.items || []).forEach(function (it) {
          if (LS.Data.MARTIAL_ALL_SKILLS.indexOf(it.id) === -1) craftItems.push(it);
        });
      });
      var craftBtns = craftItems.map(function (it) {
        var act = (sc.craftSkillId || "yishu") === it.id;
        return "<button class='btn btn-sm " + (act ? "btn-gold" : "") + "' onclick='LS.UI.schedSetCraft(\"" + it.id + "\")'>" +
          esc(it.name) + "(" + ((p.skills[it.id] && p.skills[it.id].lv) || 0) + ")</button>";
      }).join("");

      var martialOpts = [{ id: "auto", name: "智能主修+补内功" }, { id: "solo", name: "闭门苦修(拒切磋)" }]
        .concat(LS.Data.MARTIAL_ALL_SKILLS.map(function (sid) {
          return { id: sid, name: LS.Data.getSkillName(sid) + "(" + ((p.skills[sid] && p.skills[sid].lv) || 0) + ")" };
        }));
      var martialBtns = martialOpts.map(function (o) {
        var act = (p.trainFocus || "auto") === o.id;
        return "<button class='btn btn-sm " + (act ? "btn-gold" : "") + "' onclick='LS.UI.setTrainFocus(\"" + o.id + "\")'>" + esc(o.name) + "</button>";
      }).join("");

      var queueCardBody =
        dutyRowHtml + queueHtml +
        "<div style='margin-top:8px;padding-top:7px;border-top:1px dashed var(--border)'>" +
        "<div class='muted' style='font-size:11px;margin-bottom:4px'>【演武修习】指定科目：</div><div class='btn-grid' style='margin-bottom:6px'>" + martialBtns + "</div>" +
        "<div class='muted' style='font-size:11px;margin-bottom:4px'>【百工专修】指定技艺（18项民生百工）：</div><div class='btn-grid'>" + craftBtns + "</div>" +
        "</div>";

      // 3. 可添加事项池与关键节点停表开关
      var catalogHtml = LS.Schedule.TASK_CATALOG.map(function (m) {
        var full = (sc.tasks || []).length >= 5;
        return "<div class='job-card'>" +
          "<div><div style='display:flex;justify-content:space-between;align-items:center'>" +
          "<strong>" + esc(m.name) + "</strong><span class='tag tag-blue'>" + m.cost + " 精力</span></div>" +
          "<div class='muted' style='font-size:11px;margin-top:3px'>" + esc(m.desc) + "</div></div>" +
          "<div style='text-align:right;margin-top:5px'>" +
          "<button class='btn btn-sm btn-gold' " + (full ? "disabled" : "") + " onclick='LS.UI.schedAddTask(\"" + m.type + "\")'>" +
          (full ? "队列已满(5项)" : "+ 添入日程") + "</button></div></div>";
      }).join("");

      var po = sc.pauseOn || {};
      var pauseBody =
        "<div class='kv-grid' style='font-size:12px;margin-bottom:8px'>" +
        "<label style='cursor:pointer'><input type='checkbox' " + (s.autoPauseMonthlyReport ? "checked" : "") + " onchange='LS.UI.toggleAutoPauseMonthlyReport(this.checked)' /> 每月30日《江湖月报》停表</label>" +
        "<label style='cursor:pointer'><input type='checkbox' " + (s.autoPauseUrgent ? "checked" : "") + " onchange='LS.UI.toggleAutoPauseUrgent(this.checked)' /> 遇当面危机/江湖急报停表</label>" +
        "<label style='cursor:pointer'><input type='checkbox' " + (po.manualDone !== false ? "checked" : "") + " onchange='LS.UI.schedTogglePause(\"manualDone\",this.checked)' /> 在修秘籍读满100%或卡瓶颈停表</label>" +
        "<label style='cursor:pointer'><input type='checkbox' " + (po.breakGate !== false ? "checked" : "") + " onchange='LS.UI.schedTogglePause(\"breakGate\",this.checked)' /> 技艺新修满触及破阶玄关停表</label>" +
        "<label style='cursor:pointer'><input type='checkbox' " + (po.lowFunds !== false ? "checked" : "") + " onchange='LS.UI.schedTogglePause(\"lowFunds\",this.checked)' /> 盘缠不足支付明日宿费时停表</label>" +
        "<label style='cursor:pointer'><input type='checkbox' " + (po.heavyWound !== false ? "checked" : "") + " onchange='LS.UI.schedTogglePause(\"heavyWound\",this.checked)' /> 重伤奇毒致可用精力跌破58停表</label>" +
        "</div>" +
        "<div class='wb-grid'>" + catalogHtml + "</div>";

      return this.renderModCard({
        id: "mc_sched_overview",
        span: 12,
        badge: "每日精力",
        title: "起居精力总览与日常收支",
        noFold: true,
        body: overviewBody
      }) +
      this.renderModCard({
        id: "mc_sched_queue",
        span: 6,
        badge: "今日课表",
        title: "当值本分与每日功课顺序 (" + (sc.tasks ? sc.tasks.length : 0) + "/5项)",
        noFold: true,
        body: queueCardBody
      }) +
      this.renderModCard({
        id: "mc_sched_pool",
        span: 6,
        badge: "停表与事项池",
        title: "倍速节点停表设置 · 点选添入日常事项",
        noFold: true,
        body: pauseBody
      });
    },

    schedAddTask: function (type) {
      this.act(function () { LS.Schedule.addTask(LS.State.current.player, type); });
      this.renderIntentBar();
    },
    schedRemTask: function (idx) {
      this.act(function () { LS.Schedule.removeTask(LS.State.current.player, idx); });
      this.renderIntentBar();
    },
    schedMoveTask: function (idx, dir) {
      this.act(function () { LS.Schedule.moveTask(LS.State.current.player, idx, dir); });
      this.renderIntentBar();
    },
    schedResetDefault: function () {
      this.act(function () { LS.Schedule.initDefaultSchedule(LS.State.current.player); });
      this.renderIntentBar();
    },
    schedClearAll: function () {
      this.act(function () { LS.Schedule.clearTasks(LS.State.current.player); });
      this.renderIntentBar();
    },
    schedSetCraft: function (sid) {
      this.act(function () {
        var sc = LS.Schedule.ensureSchedule(LS.State.current.player);
        sc.craftSkillId = sid;
      });
      this.renderIntentBar();
    },
    schedToggleSectDuty: function (checked) {
      this.act(function () {
        var sc = LS.Schedule.ensureSchedule(LS.State.current.player);
        sc.prioritizeSectDuty = !!checked;
      });
      this.renderIntentBar();
    },
    schedTogglePause: function (key, checked) {
      this.act(function () {
        var sc = LS.Schedule.ensureSchedule(LS.State.current.player);
        sc.pauseOn[key] = !!checked;
      });
    }
  });
})(window.LS = window.LS || {});
