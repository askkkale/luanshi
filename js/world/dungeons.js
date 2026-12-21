(function (LS) {
  "use strict";

  LS.World = LS.World || {};

  LS.extend(LS.World, {
    // =========================================================================
    // Z=-1 古墓三层探索小副本（拒绝一键挖坟提款，支持逐层推进与随时撤退）
    // （后续 v1.4.2 新增【洛州州狱】服刑/保释/三层越狱/劫狱亦统一收纳于此模块）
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
          if (actor.isPlayer) LS.State.addLog("normal", "探入地底古墓须备齐【火折子】与【摸金铁锹】（可在坊市购置）。");
          return false;
        }
        LS.State.consumeItem(actor, "torch", 1);
        LS.State.consumeItem(actor, "shovel", 1);
      }
      actor.stamina = Math.max(0, actor.stamina - 16);

      // 第一层：外围墓道（轻功+感知躲暗沟瘴气）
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

      // 第二层：机关耳室（硬检定机关术 + 护体/医毒抗尸毒）
      if (curDepth === 1) {
        var jigVal = Math.round(actor.skills.jiguan.lv * 0.85 + actor.attrs.int * 0.35);
        var c2 = LS.Events.rollCheck(actor, jigVal, 62, "破解连弩流沙机关");
        LS.State.gainSkill(actor, "jiguan", 2);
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

      // 第三层：主墓棺椁（v2.1.2 仅抽同格或邻近1格内未入狱戴枷的闲散恶人，杜绝跨图瞬移抢宝）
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
    // v2.1.0 乱世「属地自保」治安分流、现实三级刑罚与【洛州州狱】三层立体副本
    // =========================================================================
    isCorruptGovernor: function () {
      var gov = LS.State.getFaction("gov_luozhou");
      var leader = gov && gov.leaderId ? LS.State.findActor(gov.leaderId) : null;
      if (!leader || !leader.alive || !leader.hidden) return false;
      var h = leader.hidden;
      // v2.1.2 淘汰独立 greed，完全由底层大五（低自律+中低仁善）驱动贪酷吏治
      return (h.discipline <= 44 && h.kindness <= 52) || (h.kindness <= 34 && h.discipline <= 56);
    },
    isGreedyGovernor: function () {
      return this.isCorruptGovernor();
    },

    getJailedActors: function () {
      var s = LS.State.current;
      if (!s) return [];
      var all = [s.player].concat(s.npcs || []);
      return all.filter(function (a) {
        return a && a.alive && !!a.prison;
      });
    },
    getPrisoners: function () {
      return this.getJailedActors();
    },

    // 查询同格在场的镇守府官差（政令不出洛州城与官道兵卡；治安崩盘时巡街缩减）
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

    // 第一档微罪：衙门当堂笞杖（10~20 水火棍；可塞散碎「杖头钱」让皂隶高抬轻放）
    flogActor: function (actor, blows, reason, allowBribe) {
      if (!actor || !actor.alive) return;
      var s = LS.State.current;
      if (s && s.auditStats) s.auditStats.flogged = (s.auditStats.flogged || 0) + 1;

      var cnt = LS.State.clamp(blows || 15, 10, 30);
      var tipWen = cnt * 8;
      var bribed = false;
      if (allowBribe !== false && LS.State.getWen(actor) >= tipWen + 35) {
        // v2.1.2 取消挂机主角 100% 自动塞黑钱特殊照顾，玩家与 NPC 同按自身大五决定是否行贿皂隶
        var fProf = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(actor) : { chaosBias: 1, orderBias: 1 };
        var tipProb = LS.State.clamp(0.42 * fProf.chaosBias * (actor.attrs.con < 42 ? 1.35 : 0.95) * (1.35 - 0.35 * fProf.orderBias), 0.04, 0.88);
        var willing = Math.random() < tipProb;
        if (willing && LS.State.payWen(actor, tipWen, false)) {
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

    // 第一档微罪：街头枷号示众（2~3 日锁在原地，扣体力跌声望，极易遭仇家趁虚羞辱投毒）
    cangueActor: function (actor, days, reason) {
      if (!actor || !actor.alive) return;
      var s = LS.State.current;
      if (s && s.auditStats) s.auditStats.cangued = (s.auditStats.cangued || 0) + 1;
      var d = LS.State.clamp(days || 3, 2, 5);
      actor.travel = null;
      actor.cangue = { daysLeft: d, reason: reason || "市集滋事" };
      actor.cangueDays = d;
      actor.stamina = Math.max(10, (actor.stamina || 50) - 12);
      actor.fame = Math.max(0, (actor.fame || 0) - 8);
      LS.State.recordLife(actor, "因「" + reason + "」被套上沉重木枷当街示众 " + d + " 日", { social: -4 }, false);
      if (actor.isPlayer) {
        LS.State.addLog("combat", "【枷号示众】你因「" + reason + "」被套上三十斤官府木枷锁在街口示众 " + d + " 日（期间无法移动练武，且毫无防备易遭仇家落井下石）！");
      }
    },

    // 第三档重刑附加：刺配黥面（永久挂【黥面罪徒】，唯暗渠鬼市邪医刮骨易容可除）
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

    // 第二/三档：收押锁入 (0,0,0)【洛州州狱】、扣押兵甲入二层证物房、五人同道地面候监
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
      var bloodDebt = priorBounty >= 45 ||
        (actor.hidden && (actor.hidden.karma || 0) >= 95 && nextArrestCnt >= 2) ||
        (nextArrestCnt >= 3 && (actor.infamy || 0) >= 65 && actor.hidden && (actor.hidden.karma || 0) >= 70);
      var isDeathRow = !!options.isDeathRow || bloodDebt;

      // 1. 罚没部分随身铜钱充作衙门堂费（不动钱庄银票，留供狱中保释）
      var curCash = LS.State.getWen(actor);
      var courtFine = Math.min(curCash, Math.max(40, Math.round(curCash * 0.30)));
      if (courtFine > 0) {
        LS.State.payWen(actor, courtFine, false);
        var gov = LS.State.getFaction("gov_luozhou");
        if (gov) LS.State.addFactionWen(gov, courtFine);
      }

      // 2. 随身兵刃、护甲与违禁奇珍暂扣入「州狱二层·证物房」
      var seized = (actor.prison && Array.isArray(actor.prison.seizedItems)) ? actor.prison.seizedItems.slice() : [];
      if (actor.weaponId && actor.weaponId !== "w_dagger") {
        seized.push({
          kind: "weapon",
          id: actor.weaponId,
          name: actor.weaponName || LS.Data.getWeaponMeta(actor.weaponId).name,
          bonus: actor.weaponBonus || LS.Data.getWeaponMeta(actor.weaponId).power,
          dur: actor.weaponDur !== undefined ? actor.weaponDur : 100,
          poison: actor.weaponPoison || null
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

      // 3. 第三档极刑判定：惯犯/巨寇刺配黥面；滔天血债打入死牢候斩（10日倒计时）；实罪回接正道/官府门规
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

      // 4. 核销原有官府悬赏，坐标押赴 (0,0,0) 洛州州狱，五人同道转入地面「候监」不散队
      var clearedBounty = priorBounty;
      actor.bounty = 0;
      actor.travel = null;
      actor.cangue = null;
      actor.cangueDays = 0;
      actor.seekingLivelihood = false;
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

      // 入监「开光照」：NPC 若兜里有闲钱自动打点牢头免吃杀威棒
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
      }
      return true;
    },

    // 发还证物房剩余扣押兵甲物品（刑满、保释、二层摸回或劫狱救出时调用）
    restoreSeizedItems: function (actor, sourceLabel) {
      if (!actor || !actor.prison) return "";
      var items = actor.prison.seizedItems || [];
      var embezzled = actor.prison.embezzledNames || [];
      var restoredNames = [];
      items.forEach(function (it) {
        if (it.kind === "weapon") {
          LS.State.equipWeapon(actor, it.id, it.name, it.bonus);
          actor.weaponDur = it.dur !== undefined ? it.dur : 100;
          if (it.poison) actor.weaponPoison = it.poison;
          restoredNames.push("【" + it.name + "】");
        } else if (it.kind === "armor") {
          LS.State.equipArmor(actor, it.id, it.name, it.bonus);
          actor.armorDur = it.dur !== undefined ? it.dur : 100;
          restoredNames.push("【" + it.name + "】");
        } else if (it.kind === "item") {
          LS.State.addItem(actor, it.id, it.count || 1);
          restoredNames.push("【" + it.name + "×" + (it.count || 1) + "】");
        }
      });
      actor.prison.seizedItems = [];
      if (actor.isPlayer && embezzled.length > 0 && sourceLabel !== "二层暗摸") {
        LS.State.addLog(
          "combat",
          "【证物遭黑】清点包袱时赫然发现：" + embezzled.join("、") + " 已被贪官治下的恶牢头以“库房鼠咬损毁”为名私吞，转手流进了 (0,0,-1) 暗渠鬼市！"
        );
      }
      return restoredNames.join("、");
    },

    releaseFromPrison: function (actor, reasonStr, targetZ) {
      if (!actor || !actor.prison) return;
      var restored = (targetZ === undefined) ? this.restoreSeizedItems(actor, reasonStr) : "";
      actor.prison = null;
      actor.activeOverrideTag = "";
      actor.x = 0;
      actor.y = 0;
      actor.z = targetZ !== undefined ? targetZ : 0;
      if (actor.z === -1) {
        var darkNd = this.getSparseNode(0, 0, -1, true);
        darkNd.unlockedZ = true;
      }

      // 召集地面候监的五人同道归队重聚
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
    },

    // 核算保释赎金（剩余天数 × 100文 + 恶名附加；死牢重犯不可走寻常保释）
    calcBailCostWen: function (prisoner) {
      if (!prisoner || !prisoner.prison) return 0;
      if (prisoner.prison.executionDays) return 0;
      var gov = LS.State.getFaction("gov_luozhou");
      var taxMult = gov ? (gov.taxRateMult || 1.0) : 1.0;
      var raw = prisoner.prison.daysLeft * 105 + Math.min(2500, (prisoner.infamy || 0) * 18);
      return Math.max(300, Math.round(raw * taxMult));
    },

    bailPrisoner: function (payer, prisonerIdOrObj) {
      var prisoner = typeof prisonerIdOrObj === "string" ? LS.State.findActor(prisonerIdOrObj) : prisonerIdOrObj;
      if (!payer || !payer.alive || !prisoner || !prisoner.alive || !prisoner.prison) return false;
      if (prisoner.prison.executionDays) {
        if (payer.isPlayer) LS.State.addLog("normal", "【不准保释】【" + prisoner.name + "】身犯死罪候斩，寻常赎银绝难开释（唯有买通贪官改判或提刀劫牢）！");
        return false;
      }
      var minServe = prisoner.prison.minBailServeDays || 0;
      if ((prisoner.prison.daysServed || 0) < minServe) {
        if (payer.isPlayer) {
          LS.State.addLog("normal", "【收押禁保期】【" + prisoner.name + "】所涉实罪未满过堂定卷期（须至少关押满 " + minServe + " 日方可纳银保释，当前已押 " + (prisoner.prison.daysServed || 0) + " 日）！");
        }
        return false;
      }
      var fee = this.calcBailCostWen(prisoner);
      if (!LS.State.payWen(payer, fee, true)) {
        if (payer.isPlayer) LS.State.addLog("normal", "保释【" + prisoner.name + "】需赎刑银 " + LS.State.fmtWen(fee) + "（支持直扣钱庄银票），钱钞不足。");
        return false;
      }
      var gov = LS.State.getFaction("gov_luozhou");
      if (gov) {
        if (this.isCorruptGovernor() && gov.leaderId) {
          var gLead = LS.State.findActor(gov.leaderId);
          var cut = Math.round(fee * 0.30);
          if (gLead && gLead.alive) LS.State.addWen(gLead, cut);
          LS.State.addFactionWen(gov, fee - cut);
        } else {
          LS.State.addFactionWen(gov, fee);
        }
      }

      var isSelf = payer.id === prisoner.id;
      if (!isSelf) {
        LS.State.adjustRel(prisoner, payer, { favor: 32, grace: 38, hatred: -25 });
        LS.State.recordLife(payer, "仗义疏财花费" + LS.State.fmtWen(fee) + "自洛州州狱赎出【" + prisoner.name + "】", { kindness: 4, social: 4 }, true);
        if (payer.isPlayer || prisoner.isPlayer) {
          LS.State.addLog("important", "【探监代赎】【" + payer.name + "】赴洛州州狱缴清赎银 " + LS.State.fmtWen(fee) + "，将【" + prisoner.name + "】保释出狱（恩情大增）！");
        }
      } else if (payer.isPlayer) {
        LS.State.addLog("important", "【破财保释】你缴付赎刑银 " + LS.State.fmtWen(fee) + "（划扣现钱/钱庄银票），当场打开枷锁获释出狱！");
      }
      this.releaseFromPrison(prisoner, isSelf ? "缴纳赎银保释" : ("蒙【" + payer.name + "】代赎保释"), 0);
      return true;
    },

    // 死牢买命：倾家荡产贿赂贪官镇守使改判「死罪活免」
    bribeDeathRow: function (actor) {
      if (!actor || !actor.alive || !actor.prison || !actor.prison.executionDays) return false;
      if (!this.isCorruptGovernor()) {
        if (actor.isPlayer) LS.State.addLog("combat", "【铁面拒贿】当任洛州镇守使清正刚严，严词退回买命银票，看来唯有越狱或盼同道劫法场！");
        return false;
      }
      var price = 22000;
      if (!LS.State.payWen(actor, price, true)) {
        if (actor.isPlayer) LS.State.addLog("normal", "贪官镇守使狮子大开口索要买命银 " + LS.State.fmtWen(price) + "（支持银票），你的身家不足以买命！");
        return false;
      }
      var gov = LS.State.getFaction("gov_luozhou");
      var gLead = gov && gov.leaderId ? LS.State.findActor(gov.leaderId) : null;
      if (gLead && gLead.alive) LS.State.addWen(gLead, Math.round(price * 0.75));
      if (gov) LS.State.addFactionWen(gov, Math.round(price * 0.25));

      actor.prison.executionDays = null;
      actor.prison.daysLeft = Math.min(actor.prison.daysLeft, 8);
      LS.State.recordLife(actor, "散财22两买通洛州贪官，于死牢刀下改判死罪活免", { social: 3 }, true);
      if (actor.isPlayer) {
        LS.State.addLog("important", "【死罪活免】22 两银票暗送入镇守使后宅，师爷连夜改换卷宗将你从问斩名册勾去，改判轻徒刑余 " + actor.prison.daysLeft + " 日！");
      }
      return true;
    },

    // 孝敬牢头开光照常例钱
    payJailerBribe: function (actor) {
      if (!actor || !actor.prison) return false;
      if (actor.prison.bribedEntry) {
        if (actor.isPlayer) LS.State.addLog("normal", "你已打点过牢头，眼下号房饭食干净、无人动私刑。");
        return false;
      }
      var fee = 260;
      if (!LS.State.payWen(actor, fee, true)) {
        if (actor.isPlayer) LS.State.addLog("normal", "打点牢头常例钱需 " + LS.State.fmtWen(fee) + "，囊中羞涩。");
        return false;
      }
      actor.prison.bribedEntry = true;
      if (actor.isPlayer) {
        LS.State.addLog("normal", "【打点牢头】塞去 " + LS.State.fmtWen(fee) + " 孝敬钱，牢头满脸堆笑换上干净饭食与干草铺，免去了过堂皮肉私刑。");
      }
      return true;
    },
    bribeJailer: function (actor) {
      return this.payJailerBribe(actor);
    },

    // 狱中日常行动：吐纳排毒 / 同监吹牛结交 / 狱中黑拳切磋（支持指定狱友）
    prisonAction: function (actor, mode, targetInmateId) {
      if (!actor || !actor.alive || !actor.prison) return false;
      var inmates = this.getJailedActors().filter(function (x) { return x.id !== actor.id; });
      if (mode === "meditate" || !inmates.length) {
        LS.Combat.expelPoisonByQi(actor, !actor.isPlayer);
        return true;
      }
      var peer = targetInmateId ? LS.State.findActor(targetInmateId) : null;
      if (!peer || !peer.prison || peer.id === actor.id) peer = LS.State.pick(inmates);
      if (mode === "chat") {
        actor.stamina = Math.max(5, actor.stamina - 6);
        LS.State.gainSkill(actor, "koucai", 1);
        LS.State.adjustRel(peer, actor, { favor: 10 });
        LS.State.adjustRel(actor, peer, { favor: 8 });
        if (actor.isPlayer) {
          LS.State.addLog("normal", "【铁窗结交】隔着木栅与同监囚徒【" + peer.name + "】（因「" + peer.prison.crime + "」入狱）吹牛纵论江湖黑道门路，颇为投缘（好感+10）。");
        }
        return true;
      }
      if (mode === "spar") {
        actor.stamina = Math.max(5, actor.stamina - 14);
        var bestA = LS.Combat.getBestCombatSkill(actor);
        var bestB = LS.Combat.getBestCombatSkill(peer);
        var chk = LS.Events.rollCheck(actor, bestA.lv + actor.attrs.str * 0.4, bestB.lv + 28, "牢房黑拳");
        LS.State.gainSkill(actor, bestA.id, 1);
        if (chk.ok) {
          LS.State.adjustRel(peer, actor, { fear: 12, favor: 5 });
          if (actor.isPlayer) LS.State.addLog("combat", "【狱中黑拳】放风时与同监悍徒【" + peer.name + "】赤手较量几招，一拳将其震退，号房众囚皆服你为头领！", chk.tag);
        } else {
          actor.wounds.torso.ext = LS.State.clamp(actor.wounds.torso.ext + 6, 0, 110);
          if (actor.isPlayer) LS.State.addLog("combat", "【狱中黑拳】与同监【" + peer.name + "】窄巷拆招略逊半筹，胸肋挨了一记闷拳（外伤+6）。", chk.tag);
        }
        return true;
      }
      return false;
    },

    // 【洛州州狱】三层立体越狱小副本（一层撬镣煽动暴动 -> 二层避哨摸回证物房兵甲 -> 三层硬闯瓮城或钻 Z=-1 暗渠鬼市）
    attemptPrisonBreak: function (actor, choice) {
      if (!actor || !actor.alive || !actor.prison) return false;
      var s = LS.State.current;
      var pr = actor.prison;
      if ((actor.stamina || 0) < 18) {
        if (actor.isPlayer) LS.State.addLog("normal", "你眼下体力虚脱（需体力 ≥ 18），强行越狱必遭牢头擒获，宜先吐纳养精蓄锐。");
        return false;
      }
      if (s && s.auditStats && (pr.depth || 0) === 0) {
        s.auditStats.prisonBreakAttempts = (s.auditStats.prisonBreakAttempts || 0) + 1;
      }
      actor.stamina = Math.max(0, actor.stamina - 16);

      // 第一层：精铁脚镣与号房铁门 (depth 0 -> 1)
      if ((pr.depth || 0) === 0) {
        var otherInmates = this.getJailedActors().filter(function (x) { return x.id !== actor.id; });
        var startRiot = (choice === "riot") || (choice === "canal" && otherInmates.length > 0 && Math.random() < 0.5);
        var useBrute = choice === "force" || (!startRiot && choice !== "pick" && actor.attrs.str >= actor.skills.qiaogong.lv + 35);
        var val1 = useBrute
          ? Math.round(actor.attrs.str * 0.85 + actor.skills.huti.lv * 0.35)
          : Math.round(actor.skills.qiaogong.lv * 0.75 + actor.attrs.agi * 0.55);
        var diff1 = useBrute ? 56 : (startRiot ? 53 : 47);
        var c1 = LS.Events.rollCheck(actor, val1, diff1, useBrute ? "猛力崩断铁镣" : (startRiot ? "撬锁煽动暴动" : "铁丝暗撬号锁"));
        if (!useBrute) LS.State.gainSkill(actor, "qiaogong", 2);
        if (!c1.ok) {
          pr.daysLeft += 3;
          actor.wounds.larm.ext = LS.State.clamp(actor.wounds.larm.ext + 8, 0, 110);
          if (actor.isPlayer) LS.State.addLog("combat", "【越狱·一层受挫】撬弄铁镣声响惊动夜巡狱卒，挨了一顿水火棍锁回号房（加刑 +3 日）！", c1.tag);
          return false;
        }
        if (useBrute) {
          actor.wounds.larm.ext = LS.State.clamp(actor.wounds.larm.ext + 7, 0, 110);
          actor.wounds.rarm.ext = LS.State.clamp(actor.wounds.rarm.ext + 7, 0, 110);
        }
        pr.depth = 1;
        var riotMsg = "";
        if (otherInmates.length > 0 && startRiot) {
          pr.riotBonus = Math.min(24, 10 + otherInmates.length * 4);
          riotMsg = "你顺手砸开隔壁号房放出【" + otherInmates[0].name + "】等 " + otherInmates.length + " 名囚徒煽起大哗暴动，狱卒顿时首尾难顾（后续越狱检定 +" + pr.riotBonus + "）！";
        }
        if (actor.isPlayer) {
          LS.State.addLog("important", "【越狱·一层破锁】你" + (useBrute ? "双臂青筋暴起硬生生挣断脚镣（双臂擦伤）" : "借发簪铁丝悄然拨开精铁锁簧") + "摸出号房！" + riotMsg + "前方即是二层幽暗狱道与证物房。", c1.tag);
        }
        return true;
      }

      // 第二层：幽暗狱道与证物房摸回兵甲 (depth 1 -> 2)
      if (pr.depth === 1) {
        var val2 = Math.round(actor.skills.qinggong.lv * 0.65 + actor.attrs.wil * 0.45 + (pr.riotBonus || 0));
        var wantGear = pr.seizedItems && pr.seizedItems.length > 0 && choice !== "skip_gear";
        var diff2 = wantGear ? 58 : 48;
        var c2 = LS.Events.rollCheck(actor, val2, diff2, wantGear ? "潜越狱道并摸入证物房" : "借影潜越巡夜牢头");
        LS.State.gainSkill(actor, "qinggong", 1);
        if (!c2.ok) {
          pr.depth = 0;
          pr.riotBonus = 0;
          pr.daysLeft += 4;
          actor.wounds.torso.ext = LS.State.clamp(actor.wounds.torso.ext + 12, 0, 110);
          if (actor.isPlayer) LS.State.addLog("combat", "【越狱·二层败露】狱道转角撞上提灯牢头，哨锣齐鸣之下你被乱棍打退重锁回一层（躯干外伤+12，加刑 +4 日）！", c2.tag);
          return false;
        }
        var gearMsg = "";
        if (wantGear) {
          var gotStr = this.restoreSeizedItems(actor, "二层暗摸");
          if (gotStr) gearMsg = "，并撬开二层【证物房】木柜夺回随身 " + gotStr;
        }
        pr.depth = 2;
        if (actor.isPlayer) {
          LS.State.addLog("important", "【越狱·二层潜通】你屏息贴着潮湿石壁避开巡夜牢头" + gearMsg + "！前方已抵三层尽头：向上可硬闯【地面瓮城铁闸】，向下可凿穿水牢锈栅直钻【(0,0,-1) 城底暗渠鬼市】！", c2.tag);
        }
        return true;
      }

      // 第三层：出口抉择 —— 出口 B 凿穿水牢钻入 (0,0,-1) 暗渠鬼市 vs 出口 A 硬闯地面瓮城
      var toCanal = (choice !== "gate");
      var escaped = false;
      if (toCanal) {
        var val3 = Math.round(Math.max(actor.skills.qiaogong.lv, actor.skills.jiguan.lv) * 0.65 + actor.attrs.con * 0.55 + (pr.riotBonus || 0));
        var c3 = LS.Events.rollCheck(actor, val3, 56, "闭气凿穿水牢暗渠铁栅");
        if (c3.ok) {
          escaped = true;
        } else {
          actor.poisons.cold = LS.State.clamp((actor.poisons.cold || 0) + 8, 0, 100);
        }
      } else {
        var gov = LS.State.getFaction("gov_luozhou");
        var wardenPow = Math.max(48, Math.round((gov ? gov.power * 0.28 : 72) - (pr.riotBonus || 0)));
        var myPow = LS.Combat.calcPower(actor);
        var gChk = LS.Events.rollCheck(actor, myPow, wardenPow, "强闯瓮城击退值守狱官");
        escaped = gChk.ok;
      }

      if (!escaped) {
        pr.depth = 0;
        pr.riotBonus = 0;
        pr.daysLeft += 6;
        LS.Combat.inflictWound(actor, LS.Data.BODY_PARTS[1], 16, 10, null);
        if (actor.isPlayer && actor.alive) {
          LS.State.addLog("combat", "【破狱失利】三层" + (toCanal ? "水牢暗栅卡死难破，浊水呛肺" : "瓮城狱官长枪铁网死死封堵") + "，你力竭受创被重钉重镣锁回一层（加刑 +6 日）！");
        }
        return false;
      }

      // 破狱成功！若此前煽动过暴动，顺带放跑 1 名同监重犯共添乱世风雷
      if (pr.riotBonus > 0) {
        var coInmates = this.getJailedActors().filter(function (x) { return x.id !== actor.id && !x.isPlayer; });
        if (coInmates.length > 0) {
          var luckyCon = coInmates[0];
          luckyCon.bounty = Math.min(200, (luckyCon.bounty || 0) + 8);
          this.releaseFromPrison(luckyCon, "趁乱随众破狱脱逃", toCanal ? -1 : 0);
          LS.State.adjustRel(luckyCon, actor, { favor: 25, grace: 25 });
        }
      }

      actor.bounty = Math.min(200, (actor.bounty || 0) + 12);
      actor.infamy = (actor.infamy || 0) + 15;
      if (s && s.auditStats) s.auditStats.prisonBreaks = (s.auditStats.prisonBreaks || 0) + 1;
      var destZ = toCanal ? -1 : 0;
      LS.State.recordLife(actor, "自【洛州州狱】连破三关" + (toCanal ? "凿穿水牢潜入城底暗渠" : "杀穿瓮城") + "越狱脱身", { explore: 6, discipline: -4 }, true);
      LS.State.pushRumor("0,0", "洛州州狱昨夜铁栅被破，要犯【" + actor.name + "】" + (toCanal ? "凿通水牢钻入城底暗渠不知所踪" : "击伤狱官强闯瓮城破狱而逃") + "，镇守府已发 12 两海捕文书！", "prison");
      this.releaseFromPrison(actor, toCanal ? "凿穿水牢暗栅潜入暗渠鬼市" : "强闯瓮城杀出州狱", destZ);
      return true;
    },

    // 外人提刀劫狱 / 死牢劫法场
    raidPrison: function (raider, targetIdOrObj) {
      var prisoner = typeof targetIdOrObj === "string" ? LS.State.findActor(targetIdOrObj) : targetIdOrObj;
      if (!raider || !raider.alive || raider.prison || !prisoner || !prisoner.alive || !prisoner.prison) return false;
      if (raider.x !== 0 || raider.y !== 0 || raider.z !== 0) {
        if (raider.isPlayer) LS.State.addLog("normal", "劫牢须亲至 (0,0,0) 洛州孤城地面州狱衙门外方可动手！");
        return false;
      }
      var s = LS.State.current;
      var isExecSave = !!prisoner.prison.executionDays;
      var officers = this.getPresentCourtOfficers(0, 0, 0).filter(function (o) { return o.id !== raider.id; });
      var guardNpc = officers.length > 0 ? officers.sort(function (a, b) { return LS.Combat.calcPower(b) - LS.Combat.calcPower(a); })[0] : null;

      var raiderPow = LS.Combat.calcPower(raider);
      var teamMems = LS.State.getPartyMembers(raider, false).filter(function (m) {
        return m.alive && !m.prison && m.x === 0 && m.y === 0;
      });
      teamMems.forEach(function (m) { raiderPow += Math.round(LS.Combat.calcPower(m) * 0.42); });

      var wardenPow = guardNpc ? LS.Combat.calcPower(guardNpc) : 68;
      if (s && s.auditStats) s.auditStats.prisonRaidAttempts = (s.auditStats.prisonRaidAttempts || 0) + 1;
      var chk = LS.Events.rollCheck(raider, raiderPow, wardenPow + (isExecSave ? 12 : 4), isExecSave ? "午时劫法场" : "提刀劫州狱");
      raider.stamina = Math.max(5, raider.stamina - 22);

      if (chk.ok) {
        if (s && s.auditStats) s.auditStats.prisonRaids = (s.auditStats.prisonRaids || 0) + 1;
        raider.bounty = Math.min(200, (raider.bounty || 0) + 18);
        raider.infamy = (raider.infamy || 0) + 16;
        if (raider.factionId) {
          this.enforceSectDiscipline(raider, "公然持械强闯州狱劫夺囚犯", 3);
        }
        this.restoreSeizedItems(prisoner, "劫狱夺回");
        this.releaseFromPrison(prisoner, "获【" + raider.name + "】拔刀劫狱救出", -1);
        raider.x = 0; raider.y = 0; raider.z = -1;
        LS.State.syncPartyPosition(raider);
        LS.State.adjustRel(prisoner, raider, { favor: 48, grace: 60, hatred: -50 }, "救命恩人");
        LS.State.recordLife(raider, (isExecSave ? "午时法场刀下劫走死囚【" : "提刀强闯洛州州狱劫出【") + prisoner.name + "】遁入城底暗渠", { explore: 6, discipline: -5 }, true);
        LS.State.pushRumor("0,0", "惊天大案！【" + raider.name + "】公然拔刀强闯洛州州狱劫走囚犯【" + prisoner.name + "】遁入城底暗渠，镇守府震怒悬赏 18 两海捕！", "prison");
        if (raider.isPlayer || prisoner.isPlayer) {
          LS.State.addLog("important", "【拔刀劫狱】【" + raider.name + "】杀散值守狱兵劈开精铁牢门，救出【" + prisoner.name + "】并夺回证物房兵甲，一道钻入 (0,0,-1) 城底暗渠鬼市脱身！", chk.tag);
        }
        return true;
      } else {
        LS.Combat.inflictWound(raider, LS.Data.BODY_PARTS[1], 22, 12, null);
        if (raider.alive) {
          if (raider.isPlayer) LS.State.addLog("combat", "【劫狱失手】镇守府铁甲卫兵四面合围，你力战不支被长枪拍翻，反遭一并锁入洛州州狱！", chk.tag);
          this.arrestActor(raider, 20, "公然持械劫夺州狱", { forceTattoo: true, noInstantBail: true });
        }
        return false;
      }
    },

    // 候监同道自主捞人推演（凑钱保释优先；死牢或无钱时高义气同道提刀劫牢）
    tryCompanionRescueLeader: function (companion, leader) {
      if (!companion || !companion.alive || companion.prison || !leader || !leader.prison) return false;
      var rel = LS.State.getRel(companion, leader.id, leader.name);
      var loyal = (rel.favor || 0) >= 45 || (rel.grace || 0) >= 25 || /亲子|义子|伴侣|师徒|义亲/.test(rel.title || "");
      if (!loyal) return false;

      if (!leader.prison.executionDays) {
        var fee = this.calcBailCostWen(leader);
        if (LS.State.getTotalWen(companion) >= fee + 200) {
          return this.bailPrisoner(companion, leader);
        }
        if (leader.isPlayer && (leader.bankWen || 0) >= fee && Math.random() < 0.35) {
          return this.bailPrisoner(leader, leader);
        }
      }
      if ((leader.prison.executionDays && leader.prison.executionDays <= 6) ||
          (companion.hidden.kindness >= 50 && companion.hidden.discipline <= 52 && LS.Combat.calcPower(companion) >= 72 && Math.random() < 0.22)) {
        return this.raidPrison(companion, leader.id);
      }
      return false;
    },

    // 狱中挂机自决 AI（玩家未暂停挂机与后台囚犯共用；后台囚犯每日由 tickPunishmentsDaily 推进）
    runPrisonAiStep: function (actor) {
      if (!actor || !actor.alive || !actor.prison) return;
      var pr = actor.prison;
      var pProf = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(actor) : {
        orderBias: 1, chaosBias: 1, expBias: 1
      };

      // 1. 死牢自救优先级最高：买命 -> 越狱
      if (pr.executionDays) {
        if (this.isCorruptGovernor() && LS.State.getTotalWen(actor) >= 22000) {
          this.bribeDeathRow(actor);
          return;
        }
        if ((actor.stamina || 0) >= 22) {
          this.attemptPrisonBreak(actor, "canal");
          return;
        }
        this.prisonAction(actor, "meditate");
        return;
      }

      // 1B. 已撬开一层/二层越狱途中者：只要体力够即一鼓作气继续破关，不半途停下闲聊
      if ((pr.depth || 0) > 0 && (actor.stamina || 0) >= 22) {
        this.attemptPrisonBreak(actor, "canal");
        return;
      }

      // 2. 已过禁保窗口且余钱充裕、性情求稳者破财保释
      var minServe = pr.minBailServeDays || 0;
      var bailFee = this.calcBailCostWen(actor);
      if (!actor.isPlayer && (pr.daysServed || 0) >= minServe && LS.State.getTotalWen(actor) >= bailFee * 2.2 && pr.daysLeft >= 4) {
        var bailProb = LS.State.clamp(0.45 * pProf.orderBias, 0.10, 0.85);
        if (Math.random() < bailProb && this.bailPrisoner(actor, actor)) {
          return;
        }
      }

      // 3. 按大五连续概率（低自律+高探索+剩余刑期/证物被黑风险）尝试撬锁越狱
      if (pr.daysLeft >= 4 && (actor.stamina || 0) >= 38) {
        var gearUrgency = (this.isCorruptGovernor() && pr.seizedItems && pr.seizedItems.length > 0) ? 1.45 : 1.0;
        var breakProb = LS.State.clamp(0.09 * pProf.chaosBias * pProf.expBias * gearUrgency * (actor.isPlayer ? 0.75 : 1.0), 0.015, 0.42);
        if (Math.random() < breakProb) {
          this.attemptPrisonBreak(actor, "canal");
          return;
        }
      }

      // 4. 安分吐纳逼毒或与同监犯人切磋结交
      if (LS.State.totalPoisons(actor) >= 8 || LS.State.totalWounds(actor).sum >= 18 || (actor.stamina || 0) < 42) {
        this.prisonAction(actor, "meditate");
      } else {
        this.prisonAction(actor, Math.random() < 0.5 ? "chat" : "spar");
      }
    },

    // 每日推进全图枷号期满、州狱刑期、死牢午时问斩及贪官治下二层证物房私吞流拍
    tickPunishmentsDaily: function () {
      var self = this;
      var s = LS.State.current;
      if (!s) return;
      var corruptGov = this.isCorruptGovernor();
      var gov = LS.State.getFaction("gov_luozhou");
      var govLeader = gov && gov.leaderId ? LS.State.findActor(gov.leaderId) : null;
      var allActors = [s.player].concat(s.npcs || []);

      allActors.forEach(function (a) {
        if (!a || !a.alive) return;

        // 1. 街头枷号示众倒计时
        if (a.cangue || (a.cangueDays || 0) > 0) {
          var leftC = a.cangue ? a.cangue.daysLeft : a.cangueDays;
          leftC -= 1;
          a.stamina = Math.max(8, (a.stamina || 30) - 6);
          if (leftC <= 0) {
            a.cangue = null;
            a.cangueDays = 0;
            a.activeOverrideTag = "";
            if (a.isPlayer) LS.State.addLog("normal", "【枷号期满】巡检差役卸去你项上木枷将你驱散，脖子肩膀酸肿不堪，总算重获行动自由。");
          } else {
            if (a.cangue) a.cangue.daysLeft = leftC;
            a.cangueDays = leftC;
          }
          return;
        }

        // 2. 洛州州狱每日推进
        if (!a.prison) return;
        var pr = a.prison;
        pr.daysServed = (pr.daysServed || 0) + 1;

        // 2A. 贪酷镇守使治下：未塞常例钱偶遭私刑夹棍；关押逾 5 日后恶牢头概率私吞二层证物房名兵/秘籍流拍 (0,0,-1) 暗渠鬼市！
        if (corruptGov) {
          if (!pr.bribedEntry && Math.random() < 0.10) {
            a.wounds.larm.ext = LS.State.clamp(a.wounds.larm.ext + 6, 0, 110);
            a.wounds.rarm.ext = LS.State.clamp(a.wounds.rarm.ext + 6, 0, 110);
            if (a.isPlayer) LS.State.addLog("combat", "【狱中私刑】你未给牢头塞常例孝敬，恶牢头借故过堂给你上了半柱香夹棍（双臂受创）！");
          }

          if (pr.daysServed >= 4 && Math.random() < 0.24) {
            var valuableIdx = -1;
            for (var si = 0; si < (pr.seizedItems || []).length; si++) {
              var sit = pr.seizedItems[si];
              if ((sit.kind === "weapon" && (sit.bonus || 0) >= 10) ||
                  (sit.kind === "armor" && (sit.bonus || 0) >= 9) ||
                  sit.kind === "manual_copy") {
                valuableIdx = si;
                break;
              }
            }
            if (valuableIdx !== -1) {
              var stolen = pr.seizedItems.splice(valuableIdx, 1)[0];
              pr.embezzledNames = pr.embezzledNames || [];
              pr.embezzledNames.push("【" + stolen.name + "】");
              if (s.auditStats) s.auditStats.embezzled = (s.auditStats.embezzled || 0) + 1;

              var lotKind = stolen.kind === "manual_copy" ? "manual" : stolen.kind;
              var basePrice = lotKind === "weapon"
                ? Math.max(LS.Data.getWeaponMeta(stolen.id).price, (stolen.bonus || 10) * 700)
                : (lotKind === "armor" ? Math.max(LS.Data.getArmorMeta(stolen.id).price, (stolen.bonus || 9) * 650) : (stolen.price || 16000));
              var startW = Math.max(1200, Math.round(basePrice * 0.60));
              var blackLot = {
                id: "lot_jail_" + s.tick + "_" + LS.State.randInt(10, 99),
                kind: lotKind,
                refId: stolen.id,
                bonus: stolen.bonus,
                customName: stolen.name,
                isBlackOnly: true,
                name: "赃流出狱【" + stolen.name + (stolen.bonus ? ("(+" + stolen.bonus + ")") : "") + "】",
                originDesc: "洛州州狱证物房恶牢头私吞在押囚徒【" + a.name + "】之扣押宝物",
                startWen: startW,
                bidWen: startW,
                stepWen: Math.max(300, Math.round(startW * 0.15)),
                bidderId: null,
                bidderName: "暂无举牌",
                sellerId: govLeader ? govLeader.id : null,
                sellerName: "州狱暗桩"
              };
              if (!Array.isArray(s.seizedMarketPool)) s.seizedMarketPool = [];
              if (s.auction && s.auction.isBlack && s.auction.lots.length < 6) {
                s.auction.lots.unshift(blackLot);
              } else {
                s.seizedMarketPool.unshift(blackLot);
              }
              if (govLeader && govLeader.alive) {
                LS.State.adjustRel(a, govLeader, { hatred: 72, favor: -65 }, "夺宝贪官");
              }
              LS.State.pushRumor("0,0", "听闻在押【" + a.name + "】扣在州狱证物房的【" + stolen.name + "】被贪官牢头私吞，已悄悄流进了 (0,0,-1) 城底暗渠鬼市暗拍！", "embezzle");
              if (a.isPlayer && LS.Events && LS.Events.pushUrgent) {
                LS.Events.pushUrgent({
                  type: "evidence_embezzled",
                  itemName: stolen.name,
                  npcId: govLeader ? govLeader.id : null,
                  title: "【证物遭贪墨】你扣在证物房的【" + stolen.name + "】被恶牢头黑入暗渠鬼市！",
                  desc: "贪酷镇守使治下吏治败坏，牢头已将你的【" + stolen.name + "】谎报损毁并偷送进 (0,0,-1) 城底鬼市暗拍！出狱或越狱钻入暗渠后可赶去竞拍赎回，亦可记下这笔血账日后寻贪官算账！",
                  options: ["切齿记下死仇，筹谋越狱钻暗渠追宝", "隐忍记账，待出狱后连本带利讨回"]
                });
              }
            }
          }
        }

        // 2B. 死牢午时问斩倒计时
        if (pr.executionDays !== null && pr.executionDays !== undefined) {
          pr.executionDays -= 1;
          if (pr.executionDays <= 0) {
            if (s.auditStats) s.auditStats.executed = (s.auditStats.executed || 0) + 1;
            var allKin = ([s.player].concat(s.npcs || [])).filter(function (k) {
              if (!k || !k.alive || k.id === a.id) return false;
              var r = a.relLedger && a.relLedger[k.id];
              return k.birthParentId === a.id || k.adoptedById === a.id || (r && /亲子|义子|伴侣|义亲/.test(r.title || ""));
            });
            if (govLeader && govLeader.alive) {
              allKin.forEach(function (k) {
                LS.State.adjustRel(k, govLeader, { hatred: 88, favor: -80 }, "监斩杀亲仇人");
              });
            }
            LS.State.pushRumor("0,0", "午时三刻炮响，死牢重犯【" + a.name + "】于洛州西市口问斩伏法！", "prison");
            if (LS.Industry && LS.Industry.confiscateOrTransferEstates) {
              LS.Industry.confiscateOrTransferEstates(a, null, "犯死罪问斩抄没");
            }
            LS.State.killActor(a, "打入洛州死牢期满，于西市口午时三刻问斩弃市", govLeader || null);
            return;
          }
        }

        // 2C. 后台在押囚犯每日推进一次狱中 AI（摆脱 4 日轮询卡死三层越狱），以及候监同道尝试捞人
        if (!a.isPlayer && a.alive && a.prison) {
          a._ranPrisonAiTick = s.tick;
          self.runPrisonAiStep(a);
          if (!a.alive || !a.prison) return;
          if (a.partyMembers && a.partyMembers.length > 0) {
            var waiters = LS.State.getPartyMembers(a, false);
            for (var wi = 0; wi < waiters.length; wi++) {
              if (waiters[wi] && waiters[wi].alive && !waiters[wi].prison && Math.random() < 0.45) {
                if (self.tryCompanionRescueLeader(waiters[wi], a)) break;
              }
            }
            if (!a.alive || !a.prison) return;
          }
        }

        // 2D. 普通徒刑期满开释
        pr.daysLeft -= 1;
        if (pr.daysLeft <= 0 && !pr.executionDays) {
          self.releaseFromPrison(a, "熬满刑期开释", 0);
        }
      });
    },

    // =========================================================================
    // 乱世「属地自保，谁的地盘谁管」即时反制总入口
    // crimeType: 'theft' | 'poison' | 'scheme_spar' | 'robbery' | 'bounty_hunt'
    // =========================================================================
    handleCrimeExposed: function (offender, victim, crimeType, reasonStr) {
      if (!offender || !offender.alive) return false;
      var x = offender.x, y = offender.y, z = offender.z;
      var isMinorCrime = (crimeType === "theft" && (offender.bounty || 0) < 10);

      // 场景 1：洛州孤城地面 (0,0,0) 及官道设卡点 —— 镇守府官差在场方归官府管
      var officers = this.getPresentCourtOfficers(x, y, z).filter(function (o) {
        return o.id !== offender.id && o.partyLeaderId !== offender.id;
      });
      if (officers.length > 0) {
        officers.sort(function (a, b) { return b.rankLv - a.rankLv || LS.Combat.calcPower(b) - LS.Combat.calcPower(a); });
        var leadOfficer = officers[0];
        var offPow = LS.Combat.calcPower(offender);
        var patrolPow = LS.Combat.calcPower(leadOfficer) + Math.min(36, (officers.length - 1) * 14);
        var offProf = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(offender) : { chaosBias: 1 };
        var copProf = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(leadOfficer) : { goodBias: 1, orderBias: 1, chaosBias: 1, greedBias: 1 };

        // 官差也是惜命活人：八品白役/队正撞见碾压级煞星，低头装没看见
        if (leadOfficer.rankLv <= 1 && offPow > patrolPow * 1.32) {
          if (offender.isPlayer || (victim && victim.isPlayer)) {
            LS.State.addLog("normal", "【衙役怯战】街角巡街差役【" + leadOfficer.name + "】瞥见【" + offender.name + "】煞气惊人战力悬殊，竟按住刀柄低头装作未见！");
          }
        } else {
          // v2.1.1_2 街头行贿受贿改走连续概率（吃官差贪欲/低自律与罪犯心性，不再硬切）
          var streetBribe = isMinorCrime ? 220 : 850;
          if ((offender.bounty || 0) < 30 && LS.State.getWen(offender) >= streetBribe + 80) {
            var bribeProb = LS.State.clamp(0.14 * copProf.greedBias * copProf.chaosBias * (offender.isPlayer ? 1.0 : (0.55 + 0.45 * offProf.chaosBias)), 0.02, 0.55);
            if (Math.random() < bribeProb) {
              LS.State.payWen(offender, streetBribe, false);
              LS.State.addWen(leadOfficer, streetBribe);
              if (offender.isPlayer) {
                LS.State.addLog("important", "【塞钱消灾】巡捕【" + leadOfficer.name + "】上前拿问「" + reasonStr + "」，你眼疾手快往其袖中塞入 " + LS.State.fmtWen(streetBribe) + " 黑钱，对方咳嗽一声挥手放行！");
              }
              return true;
            }
          }

          var capRes = LS.Combat.resolveDuel(leadOfficer, offender, false, !offender.isPlayer && !leadOfficer.isPlayer, {
            subduingCapture: true,
            skipDefenderCheck: true
          });
          if (capRes.win && offender.alive) {
            if (isMinorCrime) {
              // v2.1.1_2 微罪三档刑罚改走概率权重抽签（罚铜私了 / 当堂笞杖 / 街头枷号 / 押入州狱）
              var priorMult = 1 + Math.min(2.0, ((offender.infamy || 0) / 35) + ((offender.bounty || 0) / 10));
              var punPool = [
                { act: "flog", w: 34 * copProf.orderBias * priorMult },
                { act: "cangue", w: 22 * (0.6 + 0.5 * copProf.orderBias) * priorMult },
                { act: "jail", w: 12 * priorMult * (LS.State.getWen(victim || offender) >= 3500 ? 1.8 : 0.85) }
              ];
              if (victim && victim.alive && LS.State.getWen(offender) >= 150) {
                punPool.push({ act: "fine", w: 24 * copProf.goodBias * (1 / Math.max(1, priorMult * 0.7)) });
              }
              var pickedPun = (LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(punPool) : punPool[0];
              if (pickedPun && pickedPun.act === "fine" && LS.State.payWen(offender, 150, false)) {
                LS.State.addWen(victim, 120);
                if (offender.isPlayer || victim.isPlayer) {
                  LS.State.addLog("normal", "【罚铜薄惩】巡街官差【" + leadOfficer.name + "】拿下【" + offender.name + "】，当街罚铜 150文 赔予苦主并训斥驱散。");
                }
              } else if (pickedPun && pickedPun.act === "cangue") {
                this.cangueActor(offender, LS.State.randInt(2, 4), reasonStr);
              } else if (pickedPun && pickedPun.act === "jail") {
                this.arrestActor(offender, LS.State.randInt(6, 12), reasonStr, {});
              } else {
                this.flogActor(offender, LS.State.randInt(12, 20), reasonStr, true);
              }
            } else {
              // 第二/三档实罪：活捉锁入【洛州州狱】（重犯按概率附加刺配黥面）
              var sentence = crimeType === "poison" ? LS.State.randInt(12, 18) : LS.State.randInt(8, 15);
              sentence += Math.min(30, offender.bounty || 0);
              var tattooChance = LS.State.clamp(((offender.bounty || 0) - 8) * 0.025 + ((offender.infamy || 0) - 30) * 0.008, 0, 0.75);
              this.arrestActor(offender, sentence, reasonStr, {
                isDeathRow: (offender.bounty || 0) >= 65,
                tattoo: tattooChance > 0 && Math.random() < tattooChance
              });
            }
            return true;
          } else if (offender.alive) {
            offender.bounty = Math.min(200, (offender.bounty || 0) + 8);
            if (offender.isPlayer) LS.State.addLog("combat", "【拒捕脱身】你击退上前拿人的官差【" + leadOfficer.name + "】夺路而逃（海捕悬赏 +8 两）！");
            return false;
          }
        }
      }

      // 场景 2：五大江湖势力驻地 —— 官府不越界，全归驻地门人按自家正邪家法处置
      var hereFac = this.getFactionAt(x, y, z);
      if (hereFac && hereFac.line === "jianghu") {
        if (offender.factionId === hereFac.id && hereFac.righteous) {
          this.enforceSectDiscipline(offender, reasonStr, isMinorCrime ? 1 : 2);
          return true;
        }
        var s = LS.State.current;
        var sectGuards = s ? ([s.player].concat(s.npcs || [])).filter(function (m) {
          return m && m.alive && !m.prison && m.id !== offender.id && m.factionId === hereFac.id &&
            m.x === x && m.y === y && m.z === z;
        }) : [];
        if (sectGuards.length > 0) {
          sectGuards.sort(function (a, b) { return LS.Combat.calcPower(b) - LS.Combat.calcPower(a); });
          var enforcer = sectGuards[0];
          var sRes = LS.Combat.resolveDuel(enforcer, offender, false, !offender.isPlayer && !enforcer.isPlayer, {
            subduingCapture: true,
            skipDefenderCheck: true
          });
          if (sRes.win && offender.alive) {
            if (hereFac.righteous) {
              offender.wounds.rarm.ext = LS.State.clamp(offender.wounds.rarm.ext + 14, 0, 110);
              offender.x = LS.State.clamp(x + (x >= 0 ? -1 : 1), -6, 6);
              offender.z = 0;
              LS.State.syncPartyPosition(offender);
              if (offender.isPlayer || (victim && victim.isPlayer)) {
                LS.State.addLog("combat", "【护山家法】【" + hereFac.name + "】值守门人【" + enforcer.name + "】出手拿下闹事的【" + offender.name + "】，重责戒尺后轰下山门！");
              }
            } else {
              // 邪派黑道规矩：三刀六洞放血 + 搜刮钱袋轰走
              offender.wounds.torso.ext = LS.State.clamp(offender.wounds.torso.ext + 20, 0, 115);
              offender.poisons.blood = LS.State.clamp((offender.poisons.blood || 0) + 8, 0, 100);
              var strip = Math.round(LS.State.getWen(offender) * 0.55);
              if (strip > 0) {
                LS.State.payWen(offender, strip, false);
                LS.State.addFactionWen(hereFac, strip);
              }
              if (offender.isPlayer || (victim && victim.isPlayer)) {
                LS.State.addLog("combat", "【黑道帮规】敢在【" + hereFac.name + "】分舵撒野！【" + enforcer.name + "】带帮众将【" + offender.name + "】按倒捅了三刀六洞，搜走铜钱 " + LS.State.fmtWen(strip) + " 扔出堂口！");
              }
            }
            return true;
          }
        }
      }

      // 场景 3：外围市集（朔风边集/南津盐渡/万金商镇/赤砂漕渡）与荒野暗渠 —— 无官军常驻，全靠店铺护院与苦主拳头自保！
      if (!victim || !victim.alive) return false;
      var defender = victim;
      var guardTag = "";
      if (z === 0 && LS.Industry && LS.Industry.getActiveShopDefendersAt) {
        var shopGuards = LS.Industry.getActiveShopDefendersAt(x, y, 0).filter(function (g) {
          return g.id !== offender.id && (g.id === victim.id || victim.estates.length > 0 || victim.jobSlotId || Math.random() < 0.45);
        });
        shopGuards.sort(function (a, b) { return LS.Combat.calcPower(b) - LS.Combat.calcPower(a); });
        if (shopGuards.length > 0 && LS.Combat.calcPower(shopGuards[0]) > LS.Combat.calcPower(victim)) {
          defender = shopGuards[0];
          if (defender.id !== victim.id) guardTag = "铺面护院【" + defender.name + "】提刃护场，";
        }
      }

      if (LS.Combat.calcPower(defender) < LS.Combat.calcPower(offender) * 0.72) {
        // 苦主拳头不够硬又无护院侠客撑腰：只能忍气吞声认栽，记入死仇账本留待日后买凶报复
        LS.State.adjustRel(victim, offender, { hatred: 55, fear: 22, favor: -50 }, "欺门恶霸");
        if (offender.isPlayer) {
          LS.State.addLog("combat", "【恃强横行】" + victim.name + "察觉你恶行却慑于你凶威不敢动手，只死死攥拳将这笔深仇记在心底！");
        } else if (victim.isPlayer) {
          LS.State.addLog("combat", "【势弱认栽】此地无官差驻防，【" + offender.name + "】战力强横有恃无恐，你权衡利害只得暂咽恶气记入仇账！");
        }
        return false;
      }

      var selfRes = LS.Combat.resolveDuel(defender, offender, false, !offender.isPlayer && !defender.isPlayer && !victim.isPlayer, {
        subduingCapture: true,
        skipDefenderCheck: true
      });
      if (selfRes.win && offender.alive) {
        offender.wounds.rleg.ext = LS.State.clamp(offender.wounds.rleg.ext + 16, 0, 115);
        var comp = Math.min(LS.State.getWen(offender), LS.State.randInt(120, 550));
        if (comp > 0) {
          LS.State.payWen(offender, comp, false);
          LS.State.addWen(victim, comp);
        }
        if (offender.isPlayer || victim.isPlayer || defender.isPlayer) {
          LS.State.addLog(
            "combat",
            "【属地自保·私刑教训】" + guardTag + "【" + defender.name + "】当场打翻犯事的【" + offender.name + "】，挑伤腿筋并逼赔汤药钱 " + LS.State.fmtWen(comp) + "！"
          );
        }
        return true;
      }
      return false;
    }
  });
})(window.LS = window.LS || {});
