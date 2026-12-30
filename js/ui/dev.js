(function (LS) {
  "use strict";

  // ===========================================================================
  // 开发者控制台调试命令集 (F12 输入 dev.help() 即可随时调测)
  // ===========================================================================
  LS.Dev = {
    help: function () {
      var verStr = (LS.Data && LS.Data.VERSION) ? LS.Data.VERSION : "EA v2.2.1_3";
      var msg = [
        "=== 《乱世》" + verStr + " 洛州界开发者控制台命令 (window.dev) ===",
        "dev.audit()                      -> ★ 一键打印五维生态、长线指标与 18项硬伤零容忍体检报表",
        "dev.destiny('破落书生', '男')    -> 重新抽取并落定指定出身/性别的同权开局命帖",
        "dev.skip(360, true)              -> 后台极速推演 N 天（第2参传 true 则主角中途意外殒命时自动轮回接续长线跑档）",
        "dev.arrest(12, false)            -> 将主角锁入【洛州州狱】测试服刑/越狱/证物房（第2参传 true 则打入10日死牢候斩）",
        "dev.industry()                   -> 打印全图 27 处定额实体铺面五岗花名册与每日分红明细",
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
        "dev.item('anvil_kit', 1)         -> 往行囊添加物品 (anvil_kit/primer/shovel/hook/torch/antipill/salve/neidan/detox/calm/venom/ore/herb/wine)",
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
      LS.State.ensureSkillLvWithAptFloor(p, id, Number(lv) || 0);
      LS.State.save(); LS.UI.renderAll();
      return LS.Data.getSkillName(id) + " -> " + p.skills[id].lv;
    },
    allSkills: function (lv) {
      var p = LS.State.current.player;
      var v = LS.State.clamp(Number(lv) || 60, 0, 220);
      Object.keys(p.skills).forEach(function (k) { LS.State.ensureSkillLvWithAptFloor(p, k, v); });
      LS.State.save(); LS.UI.renderAll();
      return "全部30项技艺已设为 " + v;
    },
    destiny: function (originTitle, gender) {
      var s = LS.State.current;
      if (!s || !LS.Destiny) return "Destiny 模块未加载";
      var cards = LS.Destiny.generateDraftCards(s, { originTitle: originTitle || "random", gender: gender || "random" });
      if (!cards.length) return "未能生成命帖";
      LS.Destiny.applyDestinyCard(s, cards[0], { keepUnconfirmedForUI: false });
      if (LS.UI && LS.UI.renderAll) LS.UI.renderAll(true);
      return "已落定命帖：【" + s.player.name + "】(" + s.player.origin + " · " + s.player.stance + ")";
    },
    item: function (id, count) {
      LS.State.addItem(LS.State.current.player, id, Number(count) || 1);
      LS.State.save(); LS.UI.renderAll();
      return "已添加 " + id + " x" + (Number(count) || 1);
    },
    skip: function (days, autoReincarnate) {
      var d = Math.min(3650, Math.max(1, Number(days) || 1));
      for (var i = 0; i < d; i++) {
        if (!LS.State.current.player.alive) {
          if (autoReincarnate) {
            LS.State.reincarnatePlayer();
            if (LS.UI && LS.UI.closeModal) LS.UI.closeModal();
          } else {
            break;
          }
        }
        LS.World.stepDay(false, true);
      }
      LS.State.save();
      if (LS.UI && LS.UI.renderAll) LS.UI.renderAll(true);
      return "已推演至 " + LS.State.formatDate() + " (Tick " + LS.State.current.tick + ")";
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
      return "已触发遗孤测试急报（" + cAge + "岁）";
    },
    dump: function () {
      var brief = LS.State.buildWorldBriefing();
      console.log(brief);
      console.log("完整世界状态对象：", LS.State.current);
      return brief;
    },

    arrest: function (days, deathRow) {
      var p = LS.State.current.player;
      if (LS.World && LS.World.arrestActor) {
        LS.World.arrestActor(p, Number(days) || 12, deathRow ? "测试重案·死牢待斩" : "测试滋事收押", { isDeathRow: !!deathRow });
      } else {
        p.x = 0; p.y = 0; p.z = 0;
        p.prison = { daysLeft: Number(days) || 12, crime: "测试收押", depth: 0, seizedItems: [], executionDays: deathRow ? 10 : null };
      }
      LS.State.save();
      if (LS.UI && LS.UI.renderAll) LS.UI.renderAll(true);
      return "主角已押入洛州州狱（刑期 " + (p.prison ? p.prison.daysLeft : 0) + " 日）";
    },

    industry: function () {
      var s = LS.State.current;
      var inds = (s && s.industries) || [];
      var rows = inds.map(function (ind) {
        var div = LS.Industry.calcEstateDailyNetWen(ind);
        return "[" + ind.cityName + "] " + ind.name + " (" + ind.type + ") | 东家:" + (ind.ownerName || "官牙待售") +
          " | 掌柜:" + (ind.managerId ? 1 : 0) + " 账房:" + (ind.accountantId ? 1 : 0) +
          " 专席:" + (ind.staffIds || []).length + "/" + ind.maxStaff + " 护院:" + (ind.guardId ? 1 : 0) +
          " 小工:" + (ind.apprenticeIds || []).length + "/" + (ind.maxApprentices || 3) +
          " | 契价:" + ind.deedPriceTaels + "两 | 日净:" + div.netWen + "文(亏空:" + (ind.embezzledPoolWen || 0) + "文)";
      });
      var out = "=== 洛州 " + inds.length + " 处定额实体铺面五岗运营总表 ===\n" + rows.join("\n");
      console.log(out);
      return out;
    },

    // v2.2.0 升级版五维生态体检与硬伤零容忍探针
    audit: function () {
      var s = LS.State.current;
      if (!s) return "世界尚未初始化";
      var p = s.player;
      var alive = s.npcs.filter(function (n) { return n && n.alive; });
      var lines = [];
      var verAudit = (LS.Data && LS.Data.VERSION) ? LS.Data.VERSION : "EA v2.2.1_3";
      lines.push("==================================================================");
      lines.push("【乱世 " + verAudit + " 生态体检探针报告】 " + LS.State.formatDate(s) + " (Tick " + s.tick + " · 第" + s.gen + "世)");
      lines.push("==================================================================");

      // 1. 九品身份收支与破产率表
      lines.push("\n[一、九品社会身份收支与破产监控] (破产定义：成年非流民总资产<40文 或 断粮>=2日)");
      var occStats = {};
      (LS.Data.NPC_OCCUPATIONS || []).forEach(function (o) {
        occStats[o.id] = { meta: o, count: 0, sumWen: 0, broke: 0, starving: 0, deluxe: 0 };
      });
      alive.forEach(function (n) {
        var oid = (LS.Industry && LS.Industry.deriveNpcOccupation) ? LS.Industry.deriveNpcOccupation(n) : (n.occupationId || "vagabond");
        n.occupationId = oid;
        if (!occStats[oid]) occStats[oid] = { meta: { id: oid, grade: 9, name: oid }, count: 0, sumWen: 0, broke: 0, starving: 0, deluxe: 0 };
        var st = occStats[oid];
        var tw = LS.State.getTotalWen(n);
        st.count++;
        st.sumWen += tw;
        if (tw < 40) st.broke++;
        if ((n.starveDays || 0) >= 2) st.starving++;
        if (n.lodging === "deluxe") st.deluxe++;
      });
      Object.keys(occStats).forEach(function (oid) {
        var st = occStats[oid];
        if (st.count === 0) return;
        var avg = Math.round(st.sumWen / st.count);
        var brokePct = ((st.broke / st.count) * 100).toFixed(1) + "%";
        lines.push(
          " · " + st.meta.grade + "品【" + st.meta.name + "】(" + st.count + "人) | 均资: " + LS.State.fmtWen(avg) +
          " | <40文比例: " + brokePct + " (" + st.broke + "人) | 饿>=2日: " + st.starving + "人 | 住上房: " + st.deluxe + "人"
        );
      });

      var mers = alive.filter(function (n) { return n.roleTag === "四方行商"; });
      var merBroke = mers.filter(function (n) { return LS.State.getTotalWen(n) < 300 || (n.starveDays || 0) >= 1; }).length;
      var merActive = mers.filter(function (n) { return LS.State.getCargoUsed(n) > 0 || !!n.merchantTargetSrc; }).length;
      var outWanderers = alive.filter(function (n) { return !!n.outsideSect && !n.factionId; });
      var outStarve = outWanderers.filter(function (n) { return (n.starveDays || 0) >= 2; }).length;
      var indepMasters = alive.filter(function (n) { return !n.factionId && (n.roleTag === "坐堂名医" || n.roleTag === "铸兵名匠" || n.roleTag === "隐世术士"); }).length;
      lines.push(
        " ★ 重点监控 -> 四方行商: " + mers.length + "人 (破产/挨饿: " + merBroke + "人 · 跑商中: " + merActive + "人) | " +
        "独立名医/名匠/术士: " + indepMasters + "人 | 外州九派游侠: " + outWanderers.length + "人 (饿>=2日: " + outStarve + "人)"
      );

      // 2. 治安两段暴露、躲风声与刑罚漏斗
      var ast = s.auditStats || {};
      var curJailed = alive.filter(function (n) { return !!n.prison; }).length + (p && p.prison ? 1 : 0);
      var curCangue = alive.filter(function (n) { return !!n.cangue || (n.cangueDays || 0) > 0; }).length + (p && (p.cangue || p.cangueDays > 0) ? 1 : 0);
      var curTattoo = alive.filter(function (n) { return Array.isArray(n.tattoos) && n.tattoos.length > 0; }).length;
      var curHeatCnt = alive.filter(function (n) { return n.heatSpot && (n.heatSpot.untilTick || 0) >= s.tick; }).length;
      var richThiefCnt = alive.filter(function (n) {
        if ((n.estates && n.estates.length > 0) || LS.State.getTotalWen(n) >= 18000) {
          return (n.lifeLedger || []).some(function (e) { return /行窃|暗窃/.test(e.text || ""); });
        }
        return false;
      }).length;
      lines.push("\n[二、乱世两段暴露治安、局部躲风声与刑罚漏斗]");
      lines.push(
        " · 微罪笞杖: " + (ast.flogged || 0) + "人次 | 街头枷号: " + (ast.cangued || 0) + "人次 (当前戴枷 " + curCangue + "人)" +
        " | 州狱累计收押: " + (ast.jailedTotal || 0) + "人次 (当前在押 " + curJailed + "人) | 当前躲风声中: " + curHeatCnt + "人"
      );
      lines.push(
        " · 刺配黥面: " + (ast.tattooed || 0) + "人次 (现存 " + curTattoo + "人) | 死牢问斩: " + (ast.executed || 0) + "人" +
        " | 证物房贪墨流拍: " + (ast.embezzled || 0) + "件 | 越狱(成/试): " + (ast.prisonBreaks || 0) + "/" + (ast.prisonBreakAttempts || 0) +
        "次 | 劫狱(成/试): " + (ast.prisonRaids || 0) + "/" + (ast.prisonRaidAttempts || 0) + "次"
      );
      lines.push(
        " · 城镇交锋: " + (ast.townDuels || 0) + "场 | 城镇命案: " + (ast.townKills || 0) + "人 | 荒野/暗渠命案: " + (ast.wildKills || 0) + "人" +
        " | 东家/巨富行窃记录人数: " + richThiefCnt + "人 | 现存遗冢: " + s.graves.length + "座"
      );
      var sumHouseholds = Object.keys(LS.Data.LANDMARKS || {}).reduce(function (accH, xy) {
        var ndH = s.nodes && s.nodes[xy + ",0"];
        return accH + ((ndH && ndH.households !== undefined) ? ndH.households : (LS.Data.LANDMARKS[xy].baseHouseholds || 300));
      }, 0);
      var sumBasePop = (s.factions || []).reduce(function (accP, f) { return accP + (f.basePop || 0); }, 0);
      var namedAliveTotal = alive.length + (p && p.alive ? 1 : 0);
      lines.push(
        " · 人口与生死总账(无封顶): 全图具名活人 " + namedAliveTotal + "人(NPC " + alive.length + "+主角" + (p && p.alive ? 1 : 0) + ")" +
        " | 城池总民户: " + sumHouseholds + "户 | 门派外院总丁口: " + sumBasePop + "人" +
        " | 累计新生降世: " + (ast.birthsTotal || 0) + "人 | 累计寿终正寝: " + (ast.naturalOldDeaths || 0) + "人 | 沉疴崩发: " + (ast.chronicDeaths || 0) + "人"
      );

      // 3. 五大商埠收敛、定额铺面与神兵出世健康度
      var totalMarketCells = 0;
      var postStationCells = 0;
      for (var gx = -6; gx <= 6; gx++) {
        for (var gy = -6; gy <= 6; gy++) {
          var gt = LS.World.getTerrainAt(gx, gy, 0);
          if (gt.hasMarket) totalMarketCells++;
          if (gt.hasPostStation) postStationCells++;
        }
      }
      var inds = s.industries || [];
      var ownedCnt = inds.filter(function (x) { return !!x.ownerId; }).length;
      var aucCnt = inds.filter(function (x) { return !!x.inAuction; }).length;
      var vacantCnt = inds.length - ownedCnt - aucCnt;
      var mgrCnt = inds.filter(function (x) { return !!x.managerId; }).length;
      var accCnt = inds.filter(function (x) { return !!x.accountantId; }).length;
      var grdCnt = inds.filter(function (x) { return !!x.guardId; }).length;
      var staffCnt = inds.reduce(function (acc, x) { return acc + (x.staffIds ? x.staffIds.length : 0); }, 0);
      var appCnt = inds.reduce(function (acc, x) { return acc + (x.apprenticeIds ? x.apprenticeIds.length : 0); }, 0);
      var nets = inds.map(function (x) { return LS.Industry.calcEstateDailyNetWen(x).netWen; });
      var minNet = nets.length ? Math.min.apply(null, nets) : 0;
      var maxNet = nets.length ? Math.max.apply(null, nets) : 0;
      lines.push("\n[三、五大商埠收敛、27处五岗定额铺面与五城实时粮价]");
      lines.push(
        " · 全图商埠总数: " + totalMarketCells + "处 (目标恒为5处) | 极简官道/塞外驿站: " + postStationCells + "处" +
        " | 铺面(" + inds.length + "处): 有主" + ownedCnt + "/空置" + vacantCnt + "/待拍" + aucCnt +
        " | 五岗(掌柜" + mgrCnt + "/账房" + accCnt + "/专席" + staffCnt + "/护院" + grdCnt + "/小工" + appCnt + ") | 日净利: " + minNet + "~" + maxNet + "文"
      );
      var grainLine = (LS.Data.MARKET_HUBS || []).map(function (xy) {
        var parts = xy.split(",");
        var gm = LS.World.getLocalGrainMult(Number(parts[0]), Number(parts[1]));
        var dis = LS.World.getDisasterAt(Number(parts[0]), Number(parts[1]));
        var lmName = (LS.Data.LANDMARKS && LS.Data.LANDMARKS[xy]) ? LS.Data.LANDMARKS[xy].name : xy;
        return lmName + ":" + gm.toFixed(2) + "x" + (dis ? ("(" + dis.name + ")") : "");
      }).join(" | ");
      lines.push(" · 五大商埠粮价: " + grainLine);

      // 4. 九品兵甲、生理伤毒与全套硬伤零容忍核查
      var stag15 = alive.filter(function (n) { return (n.poisons.stagnant || 0) >= 15; }).length;
      var blood28 = alive.filter(function (n) { return (n.poisons.blood || 0) >= 28; }).length;
      var hunger2 = alive.filter(function (n) { return (n.starveDays || 0) >= 4; }).length;
      var outerSect = alive.filter(function (n) { return n.factionId && !LS.State.isChild(n) && n.rankLv === 0; });
      var outerTrained = outerSect.filter(function (n) { return LS.Combat.getBestCombatSkill(n).lv >= 15 || LS.State.getLiteracyPct(n) >= 15; }).length;

      var minorMaxMartial = 0;
      var maxKoucai = 0;
      var staleTagCnt = 0;
      var frozenDutyTagCnt = 0;
      var expiredSchemeLockCnt = 0;
      var sectPrivateStaffCnt = 0;
      var staleWandererTagCnt = 0;
      var skillOverCapCnt = 0;
      var richStarveCnt = 0;
      var orthodoxTattooCnt = 0;
      var ghostRetainerCnt = 0;
      var jailedCargoCnt = 0;
      var shaolinSharpViolationCnt = 0;
      var secularDharmaLeakCnt = 0;
      var adultWarriors = 0;
      var matchedWeaponWarriors = 0;
      var elderHighBookCnt = 0;
      var elderTotalCnt = 0;
      var overForgeCapCnt = 0;
      var hollowElderCnt = 0;
      var tier4SmithCnt = 0;
      var tier4DocCnt = 0;
      var divWepCnt = 0;
      var hiArmorCnt = 0;
      var adultPowers = [];
      var martialTierBuckets = [0, 0, 0, 0, 0, 0];

      alive.concat(p && p.alive ? [p] : []).forEach(function (a, idxAll) {
        if (LS.Data.getGearForgeMaxBonus) {
          var wMaxB = LS.Data.getGearForgeMaxBonus(a.weaponId || "w_dagger", false);
          var aMaxB = LS.Data.getGearForgeMaxBonus(a.armorId || "a_cloth", true);
          if ((a.weaponBonus || 0) > wMaxB || (a.armorBonus || 0) > aMaxB) overForgeCapCnt++;
        }
        if ((a.weaponBonus || 0) >= 25) divWepCnt++;
        if ((a.armorBonus || 0) >= 20) hiArmorCnt++;
        if (!LS.State.isChild(a)) {
          adultPowers.push(LS.Combat.calcPower(a));
          var bestM = LS.Combat.getBestCombatSkill(a).lv;
          var tIdx = LS.State.getSkillTierIndex ? LS.State.getSkillTierIndex(bestM) : 0;
          martialTierBuckets[LS.State.clamp(tIdx, 0, 5)]++;
          if (a.skills && a.skills.duanzao && a.skills.duanzao.lv >= 96) tier4SmithCnt++;
          if (a.skills && a.skills.yishu && a.skills.yishu.lv >= 96) tier4DocCnt++;
          if (!a.isPlayer && a.factionId && a.rankLv >= 3 && ((a.skills && a.skills.neigong && a.skills.neigong.lv) || 0) < 45) {
            hollowElderCnt++;
          }
        }
        if (LS.State.isChild(a)) {
          var km = LS.Combat.getBestCombatSkill(a).lv;
          if (km > minorMaxMartial) minorMaxMartial = km;
        } else {
          var bestSk = LS.Combat.getBestCombatSkill(a);
          if (bestSk.lv >= 18 && a.roleTag !== "四方行商") {
            adultWarriors++;
            if (bestSk.matchRatio >= 0.99 && a.weaponId !== "w_dagger") matchedWeaponWarriors++;
          }
        }
        var kc = (a.skills && a.skills.koucai) ? a.skills.koucai.lv : 0;
        if (kc > maxKoucai) maxKoucai = kc;

        if ((!a.prison && !a.cangue && (a.cangueDays || 0) <= 0 && /囹圄|死牢|枷号/.test(a.activeOverrideTag || "")) ||
            ((a.prison || a.cangue || (a.cangueDays || 0) > 0) && !/囹圄|死牢|枷号/.test(a.activeOverrideTag || ""))) {
          staleTagCnt++;
        }
        if (a.prison && LS.State.getCargoUsed(a) > 0) {
          jailedCargoCnt++;
        }
        if (!a.isPlayer && /门派当差/.test(a.activeOverrideTag || "")) {
          var df = a.factionId ? LS.State.getFaction(a.factionId) : null;
          var q = LS.State.getDutyQuota(a);
          if (!df || a.x !== df.x || a.y !== df.y || (a.monthDutyDays || 0) > q) {
            frozenDutyTagCnt++;
          }
        }
        if (a.schemingTargetId && s.tick > (a.schemingUntilTick || 0) + 4) {
          expiredSchemeLockCnt++;
        }
        if (a.factionId && a.jobSlotId) {
          sectPrivateStaffCnt++;
        }
        if (a.factionId && (a.outsideSect || /游侠$/.test(a.roleTag || ""))) {
          staleWandererTagCnt++;
        }
        var hasOver = Object.keys(a.skills || {}).some(function (skId) {
          return a.skills[skId].lv > LS.State.getEffectiveSkillCap(a, skId);
        });
        if (hasOver) skillOverCapCnt++;

        if (a.factionId === "sect_shaolin" && !LS.State.isChild(a) && a.weaponId !== "w_dagger") {
          var wm = LS.Data.getWeaponMeta(a.weaponId);
          var isBladeMaster = (wm && wm.skill === "daofa" && a.skills.daofa && a.skills.daofa.lv >= 45);
          if (wm && wm.style === "sharp" && !isBladeMaster) shaolinSharpViolationCnt++;
        }
        if (a.factionId !== "sect_shaolin" && a.name && a.name.charAt(0) === "释") {
          secularDharmaLeakCnt++;
        }

        if ((a.starveDays || 0) >= 2 && (a.bankWen || 0) >= 300) {
          richStarveCnt++;
        }
        if (a.factionId && Array.isArray(a.tattoos) && a.tattoos.indexOf("黥面罪徒") !== -1) {
          var tf = LS.State.getFaction(a.factionId);
          if (tf && (tf.righteous || tf.line === "court")) orthodoxTattooCnt++;
        }
        if (a.factionId && a.partyLeaderId) {
          var ld = LS.State.findActor(a.partyLeaderId);
          if (ld && Array.isArray(ld.expelledFactions) && ld.expelledFactions.indexOf(a.factionId) !== -1) {
            ghostRetainerCnt++;
          }
        }
        if (!a.isPlayer && a.factionId && a.rankLv >= 3) {
          elderTotalCnt++;
          var hasHigh = Object.keys(a.bookProgress || {}).some(function (bid) {
            var bm = LS.Data.getManualMeta(bid);
            return bm && bm.grade <= 5;
          });
          if (hasHigh) elderHighBookCnt++;
        }
      });
      var badDaggerGraveCnt = (s.graves || []).filter(function (g) {
        return g && g.weaponId === "w_dagger" && (g.weaponBonus || 0) > 0;
      }).length;
      var deadInPrisonCnt = ([p].concat(s.npcs || [])).filter(function (a) {
        return a && !a.alive && !!a.prison;
      }).length;
      var courtWantedSelfCnt = alive.concat(p && p.alive ? [p] : []).filter(function (a) {
        return a && a.factionId === "gov_luozhou" && (a.bounty || 0) > 0;
      }).length;
      var dualLeaderCnt = (s.factions || []).filter(function (f) {
        var topR = f.isHQ ? 5 : (f.maxRankLv || 3);
        var holders = alive.concat(p && p.alive ? [p] : []).filter(function (a) {
          return a && a.factionId === f.id && a.rankLv === topR && !a.isInspector;
        });
        return holders.length > 1;
      }).length;

      (s.factions || []).forEach(function (f) {
        if (f && /^释氏/.test(f.name || "")) secularDharmaLeakCnt++;
      });
      var unmotAssCnt = ast.unmotivatedAssassins || 0;
      var allAliveWithP = alive.concat(p && p.alive ? [p] : []);
      var facPowLine = (s.factions || []).map(function (f) {
        var cap = (LS.World && LS.World.calcFactionPowerCap) ? LS.World.calcFactionPowerCap(f) : 500;
        var memCnt = allAliveWithP.filter(function (a) { return a && a.factionId === f.id && !a.isInspector; }).length;
        return f.name.split("·")[0] + ":" + f.power + "/" + cap + "(" + memCnt + "人·" + f.wealth + "两)";
      }).join(" | ");

      adultPowers.sort(function (a, b) { return b - a; });
      var pTop1 = adultPowers[0] || 0;
      var pTop5 = adultPowers[Math.min(4, Math.max(0, adultPowers.length - 1))] || 0;
      var pTop20 = adultPowers[Math.min(19, Math.max(0, adultPowers.length - 1))] || 0;
      var pMed = adultPowers[Math.floor(adultPowers.length / 2)] || 0;

      lines.push("\n[四、六阶武道梯队、稀缺神装与 v2.1.5 18项硬伤零容忍监控]");
      lines.push(" · 势力兵威/软上限(公库) -> " + facPowLine);
      lines.push(
        " · 战力与六阶分布 -> Top1:" + pTop1 + " | Top5:" + pTop5 + " | Top20:" + pTop20 + " | 成年中位:" + pMed +
        " | 武道一~六阶人数: [" + martialTierBuckets.join(" / ") + "] | 累计破阶:" + (ast.tierBreakthroughs || 0) + "次"
      );
      lines.push(
        " · 百工与神装控阶 -> 四阶名匠(≥96):" + tier4SmithCnt + "人 | 四阶名医(≥96):" + tier4DocCnt + "人 | 名匠神兵出世:" +
        (ast.divineForged || 0) + "柄 | 存世神兵(≥+25):" + divWepCnt + "柄 | 宝甲(≥+20):" + hiArmorCnt + "件 | 对口持兵率:" +
        (adultWarriors ? ((matchedWeaponWarriors / adultWarriors) * 100).toFixed(1) : "0.0") + "% | 少林违佩利刃:" + shaolinSharpViolationCnt + "人"
      );
      lines.push(
        " · 生理与门派 -> 郁毒>=15: " + stag15 + "人 | 血毒>=28: " + blood28 + "人 | 二三阶饥饿: " + hunger2 + "人" +
        " | 藏经阁请书: " + (ast.vaultRedeemed || 0) + "册 | 外门成长: " + outerTrained + "/" + outerSect.length + "人 | 长老持<=5品: " + elderHighBookCnt + "/" + elderTotalCnt + "人"
      );
      lines.push(
        " · 硬伤零容忍(18项须全0) -> 狱枷残留:" + staleTagCnt + " | 亡者狱籍:" + deadInPrisonCnt + " | 在押携货担:" + jailedCargoCnt + " | 现役官差背海捕:" + courtWantedSelfCnt +
        " | 一门双魁首:" + dualLeaderCnt + " | 跨日焊死当差:" + frozenDutyTagCnt + " | 铺垫过期未清:" + expiredSchemeLockCnt +
        " | 入派兼私人挂职:" + sectPrivateStaffCnt + " | 入派留游侠头衔:" + staleWandererTagCnt + " | 等级超资质上限:" + skillOverCapCnt +
        " | 短刃伪遗兵冢:" + badDaggerGraveCnt + " | 揣票断粮:" + richStarveCnt + " | 正道黥面:" + orthodoxTattooCnt + " | 随叛流亡门人:" + ghostRetainerCnt +
        " | 在俗法号残留:" + secularDharmaLeakCnt + " | 无仇乱买凶:" + unmotAssCnt + " | 超胚伪神兵:" + overForgeCapCnt + " | 空心高层:" + hollowElderCnt
      );
      var pBestSk = LS.Combat.getBestCombatSkill(p);
      lines.push(
        " · 主角现状: 【" + p.name + "】" + p.age + "岁(" + p.stance + ") | 战力:" + LS.Combat.calcPower(p) +
        " | 主修:" + pBestSk.name + "(" + pBestSk.lv + "级·" + LS.State.getSkillTierLabel(pBestSk.id, pBestSk.lv) + ")/内功:" + p.skills.neigong.lv +
        " | 资产:" + LS.State.fmtWen(LS.State.getTotalWen(p)) + " | 兵刃:" + p.weaponName + "(+" + (p.weaponBonus || 0) + ") | 声望:" + (p.fame || 0) +
        " | 秘籍:" + Object.keys(p.bookProgress || {}).length + "册 | 恒产:" + (p.estates ? p.estates.length : 0) + "处 | 挂职:" + (p.jobSlotId || "无")
      );

      // 5. 动态大五人格与全因素概率生态体检
      var traitKeys = [
        { k: "kindness", n: "仁善" }, { k: "discipline", n: "自律" },
        { k: "social", n: "社交" }, { k: "explore", n: "探索" }, { k: "sensitivity", n: "敏感" }
      ];
      var b5Parts = traitKeys.map(function (tk) {
        var vals = alive.map(function (n) { return (n.hidden && n.hidden[tk.k] !== undefined) ? n.hidden[tk.k] : 50; });
        var avg = vals.length ? vals.reduce(function (a, b) { return a + b; }, 0) / vals.length : 50;
        var variance = vals.length ? vals.reduce(function (a, b) { return a + Math.pow(b - avg, 2); }, 0) / vals.length : 0;
        return tk.n + ":" + avg.toFixed(1) + "(σ=" + Math.sqrt(variance).toFixed(1) + ")";
      });
      var stMap = { "刚正": 0, "仁厚": 0, "中庸": 0, "叛逆": 0, "唯我": 0 };
      var maxNemCnt = 0;
      var maxNemName = "无";
      alive.forEach(function (n) {
        if (stMap[n.stance] !== undefined) stMap[n.stance]++;
        var nemCnt = 0;
        Object.keys(n.relLedger || {}).forEach(function (rid) {
          if (n.relLedger[rid] && (n.relLedger[rid].hatred || 0) >= 65) nemCnt++;
        });
        if (nemCnt > maxNemCnt) { maxNemCnt = nemCnt; maxNemName = n.name + "(" + n.id + ")"; }
      });
      var stLine = Object.keys(stMap).map(function (st) {
        var pct = alive.length ? ((stMap[st] / alive.length) * 100).toFixed(1) : "0.0";
        return st + ":" + stMap[st] + "(" + pct + "%)";
      }).join(" | ");
      var sPos = ast.socialPositive || 0;
      var sSkip = ast.socialSkip || 0;
      var sOpen = ast.socialOpen || 0;
      var sSch = ast.socialScheme || 0;
      var sTot = Math.max(1, sPos + sSkip + sOpen + sSch);
      var activeParties = alive.filter(function (n) { return !n.partyLeaderId && n.partyMembers && n.partyMembers.length > 0; }).length;
      lines.push("\n[五、动态大五人格与全因素概率生态体检]");
      lines.push(" · 大五均值与离散度: " + b5Parts.join(" | "));
      lines.push(" · 五立场人口占比: " + stLine);
      lines.push(
        " · 人际推演构成: 正向 " + sPos + "(" + ((sPos / sTot) * 100).toFixed(1) + "%) | 跳过 " + sSkip + "(" + ((sSkip / sTot) * 100).toFixed(1) +
        "%) | 明攻拿人 " + sOpen + "(" + ((sOpen / sTot) * 100).toFixed(1) + "%) | 暗中阴招 " + sSch + "(" + ((sSch / sTot) * 100).toFixed(1) + "%)"
      );
      lines.push(
        " · NPC自主重关系: 结义 " + (ast.npcSworn || 0) + "对 | 成亲 " + (ast.npcRomance || 0) + "对 | 组队 " + (ast.npcParty || 0) +
        "次 (现存江湖小队 " + activeParties + "支) | 同格助拳 " + (ast.allyAssists || 0) + "次 | 刑堂清退 " + (ast.sectPurged || 0) + "人 / 和平销籍 " + (ast.peacefulLeftSect || 0) + "人"
      );
      var totalRelEdges = Object.keys(p.relLedger || {}).length;
      var zeroRelEdges = 0;
      var passerEdges = 0;
      var friendEdges = 0;
      var bondFeudEdges = 0;
      var malCnt = { covet: 0, envy: 0, suspicion: 0, scorn: 0, leverage: 0 };
      var medToxDesyncCnt = 0;
      ([p].concat(s.npcs || [])).forEach(function (ac) {
        if (ac && ac.alive && ac.skills && ac.skills.yishu && ac.skills.dushu && ac.skills.yishu.apt !== ac.skills.dushu.apt) {
          medToxDesyncCnt++;
        }
        if (!ac || !ac.relLedger) return;
        if (!ac.isPlayer) totalRelEdges += Object.keys(ac.relLedger).length;
        Object.keys(ac.relLedger).forEach(function (rk) {
          var rv = ac.relLedger[rk];
          if (!rv) return;
          if ((rv.covet || 0) > 0) malCnt.covet++;
          if ((rv.envy || 0) > 0) malCnt.envy++;
          if ((rv.suspicion || 0) > 0) malCnt.suspicion++;
          if ((rv.scorn || 0) > 0) malCnt.scorn++;
          if ((rv.leverage || 0) > 0) malCnt.leverage++;
          var anyVal = LS.State.hasAnyRelValue ? LS.State.hasAnyRelValue(rv) : !!(rv.favor || rv.hatred || rv.fear || rv.grace || rv.title);
          if (!anyVal) zeroRelEdges++;
          else if (rv.title || (rv.grace || 0) >= 10 || (rv.favor || 0) >= 60 || (rv.hatred || 0) > 0) bondFeudEdges++;
          else if ((rv.favor || 0) >= 15) friendEdges++;
          else passerEdges++;
        });
      });
      var packedStrLen = LS.State.packWorldForSave ? JSON.stringify(LS.State.packWorldForSave(s)).length : JSON.stringify(s).length;
      var repCnt = Array.isArray(s.monthlyReports) ? s.monthlyReports.length : 0;
      var chronCnt = Array.isArray(s.dynastyChronicles) ? s.dynastyChronicles.length : 0;
      var legacyWepCnt = allAliveWithP.filter(function (a) { return !!(a && a.weaponLegacyTag); }).length;
      lines.push(" · 五维单向暗恶意边数: 觊觎:" + malCnt.covet + " | 嫉恨:" + malCnt.envy + " | 猜忌:" + malCnt.suspicion + " | 轻慢:" + malCnt.scorn + " | 把柄:" + malCnt.leverage + " | 医毒资质失步:" + medToxDesyncCnt);
      lines.push(" · 最高死仇靶心监控: " + maxNemName + " (账本死仇数: " + maxNemCnt + ")");
      lines.push(" · 月报与跨世家史: 月报归档 " + repCnt + "/12 期 | 历世《本纪》 " + chronCnt + " 卷 | 现世佩带先人遗兵 " + legacyWepCnt + " 柄 | 主角常业ID: " + (p ? p.occupationId : "无"));
      var storeMode = (LS.Storage && LS.Storage.mode) ? LS.Storage.mode : "localstorage";
      lines.push(" · 存档体积与关系代谢: 脱水紧凑 " + (packedStrLen / 1024).toFixed(1) + " KB (" + storeMode + ") | 关系总边数 " + totalRelEdges + " 条 (过客/暗流:" + passerEdges + " / 熟人:" + friendEdges + " / 羁绊恩仇:" + bondFeudEdges + " / 零空壳:" + zeroRelEdges + ")");

      var report = lines.join("\n");
      console.log(report);
      return report;
    }
  };
  window.dev = LS.Dev;

  window.addEventListener("DOMContentLoaded", function () {
    var closeBtn = document.getElementById("modal-close");
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        if (LS.UI && LS.UI._destinyActiveModal && LS.State.current && !LS.State.current.destinyConfirmed) {
          LS.UI.confirmDestinyChoice(0);
        }
      }, true);
    }
    LS.UI.init();
    if (window.console && console.info) {
      var bootVer = (LS.Data && LS.Data.VERSION) ? LS.Data.VERSION : "EA v2.2.1_3";
      console.info("《乱世》" + bootVer + " 洛州界已就绪。按 F12 在控制台输入 dev.help() 或 dev.audit() 可查看调试与五维生态体检报表。");
    }
  });
})(window.LS = window.LS || {});
