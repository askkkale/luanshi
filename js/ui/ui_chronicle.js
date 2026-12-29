(function (LS) {
  "use strict";

  LS.UI = LS.UI || {};

  function esc(str) { return LS.UI.esc(str); }
  function escJsArg(str) { return LS.UI.escJsArg(str); }

  LS.extend(LS.UI, {
    selectReportIssue: function (idx) {
      this.reportIdx = Math.max(0, Number(idx) || 0);
      if (LS.State.current) LS.State.current.unreadMonthlyReport = false;
      if (this.pauseForReading) this.pauseForReading();
      this.renderAll(true);
    },

    // =========================================================================
    // 1. 《江湖月报》30日卷轴归档模块（本月身家 / 熟人回声 / 五城风物 / 江湖头版）
    // =========================================================================
    buildMonthlyReportModuleHtml: function (s, p) {
      var reps = Array.isArray(s.monthlyReports) ? s.monthlyReports : [];
      if (!reps.length) {
        var daysLeft = Math.max(1, 31 - (s.day || 1));
        return this.renderModCard({
          id: "mc_rep_empty",
          span: 12,
          badge: "江湖月报",
          title: "首期《江湖月报》编纂中",
          noFold: true,
          body: "<div class='muted' style='font-size:12.5px;padding:8px 0'>每逢月末（满 30 日）自动汇总当月身家涨跌、关联熟人回声、五城粮道空铺与江湖头版奇闻。距首期成卷尚余 <strong class='gold'>" + daysLeft + " 日</strong>。</div>"
        });
      }

      var curIdx = LS.State.clamp(this.reportIdx || 0, 0, reps.length - 1);
      var rep = reps[curIdx];
      var w = rep.wealth || {};

      var issueChips = reps.map(function (r, idx) {
        return "<button class='chip " + (idx === curIdx ? "active" : "") + "' onclick='LS.UI.selectReportIssue(" + idx + ")'>" +
          r.year + "年" + r.month + "月" + (idx === 0 ? "·最新" : "") + "</button>";
      }).join("");

      var netStr = (w.netWen || 0) >= 0
        ? ("<span class='green'>+" + LS.State.fmtWen(w.netWen || 0) + "</span>")
        : ("<span class='red'>-" + LS.State.fmtWen(Math.abs(w.netWen || 0)) + "</span>");
      var powStr = (w.powerDelta || 0) >= 0
        ? ("<span class='green'>+" + (w.powerDelta || 0) + "</span>")
        : ("<span class='red'>" + (w.powerDelta || 0) + "</span>");

      var navBar = this.renderModCard({
        id: "mc_rep_nav",
        span: 12,
        badge: "期数卷宗",
        title: rep.title + "（第 " + (rep.gen || 1) + " 世）",
        sub: "滚动保留近 " + reps.length + "/12 期",
        noFold: true,
        body: "<div class='filter-chips' style='margin-bottom:0'>" + issueChips + "</div>"
      });

      var cardWealth = this.renderModCard({
        id: "mc_rep_w",
        span: 6,
        badge: "壹 · 本月身家",
        title: "钱钞收支与武道精进",
        noFold: true,
        body:
          "<div class='kv-grid' style='font-size:12.5px'>" +
          "<div>月末总钱钞：<strong class='gold'>" + LS.State.fmtWen(w.curWen || 0) + "</strong></div>" +
          "<div>本月净增减：" + netStr + "</div>" +
          "<div>恒产累计分红：<span class='gold'>+" + LS.State.fmtWen(w.estateWen || 0) + "</span></div>" +
          "<div>坐班累计薪俸：<span class='green'>+" + LS.State.fmtWen(w.wageWen || 0) + "</span></div>" +
          "<div>综合战力：<strong class='gold'>" + (w.curPower || 0) + "</strong> (" + powStr + ")</div>" +
          "<div>主修「" + esc(w.skName || "武艺") + "」：" + (w.skLv || 0) + "级 (" + ((w.skDelta || 0) >= 0 ? "+" : "") + (w.skDelta || 0) + ")</div>" +
          "<div>内功 / 识字：" + (w.ngLv || 0) + "级 / " + (w.litPct || 0) + "%</div>" +
          "<div>当月身份：" + esc(w.statusNow || "") + "</div>" +
          "</div>"
      });

      var cardEcho = this.renderModCard({
        id: "mc_rep_e",
        span: 6,
        badge: "贰 · 熟人回声",
        title: "至亲师友与宿敌本月动向",
        noFold: true,
        body: (rep.echoes || []).map(function (line) {
          return "<div class='rep-bullet'>· " + esc(line) + "</div>";
        }).join("")
      });

      var cardCity = this.renderModCard({
        id: "mc_rep_c",
        span: 6,
        badge: "叁 · 五城风物",
        title: "粮道行情 · 空铺 · 下月大潮放风",
        noFold: true,
        body: (rep.cities || []).map(function (line) {
          var isAlert = /大潮预告|拍场放风|正逢/.test(line);
          return "<div class='rep-bullet " + (isAlert ? "gold" : "") + "'>· " + esc(line) + "</div>";
        }).join("")
      });

      var cardHead = this.renderModCard({
        id: "mc_rep_h",
        span: 6,
        badge: "肆 · 江湖头版",
        title: "河洛本月风雷奇闻",
        noFold: true,
        body: (rep.headlines || []).map(function (line) {
          return "<div class='rep-bullet'>· " + esc(line) + "</div>";
        }).join("")
      });

      return navBar + cardWealth + cardEcho + cardCity + cardHead;
    },

    // =========================================================================
    // 2. 【洛州风云榜】稀缺竞争台面化（严守半透明黑盒与地下迷雾铁律）
    // =========================================================================
    buildLeaderboardsModuleHtml: function (s, p) {
      var allAlive = ([p].concat(s.npcs || [])).filter(function (a) { return a && a.alive; });

      // (1) 百兵奇珍谱：全州存世神兵(>=+25)、名器/先人遗兵、宝甲(>=+20)与待拍重器
      var gearEntries = [];
      allAlive.forEach(function (a) {
        var wb = a.weaponBonus || 0;
        if (a.weaponId && a.weaponId !== "w_dagger" && (wb >= 21 || !!a.weaponLegacyTag)) {
          gearEntries.push({
            score: wb + (a.weaponLegacyTag ? 8 : 0),
            name: a.weaponName || LS.Data.getWeaponMeta(a.weaponId).name,
            grade: LS.Data.getGearGradeNameByBonus(wb, false),
            bonus: "+" + wb,
            holder: a.name + (a.isPlayer ? " (你)" : ""),
            holderId: a.isPlayer ? "" : a.id,
            legacy: a.weaponLegacyTag || "",
            status: a.prison ? "扣于州狱证物房" : "佩于腰间"
          });
        }
        var ab = a.armorBonus || 0;
        if (a.armorId && a.armorId !== "a_cloth" && ab >= 20) {
          gearEntries.push({
            score: ab,
            name: a.armorName || LS.Data.getArmorMeta(a.armorId).name,
            grade: LS.Data.getGearGradeNameByBonus(ab, true),
            bonus: "防+" + ab,
            holder: a.name + (a.isPlayer ? " (你)" : ""),
            holderId: a.isPlayer ? "" : a.id,
            legacy: "",
            status: "披挂在身"
          });
        }
      });
      var aucLots = (s.auction && s.auction.lots) ? s.auction.lots : [];
      aucLots.concat(s.seizedMarketPool || []).forEach(function (lt) {
        if (lt && (lt.kind === "weapon" || lt.kind === "armor") && (lt.bonus || 0) >= 22) {
          gearEntries.push({
            score: (lt.bonus || 22) + 3,
            name: lt.customName || lt.name,
            grade: LS.Data.getGearGradeNameByBonus(lt.bonus || 22, lt.kind === "armor"),
            bonus: "+" + (lt.bonus || 22),
            holder: s.auction ? "当期雅拍竞价中" : "四方商行待拍库",
            holderId: "",
            legacy: lt.legacyTag || "",
            status: "起拍 " + LS.State.fmtWen(lt.startWen || 5000)
          });
        }
      });
      gearEntries.sort(function (a, b) { return b.score - a.score; });
      var gearHtml = gearEntries.length ? gearEntries.slice(0, 12).map(function (g, i) {
        return "<div class='list-row'>" +
          "<div><span class='rank-num'>" + (i + 1) + "</span> <strong class='gold'>【" + esc(g.grade) + "】" + esc(g.name) + " (" + esc(g.bonus) + ")</strong>" +
          (g.legacy ? (" <span class='tag tag-purple'>" + esc(g.legacy) + "</span>") : "") +
          "<div class='muted' style='font-size:11px'>归属：" + esc(g.holder) + " ｜ " + esc(g.status) + "</div></div>" +
          (g.holderId ? ("<button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + g.holderId + "\")'>名刺</button>") : "") +
          "</div>";
      }).join("") : "<div class='muted'>世间尚无三品以上传世神兵显露锋芒。</div>";

      // (2) 河洛巨贾录：黑盒财力档位 + 名下红契（绝不裸露 NPC 精确银票数字）
      var richList = allAlive.filter(function (a) { return !LS.State.isChild(a); }).map(function (a) {
        var tw = LS.State.getTotalWen(a);
        var ec = Array.isArray(a.estates) ? a.estates.length : 0;
        var tier = LS.Data.getBlackBoxWealthLabel ? LS.Data.getBlackBoxWealthLabel(tw, ec) : { label: "殷实", cls: "gold", rank: 1 };
        return { actor: a, score: tw + ec * 35000, ec: ec, tier: tier };
      }).filter(function (x) { return x.tier.rank >= 2 || x.ec > 0; });
      richList.sort(function (a, b) { return b.score - a.score; });
      var totalIndCnt = (s.industries || []).length || 27;
      var vacantCnt = (s.industries || []).filter(function (x) { return !x.ownerId && !x.inAuction; }).length;
      var richHtml =
        "<div class='muted' style='font-size:11px;margin-bottom:6px'>全州 " + totalIndCnt + " 处定额铺面：有主 " + (totalIndCnt - vacantCnt) + " 处 / <span class='green'>官牙待售 " + vacantCnt + " 处</span> <button class='btn btn-sm' style='padding:0 6px' onclick='LS.UI.jumpToIndustry()'>查铺面</button></div>" +
        richList.slice(0, 10).map(function (item, idx) {
          var ac = item.actor;
          var shopNames = (ac.estates || []).map(function (eid) {
            var ind = LS.Industry.getIndustryById(eid);
            return ind ? ind.name : "";
          }).filter(Boolean).join("、");
          return "<div class='list-row'>" +
            "<div><span class='rank-num'>" + (idx + 1) + "</span> <strong>" + esc(ac.name) + (ac.isPlayer ? " (你)" : "") + "</strong> " +
            "<span class='tag tag-" + item.tier.cls + "'>" + esc(item.tier.label) + "</span>" +
            "<div class='muted' style='font-size:11px'>" + esc(ac.roleTag || ac.rank) +
            (shopNames ? (" ｜ 执掌：" + esc(shopNames)) : " ｜ 行商巨室") + "</div></div>" +
            (!ac.isPlayer ? ("<button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + ac.id + "\")'>名刺</button>") : "") +
            "</div>";
        }).join("");

      // (3) 风云名宿谱 & 朝廷海捕悬赏榜（黑盒武道阶位名号 + 地下秘坛迷雾保护）
      var masters = allAlive.filter(function (a) { return !LS.State.isChild(a); }).map(function (a) {
        var pwr = LS.Combat.calcPower(a);
        var best = LS.Combat.getBestCombatSkill(a);
        var tIdx = LS.State.getSkillTierIndex ? LS.State.getSkillTierIndex(best.lv) : 0;
        var repScore = pwr * 0.85 + (a.fame || 0) * 0.55 + Math.max(0, a.rankLv || 0) * 24;
        return { actor: a, pwr: pwr, best: best, tIdx: tIdx, repScore: repScore };
      });
      masters.sort(function (a, b) { return b.repScore - a.repScore; });
      var masterHtml = masters.slice(0, 8).map(function (m, idx) {
        var ac = m.actor;
        var fac = LS.State.getFaction(ac.factionId);
        var pTag = LS.Data.getBlackBoxProwessLabel ? LS.Data.getBlackBoxProwessLabel(m.pwr, m.tIdx) : { label: "名宿", cls: "gold" };
        var skTier = LS.State.getSkillTierLabel(m.best.id, m.best.lv);
        return "<div class='list-row'>" +
          "<div><span class='rank-num'>" + (idx + 1) + "</span> <strong>" + esc(ac.name) + (ac.isPlayer ? " (你)" : "") + "</strong> " +
          "<span class='tag tag-" + pTag.cls + "'>" + esc(pTag.label) + "</span>" +
          "<div class='muted' style='font-size:11px'>" + esc(fac ? (fac.name.split("·")[0] + "·" + ac.rank) : (ac.roleTag || ac.rank)) +
          " ｜ 成名技：" + esc(m.best.name) + "（" + esc(skTier) + "）</div></div>" +
          (!ac.isPlayer ? ("<button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + ac.id + "\")'>名刺</button>") : "") +
          "</div>";
      }).join("");

      var wanteds = allAlive.filter(function (a) { return !a.prison && (a.bounty || 0) >= 5; });
      wanteds.sort(function (a, b) { return (b.bounty || 0) - (a.bounty || 0); });
      var self = this;
      var wantedHtml = wanteds.length ? wanteds.slice(0, 6).map(function (w) {
        var isHiddenUnder = (w.z < 0) && !w.isPlayer && !(p.x === w.x && p.y === w.y && p.z === w.z) &&
          !(Array.isArray(p.mapNotes) && p.mapNotes.some(function (mn) { return mn && mn.x === w.x && mn.y === w.y && mn.z === w.z; }));
        var fogText = isHiddenUnder ? "潜踪匿迹（暗处未明）" : self.getFogLocationInfo(p, w).text;
        return "<div class='list-row'>" +
          "<div><strong class='red'>【" + esc(w.name) + "】</strong> <span class='tag tag-red'>赏银 " + w.bounty + " 两</span>" +
          "<div class='muted' style='font-size:11px'>恶名 " + (w.infamy || 0) + " ｜ 风声：" + esc(fogText) + "</div></div>" +
          (!w.isPlayer ? ("<button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + w.id + "\")'>名刺</button>") : "") +
          "</div>";
      }).join("") : "<div class='muted' style='font-size:11.5px'>眼下洛州捕房暂无五两以上重案海捕逃犯。</div>";

      return this.renderModCard({ id: "mc_bd_gear", span: 4, badge: "百兵奇珍谱", title: "存世神兵名甲与先人遗器", body: gearHtml }) +
        this.renderModCard({ id: "mc_bd_rich", span: 4, badge: "河洛巨贾录", title: "商埠东家与豪商风评", body: richHtml }) +
        this.renderModCard({
          id: "mc_bd_fame",
          span: 4,
          badge: "风云与海捕",
          title: "河洛名宿谱 · 州衙海捕榜",
          body: "<div class='rel-group-head' style='margin-top:0'>武林成名宗师与名宿</div>" + masterHtml +
            "<div class='rel-group-head'>洛州镇守府海捕悬赏榜</div>" + wantedHtml
        });
    },

    // =========================================================================
    // 3. 【家史与跨世留痕】+ 双账本与世间孤冢总表
    // =========================================================================
    buildDynastyAndLedgersModuleHtml: function (s, p) {
      var self = this;
      var chrons = Array.isArray(s.dynastyChronicles) ? s.dynastyChronicles : [];
      var allAlive = ([p].concat(s.npcs || [])).filter(function (a) { return a && a.alive && a.weaponLegacyTag; });

      var heirloomHtml = allAlive.length ? allAlive.map(function (h) {
        return "<div class='list-row'><div><span class='tag tag-purple'>" + esc(h.weaponLegacyTag) + "</span> " +
          "<strong class='gold'>【" + esc(h.weaponName) + "(+" + (h.weaponBonus || 0) + ")】</strong>" +
          "<div class='muted' style='font-size:11px'>现佩于：【" + esc(h.name) + (h.isPlayer ? " (你)" : "") + "】腰间</div></div>" +
          (!h.isPlayer ? ("<button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + h.id + "\")'>名刺</button>") : "") +
          "</div>";
      }).join("") : "<div class='muted' style='font-size:11.5px'>尚无先人名兵（≥+18）流落江湖（先人佩带良兵名器命陨后将烙印隔世遗兵印记）。</div>";

      var chronHtml = chrons.length ? chrons.map(function (dc) {
        return "<div class='card' style='margin-bottom:6px'>" +
          "<div class='card-title'><span class='gold'>第 " + dc.gen + " 世 · 【" + esc(dc.name) + "】(" + dc.age + "岁·" + esc(dc.stance) + ")</span>" +
          "<span class='tag'>" + esc(dc.factionName + "·" + dc.rank) + "</span></div>" +
          "<div style='font-size:11.5px'>成名绝艺：" + esc(dc.bestSkillName) + "（" + dc.bestSkillLv + "级·" + esc(dc.bestSkillTier) + "）" +
          (dc.weaponName ? (" ｜ 生前佩兵：" + esc(dc.weaponName) + "(+" + (dc.weaponBonus || 0) + ")") : "") + "</div>" +
          "<div class='muted' style='font-size:11px;margin-top:2px'>卒于 " + esc(dc.deathDate) + "（" + esc(dc.cause) + "） · 立冢坐标 (" + dc.x + "," + dc.y + "," + dc.z + ")</div>" +
          "<div class='btn-grid' style='margin-top:5px'>" +
          (dc.graveId ? ("<button class='btn btn-sm btn-gold' onclick='LS.UI.showBiographyModalById(\"" + dc.graveId + "\", false)'>展读《本纪》</button>") : "") +
          "<button class='btn btn-sm' onclick='LS.UI.navToCoord(" + dc.x + "," + dc.y + "," + (dc.z >= 0 ? dc.z : 0) + ",\"先人遗冢\")'>凭吊路引 ▸</button>" +
          "</div></div>";
      }).join("") : "<div class='muted' style='font-size:11.5px'>当前尚处开篇第 1 世。待历世轮回后，此处将永久载录历代先人《本纪》、遗兵流转与自创山门兴衰。</div>";

      // 关系账本
      var relIds = Object.keys(p.relLedger || {});
      var relRankScore = function (rid) {
        var r = p.relLedger[rid] || {};
        var isKin = /义亲|结义|伴侣|师徒|亲子|义子|义父|生父|生母|先人/.test(r.title || "");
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
        return "<div class='list-row'>" +
          "<div><strong>" + esc(r.name) + "</strong> " +
          (r.title ? ("<span class='tag tag-gold'>" + esc(r.title) + "</span>") : "") +
          " <span class='muted' style='font-size:11px'>" + esc(fog.text) + "</span>" +
          (r.note ? ("<div class='gold' style='font-size:11px'>渊源：" + esc(r.note) + " <span class='muted'>(交集" + (r.met || 1) + "回)</span></div>") : "") +
          "<div style='font-size:11px'>好感<span class='green'>" + r.favor + "</span> ｜ 仇恨<span class='red'>" + r.hatred +
          "</span> ｜ 畏惧<span class='purple'>" + r.fear + "</span> ｜ 恩情<span class='gold'>" + r.grace + "</span></div></div>" +
          (target ? ("<button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + rid + "\")'>名刺</button>") : "") +
          "</div>";
      };

      var gBonds = [], gFeuds = [], gFriends = [];
      relIds.forEach(function (rid) {
        var r = p.relLedger[rid];
        if (!r) return;
        if (/义亲|结义|伴侣|师徒|亲子|义子|义父|生父|生母|先人旧恩/.test(r.title || "") || (r.favor || 0) >= 60 || (r.grace || 0) >= 12) gBonds.push(rid);
        else if ((r.hatred || 0) >= 20 || /仇|叛/.test(r.title || "")) gFeuds.push(rid);
        else if ((r.favor || 0) >= 12 || (r.grace || 0) > 0 || !!r.title) gFriends.push(rid);
      });
      var relSections = [];
      if (gBonds.length) relSections.push("<div class='rel-group-head' style='margin-top:0'>至亲名分与大恩莫逆 (" + gBonds.length + ")</div>" + gBonds.map(renderRelRow).join(""));
      if (gFeuds.length) relSections.push("<div class='rel-group-head'>宿怨恩仇 (" + gFeuds.length + ")</div>" + gFeuds.map(renderRelRow).join(""));
      if (gFriends.length) relSections.push("<div class='rel-group-head'>江湖熟人故旧 (" + gFriends.length + ")</div>" + gFriends.slice(0, 24).map(renderRelRow).join(""));
      var relHtml = relSections.length ? relSections.join("") : "<div class='muted'>尚未与江湖具名人物结下深厚因果。</div>";

      var lifeHtml = p.lifeLedger.length ? p.lifeLedger.slice(0, 28).map(function (e) {
        return "<div style='padding:4px 0;border-bottom:1px dashed var(--border);font-size:11.5px'>" +
          "<span class='muted'>[" + esc(e.date) + "]</span> " +
          (e.major ? "<span class='gold'>★ </span>" : "") + esc(e.text) + "</div>";
      }).join("") : "<div class='muted'>尚无重大人生经历。</div>";

      // 已知遗冢（仅展示前世遗冢、已发掘冢、或玩家同格/亲历手札探明之古墓，严守非天眼迷雾）
      var visibleGraves = (s.graves || []).filter(function (g) {
        if (!g) return false;
        if (g.isPlayerGen || g.looted) return true;
        if (g.x === p.x && g.y === p.y && (g.z === p.z || p.z === 0)) return true;
        return Array.isArray(p.mapNotes) && p.mapNotes.some(function (mn) { return mn && mn.x === g.x && mn.y === g.y; });
      });
      var graveHtml = visibleGraves.length ? visibleGraves.slice(0, 20).map(function (g) {
        var canDig = p.alive && !g.looted && g.x === p.x && g.y === p.y && g.z === p.z;
        var gw = g.wen !== undefined ? g.wen : (g.silver || 0) * 1000;
        return "<div class='list-row'>" +
          "<div><span class='" + (g.looted ? "muted" : "purple") + "'>【" + esc(g.name) + "】之" + (g.isDungeon ? "古墓" : "冢") + "</span> " +
          (g.isPlayerGen ? ("<span class='tag tag-gold'>第" + g.isPlayerGen + "世</span>") : "") +
          "<div class='muted' style='font-size:11px'>(" + g.x + "," + g.y + "," + g.z + ") ｜ " +
          (g.looted ? ("已被【" + esc(g.lootedBy) + "】发掘") : ("封存 " + LS.State.fmtWen(gw) + "·秘籍" + (g.manuals ? g.manuals.length : 0) + "册")) + "</div></div>" +
          "<div style='display:flex;gap:4px'>" +
          (canDig ? ("<button class='btn btn-sm btn-gold' onclick='LS.UI.doDigGrave(\"" + g.id + "\")'>" + (g.isDungeon ? "探墓" : "掘冢") + "</button>") : "") +
          "<button class='btn btn-sm' onclick='LS.UI.showBiographyModalById(\"" + g.id + "\", false)'>《本纪》</button>" +
          "</div></div>";
      }).join("") : "<div class='muted'>暂未探知历代先人或名宿孤冢。</div>";

      return this.renderModCard({
        id: "mc_dyn_chron",
        span: 6,
        badge: "跨世留痕",
        title: "历世先人《本纪》家史谱 (" + chrons.length + "世)",
        pinId: "pin_legacy",
        body: chronHtml + "<div class='rel-group-head'>现世流转之先人遗兵</div>" + heirloomHtml
      }) +
      this.renderModCard({
        id: "mc_dyn_rel",
        span: 6,
        badge: "人脉恩仇",
        title: "人物关系账本 (" + relIds.length + ")",
        body: relHtml
      }) +
      this.renderModCard({
        id: "mc_dyn_life",
        span: 6,
        badge: "本世履历",
        title: "本世重大经历 (" + p.lifeLedger.length + ")",
        body: lifeHtml
      }) +
      this.renderModCard({
        id: "mc_dyn_graves",
        span: 6,
        badge: "已探遗冢",
        title: "先人孤冢与已探古墓 (" + visibleGraves.length + ")",
        body: graveHtml
      });
    }
  });
})(window.LS = window.LS || {});
