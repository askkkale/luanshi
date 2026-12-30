(function (LS) {
  "use strict";

  LS.UI = LS.UI || {};

  function esc(str) { return LS.UI.esc(str); }
  function escJsArg(str) { return LS.UI.escJsArg(str); }

  LS.extend(LS.UI, {
    // 构建左栏钉选监控微卡片（支持从中央画布自由 📌钉选 / 取消）
    buildPinnedMonitorHtml: function (s, p) {
      var pins = Array.isArray(this.pinnedIds) ? this.pinnedIds : [];
      if (!pins.length) return "";
      var self = this;
      var blocks = [];

      pins.forEach(function (pid) {
        if (pid === "pin_omen") {
          var om = (p._activeOmen && s.tick <= (p._activeOmen.untilTick || 0)) ? p._activeOmen : null;
          var localHeat = (LS.World && LS.World.getHeatLevelAt) ? LS.World.getHeatLevelAt(p, p.x, p.y, p.z) : 0;
          var uCnt = (s.urgentBox || []).length;
          if (!om && !localHeat && !uCnt) {
            blocks.push(
              "<div class='pin-mini-card'><div class='pin-head'><span>📌 风声与急难盯盘</span><button class='pin-unbtn' onclick='LS.UI.togglePinCard(\"pin_omen\")'>×</button></div>" +
              "<div class='muted' style='font-size:11px'>眼下耳目清明，暂无仇家追踪或暗算前兆。</div></div>"
            );
          } else {
            blocks.push(
              "<div class='pin-mini-card alert'><div class='pin-head'><span class='red'>📌 风声与急难预警</span><button class='pin-unbtn' onclick='LS.UI.togglePinCard(\"pin_omen\")'>×</button></div>" +
              (om ? ("<div style='font-size:11.5px;margin-bottom:4px' class='red'>" + esc(om.text) + " <button class='btn btn-sm' style='padding:1px 6px' onclick='LS.UI.openNpcModal(\"" + om.npcId + "\")'>名刺</button></div>") : "") +
              (localHeat > 0 && p.heatSpot ? ("<div class='gold' style='font-size:11px'>本地案发风声未散（余 " + Math.max(1, p.heatSpot.untilTick - s.tick) + " 日）</div>") : "") +
              (uCnt > 0 ? ("<div style='margin-top:3px'><button class='btn btn-sm btn-gold' onclick='LS.UI.openUrgentModal()'>待决江湖急报 (" + uCnt + "封) ▸</button></div>") : "") +
              "</div>"
            );
          }
        } else if (pid === "pin_break") {
          var bestSk = LS.Combat.getBestCombatSkill(p);
          var mainObj = p.skills[bestSk.id] || { lv: 0 };
          var ngObj = p.skills.neigong || { lv: 0 };
          var mainReq = LS.State.getSkillExpReq(mainObj.lv);
          var mainExp = (p.skillExp && p.skillExp[bestSk.id]) || 0;
          var atMainGate = LS.State.isAtBreakGate(p, bestSk.id);
          var gateSkills = Object.keys(p.skills || {}).filter(function (k) { return LS.State.isAtBreakGate(p, k); });
          var tonicDays = (p.tonicUntilTick && p.tonicUntilTick >= s.tick) ? (p.tonicUntilTick - s.tick + 1) : 0;
          blocks.push(
            "<div class='pin-mini-card'><div class='pin-head'><span>📌 武道破阶与药力</span><button class='pin-unbtn' onclick='LS.UI.togglePinCard(\"pin_break\")'>×</button></div>" +
            "<div style='font-size:11.5px'>主修 <strong>" + esc(bestSk.name) + "</strong> <span class='gold'>" + mainObj.lv + "级</span> (" + esc(LS.State.getSkillTierLabel(bestSk.id, mainObj.lv)) + ") ｜ 内功 <span class='blue'>" + ngObj.lv + "级</span></div>" +
            "<div class='sk-mini-bar' style='margin:4px 0'><div class='sk-mini-fill " + (atMainGate ? "gate" : "") + "' style='width:" + (atMainGate ? 100 : Math.min(100, Math.round(mainExp / Math.max(1, mainReq) * 100))) + "%'></div></div>" +
            (tonicDays > 0 ? ("<div class='green' style='font-size:11px'>【培元固本汤】药力温养中 (余" + tonicDays + "日 · 经验×1.25)</div>") : "") +
            (gateSkills.length > 0 && p.alive
              ? ("<div class='btn-grid' style='margin-top:4px'>" + gateSkills.slice(0, 2).map(function (gs) {
                  var bInf = LS.State.calcBreakthroughProb(p, gs, "seclusion");
                  return "<button class='btn btn-sm btn-gold' onclick='LS.UI.doBreakSkill(\"" + gs + "\")'>冲阶·" + esc(LS.Data.getSkillName(gs)) + " (" + Math.max(1, Math.round(bInf.prob * 100)) + "%)</button>";
                }).join("") + "</div>")
              : "<div class='muted' style='font-size:10.5px'>距下级 " + mainExp + "/" + mainReq + " · 关口 30/60/95/130/170</div>") +
            "</div>"
          );
        } else if (pid === "pin_estate") {
          var mySlot = (p.jobSlotId && LS.Industry) ? LS.Industry.getIndustryById(p.jobSlotId) : null;
          var myEstates = (p.estates || []).map(function (eid) { return LS.Industry.getIndustryById(eid); }).filter(Boolean);
          var passiveW = (LS.Industry && LS.Industry.getExpectedDailyPassiveWen) ? LS.Industry.getExpectedDailyPassiveWen(p) : 0;
          var auc = s.auction;
          blocks.push(
            "<div class='pin-mini-card'><div class='pin-head'><span>📌 百业生计与雅拍</span><button class='pin-unbtn' onclick='LS.UI.togglePinCard(\"pin_estate\")'>×</button></div>" +
            "<div style='font-size:11.5px'>" +
            (myEstates.length > 0 ? ("恒产：<span class='gold'>" + myEstates.length + "处红契</span> ") : "") +
            (mySlot ? ("挂职：<span class='green'>" + esc(mySlot.name) + "</span> ") : (!myEstates.length ? "<span class='muted'>暂无挂职与恒产</span> " : "")) +
            (passiveW > 0 ? ("｜ 日进 <span class='gold'>+" + LS.State.fmtWen(passiveW) + "</span>") : "") +
            "</div>" +
            (auc ? ("<div style='font-size:11px;margin-top:3px' class='gold'>" + esc(auc.title) + " 进行中（余" + Math.max(1, auc.endTick - s.tick) + "日落槌） <button class='btn btn-sm' style='padding:0 6px' onclick='LS.UI.jumpToAuction()'>参拍</button></div>") : "") +
            "</div>"
          );
        } else if (pid === "pin_legacy") {
          var chCnt = Array.isArray(s.dynastyChronicles) ? s.dynastyChronicles.length : 0;
          blocks.push(
            "<div class='pin-mini-card'><div class='pin-head'><span>📌 跨世家史盯盘</span><button class='pin-unbtn' onclick='LS.UI.togglePinCard(\"pin_legacy\")'>×</button></div>" +
            "<div style='font-size:11px'>当前第 <strong class='gold'>" + s.gen + "</strong> 世 ｜ 已载先人《本纪》" + chCnt + " 卷" +
            (p.weaponLegacyTag ? ("<div class='purple' style='margin-top:2px'>随身承佩：" + esc(p.weaponLegacyTag) + "</div>") : "") +
            "</div></div>"
          );
        }
      });

      if (!blocks.length) return "";
      return "<div class='pin-zone'>" + blocks.join("") + "</div>";
    },

    // 构建角色多重职业与身份标签矩阵
    buildIdentityChipsHtml: function (s, p) {
      var chips = [];
      var fac = LS.State.getFaction(p.factionId);
      var occMeta = (LS.Data.getOccupationMeta && p.occupationId) ? LS.Data.getOccupationMeta(p.occupationId) : null;
      if (occMeta) {
        chips.push("<span class='tag tag-gold'>" + occMeta.grade + "品·" + esc(occMeta.name) + "</span>");
      }
      if (fac) {
        chips.push("<span class='tag tag-blue'>" + esc(fac.name.split("·")[0] + "·" + p.rank) + "</span>");
      } else {
        chips.push("<span class='tag'>自由散人</span>");
      }
      if (p.estates && p.estates.length > 0) {
        chips.push("<span class='tag tag-gold'>红契东家×" + p.estates.length + "</span>");
      }
      if (p.jobSlotId && LS.Industry) {
        var jRole = LS.Industry.getActorJobRoleTitle ? LS.Industry.getActorJobRoleTitle(p) : "受聘把式";
        chips.push("<span class='tag tag-green'>" + esc(jRole) + "</span>");
      }
      if (p.skills.yishu && p.skills.yishu.lv >= 31) {
        chips.push("<span class='tag tag-green'>医道·" + esc(LS.State.getSkillTierLabel("yishu", p.skills.yishu.lv)) + "</span>");
      }
      if (p.skills.duanzao && p.skills.duanzao.lv >= 31) {
        chips.push("<span class='tag tag-gold'>铸艺·" + esc(LS.State.getSkillTierLabel("duanzao", p.skills.duanzao.lv)) + "</span>");
      }
      if (p.weaponLegacyTag) {
        chips.push("<span class='tag tag-purple'>" + esc(p.weaponLegacyTag) + "</span>");
      }
      return "<div class='id-chip-matrix'>" + chips.join("") + "</div>";
    },

    buildSkillsMatrixHtml: function (s, p) {
      var litPct = LS.State.getLiteracyPct(p);
      var litTitle = LS.State.getLiteracyTitle(litPct);
      var tonicDays = (p.tonicUntilTick && p.tonicUntilTick >= s.tick) ? (p.tonicUntilTick - s.tick + 1) : 0;
      var litCard =
        "<div class='card'><div class='card-title'><span>识字文理 · " + esc(litTitle) + "</span><span class='blue'>" + litPct.toFixed(1) + "%</span></div>" +
        "<div class='bar-wrap'><div class='bar-fill' style='width:" + litPct + "%'></div></div>" +
        "<div class='muted' style='font-size:11px;margin-top:4px'>百工破阶识字线：30级10% / 60级24% / 95级40% / 130级58% / 170级78%" +
        (tonicDays > 0 ? (" ｜ <span class='green'>培元固本汤余" + tonicDays + "日(武学×1.25)</span>") : "") + "</div>" +
        (p.alive ? "<div style='margin-top:5px'><button class='btn btn-sm btn-gold' onclick='LS.UI.doStudyLiteracy()'>今日认字听学 (+1日)</button></div>" : "") +
        "</div>";

      var ngCurPanel = (p.skills.neigong && p.skills.neigong.lv) || 0;
      return litCard + LS.Data.SKILL_GROUPS.map(function (g) {
        var rows = g.items.map(function (it) {
          var sk = p.skills[it.id];
          var isMartial = LS.Data.MARTIAL_ALL_SKILLS.indexOf(it.id) !== -1;
          var cap = LS.State.getEffectiveSkillCap(p, it.id);
          var bookAdd = isMartial ? LS.State.getBestBookBonus(p, it.id) : 0;
          var tierIdx = LS.State.getSkillTierIndex ? LS.State.getSkillTierIndex(sk.lv) : 0;
          var tierFull = LS.State.getSkillTierLabel ? LS.State.getSkillTierLabel(it.id, sk.lv) : "一阶";
          var hi = sk.lv >= 96 ? "gold" : (sk.lv >= 31 ? "green" : "");
          var aptStr = isMartial ? ("资" + sk.apt + (bookAdd > 0 ? ("+" + bookAdd) : "")) : ("资" + sk.apt);
          var reqE = LS.State.getSkillExpReq(sk.lv);
          var curE = (p.skillExp && p.skillExp[it.id]) || 0;
          var atGate = LS.State.isAtBreakGate && LS.State.isAtBreakGate(p, it.id);
          var pctE = sk.lv >= cap ? 100 : Math.min(100, Math.round((curE / Math.max(1, reqE)) * 100));
          var qiWeak = (isMartial && it.id !== "neigong" && sk.lv > ngCurPanel * 1.45 + 28)
            ? " <span class='red' style='font-size:10px' title='内功根基不足，超出部分实战威力与修炼经验打折'>[气弱]</span>"
            : "";
          var gateHtml = "";
          if (atGate && p.alive) {
            var bInf = LS.State.calcBreakthroughProb(p, it.id, "seclusion");
            var accPct = Math.round((bInf.accumMult - 1) * 100);
            gateHtml = " <button class='sk-break-btn' title='当前闭关破阶率约 " + Math.max(1, Math.round(bInf.prob * 100)) + "%（积淀加成 +" + accPct + "%）' onclick='LS.UI.doBreakSkill(\"" + it.id + "\")'>冲阶" + (accPct > 0 ? ("+" + accPct + "%") : "") + "</button>";
          }
          return "<div class='sk-cell'>" +
            "<div><span class='sk-tier-tag " + (tierIdx >= 2 ? "hi" : "") + "'>" + esc(tierFull) + "</span>" +
            it.name + " <span class='" + hi + "'>" + sk.lv + "/" + cap + "</span>" + qiWeak +
            " <span class='muted' style='font-size:10px'>(" + aptStr + ")</span>" + gateHtml + "</div>" +
            "<div class='sk-mini-bar' title='" + (atGate ? ("满经验待破阶 · 破境积淀 " + ((p.breakAccum && p.breakAccum[it.id]) || 0)) : ("经验 " + curE + "/" + reqE)) + "'>" +
            "<div class='sk-mini-fill " + (atGate ? "gate" : "") + "' style='width:" + pctE + "%'></div></div></div>";
        }).join("");
        return "<div class='card'><div class='card-title'><span>" + g.group + " (" + g.items.length + ")</span><span class='muted' style='font-size:10.5px'>关口 30/60/95/130/170</span></div><div class='kv-grid'>" + rows + "</div></div>";
      }).join("");
    },

    buildBagAndManualsHtml: function (s, p) {
      var t = LS.World.getTerrainAt(p.x, p.y, p.z);
      var cartMeta = LS.Data.getCartMeta(p.cartId || "cart_none");
      var cargoUsed = LS.State.getCargoUsed(p);
      var cargoMax = LS.State.getCargoMax(p);
      var wMeta = LS.Data.getWeaponMeta(p.weaponId);
      var aMeta = LS.Data.getArmorMeta(p.armorId);
      var wForgeMax = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(wMeta, false) : 20;
      var aForgeMax = LS.Data.getGearForgeMaxBonus ? LS.Data.getGearForgeMaxBonus(aMeta, true) : 15;
      var wGradeStr = LS.Data.getGearGradeNameByBonus(p.weaponBonus || (wMeta ? wMeta.power : 4), false);
      var aGradeStr = LS.Data.getGearGradeNameByBonus(p.armorBonus || (aMeta ? aMeta.def : 2), true);
      var wCompatStr = (wMeta && Array.isArray(wMeta.compatSkills))
        ? wMeta.compatSkills.map(function (cs) { return LS.Data.getSkillName(cs); }).join("/")
        : (wMeta ? LS.Data.getSkillName(wMeta.skill) : "外功");
      var bestNowSk = LS.Combat.getBestCombatSkill(p);
      var pMeta = p.weaponPoison ? LS.Data.POISONS.filter(function (x) { return x.id === p.weaponPoison; })[0] : null;
      var wLocked = LS.Inventory && LS.Inventory.isItemLocked(p, "equipped:weapon");
      var aLocked = LS.Inventory && LS.Inventory.isItemLocked(p, "equipped:armor");
      var canUnequipW = p.alive && !p.prison && p.weaponId && p.weaponId !== "w_dagger";
      var canUnequipA = p.alive && !p.prison && p.armorId && p.armorId !== "a_cloth";
      var equipCard =
        "<div class='card'><div class='card-title'><span>随身兵甲（九品制·新装入囊不顶旧器）</span><span class='muted'>耐久 " + (p.weaponDur !== undefined ? p.weaponDur : 100) + "% / " + (p.armorDur !== undefined ? p.armorDur : 100) + "%</span></div>" +
        "<div style='display:flex;justify-content:space-between;align-items:center;gap:4px;font-size:12px;margin-bottom:4px'><div>兵刃：<span class='gold'>【" + wGradeStr + "】" + esc(p.weaponName || "徒手") + " (+" + (p.weaponBonus || 0) + "/上限+" + wForgeMax + ")</span>" +
        (p.weaponLegacyTag ? (" <span class='tag tag-purple'>" + esc(p.weaponLegacyTag) + "</span>") : "") +
        (wMeta ? (" <span class='muted'>[" + esc(wCompatStr) + "·" + (wMeta.style === "blunt" ? "重钝伤内" : "锋锐伤外") + "]</span>") : "") +
        (bestNowSk.matchRatio < 1 ? (" <span class='red' style='font-size:11px'>(主招有效锋芒+" + bestNowSk.effWeapon + ")</span>") : "") + "</div>" +
        (canUnequipW ? ("<div style='display:flex;gap:3px;flex-shrink:0'><button class='btn btn-sm " + (wLocked ? "btn-gold" : "") + "' title='加锁后禁止误卖/寄拍，挂机绝境除外' onclick='LS.UI.toggleBagLock(\"equipped:weapon\",\"\")'>" + (wLocked ? "🔒已锁" : "🔓锁") + "</button><button class='btn btn-sm' onclick='LS.UI.doUnequipGear(false)'>卸下</button></div>") : "") +
        "</div>" +
        "<div style='display:flex;justify-content:space-between;align-items:center;gap:4px;font-size:12px'><div>护甲：<span class='blue'>【" + aGradeStr + "】" + esc(p.armorName || (aMeta ? aMeta.name : "粗布短打")) + " (+" + (p.armorBonus || 0) + "/上限+" + aForgeMax + ")</span>" +
        (aMeta && aMeta.agiPen ? (" <span class='muted'>[身法-" + aMeta.agiPen + "]</span>") : "") + "</div>" +
        (canUnequipA ? ("<div style='display:flex;gap:3px;flex-shrink:0'><button class='btn btn-sm " + (aLocked ? "btn-gold" : "") + "' onclick='LS.UI.toggleBagLock(\"equipped:armor\",\"\")'>" + (aLocked ? "🔒已锁" : "🔓锁") + "</button><button class='btn btn-sm' onclick='LS.UI.doUnequipGear(true)'>卸下</button></div>") : "") +
        "</div>" +
        (pMeta ? ("<div class='purple' style='font-size:11.5px;margin-top:4px'>兵刃血槽：已喂【" + pMeta.name + "】</div>") : "") +
        "</div>";

      var gearArr = Array.isArray(p.gearBag) ? p.gearBag : [];
      var gearBagRows = gearArr.map(function (g) {
        if (!g) return "";
        var gGrade = LS.Data.getGearGradeNameByBonus(g.bonus || 4, !!g.isArmor);
        var estSell = (LS.Inventory && LS.Inventory.estimateGearSellWen) ? LS.Inventory.estimateGearSellWen(p, g) : 120;
        var canConsignG = !!(s.auction && t.hasMarket && p.z === 0 && (g.bonus || 0) >= 12);
        return "<div class='list-row'>" +
          "<div><span class='" + (g.isArmor ? "blue" : "gold") + "'>【" + gGrade + "】" + esc(g.name) + " (+" + g.bonus + ")</span>" +
          (g.legacyTag ? (" <span class='tag tag-purple'>" + esc(g.legacyTag) + "</span>") : "") +
          " <span class='muted' style='font-size:11px'>耐久" + (g.dur !== undefined ? g.dur : 100) + "%</span></div>" +
          "<div style='display:flex;gap:3px;flex-wrap:wrap;justify-content:flex-end'>" +
          "<button class='btn btn-sm " + (g.locked ? "btn-gold" : "") + "' onclick='LS.UI.toggleBagLock(\"\",\"" + g.uid + "\")'>" + (g.locked ? "🔒已锁" : "🔓锁") + "</button>" +
          (p.alive && !p.prison ? ("<button class='btn btn-sm btn-gold' onclick='LS.UI.doEquipFromBag(\"" + g.uid + "\")'>佩带</button>") : "") +
          (canConsignG ? ("<button class='btn btn-sm' " + (g.locked ? "disabled title='已上锁保护'" : "") + " onclick='LS.UI.doConsignBagGear(\"" + g.uid + "\")'>寄拍</button>") : "") +
          (t.hasMarket && p.alive ? ("<button class='btn btn-sm' " + (g.locked ? "disabled title='已上锁保护'" : "") + " onclick='LS.UI.doSellBagGear(\"" + g.uid + "\")'>售(" + LS.State.fmtWen(estSell) + ")</button>") : "") +
          "</div></div>";
      }).join("");

      var bagKeys = Object.keys(p.bag).filter(function (k) { return p.bag[k] > 0; });
      var bagListHtml = bagKeys.map(function (k) {
        var im = LS.Data.getItemMeta(k);
        var isLocked = !!(LS.Inventory && LS.Inventory.isItemLocked(p, "item:" + k));
        var btns = "<button class='btn btn-sm " + (isLocked ? "btn-gold" : "") + "' title='上锁后防误卖与挂机变卖（仅濒死绝境触发求生取舍）' onclick='LS.UI.toggleBagLock(\"item:" + k + "\",\"\")'>" + (isLocked ? "🔒已锁" : "🔓锁") + "</button> ";
        if (im.type === "med" && p.alive) {
          btns += "<button class='btn btn-sm' onclick='LS.UI.useMed(\"" + k + "\")'>服用</button> ";
        }
        if (k === "venom" && p.alive && !isLocked) {
          btns += "<button class='btn btn-sm' onclick='LS.UI.coatPoison()'>涂刃</button> ";
        }
        if (k === "anvil_kit" && p.alive && !p.prison) {
          btns += "<button class='btn btn-sm' onclick='LS.UI.repairGear()'>修补</button> ";
          if ((p.weaponBonus || 0) < 10) {
            btns += "<button class='btn btn-sm btn-gold' onclick='LS.UI.forgeMode(false,\"own\")'>野炉锻兵</button> ";
          }
        }
        if (t.hasMarket && p.alive) {
          btns += "<button class='btn btn-sm' " + (isLocked ? "disabled title='已上锁保护'" : "") + " onclick='LS.UI.sellBagItem(\"" + k + "\")'>售卖</button>";
        }
        return "<div class='list-row'><div><span class='gold'>" + esc(im.name) + "</span> ×" + p.bag[k] +
          "<div class='muted' style='font-size:11px'>" + esc(im.desc) + "</div></div><div style='display:flex;gap:3px;flex-wrap:wrap;justify-content:flex-end'>" + btns + "</div></div>";
      }).join("");
      var combinedBagHtml = (gearBagRows || bagListHtml)
        ? (gearBagRows + bagListHtml)
        : "<div class='muted'>行囊空空如也</div>";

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
        var cLocked = !!(LS.Inventory && LS.Inventory.isItemLocked(p, "cargo:" + gid));
        return "<div class='list-row'><div><span class='gold'>" + esc(gm ? gm.name : gid) + "</span> ×" + en.qty + "担" +
          "<span class='muted' style='font-size:11px'> (进货均价 " + (en.avgCost > 0 ? LS.State.fmtWen(en.avgCost) : "自采0本") + ")</span></div>" +
          "<div style='display:flex;gap:3px'>" +
          "<button class='btn btn-sm " + (cLocked ? "btn-gold" : "") + "' onclick='LS.UI.toggleBagLock(\"cargo:" + gid + "\",\"\")'>" + (cLocked ? "🔒已锁" : "🔓锁") + "</button>" +
          (t.hasMarket && p.z === 0 && p.alive ? ("<button class='btn btn-sm' " + (cLocked ? "disabled" : "") + " onclick='LS.UI.tradeGood(\"" + gid + "\", -999)'>全售</button>") : "") +
          "</div></div>";
      }).join("") : "<div class='muted' style='font-size:11.5px'>货担空置（运力随膂力+体魄及车马增长；可在山野采猎刨矿或四方商行跨城贩货）</div>";

      return equipCard +
        "<div class='card'><div class='card-title'><span>随身行囊 · 兵甲细软 (" + (gearArr.length + bagKeys.length) + ")</span><button class='btn btn-sm' onclick='LS.UI.doOrganizeBag()'>一键整理</button></div>" + combinedBagHtml + "</div>" +
        "<div class='card'><div class='card-title'><span>商货车担 (" + cargoUsed + "/" + cargoMax + "担 · 筋骨运力)</span><span class='muted'>" + esc(cartMeta.name) + "</span></div>" + cargoHtml + "</div>" +
        "<div class='card'><div class='card-title'><span>已习功法秘籍 (" + bookIds.length + ")</span></div><div>" + manualHtml + "</div></div>";
    },

    renderCharSidebar: function (s, p, includeMobileSubPanes) {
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
          "<div class='card dead-banner' style='border-color:var(--red)'>" +
          "<div class='card-title'><span class='red'>【命陨道消 · 已立孤冢】</span></div>" +
          "<div class='muted' style='margin-bottom:6px'>本世寿终，家史《本纪》与前世遗兵仍将在下一世流传。</div>" +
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
        : "";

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
        var hNames = ["", "一阶·腹中饥馁", "二阶·饥寒交迫", "三阶·饿殍濒死"];
        hungerHtml = "<div class='red' style='grid-column:1/-1'>饥饿：" + hNames[hStage] + " · 已饿 " + p.starveDays + "/" + maxStarve + " 日</div>";
      }
      var dutyQuota = LS.State.getDutyQuota(p);
      var dutyHtml = p.factionId
        ? (dutyQuota > 0
          ? ("<div>当差：<span class='" + ((p.monthDutyDays || 0) >= dutyQuota ? "green" : "gold") + "'>" + (p.monthDutyDays || 0) + "/" + dutyQuota + "日</span></div>")
          : "<div>考勤：<span class='green'>免应卯</span></div>")
        : "";
      var overrideTag = p.activeOverrideTag || (p.seekingLivelihood ? "迫于生计" : "");
      var overrideBadge = overrideTag
        ? (" <span class='tag " + ((overrideTag === "保命急救" || overrideTag.indexOf("带伤") !== -1) ? "tag-red" : "tag-gold") + "'>" + esc(overrideTag) + "</span>")
        : "";

      var litPct = LS.State.getLiteracyPct(p);
      var hasTattoo = Array.isArray(p.tattoos) && p.tattoos.indexOf("黥面罪徒") !== -1;
      var custodyHtml = "";
      if (p.prison) {
        custodyHtml = "<div class='red' style='grid-column:1/-1;font-weight:700'>身陷州狱：" + esc(p.prison.crime) +
          (p.prison.executionDays ? (" · 死牢余" + p.prison.executionDays + "日") : (" · 余刑 " + p.prison.daysLeft + " 日")) + "</div>";
      } else if (p.cangue || (p.cangueDays || 0) > 0) {
        custodyHtml = "<div class='red' style='grid-column:1/-1'>街头枷号：余 " + (p.cangue ? p.cangue.daysLeft : p.cangueDays) + " 日</div>";
      }

      var partyMems = LS.State.getPartyMembers(p, false);
      var partyCardHtml =
        "<div class='card'><div class='card-title'><span>同道队伍 (" + (partyMems.length + 1) + "/5)</span><span class='muted'>共锅·候监</span></div>" +
        (partyMems.length ? partyMems.map(function (pm) {
          var waitBadge = pm.awaitingJailedLeader ? " <span class='tag tag-gold'>候监</span>" : "";
          return "<div class='list-row'><div><strong>" + esc(pm.name) + "</strong> <span class='muted'>(" + pm.age + "岁·" + esc(pm.partyRole || "同道") + ")</span>" + waitBadge +
            "<div class='muted' style='font-size:11px'>战力 " + LS.Combat.calcPower(pm) + (pm.partyWageWen ? (" · 日薪" + LS.State.fmtWen(pm.partyWageWen)) : "") + "</div></div>" +
            "<div style='display:flex;gap:3px'><button class='btn btn-sm' onclick='LS.UI.openNpcModal(\"" + pm.id + "\")'>名刺</button>" +
            "<button class='btn btn-sm' onclick='LS.UI.kickPartyMember(\"" + pm.id + "\")'>辞</button></div></div>";
        }).join("") : "<div class='muted' style='font-size:11px'>暂未结伴同行（可在人物名刺邀为同道或雇为护卫）</div>") +
        "</div>";

      var canExpelQi = p.alive && ((p.poisons.stagnant || 0) >= 10 || LS.State.totalPoisons(p) >= 12);
      var pinnedHtml = this.buildPinnedMonitorHtml(s, p);
      var idChipsHtml = this.buildIdentityChipsHtml(s, p);
      var maxESide = (LS.Schedule && LS.Schedule.calcMaxEnergy) ? LS.Schedule.calcMaxEnergy(p) : 100;
      var stamPct = Math.min(100, Math.round((p.stamina / Math.max(1, maxESide)) * 100));

      this.setHtmlKeepScroll("left-char",
        deadBanner +
        "<div class='card'>" +
        "<div class='card-title'><span>" + esc(p.name) + (p.secularName && p.secularName !== p.name ? (" <span class='muted' style='font-weight:400'>(" + esc(p.secularName) + ")</span>") : "") + " · " + p.age + "岁 (第" + s.gen + "世)" + overrideBadge + "</span><span class='tag tag-gold'>" + esc(p.stance) + "</span></div>" +
        idChipsHtml +
        "<div class='kv-grid' style='margin-top:5px'>" +
        "<div>出身：" + esc(p.origin) + "</div>" +
        "<div>战力：<span class='gold'>" + power + "</span></div>" +
        "<div>现钱：<span class='gold'>" + LS.State.fmtWen(p.wen) + "</span></div>" +
        "<div>银票：<span class='green'>" + LS.State.fmtWen(p.bankWen || 0) + "</span></div>" +
        "<div>识字：<span class='blue'>" + litPct.toFixed(1) + "%</span></div>" +
        "<div>货担：" + cargoUsed + "/" + cargoMax + "担</div>" +
        "<div>声/恶：<span class='green'>" + p.fame + "</span>/<span class='red'>" + p.infamy + "</span></div>" +
        (p.factionId ? ("<div>贡献：<span class='gold'>" + (p.contrib || 0) + "</span></div>") : "") +
        dutyHtml +
        (p.bounty > 0 ? ("<div class='red'>海捕：" + LS.State.fmtWen(p.bounty * 1000) + "</div>") : "") +
        (hasTattoo ? "<div class='red'>【黥面罪徒】</div>" : "") +
        (p.troops > 0 ? ("<div class='blue'>私兵：" + p.troops + "人</div>") : "") +
        (p.pregnancy ? ("<div class='purple'>身怀六甲(余" + Math.max(1, p.pregnancy.dueTick - s.tick) + "日)</div>") : "") +
        bgStr + custodyHtml + hungerHtml +
        "</div>" +
        (p.lastLivingStr ? ("<div class='muted' style='margin-top:4px;font-size:10.5px'>昨日：" + esc(p.lastLivingStr) + "</div>") : "") +
        "<div style='margin-top:5px;font-size:11px' class='muted'>生机 (" + healthPct + "%) / 精力 (" + p.stamina + "/" + maxESide + ")</div>" +
        "<div style='display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:2px'>" +
        "<div class='bar-wrap'><div class='bar-fill " + healthCls + "' style='width:" + healthPct + "%'></div></div>" +
        "<div class='bar-wrap'><div class='bar-fill " + stamCls + "' style='width:" + stamPct + "%'></div></div>" +
        "</div></div>" +
        "<div class='card'><div class='card-title'><span>六维与容貌</span><span class='muted' style='font-size:10.5px'>决定武艺百工检定与气血</span></div><div class='kv-grid-3'>" + attrHtml + "</div></div>" +
        pinnedHtml +
        partyCardHtml +
        "<div class='card'><div class='card-title'><span>部位内外伤</span><span class='muted'>总伤 " + wTotals.sum + "</span></div>" +
        "<div class='kv-grid'>" + woundHtml + "</div>" + chronicHtml + "</div>" +
        "<div class='card'><div class='card-title'><span>体内毒象</span>" +
        (canExpelQi ? "<button class='btn btn-sm btn-gold' onclick='LS.UI.doExpelPoison()'>运功逼毒 (+1日)</button>" : "<span class='muted' style='font-size:10.5px'>郁毒≥10阻自愈</span>") +
        "</div><div>" + poisonHtml + "</div></div>" +
        "<div class='card'><div class='card-title'><span>风评词条</span></div><div>" + traitHtml + "</div></div>"
      );

      var curLeft = this.leftTab || "left-char";
      if (includeMobileSubPanes || curLeft === "left-skills") {
        this.setHtmlKeepScroll("left-skills", this.buildSkillsMatrixHtml(s, p));
      }
      if (includeMobileSubPanes || curLeft === "left-bag") {
        this.setHtmlKeepScroll("left-bag", this.buildBagAndManualsHtml(s, p));
      }
    },

    useMed: function (itemId) {
      this.act(function () { LS.Events.Economy.useBagMed(LS.State.current.player, itemId, false); });
    },
    sellBagItem: function (itemId) {
      this.act(function () { LS.Events.Economy.sellItem(LS.State.current.player, itemId); });
    },
    toggleBagLock: function (lockKey, gearUid) {
      this.act(function () { LS.Inventory.toggleLock(LS.State.current.player, lockKey, gearUid); });
    },
    doOrganizeBag: function () {
      this.act(function () { LS.Inventory.organizeBag(LS.State.current.player, false); });
    },
    doUnequipGear: function (isArmor) {
      this.act(function () { LS.Inventory.unequipToBag(LS.State.current.player, !!isArmor); });
    },
    doEquipFromBag: function (uid) {
      this.act(function () { LS.Inventory.equipFromBag(LS.State.current.player, uid); });
    },
    doSellBagGear: function (uid) {
      this.act(function () { LS.Inventory.sellGearFromBag(LS.State.current.player, uid, false); });
    },
    doConsignBagGear: function (uid) {
      this.act(function () { LS.Inventory.consignGearFromBag(LS.State.current.player, uid); });
    },
    coatPoison: function () {
      this.act(function () { LS.Events.Economy.coatWeaponPoison(LS.State.current.player); });
    },
    doStudyLiteracy: function () {
      var p = LS.State.current.player;
      if (!p || !p.alive) return;
      if (LS.Events.studyLiteracy(p, 1)) LS.World.stepDay(true);
      else {
        LS.State.addLog("normal", "当前无法认字（需在五大商埠缴12文、本派驻地免费听学，或随身携《蒙学字卷》）。");
        this.renderAll();
      }
    },
    doBreakSkill: function (skillId) {
      var p = LS.State.current.player;
      if (!p || !p.alive) return;
      var res = LS.State.trySkillBreakthrough(p, skillId, "seclusion", { silentFail: false });
      if (res && (res.onCd || res.lowStam || res.notAtGate)) {
        this.renderAll();
        return;
      }
      LS.World.stepDay(true);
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
    doExpelPoison: function () {
      var p = LS.State.current.player;
      if (!p || !p.alive) return;
      LS.Combat.expelPoisonByQi(p, false);
      LS.World.stepDay(true);
    }
  });
})(window.LS = window.LS || {});
