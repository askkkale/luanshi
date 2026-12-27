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

  LS.UI = LS.UI || {};

  LS.extend(LS.UI, {
    esc: esc,
    escJsArg: escJsArg,
    notify: function (msg) {
      if (this.toast) {
        this.toast(msg);
      } else {
        LS.State.addLog("normal", String(msg || ""));
        this.renderLogs();
      }
    },
    logFilter: "all",
    wealthTab: "jobs",
    wbCollapsed: false,
    mobileScreen: "jianghu",
    worldSubTab: "right-npcs",
    npcFilter: "here",
    npcQuery: "",
    wayCollapsed: false,
    pointerDown: false,
    pendingRender: false,
    _pointerTimer: null,

    isMobile: function () {
      return window.innerWidth <= 1080;
    },

    setHtmlKeepScroll: function (elId, html) {
      var el = document.getElementById(elId);
      if (!el) return;
      var prevTop = el.scrollTop;
      el.innerHTML = html;
      if (prevTop > 0) {
        el.scrollTop = prevTop;
      }
    },

    init: function () {
      LS.State.loadOrInit();
      this.bindTabs();
      this.bindControls();
      this.bindTouchGuard();
      this.renderIntentBar();
      this.updateSpeedButtons();
      this.syncMobileNavUI();
      this.renderAll(true);
    },

    bindTouchGuard: function () {
      var self = this;
      var layoutEl = document.querySelector(".layout");
      if (!layoutEl) return;
      var onDown = function () {
        self.pointerDown = true;
        if (self._pointerTimer) clearTimeout(self._pointerTimer);
        self._pointerTimer = setTimeout(function () {
          self.pointerDown = false;
          if (self.pendingRender) {
            self.pendingRender = false;
            self.renderAll(true);
          }
        }, 650);
      };
      var onUp = function () {
        self.pointerDown = false;
        if (self._pointerTimer) {
          clearTimeout(self._pointerTimer);
          self._pointerTimer = null;
        }
        if (self.pendingRender) {
          setTimeout(function () {
            if (self.pendingRender && !self.pointerDown) {
              self.pendingRender = false;
              self.renderAll(true);
            }
          }, 40);
        }
      };
      layoutEl.addEventListener("pointerdown", onDown, { passive: true });
      window.addEventListener("pointerup", onUp, { passive: true });
      window.addEventListener("pointercancel", onUp, { passive: true });
      window.addEventListener("resize", function () {
        self.syncMobileNavUI();
        self.renderAll(true);
      });
    },

    setMobileScreen: function (scr) {
      this.mobileScreen = scr || "jianghu";
      document.body.setAttribute("data-mobile-screen", this.mobileScreen);
      this.syncMobileNavUI();
      this.renderAll(true);
    },

    syncMobileNavUI: function () {
      var self = this;
      document.body.setAttribute("data-mobile-screen", this.mobileScreen);
      document.querySelectorAll("#mobile-nav .mnav-btn").forEach(function (btn) {
        btn.classList.toggle("active", btn.getAttribute("data-screen") === self.mobileScreen);
      });
      var rightPanel = document.querySelector(".col-right");
      if (!rightPanel) return;
      if (this.isMobile()) {
        if (this.mobileScreen === "world") {
          var targetTab = this.worldSubTab || "right-npcs";
          rightPanel.querySelectorAll(".tab").forEach(function (b) {
            b.classList.toggle("active", b.getAttribute("data-tab") === targetTab);
          });
          rightPanel.querySelectorAll(".tab-pane").forEach(function (p) {
            p.classList.toggle("active", p.id === targetTab);
          });
        }
      } else {
        var hasActive = rightPanel.querySelector(".tab.active");
        if (!hasActive) {
          var firstTab = rightPanel.querySelector('.tab[data-tab="right-map"]');
          var firstPane = document.getElementById("right-map");
          if (firstTab) firstTab.classList.add("active");
          if (firstPane) firstPane.classList.add("active");
        }
      }
    },

    bindTabs: function () {
      var self = this;
      document.querySelectorAll(".panel-tabs .tab").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var parent = btn.closest(".panel");
          var tabId = btn.getAttribute("data-tab");
          parent.querySelectorAll(".tab").forEach(function (b) { b.classList.remove("active"); });
          parent.querySelectorAll(".tab-pane").forEach(function (p) { p.classList.remove("active"); });
          btn.classList.add("active");
          var pane = document.getElementById(tabId);
          if (pane) pane.classList.add("active");
          if (tabId && tabId.indexOf("right-") === 0 && tabId !== "right-map") {
            self.worldSubTab = tabId;
          }
          self.renderAll(true);
        });
      });
    },

    confirmHardReset: function () {
      var html =
        "<div class='card dead-banner' style='border-color:var(--red)'>" +
        "<div class='card-title'><span class='red'>确认彻底毁灭并重开乱世？</span></div>" +
        "<div style='font-size:12.5px;margin-bottom:10px'>此操作将彻底清空当前时间线、所有人物恩怨与前世遗冢，重新生成第 1 世全新洛州界（不可撤销）。</div>" +
        "<div class='btn-grid'>" +
        "<button class='btn btn-danger' onclick='LS.UI.executeHardReset()'>确认毁灭重开</button>" +
        "<button class='btn' onclick='LS.UI.closeModal()'>取消返回</button>" +
        "</div></div>";
      this.openModal("重开新乱世确认", html);
    },

    executeHardReset: function () {
      LS.World.setSpeed(0);
      LS.State.createNewWorld();
      var chkPause = document.getElementById("chk-urgent-pause");
      if (chkPause) chkPause.checked = !!LS.State.current.autoPauseUrgent;
      this.closeModal();
      this.renderIntentBar();
      this.updateSpeedButtons();
      this.renderAll(true);
      this.notify("已重开第 1 世全新乱世");
    },

    toggleAutoPauseUrgent: function (checked) {
      LS.State.current.autoPauseUrgent = !!checked;
      var chkPause = document.getElementById("chk-urgent-pause");
      if (chkPause) chkPause.checked = !!checked;
      LS.State.save();
    },

    bindControls: function () {
      var self = this;
      document.getElementById("btn-step").addEventListener("click", function () {
        self.pointerDown = false;
        LS.World.stepDay(false);
      });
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
          self.renderLogs();
        });
      });

      var chkPause = document.getElementById("chk-urgent-pause");
      chkPause.checked = !!LS.State.current.autoPauseUrgent;
      chkPause.addEventListener("change", function () {
        self.toggleAutoPauseUrgent(chkPause.checked);
      });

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

    updateSpeedButtons: function () {
      var sp = LS.State.current ? LS.State.current.speed : 0;
      document.querySelectorAll(".speed-btn").forEach(function (b) {
        b.classList.toggle("active", Number(b.getAttribute("data-speed")) === sp);
      });
    },

    renderIntentBar: function () {
      var wrap = document.getElementById("intent-bar");
      var mWrap = document.getElementById("mobile-intent-bar");
      var s = LS.State.current;
      var p = s.player;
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

      if (mWrap) {
        var curMeta = LS.Data.INTENTS.filter(function (x) { return x.id === p.intent; })[0] || LS.Data.INTENTS[0];
        var mBtns = LS.Data.INTENTS.map(function (it) {
          var cls = "btn btn-sm" + (p.intent === it.id ? " active" : "");
          return "<button class='" + cls + "' onclick='LS.UI.setIntent(\"" + it.id + "\")'>" + esc(it.name) + "</button>";
        }).join("");
        mWrap.innerHTML =
          "<div class='mib-top'><span>当前挂机主志向：<strong class='gold'>" + esc(curMeta.name) + "</strong></span>" +
          "<span>" + esc(curMeta.desc) + "</span></div>" +
          "<div class='mib-grid'>" + mBtns + "</div>";
      }
    },

    setIntent: function (intentId) {
      var s = LS.State.current;
      var p = s.player;
      p.intent = intentId;
      this.wbCollapsed = false;
      LS.State.save();
      this.renderIntentBar();
      this.renderMobileChrome(s, p);
      this.renderWorkbench(s, p);
    },

    act: function (fn) {
      this.pointerDown = false;
      this.pendingRender = false;
      fn();
      LS.State.save();
      this.renderAll(true);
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
          var ov = p.activeOverrideTag || (p.seekingLivelihood ? "谋生" : "");
          var shortOv = ov ? (ov.indexOf("当差") !== -1 ? "当差" : (ov.indexOf("急救") !== -1 ? "急救" : (ov.indexOf("逼毒") !== -1 ? "逼毒" : "谋生"))) : (p.jobSlotId ? "挂职" : "");
          subWork.textContent = itMeta.name + (shortOv ? ("·" + shortOv) : "·营生");
        }
      }

      var wTotals = LS.State.totalWounds(p);
      var maxTol = Math.round(135 + p.attrs.con * 1.8);
      var healthPct = LS.State.clamp(Math.round(100 - (wTotals.sum / maxTol) * 100), 0, 100);
      var pTotal = LS.State.totalPoisons(p);
      var charDot = document.getElementById("mnav-char-dot");
      if (charDot) {
        var needAlert = !p.alive || !!p.prison || healthPct <= 45 || (p.starveDays || 0) >= 2 || pTotal >= 25;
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
      document.getElementById("world-banner").textContent = banner;

      var uBadge = document.getElementById("urgent-badge");
      uBadge.textContent = s.urgentBox.length;
      uBadge.classList.toggle("pulse", s.urgentBox.length > 0);

      this.renderMobileChrome(s, p);

      if (!forceImmediate && this.pointerDown) {
        this.pendingRender = true;
        return;
      }
      this.pendingRender = false;

      if (!mobile) {
        this.renderLeft(s, p);
        this.renderLogs();
        this.renderWorkbench(s, p);
        this.renderRight(s, p);
        return;
      }

      var scr = this.mobileScreen || "jianghu";
      if (scr === "jianghu") {
        this.renderLogs();
      } else if (scr === "work") {
        this.renderIntentBar();
        this.renderWorkbench(s, p);
      } else if (scr === "map") {
        this.renderMapPane(s, p);
      } else if (scr === "world") {
        var sub = this.worldSubTab || "right-npcs";
        if (sub === "right-factions") this.renderFactionsPane(s, p);
        else if (sub === "right-ledgers") this.renderLedgersPane(s, p);
        else this.renderNpcsPane(s, p);
      } else if (scr === "char") {
        this.renderLeft(s, p);
      }
    },

    // =========================================================================
    // 左栏：角色明数大表、伤毒、26项武艺、九品随身兵甲与行囊
    // =========================================================================
    renderLeft: function (s, p) {
      var fac = LS.State.getFaction(p.factionId);
      var power = LS.Combat.calcPower(p);
      var wTotals = LS.State.totalWounds(p);
      var maxTol = Math.round(135 + p.attrs.con * 1.8);
      var healthPct = LS.State.clamp(Math.round(100 - (wTotals.sum / maxTol) * 100), 0, 100);
      var healthCls = healthPct <= 30 ? "danger" : (healthPct <= 60 ? "warn" : "");
      var stamCls = p.stamina <= 25 ? "danger" : (p.stamina <= 55 ? "warn" : "");

      var deadBanner = "";
      if (!p.alive) {
        var myGrave = s.graves[0];
        var heirs = s.npcs.filter(function (n) {
          if (!n.alive) return false;
          var r = p.relLedger[n.id];
          return n.adoptedById === p.id || n.birthParentId === p.id || n.partyLeaderId === p.id ||
            (r && /亲子|义子|师徒|伴侣|义亲/.test(r.title || ""));
        });
        var heirBtns = heirs.slice(0, 3).map(function (hNpc) {
          return "<button class='btn btn-gold' onclick='LS.State.reincarnatePlayer(\"" + hNpc.id + "\")'>接管传人【" + esc(hNpc.name) + "】(" + hNpc.age + "岁)</button>";
        }).join("");
        deadBanner =
          "<div class='card dead-banner' style='border-color:var(--red)'>" +
          "<div class='card-title'><span class='red'>【命陨道消 · 已立孤冢】</span></div>" +
          "<div class='muted' style='margin-bottom:6px'>本世寿终，乱世时间线与前世遗冢仍将延续。</div>" +
          "<div class='btn-grid'>" +
          (myGrave ? ("<button class='btn btn-gold' onclick='LS.UI.showBiographyModalById(\"" + myGrave.id + "\", true)'>展读《本纪》</button>") : "") +
          heirBtns +
          "<button class='btn btn-danger' onclick='LS.State.reincarnatePlayer()'>接管新16岁路人</button>" +
          "</div></div>";
      }

      var attrHtml = LS.Data.ATTRS.map(function (a) {
        return "<div><span class='muted'>" + a.name + "：</span>" + p.attrs[a.id] + "</div>";
      }).join("");

      var woundHtml = LS.Data.BODY_PARTS.map(function (bp) {
        var w = p.wounds[bp.id];
        var heavy = (w.ext >= 35 || w.int >= 35) ? " style='color:var(--red);font-weight:600'" : "";
        return "<div" + heavy + ">" + bp.name + " <span class='red'>外" + w.ext + "</span> / <span class='purple'>内" + w.int + "</span></div>";
      }).join("");

      var chronicHtml = p.chronics && p.chronics.length
        ? ("<div style='margin-top:6px'>衍生暗疾：" + p.chronics.map(function (c) {
            return "<span class='tag tag-red'>" + esc(c) + "</span>";
          }).join("") + "</div>")
        : "<div class='muted' style='margin-top:5px;font-size:11px'>五官脏腑经脉尚无衍生暗疾</div>";

      var poisonHtml = LS.Data.POISONS.map(function (po) {
        var val = p.poisons[po.id] || 0;
        var cls = val >= 25 ? "tag-red" : (val > 0 ? "tag-purple" : "");
        return "<span class='tag " + cls + "' title='" + esc(po.desc) + "'>" + po.name + " " + val + "</span>";
      }).join("");

      var traitHtml = p.traits && p.traits.length
        ? p.traits.map(function (tr) {
            var meta = LS.Data.RESULT_TRAITS.filter(function (x) { return x.name === tr; })[0];
            return "<span class='tag tag-gold' title='" + esc(meta ? meta.rumor : "") + "'>" + esc(tr) + "</span>";
          }).join("")
        : "<span class='muted'>心性未显极端词条</span>";

      var bgNpc = p.bodyguardId ? LS.State.findActor(p.bodyguardId) : null;
      var bgStr = (bgNpc && bgNpc.alive && s.tick <= (p.bodyguardUntil || 0))
        ? ("<div class='green'>随行护卫：" + esc(bgNpc.name) + " (余" + Math.max(1, p.bodyguardUntil - s.tick) + "日)</div>")
        : "";

      var cartMeta = LS.Data.getCartMeta(p.cartId || "cart_none");
      var cargoUsed = LS.State.getCargoUsed(p);
      var cargoMax = LS.State.getCargoMax(p);
      var hStage = LS.Combat.getHungerStage(p);
      var maxStarve = LS.World.getMaxStarveDays(p);
      var hungerHtml = "";
      if ((p.starveDays || 0) > 0) {
        var hNames = ["", "一阶·腹中饥馁 (战力×0.85)", "二阶·饥寒交迫 (战力×0.60·禁切磋)", "三阶·饿殍濒死 (战力×0.35·禁演武)"];
        hungerHtml = "<div class='red' style='grid-column:1/-1'>饥饿状态：" + hNames[hStage] + " · 已断粮 " + p.starveDays + "/" + maxStarve + " 日</div>";
      }
      var dutyQuota = LS.State.getDutyQuota(p);
      var dutyHtml = p.factionId
        ? (dutyQuota > 0
          ? ("<div>本月当差：<span class='" + ((p.monthDutyDays || 0) >= dutyQuota ? "green" : "gold") + "'>" + (p.monthDutyDays || 0) + "/" + dutyQuota + "日</span></div>")
          : "<div>门中考勤：<span class='green'>高层免应卯</span></div>")
        : "";
      var overrideTag = p.activeOverrideTag || (p.seekingLivelihood ? "迫于生计" : "");
      var overrideBadge = overrideTag
        ? (" <span class='tag " + ((overrideTag === "保命急救" || overrideTag.indexOf("带伤") !== -1) ? "tag-red" : "tag-gold") + "'>【" + esc(overrideTag) + "】</span>")
        : "";

      var litPct = LS.State.getLiteracyPct(p);
      var litTitle = LS.State.getLiteracyTitle(litPct);
      var myJobSlot = (p.jobSlotId && LS.Industry) ? LS.Industry.getIndustryById(p.jobSlotId) : null;
      var myJobRole = (myJobSlot && LS.Industry.getActorJobRoleTitle) ? LS.Industry.getActorJobRoleTitle(p) : (myJobSlot ? LS.Data.getIndustryTypeMeta(myJobSlot.type).staffRole : "");
      var myEstateCount = Array.isArray(p.estates) ? p.estates.length : 0;
      var myPassiveWen = (LS.Industry && LS.Industry.getExpectedDailyPassiveWen) ? LS.Industry.getExpectedDailyPassiveWen(p) : 0;
      var hasTattoo = Array.isArray(p.tattoos) && p.tattoos.indexOf("黥面罪徒") !== -1;
      var localHeatNow = (LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(p, p.x, p.y, p.z) : 0;
      var custodyHtml = "";
      if (p.prison) {
        custodyHtml = "<div class='red' style='grid-column:1/-1;font-weight:700'>身陷【洛州州狱】：" + esc(p.prison.crime) +
          (p.prison.executionDays ? (" · 【死牢候斩 余" + p.prison.executionDays + "日】") : (" · 剩余刑期 " + p.prison.daysLeft + " 日")) +
          "（越狱进度 " + (p.prison.depth || 0) + "/3 层）</div>";
      } else if (p.cangue || (p.cangueDays || 0) > 0) {
        custodyHtml = "<div class='red' style='grid-column:1/-1'>街头【枷号示众】：剩余 " + (p.cangue ? p.cangue.daysLeft : p.cangueDays) + " 日（无法移动练武）</div>";
      } else if (localHeatNow > 0 && p.heatSpot) {
        custodyHtml = "<div class='gold' style='grid-column:1/-1'>本地风声正紧：此处案发耳目未散（尚余 " + Math.max(1, p.heatSpot.untilTick - s.tick) + " 日，宜暂避风头）</div>";
      }

      var partyMems = LS.State.getPartyMembers(p, false);
      var partyCardHtml =
        "<div class='card'><div class='card-title'><span>同道队伍 (" + (partyMems.length + 1) + "/5)</span><span class='muted'>共锅行旅·候监劫狱</span></div>" +
        (partyMems.length ? partyMems.map(function (pm) {
          var waitBadge = pm.awaitingJailedLeader ? " <span class='tag tag-gold'>洛州候监中</span>" : "";
          return "<div class='list-row'><div><strong>" + esc(pm.name) + "</strong> <span class='muted'>(" + esc(pm.gender) + "·" + pm.age + "岁·" + esc(pm.partyRole || "同道") + ")</span>" + waitBadge +
            "<div class='muted' style='font-size:11px'>战力 " + LS.Combat.calcPower(pm) + (pm.partyWageWen ? (" · 日薪" + LS.State.fmtWen(pm.partyWageWen)) : "") + "</div></div>" +
            "<div style='display:flex;gap:4px'><button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + pm.id + "\")'>交互</button>" +
            "<button class='btn btn-sm' onclick='LS.UI.kickPartyMember(\"" + pm.id + "\")'>辞别</button></div></div>";
        }).join("") : "<div class='muted' style='font-size:11.5px'>暂未结伴同行（可向师徒、伴侣、结义或散人发起「邀为同道/雇为护卫」；你入狱时同道将留城候监并伺机保释或劫狱）</div>") +
        "</div>";

      var canExpelQi = p.alive && ((p.poisons.stagnant || 0) >= 10 || LS.State.totalPoisons(p) >= 12);

      this.setHtmlKeepScroll("left-char",
        deadBanner +
        "<div class='card'>" +
        "<div class='card-title'><span>" + esc(p.name) + (p.secularName && p.secularName !== p.name ? (" <span class='muted' style='font-weight:400'>(俗名:" + esc(p.secularName) + ")</span>") : "") + " (" + esc(p.gender || "男") + ") · " + p.age + "岁 (第" + s.gen + "世)" + overrideBadge + "</span><span class='tag tag-gold'>立场：" + esc(p.stance) + "</span></div>" +
        "<div class='kv-grid'>" +
        "<div>出身：" + esc(p.origin) + " <span class='muted'>(" + esc(p.orientation || "异性恋") + ")</span></div>" +
        "<div>综合战力：<span class='gold'>" + power + "</span></div>" +
        "<div>势力：" + esc(fac ? fac.name : "无门无派") + "</div>" +
        "<div>身份：" + esc(p.rank) + (p.factionId ? " <span class='muted'>(贡献" + (p.contrib || 0) + ")</span>" : "") + "</div>" +
        "<div>实业/挂职：" + (myEstateCount > 0
          ? ("<span class='gold'>东家(" + myEstateCount + "处)</span>")
          : (myJobSlot ? ("<span class='green'>" + esc(myJobRole) + "</span>") : "<span class='muted'>无恒产</span>")) +
          (myPassiveWen > 0 ? (" <span class='muted'>(日进" + LS.State.fmtWen(myPassiveWen) + ")</span>") : "") + "</div>" +
        "<div>识字文理：<span class='blue'>" + litPct.toFixed(1) + "% (" + litTitle + ")</span></div>" +
        dutyHtml +
        "<div>随身现钱：<span class='gold'>" + LS.State.fmtWen(p.wen) + "</span></div>" +
        "<div>钱庄银票：<span class='green'>" + LS.State.fmtWen(p.bankWen || 0) + "</span></div>" +
        "<div>车马货担：" + esc(cartMeta.name) + " <span class='muted'>(" + cargoUsed + "/" + cargoMax + "担)</span></div>" +
        "<div>声望/恶名：<span class='green'>" + p.fame + "</span> / <span class='red'>" + p.infamy + "</span></div>" +
        (p.bounty > 0 ? ("<div class='red'>海捕悬赏：" + LS.State.fmtWen(p.bounty * 1000) + "</div>") : "") +
        (hasTattoo ? "<div class='red'>刑印：【黥面罪徒】(鬼市可刮骨)</div>" : "") +
        (p.troops > 0 ? ("<div class='blue'>帐下私兵：" + p.troops + "人</div>") : "") +
        (p.pregnancy ? ("<div class='purple'>身怀六甲 (余" + Math.max(1, p.pregnancy.dueTick - s.tick) + "日)</div>") : "") +
        bgStr +
        custodyHtml +
        hungerHtml +
        "</div>" +
        (p.lastLivingStr ? ("<div class='muted' style='margin-top:4px;font-size:11px'>昨日收支：" + esc(p.lastLivingStr) + "</div>") : "") +
        "<div style='margin-top:5px;font-size:11px' class='muted'>躯体生机 (" + healthPct + "%)</div>" +
        "<div class='bar-wrap'><div class='bar-fill " + healthCls + "' style='width:" + healthPct + "%'></div></div>" +
        "<div style='margin-top:5px;font-size:11px' class='muted'>精力体力 (" + p.stamina + "/100)</div>" +
        "<div class='bar-wrap'><div class='bar-fill " + stamCls + "' style='width:" + p.stamina + "%'></div></div>" +
        "</div>" +
        partyCardHtml +
        "<div class='card'><div class='card-title'><span>基础属性 (六维 + 容貌)</span></div><div class='kv-grid-3'>" + attrHtml + "</div></div>" +
        "<div class='card'><div class='card-title'><span>六大部位内外伤</span><span class='muted'>总伤 " + wTotals.sum + "</span></div>" +
        "<div class='kv-grid'>" + woundHtml + "</div>" + chronicHtml + "</div>" +
        "<div class='card'><div class='card-title'><span>体内毒象</span>" +
        (canExpelQi ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.doExpelPoison()'>闭门运功逼毒 (+1日)</button>" : "<span class='muted' style='font-size:11px'>郁毒≥10阻内伤自愈</span>") +
        "</div><div>" + poisonHtml + "</div></div>" +
        "<div class='card'><div class='card-title'><span>风评词条</span></div><div>" + traitHtml + "</div>" +
        "<div class='muted' style='margin-top:6px;font-size:11.5px'>" + esc(LS.Events.getPublicRumor(p)) + "</div></div>"
      );

      var litCard =
        "<div class='card'><div class='card-title'><span>识字文理 · " + litTitle + "</span><span class='blue'>" + litPct.toFixed(1) + "%</span></div>" +
        "<div class='bar-wrap'><div class='bar-fill' style='width:" + litPct + "%'></div></div>" +
        "<div class='muted' style='font-size:11px;margin-top:4px'>10%八品 / 15%七品 / 25%六品 / 40%五品 / 55%四品 / 70%三品 / 80%二品 / 90%一品</div>" +
        (p.alive ? "<div style='margin-top:5px'><button class='btn btn-sm btn-gold' onclick='LS.UI.doStudyLiteracy()'>今日认字听学</button></div>" : "") +
        "</div>";

      var ngCurPanel = (p.skills.neigong && p.skills.neigong.lv) || 0;
      this.setHtmlKeepScroll("left-skills", litCard + LS.Data.SKILL_GROUPS.map(function (g) {
        var rows = g.items.map(function (it) {
          var sk = p.skills[it.id];
          var isMartial = LS.Data.MARTIAL_ALL_SKILLS.indexOf(it.id) !== -1;
          var cap = LS.State.getEffectiveSkillCap(p, it.id);
          var totalApt = LS.State.getTotalAptitude(p, it.id);
          var bookAdd = isMartial ? LS.State.getBestBookBonus(p, it.id) : 0;
          var tierIdx = LS.State.getSkillTierIndex ? LS.State.getSkillTierIndex(sk.lv) : 0;
          var tierFull = LS.State.getSkillTierLabel ? LS.State.getSkillTierLabel(it.id, sk.lv) : "一阶";
          var hi = sk.lv >= 96 ? "gold" : (sk.lv >= 31 ? "green" : "");
          var aptStr = isMartial
            ? ("资" + sk.apt + (bookAdd > 0 ? ("+" + bookAdd) : ""))
            : ("资" + sk.apt);
          var reqE = LS.State.getSkillExpReq(sk.lv);
          var curE = (p.skillExp && p.skillExp[it.id]) || 0;
          var atGate = LS.State.isAtBreakGate && LS.State.isAtBreakGate(p, it.id);
          var pctE = sk.lv >= cap ? 100 : Math.min(100, Math.round((curE / Math.max(1, reqE)) * 100));
          var qiWeak = (isMartial && it.id !== "neigong" && sk.lv > ngCurPanel * 1.45 + 28)
            ? " <span class='red' style='font-size:10px' title='内功根基不足，超出部分实战威力与修炼经验打折'>[气弱]</span>"
            : "";
          var gateHtml = "";
          if (atGate && p.alive) {
            var bInf = LS.State.calcBreakthroughProb(p, it.id, "seclusion");
            var accPct = Math.round((bInf.accumMult - 1) * 100);
            gateHtml = " <button class='sk-break-btn' title='当前闭关破阶率约 " + Math.max(1, Math.round(bInf.prob * 100)) + "%（积淀加成 +" + accPct + "%）' onclick='LS.UI.doBreakSkill(\"" + it.id + "\")'>冲阶" + (accPct > 0 ? ("+" + accPct + "%") : "") + "</button>";
          }
          return "<div class='sk-cell'>" +
            "<div><span class='sk-tier-tag " + (tierIdx >= 2 ? "hi" : "") + "'>" + esc(tierFull) + "</span>" +
            it.name + " <span class='" + hi + "'>" + sk.lv + "/" + cap + "</span>" + qiWeak +
            " <span class='muted' style='font-size:10px'>(" + aptStr + ")</span>" + gateHtml + "</div>" +
            "<div class='sk-mini-bar' title='" + (atGate ? ("满经验待破阶 · 破境积淀 " + ((p.breakAccum && p.breakAccum[it.id]) || 0)) : ("经验 " + curE + "/" + reqE)) + "'>" +
            "<div class='sk-mini-fill " + (atGate ? "gate" : "") + "' style='width:" + pctE + "%'></div></div></div>";
        }).join("");
        return "<div class='card'><div class='card-title'><span>" + g.group + " (" + g.items.length + ")</span><span class='muted' style='font-size:10.5px'>关口 30/60/95/130/170</span></div><div class='kv-grid'>" + rows + "</div></div>";
      }).join(""));

      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var wMeta = LS.Data.getWeaponMeta(p.weaponId);
      var aMeta = LS.Data.getArmorMeta(p.armorId);
      var wForgeMax = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(wMeta, false) : 20;
      var aForgeMax = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(aMeta, true) : 15;
      var wGradeStr = LS.Data.getGearGradeNameByBonus(p.weaponBonus || (wMeta ? wMeta.power : 4), false);
      var aGradeStr = LS.Data.getGearGradeNameByBonus(p.armorBonus || (aMeta ? aMeta.def : 2), true);
      var wCompatStr = (wMeta && Array.isArray(wMeta.compatSkills))
        ? wMeta.compatSkills.map(function (cs) { return LS.Data.getSkillName(cs); }).join("/")
        : (wMeta ? LS.Data.getSkillName(wMeta.skill) : "外功");
      var bestNowSk = LS.Combat.getBestCombatSkill(p);
      var pMeta = p.weaponPoison ? LS.Data.POISONS.filter(function (x) { return x.id === p.weaponPoison; })[0] : null;
      var equipCard =
        "<div class='card'><div class='card-title'><span>随身兵甲（九品制·胎骨封顶）</span><span class='muted'>耐久 " + (p.weaponDur !== undefined ? p.weaponDur : 100) + "% / " + (p.armorDur !== undefined ? p.armorDur : 100) + "%</span></div>" +
        "<div style='font-size:12px;margin-bottom:3px'>兵刃：<span class='gold'>【" + wGradeStr + "】" + esc(p.weaponName || "徒手") + " (+" + (p.weaponBonus || 0) + "/上限+" + wForgeMax + ")</span>" +
        (wMeta ? (" <span class='muted'>[" + esc(wCompatStr) + "·" + (wMeta.style === "blunt" ? "重钝伤内" : "锋锐伤外") + "]</span>") : "") +
        (bestNowSk.matchRatio < 1 ? (" <span class='red' style='font-size:11px'>(当前主招「" + esc(bestNowSk.name) + "」有效锋芒+" + bestNowSk.effWeapon + ")</span>") : "") +
        (bestNowSk.effLv !== undefined && bestNowSk.effLv < bestNowSk.lv ? (" <span class='red' style='font-size:11px'>(内功托底招式折算 " + bestNowSk.effLv + "/" + bestNowSk.lv + "级)</span>") : "") + "</div>" +
        "<div style='font-size:12px'>护甲：<span class='blue'>【" + aGradeStr + "】" + esc(p.armorName || (aMeta ? aMeta.name : "粗布短打")) + " (+" + (p.armorBonus || 0) + "/上限+" + aForgeMax + ")</span>" +
        (aMeta && aMeta.agiPen ? (" <span class='muted'>[身法-" + aMeta.agiPen + "]</span>") : "") + "</div>" +
        (pMeta ? ("<div class='purple' style='font-size:11.5px;margin-top:4px'>兵刃血槽：已喂【" + pMeta.name + "】</div>") : "") +
        "</div>";

      var bagKeys = Object.keys(p.bag).filter(function (k) { return p.bag[k] > 0; });
      var bagListHtml = bagKeys.length ? bagKeys.map(function (k) {
        var im = LS.Data.getItemMeta(k);
        var btns = "";
        if (im.type === "med" && p.alive) {
          btns += "<button class='btn btn-sm' onclick='LS.UI.useMed(\"" + k + "\")'>服用</button> ";
        }
        if (k === "venom" && p.alive) {
          btns += "<button class='btn btn-sm' onclick='LS.UI.coatPoison()'>涂刃</button> ";
        }
        if (k === "anvil_kit" && p.alive && !p.prison) {
          btns += "<button class='btn btn-sm' onclick='LS.UI.repairGear()'>修补</button> ";
          if ((p.weaponBonus || 0) < 10) {
            btns += "<button class='btn btn-sm btn-gold' onclick='LS.UI.forgeMode(false,\"own\")'>野炉锻兵</button> ";
          }
        }
        if (t.hasMarket && p.alive) {
          btns += "<button class='btn btn-sm' onclick='LS.UI.sellBagItem(\"" + k + "\")'>售卖</button>";
        }
        return "<div class='list-row'><div><span class='gold'>" + esc(im.name) + "</span> ×" + p.bag[k] +
          "<div class='muted' style='font-size:11px'>" + esc(im.desc) + "</div></div><div>" + btns + "</div></div>";
      }).join("") : "<div class='muted'>行囊空空如也</div>";

      var bookIds = Object.keys(p.bookProgress || {});
      var manualHtml = bookIds.length ? bookIds.map(function (bid) {
        var mm = LS.Data.getManualMeta(bid);
        if (!mm) return "";
        var rule = LS.Data.getGradeRule(mm.grade);
        var pct = LS.State.getBookPct(p, bid);
        var selfMax = LS.State.getBookSelfMaxPct(p, mm);
        var bonus = LS.State.getBookUnlockedBonus(p, mm);
        var stuck = pct >= selfMax && pct < 100 ? " <span class='red'>[卡瓶颈]</span>" : "";
        return "<div class='list-row'><div><span class='" + (mm.evil ? "purple" : "gold") + "'>【" + rule.name + "】《" + esc(mm.name) + "》</span> " +
          "<span class='muted'>(" + LS.Data.getSkillName(mm.skill) + " · 参悟" + pct + "% · +" + bonus + "天赋)</span>" + stuck + "</div>" +
          (p.alive && pct < selfMax ? ("<button class='btn btn-sm' onclick='LS.UI.doStudyManual(\"" + bid + "\")'>研读</button>") : "") +
          "</div>";
      }).join("") : "<span class='muted'>尚未收录任何九品秘籍</span>";

      var cargoKeys = Object.keys(p.cargo || {}).filter(function (g) { return p.cargo[g] && p.cargo[g].qty > 0; });
      var cargoHtml = cargoKeys.length ? cargoKeys.map(function (gid) {
        var gm = LS.Data.getGoodMeta(gid);
        var en = p.cargo[gid];
        return "<div class='list-row'><div><span class='gold'>" + esc(gm ? gm.name : gid) + "</span> ×" + en.qty + "担" +
          "<span class='muted' style='font-size:11px'> (进货均价 " + (en.avgCost > 0 ? LS.State.fmtWen(en.avgCost) : "自采0本") + ")</span></div>" +
          (t.hasMarket && p.z === 0 && p.alive ? ("<button class='btn btn-sm' onclick='LS.UI.tradeGood(\"" + gid + "\", -999)'>全售</button>") : "") +
          "</div>";
      }).join("") : "<div class='muted' style='font-size:11.5px'>货担空置（可在山野采猎刨矿，或于五大商埠「四方商行」购入特产跨城贩卖；生铁矿炭亦可供百炼深锻兵甲）</div>";

      this.setHtmlKeepScroll("left-bag",
        equipCard +
        "<div class='card'><div class='card-title'><span>商货车担 (" + cargoUsed + "/" + cargoMax + "担)</span><span class='muted'>" + esc(cartMeta.name) + "</span></div>" + cargoHtml + "</div>" +
        "<div class='card'><div class='card-title'><span>已习功法秘籍 (" + p.manuals.length + ")</span></div><div>" + manualHtml + "</div></div>" +
        "<div class='card'><div class='card-title'><span>随身行囊细软</span></div>" + bagListHtml + "</div>"
      );
    },

    useMed: function (itemId) {
      this.act(function () {
        LS.Events.Economy.useBagMed(LS.State.current.player, itemId, false);
      });
    },

    sellBagItem: function (itemId) {
      this.act(function () {
        LS.Events.Economy.sellItem(LS.State.current.player, itemId);
      });
    },

    coatPoison: function () {
      this.act(function () {
        LS.Events.Economy.coatWeaponPoison(LS.State.current.player);
      });
    },

    // =========================================================================
    // 中栏：半透明日志流（连续日常自动折叠 ×N日）+ 独立【坐标手札】视图 + 联动工作台
    // =========================================================================
    switchCenterLogTab: function (filterId) {
      this.logFilter = filterId || "all";
      document.querySelectorAll(".log-filters .chip").forEach(function (c) {
        c.classList.toggle("active", c.getAttribute("data-filter") === filterId);
      });
      this.renderLogs();
    },

    getFoldLogSignature: function (entry) {
      if (!entry || entry.major || entry.tag === "combat" || entry.tag === "world" || entry.cat === "combat" || entry.cat === "world") return "";
      var txt = String(entry.text || "");
      if (!txt || /晋升至\s*\d+|【(灵光顿悟|触及破阶玄关|破阶晋境|冲阶未果|行旅抵达|行旅受阻|路引定向|路引启程|手札记标|生计稍缓|入城求道|茶肆相交|闲聊打听|把酒言欢|以茶代酒|投其所好|赠礼结欢|雪中送炭|指点后进|商行进货|商行出货|购置兵刃|购置护甲|拍场)】/.test(txt)) {
        return "";
      }
      return txt
        .replace(/^（[^）]{2,6}）|(】)（[^）]{2,6}）/g, "$1")
        .replace(/\d+两\d+文|\d+文|[+]?\d+(?:\.\d+)?%|\d+\/\d+\s*级|(?:经验|熟练度|积淀)\s*\+\d+|进度\s*\d+\/\d+/g, "#");
    },

    renderCenterWaypointsHtml: function (s, p) {
      var self = this;
      var pubList = LS.Data.PUBLIC_WAYPOINTS || [];
      var myNotes = Array.isArray(p.mapNotes) ? p.mapNotes : [];
      var hasDepleted = myNotes.some(function (n) { return n && n.depleted; });
      var zoneTitle = LS.World.getZoneTitle(p.x, p.y, p.z);

      var intelEntries = [];
      if (p.intelLocs && typeof p.intelLocs === "object") {
        Object.keys(p.intelLocs).forEach(function (tid) {
          var il = p.intelLocs[tid];
          if (!il || s.tick - (il.tick || 0) > 20) return;
          var tn = LS.State.findActor(tid);
          if (!tn || !tn.alive) return;
          intelEntries.push({ npc: tn, il: il, ago: Math.max(0, s.tick - (il.tick || 0)) });
        });
      }

      var destSteps = p.autoDest
        ? (LS.State.calcStepDistance ? LS.State.calcStepDistance(p.x, p.y, p.z, p.autoDest.x, p.autoDest.y, p.autoDest.z) : 1)
        : 0;
      var topRecordCard =
        "<div class='card' style='border-color:var(--gold)'>" +
        "<div class='card-title'><span>随身舆图坐标手札 · 当前身处 (" + p.x + ", " + p.y + ", " + p.z + ") " + esc(zoneTitle) + "</span>" +
        (p.autoDest
          ? ("<span><span class='gold'>正赶往 " + (p.autoDest.label ? ("【" + esc(p.autoDest.label) + "】") : "") + "(" + p.autoDest.x + "," + p.autoDest.y + "," + p.autoDest.z + ") · 距此 " + destSteps + " 格（抵达自动暂停）</span> <button class='btn btn-sm btn-danger' onclick='LS.UI.setAutoDest(null)'>停步</button></span>")
          : "<span class='muted'>点击前往自动启程赶路（不改当前志向），抵达后自动暂停</span>") +
        "</div>" +
        "<div style='display:flex;flex-wrap:wrap;gap:5px;align-items:center'>" +
        "<input id='inp-center-mapnote' class='search-inp' style='min-width:140px' maxlength='16' placeholder='输入备注（如：富铁矿、老猎户、便宜粮仓）...' />" +
        "<button class='btn btn-sm btn-gold' " + (!p.alive ? "disabled" : "") + " onclick='LS.UI.addCenterCurrentNote()'>+ 记入当前坐标 (" + p.x + "," + p.y + "," + p.z + ")</button>" +
        "<span class='muted' style='font-size:11px'>或记指定格：</span>" +
        "<input id='inp-way-x' class='coord-mini-inp' type='number' min='-6' max='6' value='" + p.x + "' title='X (-6~6)' />" +
        "<input id='inp-way-y' class='coord-mini-inp' type='number' min='-6' max='6' value='" + p.y + "' title='Y (-6~6)' />" +
        "<input id='inp-way-z' class='coord-mini-inp' type='number' min='-2' max='2' value='" + p.z + "' title='Z (-2~2)' />" +
        "<button class='btn btn-sm' " + (!p.alive ? "disabled" : "") + " onclick='LS.UI.addCenterCustomCoordNote()'>存坐标</button>" +
        "</div></div>";

      var hubCards = pubList.map(function (w) {
        var wz = w.z || 0;
        var here = (p.x === w.x && p.y === w.y && p.z === wz);
        var going = (p.autoDest && p.autoDest.x === w.x && p.autoDest.y === w.y && p.autoDest.z === wz);
        var dist = LS.State.calcStepDistance ? LS.State.calcStepDistance(p.x, p.y, p.z, w.x, w.y, wz) : Math.max(Math.abs(w.x - p.x), Math.abs(w.y - p.y));
        return "<div class='job-card " + ((here || going) ? "selected" : "") + "'>" +
          "<div><div style='display:flex;justify-content:space-between;align-items:center'>" +
          "<strong class='" + (w.isHub ? "gold" : "blue") + "'>" + esc(w.name) + " (" + w.x + "," + w.y + (wz ? ("," + wz) : "") + ")</strong>" +
          "<span class='tag " + (w.isHub ? "tag-gold" : "") + "'>" + (w.isHub ? "五大商埠" : "名山山门") + "</span></div>" +
          "<div class='muted' style='font-size:11px;margin-top:3px'>" + esc(w.spec) + "</div></div>" +
          "<div style='display:flex;justify-content:space-between;align-items:center;margin-top:4px'>" +
          "<span class='muted' style='font-size:11px'>" + (here ? "已在当地" : ("距此 " + dist + " 格")) + "</span>" +
          "<button class='btn btn-sm " + (going ? "btn-gold" : "") + "' " + (here || !p.alive ? "disabled" : "") +
          " onclick='LS.UI.navToCoord(" + w.x + "," + w.y + "," + wz + ",\"" + escJsArg(w.name) + "\")'>" +
          (here ? "当前所在" : (going ? "正在赶赴..." : "动身前往 ▸")) + "</button></div></div>";
      }).join("");

      var noteRows = myNotes.length ? myNotes.map(function (mn, idx) {
        if (!mn) return "";
        var here = (p.x === mn.x && p.y === mn.y && p.z === mn.z);
        var going = (p.autoDest && p.autoDest.x === mn.x && p.autoDest.y === mn.y && p.autoDest.z === mn.z);
        var nDist = LS.State.calcStepDistance ? LS.State.calcStepDistance(p.x, p.y, p.z, mn.x, mn.y, mn.z) : 1;
        var kindBadge = mn.kind === "resource" ? "<span class='tag tag-blue'>勘破资源</span>" : (mn.kind === "tomb" ? "<span class='tag tag-purple'>古墓入口</span>" : (mn.kind === "secret_spot" ? "<span class='tag tag-gold'>隐秘据点</span>" : "<span class='tag'>手札标点</span>"));
        var stockTag = mn.depleted
          ? " <span class='tag tag-red'>已枯竭</span>"
          : (mn.stock !== null && mn.stock !== undefined ? (" <span class='tag tag-green'>余量 " + mn.stock + "</span>") : "");
        return "<div class='way-row'>" +
          "<div>" + kindBadge + " <strong class='" + (mn.depleted ? "muted" : "") + "'>" + esc(mn.label) + "</strong> " +
          "<span class='gold'>(" + mn.x + ", " + mn.y + ", " + mn.z + ")</span>" +
          (!here ? (" <span class='muted' style='font-size:11px'>[距" + nDist + "格]</span>") : "") + stockTag + "</div>" +
          "<div style='display:flex;gap:4px;flex-shrink:0'>" +
          "<button class='btn btn-sm " + (going ? "btn-gold" : "") + "' " + (here || !p.alive ? "disabled" : "") +
          " onclick='LS.UI.navToCoord(" + mn.x + "," + mn.y + "," + mn.z + ",\"" + escJsArg(mn.label) + "\")'>" + (here ? "在此" : (going ? "赶赴中" : "前往 ▸")) + "</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.delMapNote(" + idx + ")'>删除</button></div></div>";
      }).join("") : "<div class='muted' style='font-size:11.5px;padding:4px 0'>暂未记录个人坐标。凡你亲自「勘测此地」破隐的玄铁矿脉/灵药圃/古墓、购得老山客残图、亲身踏足的城底暗渠/秘坛，均会自动收录于此（绝不透视未知点）；亦可在上方随手记录坐标。</div>";

      var intelRows = intelEntries.length ? intelEntries.map(function (it) {
        var tn = it.npc;
        var il = it.il;
        var tx = il.prison ? 0 : il.x;
        var ty = il.prison ? 0 : il.y;
        var tz = il.prison ? 0 : il.z;
        var here = (p.x === tx && p.y === ty && p.z === tz);
        var iDist = LS.State.calcStepDistance ? LS.State.calcStepDistance(p.x, p.y, p.z, tx, ty, tz) : 1;
        return "<div class='way-row'>" +
          "<div><strong>【" + esc(tn.name) + "】</strong> <span class='muted'>(" + esc(tn.rank) + ")</span> · " +
          "<span class='blue'>" + esc(il.via) + "(" + (it.ago === 0 ? "今日" : (it.ago + "日前")) + ")：</span>" +
          (il.prison ? "<span class='red'>(0,0,0) 洛州州狱在押</span>" : ("<span class='gold'>(" + tx + ", " + ty + ", " + tz + ")</span>")) +
          (!here ? (" <span class='muted' style='font-size:11px'>[距" + iDist + "格]</span>") : "") + "</div>" +
          "<div style='display:flex;gap:4px;flex-shrink:0'>" +
          "<button class='btn btn-sm' " + (here || !p.alive ? "disabled" : "") + " onclick='LS.UI.navToCoord(" + tx + "," + ty + "," + tz + ",\"" + escJsArg(tn.name) + "\")'>" + (here ? "同处" : "追访 ▸") + "</button>" +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.openNpcModal(\"" + tn.id + "\")'>名刺</button></div></div>";
      }).join("") : "<div class='muted' style='font-size:11.5px;padding:4px 0'>暂无近期飞鸽回信或茶肆眼线查明的人物落脚点（可在【众生】名刺中对亲友飞鸽问讯，或在商埠茶肆/官驿向眼线打听）。</div>";

      return topRecordCard +
        "<div class='card'><div class='card-title'><span>一、天下通衢 · 五大商埠原产低价货与名山路引</span><span class='muted'>仅标原产地，实时物价须进城察看</span></div>" +
        "<div class='way-hub-grid'>" + hubCards + "</div></div>" +
        "<div class='card'><div class='card-title'><span>二、亲历秘境与随手坐标记录 (" + myNotes.length + "/28)</span>" +
        (hasDepleted ? "<button class='btn btn-sm' onclick='LS.UI.doClearDepletedNotes()'>一键清理已枯竭点</button>" : "<span class='muted'>亲手勘破自动归档</span>") +
        "</div>" + noteRows + "</div>" +
        "<div class='card'><div class='card-title'><span>三、近期打听获知的人物行踪 (" + intelEntries.length + ")</span><span class='muted'>保留近20日情报</span></div>" +
        intelRows + "</div>";
    },

    addCenterCurrentNote: function () {
      var p = LS.State.current.player;
      if (!p || !p.alive) return;
      var inp = document.getElementById("inp-center-mapnote");
      var raw = inp ? inp.value.trim() : "";
      var label = (raw || LS.World.getZoneTitle(p.x, p.y, p.z)).slice(0, 16);
      this.act(function () {
        LS.State.recordMapNote(p, p.x, p.y, p.z, label, "custom");
        LS.State.addLog("normal", "【手札记标】已将当前坐标 (" + p.x + "," + p.y + "," + p.z + ")「" + label + "」收入坐标手札。");
      });
    },

    addCenterCustomCoordNote: function () {
      var p = LS.State.current.player;
      if (!p || !p.alive) return;
      var inp = document.getElementById("inp-center-mapnote");
      var ix = document.getElementById("inp-way-x");
      var iy = document.getElementById("inp-way-y");
      var iz = document.getElementById("inp-way-z");
      var tx = LS.State.clamp(Number(ix ? ix.value : p.x) || 0, -6, 6);
      var ty = LS.State.clamp(Number(iy ? iy.value : p.y) || 0, -6, 6);
      var tz = LS.State.clamp(Number(iz ? iz.value : p.z) || 0, -2, 2);
      var raw = inp ? inp.value.trim() : "";
      var label = (raw || ("手记坐标(" + tx + "," + ty + ")")).slice(0, 16);
      this.act(function () {
        LS.State.recordMapNote(p, tx, ty, tz, label, "custom");
        LS.State.addLog("normal", "【手札记标】已将坐标 (" + tx + "," + ty + "," + tz + ")「" + label + "」收入坐标手札。");
      });
    },

    renderLogs: function () {
      var s = LS.State.current;
      if (!s || !s.player) return;
      var p = s.player;
      var wayChip = document.getElementById("chip-center-waypoints");
      if (wayChip) {
        var noteCnt = Array.isArray(p.mapNotes) ? p.mapNotes.length : 0;
        wayChip.textContent = (!this.isMobile() && noteCnt > 0) ? ("坐标手札(" + noteCnt + ")") : "坐标手札";
      }

      var stream = document.getElementById("log-stream");
      if (!stream) return;

      var f = this.logFilter;
      if (f === "waypoints") {
        var activeInp = document.activeElement;
        if (activeInp && (activeInp.id === "inp-center-mapnote" || activeInp.id === "inp-way-x" || activeInp.id === "inp-way-y" || activeInp.id === "inp-way-z")) {
          return;
        }
        var prevWTop = stream.scrollTop;
        stream.innerHTML = this.renderCenterWaypointsHtml(s, p);
        if (prevWTop > 0) stream.scrollTop = prevWTop;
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

    renderWorkbench: function (s, p) {
      var wrap = document.getElementById("workbench-wrap");
      var head = document.getElementById("workbench-head");
      var body = document.getElementById("workbench-body");
      if (!wrap || !head || !body) return;

      var mobile = this.isMobile();
      var isCollapsed = !mobile && !!this.wbCollapsed;
      wrap.classList.toggle("collapsed", isCollapsed);
      var intentMeta = LS.Data.INTENTS.filter(function (x) { return x.id === p.intent; })[0] || LS.Data.INTENTS[0];
      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var dis = LS.World.getDisasterAt(p.x, p.y);
      var inMarket = t.hasMarket && p.z === 0;
      var inPostStation = !inMarket && t.hasPostStation && p.z === 0;
      var hasShelter = inMarket || inPostStation;
      var grainMult = LS.World.getLocalGrainMult(p.x, p.y);
      var atMessHall = LS.Events.isAtFundedSectHQ(p);
      var liveOverride = p.activeOverrideTag || (p.seekingLivelihood ? "迫于生计" : "");
      var liveBadgeHtml = liveOverride
        ? (" <span class='tag " + ((liveOverride === "保命急救" || liveOverride.indexOf("带伤") !== -1 || liveOverride.indexOf("死牢") !== -1) ? "tag-red" : "tag-gold") + "'>【" + esc(intentMeta.name) + " · " + esc(liveOverride) + "】</span>")
        : "";
      var collapseBtn = "<button class='btn btn-sm' onclick='LS.UI.toggleWorkbench()'>" + (this.wbCollapsed ? "展开工作台 ▲" : "收起 ▼") + "</button>";

      if (p.prison) {
        var pr = p.prison;
        var isDeath = !!pr.executionDays;
        var isCorrupt = LS.World.isCorruptGovernor && LS.World.isCorruptGovernor();
        var bailFee = LS.World.calcBailCostWen ? LS.World.calcBailCostWen(p) : 0;
        var depthNames = ["一层 · 号房铁镣与栅门", "二层 · 幽暗狱道与证物房", "三层 · 瓮城铁闸 / 水牢暗栅"];
        var curDepth = pr.depth || 0;
        var inmates = (LS.World.getJailedActors ? LS.World.getJailedActors() : []).filter(function (x) { return x.id !== p.id; });
        var seizedList = (pr.seizedItems || []).map(function (it) { return "【" + esc(it.name) + (it.bonus ? ("+" + it.bonus) : "") + "】"; }).join("、");
        var embList = (pr.embezzledNames || []).map(function (nm) { return "<span class='red'>" + esc(nm) + "</span>"; }).join("、");

        head.innerHTML =
          "<div style='display:flex;justify-content:space-between;align-items:center;width:100%;flex-wrap:wrap;gap:6px'>" +
          "<div><span class='red' style='font-weight:700'>【囹圄行事台 · 洛州州狱】</span> " +
          (isDeath
            ? ("<span class='tag tag-red'>死牢候斩 · 余 " + pr.executionDays + " 日问斩</span>")
            : ("<span class='tag tag-gold'>徒刑剩余 " + pr.daysLeft + " 日</span>")) +
          " <span class='tag'>越狱进度：" + curDepth + "/3 层</span></div>" +
          (!mobile ? ("<div><span class='muted' style='font-size:11px'>现钱 <span class='gold'>" + LS.State.fmtWen(p.wen) + "</span> ｜ 银票 <span class='green'>" + LS.State.fmtWen(p.bankWen || 0) + "</span></span> " + collapseBtn + "</div>") : "") +
          "</div>";
        if (isCollapsed) return;

        var breakBtns = "";
        if (curDepth === 0) {
          breakBtns =
            "<button class='btn btn-sm btn-gold' onclick='LS.UI.doPrisonBreak(\"pick\")'>巧工暗撬号锁 (+1日)</button>" +
            "<button class='btn btn-sm' onclick='LS.UI.doPrisonBreak(\"force\")'>气力硬挣铁镣 (双臂擦伤·+1日)</button>" +
            (inmates.length > 0 ? "<button class='btn btn-sm btn-danger' onclick='LS.UI.doPrisonBreak(\"riot\")'>撬锁并砸开邻号煽动暴动 (+1日)</button>" : "");
        } else if (curDepth === 1) {
          breakBtns =
            ((pr.seizedItems && pr.seizedItems.length > 0)
              ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.doPrisonBreak(\"loot_gear\")'>潜越巡哨并撬【证物房】夺回兵甲 (+1日)</button>"
              : "") +
            "<button class='btn btn-sm' onclick='LS.UI.doPrisonBreak(\"skip_gear\")'>不入证物房，径直摸黑潜过牢头 (+1日)</button>";
        } else {
          breakBtns =
            "<button class='btn btn-sm btn-gold' onclick='LS.UI.doPrisonBreak(\"canal\")'>凿穿水牢铁栅 → 直钻 (0,0,-1) 城底暗渠鬼市 (+1日)</button>" +
            "<button class='btn btn-sm btn-danger' onclick='LS.UI.doPrisonBreak(\"gate\")'>夺刃硬闯地面瓮城杀出州狱 (+1日)</button>";
        }

        var inmateHtml = inmates.length ? inmates.map(function (inm) {
          return "<div class='list-row'><div><strong>" + esc(inm.name) + "</strong> <span class='muted'>(" + esc(inm.rank) + " · 罪名:" + esc(inm.prison.crime) + " · 余" + inm.prison.daysLeft + "日)</span></div>" +
            "<div style='display:flex;gap:4px'>" +
            "<button class='btn btn-sm' onclick='LS.UI.doPrisonAct(\"chat\",\"" + inm.id + "\")'>吹牛结交</button>" +
            "<button class='btn btn-sm' onclick='LS.UI.doPrisonAct(\"spar\",\"" + inm.id + "\")'>黑拳较技</button>" +
            "<button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + inm.id + "\")'>档案</button></div></div>";
        }).join("") : "<div class='muted' style='font-size:11.5px'>眼下监区并无其他具名重犯同押。</div>";

        body.innerHTML =
          "<div class='prison-banner'>" +
          "<div style='font-size:12px;margin-bottom:4px'>案由：<strong class='gold'>" + esc(pr.crime) + "</strong> ｜ 当前位置：<span class='gold'>" + depthNames[curDepth] + "</span>" +
          (pr.riotBonus > 0 ? (" <span class='tag tag-red'>群囚暴动掩护 +" + pr.riotBonus + "</span>") : "") + "</div>" +
          "<div class='muted' style='font-size:11.5px'>二层【证物房】暂扣：" + (seizedList || "无随身重器") +
          (embList ? (" ｜ <span class='red'>已被恶牢头私吞流拍鬼市：</span>" + embList) : "") +
          (isCorrupt ? " <span class='red'>（当任镇守使贪酷，久押逾5日严防牢头盗卖证物！）</span>" : "（当任镇守使治狱尚严，刑满或保释原物发还）") + "</div>" +
          "<div class='btn-grid' style='margin-top:6px'>" +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.doPrisonAct(\"meditate\")'>闭目调息逼毒 (+1日)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.doPrisonAct(\"train\")'>号房拳脚苦练 (+1日)</button>" +
          (!pr.bribedEntry ? "<button class='btn btn-sm' onclick='LS.UI.doJailBribe()'>塞260文打点牢头 (换净食免私刑)</button>" : "<span class='tag tag-green'>已打点牢头享净食</span>") +
          (!isDeath
            ? ("<button class='btn btn-sm btn-gold' onclick='LS.UI.doBailSelf()'>纳银保释出狱 (" + LS.State.fmtWen(bailFee) + ((pr.minBailServeDays || 0) > (pr.daysServed || 0) ? ("·押满" + pr.minBailServeDays + "日准保") : "·支持银票") + ")</button>")
            : (isCorrupt
              ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.doBribeDeathRow()'>散财22两买通贪官改判「死罪活免」</button>"
              : "<span class='tag tag-red'>清官主政·死罪不准赎买</span>")) +
          "</div></div>" +
          "<div class='card' style='border-color:var(--gold)'><div class='card-title'><span>三层立体【越狱小副本】（成功追加12两海捕悬赏，水牢直通 Z=-1 暗渠鬼市）</span><span>体力 " + p.stamina + "/100</span></div>" +
          "<div class='btn-grid'>" + breakBtns + "</div></div>" +
          "<div class='card'><div class='card-title'><span>洛州州狱 · 同监囚徒 (" + inmates.length + "人)</span><span class='muted'>结交后越狱可煽动暴动分担火力</span></div>" +
          inmateHtml + "</div>";
        return;
      }

      var cangueNoticeHtml = "";
      if (p.cangue || (p.cangueDays || 0) > 0) {
        var cRem = p.cangue ? p.cangue.daysLeft : p.cangueDays;
        cangueNoticeHtml =
          "<div class='prison-banner'><strong class='red'>【街头枷号示众 · 尚余 " + cRem + " 日】</strong> " +
          "<span class='muted'>你项戴官府三十斤木枷锁在街口，期间无法移动与演武（可点下方「+1日」或开启倍速熬满开枷）。</span></div>";
      }

      if (p.intent === "wealth") {
        var auc = s.auction;
        var aucDays = auc ? Math.max(1, auc.endTick - s.tick) : 0;
        var aucBadge = auc ? (" <span class='tag tag-gold'>" + aucDays + "日落槌</span>") : "";
        var curTab = this.wealthTab || "jobs";
        var estateCnt = Array.isArray(p.estates) ? p.estates.length : 0;
        var indLabelShort = estateCnt > 0 ? ("实业(" + estateCnt + ")") : (p.jobSlotId ? "实业(职)" : "挂职·置契");
        if (mobile) {
          head.innerHTML =
            "<div class='m-wb-tabs'>" +
            "<button class='chip " + (curTab === "jobs" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"jobs\")'>招工榜</button>" +
            "<button class='chip " + (curTab === "industry" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"industry\")'>" + indLabelShort + "</button>" +
            "<button class='chip " + (curTab === "commerce" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"commerce\")'>商行(" + LS.State.getCargoUsed(p) + "/" + LS.State.getCargoMax(p) + ")</button>" +
            "<button class='chip " + (curTab === "auction" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"auction\")'>拍卖" + (auc ? ("(" + aucDays + "日)") : "") + "</button>" +
            "<button class='chip " + (curTab === "living" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"living\")'>食宿·钱庄</button>" +
            "</div>";
        } else {
          head.innerHTML =
            "<div style='display:flex;align-items:center;gap:5px;flex-wrap:wrap'>" +
            "<span class='gold' style='font-weight:700;margin-right:4px'>【敛财营生台】</span>" + liveBadgeHtml +
            "<button class='chip " + (curTab === "jobs" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"jobs\")'>本地招工榜</button>" +
            "<button class='chip " + (curTab === "industry" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"industry\")'>受聘挂职·置契" + (estateCnt > 0 ? (" (" + estateCnt + "产)") : (p.jobSlotId ? " (在职)" : "")) + "</button>" +
            "<button class='chip " + (curTab === "commerce" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"commerce\")'>四方商行 (" + LS.State.getCargoUsed(p) + "/" + LS.State.getCargoMax(p) + "担)</button>" +
            "<button class='chip " + (curTab === "auction" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"auction\")'>奇珍拍卖" + aucBadge + "</button>" +
            "<button class='chip " + (curTab === "living" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"living\")'>食宿车马·银票</button>" +
            "</div>" +
            "<div style='display:flex;align-items:center;gap:8px'>" +
            "<span class='muted' style='font-size:11px'>粮价 <span class='" + (grainMult >= 1.35 ? "red" : "green") + "'>" + grainMult.toFixed(2) + "x</span> ｜ 现钱 <span class='gold'>" + LS.State.fmtWen(p.wen) + "</span> ｜ 银票 <span class='green'>" + LS.State.fmtWen(p.bankWen || 0) + "</span></span>" +
            collapseBtn + "</div>";
        }

        if (isCollapsed) return;

        if (curTab === "industry") {
          var mySlot = p.jobSlotId ? LS.Industry.getIndustryById(p.jobSlotId) : null;
          var myEstates = (p.estates || []).map(function (eid) { return LS.Industry.getIndustryById(eid); }).filter(Boolean);
          var statusTopHtml = "<div class='card'><div class='card-title'><span>我的常业挂职与家族恒产</span><span class='muted'>零门槛小工偷师 → 正式把式/护院 → 置契东家</span></div>";
          if (mySlot) {
            var sm = LS.Data.getIndustryTypeMeta(mySlot.type);
            var myTier = LS.Industry.getActorStaffTier(p, mySlot);
            var myRoleTitle = myTier === "apprentice" ? sm.apprenticeRole : sm.staffRole;
            var sw = LS.Industry.calcStaffDailyWage(mySlot, p);
            var onDutyHere = (p.x === mySlot.x && p.y === mySlot.y && p.z === 0);
            var trainNote = myTier === "apprentice"
              ? (" · 每晚长「" + LS.Data.getSkillName(sm.apprenticeSkill) + "」熟练 · 达标自动转正")
              : " · 武学修炼78%";
            statusTopHtml += "<div style='font-size:12px;margin-bottom:5px'>受雇岗位：<strong class='green'>" + esc(mySlot.cityName + "·" + mySlot.name) + "「" + esc(myRoleTitle) + "」</strong> " +
              (onDutyHere ? ("<span class='tag tag-green'>在岗 · 日例约" + LS.State.fmtWen(sw) + trainNote + "</span>") : "<span class='tag tag-gold'>离城暂休 (逾" + (myTier === "apprentice" ? "15" : "18") + "日除名)</span>") +
              " <button class='btn btn-sm' onclick='LS.UI.doResignStaff()'>辞去差事</button></div>";
          } else {
            statusTopHtml += "<div class='muted' style='font-size:11.5px;margin-bottom:4px'>当前未在任何铺面受雇。初出江湖技艺未精或护院满员时，可先入铺当零门槛「小工/学徒」（稳拿日例糊口并每晚习练医术/锻造/口才/商贾/采猎，达标自动转正为高薪把式/护院）。</div>";
          }
          if (myEstates.length > 0) {
            statusTopHtml += "<div>名下红契恒产：" + myEstates.map(function (es) {
              var ed = LS.Industry.calcEstateDailyNetWen(es);
              return "<span class='tag tag-gold'>" + esc(es.cityName + "·" + es.name) + " (日净+" + LS.State.fmtWen(ed.netWen) + ")</span>";
            }).join(" ") + "</div>";
          } else {
            statusTopHtml += "<div class='muted' style='font-size:11.5px'>名下尚无红契恒产（攒足 25~45 两盘下五大商埠官牙闲置铺面当东家后，闭关游历享 100% 满效率；盘下铁坊更享自家百炼大炉免租开炉）。</div>";
          }
          statusTopHtml += "</div>";

          var localInds = inMarket ? LS.Industry.getIndustriesAt(p.x, p.y) : [];
          var showInds = localInds.length > 0 ? localInds : (s.industries || []);
          var pros = localInds.length > 0 ? LS.Industry.getCityProsperityMult(p.x, p.y) : 1.0;
          var listTitle = localInds.length > 0
            ? ("本地定额实体铺面 (" + localInds.length + "处 · 城池景气 " + pros.toFixed(2) + "x)")
            : "洛州五大商埠 23 处定额铺面总览（须亲赴对应商埠应聘或立契认购）";

          var indCards = showInds.map(function (ind) {
            var tm = LS.Data.getIndustryTypeMeta(ind.type);
            var div = LS.Industry.calcEstateDailyNetWen(ind);
            var isMyDeed = ind.ownerId === p.id;
            var isMyJob = p.jobSlotId === ind.id;
            var myJobTier = isMyJob ? LS.Industry.getActorStaffTier(p, ind) : "";
            var eligF = LS.Industry.checkStaffEligibility(p, ind);
            var eligA = LS.Industry.checkApprenticeEligibility(p, ind);
            var wageEstF = LS.Industry.calcFormalDailyWageEst(ind, p);
            var wageEstA = LS.Industry.calcApprenticeDailyWage(ind, p);
            var hereNow = (p.x === ind.x && p.y === ind.y && p.z === 0);
            var ownerTag = isMyDeed
              ? "<span class='tag tag-gold'>我的恒产</span>"
              : (ind.ownerId
                ? ("<span class='tag'>东家：" + esc(ind.ownerName) + "</span>")
                : (ind.inAuction ? "<span class='tag tag-purple'>罚没雅拍中</span>" : ("<span class='tag tag-green'>官牙待售 · " + ind.deedPriceTaels + "两</span>")));
            var actionBtns = "";
            if (!hereNow) {
              actionBtns = "<button class='btn btn-sm' onclick='LS.UI.goIndustryCity(" + ind.x + "," + ind.y + ")'>自动赶赴该城</button>";
            } else {
              if (isMyJob) {
                if (myJobTier === "apprentice" && eligF.ok) {
                  actionBtns += "<button class='btn btn-sm btn-gold' onclick='LS.UI.doApplyStaff(\"" + ind.id + "\", false)'>转正升任" + esc(tm.staffRole) + "</button>";
                }
                actionBtns += "<button class='btn btn-sm' onclick='LS.UI.doResignStaff()'>辞去" + esc(myJobTier === "apprentice" ? tm.apprenticeRole : tm.staffRole) + "</button>";
              } else if (!isMyDeed) {
                actionBtns += "<button class='btn btn-sm " + (eligF.ok ? "btn-gold" : "") + "' " + (!eligF.ok ? "disabled" : "") + " onclick='LS.UI.doApplyStaff(\"" + ind.id + "\", false)'>应聘" + esc(tm.staffRole) + "</button>";
                actionBtns += "<button class='btn btn-sm' " + (!eligA.ok ? "disabled" : "") + " onclick='LS.UI.doApplyStaff(\"" + ind.id + "\", true)'>当" + esc(tm.apprenticeRole) + "(零门槛)</button>";
              }
              if (!ind.ownerId && !ind.inAuction) {
                actionBtns += "<button class='btn btn-sm btn-gold' onclick='LS.UI.doBuyDeed(\"" + ind.id + "\")'>认购红契 (" + ind.deedPriceTaels + "两)</button>";
              } else if (ind.inAuction) {
                actionBtns += "<button class='btn btn-sm btn-gold' onclick='LS.UI.setWealthTab(\"auction\")'>赴拍卖席竞买</button>";
              }
            }
            return "<div class='job-card " + ((isMyDeed || isMyJob) ? "selected" : "") + "'>" +
              "<div><div style='display:flex;justify-content:space-between;align-items:center;gap:4px'>" +
              "<strong class='" + (isMyDeed ? "gold" : "") + "'>[" + esc(ind.cityName) + "] " + esc(ind.name) + "</strong>" + ownerTag + "</div>" +
              "<div class='muted' style='font-size:11px;margin-top:3px'>" + esc(tm.name) + " · 东家日净 <span class='gold'>" + LS.State.fmtWen(div.netWen) + "</span> ｜ 正式「" + esc(tm.staffRole) + "」(" + (ind.staffIds || []).length + "/" + ind.maxStaff + "席·" + wageEstF + "文)" + (!eligF.ok && !isMyJob && !isMyDeed ? (" <span class='red'>[" + esc(eligF.reason) + "]</span>") : "") + "</div>" +
              "<div class='muted' style='font-size:11px;margin-top:2px'>小工「<span class='green'>" + esc(tm.apprenticeRole) + "</span>」(" + (ind.apprenticeIds || []).length + "/" + (ind.maxApprentices || 3) + "席·约" + wageEstA + "文/日 · 练" + esc(LS.Data.getSkillName(tm.apprenticeSkill)) + ")</div></div>" +
              "<div class='btn-grid' style='justify-content:flex-end;margin-top:5px'>" + actionBtns + "</div></div>";
          }).join("");

          body.innerHTML = cangueNoticeHtml + statusTopHtml +
            "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>" + listTitle + "：</div>" +
            "<div class='wb-grid'>" + indCards + "</div>";
          return;
        }

        if (curTab === "jobs") {
          var jobs = LS.Events.getAvailableJobs(p);
          var jobCards = jobs.map(function (item) {
            var j = item.meta;
            var sel = (p.jobId || "auto") === j.id;
            var cls = "job-card" + (sel ? " selected" : "") + (!item.enabled ? " disabled" : "");
            return "<div class='" + cls + "'>" +
              "<div><div style='display:flex;justify-content:space-between;align-items:center;gap:4px'>" +
              "<strong class='" + (sel ? "gold" : "") + "'>" + esc(j.name) + "</strong>" +
              "<span class='tag " + (sel ? "tag-gold" : "") + "'>" + esc(j.payStr) + "</span></div>" +
              "<div class='muted' style='font-size:11px;margin-top:3px'>" + esc(j.desc) + "</div>" +
              (item.reason ? ("<div class='red' style='font-size:11px;margin-top:2px'>" + esc(item.reason) + "</div>") : "") +
              "</div>" +
              "<div style='text-align:right;margin-top:4px'>" +
              "<button class='btn btn-sm " + (sel ? "btn-gold" : "") + "' " + (!item.enabled || !p.alive ? "disabled" : "") +
              " onclick='LS.UI.selectJob(\"" + j.id + "\")'>" + (sel ? "当前挂机饭碗" : "选为挂机营生") + "</button></div></div>";
          }).join("");

          var effLodId = p.seekingLivelihood ? "camp" : (inPostStation && p.lodging === "deluxe" ? "inn" : (p.lodging || "inn"));
          var dailyFood = atMessHall ? 0 : LS.World.calcLodgingCost(effLodId, p.x, p.y, hasShelter);
          var halfFood = atMessHall ? 0 : Math.max(10, Math.ceil(LS.World.calcLodgingCost("camp", p.x, p.y, hasShelter) * 0.5));
          var foodDesc = atMessHall
            ? ("本派公厨管饱 (个人0文 / 公库-" + Math.max(5, Math.round(12 * grainMult)) + "文)")
            : (LS.State.fmtWen(dailyFood) + (p.seekingLivelihood ? (" (谋生破庙节流 · 半饱杂糠" + halfFood + "文)") : (inPostStation ? " (官驿通铺歇脚)" : "")));
          var summaryLine = mobile
            ? ("<div class='muted' style='font-size:11.5px;margin-bottom:6px'>实时粮价：<span class='" + (grainMult >= 1.35 ? "red" : "gold") + "'>" + grainMult.toFixed(2) + "x</span>" +
               (dis ? (" · <span class='red'>【" + esc(dis.name) + "】</span>") : "") +
               " ｜ 今日食宿预估：<span class='gold'>" + foodDesc + "</span></div>")
            : ("<div class='muted' style='font-size:11.5px;margin-bottom:6px'>当前地界：<span class='gold'>" + esc(LS.World.getZoneTitle(p.x, p.y, p.z)) + "</span>" +
               (dis ? ("（正逢<span class='red'>【" + esc(dis.name) + "】</span>）") : "") +
               " ｜ 实时粮价：<span class='" + (grainMult >= 1.35 ? "red" : "gold") + "'>" + grainMult.toFixed(2) + "x</span>" +
               " ｜ 今日食宿预估：<span class='gold'>" + foodDesc + "</span>：</div>");
          body.innerHTML = cangueNoticeHtml + summaryLine + "<div class='wb-grid'>" + jobCards + "</div>";
          return;
        }

        if (curTab === "commerce") {
          var usedCap = LS.State.getCargoUsed(p);
          var maxCap = LS.State.getCargoMax(p);
          var cartM = LS.Data.getCartMeta(p.cartId || "cart_none");
          if (!inMarket) {
            var myCargoRows = Object.keys(p.cargo || {}).map(function (gid) {
              var gm = LS.Data.getGoodMeta(gid);
              var en = p.cargo[gid];
              return "<span class='tag tag-gold'>" + esc(gm ? gm.name : gid) + " ×" + en.qty + "担 (本:" + LS.State.fmtWen(en.avgCost) + ")</span>";
            }).join("");
            body.innerHTML =
              "<div class='card'><div class='card-title'><span>野外行商货担 (" + usedCap + "/" + maxCap + "担 · " + esc(cartM.name) + ")</span></div>" +
              "<div class='muted' style='font-size:12px;margin-bottom:6px'>此处并非五大商埠（洛州孤城 0,0 / 万金商镇 4,3 / 南津盐渡 3,-3 / 朔风边集 -4,4 / 赤砂漕渡 2,0），无大宗四方商行分号。你在山野猎得的皮毛药材或外地购入的货殖已妥善装车，请前往五大商埠 (Z=0) 挂牌出货。</div>" +
              "<div>" + (myCargoRows || "<span class='muted'>当前货担空置</span>") + "</div></div>";
            return;
          }

          var quotes = LS.World.getMarketQuotes(p.x, p.y);
          var rowsHtml = quotes.map(function (q) {
            var held = (p.cargo && p.cargo[q.id]) ? p.cargo[q.id] : null;
            var heldStr = held ? (held.qty + "担 (均本" + (held.avgCost > 0 ? LS.State.fmtWen(held.avgCost) : "0") + ")") : "-";
            var multCls = q.mult >= 1.35 ? "red" : (q.mult <= 0.8 ? "green" : "muted");
            return "<tr class='market-row'>" +
              "<td class='m-col-name'><strong>" + esc(q.name) + "</strong> <span class='tag " + q.tagCls + "'>" + esc(q.tag) + "</span></td>" +
              "<td class='m-col-buy' data-label='进价'><span class='gold'>" + LS.State.fmtWen(q.buyWen) + "</span> <span class='muted'>(存" + q.stock + "/" + q.targetStock + ")</span> <span class='" + multCls + "' style='font-size:11px'>" + q.mult.toFixed(2) + "x</span></td>" +
              "<td class='m-col-sell' data-label='收价'><span class='green'>" + LS.State.fmtWen(q.sellWen) + "</span></td>" +
              "<td class='m-col-held' data-label='持仓'>" + heldStr + "</td>" +
              "<td class='m-col-act'><div style='display:flex;gap:3px;flex-wrap:wrap'>" +
              "<button class='btn btn-sm' " + (!p.alive || q.stock <= 0 || usedCap >= maxCap ? "disabled" : "") + " onclick='LS.UI.tradeGood(\"" + q.id + "\", 1)'>买1</button>" +
              "<button class='btn btn-sm' " + (!p.alive || q.stock <= 0 || usedCap >= maxCap ? "disabled" : "") + " onclick='LS.UI.tradeGood(\"" + q.id + "\", 5)'>买5</button>" +
              "<button class='btn btn-sm btn-gold' " + (!p.alive || !held ? "disabled" : "") + " onclick='LS.UI.tradeGood(\"" + q.id + "\", -999)'>全卖</button>" +
              "</div></td></tr>";
          }).join("");

          var hubGuideHtml = (LS.Data.PUBLIC_WAYPOINTS || []).filter(function (w) { return w.isHub; }).map(function (w) {
            var isHereW = (p.x === w.x && p.y === w.y && p.z === 0);
            var isDestW = (p.autoDest && p.autoDest.x === w.x && p.autoDest.y === w.y && p.autoDest.z === 0);
            return "<button class='btn btn-sm " + (isHereW || isDestW ? "btn-gold" : "") + "' " + (isHereW ? "disabled" : "") +
              " onclick='LS.UI.navToCoord(" + w.x + "," + w.y + ",0,\"" + escJsArg(w.name) + "\")'>" +
              esc(w.name) + "(" + w.x + "," + w.y + ") · " + esc(w.spec.split("｜")[0].trim()) +
              (isHereW ? " [本城]" : (isDestW ? " [赶赴中]" : " ▸")) + "</button>";
          }).join("");

          body.innerHTML =
            "<div class='card' style='margin-bottom:6px;padding:7px 9px'>" +
            "<div style='display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px;margin-bottom:5px'>" +
            "<span style='font-size:11.5px'><strong class='gold'>五城商路特产路引</strong> <span class='muted'>（仅标原产低价货，不透视异城实时倍率；点击即赶路且不改敛财志向）</span></span>" +
            (p.autoDest ? ("<button class='btn btn-sm btn-danger' onclick='LS.UI.setAutoDest(null)'>停步 (" + p.autoDest.x + "," + p.autoDest.y + ")</button>") : "") +
            "</div><div class='btn-grid'>" + hubGuideHtml + "</div></div>" +
            "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:6px'>" +
            "<span class='muted' style='font-size:11.5px'>运力：<span class='gold'>" + esc(cartM.name) + " (" + usedCap + "/" + maxCap + "担)</span> ｜ 五大商埠物理库存挂钩民户规模与四季消长：买多即涨，卖货入仓即平抑物价。</span>" +
            (usedCap > 0 ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.sellAllCargo()'>一键清空货担入仓</button>" : "") +
            "</div>" +
            "<table class='market-table'><thead><tr><th>大宗货殖</th><th>进价 (库存/均衡 · 倍率)</th><th>收价 (首担)</th><th>随车持仓</th><th>进出操作</th></tr></thead><tbody>" +
            rowsHtml + "</tbody></table>";
          return;
        }

        if (curTab === "auction") {
          var consignBtns = Object.keys(p.bag || {}).filter(function (k) {
            return p.bag[k] > 0 && k !== "anvil_kit" && LS.Data.getItemMeta(k).price >= 600;
          }).map(function (k) {
            var im = LS.Data.getItemMeta(k);
            return "<button class='btn btn-sm' onclick='LS.UI.consignBagItem(\"" + k + "\")'>寄拍【" + esc(im.name) + "】</button>";
          }).join("");
          var canConsignWep = p.weaponId && p.weaponId !== "w_dagger";

          if (!auc) {
            var nextDays = ((16 - (s.tick % 15)) % 15) || 15;
            body.innerHTML =
              "<div class='card'><div class='card-title'><span>商行雅拍筹备中</span></div>" +
              "<div class='muted'>上一期拍品已尽数交割落幕，洛州各大商行正四方征集名匠神兵、孤本秘籍与奇珍异宝，预计约 " + nextDays + " 日后重新挂牌开槌。</div></div>";
            return;
          }

          var leftD = Math.max(1, auc.endTick - s.tick);
          var lotCards = auc.lots.map(function (lot) {
            var isMine = lot.bidderId === p.id;
            var nextPrice = lot.bidderId ? (lot.bidWen + lot.stepWen) : lot.startWen;
            return "<div class='job-card " + (isMine ? "selected" : "") + "'>" +
              "<div><div style='display:flex;justify-content:space-between;align-items:center'>" +
              "<span class='gold' style='font-weight:700'>" + esc(lot.name) + "</span>" +
              "<span class='tag " + (auc.isBlack ? "tag-purple" : "tag-gold") + "'>" + (auc.isBlack ? "鬼市暗拍" : "商行雅拍") + "</span></div>" +
              "<div class='muted' style='font-size:11px;margin:3px 0'>来历：" + esc(lot.originDesc) + "（委托：" + esc(lot.sellerName) + "）</div>" +
              "<div style='font-size:11.5px'>当前叫价：<span class='gold'>" + LS.State.fmtWen(lot.bidWen) + "</span> ｜ 领拍：<span class='" + (isMine ? "green" : "") + "'>" + esc(lot.bidderName) + "</span></div></div>" +
              "<div style='display:flex;justify-content:space-between;align-items:center;margin-top:5px'>" +
              "<span class='muted' style='font-size:10.5px'>加价阶梯 +" + LS.State.fmtWen(lot.stepWen) + "</span>" +
              "<button class='btn btn-sm btn-gold' " + (!p.alive || lot.sellerId === p.id ? "disabled" : "") +
              " onclick='LS.UI.bidLot(\"" + lot.id + "\")'>" + (isMine ? ("继续加价 (" + LS.State.fmtWen(nextPrice) + ")") : ("举牌 " + LS.State.fmtWen(nextPrice))) + "</button></div></div>";
          }).join("");

          body.innerHTML =
            "<div style='display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px'>" +
            "<div><strong class='gold'>" + esc(auc.title) + "</strong> <span class='muted'>｜ 主会场 (" + auc.x + "," + auc.y + "," + auc.z + ") ｜ 距落槌尚余 <span class='red'>" + leftD + " 日</span></span></div>" +
            "<div style='display:flex;gap:4px;flex-wrap:wrap'>" +
            (inMarket && canConsignWep ? "<button class='btn btn-sm' onclick='LS.UI.consignMyWeapon()'>解佩寄拍随身兵刃</button>" : "") +
            (inMarket ? consignBtns : "<span class='muted' style='font-size:11px'>（在五大商埠商行可委托寄拍珍品）</span>") +
            "</div></div>" +
            "<div class='wb-grid'>" + lotCards + "</div>";
          return;
        }

        var lodBtns = LS.Data.LODGINGS.map(function (ld) {
          var active = (p.lodging || "inn") === ld.id;
          var foodToday = Math.max(6, Math.round(ld.foodBaseWen * grainMult));
          var townToday = ld.roomWen + foodToday;
          return "<button class='btn btn-sm " + (active ? "btn-gold" : "") + "' title='" + esc(ld.desc) + "' onclick='LS.UI.selectLodging(\"" + ld.id + "\")'>" +
            esc(ld.name) + " (宿" + ld.roomWen + "+食" + foodToday + "=" + townToday + "文/日)</button>";
        }).join("");

        var cartBtns = LS.Data.CARTS.map(function (ct) {
          var active = (p.cartId || "cart_none") === ct.id;
          return "<button class='btn btn-sm " + (active ? "btn-gold" : "") + "' " + (active || !inMarket ? "disabled" : "") +
            " onclick='LS.UI.buyCartUI(\"" + ct.id + "\")'>" + esc(ct.name) + " (" + ct.cap + "担·" + (ct.price > 0 ? LS.State.fmtWen(ct.price) : "自带") + ")</button>";
        }).join("");

        body.innerHTML =
          "<div class='card'><div class='card-title'><span>每日食宿档位（实时粮价 " + grainMult.toFixed(2) + "x ｜ 本派驻地享公厨免个人餐费）</span></div>" +
          "<div class='muted' style='font-size:11px;margin-bottom:5px'>客栈上房仅五大商埠设有；官道军驿提供大车店通铺歇脚；荒野自动折算行旅干粮。</div>" +
          "<div class='btn-grid'>" + lodBtns + "</div></div>" +
          "<div class='card'><div class='card-title'><span>车马行 · 扩充行商货担运力</span><span class='muted'>" + (inMarket ? "本地商埠可换置车马" : "需在五大商埠换置") + "</span></div>" +
          "<div class='btn-grid'>" + cartBtns + "</div></div>" +
          "<div class='card'><div class='card-title'><span>四方钱庄 · 银票通兑（随身现钱过多易“财露白”招贼，兑成银票可防偷防抢且五城通兑）</span></div>" +
          "<div style='font-size:11.5px;margin-bottom:5px'>随身现钱：<span class='gold'>" + LS.State.fmtWen(p.wen) + "</span> ｜ 钱庄银票：<span class='green'>" + LS.State.fmtWen(p.bankWen || 0) + "</span>（存票收 1% 汇水火耗）</div>" +
          "<div class='btn-grid'>" +
          "<button class='btn btn-sm btn-gold' " + (!inMarket ? "disabled" : "") + " onclick='LS.UI.bankAct(\"dep\", 1000)'>存 1 两兑票</button>" +
          "<button class='btn btn-sm btn-gold' " + (!inMarket ? "disabled" : "") + " onclick='LS.UI.bankAct(\"dep\", 5000)'>存 5 两兑票</button>" +
          "<button class='btn btn-sm btn-gold' " + (!inMarket ? "disabled" : "") + " onclick='LS.UI.bankAct(\"dep\", \"all\")'>仅留300文余钱全存</button>" +
          "<button class='btn btn-sm' " + (!inMarket ? "disabled" : "") + " onclick='LS.UI.bankAct(\"wit\", 1000)'>支取 1 两现钱</button>" +
          "<button class='btn btn-sm' " + (!inMarket ? "disabled" : "") + " onclick='LS.UI.bankAct(\"wit\", \"all\")'>全部兑现</button>" +
          "</div></div>";
        return;
      }

      if (mobile) {
        head.innerHTML =
          "<div style='display:flex;justify-content:space-between;align-items:center;width:100%'>" +
          "<div><span class='gold' style='font-weight:700'>【" + esc(intentMeta.name) + "行事台】</span>" + liveBadgeHtml + "</div>" +
          "<span class='muted' style='font-size:11px'>粮价 " + grainMult.toFixed(2) + "x</span></div>";
      } else {
        head.innerHTML =
          "<div style='display:flex;align-items:center;gap:6px;flex-wrap:wrap'><span class='gold' style='font-weight:700'>【" + esc(intentMeta.name) + "行事台】</span>" +
          liveBadgeHtml +
          "<span class='muted' style='font-size:11.5px'>" + esc(intentMeta.desc) + "</span></div>" +
          "<div style='display:flex;align-items:center;gap:8px'>" +
          "<span class='muted' style='font-size:11px'>粮价 " + grainMult.toFixed(2) + "x ｜ 现钱 <span class='gold'>" + LS.State.fmtWen(p.wen) + "</span></span>" +
          collapseBtn + "</div>";
      }
      if (isCollapsed) return;

      if (p.intent === "martial") {
        var trainOpts = [{ id: "auto", name: "随心演武（主修成名技+偶发切磋）" }, { id: "solo", name: "闭门苦修（谢绝同格切磋）" }]
          .concat(["neigong", "qinggong", "huti"].concat(LS.Data.COMBAT_SKILLS).map(function (sid) {
            return { id: sid, name: "专修·" + LS.Data.getSkillName(sid) + " (" + p.skills[sid].lv + ")" };
          }));
        var tBtns = trainOpts.map(function (o) {
          var act = (p.trainFocus || "auto") === o.id;
          return "<button class='btn btn-sm " + (act ? "btn-gold" : "") + "' onclick='LS.UI.setTrainFocus(\"" + o.id + "\")'>" + esc(o.name) + "</button>";
        }).join("");
        var exitNeed = LS.World.getSurvivalExitWen(p.x, p.y, p);
        var staffNote = (LS.Industry && LS.Industry.isWorkingRetainerToday && LS.Industry.isWorkingRetainerToday(p))
          ? " <span class='green'>【当前受聘挂职在岗：每晚稳领日例保食宿，修炼进度按 78% 推进】</span>"
          : ((p.estates && p.estates.length > 0) ? " <span class='gold'>【东家恒产输血：100% 满效率脱产苦修】</span>" : "");
        body.innerHTML =
          cangueNoticeHtml +
          "<div class='card'><div class='card-title'><span>指定日常挂机修炼科目</span><span class='muted'>演武需体力≥20(耗12) · 君子切磋无毒轻伤</span></div>" +
          "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>断粮缺钱时自动暂谋生计攒足宽回滞安全垫（当前约 " + exitNeed + "文）后切回演武；攒够 900文 在商埠自动配齐对口入门兵刃。" + staffNote + "</div>" +
          "<div class='btn-grid'>" + tBtns +
          "<button class='btn btn-sm' onclick='LS.UI.jumpToIndustry()'>前往受聘挂职 / 置契立业 ▸</button></div></div>";
        return;
      }

      if (p.intent === "wander") {
        var destBtns = [
          { label: "洛州孤城·镇守府 (0,0,0)", x: 0, y: 0, z: 0 },
          { label: "嵩山古刹·少林总坛 (1,2,0)", x: 1, y: 2, z: 0 },
          { label: "武当行宫山麓 (-3,1,0)", x: -3, y: 1, z: 0 },
          { label: "朔风边集·铸剑炉 (-4,4,0)", x: -4, y: 4, z: 0 },
          { label: "南津盐渡·百花庐 (3,-3,0)", x: 3, y: -3, z: 0 },
          { label: "万金商镇 (4,3,0)", x: 4, y: 3, z: 0 },
          { label: "赤砂漕渡 (2,0,0)", x: 2, y: 0, z: 0 }
        ].map(function (d) {
          var isCur = p.autoDest && p.autoDest.x === d.x && p.autoDest.y === d.y;
          return "<button class='btn btn-sm " + (isCur ? "btn-gold" : "") + "' onclick='LS.UI.setAutoDest(" + d.x + "," + d.y + "," + d.z + ")'>" + esc(d.label) + "</button>";
        }).join("");
        body.innerHTML =
          "<div class='card'><div class='card-title'><span>洛州行旅漫游罗盘</span>" +
          (p.autoDest ? ("<span class='gold'>正赶往 (" + p.autoDest.x + "," + p.autoDest.y + "," + p.autoDest.z + ")</span>") : "<span class='muted'>随兴四方漫游</span>") + "</div>" +
          "<div class='btn-grid'>" + destBtns +
          (p.autoDest ? "<button class='btn btn-sm btn-danger' onclick='LS.UI.setAutoDest(null)'>取消定向赶路</button>" : "") +
          "</div></div>";
        return;
      }

      var hereCount = s.npcs.filter(function (n) { return n.alive && !n.prison && n.x === p.x && n.y === p.y && n.z === p.z; }).length;
      var myFac = LS.State.getFaction(p.factionId);
      var myQuota = LS.State.getDutyQuota(p);
      body.innerHTML =
        "<div class='card'><div class='card-title'><span>当前挂机态势</span></div>" +
        "<div style='font-size:12px'>同格具名人物：<span class='gold'>" + hereCount + " 人</span> ｜ " +
        (myFac ? ("效力势力：【" + esc(myFac.name) + "】(" + esc(p.rank) + " · 贡献 " + (p.contrib || 0) + " · 本月当差 " + (p.monthDutyDays || 0) + "/" + myQuota + "日)") : "当前为自由散人（若挂【争权】将自动寻访洛州各方驻地）") +
        "</div><div class='muted' style='font-size:11.5px;margin-top:4px'>提示：切至底部【敛财】意图可随时打开本地招工榜、五大商埠四方商行与奇珍拍卖会。</div></div>";
    },

    toggleWorkbench: function () {
      this.wbCollapsed = !this.wbCollapsed;
      this.renderWorkbench(LS.State.current, LS.State.current.player);
    },
    setWealthTab: function (tab) {
      this.wealthTab = tab;
      this.wbCollapsed = false;
      this.renderWorkbench(LS.State.current, LS.State.current.player);
    },
    selectJob: function (jobId) {
      this.act(function () {
        var p = LS.State.current.player;
        p.jobId = jobId;
        p.intent = "wealth";
      });
      this.renderIntentBar();
    },
    selectLodging: function (lodId) {
      this.act(function () {
        LS.State.current.player.lodging = lodId;
      });
    },
    tradeGood: function (goodId, qty) {
      this.act(function () {
        var p = LS.State.current.player;
        if (qty > 0) LS.Events.Commerce.buyGood(p, goodId, qty, false);
        else LS.Events.Commerce.sellGood(p, goodId, Math.abs(qty), false);
      });
    },
    sellAllCargo: function () {
      this.act(function () {
        LS.Events.Commerce.sellAllGoods(LS.State.current.player, false);
      });
    },
    buyCartUI: function (cartId) {
      this.act(function () {
        LS.Events.Commerce.buyCart(LS.State.current.player, cartId);
      });
    },
    bankAct: function (mode, amt) {
      this.act(function () {
        if (mode === "dep") LS.Events.Commerce.bankDeposit(LS.State.current.player, amt);
        else LS.Events.Commerce.bankWithdraw(LS.State.current.player, amt);
      });
    },
    bidLot: function (lotId) {
      this.act(function () {
        LS.Events.Auction.playerBid(lotId, 1);
      });
    },
    consignBagItem: function (itemId) {
      this.act(function () {
        LS.Events.Auction.consignItem(LS.State.current.player, itemId);
      });
    },
    consignMyWeapon: function () {
      this.act(function () {
        LS.Events.Auction.consignWeapon(LS.State.current.player);
      });
    },
    setTrainFocus: function (focusId) {
      this.act(function () {
        LS.State.current.player.trainFocus = focusId;
      });
    },
    setAutoDest: function (x, y, z) {
      this.act(function () {
        var s = LS.State.current;
        var p = s.player;
        if (x === null || x === undefined) {
          p.autoDest = null;
          if (LS.World && LS.World.setSpeed && s.speed > 0) LS.World.setSpeed(0);
        } else {
          if (p.prison || p.cangue || (p.cangueDays || 0) > 0) return;
          p.autoDest = { x: x, y: y, z: z || 0 };
          if (LS.World && LS.World.setSpeed && (s.speed || 0) === 0) LS.World.setSpeed(1);
        }
      });
    },

    // =========================================================================
    // 右栏：立体空间与分层服务（五大商埠 / 暗渠鬼市 / 官道驿站 / 荒野便携炉砧）
    // =========================================================================
    renderRight: function (s, p) {
      this.renderMapPane(s, p);
      this.renderNpcsPane(s, p);
      this.renderFactionsPane(s, p);
      this.renderLedgersPane(s, p);
    },

    renderMapPane: function (s, p) {
      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var effDanger = LS.World.getEffectiveDanger(p.x, p.y, p.z);
      var dis = LS.World.getDisasterAt(p.x, p.y);
      var zLabel = p.z === 0 ? "地表红尘 (Z=0)" : (p.z > 0 ? ("高空绝壁 (Z=+" + p.z + ")") : ("地底深渊 (Z=" + p.z + ")"));
      var nd = LS.World.getSparseNode(p.x, p.y, p.z, false);

      var cells = [];
      for (var dy = 2; dy >= -2; dy--) {
        for (var dx = -2; dx <= 2; dx++) {
          var cx = p.x + dx;
          var cy = p.y + dy;
          if (cx < -6 || cx > 6 || cy < -6 || cy > 6) {
            cells.push("<div class='map-cell muted'>界外</div>");
            continue;
          }
          var ct = LS.World.getTerrainAt(cx, cy, p.z);
          var cLm = (p.z === 0 && LS.Data.LANDMARKS) ? LS.Data.LANDMARKS[cx + "," + cy] : null;
          var cFac = LS.World.getFactionAt(cx, cy, p.z);
          var hasGrave = s.graves.some(function (g) { return !g.looted && g.x === cx && g.y === cy && g.z === p.z; });
          var cls = "map-cell" + (dx === 0 && dy === 0 ? " current" : "") + (hasGrave ? " has-grave" : "");
          var shortLabel = cLm ? cLm.name.slice(0, 2) : (cFac ? cFac.name.slice(0, 2) : ct.name.slice(0, 2));
          cells.push("<div class='" + cls + "' title='(" + cx + "," + cy + "," + p.z + ") " + esc(LS.World.getZoneTitle(cx, cy, p.z)) + "'>" +
            shortLabel + (hasGrave ? "·冢" : "") + "<div class='muted' style='font-size:9px'>" + cx + "," + cy + "</div></div>");
        }
      }

      var localSpecialHtml = "";
      if (nd && nd.resource && nd.resource.stock > 0) {
        localSpecialHtml +=
          "<div class='card' style='border-color:var(--green)'>" +
          "<div class='card-title'><span class='green'>已勘破：" + esc(nd.resource.name) + "</span><span>余量 " + nd.resource.stock + "</span></div>" +
          "<button class='btn btn-gold btn-sm' onclick='LS.UI.doHarvest()'>立即开采 / 摸金 (+1日)</button></div>";
      }

      if (p.x === 0 && p.y === 0 && p.z === 0) {
        var jailedAll = (LS.World.getJailedActors ? LS.World.getJailedActors() : []).filter(function (x) { return !x.isPlayer; });
        var corruptFlag = LS.World.isCorruptGovernor && LS.World.isCorruptGovernor();
        localSpecialHtml +=
          "<div class='card' style='border-color:" + (jailedAll.length ? "var(--red)" : "var(--border)") + "'>" +
          "<div class='card-title'><span>【洛州州狱】镇守府大牢 (在押 " + jailedAll.length + " 人)</span>" +
          "<span class='tag " + (corruptFlag ? "tag-red" : "tag-blue") + "'>" + (corruptFlag ? "吏治贪酷·证物易失" : "典狱严明") + "</span></div>" +
          "<div class='muted' style='font-size:11.5px;margin-bottom:5px'>" +
          (jailedAll.length
            ? ("当前收押：" + jailedAll.slice(0, 4).map(function (j) { return "【" + esc(j.name) + "】(" + (j.prison.executionDays ? ("死牢" + j.prison.executionDays + "日") : (j.prison.daysLeft + "日")) + ")"; }).join("、") + (jailedAll.length > 4 ? " 等" : ""))
            : "眼下州狱号房暂无具名江湖重犯。") +
          "</div><div class='btn-grid'>" +
          "<button class='btn btn-sm btn-gold' " + (!p.alive || p.prison ? "disabled" : "") + " onclick='LS.UI.openPrisonModal()'>探监代赎 / 提刀劫狱</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.jumpToIndustry()'>查看本城 8 处产业铺面</button>" +
          "</div></div>";
      }

      var gravesHere = s.graves.filter(function (g) {
        if (g.looted || g.x !== p.x || g.y !== p.y) return false;
        if (g.z === p.z) return true;
        if (p.z === 0 && g.isDungeon && g.z === -1) {
          var subN = LS.World.getSparseNode(p.x, p.y, -1, false);
          return !!(subN && subN.unlockedZ);
        }
        return false;
      });
      gravesHere.forEach(function (g) {
        var btnText = g.isDungeon
          ? (p.z === -1 ? ("探入古墓副本 (" + (g.depth || 0) + "/3层)") : "潜入地底古墓 (Z=-1)")
          : "挖掘遗冢继承遗产";
        var btnAct = (g.isDungeon && p.z !== -1)
          ? "LS.World.movePlayer(0,0,-1)"
          : ("LS.UI.doDigGrave(\"" + g.id + "\")");
        localSpecialHtml +=
          "<div class='card' style='border-color:var(--purple)'>" +
          "<div class='card-title'><span class='purple'>" + (g.isDungeon ? "地底古墓副本" : "无主遗冢") + "：【" + esc(g.name) + "】之墓</span>" +
          (g.isPlayerGen ? ("<span class='tag tag-gold'>前世·第" + g.isPlayerGen + "世</span>") : "") + "</div>" +
          "<div class='muted' style='font-size:11.5px;margin-bottom:5px'>立冢于 " + esc(g.deathDate) + "（" + esc(g.cause) + "）" +
          (g.isDungeon ? (" ｜ 探索进度：" + (g.depth || 0) + "/3 层") : "") + "</div>" +
          "<div class='btn-grid'>" +
          "<button class='btn btn-gold btn-sm' onclick='" + btnAct + "'>" + btnText + "</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.showBiographyModalById(\"" + g.id + "\", false)'>碑文《本纪》</button>" +
          "</div></div>";
      });

      var marketHtml = "";
      // 1. 五大商埠地表（完整医馆 + 九品铁铺三路开炉 + 极简茶肆耳目）
      if (t.hasMarket && p.z === 0) {
        var smithCtx = LS.Events.Economy.getLocalSmithContext ? LS.Events.Economy.getLocalSmithContext(p) : { masterDuanzao: 18, shelfDuanzao: 18 };
        var smithTag = smithCtx.bestSmithNpc
          ? ("坐镇匠师：" + esc(smithCtx.bestSmithNpc.name) + "(锻" + smithCtx.masterDuanzao + ")")
          : ("铁铺匠徒(锻" + smithCtx.masterDuanzao + ")");
        var shopItems = ["torch", "primer", "wine", "shovel", "hook", "salve", "antipill", "anvil_kit", "calm", "neidan", "detox"].map(function (id) {
          var im = LS.Data.getItemMeta(id);
          var pr = Math.round(im.price * (dis ? 1.5 : 1));
          return "<button class='btn btn-sm' title='" + esc(im.desc) + "' onclick='LS.UI.buyShopItem(\"" + id + "\")'>" + esc(im.name) + " (" + LS.State.fmtWen(pr) + ")</button>";
        }).join("");

        var atLuozhouGov = (p.x === 0 && p.y === 0);

        marketHtml =
          "<div class='card'><div class='card-title'><span>市井医馆 · 斋醮祈福</span></div>" +
          "<div class='btn-grid'>" +
          "<button class='btn btn-sm' onclick='LS.UI.clinic(\"ext\")'>治外伤 (450文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.clinic(\"int\")'>调内伤 (1两200文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.clinic(\"poison\")'>拔奇毒 (1两500文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.clinic(\"all\")'>全面诊治 (2两200文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.clinic(\"chronic\")'>金针拔暗疾 (4两800文)</button>" +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.expiate()'>斋僧赈济消煞 (4两500文)</button>" +
          "</div></div>" +
          "<div class='card'><div class='card-title'><span>铁匠铺 · 三路开炉 · 杂货行囊</span><span class='muted'>" + smithTag + "</span></div>" +
          "<div class='btn-grid' style='margin-bottom:6px;border-bottom:1px dashed var(--border);padding-bottom:6px'>" +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.openSmithyModal()'>铁匠铺九品货架 & 三路开炉</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.repairGear()'>修补打磨耐久</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.forgeMode(false,\"master\")'>委托匠师锻兵</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.forgeMode(false,\"rent\")'>借炉自锻兵刃</button>" +
          (smithCtx.ownBigFurnace ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.forgeMode(false,\"own\")'>自家大炉精锻</button>" : "") +
          "</div>" +
          "<div class='btn-grid'>" + shopItems + "</div></div>" +
          "<div class='card'><div class='card-title'><span>茶肆会友 · 江湖眼线</span><span class='muted'>坊间风声实时汇流</span></div>" +
          ((s.rumors && s.rumors.length > 0)
            ? ("<div class='rumor-box'>" + s.rumors.slice(0, 3).map(function (rm) {
                return "<div>· <span class='muted'>[" + esc(rm.date) + "]</span> " + esc(rm.text) + "</div>";
              }).join("") + "</div>")
            : "") +
          "<div class='btn-grid'>" +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.doTeahouseMingle()'>茶肆把盏结交听风 (酒/80文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.intel(\"enemy\")'>追查仇家行踪 (1两500文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.recruit()'>招募流民部曲 (8两)</button>" +
          (atLuozhouGov ? "<button class='btn btn-sm' onclick='LS.UI.buyRank()'>州衙吏房捐官 (25两)</button>" : "") +
          (atLuozhouGov ? "<button class='btn btn-sm' onclick='LS.UI.bribe()'>贿赂胥吏撤海捕</button>" : "") +
          "</div></div>";
      } else if (p.x === 0 && p.y === 0 && p.z === -1) {
        // 2. (0,0,-1) 洛州城底暗渠鬼市专属黑摊与邪医
        var hasMark = Array.isArray(p.tattoos) && p.tattoos.indexOf("黥面罪徒") !== -1;
        var darkItems = ["venom", "torch", "shovel", "antipill", "salve", "detox"].map(function (id) {
          var im = LS.Data.getItemMeta(id);
          return "<button class='btn btn-sm' title='" + esc(im.desc) + "' onclick='LS.UI.buyShopItem(\"" + id + "\")'>" + esc(im.name) + " (" + LS.State.fmtWen(im.price) + ")</button>";
        }).join("");
        marketHtml =
          "<div class='card' style='border-color:var(--purple)'>" +
          "<div class='card-title'><span class='purple'>洛州城底 · 暗渠鬼市黑摊与秘医</span><span class='tag tag-purple'>王法难及</span></div>" +
          "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>州狱三层水牢暗流直通此处；恶牢头私吞证物房的名兵孤本亦在此开槌暗拍。鬼手邪医可替刺配逃犯动刀销去颊上墨印。</div>" +
          "<div class='btn-grid' style='margin-bottom:6px;border-bottom:1px dashed var(--border);padding-bottom:6px'>" +
          "<button class='btn btn-sm " + (hasMark ? "btn-gold" : "") + "' onclick='LS.UI.doRemoveTattoo()'>鬼手邪医·刮骨洗刺字 (6两800文)</button>" +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.blackManual()'>鬼市淘买古卷 (12两500文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.jumpToAuction()'>查看鬼市暗拍席</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.doEscapeCanal()'>顺暗河水口潜出城郊 (+1日)</button>" +
          "</div><div class='btn-grid'>" + darkItems + "</div></div>";
      } else if (t.hasPostStation && p.z === 0) {
        // 3. 普通官道驿站 / 塞外军驿：极简歇脚点（仅通铺歇脚、急用干粮火折伤药、茶寮听风与打听仇踪）
        var postItems = ["torch", "wine", "salve", "antipill", "hook"].map(function (id) {
          var im = LS.Data.getItemMeta(id);
          var pr = Math.round(im.price * (dis ? 1.5 : 1));
          return "<button class='btn btn-sm' title='" + esc(im.desc) + "' onclick='LS.UI.buyShopItem(\"" + id + "\")'>" + esc(im.name) + " (" + LS.State.fmtWen(pr) + ")</button>";
        }).join("");
        marketHtml =
          "<div class='card'>" +
          "<div class='card-title'><span>官道驿站茶寮 · 歇脚补给</span><span class='tag'>极简驿站</span></div>" +
          "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>此处为行旅官驿歇脚点（支持「官驿通铺歇脚」与行囊应急补给；大宗六货商行、钱庄、医馆与铁铺须赴五大商埠）。</div>" +
          "<div class='btn-grid' style='margin-bottom:6px;border-bottom:1px dashed var(--border);padding-bottom:6px'>" +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.doTeahouseMingle()'>茶寮歇脚结交听风 (酒/80文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.intel(\"enemy\")'>向驿卒打听仇家行踪 (1两500文)</button>" +
          "</div><div class='btn-grid'>" + postItems + "</div></div>";
      } else {
        // 4. 荒山大泽深渊（若随身携带行军风箱铁砧，提供便携修补/野炉初锻快捷卡片）
        var hasKit = !!(p.bag && p.bag.anvil_kit > 0);
        marketHtml =
          "<div class='card'><div class='muted' style='font-size:11.5px'>此处荒僻无商埠驿站。若需大宗商贸、求医问诊或名匠精锻，请前往洛州五大商埠。</div>" +
          (hasKit
            ? ("<div class='btn-grid' style='margin-top:6px'><button class='btn btn-sm' onclick='LS.UI.repairGear()'>行军铁砧·修补耐久</button>" +
               ((p.weaponBonus || 0) < 10 ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.forgeMode(false,\"own\")'>行军铁砧·野炉初锻粗器 (≤+10)</button>" : "") +
               "</div>")
            : "") +
          "</div>";
      }

      var zAllowed = LS.World.getAllowedZRange(p.x, p.y);
      var canUp = p.alive && p.z < zAllowed.max;
      var canDown = p.alive && p.z > zAllowed.min;
      var canNorth = p.alive && p.y < 6 && LS.World.canMoveHorizontalAtZ(p.x, p.y, p.x, p.y + 1, p.z);
      var canSouth = p.alive && p.y > -6 && LS.World.canMoveHorizontalAtZ(p.x, p.y, p.x, p.y - 1, p.z);
      var canWest = p.alive && p.x > -6 && LS.World.canMoveHorizontalAtZ(p.x, p.y, p.x - 1, p.y, p.z);
      var canEast = p.alive && p.x < 6 && LS.World.canMoveHorizontalAtZ(p.x, p.y, p.x + 1, p.y, p.z);
      var hereFac = LS.World.getFactionAt(p.x, p.y, p.z);
      var facPopLine = hereFac
        ? ("<div class='blue' style='font-size:11.5px;margin-bottom:4px'>驻地气象：【" + esc(hereFac.name) + "】驻地，在册外门弟子/驻军约 " + (hereFac.basePop || 0) + " 人</div>")
        : "";

      var waypointCardHtml = this.buildWaypointCardHtml(s, p);

      this.setHtmlKeepScroll("right-map",
        "<div class='card'>" +
        "<div class='card-title'><span>(" + p.x + ", " + p.y + ", " + p.z + ") " + esc(t.name) + "</span>" +
        "<div style='display:flex;gap:4px;align-items:center'>" +
        "<button class='btn btn-sm' onclick='LS.UI.promptAddMapNote()' title='将当前坐标记入随身路引手札'>+ 记坐标</button>" +
        "<span class='tag'>" + zLabel + "</span></div></div>" +
        "<div style='font-size:12px;margin-bottom:4px'>" + esc(LS.World.getZoneTitle(p.x, p.y, p.z)) +
        " ｜ 险峻度 <span class='gold'>" + effDanger + "</span> <span class='muted'>(可达层级 Z:" + zAllowed.min + "~" + zAllowed.max + ")</span></div>" +
        (p.autoDest ? ("<div class='gold' style='font-size:11.5px;margin-bottom:4px'>定向行旅中：正赶往 (" + p.autoDest.x + "," + p.autoDest.y + "," + p.autoDest.z + ") <button class='btn btn-sm btn-danger' onclick='LS.UI.setAutoDest(null)'>停步</button></div>") : "") +
        facPopLine +
        (dis ? ("<div class='red' style='font-size:11.5px;margin-bottom:4px'>灾情：【" + esc(dis.name) + "】" + esc(dis.desc) + "</div>") : "") +
        "<div class='compass-grid'>" +
        "<button class='btn' onclick='LS.World.movePlayer(0,0,1)' " + (!canUp ? "disabled" : "") + ">攀升 Z+1</button>" +
        "<button class='btn' onclick='LS.World.movePlayer(0,1,0)' " + (!canNorth ? "disabled" : "") + ">北 Y+1</button>" +
        "<button class='btn' onclick='LS.World.movePlayer(0,0,-1)' " + (!canDown ? "disabled" : "") + ">潜入 Z-1</button>" +
        "<button class='btn' onclick='LS.World.movePlayer(-1,0,0)' " + (!canWest ? "disabled" : "") + ">西 X-1</button>" +
        "<button class='btn btn-gold' onclick='LS.UI.doSurvey()' " + (!p.alive ? "disabled" : "") + ">勘测此地</button>" +
        "<button class='btn' onclick='LS.World.movePlayer(1,0,0)' " + (!canEast ? "disabled" : "") + ">东 X+1</button>" +
        "<button class='btn' onclick='LS.World.stepDay(false)' " + (!p.alive ? "disabled" : "") + ">驻留 +1日</button>" +
        "<button class='btn' onclick='LS.World.movePlayer(0,-1,0)' " + (!canSouth ? "disabled" : "") + ">南 Y-1</button>" +
        "<button class='btn' onclick='LS.World.movePlayer(0,0," + (-p.z) + ")' " + (!p.alive || p.z === 0 ? "disabled" : "") + ">返地表 Z=0</button>" +
        "</div>" +
        "<div class='mini-map'>" + cells.join("") + "</div>" +
        "</div>" +
        waypointCardHtml +
        localSpecialHtml +
        marketHtml
      );
    },

    buildWaypointCardHtml: function (s, p) {
      var pubList = LS.Data.PUBLIC_WAYPOINTS || [];
      var myNotes = Array.isArray(p.mapNotes) ? p.mapNotes : [];
      if (!this.isMobile()) {
        return "<div class='card' style='padding:6px 9px'>" +
          "<div style='display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap'>" +
          "<span style='font-size:11.5px'>坐标路引：通衢 <strong class='gold'>" + pubList.length + "</strong> 处 · 亲历记录 <strong class='blue'>" + myNotes.length + "</strong> 条</span>" +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.switchCenterLogTab(\"waypoints\")'>在中栏展开坐标手札 ▸</button>" +
          "</div></div>";
      }
      var hasDepleted = myNotes.some(function (n) { return n && n.depleted; });
      var collapsed = !!this.wayCollapsed;
      var head =
        "<div class='card'><div class='card-title'><span>舆图路引 · 行商与勘破手札 (" + (pubList.length + myNotes.length) + ")</span>" +
        "<div style='display:flex;gap:4px'>" +
        (hasDepleted ? "<button class='btn btn-sm' onclick='LS.UI.doClearDepletedNotes()'>清枯竭</button>" : "") +
        "<button class='btn btn-sm' onclick='LS.UI.toggleWaypointCard()'>" + (collapsed ? "展开" : "收起") + "</button></div></div>";
      if (collapsed) return head + "</div>";

      var pubRows = pubList.map(function (w) {
        var here = (p.x === w.x && p.y === w.y && p.z === (w.z || 0));
        var going = (p.autoDest && p.autoDest.x === w.x && p.autoDest.y === w.y && p.autoDest.z === (w.z || 0));
        return "<div class='way-row'><div><strong class='" + (w.isHub ? "gold" : "") + "'>" + esc(w.name) + "</strong> " +
          "<span class='muted'>(" + w.x + "," + w.y + (w.z ? ("," + w.z) : "") + ") · " + esc(w.spec) + "</span></div>" +
          "<button class='btn btn-sm " + (going ? "btn-gold" : "") + "' " + (here || !p.alive ? "disabled" : "") +
          " onclick='LS.UI.navToCoord(" + w.x + "," + w.y + "," + (w.z || 0) + ",\"" + escJsArg(w.name) + "\")'>" +
          (here ? "在此" : (going ? "赶赴中" : "前往")) + "</button></div>";
      }).join("");

      var noteRows = myNotes.length ? myNotes.map(function (mn, idx) {
        if (!mn) return "";
        var here = (p.x === mn.x && p.y === mn.y && p.z === mn.z);
        var stockTag = mn.depleted
          ? " <span class='tag tag-red'>已枯竭</span>"
          : (mn.stock !== null && mn.stock !== undefined ? (" <span class='tag tag-green'>余" + mn.stock + "</span>") : "");
        return "<div class='way-row'><div><span class='" + (mn.depleted ? "muted" : "blue") + "'>" + esc(mn.label) + "</span> " +
          "<span class='muted'>(" + mn.x + "," + mn.y + "," + mn.z + ")</span>" + stockTag + "</div>" +
          "<div style='display:flex;gap:3px;flex-shrink:0'>" +
          "<button class='btn btn-sm' " + (here || !p.alive ? "disabled" : "") +
          " onclick='LS.UI.navToCoord(" + mn.x + "," + mn.y + "," + mn.z + ",\"" + escJsArg(mn.label) + "\")'>" + (here ? "在此" : "前往") + "</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.delMapNote(" + idx + ")'>×</button></div></div>";
      }).join("") : "<div class='muted' style='font-size:11px;padding-top:3px'>（尚未亲手勘破矿墓或随手标点；亲历发现的矿脉古墓与暗渠秘坛将自动归档于此）</div>";

      return head +
        "<div class='rel-group-head'>天下通衢 · 五城原产商路</div>" + pubRows +
        "<div class='rel-group-head'>亲历秘境 · 矿墓与随手标点</div>" + noteRows +
        "</div>";
    },

    toggleWaypointCard: function () {
      this.wayCollapsed = !this.wayCollapsed;
      this.renderMapPane(LS.State.current, LS.State.current.player);
    },

    navToCoord: function (x, y, z, label) {
      this.act(function () {
        var s = LS.State.current;
        var p = s.player;
        if (!p || !p.alive) return;
        if (p.prison || p.cangue || (p.cangueDays || 0) > 0) {
          LS.State.addLog("combat", "【寸步难行】当前身在囹圄或项戴木枷，无法动身前往异地。");
          return;
        }
        var tx = Number(x) || 0;
        var ty = Number(y) || 0;
        var tz = Number(z) || 0;
        if (p.x === tx && p.y === ty && p.z === tz) {
          p.autoDest = null;
          return;
        }
        var dist = LS.State.calcStepDistance ? LS.State.calcStepDistance(p.x, p.y, p.z, tx, ty, tz) : 1;
        p.autoDest = { x: tx, y: ty, z: tz, label: label || "" };
        LS.State.addLog(
          "wealth",
          "【路引启程】已动身赶赴" + (label ? ("【" + label + "】") : "") + "(" + tx + "," + ty + "," + tz + "，约 " + dist + " 格步程)，途中保持当前志向不变，抵达后将自动暂停。"
        );
        if (LS.World && LS.World.setSpeed && (s.speed || 0) === 0) {
          LS.World.setSpeed(1);
        }
      });
    },

    promptAddMapNote: function () {
      var p = LS.State.current.player;
      if (!p || !p.alive) return;
      var defTitle = LS.World.getZoneTitle(p.x, p.y, p.z).slice(0, 10);
      var html =
        "<div class='card'>" +
        "<div class='card-title'><span>记录当前坐标 (" + p.x + ", " + p.y + ", " + p.z + ")</span></div>" +
        "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>为当前地点填写随身手札备注（最多 16 字，随时可在舆图或坐标手札一键路引返回）：</div>" +
        "<input id='inp-modal-mapnote' type='text' class='search-inp' style='width:100%;margin-bottom:10px' maxlength='16' value='" + esc(defTitle) + "' />" +
        "<div class='btn-grid'>" +
        "<button class='btn btn-gold' onclick='LS.UI.submitModalMapNote()'>记入手札</button>" +
        "<button class='btn' onclick='LS.UI.closeModal()'>取消</button>" +
        "</div></div>";
      this.openModal("随身舆图手札 · 记坐标", html);
      setTimeout(function () {
        var inp = document.getElementById("inp-modal-mapnote");
        if (inp && inp.focus) { inp.focus(); if (inp.select) inp.select(); }
      }, 30);
    },

    submitModalMapNote: function () {
      var p = LS.State.current.player;
      if (!p || !p.alive) { this.closeModal(); return; }
      var defTitle = LS.World.getZoneTitle(p.x, p.y, p.z).slice(0, 10);
      var inp = document.getElementById("inp-modal-mapnote");
      var note = inp ? inp.value : defTitle;
      var clean = (note || defTitle).trim().slice(0, 16);
      this.closeModal();
      this.act(function () {
        LS.State.recordMapNote(p, p.x, p.y, p.z, clean, "custom");
        LS.State.addLog("normal", "【手札记标】已将坐标 (" + p.x + "," + p.y + "," + p.z + ")「" + clean + "」记入舆图路引手札。");
      });
      this.notify("已记入坐标手札：" + clean);
    },

    delMapNote: function (idx) {
      this.act(function () {
        LS.State.removeMapNote(LS.State.current.player, idx);
      });
    },

    doClearDepletedNotes: function () {
      this.act(function () {
        LS.State.clearDepletedMapNotes(LS.State.current.player);
      });
    },

    doSurvey: function () {
      var p = LS.State.current.player;
      if (!p.alive) return;
      LS.World.surveyCurrentNode(p);
      LS.World.stepDay(true);
    },
    doHarvest: function () {
      var p = LS.State.current.player;
      if (!p.alive) return;
      LS.World.harvestNodeResource(p);
      LS.World.stepDay(true);
    },
    doDigGrave: function (graveId) {
      this.act(function () {
        LS.World.exploreTombDungeon(LS.State.current.player, graveId);
      });
    },
    doStudyLiteracy: function () {
      var p = LS.State.current.player;
      if (!p || !p.alive) return;
      if (LS.Events.studyLiteracy(p, 1)) LS.World.stepDay(true);
      else {
        LS.State.addLog("normal", "当前无法认字（需在五大商埠缴12文、本派驻地免费听学，或随身携《蒙学字卷》）。");
        this.renderAll();
      }
    },
    doBreakSkill: function (skillId) {
      var p = LS.State.current.player;
      if (!p || !p.alive) return;
      var res = LS.State.trySkillBreakthrough(p, skillId, "seclusion", { silentFail: false });
      if (res && (res.onCd || res.lowStam || res.notAtGate)) {
        this.renderAll();
        return;
      }
      LS.World.stepDay(true);
    },
    doStudyManual: function (manualId) {
      var p = LS.State.current.player;
      var meta = LS.Data.getManualMeta(manualId);
      if (!p || !p.alive || !meta) return;
      if (LS.Events.studyManual(p, meta, 1)) LS.World.stepDay(true);
      else {
        var rule = LS.Data.getGradeRule(meta.grade);
        LS.State.addLog("normal", "暂无法自修《" + meta.name + "》（需识字≥" + rule.litReq + "%、总天赋≥" + rule.aptReq + "，且未卡悟性瓶颈）。");
        this.renderAll();
      }
    },
    kickPartyMember: function (npcId) {
      var n = LS.State.findActor(npcId);
      if (!n) return;
      this.act(function () {
        LS.State.leaveParty(n);
        LS.State.addLog("normal", "你与同道【" + n.name + "】拱手作别，各自前行。");
      });
    },
    doExchangeContrib: function () {
      this.act(function () {
        LS.Combat.exchangeContribForWen(LS.State.current.player, 10);
      });
    },
    clinic: function (mode) { this.act(function () { LS.Events.Economy.clinicTreat(LS.State.current.player, mode, false); }); },
    expiate: function () { this.act(function () { LS.Events.Economy.expiateKarma(LS.State.current.player); }); },
    buyShopItem: function (id) { this.act(function () { LS.Events.Economy.buyItem(LS.State.current.player, id); }); },
    repairGear: function () { this.act(function () { LS.Events.Economy.repairGear(LS.State.current.player); }); },
    forgeMode: function (isArmor, mode) {
      this.act(function () {
        LS.Events.Economy.forgeGear(LS.State.current.player, isArmor, mode || "master");
      });
    },
    doTeahouseMingle: function () {
      this.act(function () {
        LS.Events.Economy.teahouseMingle(LS.State.current.player);
      });
    },
    intel: function (type) { this.act(function () { LS.Events.Economy.buyIntel(LS.State.current.player, type); }); },
    blackManual: function () { this.act(function () { LS.Events.Economy.buyBlackMarketManual(LS.State.current.player); }); },
    buyRank: function () { this.act(function () { LS.Events.Economy.buyCourtRank(LS.State.current.player); }); },
    bribe: function () { this.act(function () { LS.Events.Economy.bribeBounty(LS.State.current.player); }); },
    recruit: function () { this.act(function () { LS.Events.Economy.recruitTroops(LS.State.current.player); }); },
    doExpelPoison: function () {
      var p = LS.State.current.player;
      if (!p || !p.alive) return;
      LS.Combat.expelPoisonByQi(p, false);
      LS.World.stepDay(true);
    },
    doApplyStaff: function (indId, asApprentice) {
      this.act(function () {
        LS.Industry.applyStaff(LS.State.current.player, indId, !!asApprentice);
      });
    },
    doResignStaff: function () {
      this.act(function () {
        LS.Industry.resignStaff(LS.State.current.player, false);
      });
    },
    doBuyDeed: function (indId) {
      this.act(function () {
        LS.Industry.buyDeed(LS.State.current.player, indId);
      });
    },
    goIndustryCity: function (x, y) {
      this.navToCoord(x, y, 0, "商埠铺面");
    },
    jumpToIndustry: function () {
      var p = LS.State.current.player;
      p.intent = "wealth";
      this.wealthTab = "industry";
      this.wbCollapsed = false;
      if (this.isMobile()) this.setMobileScreen("work");
      this.renderIntentBar();
      this.renderAll(true);
    },
    jumpToAuction: function () {
      var p = LS.State.current.player;
      p.intent = "wealth";
      this.wealthTab = "auction";
      this.wbCollapsed = false;
      if (this.isMobile()) this.setMobileScreen("work");
      this.renderIntentBar();
      this.renderAll(true);
    },
    doRemoveTattoo: function () {
      this.act(function () {
        LS.Events.Economy.removeTattooByDarkDoctor(LS.State.current.player);
      });
    },
    doEscapeCanal: function () {
      var p = LS.State.current.player;
      if (!p || !p.alive || p.prison) return;
      LS.World.escapeCanalToOutskirts(p, 0, 0, true);
    },
    doPrisonAct: function (mode, inmateId) {
      var p = LS.State.current.player;
      if (!p || !p.alive || !p.prison) return;
      LS.World.prisonAction(p, mode, inmateId);
      LS.World.stepDay(true);
    },
    doJailBribe: function () {
      this.act(function () {
        LS.World.payJailerBribe(LS.State.current.player);
      });
    },
    doBailSelf: function () {
      this.act(function () {
        var p = LS.State.current.player;
        LS.World.bailPrisoner(p, p);
      });
    },
    doBribeDeathRow: function () {
      this.act(function () {
        LS.World.bribeDeathRow(LS.State.current.player);
      });
    },
    doPrisonBreak: function (choice) {
      var p = LS.State.current.player;
      if (!p || !p.alive || !p.prison) return;
      LS.World.attemptPrisonBreak(p, choice);
      if (p.alive) LS.World.stepDay(true);
      else this.renderAll(true);
    },

    // v2.1.4 异格位置信息迷雾（免费看公开常驻门庭与上次照面地，实时精确坐标需亲友飞鸽或茶肆眼线打听）
    getFogLocationInfo: function (p, target) {
      var s = LS.State.current;
      if (!target) return { text: "不知所踪", exactCoord: null, homeCoord: null };
      if (!target.alive) return { text: "已故", exactCoord: null, homeCoord: null };
      if (target.prison) return { text: "洛州州狱在押 (0,0,0)", exactCoord: { x: 0, y: 0, z: 0 }, homeCoord: { x: 0, y: 0, z: 0 } };
      if (p && target.x === p.x && target.y === p.y && target.z === p.z && !p.prison) {
        return { text: "同格当面 (" + p.x + "," + p.y + "," + p.z + ")", exactCoord: { x: p.x, y: p.y, z: p.z }, homeCoord: null };
      }
      if (p && (target.partyLeaderId === p.id || p.partyLeaderId === target.id)) {
        return { text: "随队同行 (" + target.x + "," + target.y + "," + target.z + ")", exactCoord: { x: target.x, y: target.y, z: target.z }, homeCoord: null };
      }
      var homeStr = "";
      var homeCoord = null;
      if (target.estates && target.estates.length > 0 && LS.Industry && LS.Industry.getIndustryById) {
        var ind = LS.Industry.getIndustryById(target.estates[0]);
        if (ind) {
          homeStr = "常驻：" + ind.cityName + "【" + ind.name + "】";
          homeCoord = { x: ind.x, y: ind.y, z: 0, label: ind.cityName };
        }
      }
      if (!homeStr && target.factionId) {
        var tf = LS.State.getFaction(target.factionId);
        if (tf) {
          var isHiddenFac = (tf.z < 0) && !(p && Array.isArray(p.mapNotes) && p.mapNotes.some(function (mn) { return mn && mn.x === tf.x && mn.y === tf.y && mn.z === tf.z; }));
          homeStr = isHiddenFac ? ("隶属：【" + tf.name + "】(秘坛)") : ("常驻：【" + tf.name + "】(" + tf.x + "," + tf.y + ")");
          if (!isHiddenFac) homeCoord = { x: tf.x, y: tf.y, z: tf.z >= 0 ? tf.z : 0, label: tf.name };
        }
      }
      if (!homeStr && target.jobSlotId && LS.Industry && LS.Industry.getIndustryById) {
        var jInd = LS.Industry.getIndustryById(target.jobSlotId);
        if (jInd) {
          homeStr = "坐班：" + jInd.cityName + "【" + jInd.name + "】";
          homeCoord = { x: jInd.x, y: jInd.y, z: 0, label: jInd.cityName };
        }
      }
      var curTick = (s && s.tick) ? s.tick : 1;
      var il = (p && p.intelLocs) ? p.intelLocs[target.id] : null;
      if (il && curTick - (il.tick || 0) <= 15) {
        var ago = curTick - (il.tick || 0);
        var agoStr = ago <= 0 ? "今日" : (ago + "日前");
        return {
          text: il.via + "(" + agoStr + ")：(" + il.x + "," + il.y + "," + il.z + ")" + (homeStr ? (" ｜ " + homeStr) : ""),
          exactCoord: { x: il.x, y: il.y, z: il.z, label: target.name + "现身处" },
          homeCoord: homeCoord
        };
      }
      var rel = (p && p.relLedger) ? p.relLedger[target.id] : null;
      var lastSeenStr = (rel && Array.isArray(rel.loc)) ? ("曾晤于(" + rel.loc[0] + "," + rel.loc[1] + ")") : "";
      var combined = [homeStr, lastSeenStr].filter(Boolean).join(" ｜ ");
      return {
        text: combined || "江湖游荡·行踪未明",
        exactCoord: null,
        homeCoord: homeCoord || ((rel && Array.isArray(rel.loc)) ? { x: rel.loc[0], y: rel.loc[1], z: rel.loc[2] || 0, label: "上次照面地" } : null)
      };
    },

    setNpcFilter: function (flt) {
      this.npcFilter = flt || "here";
      this.renderNpcsPane(LS.State.current, LS.State.current.player);
    },

    onNpcSearchInput: function (val) {
      this.npcQuery = String(val || "");
      var listEl = document.getElementById("npc-list-body");
      if (listEl && LS.State.current && LS.State.current.player) {
        listEl.innerHTML = this.buildNpcRowsHtml(LS.State.current, LS.State.current.player);
      }
    },

    clearNpcSearch: function () {
      this.npcQuery = "";
      this.renderNpcsPane(LS.State.current, LS.State.current.player);
    },

    buildNpcRowsHtml: function (s, p) {
      var self = this;
      var q = String(this.npcQuery || "").trim().toLowerCase();
      var flt = this.npcFilter || "here";
      var pool;

      if (q) {
        pool = s.npcs.filter(function (n) {
          if (!n || (!n.alive && !p.relLedger[n.id])) return false;
          var fac = n.factionId ? LS.State.getFaction(n.factionId) : null;
          var shopStr = (n.estates || []).map(function (eid) {
            var ind = LS.Industry && LS.Industry.getIndustryById ? LS.Industry.getIndustryById(eid) : null;
            return ind ? (ind.cityName + ind.name) : "";
          }).join("");
          var hay = [n.name, n.secularName || "", n.rank || "", n.roleTag || "", n.outsideSect || "", fac ? fac.name : "", shopStr].join("|").toLowerCase();
          return hay.indexOf(q) !== -1;
        });
      } else if (flt === "here") {
        pool = s.npcs.filter(function (n) {
          return n.alive && !n.prison && n.x === p.x && n.y === p.y && n.z === p.z;
        });
      } else if (flt === "kin") {
        pool = s.npcs.filter(function (n) {
          var r = p.relLedger[n.id];
          if (!r) return false;
          return /义亲|结义|伴侣|师徒|亲子|义子|义父|生父|生母/.test(r.title || "") || (r.favor || 0) >= 60 || (r.grace || 0) >= 12;
        });
      } else if (flt === "known") {
        pool = s.npcs.filter(function (n) {
          var r = p.relLedger[n.id];
          return n.alive && r && ((r.favor || 0) >= 12 || (r.grace || 0) > 0 || !!r.title);
        });
      } else if (flt === "enemy") {
        pool = s.npcs.filter(function (n) {
          var r1 = p.relLedger[n.id];
          var r2 = n.relLedger && n.relLedger[p.id];
          return n.alive && ((r1 && (r1.hatred || 0) >= 15) || (r2 && (r2.hatred || 0) >= 20) || (r1 && /仇|叛/.test(r1.title || "")));
        });
      } else {
        pool = s.npcs.filter(function (n) {
          if (!n.alive) return false;
          return n.rankLv >= 3 || (n.estates && n.estates.length > 0) ||
            n.roleTag === "坐堂名医" || n.roleTag === "铸兵名匠" || n.roleTag === "隐世术士" || n.roleTag === "四方行商";
        });
      }

      if (!pool.length) {
        if (q) return "<div class='muted'>未在洛州名册中搜到匹配「" + esc(this.npcQuery) + "」的人物（支持搜姓名、俗名、门派、名医/名匠/行商/铺面）。</div>";
        if (flt === "here") return "<div class='muted'>此坐标层级四下无人，可移动至五大商埠、官道驿站或切换上方分类/搜索全州众生。</div>";
        return "<div class='muted'>该分类下暂无记录人物。</div>";
      }

      var showList = pool.slice(0, 48);
      return showList.map(function (n) {
        var fac = LS.State.getFaction(n.factionId);
        var rel = p.relLedger[n.id];
        var theirRel = n.relLedger && n.relLedger[p.id];
        var sameHere = n.alive && !n.prison && !p.prison && n.x === p.x && n.y === p.y && n.z === p.z;
        var isMedSeer = n.roleTag === "坐堂名医" || n.roleTag === "隐世术士" || n.roleTag === "江湖术医";
        var sign = isMedSeer
          ? "<span class='tag tag-green'>挂牌医卜</span>"
          : (n.roleTag ? ("<span class='tag'>" + esc(n.roleTag) + "</span>") : "");
        if (n.estates && n.estates.length > 0) sign += "<span class='tag tag-gold'>东家</span>";
        if (n.prison) sign += "<span class='tag tag-red'>州狱在押</span>";
        else if (n.cangue || (n.cangueDays || 0) > 0) sign += "<span class='tag tag-red'>戴枷示众</span>";
        var relBadge = "";
        if (rel) {
          if (rel.title) relBadge += "<span class='tag tag-gold'>" + esc(rel.title) + "</span>";
          if (rel.hatred >= 30) relBadge += "<span class='tag tag-red'>仇" + rel.hatred + "</span>";
          else if (rel.favor !== 0) relBadge += "<span class='tag tag-blue'>好感" + rel.favor + "</span>";
        } else if (theirRel && (theirRel.hatred || 0) >= 30) {
          relBadge += "<span class='tag tag-red'>敌视" + theirRel.hatred + "</span>";
        }
        var isKid = LS.State.isChild(n);
        var fog = self.getFogLocationInfo(p, n);
        var secHint = (n.secularName && n.secularName !== n.name) ? ("·俗名" + esc(n.secularName)) : "";
        return "<div class='npc-row'>" +
          "<div><div><strong>" + esc(n.name) + "</strong> <span class='muted'>(" + esc(n.gender || "男") + "·" + n.age + "岁·" + esc(n.stance) + secHint + ")</span> " + sign + relBadge + "</div>" +
          "<div class='muted' style='font-size:11px'>" + esc(fac ? (fac.name + "·" + n.rank) : n.rank) + " ｜ 战力 " + LS.Combat.calcPower(n) +
          (!sameHere ? (" ｜ " + esc(fog.text)) : "") +
          (rel && rel.note ? (" ｜ <span class='gold'>" + esc(rel.note) + "</span>") : "") + "</div></div>" +
          "<div style='display:flex;gap:4px;flex-shrink:0'>" +
          (sameHere && !isKid ? ("<button class='btn btn-sm' onclick='LS.UI.quickSpar(\"" + n.id + "\")' " + (!p.alive ? "disabled" : "") + ">切磋</button>") : "") +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.openNpcModal(\"" + n.id + "\")'>" + (sameHere ? "交互" : "名刺") + "</button>" +
          "</div></div>";
      }).join("") + (pool.length > 48 ? ("<div class='muted' style='font-size:11px;padding-top:4px'>共匹配 " + pool.length + " 人，可输入更具体关键字精确筛选。</div>") : "");
    },

    renderNpcsPane: function (s, p) {
      var hereCnt = s.npcs.filter(function (n) {
        return n.alive && !n.prison && n.x === p.x && n.y === p.y && n.z === p.z;
      }).length;
      var aliveTotal = s.npcs.filter(function (n) { return n.alive; }).length;
      var flt = this.npcFilter || "here";
      var hasQ = !!String(this.npcQuery || "").trim();

      var activeEl = document.activeElement;
      if (activeEl && activeEl.id === "inp-npc-search") {
        var listOnly = document.getElementById("npc-list-body");
        if (listOnly) {
          listOnly.innerHTML = this.buildNpcRowsHtml(s, p);
          return;
        }
      }

      var chipsHtml = [
        { id: "here", label: "同格在场(" + hereCnt + ")" },
        { id: "kin", label: "至交名分" },
        { id: "known", label: "熟人故旧" },
        { id: "enemy", label: "仇怨宿敌" },
        { id: "notable", label: "天下名宿" }
      ].map(function (c) {
        var act = !hasQ && flt === c.id;
        return "<button class='chip " + (act ? "active" : "") + "' onclick='LS.UI.setNpcFilter(\"" + c.id + "\")'>" + esc(c.label) + "</button>";
      }).join("");

      this.setHtmlKeepScroll("right-npcs",
        "<div class='card'><div class='card-title'><span>洛州众生名册</span><span class='muted'>天下在世 " + aliveTotal + " 人</span></div>" +
        "<div class='search-bar'>" +
        "<input id='inp-npc-search' class='search-inp' type='text' value='" + esc(this.npcQuery || "") + "' placeholder='搜全州姓名/俗名/门派/名医/名匠/东家...' oninput='LS.UI.onNpcSearchInput(this.value)' />" +
        (hasQ ? "<button class='btn btn-sm' onclick='LS.UI.clearNpcSearch()'>清除</button>" : "") +
        "</div>" +
        "<div class='filter-chips'>" + chipsHtml + "</div>" +
        "<div id='npc-list-body'>" + this.buildNpcRowsHtml(s, p) + "</div></div>"
      );
    },

    quickSpar: function (npcId) {
      var p = LS.State.current.player;
      var n = LS.State.findActor(npcId);
      if (!p || !p.alive || !n || !n.alive || LS.State.isChild(n)) return;
      this.act(function () {
        LS.Combat.resolveDuel(p, n, false, false);
      });
    },

    renderFactionsPane: function (s, p) {
      var myFac = LS.State.getFaction(p.factionId);
      var topCard = "";
      if (myFac) {
        var isLeader = myFac.leaderId === p.id;
        var canClaimCourt = isLeader && p.rank !== "开国皇帝";
        var quota = LS.State.getDutyQuota(p);
        var myCap = LS.World.calcFactionPowerCap ? LS.World.calcFactionPowerCap(myFac) : 600;
        topCard =
          "<div class='card' style='border-color:var(--gold)'>" +
          "<div class='card-title'><span>当前归属：【" + esc(myFac.name) + "】</span><span class='tag tag-gold'>" + esc(p.rank) + "</span></div>" +
          "<div class='muted' style='font-size:11.5px'>体统：" + (myFac.line === "court" ? "州郡官府(发铜钱军饷)" : (myFac.isHQ ? "本州总坛(九~一品)" : "外州分舵(常驻九~四品)")) +
          " ｜ 公库：" + LS.State.fmtWen(LS.State.getFactionTotalWen(myFac)) +
          " ｜ 兵威：" + myFac.power + "/" + myCap +
          " ｜ " + (quota > 0 ? ("本月当差：" + (p.monthDutyDays || 0) + "/" + quota + "日") : "高层免应卯") +
          " ｜ 贡献：" + (p.contrib || 0) + "</div>" +
          "<div class='btn-grid'>" +
          (!isLeader ? "<button class='btn btn-sm' onclick='LS.UI.doPromote()'>申请叙功晋升</button>" : "") +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.openVaultModal()'>藏经阁兑九品秘籍</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.doExchangeContrib()'>账房支盘缠 (10贡献→120文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.doRecruitBasePop()'>校阅外门提拔良才</button>" +
          (!isLeader ? ("<button class='btn btn-sm btn-danger' onclick='LS.UI.doChallengeFac(\"" + myFac.id + "\")'>挑战掌权之位</button>") : "") +
          (canClaimCourt ? "<button class='btn btn-sm' onclick='LS.UI.openFoundModal(true)'>筑坛称帝 · 改制建号 (320两)</button>" : "") +
          "</div></div>";
      } else {
        var fReq = LS.World.checkFoundingRequirements ? LS.World.checkFoundingRequirements(p, false) : { ok: false };
        topCard =
          "<div class='card'>" +
          "<div class='card-title'><span>布衣散人 · 去留无拘</span>" + (fReq.ok ? "<span class='tag tag-gold'>已臻开宗之境</span>" : "") + "</div>" +
          "<div class='muted' style='font-size:11.5px'>未入宗门庙堂，四海皆可栖身。可于市井山林百业自适，亦可寻访各方驻地投效；若臻一代宗师之境可开山立派。</div>" +
          (p.alive ? ("<div class='btn-grid'><button class='btn btn-sm " + (fReq.ok ? "btn-gold" : "") + "' onclick='LS.UI.openFoundModal(false)'>" + (fReq.ok ? "在此坐标开山立派 (130两)" : "查看宗师开山立派条件 (130两)") + "</button></div>") : "") +
          "</div>";
      }

      var listHtml = s.factions.map(function (f) {
        var leader = LS.State.findActor(f.leaderId);
        var hqCount = s.npcs.filter(function (n) { return n.alive && n.x === f.x && n.y === f.y && n.z === f.z; }).length;
        var hostiles = Object.keys(f.diplomacy || {}).filter(function (k) { return f.diplomacy[k] === "敌对"; }).map(function (k) {
          var ef = LS.State.getFaction(k);
          return ef ? ef.name : "";
        }).filter(Boolean);

        var slot0Info = LS.World.getRankSlotInfo ? LS.World.getRankSlotInfo(f, 0) : { cap: 16, holders: [] };
        var entryReqDesc = LS.World.getFactionEntryReqDesc ? LS.World.getFactionEntryReqDesc(f) : "";
        var meetSkill = LS.World.checkFactionSkillThreshold ? LS.World.checkFactionSkillThreshold(p, f) : true;
        var btns = "";
        if (p.alive && p.factionId !== f.id) {
          if (p.x === f.x && p.y === f.y) {
            btns += "<button class='btn btn-sm " + (meetSkill ? "btn-gold" : "") + "' onclick='LS.UI.doJoinFac(\"" + f.id + "\")'>" + (slot0Info.holders.length >= slot0Info.cap ? "校场夺额投效" : "登门考校投效") + "</button> ";
          }
          if (p.x === f.x && p.y === f.y && p.z === f.z) {
            btns += "<button class='btn btn-sm btn-danger' onclick='LS.UI.doChallengeFac(\"" + f.id + "\")'>踢馆夺位</button>";
          }
        }
        return "<div class='card'>" +
          "<div class='card-title'><span>" + esc(f.name) + "</span>" +
          "<span class='tag " + (f.line === "court" ? "tag-gold" : "tag-blue") + "'>" + esc(f.tag) + "</span></div>" +
          "<div style='font-size:11.5px'>掌权者：" + esc(leader ? leader.name : "空缺") + " ｜ 驻地 (" + f.x + "," + f.y + "," + f.z + ") · 常驻具名 " + hqCount + " 人</div>" +
          "<div class='muted' style='font-size:11.5px'>公库 " + LS.State.fmtWen(LS.State.getFactionTotalWen(f)) + " ｜ 兵威 " + f.power + "/" + (LS.World.calcFactionPowerCap ? LS.World.calcFactionPowerCap(f) : f.power) + " ｜ 基层定员 " + slot0Info.holders.length + "/" + slot0Info.cap + "席 · 外院丁口 " + (f.basePop || 0) + "</div>" +
          (entryReqDesc ? ("<div class='muted' style='font-size:11px'>入门校考：<span class='" + (p.factionId === f.id || meetSkill ? "green" : "gold") + "'>" + esc(entryReqDesc) + "</span></div>") : "") +
          (hostiles.length ? ("<div class='red' style='font-size:11px'>敌对：" + esc(hostiles.join("、")) + "</div>") : "") +
          (btns ? ("<div class='btn-grid'>" + btns + "</div>") : "") +
          "</div>";
      }).join("");

      this.setHtmlKeepScroll("right-factions", topCard + listHtml);
    },

    doJoinFac: function (facId) { this.act(function () { LS.World.joinFaction(LS.State.current.player, facId); }); },
    doRecruitBasePop: function () { this.act(function () { LS.State.recruitFromBasePop(LS.State.current.player); }); },
    doPromote: function () {
      this.act(function () {
        if (!LS.World.promoteInFaction(LS.State.current.player)) {
          LS.State.addLog("normal", "当前功劳或战力尚不足以晋升下一职级（或已至定员极位）。");
        }
      });
    },
    doChallengeFac: function (facId) { this.act(function () { LS.World.challengeFactionLeader(LS.State.current.player, facId); }); },

    renderLedgersPane: function (s, p) {
      var graveHtml = s.graves.length ? s.graves.map(function (g) {
        var canDig = p.alive && !g.looted && g.x === p.x && g.y === p.y && g.z === p.z;
        var gw = g.wen !== undefined ? g.wen : (g.silver || 0) * 1000;
        return "<div class='list-row'>" +
          "<div><span class='" + (g.looted ? "muted" : "purple") + "'>【" + esc(g.name) + "】之" + (g.isDungeon ? "古墓" : "冢") + "</span> " +
          (g.isPlayerGen ? ("<span class='tag tag-gold'>第" + g.isPlayerGen + "世</span>") : "") +
          "<div class='muted' style='font-size:11px'>坐标 (" + g.x + "," + g.y + "," + g.z + ") ｜ " +
          (g.looted ? ("已被【" + esc(g.lootedBy) + "】发掘") : ((g.isDungeon ? ("副本" + (g.depth || 0) + "/3层·") : "") + "封存 " + LS.State.fmtWen(gw) + "·秘籍" + g.manuals.length + "册")) + "</div></div>" +
          "<div style='display:flex;gap:4px'>" +
          (canDig ? ("<button class='btn btn-sm btn-gold' onclick='LS.UI.doDigGrave(\"" + g.id + "\")'>" + (g.isDungeon ? "探墓" : "掘冢") + "</button>") : "") +
          "<button class='btn btn-sm' onclick='LS.UI.showBiographyModalById(\"" + g.id + "\", false)'>《本纪》</button>" +
          "</div></div>";
      }).join("") : "<div class='muted'>乱世尚无人立冢，待前人殒命后此处将载录孤冢与《本纪》。</div>";

      var self = this;
      var relIds = Object.keys(p.relLedger || {});
      var relRankScore = function (rid) {
        var r = p.relLedger[rid] || {};
        var isKin = /义亲|结义|伴侣|师徒|亲子|义子|义父|生父|生母/.test(r.title || "");
        var isFeud = (r.hatred || 0) >= 35 || /仇|叛/.test(r.title || "");
        if (isKin) return 4000 + (r.favor || 0) + (r.grace || 0);
        if ((r.favor || 0) >= 60 || (r.grace || 0) >= 12) return 3000 + (r.favor || 0) + (r.grace || 0);
        if (isFeud) return 2000 + (r.hatred || 0);
        if ((r.favor || 0) >= 15 || !!r.title) return 1000 + (r.favor || 0);
        return (r.favor || 0) + (r.hatred || 0);
      };
      relIds.sort(function (a, b) { return relRankScore(b) - relRankScore(a); });

      var renderRelRow = function (rid) {
        var r = p.relLedger[rid];
        var target = LS.State.findActor(rid);
        var fog = self.getFogLocationInfo(p, target);
        var stale = target && target.alive && !r.title && (r.grace || 0) < 10 && (s.tick - (r.lastTick || s.tick) > 60);
        return "<div class='list-row'>" +
          "<div><strong>" + esc(r.name) + "</strong> " +
          (r.title ? ("<span class='tag tag-gold'>" + esc(r.title) + "</span>") : "") +
          (stale ? "<span class='tag'>久疏走动</span>" : "") +
          " <span class='muted' style='font-size:11px'>" + esc(fog.text) + "</span>" +
          (r.note ? ("<div class='gold' style='font-size:11px'>结缘：" + esc(r.note) + " <span class='muted'>(交集" + (r.met || 1) + "回)</span></div>") : "") +
          "<div style='font-size:11px'>好感<span class='green'>" + r.favor + "</span> ｜ 仇恨<span class='red'>" + r.hatred +
          "</span> ｜ 畏惧<span class='purple'>" + r.fear + "</span> ｜ 恩情<span class='gold'>" + r.grace + "</span></div></div>" +
          (target ? ("<button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + rid + "\")'>名刺</button>") : "") +
          "</div>";
      };

      var gBonds = [], gFeuds = [], gFriends = [], gPassers = [];
      relIds.forEach(function (rid) {
        var r = p.relLedger[rid];
        if (!r) return;
        if (/义亲|结义|伴侣|师徒|亲子|义子|义父|生父|生母/.test(r.title || "") || (r.favor || 0) >= 60 || (r.grace || 0) >= 12) gBonds.push(rid);
        else if ((r.hatred || 0) >= 20 || /仇|叛/.test(r.title || "")) gFeuds.push(rid);
        else if ((r.favor || 0) >= 15 || (r.grace || 0) > 0 || !!r.title) gFriends.push(rid);
        else gPassers.push(rid);
      });

      var relSections = [];
      if (gBonds.length) relSections.push("<div class='rel-group-head'>至亲名分与大恩莫逆 (" + gBonds.length + ")</div>" + gBonds.map(renderRelRow).join(""));
      if (gFeuds.length) relSections.push("<div class='rel-group-head'>宿怨恩仇 (" + gFeuds.length + ")</div>" + gFeuds.map(renderRelRow).join(""));
      if (gFriends.length) relSections.push("<div class='rel-group-head'>江湖熟人故旧 (" + gFriends.length + ")</div>" + gFriends.map(renderRelRow).join(""));
      if (gPassers.length) relSections.push("<div class='rel-group-head'>萍水过客 (" + gPassers.length + " · 久不照面将随心性淡忘)</div>" + gPassers.slice(0, 20).map(renderRelRow).join("") + (gPassers.length > 20 ? ("<div class='muted' style='font-size:11px'>另有 " + (gPassers.length - 20) + " 名点头过客（可在【众生】搜索全名册）</div>") : ""));
      var relHtml = relSections.length ? relSections.join("") : "<div class='muted'>尚未与江湖具名人物结下因果。</div>";

      var lifeHtml = p.lifeLedger.length ? p.lifeLedger.slice(0, 30).map(function (e) {
        return "<div style='padding:4px 0;border-bottom:1px dashed var(--border);font-size:11.5px'>" +
          "<span class='muted'>[" + esc(e.date) + "]</span> " +
          (e.major ? "<span class='gold'>★ </span>" : "") + esc(e.text) + "</div>";
      }).join("") : "<div class='muted'>尚无重大人生经历。</div>";

      this.setHtmlKeepScroll("right-ledgers",
        "<div class='card'><div class='card-title'><span>世间无主遗冢 (" + s.graves.length + ")</span></div>" + graveHtml + "</div>" +
        "<div class='card'><div class='card-title'><span>人物关系账本 (" + relIds.length + ")</span></div>" + relHtml + "</div>" +
        "<div class='card'><div class='card-title'><span>本世经历账本 (" + p.lifeLedger.length + ")</span></div>" + lifeHtml + "</div>"
      );
    }
  });
})(window.LS = window.LS || {});
