(function (LS) {
  "use strict";

  LS.Combat = LS.Combat || {};
  LS.Events = LS.Events || {};
  LS.Events.Economy = LS.Events.Economy || {};

  // =========================================================================
  // 1. 正邪双轨交互动词（逼供、暗窃、投毒、请教破障、藏经阁请书、支取盘缠、亲密婚育）
  // =========================================================================
  LS.extend(LS.Combat, {
    tortureForManual: function (captor, victim, fromDuel) {
      if (!captor || !victim || !victim.alive) return "";
      if (!victim.manuals || victim.manuals.length === 0) {
        if (captor.isPlayer && !fromDuel) {
          LS.State.addLog("normal", "【" + victim.name + "】肚里并无半点秘籍墨水，拷问无果。");
        }
        return "";
      }

      var press = Math.round(captor.attrs.str * 0.5 + captor.infamy * 0.25 + captor.skills.dushu.lv * 0.3);
      var resist = Math.round(victim.attrs.wil * 0.85 + 15);
      var chk = LS.Events.rollCheck(captor, press, resist, "酷刑逼供");

      captor.infamy += 10;
      captor.hidden.karma = LS.State.clamp(captor.hidden.karma + 10, 0, 200);
      LS.State.adjustRel(victim, captor, { hatred: 68, fear: 35, favor: -70 }, "死仇");
      this.inflictWound(victim, LS.Data.BODY_PARTS[2], 14, 10, captor);

      // v2.1.1 补齐正道/官府酷刑门规钩子（酷刑同门直接按大逆重罪废功逐出）
      if (captor.factionId && LS.World && LS.World.enforceSectDiscipline) {
        var sameSectTort = !!(victim.factionId && victim.factionId === captor.factionId);
        if (sameSectTort) {
          LS.World.enforceSectDiscipline(captor, "酷刑逼供同门【" + victim.name + "】", 3);
        } else if (victim.alive) {
          LS.World.enforceSectDiscipline(captor, "以酷刑折磨逼供【" + victim.name + "】", 2);
        }
      }

      if (chk.ok) {
        var rawM = LS.State.pick(victim.manuals).replace("·残篇", "");
        var meta = LS.Data.getManualMeta(rawM);
        if (meta) {
          var isFrag = Math.random() < 0.4;
          var lr = LS.State.learnManual(captor, meta, isFrag);
          LS.State.recordLife(captor, "酷刑拷问【" + victim.name + "】逼出《" + lr.label + "》", { kindness: -8, karma: 8 }, true);
          var text = captor.name + "以酷刑折磨逼供，" + victim.name + "熬不住筋骨寸断之苦，吐露了《" + lr.label + "》口诀！";
          if (!fromDuel && captor.isPlayer) LS.State.addLog("important", "【拷问夺经】" + text, chk.tag);
          return text;
        }
      } else {
        var failText = victim.name + "性情刚烈咬碎牙关，宁死不吐半句功法总纲！";
        if (!fromDuel && captor.isPlayer) LS.State.addLog("combat", "【逼供未果】" + failText, chk.tag);
        return failText;
      }
      return "";
    },

    stealFromNpc: function (thief, target) {
      if (!thief || !target || !thief.alive || !target.alive) return false;
      if (LS.State.isChild(target)) return false;
      thief.stamina = Math.max(0, thief.stamina - 10);
      var val = Math.round(thief.skills.qinggong.lv * 0.55 + thief.skills.qiaogong.lv * 0.45 + thief.attrs.agi * 0.5);
      var diff = Math.round(target.attrs.wil * 0.55 + target.attrs.agi * 0.45 + 22);
      var chk = LS.Events.rollCheck(thief, val, diff, "妙手暗窃");

      var sCur = LS.State.current;
      var playerWatching =
        sCur && sCur.player && sCur.player.alive &&
        !thief.isPlayer && !target.isPlayer &&
        sCur.player.x === thief.x && sCur.player.y === thief.y && sCur.player.z === thief.z;

      if (chk.ok) {
        var got = [];
        if (target.manuals.length > 0 && chk.diff >= 14 && Math.random() < 0.5) {
          var mName = LS.State.pick(target.manuals).replace("·残篇", "");
          var meta = LS.Data.getManualMeta(mName);
          if (meta) {
            var lr = LS.State.learnManual(thief, meta, false);
            got.push("秘籍《" + lr.label + "》");
          }
        }
        var targetWen = LS.State.getWen(target);
        var wenStolen = Math.min(targetWen, Math.max(15, Math.min(4500, Math.round(targetWen * 0.18) + LS.State.randInt(25, 260))));
        if (wenStolen > 0) {
          LS.State.payWen(target, wenStolen, false);
          LS.State.addWen(thief, wenStolen);
          got.push(LS.State.fmtWen(wenStolen));
        }
        thief.hidden.karma = LS.State.clamp(thief.hidden.karma + 4, 0, 200);
        if (LS.World && LS.World.getSparseNode) {
          var stNd = LS.World.getSparseNode(thief.x, thief.y, 0, false);
          if (stNd && stNd.security !== undefined) stNd.security = Math.max(20, stNd.security - 1);
        }
        LS.State.gainSkill(thief, "qiaogong", 2);
        LS.State.recordLife(thief, "暗中窃取【" + target.name + "】财物秘籍", { discipline: -3, kindness: -2 }, false);
        if (thief.isPlayer) {
          LS.State.addLog("important", "【顺手牵羊】你悄无声息摸走【" + target.name + "】怀中的" + (got.length ? got.join("与") : "几枚铜钱") + "，全身而退。", chk.tag);
        } else if (target.isPlayer) {
          LS.State.addLog("combat", "【财露遭窃】人群擦肩而过，你猛然惊觉钱袋一轻，已被【" + thief.name + "】顺走了" + (got.length ? got.join("与") : "些许铜钱") + "！", chk.tag);
          LS.State.adjustRel(target, thief, { hatred: 28, favor: -30 });
        } else if (playerWatching && Math.random() < 0.5) {
          LS.State.addLog("normal", "【同格目击】你眼角瞥见【" + thief.name + "】在人群中贴近【" + target.name + "】，袖口一翻悄然摸走了财物。");
        }
        return true;
      } else {
        thief.infamy += 6;
        LS.State.adjustRel(target, thief, { hatred: 32, favor: -35 });
        if (thief.factionId && LS.World && LS.World.enforceSectDiscipline) {
          LS.World.enforceSectDiscipline(thief, "当街行窃败露", 1);
        }
        if (thief.isPlayer) {
          LS.State.addLog("combat", "【行窃败露】你伸手探囊时被【" + target.name + "】一把扣住脉门，当场喝破拿贼！", chk.tag);
        } else if (target.isPlayer) {
          LS.State.addLog("combat", "【捉贼拿赃】【" + thief.name + "】鬼祟探手欲摸你钱袋，被你当场扣住手腕喝破！", chk.tag);
        } else if (playerWatching) {
          LS.State.addLog("combat", "【同格目击】【" + thief.name + "】行窃失手被【" + target.name + "】当街揪住拿问！");
        }
        if (LS.World && LS.World.handleCrimeExposed) {
          LS.World.handleCrimeExposed(thief, target, "theft", "当街行窃失手");
        } else {
          this.resolveDuel(target, thief, false, !thief.isPlayer && !target.isPlayer, { subduingCapture: true });
        }
        return false;
      }
    },

    poisonNpc: function (actor, target) {
      if (!actor || !target || !actor.alive || !target.alive) return false;
      var hasBagVenom = LS.State.consumeItem(actor, "venom", 1);
      if (!hasBagVenom && actor.skills.dushu.lv < 30) {
        if (actor.isPlayer) LS.State.addLog("normal", "行囊中无【奇毒散包】且毒术造诣不足（需30），无法配毒暗算。");
        return false;
      }

      var val = Math.round(actor.skills.dushu.lv * 0.75 + actor.attrs.agi * 0.4 + (hasBagVenom ? 22 : 0));
      var diff = Math.round(target.attrs.wil * 0.55 + target.skills.yishu.lv * 0.45 + 24);
      var chk = LS.Events.rollCheck(actor, val, diff, "暗中投毒");

      actor.hidden.karma = LS.State.clamp(actor.hidden.karma + 8, 0, 200);
      LS.State.gainSkill(actor, "dushu", 2);

      if (chk.ok) {
        var pObj = LS.State.pick(LS.Data.POISONS);
        var dose = LS.State.randInt(18, 36) + Math.round(actor.skills.dushu.lv * 0.25);
        target.poisons[pObj.id] = LS.State.clamp((target.poisons[pObj.id] || 0) + dose, 0, 100);
        LS.State.recordLife(actor, "暗施奇毒令【" + target.name + "】染上" + pObj.name, { kindness: -6, discipline: -2 }, false);
        if (actor.isPlayer) {
          LS.State.addLog("important", "【暗施奇毒】你借茶水风向悄然下毒，【" + target.name + "】浑然不觉间已染【" + pObj.name + " +" + dose + "】！", chk.tag);
        }
        return true;
      } else {
        actor.infamy += 12;
        LS.State.adjustRel(target, actor, { hatred: 52, favor: -50 }, "死仇");
        if (actor.factionId && LS.World && LS.World.enforceSectDiscipline) {
          LS.World.enforceSectDiscipline(actor, "暗施奇毒害人败露", 2);
        }
        if (actor.isPlayer) {
          LS.State.addLog("combat", "【下毒败露】【" + target.name + "】嗅出异香当场掀翻茶案，厉声喝破恶行！", chk.tag);
        } else if (target.isPlayer) {
          LS.State.addLog("combat", "【识破毒计】【" + actor.name + "】借敬茶暗弹毒粉，被你嗅出端倪当场掀案喝破！", chk.tag);
        }
        if (LS.World && LS.World.handleCrimeExposed) {
          LS.World.handleCrimeExposed(actor, target, "poison", "暗中投毒害人败露");
        } else {
          this.resolveDuel(target, actor, true, !actor.isPlayer && !target.isPlayer);
        }
        return false;
      }
    },

    askTeachManual: function (student, master, manualIdOrNull) {
      var s = LS.State.current;
      if (!student || !master || !student.alive || !master.alive || !s) return false;
      if ((master.busyUntilTick || 0) >= s.tick) {
        if (student.isPlayer) LS.State.addLog("normal", "【" + master.name + "】近日已耗神指点过他人，正闭目调息，改日再来求教吧。");
        return false;
      }
      if (student.teachCd && (student.teachCd[master.id] || 0) > s.tick) {
        if (student.isPlayer) LS.State.addLog("normal", "【" + master.name + "】摆手道：「前日所授尚需自行揣摩消化，勿要贪多嚼不烂。」（冷却剩余 " + (student.teachCd[master.id] - s.tick) + " 日）");
        return false;
      }

      var targetMeta = manualIdOrNull ? LS.Data.getManualMeta(manualIdOrNull) : null;
      if (!targetMeta && master.bookProgress) {
        var candIds = Object.keys(master.bookProgress).filter(function (bid) {
          var mPct = LS.State.getBookPct(master, bid);
          var sPct = LS.State.getBookPct(student, bid);
          return mPct > sPct + 1;
        });
        candIds.sort(function (a, b) {
          var hasA = student.bookProgress && student.bookProgress[a] ? 1 : 0;
          var hasB = student.bookProgress && student.bookProgress[b] ? 1 : 0;
          return hasB - hasA;
        });
        if (candIds.length) targetMeta = LS.Data.getManualMeta(candIds[0]);
      }

      if (!targetMeta) {
        if (student.isPlayer) LS.State.addLog("normal", "【" + master.name + "】并无参悟更深的秘籍可资点拨。");
        return false;
      }

      var rule = LS.Data.getGradeRule(targetMeta.grade);
      var masterPct = LS.State.getBookPct(master, targetMeta.id);
      var studentPct = LS.State.getBookPct(student, targetMeta.id);
      if (masterPct <= studentPct) {
        if (student.isPlayer) LS.State.addLog("normal", "【" + master.name + "】对《" + targetMeta.name + "》的参悟未深于你，难以指点。");
        return false;
      }

      var relM2S = LS.State.getRel(master, student.id, student.name);
      var isParentChild = (student.birthParentId === master.id || student.adoptedById === master.id || relM2S.title === "亲子" || relM2S.title === "义子");
      var isCloseBond = isParentChild || relM2S.favor >= 60 || /师徒|伴侣|义亲|结义|兄弟|姐妹/.test(relM2S.title || "");
      var sameSect = !!(student.factionId && student.factionId === master.factionId);

      var mProfTeach = LS.Events.getPersonalityProfile ? LS.Events.getPersonalityProfile(master) : { orderBias: 1, goodBias: 1, evilBias: 1, greedBias: 1 };
      if (targetMeta.grade <= 3 && targetMeta.factionId) {
        var ownerFac = LS.State.getFaction(targetMeta.factionId);
        if (master.factionId === targetMeta.factionId && !sameSect) {
          if (isParentChild) {
            var mh = master.hidden;
            var strictProb = LS.State.clamp(0.24 * mProfTeach.orderBias * (mh.discipline >= 68 ? 1.5 : 0.6), 0.04, 0.78);
            if (Math.random() < strictProb) {
              if (student.isPlayer) LS.State.addLog("normal", "【铁面奉公】【" + master.name + "】肃然道：「《" + targetMeta.name + "》乃本门镇派绝学，纵是骨肉亦不可违门规私传，你须拜入山门凭本事来学！」");
              return false;
            }
            if (mh.kindness < 30 && mh.discipline < 42 && Math.random() < 0.55) {
              if (student.isPlayer) LS.State.addLog("normal", "【" + master.name + "】眼神阴冷，对镇派孤本秘不示人。");
              return false;
            }
          } else {
            LS.State.adjustRel(master, student, { hatred: 65, favor: -60 }, "偷学死仇");
            if (student.isPlayer) {
              LS.State.addLog("combat", "【偷学追缴】【" + master.name + "】见你竟身怀【" + (ownerFac ? ownerFac.name : "本门") + "】镇派绝学《" + targetMeta.name + "》，勃然大怒：「何方宵小敢偷学我派不传之秘！」当场拔刃追缴！");
            }
            this.resolveDuel(master, student, true, !student.isPlayer);
            return false;
          }
        }
      }

      var needPay = 0;
      var freeReason = "";
      if (sameSect && student.rankLv >= rule.minRankLv && master.rankLv >= Math.max(2, student.rankLv)) {
        freeReason = "同门传功";
      } else if (isParentChild) {
        freeReason = "血脉喂招";
      } else if (isCloseBond && targetMeta.grade >= 4) {
        freeReason = "至交倾囊";
      } else if (targetMeta.grade <= 5) {
        if (student.isPlayer) {
          LS.State.addLog("normal", "【法不轻传】【" + master.name + "】冷然拂袖：「《" + targetMeta.name + "》乃" + rule.name + "上乘武学，岂是黄白之物可换？非本门核心或至亲师徒绝不轻授！」");
        }
        return false;
      } else {
        var greedMult = 0.72 + mProfTeach.greedBias * 0.35;
        needPay = Math.round(LS.State.randInt(rule.tuitionMin, rule.tuitionMax) * greedMult);
        if (targetMeta.grade === 6 && relM2S.favor < 20) {
          if (student.isPlayer) LS.State.addLog("normal", "【" + master.name + "】与你交情尚浅（六品功法需好感 ≥ 20），婉拒了你的求教。");
          return false;
        }
        if (!LS.State.payWen(student, needPay, true)) {
          if (student.isPlayer) LS.State.addLog("normal", "求教《" + targetMeta.name + "》需备束脩酒肉 " + LS.State.fmtWen(needPay) + "，囊中羞涩。");
          return false;
        }
        LS.State.addWen(master, needPay);
      }

      if (!isParentChild && master.hidden.kindness < 30 && student.attrs.int < 35 && Math.random() < 0.32) {
        this.inflictWound(student, LS.Data.BODY_PARTS[1], LS.State.randInt(3, 6), 0, null);
        if (student.isPlayer) LS.State.addLog("combat", "【师父嫌笨】【" + master.name + "】见你朽木不可雕，怒骂一声一脚将你踹出门外（躯干轻伤）！");
        return false;
      }

      master.busyUntilTick = s.tick + (master.isPlayer ? 0 : 3);
      master.busyTick = s.tick;
      student.stamina = Math.max(0, student.stamina - 12);
      if (!student.bookProgress || !student.bookProgress[targetMeta.id]) {
        LS.State.acquireManual(student, targetMeta, { secretTaught: isParentChild && targetMeta.grade <= 3 && !sameSect });
      }
      var capPct = masterPct;
      if (isParentChild && master.hidden.kindness < 28 && master.hidden.discipline < 42) {
        capPct = Math.min(capPct, 65);
      }
      var expAdd = Math.round(28 + (master.attrs.int || 40) * 0.9);
      var res = LS.State.addBookExp(student, targetMeta, expAdd, capPct);

      if (freeReason === "至交倾囊" || freeReason === "血脉喂招") {
        LS.State.adjustRel(student, master, { grace: 6 });
        if (!student.teachCd) student.teachCd = {};
        student.teachCd[master.id] = s.tick + 6;
      } else if (freeReason === "同门传功") {
        master.contrib = (master.contrib || 0) + 6;
      }

      if (student.isPlayer) {
        LS.State.addLog(
          "important",
          "【名师破障·" + (freeReason || ("束脩" + LS.State.fmtWen(needPay))) + "】【" + master.name + "】耗费一日光阴为你拆解《" +
          targetMeta.name + "》（" + rule.name + "），参悟进至 " + res.nextPct + "%" +
          (res.stageUnlocked ? ("，突破" + res.stageUnlocked) : "") + "！"
        );
      }
      return true;
    },

    redeemFactionManual: function (actor, manualId) {
      if (!actor || !actor.factionId) {
        if (actor && actor.isPlayer) LS.State.addLog("normal", "你尚未加入任何势力，无法兑换藏经阁秘籍。");
        return false;
      }
      var s = LS.State.current;
      var tick = s ? s.tick : 1;
      var fac = LS.State.getFaction(actor.factionId);
      var meta = LS.Data.getManualMeta(manualId);
      if (!fac || !meta) return false;
      if (meta.factionId && meta.factionId !== fac.id) return false;
      if (actor.bookProgress && actor.bookProgress[meta.id]) {
        if (actor.isPlayer) LS.State.addLog("normal", "你已收录《" + meta.name + "》，无需重复请阅。");
        return false;
      }
      var rule = LS.Data.getGradeRule(meta.grade);
      var hasInspector = !!(fac.inspectorNpcId && LS.State.findActor(fac.inspectorNpcId));
      // 第一层硬门禁：分舵三品以上需巡察长老驻留窗口 + 严格卡身份品级 minRankLv
      if (!fac.isHQ && meta.grade <= 3 && !hasInspector) {
        if (actor.isPlayer) LS.State.addLog("normal", "【分舵权限受限】【" + fac.name + "】仅常驻四品及以下功法，三品以上镇派绝学须待每年总坛巡察长老下州方可请授！");
        return false;
      }
      if (actor.rankLv < rule.minRankLv) {
        if (actor.isPlayer) LS.State.addLog("normal", "《" + meta.name + "》（" + rule.name + "）须位列「" + LS.Data.getRankTitle(fac, rule.minRankLv) + "」及以上方可请阅。");
        return false;
      }
      if (!actor.vaultDenyCd || typeof actor.vaultDenyCd !== "object") actor.vaultDenyCd = {};
      if ((actor.vaultDenyCd[meta.id] || 0) > tick) {
        if (actor.isPlayer) LS.State.addLog("normal", "掌阁长老前日方才驳回你对《" + meta.name + "》的请授（尚需磨砺 " + (actor.vaultDenyCd[meta.id] - tick) + " 日再请）。");
        return false;
      }
      var costContrib = rule.contrib || 40;
      var curC = actor.contrib !== undefined ? actor.contrib : actor.merit;
      if (curC < costContrib) {
        if (actor.isPlayer) LS.State.addLog("normal", "门派贡献不足（需 " + costContrib + " 点贡献，当前 " + curC + "）。");
        return false;
      }

      // 第二层软门禁：五品及以上上乘与镇派功法（非本派一把手）须过长老/掌门批准概率（资历+识字天赋+风评+掌门信任好感）
      if (meta.grade <= 5 && fac.leaderId !== actor.id) {
        var baseMap = { 5: 0.52, 4: 0.40, 3: 0.30, 2: 0.24, 1: 0.18 };
        var baseProb = baseMap[meta.grade] || 0.40;
        var rankMargin = Math.max(0, (actor.rankLv || 0) - rule.minRankLv) * 0.12 + Math.min(0.16, (actor.merit || 0) / 2000);
        var litPct = LS.State.getLiteracyPct(actor);
        var aptVal = LS.State.getTotalAptitude(actor, meta.skill);
        var litMod = litPct >= rule.litReq ? 0.16 : -0.22;
        var aptMod = aptVal >= rule.aptReq ? 0.16 : -0.20;
        var repMod = (fac.righteous || fac.line === "court")
          ? (-Math.min(0.35, ((actor.infamy || 0) * 0.005 + ((actor.hidden && actor.hidden.karma) || 0) * 0.003)))
          : Math.min(0.08, (actor.infamy || 0) * 0.002);
        var approver = (!fac.isHQ && meta.grade <= 3 && hasInspector)
          ? LS.State.findActor(fac.inspectorNpcId)
          : LS.State.findActor(fac.leaderId);
        var trustMod = 0.05;
        if (approver && approver.alive && approver.id !== actor.id) {
          var appRel = LS.State.getRel(approver, actor.id, actor.name);
          trustMod = LS.State.clamp((appRel.favor || 0) * 0.005 - (appRel.hatred || 0) * 0.012, -0.35, 0.28);
        }
        var approveProb = LS.State.clamp(baseProb + rankMargin + litMod + aptMod + repMod + trustMod, 0.06, 0.92);
        if (Math.random() >= approveProb) {
          actor.vaultDenyCd[meta.id] = tick + 15;
          if (actor.isPlayer) {
            LS.State.addLog(
              "normal",
              "【藏经阁驳回】掌阁尊宿审视你的根基资历与门内风评后摇头道：「《" + meta.name + "》乃本门" + rule.name + "真传，你眼下火候未到，且再沉淀半月再来请授！」"
            );
          }
          return false;
        }
      }

      actor.contrib = curC - costContrib;
      var lr = LS.State.acquireManual(actor, meta, { initPct: 0 });
      if (s && s.auditStats) s.auditStats.vaultRedeemed = (s.auditStats.vaultRedeemed || 0) + 1;
      LS.State.recordLife(actor, "于【" + fac.name + "】藏经阁以 " + costContrib + " 贡献获准请出" + rule.name + "《" + lr.label + "》", null, meta.grade <= 4);
      if (actor.isPlayer) {
        LS.State.addLog("important", "【藏经阁请书】消耗 " + costContrib + " 点门派贡献，获准请出" + rule.name + "秘籍《" + lr.label + "》（已入行囊，可于练武台研读参悟）！");
      }
      return true;
    },

    exchangeContribForWen: function (actor, contribAmt) {
      if (!actor || !actor.factionId) return false;
      var fac = LS.State.getFaction(actor.factionId);
      var spend = Math.max(10, Math.round(contribAmt || 10));
      if (!fac || (actor.contrib || 0) < spend) {
        if (actor.isPlayer) LS.State.addLog("normal", "门派贡献不足（需至少 " + spend + " 点）。");
        return false;
      }
      var wenOut = spend * 12;
      if (!LS.State.payFactionWen(fac, wenOut)) {
        if (actor.isPlayer) LS.State.addLog("normal", "【" + fac.name + "】公库银粮吃紧，账房暂难支取下山盘缠。");
        return false;
      }
      actor.contrib -= spend;
      LS.State.addWen(actor, wenOut);
      if (actor.isPlayer) LS.State.addLog("normal", "【支取盘缠】于【" + fac.name + "】账房折抵 " + spend + " 点贡献，领得下山路费 " + LS.State.fmtWen(wenOut) + "。");
      return true;
    },

    intimateInteraction: function (actor, target, forced) {
      var s = LS.State.current;
      if (!actor || !target || !actor.alive || !target.alive || !s) return false;
      if (actor.age < 16 || target.age < 16) {
        if (actor.isPlayer) LS.State.addLog("normal", "对方或自身尚未及冠成年（未满16岁），不可行此举。");
        return false;
      }

      var relT2A = LS.State.getRel(target, actor.id, actor.name);

      if (!forced) {
        if (!LS.State.canBeLovers(actor, target)) {
          if (actor.isPlayer) LS.State.addLog("normal", "【" + target.name + "】（" + target.gender + " · " + target.orientation + "）与你性向不合，含笑婉拒。");
          return false;
        }
        var isLover = (relT2A.title || "").indexOf("伴侣") !== -1;
        var isFling = relT2A.favor >= 75 && target.hidden.discipline < 55;
        var isLoveHate = (relT2A.title || "").indexOf("孽缘") !== -1;
        if (!isLover && !isFling && !isLoveHate) {
          if (actor.isPlayer) LS.State.addLog("normal", "【" + target.name + "】正色推辞（需结为伴侣，或好感 ≥ 75 且非刻板守礼之人）。");
          return false;
        }
        actor.stamina = Math.max(0, actor.stamina - 15);
        target.stamina = Math.max(0, target.stamina - 15);
        LS.State.adjustRel(actor, target, { favor: 10 });
        LS.State.adjustRel(target, actor, { favor: 10 });

        [actor, target].forEach(function (ac) {
          if (ac.factionId === "sect_shaolin" && Math.random() < 0.35 && LS.World && LS.World.enforceSectDiscipline) {
            LS.World.enforceSectDiscipline(ac, "犯淫戒破色戒", 2);
          }
        });

        var msg = isLoveHate
          ? ("【孽缘缠绵】你与【" + target.name + "】在恨意与执念交织间红烛共度，唇齿相咬间难分爱恨。")
          : ("【春宵一刻】红烛高照，你与【" + target.name + "】共度良宵，情意更笃，心神俱畅。");
        if (actor.isPlayer) LS.State.addLog("important", msg);
      } else {
        var myPow = this.calcPower(actor);
        var oppPow = this.calcPower(target);
        var oppWeak = LS.State.totalWounds(target).sum >= 45 || (target.poisons.illusion || 0) >= 20;
        if (!oppWeak && myPow < oppPow * 1.15) {
          if (actor.isPlayer) LS.State.addLog("combat", "【强逼失手】你意图强迫【" + target.name + "】，对方奋力反抗拔刃相向！");
          LS.State.adjustRel(target, actor, { hatred: 65, favor: -80 }, "死仇");
          this.resolveDuel(target, actor, true, !actor.isPlayer);
          return false;
        }
        actor.stamina = Math.max(0, actor.stamina - 18);
        actor.infamy += 24;
        actor.bounty = Math.min(200, (actor.bounty || 0) + 15);
        actor.hidden.karma = LS.State.clamp(actor.hidden.karma + 22, 0, 200);
        actor.hidden.lecherCount = (actor.hidden.lecherCount || 0) + 1;

        var loveHateRoll = (relT2A.favor >= 35 || (target.hidden.discipline <= 38 && target.hidden.kindness <= 38));
        if (loveHateRoll) {
          LS.State.adjustRel(target, actor, { hatred: 75, fear: 25, favor: 15 }, "孽缘·爱恨交织");
          LS.State.adjustRel(actor, target, { favor: 12 }, "孽缘·爱恨交织");
          LS.State.recordLife(target, "遭【" + actor.name + "】强逼折辱，爱恨纠缠化作不解孽缘", { sensitivity: 14, kindness: -8 }, true);
          if (actor.isPlayer) {
            LS.State.addLog("important", "【强行春宵·孽缘】你强行制伏【" + target.name + "】施暴，对方双目猩红咬破你肩头，恨意与扭曲执念交织成【孽缘·爱恨交织】！");
          }
        } else {
          relT2A.favor = -100;
          LS.State.adjustRel(target, actor, { hatred: 105, fear: 35 }, "血辱死仇");
          LS.State.recordLife(target, "遭恶徒【" + actor.name + "】强暴折辱，誓死报此血仇", { sensitivity: 16, kindness: -10 }, true);
          if (actor.isPlayer) {
            LS.State.addLog("combat", "【强行春宵·血仇】你强行欺辱【" + target.name + "】，对方含泪咬牙立下不死不休血誓！你恶名大涨，遭官府悬赏缉拿！");
          }
        }
        if (actor.factionId && LS.World && LS.World.enforceSectDiscipline) {
          LS.World.enforceSectDiscipline(actor, "强逼良善行采花恶行", 2);
        }
        if (LS.Events && LS.Events.refreshResultTraits) LS.Events.refreshResultTraits(actor);
      }

      if (actor.gender !== target.gender) {
        var mom = actor.gender === "女" ? actor : target;
        var dad = actor.gender === "男" ? actor : target;
        if (!mom.pregnancy && mom.age <= 42 && Math.random() < (forced ? 0.22 : 0.28)) {
          mom.pregnancy = { fatherId: dad.id, fatherName: dad.name, dueTick: s.tick + 300, forced: !!forced };
          if (mom.isPlayer || dad.isPlayer) {
            LS.State.addLog("important", "【珠胎暗结】" + mom.name + "似已有身孕在身，约十月（300日）后临盆。");
          }
        }
      }
      return true;
    }
  });

  // 2. 阴谋挑拨、收徒抚孤与买凶暗杀动词（挂载于 LS.Events.Economy）
  LS.extend(LS.Events.Economy, {
    sowDiscord: function (actor, target) {
      if (!actor || !target || !target.alive) return false;
      var s = LS.State.current;
      var candidates = s.npcs.filter(function (o) {
        return o.alive && o.id !== target.id && o.id !== actor.id && !LS.State.isChild(o) &&
          ((o.x === target.x && o.y === target.y && o.z === target.z) || (target.factionId && o.factionId === target.factionId && o.rankLv >= 3));
      });
      if (!candidates.length) {
        if (actor.isPlayer) LS.State.addLog("normal", "四下并无合适的第三人可供挑拨是非。");
        return false;
      }
      var victim = LS.State.pick(candidates);
      var pairBond = Math.max(0, LS.State.getRel(target, victim.id, victim.name).favor || 0);
      var val = Math.round(actor.skills.koucai.lv * 0.72 + actor.attrs.int * 0.42);
      var diff = Math.round(target.attrs.wil * 0.65 + target.attrs.int * 0.35 + 22 + pairBond * 0.35);
      var chk = LS.Events.rollCheck(actor, val, diff, "巧言离间");
      actor.stamina = Math.max(0, actor.stamina - 10);
      LS.State.gainSkill(actor, "koucai", 2);

      if (chk.ok) {
        var hatA = LS.State.randInt(16, 24);
        var hatB = LS.State.randInt(10, 16);
        LS.State.adjustRel(target, victim, { hatred: hatA, favor: -18 });
        LS.State.adjustRel(victim, target, { hatred: hatB, favor: -12 });
        LS.State.recordLife(actor, "巧施反间计令【" + target.name + "】与【" + victim.name + "】生出嫌隙", { kindness: -2, social: 1 }, false);
        if (actor.isPlayer || target.isPlayer || victim.isPlayer) {
          LS.State.addLog("important", "【挑拨离间】【" + actor.name + "】旁敲侧击添油加醋，令【" + target.name + "】对【" + victim.name + "】生出猜忌嫌隙！", chk.tag);
        }
        var tvHat = LS.State.getRel(target, victim.id, victim.name).hatred || 0;
        if (victim.x === target.x && victim.y === target.y && victim.z === target.z && tvHat >= 40 && Math.random() < 0.22) {
          LS.Combat.resolveDuel(target, victim, false, !target.isPlayer && !victim.isPlayer, { skipDefenderCheck: true });
        }
        return true;
      } else {
        actor.infamy += 6;
        LS.State.adjustRel(target, actor, { hatred: 32, favor: -35 });
        if (actor.factionId && LS.World && LS.World.enforceSectDiscipline) {
          LS.World.enforceSectDiscipline(actor, "挑拨离间兴风作浪败露", 1);
        }
        if (actor.isPlayer || target.isPlayer) {
          LS.State.addLog("combat", "【离间败露】【" + target.name + "】听出话中挑唆之意，拍案冷哼，对【" + actor.name + "】大起戒心与恶感！", chk.tag);
        }
        return false;
      }
    },

    // =========================================================================
    // v2.1.1 正向江湖人际与 NPC 自主重关系原子动作（结交、释嫌、指点、结义、成亲、组队）
    // =========================================================================
    npcBefriend: function (actor, target) {
      if (!actor || !target || !actor.alive || !target.alive) return false;
      var scA = LS.State.calcStanceScore ? LS.State.calcStanceScore(actor.hidden) : 50;
      var scB = LS.State.calcStanceScore ? LS.State.calcStanceScore(target.hidden) : 50;
      var affinityBonus = Math.round(LS.State.clamp(12 - Math.abs(scA - scB) * 0.28, -4, 12));
      var val = Math.round(actor.skills.koucai.lv * 0.55 + actor.attrs.cha * 0.45 + affinityBonus);
      var chk = LS.Events.rollCheck(actor, val, 46, "把酒结交");
      LS.State.gainSkill(actor, "koucai", 1);
      if (chk.ok) {
        var fAdd = 8 + Math.max(0, Math.round(affinityBonus * 0.6));
        LS.State.adjustRel(target, actor, { favor: fAdd, hatred: -4 });
        LS.State.adjustRel(actor, target, { favor: Math.max(5, fAdd - 2) });
        if (actor.isPlayer || target.isPlayer) {
          var peer = actor.isPlayer ? target : actor;
          LS.State.addLog("normal", "【茶肆相交】你与【" + peer.name + "】（" + peer.stance + "·" + peer.rank + "）把酒纵谈江湖风闻，相谈甚欢（好感提升）。", chk.tag);
        }
        return true;
      }
      if (actor.isPlayer) {
        LS.State.addLog("normal", "你上前与【" + target.name + "】搭话闲谈，奈何投缘未深，只淡淡拱手别过。", chk.tag);
      }
      return false;
    },

    npcReconcile: function (actor, target) {
      if (!actor || !target || !actor.alive || !target.alive) return false;
      var rAT = LS.State.getRel(actor, target.id, target.name);
      var rTA = LS.State.getRel(target, actor.id, actor.name);
      if (/血仇|杀父|血辱|叛徒|贪墨死仇/.test((rAT.title || "") + (rTA.title || ""))) return false;
      var val = Math.round(actor.skills.koucai.lv * 0.55 + (actor.hidden.kindness || 50) * 0.45 + 10);
      var diff = Math.round(40 + Math.max(rAT.hatred || 0, rTA.hatred || 0) * 0.35);
      var chk = LS.Events.rollCheck(actor, val, diff, "化解前嫌");
      if (chk.ok) {
        var drop = LS.State.randInt(18, 30);
        LS.State.adjustRel(actor, target, { hatred: -drop, favor: 10 });
        LS.State.adjustRel(target, actor, { hatred: -drop, favor: 10 });
        LS.State.recordLife(actor, "与【" + target.name + "】把盏冰释前嫌，化干戈为玉帛", { kindness: 2, sensitivity: -1 }, false);
        if (actor.isPlayer || target.isPlayer) {
          var peer = actor.isPlayer ? target : actor;
          LS.State.addLog("important", "【冰释前嫌】【" + actor.name + "】主动递上台阶，你与【" + peer.name + "】相逢一笑泯恩仇（仇恨大减）！", chk.tag);
        }
        return true;
      }
      return false;
    },

    npcMentor: function (actor, target) {
      if (!actor || !target || !actor.alive || !target.alive) return false;
      var best = LS.Combat.getBestCombatSkill(actor);
      if (!best || best.lv < 22) return false;
      var tSk = target.skills && target.skills[best.id] ? target.skills[best.id].lv : 0;
      if (best.lv < tSk + 12) return false;
      LS.State.gainSkillExp(target, best.id, LS.State.randInt(18, 36));
      LS.State.adjustRel(target, actor, { favor: 12, grace: 12 });
      LS.State.adjustRel(actor, target, { favor: 8 });
      if (actor.isPlayer) {
        LS.State.addLog("normal", "【指点后进】你顺手点拨【" + target.name + "】几招「" + best.name + "」要诀，对方受益匪浅、深感提携之恩。");
      } else if (target.isPlayer) {
        LS.State.addLog("important", "【前辈指点】【" + actor.name + "】见你根骨不错，热心点拨「" + best.name + "」发力关窍，你顿时豁然开朗！");
      }
      return true;
    },

    npcSwornBond: function (actor, target) {
      var s = LS.State.current;
      if (!s || !actor || !target || !actor.alive || !target.alive || LS.State.isChild(actor) || LS.State.isChild(target)) return false;
      var rAT = LS.State.getRel(actor, target.id, target.name);
      var rTA = LS.State.getRel(target, actor.id, actor.name);
      if (rAT.title || rTA.title) return false;
      LS.State.adjustRel(actor, target, { favor: 22, grace: 15 }, "义亲");
      LS.State.adjustRel(target, actor, { favor: 22, grace: 15 }, "义亲");
      LS.State.recordLife(actor, "与【" + target.name + "】意气相投，撮土为香结为生死义亲", { kindness: 2, social: 3 }, true);
      LS.State.recordLife(target, "与【" + actor.name + "】意气相投，撮土为香结为生死义亲", { kindness: 2, social: 3 }, true);
      if (s.auditStats) s.auditStats.npcSworn = (s.auditStats.npcSworn || 0) + 1;
      if (actor.fame >= 45 || target.fame >= 45 || actor.rankLv >= 3 || target.rankLv >= 3) {
        LS.State.pushRumor(actor.x + "," + actor.y, "闻说【" + actor.name + "】与【" + target.name + "】意气相投，已于茶楼撮土为香义结金兰！", "jianghu");
      }
      return true;
    },

    npcRomanceBond: function (actor, target) {
      var s = LS.State.current;
      if (!s || !actor || !target || !actor.alive || !target.alive || !LS.State.canBeLovers(actor, target)) return false;
      var rAT = LS.State.getRel(actor, target.id, target.name);
      var rTA = LS.State.getRel(target, actor.id, actor.name);
      var hasKin = /亲子|生父|生母|义父|义子|伴侣|仇/.test((rAT.title || "") + (rTA.title || ""));
      if (hasKin) return false;
      // 检查双方是否已有在世伴侣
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
      if (hasLivingSpouse(actor) || hasLivingSpouse(target)) return false;

      LS.State.adjustRel(actor, target, { favor: 26, grace: 12 }, "伴侣");
      LS.State.adjustRel(target, actor, { favor: 26, grace: 12 }, "伴侣");
      LS.State.recordLife(actor, "与【" + target.name + "】两情相悦，定下白首之约结为伴侣", { kindness: 3, sensitivity: -3, social: 2 }, true);
      LS.State.recordLife(target, "与【" + actor.name + "】两情相悦，定下白首之约结为伴侣", { kindness: 3, sensitivity: -3, social: 2 }, true);
      if (s.auditStats) s.auditStats.npcRomance = (s.auditStats.npcRomance || 0) + 1;
      [actor, target].forEach(function (ac) {
        if (ac.factionId === "sect_shaolin" && Math.random() < 0.45 && LS.World && LS.World.enforceSectDiscipline) {
          LS.World.enforceSectDiscipline(ac, "破色戒私定终身", 2);
        }
      });
      if (actor.gender !== target.gender) {
        var mom = actor.gender === "女" ? actor : target;
        var dad = actor.gender === "男" ? actor : target;
        if (!mom.pregnancy && mom.age <= 40 && Math.random() < 0.25) {
          mom.pregnancy = { fatherId: dad.id, fatherName: dad.name, dueTick: s.tick + 300, forced: false };
        }
      }
      if (actor.fame >= 45 || target.fame >= 45 || actor.rankLv >= 3 || target.rankLv >= 3) {
        LS.State.pushRumor(actor.x + "," + actor.y, "江湖喜讯：【" + actor.name + "】与【" + target.name + "】结为神仙眷侣，同游乱世！", "jianghu");
      }
      return true;
    },

    npcFormParty: function (actor, target) {
      var s = LS.State.current;
      if (!s || !actor || !target || actor.isPlayer || target.isPlayer || !actor.alive || !target.alive) return false;
      if (actor.roleTag === "四方行商" || target.roleTag === "四方行商") return false;
      if (target.partyLeaderId || (target.partyMembers && target.partyMembers.length > 0)) return false;
      var leader = LS.State.getPartyLeader(actor);
      var mems = LS.State.getPartyMembers(leader, true);
      if (mems.length >= 3) return false;
      var rel = LS.State.getRel(actor, target.id, target.name);
      var label = (rel.title && rel.title.indexOf("伴侣") !== -1) ? "伴侣" : ((rel.title && rel.title.indexOf("义亲") !== -1) ? "义亲" : "同道");
      if (LS.State.joinParty(leader, target, label, 0)) {
        LS.State.recordLife(actor, "邀【" + target.name + "】结伴同行，共闯乱世江湖", null, false);
        LS.State.recordLife(target, "与【" + leader.name + "】结为同道小队，携手同行", null, false);
        if (s.auditStats) s.auditStats.npcParty = (s.auditStats.npcParty || 0) + 1;
        return true;
      }
      return false;
    },

    recruitOrAdoptNpc: function (actor, target) {
      if (!actor || !target || !target.alive) return false;
      var rel = LS.State.getRel(target, actor.id, actor.name);
      if (LS.State.isChild(target)) {
        if (target.adoptedById === actor.id) {
          LS.State.addLog("normal", "【" + target.name + "】已是你的膝下义子/徒儿。");
          return false;
        }
        if (target.factionId && target.factionId !== actor.factionId) {
          LS.State.addLog("normal", "【" + target.name + "】已有师门归属，不便贸然收归膝下。");
          return false;
        }
        if (rel.favor < 12 && !LS.State.payWen(actor, 800, true)) {
          LS.State.addLog("normal", "需先培养些许亲近好感（或备足 800文 安顿钱），孩童方肯随你同行。");
          return false;
        }
        target.adoptedById = actor.id;
        target.factionId = actor.factionId || null;
        target.rank = "义子";
        target.roleTag = "膝下养子";
        LS.State.adjustRel(target, actor, { favor: 35, grace: 30 }, "义父");
        LS.State.adjustRel(actor, target, { favor: 30 }, "义子");
        LS.State.joinParty(actor, target, "义子", 0);
        LS.State.recordLife(actor, "收留乱世少年【" + target.name + "】于膝下教养", { kindness: 5 }, true);
        LS.State.recordLife(target, "蒙【" + actor.name + "】收留膝下悉心教养", { discipline: 3 }, true);
        LS.State.addLog("important", "【收徒抚孤】你收留了 " + target.age + " 岁的【" + target.name + "】并编入同道队伍随行抚养，百年之后亦可承你衣钵！");
        return true;
      }

      if (!actor.factionId) {
        LS.State.addLog("normal", "你目前尚无门派或势力归属，无法招揽他人入幕。");
        return false;
      }
      if (target.factionId) {
        LS.State.addLog("normal", "【" + target.name + "】已有势力归属，不肯轻易背主。");
        return false;
      }
      var fac = LS.State.getFaction(actor.factionId);
      var score = rel.favor + actor.skills.koucai.lv * 0.4 + actor.fame * 0.2 - rel.hatred;
      var chk = LS.Events.rollCheck(actor, Math.round(score), 46, "招揽入幕");
      if (chk.ok && fac) {
        LS.World.joinFaction(target, fac.id);
        fac.power += 6;
        actor.merit += 15;
        LS.State.adjustRel(target, actor, { favor: 12, grace: 8 }, "引荐同门");
        LS.State.addLog("important", "【招揽贤才】【" + target.name + "】感佩你的诚意，欣然投效【" + fac.name + "】（你获引荐功劳 +15）！", chk.tag);
        return true;
      } else {
        LS.State.addLog("normal", "【" + target.name + "】拱手婉拒：「在下闲云野鹤惯了，暂不愿受门规拘束。」", chk.tag);
        return false;
      }
    },

    hireAssassin: function (actor, target) {
      var cost = 15000;
      if (!target || !target.alive) return false;
      if (!LS.State.payWen(actor, cost, true)) {
        LS.State.addLog("normal", "暗市血酬不足（买凶需 " + LS.State.fmtWen(cost) + "）。");
        return false;
      }
      var jqAss = LS.State.getFaction("sect_jieqing");
      if (jqAss) {
        var cutAss = Math.round(cost * 0.35);
        jqAss.monthlyFlowWen = (jqAss.monthlyFlowWen || 0) + cutAss;
        LS.State.addFactionWen(jqAss, cutAss);
      }
      actor.hidden.karma = LS.State.clamp(actor.hidden.karma + 14, 0, 200);
      var killerPower = 95 + LS.State.randInt(15, 65);
      var targetPower = LS.Combat.calcPower(target) + LS.State.randInt(1, 35);

      if (killerPower >= targetPower + 22) {
        LS.State.killActor(target, "夜行遭神秘黑衣刺客一剑封喉", actor);
        LS.State.recordLife(actor, "斥重金买凶刺杀【" + target.name + "】得手", { kindness: -10, karma: 12 }, true);
        if (actor.isPlayer || target.isPlayer) {
          LS.State.addLog("important", "【买凶得手】黑市死士夜袭得手，【" + target.name + "】已横死暗巷！");
        } else if (target.rankLv >= 3 || (target.estates && target.estates.length > 0)) {
          LS.State.pushRumor(target.x + "," + target.y, "【" + target.name + "】昨夜遭界青门蒙面死士暗杀于巷口，幕后买主成谜！", "assassin");
        }
      } else if (killerPower >= targetPower - 10) {
        LS.Combat.inflictWound(target, LS.Data.BODY_PARTS[1], 28, 22, null);
        target.poisons.blood = LS.State.clamp((target.poisons.blood || 0) + 20, 0, 100);
        if (actor.isPlayer || target.isPlayer) {
          LS.State.addLog("combat", "【刺杀重创】黑市刺客夜袭【" + target.name + "】，虽未取其性命，亦将其重创染毒！");
        }
      } else {
        actor.infamy += 12;
        LS.State.adjustRel(target, actor, { hatred: 75 }, "死仇");
        if (actor.isPlayer || target.isPlayer) {
          LS.State.addLog("combat", "【买凶败露】刺客失手被擒并供出了幕后主使【" + actor.name + "】，【" + target.name + "】立下不死血仇！");
        }
      }
      return true;
    }
  });
})(window.LS = window.LS || {});
