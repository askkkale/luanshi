/* ============================================================================
 * 《乱世》EA v2.1.6 水墨迷雾舆图与双主题增强层 (js/ui/ui_taiwu_enhance.js)
 * 严守半透明黑盒与非全知迷雾铁律：
 * 1. 暖玄墨 / 古宣纸双主题实时切换（电脑顶栏一键切 + 手机/电脑【系统设置】卡片切换）
 * 2. 去坟头纯净水墨迷雾舆图（桌面 13×13 全览 / 手机支持 7×7 放大与 13×13 切换）：
 *    - 彻底移除大地图紫色墓碑图标与「某某冢」字样，避免多世叠坟污染视野
 *    - 严禁透视异地活人数与未探明地下秘坛（仅显示通衢商埠、本门/公开山门山麓、亲历手札与近20日眼线行踪）
 *    - 手机端采用「点格先看底部详情条 → 点确认按钮（或连点同格）再启程」防误触交互
 * ============================================================================ */
(function (LS) {
  "use strict";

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

  function escJsStr(str) {
    return LS.UI && LS.UI.escJsArg ? LS.UI.escJsArg(str) : escHtml(str);
  }

  function safeGetTheme() {
    try { return localStorage.getItem(THEME_KEY) || "ink"; } catch (e) { return "ink"; }
  }

  function safeSetTheme(t) {
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
  }

  function syncThemeButtons(t) {
    if (typeof document === "undefined") return;
    var btn = document.getElementById("btn-taiwu-theme");
    if (btn) btn.textContent = (t === "ink") ? "宣纸" : "玄墨";
    var inkBtn = document.getElementById("taiwu-sys-theme-ink");
    var paperBtn = document.getElementById("taiwu-sys-theme-paper");
    if (inkBtn) inkBtn.classList.toggle("active", t === "ink");
    if (paperBtn) paperBtn.classList.toggle("active", t === "paper");
  }

  function applyTheme(theme) {
    if (typeof document === "undefined" || !document.documentElement) return;
    var t = (theme === "paper") ? "paper" : "ink";
    document.documentElement.setAttribute("data-theme", t);
    document.documentElement.setAttribute("data-taiwu-ui", "1");
    safeSetTheme(t);
    syncThemeButtons(t);
  }

  function toast(msg) {
    if (typeof document === "undefined" || !document.body) return;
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

  function buildLiveLuozhouSvg(s, p, viewZ, opts) {
    var o = opts || {};
    var isZoom7 = !!(o.mobile && o.zoom7);
    var minX = -6, maxX = 6, minY = -6, maxY = 6;
    if (isZoom7) {
      var cx0 = LS.State.clamp(p.x || 0, -3, 3);
      var cy0 = LS.State.clamp(p.y || 0, -3, 3);
      minX = cx0 - 3; maxX = cx0 + 3;
      minY = cy0 - 3; maxY = cy0 + 3;
    }
    var cols = maxX - minX + 1;
    var rows = maxY - minY + 1;
    var W = isZoom7 ? 380 : 520;
    var H = isZoom7 ? 336 : 396;
    var padX = 8, padY = 8;
    var cw = (W - padX * 2) / cols;
    var ch = (H - padY * 2) / rows;
    function cx(x) { return padX + (x - minX) * cw + cw / 2; }
    function cy(y) { return padY + (maxY - y) * ch + ch / 2; }

    var curPZ = p.z || 0;
    var landmarks = (LS.Data && LS.Data.LANDMARKS) ? LS.Data.LANDMARKS : {};
    var pubWayByCoord = {};
    var pubWays = (LS.Data && Array.isArray(LS.Data.PUBLIC_WAYPOINTS)) ? LS.Data.PUBLIC_WAYPOINTS : [];
    for (var wi = 0; wi < pubWays.length; wi++) {
      var pw = pubWays[wi];
      if (!pw) continue;
      pubWayByCoord[pw.x + "," + pw.y + "," + (pw.z || 0)] = pw;
    }

    // 1. 玩家个人亲历坐标手札 (p.mapNotes)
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

    // 2. 近 20 日内飞鸽/茶肆眼线查明的人物落脚点 (p.intelLocs)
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

    // 3. 势力驻地（严守迷雾规则：Z < 0 地下秘坛仅在本人所属、亲临同格或已记入手札时显露）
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

    // 4. 仅统计玩家当前所在格的同格活人数（严禁透视异地人数）
    var herePeers = 0;
    var npcs = (s && s.npcs) ? s.npcs : [];
    for (var ni = 0; ni < npcs.length; ni++) {
      var n = npcs[ni];
      if (n && n.alive && !n.prison && n.x === p.x && n.y === p.y && (n.z || 0) === curPZ) {
        herePeers++;
      }
    }

    var selCell = (LS.UI && LS.UI.selectedMapCell && LS.UI.selectedMapCell.z === viewZ) ? LS.UI.selectedMapCell : null;
    var out = [];
    out.push('<defs><clipPath id="luozhou-map-clip"><rect x="' + padX + '" y="' + padY + '" width="' + (W - padX * 2) + '" height="' + (H - padY * 2) + '" rx="4"/></clipPath></defs>');

    // 地表 Z=0 绘制通衢商道虚线（裁剪于当前视窗内）
    if (viewZ === 0) {
      var links = [[[0, 0], [2, 0]], [[2, 0], [4, 3]], [[2, 0], [3, -3]], [[0, 0], [-4, 4]], [[0, 0], [1, 2]], [[0, 0], [-3, 1]]];
      out.push('<g clip-path="url(#luozhou-map-clip)">');
      for (var li = 0; li < links.length; li++) {
        out.push(
          '<line x1="' + cx(links[li][0][0]).toFixed(1) + '" y1="' + cy(links[li][0][1]).toFixed(1) +
          '" x2="' + cx(links[li][1][0]).toFixed(1) + '" y2="' + cy(links[li][1][1]).toFixed(1) +
          '" stroke="var(--map-road)" stroke-width="1.4" stroke-dasharray="3.5 2.5"/>'
        );
      }
      out.push('</g>');
    }

    var fontSz = isZoom7 ? "10.2" : "8.6";
    var sealHalf = isZoom7 ? 4.4 : 3.5;

    for (var gy = maxY; gy >= minY; gy--) {
      for (var gx = minX; gx <= maxX; gx++) {
        var px = padX + (gx - minX) * cw;
        var py = padY + (maxY - gy) * ch;
        var key2 = gx + "," + gy;
        var key3 = gx + "," + gy + "," + viewZ;
        var surfT = (LS.World && LS.World.getTerrainAt) ? LS.World.getTerrainAt(gx, gy, 0) : { id: "wild", name: "荒野", zMin: 0, zMax: 0, zNames: {} };
        var tileT = (viewZ === 0) ? surfT : ((LS.World && LS.World.getTerrainAt) ? LS.World.getTerrainAt(gx, gy, viewZ) : surfT);
        var lm = (viewZ === 0) ? landmarks[key2] : null;
        var fac = facByCoord[key3] || null;
        var pubWay = (!lm && !fac) ? (pubWayByCoord[key3] || null) : null;
        var note = notesMap[key3] || null;
        var intelNames = intelMap[key3] || null;
        var isP = (p.x === gx && p.y === gy && curPZ === viewZ);
        var isDest = !!(p.autoDest && p.autoDest.x === gx && p.autoDest.y === gy && (p.autoDest.z || 0) === viewZ);
        var isSel = !!(selCell && selCell.x === gx && selCell.y === gy);
        var dis = (viewZ === 0 && LS.World && LS.World.getDisasterAt) ? LS.World.getDisasterAt(gx, gy) : null;

        var surfMin = surfT.zMin !== undefined ? surfT.zMin : 0;
        var surfMax = surfT.zMax !== undefined ? surfT.zMax : 0;
        var localUnlocked = false;
        if (viewZ !== 0 && p.x === gx && p.y === gy && LS.World && LS.World.getSparseNode) {
          var lnd = LS.World.getSparseNode(gx, gy, viewZ, false);
          localUnlocked = !!(lnd && (lnd.unlockedZ || lnd.resource));
        }
        var reachable = (viewZ === 0) || (viewZ >= surfMin && viewZ <= surfMax) || isP || isDest || !!fac || !!pubWay || !!note || !!intelNames || localUnlocked;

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
        if (lm && pubWayByCoord[key3] && pubWayByCoord[key3].spec) tipParts.push(pubWayByCoord[key3].spec);
        else if (pubWay && pubWay.spec) tipParts.push(pubWay.spec);
        if (fac && lm) tipParts.push("驻有：" + fac.name);
        if (dis) tipParts.push("灾情：" + dis.name);
        if (note) tipParts.push("手札：" + note.label + (note.depleted ? "(已枯竭)" : (note.stock ? "(余" + note.stock + ")" : "")));
        if (intelNames) tipParts.push("行踪：" + intelNames.slice(0, 3).join("、"));
        if (isP) tipParts.push("你在此处 · 同格众生 " + herePeers + " 人");

        var clickLabel = (lm ? lm.name : (fac ? fullName : (pubWay ? pubWay.name : (note ? note.label : fullName)))).replace(/['"\\]/g, "");
        var tipJoined = tipParts.join(" ｜ ");
        var strokeCol = isP ? "var(--gold)" : (isSel ? "var(--blue)" : (isDest ? "var(--gold)" : "var(--map-grid)"));
        var strokeW = isP ? "2.0" : (isSel ? "1.9" : (isDest ? "1.5" : "0.85"));
        var opAttr = reachable ? "" : ' opacity="0.34"';

        out.push('<g class="taiwu-tile"' + opAttr + ' onclick="LS.UI.taiwuMapClick(' + gx + ',' + gy + ',' + viewZ + ',\'' + escJsStr(clickLabel) + '\',' + (reachable ? "true" : "false") + ',\'' + escJsStr(tipJoined) + '\')">');
        out.push('<title>' + escHtml(tipJoined) + '</title>');
        out.push(
          '<rect class="taiwu-cell-bg" x="' + (px + 1.0).toFixed(1) + '" y="' + (py + 1.0).toFixed(1) +
          '" width="' + (cw - 2.0).toFixed(1) + '" height="' + (ch - 2.0).toFixed(1) +
          '" rx="3.5" fill="' + fill + '" stroke="' + strokeCol + '" stroke-width="' + strokeW + '"' +
          (isDest && !isP ? ' stroke-dasharray="3 2"' : "") + '/>'
        );

        var midX = cx(gx);
        var midY = cy(gy);

        // 纯净战略印记（彻底移除坟头紫碑）
        if (lm && lm.isMarketHub) {
          out.push('<rect x="' + (midX - sealHalf).toFixed(1) + '" y="' + (midY - sealHalf * 2.35).toFixed(1) + '" width="' + (sealHalf * 2).toFixed(1) + '" height="' + (sealHalf * 2).toFixed(1) + '" rx="1.4" fill="var(--red)"/>');
          if (fac) {
            out.push('<rect x="' + (px + cw - 6.6).toFixed(1) + '" y="' + (py + ch - 6.6).toFixed(1) + '" width="4.2" height="4.2" rx="1" fill="var(--green)"/>');
          }
        } else if (fac) {
          out.push('<rect x="' + (midX - sealHalf).toFixed(1) + '" y="' + (midY - sealHalf * 2.35).toFixed(1) + '" width="' + (sealHalf * 2).toFixed(1) + '" height="' + (sealHalf * 2).toFixed(1) + '" rx="1.4" fill="var(--green)"/>');
        } else if (pubWay) {
          out.push('<rect x="' + (midX - sealHalf).toFixed(1) + '" y="' + (midY - sealHalf * 2.35).toFixed(1) + '" width="' + (sealHalf * 2).toFixed(1) + '" height="' + (sealHalf * 2).toFixed(1) + '" rx="1.4" fill="none" stroke="var(--green)" stroke-width="1.45"/>');
        } else if (note) {
          out.push('<circle cx="' + midX.toFixed(1) + '" cy="' + (midY - 5.2).toFixed(1) + '" r="2.9" fill="' + (note.depleted ? "var(--muted)" : "var(--blue)") + '"/>');
        }

        if (shortText && reachable) {
          out.push(
            '<text x="' + midX.toFixed(1) + '" y="' + (midY + (isZoom7 ? 9.2 : 8.0)).toFixed(1) +
            '" text-anchor="middle" font-size="' + fontSz + '" fill="var(--text)" class="taiwu-serif">' +
            escHtml(shortText) + '</text>'
          );
        }

        // 角标：右上灾情红点、左上眼线行踪金点、左下附加手札蓝点
        if (dis) {
          out.push('<circle cx="' + (px + cw - 4.2).toFixed(1) + '" cy="' + (py + 4.2).toFixed(1) + '" r="2.2" fill="var(--red)"/>');
        }
        if (intelNames) {
          out.push('<circle cx="' + (px + 4.2).toFixed(1) + '" cy="' + (py + 4.2).toFixed(1) + '" r="2.2" fill="var(--gold)"/>');
        }
        if ((lm || fac || pubWay) && note && !note.depleted) {
          out.push('<circle cx="' + (px + 4.2).toFixed(1) + '" cy="' + (py + ch - 4.2).toFixed(1) + '" r="2.0" fill="var(--blue)"/>');
        }

        if (isP) {
          out.push('<circle cx="' + midX.toFixed(1) + '" cy="' + (midY - 5.0).toFixed(1) + '" r="' + (sealHalf + 2.0).toFixed(1) + '" fill="none" stroke="var(--gold)" stroke-width="1.5"/>');
          out.push('<circle cx="' + midX.toFixed(1) + '" cy="' + (midY - 5.0).toFixed(1) + '" r="2.4" fill="var(--gold)"/>');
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

    var inspectHtml = "";
    if (o.mobile) {
      if (selCell) {
        var sHere = (p.x === selCell.x && p.y === selCell.y && curPZ === selCell.z);
        var sDist = LS.State.calcStepDistance ? LS.State.calcStepDistance(p.x, p.y, curPZ, selCell.x, selCell.y, selCell.z) : 1;
        inspectHtml =
          '<div class="taiwu-map-inspect">' +
          '<div class="tmi-info"><strong>' + escHtml(selCell.label) + ' (' + selCell.x + ',' + selCell.y + ',' + selCell.z + ')</strong>' +
          '<div class="muted" style="font-size:11px">' + escHtml(selCell.tip || "") + (sHere ? "" : (' ｜ 步程约 ' + sDist + ' 格')) + '</div></div>' +
          (sHere
            ? '<span class="tag tag-gold">当前所在</span>'
            : (selCell.reachable
              ? ('<button class="btn btn-sm btn-gold" onclick="LS.UI.navToCoord(' + selCell.x + ',' + selCell.y + ',' + selCell.z + ',\'' + escJsStr(selCell.label) + '\')">动身前往 ▸</button>')
              : '<span class="tag">未通迷雾</span>')) +
          '</div>';
      } else {
        inspectHtml = '<div class="taiwu-map-inspect muted" style="font-size:11.5px">轻点上方任意方格可预览地貌、灾情与步程，确认后再启程（连点两下同格直接出发）。</div>';
      }
    }

    return (
      '<div class="taiwu-map-card">' +
        '<div class="taiwu-map-head">' +
          '<span class="taiwu-map-title">' + (isZoom7 ? '周边 7×7 放大舆图' : '洛州全境 13×13 水墨舆图') + '</span>' +
          '<div class="taiwu-z-bar">' + zTabs + '</div>' +
        '</div>' +
        '<div class="taiwu-map-canvas">' +
          '<svg class="taiwu-map-svg" viewBox="0 0 ' + W + ' ' + H + '">' + out.join("") + '</svg>' +
        '</div>' +
        inspectHtml +
        '<div class="taiwu-map-foot">' +
          '<span>红印:五大商埠 · 实青:山门 · 空青:山麓路引 · 蓝点:手札 · 金环:你</span>' +
          '<span>' + (o.mobile ? '点格看详情 · 确认启程' : '点格自动路引(抵达即停)') + '</span>' +
        '</div>' +
      '</div>'
    );
  }

  if (LS.UI) {
    LS.UI.toast = toast;
    LS.UI.setTaiwuTheme = function (theme) {
      var next = (theme === "paper") ? "paper" : "ink";
      applyTheme(next);
      toast(next === "paper" ? "已切换为「古宣纸」书卷主题" : "已切换为「暖玄墨」夜读主题");
    };

    LS.UI.taiwuSetMapZ = function (z) {
      mapViewZ = Number(z) || 0;
      this.selectedMapCell = null;
      this.renderAll(true);
    };

    LS.UI.buildTaiwuSvgMapHtml = function (s, p, opts) {
      var curPZ = p.z || 0;
      if (lastTrackedPlayerZ === null || curPZ !== lastTrackedPlayerZ) {
        mapViewZ = curPZ;
        lastTrackedPlayerZ = curPZ;
      }
      var vz = (mapViewZ === null) ? curPZ : mapViewZ;
      return buildLiveLuozhouSvg(s, p, vz, opts);
    };

    LS.UI.taiwuMapClick = function (x, y, z, label, reachable, tipStr) {
      var s = LS.State && LS.State.current;
      var p = s && s.player;
      if (!p) return;
      if (!p.alive) {
        toast("本世已命陨，请先展读《本纪》或接管轮回");
        return;
      }
      if (this.isMobile && this.isMobile()) {
        var prev = this.selectedMapCell;
        var sameTap = prev && prev.x === x && prev.y === y && prev.z === z;
        this.selectedMapCell = { x: x, y: y, z: z, label: label, reachable: !!reachable, tip: tipStr || "" };
        if (!sameTap || !reachable) {
          this.renderAll(true);
          return;
        }
      }
      if (!reachable) {
        toast("该层级地貌未通或尚在迷雾之中");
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
      applyTheme(safeGetTheme());
      return origInit.apply(this, arguments);
    };

    if (typeof LS.UI.openSaveModal === "function") {
      var origOpenSaveModal = LS.UI.openSaveModal;
      LS.UI.openSaveModal = function () {
        var res = origOpenSaveModal.apply(this, arguments);
        if (typeof document !== "undefined") {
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
        }
        return res;
      };
    }
  }
})(window.LS = window.LS || {});
