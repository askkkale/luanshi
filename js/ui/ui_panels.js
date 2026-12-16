(function (LS) {
  "use strict";

  function esc(str) {
    return String(str === undefined || str === null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  LS.UI = LS.UI || {};

  LS.extend(LS.UI, {
    esc: esc,
    logFilter: "all",
    wealthTab: "jobs",
    wbCollapsed: false,
    mobileScreen: "jianghu",
    worldSubTab: "right-npcs",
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
      var self = this;
      if (confirm("确定彻底毁灭当前世界、清空所有前世遗冢并重新生成新乱世吗？")) {
        LS.World.setSpeed(0);
        LS.State.createNewWorld();
        var chkPause = document.getElementById("chk-urgent-pause");
        if (chkPause) chkPause.checked = !!LS.State.current.autoPauseUrgent;
        self.closeModal();
        self.renderIntentBar();
        self.updateSpeedButtons();
        self.renderAll(true);
      }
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

    // 移动端顶部迷你生存条与底部四主屏角标轻量刷新
    renderMobileChrome: function (s, p) {
      var bar = document.getElementById("mobile-status-bar");
      if (!bar) return;

      var hereCount = 0;
      for (var i = 0; i < s.npcs.length; i++) {
        var n = s.npcs[i];
        if (n.alive && n.x === p.x && n.y === p.y && n.z === p.z) hereCount++;
      }
      var npcBadge = document.getElementById("mnav-npc-badge");
      if (npcBadge) npcBadge.textContent = hereCount;

      var subMap = document.getElementById("mnav-sub-map");
      if (subMap) subMap.textContent = "(" + p.x + "," + p.y + "," + p.z + ")";

      var subWork = document.getElementById("mnav-sub-work");
      if (subWork) {
        var itMeta = LS.Data.INTENTS.filter(function (x) { return x.id === p.intent; })[0] || LS.Data.INTENTS[0];
        var ov = p.activeOverrideTag || (p.seekingLivelihood ? "谋生" : "");
        var shortOv = ov ? (ov.indexOf("当差") !== -1 ? "当差" : (ov.indexOf("急救") !== -1 ? "急救" : "谋生")) : "";
        subWork.textContent = itMeta.name + (shortOv ? ("·" + shortOv) : "·营生");
      }

      var wTotals = LS.State.totalWounds(p);
      var maxTol = Math.round(135 + p.attrs.con * 1.8);
      var healthPct = LS.State.clamp(Math.round(100 - (wTotals.sum / maxTol) * 100), 0, 100);
      var pTotal = LS.State.totalPoisons(p);
      var charDot = document.getElementById("mnav-char-dot");
      if (charDot) {
        var needAlert = !p.alive || healthPct <= 45 || (p.starveDays || 0) >= 2 || pTotal >= 25;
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
      if ((p.starveDays || 0) > 0) {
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

    // =========================================================================
    // 主渲染总控（支持触控按压防抖与移动端按需局部渲染）
    // =========================================================================
    renderAll: function (forceImmediate) {
      var s = LS.State.current;
      if (!s || !s.player) return;
      var p = s.player;
      var dis = LS.World.getDisasterAt(p.x, p.y);
      var mobile = this.isMobile();

      var banner = mobile
        ? (s.year + "年" + s.month + "月" + s.day + "日(" + LS.World.getSeason() + ") · " +
           LS.World.getZoneTitle(p.x, p.y, p.z) +
           (dis ? ("·【" + dis.name + "】") : "") +
           (p.travel ? ("·余" + p.travel.daysLeft + "日") : ""))
        : ("第" + s.gen + "世 ｜ 乱世 " + s.year + "年" + s.month + "月" + s.day + "日 (" + LS.World.getSeason() +
           ") ｜ (" + p.x + ", " + p.y + ", " + p.z + ") " + LS.World.getZoneTitle(p.x, p.y, p.z) +
           (dis ? (" · 【" + dis.name + "】") : "") +
           (p.travel ? (" · 跋涉中(余" + p.travel.daysLeft + "日)") : ""));
      document.getElementById("world-banner").textContent = banner;

      var uBadge = document.getElementById("urgent-badge");
      uBadge.textContent = s.urgentBox.length;
      uBadge.classList.toggle("pulse", s.urgentBox.length > 0);

      this.renderMobileChrome(s, p);

      // 若手指正按在屏幕上准备点击按钮，延后后台倍速 Tick 的列表 DOM 重建，确保一指必中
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

      // 手机端：仅重绘当前激活的单一主屏，省去 80% 隐藏 DOM 重排开销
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
    // 左栏：角色明数大表、6部位伤势与暗疾、5类毒、结果词条、26项武艺、行囊功法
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
          "<div class='card' style='border-color:var(--red);background:#221214'>" +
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
        ? ("<div>本月当差：<span class='" + ((p.monthDutyDays || 0) >= dutyQuota ? "green" : "gold") + "'>" + (p.monthDutyDays || 0) + "/" + dutyQuota + "日</span></div>")
        : "";
      var overrideTag = p.activeOverrideTag || (p.seekingLivelihood ? "迫于生计" : "");
      var overrideBadge = overrideTag
        ? (" <span class='tag " + ((overrideTag === "保命急救" || overrideTag.indexOf("带伤") !== -1) ? "tag-red" : "tag-gold") + "'>【" + esc(overrideTag) + "】</span>")
        : "";

      var litPct = LS.State.getLiteracyPct(p);
      var litTitle = LS.State.getLiteracyTitle(litPct);
      var partyMems = LS.State.getPartyMembers(p, false);
      var partyCardHtml =
        "<div class='card'><div class='card-title'><span>同道队伍 (" + (partyMems.length + 1) + "/5)</span><span class='muted'>共锅行旅·生死群殴</span></div>" +
        (partyMems.length ? partyMems.map(function (pm) {
          return "<div class='list-row'><div><strong>" + esc(pm.name) + "</strong> <span class='muted'>(" + esc(pm.gender) + "·" + pm.age + "岁·" + esc(pm.partyRole || "同道") + ")</span>" +
            "<div class='muted' style='font-size:11px'>战力 " + LS.Combat.calcPower(pm) + (pm.partyWageWen ? (" · 日薪" + LS.State.fmtWen(pm.partyWageWen)) : "") + "</div></div>" +
            "<div style='display:flex;gap:4px'><button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + pm.id + "\")'>交互</button>" +
            "<button class='btn btn-sm' onclick='LS.UI.kickPartyMember(\"" + pm.id + "\")'>辞别</button></div></div>";
        }).join("") : "<div class='muted' style='font-size:11.5px'>暂未结伴同行（可向师徒、伴侣、结义或散人发起「邀为同道/雇为护卫」）</div>") +
        "</div>";

      this.setHtmlKeepScroll("left-char",
        deadBanner +
        "<div class='card'>" +
        "<div class='card-title'><span>" + esc(p.name) + " (" + esc(p.gender || "男") + ") · " + p.age + "岁 (第" + s.gen + "世)" + overrideBadge + "</span><span class='tag tag-gold'>立场：" + esc(p.stance) + "</span></div>" +
        "<div class='kv-grid'>" +
        "<div>出身：" + esc(p.origin) + " <span class='muted'>(" + esc(p.orientation || "异性恋") + ")</span></div>" +
        "<div>综合战力：<span class='gold'>" + power + "</span></div>" +
        "<div>势力：" + esc(fac ? fac.name : "无门无派") + "</div>" +
        "<div>身份：" + esc(p.rank) + (p.factionId ? " <span class='muted'>(贡献" + (p.contrib || 0) + ")</span>" : "") + "</div>" +
        "<div>识字文理：<span class='blue'>" + litPct.toFixed(1) + "% (" + litTitle + ")</span></div>" +
        dutyHtml +
        "<div>随身现钱：<span class='gold'>" + LS.State.fmtWen(p.wen) + "</span></div>" +
        "<div>钱庄银票：<span class='green'>" + LS.State.fmtWen(p.bankWen || 0) + "</span></div>" +
        "<div>车马货担：" + esc(cartMeta.name) + " <span class='muted'>(" + cargoUsed + "/" + cargoMax + "担)</span></div>" +
        "<div>声望/恶名：<span class='green'>" + p.fame + "</span> / <span class='red'>" + p.infamy + "</span></div>" +
        (p.bounty > 0 ? ("<div class='red'>海捕悬赏：" + LS.State.fmtWen(p.bounty * 1000) + "</div>") : "") +
        (p.troops > 0 ? ("<div class='blue'>帐下私兵：" + p.troops + "人</div>") : "") +
        (p.pregnancy ? ("<div class='purple'>身怀六甲 (余" + Math.max(1, p.pregnancy.dueTick - s.tick) + "日)</div>") : "") +
        bgStr +
        hungerHtml +
        "</div>" +
        (p.lastLivingStr ? ("<div class='muted' style='margin-top:4px;font-size:11px'>昨日开销：" + esc(p.lastLivingStr) + "</div>") : "") +
        "<div style='margin-top:5px;font-size:11px' class='muted'>躯体生机 (" + healthPct + "%)</div>" +
        "<div class='bar-wrap'><div class='bar-fill " + healthCls + "' style='width:" + healthPct + "%'></div></div>" +
        "<div style='margin-top:5px;font-size:11px' class='muted'>精力体力 (" + p.stamina + "/100)</div>" +
        "<div class='bar-wrap'><div class='bar-fill " + stamCls + "' style='width:" + p.stamina + "%'></div></div>" +
        "</div>" +
        partyCardHtml +
        "<div class='card'><div class='card-title'><span>基础属性 (六维 + 容貌)</span></div><div class='kv-grid-3'>" + attrHtml + "</div></div>" +
        "<div class='card'><div class='card-title'><span>六大部位内外伤</span><span class='muted'>总伤 " + wTotals.sum + "</span></div>" +
        "<div class='kv-grid'>" + woundHtml + "</div>" + chronicHtml + "</div>" +
        "<div class='card'><div class='card-title'><span>体内毒象</span></div><div>" + poisonHtml + "</div></div>" +
        "<div class='card'><div class='card-title'><span>风评词条</span></div><div>" + traitHtml + "</div>" +
        "<div class='muted' style='margin-top:6px;font-size:11.5px'>" + esc(LS.Events.getPublicRumor(p)) + "</div></div>"
      );

      var litCard =
        "<div class='card'><div class='card-title'><span>识字文理 · " + litTitle + "</span><span class='blue'>" + litPct.toFixed(1) + "%</span></div>" +
        "<div class='bar-wrap'><div class='bar-fill' style='width:" + litPct + "%'></div></div>" +
        "<div class='muted' style='font-size:11px;margin-top:4px'>10%八品 / 15%七品 / 25%六品 / 40%五品 / 55%四品 / 70%三品 / 80%二品 / 90%一品</div>" +
        (p.alive ? "<div style='margin-top:5px'><button class='btn btn-sm btn-gold' onclick='LS.UI.doStudyLiteracy()'>今日认字听学</button></div>" : "") +
        "</div>";

      this.setHtmlKeepScroll("left-skills", litCard + LS.Data.SKILL_GROUPS.map(function (g) {
        var rows = g.items.map(function (it) {
          var sk = p.skills[it.id];
          var isMartial = LS.Data.MARTIAL_ALL_SKILLS.indexOf(it.id) !== -1;
          var cap = LS.State.getEffectiveSkillCap(p, it.id);
          var totalApt = LS.State.getTotalAptitude(p, it.id);
          var bookAdd = isMartial ? LS.State.getBestBookBonus(p, it.id) : 0;
          var hi = sk.lv >= 80 ? "gold" : (sk.lv >= 35 ? "green" : "");
          var aptStr = isMartial
            ? ("总资" + totalApt + (bookAdd > 0 ? ("=" + sk.apt + "+" + bookAdd) : ""))
            : ("资" + sk.apt);
          return "<div>" + it.name + " <span class='" + hi + "'>" + sk.lv + "/" + cap + "</span> <span class='muted' style='font-size:10.5px'>(" + aptStr + ")</span></div>";
        }).join("");
        return "<div class='card'><div class='card-title'><span>" + g.group + " (" + g.items.length + ")</span></div><div class='kv-grid'>" + rows + "</div></div>";
      }).join(""));

      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var wMeta = LS.Data.getWeaponMeta(p.weaponId);
      var aMeta = LS.Data.getArmorMeta(p.armorId);
      var pMeta = p.weaponPoison ? LS.Data.POISONS.filter(function (x) { return x.id === p.weaponPoison; })[0] : null;
      var equipCard =
        "<div class='card'><div class='card-title'><span>随身兵甲</span><span class='muted'>耐久 " + (p.weaponDur !== undefined ? p.weaponDur : 100) + "% / " + (p.armorDur !== undefined ? p.armorDur : 100) + "%</span></div>" +
        "<div style='font-size:12px;margin-bottom:3px'>兵刃：<span class='gold'>" + esc(p.weaponName || "徒手") + " (+" + (p.weaponBonus || 0) + ")</span>" +
        (wMeta ? (" <span class='muted'>[" + LS.Data.getSkillName(wMeta.skill) + "系·" + (wMeta.style === "blunt" ? "重钝伤内" : "锋锐伤外") + "]</span>") : "") + "</div>" +
        "<div style='font-size:12px'>护甲：<span class='blue'>" + esc(p.armorName || (aMeta ? aMeta.name : "粗布短打")) + " (+" + (p.armorBonus || 0) + ")</span>" +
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
      }).join("") : "<div class='muted' style='font-size:11.5px'>货担空置（可在山野采猎刨矿，或于城镇「四方商行」购入特产跨城贩卖）</div>";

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
    // 中栏：半透明日志流与联动工作台
    // =========================================================================
    renderLogs: function () {
      var f = this.logFilter;
      var list = LS.State.current.logs.filter(function (l) {
        return f === "all" || l.tag === f;
      });
      var html = list.map(function (l) {
        return "<div class='log-item " + esc(l.tag) + "'><span class='log-time'>[" + esc(l.time || ("Day " + l.tick)) + "]</span>" +
          esc(l.text) + (l.check ? (" <span class='log-check'>" + esc(l.check) + "</span>") : "") + "</div>";
      }).join("");
      var stream = document.getElementById("log-stream");
      if (!stream) return;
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
      var grainMult = LS.World.getLocalGrainMult(p.x, p.y);
      var atMessHall = LS.Events.isAtFundedSectHQ(p);
      var liveOverride = p.activeOverrideTag || (p.seekingLivelihood ? "迫于生计" : "");
      var liveBadgeHtml = liveOverride
        ? (" <span class='tag " + ((liveOverride === "保命急救" || liveOverride.indexOf("带伤") !== -1) ? "tag-red" : "tag-gold") + "'>【" + esc(intentMeta.name) + " · " + esc(liveOverride) + "】</span>")
        : "";
      var collapseBtn = "<button class='btn btn-sm' onclick='LS.UI.toggleWorkbench()'>" + (this.wbCollapsed ? "展开工作台 ▲" : "收起 ▼") + "</button>";

      if (p.intent === "wealth") {
        var auc = s.auction;
        var aucDays = auc ? Math.max(1, auc.endTick - s.tick) : 0;
        var aucBadge = auc ? (" <span class='tag tag-gold'>" + aucDays + "日落槌</span>") : "";
        var curTab = this.wealthTab || "jobs";
        if (mobile) {
          head.innerHTML =
            "<div class='m-wb-tabs'>" +
            "<button class='chip " + (curTab === "jobs" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"jobs\")'>招工榜</button>" +
            "<button class='chip " + (curTab === "commerce" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"commerce\")'>商行(" + LS.State.getCargoUsed(p) + "/" + LS.State.getCargoMax(p) + ")</button>" +
            "<button class='chip " + (curTab === "auction" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"auction\")'>拍卖" + (auc ? ("(" + aucDays + "日)") : "") + "</button>" +
            "<button class='chip " + (curTab === "living" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"living\")'>食宿·钱庄</button>" +
            "</div>";
        } else {
          head.innerHTML =
            "<div style='display:flex;align-items:center;gap:5px;flex-wrap:wrap'>" +
            "<span class='gold' style='font-weight:700;margin-right:4px'>【敛财营生台】</span>" + liveBadgeHtml +
            "<button class='chip " + (curTab === "jobs" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"jobs\")'>本地招工榜</button>" +
            "<button class='chip " + (curTab === "commerce" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"commerce\")'>四方商行 (" + LS.State.getCargoUsed(p) + "/" + LS.State.getCargoMax(p) + "担)</button>" +
            "<button class='chip " + (curTab === "auction" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"auction\")'>奇珍拍卖" + aucBadge + "</button>" +
            "<button class='chip " + (curTab === "living" ? "active" : "") + "' onclick='LS.UI.setWealthTab(\"living\")'>食宿车马·银票</button>" +
            "</div>" +
            "<div style='display:flex;align-items:center;gap:8px'>" +
            "<span class='muted' style='font-size:11px'>粮价 <span class='" + (grainMult >= 1.35 ? "red" : "green") + "'>" + grainMult.toFixed(2) + "x</span> ｜ 现钱 <span class='gold'>" + LS.State.fmtWen(p.wen) + "</span> ｜ 银票 <span class='green'>" + LS.State.fmtWen(p.bankWen || 0) + "</span></span>" +
            collapseBtn + "</div>";
        }

        if (isCollapsed) return;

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

          var effLodId = p.seekingLivelihood ? "camp" : (p.lodging || "inn");
          var dailyFood = atMessHall ? 0 : LS.World.calcLodgingCost(effLodId, p.x, p.y, inMarket);
          var halfFood = atMessHall ? 0 : Math.max(10, Math.ceil(LS.World.calcLodgingCost("camp", p.x, p.y, inMarket) * 0.5));
          var foodDesc = atMessHall
            ? ("本派公厨管饱 (个人0文 / 公库-" + Math.max(5, Math.round(12 * grainMult)) + "文)")
            : (LS.State.fmtWen(dailyFood) + (p.seekingLivelihood ? (" (谋生破庙节流 · 半饱杂糠" + halfFood + "文)") : ""));
          var summaryLine = mobile
            ? ("<div class='muted' style='font-size:11.5px;margin-bottom:6px'>实时粮价：<span class='" + (grainMult >= 1.35 ? "red" : "gold") + "'>" + grainMult.toFixed(2) + "x</span>" +
               (dis ? (" · <span class='red'>【" + esc(dis.name) + "】</span>") : "") +
               " ｜ 今日食宿预估：<span class='gold'>" + foodDesc + "</span></div>")
            : ("<div class='muted' style='font-size:11.5px;margin-bottom:6px'>当前地界：<span class='gold'>" + esc(LS.World.getZoneTitle(p.x, p.y, p.z)) + "</span>" +
               (dis ? ("（正逢<span class='red'>【" + esc(dis.name) + "】</span>）") : "") +
               " ｜ 实时粮价：<span class='" + (grainMult >= 1.35 ? "red" : "gold") + "'>" + grainMult.toFixed(2) + "x</span>" +
               " ｜ 今日食宿预估：<span class='gold'>" + foodDesc + "</span>：</div>");
          body.innerHTML = summaryLine + "<div class='wb-grid'>" + jobCards + "</div>";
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
              "<div class='muted' style='font-size:12px;margin-bottom:6px'>此处并无四方商行分号。你在山野猎得的皮毛药材或外地购入的货殖已妥善装车，请返回【州城 / 驿路官道 / 边集商埠 (Z=0)】商行挂牌出货。</div>" +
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

          body.innerHTML =
            "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:6px'>" +
            "<span class='muted' style='font-size:11.5px'>运力：<span class='gold'>" + esc(cartM.name) + " (" + usedCap + "/" + maxCap + "担)</span> ｜ 物理库存驱动价格：买多即涨，卖货入仓即稀释紧缺平抑物价（贩粮入仓可同步压低本地伙食费）。</span>" +
            (usedCap > 0 ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.sellAllCargo()'>一键清空货担入仓</button>" : "") +
            "</div>" +
            "<table class='market-table'><thead><tr><th>大宗货殖</th><th>进价 (库存/均衡 · 倍率)</th><th>收价 (首担)</th><th>随车持仓</th><th>进出操作</th></tr></thead><tbody>" +
            rowsHtml + "</tbody></table>";
          return;
        }

        if (curTab === "auction") {
          var consignBtns = Object.keys(p.bag || {}).filter(function (k) {
            return p.bag[k] > 0 && LS.Data.getItemMeta(k).price >= 600;
          }).map(function (k) {
            var im = LS.Data.getItemMeta(k);
            return "<button class='btn btn-sm' onclick='LS.UI.consignBagItem(\"" + k + "\")'>寄拍【" + esc(im.name) + "】</button>";
          }).join("");
          var canConsignWep = p.weaponId && p.weaponId !== "w_dagger";

          if (!auc) {
            var nextDays = 10 - (s.tick % 10) + 1;
            body.innerHTML =
              "<div class='card'><div class='card-title'><span>商行雅拍筹备中</span></div>" +
              "<div class='muted'>上一期拍品已尽数交割落幕，洛州各大商行正四方征集孤本秘籍与奇珍异宝，预计约 " + nextDays + " 日后重新挂牌开槌。</div></div>";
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
            (inMarket ? consignBtns : "<span class='muted' style='font-size:11px'>（在城镇商行可委托寄拍珍品）</span>") +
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
          "<div class='muted' style='font-size:11px;margin-bottom:5px'>余额不足时自动向下兼容买得起的糙食；断粮【迫于生计】期间自动按破庙糙食节流攒口粮。</div>" +
          "<div class='btn-grid'>" + lodBtns + "</div></div>" +
          "<div class='card'><div class='card-title'><span>车马行 · 扩充行商货担运力</span><span class='muted'>" + (inMarket ? "本地可换置车马" : "需在城镇坊市换置") + "</span></div>" +
          "<div class='btn-grid'>" + cartBtns + "</div></div>" +
          "<div class='card'><div class='card-title'><span>四方钱庄 · 银票通兑（随身现钱过多易“财露白”招贼，兑成银票可防偷防抢且各城通兑）</span></div>" +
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
        var exitNeed = LS.World.getSurvivalExitWen(p.x, p.y);
        body.innerHTML =
          "<div class='card'><div class='card-title'><span>指定日常挂机修炼科目</span><span class='muted'>演武需体力≥20(耗12) · 切磋需体力≥35</span></div>" +
          "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>断粮缺钱时将自动暂谋生计攒够3日糙食费（当前约 " + exitNeed + "文）后无缝切回演武；若入宗门驻地，每月完成当差定额后可享公厨管饱脱产苦修：</div>" +
          "<div class='btn-grid'>" + tBtns + "</div></div>";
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

      var hereCount = s.npcs.filter(function (n) { return n.alive && n.x === p.x && n.y === p.y && n.z === p.z; }).length;
      var myFac = LS.State.getFaction(p.factionId);
      var myQuota = LS.State.getDutyQuota(p);
      body.innerHTML =
        "<div class='card'><div class='card-title'><span>当前挂机态势</span></div>" +
        "<div style='font-size:12px'>同格具名人物：<span class='gold'>" + hereCount + " 人</span> ｜ " +
        (myFac ? ("效力势力：【" + esc(myFac.name) + "】(" + esc(p.rank) + " · 贡献 " + (p.contrib || 0) + " · 本月当差 " + (p.monthDutyDays || 0) + "/" + myQuota + "日)") : "当前为自由散人（若挂【争权】将自动寻访洛州各方驻地）") +
        "</div><div class='muted' style='font-size:11.5px;margin-top:4px'>提示：切至底部【敛财】意图可随时打开本地招工榜、四方商行供需货殖表与奇珍拍卖会。</div></div>";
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
        var p = LS.State.current.player;
        if (x === null || x === undefined) p.autoDest = null;
        else p.autoDest = { x: x, y: y, z: z || 0 };
      });
    },

    // =========================================================================
    // 右栏：立体空间与五大经济出口、同格众生、天下势力、人物双账本与无主遗冢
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
          var cFac = LS.World.getFactionAt(cx, cy, p.z);
          var hasGrave = s.graves.some(function (g) { return !g.looted && g.x === cx && g.y === cy && g.z === p.z; });
          var cls = "map-cell" + (dx === 0 && dy === 0 ? " current" : "") + (hasGrave ? " has-grave" : "");
          var shortLabel = cFac ? cFac.name.slice(0, 2) : ct.name.slice(0, 2);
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
      if (t.hasMarket && p.z <= 0) {
        var shopItems = ["torch", "primer", "wine", "shovel", "hook", "salve", "antipill", "calm", "neidan", "detox", "venom"].map(function (id) {
          var im = LS.Data.getItemMeta(id);
          var pr = Math.round(im.price * (dis ? 1.5 : 1));
          return "<button class='btn btn-sm' title='" + esc(im.desc) + "' onclick='LS.UI.buyShopItem(\"" + id + "\")'>" + esc(im.name) + " (" + LS.State.fmtWen(pr) + ")</button>";
        }).join("");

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
          "<div class='card'><div class='card-title'><span>铁匠铺 · 杂货行囊</span></div>" +
          "<div class='btn-grid' style='margin-bottom:6px;border-bottom:1px dashed var(--border);padding-bottom:6px'>" +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.openSmithyModal()'>铁匠铺选购兵刃甲胄</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.repairGear()'>修补打磨耐久</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.forge(false)'>炉火精锻兵刃</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.forge(true)'>重铸精锻护甲</button>" +
          "</div>" +
          "<div class='btn-grid'>" + shopItems + "</div></div>" +
          "<div class='card'><div class='card-title'><span>茶肆耳目 · 暗市门路</span></div>" +
          "<div class='btn-grid'>" +
          "<button class='btn btn-sm' onclick='LS.UI.intel(\"grave\")'>打听遗冢下落 (850文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.intel(\"vein\")'>打听深层矿藏 (850文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.intel(\"enemy\")'>追查仇家行踪 (850文)</button>" +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.blackManual()'>鬼市淘买古卷 (12两500文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.buyRank()'>打点关节捐官 (25两)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.bribe()'>贿赂胥吏撤缉</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.recruit()'>招募流民部曲 (8两)</button>" +
          "</div></div>";
      } else {
        marketHtml =
          "<div class='card'><div class='muted' style='font-size:11.5px'>此处荒僻无坊市医馆。若需购置兵甲丹药、求医问诊或打听消息，可前往州城、驿道或边关军镇。</div></div>";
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
        ? ("<div class='blue' style='font-size:11.5px;margin-bottom:4px'>驻地气象：【" + esc(hereFac.name) + "】总坛，在册外门弟子/驻军约 " + (hereFac.basePop || 0) + " 人</div>")
        : "";

      this.setHtmlKeepScroll("right-map",
        "<div class='card'>" +
        "<div class='card-title'><span>(" + p.x + ", " + p.y + ", " + p.z + ") " + esc(t.name) + "</span><span class='tag'>" + zLabel + "</span></div>" +
        "<div style='font-size:12px;margin-bottom:4px'>" + esc(LS.World.getZoneTitle(p.x, p.y, p.z)) +
        " ｜ 险峻度 <span class='gold'>" + effDanger + "</span> <span class='muted'>(可达层级 Z:" + zAllowed.min + "~" + zAllowed.max + ")</span></div>" +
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
        localSpecialHtml +
        marketHtml
      );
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
        LS.State.addLog("normal", "当前无法认字（需在有市集城镇缴12文、本派驻地免费听学，或随身携《蒙学字卷》）。");
        this.renderAll();
      }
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
    forge: function (isArmor) { this.act(function () { LS.Events.Economy.forgeGear(LS.State.current.player, isArmor); }); },
    intel: function (type) { this.act(function () { LS.Events.Economy.buyIntel(LS.State.current.player, type); }); },
    blackManual: function () { this.act(function () { LS.Events.Economy.buyBlackMarketManual(LS.State.current.player); }); },
    buyRank: function () { this.act(function () { LS.Events.Economy.buyCourtRank(LS.State.current.player); }); },
    bribe: function () { this.act(function () { LS.Events.Economy.bribeBounty(LS.State.current.player); }); },
    recruit: function () { this.act(function () { LS.Events.Economy.recruitTroops(LS.State.current.player); }); },

    renderNpcsPane: function (s, p) {
      var hereNpcs = s.npcs.filter(function (n) {
        return n.alive && n.x === p.x && n.y === p.y && n.z === p.z;
      });
      var aliveTotal = s.npcs.filter(function (n) { return n.alive; }).length;

      var rows = hereNpcs.length ? hereNpcs.map(function (n) {
        var fac = LS.State.getFaction(n.factionId);
        var rel = p.relLedger[n.id];
        var isMedSeer = n.roleTag === "坐堂名医" || n.roleTag === "隐世术士" || n.roleTag === "江湖术医";
        var sign = isMedSeer
          ? "<span class='tag tag-green'>挂牌医卜</span>"
          : (n.roleTag ? ("<span class='tag'>" + esc(n.roleTag) + "</span>") : "");
        var relBadge = "";
        if (rel) {
          if (rel.title) relBadge += "<span class='tag tag-gold'>" + esc(rel.title) + "</span>";
          if (rel.hatred >= 40) relBadge += "<span class='tag tag-red'>仇" + rel.hatred + "</span>";
          else if (rel.favor !== 0) relBadge += "<span class='tag tag-blue'>好感" + rel.favor + "</span>";
        }
        var isKid = LS.State.isChild(n);
        return "<div class='npc-row'>" +
          "<div><div><strong>" + esc(n.name) + "</strong> <span class='muted'>(" + esc(n.gender || "男") + "·" + n.age + "岁·" + esc(n.stance) + ")</span> " + sign + relBadge + "</div>" +
          "<div class='muted' style='font-size:11px'>" + esc(fac ? (fac.name + "·" + n.rank) : n.rank) + " ｜ 预估战力 " + LS.Combat.calcPower(n) + "</div></div>" +
          "<div style='display:flex;gap:4px;flex-shrink:0'>" +
          (!isKid ? ("<button class='btn btn-sm' onclick='LS.UI.quickSpar(\"" + n.id + "\")' " + (!p.alive ? "disabled" : "") + ">切磋</button>") : "") +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.openNpcModal(\"" + n.id + "\")'>交互</button>" +
          "</div></div>";
      }).join("") : "<div class='muted'>此坐标层级四下无人，可移动至州城官道或各大势力驻地寻访众生。</div>";

      this.setHtmlKeepScroll("right-npcs",
        "<div class='card'><div class='card-title'><span>同坐标活人 (" + hereNpcs.length + ")</span><span class='muted'>天下具名 " + aliveTotal + "</span></div>" +
        rows + "</div>"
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
        var canClaimCourt = isLeader && (myFac.power >= 260 || p.troops >= 15 || LS.State.getTotalWen(p) >= 150000) && p.rank !== "开国皇帝";
        var quota = LS.State.getDutyQuota(p);
        topCard =
          "<div class='card' style='border-color:var(--gold)'>" +
          "<div class='card-title'><span>当前归属：【" + esc(myFac.name) + "】</span><span class='tag tag-gold'>" + esc(p.rank) + "</span></div>" +
          "<div class='muted' style='font-size:11.5px'>体统：" + (myFac.line === "court" ? "州郡官府(发铜钱军饷)" : (myFac.isHQ ? "本州总坛(九~一品)" : "外州分舵(常驻九~四品)")) +
          " ｜ 公库：" + LS.State.fmtWen(LS.State.getFactionTotalWen(myFac)) +
          " ｜ 本月当差：" + (p.monthDutyDays || 0) + "/" + quota + "日 ｜ 门派贡献：" + (p.contrib || 0) + "</div>" +
          "<div class='btn-grid'>" +
          (!isLeader ? "<button class='btn btn-sm' onclick='LS.UI.doPromote()'>申请叙功晋升</button>" : "") +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.openVaultModal()'>藏经阁兑九品秘籍</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.doExchangeContrib()'>账房支盘缠 (10贡献→120文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.doRecruitBasePop()'>校阅外门提拔良才</button>" +
          (!isLeader ? ("<button class='btn btn-sm btn-danger' onclick='LS.UI.doChallengeFac(\"" + myFac.id + "\")'>挑战掌权之位</button>") : "") +
          (canClaimCourt ? "<button class='btn btn-sm' onclick='LS.UI.openFoundModal(true)'>据点宣称 · 改制立号</button>" : "") +
          "</div></div>";
      } else {
        var canGather = p.alive && (LS.State.getTotalWen(p) >= 50000 && (p.fame >= 25 || p.troops >= 5 || LS.Combat.calcPower(p) >= 80));
        topCard =
          "<div class='card'>" +
          "<div class='card-title'><span>布衣散人 · 去留无拘</span></div>" +
          "<div class='muted' style='font-size:11.5px'>未入宗门庙堂，四海皆可栖身。可于市井山林百业自适，亦可寻访各方驻地投效。</div>" +
          (canGather
            ? "<div class='btn-grid'><button class='btn btn-sm' onclick='LS.UI.openFoundModal(false)'>在此坐标聚众立号...</button></div>"
            : "") +
          "</div>";
      }

      var listHtml = s.factions.map(function (f) {
        var leader = LS.State.findActor(f.leaderId);
        var hqCount = s.npcs.filter(function (n) { return n.alive && n.x === f.x && n.y === f.y && n.z === f.z; }).length;
        var hostiles = Object.keys(f.diplomacy || {}).filter(function (k) { return f.diplomacy[k] === "敌对"; }).map(function (k) {
          var ef = LS.State.getFaction(k);
          return ef ? ef.name : "";
        }).filter(Boolean);

        var btns = "";
        if (p.alive && p.factionId !== f.id) {
          if (p.x === f.x && p.y === f.y) {
            btns += "<button class='btn btn-sm' onclick='LS.UI.doJoinFac(\"" + f.id + "\")'>登门投效</button> ";
          }
          if (p.x === f.x && p.y === f.y && p.z === f.z) {
            btns += "<button class='btn btn-sm btn-danger' onclick='LS.UI.doChallengeFac(\"" + f.id + "\")'>踢馆夺位</button>";
          }
        }
        return "<div class='card'>" +
          "<div class='card-title'><span>" + esc(f.name) + "</span>" +
          "<span class='tag " + (f.line === "court" ? "tag-gold" : "tag-blue") + "'>" + esc(f.tag) + "</span></div>" +
          "<div style='font-size:11.5px'>掌权者：" + esc(leader ? leader.name : "空缺") + " ｜ 总坛 (" + f.x + "," + f.y + "," + f.z + ") · 常驻具名 " + hqCount + " 人</div>" +
          "<div class='muted' style='font-size:11.5px'>公库 " + LS.State.fmtWen(LS.State.getFactionTotalWen(f)) + " ｜ 战力 " + f.power + " ｜ 外门/丁口 " + (f.basePop || 0) + "</div>" +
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
          LS.State.addLog("normal", "当前功劳尚不足以晋升下一职级（或已至极位）。");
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

      var relIds = Object.keys(p.relLedger);
      var relHtml = relIds.length ? relIds.slice(0, 25).map(function (rid) {
        var r = p.relLedger[rid];
        var target = LS.State.findActor(rid);
        var aliveStr = target ? (target.alive ? ("在(" + target.x + "," + target.y + "," + target.z + ")") : "已故") : "";
        return "<div class='list-row'>" +
          "<div><strong>" + esc(r.name) + "</strong> " + (r.title ? ("<span class='tag tag-gold'>" + esc(r.title) + "</span>") : "") +
          " <span class='muted' style='font-size:11px'>" + aliveStr + "</span>" +
          "<div style='font-size:11px'>好感<span class='green'>" + r.favor + "</span> ｜ 仇恨<span class='red'>" + r.hatred +
          "</span> ｜ 畏惧<span class='purple'>" + r.fear + "</span> ｜ 恩情<span class='gold'>" + r.grace + "</span></div></div>" +
          (target ? ("<button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + rid + "\")'>详情</button>") : "") +
          "</div>";
      }).join("") : "<div class='muted'>尚未与江湖具名人物结下因果。</div>";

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
