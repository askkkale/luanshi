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

    runSocialTrigger: function (actor, hereNpcs) {
      if (!hereNpcs || !hereNpcs.length) return false;
      var other = LS.State.pick(hereNpcs);
      var myRel = LS.State.getRel(actor, other.id, other.name);
      var theirRel = LS.State.getRel(other, actor.id, actor.name);

      if (!actor.isPlayer && actor.age >= 16 && actor.secretKillerId && !actor.truthRevealed) {
        var killerRef = LS.State.findActor(actor.secretKillerId);
        var nearParentGrave = LS.State.current.graves.some(function (g) {
          return g.ownerId === actor.birthParentId && Math.abs(g.x - actor.x) <= 1 && Math.abs(g.y - actor.y) <= 1;
        });
        if (killerRef && killerRef.alive && (nearParentGrave || Math.random() < 0.015)) {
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

      if (theirRel.hatred >= 55 || myRel.hatred >= 60) {
        if (actor.isPlayer) {
          this.pushUrgent({
            type: "nemesis_hunt",
            npcId: other.id,
            title: "仇家【" + other.name + "】当街截路寻仇",
            desc: "宿敌【" + other.name + "】（" + other.rank + "，预估战力 " + LS.Combat.calcPower(other) + "）双目喷火将你堵住！",
            options: ["拔刃生死决战", "破财 3 两赔礼缓颊", "施展轻功抽身遁走"]
          });
        } else {
          LS.Combat.resolveDuel(other, actor, true, !other.isPlayer);
        }
        return true;
      }

      var isBountyHunter = (other.factionId === "gov_luozhou" || other.factionId === "sect_jieqing" || other.stance === "刚正" || other.hidden.discipline >= 70);
      if ((actor.bounty || 0) >= 3 && isBountyHunter && Math.random() < 0.38) {
        if (actor.isPlayer) {
          LS.State.addLog("combat", "【海捕追缉】【" + other.name + "】认出你头顶 " + actor.bounty + " 两花红通缉，厉喝一声挺兵拿人！");
        }
        var res = LS.Combat.resolveDuel(other, actor, true, !actor.isPlayer && !other.isPlayer);
        if (res.win && other.alive) {
          var rewardWen = Math.min(50, actor.bounty) * 1000;
          var govF = LS.State.getFaction("gov_luozhou");
          if (govF && LS.State.getFactionTotalWen(govF) >= rewardWen + 15000) {
            LS.State.payFactionWen(govF, rewardWen);
          }
          LS.State.addWen(other, rewardWen);
          actor.bounty = Math.max(0, actor.bounty - 15);
        }
        return true;
      }

      if (actor.isPlayer && !actor.factionId && other.factionId && other.rankLv >= 3 && actor.fame >= 15 && Math.random() < 0.25) {
        var fac = LS.State.getFaction(other.factionId);
        if (fac) {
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

      if (myRel.favor >= 45 && !myRel.title) {
        if (actor.isPlayer && Math.random() < 0.3) {
          this.pushUrgent({
            type: "sworn_offer",
            npcId: other.id,
            title: "【" + other.name + "】邀你义结金兰",
            desc: "你与【" + other.name + "】（" + other.stance + "）意气相投，对方提议结为异姓生死义亲。",
            options: ["撮土为香结拜", "婉拒名分"]
          });
          return true;
        }
      }
      if (theirRel.favor >= 35 && LS.State.totalWounds(actor).sum >= 25 && other.hidden.kindness >= 50) {
        LS.Data.BODY_PARTS.forEach(function (bp) {
          actor.wounds[bp.id].ext = Math.max(0, actor.wounds[bp.id].ext - 6);
        });
        LS.State.adjustRel(actor, other, { grace: 10, favor: 6 });
        if (actor.isPlayer) {
          LS.State.addLog("important", "【故友赠药】【" + other.name + "】见你带伤在身，慨然解囊赠药替你包扎外伤。");
        }
        return true;
      }

      var cashWen = LS.State.getWen(actor);
      var wealthExpose = cashWen >= 18000 ? 0.26 : (cashWen >= 6000 ? 0.13 : 0);
      if (!LS.State.isChild(other) && !LS.State.isChild(actor) && other.hidden.kindness <= 28 && other.hidden.discipline <= 42) {
        if (actor.isPlayer && cashWen >= 8000 && LS.Combat.calcPower(other) >= LS.Combat.calcPower(actor) * 0.85 && Math.random() < (0.12 + wealthExpose * 0.5)) {
          var extFee = Math.min(8000, Math.max(800, Math.round(cashWen * 0.15)));
          this.pushUrgent({
            type: "npc_extort",
            npcId: other.id,
            fee: extFee,
            title: "恶客【" + other.name + "】见你随身现银露白，拦路索讨买路钱",
            desc: "你未将现钱存入钱庄兑成银票，随身揣着 " + LS.State.fmtWen(cashWen) + " 引人觊觎，【" + other.name + "】（战力 " + LS.Combat.calcPower(other) + "）按刀索要 " + LS.State.fmtWen(extFee) + "！",
            options: ["拔刃拒付，手底下见真章", "破财付 " + LS.State.fmtWen(extFee) + " 消灾"]
          });
          return true;
        }
        if (Math.random() < (0.12 + wealthExpose)) {
          LS.Combat.stealFromNpc(other, actor);
          return true;
        }
      }

      if (!actor.isPlayer && other.isPlayer && !LS.State.isChild(actor) && Math.random() < 0.22) {
        if (actor.intent === "martial" && actor.hidden.social >= 45 && LS.Combat.canInitiateSpar(actor)) {
          LS.State.addLog("combat", "【同格邀战】【" + actor.name + "】（" + actor.rank + "）见你气度不凡，拱手邀你拆招切磋！");
          LS.Combat.resolveDuel(actor, other, false, false);
          return true;
        }
        if (LS.State.getWen(actor) < 600 && actor.manuals.length > 0) {
          var peddlePool = actor.manuals.map(function (mn) { return LS.Data.getManualMeta(mn); }).filter(function (m) {
            return m && m.grade >= 6;
          });
          var sellM = peddlePool.length ? peddlePool[0] : null;
          if (sellM) {
            var askP = Math.max(350, Math.round(sellM.price * 0.32));
            this.pushUrgent({
              type: "npc_peddle",
              npcId: actor.id,
              manualId: sellM.id,
              price: askP,
              title: "盘缠告罄的【" + actor.name + "】向你私下兜售武学抄本",
              desc: "【" + actor.name + "】连客栈店钱都快付不起，凑近低声询问你是否愿以 " + LS.State.fmtWen(askP) + " 买下其手抄《" + sellM.name + "·残篇》。",
              options: ["花 " + LS.State.fmtWen(askP) + " 买下残篇", "摆手婉拒"]
            });
            return true;
          }
        }
        if (actor.hidden.social >= 60 && actor.hidden.kindness >= 45) {
          LS.State.adjustRel(actor, other, { favor: 8 });
          LS.State.adjustRel(other, actor, { favor: 6 });
          LS.State.addLog("normal", "【茶肆偶遇】同处的【" + actor.name + "】主动向你举杯寒暄，畅谈江湖风闻（好感略增）。");
          return true;
        }
      }

      return false;
    }
  });
})(window.LS = window.LS || {});
