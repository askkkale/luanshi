(function (LS) {
  "use strict";

  LS.UI = LS.UI || {};

  function esc(str) { return LS.UI.esc(str); }
  function escJsArg(str) { return LS.UI.escJsArg(str); }

  LS.extend(LS.UI, {
    buildPrisonWorkbenchHtml: function (s, p) {
      var pr = p.prison;
      if (!pr) return "";
      var isDeath = !!pr.executionDays;
      var isCorrupt = LS.World.isCorruptGovernor && LS.World.isCorruptGovernor();
      var bailFee = LS.World.calcBailCostWen ? LS.World.calcBailCostWen(p) : 0;
      var depthNames = ["一层 · 号房铁镣与栅门", "二层 · 幽暗狱道与证物房", "三层 · 瓮城铁闸 / 水牢暗栅"];
      var curDepth = pr.depth || 0;
      var inmates = (LS.World.getJailedActors ? LS.World.getJailedActors() : []).filter(function (x) { return x.id !== p.id; });
      var seizedList = (pr.seizedItems || []).map(function (it) { return "【" + esc(it.name) + (it.bonus ? ("+" + it.bonus) : "") + "】"; }).join("、");
      var embList = (pr.embezzledNames || []).map(function (nm) { return "<span class='red'>" + esc(nm) + "</span>"; }).join("、");

      var breakBtns = "";
      if (curDepth === 0) {
        breakBtns =
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.doPrisonBreak(\"pick\")'>巧工暗撬号锁 (+1日)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.doPrisonBreak(\"force\")'>气力硬挣铁镣 (双臂擦伤·+1日)</button>" +
          (inmates.length > 0 ? "<button class='btn btn-sm btn-danger' onclick='LS.UI.doPrisonBreak(\"riot\")'>撬锁并煽动群囚暴动 (+1日)</button>" : "");
      } else if (curDepth === 1) {
        breakBtns =
          ((pr.seizedItems && pr.seizedItems.length > 0)
            ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.doPrisonBreak(\"loot_gear\")'>潜越巡哨并撬【证物房】夺回兵甲 (+1日)</button>"
            : "") +
          "<button class='btn btn-sm' onclick='LS.UI.doPrisonBreak(\"skip_gear\")'>不入证物房，摸黑潜过牢头 (+1日)</button>";
      } else {
        breakBtns =
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.doPrisonBreak(\"canal\")'>凿穿水牢铁栅 → 直钻 (0,0,-1) 暗渠鬼市 (+1日)</button>" +
          "<button class='btn btn-sm btn-danger' onclick='LS.UI.doPrisonBreak(\"gate\")'>夺刃硬闯地面瓮城杀出州狱 (+1日)</button>";
      }

      var inmateHtml = inmates.length ? inmates.map(function (inm) {
        return "<div class='list-row'><div><strong>" + esc(inm.name) + "</strong> <span class='muted'>(" + esc(inm.rank) + " · " + esc(inm.prison.crime) + " · 余" + inm.prison.daysLeft + "日)</span></div>" +
          "<div style='display:flex;gap:4px'>" +
          "<button class='btn btn-sm' onclick='LS.UI.doPrisonAct(\"chat\",\"" + inm.id + "\")'>结交</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.doPrisonAct(\"spar\",\"" + inm.id + "\")'>黑拳</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + inm.id + "\")'>档案</button></div></div>";
      }).join("") : "<div class='muted' style='font-size:11.5px'>眼下监区并无其他具名重犯同押。</div>";

      return "<div class='prison-banner'>" +
        "<div style='font-size:12px;margin-bottom:4px'>案由：<strong class='gold'>" + esc(pr.crime) + "</strong> ｜ " +
        (isDeath ? ("<span class='tag tag-red'>死牢余 " + pr.executionDays + " 日</span>") : ("<span class='tag tag-gold'>余刑 " + pr.daysLeft + " 日</span>")) +
        " ｜ 位置：<span class='gold'>" + depthNames[curDepth] + "</span></div>" +
        "<div class='muted' style='font-size:11.5px'>二层【证物房】暂扣：" + (seizedList || "无随身重器") +
        (embList ? (" ｜ <span class='red'>已被牢头私吞流拍鬼市：</span>" + embList) : "") + "</div>" +
        "<div class='btn-grid' style='margin-top:6px'>" +
        "<button class='btn btn-sm btn-gold' onclick='LS.UI.doPrisonAct(\"meditate\")'>闭目调息逼毒 (+1日)</button>" +
        "<button class='btn btn-sm' onclick='LS.UI.doPrisonAct(\"train\")'>号房拳脚苦练 (+1日)</button>" +
        (!pr.bribedEntry ? "<button class='btn btn-sm' onclick='LS.UI.doJailBribe()'>塞260文打点牢头</button>" : "<span class='tag tag-green'>已打点享净食</span>") +
        (!isDeath
          ? ("<button class='btn btn-sm btn-gold' onclick='LS.UI.doBailSelf()'>纳银保释 (" + LS.State.fmtWen(bailFee) + ")</button>")
          : (isCorrupt ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.doBribeDeathRow()'>散财22两买通贪官改判</button>" : "<span class='tag tag-red'>清官主政不准赎死罪</span>")) +
        "</div></div>" +
        "<div class='card' style='border-color:var(--gold)'><div class='card-title'><span>三层立体【越狱小副本】（水牢直通 Z=-1 暗渠鬼市）</span><span>体力 " + p.stamina + "/100</span></div><div class='btn-grid'>" + breakBtns + "</div></div>" +
        "<div class='card'><div class='card-title'><span>同监囚徒 (" + inmates.length + "人)</span></div>" + inmateHtml + "</div>";
    },

    // 按角色多重身份动态生成个人专属职业卡片集
    buildDynamicRoleCardsHtml: function (s, p) {
      if (p.prison) {
        return this.renderModCard({
          id: "mc_role_prison",
          span: 12,
          badge: "身陷囹圄",
          title: "洛州州狱 · 服刑保释与越狱行事台",
          borderColor: "var(--red)",
          noFold: true,
          body: this.buildPrisonWorkbenchHtml(s, p)
        });
      }

      var cards = [];
      var myFac = LS.State.getFaction(p.factionId);
      var mySlot = p.jobSlotId ? LS.Industry.getIndustryById(p.jobSlotId) : null;
      var myEstates = (p.estates || []).map(function (eid) { return LS.Industry.getIndustryById(eid); }).filter(Boolean);

      if (myFac) {
        var quota = LS.State.getDutyQuota(p);
        var isLeader = myFac.leaderId === p.id;
        cards.push(this.renderModCard({
          id: "mc_role_faction",
          span: (mySlot || myEstates.length) ? 6 : 12,
          badge: myFac.line === "court" ? "官职差遣" : "宗门职司",
          title: "【" + myFac.name + "】· " + p.rank,
          sub: "贡献 " + (p.contrib || 0),
          body:
            "<div style='font-size:12px;margin-bottom:6px'>本月考勤：" +
            (quota > 0 ? ("<strong class='" + ((p.monthDutyDays || 0) >= quota ? "green" : "gold") + "'>" + (p.monthDutyDays || 0) + "/" + quota + " 日</strong>") : "<span class='green'>高层免打卡应卯</span>") +
            " ｜ 功绩 " + (p.merit || 0) + " ｜ 驻地 (" + myFac.x + "," + myFac.y + "," + myFac.z + ")</div>" +
            "<div class='btn-grid'>" +
            (!isLeader ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.doPromote()'>叙功晋升 / 满席较艺</button>" : "") +
            "<button class='btn btn-sm btn-gold' onclick='LS.UI.openVaultModal()'>藏经阁请书</button>" +
            "<button class='btn btn-sm' onclick='LS.UI.doExchangeContrib()'>支取盘缠 (10贡献→120文)</button>" +
            (p.x !== myFac.x || p.y !== myFac.y || p.z !== myFac.z
              ? ("<button class='btn btn-sm' onclick='LS.UI.navToCoord(" + myFac.x + "," + myFac.y + "," + myFac.z + ",\"" + escJsArg(myFac.name) + "\")'>返驻地当差 ▸</button>")
              : "<button class='btn btn-sm' onclick='LS.UI.setIntent(\"power\")'>挂机办差攒贡献</button>") +
            "</div>"
        }));
      }

      if (mySlot || myEstates.length > 0) {
        var indBody = "";
        var selfUI = this;
        if (mySlot) {
          var sm = LS.Data.getIndustryTypeMeta(mySlot.type);
          var myPt = LS.Industry.getActorPostType ? LS.Industry.getActorPostType(p, mySlot) : LS.Industry.getActorStaffTier(p, mySlot);
          var rTitle = LS.Industry.getActorJobRoleTitle(p);
          var sw = LS.Industry.calcStaffDailyWage(mySlot, p);
          var onSite = (p.x === mySlot.x && p.y === mySlot.y && p.z === 0);
          var pracSk = (myPt === "apprentice" || myPt === "laborer") && LS.Industry.getApprenticePracticeSkill ? LS.Industry.getApprenticePracticeSkill(p, mySlot) : "";

          var promoBtns = "";
          if (onSite) {
            if (myPt === "apprentice" || myPt === "laborer") {
              var labBtn = "<button class='btn btn-sm " + (myPt === "laborer" ? "btn-gold" : "") + "' onclick='LS.UI.doSetAppTrack(-1)'>半日·" + esc(sm.laborerRole || "杂役") + "(45精力)</button>";
              var trackBtns = (sm.appRoles || []).map(function (ar, idx) {
                var actTr = (myPt === "apprentice" && (p.jobSubIdx || 0) === idx);
                return "<button class='btn btn-sm " + (actTr ? "btn-gold" : "") + "' onclick='LS.UI.doSetAppTrack(" + idx + ")'>全天·" + esc(ar.title) + "(专攻" + esc(LS.Data.getSkillName(ar.skill)) + ")</button>";
              }).join("");
              indBody += "<div class='btn-grid' style='margin-bottom:6px'>" + labBtn + trackBtns + "</div>";

              [["staff", sm.staffRole], ["accountant", sm.accountantRole], ["guard", sm.guardRole]].forEach(function (pair) {
                var el = LS.Industry.checkPostEligibility(p, mySlot, pair[0]);
                promoBtns += "<button class='btn btn-sm " + (el.ok ? "btn-gold" : "") + "' " + (!el.ok ? ("disabled title='" + esc(el.reason) + "'") : ("title='" + esc(el.reason || "手艺达标，随时竞聘晋升") + "'")) +
                  " onclick='LS.UI.doApplyPost(\"" + mySlot.id + "\",\"" + pair[0] + "\",0)'>" + (el.canDisplace ? "夺席·" : "转正·") + esc(pair[1]) + "</button>";
              });
            } else if (myPt !== "manager") {
              var elM = LS.Industry.checkPostEligibility(p, mySlot, "manager");
              promoBtns += "<button class='btn btn-sm " + (elM.ok ? "btn-gold" : "") + "' " + (!elM.ok ? ("disabled title='" + esc(elM.reason) + "'") : "") +
                " onclick='LS.UI.doApplyPost(\"" + mySlot.id + "\",\"manager\",0)'>" + (elM.canDisplace ? "竞夺" : "升任") + esc(sm.managerRole || "大掌柜") + "</button>";
              if (myPt === "accountant" && mySlot.ownerId) {
                promoBtns += "<button class='btn btn-sm btn-danger' title='利用掌管流水之便暗抹东家账尾入私囊（当心东家查账败露）' onclick='LS.UI.doSkimLedger()'>暗抹账尾</button>";
              }
            } else {
              promoBtns += "<button class='btn btn-sm btn-gold' onclick='LS.UI.doAuditShop(\"" + mySlot.id + "\")'>掌柜查核底账</button>";
            }
          }

          indBody += "<div style='font-size:12px;margin-bottom:5px'>受聘岗位：<strong class='green'>" + esc(mySlot.cityName + "·" + mySlot.name) + "「" + esc(rTitle) + "」</strong> · 资历 <span class='gold'>" + (p.jobTenureDays || 0) + "日</span> · " +
            (onSite ? ("<span class='green'>在岗日薪 +" + LS.State.fmtWen(sw) + (pracSk ? (" · 习" + esc(LS.Data.getSkillName(pracSk))) : "") + "</span>") : ("<span class='gold'>离城暂休(旷" + (p.jobAbsentDays || 0) + "日)</span>")) + "</div>" +
            "<div class='muted' style='font-size:11px;margin-bottom:5px'>同铺花名册（点名刺可送礼讨好东家、或向掌事进谗/下黑手排挤竞争同僚）：" + selfUI.buildShopRosterInlineHtml(mySlot, p, false) + "</div>" +
            "<div class='btn-grid' style='margin-bottom:6px'>" +
            promoBtns +
            (!onSite ? ("<button class='btn btn-sm btn-gold' onclick='LS.UI.goIndustryCity(" + mySlot.x + "," + mySlot.y + ")'>返城坐班 ▸</button>") : "") +
            "<button class='btn btn-sm' onclick='LS.UI.doResignStaff()'>辞去差事</button></div>";
        }
        if (myEstates.length > 0) {
          indBody += "<div style='font-size:12px'>名下红契恒产（100%脱产分红 · 可查核假账与直接任免）：<div style='margin-top:4px'>" +
            myEstates.map(function (es) {
              var ed = LS.Industry.calcEstateDailyNetWen(es);
              var onEsHere = (p.x === es.x && p.y === es.y && p.z === 0);
              return "<div class='card' style='margin-bottom:5px;padding:6px 8px'>" +
                "<div style='display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px'>" +
                "<strong class='gold'>[" + esc(es.cityName) + "] " + esc(es.name) + "</strong>" +
                "<span class='gold'>日净 +" + LS.State.fmtWen(ed.netWen) + " <span class='muted' style='font-size:10.5px'>(口碑" + ed.repMult + "%·账目" + ed.ledgerMult + "%·安靖" + ed.secMult + "%)</span></span></div>" +
                "<div style='font-size:11px;margin:4px 0'>" + selfUI.buildShopRosterInlineHtml(es, p, true) + "</div>" +
                "<div class='btn-grid'>" +
                (onEsHere
                  ? ("<button class='btn btn-sm btn-gold' onclick='LS.UI.doAuditShop(\"" + es.id + "\")'>查核底账 (-8精力)</button>" +
                     "<button class='btn btn-sm' onclick='LS.UI.doConsignDeed(\"" + es.id + "\")'>挂牌送交雅拍</button>" +
                     "<button class='btn btn-sm btn-danger' onclick='LS.UI.doSellDeedBroker(\"" + es.id + "\")'>八二折急售官牙</button>")
                  : ("<button class='btn btn-sm' onclick='LS.UI.goIndustryCity(" + es.x + "," + es.y + ")'>巡视该铺 ▸</button>")) +
                "</div></div>";
            }).join("") + "</div></div>";
        }
        cards.push(this.renderModCard({
          id: "mc_role_estate",
          span: myFac ? 6 : 12,
          badge: myEstates.length ? "东家恒产" : "五岗职场",
          title: myEstates.length ? ("家族实业字号 (" + myEstates.length + "处)") : "受聘字号坐班与晋升台",
          pinId: "pin_estate",
          body: indBody
        }));
      }

      return cards.join("");
    },

    // 本地坊市设施（医馆含新增【培元固本汤 / 通玄破障散】、铁铺三路开炉、茶肆、暗渠鬼市、官道驿站）
    buildLocalMarketFacilitiesHtml: function (s, p) {
      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var dis = LS.World.getDisasterAt(p.x, p.y);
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
        var tonicRem = (p.tonicUntilTick && p.tonicUntilTick >= s.tick) ? (p.tonicUntilTick - s.tick + 1) : 0;
        var hasGateForPoxuan = Object.keys(p.skills || {}).some(function (sid) {
          return LS.State.isAtBreakGate(p, sid) && (!p.poxuanCd || (p.poxuanCd[sid] || 0) <= s.tick);
        });

        return "<div class='card'><div class='card-title'><span>市井医馆 · 武道药膳进补 · 斋醮祈福</span>" +
          (tonicRem > 0 ? ("<span class='tag tag-green'>培元药力余" + tonicRem + "日</span>") : "") + "</div>" +
          "<div class='btn-grid' style='margin-bottom:6px;padding-bottom:6px;border-bottom:1px dashed var(--border)'>" +
          "<button class='btn btn-sm btn-gold' title='15日内武学演武与内功修习经验×1.25' onclick='LS.UI.doBuyTonic(\"peiyuan\")'>熬制【培元固本汤】(3两600文·15日×1.25)</button>" +
          "<button class='btn btn-sm " + (hasGateForPoxuan ? "btn-gold" : "") + "' title='对当前满槽待破阶技艺直接注入35%破境积淀（同项15日冷却）' onclick='LS.UI.doBuyTonic(\"poxuan\")'>求购【通玄破障散】(8两800文·助破阶)</button>" +
          "</div>" +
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
          "<button class='btn btn-sm' onclick='LS.UI.repairGear()'>修补耐久</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.forgeMode(false,\"master\")'>委托匠师锻兵</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.forgeMode(false,\"rent\")'>借炉自锻兵刃</button>" +
          (smithCtx.ownBigFurnace ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.forgeMode(false,\"own\")'>自家大炉精锻</button>" : "") +
          "</div><div class='btn-grid'>" + shopItems + "</div></div>" +
          "<div class='card'><div class='card-title'><span>茶肆会友 · 江湖眼线</span><span class='muted'>风声与跨世掌故</span></div>" +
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
      }

      if (p.x === 0 && p.y === 0 && p.z === -1) {
        var hasMark = Array.isArray(p.tattoos) && p.tattoos.indexOf("黥面罪徒") !== -1;
        var darkItems = ["venom", "torch", "shovel", "antipill", "salve", "detox"].map(function (id) {
          var im = LS.Data.getItemMeta(id);
          return "<button class='btn btn-sm' title='" + esc(im.desc) + "' onclick='LS.UI.buyShopItem(\"" + id + "\")'>" + esc(im.name) + " (" + LS.State.fmtWen(im.price) + ")</button>";
        }).join("");
        return "<div class='card' style='border-color:var(--purple)'>" +
          "<div class='card-title'><span class='purple'>洛州城底 · 暗渠鬼市黑摊与秘医</span><span class='tag tag-purple'>王法难及</span></div>" +
          "<div class='btn-grid' style='margin-bottom:6px;border-bottom:1px dashed var(--border);padding-bottom:6px'>" +
          "<button class='btn btn-sm " + (hasMark ? "btn-gold" : "") + "' onclick='LS.UI.doRemoveTattoo()'>鬼手邪医·刮骨洗刺字 (6两800文)</button>" +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.blackManual()'>鬼市淘买古卷 (12两500文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.jumpToAuction()'>查看鬼市暗拍席</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.doEscapeCanal()'>顺暗河水口潜出城郊 (+1日)</button>" +
          "</div><div class='btn-grid'>" + darkItems + "</div></div>";
      }

      if (t.hasPostStation && p.z === 0) {
        var postItems = ["torch", "wine", "salve", "antipill", "hook"].map(function (id) {
          var im = LS.Data.getItemMeta(id);
          var pr = Math.round(im.price * (dis ? 1.5 : 1));
          return "<button class='btn btn-sm' title='" + esc(im.desc) + "' onclick='LS.UI.buyShopItem(\"" + id + "\")'>" + esc(im.name) + " (" + LS.State.fmtWen(pr) + ")</button>";
        }).join("");
        return "<div class='card'><div class='card-title'><span>官道驿站茶寮 · 歇脚补给</span><span class='tag'>极简驿站</span></div>" +
          "<div class='btn-grid' style='margin-bottom:6px;border-bottom:1px dashed var(--border);padding-bottom:6px'>" +
          "<button class='btn btn-sm btn-gold' onclick='LS.UI.doTeahouseMingle()'>茶寮歇脚结交听风 (酒/80文)</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.intel(\"enemy\")'>向驿卒打听仇家行踪 (1两500文)</button>" +
          "</div><div class='btn-grid'>" + postItems + "</div></div>";
      }

      var hasKit = !!(p.bag && p.bag.anvil_kit > 0);
      var nearHub = LS.World.findNearestMarket(p.x, p.y);
      var nearName = (LS.Data.LANDMARKS && LS.Data.LANDMARKS[nearHub.x + "," + nearHub.y]) ? LS.Data.LANDMARKS[nearHub.x + "," + nearHub.y].name : "商埠";
      return "<div class='card'><div class='muted' style='font-size:11.5px;margin-bottom:6px'>此处荒僻无商埠医馆铁铺。最近商埠为【" + esc(nearName) + "】(" + nearHub.x + "," + nearHub.y + ")。</div>" +
        "<div class='btn-grid'>" +
        "<button class='btn btn-sm btn-gold' onclick='LS.UI.navToCoord(" + nearHub.x + "," + nearHub.y + ",0,\"" + escJsArg(nearName) + "\")'>路引前往" + esc(nearName) + " ▸</button>" +
        (hasKit ? "<button class='btn btn-sm' onclick='LS.UI.repairGear()'>行军铁砧·修补耐久</button>" : "") +
        (hasKit && (p.weaponBonus || 0) < 10 ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.forgeMode(false,\"own\")'>野炉初锻粗器 (≤+10)</button>" : "") +
        "</div></div>";
    },

    buildJobsListBodyHtml: function (s, p) {
      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var inMarket = t.hasMarket && p.z === 0;
      var inPostStation = !inMarket && t.hasPostStation && p.z === 0;
      var hasShelter = inMarket || inPostStation;
      var grainMult = LS.World.getLocalGrainMult(p.x, p.y);
      var atMessHall = LS.Events.isAtFundedSectHQ(p);
      var effLodId = p.seekingLivelihood ? "camp" : (inPostStation && p.lodging === "deluxe" ? "inn" : (p.lodging || "inn"));
      var dailyFood = atMessHall ? 0 : LS.World.calcLodgingCost(effLodId, p.x, p.y, hasShelter);
      var foodDesc = atMessHall ? "本派公厨管饱 (0文)" : LS.State.fmtWen(dailyFood);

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

      return "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>本地粮价：<span class='" + (grainMult >= 1.35 ? "red" : "gold") + "'>" + grainMult.toFixed(2) + "x</span> ｜ 今日食宿预估：<span class='gold'>" + foodDesc + "</span></div>" +
        "<div class='wb-grid'>" + jobCards + "</div>";
    },

    buildCommerceBodyHtml: function (s, p) {
      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var inMarket = t.hasMarket && p.z === 0;
      var usedCap = LS.State.getCargoUsed(p);
      var maxCap = LS.State.getCargoMax(p);
      var cartM = LS.Data.getCartMeta(p.cartId || "cart_none");

      var hubGuideHtml = (LS.Data.PUBLIC_WAYPOINTS || []).filter(function (w) { return w.isHub; }).map(function (w) {
        var isHereW = (p.x === w.x && p.y === w.y && p.z === 0);
        var isDestW = (p.autoDest && p.autoDest.x === w.x && p.autoDest.y === w.y && p.autoDest.z === 0);
        return "<button class='btn btn-sm " + (isHereW || isDestW ? "btn-gold" : "") + "' " + (isHereW ? "disabled" : "") +
          " onclick='LS.UI.navToCoord(" + w.x + "," + w.y + ",0,\"" + escJsArg(w.name) + "\")'>" +
          esc(w.name) + " · " + esc(w.spec.split("｜")[0].trim()) +
          (isHereW ? " [本城]" : (isDestW ? " [赶赴]" : " ▸")) + "</button>";
      }).join("");

      if (!inMarket) {
        var myCargoRows = Object.keys(p.cargo || {}).map(function (gid) {
          var gm = LS.Data.getGoodMeta(gid);
          var en = p.cargo[gid];
          return "<span class='tag tag-gold'>" + esc(gm ? gm.name : gid) + " ×" + en.qty + "担 (均本:" + LS.State.fmtWen(en.avgCost) + ")</span>";
        }).join("");
        return "<div class='card'><div class='card-title'><span>野外行商货担 (" + usedCap + "/" + maxCap + "担 · " + esc(cartM.name) + ")</span></div>" +
          "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>此处非五大商埠，无四方商行分号。点击下方五城路引赶赴商埠即可进出货殖：</div>" +
          "<div class='btn-grid' style='margin-bottom:6px'>" + hubGuideHtml + "</div>" +
          "<div>" + (myCargoRows || "<span class='muted'>当前货担空置</span>") + "</div></div>";
      }

      var quotes = LS.World.getMarketQuotes(p.x, p.y);
      var rowsHtml = quotes.map(function (q) {
        var held = (p.cargo && p.cargo[q.id]) ? p.cargo[q.id] : null;
        var heldStr = held ? (held.qty + "担 (本" + (held.avgCost > 0 ? LS.State.fmtWen(held.avgCost) : "0") + ")") : "-";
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

      return "<div class='card' style='margin-bottom:6px;padding:7px 9px'>" +
        "<div style='display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px;margin-bottom:5px'>" +
        "<span style='font-size:11.5px'><strong class='gold'>五城商路特产路引</strong> <span class='muted'>（运力：" + esc(cartM.name) + " " + usedCap + "/" + maxCap + "担）</span></span>" +
        (usedCap > 0 ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.sellAllCargo()'>一键清空货担入仓</button>" : "") +
        "</div><div class='btn-grid'>" + hubGuideHtml + "</div></div>" +
        "<table class='market-table'><thead><tr><th>大宗货殖</th><th>进价 (库存/均衡 · 倍率)</th><th>收价 (首担)</th><th>随车持仓</th><th>进出操作</th></tr></thead><tbody>" +
        rowsHtml + "</tbody></table>";
    },

    buildAuctionBodyHtml: function (s, p) {
      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var inMarket = t.hasMarket && p.z === 0;
      var auc = s.auction;
      var consignBtns = Object.keys(p.bag || {}).filter(function (k) {
        var locked = LS.Inventory && LS.Inventory.isItemLocked(p, "item:" + k);
        return !locked && p.bag[k] > 0 && k !== "anvil_kit" && LS.Data.getItemMeta(k).price >= 600;
      }).map(function (k) {
        var im = LS.Data.getItemMeta(k);
        return "<button class='btn btn-sm' onclick='LS.UI.consignBagItem(\"" + k + "\")'>寄拍【" + esc(im.name) + "】</button>";
      }).join("");
      var canConsignWep = p.weaponId && p.weaponId !== "w_dagger" && !(LS.Inventory && LS.Inventory.isItemLocked(p, "equipped:weapon"));
      var canConsignManualHere = auc
        ? (auc.isBlack ? ((p.x === auc.x && p.y === auc.y && p.z === auc.z) || (p.x === 0 && p.y === 0 && p.z === -1)) : inMarket)
        : false;
      var manualConsignBtns = "";
      if (auc && canConsignManualHere && p.bookProgress) {
        manualConsignBtns = Object.keys(p.bookProgress).filter(function (bid) {
          var mm = LS.Data.getManualMeta(bid);
          if (!mm || mm.grade > 6 || LS.State.getBookPct(p, bid) < 50) return false;
          if (p.consignBookCd && (p.consignBookCd[bid] || 0) > s.tick) return false;
          if (!auc.isBlack && (mm.evil || (p.factionId && mm.factionId === p.factionId && mm.grade <= 5))) return false;
          return true;
        }).slice(0, 3).map(function (bid) {
          var mm = LS.Data.getManualMeta(bid);
          return "<button class='btn btn-sm' onclick='LS.UI.consignMyManual(\"" + bid + "\")'>手抄寄拍《" + esc(mm.name) + "》</button>";
        }).join("");
      }

      if (!auc) {
        var nextDays = ((16 - (s.tick % 15)) % 15) || 15;
        return "<div class='muted'>上一期拍品已交割落幕，各大商行正四方征集名匠神兵、孤本秘籍与奇珍异宝，预计约 <strong class='gold'>" + nextDays + " 日</strong>后重新挂牌开槌（压轴重宝将提前 6 日于茶肆放风预告）。</div>";
      }

      var leftD = Math.max(1, auc.endTick - s.tick);
      var lotCards = auc.lots.map(function (lot) {
        var isMine = lot.bidderId === p.id;
        var nextPrice = lot.bidderId ? (lot.bidWen + lot.stepWen) : lot.startWen;
        return "<div class='job-card " + (isMine ? "selected" : "") + "'>" +
          "<div><div style='display:flex;justify-content:space-between;align-items:center'>" +
          "<span class='gold' style='font-weight:700'>" + esc(lot.name) + "</span>" +
          "<span class='tag " + (auc.isBlack ? "tag-purple" : "tag-gold") + "'>" + (auc.isBlack ? "鬼市暗拍" : "商行雅拍") + "</span></div>" +
          (lot.legacyTag ? ("<div class='purple' style='font-size:11px;margin-top:2px'>传承：" + esc(lot.legacyTag) + "</div>") : "") +
          "<div class='muted' style='font-size:11px;margin:3px 0'>来历：" + esc(lot.originDesc) + "（委托：" + esc(lot.sellerName) + "）</div>" +
          "<div style='font-size:11.5px'>当前叫价：<span class='gold'>" + LS.State.fmtWen(lot.bidWen) + "</span> ｜ 领拍：<span class='" + (isMine ? "green" : "") + "'>" + esc(lot.bidderName) + "</span></div></div>" +
          "<div style='display:flex;justify-content:space-between;align-items:center;margin-top:5px'>" +
          "<span class='muted' style='font-size:10.5px'>阶梯 +" + LS.State.fmtWen(lot.stepWen) + "</span>" +
          "<button class='btn btn-sm btn-gold' " + (!p.alive || lot.sellerId === p.id ? "disabled" : "") +
          " onclick='LS.UI.bidLot(\"" + lot.id + "\")'>" + (isMine ? ("加价 (" + LS.State.fmtWen(nextPrice) + ")") : ("举牌 " + LS.State.fmtWen(nextPrice))) + "</button></div></div>";
      }).join("");

      return "<div style='display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px'>" +
        "<div><strong class='gold'>" + esc(auc.title) + "</strong> <span class='muted'>｜ 会场 (" + auc.x + "," + auc.y + "," + auc.z + ") ｜ 距落槌余 <span class='red'>" + leftD + " 日</span></span></div>" +
        "<div style='display:flex;gap:4px;flex-wrap:wrap'>" +
        (inMarket && canConsignWep ? "<button class='btn btn-sm' onclick='LS.UI.consignMyWeapon()'>解佩寄拍兵刃</button>" : "") +
        manualConsignBtns +
        (inMarket ? consignBtns : (!manualConsignBtns ? "<span class='muted' style='font-size:11px'>（在五大商埠商行或暗拍现场可委托寄拍）</span>" : "")) +
        "</div></div><div class='wb-grid'>" + lotCards + "</div>";
    },

    buildShopRosterInlineHtml: function (ind, p, allowOwnerManage) {
      if (!ind) return "";
      var tm = LS.Data.getIndustryTypeMeta(ind.type);
      var chip = function (roleName, aid, canManage) {
        if (!aid) return "<span class='roster-pill empty'>" + esc(roleName) + ":虚席</span>";
        var ac = LS.State.findActor(aid);
        if (!ac || !ac.alive) return "<span class='roster-pill empty'>" + esc(roleName) + ":虚席</span>";
        if (ac.id === p.id) return "<span class='roster-pill me'>" + esc(roleName) + ":你</span>";
        var mgrBtns = "";
        if (canManage) {
          if (ind.managerId !== ac.id) {
            mgrBtns += " <a href='javascript:void(0)' class='gold' title='提拔为大掌柜' onclick='LS.UI.doOwnerAppointMgr(\"" + ind.id + "\",\"" + ac.id + "\")'>[擢]</a>";
          }
          mgrBtns += " <a href='javascript:void(0)' class='red' title='裁撤辞退' onclick='LS.UI.doOwnerFire(\"" + ind.id + "\",\"" + ac.id + "\")'>[撤]</a>";
        }
        return "<span class='roster-pill'><span class='muted'>" + esc(roleName) + ":</span><a href='javascript:void(0)' onclick='LS.UI.openNpcModal(\"" + ac.id + "\")'>" + esc(ac.name) + "</a>" + mgrBtns + "</span>";
      };
      var parts = [];
      if (ind.ownerId) parts.push(chip("东家", ind.ownerId, false));
      parts.push(chip(tm.managerRole || "掌柜", ind.managerId, allowOwnerManage));
      parts.push(chip(tm.accountantRole || "账房", ind.accountantId, allowOwnerManage));
      var stIds = ind.staffIds || [];
      for (var si = 0; si < (ind.maxStaff || 2); si++) {
        parts.push(chip(tm.staffRole || "专席", stIds[si] || null, allowOwnerManage && !!stIds[si]));
      }
      parts.push(chip(tm.guardRole || "护院", ind.guardId, allowOwnerManage));
      var apIds = ind.apprenticeIds || [];
      if (apIds.length > 0) {
        apIds.forEach(function (aid) {
          var ap = LS.State.findActor(aid);
          var apTitle = (ap && LS.Industry.getActorJobRoleTitle) ? LS.Industry.getActorJobRoleTitle(ap) : (tm.apprenticeRole || "小工");
          parts.push(chip(apTitle, aid, allowOwnerManage));
        });
      } else {
        parts.push("<span class='roster-pill empty'>小工:0/" + (ind.maxApprentices || 3) + "</span>");
      }
      return "<div class='roster-strip'>" + parts.join("") + "</div>";
    },

    buildIndustryAndLivingBodyHtml: function (s, p) {
      var selfUI = this;
      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var inMarket = t.hasMarket && p.z === 0;
      var grainMult = LS.World.getLocalGrainMult(p.x, p.y);
      var localInds = inMarket ? LS.Industry.getIndustriesAt(p.x, p.y) : [];
      var showInds = localInds.length > 0 ? localInds : (s.industries || []);

      var indCards = showInds.map(function (ind) {
        var tm = LS.Data.getIndustryTypeMeta(ind.type);
        var div = LS.Industry.calcEstateDailyNetWen(ind);
        var isMyDeed = ind.ownerId === p.id;
        var isMyJob = p.jobSlotId === ind.id;
        var myPt = isMyJob && LS.Industry.getActorPostType ? LS.Industry.getActorPostType(p, ind) : "";
        var eligS = LS.Industry.checkPostEligibility(p, ind, "staff");
        var eligAcc = LS.Industry.checkPostEligibility(p, ind, "accountant");
        var eligG = LS.Industry.checkPostEligibility(p, ind, "guard");
        var eligM = LS.Industry.checkPostEligibility(p, ind, "manager");
        var eligA = LS.Industry.checkApprenticeEligibility(p, ind);
        var eligL = LS.Industry.checkLaborerEligibility ? LS.Industry.checkLaborerEligibility(p, ind) : eligA;
        var wageEstF = LS.Industry.calcFormalDailyWageEst(ind, p);
        var wageEstL = LS.Industry.calcLaborerDailyWage ? LS.Industry.calcLaborerDailyWage(ind, p) : 33;
        var wageEstA = LS.Industry.calcApprenticeDailyWage(ind, p);
        var hereNow = (p.x === ind.x && p.y === ind.y && p.z === 0);
        var ownerTag = isMyDeed
          ? "<span class='tag tag-gold'>我的恒产</span>"
          : (ind.ownerId
            ? ("<span class='tag'>东家：" + esc(ind.ownerName) + "</span>")
            : (ind.inAuction ? "<span class='tag tag-purple'>雅拍中</span>" : ("<span class='tag tag-green'>官牙待售 · " + ind.deedPriceTaels + "两</span>")));
        var actionBtns = "";
        if (!hereNow) {
          actionBtns = "<button class='btn btn-sm' onclick='LS.UI.goIndustryCity(" + ind.x + "," + ind.y + ")'>赶赴该城 ▸</button>";
        } else {
          if (isMyJob) {
            if (myPt === "apprentice" || myPt === "laborer") {
              if (eligS.ok) actionBtns += "<button class='btn btn-sm btn-gold' onclick='LS.UI.doApplyPost(\"" + ind.id + "\",\"staff\",0)'>晋升" + esc(tm.staffRole) + "</button>";
              if (eligAcc.ok) actionBtns += "<button class='btn btn-sm btn-gold' onclick='LS.UI.doApplyPost(\"" + ind.id + "\",\"accountant\",0)'>晋升" + esc(tm.accountantRole) + "</button>";
              if (eligG.ok) actionBtns += "<button class='btn btn-sm btn-gold' onclick='LS.UI.doApplyPost(\"" + ind.id + "\",\"guard\",0)'>晋升" + esc(tm.guardRole) + "</button>";
            } else if (myPt !== "manager" && eligM.ok) {
              actionBtns += "<button class='btn btn-sm btn-gold' onclick='LS.UI.doApplyPost(\"" + ind.id + "\",\"manager\",0)'>竞聘" + esc(tm.managerRole) + "</button>";
            }
            actionBtns += "<button class='btn btn-sm' onclick='LS.UI.doResignStaff()'>辞职</button>";
          } else if (!isMyDeed) {
            actionBtns += "<button class='btn btn-sm " + (eligS.ok ? "btn-gold" : "") + "' " + (!eligS.ok ? ("disabled title='" + esc(eligS.reason) + "'") : ("title='" + esc(eligS.reason || "应聘专席") + "'")) + " onclick='LS.UI.doApplyPost(\"" + ind.id + "\",\"staff\",0)'>" + (eligS.canDisplace ? "夺·" : "聘·") + esc(tm.staffRole) + "</button>";
            actionBtns += "<button class='btn btn-sm " + (eligAcc.ok ? "btn-gold" : "") + "' " + (!eligAcc.ok ? ("disabled title='" + esc(eligAcc.reason) + "'") : ("title='" + esc(eligAcc.reason || "应聘账房") + "'")) + " onclick='LS.UI.doApplyPost(\"" + ind.id + "\",\"accountant\",0)'>" + (eligAcc.canDisplace ? "夺·" : "聘·") + esc(tm.accountantRole) + "</button>";
            actionBtns += "<button class='btn btn-sm " + (eligG.ok ? "btn-gold" : "") + "' " + (!eligG.ok ? ("disabled title='" + esc(eligG.reason) + "'") : ("title='" + esc(eligG.reason || "应聘护院") + "'")) + " onclick='LS.UI.doApplyPost(\"" + ind.id + "\",\"guard\",0)'>" + (eligG.canDisplace ? "夺·" : "聘·") + esc(tm.guardRole) + "</button>";
            // v2.2.1 底层明牌拆开「半日杂役小工（零手艺门槛，45精力）」与「三路全天入室学徒（85%精力专修对应手艺）」一键直选
            actionBtns += "<button class='btn btn-sm' " + (!eligL.ok ? ("disabled title='" + esc(eligL.reason) + "'") : "title='半日干杂活占45精力，日薪" + wageEstL + "文，余下精力自由练武读书'") +
              " onclick='LS.UI.doApplyPost(\"" + ind.id + "\",\"laborer\",0)'>小工·" + esc(tm.laborerRole || "杂役") + "</button>";
            (tm.appRoles || []).forEach(function (ar, aIdx) {
              var elSub = LS.Industry.checkApprenticeEligibility(p, ind, { subIdx: aIdx });
              actionBtns += "<button class='btn btn-sm' " + (!elSub.ok ? ("disabled title='" + esc(elSub.reason) + "'") : ("title='全天随师专修" + esc(LS.Data.getSkillName(ar.skill)) + "（占85%精力，津贴" + wageEstA + "文）'")) +
                " onclick='LS.UI.doApplyPost(\"" + ind.id + "\",\"apprentice\"," + aIdx + ")'>拜徒·" + esc(ar.title) + "</button>";
            });
          }
          if (!ind.ownerId && !ind.inAuction) {
            actionBtns += "<button class='btn btn-sm btn-gold' onclick='LS.UI.doBuyDeed(\"" + ind.id + "\")'>认购红契 (" + ind.deedPriceTaels + "两)</button>";
          } else if (ind.ownerId && !isMyDeed && !ind.inAuction && LS.Industry.calcOwnerDeedAskPrice) {
            var askQ = LS.Industry.calcOwnerDeedAskPrice(ind, p);
            actionBtns += "<button class='btn btn-sm " + (askQ.ok ? "btn-gold" : "") + "' " + (!askQ.ok ? ("disabled title='" + esc(askQ.reason) + "'") : ("title='向现任东家协议盘入红契（原班伙计留用）'")) +
              " onclick='LS.UI.doBuyOwnedDeed(\"" + ind.id + "\")'>" + (askQ.ok ? ("议价盘契 (" + LS.State.fmtWen(askQ.askWen) + ")") : "东家拒售") + "</button>";
          } else if (isMyDeed && !ind.inAuction) {
            actionBtns += "<button class='btn btn-sm' onclick='LS.UI.doConsignDeed(\"" + ind.id + "\")'>送交雅拍</button>";
            actionBtns += "<button class='btn btn-sm btn-danger' onclick='LS.UI.doSellDeedBroker(\"" + ind.id + "\")'>急售官牙</button>";
          } else if (ind.inAuction) {
            actionBtns += "<button class='btn btn-sm btn-gold' onclick='LS.UI.jumpToAuction()'>赴拍卖席</button>";
          }
        }
        return "<div class='job-card " + ((isMyDeed || isMyJob) ? "selected" : "") + "'>" +
          "<div><div style='display:flex;justify-content:space-between;align-items:center;gap:4px'>" +
          "<strong class='" + (isMyDeed ? "gold" : "") + "'>[" + esc(ind.cityName) + "] " + esc(ind.name) + "</strong>" + ownerTag + "</div>" +
          "<div class='muted' style='font-size:11px;margin-top:3px'>东家日净 <span class='gold'>" + LS.State.fmtWen(div.netWen) + "</span> ｜ 专席(" + (ind.staffIds || []).length + "/" + ind.maxStaff + "·" + wageEstF + "文) ｜ 徒工(" + (ind.apprenticeIds || []).length + "/3·小工" + wageEstL + "/徒" + wageEstA + "文)</div>" +
          selfUI.buildShopRosterInlineHtml(ind, p, isMyDeed && hereNow) +
          "</div>" +
          "<div class='btn-grid' style='justify-content:flex-end;margin-top:5px'>" + actionBtns + "</div></div>";
      }).join("");

      var lodBtns = LS.Data.LODGINGS.map(function (ld) {
        var active = (p.lodging || "inn") === ld.id;
        var foodToday = Math.max(6, Math.round(ld.foodBaseWen * grainMult));
        return "<button class='btn btn-sm " + (active ? "btn-gold" : "") + "' onclick='LS.UI.selectLodging(\"" + ld.id + "\")'>" +
          esc(ld.name) + " (" + (ld.roomWen + foodToday) + "文/日)</button>";
      }).join("");

      var cartBtns = LS.Data.CARTS.map(function (ct) {
        var active = (p.cartId || "cart_none") === ct.id;
        var previewCap = (LS.Inventory && LS.Inventory.calcCargoMax)
          ? LS.Inventory.calcCargoMax({ attrs: p.attrs, cartId: ct.id })
          : ct.cap;
        return "<button class='btn btn-sm " + (active ? "btn-gold" : "") + "' " + (active || !inMarket ? "disabled" : "") +
          " onclick='LS.UI.buyCartUI(\"" + ct.id + "\")'>" + esc(ct.name) + " (" + previewCap + "担·" + (ct.price > 0 ? LS.State.fmtWen(ct.price) : "徒步") + ")</button>";
      }).join("");

      return "<div class='wb-grid' style='margin-bottom:8px'>" + indCards + "</div>" +
        "<div class='card'><div class='card-title'><span>食宿档位 · 车马运力 · 四方钱庄银票</span></div>" +
        "<div class='btn-grid' style='margin-bottom:6px'>" + lodBtns + "</div>" +
        "<div class='btn-grid' style='margin-bottom:6px'>" + cartBtns + "</div>" +
        "<div class='btn-grid'>" +
        "<button class='btn btn-sm btn-gold' " + (!inMarket ? "disabled" : "") + " onclick='LS.UI.bankAct(\"dep\", 1000)'>存 1 两兑票</button>" +
        "<button class='btn btn-sm btn-gold' " + (!inMarket ? "disabled" : "") + " onclick='LS.UI.bankAct(\"dep\", 5000)'>存 5 两兑票</button>" +
        "<button class='btn btn-sm btn-gold' " + (!inMarket ? "disabled" : "") + " onclick='LS.UI.bankAct(\"dep\", \"all\")'>仅留300文全存</button>" +
        "<button class='btn btn-sm' " + (!inMarket ? "disabled" : "") + " onclick='LS.UI.bankAct(\"wit\", 1000)'>支取 1 两</button>" +
        "<button class='btn btn-sm' " + (!inMarket ? "disabled" : "") + " onclick='LS.UI.bankAct(\"wit\", \"all\")'>全部兑现</button>" +
        "</div></div>";
    },

    buildMartialFocusBodyHtml: function (s, p) {
      var trainOpts = [{ id: "auto", name: "随心演武（主修成名技+偶发切磋）" }, { id: "solo", name: "闭门苦修（谢绝同格切磋）" }]
        .concat(["neigong", "qinggong", "huti"].concat(LS.Data.COMBAT_SKILLS).map(function (sid) {
          return { id: sid, name: "专修·" + LS.Data.getSkillName(sid) + " (" + p.skills[sid].lv + ")" };
        }));
      var tBtns = trainOpts.map(function (o) {
        var act = (p.trainFocus || "auto") === o.id;
        return "<button class='btn btn-sm " + (act ? "btn-gold" : "") + "' onclick='LS.UI.setTrainFocus(\"" + o.id + "\")'>" + esc(o.name) + "</button>";
      }).join("");
      var staffNote = (LS.Industry && LS.Industry.isWorkingRetainerToday && LS.Industry.isWorkingRetainerToday(p))
        ? "<span class='green'>【受聘挂职在岗：每晚稳领日例保食宿，修炼按 78% 推进】</span>"
        : ((p.estates && p.estates.length > 0) ? "<span class='gold'>【东家恒产输血：100% 满效率脱产苦修】</span>" : "");
      return "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>指定挂机【练武】时的修炼科目（外功超出 内功×1.45+28 后实战威力与经验将折减，宜内外兼修）。 " + staffNote + "</div>" +
        "<div class='btn-grid'>" + tBtns + "</div>";
    },

    buildDesktopWorkCanvasHtml: function (s, p, wTab) {
      if (p.prison) return this.buildDynamicRoleCardsHtml(s, p);
      var out = [];
      if (wTab === "all") {
        var roleHtml = this.buildDynamicRoleCardsHtml(s, p);
        if (roleHtml) out.push(roleHtml);
        out.push(this.renderModCard({ id: "mc_wk_market", span: 6, badge: "属地设施", title: "本地坊市（医馆进补 / 铁铺 / 茶肆）", body: this.buildLocalMarketFacilitiesHtml(s, p) }));
        out.push(this.renderModCard({ id: "mc_wk_jobs", span: 6, badge: "日常营生", title: "本地招工榜与挂机饭碗", body: this.buildJobsListBodyHtml(s, p) }));
        out.push(this.renderModCard({ id: "mc_wk_commerce", span: 7, badge: "货殖套利", title: "四方商行 · 五城特产供需", body: this.buildCommerceBodyHtml(s, p) }));
        out.push(this.renderModCard({ id: "mc_wk_auction", span: 5, badge: "半月一拍", title: "四方奇珍拍卖会", pinId: "pin_estate", body: this.buildAuctionBodyHtml(s, p) }));
        out.push(this.renderModCard({ id: "mc_wk_industry", span: 12, badge: "五岗实业", title: "27处定额铺面五岗编制/红契 · 食宿车马钱庄", pinId: "pin_estate", body: this.buildIndustryAndLivingBodyHtml(s, p) }));
      } else if (wTab === "market") {
        out.push(this.renderModCard({ id: "mc_wk_market_full", span: 12, badge: "属地设施", title: "本地坊市（医馆进补 / 铁铺 / 茶肆 / 鬼市）", noFold: true, body: this.buildLocalMarketFacilitiesHtml(s, p) }));
      } else if (wTab === "commerce") {
        out.push(this.renderModCard({ id: "mc_wk_comm_full", span: 12, badge: "货殖套利", title: "四方商行 · 五城特产供需与车马", noFold: true, body: this.buildCommerceBodyHtml(s, p) }));
      } else if (wTab === "auction") {
        out.push(this.renderModCard({ id: "mc_wk_auc_full", span: 12, badge: "半月一拍", title: "四方奇珍拍卖会", noFold: true, body: this.buildAuctionBodyHtml(s, p) }));
      } else if (wTab === "industry") {
        var rHtml = this.buildDynamicRoleCardsHtml(s, p);
        if (rHtml) out.push(rHtml);
        out.push(this.renderModCard({ id: "mc_wk_ind_full", span: 12, badge: "五岗实业", title: "洛州27处定额铺面五岗编制/红契 · 食宿车马钱庄", noFold: true, body: this.buildIndustryAndLivingBodyHtml(s, p) }));
      } else if (wTab === "factions") {
        out.push(this.renderModCard({ id: "mc_wk_fac_full", span: 12, badge: "天下势力", title: "洛州各大宗门与镇守府衙", noFold: true, body: this.buildFactionsBodyHtml(s, p) }));
      }
      return out.join("");
    },

    buildMobileWorkScreenHtml: function (s, p, mwTab) {
      if (p.prison) return this.buildDynamicRoleCardsHtml(s, p);
      if (mwTab === "market") {
        return "<div class='span-12'>" + this.buildLocalMarketFacilitiesHtml(s, p) + "</div>";
      }
      if (mwTab === "commerce") {
        return "<div class='span-12'><div class='card'>" + this.buildCommerceBodyHtml(s, p) + "</div></div>";
      }
      if (mwTab === "auction") {
        return "<div class='span-12'><div class='card'>" + this.buildAuctionBodyHtml(s, p) + "</div></div>";
      }
      if (mwTab === "industry") {
        return this.buildDynamicRoleCardsHtml(s, p) + "<div class='span-12'>" + this.buildIndustryAndLivingBodyHtml(s, p) + "</div>";
      }
      var roleCards = this.buildDynamicRoleCardsHtml(s, p);
      var focusHtml = p.intent === "martial"
        ? ("<div class='span-12'><div class='card'><div class='card-title'><span>武道演武科目</span></div>" + this.buildMartialFocusBodyHtml(s, p) + "</div></div>")
        : "";
      return roleCards + focusHtml + "<div class='span-12'><div class='card'><div class='card-title'><span>本地日常招工榜</span></div>" + this.buildJobsListBodyHtml(s, p) + "</div></div>";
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
      this.act(function () { LS.State.current.player.lodging = lodId; });
    },
    tradeGood: function (goodId, qty) {
      this.act(function () {
        var p = LS.State.current.player;
        if (qty > 0) LS.Events.Commerce.buyGood(p, goodId, qty, false);
        else LS.Events.Commerce.sellGood(p, goodId, Math.abs(qty), false);
      });
    },
    sellAllCargo: function () {
      this.act(function () { LS.Events.Commerce.sellAllGoods(LS.State.current.player, false); });
    },
    buyCartUI: function (cartId) {
      this.act(function () { LS.Events.Commerce.buyCart(LS.State.current.player, cartId); });
    },
    bankAct: function (mode, amt) {
      this.act(function () {
        if (mode === "dep") LS.Events.Commerce.bankDeposit(LS.State.current.player, amt);
        else LS.Events.Commerce.bankWithdraw(LS.State.current.player, amt);
      });
    },
    bidLot: function (lotId) {
      this.act(function () { LS.Events.Auction.playerBid(lotId, 1); });
    },
    consignBagItem: function (itemId) {
      this.act(function () { LS.Events.Auction.consignItem(LS.State.current.player, itemId); });
    },
    consignMyWeapon: function () {
      this.act(function () { LS.Events.Auction.consignWeapon(LS.State.current.player); });
    },
    consignMyManual: function (manualId) {
      this.act(function () { LS.Events.Auction.consignManual(LS.State.current.player, manualId, {}); });
    },
    setTrainFocus: function (focusId) {
      this.act(function () { LS.State.current.player.trainFocus = focusId; });
    },
    doBuyTonic: function (tonicId) {
      this.act(function () { LS.Events.Economy.buyClinicTonic(LS.State.current.player, tonicId, null, false); });
    },
    clinic: function (mode) { this.act(function () { LS.Events.Economy.clinicTreat(LS.State.current.player, mode, false); }); },
    expiate: function () { this.act(function () { LS.Events.Economy.expiateKarma(LS.State.current.player); }); },
    buyShopItem: function (id) { this.act(function () { LS.Events.Economy.buyItem(LS.State.current.player, id); }); },
    repairGear: function () { this.act(function () { LS.Events.Economy.repairGear(LS.State.current.player); }); },
    forgeMode: function (isArmor, mode) {
      this.act(function () { LS.Events.Economy.forgeGear(LS.State.current.player, isArmor, mode || "master"); });
    },
    doTeahouseMingle: function () {
      this.act(function () { LS.Events.Economy.teahouseMingle(LS.State.current.player); });
    },
    intel: function (type) { this.act(function () { LS.Events.Economy.buyIntel(LS.State.current.player, type); }); },
    blackManual: function () { this.act(function () { LS.Events.Economy.buyBlackMarketManual(LS.State.current.player); }); },
    buyRank: function () { this.act(function () { LS.Events.Economy.buyCourtRank(LS.State.current.player); }); },
    bribe: function () { this.act(function () { LS.Events.Economy.bribeBounty(LS.State.current.player); }); },
    recruit: function () { this.act(function () { LS.Events.Economy.recruitTroops(LS.State.current.player); }); },
    doApplyStaff: function (indId, asApprentice) {
      this.act(function () { LS.Industry.applyStaff(LS.State.current.player, indId, !!asApprentice); });
    },
    doApplyPost: function (indId, postType, subIdx) {
      this.act(function () { LS.Industry.applyOrChallengePost(LS.State.current.player, indId, postType, subIdx || 0); });
    },
    doSetAppTrack: function (subIdx) {
      this.act(function () { LS.Industry.setApprenticeTrack(LS.State.current.player, subIdx); });
    },
    doSkimLedger: function () {
      this.act(function () { LS.Industry.skimShopLedger(LS.State.current.player); });
    },
    doAuditShop: function (indId) {
      this.act(function () { LS.Industry.auditShopBooks(LS.State.current.player, indId, false); });
    },
    doOwnerFire: function (indId, targetId) {
      this.act(function () { LS.Industry.ownerDismissStaff(LS.State.current.player, indId, targetId); });
    },
    doOwnerAppointMgr: function (indId, targetId) {
      this.act(function () { LS.Industry.ownerAppointManager(LS.State.current.player, indId, targetId); });
    },
    doResignStaff: function () {
      this.act(function () { LS.Industry.resignStaff(LS.State.current.player, false); });
    },
    doBuyDeed: function (indId) {
      this.act(function () { LS.Industry.buyDeed(LS.State.current.player, indId); });
    },
    doBuyOwnedDeed: function (indId) {
      this.act(function () { LS.Industry.buyOwnedDeed(LS.State.current.player, indId); });
    },
    doSellDeedBroker: function (indId) {
      this.act(function () { LS.Industry.sellDeedToBroker(LS.State.current.player, indId, false); });
    },
    doConsignDeed: function (indId) {
      this.act(function () { LS.Industry.consignDeedToAuction(LS.State.current.player, indId); });
    },
    goIndustryCity: function (x, y) {
      this.navToCoord(x, y, 0, "商埠铺面");
    },
    jumpToIndustry: function () {
      if (this.isMobile()) {
        this.mobileWorkTab = "industry";
        this.setMobileScreen("work");
      } else {
        this.deskWorkTab = "industry";
        this.setDeskModule("work");
      }
    },
    jumpToAuction: function () {
      if (this.isMobile()) {
        this.mobileWorkTab = "auction";
        this.setMobileScreen("work");
      } else {
        this.deskWorkTab = "auction";
        this.setDeskModule("work");
      }
    },
    doRemoveTattoo: function () {
      this.act(function () { LS.Events.Economy.removeTattooByDarkDoctor(LS.State.current.player); });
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
      this.act(function () { LS.World.payJailerBribe(LS.State.current.player); });
    },
    doBailSelf: function () {
      this.act(function () {
        var p = LS.State.current.player;
        LS.World.bailPrisoner(p, p);
      });
    },
    doBribeDeathRow: function () {
      this.act(function () { LS.World.bribeDeathRow(LS.State.current.player); });
    },
    doPrisonBreak: function (choice) {
      var p = LS.State.current.player;
      if (!p || !p.alive || !p.prison) return;
      LS.World.attemptPrisonBreak(p, choice);
      if (p.alive) LS.World.stepDay(true);
      else this.renderAll(true);
    }
  });
})(window.LS = window.LS || {});
