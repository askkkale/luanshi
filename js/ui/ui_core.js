(function (LS) {
  "use strict";

  function esc(str) {
    return String(str === undefined || str === null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escJsArg(str) {
    var jsSafe = String(str === undefined || str === null ? "" : str)
      .replace(/\\/g, "\\\\")
      .replace(/\r|\n/g, " ")
      .replace(/"/g, '\\"')
      .replace(/'/g, "\\'");
    return esc(jsSafe);
  }

  var PIN_STORE_KEY = "luanshi_v216_pinned_cards";
  var FOLD_STORE_KEY = "luanshi_v216_folded_cards";

  function loadJsonSetting(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return fallback;
  }

  function saveJsonSetting(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  LS.UI = LS.UI || {};

  LS.extend(LS.UI, {
    esc: esc,
    escJsArg: escJsArg,
    deskModule: "map",
    leftTab: "left-char",
    charCollapsed: false,
    mobileScreen: "jianghu",
    mobileWorkTab: "duty",
    mobileWorldTab: "npcs",
    deskWorkTab: "all",
    boardTab: "all",
    reportIdx: 0,
    logFilter: "all",
    wealthTab: "jobs",
    npcFilter: "here",
    npcQuery: "",
    gravesHereExpanded: false,
    mobileZoom7: true,
    selectedMapCell: null,
    pinnedIds: ["pin_omen", "pin_break", "pin_estate"],
    foldedCards: {},
    pointerDown: false,
    pendingRender: false,
    _pointerTimer: null,

    notify: function (msg) {
      if (this.toast) {
        this.toast(msg);
      } else {
        LS.State.addLog("normal", String(msg || ""));
        this.renderLogs();
      }
    },

    isMobile: function () {
      return typeof window !== "undefined" && window.innerWidth <= 1080;
    },

    setHtmlKeepScroll: function (elId, html) {
      var el = document.getElementById(elId);
      if (!el) return;
      var prevTop = el.scrollTop;
      el.innerHTML = html;
      if (prevTop > 0) el.scrollTop = prevTop;
    },

    // 标准化积木模块卡片外壳（支持分类角标、折叠记忆、桌面左栏钉选）
    renderModCard: function (opts) {
      var o = opts || {};
      var cid = o.id || "card_anon";
      var span = o.span || 12;
      var badge = o.badge ? ("<span class='mod-cat-tag'>" + esc(o.badge) + "</span>") : "";
      var sub = o.sub ? ("<span class='mod-sub'>" + o.sub + "</span>") : "";
      var folded = !!this.foldedCards[cid];
      var pinHtml = "";
      if (o.pinId && !this.isMobile()) {
        var isPinned = this.pinnedIds.indexOf(o.pinId) !== -1;
        pinHtml = "<button class='mod-icon-btn " + (isPinned ? "active" : "") + "' title='" + (isPinned ? "从左侧命盘取消钉选" : "钉选到左侧命盘栏实时监控") + "' onclick='LS.UI.togglePinCard(\"" + escJsArg(o.pinId) + "\")'>" + (isPinned ? "📌已钉" : "📌钉选") + "</button>";
      }
      var foldBtn = o.noFold
        ? ""
        : "<button class='mod-icon-btn' onclick='LS.UI.toggleFoldCard(\"" + escJsArg(cid) + "\")'>" + (folded ? "展开 ▾" : "收起 ▴") + "</button>";
      var bdrStyle = o.borderColor ? (" style='border-color:" + o.borderColor + "'") : "";
      return "<article class='mod-card span-" + span + (folded ? " is-folded" : "") + "'" + bdrStyle + ">" +
        "<header class='mod-card-head'>" +
        "<div class='mod-card-title'>" + badge + "<span class='taiwu-serif'>" + (o.titleHtml || esc(o.title || "")) + "</span></div>" +
        "<div class='mod-card-tools'>" + sub + pinHtml + foldBtn + "</div>" +
        "</header>" +
        (folded ? "" : ("<div class='mod-card-body'>" + (o.body || "") + "</div>")) +
        "</article>";
    },

    toggleFoldCard: function (cardId) {
      this.foldedCards[cardId] = !this.foldedCards[cardId];
      saveJsonSetting(FOLD_STORE_KEY, this.foldedCards);
      this.renderAll(true);
    },

    togglePinCard: function (pinId) {
      var idx = this.pinnedIds.indexOf(pinId);
      if (idx !== -1) {
        this.pinnedIds.splice(idx, 1);
        this.notify("已取消左栏钉选监控");
      } else {
        this.pinnedIds.unshift(pinId);
        if (this.pinnedIds.length > 5) this.pinnedIds.length = 5;
        if (this.charCollapsed) {
          this.charCollapsed = false;
          document.body.classList.remove("char-collapsed");
        }
        this.notify("已钉选至左栏实时监控");
      }
      saveJsonSetting(PIN_STORE_KEY, this.pinnedIds);
      this.renderAll(true);
    },

    toggleCharSidebar: function () {
      this.charCollapsed = !this.charCollapsed;
      document.body.classList.toggle("char-collapsed", this.charCollapsed);
      var btn = document.getElementById("btn-toggle-char");
      if (btn) btn.textContent = this.charCollapsed ? "» 展开命盘" : "« 收起命盘";
    },

    toggleThemeQuick: function () {
      var cur = document.documentElement.getAttribute("data-theme") || "ink";
      var next = cur === "ink" ? "paper" : "ink";
      if (this.setTaiwuTheme) this.setTaiwuTheme(next);
    },

    pauseForReading: function () {
      var s = LS.State.current;
      if (s && s.speed > 0 && LS.World && LS.World.setSpeed) {
        LS.World.setSpeed(0);
      }
    },

    setDeskModule: function (modId) {
      this.deskModule = modId || "map";
      if (this.deskModule === "report" && LS.State.current) {
        LS.State.current.unreadMonthlyReport = false;
        this.pauseForReading();
      }
      document.body.setAttribute("data-desk-mod", this.deskModule);
      document.querySelectorAll("#mod-rail .rail-btn").forEach(function (b) {
        b.classList.toggle("active", b.getAttribute("data-mod") === modId);
      });
      this.renderAll(true);
    },

    jumpToMonthlyReport: function () {
      if (LS.State.current) LS.State.current.unreadMonthlyReport = false;
      this.pauseForReading();
      this.reportIdx = 0;
      if (this.isMobile()) {
        this.mobileScreen = "jianghu";
        this.logFilter = "mreport";
        this.syncMobileNavUI();
        document.querySelectorAll(".log-filters .chip").forEach(function (c) {
          c.classList.toggle("active", c.getAttribute("data-filter") === "mreport");
        });
        this.renderAll(true);
      } else {
        this.setDeskModule("report");
      }
    },

    onMonthlyReportGenerated: function () {
      var s = LS.State.current;
      if (!s) return;
      if (s.autoPauseMonthlyReport) {
        this.notify("新卷《江湖月报》已送达并自动暂停，点击「📜 月报」可展读");
      } else if (!s.silentMonthlyReport) {
        this.notify("新卷《江湖月报》已出炉，点击顶栏「📜 月报」可展读（点开自动暂停）");
      }
    },

    syncPauseCheckboxes: function () {
      var s = LS.State.current;
      if (!s) return;
      var chkUrg = document.getElementById("chk-urgent-pause");
      if (chkUrg) chkUrg.checked = !!s.autoPauseUrgent;
      var chkRep = document.getElementById("chk-report-pause");
      if (chkRep) chkRep.checked = !!s.autoPauseMonthlyReport;
    },

    toggleAutoPauseMonthlyReport: function (checked) {
      if (!LS.State.current) return;
      LS.State.current.autoPauseMonthlyReport = !!checked;
      this.syncPauseCheckboxes();
      LS.State.save();
      this.renderAll(true);
    },

    toggleSilentMonthlyReport: function (checked) {
      if (!LS.State.current) return;
      LS.State.current.silentMonthlyReport = !!checked;
      LS.State.save();
      this.renderAll(true);
    },

    init: function () {
      var self = this;
      this.pinnedIds = loadJsonSetting(PIN_STORE_KEY, ["pin_omen", "pin_break", "pin_estate"]);
      this.foldedCards = loadJsonSetting(FOLD_STORE_KEY, {});
      this.bindTabs();
      this.bindControls();

      var onWorldBooted = function () {
        self.syncPauseCheckboxes();
        self.renderIntentBar();
        self.updateSpeedButtons();
        self.syncMobileNavUI();
        self.renderAll(true);
        if (LS.State.current && !LS.State.current.destinyConfirmed && self.openDestinyModal) {
          self.openDestinyModal(false);
        }
      };
      if (LS.State.bootWorld) {
        LS.State.bootWorld(onWorldBooted);
      } else {
        LS.State.loadOrInit();
        onWorldBooted();
      }

      var clearHold = function () {
        if (self._pointerTimer) { clearTimeout(self._pointerTimer); self._pointerTimer = null; }
        if (!self.pointerDown) return;
        self.pointerDown = false;
        if (self.pendingRender) {
          self.pendingRender = false;
          self.renderAll(true);
        }
      };
      var markHold = function () {
        self.pointerDown = true;
        if (self._pointerTimer) clearTimeout(self._pointerTimer);
        self._pointerTimer = setTimeout(clearHold, 900);
      };
      document.addEventListener("pointerdown", markHold, true);
      document.addEventListener("pointerup", clearHold, true);
      document.addEventListener("pointercancel", clearHold, true);
      window.addEventListener("blur", clearHold);
      var resizeTimer = null;
      window.addEventListener("resize", function () {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
          self.syncMobileNavUI();
          self.renderAll(true);
        }, 120);
      });
    },

    setMobileScreen: function (scr) {
      this.mobileScreen = scr || "jianghu";
      var sheet = document.getElementById("mobile-intent-sheet");
      if (sheet) sheet.classList.add("hidden");
      this.syncMobileNavUI();
      this.renderAll(true);
    },

    syncMobileNavUI: function () {
      var self = this;
      document.body.setAttribute("data-mobile-screen", this.mobileScreen);
      document.body.setAttribute("data-desk-mod", this.deskModule);
      document.querySelectorAll("#mobile-nav .mnav-btn").forEach(function (btn) {
        btn.classList.toggle("active", btn.getAttribute("data-screen") === self.mobileScreen);
      });
      document.querySelectorAll("#mod-rail .rail-btn").forEach(function (btn) {
        btn.classList.toggle("active", btn.getAttribute("data-mod") === self.deskModule);
      });
    },

    setLeftTab: function (tabId) {
      var target = tabId || "left-char";
      this.leftTab = target;
      document.querySelectorAll("#col-char .panel-tabs .tab").forEach(function (b) {
        b.classList.toggle("active", b.getAttribute("data-tab") === target);
      });
      document.querySelectorAll("#col-char .tab-pane").forEach(function (p) {
        p.classList.toggle("active", p.id === target);
      });
      this.renderAll(true);
    },

    bindTabs: function () {
      var self = this;
      document.querySelectorAll(".panel-tabs .tab").forEach(function (btn) {
        if (btn.getAttribute("onclick")) return;
        btn.addEventListener("click", function () {
          var parent = btn.closest(".panel");
          var tabId = btn.getAttribute("data-tab");
          parent.querySelectorAll(".tab").forEach(function (b) { b.classList.remove("active"); });
          parent.querySelectorAll(".tab-pane").forEach(function (p) { p.classList.remove("active"); });
          btn.classList.add("active");
          var pane = document.getElementById(tabId);
          if (pane) pane.classList.add("active");
          self.renderAll(true);
        });
      });
    },

    confirmHardReset: function () {
      var html =
        "<div class='card dead-banner' style='border-color:var(--red)'>" +
        "<div class='card-title'><span class='red'>确认彻底毁灭并重开乱世？</span></div>" +
        "<div style='font-size:12.5px;margin-bottom:10px'>此操作将彻底清空当前时间线、所有人物恩怨、历世家史与前世遗冢，重新生成第 1 世全新洛州界（不可撤销）。</div>" +
        "<div class='btn-grid'>" +
        "<button class='btn btn-danger' onclick='LS.UI.executeHardReset()'>确认毁灭重开</button>" +
        "<button class='btn' onclick='LS.UI.closeModal()'>取消返回</button>" +
        "</div></div>";
      this.openModal("重开新乱世确认", html);
    },

    executeHardReset: function () {
      var self = this;
      LS.World.setSpeed(0);
      var finishReset = function () {
        LS.State.createNewWorld();
        self.selectedMapCell = null;
        self.reportIdx = 0;
        self.syncPauseCheckboxes();
        self.closeModal();
        self.renderIntentBar();
        self.updateSpeedButtons();
        self.renderAll(true);
        if (self.openDestinyModal) {
          self._destinyDrafts = [];
          self.openDestinyModal(false);
        } else {
          self.notify("已重开第 1 世全新乱世");
        }
      };
      if (LS.Storage && LS.Storage.clearAll) {
        LS.Storage.clearAll(LS.Data.SAVE_KEY, LS.Data.LEGACY_SAVE_KEYS, finishReset);
      } else {
        finishReset();
      }
    },

    toggleAutoPauseUrgent: function (checked) {
      LS.State.current.autoPauseUrgent = !!checked;
      this.syncPauseCheckboxes();
      LS.State.save();
    },

    bindControls: function () {
      var self = this;
      var stepBtn = document.getElementById("btn-step");
      if (stepBtn) {
        stepBtn.addEventListener("click", function () {
          self.pointerDown = false;
          LS.World.stepDay(false);
        });
      }
      document.querySelectorAll(".speed-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
          self.pointerDown = false;
          LS.World.setSpeed(Number(btn.getAttribute("data-speed")));
        });
      });
      document.querySelectorAll(".log-filters .chip").forEach(function (chip) {
        chip.addEventListener("click", function () {
          document.querySelectorAll(".log-filters .chip").forEach(function (c) { c.classList.remove("active"); });
          chip.classList.add("active");
          self.logFilter = chip.getAttribute("data-filter");
          if (self.logFilter === "mreport" && LS.State.current) {
            LS.State.current.unreadMonthlyReport = false;
            self.pauseForReading();
          }
          self.renderLogs();
          self.syncUnreadBadges();
        });
      });

      this.syncPauseCheckboxes();
      var chkPause = document.getElementById("chk-urgent-pause");
      if (chkPause) {
        chkPause.addEventListener("change", function () {
          self.toggleAutoPauseUrgent(chkPause.checked);
        });
      }
      var chkRepPause = document.getElementById("chk-report-pause");
      if (chkRepPause) {
        chkRepPause.addEventListener("change", function () {
          self.toggleAutoPauseMonthlyReport(chkRepPause.checked);
        });
      }

      document.getElementById("btn-urgent-box").addEventListener("click", function () {
        self.openUrgentModal();
      });
      document.getElementById("btn-save-modal").addEventListener("click", function () {
        self.openSaveModal();
      });
      var btnMobileSys = document.getElementById("btn-mobile-sys");
      if (btnMobileSys) {
        btnMobileSys.addEventListener("click", function () {
          self.openSaveModal();
        });
      }
      document.getElementById("btn-hard-reset").addEventListener("click", function () {
        self.confirmHardReset();
      });

      var overlay = document.getElementById("modal-overlay");
      document.getElementById("modal-close").addEventListener("click", function () {
        overlay.classList.add("hidden");
      });
      overlay.addEventListener("click", function (ev) {
        if (ev.target === overlay) overlay.classList.add("hidden");
      });
    },

    openModal: function (title, html) {
      document.getElementById("modal-title").textContent = title;
      document.getElementById("modal-body").innerHTML = html;
      document.getElementById("modal-overlay").classList.remove("hidden");
    },

    closeModal: function () {
      document.getElementById("modal-overlay").classList.add("hidden");
    },

    // 手机端 36px 拇指控制坞动作
    mobileTogglePlay: function () {
      var s = LS.State.current;
      if (!s || !s.player || !s.player.alive) return;
      this.pointerDown = false;
      LS.World.setSpeed(s.speed > 0 ? 0 : (this._lastRunSpeed || 1));
    },

    mobileStepDay: function () {
      var s = LS.State.current;
      if (!s || !s.player || !s.player.alive) return;
      this.pointerDown = false;
      LS.World.stepDay(false);
    },

    mobileCycleSpeed: function () {
      var s = LS.State.current;
      if (!s || !s.player || !s.player.alive) return;
      this.pointerDown = false;
      var cur = s.speed || 0;
      var next = cur <= 0 ? 1 : (cur === 1 ? 3 : (cur === 3 ? 9 : 1));
      this._lastRunSpeed = next;
      LS.World.setSpeed(next);
    },

    toggleMobileIntentSheet: function () {
      var sheet = document.getElementById("mobile-intent-sheet");
      if (!sheet) return;
      var willShow = sheet.classList.contains("hidden");
      if (willShow) {
        this.renderMobileIntentSheet();
        sheet.classList.remove("hidden");
      } else {
        sheet.classList.add("hidden");
      }
      this.syncThumbDock();
    },

    renderMobileIntentSheet: function () {
      var sheet = document.getElementById("mobile-intent-sheet");
      var s = LS.State.current;
      if (!sheet || !s || !s.player) return;
      var p = s.player;
      var curMeta = LS.Data.INTENTS.filter(function (x) { return x.id === p.intent; })[0] || LS.Data.INTENTS[0];
      var btns = LS.Data.INTENTS.map(function (it) {
        var act = p.intent === it.id;
        return "<button class='btn " + (act ? "btn-gold active" : "") + "' onclick='LS.UI.pickMobileIntent(\"" + it.id + "\")'>" +
          "<strong>" + esc(it.name) + "</strong><div class='muted' style='font-size:10.5px'>" + esc(it.desc) + "</div></button>";
      }).join("");
      sheet.innerHTML =
        "<div class='mis-head'><span>切换日常挂机志向（当前：<strong class='gold'>" + esc(curMeta.name) + "</strong>）</span>" +
        "<button class='btn btn-sm' onclick='LS.UI.toggleMobileIntentSheet()'>收起 ▾</button></div>" +
        "<div class='mis-grid'>" + btns + "</div>";
    },

    pickMobileIntent: function (intentId) {
      var sheet = document.getElementById("mobile-intent-sheet");
      if (sheet) sheet.classList.add("hidden");
      this.setIntent(intentId);
    },

    syncThumbDock: function () {
      var s = LS.State.current;
      if (!s || !s.player) return;
      var p = s.player;
      var playBtn = document.getElementById("mdock-play");
      var stepBtn = document.getElementById("mdock-step");
      var spdBtn = document.getElementById("mdock-speed");
      var intBtn = document.getElementById("mdock-intent");
      var sheet = document.getElementById("mobile-intent-sheet");
      if (!playBtn || !spdBtn || !intBtn) return;

      if (!p.alive) {
        playBtn.textContent = "已命陨";
        playBtn.disabled = true;
        if (stepBtn) stepBtn.disabled = true;
        spdBtn.disabled = true;
      } else {
        playBtn.disabled = false;
        if (stepBtn) stepBtn.disabled = false;
        spdBtn.disabled = false;
        if (s.speed > 0) this._lastRunSpeed = s.speed;
        playBtn.textContent = s.speed > 0 ? "⏸ 暂停" : "▶ 启程";
        playBtn.classList.toggle("running", s.speed > 0);
        var dispSpd = s.speed > 0 ? s.speed : (this._lastRunSpeed || 1);
        spdBtn.textContent = (dispSpd >= 9 ? "极速" : (dispSpd + "x")) + " ▸";
      }
      var itMeta = LS.Data.INTENTS.filter(function (x) { return x.id === p.intent; })[0] || LS.Data.INTENTS[0];
      var open = sheet && !sheet.classList.contains("hidden");
      intBtn.textContent = "志向：" + itMeta.name + (open ? " ▾" : " ▴");
    },

    updateSpeedButtons: function () {
      var sp = LS.State.current ? LS.State.current.speed : 0;
      document.querySelectorAll(".speed-btn").forEach(function (b) {
        b.classList.toggle("active", Number(b.getAttribute("data-speed")) === sp);
      });
      this.syncThumbDock();
    },

    renderIntentBar: function () {
      var wrap = document.getElementById("intent-bar");
      var s = LS.State.current;
      if (!s || !s.player) return;
      var p = s.player;
      if (wrap) {
        wrap.innerHTML = "";
        LS.Data.INTENTS.forEach(function (it) {
          var b = document.createElement("button");
          b.className = "btn btn-sm" + (p.intent === it.id ? " active" : "");
          b.textContent = it.name;
          b.title = it.desc;
          b.addEventListener("click", function () {
            LS.UI.setIntent(it.id);
          });
          wrap.appendChild(b);
        });
      }
      this.syncThumbDock();
    },

    setIntent: function (intentId) {
      var s = LS.State.current;
      var p = s.player;
      p.intent = intentId;
      LS.State.save();
      this.renderIntentBar();
      this.renderAll(true);
    },

    act: function (fn) {
      this.pointerDown = false;
      this.pendingRender = false;
      fn();
      LS.State.save();
      this.renderAll(true);
    },

    syncUnreadBadges: function () {
      var s = LS.State.current;
      if (!s) return;
      var hasUnread = !!s.unreadMonthlyReport;
      var topDot = document.getElementById("top-report-dot");
      var railDot = document.getElementById("rail-report-dot");
      var mChip = document.getElementById("chip-mobile-report");
      if (topDot) topDot.classList.toggle("hidden", !hasUnread);
      if (railDot) railDot.classList.toggle("hidden", !hasUnread);
      if (mChip) mChip.textContent = hasUnread ? "📜月报·新" : "📜月报";
    },

    renderMobileChrome: function (s, p) {
      var bar = document.getElementById("mobile-status-bar");
      if (!bar) return;

      var hereCount = 0;
      for (var i = 0; i < s.npcs.length; i++) {
        var n = s.npcs[i];
        if (n.alive && !n.prison && n.x === p.x && n.y === p.y && n.z === p.z) hereCount++;
      }
      var npcBadge = document.getElementById("mnav-npc-badge");
      if (npcBadge) npcBadge.textContent = hereCount;

      var subMap = document.getElementById("mnav-sub-map");
      if (subMap) subMap.textContent = "(" + p.x + "," + p.y + "," + p.z + ")";

      var subWork = document.getElementById("mnav-sub-work");
      if (subWork) {
        if (p.prison) {
          subWork.textContent = p.prison.executionDays ? ("死牢·" + p.prison.executionDays + "日") : ("州狱·" + p.prison.daysLeft + "日");
        } else if (p.cangue || (p.cangueDays || 0) > 0) {
          subWork.textContent = "戴枷·" + (p.cangue ? p.cangue.daysLeft : p.cangueDays) + "日";
        } else {
          var itMeta = LS.Data.INTENTS.filter(function (x) { return x.id === p.intent; })[0] || LS.Data.INTENTS[0];
          var roleSuffix = (p.estates && p.estates.length) ? "东家" : (p.jobSlotId ? "挂职" : (p.factionId ? "门人" : "坊市"));
          subWork.textContent = itMeta.name + "·" + roleSuffix;
        }
      }

      var wTotals = LS.State.totalWounds(p);
      var maxTol = Math.round(135 + p.attrs.con * 1.8);
      var healthPct = LS.State.clamp(Math.round(100 - (wTotals.sum / maxTol) * 100), 0, 100);
      var pTotal = LS.State.totalPoisons(p);
      var charDot = document.getElementById("mnav-char-dot");
      if (charDot) {
        var hasGateReady = Object.keys(p.skills || {}).some(function (sid) { return LS.State.isAtBreakGate && LS.State.isAtBreakGate(p, sid); });
        var needAlert = !p.alive || !!p.prison || healthPct <= 45 || (p.starveDays || 0) >= 2 || pTotal >= 25 || hasGateReady;
        charDot.classList.toggle("hidden", !needAlert);
      }

      if (!p.alive) {
        bar.innerHTML = "<div class='ms-dead'>【命陨立冢】点此进入【命盘】展读《本纪》或接管传人轮回 ▸</div>";
        return;
      }

      var hCls = healthPct <= 35 ? "red" : (healthPct <= 65 ? "gold" : "green");
      var sCls = p.stamina <= 25 ? "red" : (p.stamina <= 55 ? "gold" : "blue");
      var overrideTag = p.activeOverrideTag || (p.seekingLivelihood ? "迫于生计" : "");
      var statusRight = "";
      if (p.prison) {
        statusRight = "<span class='ms-pill red'>" + (p.prison.executionDays ? ("死牢余" + p.prison.executionDays + "日") : ("入狱余" + p.prison.daysLeft + "日")) + "</span>";
      } else if (p.cangue || (p.cangueDays || 0) > 0) {
        statusRight = "<span class='ms-pill red'>戴枷余" + (p.cangue ? p.cangue.daysLeft : p.cangueDays) + "日</span>";
      } else if ((p.starveDays || 0) > 0) {
        statusRight = "<span class='ms-pill red'>饿 " + p.starveDays + "/" + LS.World.getMaxStarveDays(p) + "日</span>";
      } else if (overrideTag) {
        statusRight = "<span class='ms-pill gold'>" + esc(overrideTag) + "</span>";
      } else if (pTotal >= 15) {
        statusRight = "<span class='ms-pill purple'>染毒 " + pTotal + "</span>";
      } else {
        statusRight = "<span class='muted' style='font-size:11px'>" + esc(p.name) + "·" + p.age + "岁 ▸</span>";
      }

      bar.innerHTML =
        "<div class='ms-metrics'>" +
        "<span>生机 <strong class='" + hCls + "'>" + healthPct + "%</strong></span>" +
        "<span>体力 <strong class='" + sCls + "'>" + p.stamina + "</strong></span>" +
        "<span>现钱 <strong class='gold'>" + LS.State.fmtWen(p.wen) + "</strong></span>" +
        (p.bankWen > 0 ? ("<span class='muted'>票" + LS.State.fmtWen(p.bankWen) + "</span>") : "") +
        "</div>" +
        "<div>" + statusRight + "</div>";
    },

    switchCenterLogTab: function (filterId) {
      this.logFilter = filterId || "all";
      document.querySelectorAll(".log-filters .chip").forEach(function (c) {
        c.classList.toggle("active", c.getAttribute("data-filter") === filterId);
      });
      if (this.isMobile() && this.mobileScreen !== "jianghu") {
        this.setMobileScreen("jianghu");
      } else {
        this.renderLogs();
      }
    },

    getFoldLogSignature: function (entry) {
      if (!entry || entry.major || entry.tag === "combat" || entry.tag === "world" || entry.cat === "combat" || entry.cat === "world") return "";
      var txt = String(entry.text || "");
      if (!txt || /晋升至\s*\d+|【(灵光顿悟|触及破阶玄关|破阶晋境|冲阶未果|药膳进补|灵散助破|风雨欲来|同业风声|行旅抵达|行旅受阻|路引定向|路引启程|手札记标|生计稍缓|入城求道|茶肆相交|闲聊打听|把酒言欢|以茶代酒|投其所好|赠礼结欢|雪中送炭|指点后进|商行进货|商行出货|购置兵刃|购置护甲|拍场)】/.test(txt)) {
        return "";
      }
      return txt
        .replace(/^（[^）]{2,6}）|(】)（[^）]{2,6}）/g, "$1")
        .replace(/\d+两\d+文|\d+文|[+]?\d+(?:\.\d+)?%|\d+\/\d+\s*级|(?:经验|熟练度|积淀)\s*\+\d+|进度\s*\d+\/\d+/g, "#");
    },

    renderLogs: function () {
      var s = LS.State.current;
      if (!s || !s.player) return;
      var p = s.player;
      var wayChip = document.getElementById("chip-center-waypoints");
      if (wayChip) {
        var noteCnt = Array.isArray(p.mapNotes) ? p.mapNotes.length : 0;
        wayChip.textContent = (!this.isMobile() && noteCnt > 0) ? ("📍手札(" + noteCnt + ")") : "📍手札";
      }

      var stream = document.getElementById("log-stream");
      if (!stream) return;

      var f = this.logFilter;
      if (f === "waypoints" && this.renderCenterWaypointsHtml) {
        var activeInp = document.activeElement;
        if (activeInp && (activeInp.id === "inp-center-mapnote" || activeInp.id === "inp-way-x" || activeInp.id === "inp-way-y" || activeInp.id === "inp-way-z")) {
          return;
        }
        var prevWTop = stream.scrollTop;
        stream.innerHTML = this.renderCenterWaypointsHtml(s, p);
        if (prevWTop > 0) stream.scrollTop = prevWTop;
        return;
      }
      if (f === "mreport" && this.buildMonthlyReportModuleHtml) {
        stream.innerHTML = "<div class='mod-grid'>" + this.buildMonthlyReportModuleHtml(s, p) + "</div>";
        return;
      }

      var list = s.logs.filter(function (l) {
        if (!l) return false;
        if (!l.cat && LS.State.classifyLogEntry) {
          var cls = LS.State.classifyLogEntry(l.tag, l.text, l.check);
          l.cat = cls.cat;
          l.major = cls.major;
        }
        if (f === "all") return true;
        if (f === "important") return !!l.major;
        return l.cat === f;
      });
      var folded = [];
      for (var i = 0; i < list.length; i++) {
        var item = list[i];
        var sig = this.getFoldLogSignature(item);
        var prev = folded.length > 0 ? folded[folded.length - 1] : null;
        if (sig && prev && prev._sig === sig) {
          prev._cnt += 1;
          prev._oldestTime = item.time || ("Day " + item.tick);
        } else {
          folded.push({
            entry: item,
            _sig: sig,
            _cnt: 1,
            _newestTime: item.time || ("Day " + item.tick),
            _oldestTime: item.time || ("Day " + item.tick)
          });
        }
      }

      var html = folded.length ? folded.map(function (g) {
        var l = g.entry;
        var cat = l.cat || "wealth";
        var itemCls = "log-item cat-" + esc(cat) +
          (cat === "combat" ? " combat" : "") +
          (cat === "world" ? " world" : "") +
          (l.major ? " major" : "");
        var timeLabel = g._cnt > 1 && g._oldestTime !== g._newestTime
          ? (g._oldestTime.replace(/^乱世\d+年/, "") + "～" + g._newestTime)
          : g._newestTime;
        var foldBadge = g._cnt > 1 ? ("<span class='log-fold-badge'>连续 ×" + g._cnt + " 日</span>") : "";
        return "<div class='" + itemCls + "'><span class='log-time'>[" + esc(timeLabel) + "]</span>" +
          esc(l.text) + (l.check ? (" <span class='log-check'>" + esc(l.check) + "</span>") : "") + foldBadge + "</div>";
      }).join("") : "<div class='muted' style='padding:10px 4px;font-size:12px'>当前分类暂无日志记录。</div>";

      var prevTop = stream.scrollTop;
      stream.innerHTML = html;
      if (prevTop > 24) stream.scrollTop = prevTop;
    },

    renderAll: function (forceImmediate) {
      var s = LS.State.current;
      if (!s || !s.player) return;
      var p = s.player;
      var dis = LS.World.getDisasterAt(p.x, p.y);
      var mobile = this.isMobile();

      var autoSteps = p.autoDest
        ? (LS.State.calcStepDistance ? LS.State.calcStepDistance(p.x, p.y, p.z, p.autoDest.x, p.autoDest.y, p.autoDest.z) : 1)
        : 0;
      var autoNoteMobile = p.autoDest ? ("·赴(" + p.autoDest.x + "," + p.autoDest.y + ")余" + autoSteps + "格") : "";
      var autoNoteDesk = p.autoDest
        ? (" · 路引赶赴" + (p.autoDest.label ? ("【" + p.autoDest.label + "】") : "") + "(" + p.autoDest.x + "," + p.autoDest.y + (p.autoDest.z ? ("," + p.autoDest.z) : "") + "·距" + autoSteps + "格)")
        : "";
      var banner = mobile
        ? (s.year + "年" + s.month + "月" + s.day + "日(" + LS.World.getSeason() + ") · " +
           LS.World.getZoneTitle(p.x, p.y, p.z) +
           (dis ? ("·【" + dis.name + "】") : "") +
           (p.travel ? ("·余" + p.travel.daysLeft + "日") : autoNoteMobile))
        : ("第" + s.gen + "世 ｜ 乱世 " + s.year + "年" + s.month + "月" + s.day + "日 (" + LS.World.getSeason() +
           ") ｜ (" + p.x + ", " + p.y + ", " + p.z + ") " + LS.World.getZoneTitle(p.x, p.y, p.z) +
           (dis ? (" · 【" + dis.name + "】") : "") +
           (p.travel ? (" · 跋涉中(余" + p.travel.daysLeft + "日)") : autoNoteDesk));
      var bannerEl = document.getElementById("world-banner");
      if (bannerEl) bannerEl.textContent = banner;

      var uBadge = document.getElementById("urgent-badge");
      if (uBadge) {
        uBadge.textContent = s.urgentBox.length;
        uBadge.classList.toggle("pulse", s.urgentBox.length > 0);
      }

      this.syncUnreadBadges();
      if (mobile) {
        this.syncThumbDock();
        this.renderMobileChrome(s, p);
      }

      if (!forceImmediate && this.pointerDown) {
        this.pendingRender = true;
        return;
      }
      this.pendingRender = false;

      if (!mobile) {
        if (!this.charCollapsed && this.renderCharSidebar) {
          this.renderCharSidebar(s, p, true);
        }
        if (this.renderDesktopCanvas) {
          this.renderDesktopCanvas(s, p);
        }
        this.renderLogs();
        return;
      }

      var scr = this.mobileScreen || "jianghu";
      if (scr === "jianghu") {
        this.renderLogs();
      } else if (scr === "char") {
        if (this.renderCharSidebar) this.renderCharSidebar(s, p, true);
      } else if (this.renderMobileCanvas) {
        this.renderMobileCanvas(s, p, scr);
      }
    }
  });
})(window.LS = window.LS || {});
