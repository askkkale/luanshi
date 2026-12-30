(function (LS) {
  "use strict";

  LS.World = LS.World || {};

  LS.extend(LS.World, {
    // =========================================================================
    // v2.1.3 全图通用局部「躲风声」热度读写（玩家挂机与全体 NPC 共用）
    // =========================================================================
    markHeatSpot: function (actor, x, y, z, days, level) {
      if (!actor || !actor.alive || actor.prison) return;
      var s = LS.State.current;
      var tick = s ? s.tick : 1;
      var dur = Math.max(5, Math.round(Number(days) || 10));
      var lv = Math.max(1, Number(level) || 1);
      var zz = z !== undefined ? z : (actor.z || 0);
      if (actor.heatSpot && actor.heatSpot.x === x && actor.heatSpot.y === y && actor.heatSpot.z === zz &&
          (actor.heatSpot.untilTick || 0) >= tick) {
        actor.heatSpot.untilTick = Math.max(actor.heatSpot.untilTick, tick + dur);
        actor.heatSpot.level = Math.max(actor.heatSpot.level || 1, lv);
      } else {
        actor.heatSpot = {
          x: x,
          y: y,
          z: zz,
          untilTick: tick + dur,
          level: lv
        };
      }
    },

    getHeatLevelAt: function (actor, x, y, z) {
      if (!actor || !actor.heatSpot) return 0;
      var s = LS.State.current;
      var tick = s ? s.tick : 1;
      if (tick > (actor.heatSpot.untilTick || 0)) {
        actor.heatSpot = null;
        return 0;
      }
      if (actor.heatSpot.x === x && actor.heatSpot.y === y && (z === undefined || actor.heatSpot.z === z)) {
        return actor.heatSpot.level || 1;
      }
      return 0;
    },

    // =========================================================================
    // Z=-1 古墓三层探索小副本
    // =========================================================================
    exploreTombDungeon: function (actor, graveId) {
      var s = LS.State.current;
      if (!actor || !actor.alive || !s) return false;
      var g = null;
      for (var i = 0; i < s.graves.length; i++) {
        if (s.graves[i].id === graveId && !s.graves[i].looted) { g = s.graves[i]; break; }
      }
      if (!g) return false;
      if (g.x !== actor.x || g.y !== actor.y) {
        if (actor.isPlayer) LS.State.addLog("normal", "须抵达 (" + g.x + "," + g.y + ") 处方可探查此墓。");
        return false;
      }
      if (!g.isDungeon) {
        return LS.State.digGrave(actor, graveId);
      }
      if (actor.z !== -1) {
        if (actor.isPlayer) LS.State.addLog("normal", "【古墓入口】此墓沉于地底 (Z=-1)，须先勘测地脉并潜入地底方可探索。");
        return false;
      }
      var curDepth = g.depth || 0;
      if (curDepth === 0) {
        if ((actor.bag.torch || 0) < 1 || (actor.bag.shovel || 0) < 1) {
          if (actor.isPlayer) LS.State.addLog("normal", "探入地底古墓须备齐【火折子】与【摸金铁锹】（可在商埠购置）。");
          return false;
        }
        LS.State.consumeItem(actor, "torch", 1);
        LS.State.consumeItem(actor, "shovel", 1);
      }
      actor.stamina = Math.max(0, actor.stamina - 16);

      if (curDepth === 0) {
        var c1 = LS.Events.rollCheck(actor, Math.round(actor.skills.qinggong.lv * 0.6 + actor.attrs.agi * 0.5), 46, "墓道潜行");
        if (!c1.ok) {
          actor.poisons.erode = LS.State.clamp((actor.poisons.erode || 0) + 8, 0, 100);
          LS.Combat.inflictWound(actor, LS.Data.BODY_PARTS[4], 10, 4, null);
          if (actor.isPlayer) LS.State.addLog("combat", "【古墓·一层受阻】外围墓道砖石塌陷，阴瘴涌出，你脚踝受创且染上尸瘴（蚀毒+8）！", c1.tag);
          return false;
        }
        g.depth = 1;
        var smallWen = LS.State.randInt(180, 520);
        LS.State.addWen(actor, smallWen);
        if (actor.isPlayer) LS.State.addLog("important", "【古墓·一层贯通】你借火折避开外围暗沟，摸得零碎陪葬铜钱 " + LS.State.fmtWen(smallWen) + "，前方即是「机关耳室」（可继续深入或撤退）。", c1.tag);
        return true;
      }

      if (curDepth === 1) {
        var mechSk = (actor.skills.qiaogong && actor.skills.qiaogong.lv > actor.skills.jiguan.lv) ? "qiaogong" : "jiguan";
        var jigVal = Math.round(Math.max(actor.skills.jiguan.lv, (actor.skills.qiaogong && actor.skills.qiaogong.lv) || 0) * 0.85 + actor.attrs.int * 0.35);
        var c2 = LS.Events.rollCheck(actor, jigVal, 62, "破解连弩流沙机关");
        LS.State.gainSkill(actor, mechSk, 2);
        if (!c2.ok) {
          var part = LS.State.pick(LS.Data.BODY_PARTS);
          LS.Combat.inflictWound(actor, part, LS.State.randInt(16, 28), LS.State.randInt(8, 16), null);
          var hasAnti = LS.State.consumeItem(actor, "antipill", 1);
          if (!hasAnti) {
            actor.poisons.blood = LS.State.clamp((actor.poisons.blood || 0) + 14, 0, 100);
            actor.poisons.cold = LS.State.clamp((actor.poisons.cold || 0) + 10, 0, 100);
          }
          if (actor.isPlayer && actor.alive) {
            LS.State.addLog("combat", "【古墓·二层触机】机关耳室连弩齐发，你未能拆解断龙桩，" + part.name + "重创" + (hasAnti ? "（避毒丹挡下尸毒）" : "且尸毒入血") + "！", c2.tag);
          }
          return false;
        }
        g.depth = 2;
        if (actor.isPlayer) LS.State.addLog("important", "【古墓·二层破机】你拆解连弩翻板，安全穿过机关耳室，【" + g.name + "】的主墓棺椁已近在眼前！", c2.tag);
        return true;
      }

      if (Math.random() < 0.35) {
        var sNpcs = s.npcs.filter(function (n) {
          if (!n.alive || n.id === actor.id || n.age < 18 || n.prison || n.cangue || (n.cangueDays || 0) > 0) return false;
          if (n.partyLeaderId || n.roleTag === "四方行商" || n.jobSlotId) return false;
          var distM = Math.abs(n.x - actor.x) + Math.abs(n.y - actor.y);
          return distM <= 1 && n.hidden.kindness < 40 && n.hidden.discipline < 48;
        });
        if (sNpcs.length > 0) {
          var rival = LS.State.pick(sNpcs);
          rival.x = actor.x; rival.y = actor.y; rival.z = -1;
          if (actor.isPlayer) LS.State.addLog("combat", "【墓室狭路】刚撬开棺盖，尾随潜入墓道的【" + rival.name + "】自暗处窜出拔刃抢宝！");
          var dres = LS.Combat.resolveDuel(actor, rival, true, !actor.isPlayer);
          if (!actor.alive || !dres.win) return false;
        }
      }

      if (actor.factionId) {
        var aFac = LS.State.getFaction(actor.factionId);
        if (aFac && aFac.righteous && Math.random() < 0.45) {
          this.enforceSectDiscipline(actor, "私掘【" + g.name + "】古墓", 1);
        }
      }
      return LS.State.digGrave(actor, graveId);
    },

    // =========================================================================
    // 乱世「属地自保」治安分流、两段犯罪暴露模型、分级抽签执法与【洛州州狱】副本
    // =========================================================================
    isCorruptGovernor: function () {
      var gov = LS.State.getFaction("gov_luozhou");
      var leader = gov && gov.leaderId ? LS.State.findActor(gov.leaderId) : null;
      if (!leader || !leader.alive || !leader.hidden) return false;
      var h = leader.hidden;
      return (h.discipline <= 44 && h.kindness <= 52) || (h.kindness <= 34 && h.discipline <= 56);
    },

    getJailedActors: function () {
      var s = LS.State.current;
      if (!s) return [];
      var all = [s.player].concat(s.npcs || []);
      return all.filter(function (a) {
        return a && a.alive && !!a.prison;
      });
    },

    getPresentCourtOfficers: function (x, y, z) {
      if (z !== 0) return [];
      var s = LS.State.current;
      if (!s) return [];
      var isLuozhou = (x === 0 && y === 0);
      var hereFac = this.getFactionAt(x, y, 0);
      var isCourtPost = isLuozhou || !!(hereFac && hereFac.line === "court");
      if (!isCourtPost) return [];

      var nd = this.getSparseNode(x, y, 0, false);
      var sec = (nd && nd.security !== undefined) ? nd.security : 85;
      var dis = this.getDisasterAt(x, y);
      var gov = LS.State.getFaction("gov_luozhou");
      var brokeTreasury = gov && (LS.State.getFactionTotalWen(gov) < 3000 || (gov.unpaidMonths || 0) >= 2);

      var officers = ([s.player].concat(s.npcs || [])).filter(function (a) {
        return a && a.alive && !a.prison && !a.cangue && (a.cangueDays || 0) <= 0 &&
          !LS.State.isChild(a) && a.factionId === "gov_luozhou" &&
          a.x === x && a.y === y && a.z === 0;
      });
      if ((dis || brokeTreasury || sec < 45) && Math.random() < 0.55) {
        officers = officers.filter(function (o) { return o.rankLv >= 2; });
      }
      return officers;
    },
    getGovOfficersAt: function (x, y, z) {
      return this.getPresentCourtOfficers(x, y, z);
    },

    flogActor: function (actor, blows, reason, allowBribe) {
      if (!actor || !actor.alive) return;
      var s = LS.State.current;
      if (s && s.auditStats) s.auditStats.flogged = (s.auditStats.flogged || 0) + 1;

      var cnt = LS.State.clamp(blows || 15, 10, 30);
      var tipWen = cnt * 8;
      var bribed = false;
      if (allowBribe !== false && LS.State.getWen(actor) >= tipWen + 35) {
        var fProf = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(actor) : { chaosBias: 1, orderBias: 1 };
        var tipProb = LS.State.clamp(0.42 * fProf.chaosBias * (actor.attrs.con < 42 ? 1.35 : 0.95) * (1.35 - 0.35 * fProf.orderBias), 0.04, 0.88);
        if (Math.random() < tipProb && LS.State.payWen(actor, tipWen, false)) {
          bribed = true;
          var gov = LS.State.getFaction("gov_luozhou");
          if (gov) LS.State.addFactionWen(gov, Math.round(tipWen * 0.4));
        }
      }

      var legDmg = bribed ? LS.State.randInt(4, 7) : LS.State.randInt(11, 18);
      var torsoDmg = bribed ? LS.State.randInt(3, 6) : LS.State.randInt(8, 15);
      actor.wounds.lleg.ext = LS.State.clamp(actor.wounds.lleg.ext + legDmg, 0, 115);
      actor.wounds.rleg.ext = LS.State.clamp(actor.wounds.rleg.ext + legDmg, 0, 115);
      actor.wounds.torso.ext = LS.State.clamp(actor.wounds.torso.ext + torsoDmg, 0, 115);
      actor.stamina = Math.max(8, (actor.stamina || 50) - (bribed ? 10 : 22));
      actor.fame = Math.max(0, (actor.fame || 0) - 4);

      LS.State.recordLife(actor, "因「" + reason + "」遭官差当堂杖责" + cnt + "水火棍" + (bribed ? "（暗塞杖头钱免去重伤）" : ""), { social: -2 }, false);
      if (actor.isPlayer) {
        LS.State.addLog(
          "combat",
          "【衙门笞杖】你因「" + reason + "」被按倒当堂打 " + cnt + " 水火棍！" +
          (bribed
            ? ("好在你暗塞了 " + LS.State.fmtWen(tipWen) + " 杖头钱，行刑皂隶高抬轻放只留皮肉轻伤（双腿外伤+" + legDmg + "）后将你轰出衙门。")
            : ("没钱打点皂隶，板板见血打得双腿皮开肉绽（双腿外伤+" + legDmg + "，躯干外伤+" + torsoDmg + "），一瘸一拐被轰出街头！"))
        );
      }
    },

    cangueActor: function (actor, days, reason) {
      if (!actor || !actor.alive) return;
      var s = LS.State.current;
      if (s && s.auditStats) s.auditStats.cangued = (s.auditStats.cangued || 0) + 1;
      var d = LS.State.clamp(days || 3, 2, 5);
      actor.travel = null;
      actor.cangue = { daysLeft: d, reason: reason || "市集滋事" };
      actor.cangueDays = d;
      actor.activeOverrideTag = "枷号示众 余" + d + "日";
      actor.stamina = Math.max(10, (actor.stamina || 50) - 12);
      actor.fame = Math.max(0, (actor.fame || 0) - 8);
      LS.State.recordLife(actor, "因「" + reason + "」被套上沉重木枷当街示众 " + d + " 日", { social: -4 }, false);
      if (actor.isPlayer) {
        LS.State.addLog("combat", "【枷号示众】你因「" + reason + "」被套上三十斤官府木枷锁在街口示众 " + d + " 日（期间无法移动练武，且毫无防备易遭仇家落井下石）！");
      }
    },

    brandCriminalTattoo: function (actor, reason) {
      if (!actor || !actor.alive) return;
      if (!Array.isArray(actor.tattoos)) actor.tattoos = [];
      if (actor.tattoos.indexOf("黥面罪徒") !== -1) return;
      actor.tattoos.push("黥面罪徒");
      var s = LS.State.current;
      if (s && s.auditStats) s.auditStats.tattooed = (s.auditStats.tattooed || 0) + 1;
      actor.fame = 0;
      actor.infamy = (actor.infamy || 0) + 18;
      actor.wounds.head.ext = LS.State.clamp(actor.wounds.head.ext + 8, 0, 110);
      if (LS.Events && LS.Events.refreshResultTraits) LS.Events.refreshResultTraits(actor);
      LS.State.recordLife(actor, "因重罪「" + reason + "」遭官府于颊上刺配【黥面罪徒】黑印", { social: -10, sensitivity: 8 }, true);
      if (actor.factionId) {
        var tFac = LS.State.getFaction(actor.factionId);
        if (tFac && (tFac.righteous || tFac.line === "court") && this.enforceSectDiscipline) {
          this.enforceSectDiscipline(actor, "犯重案遭官府刺配【黥面罪徒】（" + (reason || "刑名重犯") + "）", 3);
        }
      }
      if (actor.isPlayer) {
        LS.State.addLog("important", "【刺配黥面】你罪案深重，衙门行刑吏以银针浓墨在你颊上刺下【黥面罪徒】烙印（正道官门与体面字号自此拒收，唯潜赴洛州暗渠寻邪医刮骨可销）！");
      }
    },

    arrestActor: function (actor, days, crime, opts) {
      if (!actor || !actor.alive) return false;
      var s = LS.State.current;
      var options = opts || {};
      if (s && s.auditStats) s.auditStats.jailedTotal = (s.auditStats.jailedTotal || 0) + 1;

      var dist = Math.abs(actor.x || 0) + Math.abs(actor.y || 0);
      var escortDays = dist > 0 ? Math.min(6, Math.ceil(dist * 0.6)) : 0;
      var totalDays = LS.State.clamp(Math.round((days || 10) + escortDays), 5, 60);
      var priorBounty = actor.bounty || 0;
      var nextArrestCnt = (actor.arrestCount || 0) + 1;
      var bloodDebt = priorBounty >= 48 ||
        (priorBounty >= 24 && actor.hidden && (actor.hidden.karma || 0) >= 95 && nextArrestCnt >= 3);
      var isDeathRow = !!options.isDeathRow || bloodDebt;

      var curCash = LS.State.getWen(actor);
      var courtFine = Math.min(curCash, Math.max(40, Math.round(curCash * 0.30)));
      if (courtFine > 0) {
        LS.State.payWen(actor, courtFine, false);
        var gov = LS.State.getFaction("gov_luozhou");
        if (gov) LS.State.addFactionWen(gov, courtFine);
      }

      var seized = (actor.prison && Array.isArray(actor.prison.seizedItems)) ? actor.prison.seizedItems.slice() : [];
      if (actor.weaponId && actor.weaponId !== "w_dagger") {
        seized.push({
          kind: "weapon",
          id: actor.weaponId,
          name: actor.weaponName || LS.Data.getWeaponMeta(actor.weaponId).name,
          bonus: actor.weaponBonus || LS.Data.getWeaponMeta(actor.weaponId).power,
          dur: actor.weaponDur !== undefined ? actor.weaponDur : 100,
          poison: actor.weaponPoison || null,
          legacyTag: actor.weaponLegacyTag || ""
        });
        LS.State.equipWeapon(actor, "w_dagger");
        actor.weaponPoison = null;
      }
      if (actor.armorId && actor.armorId !== "a_cloth") {
        seized.push({
          kind: "armor",
          id: actor.armorId,
          name: actor.armorName || LS.Data.getArmorMeta(actor.armorId).name,
          bonus: actor.armorBonus || LS.Data.getArmorMeta(actor.armorId).def,
          dur: actor.armorDur !== undefined ? actor.armorDur : 100
        });
        LS.State.equipArmor(actor, "a_cloth");
      }
      ["venom", "ore", "herb", "neidan", "detox"].forEach(function (iid) {
        var cnt = (actor.bag && actor.bag[iid]) || 0;
        if (cnt > 0) {
          LS.State.consumeItem(actor, iid, cnt);
          seized.push({ kind: "item", id: iid, name: LS.Data.getItemMeta(iid).name, count: cnt });
        }
      });
      if (actor.cargo && typeof actor.cargo === "object") {
        Object.keys(actor.cargo).forEach(function (gid) {
          var ce = actor.cargo[gid];
          if (ce && ce.qty > 0) {
            var gm = LS.Data.getGoodMeta(gid);
            seized.push({
              kind: "cargo",
              id: gid,
              name: (gm ? gm.name : gid) + "×" + ce.qty + "担",
              count: ce.qty,
              avgCost: ce.avgCost || 0
            });
          }
        });
        actor.cargo = {};
      }
      if (actor.bookProgress) {
        var highB = Object.keys(actor.bookProgress).map(function (bid) { return LS.Data.getManualMeta(bid); }).filter(function (m) {
          return m && m.grade <= 5;
        });
        if (highB.length > 0) {
          var pickM = LS.State.pick(highB);
          seized.push({
            kind: "manual_copy",
            id: pickM.id,
            name: "《" + pickM.name + "》手抄秘卷",
            price: pickM.price || 16000
          });
        }
      }

      actor.arrestCount = nextArrestCnt;
      if (isDeathRow || priorBounty >= 35 || options.forceTattoo || options.tattoo || (actor.arrestCount >= 3 && (actor.infamy || 0) >= 42)) {
        this.brandCriminalTattoo(actor, crime || "积案重犯");
      }
      if (actor.factionId) {
        var arFac = LS.State.getFaction(actor.factionId);
        if (arFac && (arFac.righteous || arFac.line === "court") && this.enforceSectDiscipline) {
          var arSev = (isDeathRow || totalDays >= 14 || actor.arrestCount >= 2 || options.forceTattoo) ? 3 : 2;
          this.enforceSectDiscipline(actor, "犯案「" + (crime || "触犯王法") + "」被锁拿入州狱", arSev);
        }
      }
      if (actor.jobSlotId && LS.Industry) {
        LS.Industry.resignStaff(actor, true);
      }

      var clearedBounty = priorBounty;
      actor.bounty = 0;
      actor.travel = null;
      actor.cangue = null;
      actor.cangueDays = 0;
      actor.seekingLivelihood = false;
      actor.heatSpot = null;
      actor.x = 0;
      actor.y = 0;
      actor.z = 0;

      if (actor.partyMembers && actor.partyMembers.length > 0) {
        var mems = LS.State.getPartyMembers(actor, false);
        mems.forEach(function (m) {
          if (m && m.alive && !m.prison) {
            m.x = 0; m.y = 0; m.z = 0;
            m.awaitingJailedLeader = true;
          }
        });
      }

      var minBailServe = (options.noInstantBail || totalDays >= 10 || actor.arrestCount >= 2 || priorBounty >= 10)
        ? Math.min(6, Math.max(3, Math.round(totalDays * 0.35)))
        : 0;

      actor.prison = {
        daysLeft: totalDays,
        daysServed: 0,
        minBailServeDays: minBailServe,
        crime: crime || "触犯洛州王法",
        depth: 0,
        riotBonus: 0,
        bribedEntry: false,
        seizedItems: seized,
        embezzledNames: [],
        executionDays: isDeathRow ? 10 : null
      };
      actor.activeOverrideTag = actor.prison.executionDays
        ? ("死牢候斩 余" + actor.prison.executionDays + "日")
        : ("身陷囹圄 余" + actor.prison.daysLeft + "日");

      var entryBribe = 260;
      if (!actor.isPlayer && LS.State.getWen(actor) >= entryBribe + 100 && Math.random() < 0.65) {
        LS.State.payWen(actor, entryBribe, false);
        actor.prison.bribedEntry = true;
      } else if (!actor.isPlayer && this.isCorruptGovernor() && Math.random() < 0.45) {
        actor.wounds.torso.ext = LS.State.clamp(actor.wounds.torso.ext + 10, 0, 110);
      }

      LS.State.recordLife(
        actor,
        "因「" + actor.prison.crime + "」被锁入【洛州州狱】" + (isDeathRow ? "死牢（十日后问斩）" : ("服徒刑 " + totalDays + " 日")),
        { social: -5 },
        true
      );

      if (actor.rankLv >= 3 || clearedBounty >= 15 || (actor.estates && actor.estates.length > 0)) {
        LS.State.pushRumor("0,0", "【" + actor.name + "】因「" + actor.prison.crime + "」栽在官府手里，已被铁链锁入洛州州狱" + (seized.length ? "，随身兵甲尽扣入二层证物房" : "") + "！", "prison");
      }

      if (actor.isPlayer) {
        var partyCnt = (actor.partyMembers || []).length;
        LS.State.addLog(
          "important",
          "【锁拿入狱】你因「" + actor.prison.crime + "」被押入 (0,0,0)【洛州州狱】" +
          (escortDays > 0 ? ("（含押解路程共判 " + totalDays + " 日）") : ("（判处徒刑 " + totalDays + " 日）")) +
          (isDeathRow ? "，并打入重犯死牢【十日后午时问斩】！" : "！") +
          "堂费罚没 " + LS.State.fmtWen(courtFine) +
          (seized.length ? ("，随身 " + seized.map(function (it) { return "【" + it.name + "】"; }).join("") + " 已封存入大牢二层证物房") : "") +
          (partyCnt > 0 ? ("；随行 " + partyCnt + " 名同道已暂留洛州城内候监接应。") : "。")
        );
        if (LS.Events && LS.Events.pushUrgent) {
          LS.Events.pushUrgent({
            type: "player_jailed",
            isDeathRow: isDeathRow,
            title: isDeathRow ? "【死牢危局】你被打入洛州死牢，十日后午时问斩！" : "【身陷囹圄】你已被锁入洛州州狱（刑期 " + totalDays + " 日）",
            desc: isDeathRow
              ? "重枷锁身命悬一线！十日之内唯有倾家荡产买通贪官改判活罪、冒险凿穿三层大牢钻入城底暗渠越狱，或盼城外生死同道提刀劫牢方有一线生机！"
              : ("牢头正敲着铁栅索要 260文「开光照常例钱」（给钱免挨杀威棒且换净食）。随身兵甲暂扣于二层证物房" + (this.isCorruptGovernor() ? "——当今洛州镇守使贪酷成性，久押恐防牢头私吞你的宝刀流入鬼市！" : "，刑满或保释可原物领回。")),
            options: isDeathRow
              ? ["筹谋撬锁越狱（进入囹圄台）", "散尽家财打点买命", "静候同道劫牢/闭目调息"]
              : ["塞 260文 常例钱免吃苦头", "立缴赎银保释出狱", "硬骨头拒交，准备调息或越狱"]
          });
        }
      } else if (s && s.player && s.player.alive && !s.player.prison && actor.partyLeaderId !== s.player.id &&
                 LS.Events && LS.Events.pushUrgent) {
        var relToP = LS.State.getRel(s.player, actor.id, actor.name);
        var relFromA = LS.State.getRel(actor, s.player.id, s.player.name);
        var isHeavyKinJail = /义亲|结义|伴侣|师徒|亲子|义子|义父/.test((relToP.title || "") + "|" + (relFromA.title || "")) ||
          ((relToP.favor || 0) >= 68 && (relFromA.favor || 0) >= 65);
        if (isHeavyKinJail && (relFromA.hatred || 0) < 25) {
          actor.prison.notifiedPlayer = true;
          LS.State.recordIntelLoc(s.player, actor, "州狱求援密信");
          var bFee = this.calcBailCostWen(actor);
          LS.Events.pushUrgent({
            type: "kin_jailed",
            npcId: actor.id,
            isDeathRow: isDeathRow,
            bailFee: bFee,
            title: "【狱中密信】" + (relToP.title || "莫逆故交") + "【" + actor.name + "】身陷洛州州狱托人求援！",
            desc: "【" + actor.name + "】因「" + actor.prison.crime + "」被锁入 (0,0,0)【洛州州狱】" +
              (isDeathRow ? "死牢（十日后午时问斩，不准寻常保释，唯有强闯劫牢！）" : ("（判刑 " + totalDays + " 日，赎刑银约 " + LS.State.fmtWen(bFee) + "）")) +
              "，托狱卒捎出血书望你念及情义施援。",
            options: ["即刻动身赶赴洛州州狱搭救", "暂且按兵不动（恐伤情分）"]
          });
        }
      }
      return true;
    },

    restoreSeizedItems: function (actor, sourceLabel) {
      if (!actor || !actor.prison) return "";
      var items = actor.prison.seizedItems || [];
      var embezzled = actor.prison.embezzledNames || [];
      var restoredNames = [];
      var remaining = [];
      var isSneakGrab = (sourceLabel === "二层暗摸" || sourceLabel === "劫狱夺回");
      items.forEach(function (it) {
        if (it.kind === "weapon") {
          if (actor.isPlayer && LS.Inventory && LS.Inventory.receiveWeapon) {
            LS.Inventory.receiveWeapon(actor, it.id, it.name, it.bonus, { dur: it.dur, poison: it.poison, legacyTag: it.legacyTag || "", autoEquipIfEmpty: true });
          } else {
            LS.State.equipWeapon(actor, it.id, it.name, it.bonus, it.legacyTag || "");
            actor.weaponDur = it.dur !== undefined ? it.dur : 100;
            if (it.poison) actor.weaponPoison = it.poison;
          }
          restoredNames.push("【" + it.name + "】");
        } else if (it.kind === "armor") {
          if (actor.isPlayer && LS.Inventory && LS.Inventory.receiveArmor) {
            LS.Inventory.receiveArmor(actor, it.id, it.name, it.bonus, { dur: it.dur, autoEquipIfEmpty: true });
          } else {
            LS.State.equipArmor(actor, it.id, it.name, it.bonus);
            actor.armorDur = it.dur !== undefined ? it.dur : 100;
          }
          restoredNames.push("【" + it.name + "】");
        } else if (it.kind === "item") {
          LS.State.addItem(actor, it.id, it.count || 1);
          restoredNames.push("【" + it.name + "×" + (it.count || 1) + "】");
        } else if (it.kind === "cargo") {
          if (isSneakGrab) {
            remaining.push(it);
          } else {
            var gotQty = LS.State.addCargo(actor, it.id, it.count || 1, it.avgCost || 0);
            if (gotQty > 0) {
              var gm = LS.Data.getGoodMeta(it.id);
              restoredNames.push("【" + (gm ? gm.name : it.id) + "×" + gotQty + "担】");
            }
          }
        }
      });
      actor.prison.seizedItems = remaining;
      if (actor.isPlayer && embezzled.length > 0 && !isSneakGrab) {
        LS.State.addLog(
          "combat",
          "【证物遭黑】清点包袱时赫然发现：" + embezzled.join("、") + " 已被贪官治下的恶牢头以“库房鼠咬损毁”为名私吞，转手流进了 (0,0,-1) 暗渠鬼市！"
        );
      }
      return restoredNames.join("、");
    },

    releaseFromPrison: function (actor, reasonStr, targetZ, restoreGear) {
      if (!actor || !actor.prison) return;
      var s = LS.State.current;
      var shouldRestore = (restoreGear !== undefined) ? !!restoreGear : (targetZ === undefined);
      var restored = shouldRestore ? this.restoreSeizedItems(actor, reasonStr) : "";

      // 若系越狱跳过二层证物房而遗留高价值兵甲秘卷或笨重货担，分别转入洛州官牙充公待拍池与官仓物理库存，防止物品凭空蒸发
      if (!shouldRestore && s && Array.isArray(actor.prison.seizedItems) && actor.prison.seizedItems.length > 0) {
        if (!Array.isArray(s.seizedMarketPool)) s.seizedMarketPool = [];
        var govF = LS.State.getFaction("gov_luozhou");
        var govL = govF && govF.leaderId ? LS.State.findActor(govF.leaderId) : null;
        actor.prison.seizedItems.forEach(function (sit) {
          if ((sit.kind === "weapon" && (sit.bonus || 0) >= 10) ||
              (sit.kind === "armor" && (sit.bonus || 0) >= 9) ||
              sit.kind === "manual_copy") {
            var lKind = sit.kind === "manual_copy" ? "manual" : sit.kind;
            var escM = lKind === "manual" ? LS.Data.getManualMeta(sit.id) : null;
            var isEvilEscM = !!(escM && escM.evil);
            var bPrice = lKind === "weapon"
              ? Math.max(LS.Data.getWeaponMeta(sit.id).price, (sit.bonus || 10) * 650)
              : (lKind === "armor" ? Math.max(LS.Data.getArmorMeta(sit.id).price, (sit.bonus || 9) * 600) : (sit.price || 14000));
            var stW = Math.max(1000, Math.round(bPrice * 0.55));
            s.seizedMarketPool.push({
              id: "lot_esc_" + s.tick + "_" + LS.State.randInt(10, 99),
              kind: lKind,
              refId: sit.id,
              bonus: sit.bonus,
              customName: sit.name,
              isBlackOnly: isEvilEscM,
              name: (isEvilEscM ? "暗拍秘赃【" : "充公逃犯遗物【") + sit.name + (sit.bonus ? ("(+" + sit.bonus + ")") : "") + "】",
              originDesc: isEvilEscM
                ? ("越狱逃犯【" + actor.name + "】遗落州狱之违禁邪谱，遭胥吏暗中倒卖流入黑市")
                : ("越狱逃犯【" + actor.name + "】弃于洛州州狱证物房之充公兵甲秘卷"),
              startWen: stW,
              bidWen: stW,
              stepWen: Math.max(250, Math.round(stW * 0.15)),
              bidderId: null,
              bidderName: "暂无举牌",
              sellerId: govL ? govL.id : null,
              sellerName: isEvilEscM ? "州狱暗桩" : "洛州官牙"
            });
          } else if (sit.kind === "cargo" && LS.World && LS.World.ensureMarketNode) {
            var lzNd = LS.World.ensureMarketNode(0, 0);
            var lzTarget = LS.World.getTargetStock ? LS.World.getTargetStock(0, 0, sit.id) : 40;
            var curSt = Number(lzNd.marketStock[sit.id]) || 0;
            lzNd.marketStock[sit.id] = Math.round(Math.min(lzTarget * 2.2, curSt + (sit.count || 1)) * 100) / 100;
          }
        });
        actor.prison.seizedItems = [];
      }

      var hadNotifiedPlayer = !!(actor.prison && actor.prison.notifiedPlayer);
      actor.prison = null;
      actor.activeOverrideTag = "";
      actor.x = 0;
      actor.y = 0;
      actor.z = targetZ !== undefined ? targetZ : 0;
      if (actor.z === -1) {
        var darkNd = this.getSparseNode(0, 0, -1, true);
        darkNd.unlockedZ = true;
        if (actor.isPlayer && LS.State.recordMapNote) {
          LS.State.recordMapNote(actor, 0, 0, -1, "洛州暗渠·鬼市/界青分堂", "secret_spot");
        }
      }

      // v2.1.4 出狱自动销毁残留的狱内/亲友求援急报；若亲友苦熬期满未蒙搭救则心生寒意
      if (s && Array.isArray(s.urgentBox)) {
        if (actor.isPlayer) {
          s.urgentBox = s.urgentBox.filter(function (u) { return u && u.type !== "player_jailed"; });
        } else {
          s.urgentBox = s.urgentBox.filter(function (u) { return !(u && u.type === "kin_jailed" && u.npcId === actor.id); });
          if (hadNotifiedPlayer && reasonStr === "熬满刑期开释" && s.player && s.player.alive) {
            LS.State.adjustRel(actor, s.player, { favor: -14, grace: -8 }, null, { note: "身陷州狱未蒙施援", noTouch: true });
            LS.State.addLog("normal", "【人情冷暖】【" + actor.name + "】独自在洛州州狱熬满刑期出狱，忆及狱中求援未果，对你颇感心灰。");
          }
        }
      }

      if (actor.partyMembers && actor.partyMembers.length > 0) {
        var mems = LS.State.getPartyMembers(actor, false);
        mems.forEach(function (m) {
          if (m && m.alive && !m.prison) {
            m.awaitingJailedLeader = false;
            m.x = actor.x; m.y = actor.y; m.z = actor.z;
          }
        });
      }
      if (LS.State.deriveOccupationId && !actor.isPlayer) {
        actor.occupationId = LS.State.deriveOccupationId(actor);
      }
      if (actor.isPlayer) {
        LS.State.addLog(
          "important",
          "【脱出州狱】你因「" + reasonStr + "」离开洛州州狱，现身于 (0,0," + actor.z + ") " +
          this.getZoneTitle(0, 0, actor.z) +
          (restored ? ("，领回证物房扣押的 " + restored) : "") + "！"
        );
      }
    }
  });
})(window.LS = window.LS || {});
