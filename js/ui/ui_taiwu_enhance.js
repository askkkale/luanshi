/* ============================================================================
 * 《乱世》EA v2.1.5_5 太吾风 UI 增强层 (js/ui/ui_taiwu_enhance.js)
 * 无侵入式增强（严守半透明黑盒与非全知迷雾铁律）：
 * 1. 暖玄墨 / 古宣纸双主题实时切换（电脑顶栏一键切 + 手机/电脑【系统设置】卡片切换）
 * 2. 完整 13×13 (X,Y ∈ [-6,6]) × 五层 (Z ∈ [-2,+2]) 洛州界水墨迷雾舆图：
 *    - 自动跟随玩家当前 Z 层，真实渲染山水官道边塞地貌
 *    - 严禁透视异地活人数与未探明地下秘坛（仅显示通衢地标、本门/亲历手札点、近20日眼线行踪与可见遗冢）
 *    - 点击任意可达格子直接触发智能路引（抵达自动暂停）
 * 3. 移动端三段式悬浮时钟胶囊（▶启程/❚❚倍速 | +1日 | 志向▾），实时联动 setIntent
 * ============================================================================ */
(function (LS) {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") return;

  var THEME_KEY = "luanshi_taiwu_theme";
  var mapViewZ = null;
  var lastTrackedPlayerZ = null;

  function escHtml(str) {
    return String(str === undefined || str === null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeGetTheme() {
    try { return localStorage.getItem(THEME_KEY) || "ink"; } catch (e) { return "ink"; }
  }

  function safeSetTheme(t) {
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
  }

  function syncThemeButtons(t) {
    var btn = document.getElementById("btn-taiwu-theme");
    if (btn) btn.textContent = (t === "ink") ? "宣纸" : "玄墨";
    var inkBtn = document.getElementById("taiwu-sys-theme-ink");
    var paperBtn = document.getElementById("taiwu-sys-theme-paper");
    if (inkBtn) inkBtn.classList.toggle("active", t === "ink");
    if (paperBtn) paperBtn.classList.toggle("active", t === "paper");
  }

  function applyTheme(theme) {
    var t = (theme === "paper") ? "paper" : "ink";
    document.documentElement.setAttribute("data-theme", t);
    document.documentElement.setAttribute("data-taiwu-ui", "1");
    safeSetTheme(t);
    syncThemeButtons(t);
  }

  function toast(msg) {
    var stack = document.getElementById("taiwu-toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "taiwu-toast-stack";
      stack.className = "taiwu-toast-stack";
      document.body.appendChild(stack);
    }
    var el = document.createElement("div");
    el.className = "taiwu-toast";
    el.textContent = String(msg || "");
    stack.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 2200);
  }

  function buildLiveLuozhouSvg(s, p, viewZ) {
    var cols = 13, rows = 13;
    var W = 390, H = 318, padX = 8, padY = 8;
    var cw = (W - padX * 2) / cols;
    var ch = (H - padY * 2) / rows;
    function cx(x) { return padX + (x + 6) * cw + cw / 2; }
    function cy(y) { return padY + (6 - y) * ch + ch / 2; }

    var curPZ = p.z || 0;
    var landmarks = (LS.Data && LS.Data.LANDMARKS) ? LS.Data.LANDMARKS : {};
    var pubWayByCoord = {};
    var pubWays = (LS.Data && Array.isArray(LS.Data.PUBLIC_WAYPOINTS)) ? LS.Data.PUBLIC_WAYPOINTS : [];
    for (var wi = 0; wi < pubWays.length; wi++) {
      var pw = pubWays[wi];
      if (!pw) continue;
      pubWayByCoord[pw.x + "," + pw.y + "," + (pw.z || 0)] = pw;
    }

    // 1. 整理玩家个人亲历坐标手札 (p.mapNotes)
    var notesMap = {};
    var myNotes = Array.isArray(p.mapNotes) ? p.mapNotes : [];
    for (var mi = 0; mi < myNotes.length; mi++) {
      var mn = myNotes[mi];
      if (!mn) continue;
      var mk = mn.x + "," + mn.y + "," + (mn.z || 0);
      if (!notesMap[mk] || (notesMap[mk].depleted && !mn.depleted)) {
        notesMap[mk] = mn;
      }
    }

    // 2. 整理近 20 日内飞鸽/茶肆眼线查明的人物落脚点 (p.intelLocs)
    var intelMap = {};
    if (p.intelLocs && typeof p.intelLocs === "object") {
      var iks = Object.keys(p.intelLocs);
      for (var ii = 0; ii < iks.length; ii++) {
        var tid = iks[ii];
        var il = p.intelLocs[tid];
        if (!il || (s.tick - (il.tick || 0)) > 20) continue;
        var tn = (LS.State && LS.State.findActor) ? LS.State.findActor(tid) : null;
        if (!tn || !tn.alive) continue;
        var ik = il.x + "," + il.y + "," + (il.z || 0);
        if (!intelMap[ik]) intelMap[ik] = [];
        intelMap[ik].push(tn.name);
      }
    }

    // 3. 整理势力驻地（严守迷雾规则：Z < 0 的界青门/血吼教等地下秘坛仅在本人所属、亲临同格或已记入手札时显露）
    var facByCoord = {};
    var factions = (s && s.factions) ? s.factions : [];
    for (var fi = 0; fi < factions.length; fi++) {
      var f = factions[fi];
      if (!f) continue;
      var fz = f.z || 0;
      var fk = f.x + "," + f.y + "," + fz;
      var isKnownFac = (fz >= 0) || (p.factionId === f.id) || (p.x === f.x && p.y === f.y && curPZ === fz) || !!notesMap[fk];
      if (isKnownFac) {
        facByCoord[fk] = f;
      }
    }

    // 4. 整理玩家可见遗冢（前世自身遗冢、手札记录点、或当前同层周边 5×5 目视范围内未掘遗冢）
    var graveByCoord = {};
    var graves = (s && s.graves) ? s.graves : [];
    for (var gi = 0; gi < graves.length; gi++) {
      var g = graves[gi];
      if (!g || g.looted) continue;
      var gz = g.z || 0;
      if (gz !== viewZ) continue;
      var gk = g.x + "," + g.y + "," + gz;
      var nearSight = (viewZ === curPZ && Math.abs(g.x - p.x) <= 2 && Math.abs(g.y - p.y) <= 2);
      if (g.isPlayerGen || nearSight || !!notesMap[gk]) {
        if (!graveByCoord[gk] || g.isPlayerGen) graveByCoord[gk] = g;
      }
    }

    // 5. 仅统计玩家当前所在格的同格活人数（过滤州狱在押囚犯，严禁透视全图异地人数）
    var herePeers = 0;
    var npcs = (s && s.npcs) ? s.npcs : [];
    for (var ni = 0; ni < npcs.length; ni++) {
      var n = npcs[ni];
      if (n && n.alive && !n.prison && n.x === p.x && n.y === p.y && (n.z || 0) === curPZ) {
        herePeers++;
      }
    }

    var out = [];
    // 地表 Z=0 绘制通衢商道虚线
    if (viewZ === 0) {
      var links = [[[0, 0], [2, 0]], [[2, 0], [4, 3]], [[2, 0], [3, -3]], [[0, 0], [-4, 4]], [[0, 0], [1, 2]], [[0, 0], [-3, 1]]];
      for (var li = 0; li < links.length; li++) {
        out.push(
          '<line x1="' + cx(links[li][0][0]).toFixed(1) + '" y1="' + cy(links[li][0][1]).toFixed(1) +
          '" x2="' + cx(links[li][1][0]).toFixed(1) + '" y2="' + cy(links[li][1][1]).toFixed(1) +
          '" stroke="var(--map-road)" stroke-width="1.3" stroke-dasharray="3 2.5"/>'
        );
      }
    }

    for (var gy = 6; gy >= -6; gy--) {
      for (var gx = -6; gx <= 6; gx++) {
        var px = padX + (gx + 6) * cw;
        var py = padY + (6 - gy) * ch;
        var key2 = gx + "," + gy;
        var key3 = gx + "," + gy + "," + viewZ;
        var surfT = (LS.World && LS.World.getTerrainAt) ? LS.World.getTerrainAt(gx, gy, 0) : { id: "wild", name: "荒野", zMin: 0, zMax: 0, zNames: {} };
        var tileT = (viewZ === 0) ? surfT : ((LS.World && LS.World.getTerrainAt) ? LS.World.getTerrainAt(gx, gy, viewZ) : surfT);
        var lm = (viewZ === 0) ? landmarks[key2] : null;
        var fac = facByCoord[key3] || null;
        var pubWay = (!lm && !fac) ? (pubWayByCoord[key3] || null) : null;
        var note = notesMap[key3] || null;
        var intelNames = intelMap[key3] || null;
        var grave = graveByCoord[key3] || null;
        var isP = (p.x === gx && p.y === gy && curPZ === viewZ);
        var isDest = !!(p.autoDest && p.autoDest.x === gx && p.autoDest.y === gy && (p.autoDest.z || 0) === viewZ);
        var dis = (viewZ === 0 && LS.World && LS.World.getDisasterAt) ? LS.World.getDisasterAt(gx, gy) : null;

        var surfMin = surfT.zMin !== undefined ? surfT.zMin : 0;
        var surfMax = surfT.zMax !== undefined ? surfT.zMax : 0;
        var localUnlocked = false;
        if (viewZ !== 0 && p.x === gx && p.y === gy && LS.World && LS.World.getSparseNode) {
          var lnd = LS.World.getSparseNode(gx, gy, viewZ, false);
          localUnlocked = !!(lnd && (lnd.unlockedZ || lnd.resource));
        }
        var reachable = (viewZ === 0) || (viewZ >= surfMin && viewZ <= surfMax) || isP || isDest || !!fac || !!pubWay || !!note || !!intelNames || !!grave || localUnlocked;

        var fill = "transparent";
        if (!reachable) {
          fill = "var(--map-fog)";
        } else if (lm && lm.isMarketHub) {
          fill = "var(--red-bg)";
        } else if (fac || pubWay) {
          fill = "var(--green-bg)";
        } else if (lm) {
          fill = "var(--gold-bg)";
        } else if (tileT.id === "water") {
          fill = "var(--map-water)";
        } else if (tileT.id === "mountain") {
          fill = "var(--map-mountain)";
        } else if (tileT.id === "road") {
          fill = "var(--map-road-fill)";
        } else if (tileT.id === "border") {
          fill = "var(--map-border-fill)";
        }

        var shortText = "";
        var fullName = "";
        if (lm) {
          fullName = lm.name;
          shortText = lm.name.slice(0, 2);
        } else if (fac) {
          fullName = fac.name.split("·")[0];
          shortText = fullName.slice(0, 2);
        } else if (pubWay) {
          fullName = pubWay.name;
          shortText = (pubWay.name === "武当山麓") ? "武麓" : pubWay.name.slice(0, 2);
        } else if (note) {
          fullName = note.label;
          shortText = note.label.slice(0, 2);
        } else {
          fullName = (tileT.zNames && tileT.zNames[String(viewZ)]) ? tileT.zNames[String(viewZ)] : tileT.name;
        }

        var tipParts = [fullName + " (" + gx + "," + gy + "," + viewZ + ")"];
        if (!reachable) tipParts.push("此层地貌未通或尚未勘破");
        if (pubWay && pubWay.spec) tipParts.push(pubWay.spec);
        if (dis) tipParts.push("灾情：" + dis.name);
        if (note) tipParts.push("手札：" + note.label + (note.depleted ? "(已枯竭)" : (note.stock ? "(余" + note.stock + ")" : "")));
        if (grave) tipParts.push((grave.isDungeon ? "古墓：" : "遗冢：") + grave.name + "之墓");
        if (intelNames) tipParts.push("行踪：" + intelNames.slice(0, 3).join("、"));
        if (isP) tipParts.push("你在此处 · 同格众生 " + herePeers + " 人");

        var clickLabel = (lm ? lm.name : (fac ? fullName : (pubWay ? pubWay.name : (note ? note.label : fullName)))).replace(/['"\\]/g, "");
        var strokeCol = isP ? "var(--gold)" : (isDest ? "var(--gold)" : "var(--map-grid)");
        var strokeW = isP ? "1.8" : (isDest ? "1.4" : "0.8");
        var opAttr = reachable ? "" : ' opacity="0.34"';

        out.push('<g class="taiwu-tile"' + opAttr + ' onclick="LS.UI.taiwuMapClick(' + gx + ',' + gy + ',' + viewZ + ',\'' + escHtml(clickLabel) + '\')">');
        out.push('<title>' + escHtml(tipParts.join(" ｜ ")) + '</title>');
        out.push(
          '<rect class="taiwu-cell-bg" x="' + (px + 0.9).toFixed(1) + '" y="' + (py + 0.9).toFixed(1) +
          '" width="' + (cw - 1.8).toFixed(1) + '" height="' + (ch - 1.8).toFixed(1) +
          '" rx="3" fill="' + fill + '" stroke="' + strokeCol + '" stroke-width="' + strokeW + '"' +
          (isDest && !isP ? ' stroke-dasharray="2.5 2"' : "") + '/>'
        );

        var midX = cx(gx);
        var midY = cy(gy);

        // 地标 / 门派 / 山麓路引 / 手札 / 遗冢印记
        if (lm && lm.isMarketHub) {
          out.push('<rect x="' + (midX - 3.2).toFixed(1) + '" y="' + (midY - 7.8).toFixed(1) + '" width="6.4" height="6.4" rx="1.3" fill="var(--red)"/>');
        } else if (fac) {
          out.push('<rect x="' + (midX - 3.1).toFixed(1) + '" y="' + (midY - 7.8).toFixed(1) + '" width="6.2" height="6.2" rx="1.3" fill="var(--green)"/>');
        } else if (pubWay) {
          out.push('<rect x="' + (midX - 3.0).toFixed(1) + '" y="' + (midY - 7.7).toFixed(1) + '" width="6.0" height="6.0" rx="1.3" fill="none" stroke="var(--green)" stroke-width="1.35"/>');
        } else if (note) {
          out.push('<circle cx="' + midX.toFixed(1) + '" cy="' + (midY - 4.5).toFixed(1) + '" r="2.6" fill="' + (note.depleted ? "var(--muted)" : "var(--blue)") + '"/>');
        } else if (grave) {
          out.push('<rect x="' + (midX - 2.3).toFixed(1) + '" y="' + (midY - 5.2).toFixed(1) + '" width="4.6" height="5.6" rx="1.2" fill="var(--purple)"/>');
        }

        if (shortText && reachable) {
          out.push(
            '<text x="' + midX.toFixed(1) + '" y="' + (midY + 7.2).toFixed(1) +
            '" text-anchor="middle" font-size="7.1" fill="var(--text)" class="taiwu-serif">' +
            escHtml(shortText) + '</text>'
          );
        }

        // 角标：右上灾情红点、左上眼线行踪金点、左下附加手札蓝点
        if (dis) {
          out.push('<circle cx="' + (px + cw - 3.8).toFixed(1) + '" cy="' + (py + 3.8).toFixed(1) + '" r="2.0" fill="var(--red)"/>');
        }
        if (intelNames) {
          out.push('<circle cx="' + (px + 3.8).toFixed(1) + '" cy="' + (py + 3.8).toFixed(1) + '" r="2.0" fill="var(--gold)"/>');
        }
        if ((lm || fac || pubWay) && note && !note.depleted) {
          out.push('<circle cx="' + (px + 3.8).toFixed(1) + '" cy="' + (py + ch - 3.8).toFixed(1) + '" r="1.9" fill="var(--blue)"/>');
        }

        if (isP) {
          out.push('<circle cx="' + midX.toFixed(1) + '" cy="' + (midY - 4.2).toFixed(1) + '" r="4.9" fill="none" stroke="var(--gold)" stroke-width="1.4"/>');
          out.push('<circle cx="' + midX.toFixed(1) + '" cy="' + (midY - 4.2).toFixed(1) + '" r="2.3" fill="var(--gold)"/>');
        }
        out.push('</g>');
      }
    }

    var zTabs = [
      { z: -2, label: "深渊-2" },
      { z: -1, label: "暗渠-1" },
      { z: 0,  label: "地表0" },
      { z: 1,  label: "峭壁+1" },
      { z: 2,  label: "绝顶+2" }
    ].map(function (zt) {
      var act = (viewZ === zt.z) ? " active" : "";
      var hereDot = (curPZ === zt.z) ? "·" : "";
      return '<button class="taiwu-z-btn' + act + '" onclick="LS.UI.taiwuSetMapZ(' + zt.z + ')">' + hereDot + zt.label + '</button>';
    }).join("");

    return (
      '<div class="taiwu-map-card">' +
        '<div class="taiwu-map-head">' +
          '<span class="taiwu-map-title">洛州界水墨舆图 (13×13)</span>' +
          '<div class="taiwu-z-bar">' + zTabs + '</div>' +
        '</div>' +
        '<div class="taiwu-map-canvas">' +
          '<svg class="taiwu-map-svg" viewBox="0 0 ' + W + ' ' + H + '">' + out.join("") + '</svg>' +
        '</div>' +
        '<div class="taiwu-map-foot">' +
          '<span>红印:商埠 · 青印:山门/山麓 · 蓝点:手札 · 紫碑:遗冢 · 金环:你</span>' +
          '<span>点格自动路引(抵达即停)</span>' +
        '</div>' +
      '</div>'
    );
  }

  function syncMobileFab() {
    var s = LS.State && LS.State.current;
    var p = s && s.player;
    var playBtn = document.getElementById("taiwu-fab-play");
    var stepBtn = document.getElementById("taiwu-fab-step");
    var moreBtn = document.getElementById("taiwu-fab-more");
    if (!playBtn || !moreBtn || !s || !p) return;
    if (!p.alive) {
      playBtn.textContent = "已命陨";
      playBtn.disabled = true;
      if (stepBtn) stepBtn.disabled = true;
    } else {
      playBtn.disabled = false;
      if (stepBtn) stepBtn.disabled = false;
      var spLabel = s.speed >= 9 ? "极速" : (s.speed + "x");
      playBtn.textContent = (s.speed > 0) ? ("❚❚ " + spLabel) : "▶ 启程";
    }
    var intentObj = (LS.Data && LS.Data.INTENTS) ? LS.Data.INTENTS.filter(function (x) { return x.id === p.intent; })[0] : null;
    var iName = intentObj ? intentObj.name : "志向";
    moreBtn.textContent = iName + (document.body.classList.contains("taiwu-clock-expanded") ? " ▴" : " ▾");
  }

  function injectChrome() {
    // 1. 品牌朱砂印章
    var brand = document.querySelector(".topbar .brand");
    if (brand && !brand.querySelector(".brand-seal")) {
      var seal = document.createElement("span");
      seal.className = "brand-seal";
      seal.textContent = "乱";
      brand.insertBefore(seal, brand.firstChild);
    }

    // 2. 桌面端顶部双主题一键切换按钮（移动端收归【⚙ 系统】设置弹窗，留足顶栏时间横幅宽度）
    var actions = document.querySelector(".topbar .top-actions");
    if (actions && !document.getElementById("btn-taiwu-theme")) {
      var tBtn = document.createElement("button");
      tBtn.id = "btn-taiwu-theme";
      tBtn.className = "btn btn-gold desktop-only";
      tBtn.title = "一键切换暖玄墨 / 古宣纸主题";
      tBtn.addEventListener("click", function () {
        var cur = document.documentElement.getAttribute("data-theme") || "ink";
        var next = (cur === "ink") ? "paper" : "ink";
        if (LS.UI && LS.UI.setTaiwuTheme) LS.UI.setTaiwuTheme(next);
      });
      actions.insertBefore(tBtn, actions.firstChild);
    }

    // 3. 移动端右下角三段式悬浮时钟与志向胶囊（启停 | +1日 | 志向▾）
    if (!document.getElementById("taiwu-mobile-fab")) {
      var fab = document.createElement("div");
      fab.id = "taiwu-mobile-fab";
      fab.className = "taiwu-mobile-fab";
      fab.innerHTML =
        '<button id="taiwu-fab-play" class="taiwu-fab-play">▶ 启程</button>' +
        '<button id="taiwu-fab-step" class="taiwu-fab-step" title="单步推进1日">+1日</button>' +
        '<button id="taiwu-fab-more" class="taiwu-fab-more">志向 ▾</button>';
      document.body.appendChild(fab);

      document.getElementById("taiwu-fab-play").addEventListener("click", function () {
        var s = LS.State && LS.State.current;
        if (!s || !s.player || !s.player.alive || !LS.World) return;
        LS.World.setSpeed(s.speed > 0 ? 0 : 1);
        syncMobileFab();
      });
      document.getElementById("taiwu-fab-step").addEventListener("click", function () {
        var s = LS.State && LS.State.current;
        if (!s || !s.player || !s.player.alive || !LS.World) return;
        if (LS.UI) LS.UI.pointerDown = false;
        LS.World.stepDay(false);
        syncMobileFab();
      });
      document.getElementById("taiwu-fab-more").addEventListener("click", function () {
        document.body.classList.toggle("taiwu-clock-expanded");
        syncMobileFab();
      });
    }

    applyTheme(safeGetTheme());
  }

  // 无侵入挂钩 LS.UI
  if (LS.UI) {
    LS.UI.toast = toast;
    LS.UI.setTaiwuTheme = function (theme) {
      var next = (theme === "paper") ? "paper" : "ink";
      applyTheme(next);
      toast(next === "paper" ? "已切换为「古宣纸」书卷主题" : "已切换为「暖玄墨」夜读主题");
    };

    LS.UI.taiwuSetMapZ = function (z) {
      mapViewZ = Number(z) || 0;
      var s = LS.State && LS.State.current;
      if (s && s.player && LS.UI.renderMapPane) LS.UI.renderMapPane(s, s.player);
    };

    LS.UI.taiwuMapClick = function (x, y, z, label) {
      var s = LS.State && LS.State.current;
      var p = s && s.player;
      if (!p) return;
      if (!p.alive) {
        toast("本世已命陨，请先展读《本纪》或接管轮回");
        return;
      }
      if (p.prison || p.cangue || (p.cangueDays || 0) > 0) {
        toast("身在囹圄或项戴木枷，寸步难行");
        return;
      }
      if (p.x === x && p.y === y && (p.z || 0) === z) {
        toast("你正身处 " + label);
        return;
      }
      if (LS.UI.navToCoord) {
        LS.UI.navToCoord(x, y, z, label);
        toast("路引启程：前往 " + label + "（抵达自动暂停）");
      }
    };

    var origInit = LS.UI.init;
    LS.UI.init = function () {
      injectChrome();
      var res = origInit.apply(this, arguments);
      syncMobileFab();
      return res;
    };

    var origRenderMapPane = LS.UI.renderMapPane;
    LS.UI.renderMapPane = function (s, p) {
      var res = origRenderMapPane.apply(this, arguments);
      var pane = document.getElementById("right-map");
      if (pane && s && p) {
        var curPZ = p.z || 0;
        if (lastTrackedPlayerZ === null || curPZ !== lastTrackedPlayerZ) {
          mapViewZ = curPZ;
          lastTrackedPlayerZ = curPZ;
        }
        var vz = (mapViewZ === null) ? curPZ : mapViewZ;
        var svgHtml = buildLiveLuozhouSvg(s, p, vz);
        var holder = pane.querySelector(".taiwu-map-holder");
        if (!holder) {
          holder = document.createElement("div");
          holder.className = "taiwu-map-holder";
          pane.insertBefore(holder, pane.firstChild);
        }
        holder.innerHTML = svgHtml;
      }
      return res;
    };

    var origRenderAll = LS.UI.renderAll;
    LS.UI.renderAll = function () {
      var res = origRenderAll.apply(this, arguments);
      syncMobileFab();
      return res;
    };

    var origUpdateSpeed = LS.UI.updateSpeedButtons;
    LS.UI.updateSpeedButtons = function () {
      var res = origUpdateSpeed.apply(this, arguments);
      syncMobileFab();
      return res;
    };

    if (typeof LS.UI.setIntent === "function") {
      var origSetIntent = LS.UI.setIntent;
      LS.UI.setIntent = function () {
        var res = origSetIntent.apply(this, arguments);
        syncMobileFab();
        return res;
      };
    }

    if (typeof LS.UI.setMobileScreen === "function") {
      var origSetMobileScreen = LS.UI.setMobileScreen;
      LS.UI.setMobileScreen = function () {
        document.body.classList.remove("taiwu-clock-expanded");
        var res = origSetMobileScreen.apply(this, arguments);
        syncMobileFab();
        return res;
      };
    }

    if (typeof LS.UI.openSaveModal === "function") {
      var origOpenSaveModal = LS.UI.openSaveModal;
      LS.UI.openSaveModal = function () {
        var res = origOpenSaveModal.apply(this, arguments);
        var mBody = document.getElementById("modal-body");
        if (mBody && !document.getElementById("taiwu-sys-theme-card")) {
          var curT = document.documentElement.getAttribute("data-theme") || "ink";
          var card = document.createElement("div");
          card.id = "taiwu-sys-theme-card";
          card.className = "card";
          card.innerHTML =
            '<div class="card-title"><span>界面墨色书卷主题</span><span class="tag tag-gold">双端记忆</span></div>' +
            '<div class="btn-grid">' +
            '<button id="taiwu-sys-theme-ink" class="btn ' + (curT === "ink" ? "active" : "") + '" onclick="LS.UI.setTaiwuTheme(\'ink\')">暖玄墨 (夜读沉静)</button>' +
            '<button id="taiwu-sys-theme-paper" class="btn ' + (curT === "paper" ? "active" : "") + '" onclick="LS.UI.setTaiwuTheme(\'paper\')">古宣纸 (日间书卷)</button>' +
            '</div>';
          mBody.insertBefore(card, mBody.firstChild);
        }
        return res;
      };
    }
  }
})(window.LS = window.LS || {});
