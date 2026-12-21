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

    // v2.1.1 急报逾期自决全面概率权重化（大五人格连续加权抽签，取代死板三元硬切）
    pickAutoOptionByPersonality: function (player, urg) {
      var prof = this.getPersonalityProfile ? this.getPersonalityProfile(player) : {
        goodBias: 1, evilBias: 1, orderBias: 1, chaosBias: 1, socBias: 1, expBias: 1, greedBias: 1, emoMult: 1
      };
      var totalW = LS.State.getTotalWen(player);
      var cashW = LS.State.getWen(player);
      var pool = null;

      if (urg.type === "nemesis_hunt") {
        pool = [
          { opt: 0, w: 18 * (0.5 * prof.evilBias + 0.5 * prof.orderBias) * prof.emoMult },
          { opt: 1, w: totalW >= 3000 ? (18 * prof.socBias * prof.goodBias) : 0 },
          { opt: 2, w: 16 * (0.6 * prof.chaosBias + 0.4 * prof.goodBias) }
        ];
      } else if (urg.type === "faction_invite") {
        pool = [
          { opt: 0, w: 20 * prof.socBias * prof.orderBias },
          { opt: 1, w: 16 * prof.expBias * prof.chaosBias }
        ];
      } else if (urg.type === "secret_map") {
        pool = [
          { opt: 0, w: totalW >= 3200 ? (20 * prof.expBias * prof.greedBias) : 0 },
          { opt: 1, w: 18 * prof.orderBias }
        ];
      } else if (urg.type === "sworn_offer") {
        pool = [
          { opt: 0, w: 22 * prof.socBias * prof.goodBias },
          { opt: 1, w: 14 * (2.0 - prof.socBias * 0.5) }
        ];
      } else if (urg.type === "dying_elder") {
        var canSave = (player.bag && player.bag.neidan > 0) || (player.skills && player.skills.yishu && player.skills.yishu.lv >= 45);
        pool = [
          { opt: 0, w: canSave ? (28 * prof.goodBias * prof.orderBias) : 0 },
          { opt: 1, w: 20 * (0.6 * prof.orderBias + 0.4 * prof.goodBias) },
          { opt: 2, w: 16 * prof.evilBias * prof.greedBias * prof.chaosBias }
        ];
      } else if (urg.type === "orphan_aftermath") {
        pool = [
          { opt: 0, w: 22 * prof.goodBias * prof.socBias },
          { opt: 1, w: totalW >= 800 ? (18 * prof.goodBias * prof.orderBias) : 0 },
          { opt: 2, w: 14 * prof.evilBias * prof.chaosBias }
        ];
      } else if (urg.type === "orphan_truth") {
        pool = [
          { opt: 0, w: 22 * prof.goodBias * prof.orderBias },
          { opt: 1, w: 18 * prof.evilBias * prof.emoMult }
        ];
      } else if (urg.type === "npc_extort") {
        pool = [
          { opt: 0, w: 20 * (0.5 * prof.orderBias + 0.5 * prof.evilBias) * prof.emoMult },
          { opt: 1, w: cashW >= (urg.fee || 500) ? (18 * prof.goodBias * prof.chaosBias) : 0 }
        ];
      } else if (urg.type === "npc_peddle") {
        pool = [
          { opt: 0, w: totalW >= (urg.price || 400) ? (20 * prof.expBias) : 0 },
          { opt: 1, w: 16 * prof.orderBias }
        ];
      } else if (urg.type === "auction_ambush") {
        pool = [
          { opt: 0, w: 20 * (0.5 * prof.orderBias + 0.5 * prof.evilBias) * prof.emoMult },
          { opt: 1, w: 16 * prof.chaosBias * prof.expBias }
        ];
      } else if (urg.type === "player_jailed") {
        pool = [
          { opt: 0, w: totalW >= (urg.fee || 200) * 2 ? (22 * prof.orderBias) : 6 },
          { opt: 1, w: 14 * prof.chaosBias }
        ];
      } else if (urg.type === "evidence_embezzled" || urg.type === "gear_embezzled") {
        pool = [
          { opt: 0, w: 18 * prof.chaosBias * prof.emoMult },
          { opt: 1, w: 18 * prof.orderBias }
        ];
      } else if (urg.type === "scheme_detected") {
        pool = [
          { opt: 0, w: 20 * (0.5 * prof.orderBias + 0.5 * prof.evilBias) * prof.emoMult },
          { opt: 1, w: 18 * prof.goodBias * (1.5 - prof.emoMult * 0.4) }
        ];
      }
      if (pool) {
        var picked = this.weightedPick ? this.weightedPick(pool) : pool[0];
        if (picked !== null && picked !== undefined) return picked.opt;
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
        if (optIdx === 0 && LS.State.payWen(p, 3200, true)) {
          var rx = urg.tx, ry = urg.ty, rz = urg.tz;
          var potMap = LS.World.getPotentialResource(rx, ry, rz);
          var nd = LS.World.getSparseNode(rx, ry, rz, true);
          nd.unlockedZ = true;
          if (!nd.resource && potMap) {
            var mapStock = potMap.id === "ancient_tomb" ? LS.State.randInt(1, 2) : LS.State.randInt(3, 6);
            nd.resource = { id: potMap.id, name: potMap.name, item: potMap.item, skill: potMap.skill, stock: mapStock };
          }
          if (nd.resource && nd.resource.stock > 0) {
            LS.State.addLog("important", prefix + "你斥资 3两200文 买下羊皮残图，按图索骥锁定 (" + rx + "," + ry + "," + rz + ") 确藏有【" + nd.resource.name + "】（余量 " + nd.resource.stock + "）！");
          } else {
            LS.State.addLog("normal", prefix + "你花 3两200文 买下残图核对山川，却发现 (" + rx + "," + ry + "," + rz + ") 处秘藏早已被前人捷足先登掘空了！");
          }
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
        // v2.1.1 收编旧奇遇：秘籍限 7~9 品为主(18% 5~6品残篇，绝不白爆1~4品神功)，银钱压回 400~1800文，行凶有临终反扑与治安悬赏
        var lowManuals = LS.Data.MANUALS.filter(function (x) { return x.grade >= 7; });
        var midManuals = LS.Data.MANUALS.filter(function (x) { return x.grade === 5 || x.grade === 6; });
        if (optIdx === 0 && (p.bag.neidan > 0 || p.skills.yishu.lv >= 45)) {
          if (p.bag.neidan > 0) LS.State.consumeItem(p, "neidan", 1);
          var savePool = (Math.random() < 0.72 || !midManuals.length) ? lowManuals : midManuals;
          var m = LS.State.pick(savePool.length ? savePool : LS.Data.MANUALS);
          var lr = LS.State.learnManual(p, m, false);
          p.fame += 16;
          LS.State.recordLife(p, "荒野救治垂死前辈，获赠《" + lr.label + "》", { kindness: 7, karma: -8 }, true);
          LS.State.addLog("important", prefix + "你竭力施救垂死老者，对方感念大恩，临别赠你《" + lr.label + "》！");
        } else if (optIdx === 2) {
          var elderChk = this.rollCheck(p, LS.Combat.calcPower(p), 52, "防备老者临终反扑");
          var woundNote = "";
          if (!elderChk.ok) {
            LS.Combat.inflictWound(p, LS.Data.BODY_PARTS[1], LS.State.randInt(10, 18), LS.State.randInt(6, 12), null);
            p.poisons.stagnant = LS.State.clamp((p.poisons.stagnant || 0) + 12, 0, 100);
            woundNote = "（老者回光返照拼死反扑，震伤你的躯干并透入残毒！）";
          }
          if (p.alive) {
            var gainW = LS.State.randInt(400, 1800);
            LS.State.addWen(p, gainW);
            p.infamy += 14;
            var robPool = (Math.random() < 0.82 || !midManuals.length) ? lowManuals : midManuals;
            var m2 = LS.State.pick(robPool.length ? robPool : LS.Data.MANUALS);
            var lr2 = LS.State.learnManual(p, m2, true);
            LS.State.recordLife(p, "荒僻处趁人之危结果重伤老者，夺钱" + LS.State.fmtWen(gainW) + "与《" + lr2.label + "》", { kindness: -10, karma: 14 }, true);
            LS.State.addLog("combat", prefix + "你心狠手辣趁火打劫，夺得 " + LS.State.fmtWen(gainW) + " 及血迹斑斑的《" + lr2.label + "》！" + woundNote, elderChk.tag);
            var terNow = LS.World.getTerrainAt(p.x, p.y, p.z);
            var witnesses = s.npcs.filter(function (o) { return o.alive && !o.prison && o.x === p.x && o.y === p.y && o.z === p.z; });
            if ((terNow && (terNow.hasMarket || terNow.id === "road")) || witnesses.length > 0) {
              p.bounty = Math.min(200, (p.bounty || 0) + 4);
              if (LS.World && LS.World.handleCrimeExposed) {
                LS.World.handleCrimeExposed(p, witnesses[0] || p, "robbery", "荒僻处杀人夺财遭人目击");
              }
            }
          }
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
          if (h.sensitivity > 74) h.sensitivity = LS.State.clamp(h.sensitivity - 3, 68, 100);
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
        } else {
          // v2.1.2 废除 NPC 探墓 0/1 硬门槛与凭空刷工具：改按大五连续概率，且缺火折铁锹须实打实扣款自购
          var tProf = this.getPersonalityProfile ? this.getPersonalityProfile(actor) : { expBias: 1, evilBias: 0.6, chaosBias: 1 };
          var aFacT = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
          var rightDamp = (aFacT && (aFacT.righteous || aFacT.line === "court")) ? 0.22 : 1.0;
          var tombProb = LS.State.clamp(0.055 * tProf.expBias * (0.40 + 0.75 * tProf.evilBias) * tProf.chaosBias * rightDamp, 0.003, 0.22);
          if (Math.random() < tombProb) {
            var targetG = gravesHere[0];
            if (targetG.isDungeon && (targetG.depth || 0) === 0) {
              var needTorch = (actor.bag.torch || 0) < 1;
              var needShovel = (actor.bag.shovel || 0) < 1;
              var toolFee = (needTorch ? 45 : 0) + (needShovel ? 180 : 0);
              if (toolFee > 0) {
                if (!LS.State.payWen(actor, toolFee, true)) return false;
                if (needTorch) LS.State.addItem(actor, "torch", 1);
                if (needShovel) LS.State.addItem(actor, "shovel", 1);
              }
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
      }

      if (actor.isPlayer) {
        var curTer = LS.World.getTerrainAt(x, y, z);
        var isWildOrDeep = !curTer || !curTer.hasMarket || z !== 0;
        var sCurEnv = LS.State.current;
        var tickNow = sCurEnv ? sCurEnv.tick : 1;
        // v2.1.2 进一步收紧荒野奇遇稀缺度，残图仅指向地图真实潜藏节点，绝不凭空造墓
        if (isWildOrDeep && tickNow >= (actor.dyingElderCdTick || 0) && Math.random() < 0.003) {
          actor.dyingElderCdTick = tickNow + 270;
          this.pushUrgent({
            type: "dying_elder",
            title: "荒僻险地偶遇重伤垂死的白发武者",
            desc: "你在人迹罕至处撞见一名浑身浴血的老武者靠石喘息，怀中似揣着一册秘籍。救人需耗九转护脉丹或高明医术；趁火打劫须防其临终反扑，且损阴德结恶名。",
            options: ["耗丹药/医术救治", "多一事不如少一事", "趁火打劫杀人夺经"]
          });
          return true;
        }
        if (tickNow >= (actor.secretMapCdTick || 0) && Math.random() < 0.0035) {
          var realMapSpots = [];
          for (var mx = -6; mx <= 6; mx++) {
            for (var my = -6; my <= 6; my++) {
              [-2, -1, 1, 2].forEach(function (mz) {
                var exNd = LS.World.getSparseNode(mx, my, mz, false);
                if (exNd && exNd.resource) {
                  if (exNd.resource.stock > 0) realMapSpots.push({ x: mx, y: my, z: mz });
                  return;
                }
                if (LS.World.getPotentialResource(mx, my, mz)) {
                  realMapSpots.push({ x: mx, y: my, z: mz });
                }
              });
            }
          }
          if (realMapSpots.length > 0) {
            var spPick = LS.State.pick(realMapSpots);
            actor.secretMapCdTick = tickNow + 180;
            this.pushUrgent({
              type: "secret_map",
              title: "落魄老山客兜售深层秘藏残图",
              desc: "一名满身泥腥的老汉神神秘秘凑近，愿以 3两200文 出售一处深层矿脉或古墓的真实堪舆坐标。",
              tx: spPick.x,
              ty: spPick.y,
              tz: spPick.z,
              options: ["花 3两200文 买下坐标", "挥手驱离"]
            });
            return true;
          }
        }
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

    // =========================================================================
    // v2.1.1 全因素连续概率权重人际推演引擎（废除 0/1 开关与死选第一名，全候选动作同池抽签）
    // W(a) = W_base * M_性格 * M_关系 * M_处境利益 * M_身份与风险 * M_能力特长 * M_近期衰减
    // =========================================================================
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
      var tick = s.tick || 1;
      if (!actor.socialCd || typeof actor.socialCd !== "object") actor.socialCd = {};

      // 1. 随机洗牌抽样 + v2.1.2 优先回捞已敬酒铺垫目标 & 洛州(0,0,0)官差优先盯防同格通缉犯
      var shuffle = function (arr) {
        var copy = arr.slice();
        for (var i = copy.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
        }
        return copy;
      };
      var priorityList = [];
      var priorityIds = {};
      if (actor.schemingTargetId && (actor.schemingUntilTick || 0) >= tick) {
        for (var si = 0; si < validPeers.length; si++) {
          if (validPeers[si].id === actor.schemingTargetId) {
            priorityList.push(validPeers[si]);
            priorityIds[validPeers[si].id] = true;
            break;
          }
        }
      }
      if (actor.x === 0 && actor.y === 0 && actor.z === 0 && actor.factionId === "gov_luozhou") {
        var wantedPeers = shuffle(validPeers.filter(function (o) {
          return !priorityIds[o.id] && (o.bounty || 0) >= 3 && o.factionId !== "gov_luozhou";
        }));
        for (var wi = 0; wi < Math.min(3, wantedPeers.length); wi++) {
          priorityList.push(wantedPeers[wi]);
          priorityIds[wantedPeers[wi].id] = true;
        }
      }
      var knownList = [];
      var otherList = [];
      validPeers.forEach(function (o) {
        if (priorityIds[o.id]) return;
        var r = actor.relLedger && actor.relLedger[o.id];
        if (r && ((r.favor || 0) >= 15 || (r.hatred || 0) >= 15 || (r.grace || 0) >= 15 || r.title)) {
          knownList.push(o);
        } else {
          otherList.push(o);
        }
      });
      var sample = priorityList.slice(0, 4);
      var remSlots = 6 - sample.length;
      var kTake = Math.min(2, remSlots, knownList.length);
      sample = sample.concat(shuffle(knownList).slice(0, kTake));
      sample = sample.concat(shuffle(otherList).slice(0, Math.max(0, 6 - sample.length)));
      if (sample.length < 6) {
        var pickedIds = {};
        sample.forEach(function (o) { pickedIds[o.id] = true; });
        shuffle(validPeers).forEach(function (o) {
          if (sample.length < 6 && !pickedIds[o.id]) {
            sample.push(o);
            pickedIds[o.id] = true;
          }
        });
      }

      var prof = this.getPersonalityProfile(actor);
      var actorFac = actor.factionId ? LS.State.getFaction(actor.factionId) : null;
      var isRighteousMember = !!(actorFac && (actorFac.righteous || actorFac.line === "court"));
      var myPow = LS.Combat.calcPower(actor);
      var myTeamPow = this.calcActorTeamPower(actor);
      var myBestSk = LS.Combat.getBestCombatSkill(actor);
      var myCash = LS.State.getWen(actor);
      var myTotalWen = LS.State.getTotalWen(actor);
      var myStanceScore = prof.stanceScore;

      // 本地治安与属地威慑（设合理封顶，防止城内无限叠高把人逼死）
      var x = actor.x, y = actor.y, z = actor.z;
      var t = LS.World.getTerrainAt(x, y, z);
      var turfFac = LS.World.getFactionAt(x, y, z);
      var turfDet = 0;
      if (x === 0 && y === 0 && z === 0) {
        var nd0 = LS.World.getSparseNode(0, 0, 0, false);
        var sec0 = (nd0 && nd0.security !== undefined) ? nd0.security : 80;
        var cops0 = LS.World.getGovOfficersAt ? LS.World.getGovOfficersAt(0, 0, 0).length : 0;
        turfDet = LS.State.clamp(Math.round(sec0 * 0.45) + Math.min(4, cops0) * 12, 0, 90);
      } else if (turfFac && turfFac.line === "jianghu") {
        turfDet = (actor.factionId === turfFac.id) ? 55 : 32;
      } else if (t.hasMarket && z === 0) {
        turfDet = 26;
      }

      var statusBag =
        (isRighteousMember ? 28 : 0) +
        ((actor.estates && actor.estates.length > 0) ? 16 : 0) +
        ((actor.fame || 0) >= 60 ? 10 : 0);

      var getCdM = function (tid, act) {
        var last = actor.socialCd[tid + ":" + act];
        if (!last) return 1.0;
        var diffD = tick - last;
        if (diffD >= 30) return 1.0;
        return 0.08 + 0.92 * (Math.max(0, diffD) / 30);
      };
      var setCd = function (tid, act) {
        actor.socialCd[tid + ":" + act] = tick;
      };

      var hasLivingSpouse = function (ac) {
        var ks = Object.keys(ac.relLedger || {});
        for (var i = 0; i < ks.length; i++) {
          var rl = ac.relLedger[ks[i]];
          if (rl && rl.title && rl.title.indexOf("伴侣") !== -1) {
            var sp = LS.State.findActor(ks[i]);
            if (sp && sp.alive) return true;
          }
        }
        return false;
      };
      var actorHasSpouse = !actor.isPlayer && hasLivingSpouse(actor);
      var actorPartyLead = LS.State.getPartyLeader(actor);
      var actorPartyCnt = LS.State.getPartyMembers(actorPartyLead, true).length;
      var poisonSrc = LS.Combat.getAttackPoisonType(actor) || (actor.skills.dushu.lv >= 30 ? "stagnant" : null);

      // 2. 构建统一加权抽签池（含静默跳过、正向/重关系社交、公职拿人、明面冲突、暗中阴招；五维共同发力）
      var pool = [];
      var playerLockedLegal = !!(actor.isPlayer && actor.jobId && actor.jobId !== "auto");
      var skipW = 26 * (0.55 + 0.55 * prof.d) * (0.65 + 0.50 * (prof.loneBias || 1)) * (0.65 + 0.45 * (prof.steadyBias || 1)) *
        (0.70 + 0.40 * (prof.calmBias || 1)) * (1 + turfDet / 105) * (1 + statusBag / 85);
      pool.push({ act: "skip", target: null, w: skipW, cat: "skip" });

      var peerNorm = 1 / Math.max(1, sample.length * 0.48);

      sample.forEach(function (target) {
        var myRel = LS.State.getRel(actor, target.id, target.name);
        var theirRel = LS.State.getRel(target, actor.id, actor.name);
        var favor = myRel.favor || 0;
        var hatred = myRel.hatred || 0;
        var grace = myRel.grace || 0;
        var sameSect = !!(actor.factionId && actor.factionId === target.factionId);
        var oppPow = LS.Combat.calcPower(target);
        var oppTeamPow = self.calcActorTeamPower(target);
        var tStanceScore = LS.State.calcStanceScore ? LS.State.calcStanceScore(target.hidden) : 50;
        var affM = self.curve(100 - Math.abs(myStanceScore - tStanceScore) * 1.6, 0.45, 1.55, false);

        var tWounds = LS.State.totalWounds(target).sum;
        var tPoisons = LS.State.totalPoisons(target);
        var tCangue = !!(target.cangue || (target.cangueDays || 0) > 0);
        var tCash = LS.State.getWen(target);
        var tTotalWen = LS.State.getTotalWen(target);
        var hasBook = self.hasValuableStealableManual(target, actor);
        var peerColleague = self.hasSameCityShopRivalry(actor, target) ||
          ((actor.roleTag === "坐堂名医" || actor.roleTag === "铸兵名匠") && target.roleTag === actor.roleTag);
        var colleagueBondM = (peerColleague && hatred < 15) ? (0.80 + 0.65 * prof.goodBias * prof.socBias) : 1.0;

        // --- A. 正向与正常社交（吃 goodBias / socBias / calmBias / 同行相惜） ---
        if (hatred < 65) {
          var befW = 7.2 * prof.goodBias * prof.socBias * affM * colleagueBondM *
            (hatred >= 15 ? 0.25 : 1.0) * (favor >= 25 ? 1.25 : 1.0) * (sameSect ? 1.25 : 1.0) *
            getCdM(target.id, "befriend") * peerNorm;
          pool.push({ act: "befriend", target: target, w: befW, cat: "pos" });
        }

        if ((!actor.isPlayer || actor.trainFocus !== "solo") &&
            oppPow >= myPow * 0.65 && oppPow <= Math.max(myPow * 1.42, myPow + 22) &&
            LS.Combat.canInitiateSpar(actor) && LS.Combat.canAcceptSpar(target, actor)) {
          var sparW = 8.0 * (0.45 + 0.45 * prof.socBias + 0.25 * prof.expBias) * (actor.intent === "martial" ? 1.55 : 0.85) *
            (hatred >= 20 ? 0.22 : 1.0) * getCdM(target.id, "spar") * peerNorm;
          pool.push({ act: "spar", target: target, w: sparW, cat: "pos" });
        }

        if (tWounds >= 20 || (tTotalWen < 120 && myCash >= 300)) {
          var helpBond = 0.25 + (Math.max(0, favor) + grace) / 40 + (sameSect ? 0.45 : 0);
          var helpW = 9.5 * prof.goodBias * (0.65 + 0.40 * prof.socBias) * helpBond * (hatred >= 25 ? 0.15 : 1.0) *
            getCdM(target.id, "grace_help") * peerNorm;
          pool.push({ act: "grace_help", target: target, w: helpW, cat: "pos" });
        }

        var tSkLv = (target.skills && myBestSk && target.skills[myBestSk.id]) ? target.skills[myBestSk.id].lv : 0;
        if (myBestSk && myBestSk.lv >= 22 && myBestSk.lv >= tSkLv + 12 && hatred < 20) {
          var mentW = 5.5 * prof.goodBias * prof.socBias * colleagueBondM * (sameSect ? 1.85 : 0.72) *
            (favor >= 18 ? 1.45 : 0.70) * getCdM(target.id, "mentor") * peerNorm;
          pool.push({ act: "mentor", target: target, w: mentW, cat: "pos" });
        }

        var maxHat = Math.max(hatred, theirRel.hatred || 0);
        var bloodFeud = /血仇|杀父|血辱|叛徒|贪墨死仇/.test((myRel.title || "") + (theirRel.title || ""));
        if (maxHat >= 12 && maxHat <= 55 && !bloodFeud) {
          var recW = 11 * prof.goodBias * prof.socBias * (prof.calmBias || (1.35 - 0.45 * prof.n)) *
            getCdM(target.id, "reconcile") * peerNorm;
          pool.push({ act: "reconcile", target: target, w: recW, cat: "pos" });
        }

        // NPC 自主重关系：结义、结缘成亲、组建 2~3 人江湖小队
        if (!actor.isPlayer && !target.isPlayer) {
          if (favor >= 50 && (theirRel.favor || 0) >= 40 && hatred < 15 && (theirRel.hatred || 0) < 15 && !myRel.title && !theirRel.title) {
            var swW = 10 * prof.goodBias * prof.socBias * affM * getCdM(target.id, "npc_sworn") * peerNorm;
            pool.push({ act: "npc_sworn", target: target, w: swW, cat: "pos" });
          }
          if (!actorHasSpouse && favor >= 56 && (theirRel.favor || 0) >= 46 && hatred < 15 && (theirRel.hatred || 0) < 15 &&
              LS.State.canBeLovers(actor, target) && !/亲子|生父|生母|义父|义子|伴侣|仇/.test((myRel.title || "") + (theirRel.title || "")) &&
              !hasLivingSpouse(target)) {
            var vowM = (actor.factionId === "sect_shaolin" || target.factionId === "sect_shaolin") ? 0.14 : 1.0;
            var romW = 9 * prof.socBias * (0.65 + 0.45 * (prof.sensBias || 1)) * affM * vowM * getCdM(target.id, "npc_romance") * peerNorm;
            pool.push({ act: "npc_romance", target: target, w: romW, cat: "pos" });
          }
          if (actor.roleTag !== "四方行商" && target.roleTag !== "四方行商" && actorPartyCnt < 3 &&
              !target.partyLeaderId && (!target.partyMembers || !target.partyMembers.length) &&
              (favor >= 46 || /义亲|伴侣/.test(myRel.title || "")) && hatred < 15) {
            var ptyW = 8.5 * prof.socBias * (0.6 + 0.55 * prof.expBias) * getCdM(target.id, "npc_party") * peerNorm;
            pool.push({ act: "npc_party", target: target, w: ptyW, cat: "pos" });
          }
        }

        // --- B. 公职捕盗 / 侠义拿人（目标有悬赏；洛州地面官差大幅强化盯防缉捕） ---
        if ((target.bounty || 0) >= 3 && !sameSect) {
          var isLuozhouCop = (x === 0 && y === 0 && z === 0 && actor.factionId === "gov_luozhou");
          var hunterM = isLuozhouCop ? 5.2 : (actor.factionId === "gov_luozhou" ? 2.6 : (isRighteousMember ? 1.35 : 0.35));
          var capPowM = myTeamPow >= oppTeamPow * 0.82 ? 1.45 : 0.22;
          var dutyW = 9.5 * (0.45 + Math.min(2.4, target.bounty / 12)) * prof.orderBias * hunterM * capPowM *
            getCdM(target.id, "duty") * peerNorm;
          pool.push({ act: "duty", target: target, w: dutyW, cat: "open" });
        }

        // --- C. 敌对与阴谋动作（同行温和化+五维分化、高仁善非线性陡降、未反目重关系极严底线、敬酒铺垫闭环、玩家与NPC同权） ---
        var sectRival = false;
        if (sameSect && actorFac && actor.rankLv >= 1 && target.rankLv === actor.rankLv + 1) {
          var slotInfo = LS.World.getRankSlotInfo(actorFac, target.rankLv);
          sectRival = slotInfo.holders.length >= slotInfo.cap;
        }

        var revDrive = hatred >= 20 ? ((0.45 + hatred / 28) * (0.70 + 0.45 * (prof.sensBias || 1))) : 0.04;
        var rivDrive = sectRival
          ? (0.52 * prof.expBias * (0.65 + 0.45 * (prof.sensBias || 1)))
          : (peerColleague ? (0.18 * prof.greedBias * (0.65 + 0.45 * (prof.sensBias || 1))) : 0.05);
        var greedDrive = (tCash >= 200 || hasBook)
          ? ((myTotalWen < 900 ? 1.45 : 0.42) * prof.greedBias * (tCash >= 200 ? Math.min(1.85, tCash / 1300 + 0.40) : 0.82))
          : 0.03;
        var hostileDrive = Math.max(revDrive, rivDrive, greedDrive);

        // 唯有深仇血恨 (>=70) 或断粮绝境 (starveDays >= 4) 方可顶穿高仁善者的良知底线；平时恶性动作采用陡降 viciousBias
        var inDesperation = hatred >= 70 || (actor.starveDays || 0) >= 4;
        var viciousUseBias = inDesperation
          ? Math.max(prof.evilBias, 0.32)
          : (prof.viciousBias !== undefined ? prof.viciousBias : prof.evilBias);

        // 身份与同门软抑制 + 重关系（伴侣/义亲/师徒/亲子/救命恩人）未反目前极严底线
        var moralResist = (isRighteousMember ? 0.28 : 1.0) * (sameSect ? 0.32 : 1.0);
        if (hatred >= 75) moralResist = Math.max(moralResist, 0.60);
        var relTitlesBoth = (myRel.title || "") + "|" + (theirRel.title || "");
        var isHeavyBond = /伴侣|义亲|结义|师徒|师父|徒弟|亲子|义子|义父|生父|生母|救命恩人/.test(relTitlesBoth);
        var bondResist = (isHeavyBond && hatred < 45)
          ? 0.012
          : (favor >= 50 ? 0.08 : (favor >= 30 ? 0.22 : (favor >= 15 ? 0.55 : 1.0)));

        var localDet = turfDet;
        if (t.hasMarket && z === 0 && !(x === 0 && y === 0)) {
          var shopDefs = (LS.Industry && LS.Industry.getActiveShopDefendersAt) ? LS.Industry.getActiveShopDefendersAt(x, y, 0).length : 0;
          localDet = LS.State.clamp(18 + Math.min(4, shopDefs) * 12, 0, 62);
        }
        var turfOpenM = Math.max(0.10, 1 - localDet / 105) * Math.max(0.26, 1 - statusBag / 96);
        var turfCovertM = Math.max(0.24, 1 - localDet / 155) * Math.max(0.32, 1 - statusBag / 108);
        var vulnM = (tCangue ? 1.85 : 1.0) * (tWounds >= 45 ? 1.40 : 1.0) * (tPoisons >= 25 ? 1.25 : 1.0);
        var powRatio = myTeamPow / Math.max(10, oppTeamPow);
        var openPowM = LS.State.clamp(powRatio * 0.85, 0.14, 2.1);
        var covertPowM = powRatio < 1.0 ? 1.38 : 0.72;
        var hasPaved = (actor.schemingTargetId === target.id && (actor.schemingUntilTick || 0) >= tick);

        // 1) 戴枷落井下石
        if (tCangue && !playerLockedLegal && (hatred >= 20 || sectRival || peerColleague)) {
          var mockW = 8.5 * Math.max(revDrive, rivDrive) * prof.evilBias * (0.65 + 0.55 * (prof.sensBias || 1)) * moralResist * bondResist *
            getCdM(target.id, "cangue_mock") * peerNorm;
          pool.push({ act: "cangue_mock", target: target, w: mockW, cat: "scheme" });
        }

        // 2) 明火执仗（约战/寻仇/荒野劫掠；挂机主角未锁合法饭碗时按自身五维同权触发）
        if (LS.Combat.canInitiateCombat(actor) && (!playerLockedLegal || hatred >= 45)) {
          var openMotive = (revDrive >= greedDrive) ? "revenge" : "greed";
          var openW = 11.0 * hostileDrive * viciousUseBias * prof.chaosBias * prof.emoMult *
            moralResist * bondResist * turfOpenM * openPowM * vulnM *
            getCdM(target.id, "open_strike") * peerNorm;
          pool.push({ act: "open_strike", target: target, motive: openMotive, w: openW, cat: "open" });
        }

        // 3) 顺手牵羊（物理前提：对方有钱或有可偷秘籍）
        if ((tCash >= 150 || hasBook) && !playerLockedLegal) {
          var stSkillM = self.curve(actor.skills.qiaogong.lv * 0.50 + actor.skills.qinggong.lv * 0.35 + actor.attrs.agi * 0.30, 0.25, 1.80, false);
          var stealW = 11.5 * greedDrive * prof.evilBias * prof.chaosBias * (0.65 + 0.45 * prof.expBias) * moralResist * bondResist *
            turfCovertM * stSkillM * getCdM(target.id, "steal") * peerNorm;
          pool.push({ act: "steal", target: target, w: stealW, cat: "scheme" });
        }

        // 4) 暗中阴谋池：虚与委蛇 / 借武藏毒 / 茶水投毒 / 反间挑拨 / 暗市买凶（挂机主角同权参与，四大后手共享 hasPaved 高倍收网加成）
        if (!playerLockedLegal) {
          var schemeBaseDrive = Math.max(revDrive, rivDrive, greedDrive * 0.45);
          var canFollowScheme = !!poisonSrc || (actor.bag && actor.bag.venom > 0) || actor.skills.dushu.lv >= 30 || validPeers.length >= 2 || myTotalWen >= 22000;

          var targetWary = ((theirRel.hatred || 0) >= 15 || (theirRel.favor || 0) < 18);
          if (!hasPaved && !actor.schemingTargetId && canFollowScheme && targetWary && myCash >= 120) {
            var paveSkM = self.curve(actor.skills.koucai.lv * 0.55 + actor.attrs.int * 0.45, 0.22, 1.75, false);
            var paveW = 5.2 * schemeBaseDrive * viciousUseBias * (0.55 + 0.55 * (prof.calmBias || 1)) *
              moralResist * bondResist * turfCovertM * covertPowM * paveSkM *
              getCdM(target.id, "pave_toast") * peerNorm;
            pool.push({ act: "pave_toast", target: target, w: paveW, cat: "scheme" });
          }

          if (poisonSrc && LS.Combat.canInitiateSpar(actor) && LS.Combat.canAcceptSpar(target, actor)) {
            var spSkM = self.curve(actor.skills.dushu.lv * 0.65 + actor.attrs.int * 0.35, 0.28, 1.90, false);
            var spW = 7.2 * schemeBaseDrive * (hasPaved ? 3.5 : 0.68) * viciousUseBias *
              moralResist * bondResist * turfCovertM * spSkM *
              getCdM(target.id, "scheme_spar") * peerNorm;
            pool.push({ act: "scheme_spar", target: target, w: spW, cat: "scheme" });
          }

          if ((actor.bag && actor.bag.venom > 0) || actor.skills.dushu.lv >= 30) {
            var tpSkM = self.curve(actor.skills.dushu.lv * 0.70 + ((actor.bag && actor.bag.venom > 0) ? 25 : 0), 0.28, 1.90, false);
            var tpW = 6.5 * schemeBaseDrive * (hasPaved ? 3.6 : 0.72) * viciousUseBias * prof.chaosBias *
              moralResist * bondResist * turfCovertM * covertPowM * tpSkM *
              getCdM(target.id, "tea_poison") * peerNorm;
            pool.push({ act: "tea_poison", target: target, w: tpW, cat: "scheme" });
          }

          if (validPeers.length >= 2) {
            var disSkM = self.curve(actor.skills.koucai.lv * 0.70 + actor.attrs.int * 0.30, 0.18, 1.65, false);
            // 圆滑但心胸偏窄的同行更倾向于背地挑拨是非抢口碑，而非直接杀人下毒
            var colleagueGossipM = (peerColleague && hatred < 35) ? 1.75 : 1.0;
            var disW = 5.2 * Math.max(revDrive, rivDrive) * (hasPaved ? 2.8 : 0.85) * prof.evilBias * prof.socBias * colleagueGossipM *
              moralResist * bondResist * turfCovertM * disSkM *
              getCdM(target.id, "discord") * peerNorm;
            pool.push({ act: "discord", target: target, w: disW, cat: "scheme" });
          }

          if (myTotalWen >= 22000) {
            var assW = 5.8 * Math.max(revDrive, rivDrive) * (hasPaved ? 2.6 : 0.78) * viciousUseBias *
              moralResist * bondResist * (localDet >= 40 ? 1.25 : 0.65) * covertPowM *
              getCdM(target.id, "assassin") * peerNorm;
            pool.push({ act: "assassin", target: target, w: assW, cat: "scheme" });
          }
        }
      });

      // 3. 统一轮盘赌抽签执行
      var chosen = this.weightedPick(pool);
      if (!chosen || chosen.act === "skip" || !chosen.target) {
        if (s.auditStats) s.auditStats.socialSkip = (s.auditStats.socialSkip || 0) + 1;
        return false;
      }

      var target = chosen.target;
      var act = chosen.act;
      var silent = !actor.isPlayer && !target.isPlayer;
      var hasPavedNow = (actor.schemingTargetId === target.id && (actor.schemingUntilTick || 0) >= tick);
      setCd(target.id, act);

      if (s.auditStats) {
        if (chosen.cat === "pos") s.auditStats.socialPositive = (s.auditStats.socialPositive || 0) + 1;
        else if (chosen.cat === "open") s.auditStats.socialOpen = (s.auditStats.socialOpen || 0) + 1;
        else if (chosen.cat === "scheme") {
          s.auditStats.socialScheme = (s.auditStats.socialScheme || 0) + 1;
          s.auditStats.schemes = (s.auditStats.schemes || 0) + 1;
        }
      }

      // --- 执行分支：正向与重关系社交 ---
      if (act === "befriend") {
        LS.Events.Economy.npcBefriend(actor, target);
        return true;
      }
      if (act === "spar") {
        if (target.isPlayer) {
          LS.State.addLog("combat", "【同格邀战】【" + actor.name + "】（" + actor.rank + "）见你武骨不俗，拱手邀你点到为止拆招切磋！");
        }
        LS.Combat.resolveDuel(actor, target, false, silent);
        return true;
      }
      if (act === "grace_help") {
        if (LS.State.totalWounds(target).sum >= 20) {
          LS.Data.BODY_PARTS.forEach(function (bp) {
            target.wounds[bp.id].ext = Math.max(0, target.wounds[bp.id].ext - 6);
          });
          LS.State.adjustRel(target, actor, { grace: 10, favor: 8 });
          if (target.isPlayer) {
            LS.State.addLog("important", "【故友赠药】【" + actor.name + "】见你带伤在身，慨然解囊赠药替你包扎外伤。");
          } else if (actor.isPlayer) {
            LS.State.addLog("normal", "【仗义施药】你见【" + target.name + "】带伤在身，取出伤药替其敷治包扎（对方深感大恩）。");
          }
        } else if (LS.State.getWen(actor) >= 300) {
          var giftW = Math.min(200, Math.round(LS.State.getWen(actor) * 0.2));
          if (giftW > 0 && LS.State.payWen(actor, giftW, false)) {
            LS.State.addWen(target, giftW);
            LS.State.adjustRel(target, actor, { grace: 10, favor: 10 });
            if (target.isPlayer) {
              LS.State.addLog("important", "【雪中送炭】【" + actor.name + "】见你囊中羞涩，顺手接济了 " + LS.State.fmtWen(giftW) + " 盘缠。");
            } else if (actor.isPlayer) {
              LS.State.addLog("normal", "【解囊接济】你见【" + target.name + "】落魄缺钱，顺手接济 " + LS.State.fmtWen(giftW) + "。");
            }
          }
        }
        return true;
      }
      if (act === "mentor") {
        LS.Events.Economy.npcMentor(actor, target);
        return true;
      }
      if (act === "reconcile") {
        LS.Events.Economy.npcReconcile(actor, target);
        return true;
      }
      if (act === "npc_sworn") {
        LS.Events.Economy.npcSwornBond(actor, target);
        return true;
      }
      if (act === "npc_romance") {
        LS.Events.Economy.npcRomanceBond(actor, target);
        return true;
      }
      if (act === "npc_party") {
        LS.Events.Economy.npcFormParty(actor, target);
        return true;
      }

      // --- 执行分支：公职/侠义捕盗 ---
      if (act === "duty") {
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

      // --- 执行分支：明火执仗 ---
      if (act === "open_strike") {
        var motive = chosen.motive || "revenge";
        if (actor.isPlayer && motive === "revenge") {
          this.pushUrgent({
            type: "nemesis_hunt",
            npcId: target.id,
            title: "狭路撞见宿敌【" + target.name + "】",
            desc: "仇家【" + target.name + "】（" + target.rank + "，预估战力 " + LS.Combat.calcPower(target) + "）就在眼前！",
            options: ["拔刃生死决战", "破财 3 两赔礼缓颊", "施展轻功抽身遁走"]
          });
          return true;
        }
        if (actor.isPlayer && motive === "greed") {
          LS.State.addLog("combat", "【恶念劫道】见【" + target.name + "】钱袋丰厚，你按捺不住心底凶性，拔刃拦路劫掠！");
        }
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

      // --- 执行分支：戴枷落井下石与暗中阴招 ---
      if (act === "cangue_mock") {
        target.fame = Math.max(0, (target.fame || 0) - 6);
        target.poisons.stagnant = LS.State.clamp((target.poisons.stagnant || 0) + 12, 0, 100);
        if (target.isPlayer) {
          LS.State.addLog("combat", "【戴枷受辱】你项戴木枷动弹不得，仇家【" + actor.name + "】路过冷笑羞辱，趁乱弹入一缕阴损郁毒（郁毒+12，声望-6）！");
        }
        return true;
      }

      if (act === "steal") {
        LS.Combat.stealFromNpc(actor, target);
        return true;
      }

      if (act === "pave_toast") {
        LS.State.payWen(actor, 120, false);
        actor.schemingTargetId = target.id;
        actor.schemingUntilTick = tick + 25;
        // v2.1.2 敬酒铺垫前摇不再刷入正式 lifeLedger，仅在真正发难得手或败露时记入生平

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
            LS.State.adjustRel(target, actor, { hatred: 16, favor: -14 });
            if (actor.isPlayer) {
              LS.State.addLog("combat", "【笑里藏刀被看破】你端酒向【" + target.name + "】虚情示好，不料对方目光如炬冷冷看穿了你的城府！");
            }
          }
        } else {
          LS.State.adjustRel(target, actor, { favor: 14, hatred: -12 });
          if (target.isPlayer) {
            LS.State.addLog("normal", "【把酒言欢】【" + actor.name + "】主动买来好酒熟肉与你把盏言欢，言辞恳切热络（你对其好感略增）。");
          } else if (actor.isPlayer) {
            LS.State.addLog("normal", "【虚与委蛇】你花 120文 置酒向【" + target.name + "】赔笑示好，成功麻痹了其戒心。");
          }
        }
        return true;
      }

      if (act === "scheme_spar") {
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

        var stealth = Math.round(actor.skills.dushu.lv * 0.55 + actor.attrs.int * 0.45 + (hasPavedNow ? 14 : 0));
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

      if (act === "tea_poison") {
        if (hasPavedNow) actor.schemingTargetId = null;
        LS.Combat.poisonNpc(actor, target);
        return true;
      }

      if (act === "discord") {
        if (hasPavedNow) actor.schemingTargetId = null;
        LS.Events.Economy.sowDiscord(actor, target);
        return true;
      }

      if (act === "assassin") {
        if (hasPavedNow) actor.schemingTargetId = null;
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
