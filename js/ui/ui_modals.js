(function (LS) {
  "use strict";

  LS.UI = LS.UI || {};

  function esc(str) {
    return LS.UI.esc ? LS.UI.esc(str) : String(str === undefined || str === null ? "" : str);
  }

  function escJsArg(str) {
    return LS.UI.escJsArg ? LS.UI.escJsArg(str) : esc(str);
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
      var curWMax = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(p.weaponId, false) : 20;
      var curAMax = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(p.armorId, true) : 15;
      var wBaseFee = Math.max(380, 420 + (p.weaponBonus || 0) * 185);
      var wRentFee = Math.max(160, Math.round(wBaseFee * 0.36));

      var smithHeader =
        "<div class='card' style='border-color:var(--gold)'>" +
        "<div class='card-title'><span>三路炉火精锻台（九品制·底胚胎骨封顶）</span>" +
        "<span class='tag tag-gold'>当地匠艺 " + ctx.masterDuanzao + " 级 ｜ 自身锻造 " + ctx.selfDuanzao + " 级</span></div>" +
        "<div class='muted' style='font-size:11.5px;margin-bottom:5px'>可用钱钞：<span class='gold'>" + LS.State.fmtWen(LS.State.getTotalWen(p)) + "</span>" +
        " ｜ 货担【生铁矿炭】：<span class='" + (ironQty > 0 ? "green" : "muted") + "'>" + ironQty + "担</span>" +
        " ｜ 行囊【玄铁矿石】：<span class='" + (oreQty > 0 ? "gold" : "muted") + "'>" + oreQty + "块</span><br/>" +
        "规则：凡铁胚上限+10(甲+6)、七品良兵胚上限+20(甲+15)、六~四品精胚上限+23、唯三品神兵胚可重铸至+36；+15~+23需生铁或玄铁，≥+24必耗玄铁。" +
        (ctx.bestSmithNpc ? ("当前坐镇匠师：【" + esc(ctx.bestSmithNpc.name) + "】。") : "当前城内无具名匠师坐镇，仅凡铁匠徒看炉。") +
        (ctx.ownBigFurnace ? (" <span class='green'>已享" + esc(ctx.furnaceTitle) + "免租炉加成！</span>") : "") + "</div>" +
        "<div style='font-size:12px;margin-bottom:5px'>当前随身：【" + curWGrade + "】" + esc(p.weaponName) + "(+" + (p.weaponBonus || 0) + "/上限+" + curWMax + ") ／ 【" + curAGrade + "】" + esc(p.armorName) + "(+" + (p.armorBonus || 0) + "/上限+" + curAMax + ")</div>" +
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
        var wMaxCap = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(w, false) : 20;
        var btnText = equipped ? "已佩" : (locked ? ("需匠艺≥" + reqLv) : (LS.State.fmtWen(pr) + " 换购"));
        return "<div class='list-row'>" +
          "<div><span class='gold'>【" + gradeName + "】" + esc(w.name) + "</span> <span class='tag'>+" + w.power + " (上限+" + wMaxCap + ") · " + esc(compatLabel) + "</span> " +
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
        var aMaxCap = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(a, true) : 15;
        var btnText = equipped ? "已穿" : (locked ? ("需匠艺≥" + reqLv) : (LS.State.fmtWen(pr) + " 换购"));
        return "<div class='list-row'>" +
          "<div><span class='blue'>【" + gradeName + "】" + esc(a.name) + "</span> <span class='tag'>防护+" + a.def + " (上限+" + aMaxCap + ")" + (a.agiPen ? (" · 身法-" + a.agiPen) : "") + "</span>" +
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

    // v2.1.4 人物名刺与渐进式交互弹窗（双名字俗名展示、结缘印记、异格迷雾飞鸽/茶肆打听、三渠道买凶）
    openNpcModal: function (npcId) {
      var s = LS.State.current;
      var p = s.player;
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
      var secTitle = (n.secularName && n.secularName !== n.name) ? (" · 俗名：" + esc(n.secularName)) : "";
      var fog = this.getFogLocationInfo ? this.getFogLocationInfo(p, n) : { text: "行踪未明", exactCoord: null, homeCoord: null };
      var bondNote = myRel.note || theirRel.note || ((myRel.met || 0) > 0 ? "曾有照面之缘" : "素未谋面·仅闻其名");
      var assCh = (LS.Events.Economy && LS.Events.Economy.getAssassinChannel) ? LS.Events.Economy.getAssassinChannel(p, n) : { ok: false, reason: "" };

      var html =
        "<div class='card'>" +
        "<div class='card-title'><span>" + esc(n.name) + secTitle + " (" + esc(n.gender || "男") + " · " + esc(n.orientation || "异性恋") + ") · " + n.age + "岁 (" + (n.alive ? "在世" : "已故") + ")</span>" +
        "<span class='tag tag-gold'>立场：" + esc(n.stance) + "</span></div>" +
        "<div class='kv-grid'>" +
        "<div>出身：" + esc(n.origin) + "</div>" +
        "<div>归属：" + esc(fac ? (fac.name + " · " + n.rank) : n.rank) + "</div>" +
        "<div>成名武艺：" + esc(best.name) + " (" + best.lv + ")</div>" +
        "<div>明面战力：<span class='gold'>" + LS.Combat.calcPower(n) + "</span></div>" +
        "<div>随身兵甲：【" + nWGrade + "】" + esc(n.weaponName || "短刃") + "(+" + (n.weaponBonus || 0) + ")" + (n.weaponLegacyTag ? (" <span class='tag tag-purple'>" + esc(n.weaponLegacyTag) + "</span>") : "") + " / " + esc(n.armorName || "布衣") + "</div>" +
        "<div>身怀秘籍：" + Object.keys(n.bookProgress || {}).length + " 册" + (sameCell ? (" ｜ 盘缠约 " + LS.State.fmtWen(LS.State.getWen(n))) : "") + "</div>" +
        "<div style='grid-column:1/-1'>行踪门庭：<span class='blue'>" + esc(fog.text) + "</span></div>" +
        (estateNames ? ("<div style='grid-column:1/-1'>名下恒产：<span class='gold'>" + esc(estateNames) + "</span></div>") : "") +
        (n.prison ? ("<div class='red' style='grid-column:1/-1'>洛州州狱在押：" + esc(n.prison.crime) + (n.prison.executionDays ? ("（死牢余" + n.prison.executionDays + "日）") : ("（余刑" + n.prison.daysLeft + "日）")) + "</div>") : "") +
        "</div>" +
        "<div class='muted' style='margin-top:6px;font-size:12px'>" + esc(LS.Events.getPublicRumor(n)) + "</div>" +
        "</div>" +
        "<div class='card'><div class='card-title'><span>结缘印记与双向态度</span>" +
        ((myRel.title || theirRel.title) ? ("<span class='tag tag-gold'>名分：" + esc(myRel.title || theirRel.title) + "</span>") : "") + "</div>" +
        "<div style='font-size:12px;margin-bottom:5px'>渊源：<span class='gold'>" + esc(bondNote) + "</span> <span class='muted'>（累计交集 " + (Math.max(myRel.met || 0, theirRel.met || 0)) + " 回 ｜ 你对其好感 " + (myRel.favor || 0) + "）</span></div>" +
        "<div class='kv-grid'>" +
        "<div>其对你态度 → 好感：<span class='" + ((theirRel.favor || 0) < 0 ? "red" : "green") + "'>" + theirRel.favor + "</span></div>" +
        "<div>仇恨：<span class='red'>" + theirRel.hatred + "</span></div>" +
        "<div>畏惧：<span class='purple'>" + theirRel.fear + "</span></div>" +
        "<div>恩情：<span class='gold'>" + theirRel.grace + "</span></div>" +
        ((LS.State.getDemeanorCueFromNpc && LS.State.getDemeanorCueFromNpc(n, p))
          ? ("<div style='grid-column:1/-1'>神态气机：<span class='purple'>" + esc(LS.State.getDemeanorCueFromNpc(n, p).cue) + "</span></div>")
          : "") +
        ((myRel.leverage || 0) >= 16
          ? ("<div style='grid-column:1/-1'>你握有其阴私：<span class='gold'>「" + esc(myRel.leverageNote || "街巷阴私") + "」</span></div>")
          : "") +
        "</div></div>" +
        "<div class='card'><div class='card-title'><span>江湖过往与人脉因果</span></div>" +
        (npcTies ? ("<div style='margin-bottom:5px'>" + npcTies + "</div>") : "") +
        npcDeedsHtml +
        "</div>";

      if (sameCell) {
        var giftItemBtns = Object.keys(p.bag || {}).filter(function (k) {
          return p.bag[k] > 0 && !(LS.Inventory && LS.Inventory.isItemLocked(p, "item:" + k));
        }).map(function (k) {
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

        var canPulse = !isKid && ((n.skills && n.skills.yishu && n.skills.yishu.lv >= 22) || n.roleTag === "坐堂名医" || n.roleTag === "江湖术医");
        var canDivine = !isKid && ((n.skills && n.skills.xuanshu && n.skills.xuanshu.lv >= 22) || n.roleTag === "隐世术士" || n.roleTag === "江湖术医");
        var drinkLabel = isKid ? "买糖葫芦 (15文)" : (n.factionId === "sect_shaolin" ? "清茶论禅 (35文)" : "把酒言欢 (酒/120文)");

        var deepBtns = [];
        var deepHints = [];
        if (isKid) {
          deepBtns.push("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"recruit_npc\")'>收留膝下抚养</button>");
        } else {
          var breakableSkills = (LS.Combat.findBreakableSkillsFromMaster) ? LS.Combat.findBreakableSkillsFromMaster(p, n) : [];
          if (breakableSkills.length > 0) {
            deepBtns.push("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"break_guide\")'>请教「" + esc(LS.Data.getSkillName(breakableSkills[0])) + "」破阶</button>");
          }
          if (Object.keys(n.bookProgress || {}).length > 0 && (theirRel.favor >= 15 || (p.factionId && p.factionId === n.factionId) || /师徒|伴侣|义亲/.test(theirRel.title || ""))) {
            deepBtns.push("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"teach\")'>请教秘籍破障</button>");
          }
          if (inMyParty) {
            deepBtns.push("<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"leave_party\")'>拱手辞别同道</button>");
          } else {
            if (theirRel.favor >= 45 || /师徒|伴侣|义亲|结义|亲子|义子/.test(theirRel.title || "")) {
              deepBtns.push("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"invite_party\")'>邀为同道同行</button>");
            } else {
              deepHints.push("同道同行(需对方好感≥45)");
            }
            if (n.rankLv < 3 && (theirRel.hatred || 0) < 20) {
              deepBtns.push("<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"hire_party\")'>日薪雇为护卫</button>");
            }
          }
          if (p.factionId && !n.factionId && theirRel.favor >= 18) {
            deepBtns.push("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"recruit_npc\")'>引荐招揽入派</button>");
          }
          if (!/师徒/.test((myRel.title || "") + (theirRel.title || ""))) {
            if (theirRel.favor >= 40 && LS.Combat.calcPower(n) > LS.Combat.calcPower(p)) {
              deepBtns.push("<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"master\")'>磕头拜师学艺</button>");
            } else if (LS.Combat.calcPower(n) > LS.Combat.calcPower(p)) {
              deepHints.push("拜师(需对方好感≥40)");
            }
          }
          var hasSwornOrKin = /义亲|结义|伴侣|师徒|亲子|义子|义父/.test((myRel.title || "") + (theirRel.title || ""));
          var deepEnoughForSworn = ((myRel.grace || 0) + (theirRel.grace || 0) >= 8) || (Math.max(myRel.met || 0, theirRel.met || 0) >= 3);
          if (!hasSwornOrKin) {
            if (theirRel.favor >= 55 && (myRel.favor || 0) >= 40 && deepEnoughForSworn) {
              deepBtns.push("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"sworn\")'>撮土义结金兰</button>");
            } else {
              deepHints.push("义结金兰(需对方好感≥55且有恩义/3回以上深交)");
            }
          }
          var isSpouseNow = /伴侣/.test((myRel.title || "") + (theirRel.title || ""));
          var isLoveHateNow = /孽缘/.test((myRel.title || "") + (theirRel.title || ""));
          if (!isSpouseNow && LS.State.canBeLovers(p, n)) {
            if (theirRel.favor >= 65) {
              deepBtns.push("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"lover\")'>倾心表白结伴侣</button>");
            } else if (theirRel.favor >= 30) {
              deepHints.push("结为伴侣(需对方好感≥65)");
            }
          }
          if (isSpouseNow || isLoveHateNow || (LS.State.canBeLovers(p, n) && theirRel.favor >= 75 && n.hidden.discipline < 55)) {
            deepBtns.push("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"intimate\")'>红烛春宵一刻</button>");
          }
        }

        html +=
          partyGearHtml +
          "<div class='card'><div class='card-title'><span>日常交际 · 行当问询</span><span class='muted'>泛交闲谈上限~28 · 同日连刷递减</span></div><div class='btn-grid'>" +
          "<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"chat\")'>闲聊打听风闻</button>" +
          "<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"drink\")'>" + drinkLabel + "</button>" +
          "<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"gift\")'>奉银 1 两结欢</button>" +
          (!isKid ? ("<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"spar\")'>比武切磋</button>") : "") +
          (!isKid && Object.keys(n.bookProgress || {}).length ? ("<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"trade\")'>询价求购抄本</button>") : "") +
          (canPulse ? ("<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"pulse\")'>请其诊脉 (600文)</button>") : "") +
          (canDivine ? ("<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"divine\")'>请其起卦 (650文)</button>") : "") +
          ((p.skills.yishu && p.skills.yishu.lv >= 16 && (LS.State.totalWounds(n).sum >= 12 || LS.State.totalPoisons(n) >= 10))
            ? ("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"charity_clinic\")'>悬壶义诊</button>")
            : "") +
          ((!isKid && (n.jobSlotId || n.factionId))
            ? ("<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"praise_peer\")'>掌事跟前美言</button>")
            : "") +
          (((n.starveDays || 0) >= 1 || LS.State.getTotalWen(n) < 48) && p.wen >= 240
            ? ("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"one_meal\")'>施予一饭之恩</button>")
            : "") +
          "</div>" +
          (giftItemBtns ? ("<div class='btn-grid' style='margin-top:6px;border-top:1px dashed var(--border);padding-top:6px'>" + giftItemBtns + "</div>") : "") +
          "</div>" +
          "<div class='card'><div class='card-title'><span>深度结缘 · 同道名分</span></div>" +
          (deepBtns.length ? ("<div class='btn-grid'>" + deepBtns.join("") + "</div>") : "") +
          (deepHints.length ? ("<div class='muted' style='font-size:11px;margin-top:" + (deepBtns.length ? "5px" : "0") + "'>进阶条件：" + esc(deepHints.join(" ｜ ")) + "</div>") : "") +
          "</div>";

        if (!isKid) {
          html +=
            "<details class='fold-details'><summary>阴谋倾轧 · 夺宝结仇（点击展开恶行选项）</summary>" +
            "<div class='btn-grid' style='margin-top:7px'>" +
            ((myRel.leverage || 0) >= 16 ? ("<button class='btn btn-gold' onclick='LS.UI.npcAction(\"" + n.id + "\",\"blackmail\")'>拿把柄索封口费</button>") : "") +
            "<button class='btn' onclick='LS.UI.npcAction(\"" + n.id + "\",\"discord\")'>巧言挑拨是非</button>" +
            "<button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"kill\")'>拔刃生死搏杀</button>" +
            "<button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"steal\")'>妙手暗窃财物</button>" +
            "<button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"poison\")'>暗中投毒</button>" +
            "<button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"torture\")'>酷刑逼供秘籍</button>" +
            "<button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"force_intimate\")'>采花强逼</button>" +
            (assCh.ok
              ? ("<button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"assassin\")'>" + esc(assCh.label) + "</button>")
              : ("<span class='muted' style='font-size:11px'>" + esc(assCh.reason) + "</span>")) +
            "</div></details>";
        }
      } else if (p.alive && !p.prison && n.alive && n.prison && p.x === 0 && p.y === 0 && p.z === 0) {
        var bCost = LS.World.calcBailCostWen ? LS.World.calcBailCostWen(n) : 0;
        html +=
          "<div class='card' style='border-color:var(--red)'><div class='card-title'><span class='red'>洛州州狱探监操作</span></div>" +
          "<div class='btn-grid'>" +
          (!n.prison.executionDays ? ("<button class='btn btn-gold' onclick='LS.UI.doVisitorBail(\"" + n.id + "\")'>代缴赎银保释 (" + LS.State.fmtWen(bCost) + ")</button>") : "") +
          "<button class='btn btn-danger' onclick='LS.UI.doVisitorRaid(\"" + n.id + "\")'>提刀强闯州狱劫人</button>" +
          "</div></div>";
      } else if (p.alive && !p.prison && n.alive) {
        var canPig = LS.Events.Economy && LS.Events.Economy.canUsePigeonWith && LS.Events.Economy.canUsePigeonWith(p, n);
        var pTer = LS.World.getTerrainAt(p.x, p.y, p.z);
        var canInqSpot = (p.z === 0 && (pTer.hasMarket || pTer.hasPostStation)) || (p.x === 0 && p.y === 0 && p.z === -1);
        var inqFee = (LS.Events.Economy && LS.Events.Economy.calcInquireLocationFee) ? LS.Events.Economy.calcInquireLocationFee(n) : 500;
        var navTarget = fog.exactCoord || fog.homeCoord;
        html +=
          "<div class='card'><div class='card-title'><span>异格寻踪 · 飞鸽与茶肆眼线</span></div>" +
          "<div class='muted' style='font-size:11.5px;margin-bottom:6px'>对方当前未与你同处一格。至亲同门可飞鸽传书直询实时坐标；散人仇家可在五大商埠茶肆或官道驿站向眼线付费打听。</div>" +
          "<div class='btn-grid'>" +
          (canPig ? ("<button class='btn btn-gold' onclick='LS.UI.npcRemoteAction(\"" + n.id + "\",\"pigeon\")'>飞鸽传书问讯 (30文)</button>") : "") +
          (canInqSpot
            ? ("<button class='btn btn-gold' onclick='LS.UI.npcRemoteAction(\"" + n.id + "\",\"inquire\")'>向眼线打听下落 (" + LS.State.fmtWen(inqFee) + ")</button>")
            : "<button class='btn' disabled>打听下落 (需在商埠茶肆/官驿/鬼市)</button>") +
          (navTarget
            ? ("<button class='btn' onclick='LS.UI.goKnownTargetLoc(" + navTarget.x + "," + navTarget.y + "," + (navTarget.z || 0) + ",\"" + escJsArg(navTarget.label || n.name) + "\")'>动身前往 " + esc(navTarget.label || "常驻地") + " (" + navTarget.x + "," + navTarget.y + ") ▸</button>")
            : "") +
          "</div></div>" +
          (!isKid
            ? ("<details class='fold-details'><summary>远程暗市雇凶（点击展开）</summary><div class='btn-grid' style='margin-top:7px'>" +
               (assCh.ok
                 ? ("<button class='btn btn-danger' onclick='LS.UI.npcAction(\"" + n.id + "\",\"assassin\")'>" + esc(assCh.label) + "</button>")
                 : ("<span class='muted' style='font-size:11px'>" + esc(assCh.reason) + "</span>")) +
               "</div></details>")
            : "");
      }

      this.openModal("人物名刺与交互 · " + n.name, html);
    },

    npcRemoteAction: function (npcId, mode) {
      var p = LS.State.current.player;
      var n = LS.State.findActor(npcId);
      if (!p || !p.alive || !n || !n.alive) { this.closeModal(); return; }
      if (mode === "pigeon") LS.Events.Economy.pigeonAskLocation(p, n);
      else if (mode === "inquire") LS.Events.Economy.inquirePersonLocation(p, n);
      LS.State.save();
      this.renderAll(true);
      this.openNpcModal(npcId);
    },

    goKnownTargetLoc: function (x, y, z, label) {
      this.closeModal();
      this.navToCoord(x, y, z, label);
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
      else if (type === "break_guide") LS.Combat.askBreakthroughGuide(p, n, null);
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
        var mrS = LS.State.getRel(p, n.id, n.name);
        var deepOk = ((mrS.grace || 0) + (trS.grace || 0) >= 8) || (Math.max(mrS.met || 0, trS.met || 0) >= 3);
        if (trS.favor >= 55 && deepOk) {
          LS.State.adjustRel(p, n, { favor: 15, grace: 10 }, "义亲·结义", { note: "撮土为香生死结义", heavyNote: true });
          LS.State.adjustRel(n, p, { favor: 15, grace: 10 }, "义亲·结义", { note: "撮土为香生死结义", heavyNote: true });
          LS.State.recordLife(p, "与【" + n.name + "】撮土为香结为生死义亲", { kindness: 2, social: 3 }, true);
          LS.State.recordLife(n, "与【" + p.name + "】撮土为香结为生死义亲", { kindness: 2, social: 3 }, true);
          LS.State.addLog("important", "【义结金兰】你与【" + n.name + "】撮土为香义结金兰，今后情同手足！");
        } else LS.State.addLog("normal", "【" + n.name + "】笑道：「结拜乃生死大事（需对方好感 ≥ 55 且有恩义或 3 回以上深交），且再共历些风浪罢。」");
      } else if (type === "master") {
        var trM = LS.State.getRel(n, p.id, p.name);
        if (trM.favor >= 40 && LS.Combat.calcPower(n) > LS.Combat.calcPower(p)) {
          LS.State.adjustRel(p, n, { favor: 12, grace: 15 }, "师徒", { note: "行大礼拜入师门", heavyNote: true });
          LS.State.adjustRel(n, p, { favor: 12 }, "师徒", { note: "收录为门下弟子", heavyNote: true });
          LS.State.recordLife(p, "行大礼拜【" + n.name + "】为师", { discipline: 2 }, true);
          LS.State.recordLife(n, "收【" + p.name + "】为门下弟子", null, false);
          LS.State.addLog("important", "【磕头拜师】你行大礼拜【" + n.name + "】为师，从此获准请教其高阶功法！");
        } else LS.State.addLog("normal", "【" + n.name + "】摆手推辞（需对方战力高于你且好感 ≥ 40）。");
      } else if (type === "lover") {
        var trL = LS.State.getRel(n, p.id, p.name);
        if (!LS.State.canBeLovers(p, n)) {
          LS.State.addLog("normal", "【" + n.name + "】（" + n.gender + " · " + n.orientation + "）与你性向不合，含笑婉拒，愿与你做一世知己。");
        } else if (trL.favor >= 65) {
          LS.State.adjustRel(p, n, { favor: 20 }, "伴侣", { note: "倾心相许白首伴侣", heavyNote: true });
          LS.State.adjustRel(n, p, { favor: 20 }, "伴侣", { note: "倾心相许白首伴侣", heavyNote: true });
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
      else if (type === "blackmail") LS.Events.Economy.blackmailByLeverage(p, n);
      else if (type === "charity_clinic") LS.Events.Economy.charityClinic(p, n);
      else if (type === "praise_peer") LS.Events.Economy.praiseToBoss(p, n);
      else if (type === "one_meal") LS.Events.Economy.oneMealGrace(p, n);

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
      var req = LS.World.checkFoundingRequirements ? LS.World.checkFoundingRequirements(p, !!asEmperor) : { ok: false, reasons: [], needWen: asEmperor ? 320000 : 130000 };
      var title = asEmperor ? "筑坛称帝 · 改制建号 (需320两)" : "一代宗师 · 开山立派 (需130两)";
      var reqHtml = req.ok
        ? "<div class='green' style='font-size:12px;margin-bottom:8px'>✓ 宗师底蕴、选址、威名、追随班底与基业资粮均已齐备，随时可立旗开宗！</div>"
        : ("<div class='namecard-inset' style='border-left-color:var(--red)'><div class='red' style='font-weight:700;margin-bottom:3px'>当前尚未满足之硬性条件：</div>" +
           req.reasons.map(function (r) { return "<div>· " + esc(r) + "</div>"; }).join("") + "</div>");
      var html =
        "<div class='muted' style='margin-bottom:8px;font-size:12px'>" +
        (asEmperor
          ? "耗资 320 两于 (" + p.x + "," + p.y + "," + p.z + ") 筑坛称帝定立国号（须已为一派魁首、战力≥210、统御≥70、兵威≥450、威望≥260）。"
          : "耗资 130 两（其中 65 两注入新派初始公库）于当前无驻地坐标 (" + p.x + "," + p.y + "," + p.z + ") 开山立柜（须战力≥175、最高武艺≥110、参悟四品以上绝学≥60%、威名≥100，且有成年同道/8名部曲/当地恒产之一）。") +
        "</div>" +
        reqHtml +
        "<input id='inp-fac-name' class='btn' style='width:100%;margin-bottom:10px;padding:7px' placeholder='拟定名号（最多8字，留空则按地名武学自动拟号）' maxlength='8' />" +
        "<div class='btn-grid'>" +
        "<button class='btn btn-gold' " + (!req.ok ? "disabled" : "") + " onclick='LS.UI.confirmFound(" + (asEmperor ? "true" : "false") + ")'>" + (asEmperor ? "筑坛称帝 (320两)" : "开山立柜 (130两)") + "</button>" +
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
      var p = s.player;
      if (this.pauseForReading) this.pauseForReading();
      if (!s.urgentBox.length) {
        this.openModal("江湖急报箱", "<div class='muted'>当前急报箱空空如也。未开启急报自动暂停时，当面截杀与奇遇将结合你的大五心性、战力差与伤势当场直决并载入江湖日志；当面结义/招揽（同格有效）与亲友入狱求援书信暂存于此。</div>");
        return;
      }
      var html = s.urgentBox.map(function (u) {
        var leftDays = Math.max(1, u.expireTick - s.tick);
        var cardInset = "";
        if (u.npcId) {
          var un = LS.State.findActor(u.npcId);
          if (un) {
            var uFac = LS.State.getFaction(un.factionId);
            var uBest = LS.Combat.getBestCombatSkill(un);
            var uRel = LS.State.getRel(p, un.id, un.name);
            var tRel = LS.State.getRel(un, p.id, p.name);
            var trStr = (un.traits && un.traits.length) ? un.traits.join("·") : "无明显奇癖";
            cardInset =
              "<div class='namecard-inset'>" +
              "<div><strong>【" + esc(un.name) + "】</strong> " + esc(un.gender || "男") + "·" + un.age + "岁 ｜ 归属：" + esc(uFac ? (uFac.name + "·" + un.rank) : (un.roleTag || un.rank)) + " ｜ 立场：<span class='gold'>" + esc(un.stance) + "</span></div>" +
              "<div>成名技：" + esc(uBest.name) + "(" + uBest.lv + ") · 预估战力 <span class='gold'>" + LS.Combat.calcPower(un) + "</span> ｜ 声望/恶名：" + (un.fame || 0) + "/" + (un.infamy || 0) + " ｜ 风评：" + esc(trStr) + "</div>" +
              "<div class='muted'>过往渊源：" + esc(uRel.note || tRel.note || "江湖照面") + "（交集 " + Math.max(uRel.met || 0, tRel.met || 0) + " 回 · 你对其好感 " + (uRel.favor || 0) + " / 其对你 " + (tRel.favor || 0) + " · 恩情 " + Math.max(uRel.grace || 0, tRel.grace || 0) + "） " +
              "<button class='btn btn-sm' style='padding:1px 6px;margin-left:4px' onclick='LS.UI.openNpcModal(\"" + un.id + "\")'>查看完整名刺</button></div></div>";
          }
        }
        var btns = u.options.map(function (optText, idx) {
          return "<button class='btn btn-gold' onclick='LS.UI.pickUrgent(\"" + u.id + "\"," + idx + ")'>" + esc(optText) + "</button>";
        }).join("");
        var isFaceOffer = (u.type === "sworn_offer" || u.type === "faction_invite");
        var timeHint = u.isT0 ? "当面对峙·推进即决" : (isFaceOffer ? "当面邀约·离格即散" : (leftDays + "日后按心性自决"));
        return "<div class='card' style='border-color:var(--gold)'>" +
          "<div class='card-title'><span>" + esc(u.title) + "</span><span class='muted'>" + timeHint + "</span></div>" +
          cardInset +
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
      if (this.pauseForReading) this.pauseForReading();
      var paras = String(grave.bio || "").split("\n\n").map(function (pr) {
        return "<p style='margin-bottom:10px;text-indent:2em'>" + esc(pr) + "</p>";
      }).join("");

      var gw = grave.wen !== undefined ? grave.wen : (grave.silver || 0) * 1000;
      var legacyInfo =
        "<div class='card'><div class='card-title'><span>遗冢封存遗产 · 坐标 (" + grave.x + ", " + grave.y + ", " + grave.z + ")</span></div>" +
        "<div class='muted' style='font-size:12px'>钱钞：" + LS.State.fmtWen(gw) + " ｜ 秘籍：" +
        (grave.manuals && grave.manuals.length ? esc(grave.manuals.join("、")) : "无") +
        (grave.weaponBonus > 4 && grave.weaponName ? (" ｜ 遗兵：" + esc(grave.weaponName) + "(+" + grave.weaponBonus + ")" + (grave.weaponLegacyTag ? ("·" + esc(grave.weaponLegacyTag)) : "")) : "") +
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
      var verLabel = (LS.Data && LS.Data.VERSION) ? LS.Data.VERSION : "EA v2.1.4";
      var brief = LS.State.buildWorldBriefing();
      var autoChecked = (s && s.autoPauseUrgent) ? "checked" : "";
      var repPauseChecked = (s && s.autoPauseMonthlyReport) ? "checked" : "";
      var silentRepChecked = (s && s.silentMonthlyReport) ? "checked" : "";
      var approxBytes = (LS.State.getApproxSaveBytes ? LS.State.getApproxSaveBytes() : 0);
      var kbVal = Math.max(1, Math.round(approxBytes / 1024));
      var sizeHuman = kbVal >= 1024 ? ((approxBytes / (1024 * 1024)).toFixed(2) + " MB") : (kbVal + " KB");
      var engineLabel = (LS.Storage && LS.Storage.getEngineLabel) ? LS.Storage.getEngineLabel() : "localStorage 兼容存储";
      var sizeTag = approxBytes > 0 ? ("当前体积 ~" + sizeHuman) : "无损脱水存储已启用";
      var html =
        "<div class='card'>" +
        "<div class='card-title'><span>挂机与月报暂停偏好（点开查看月报/急报时默认自动停表）</span><span class='tag tag-gold'>" + esc(verLabel) + "</span></div>" +
        "<label style='display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12.5px;margin-bottom:6px'>" +
        "<input type='checkbox' " + autoChecked + " onchange='LS.UI.toggleAutoPauseUrgent(this.checked)' />" +
        "<span>遇到当面危机 /【江湖急报】时自动暂停让我拍板</span></label>" +
        "<label style='display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12.5px;margin-bottom:6px'>" +
        "<input type='checkbox' " + repPauseChecked + " onchange='LS.UI.toggleAutoPauseMonthlyReport(this.checked)' />" +
        "<span>每满30日《江湖月报》发来时自动暂停时间（与急报暂停同逻辑）</span></label>" +
        "<label style='display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12.5px'>" +
        "<input type='checkbox' " + silentRepChecked + " onchange='LS.UI.toggleSilentMonthlyReport(this.checked)' />" +
        "<span>月报成卷静默归档（不弹顶部横幅提示，随时在【月报】回翻近12期）</span></label>" +
        "</div>" +
        "<div class='card'>" +
        "<div class='card-title'><span>明文 .json 存档文件（" + esc(engineLabel) + "）</span><span class='tag tag-gold'>" + esc(sizeTag) + "</span></div>" +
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
      var verSlug = String((LS.Data && LS.Data.VERSION) ? LS.Data.VERSION : "v2.1.4").replace(/^EA\s*/i, "").trim();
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
            if (self.syncPauseCheckboxes) self.syncPauseCheckboxes();
            self.closeModal();
            self.renderIntentBar();
            self.updateSpeedButtons();
            self.renderAll();
            self.notify("JSON 存档导入成功！");
          } else {
            self.notify("JSON 存档结构校验未通过");
          }
        } catch (err) {
          self.notify("JSON 文件解析失败：" + err.message);
        }
      };
      reader.readAsText(file, "utf-8");
    },

    copyBriefing: function () {
      var self = this;
      var text = LS.State.buildWorldBriefing();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { self.notify("世界数据简报已复制到剪贴板"); });
      } else {
        var el = document.getElementById("txt-save-b64");
        el.value = text;
        el.select();
        document.execCommand("copy");
        this.notify("世界数据简报已复制到剪贴板");
      }
    },

    copySaveStr: function () {
      var self = this;
      var el = document.getElementById("txt-save-b64");
      var b64 = LS.State.exportSaveBase64();
      if (el) el.value = b64;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(b64).then(function () {
          self.notify("Base64 存档码已生成并复制到剪贴板");
        }, function () {
          if (el) { el.select(); document.execCommand("copy"); }
          self.notify("Base64 存档码已生成并复制到剪贴板");
        });
      } else if (el) {
        el.select();
        document.execCommand("copy");
        this.notify("Base64 存档码已生成并复制到剪贴板");
      }
    },

    importSaveStr: function () {
      var val = (document.getElementById("txt-save-b64").value || "").trim();
      try {
        var ok = val.charAt(0) === "{" ? LS.State.importSaveJson(val) : LS.State.importSaveBase64(val);
        if (ok) {
          LS.World.setSpeed(0);
          if (this.syncPauseCheckboxes) this.syncPauseCheckboxes();
          this.closeModal();
          this.renderIntentBar();
          this.updateSpeedButtons();
          this.renderAll();
          this.notify("存档导入成功！");
        } else {
          this.notify("存档格式校验未通过");
        }
      } catch (e) {
        this.notify("存档解析失败，请确认粘贴完整");
      }
    }
  });
})(window.LS = window.LS || {});
