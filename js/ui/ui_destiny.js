(function (LS) {
  "use strict";

  LS.UI = LS.UI || {};

  function esc(str) { return LS.UI.esc(str); }
  function escJsArg(str) { return LS.UI.escJsArg(str); }

  LS.extend(LS.UI, {
    _destinyFilterOrigin: "random",
    _destinyFilterGender: "random",
    _destinyCustomName: "",
    _destinyDrafts: [],
    _destinyActiveModal: false,

    openDestinyModal: function (isReincarnate) {
      var s = LS.State.current;
      if (!s || !LS.Destiny) return;
      if (LS.World && LS.World.setSpeed) LS.World.setSpeed(0);
      this._destinyActiveModal = true;
      if (!this._destinyDrafts || !this._destinyDrafts.length) {
        this._rerollDestinyDraftsInternal();
      }
      this._renderDestinyModalHtml(!!isReincarnate);
    },

    _rerollDestinyDraftsInternal: function () {
      var s = LS.State.current;
      if (!s || !LS.Destiny) return;
      this._destinyDrafts = LS.Destiny.generateDraftCards(s, {
        originTitle: this._destinyFilterOrigin || "random",
        gender: this._destinyFilterGender || "random",
        customName: this._destinyCustomName || ""
      });
    },

    setDestinyOriginFilter: function (orig) {
      this._destinyFilterOrigin = orig || "random";
      this._rerollDestinyDraftsInternal();
      this._renderDestinyModalHtml(false);
    },

    setDestinyGenderFilter: function (g) {
      this._destinyFilterGender = g || "random";
      if (this._destinyCustomName && (g === "男" || g === "女")) {
        this._destinyCustomName = LS.Destiny.generateSecularName(g);
      }
      this._rerollDestinyDraftsInternal();
      this._renderDestinyModalHtml(false);
    },

    onDestinyNameInput: function (val) {
      var clean = String(val || "").trim().slice(0, 8);
      this._destinyCustomName = clean;
      if (!clean) return;
      (this._destinyDrafts || []).forEach(function (c) {
        if (c.isShaolinMonk) {
          c.secularName = clean.charAt(0) === "释" ? ("陈" + clean.slice(1)) : clean;
        } else {
          c.name = clean.charAt(0) === "释" ? ("陈" + clean.slice(1)) : clean;
        }
      });
    },

    rollRandomDestinyName: function () {
      var g = this._destinyFilterGender === "女" ? "女" : (this._destinyFilterGender === "男" ? "男" : (Math.random() < 0.5 ? "男" : "女"));
      this._destinyCustomName = LS.Destiny.generateSecularName(g);
      var inp = document.getElementById("inp-destiny-name");
      if (inp) inp.value = this._destinyCustomName;
      this.onDestinyNameInput(this._destinyCustomName);
      this._renderDestinyModalHtml(false);
    },

    rerollDestinyCards: function () {
      var inp = document.getElementById("inp-destiny-name");
      if (inp) this._destinyCustomName = String(inp.value || "").trim().slice(0, 8);
      this._rerollDestinyDraftsInternal();
      this._renderDestinyModalHtml(false);
    },

    confirmDestinyChoice: function (idx) {
      var s = LS.State.current;
      if (!s || !LS.Destiny) return;
      var inp = document.getElementById("inp-destiny-name");
      if (inp && String(inp.value || "").trim()) {
        this.onDestinyNameInput(inp.value);
      }
      var card = (this._destinyDrafts || [])[idx || 0] || (this._destinyDrafts || [])[0];
      if (!card) return;

      this._destinyActiveModal = false;
      this._destinyDrafts = [];
      LS.Destiny.applyDestinyCard(s, card, { keepUnconfirmedForUI: false });

      var box = document.querySelector("#modal-overlay .modal-box");
      if (box) box.classList.remove("modal-wide");
      this.closeModal();

      if (card.rival && this.pinnedIds && this.pinnedIds.indexOf("pin_omen") === -1) {
        this.pinnedIds.unshift("pin_omen");
      }
      if (card.shopId && this.pinnedIds && this.pinnedIds.indexOf("pin_estate") === -1) {
        this.pinnedIds.unshift("pin_estate");
      }
      this.renderIntentBar();
      this.updateSpeedButtons();
      this.renderAll(true);
      this.notify("命盘已定：【" + card.name + "】(" + card.origin + ") 正式踏入河洛乱世！");
    },

    _renderDestinyModalHtml: function (isReincarnate) {
      var s = LS.State.current;
      var gen = (s && s.gen) || 1;
      var origins = ["random"].concat((LS.Data.ORIGINS || []).map(function (o) { return o.title; }));
      var curOrig = this._destinyFilterOrigin || "random";
      var curG = this._destinyFilterGender || "random";

      var origChips = origins.map(function (ot) {
        var label = ot === "random" ? "🎲 随机出身" : ot;
        var act = curOrig === ot ? "btn-gold" : "";
        return "<button class='btn btn-sm " + act + "' onclick='LS.UI.setDestinyOriginFilter(\"" + escJsArg(ot) + "\")'>" + esc(label) + "</button>";
      }).join("");

      var genderBtns = [
        { id: "random", n: "阴阳随缘" },
        { id: "男", n: "男儿身" },
        { id: "女", n: "女儿身" }
      ].map(function (gb) {
        return "<button class='btn btn-sm " + (curG === gb.id ? "btn-gold" : "") + "' onclick='LS.UI.setDestinyGenderFilter(\"" + escJsArg(gb.id) + "\")'>" + esc(gb.n) + "</button>";
      }).join("");

      var cardsHtml = (this._destinyDrafts || []).map(function (c, idx) {
        var nameDisp = c.isShaolinMonk
          ? (esc(c.name) + " <span class='muted' style='font-size:11px'>(俗名:" + esc(c.secularName) + ")</span>")
          : esc(c.name);
        var attrLine = ["str", "con", "agi", "bon", "int", "wil"].map(function (k) {
          var nm = LS.Data.getSkillName(k);
          var v = c.attrs[k];
          var cls = v >= 60 ? "gold" : (v <= 36 ? "muted" : "");
          return "<span>" + esc(nm) + " <strong class='" + cls + "'>" + v + "</strong></span>";
        }).join(" · ");

        var allyHtml = c.ally
          ? ("<div class='dest-tie good'><span class='tag tag-green'>" + esc(c.ally.label) + "</span> <strong>" + esc(c.ally.name) + "</strong> <span class='muted'>(" + esc(c.ally.role) + ")</span><div class='muted' style='font-size:10.5px'>" + esc(c.ally.note) + "</div></div>")
          : "";
        var rivalHtml = c.rival
          ? ("<div class='dest-tie bad'><span class='tag tag-red'>" + esc(c.rival.label) + "</span> <strong>" + esc(c.rival.name) + "</strong> <span class='muted'>(" + esc(c.rival.role) + ")</span><div class='muted' style='font-size:10.5px'>" + esc(c.rival.note) + "</div></div>")
          : "<div class='dest-tie'><span class='tag'>白手无怨</span> <span class='muted' style='font-size:11px'>初入江湖尚无宿敌盯梢，去留从心</span></div>";

        return "<div class='destiny-card'>" +
          "<div class='dest-head'>" +
          "<div><span class='dest-seal'>" + esc(c.origin) + "</span> <strong class='taiwu-serif' style='font-size:15px'>" + nameDisp + "</strong> <span class='muted'>(" + esc(c.gender) + "·16岁)</span></div>" +
          "<span class='tag tag-gold'>立场·" + esc(c.stance) + "</span></div>" +
          "<div class='dest-omen'>【" + esc(c.seal) + "】" + esc(c.omen) + "</div>" +
          "<div class='dest-apt'>" +
          "<div>· " + esc(c.remarks.line1) + "</div>" +
          "<div>· " + esc(c.remarks.line2) + " ｜ 落脚：<span class='blue'>" + esc(c.locLabel) + "</span> · 盘缠 <span class='gold'>" + LS.State.fmtWen(c.wen) + "</span></div>" +
          "<div class='dest-attrs'>" + attrLine + "</div></div>" +
          "<div class='dest-edge'><div class='green'><strong>▲ 入世底牌：</strong>" + esc(c.boonDesc) + "</div>" +
          "<div class='red' style='margin-top:4px'><strong>▼ 双刃代价：</strong>" + esc(c.baneDesc) + "</div></div>" +
          "<div class='dest-ties'>" + allyHtml + rivalHtml + "</div>" +
          "<button class='btn btn-gold dest-confirm-btn' onclick='LS.UI.confirmDestinyChoice(" + idx + ")'>以此命入世 ▸</button>" +
          "</div>";
      }).join("");

      var body =
        "<div class='destiny-toolbar'>" +
        "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>当世 <strong class='gold'>" + ((s && s.npcs) ? s.npcs.length : 320) + " 名</strong>具名活人与 <strong class='gold'>" + ((s && s.industries) ? s.industries.length : 27) + " 处</strong>百业字号已推演就位。择一张水墨命帖，以对等社会身份与真实活人恩怨踏入河洛：</div>" +
        "<div class='btn-grid' style='margin-bottom:6px'>" + origChips + "</div>" +
        "<div style='display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px'>" +
        "<div style='display:flex;align-items:center;gap:5px;flex-wrap:wrap'>" + genderBtns +
        "<input id='inp-destiny-name' class='coord-mini-inp' style='width:108px;text-align:left;padding:4px 8px' placeholder='自定姓名(可留空)' value='" + esc(this._destinyCustomName || "") + "' oninput='LS.UI.onDestinyNameInput(this.value)' />" +
        "<button class='btn btn-sm' onclick='LS.UI.rollRandomDestinyName()'>🎲 起名</button></div>" +
        "<button class='btn btn-sm btn-gold' onclick='LS.UI.rerollDestinyCards()'>↻ 重起命盘 (换三张)</button>" +
        "</div></div>" +
        "<div class='destiny-grid'>" + cardsHtml + "</div>";

      var title = (isReincarnate || gen > 1)
        ? ("《乱世命册》· 第 " + gen + " 世新血入世择命")
        : "《乱世命册》· 第 1 世同权开局命帖三选一";
      this.openModal(title, body);
      var box = document.querySelector("#modal-overlay .modal-box");
      if (box) box.classList.add("modal-wide");
    }
  });
})(window.LS = window.LS || {});
