(function (LS) {
  "use strict";

  LS.Events = LS.Events || {};

  LS.extend(LS.Events, {
    // =========================================================================
    // 1. 急报箱（非阻塞抉择：最多5条，30日有效期，到期按5条人格暗数自动拍板）
    // =========================================================================
    pushUrgent: function (item) {
      var s = LS.State.current;
      if (!s || !s.player.alive) return;
      if (s.urgentBox.length >= 5) return;
      for (var i = 0; i < s.urgentBox.length; i++) {
        if (s.urgentBox[i].type === item.type) return;
      }
      item.id = "urg_" + s.tick + "_" + LS.State.randInt(100, 999);
      item.expireTick = s.tick + 30;
      s.urgentBox.push(item);

      LS.State.addLog("important", "【江湖急报】收到一封待决急报：「" + item.title + "」（可点右上角急报箱拍板，逾期将按你心性自行决断）。");
      if (s.autoPauseUrgent && LS.World) {
        LS.World.setSpeed(0);
      }
    },

    pickAutoOptionByPersonality: function (player, urg) {
      var h = player.hidden;
      var totalW = LS.State.getTotalWen(player);
      if (urg.type === "nemesis_hunt") {
        return (h.kindness <= 35 || h.discipline >= 65) ? 0 : (totalW >= 3000 && h.social >= 55 ? 1 : 2);
      }
      if (urg.type === "faction_invite") {
        return h.social >= 48 ? 0 : 1;
      }
      if (urg.type === "secret_map") {
        return (totalW >= 2500 && h.explore >= 45) ? 0 : 1;
      }
      if (urg.type === "sworn_offer") {
        return (h.social >= 45 && h.kindness >= 40) ? 0 : 1;
      }
      if (urg.type === "dying_elder") {
        return h.kindness >= 58 ? 0 : (h.kindness <= 28 ? 2 : 1);
      }
      if (urg.type === "orphan_aftermath") {
        return h.kindness >= 52 ? 0 : (h.kindness >= 30 && totalW >= 800 ? 1 : 2);
      }
      if (urg.type === "orphan_truth") {
        return h.kindness >= 55 ? 0 : 1;
      }
      if (urg.type === "npc_extort") {
        return (LS.State.getWen(player) >= (urg.fee || 500) && h.discipline < 60 && h.kindness >= 40) ? 1 : 0;
      }
      if (urg.type === "npc_peddle") {
        return (totalW >= urg.price && h.explore >= 45) ? 0 : 1;
      }
      if (urg.type === "auction_ambush") {
        return (h.discipline >= 55 || h.kindness <= 38) ? 0 : 1;
      }
      if (urg.type === "player_jailed") {
        return (LS.State.getTotalWen(player) >= (urg.fee || 200) * 2 && h.discipline >= 38) ? 0 : 1;
      }
      if (urg.type === "evidence_embezzled") {
        return h.discipline <= 45 ? 0 : 1;
      }
      if (urg.type === "scheme_detected") {
        return (h.discipline >= 55 || h.kindness <= 35) ? 0 : 1;
      }
      return 0;
    },

    resolveUrgent: function (urgentId, optIdx, isAuto) {
      var s = LS.State.current;
      var p = s.player;
      if (!s || !p || !p.alive) return;
      var idx = -1;
      for (var i = 0; i < s.urgentBox.length; i++) {
        if (s.urgentBox[i].id === urgentId) { idx = i; break; }
      }
      if (idx === -1) return;
      var urg = s.urgentBox.splice(idx, 1)[0];
      var prefix = isAuto ? "【急报逾期·心性自决】" : "【急报拍板】";
      var target = urg.npcId ? LS.State.findActor(urg.npcId) : null;

      if (urg.type === "nemesis_hunt") {
        if (optIdx === 0 && target && target.alive) {
          LS.State.addLog("combat", prefix + "面对仇家【" + target.name + "】堵门叫阵，你拔刃迎战！");
          LS.Combat.resolveDuel(p, target, true);
        } else if (optIdx === 1 && target && target.alive && LS.State.payWen(p, 3000, true)) {
          LS.State.addWen(target, 3000);
          LS.State.adjustRel(target, p, { hatred: -30, favor: 10 });
          LS.State.recordLife(p, "破财3两纹银与仇家【" + target.name + "】暂缓干戈", { social: 3, sensitivity: -2 }, false);
          LS.State.addLog("important", prefix + "你奉上 3 两赔礼周旋，【" + target.name + "】冷哼一声暂且罢手。");
        } else {
          var chk = this.rollCheck(p, p.skills.qinggong.lv + p.attrs.agi * 0.4, 58, "轻功遁走");
          if (chk.ok) {
            p.x = LS.State.clamp(p.x + LS.State.pick([-1, 1]), -6, 6);
            LS.State.addLog("normal", prefix + "你施展身法甩开仇家耳目，遁往邻近区域。", chk.tag);
          } else if (target && target.alive) {
            LS.State.addLog("combat", prefix + "你想抽身退避却被【" + target.name + "】截断退路，被迫死战！", chk.tag);
            LS.Combat.resolveDuel(target, p, true);
          }
        }
      } else if (urg.type === "faction_invite") {
        var fac = LS.State.getFaction(urg.factionId);
        if (optIdx === 0 && fac) {
          LS.World.joinFaction(p, fac.id);
          LS.State.addWen(p, 2000);
          p.merit += 20;
          LS.State.addLog("important", prefix + "你应允招揽加入【" + fac.name + "】，获安家费 2 两与初功 20 点。");
        } else {
          LS.State.recordLife(p, "婉拒【" + (fac ? fac.name : "大派") + "】招揽，坚守自在之身", { explore: 3, social: -2 }, false);
          LS.State.addLog("normal", prefix + "你婉拒了势力招揽，继续逍遥乱世。");
        }
      } else if (urg.type === "secret_map") {
        if (optIdx === 0 && LS.State.payWen(p, 2500, true)) {
          var rx = urg.tx, ry = urg.ty, rz = urg.tz;
          var nd = LS.World.getSparseNode(rx, ry, rz, true);
          nd.unlockedZ = true;
          var rMeta = rz < 0 ? LS.Data.RESOURCES[2] : LS.Data.RESOURCES[1];
          nd.resource = { id: rMeta.id, name: rMeta.name, item: rMeta.item, skill: rMeta.skill, stock: LS.State.randInt(5, 9) };
          LS.State.addLog("important", prefix + "你斥资 2两500文 买下羊皮残图，锁定 (" + rx + "," + ry + "," + rz + ") 藏有【" + rMeta.name + "】！");
        } else {
          LS.State.addLog("normal", prefix + "你置之一笑，未买那来路不明的残图。");
        }
      } else if (urg.type === "sworn_offer") {
        if (optIdx === 0 && target && target.alive) {
          LS.State.adjustRel(p, target, { favor: 25, grace: 15 }, "义亲");
          LS.State.adjustRel(target, p, { favor: 25, grace: 15 }, "义亲");
          LS.State.recordLife(p, "与【" + target.name + "】斩鸡头烧黄纸结为异姓生死义亲", { social: 6, kindness: 4 }, true);
          LS.State.addLog("important", prefix + "你与【" + target.name + "】撮土为香义结金兰，今后乱世守望相助！");
        } else {
          LS.State.addLog("normal", prefix + "你淡然推辞了结拜之议。");
        }
      } else if (urg.type === "dying_elder") {
        if (optIdx === 0 && (p.bag.neidan > 0 || p.skills.yishu.lv >= 45)) {
          if (p.bag.neidan > 0) LS.State.consumeItem(p, "neidan", 1);
          var m = LS.State.pick(LS.Data.MANUALS);
          var lr = LS.State.learnManual(p, m, false);
          p.fame += 18;
          LS.State.recordLife(p, "救治垂死前辈，获赠全本《" + lr.label + "》", { kindness: 8, karma: -8 }, true);
          LS.State.addLog("important", prefix + "你竭力施救垂死老者，对方感念大恩，临别赠你《" + lr.label + "》！");
        } else if (optIdx === 2) {
          var gainW = LS.State.randInt(2500, 6800);
          LS.State.addWen(p, gainW);
          p.infamy += 14;
          var m2 = LS.State.pick(LS.Data.MANUALS);
          var lr2 = LS.State.learnManual(p, m2, true);
          LS.State.recordLife(p, "趁人之危结果重伤老者，夺钱" + LS.State.fmtWen(gainW) + "与《" + lr2.label + "》", { kindness: -12, karma: 16 }, true);
          LS.State.addLog("combat", prefix + "你心横手辣趁火打劫，夺得 " + LS.State.fmtWen(gainW) + " 及血迹斑斑的《" + lr2.label + "》！");
        } else {
          LS.State.addLog("normal", prefix + "乱世凶险莫测，你未敢轻举妄动，悄然绕道离去。");
        }
      } else if (urg.type === "orphan_aftermath") {
        if (optIdx === 0) {
          s.npcSeq = (s.npcSeq || 450) + 1;
          var orphan = LS.State.createActor("npc_" + s.npcSeq, urg.childAge || 6, false, "child");
          var pSurname = (urg.parentName || "").charAt(0);
          if (pSurname) orphan.name = pSurname + orphan.name.slice(1);
          orphan.x = p.x; orphan.y = p.y; orphan.z = p.z;
          orphan.factionId = p.factionId || null;
          orphan.rankLv = p.factionId ? 0 : -1;
          orphan.rank = "义子";
          orphan.roleTag = "膝下养子";
          orphan.birthParentId = urg.parentId || null;
          orphan.birthParentName = urg.parentName || "亡故武人";
          orphan.secretKillerId = p.id;
          orphan.adoptedById = p.id;
          orphan.truthRevealed = false;
          if ((urg.childAge || 6) <= 5) {
            LS.State.adjustRel(orphan, p, { favor: 45, grace: 40 }, "义父");
          } else {
            LS.State.adjustRel(orphan, p, { favor: 8, grace: 18, hatred: 34, fear: 32 }, "义父");
          }
          LS.State.adjustRel(p, orphan, { favor: 30 }, "义子");
          LS.State.recordLife(orphan, "家门喋血后为【" + p.name + "】收于膝下抚养", null, true);
          LS.State.recordLife(p, "斩杀【" + orphan.birthParentName + "】后一念不忍，将其 " + orphan.age + " 岁遗孤【" + orphan.name + "】隐瞒身世收为义子", { kindness: 5, sensitivity: 3 }, true);
          s.npcs.push(orphan);
          LS.State.joinParty(p, orphan, "义子", 0);
          LS.State.addLog("important", prefix + "你拭去兵刃血迹，将这名 " + orphan.age + " 岁稚童揽入怀中隐瞒身世收为义子，取名/留名【" + orphan.name + "】带入同道队伍抚养。");
        } else if (optIdx === 1 && LS.State.payWen(p, 800, true)) {
          LS.State.recordLife(p, "留钱800文将【" + urg.parentName + "】遗孤托付古寺抚养", { kindness: 4, karma: -4 }, false);
          LS.State.addLog("normal", prefix + "你留下 800 文香油钱，将孩童托付给附近寺庙僧侣照看，转身隐入风尘。");
        } else {
          LS.State.recordLife(p, "对【" + urg.parentName + "】遗孤漠然置之，拂袖离去", { kindness: -4 }, false);
          LS.State.addLog("normal", prefix + "乱世人命如草芥，你未再多看那孩童一眼，收刀漠然离去。");
        }
      } else if (urg.type === "orphan_truth" && target && target.alive) {
        var oRel = LS.State.getRel(target, p.id, p.name);
        if (optIdx === 0) {
          if (oRel.grace + oRel.favor >= oRel.hatred + 25 && target.hidden.kindness >= 38) {
            LS.State.adjustRel(target, p, { hatred: -40, grace: 15, favor: 10 }, "义父");
            LS.State.recordLife(target, "知晓生父【" + target.birthParentName + "】死因真相，痛哭一场后念及多年养育大恩，放下了对【" + p.name + "】的仇怨", { kindness: 6, sensitivity: -6 }, true);
            LS.State.addLog("important", prefix + "你坦然闭目受戮，【" + target.name + "】颤抖举刀良久，终究掷刀跪地痛哭，念及多年养育之恩放下了这段血仇！");
          } else {
            LS.State.adjustRel(target, p, { hatred: 65 }, "杀父仇人");
            LS.State.recordLife(target, "知晓灭门身世真相，与养父【" + p.name + "】恩断义绝拔刃复仇", { sensitivity: 12, kindness: -6 }, true);
            LS.State.addLog("combat", prefix + "【" + target.name + "】双目泣血厉啸：「杀父之仇不共戴天！」当场挥刃向你劈来！");
            LS.Combat.resolveDuel(target, p, true, false);
          }
        } else {
          LS.State.adjustRel(target, p, { hatred: 75, favor: -50 }, "杀父仇人");
          LS.State.addLog("combat", prefix + "你冷声弹压欲清理门户，【" + target.name + "】彻底决裂挺兵死斗！");
          LS.Combat.resolveDuel(p, target, true, false);
        }
      } else if (urg.type === "npc_extort" && target && target.alive) {
        if (optIdx === 1 && LS.State.payWen(p, urg.fee, false)) {
          LS.State.addWen(target, urg.fee);
          LS.State.addLog("normal", prefix + "你破财消灾丢出 " + LS.State.fmtWen(urg.fee) + " 买路钱，【" + target.name + "】掂了掂钱袋狞笑退开。");
        } else {
          LS.State.addLog("combat", prefix + "你冷笑拒绝勒索，与【" + target.name + "】当街拔刃相向！");
          LS.Combat.resolveDuel(target, p, true, false);
        }
      } else if (urg.type === "npc_peddle" && target && target.alive) {
        if (optIdx === 0 && LS.State.payWen(p, urg.price, true)) {
          LS.State.addWen(target, urg.price);
          var pm = LS.Data.getManualMeta(urg.manualId);
          if (pm) {
            var plr = LS.State.learnManual(p, pm, true);
            LS.State.addLog("important", prefix + "你掏出 " + LS.State.fmtWen(urg.price) + " 买下【" + target.name + "】怀中旧卷，习得《" + plr.label + "》！");
          }
        } else {
          LS.State.addLog("normal", prefix + "你摇了摇头，回绝了【" + target.name + "】兜售的旧书。");
        }
      } else if (urg.type === "auction_ambush" && target && target.alive) {
        if (optIdx === 0) {
          LS.State.addLog("combat", prefix + "夜巷杀机骤现！你护紧刚拍下的【" + (urg.lotName || "奇珍") + "】，拔刃迎击眼红截道的【" + target.name + "】！");
          LS.Combat.resolveDuel(target, p, true, false);
        } else {
          var escChk = this.rollCheck(p, p.skills.qinggong.lv + p.attrs.agi * 0.45, 58, "夜巷脱身");
          if (escChk.ok) {
            LS.State.addLog("normal", prefix + "你借夜色矮墙飞身掠出重围，将尾随觊觎的【" + target.name + "】甩在身后。", escChk.tag);
          } else {
            LS.State.addLog("combat", prefix + "【" + target.name + "】早堵死了巷口退路，狞笑着扑上抢宝！", escChk.tag);
            LS.Combat.resolveDuel(target, p, true, false);
          }
        }
      } else if (urg.type === "player_jailed") {
        if (urg.isDeathRow) {
          if (optIdx === 1 && p.prison && LS.World && LS.World.bribeDeathRow) {
            LS.World.bribeDeathRow(p);
          } else if (optIdx === 0 && p.prison && LS.World && LS.World.attemptPrisonBreak) {
            LS.World.attemptPrisonBreak(p, "canal");
          } else if (p.prison && LS.Combat && LS.Combat.expelPoisonByQi) {
            LS.Combat.expelPoisonByQi(p, false);
          }
        } else if (p.prison) {
          if (optIdx === 0 && LS.World && LS.World.payJailerBribe) {
            if (!LS.World.payJailerBribe(p)) {
              LS.State.addLog("normal", prefix + "囊中钱钞不足孝敬牢头，只得咬牙硬挺。");
            }
          } else if (optIdx === 1 && LS.World && LS.World.bailPrisoner) {
            LS.World.bailPrisoner(p, p);
          } else if (LS.World && LS.World.isCorruptGovernor && LS.World.isCorruptGovernor()) {
            p.wounds.torso.ext = LS.State.clamp(p.wounds.torso.ext + 8, 0, 110);
            LS.State.addLog("combat", prefix + "你冷脸拒交开光照常例钱，恶牢头恼羞成怒赏了你几记杀威水火棍（躯干外伤+8）！");
          } else {
            LS.State.addLog("normal", prefix + "你冷哼一声盘膝入定，牢头讨了个没趣骂骂咧咧走开。");
          }
        }
      } else if (urg.type === "evidence_embezzled" || urg.type === "gear_embezzled") {
        if (target && target.alive) {
          LS.State.adjustRel(p, target, { hatred: 75, favor: -70 }, "贪墨死仇");
        }
        LS.State.addLog(
          "important",
          prefix + (optIdx === 0
            ? "你将贪官与恶牢头死死记入血仇账本，准备破狱钻入 (0,0,-1) 暗渠鬼市寻回【" + (urg.itemName || "爱物") + "】！"
            : "你强压胸中怒火，决意先脱困出狱再赴鬼市与州衙算总账。")
        );
      } else if (urg.type === "scheme_detected" && target && target.alive) {
        target.schemingTargetId = null;
        if (optIdx === 0) {
          LS.State.adjustRel(target, p, { hatred: 35, fear: 15, favor: -35 });
          LS.State.adjustRel(p, target, { hatred: 35, favor: -35 });
          LS.State.addLog("combat", prefix + "你一把掀翻酒盏冷笑揭穿【" + target.name + "】笑里藏刀的伎俩，对方脸色铁青拂袖退去！");
        } else {
          LS.State.adjustRel(p, target, { hatred: 25, favor: -20 });
          LS.State.addLog("normal", prefix + "你不动声色借故泼去毒酒，暗中将【" + target.name + "】列入重点提防名册。");
        }
      }

      LS.State.save();
      if (LS.UI && LS.UI.renderAll) LS.UI.renderAll();
    },

    tickUrgentExpirations: function () {
      var s = LS.State.current;
      if (!s || !s.urgentBox.length) return;
      for (var i = s.urgentBox.length - 1; i >= 0; i--) {
        if (s.tick >= s.urgentBox[i].expireTick) {
          var urg = s.urgentBox[i];
          var autoOpt = this.pickAutoOptionByPersonality(s.player, urg);
          this.resolveUrgent(urg.id, autoOpt, true);
        }
      }
    },

    // =========================================================================
    // 2. 三类纯数值触发源与人际碰撞（后续 v1.4.2 升级为通用四步推演引擎）
    // =========================================================================
    runInternalTrigger: function (actor, hereNpcs) {
      var h = actor.hidden;

      var madnessRisk = (h.sensitivity >= 74 || actor.poisons.illusion >= 24 || h.karma >= 80);
      if (madnessRisk && Math.random() < 0.14) {
        var wilChk = this.rollCheck(actor, actor.attrs.wil + Math.round(actor.skills.neigong.lv * 0.25), 68, "定力镇魔");
        if (wilChk.ok) {
          h.sensitivity = LS.State.clamp(h.sensitivity - 4, 0, 100);
          if (actor.isPlayer) {
            LS.State.addLog("normal", "行功之际心魔翻涌，你强守灵台清明压下躁血。", wilChk.tag);
          }
        } else {
          LS.Combat.inflictWound(actor, LS.Data.BODY_PARTS[0], 0, LS.State.randInt(10, 22), null);
          if (!actor.alive) return true;
          if (hereNpcs.length > 0 && (actor.poisons.illusion >= 20 || h.sensitivity >= 82)) {
            var victim = LS.State.pick(hereNpcs);
            actor.infamy += 8;
            if (actor.isPlayer) {
              LS.State.addLog("combat", "【走火入魔·连锁发狂】你镇魔失败双目赤红，幻象丛生之下竟挥刃扑向身旁的【" + victim.name + "】！", wilChk.tag);
            }
            LS.Combat.resolveDuel(actor, victim, true, !actor.isPlayer && !victim.isPlayer);
          } else if (actor.isPlayer) {
            LS.State.addLog("combat", "【心魔反噬】你运功岔气走火入魔，呕出一口逆血，头部识海受创！", wilChk.tag);
          }
        }
        return true;
      }

      if (h.luck <= 26 && Math.random() < 0.1) {
        var agiChk = this.rollCheck(actor, actor.attrs.agi + Math.round(actor.skills.qinggong.lv * 0.3), 58, "敏捷避祸");
        if (!agiChk.ok) {
          var part = LS.State.pick(LS.Data.BODY_PARTS);
          LS.Combat.inflictWound(actor, part, LS.State.randInt(8, 18), 0, null);
          if (actor.isPlayer && actor.alive) {
            LS.State.addLog("combat", "乱世祸从天降，流矢飞石擦身而过，你闪避不及伤及" + part.name + "！", agiChk.tag);
          }
        } else if (actor.isPlayer) {
          LS.State.addLog("normal", "街角冷箭骤发，你警觉侧身险险避过一场无妄血光。", agiChk.tag);
        }
        return true;
      }

      if (actor.attrs.int >= 62 && h.discipline >= 60 && Math.random() < 0.08) {
        var best = LS.Combat.getBestCombatSkill(actor);
        var g = LS.State.gainSkill(actor, best.id, 4);
        if (actor.isPlayer) {
          LS.State.addLog("important", "【武道顿悟】观天地风雷有所触动，你的「" + best.name + "」豁然贯通（造诣 +" + g + "）！");
        }
        return true;
      }
      return false;
    },

    runEnvironmentTrigger: function (actor) {
      var x = actor.x, y = actor.y, z = actor.z;
      var dis = LS.World.getDisasterAt(x, y);

      if (dis && Math.random() < 0.22) {
        if (dis.id === "plague") {
          var conChk = this.rollCheck(actor, actor.attrs.con + Math.round(actor.skills.yishu.lv * 0.4), 60, "体魄抗疫");
          if (!conChk.ok) {
            actor.poisons.blood = LS.State.clamp(actor.poisons.blood + 10, 0, 100);
            actor.poisons.erode = LS.State.clamp(actor.poisons.erode + 6, 0, 100);
            if (actor.isPlayer) LS.State.addLog("combat", "【瘴疫侵体】此地疫气弥漫，你不慎染上血毒与阴损蚀毒！", conChk.tag);
          }
          return true;
        }
        if (dis.id === "war") {
          var bandChk = this.rollCheck(actor, LS.Combat.calcPower(actor), 64, "武力震慑溃兵");
          if (bandChk.ok) {
            var lootW = LS.State.randInt(180, 680);
            LS.State.addWen(actor, lootW);
            if (actor.isPlayer) LS.State.addLog("combat", "几名乱世溃兵妄图抢掠，被你反手击溃，缴获散钱 " + LS.State.fmtWen(lootW) + "。", bandChk.tag);
          } else {
            var lostW = Math.min(LS.State.getWen(actor), LS.State.randInt(150, 950));
            LS.State.payWen(actor, lostW, false);
            var lostCargoNote = "";
            if (LS.State.getCargoUsed(actor) > 0 && Math.random() < 0.55) {
              var cKeys = Object.keys(actor.cargo);
              if (cKeys.length) {
                var cId = LS.State.pick(cKeys);
                var cLost = LS.State.removeCargo(actor, cId, Math.max(1, Math.round(actor.cargo[cId].qty * 0.4)));
                var gm = LS.Data.getGoodMeta(cId);
                if (cLost > 0 && gm) lostCargoNote = "、被抢走货担【" + gm.name + "×" + cLost + "担】";
              }
            }
            LS.Combat.inflictWound(actor, null, 10, 0, null);
            if (actor.isPlayer && actor.alive) {
              LS.State.addLog("combat", "遭大股流寇溃兵冲击，损失盘缠 " + LS.State.fmtWen(lostW) + lostCargoNote + "并挂彩受伤！", bandChk.tag);
            }
          }
          return true;
        }
      }

      var gravesHere = LS.State.current.graves.filter(function (g) {
        return !g.looted && g.x === x && g.y === y && g.z === z;
      });
      if (gravesHere.length > 0) {
        if (actor.isPlayer) {
          var g0 = gravesHere[0];
          LS.State.addLog("important", g0.isDungeon
            ? ("幽暗处隐现【" + g0.name + "】的地底古墓墓门（当前进度 " + (g0.depth || 0) + "/3 层，可在右栏「立体空间」或「遗冢」页签逐层探索）！")
            : ("荒草间矗立着【" + g0.name + "】的无主孤冢（可在右栏「立体空间」或「遗冢」页签亲手挖掘）！"));
          return true;
        } else if (actor.hidden.explore >= 65 && actor.hidden.kindness <= 40 && Math.random() < 0.14) {
          var targetG = gravesHere[0];
          if (targetG.isDungeon && ((actor.bag.torch || 0) < 1 || (actor.bag.shovel || 0) < 1)) {
            LS.State.addItem(actor, "torch", 1);
            LS.State.addItem(actor, "shovel", 1);
          }
          var lootedNow = LS.World.exploreTombDungeon(actor, targetG.id) && targetG.looted;
          if (lootedNow) {
            LS.State.addLog("world", "【古墓遭掘】传闻【" + actor.name + "】深入 (" + x + "," + y + "," + z + ") 破解墓室机关，掘空了【" + targetG.name + "】的古墓秘藏！");
            if (targetG.isPlayerGen && LS.State.current.player.alive) {
              LS.State.adjustRel(LS.State.current.player, actor, { hatred: 65 }, "盗墓仇敌");
            }
          }
          return true;
        }
      }

      if (actor.isPlayer && Math.random() < 0.06) {
        if (Math.random() < 0.5) {
          this.pushUrgent({
            type: "dying_elder",
            title: "荒僻处偶遇重伤垂死的白发武者",
            desc: "你在僻静处撞见一名浑身浴血的老武者靠石喘息，怀中似揣着一册秘籍。救人需耗九转护脉丹或高明医术；趁火打劫则可夺财夺经，但损阴德结恶名。",
            options: ["耗丹药/医术救治", "多一事不如少一事", "趁火打劫杀人夺经"]
          });
        } else {
          this.pushUrgent({
            type: "secret_map",
            title: "落魄摸金校尉兜售前朝秘藏残图",
            desc: "一名满身泥腥的老汉神神秘秘凑近，愿以 2两500文 出售一处深层秘藏的精确坐标。",
            tx: LS.State.randInt(-5, 5),
            ty: LS.State.randInt(-5, 5),
            tz: Math.random() < 0.65 ? -1 : 1,
            options: ["花 2两500文 买下坐标", "挥手驱离"]
          });
        }
        return true;
      }
      return false;
    },

    // =========================================================================
    // v2.1.0 通用「四步人际与阴谋推演引擎」（取代散装随机摸包/无脑邀战，玩家挂机与全体 NPC 共用）
    // 第一步算动机(Why) -> 第二步算顾忌(Constraint) -> 第三步挑明暗手段(How) -> 第四步接招防备与败露因果
    // =========================================================================
    calcActorTeamPower: function (actor) {
      if (!actor || !actor.alive) return 5;
      var sum = LS.Combat.calcPower(actor);
      var mates = LS.State.getPartyMembers(actor, true).filter(function (m) {
        return m.id !== actor.id && m.alive && !m.prison && !LS.State.isChild(m) && m.x === actor.x && m.y === actor.y;
      });
      mates.forEach(function (m) {
        sum += Math.round(LS.Combat.calcPower(m) * 0.42);
      });
      return sum;
    },

    hasValuableStealableManual: function (target, viewer) {
      if (!target || !target.bookProgress) return false;
      var keys = Object.keys(target.bookProgress);
      for (var i = 0; i < keys.length; i++) {
        var m = LS.Data.getManualMeta(keys[i]);
        if (m && m.grade <= 6 && (!viewer || !viewer.bookProgress || !viewer.bookProgress[m.id])) {
          return true;
        }
      }
      return false;
    },

    hasSameCityShopRivalry: function (a, b) {
      if (!a || !b || !Array.isArray(a.estates) || !a.estates.length || !Array.isArray(b.estates) || !b.estates.length) return false;
      if (!LS.Industry || !LS.Industry.getIndustryById) return false;
      for (var i = 0; i < a.estates.length; i++) {
        var ia = LS.Industry.getIndustryById(a.estates[i]);
        if (!ia) continue;
        for (var j = 0; j < b.estates.length; j++) {
          var ib = LS.Industry.getIndustryById(b.estates[j]);
          if (ib && ia.cityKey === ib.cityKey && ia.type === ib.type) return true;
        }
      }
      return false;
    },

    deduceSocialAction: function (actor, peers) {
      var s = LS.State.current;
      if (!s || !actor || !actor.alive || actor.prison || actor.cangue || (actor.cangueDays || 0) > 0 || LS.State.isChild(actor)) {
        return false;
      }
      var validPeers = (peers || []).filter(function (o) {
        if (!o || !o.alive || o.id === actor.id || o.prison || LS.State.isChild(o)) return false;
        if (o.partyLeaderId === actor.id || actor.partyLeaderId === o.id) return false;
        if (actor.partyLeaderId && actor.partyLeaderId === o.partyLeaderId) return false;
        return true;
      });
      if (!validPeers.length) return false;

      var self = this;
      var h = actor.hidden;
      var actorFac = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
      var isRighteousMember = !!(actorFac && (actorFac.righteous || actorFac.line === "court"));
      var myPow = LS.Combat.calcPower(actor);
      var myTeamPow = this.calcActorTeamPower(actor);
      var sample = validPeers.length > 6 ? validPeers.slice(0, 6) : validPeers;

      // -----------------------------------------------------------------------
      // 第一步：算动机（Why：无利无怨不起意）
      // -----------------------------------------------------------------------
      var bestChoice = null;
      sample.forEach(function (target) {
        var myRel = LS.State.getRel(actor, target.id, target.name);
        var theirRel = LS.State.getRel(target, actor.id, actor.name);
        var sameSect = !!(actor.factionId && actor.factionId === target.factionId);

        // 1A. 恩义互助（好感高且对方带伤）
        if ((myRel.favor >= 38 || myRel.grace >= 25) && LS.State.totalWounds(target).sum >= 25 && h.kindness >= 50) {
          var gScore = 36 + Math.round(myRel.favor * 0.3);
          if (!bestChoice || gScore > bestChoice.score) {
            bestChoice = { target: target, motive: "grace", score: gScore };
          }
        }

        // 1B. 私仇报复（hatred >= 35）
        if ((myRel.hatred || 0) >= 35) {
          var revScore = 30 + Math.round(myRel.hatred * 0.85) + (actor.schemingTargetId === target.id ? 16 : 0);
          if (!bestChoice || revScore > bestChoice.score) {
            bestChoice = { target: target, motive: "revenge", score: revScore };
          }
        }

        // 1C. 图财起意（严禁正道/官府在册门人与同门伸手；目标现钱 < 200文 且无高品秘籍时收益分为 0！）
        if (!isRighteousMember && !sameSect && (!actor.isPlayer || (actor.intent === "wealth" && actor.jobId === "auto" && h.kindness <= 22 && h.discipline <= 30))) {
          var targetCash = LS.State.getWen(target);
          var hasBook = self.hasValuableStealableManual(target, actor);
          if ((targetCash >= 200 || hasBook) && h.kindness <= 32 && h.discipline <= 46) {
            var needMoney = LS.State.getTotalWen(actor) < 900 ? 18 : 0;
            var greedFactor = Math.max(0, (h.greed || 50) - 42) * 0.55;
            var wealthVal = targetCash >= 200 ? Math.min(42, Math.round(targetCash / 140)) : 0;
            var grScore = Math.round(needMoney + greedFactor + wealthVal + (hasBook ? 18 : 0));
            if (grScore >= 28 && (!bestChoice || grScore > bestChoice.score)) {
              bestChoice = { target: target, motive: "greed", score: grScore };
            }
          }
        }

        // 1D. 争位与同行倾轧（同门卡晋升定员席位 或 同城同类旺铺掌柜抢客流，且心性阴鸷 kindness <= 32）
        if (!actor.isPlayer && h.kindness <= 32) {
          var sectRival = false;
          if (sameSect && actorFac && actor.rankLv >= 1 && target.rankLv === actor.rankLv + 1) {
            var slotInfo = LS.World.getRankSlotInfo(actorFac, target.rankLv);
            sectRival = slotInfo.holders.length >= slotInfo.cap;
          }
          var shopRival = self.hasSameCityShopRivalry(actor, target) ||
            ((actor.roleTag === "坐堂名医" || actor.roleTag === "铸兵名匠") && target.roleTag === actor.roleTag);
          if (sectRival || shopRival) {
            var rivScore = 36 + (34 - h.kindness) + (actor.schemingTargetId === target.id ? 18 : 0);
            if (!bestChoice || rivScore > bestChoice.score) {
              bestChoice = { target: target, motive: "rivalry", score: rivScore };
            }
          }
        }

        // 1E. 公职捕盗 / 侠义除害（目标海捕悬赏 bounty >= 3）
        var isHunter = (actor.factionId === "gov_luozhou" || actor.stance === "刚正" || (isRighteousMember && h.discipline >= 66));
        if ((target.bounty || 0) >= 3 && isHunter && !sameSect) {
          var dutyScore = 36 + Math.min(38, target.bounty * 1.4);
          if (!bestChoice || dutyScore > bestChoice.score) {
            bestChoice = { target: target, motive: "duty", score: dutyScore };
          }
        }

        // 1F. 武道求证（实力相近 0.70x ~ 1.38x 且双方健康无郁毒）
        if ((actor.intent === "martial" || h.social >= 58) && (!actor.isPlayer || actor.trainFocus !== "solo")) {
          var tPow = LS.Combat.calcPower(target);
          if (tPow >= myPow * 0.70 && tPow <= Math.max(myPow * 1.38, myPow + 20) &&
              LS.Combat.canInitiateSpar(actor) && LS.Combat.canAcceptSpar(target, actor) &&
              (myRel.hatred || 0) < 20) {
            var spScore = 26;
            if (!bestChoice || spScore > bestChoice.score) {
              bestChoice = { target: target, motive: "spar", score: spScore };
            }
          }
        }
      });

      if (!bestChoice || bestChoice.score < 25) return false;

      var target = bestChoice.target;
      var motive = bestChoice.motive;
      var motiveScore = bestChoice.score;
      var silent = !actor.isPlayer && !target.isPlayer;
      var myRel = LS.State.getRel(actor, target.id, target.name);
      var theirRel = LS.State.getRel(target, actor.id, actor.name);

      // 善意赠药与君子切磋无需恶意风险推演
      if (motive === "grace") {
        LS.Data.BODY_PARTS.forEach(function (bp) {
          target.wounds[bp.id].ext = Math.max(0, target.wounds[bp.id].ext - 6);
        });
        LS.State.adjustRel(target, actor, { grace: 10, favor: 6 });
        if (target.isPlayer) {
          LS.State.addLog("important", "【故友赠药】【" + actor.name + "】见你带伤在身，慨然解囊赠药替你包扎外伤。");
        } else if (actor.isPlayer) {
          LS.State.addLog("normal", "【仗义施药】你见故友【" + target.name + "】带伤在身，取出伤药替其敷治包扎（对方深感大恩）。");
        }
        return true;
      }

      if (motive === "spar") {
        if (target.isPlayer) {
          LS.State.addLog("combat", "【同格邀战】【" + actor.name + "】（" + actor.rank + "）见你武骨不俗，拱手邀你点到为止拆招切磋！");
        }
        LS.Combat.resolveDuel(actor, target, false, silent);
        return true;
      }

      // -----------------------------------------------------------------------
      // 第二步：算顾忌与形势（Constraint：评估明手阻力 riskScore）
      // -----------------------------------------------------------------------
      var oppTeamPow = this.calcActorTeamPower(target);
      var powerDiffPen = Math.round((oppTeamPow - myTeamPow) * 0.85);
      var vulnBonus =
        ((target.cangue || (target.cangueDays || 0) > 0) ? 36 : 0) +
        (LS.State.totalWounds(target).sum >= 45 ? 22 : 0) +
        (LS.State.totalPoisons(target) >= 25 ? 18 : 0) +
        ((target.stamina || 100) < 25 ? 12 : 0);

      var x = actor.x, y = actor.y, z = actor.z;
      var t = LS.World.getTerrainAt(x, y, z);
      var turfFac = LS.World.getFactionAt(x, y, z);
      var turfDeterrence = 0;
      if (x === 0 && y === 0 && z === 0) {
        var nd0 = LS.World.getSparseNode(0, 0, 0, false);
        var sec0 = (nd0 && nd0.security !== undefined) ? nd0.security : 80;
        var cops0 = LS.World.getGovOfficersAt ? LS.World.getGovOfficersAt(0, 0, 0).length : 0;
        turfDeterrence = Math.round(sec0 * 0.50) + cops0 * 16;
      } else if (turfFac && turfFac.line === "jianghu") {
        turfDeterrence = (actor.factionId === turfFac.id) ? 58 : 34;
      } else if (t.hasMarket && z === 0) {
        var shopDefs = (LS.Industry && LS.Industry.getPresentShopDefenders) ? LS.Industry.getPresentShopDefenders(x, y, target).length : 0;
        turfDeterrence = 20 + shopDefs * 16;
      }

      var statusCost =
        (isRighteousMember ? 38 : 0) +
        ((actor.estates && actor.estates.length > 0) ? 22 : 0) +
        ((actor.fame || 0) >= 60 ? 14 : 0);

      var riskScore = turfDeterrence + statusCost + powerDiffPen - vulnBonus;
      var isReckless = (actor.attrs.int || 35) < 30 && (h.sensitivity >= 75 || (actor.poisons.illusion || 0) >= 22);

      // -----------------------------------------------------------------------
      // 第三步 & 第四步：挑手段（明攻、锁拿、阴谋布局池或隐忍）& 接招防备与败露因果
      // -----------------------------------------------------------------------

      // 分支 A：公职/侠义锁拿通缉犯 -> 非致死擒拿活捉押送【洛州州狱】领赏
      if (motive === "duty") {
        if (!isReckless && oppTeamPow > myTeamPow * 1.25) {
          // 官差算过战力账打不过煞星，惜命低头装没看见
          return false;
        }
        if (target.isPlayer) {
          LS.State.addLog("combat", "【海捕拿人】【" + actor.name + "】认出你身背 " + target.bounty + " 两海捕文书，厉喝一声挺兵锁拿！");
        } else if (actor.isPlayer) {
          LS.State.addLog("combat", "【缉盗领赏】你撞见通缉要犯【" + target.name + "】（花红 " + target.bounty + " 两），当即挺身出手拿人！");
        }
        var oldBounty = target.bounty || 3;
        var capRes = LS.Combat.resolveDuel(actor, target, false, silent, { subduingCapture: true, skipDefenderCheck: true });
        if (capRes.win && actor.alive && target.alive) {
          var rewardWen = Math.min(40, oldBounty) * 1000;
          var govF = LS.State.getFaction("gov_luozhou");
          if (govF && LS.State.getFactionTotalWen(govF) >= rewardWen + 12000) {
            LS.State.payFactionWen(govF, rewardWen);
          } else {
            rewardWen = Math.round(rewardWen * 0.4);
          }
          LS.State.addWen(actor, rewardWen);
          actor.fame = (actor.fame || 0) + 6;
          if (actor.factionId === "gov_luozhou") {
            actor.merit = (actor.merit || 0) + 12;
            actor.contrib = (actor.contrib || 0) + 12;
          }
          if (actor.isPlayer) {
            LS.State.addLog("important", "【活捉解狱】你将通缉犯【" + target.name + "】制伏锁入【洛州州狱】，领得官府花红赏银 " + LS.State.fmtWen(rewardWen) + "！");
          }
          if (LS.World && LS.World.arrestActor) {
            LS.World.arrestActor(target, 12 + Math.min(36, oldBounty), "身背海捕悬赏遭【" + actor.name + "】活捉归案", {
              isDeathRow: oldBounty >= 45,
              tattoo: oldBounty >= 30
            });
          }
        }
        return true;
      }

      // 玩家遇到宿敌堵路时优先入【急报箱】交由玩家拍板
      if (actor.isPlayer && motive === "revenge" && myRel.hatred >= 60) {
        this.pushUrgent({
          type: "nemesis_hunt",
          npcId: target.id,
          title: "狭路撞见宿敌【" + target.name + "】",
          desc: "仇家【" + target.name + "】（" + target.rank + "，预估战力 " + LS.Combat.calcPower(target) + "）就在眼前！",
          options: ["拔刃生死决战", "破财 3 两赔礼缓颊", "施展轻功抽身遁走"]
        });
        return true;
      }

      // 分支 B：形势占优且顾忌低（如荒野/暗渠撞见仇家或肥羊落单）-> 明火执仗！
      var canOpenStrike = (isReckless || (motiveScore > riskScore + 15 && myTeamPow >= oppTeamPow * 0.90)) && motive !== "rivalry";
      if (canOpenStrike && LS.Combat.canInitiateCombat(actor)) {
        if (target.isPlayer) {
          if (motive === "revenge") {
            this.pushUrgent({
              type: "nemesis_hunt",
              npcId: actor.id,
              title: "仇家【" + actor.name + "】截路寻仇！",
              desc: "宿敌【" + actor.name + "】（" + actor.rank + "，预估战力 " + myPow + "）见四下可乘，杀气腾腾将你堵住！",
              options: ["拔刃生死决战", "破财 3 两赔礼缓颊", "施展轻功抽身遁走"]
            });
            return true;
          }
          if (motive === "greed" && LS.State.getWen(target) >= 3000) {
            var extFee = Math.min(8000, Math.max(600, Math.round(LS.State.getWen(target) * 0.18)));
            this.pushUrgent({
              type: "npc_extort",
              npcId: actor.id,
              fee: extFee,
              title: "恶客【" + actor.name + "】见你财露白，按刀拦路勒索！",
              desc: "你随身揣着现钱 " + LS.State.fmtWen(target.wen) + " 未兑银票，【" + actor.name + "】（战力 " + myPow + "）狞笑索讨买路钱 " + LS.State.fmtWen(extFee) + "！",
              options: ["拔刃拒付，手底下见真章", "破财付 " + LS.State.fmtWen(extFee) + " 消灾"]
            });
            return true;
          }
        }
        actor.infamy = (actor.infamy || 0) + (motive === "greed" ? 8 : 4);
        var duelRes = LS.Combat.resolveDuel(actor, target, true, silent);
        if (duelRes.win && motive === "greed" && actor.alive) {
          LS.Combat.lootVictim(actor, target, silent);
        }
        if (t.hasMarket && z === 0 && actor.alive && target.alive && LS.World && LS.World.handleCrimeExposed) {
          LS.World.handleCrimeExposed(actor, target, "robbery", motive === "greed" ? "当街拦路劫掠" : "闹市拔刃行凶");
        }
        return true;
      }

      // 分支 C：恶意动机强烈，但顾忌极高（打不过 / 闹市耳目多 / 同门怕门规）-> 切入「阴谋与布局动作池」！
      // 若对方正戴着木枷示众毫无反抗能力，仇家路过直接落井下石羞辱/暗下奇毒
      if ((target.cangue || (target.cangueDays || 0) > 0) && (motive === "revenge" || motive === "rivalry")) {
        target.fame = Math.max(0, (target.fame || 0) - 6);
        target.poisons.stagnant = LS.State.clamp((target.poisons.stagnant || 0) + 12, 0, 100);
        if (s.auditStats) s.auditStats.schemes = (s.auditStats.schemes || 0) + 1;
        if (target.isPlayer) {
          LS.State.addLog("combat", "【戴枷受辱】你项戴木枷动弹不得，仇家【" + actor.name + "】路过冷笑羞辱，趁乱弹入一缕阴损郁毒（郁毒+12，声望-6）！");
        }
        return true;
      }

      var hasPaved = (actor.schemingTargetId === target.id && (actor.schemingUntilTick || 0) >= s.tick);
      var poisonSrc = LS.Combat.getAttackPoisonType(actor) || (actor.skills.dushu.lv >= 30 ? "stagnant" : null);
      var covertPool = [];

      // 阴招1：顺手牵羊（纯图财且巧工轻功达标）
      if (motive === "greed") {
        var stealScore = Math.round(actor.skills.qiaogong.lv * 0.6 + actor.skills.qinggong.lv * 0.5 + actor.attrs.agi * 0.3) - Math.round(turfDeterrence * 0.35);
        if (stealScore >= 22) {
          covertPool.push({ act: "steal", score: stealScore + 15 });
        }
      }

      if (!actor.isPlayer && (motive === "revenge" || motive === "rivalry" || (motive === "greed" && (h.greed || 50) >= 75))) {
        // 阴招2：虚与委蛇（铺垫麻痹：高口才/高悟性先请酒送礼刷表面好感，挂载 schemingTargetId）
        var targetWary = (theirRel.hatred >= 15 || theirRel.favor < 18);
        if (!hasPaved && targetWary && (actor.skills.koucai.lv >= 28 || actor.attrs.int >= 45) && LS.State.getWen(actor) >= 120) {
          var paveScore = 38 + Math.round(actor.skills.koucai.lv * 0.4 + actor.attrs.int * 0.35);
          covertPool.push({ act: "pave_toast", score: paveScore });
        }

        // 阴招3：借武藏毒 / 切磋下黑手（已铺垫或对方无戒备，且自身有毒源）
        if ((hasPaved || theirRel.hatred < 20) && poisonSrc && LS.Combat.canInitiateSpar(actor)) {
          var sparPoisonScore = 44 + (hasPaved ? 24 : 0) + Math.round(actor.skills.dushu.lv * 0.45);
          covertPool.push({ act: "scheme_spar", score: sparPoisonScore });
        }

        // 阴招4：暗中茶水投毒（高毒术或持奇毒散包）
        if ((actor.bag && actor.bag.venom > 0) || actor.skills.dushu.lv >= 32) {
          var teaPoisonScore = 36 + Math.round(actor.skills.dushu.lv * 0.55) + ((actor.bag && actor.bag.venom > 0) ? 18 : 0) - Math.round(turfDeterrence * 0.25);
          covertPool.push({ act: "tea_poison", score: teaPoisonScore });
        }

        // 阴招5：巧言挑拨借刀（口才高且同格有第三方高手）
        if (actor.skills.koucai.lv >= 34 && validPeers.length >= 2) {
          var discordScore = 35 + Math.round(actor.skills.koucai.lv * 0.55 + actor.attrs.int * 0.25);
          covertPool.push({ act: "discord", score: discordScore });
        }

        // 阴招6：暗市买凶（财大气粗 >= 22两，不想脏手）
        if (LS.State.getTotalWen(actor) >= 22000 && (motive === "revenge" || motive === "rivalry")) {
          var assScore = 40 + Math.min(25, Math.round(LS.State.getTotalWen(actor) / 2500));
          covertPool.push({ act: "assassin", score: assScore });
        }
      }

      if (!covertPool.length) {
        // 明暗胜算皆低 -> 隐忍蛰伏，压下杀心不送人头
        return false;
      }

      covertPool.sort(function (a, b) { return b.score - a.score; });
      var chosen = covertPool[0];

      if (chosen.act === "steal") {
        LS.Combat.stealFromNpc(actor, target);
        return true;
      }

      if (s.auditStats) s.auditStats.schemes = (s.auditStats.schemes || 0) + 1;

      if (chosen.act === "pave_toast") {
        LS.State.payWen(actor, 120, false);
        actor.schemingTargetId = target.id;
        actor.schemingUntilTick = s.tick + 25;
        LS.State.recordLife(actor, "对【" + target.name + "】虚与委蛇把酒示好，暗藏祸心伺机发难", null, false);

        // 第四步防备检定：高定力+高悟性（>=105）或精研医毒者当场浮现异样直觉警示！
        var alertVal = (target.attrs.wil || 35) + (target.attrs.int || 35) + Math.round(Math.max(target.skills.yishu.lv, target.skills.dushu.lv) * 0.4);
        if (alertVal >= 105) {
          if (target.isPlayer) {
            LS.State.addLog(
              "combat",
              "【笑里藏刀·灵台警兆】【" + actor.name + "】满面春风端来烈酒向你赔笑示好，你却敏锐瞥见其笑意未达眼底、袖底指节暗扣——酒香中似有一丝异样苦涩！"
            );
            this.pushUrgent({
              type: "scheme_detected",
              npcId: actor.id,
              title: "灵台警兆：【" + actor.name + "】虚情敬酒似藏阴谋！",
              desc: "凭你过人的定力与洞察（定力" + target.attrs.wil + "+悟性" + target.attrs.int + "），一眼看穿【" + actor.name + "】殷勤劝酒背后暗藏杀机！",
              options: ["当场掀翻酒盏冷笑揭穿", "不动声色暗泼酒水、暗自戒备"]
            });
          } else {
            actor.schemingTargetId = null;
            LS.State.adjustRel(target, actor, { hatred: 18, favor: -15 });
          }
        } else {
          LS.State.adjustRel(target, actor, { favor: 14, hatred: -12 });
          if (target.isPlayer) {
            LS.State.addLog("normal", "【把酒言欢】【" + actor.name + "】主动买来好酒熟肉与你把盏言欢，言辞恳切热络（你对其好感略增）。");
          }
        }
        return true;
      }

      if (chosen.act === "scheme_spar") {
        actor.schemingTargetId = null;
        if (!LS.Combat.canAcceptSpar(target, actor)) {
          if (target.isPlayer && ((target.attrs.wil || 35) + (target.attrs.int || 35) >= 105)) {
            LS.State.addLog("normal", "【冷言谢绝】【" + actor.name + "】笑吟吟邀你切磋拆招，你心知其不怀好意，托辞抱恙一口回绝。");
          }
          return true;
        }
        if (target.isPlayer) {
          var hint = ((target.attrs.wil || 35) + (target.attrs.int || 35) >= 105)
            ? "（你瞥见其指缝隐泛乌青，心头警铃微作！）"
            : "";
          LS.State.addLog("combat", "【切磋邀约】【" + actor.name + "】拱手笑道：「久仰阁下武艺，不妨点到为止印证几招？」" + hint);
        }
        LS.Combat.resolveDuel(actor, target, false, silent, {
          hiddenPoisonScheme: true,
          schemePoisonType: poisonSrc || "stagnant",
          skipDefenderCheck: true
        });
        if (!actor.alive || !target.alive) return true;

        // 败露因果检定：施术隐蔽度 vs 目标(定力 + 医毒/悟性) + 在场目击修正
        var stealth = Math.round(actor.skills.dushu.lv * 0.55 + actor.attrs.int * 0.45 + (hasPaved ? 14 : 0));
        var witnessAdd = Math.min(20, validPeers.length * 4);
        var detect = Math.round(target.attrs.wil * 0.45 + Math.max(target.skills.yishu.lv, target.skills.dushu.lv) * 0.45 + target.attrs.int * 0.25 + witnessAdd);
        var expChk = this.rollCheck(actor, stealth, detect, "借武藏毒隐蔽");

        actor.hidden.karma = LS.State.clamp(actor.hidden.karma + 8, 0, 200);
        if (!expChk.ok) {
          actor.infamy = (actor.infamy || 0) + 14;
          LS.State.adjustRel(target, actor, { hatred: 55, favor: -60 }, "死仇");
          if (actor.factionId && LS.World && LS.World.enforceSectDiscipline) {
            LS.World.enforceSectDiscipline(actor, "借同道切磋暗施阴毒败露", 2);
          }
          if (target.isPlayer) {
            LS.State.addLog("combat", "【阴招败露】拆招收手之际你察觉经脉麻痒发黑，当众喝破【" + actor.name + "】借切磋暗施奇毒的下作行径！", expChk.tag);
          }
          if (LS.World && LS.World.handleCrimeExposed) {
            LS.World.handleCrimeExposed(actor, target, "scheme_spar", "借比武切磋暗施奇毒败露");
          }
        } else {
          LS.State.recordLife(actor, "借比武切磋神不知鬼不觉令【" + target.name + "】暗染奇毒内伤", { kindness: -5 }, false);
        }
        return true;
      }

      if (chosen.act === "tea_poison") {
        LS.Combat.poisonNpc(actor, target);
        return true;
      }

      if (chosen.act === "discord") {
        LS.Events.Economy.sowDiscord(actor, target);
        return true;
      }

      if (chosen.act === "assassin") {
        LS.Events.Economy.hireAssassin(actor, target);
        return true;
      }

      return false;
    },

    runSocialTrigger: function (actor, hereNpcs) {
      if (!hereNpcs || !hereNpcs.length || actor.prison || actor.cangue || (actor.cangueDays || 0) > 0) return false;
      var other = LS.State.pick(hereNpcs);
      var myRel = LS.State.getRel(actor, other.id, other.name);

      // 1. 保留身世遗孤大白、名门招揽、结义提议与落魄武人卖书四类高戏剧叙事事件
      if (!actor.isPlayer && actor.age >= 16 && actor.secretKillerId && !actor.truthRevealed) {
        var killerRef = LS.State.findActor(actor.secretKillerId);
        var nearParentGrave = LS.State.current.graves.some(function (g) {
          return g.ownerId === actor.birthParentId && Math.abs(g.x - actor.x) <= 1 && Math.abs(g.y - actor.y) <= 1;
        });
        if (killerRef && killerRef.alive && !killerRef.prison && (nearParentGrave || Math.random() < 0.015)) {
          actor.truthRevealed = true;
          if (killerRef.isPlayer) {
            actor.x = killerRef.x; actor.y = killerRef.y; actor.z = killerRef.z;
            this.pushUrgent({
              type: "orphan_truth",
              npcId: actor.id,
              title: "义子【" + actor.name + "】查知当年灭门身世真相！",
              desc: "【" + actor.name + "】自当年旧迹与孤冢碑文中查悉生父【" + actor.birthParentName + "】竟死于你手，红着眼提刃站在你面前质问！",
              options: ["坦承往事因果，听凭其决断恩仇", "先下手弹压清理门户"]
            });
            return true;
          } else {
            LS.State.adjustRel(actor, killerRef, { hatred: 70 }, "杀父仇人");
            LS.Combat.resolveDuel(actor, killerRef, true, true);
            return true;
          }
        }
      }

      if (actor.isPlayer && !actor.factionId && other.factionId && other.rankLv >= 3 && actor.fame >= 15 && Math.random() < 0.22) {
        var fac = LS.State.getFaction(other.factionId);
        if (fac && (!fac.righteous || ((actor.bounty || 0) < 3 && (actor.infamy || 0) < 45))) {
          this.pushUrgent({
            type: "faction_invite",
            factionId: fac.id,
            npcId: other.id,
            title: "【" + fac.name + "】" + other.rank + "【" + other.name + "】招揽入幕",
            desc: "【" + other.name + "】赏识你的身手声名，邀你加入【" + fac.name + "】（" + fac.tag + "），奉上 2 两安家银。",
            options: ["欣然拜入麾下", "婉言谢绝"]
          });
          return true;
        }
      }

      if (actor.isPlayer && myRel.favor >= 45 && !myRel.title && Math.random() < 0.25) {
        this.pushUrgent({
          type: "sworn_offer",
          npcId: other.id,
          title: "【" + other.name + "】邀你义结金兰",
          desc: "你与【" + other.name + "】（" + other.stance + "）意气相投，对方提议结为异姓生死义亲。",
          options: ["撮土为香结拜", "婉拒名分"]
        });
        return true;
      }

      if (!actor.isPlayer && other.isPlayer && !LS.State.isChild(actor) && LS.State.getWen(actor) < 450 && actor.manuals.length > 0 && Math.random() < 0.14) {
        var peddlePool = actor.manuals.map(function (mn) { return LS.Data.getManualMeta(mn); }).filter(function (m) {
          return m && m.grade >= 6;
        });
        if (peddlePool.length > 0) {
          var sellM = peddlePool[0];
          var askP = Math.max(350, Math.round(sellM.price * 0.32));
          this.pushUrgent({
            type: "npc_peddle",
            npcId: actor.id,
            manualId: sellM.id,
            price: askP,
            title: "盘缠告罄的【" + actor.name + "】向你私下兜售武学抄本",
            desc: "【" + actor.name + "】囊中羞涩，凑近低声询问你是否愿以 " + LS.State.fmtWen(askP) + " 买下其手抄《" + sellM.name + "·残篇》。",
            options: ["花 " + LS.State.fmtWen(askP) + " 买下残篇", "摆手婉拒"]
          });
          return true;
        }
      }

      // 2. 统一进入「四步人际与阴谋推演引擎」
      if (this.deduceSocialAction(actor, hereNpcs)) {
        return true;
      }
      // 主角日常行进时，同时允许同格一名活跃 NPC 对主角发起四步推演（实时呈现敬酒铺垫、邀战、结交或觊觎）
      if (actor.isPlayer && !LS.State.isChild(other) && Math.random() < 0.36) {
        return this.deduceSocialAction(other, [actor].concat(hereNpcs.filter(function (x) { return x.id !== other.id; })));
      }
      return false;
    }
  });
})(window.LS = window.LS || {});
