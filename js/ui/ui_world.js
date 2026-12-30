(function (LS) {
  "use strict";

  LS.UI = LS.UI || {};

  function esc(str) { return LS.UI.esc(str); }
  function escJsArg(str) { return LS.UI.escJsArg(str); }

  LS.extend(LS.UI, {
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

    navToCoord: function (x, y, z, label) {
      this.selectedMapCell = null;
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

    // 同格荒冢碑林聚合匣（根治单地块叠 10~20 座坟时刷爆面板）
    toggleHereGraves: function () {
      this.gravesHereExpanded = !this.gravesHereExpanded;
      this.renderAll(true);
    },

    buildLocalSpecialAndGravesHtml: function (s, p) {
      var parts = [];
      var nd = LS.World.getSparseNode(p.x, p.y, p.z, false);
      if (nd && nd.resource && nd.resource.stock > 0) {
        parts.push(
          "<div class='card' style='border-color:var(--green)'>" +
          "<div class='card-title'><span class='green'>已勘破：" + esc(nd.resource.name) + "</span><span>余量 " + nd.resource.stock + "</span></div>" +
          "<button class='btn btn-gold btn-sm' onclick='LS.UI.doHarvest()'>立即开采 / 摸金 (+1日)</button></div>"
        );
      }

      if (p.x === 0 && p.y === 0 && p.z === 0) {
        var jailedAll = (LS.World.getJailedActors ? LS.World.getJailedActors() : []).filter(function (x) { return !x.isPlayer; });
        var corruptFlag = LS.World.isCorruptGovernor && LS.World.isCorruptGovernor();
        parts.push(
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
          "</div></div>"
        );
      }

      var gravesHere = (s.graves || []).filter(function (g) {
        if (g.looted || g.x !== p.x || g.y !== p.y) return false;
        if (g.z === p.z) return true;
        if (p.z === 0 && g.isDungeon && g.z === -1) {
          var subN = LS.World.getSparseNode(p.x, p.y, -1, false);
          return !!(subN && subN.unlockedZ);
        }
        return false;
      });

      if (gravesHere.length > 0) {
        var autoExpand = gravesHere.length <= 2 || !!this.gravesHereExpanded;
        var playerGenCnt = gravesHere.filter(function (g) { return !!g.isPlayerGen; }).length;
        var rowsHtml = autoExpand ? gravesHere.map(function (g) {
          var btnText = g.isDungeon
            ? (p.z === -1 ? ("探古墓 (" + (g.depth || 0) + "/3层)") : "潜入古墓 (Z=-1)")
            : "掘冢承遗";
          var btnAct = (g.isDungeon && p.z !== -1)
            ? "LS.World.movePlayer(0,0,-1)"
            : ("LS.UI.doDigGrave(\"" + g.id + "\")");
          return "<div class='list-row'>" +
            "<div><strong class='purple'>【" + esc(g.name) + "】之" + (g.isDungeon ? "古墓" : "冢") + "</strong> " +
            (g.isPlayerGen ? ("<span class='tag tag-gold'>前世·第" + g.isPlayerGen + "世</span>") : "") +
            (g.weaponLegacyTag ? ("<span class='tag tag-purple'>" + esc(g.weaponLegacyTag) + "</span>") : "") +
            "<div class='muted' style='font-size:11px'>" + esc(g.deathDate) + " · " + esc(g.cause) + "</div></div>" +
            "<div style='display:flex;gap:4px;flex-shrink:0'>" +
            "<button class='btn btn-gold btn-sm' onclick='" + btnAct + "'>" + btnText + "</button>" +
            "<button class='btn btn-sm' onclick='LS.UI.showBiographyModalById(\"" + g.id + "\", false)'>《本纪》</button>" +
            "</div></div>";
        }).join("") : (
          "<div class='muted' style='font-size:11.5px'>此处荒草间散落着【" + esc(gravesHere[0].name) + "】等共 " + gravesHere.length + " 座未掘孤冢/古墓，点击右上「展开碑林」可逐座展读《本纪》或摸金发掘。</div>"
        );

        parts.push(
          "<div class='card' style='border-color:var(--purple)'>" +
          "<div class='card-title'><span class='purple'>同格荒冢碑林（共 " + gravesHere.length + " 座未掘" + (playerGenCnt > 0 ? (" · 含先人遗冢" + playerGenCnt + "座") : "") + "）</span>" +
          (gravesHere.length > 2
            ? ("<button class='btn btn-sm' onclick='LS.UI.toggleHereGraves()'>" + (autoExpand ? "收起列表 ▴" : "展开碑林 ▾") + "</button>")
            : "<span class='tag tag-purple'>原地可探</span>") +
          "</div>" + rowsHtml + "</div>"
        );
      }

      return parts.join("");
    },

    buildCompassAndLocaleHtml: function (s, p) {
      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var effDanger = LS.World.getEffectiveDanger(p.x, p.y, p.z);
      var dis = LS.World.getDisasterAt(p.x, p.y);
      var zAllowed = LS.World.getAllowedZRange(p.x, p.y);
      var canUp = p.alive && !p.prison && p.z < zAllowed.max;
      var canDown = p.alive && !p.prison && p.z > zAllowed.min;
      var canNorth = p.alive && !p.prison && p.y < 6 && LS.World.canMoveHorizontalAtZ(p.x, p.y, p.x, p.y + 1, p.z);
      var canSouth = p.alive && !p.prison && p.y > -6 && LS.World.canMoveHorizontalAtZ(p.x, p.y, p.x, p.y - 1, p.z);
      var canWest = p.alive && !p.prison && p.x > -6 && LS.World.canMoveHorizontalAtZ(p.x, p.y, p.x - 1, p.y, p.z);
      var canEast = p.alive && !p.prison && p.x < 6 && LS.World.canMoveHorizontalAtZ(p.x, p.y, p.x + 1, p.y, p.z);
      var hereFac = LS.World.getFactionAt(p.x, p.y, p.z);
      var zLabel = p.z === 0 ? "地表 Z=0" : (p.z > 0 ? ("高空 Z=+" + p.z) : ("地底 Z=" + p.z));

      return "<div class='card' style='margin-bottom:6px'>" +
        "<div class='card-title'><span>(" + p.x + ", " + p.y + ", " + p.z + ") " + esc(LS.World.getZoneTitle(p.x, p.y, p.z)) + "</span>" +
        "<div style='display:flex;gap:4px;align-items:center;flex-shrink:0;white-space:nowrap'>" +
        "<button class='btn btn-sm' onclick='LS.UI.promptAddMapNote()'>+ 记手札</button>" +
        "<span class='tag'>" + zLabel + " · 险" + effDanger + "</span></div></div>" +
        (p.autoDest ? ("<div class='gold' style='font-size:11.5px;margin-bottom:4px'>路引行旅中：正赶往 " + (p.autoDest.label ? ("【" + esc(p.autoDest.label) + "】") : "") + "(" + p.autoDest.x + "," + p.autoDest.y + "," + p.autoDest.z + ") <button class='btn btn-sm btn-danger' onclick='LS.UI.setAutoDest(null)'>停步</button></div>") : "") +
        (hereFac ? ("<div class='blue' style='font-size:11.5px;margin-bottom:4px'>驻地：【" + esc(hereFac.name) + "】 · 外院丁口约 " + (hereFac.basePop || 0) + " 人</div>") : "") +
        (dis ? ("<div class='red' style='font-size:11.5px;margin-bottom:4px'>灾情：【" + esc(dis.name) + "】" + esc(dis.desc) + "</div>") : "") +
        "<div class='compass-grid'>" +
        "<button class='btn' onclick='LS.World.movePlayer(0,0,1)' " + (!canUp ? "disabled" : "") + ">攀升 Z+1</button>" +
        "<button class='btn' onclick='LS.World.movePlayer(0,1,0)' " + (!canNorth ? "disabled" : "") + ">北 Y+1</button>" +
        "<button class='btn' onclick='LS.World.movePlayer(0,0,-1)' " + (!canDown ? "disabled" : "") + ">潜入 Z-1</button>" +
        "<button class='btn' onclick='LS.World.movePlayer(-1,0,0)' " + (!canWest ? "disabled" : "") + ">西 X-1</button>" +
        "<button class='btn btn-gold' onclick='LS.UI.doSurvey()' " + (!p.alive || p.prison ? "disabled" : "") + ">勘测此地</button>" +
        "<button class='btn' onclick='LS.World.movePlayer(1,0,0)' " + (!canEast ? "disabled" : "") + ">东 X+1</button>" +
        "<button class='btn' onclick='LS.World.stepDay(false)' " + (!p.alive ? "disabled" : "") + ">驻留 +1日</button>" +
        "<button class='btn' onclick='LS.World.movePlayer(0,-1,0)' " + (!canSouth ? "disabled" : "") + ">南 Y-1</button>" +
        "<button class='btn' onclick='LS.World.movePlayer(0,0," + (-p.z) + ")' " + (!p.alive || p.prison || p.z === 0 ? "disabled" : "") + ">返地表 Z=0</button>" +
        "</div></div>" +
        this.buildLocalSpecialAndGravesHtml(s, p);
    },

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
          var isHiddenFac = (tf.z < 0) && !(p && ((p.factionId === tf.id) || (Array.isArray(p.mapNotes) && p.mapNotes.some(function (mn) { return mn && mn.x === tf.x && mn.y === tf.y && mn.z === tf.z; }))));
          homeStr = isHiddenFac ? ("隶属：【" + tf.name + "】(秘坛未明)") : ("常驻：【" + tf.name + "】(" + tf.x + "," + tf.y + ")");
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
      this.renderAll(true);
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
      this.renderAll(true);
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
        if (q) return "<div class='muted'>未在洛州名册中搜到匹配「" + esc(this.npcQuery) + "」的人物。</div>";
        if (flt === "here") return "<div class='muted'>此坐标层级四下无人，可移动至五大商埠、官道驿站或切换上方分类检索全州众生。</div>";
        return "<div class='muted'>该分类下暂无记录人物。</div>";
      }

      var showList = pool.slice(0, 48);
      return "<div class='npc-card-grid'>" + showList.map(function (n) {
        var fac = LS.State.getFaction(n.factionId);
        var rel = p.relLedger[n.id];
        var theirRel = n.relLedger && n.relLedger[p.id];
        var sameHere = n.alive && !n.prison && !p.prison && n.x === p.x && n.y === p.y && n.z === p.z;
        var isMedSeer = n.roleTag === "坐堂名医" || n.roleTag === "隐世术士" || n.roleTag === "江湖术医";
        var sign = isMedSeer
          ? "<span class='tag tag-green'>医卜</span>"
          : (n.roleTag ? ("<span class='tag'>" + esc(n.roleTag) + "</span>") : "");
        if (n.estates && n.estates.length > 0) sign += "<span class='tag tag-gold'>东家</span>";
        if (n.weaponLegacyTag) sign += "<span class='tag tag-purple'>佩遗兵</span>";
        if (n.prison) sign += "<span class='tag tag-red'>在押</span>";
        else if (n.cangue || (n.cangueDays || 0) > 0) sign += "<span class='tag tag-red'>戴枷</span>";
        var relBadge = "";
        var edgeCls = "";
        if (rel) {
          if (rel.title) relBadge += "<span class='tag tag-gold'>" + esc(rel.title) + "</span>";
          if (rel.hatred >= 30) { relBadge += "<span class='tag tag-red'>仇恨" + rel.hatred + "</span>"; edgeCls = "feud"; }
          else if (rel.hatred >= 10) { relBadge += "<span class='tag tag-red'>嫌隙" + rel.hatred + "</span>"; }
          if (rel.favor >= 35) { relBadge += "<span class='tag tag-green'>好感" + rel.favor + "</span>"; if (!edgeCls) edgeCls = "friend"; }
          else if (rel.favor > 0) { relBadge += "<span class='tag tag-blue'>好感" + rel.favor + "</span>"; }
          else if (rel.favor < 0) { relBadge += "<span class='tag tag-red'>恶感" + rel.favor + "</span>"; }
        } else if (theirRel && (theirRel.hatred || 0) >= 30) {
          relBadge += "<span class='tag tag-red'>敌视" + theirRel.hatred + "</span>";
          edgeCls = "feud";
        }
        if ((sameHere || (rel && (rel.met || 0) > 0)) && LS.State.getDemeanorCueFromNpc) {
          var cue = LS.State.getDemeanorCueFromNpc(n, p);
          if (cue) relBadge += "<span class='tag " + cue.cls + "' title='" + esc(cue.cue) + "'>" + esc(cue.short) + "</span>";
        }
        var isKid = LS.State.isChild(n);
        var fog = self.getFogLocationInfo(p, n);
        var secHint = (n.secularName && n.secularName !== n.name) ? ("·" + esc(n.secularName)) : "";
        return "<div class='npc-namecard " + edgeCls + "'>" +
          "<div class='nc-main'>" +
          "<div class='nc-top'><strong>" + esc(n.name) + "</strong> <span class='muted'>(" + esc(n.gender || "男") + "·" + n.age + "岁" + secHint + ")</span> <span class='nc-stance'>" + esc(n.stance) + "</span> " + sign + relBadge + "</div>" +
          "<div class='muted' style='font-size:11px'>" + esc(fac ? (fac.name.split("·")[0] + "·" + n.rank) : n.rank) + " ｜ 战力 <span class='gold'>" + LS.Combat.calcPower(n) + "</span>" +
          (!sameHere ? (" ｜ " + esc(fog.text)) : "") +
          (rel && rel.note ? (" ｜ <span class='gold'>" + esc(rel.note) + "</span>") : "") + "</div></div>" +
          "<div class='nc-acts'>" +
          (sameHere && !isKid ? ("<button class='btn btn-sm' onclick='LS.UI.quickSpar(\"" + n.id + "\")' " + (!p.alive ? "disabled" : "") + ">切磋</button>") : "") +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.openNpcModal(\"" + n.id + "\")'>" + (sameHere ? "交际" : "名刺") + "</button>" +
          "</div></div>";
      }).join("") + "</div>" + (pool.length > 48 ? ("<div class='muted' style='font-size:11px;padding-top:4px'>共匹配 " + pool.length + " 人，可输入更具体关键字筛选。</div>") : "");
    },

    buildNpcsCardBodyHtml: function (s, p) {
      var hereCnt = s.npcs.filter(function (n) {
        return n.alive && !n.prison && n.x === p.x && n.y === p.y && n.z === p.z;
      }).length;
      var flt = this.npcFilter || "here";
      var hasQ = !!String(this.npcQuery || "").trim();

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

      return "<div class='search-bar'>" +
        "<input id='inp-npc-search' class='search-inp' type='text' value='" + esc(this.npcQuery || "") + "' placeholder='搜全州姓名/俗名/门派/名医/名匠/东家...' oninput='LS.UI.onNpcSearchInput(this.value)' />" +
        (hasQ ? "<button class='btn btn-sm' onclick='LS.UI.clearNpcSearch()'>清除</button>" : "") +
        "</div>" +
        "<div class='filter-chips'>" + chipsHtml + "</div>" +
        "<div id='npc-list-body'>" + this.buildNpcRowsHtml(s, p) + "</div>";
    },

    buildFactionsBodyHtml: function (s, p) {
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
          "<div class='muted' style='font-size:11.5px'>体统：" + (myFac.line === "court" ? "州郡官府(发铜钱军饷)" : (myFac.isHQ ? "本州总坛(九~一品)" : "外州分舵(九~四品)")) +
          " ｜ 公库：" + LS.State.fmtWen(LS.State.getFactionTotalWen(myFac)) +
          " ｜ 兵威：" + myFac.power + "/" + myCap +
          " ｜ " + (quota > 0 ? ("本月当差：" + (p.monthDutyDays || 0) + "/" + quota + "日") : "高层免应卯") +
          " ｜ 贡献：" + (p.contrib || 0) + "</div>" +
          "<div class='btn-grid' style='margin-top:6px'>" +
          (!isLeader ? "<button class='btn btn-sm' onclick='LS.UI.doPromote()'>申请叙功晋升 / 夺席</button>" : "") +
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
          "<div class='muted' style='font-size:11.5px'>未入宗门庙堂，四海皆可栖身；若臻一代宗师之境可在此坐标开山立派。</div>" +
          (p.alive ? ("<div class='btn-grid' style='margin-top:5px'><button class='btn btn-sm " + (fReq.ok ? "btn-gold" : "") + "' onclick='LS.UI.openFoundModal(false)'>" + (fReq.ok ? "在此坐标开山立派 (130两)" : "查看宗师开山立派条件 (130两)") + "</button></div>") : "") +
          "</div>";
      }

      var listHtml = s.factions.map(function (f) {
        var leader = LS.State.findActor(f.leaderId);
        var isHiddenSecret = (f.z < 0) && p.factionId !== f.id && !(p.x === f.x && p.y === f.y && p.z === f.z) &&
          !(Array.isArray(p.mapNotes) && p.mapNotes.some(function (mn) { return mn && mn.x === f.x && mn.y === f.y && mn.z === f.z; }));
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
          if (p.x === f.x && p.y === f.y && p.z === f.z) {
            btns += "<button class='btn btn-sm " + (meetSkill ? "btn-gold" : "") + "' onclick='LS.UI.doJoinFac(\"" + f.id + "\")'>" + (slot0Info.holders.length >= slot0Info.cap ? "校场夺额投效" : "登门考校投效") + "</button> ";
            btns += "<button class='btn btn-sm btn-danger' onclick='LS.UI.doChallengeFac(\"" + f.id + "\")'>踢馆夺位</button>";
          } else if (!isHiddenSecret) {
            btns += "<button class='btn btn-sm' onclick='LS.UI.navToCoord(" + f.x + "," + f.y + "," + (f.z >= 0 ? 0 : f.z) + ",\"" + escJsArg(f.name) + "\")'>路引前往驻地 ▸</button>";
          }
        }
        return "<div class='card'>" +
          "<div class='card-title'><span>" + esc(f.name) + "</span>" +
          "<span class='tag " + (f.line === "court" ? "tag-gold" : "tag-blue") + "'>" + esc(f.tag) + "</span></div>" +
          "<div style='font-size:11.5px'>掌权者：" + esc(leader ? leader.name : "空缺") + " ｜ 驻地：" +
          (isHiddenSecret ? "<span class='purple'>地底秘坛（未探明）</span>" : ("(" + f.x + "," + f.y + "," + f.z + ") · 常驻 " + hqCount + " 人")) + "</div>" +
          "<div class='muted' style='font-size:11.5px'>公库 " + LS.State.fmtWen(LS.State.getFactionTotalWen(f)) + " ｜ 兵威 " + f.power + "/" + (LS.World.calcFactionPowerCap ? LS.World.calcFactionPowerCap(f) : f.power) + " ｜ 基层定员 " + slot0Info.holders.length + "/" + slot0Info.cap + "席</div>" +
          (entryReqDesc ? ("<div class='muted' style='font-size:11px'>入门校考：<span class='" + (p.factionId === f.id || meetSkill ? "green" : "gold") + "'>" + esc(entryReqDesc) + "</span></div>") : "") +
          (hostiles.length ? ("<div class='red' style='font-size:11px'>敌对：" + esc(hostiles.join("、")) + "</div>") : "") +
          (btns ? ("<div class='btn-grid' style='margin-top:5px'>" + btns + "</div>") : "") +
          "</div>";
      }).join("");

      return topCard + "<div class='wb-grid'>" + listHtml + "</div>";
    },

    renderCenterWaypointsHtml: function (s, p) {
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
        "<div class='card-title'><span>随身舆图坐标手札 · 身处 (" + p.x + ", " + p.y + ", " + p.z + ") " + esc(zoneTitle) + "</span>" +
        (p.autoDest
          ? ("<span><span class='gold'>正赶往 (" + p.autoDest.x + "," + p.autoDest.y + "," + p.autoDest.z + ")·余" + destSteps + "格</span> <button class='btn btn-sm btn-danger' onclick='LS.UI.setAutoDest(null)'>停步</button></span>")
          : "<span class='muted'>抵达自动暂停</span>") +
        "</div>" +
        "<div style='display:flex;flex-wrap:wrap;gap:5px;align-items:center'>" +
        "<input id='inp-center-mapnote' class='search-inp' style='min-width:130px' maxlength='16' placeholder='备注（如：富铁矿）...' />" +
        "<button class='btn btn-sm btn-gold' " + (!p.alive ? "disabled" : "") + " onclick='LS.UI.addCenterCurrentNote()'>+ 记当前格</button>" +
        "<input id='inp-way-x' class='coord-mini-inp' type='number' min='-6' max='6' value='" + p.x + "' />" +
        "<input id='inp-way-y' class='coord-mini-inp' type='number' min='-6' max='6' value='" + p.y + "' />" +
        "<input id='inp-way-z' class='coord-mini-inp' type='number' min='-2' max='2' value='" + p.z + "' />" +
        "<button class='btn btn-sm' " + (!p.alive ? "disabled" : "") + " onclick='LS.UI.addCenterCustomCoordNote()'>存指定格</button>" +
        "</div></div>";

      var hubCards = pubList.map(function (w) {
        var wz = w.z || 0;
        var here = (p.x === w.x && p.y === w.y && p.z === wz);
        var going = (p.autoDest && p.autoDest.x === w.x && p.autoDest.y === w.y && p.autoDest.z === wz);
        var dist = LS.State.calcStepDistance ? LS.State.calcStepDistance(p.x, p.y, p.z, w.x, w.y, wz) : 1;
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
        var stockTag = mn.depleted
          ? " <span class='tag tag-red'>已枯竭</span>"
          : (mn.stock !== null && mn.stock !== undefined ? (" <span class='tag tag-green'>余" + mn.stock + "</span>") : "");
        return "<div class='way-row'>" +
          "<div><strong class='" + (mn.depleted ? "muted" : "blue") + "'>" + esc(mn.label) + "</strong> " +
          "<span class='gold'>(" + mn.x + "," + mn.y + "," + mn.z + ")</span>" +
          (!here ? (" <span class='muted' style='font-size:11px'>[距" + nDist + "格]</span>") : "") + stockTag + "</div>" +
          "<div style='display:flex;gap:4px;flex-shrink:0'>" +
          "<button class='btn btn-sm " + (going ? "btn-gold" : "") + "' " + (here || !p.alive ? "disabled" : "") +
          " onclick='LS.UI.navToCoord(" + mn.x + "," + mn.y + "," + mn.z + ",\"" + escJsArg(mn.label) + "\")'>" + (here ? "在此" : (going ? "赶赴中" : "前往 ▸")) + "</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.delMapNote(" + idx + ")'>×</button></div></div>";
      }).join("") : "<div class='muted' style='font-size:11.5px;padding:4px 0'>暂未记录个人坐标（亲手勘破的矿脉古墓与亲历秘坛将自动归档于此）。</div>";

      var intelRows = intelEntries.length ? intelEntries.map(function (it) {
        var tn = it.npc;
        var il = it.il;
        var tx = il.prison ? 0 : il.x;
        var ty = il.prison ? 0 : il.y;
        var tz = il.prison ? 0 : il.z;
        var here = (p.x === tx && p.y === ty && p.z === tz);
        var iDist = LS.State.calcStepDistance ? LS.State.calcStepDistance(p.x, p.y, p.z, tx, ty, tz) : 1;
        return "<div class='way-row'>" +
          "<div><strong>【" + esc(tn.name) + "】</strong> · <span class='blue'>" + esc(il.via) + "(" + (it.ago === 0 ? "今日" : (it.ago + "日前")) + ")：</span>" +
          (il.prison ? "<span class='red'>(0,0,0) 洛州州狱</span>" : ("<span class='gold'>(" + tx + "," + ty + "," + tz + ")</span>")) +
          (!here ? (" <span class='muted'>[距" + iDist + "格]</span>") : "") + "</div>" +
          "<div style='display:flex;gap:4px;flex-shrink:0'>" +
          "<button class='btn btn-sm' " + (here || !p.alive ? "disabled" : "") + " onclick='LS.UI.navToCoord(" + tx + "," + ty + "," + tz + ",\"" + escJsArg(tn.name) + "\")'>" + (here ? "同处" : "追访 ▸") + "</button>" +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.openNpcModal(\"" + tn.id + "\")'>名刺</button></div></div>";
      }).join("") : "<div class='muted' style='font-size:11.5px;padding:4px 0'>暂无近20日飞鸽回信或茶肆眼线查明的人物落脚点。</div>";

      return topRecordCard +
        "<div class='card'><div class='card-title'><span>天下通衢与名山路引</span></div><div class='way-hub-grid'>" + hubCards + "</div></div>" +
        "<div class='card'><div class='card-title'><span>亲历秘境与手札记录 (" + myNotes.length + "/28)</span>" +
        (hasDepleted ? "<button class='btn btn-sm' onclick='LS.UI.doClearDepletedNotes()'>清理枯竭点</button>" : "") +
        "</div>" + noteRows + "</div>" +
        "<div class='card'><div class='card-title'><span>近期探知人物行踪 (" + intelEntries.length + ")</span></div>" + intelRows + "</div>";
    },

    // 桌面端中央 12 列积木画布总路由
    renderDesktopCanvas: function (s, p) {
      var head = document.getElementById("canvas-head");
      var body = document.getElementById("canvas-body");
      if (!head || !body) return;

      var activeEl = document.activeElement;
      if (activeEl && activeEl.id === "inp-npc-search" && this.deskModule === "map") {
        var listOnly = document.getElementById("npc-list-body");
        if (listOnly) { listOnly.innerHTML = this.buildNpcRowsHtml(s, p); return; }
      }

      var mod = this.deskModule || "map";
      if (mod === "map") {
        var t = LS.World.getTerrainAt(p.x, p.y, p.z);
        var quickCityBtn = (t.hasMarket && p.z === 0)
          ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.setDeskModule(\"work\")'>进入本城百业与坊市 ▸</button>"
          : "";
        head.innerHTML =
          "<div class='ch-left'><span class='mod-cat-tag'>天地模块</span><strong class='taiwu-serif'>河洛立体舆图与众生名册</strong></div>" +
          "<div class='ch-right'>" + quickCityBtn +
          "<button class='btn btn-sm' onclick='LS.UI.switchCenterLogTab(\"waypoints\")'>📍 展开手札</button></div>";

        var svgMapHtml = this.buildTaiwuSvgMapHtml ? this.buildTaiwuSvgMapHtml(s, p, { mobile: false }) : "";
        var mapCard = this.renderModCard({
          id: "mc_desk_map",
          span: 7,
          badge: "空间模块",
          title: "洛州界水墨迷雾舆图 (13×13)",
          sub: "点格直连路引",
          noFold: true,
          body: svgMapHtml
        });
        var localeCard = this.renderModCard({
          id: "mc_desk_locale",
          span: 5,
          badge: "地界与风声",
          title: "方位行止 · 同格秘藏与孤冢",
          pinId: "pin_omen",
          body: this.buildCompassAndLocaleHtml(s, p)
        });
        var npcCard = this.renderModCard({
          id: "mc_desk_npcs",
          span: 12,
          badge: "众生名帖",
          title: "同格在场与洛州众生名册",
          sub: "在世 " + s.npcs.filter(function (n) { return n.alive; }).length + " 人",
          body: this.buildNpcsCardBodyHtml(s, p)
        });
        this.setHtmlKeepScroll("canvas-body", mapCard + localeCard + npcCard);
        return;
      }

      if (mod === "work") {
        var wTab = this.deskWorkTab || "all";
        var wTabs = [
          { id: "all", label: "全部百业积木" },
          { id: "market", label: "本地坊市(医/铁/茶)" },
          { id: "commerce", label: "四方商行跑货" },
          { id: "auction", label: "奇珍拍卖席" },
          { id: "industry", label: "27处产业红契" },
          { id: "factions", label: "宗门与朝堂" }
        ].map(function (tb) {
          return "<button class='chip " + (wTab === tb.id ? "active" : "") + "' onclick='LS.UI.setDeskWorkTab(\"" + tb.id + "\")'>" + esc(tb.label) + "</button>";
        }).join("");
        head.innerHTML =
          "<div class='ch-left'><span class='mod-cat-tag'>百业模块</span><strong class='taiwu-serif'>多重职业工作台 · 坊市商贸</strong></div>" +
          "<div class='ch-tabs'>" + wTabs + "</div>";
        this.setHtmlKeepScroll("canvas-body", this.buildDesktopWorkCanvasHtml(s, p, wTab));
        return;
      }

      if (mod === "schedule") {
        head.innerHTML =
          "<div class='ch-left'><span class='mod-cat-tag'>日常作息</span><strong class='taiwu-serif'>每日精力起居与功课编排</strong></div>" +
          "<div class='ch-right'><span class='muted' style='font-size:11.5px'>起居与伤饥决定当日精力；闲暇留白越多，市井偶遇与静养调息越从容</span></div>";
        this.setHtmlKeepScroll("canvas-body", this.buildScheduleModuleHtml ? this.buildScheduleModuleHtml(s, p) : "");
        return;
      }

      if (mod === "martial") {
        head.innerHTML =
          "<div class='ch-left'><span class='mod-cat-tag'>自身模块</span><strong class='taiwu-serif'>六阶破境武道 · 九品兵甲与秘籍行囊</strong></div>" +
          "<div class='ch-right'><span class='muted' style='font-size:11.5px'>技艺修满关口后，苦修余功仍可沉淀为破境底蕴</span></div>";
        var focusCard = this.renderModCard({
          id: "mc_martial_focus",
          span: 12,
          badge: "专修科目",
          title: "日常演武科目与内功根基托底",
          pinId: "pin_break",
          body: this.buildMartialFocusBodyHtml(s, p)
        });
        var skCard = this.renderModCard({
          id: "mc_martial_matrix",
          span: 7,
          badge: "六阶技艺",
          title: "30项武学与百工造诣总表",
          body: this.buildSkillsMatrixHtml(s, p)
        });
        var bagCard = this.renderModCard({
          id: "mc_martial_bag",
          span: 5,
          badge: "兵甲秘籍",
          title: "九品随身兵甲 · 秘籍 · 行囊",
          body: this.buildBagAndManualsHtml(s, p)
        });
        this.setHtmlKeepScroll("canvas-body", focusCard + skCard + bagCard);
        return;
      }

      if (mod === "board") {
        head.innerHTML =
          "<div class='ch-left'><span class='mod-cat-tag'>世局模块</span><strong class='taiwu-serif'>洛州风云榜 · 坊间公论</strong></div>" +
          "<div class='ch-right'><span class='muted' style='font-size:11.5px'>录河洛公认名器、巨室与名宿海捕，隐秘私财与地底行藏不入公榜</span></div>";
        this.setHtmlKeepScroll("canvas-body", this.buildLeaderboardsModuleHtml(s, p));
        return;
      }

      if (mod === "report") {
        var repPauseChk = s.autoPauseMonthlyReport ? "checked" : "";
        var silentChk = s.silentMonthlyReport ? "checked" : "";
        head.innerHTML =
          "<div class='ch-left'><span class='mod-cat-tag'>编年模块</span><strong class='taiwu-serif'>《江湖月报》三十日反馈卷轴</strong><span class='muted' style='font-size:11.5px'>（点开查看自动暂停）</span></div>" +
          "<div class='ch-right' style='gap:12px'>" +
          "<label style='cursor:pointer;font-size:12px;display:flex;align-items:center;gap:4px'><input type='checkbox' " + repPauseChk + " onchange='LS.UI.toggleAutoPauseMonthlyReport(this.checked)' /> 新月报送达自动暂停</label>" +
          "<label style='cursor:pointer;font-size:12px;display:flex;align-items:center;gap:4px'><input type='checkbox' " + silentChk + " onchange='LS.UI.toggleSilentMonthlyReport(this.checked)' /> 静默归档（不弹横幅）</label>" +
          "</div>";
        this.setHtmlKeepScroll("canvas-body", this.buildMonthlyReportModuleHtml(s, p));
        return;
      }

      if (mod === "dynasty") {
        head.innerHTML =
          "<div class='ch-left'><span class='mod-cat-tag'>跨世模块</span><strong class='taiwu-serif'>历世家史《本纪》 · 遗兵回响与恩仇账本</strong></div>" +
          "<div class='ch-right'><span class='tag tag-gold'>当前第 " + s.gen + " 世</span></div>";
        this.setHtmlKeepScroll("canvas-body", this.buildDynastyAndLedgersModuleHtml(s, p));
      }
    },

    // 手机端【舆图 / 百业 / 世局】三大画布主屏路由
    renderMobileCanvas: function (s, p, scr) {
      var head = document.getElementById("canvas-head");
      var body = document.getElementById("canvas-body");
      if (!head || !body) return;

      if (scr === "schedule") {
        head.innerHTML = "<div class='m-wb-tabs'><span class='gold' style='font-weight:700'>📅 每日精力日程与停表设置</span></div>";
        this.setHtmlKeepScroll("canvas-body", this.buildScheduleModuleHtml ? this.buildScheduleModuleHtml(s, p) : "");
        return;
      }

      if (scr === "map") {
        var zoomBtns =
          "<button class='chip " + (this.mobileZoom7 ? "active" : "") + "' onclick='LS.UI.setMobileMapZoom(true)'>周边 7×7 放大</button>" +
          "<button class='chip " + (!this.mobileZoom7 ? "active" : "") + "' onclick='LS.UI.setMobileMapZoom(false)'>全州 13×13</button>";
        head.innerHTML =
          "<div class='m-wb-tabs'>" + zoomBtns +
          "<button class='chip' onclick='LS.UI.promptAddMapNote()'>+ 记当前格</button>" +
          "<button class='chip' onclick='LS.UI.switchCenterLogTab(\"waypoints\")'>📍手札列表</button></div>";
        var mMapHtml = this.buildTaiwuSvgMapHtml ? this.buildTaiwuSvgMapHtml(s, p, { mobile: true, zoom7: !!this.mobileZoom7 }) : "";
        this.setHtmlKeepScroll("canvas-body",
          "<div class='span-12'>" + mMapHtml + "</div>" +
          "<div class='span-12'>" + this.buildCompassAndLocaleHtml(s, p) + "</div>"
        );
        return;
      }

      if (scr === "work") {
        var mwTab = this.mobileWorkTab || "duty";
        var auc = s.auction;
        var aucD = auc ? Math.max(1, auc.endTick - s.tick) : 0;
        var tabs = [
          { id: "duty", label: p.prison ? "囹圄越狱" : "当值·营生" },
          { id: "market", label: "本地坊市" },
          { id: "commerce", label: "商行(" + LS.State.getCargoUsed(p) + "/" + LS.State.getCargoMax(p) + ")" },
          { id: "auction", label: "雅拍" + (auc ? ("(" + aucD + "日)") : "") },
          { id: "industry", label: "红契·车马" }
        ].map(function (tb) {
          return "<button class='chip " + (mwTab === tb.id ? "active" : "") + "' onclick='LS.UI.setMobileWorkTab(\"" + tb.id + "\")'>" + esc(tb.label) + "</button>";
        }).join("");
        head.innerHTML = "<div class='m-wb-tabs'>" + tabs + "</div>";
        this.setHtmlKeepScroll("canvas-body", this.buildMobileWorkScreenHtml(s, p, mwTab));
        return;
      }

      if (scr === "world") {
        var activeEl = document.activeElement;
        if (activeEl && activeEl.id === "inp-npc-search" && this.mobileWorldTab === "npcs") {
          var listOnly = document.getElementById("npc-list-body");
          if (listOnly) { listOnly.innerHTML = this.buildNpcRowsHtml(s, p); return; }
        }
        var wSub = this.mobileWorldTab || "npcs";
        var wTabs = [
          { id: "npcs", label: "众生名帖" },
          { id: "board", label: "🏆风云榜" },
          { id: "factions", label: "🏛天下势力" },
          { id: "dynasty", label: "🕯家史·恩仇" }
        ].map(function (tb) {
          return "<button class='chip " + (wSub === tb.id ? "active" : "") + "' onclick='LS.UI.setMobileWorldTab(\"" + tb.id + "\")'>" + esc(tb.label) + "</button>";
        }).join("");
        head.innerHTML = "<div class='m-wb-tabs'>" + wTabs + "</div>";
        if (wSub === "board") {
          this.setHtmlKeepScroll("canvas-body", this.buildLeaderboardsModuleHtml(s, p));
        } else if (wSub === "factions") {
          this.setHtmlKeepScroll("canvas-body", "<div class='span-12'>" + this.buildFactionsBodyHtml(s, p) + "</div>");
        } else if (wSub === "dynasty") {
          this.setHtmlKeepScroll("canvas-body", this.buildDynastyAndLedgersModuleHtml(s, p));
        } else {
          this.setHtmlKeepScroll("canvas-body", "<div class='span-12'><div class='card'>" + this.buildNpcsCardBodyHtml(s, p) + "</div></div>");
        }
      }
    },

    setMobileMapZoom: function (use7) {
      this.mobileZoom7 = !!use7;
      this.renderAll(true);
    },
    setMobileWorkTab: function (tabId) {
      this.mobileWorkTab = tabId || "duty";
      this.renderAll(true);
    },
    setMobileWorldTab: function (tabId) {
      this.mobileWorldTab = tabId || "npcs";
      this.renderAll(true);
    },
    setDeskWorkTab: function (tabId) {
      this.deskWorkTab = tabId || "all";
      this.renderAll(true);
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
    promptAddMapNote: function () {
      var p = LS.State.current.player;
      if (!p || !p.alive) return;
      var defTitle = LS.World.getZoneTitle(p.x, p.y, p.z).slice(0, 10);
      var html =
        "<div class='card'>" +
        "<div class='card-title'><span>记录当前坐标 (" + p.x + ", " + p.y + ", " + p.z + ")</span></div>" +
        "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>为当前地点填写随身手札备注（最多 16 字）：</div>" +
        "<input id='inp-modal-mapnote' type='text' class='search-inp' style='width:100%;margin-bottom:10px' maxlength='16' value='" + esc(defTitle) + "' />" +
        "<div class='btn-grid'>" +
        "<button class='btn btn-gold' onclick='LS.UI.submitModalMapNote()'>记入手札</button>" +
        "<button class='btn' onclick='LS.UI.closeModal()'>取消</button>" +
        "</div></div>";
      this.openModal("随身舆图手札 · 记坐标", html);
    },
    submitModalMapNote: function () {
      var p = LS.State.current.player;
      if (!p || !p.alive) { this.closeModal(); return; }
      var defTitle = LS.World.getZoneTitle(p.x, p.y, p.z).slice(0, 10);
      var inp = document.getElementById("inp-modal-mapnote");
      var clean = ((inp ? inp.value : defTitle) || defTitle).trim().slice(0, 16);
      this.closeModal();
      this.act(function () {
        LS.State.recordMapNote(p, p.x, p.y, p.z, clean, "custom");
        LS.State.addLog("normal", "【手札记标】已将坐标 (" + p.x + "," + p.y + "," + p.z + ")「" + clean + "」记入舆图路引手札。");
      });
      this.notify("已记入坐标手札：" + clean);
    },
    delMapNote: function (idx) {
      this.act(function () { LS.State.removeMapNote(LS.State.current.player, idx); });
    },
    doClearDepletedNotes: function () {
      this.act(function () { LS.State.clearDepletedMapNotes(LS.State.current.player); });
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
      this.act(function () { LS.World.exploreTombDungeon(LS.State.current.player, graveId); });
    },
    quickSpar: function (npcId) {
      var p = LS.State.current.player;
      var n = LS.State.findActor(npcId);
      if (!p || !p.alive || !n || !n.alive || LS.State.isChild(n)) return;
      this.act(function () { LS.Combat.resolveDuel(p, n, false, false); });
    },
    doJoinFac: function (facId) { this.act(function () { LS.World.joinFaction(LS.State.current.player, facId); }); },
    doRecruitBasePop: function () { this.act(function () { LS.State.recruitFromBasePop(LS.State.current.player); }); },
    doPromote: function () {
      this.act(function () {
        if (!LS.World.promoteInFaction(LS.State.current.player)) {
          LS.State.addLog("normal", "当前功劳、内功根基或战力尚不足以晋升下一职级（或已至定员极位）。");
        }
      });
    },
    doChallengeFac: function (facId) { this.act(function () { LS.World.challengeFactionLeader(LS.State.current.player, facId); }); },
    doExchangeContrib: function () { this.act(function () { LS.Combat.exchangeContribForWen(LS.State.current.player, 10); }); }
  });
})(window.LS = window.LS || {});
