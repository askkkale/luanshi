(function (LS) {
  "use strict";

  LS.UI = LS.UI || {};

  function esc(str) {
    return LS.UI.esc ? LS.UI.esc(str) : String(str === undefined || str === null ? "" : str);
  }

  LS.extend(LS.UI, {
    // v2.1.3 九品铁匠铺货架（禁售三~一品神兵重铠，七~六品按当地匠师造诣解锁）+ 三路耗材检定开炉台
    openSmithyModal: function () {
      var p = LS.State.current.player;
      var dis = LS.World.getDisasterAt(p.x, p.y);
      var mult = dis ? 1.4 : 1;
      var ctx = LS.Events.Economy.getLocalSmithContext
        ? LS.Events.Economy.getLocalSmithContext(p)
        : { masterDuanzao: 18, selfDuanzao: 0, shelfDuanzao: 18, canRentFurnace: true, ownBigFurnace: false, hasAnvilKit: false };

      var ironQty = (p.cargo && p.cargo.g_iron && p.cargo.g_iron.qty) ? p.cargo.g_iron.qty : 0;
      var oreQty = (p.bag && p.bag.ore) ? p.bag.ore : 0;
      var curWGrade = LS.Data.getGearGradeNameByBonus(p.weaponBonus || 4, false);
      var curAGrade = LS.Data.getGearGradeNameByBonus(p.armorBonus || 2, true);
      var wBaseFee = Math.max(380, 420 + (p.weaponBonus || 0) * 185);
      var wRentFee = Math.max(160, Math.round(wBaseFee * 0.36));

      var smithHeader =
        "<div class='card' style='border-color:var(--gold)'>" +
        "<div class='card-title'><span>三路炉火精锻台（九品制）</span>" +
        "<span class='tag tag-gold'>当地匠艺 " + ctx.masterDuanzao + " 级 ｜ 自身锻造 " + ctx.selfDuanzao + " 级</span></div>" +
        "<div class='muted' style='font-size:11.5px;margin-bottom:5px'>可用钱钞：<span class='gold'>" + LS.State.fmtWen(LS.State.getTotalWen(p)) + "</span>" +
        " ｜ 货担【生铁矿炭】：<span class='" + (ironQty > 0 ? "green" : "muted") + "'>" + ironQty + "担</span>" +
        " ｜ 行囊【玄铁矿石】：<span class='" + (oreQty > 0 ? "gold" : "muted") + "'>" + oreQty + "块</span><br/>" +
        "规则：≤+14 初锻仅需铜钱；+15~+23（六~四品百炼）需耗 1担生铁矿炭 或 1块玄铁；≥+24（三~一品神兵重铸）必耗【玄铁矿石×1】。" +
        (ctx.bestSmithNpc ? ("当前坐镇名匠：【" + esc(ctx.bestSmithNpc.name) + "】。") : "当前城内无具名匠师坐镇，仅凡铁匠徒看炉。") +
        (ctx.ownBigFurnace ? (" <span class='green'>已享" + esc(ctx.furnaceTitle) + "免租炉加成！</span>") : "") + "</div>" +
        "<div style='font-size:12px;margin-bottom:5px'>当前随身：【" + curWGrade + "】" + esc(p.weaponName) + "(+" + (p.weaponBonus || 0) + ") ／ 【" + curAGrade + "】" + esc(p.armorName) + "(+" + (p.armorBonus || 0) + ")</div>" +
        "<div class='btn-grid'>" +
        "<button class='btn btn-sm btn-gold' " + (!ctx.canRentFurnace ? "disabled" : "") + " onclick='LS.UI.forgeInModal(false,\"master\")'>委托匠师锻兵 (" + LS.State.fmtWen(wBaseFee) + ")</button>" +
        "<button class='btn btn-sm' " + (!ctx.canRentFurnace ? "disabled" : "") + " onclick='LS.UI.forgeInModal(false,\"rent\")'>借炉自锻兵刃 (" + LS.State.fmtWen(wRentFee) + "·练锻造)</button>" +
        ((ctx.ownBigFurnace || ctx.hasAnvilKit)
          ? ("<button class='btn btn-sm btn-gold' onclick='LS.UI.forgeInModal(false,\"own\")'>" + (ctx.ownBigFurnace ? "自家大炉精锻兵刃 (140文)" : "行军小砧初锻 (80文·上限+10)") + "</button>")
          : "") +
        "<button class='btn btn-sm' " + (!ctx.canRentFurnace ? "disabled" : "") + " onclick='LS.UI.forgeInModal(true,\"master\")'>委托精锻护甲</button>" +
        "<button class='btn btn-sm' " + (!ctx.canRentFurnace ? "disabled" : "") + " onclick='LS.UI.forgeInModal(true,\"rent\")'>借炉自锻护甲</button>" +
        "</div></div>";

      var wRows = LS.Data.WEAPONS.filter(function (w) {
        return w.smithySold !== false;
      }).map(function (w) {
        var pr = Math.round(w.price * mult);
        var equipped = p.weaponId === w.id;
        var reqLv = w.reqDuanzao || 0;
        var locked = ctx.shelfDuanzao < reqLv;
        var gradeName = LS.Data.getGradeRule(w.grade || 9).name;
        var compatLabel = Array.isArray(w.compatSkills)
          ? w.compatSkills.map(function (cs) { return LS.Data.getSkillName(cs); }).join("/")
          : LS.Data.getSkillName(w.skill);
        var btnText = equipped ? "已佩" : (locked ? ("需匠艺≥" + reqLv) : (LS.State.fmtWen(pr) + " 换购"));
        return "<div class='list-row'>" +
          "<div><span class='gold'>【" + gradeName + "】" + esc(w.name) + "</span> <span class='tag'>+" + w.power + " · " + esc(compatLabel) + "</span> " +
          "<span class='muted' style='font-size:11px'>(" + (w.style === "blunt" ? "重钝伤内" : "锋锐伤外") + ")</span>" +
          "<div class='muted' style='font-size:11px'>" + esc(w.desc) + "</div></div>" +
          "<button class='btn btn-sm " + (equipped || locked ? "" : "btn-gold") + "' " + (equipped || locked ? "disabled" : "") +
          " onclick='LS.UI.buySmithyGear(\"" + w.id + "\", false)'>" + btnText + "</button></div>";
      }).join("");

      var aRows = LS.Data.ARMORS.filter(function (a) {
        return a.smithySold !== false;
      }).map(function (a) {
        var pr = Math.round(a.price * mult);
        var equipped = p.armorId === a.id;
        var reqLv = a.reqDuanzao || 0;
        var locked = ctx.shelfDuanzao < reqLv;
        var gradeName = LS.Data.getGradeRule(a.grade || 9).name;
        var btnText = equipped ? "已穿" : (locked ? ("需匠艺≥" + reqLv) : (LS.State.fmtWen(pr) + " 换购"));
        return "<div class='list-row'>" +
          "<div><span class='blue'>【" + gradeName + "】" + esc(a.name) + "</span> <span class='tag'>防护+" + a.def + (a.agiPen ? (" · 身法-" + a.agiPen) : "") + "</span>" +
          "<div class='muted' style='font-size:11px'>" + esc(a.desc) + "</div></div>" +
          "<button class='btn btn-sm " + (equipped || locked ? "" : "btn-gold") + "' " + (equipped || locked ? "disabled" : "") +
          " onclick='LS.UI.buySmithyGear(\"" + a.id + "\", true)'>" + btnText + "</button></div>";
      }).join("");

      var html =
        smithHeader +
        "<div class='card'><div class='card-title'><span>铁铺现货兵刃架（三～一品传世神兵唯名匠出炉雅拍或玄铁重铸可得）</span></div>" + wRows + "</div>" +
        "<div class='card'><div class='card-title'><span>甲胄衣架</span></div>" + aRows + "</div>";
      this.openModal("铁匠铺 · 九品兵甲与三路开炉", html);
    },

    buySmithyGear: function (gearId, isArmor) {
      LS.Events.Economy.buyGear(LS.State.current.player, gearId, isArmor);
      LS.State.save();
      this.renderAll();
      this.openSmithyModal();
    },

    forgeInModal: function (isArmor, mode) {
      LS.Events.Economy.forgeGear(LS.State.current.player, isArmor, mode);
      LS.State.save();
      this.renderAll();
      this.openSmithyModal();
    },

    // 【洛州州狱】在押具名囚徒探监代赎与拔刀劫狱弹窗
    openPrisonModal: function () {
      var p = LS.State.current.player;
      var jailed = (LS.World.getJailedActors ? LS.World.getJailedActors() : []).filter(function (x) { return !x.isPlayer; });
      var isCorrupt = LS.World.isCorruptGovernor && LS.World.isCorruptGovernor();
      var atLuozhou = p.alive && !p.prison && p.x === 0 && p.y === 0 && p.z === 0;

      var rows = jailed.length ? jailed.map(function (inm) {
        var pr = inm.prison;
        var bailFee = LS.World.calcBailCostWen(inm);
        var rel = p.relLedger[inm.id];
        var relTag = rel && rel.title ? (" <span class='tag tag-gold'>" + esc(rel.title) + "</span>") : "";
        var gearNote = (pr.seizedItems && pr.seizedItems.length)
          ? (" ｜ 证物房扣押：" + pr.seizedItems.map(function (it) { return esc(it.name); }).join("、"))
          : "";
        return "<div class='card'>" +
          "<div style='display:flex;justify-content:space-between;align-items:center;gap:6px'>" +
          "<div><strong>" + esc(inm.name) + "</strong> <span class='muted'>(" + esc(inm.rank) + " · 战力" + LS.Combat.calcPower(inm) + ")</span>" + relTag + "</div>" +
          (pr.executionDays
            ? ("<span class='tag tag-red'>死牢候斩 · 余" + pr.executionDays + "日</span>")
            : ("<span class='tag tag-gold'>余刑 " + pr.daysLeft + " 日</span>")) +
          "</div>" +
          "<div class='muted' style='font-size:11.5px;margin:4px 0'>罪案：" + esc(pr.crime) + gearNote + "</div>" +
          "<div class='btn-grid'>" +
          (!pr.executionDays
            ? ("<button class='btn btn-sm btn-gold' " + (!atLuozhou ? "disabled" : "") + " onclick='LS.UI.doVisitorBail(\"" + inm.id + "\")'>代缴赎银捞人 (" + LS.State.fmtWen(bailFee) + ")</button>")
            : "<span class='muted' style='font-size:11px'>死牢重犯不准寻常保释</span>") +
          "<button class='btn btn-sm btn-danger' " + (!atLuozhou ? "disabled" : "") + " onclick='LS.UI.doVisitorRaid(\"" + inm.id + "\")'>" + (pr.executionDays ? "午时提刀劫法场" : "拔刀强闯劫狱") + "</button>" +
          "<button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + inm.id + "\")'>人物详情</button>" +
          "</div></div>";
      }).join("") : "<div class='muted'>当前洛州州狱号房空置，并无在押具名江湖人物。</div>";

      var headTip =
        "<div class='muted' style='font-size:11.5px;margin-bottom:8px'>可用钱钞（现钱+银票）：<span class='gold'>" + LS.State.fmtWen(LS.State.getTotalWen(p)) + "</span> ｜ 州府吏治：" +
        (isCorrupt ? "<span class='red'>贪酷成风（久押逾5日者随身名器易遭牢头私吞流拍城底鬼市）</span>" : "<span class='green'>典狱严整</span>") +
        "。<br/>代赎落难高手可大涨救命恩情好感；强闯劫狱成功将一并遁入 (0,0,-1) 城底暗渠并背负 18 两海捕悬赏！</div>";
      this.openModal("洛州州狱 · 在押囚徒录 (" + jailed.length + "人)", headTip + rows);
    },

    doVisitorBail: function (npcId) {
      LS.World.bailPrisoner(LS.State.current.player, npcId);
      LS.State.save();
      this.renderAll(true);
      this.openPrisonModal();
    },

    doVisitorRaid: function (npcId) {
      LS.World.raidPrison(LS.State.current.player, npcId);
      LS.State.save();
      this.closeModal();
      this.renderAll(true);
    },

    // 人物详情与深度交互弹窗
    openNpcModal: function (npcId) {
      var p = LS.State.current.player;
      var n = LS.State.findActor(npcId);
      if (!n) return;
      var fac = LS.State.getFaction(n.factionId);
      var myRel = LS.State.getRel(p, n.id, n.name);
      var theirRel = LS.State.getRel(n, p.id, p.name);
      var best = LS.Combat.getBestCombatSkill(n);
      var sameCell = p.alive && !p.prison && n.alive && !n.prison && p.x === n.x && p.y === n.y && p.z === n.z;
      var isKid = LS.State.isChild(n);
      var estateNames = (n.estates || []).map(function (eid) {
        var ind = LS.Industry && LS.Industry.getIndustryById ? LS.Industry.getIndustryById(eid) : null;
        return ind ? (ind.cityName + "【" + ind.name + "】") : "";
      }).filter(Boolean).join("、");

      var npcDeedsHtml = (n.lifeLedger && n.lifeLedger.length)
        ? n.lifeLedger.slice(0, 6).map(function (e) {
            return "<div style='font-size:11.5px;padding:2px 0;border-bottom:1px dashed var(--border)'><span class='muted'>[" + esc(e.date) + "]</span> " + esc(e.text) + "</div>";
          }).join("")
        : "<div class='muted' style='font-size:11.5px'>近日尚无轰动江湖之事迹流传。</div>";

      var npcTies = Object.keys(n.relLedger || {}).filter(function (rid) {
        if (rid === p.id) return false;
        var r = n.relLedger[rid];
        return r && (r.title || r.hatred >= 35 || r.favor >= 35);
      }).slice(0, 6).map(function (rid) {
        var r = n.relLedger[rid];
        var tagText = r.title ? r.title : (r.hatred >= 35 ? ("仇怨" + r.hatred) : ("交好" + r.favor));
        var cls = r.hatred >= 35 ? "tag-red" : "tag-blue";
        return "<span class='tag " + cls + "'>" + esc(r.name) + "·" + esc(tagText) + "</span>";
      }).join("");

      var nWGrade = LS.Data.getGearGradeNameByBonus(n.weaponBonus || 4, false);

      var html =
        "<div class='card'>" +
        "<div class='card-title'><span>" + esc(n.name) + " (" + esc(n.gender || "男") + " · " + esc(n.orientation || "异性恋") + ") · " + n.age + "岁 (" + (n.alive ? "在世" : "已故") + ")</span>" +
        "<span class='tag tag-gold'>立场：" + esc(n.stance) + "</span></div>" +
        "<div class='kv-grid'>" +
        "<div>出身：" + esc(n.origin) + "</div>" +
        "<div>归属：" + esc(fac ? (fac.name + " · " + n.rank) : n.rank) + "</div>" +
        "<div>成名武艺：" + esc(best.name) + " (" + best.lv + ")</div>" +
        "<div>明面战力：<span class='gold'>" + LS.Combat.calcPower(n) + "</span></div>" +
        "<div>随身兵甲：【" + nWGrade + "】" + esc(n.weaponName || "短刃") + "(+" + (n.weaponBonus || 0) + ") / " + esc(n.armorName || "布衣") + "</div>" +
        "<div>身怀秘籍：" + Object.keys(n.bookProgress || {}).length + " 册 ｜ 盘缠约 " + LS.State.fmtWen(LS.State.getWen(n)) + "</div>" +
        (estateNames ? ("<div style='grid-column:1/-1'>名下恒产：<span class='gold'>" + esc(estateNames) + "</span></div>") : "") +
        (n.prison ? ("<div class='red' style='grid-column:1/-1'>洛州州狱在押：" + esc(n.prison.crime) + (n.prison.executionDays ? ("（死牢余" + n.prison.executionDays + "日）") : ("（余刑" + n.prison.daysLeft + "日）")) + "</div>") : "") +
        "</div>" +
        "<div class='muted' style='margin-top:6px;font-size:12px'>" + esc(LS.Events.getPublicRumor(n)) + "</div>" +
        "</div>" +
        "<div class='card'><div class='card-title'><span>江湖过往与人脉因果</span></div>" +
        (npcTies ? ("<div style='margin-bottom:5px'>" + npcTies + "</div>") : "") +
        npcDeedsHtml +
        "</div>" +
        "<div class='card'><div class='card-title'><span>关系账本 (对方对你的态度)</span>" +
        (myRel.title ? ("<span class='tag tag-gold'>名分：" + esc(myRel.title) + "</span>") : "") + "</div>" +
        "<div class='kv-grid'>" +
        "<div>好感：<span class='green'>" + theirRel.favor + "</span></div>" +
        "<div>仇恨：<span class='red'>" + theirRel.hatred + "</span></div>" +
        "<div>畏惧：<span class='purple'>" + theirRel.fear + "</span></div>" +
        "<div>恩情：<span class='gold'>" + theirRel.grace + "</span></div>" +
        "</div></div>";

      if (sameCell) {
        var giftItemBtns = Object.keys(p.bag || {}).filter(function (k) { return p.bag[k] > 0; }).map(function (k) {
          var im = LS.Data.getItemMeta(k);
          return "<button class='btn btn-sm' onclick='LS.UI.npcGiftItem(\"" + n.id + "\",\"" + k + "\")'>赠【" + esc(im.name) + "】</button>";
        }).join("");

        var inMyParty = n.partyLeaderId === p.id;
        var partyGearHtml = "";
        if (inMyParty) {
          var canPassW = p.weaponId && p.weaponId !== "w_dagger" && (p.weaponBonus || 0) > (n.weaponBonus || 0);
          var canPassA = p.armorId && p.armorId !== "a_cloth" && (p.armorBonus || 0) > (n.armorBonus || 0);
          var shareBooks = Object.keys(p.bookProgress || {}).filter(function (bid) {
            var bm = LS.Data.getManualMeta(bid);
            if (!bm || (n.bookProgress && n.bookProgress[bid])) return false;
            if (bm.grade <= 3 && bm.factionId && n.factionId !== bm.factionId) {
              var isMyChild = (n.birthParentId === p.id || n.adoptedById === p.id);
              if (!isMyChild) return false;
            }
            return LS.State.getBookPct(p, bid) >= 30;
          }).slice(0, 4).map(function (bid) {
            var bm = LS.Data.getManualMeta(bid);
            return "<button class='btn btn-sm' onclick='LS.UI.npcPassManual(\"" + n.id + "\",\"" + bid + "\")'>授《" + esc(bm.name) + "》</button>";
          }).join("");
          partyGearHtml =
            "<div class='card' style='border-color:var(--gold)'><div class='card-title'><span>同道行囊互通 · 赐装授业</span></div><div class='btn-grid'>" +
            (canPassW ? ("<button class='btn btn-sm btn-gold' onclick='LS.UI.npcPassGear(\"" + n.id + "\",false)'>赐随身【" + esc(p.weaponName) + "】</button>") : "") +
            (canPassA ? ("<button class='btn btn-sm btn-gold' onclick='LS.UI.npcPassGear(\"" + n.id + "\",true)'>赐随身【" + esc(p.armorName) + "】</button>") : "") +
            shareBooks +
            (!canPassW && !canPassA && !shareBooks ? "<span class='muted' style='font-size:11px'>（暂无高于对方的随身兵甲或已入门秘籍可传授，行囊丹药杂物可用下方按钮直接赠予）</span>" : "") +
            "</div></div>";
        }
        html +=
          partyGearHtml +
          "<div class='card'><div class='card-title'>日常交际 · 同道结缘 · 请教破障</div><div class='btn-grid'>" +
          "<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"chat\")'>闲聊打听风闻</button>" +
          "<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"drink\")'>" + (isKid ? "买糖葫芦 (15文)" : "把酒言欢 (酒/120文)") + "</button>" +
          "<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"gift\")'>奉礼 1 两结欢</button>" +
          (!isKid ? ("<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"spar\")'>比武切磋</button>") : "") +
          (!isKid ? ("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"teach\")'>请教秘籍破障</button>") : "") +
          (!isKid && Object.keys(n.bookProgress || {}).length ? ("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"trade\")'>询价求购抄本</button>") : "") +
          (inMyParty
            ? ("<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"leave_party\")'>拱手辞别同道</button>")
            : ("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"invite_party\")'>邀为同道同行</button>")) +
          (!isKid && !inMyParty ? ("<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"hire_party\")'>日薪雇为护卫</button>") : "") +
          (!isKid ? ("<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"sworn\")'>义结金兰</button>") : "") +
          (!isKid ? ("<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"master\")'>拜师学艺</button>") : "") +
          (!isKid ? ("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"lover\")'>表白结为伴侣</button>") : "") +
          (!isKid ? ("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"intimate\")'>春宵一刻</button>") : "") +
          (isKid
            ? ("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"recruit_npc\")'>收留膝下抚养</button>")
            : (p.factionId && !n.factionId ? ("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"recruit_npc\")'>引荐招揽入派</button>") : "")) +
          "</div>" +
          (giftItemBtns ? ("<div class='btn-grid' style='margin-top:6px;border-top:1px dashed var(--border);padding-top:6px'>" + giftItemBtns + "</div>") : "") +
          "</div>";

        if (!isKid) {
          html +=
            "<div class='card'><div class='card-title'>医卜问命</div><div class='btn-grid'>" +
            "<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"pulse\")'>请其诊脉看伤寿 (600文)</button>" +
            "<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"divine\")'>请其起卦问气数 (650文)</button>" +
            "</div></div>" +
            "<div class='card'><div class='card-title'><span class='red'>阴谋倾轧 · 夺宝结仇</span></div><div class='btn-grid'>" +
            "<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"discord\")'>巧言挑拨是非</button>" +
            "<button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"kill\")'>拔刃生死搏杀</button>" +
            "<button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"steal\")'>妙手暗窃财物</button>" +
            "<button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"poison\")'>暗中投毒</button>" +
            "<button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"torture\")'>酷刑逼供秘籍</button>" +
            "<button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"force_intimate\")'>采花强逼</button>" +
            "<button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"assassin\")'>暗市买凶刺杀 (15两)</button>" +
            "</div></div>";
        }
      } else if (p.alive && !p.prison && n.alive && n.prison && p.x === 0 && p.y === 0 && p.z === 0) {
        var bCost = LS.World.calcBailCostWen ? LS.World.calcBailCostWen(n) : 0;
        html +=
          "<div class='card' style='border-color:var(--red)'><div class='card-title'><span class='red'>洛州州狱探监操作</span></div>" +
          "<div class='btn-grid'>" +
          (!n.prison.executionDays ? ("<button class='btn btn-gold' onclick='LS.UI.doVisitorBail(\"" + n.id + "\")'>代缴赎银保释 (" + LS.State.fmtWen(bCost) + ")</button>") : "") +
          "<button class='btn btn-danger' onclick='LS.UI.doVisitorRaid(\"" + n.id + "\")'>提刀强闯州狱劫人</button>" +
          "</div></div>";
      } else if (p.alive && n.alive && !isKid) {
        html +=
          "<div class='card'><div class='muted'>对方当前位于 (" + n.x + ", " + n.y + ", " + n.z + ")，不在同一坐标。</div>" +
          "<div class='btn-grid'><button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"assassin\")'>暗市买凶远程刺杀 (15两)</button></div></div>";
      }

      this.openModal("人物档案与交互 · " + n.name, html);
    },

    npcGiftItem: function (npcId, itemId) {
      var p = LS.State.current.player;
      var n = LS.State.findActor(npcId);
      if (!p || !p.alive || !n || !n.alive) { this.closeModal(); return; }
      LS.Events.Economy.giftBagItem(p, n, itemId);
      LS.State.save();
      this.renderAll();
      this.openNpcModal(npcId);
    },

    npcPassGear: function (npcId, isArmor) {
      var p = LS.State.current.player;
      var n = LS.State.findActor(npcId);
      if (!p || !p.alive || !n || !n.alive || n.partyLeaderId !== p.id) return;
      if (isArmor) {
        var oldAName = p.armorName;
        LS.State.equipArmor(n, p.armorId, p.armorName, p.armorBonus);
        LS.State.equipArmor(p, "a_cloth");
        LS.State.adjustRel(n, p, { favor: 14, grace: 16 });
        LS.State.addLog("important", "【同道赐甲】你解下随身【" + oldAName + "】赐予同道【" + n.name + "】披挂护身！");
      } else {
        var oldWName = p.weaponName;
        LS.State.equipWeapon(n, p.weaponId, p.weaponName, p.weaponBonus);
        LS.State.equipWeapon(p, "w_dagger");
        LS.State.adjustRel(n, p, { favor: 14, grace: 16 });
        LS.State.addLog("important", "【同道赐兵】你将佩兵【" + oldWName + "】赐予同道【" + n.name + "】执拿防身！");
      }
      LS.State.save();
      this.renderAll();
      this.openNpcModal(npcId);
    },

    npcPassManual: function (npcId, manualId) {
      var p = LS.State.current.player;
      var n = LS.State.findActor(npcId);
      var bm = LS.Data.getManualMeta(manualId);
      if (!p || !p.alive || !n || !n.alive || !bm || n.partyLeaderId !== p.id) return;
      var isSecret = bm.grade <= 3 && bm.factionId && n.factionId !== bm.factionId;
      LS.State.acquireManual(n, bm, { initPct: 15, secretTaught: isSecret });
      LS.State.adjustRel(n, p, { favor: 15, grace: 20 });
      LS.State.addLog("important", "【同道授经】你将已参悟入门的《" + bm.name + "》手抄口诀传授给同道【" + n.name + "】研习！");
      LS.State.save();
      this.renderAll();
      this.openNpcModal(npcId);
    },

    npcAction: function (npcId, type) {
      var p = LS.State.current.player;
      var n = LS.State.findActor(npcId);
      if (!p || !p.alive || !n || !n.alive) { this.closeModal(); return; }

      if (type === "spar") LS.Combat.resolveDuel(p, n, false, false);
      else if (type === "kill") LS.Combat.resolveDuel(p, n, true, false);
      else if (type === "chat") LS.Events.Economy.chatRumor(p, n);
      else if (type === "drink") LS.Events.Economy.drinkWithNpc(p, n);
      else if (type === "gift") LS.Events.Economy.giftNpc(p, n, 1000);
      else if (type === "teach") LS.Combat.askTeachManual(p, n, null);
      else if (type === "trade") LS.Events.Economy.tradeWithNpc(p, n);
      else if (type === "guard") LS.Events.Economy.hireBodyguard(p, n);
      else if (type === "invite_party") {
        var tr = LS.State.getRel(n, p.id, p.name);
        if (tr.favor >= 45 || /师徒|伴侣|义亲|结义|亲子|义子/.test(tr.title || "")) {
          if (LS.State.joinParty(p, n, tr.title || "同道", 0)) LS.State.addLog("important", "【同道同行】【" + n.name + "】欣然加入你的五人同道队伍，共闯乱世！");
          else LS.State.addLog("normal", "同道队伍已满 5 人，无法继续邀约。");
        } else {
          LS.State.addLog("normal", "【" + n.name + "】与你交情尚浅（需好感 ≥ 45 或已结师徒/伴侣/结义），婉拒同行。");
        }
      } else if (type === "hire_party") {
        var wage = Math.max(45, Math.round(LS.Combat.calcPower(n) * 1.1));
        if (LS.State.joinParty(p, n, "雇佣护卫", wage)) {
          LS.State.addLog("important", "【雇为护卫】你以日薪 " + LS.State.fmtWen(wage) + " 雇下【" + n.name + "】随队护卫！");
        } else {
          LS.State.addLog("normal", "队伍已满 5 人或对方不便同行。");
        }
      } else if (type === "leave_party") {
        LS.State.leaveParty(n);
        LS.State.addLog("normal", "你与【" + n.name + "】拱手作别，各自赶路。");
      } else if (type === "sworn") {
        var trS = LS.State.getRel(n, p.id, p.name);
        if (trS.favor >= 55) {
          LS.State.adjustRel(p, n, { favor: 15, grace: 10 }, "义亲·结义");
          LS.State.adjustRel(n, p, { favor: 15, grace: 10 }, "义亲·结义");
          LS.State.recordLife(p, "与【" + n.name + "】撮土为香结为生死义亲", { kindness: 2, social: 3 }, true);
          LS.State.recordLife(n, "与【" + p.name + "】撮土为香结为生死义亲", { kindness: 2, social: 3 }, true);
          LS.State.addLog("important", "【义结金兰】你与【" + n.name + "】撮土为香义结金兰，今后情同手足！");
        } else LS.State.addLog("normal", "【" + n.name + "】笑道：「交情尚浅（需好感 ≥ 55），且再多喝几顿酒罢。」");
      } else if (type === "master") {
        var trM = LS.State.getRel(n, p.id, p.name);
        if (trM.favor >= 40 && LS.Combat.calcPower(n) > LS.Combat.calcPower(p)) {
          LS.State.adjustRel(p, n, { favor: 12, grace: 15 }, "师徒");
          LS.State.adjustRel(n, p, { favor: 12 }, "师徒");
          LS.State.recordLife(p, "行大礼拜【" + n.name + "】为师", { discipline: 2 }, true);
          LS.State.recordLife(n, "收【" + p.name + "】为门下弟子", null, false);
          LS.State.addLog("important", "【磕头拜师】你行大礼拜【" + n.name + "】为师，从此获准请教其高阶功法！");
        } else LS.State.addLog("normal", "【" + n.name + "】摆手推辞（需对方战力高于你且好感 ≥ 40）。");
      } else if (type === "lover") {
        var trL = LS.State.getRel(n, p.id, p.name);
        if (!LS.State.canBeLovers(p, n)) {
          LS.State.addLog("normal", "【" + n.name + "】（" + n.gender + " · " + n.orientation + "）与你性向不合，含笑婉拒，愿与你做一世知己。");
        } else if (trL.favor >= 65) {
          LS.State.adjustRel(p, n, { favor: 20 }, "伴侣");
          LS.State.adjustRel(n, p, { favor: 20 }, "伴侣");
          LS.State.recordLife(p, "与【" + n.name + "】倾心相许，定下白首之约结为伴侣", { kindness: 3, sensitivity: -3, social: 2 }, true);
          LS.State.recordLife(n, "与【" + p.name + "】倾心相许，定下白首之约结为伴侣", { kindness: 3, sensitivity: -3, social: 2 }, true);
          LS.State.addLog("important", "【喜结连理】你向【" + n.name + "】倾诉衷肠，二人两情相悦正式结为伴侣！");
        } else LS.State.addLog("normal", "【" + n.name + "】面颊微红婉拒（需好感 ≥ 65）。");
      } else if (type === "intimate") LS.Combat.intimateInteraction(p, n, false);
      else if (type === "force_intimate") LS.Combat.intimateInteraction(p, n, true);
      else if (type === "recruit_npc") LS.Events.Economy.recruitOrAdoptNpc(p, n);
      else if (type === "discord") LS.Events.Economy.sowDiscord(p, n);
      else if (type === "pulse") LS.Events.Economy.diagnosePulse(p, n);
      else if (type === "divine") LS.Events.Economy.divineFortune(p, n);
      else if (type === "steal") LS.Combat.stealFromNpc(p, n);
      else if (type === "poison") LS.Combat.poisonNpc(p, n);
      else if (type === "torture") LS.Combat.tortureForManual(p, n, false);
      else if (type === "assassin") LS.Events.Economy.hireAssassin(p, n);

      LS.State.save();
      this.closeModal();
      this.renderAll();
    },

    openVaultModal: function () {
      var p = LS.State.current.player;
      var fac = LS.State.getFaction(p.factionId);
      var pool = LS.Data.MANUALS.filter(function (m) {
        return !m.factionId || (fac && m.factionId === fac.id);
      });
      pool.sort(function (a, b) { return b.grade - a.grade; });
      var rows = pool.map(function (m) {
        var rule = LS.Data.getGradeRule(m.grade);
        var needTitle = fac ? LS.Data.getRankTitle(fac, rule.minRankLv) : "";
        return "<div class='list-row'>" +
          "<div><span class='gold'>【" + rule.name + "】《" + esc(m.name) + "》</span> (" + LS.Data.getSkillName(m.skill) + " · 需" + esc(needTitle) + (m.evil ? " · 诡道" : "") + ")</div>" +
          "<button class='btn btn-sm' onclick='LS.UI.redeemManual(\"" + m.id + "\")'>兑 (" + rule.contrib + "贡献)</button></div>";
      }).join("");
      this.openModal("藏经阁 · 门派贡献请书 (当前贡献 " + (p.contrib || 0) + " · 五品以上须掌阁审批)", rows);
    },

    redeemManual: function (manualId) {
      LS.Combat.redeemFactionManual(LS.State.current.player, manualId);
      LS.State.save();
      this.closeModal();
      this.renderAll();
    },

    openFoundModal: function (asEmperor) {
      var p = LS.State.current.player;
      var title = asEmperor ? "据点宣称 · 改制建号" : "聚众立旗 · 自立门户";
      var html =
        "<div class='muted' style='margin-bottom:8px'>" +
        (asEmperor
          ? "耗资 150 两于 (" + p.x + "," + p.y + "," + p.z + ") 筑坛改制、定立国号。名器与威望未足之时贸然建号，必招致诸方朝堂与强藩兴兵讨伐。"
          : "耗资 50 两于当前坐标 (" + p.x + "," + p.y + "," + p.z + ") 聚拢人马创立门户。") +
        "</div>" +
        "<input id='inp-fac-name' class='btn' style='width:100%;margin-bottom:10px;padding:7px' placeholder='拟定名号（最多8字）' maxlength='8' />" +
        "<div class='btn-grid'>" +
        "<button class='btn btn-gold' onclick='LS.UI.confirmFound(" + (asEmperor ? "true" : "false") + ")'>立旗宣称</button>" +
        (!asEmperor && LS.State.getTotalWen(p) >= 150000 ? "<button class='btn btn-danger' onclick='LS.UI.confirmFound(true)'>直接建国改元 (150两)</button>" : "") +
        "</div>";
      this.openModal(title, html);
    },

    confirmFound: function (asEmperor) {
      var val = (document.getElementById("inp-fac-name").value || "").trim();
      LS.World.foundOrClaimEmpire(LS.State.current.player, val, asEmperor);
      LS.State.save();
      this.closeModal();
      this.renderAll();
    },

    openUrgentModal: function () {
      var s = LS.State.current;
      if (!s.urgentBox.length) {
        this.openModal("江湖急报箱", "<div class='muted'>当前急报箱空空如也。未开启急报自动暂停时，当面截杀与奇遇将结合你的大五心性、战力差与伤势当场直决并载入江湖日志；慢书信（招揽/结义/入狱）方暂存于此。</div>");
        return;
      }
      var html = s.urgentBox.map(function (u) {
        var leftDays = Math.max(1, u.expireTick - s.tick);
        var btns = u.options.map(function (optText, idx) {
          return "<button class='btn btn-gold' onclick='LS.UI.pickUrgent(\"" + u.id + "\"," + idx + ")'>" + esc(optText) + "</button>";
        }).join("");
        return "<div class='card' style='border-color:var(--gold)'>" +
          "<div class='card-title'><span>" + esc(u.title) + "</span><span class='muted'>" + (u.isT0 ? "当面对峙·推进时间即决" : (leftDays + "日后按心性自决")) + "</span></div>" +
          "<div style='margin-bottom:8px;font-size:12.5px'>" + esc(u.desc) + "</div>" +
          "<div class='btn-grid'>" + btns + "</div></div>";
      }).join("");
      this.openModal("江湖急报箱 (" + s.urgentBox.length + " 封待决)", html);
    },

    pickUrgent: function (urgId, idx) {
      LS.Events.resolveUrgent(urgId, idx, false);
      if (LS.State.current.urgentBox.length > 0) {
        this.openUrgentModal();
      } else {
        this.closeModal();
      }
    },

    showBiographyModalById: function (graveId, showReincarnate) {
      var s = LS.State.current;
      var g = s.graves.filter(function (x) { return x.id === graveId; })[0];
      if (g) this.showBiographyModal(g, showReincarnate);
    },

    showBiographyModal: function (grave, showReincarnate) {
      var s = LS.State.current;
      var p = s.player;
      var paras = String(grave.bio || "").split("\n\n").map(function (pr) {
        return "<p style='margin-bottom:10px;text-indent:2em'>" + esc(pr) + "</p>";
      }).join("");

      var gw = grave.wen !== undefined ? grave.wen : (grave.silver || 0) * 1000;
      var legacyInfo =
        "<div class='card'><div class='card-title'><span>遗冢封存遗产 · 坐标 (" + grave.x + ", " + grave.y + ", " + grave.z + ")</span></div>" +
        "<div class='muted' style='font-size:12px'>钱钞：" + LS.State.fmtWen(gw) + " ｜ 秘籍：" +
        (grave.manuals && grave.manuals.length ? esc(grave.manuals.join("、")) : "无") +
        (grave.weaponBonus > 4 && grave.weaponName ? (" ｜ 遗兵：" + esc(grave.weaponName) + "(+" + grave.weaponBonus + ")") : "") +
        " ｜ 状态：" + (grave.looted ? ("已被" + esc(grave.lootedBy) + "发掘") : "静待后人发掘") + "</div></div>";

      var actionHtml = "";
      if (!p.alive || showReincarnate) {
        var heirs = s.npcs.filter(function (n) {
          if (!n.alive) return false;
          var r = p.relLedger[n.id];
          return n.adoptedById === p.id || n.birthParentId === p.id || n.partyLeaderId === p.id ||
            (r && /亲子|义子|师徒|伴侣|义亲/.test(r.title || ""));
        });
        var heirBtns = heirs.slice(0, 3).map(function (hNpc) {
          return "<button class='btn btn-gold' onclick='LS.UI.confirmReincarnate(\"" + hNpc.id + "\")'>薪火相传：接管【" + esc(hNpc.name) + "】(" + hNpc.age + "岁·" + esc(hNpc.rank) + ")</button>";
        }).join("");
        actionHtml =
          "<div class='btn-grid' style='justify-content:flex-end;margin-top:10px'>" +
          heirBtns +
          "<button class='btn' onclick='LS.UI.confirmReincarnate()'>踏入下一世 (随机16岁路人)</button></div>";
      }

      this.openModal("《" + grave.name + "本纪》", paras + legacyInfo + actionHtml);
    },

    confirmReincarnate: function (heirId) {
      this.closeModal();
      LS.State.reincarnatePlayer(heirId);
    },

    openSaveModal: function () {
      var s = LS.State.current;
      var verLabel = (LS.Data && LS.Data.VERSION) ? LS.Data.VERSION : "EA v2.1.3_5";
      var brief = LS.State.buildWorldBriefing();
      var autoChecked = (s && s.autoPauseUrgent) ? "checked" : "";
      var approxBytes = (LS.State.getApproxSaveBytes ? LS.State.getApproxSaveBytes() : 0);
      var sizeTag = approxBytes > 0 ? ("本地紧凑存档 ~" + Math.max(1, Math.round(approxBytes / 1024)) + " KB") : "无损脱水存储已启用";
      var html =
        "<div class='card'>" +
        "<div class='card-title'><span>挂机偏好设置</span><span class='tag tag-gold'>" + esc(verLabel) + "</span></div>" +
        "<label style='display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12.5px'>" +
        "<input type='checkbox' " + autoChecked + " onchange='LS.UI.toggleAutoPauseUrgent(this.checked)' />" +
        "<span>遇到当面危机/【江湖急报】时自动暂停让我拍板（未勾选时当面危机将按心性与战力伤势当场直决）</span></label>" +
        "</div>" +
        "<div class='card'>" +
        "<div class='card-title'><span>明文 .json 存档文件 (推荐联调复盘使用)</span><span class='tag'>" + esc(sizeTag) + "</span></div>" +
        "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>可一键下载无损脱水 .json 存档文件发给开发者分析经济/人口分布，或随时从新旧本地 JSON 文件恢复进度：</div>" +
        "<div class='btn-grid'>" +
        "<button class='btn btn-gold' onclick='LS.UI.downloadSaveJson()'>下载 .json 明文存档</button>" +
        "<label class='btn' style='cursor:pointer'>选择 .json 文件导入<input type='file' accept='.json,application/json' style='display:none' onchange='LS.UI.importSaveFile(this)' /></label>" +
        "<button class='btn' onclick='LS.UI.copyBriefing()'>复制当前世界数据简报</button>" +
        "</div></div>" +
        "<div class='card'><div class='card-title'><span>当前世界生态速览</span></div>" +
        "<pre id='txt-world-brief' style='font-size:11px;white-space:pre-wrap;color:var(--text);max-height:150px;overflow-y:auto'>" + esc(brief) + "</pre></div>" +
        "<div class='card'><div class='card-title'><span>Base64 存档码备份（按需生成）</span></div>" +
        "<textarea id='txt-save-b64' class='save-box' style='height:75px' placeholder='点击下方【生成并复制 Base64 存档码】按需生成，或直接在此粘贴 Base64 / JSON 文本后点击导入...'></textarea>" +
        "<div class='btn-grid'>" +
        "<button class='btn' onclick='LS.UI.copySaveStr()'>生成并复制 Base64 存档码</button>" +
        "<button class='btn' onclick='LS.UI.importSaveStr()'>从文本框导入 (支持 JSON 或 Base64)</button>" +
        "</div></div>" +
        "<div class='card' style='border-color:#5c2323'>" +
        "<div class='card-title'><span class='red'>危险操作 · 毁灭并重开乱世</span></div>" +
        "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>彻底清空当前时间线与所有前世遗冢，重新生成第 1 世新世界（不可撤销）：</div>" +
        "<button class='btn btn-danger' onclick='LS.UI.confirmHardReset()'>重开新乱世</button>" +
        "</div>";
      this.openModal("系统设置与存档备份 · " + verLabel, html);
    },

    downloadSaveJson: function () {
      var s = LS.State.current;
      var verSlug = String((LS.Data && LS.Data.VERSION) ? LS.Data.VERSION : "v2.1.3_5").replace(/^EA\s*/i, "").trim();
      var json = LS.State.exportSaveJson();
      var blob = new Blob([json], { type: "application/json;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "luanshi_" + verSlug + "_gen" + s.gen + "_y" + s.year + "m" + s.month + "d" + s.day + ".json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },

    importSaveFile: function (inputEl) {
      var self = this;
      var file = inputEl && inputEl.files && inputEl.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        try {
          if (LS.State.importSaveJson(String(ev.target.result || ""))) {
            LS.World.setSpeed(0);
            self.closeModal();
            self.renderIntentBar();
            self.updateSpeedButtons();
            self.renderAll();
            alert("JSON 存档导入成功！");
          } else {
            alert("JSON 存档结构校验未通过。");
          }
        } catch (err) {
          alert("JSON 文件解析失败：" + err.message);
        }
      };
      reader.readAsText(file, "utf-8");
    },

    copyBriefing: function () {
      var text = LS.State.buildWorldBriefing();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { alert("世界数据简报已复制到剪贴板！"); });
      } else {
        var el = document.getElementById("txt-save-b64");
        el.value = text;
        el.select();
        document.execCommand("copy");
        alert("世界数据简报已复制到剪贴板！");
      }
    },

    copySaveStr: function () {
      var el = document.getElementById("txt-save-b64");
      var b64 = LS.State.exportSaveBase64();
      if (el) el.value = b64;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(b64).then(function () {
          alert("Base64 存档码已生成并复制到剪贴板！");
        }, function () {
          if (el) { el.select(); document.execCommand("copy"); }
          alert("Base64 存档码已生成并复制到剪贴板！");
        });
      } else if (el) {
        el.select();
        document.execCommand("copy");
        alert("Base64 存档码已生成并复制到剪贴板！");
      }
    },

    importSaveStr: function () {
      var val = (document.getElementById("txt-save-b64").value || "").trim();
      try {
        var ok = val.charAt(0) === "{" ? LS.State.importSaveJson(val) : LS.State.importSaveBase64(val);
        if (ok) {
          LS.World.setSpeed(0);
          this.closeModal();
          this.renderIntentBar();
          this.updateSpeedButtons();
          this.renderAll();
          alert("存档导入成功！");
        } else {
          alert("存档格式校验未通过。");
        }
      } catch (e) {
        alert("存档解析失败，请确认粘贴完整。");
      }
    }
  });
})(window.LS = window.LS || {});
