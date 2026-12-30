(function (LS) {
  "use strict";

  LS.Combat = LS.Combat || {};
  LS.Events = LS.Events || {};
  LS.Events.Economy = LS.Events.Economy || {};

  // 1. 正邪双轨交互动词（犯罪「发现/未发现」两段模型与第三者握把柄分流）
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

      if (captor.factionId && LS.World && LS.World.enforceSectDiscipline) {
        var sameSectTort = !!(victim.factionId && victim.factionId === captor.factionId);
        var cFacT = LS.State.getFaction(captor.factionId);
        var relCT = LS.State.getRel(captor, victim.id, victim.name);
        if (sameSectTort && ((cFacT && (cFacT.righteous || cFacT.line === "court")) || (relCT.hatred || 0) < 45)) {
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

    // v2.2.1 暗中作案目击分流：刚正君子/官差当场喝破报官；油滑小人则不动声色暗记「把柄 leverage」留待日后私下要挟封口费
    checkThirdPartyWitnessOutcome: function (offender, victim, baseSpotRate, secretLabel) {
      var s = LS.State.current;
      if (!s || !offender) return { exposed: false, blackmailer: null };
      var x = offender.x, y = offender.y, z = offender.z;
      var bystanders = ([s.player].concat(s.npcs || [])).filter(function (w) {
        return w && w.alive && !w.prison && !LS.State.isChild(w) &&
          w.id !== offender.id && (!victim || w.id !== victim.id) &&
          w.partyLeaderId !== offender.id && offender.partyLeaderId !== w.id &&
          w.x === x && w.y === y && w.z === z;
      });
      if (!bystanders.length) return { exposed: false, blackmailer: null };
      var cops = (LS.World && LS.World.getPresentCourtOfficers) ? LS.World.getPresentCourtOfficers(x, y, z) : [];
      var nd = (LS.World && LS.World.getSparseNode) ? LS.World.getSparseNode(x, y, 0, false) : null;
      var sec = (nd && nd.security !== undefined) ? nd.security : 75;
      var stealthDiv = LS.State.clamp(0.85 + (offender.skills.qinggong.lv || 0) * 0.008 + (offender.attrs.agi || 35) * 0.005, 0.85, 2.20);
      var crowdMult = 0.75 + Math.min(4, bystanders.length) * 0.18 + Math.min(3, cops.length) * 0.32;
      var prob = LS.State.clamp((baseSpotRate || 0.045) * crowdMult * (0.6 + sec / 160) / stealthDiv, 0.01, 0.22);
      if (Math.random() >= prob) return { exposed: false, blackmailer: null };

      var wit = LS.State.pick(bystanders);
      if (!wit || wit.isPlayer) {
        return { exposed: !wit, blackmailer: null };
      }
      var isCop = wit.factionId === "gov_luozhou";
      var wProf = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(wit) : { goodBias: 1, orderBias: 1, greedBias: 1, chaosBias: 1 };
      var exposeW = isCop ? 85 : (16 * wProf.goodBias * wProf.orderBias);
      var hushW = isCop ? (6 * wProf.greedBias * wProf.chaosBias) : (22 * wProf.greedBias * (0.55 + 0.55 * wProf.chaosBias));
      var pickAct = (LS.Events && LS.Events.weightedPick)
        ? LS.Events.weightedPick([{ expose: true, w: exposeW }, { expose: false, w: hushW }])
        : { expose: exposeW >= hushW };
      if (pickAct && !pickAct.expose) {
        LS.State.adjustRel(
          wit,
          offender,
          { leverage: LS.State.randInt(36, 54) },
          null,
          { leverageNote: secretLabel || "撞破街巷阴私", note: "暗握其" + (secretLabel || "阴私") + "把柄", noTouch: true }
        );
        return { exposed: false, blackmailer: wit };
      }
      return { exposed: true, blackmailer: null };
    },

    checkThirdPartySpotted: function (offender, victim, baseSpotRate) {
      return this.checkThirdPartyWitnessOutcome(offender, victim, baseSpotRate, "行窃下毒阴私").exposed;
    },

    stealFromNpc: function (thief, target) {
      if (!thief || !target || !thief.alive || !target.alive) return false;
      if (LS.State.isChild(target)) return false;
      thief.stamina = Math.max(0, thief.stamina - 10);
      var val = Math.round(thief.skills.qinggong.lv * 0.55 + thief.skills.zaxue.lv * 0.25 + thief.skills.qiaogong.lv * 0.20 + thief.attrs.agi * 0.55);
      var diff = Math.round(target.attrs.wil * 0.55 + target.attrs.agi * 0.45 + 22);
      var chk = LS.Events.rollCheck(thief, val, diff, "妙手暗窃");

      var sCur = LS.State.current;
      var playerWatching =
        sCur && sCur.player && sCur.player.alive &&
        !thief.isPlayer && !target.isPlayer &&
        sCur.player.x === thief.x && sCur.player.y === thief.y && sCur.player.z === thief.z;

      // 第一段通过：成功瞒过苦主摸走财物/秘籍
      if (chk.ok) {
        var got = [];
        var unlearnedManuals = (target.manuals || []).filter(function (mn) {
          var clean = mn.replace("·残篇", "");
          var meta = LS.Data.getManualMeta(clean);
          return meta && !(thief.bookProgress && thief.bookProgress[meta.id]);
        });
        if (unlearnedManuals.length > 0 && chk.diff >= 12 && Math.random() < 0.55) {
          var mName = LS.State.pick(unlearnedManuals).replace("·残篇", "");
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
        LS.State.gainSkill(thief, "qinggong", 1);

        // 极低概率被同格第三者撞破（刚正/官差当场喝破，油滑小人暗记把柄留待日后勒索）
        var witOut = this.checkThirdPartyWitnessOutcome(thief, target, 0.046, "暗窃摸包");
        if (!witOut.exposed) {
          LS.State.recordLife(thief, "神不知鬼不觉暗窃【" + target.name + "】财物秘籍得手", null, false);
          if (thief.isPlayer) {
            LS.State.addLog("important", "【顺手牵羊·无人察觉】你悄无声息摸走【" + target.name + "】怀中的" + (got.length ? got.join("与") : "几枚铜钱") + "，对方浑然未觉！", chk.tag);
            if (witOut.blackmailer) {
              LS.State.addLog("social", "【暗处窥视】收手退入人群刹那，你忽觉茶棚角落似有一道似笑非笑的目光掠过你的手腕，却未出声喝破……");
            }
          } else if (target.isPlayer) {
            LS.State.addLog("combat", "【财物暗失】人影擦肩而过，你良久后摸向腰间方惊觉钱袋一轻，已被不知何方扒手顺走了" + (got.length ? got.join("与") : "些许铜钱") + "（未察觉真凶是谁）！");
          } else if (playerWatching && ((sCur.player.attrs.int || 35) + (sCur.player.attrs.wil || 35) >= 110) && Math.random() < 0.42) {
            LS.State.adjustRel(sCur.player, thief, { leverage: 38 }, null, { leverageNote: "目睹暗窃" + target.name, noTouch: true });
            LS.State.addLog("social", "【灵目握把柄】你眼角微动，清晰瞧见【" + thief.name + "】探手摸走【" + target.name + "】钱袋却未声张（你已暗握其行窃把柄，可在名刺中敲打要挟）！");
          }
          return true;
        }

        // 虽瞒过苦主，却倒霉被同格巡街眼线/路人一眼瞥见喝破
        thief.infamy += 5;
        LS.State.adjustRel(target, thief, { hatred: 26, favor: -28 });
        if (thief.factionId && LS.World && LS.World.enforceSectDiscipline) {
          LS.World.enforceSectDiscipline(thief, "行窃遭旁人撞破", 1);
        }
        if (thief.isPlayer) {
          LS.State.addLog("combat", "【得手遭撞破】你刚摸出" + (got.length ? got.join("与") : "铜钱") + "欲退，不料斜刺里竟被旁人一眼瞥见大喝拿贼！", chk.tag);
        } else if (target.isPlayer) {
          LS.State.addLog("combat", "【路人喝破扒手】【" + thief.name + "】刚摸走你的" + (got.length ? got.join("与") : "铜钱") + "，恰被街旁眼尖之人一声断喝当场指认！");
        }
        if (LS.World && LS.World.handleCrimeExposed) {
          LS.World.handleCrimeExposed(thief, target, "theft", "当街行窃遭人撞破", { thirdPartySpotted: true });
        }
        return true;
      }

      // 第一段失手：被苦主当场扣住手腕识破，进入第二段（是否惊动属地官差/门派，或由苦主/护院私下拿问）
      thief.infamy += 6;
      LS.State.adjustRel(target, thief, { hatred: 32, favor: -35 });
      if (thief.factionId && LS.World && LS.World.enforceSectDiscipline) {
        LS.World.enforceSectDiscipline(thief, "当街行窃败露", 1);
      }
      if (thief.isPlayer) {
        LS.State.addLog("combat", "【行窃败露】你伸手探囊时被【" + target.name + "】一把扣住脉门，当场喝破！", chk.tag);
      } else if (target.isPlayer) {
        LS.State.addLog("combat", "【捉贼拿赃】【" + thief.name + "】鬼祟探手欲摸你钱袋，被你当场扣住手腕识破！", chk.tag);
      } else if (playerWatching) {
        LS.State.addLog("combat", "【同格目击】【" + thief.name + "】行窃失手被【" + target.name + "】当街撞破！");
      }
      if (LS.World && LS.World.handleCrimeExposed) {
        LS.World.handleCrimeExposed(thief, target, "theft", "当街行窃失手");
      } else {
        this.resolveDuel(target, thief, false, !thief.isPlayer && !target.isPlayer, { subduingCapture: true, captureLabel: "苦主拿贼" });
      }
      return false;
    },

    poisonNpc: function (actor, target) {
      if (!actor || !target || !actor.alive || !target.alive) return false;
      var hasBagVenom = LS.State.consumeItem(actor, "venom", 1);
      if (!hasBagVenom && actor.skills.dushu.lv < 18) {
        if (actor.isPlayer) LS.State.addLog("normal", "行囊中无【奇毒散包】且毒术造诣不足（需18），无法配毒暗算。");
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

        var witPoison = this.checkThirdPartyWitnessOutcome(actor, target, 0.042, "茶水暗投奇毒");
        if (!witPoison.exposed) {
          LS.State.recordLife(actor, "暗施奇毒令【" + target.name + "】浑然不觉染上" + pObj.name, { kindness: -6, discipline: -2 }, false);
          if (actor.isPlayer) {
            LS.State.addLog("important", "【暗施奇毒·无人察觉】你借茶水风向悄然弹毒，【" + target.name + "】浑然不觉间已染【" + pObj.name + " +" + dose + "】！", chk.tag);
            if (witPoison.blackmailer) {
              LS.State.addLog("social", "【暗处窥视】你屈指收袖时，忽觉邻席似有人意味深长地瞥了你一眼，旋即低头饮茶未发一言……");
            }
          } else if (target.isPlayer) {
            LS.State.addLog("combat", "【暗算染毒】茶水入喉半晌，你忽觉丹田气血晦涩发冷——不知何时竟已暗染【" + pObj.name + " +" + dose + "】（未察觉何人暗算）！");
          }
          return true;
        }

        actor.infamy += 10;
        LS.State.adjustRel(target, actor, { hatred: 48, favor: -48 }, "死仇");
        if (actor.factionId && LS.World && LS.World.enforceSectDiscipline) {
          LS.World.enforceSectDiscipline(actor, "暗施奇毒遭旁人瞥见败露", 2);
        }
        if (actor.isPlayer) {
          LS.State.addLog("combat", "【下毒遭瞥见】毒粉虽入【" + target.name + "】杯中，弹指动作却被邻座眼尖之人当场喝破！", chk.tag);
        } else if (target.isPlayer) {
          LS.State.addLog("combat", "【旁人示警】茶水已入腹染毒（【" + pObj.name + " +" + dose + "】），邻座忽然惊呼指认方才正是【" + actor.name + "】往你杯中弹粉！");
        }
        if (LS.World && LS.World.handleCrimeExposed) {
          LS.World.handleCrimeExposed(actor, target, "poison", "暗中投毒遭人撞破", { thirdPartySpotted: true });
        }
        return true;
      }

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
    },

    // v2.1.5 向造诣高出一阶以上的前辈/师长请教武学或百工破阶关窍
    findBreakableSkillsFromMaster: function (student, master) {
      if (!student || !master || !student.alive || !master.alive || !LS.State.isAtBreakGate) return [];
      var list = [];
      Object.keys(student.skills || {}).forEach(function (sid) {
        if (!LS.State.isAtBreakGate(student, sid)) return;
        var sLv = student.skills[sid].lv || 0;
        var mLv = (master.skills && master.skills[sid]) ? (master.skills[sid].lv || 0) : 0;
        if (mLv >= sLv + 15) list.push(sid);
      });
      list.sort(function (a, b) {
        return (student.skills[b].lv || 0) - (student.skills[a].lv || 0);
      });
      return list;
    },

    askBreakthroughGuide: function (student, master, skillIdOrNull) {
      var s = LS.State.current;
      if (!student || !master || !student.alive || !master.alive || !s) return false;
      if ((master.busyUntilTick || 0) >= s.tick) {
        if (student.isPlayer) LS.State.addLog("normal", "【" + master.name + "】近日刚耗神指点过旁人，正闭目养神。");
        return false;
      }
      if (!student.teachCd) student.teachCd = {};
      var cdKey = master.id + ":brk";
      if ((student.teachCd[cdKey] || 0) > s.tick) {
        if (student.isPlayer) LS.State.addLog("normal", "【" + master.name + "】摆手道：「破境须得自身沉淀印证，过几日再来讨教罢。」");
        return false;
      }
      var cands = this.findBreakableSkillsFromMaster(student, master);
      var sid = (skillIdOrNull && cands.indexOf(skillIdOrNull) !== -1) ? skillIdOrNull : (cands[0] || null);
      if (!sid) {
        if (student.isPlayer) LS.State.addLog("normal", "【" + master.name + "】目前并无高出你当前待破阶瓶颈（需高15级以上）的造诣可资拆解。");
        return false;
      }

      var relM2S = LS.State.getRel(master, student.id, student.name);
      if ((relM2S.hatred || 0) >= 20) {
        if (student.isPlayer) LS.State.addLog("normal", "【" + master.name + "】冷哼一声拂袖不理。");
        return false;
      }
      var sameSect = !!(student.factionId && student.factionId === master.factionId);
      var isClose = /师徒|伴侣|义亲|结义|亲子|义子|义父/.test(relM2S.title || "") || (relM2S.favor || 0) >= 58;
      if (!sameSect && !isClose && (relM2S.favor || 0) < 24) {
        if (student.isPlayer) LS.State.addLog("normal", "与【" + master.name + "】交情尚浅（需对方好感 ≥ 24、同门或师徒至亲），对方不便倾囊指点破阶玄关。");
        return false;
      }

      var gateLv = student.skills[sid].lv || 30;
      var feeTable = { 30: 350, 60: 1200, 95: 3200, 130: 6800, 170: 12000 };
      var fee = (isClose || (sameSect && (master.rankLv || 0) >= 2)) ? 0 : (feeTable[gateLv] || Math.max(350, gateLv * 22));
      if (fee > 0 && !LS.State.payWen(student, fee, true)) {
        if (student.isPlayer) LS.State.addLog("normal", "备礼求教【" + master.name + "】拆解 " + gateLv + " 级玄关需束脩茶礼 " + LS.State.fmtWen(fee) + "。");
        return false;
      }
      if (fee > 0) LS.State.addWen(master, fee);

      master.busyUntilTick = s.tick + 2;
      student.teachCd[cdKey] = s.tick + 5;
      student.stamina = Math.max(0, (student.stamina || 40) - 12);
      LS.State.adjustRel(student, master, { favor: 6, grace: 8 }, null, { note: "蒙其指点破阶关窍" });

      var bRes = LS.State.trySkillBreakthrough(student, sid, "master_guide", { silentFail: true });
      if (!bRes.ok) {
        var req = LS.State.getSkillExpReq(gateLv);
        var addAcc = Math.max(12, Math.round(req * 0.28));
        if (!student.breakAccum) student.breakAccum = {};
        student.breakAccum[sid] = Math.min(req * 2, (student.breakAccum[sid] || 0) + addAcc);
        if (student.isPlayer) {
          LS.State.addLog(
            "important",
            "【名师喂招" + (fee > 0 ? ("·束脩" + LS.State.fmtWen(fee)) : "") + "】【" + master.name + "】为你细细拆解「" +
            LS.Data.getSkillName(sid) + "」" + gateLv + " 级关窍；虽未当场破境，破境积淀已大增 +" + addAcc + "，距水到渠成更近一步！"
          );
        }
      }
      return true;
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
        LS.State.adjustRel(student, master, { grace: 6, favor: 5 }, null, { note: "蒙其倾囊指点武学破障", heavyNote: true });
        if (!student.teachCd) student.teachCd = {};
        student.teachCd[master.id] = s.tick + 6;
      } else if (freeReason === "同门传功") {
        master.contrib = (master.contrib || 0) + 6;
        LS.State.adjustRel(student, master, { favor: 4, grace: 3 }, null, { note: "同门传功授业之谊" });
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
            LS.World.enforceSectDiscipline(ac, "破色戒私会红颜", 2);
          }
        });

        var msg = isLoveHate
          ? ("【孽缘缠绵】你与【" + target.name + "】在恨意与执念交织间红烛共度，难分爱恨。")
          : ("【春宵一刻】红烛高照，你与【" + target.name + "】共度良宵，情意更笃，心神俱畅。");
        if (actor.isPlayer) LS.State.addLog("important", msg);
      } else {
        var myPow = this.calcPower(actor);
        var oppPow = this.calcPower(target);
        var oppWeak = LS.State.totalWounds(target).sum >= 45 || (target.poisons.illusion || 0) >= 20;
        if (!oppWeak && myPow < oppPow * 1.15) {
          if (actor.isPlayer) LS.State.addLog("combat", "【强逼失手】你妄图仗势轻薄【" + target.name + "】，对方含怒拔刃相向！");
          LS.State.adjustRel(target, actor, { hatred: 65, favor: -80 }, "死仇");
          this.resolveDuel(target, actor, true, !actor.isPlayer);
          return false;
        }
        actor.stamina = Math.max(0, actor.stamina - 18);
        actor.infamy += 24;
        actor.bounty = Math.min(200, (actor.bounty || 0) + 15);
        actor.hidden.karma = LS.State.clamp(actor.hidden.karma + 22, 0, 200);
        actor.hidden.lecherCount = (actor.hidden.lecherCount || 0) + 1;
        if (LS.World && LS.World.markHeatSpot) {
          LS.World.markHeatSpot(actor, actor.x, actor.y, actor.z, 22, 2);
        }

        var loveHateRoll = (relT2A.favor >= 35 || (target.hidden.discipline <= 38 && target.hidden.kindness <= 38));
        if (loveHateRoll) {
          LS.State.adjustRel(target, actor, { hatred: 75, fear: 25, favor: 15 }, "孽缘·爱恨交织");
          LS.State.adjustRel(actor, target, { favor: 12 }, "孽缘·爱恨交织");
          LS.State.recordLife(target, "遭【" + actor.name + "】仗势轻薄折辱，恨意与执念化作孽缘", { sensitivity: 14, kindness: -8 }, true);
          if (actor.isPlayer) {
            LS.State.addLog("important", "【采花孽缘】你仗势欺凌【" + target.name + "】，对方含恨立誓却又执念缠心，结下【孽缘·爱恨交织】！");
          }
        } else {
          LS.State.ensureRel(target, actor.id, actor.name).favor = -100;
          LS.State.adjustRel(target, actor, { hatred: 105, fear: 35 }, "血辱死仇");
          LS.State.recordLife(target, "遭恶徒【" + actor.name + "】采花折辱，誓死报此血仇", { sensitivity: 16, kindness: -10 }, true);
          if (actor.isPlayer) {
            LS.State.addLog("combat", "【采花恶行·血仇】你仗势欺凌【" + target.name + "】，对方立下不死不休血誓！你恶名大涨，遭官府悬赏 15 两海捕缉拿！");
          }
        }
        if (actor.factionId && LS.World && LS.World.enforceSectDiscipline) {
          LS.World.enforceSectDiscipline(actor, "行采花恶行败坏门风", 2);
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

  // 2. 阴谋挑拨、正向结交结义与买凶暗杀动词
  LS.extend(LS.Events.Economy, {
    sowDiscord: function (actor, target) {
      if (!actor || !target || !target.alive) return false;
      var s = LS.State.current;
      // v2.2.0 职场进谗：若目标在铺面挂职，优先向其本铺东家或大掌柜挑拨进谗（促成考评扣分与晦日开革）
      var bossCands = [];
      if (target.jobSlotId && LS.Industry && LS.Industry.getIndustryById) {
        var tInd = LS.Industry.getIndustryById(target.jobSlotId);
        if (tInd) {
          [tInd.ownerId, tInd.managerId].forEach(function (bid) {
            if (!bid || bid === actor.id || bid === target.id) return;
            var bObj = LS.State.findActor(bid);
            if (bObj && bObj.alive && !bObj.prison) bossCands.push(bObj);
          });
        }
      }
      var candidates = s.npcs.filter(function (o) {
        return o.alive && o.id !== target.id && o.id !== actor.id && !LS.State.isChild(o) &&
          ((o.x === target.x && o.y === target.y && o.z === target.z) || (target.factionId && o.factionId === target.factionId && o.rankLv >= 3));
      });
      if (!bossCands.length && !candidates.length) {
        if (actor.isPlayer) LS.State.addLog("normal", "四下并无合适的第三人可供挑拨是非。");
        return false;
      }
      var useBoss = bossCands.length > 0 && (actor.isPlayer || actor.jobSlotId === target.jobSlotId || Math.random() < 0.72);
      var victim = useBoss ? LS.State.pick(bossCands) : LS.State.pick(candidates);
      var isShopSlander = useBoss;
      var pairBond = Math.max(0, LS.State.getRel(victim, target.id, target.name).favor || 0);
      var val = Math.round(actor.skills.koucai.lv * 0.72 + actor.attrs.int * 0.42);
      var diff = Math.round(victim.attrs.wil * 0.65 + victim.attrs.int * 0.35 + 22 + pairBond * 0.35);
      var chk = LS.Events.rollCheck(actor, val, diff, isShopSlander ? "掌柜前搬弄进谗" : "巧言离间");
      actor.stamina = Math.max(0, actor.stamina - 10);
      LS.State.gainSkill(actor, "koucai", 2);

      if (chk.ok) {
        var hatOnBoss = isShopSlander ? LS.State.randInt(14, 24) : LS.State.randInt(10, 16);
        var hatOnTarget = LS.State.randInt(12, 20);
        LS.State.adjustRel(
          victim,
          target,
          { hatred: hatOnBoss, favor: isShopSlander ? -22 : -14, suspicion: isShopSlander ? 26 : 14 },
          null,
          isShopSlander ? { note: "听信流言疑其怠工舞弊" } : undefined
        );
        LS.State.adjustRel(target, victim, { hatred: hatOnTarget, favor: -16 });
        LS.State.recordLife(actor, (isShopSlander ? "向掌事【" + victim.name + "】进谗排挤同侪【" + target.name + "】" : "巧施反间计令【" + target.name + "】与【" + victim.name + "】生出嫌隙"), { kindness: -2, social: 1 }, false);
        if (actor.isPlayer || target.isPlayer || victim.isPlayer) {
          LS.State.addLog(
            "important",
            isShopSlander
              ? ("【职场进谗】【" + actor.name + "】在掌事【" + victim.name + "】面前添油加醋暗参一本，令其对【" + target.name + "】大生嫌恶（月底考评危殆）！")
              : ("【挑拨离间】【" + actor.name + "】旁敲侧击添油加醋，令【" + target.name + "】与【" + victim.name + "】生出猜忌嫌隙！"),
            chk.tag
          );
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
        LS.State.adjustRel(target, actor, { favor: fAdd, hatred: -4 }, null, { casual: true, note: "茶肆拼桌纵谈风闻" });
        LS.State.adjustRel(actor, target, { favor: Math.max(5, fAdd - 2) }, null, { casual: true, note: "茶肆拼桌纵谈风闻" });
        if (actor.isPlayer || target.isPlayer) {
          var peer = actor.isPlayer ? target : actor;
          var rNow = LS.State.getRel(peer, actor.isPlayer ? actor.id : target.id);
          var capHint = (rNow.favor || 0) >= 28 ? "（茶肆泛交已达点头熟人上限）" : "（好感提升）";
          LS.State.addLog("social", "【茶肆相交】你与【" + peer.name + "】（" + peer.stance + "·" + peer.rank + "）把酒纵谈江湖风闻，相谈甚欢" + capHint + "。", chk.tag);
        }
        return true;
      }
      if (actor.isPlayer) {
        LS.State.addLog("social", "你上前与【" + target.name + "】搭话闲谈，奈何投缘未深，只淡淡拱手别过。", chk.tag);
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
        var prevMaxHat = Math.max(rAT.hatred || 0, rTA.hatred || 0);
        var drop = LS.State.randInt(18, 30);
        LS.State.adjustRel(actor, target, { hatred: -drop, favor: 10 }, null, { note: "把盏冰释前嫌" });
        LS.State.adjustRel(target, actor, { hatred: -drop, favor: 10 }, null, { note: "把盏冰释前嫌" });
        LS.State.recordLife(actor, "与【" + target.name + "】把盏冰释前嫌，化干戈为玉帛", prevMaxHat >= 35 ? { kindness: 1, sensitivity: -1 } : null, false);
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
      LS.State.adjustRel(target, actor, { favor: 12, grace: 12 }, null, { note: "蒙其热心点拨武学", heavyNote: true });
      LS.State.adjustRel(actor, target, { favor: 8 }, null, { note: "顺手点拨后进武艺" });
      if (actor.isPlayer) {
        LS.State.addLog("normal", "【指点后进】你顺手点拨【" + target.name + "】几招「" + best.name + "」要诀，对方受益匪浅、深感提携之恩。");
      } else if (target.isPlayer) {
        LS.State.addLog("important", "【前辈指点】【" + actor.name + "】见你根骨不错，热心点拨「" + best.name + "」发力关窍，你顿时豁然开朗！");
      }
      return true;
    },

    // v2.2.1 五项市井善举动词（同权零和，不刷日常大五仁善防洗白）及把柄勒索/欺生敲诈
    charityClinic: function (actor, target) {
      if (!actor || !target || !actor.alive || !target.alive) return false;
      var ysLv = (actor.skills && actor.skills.yishu) ? actor.skills.yishu.lv : 0;
      if (ysLv < 16) return false;
      var wSum = LS.State.totalWounds(target).sum;
      var pSum = LS.State.totalPoisons(target);
      if (wSum < 12 && pSum < 10) return false;

      var healVal = Math.min(20, 6 + Math.round(ysLv * 0.16));
      LS.Data.BODY_PARTS.forEach(function (bp) {
        target.wounds[bp.id].ext = Math.max(0, target.wounds[bp.id].ext - healVal);
        target.wounds[bp.id].int = Math.max(0, target.wounds[bp.id].int - Math.round(healVal * 0.65));
      });
      if (pSum > 0) {
        LS.Data.POISONS.forEach(function (po) {
          if ((target.poisons[po.id] || 0) > 0) {
            target.poisons[po.id] = Math.max(0, target.poisons[po.id] - Math.round(healVal * 0.75));
          }
        });
      }
      LS.State.gainSkill(actor, "yishu", 1.4, "craft_practice");
      actor.fame = (actor.fame || 0) + 2;
      LS.State.adjustRel(target, actor, { grace: 12, favor: 10, hatred: -6 }, null, { note: "伤病蒙其悬壶义诊", heavyNote: true });
      if (actor.isPlayer) {
        LS.State.addLog("social", "【悬壶义诊】你见【" + target.name + "】气色晦暗带伤染恙，顺手为其把脉施针调理（医术精进，声望+2，对方暗恶意消解并铭记恩情）。");
      } else if (target.isPlayer) {
        LS.State.addLog("important", "【悬壶义诊】通晓岐黄的【" + actor.name + "】见你带伤染恙，主动上前搭脉施针替你平复伤毒！");
      }
      return true;
    },

    craftAssistPeer: function (actor, target) {
      if (!actor || !target || !actor.alive || !target.alive) return false;
      var sk = actor.skills || {};
      var dzLv = (sk.duanzao && sk.duanzao.lv) || 0;
      var qgLv = (sk.qiaogong && sk.qiaogong.lv) || 0;
      var scLv = (sk.suanchou && sk.suanchou.lv) || 0;
      var jsLv = (sk.jianshang && sk.jianshang.lv) || 0;
      var lit = LS.State.getLiteracyPct(actor);

      if ((dzLv >= 16 || qgLv >= 16) && ((target.weaponDur !== undefined && target.weaponDur < 88) || (target.armorDur !== undefined && target.armorDur < 88))) {
        target.weaponDur = Math.min(100, (target.weaponDur || 80) + 20);
        target.armorDur = Math.min(100, (target.armorDur || 80) + 20);
        var useSk = dzLv >= qgLv ? "duanzao" : "qiaogong";
        LS.State.gainSkill(actor, useSk, 1.1, "craft_practice");
        LS.State.adjustRel(target, actor, { grace: 8, favor: 8 }, null, { note: "蒙其顺手修缮兵甲" });
        if (actor.isPlayer) {
          LS.State.addLog("social", "【百工搭手】你见【" + target.name + "】随身兵甲磨损豁口，顺手借锤砧替其磨刃固甲（" + LS.Data.getSkillName(useSk) + "精进，结下人情）。");
        } else if (target.isPlayer) {
          LS.State.addLog("social", "【百工搭手】【" + actor.name + "】见你兵甲残损，热心出手替你校正锋刃甲叶（兵甲耐久+20%）。");
        }
        return true;
      }
      if ((scLv >= 16 || jsLv >= 16 || lit >= 32) && LS.State.getLiteracyPct(target) < 22) {
        var scholarSk = scLv >= jsLv ? (scLv >= 16 ? "suanchou" : "zaxue") : "jianshang";
        LS.State.gainSkill(actor, scholarSk, 1.0, "craft_practice");
        LS.State.addLiteracyExp(target, 6, 30);
        LS.State.adjustRel(target, actor, { grace: 8, favor: 8 }, null, { note: "蒙其代写书信点拨账目" });
        if (actor.isPlayer) {
          LS.State.addLog("social", "【百工搭手】你顺手替不通文墨的【" + target.name + "】代写家书并理清工钱账目，对方连声道谢。");
        } else if (target.isPlayer) {
          LS.State.addLog("social", "【百工搭手】通晓文墨的【" + actor.name + "】顺手替你辨验器物、指点字义（识字微进）。");
        }
        return true;
      }
      return false;
    },

    praiseToBoss: function (actor, target) {
      if (!actor || !target || !actor.alive || !target.alive) return false;
      var boss = null;
      if (target.jobSlotId && LS.Industry && LS.Industry.getIndustryById) {
        var ind = LS.Industry.getIndustryById(target.jobSlotId);
        if (ind) {
          var candId = (ind.ownerId && ind.ownerId !== actor.id && ind.ownerId !== target.id)
            ? ind.ownerId
            : ((ind.managerId && ind.managerId !== actor.id && ind.managerId !== target.id) ? ind.managerId : null);
          if (candId) boss = LS.State.findActor(candId);
        }
      } else if (target.factionId) {
        var fac = LS.State.getFaction(target.factionId);
        if (fac && fac.leaderId && fac.leaderId !== actor.id && fac.leaderId !== target.id) {
          boss = LS.State.findActor(fac.leaderId);
        }
      }
      if (!boss || !boss.alive || boss.prison) return false;
      var val = Math.round((actor.skills.koucai.lv || 0) * 0.65 + (actor.attrs.cha || 40) * 0.40 + 8);
      var chk = LS.Events.rollCheck(actor, val, 44, "美言解围");
      LS.State.gainSkill(actor, "koucai", 1.1);
      if (!chk.ok) return false;

      if (target.jobSlotId) target.jobPerf = Math.min(36, (target.jobPerf || 0) + 6);
      LS.State.adjustRel(boss, target, { favor: 10, hatred: -8, suspicion: -18 }, null, { noTouch: true });
      LS.State.adjustRel(target, actor, { grace: 11, favor: 11 }, null, { note: "掌事跟前仗义美言解围", heavyNote: true });
      if (actor.isPlayer) {
        LS.State.addLog("social", "【美言解围】你在掌事【" + boss.name + "】面前替【" + target.name + "】据实美言几句，打消了上位疑虑（对方考绩与风评回升，深感你恩）。", chk.tag);
      } else if (target.isPlayer) {
        LS.State.addLog("important", "【美言解围】【" + actor.name + "】在掌事【" + boss.name + "】跟前替你仗义执言，令掌事对你的猜忌大消、考绩加分！", chk.tag);
      }
      return true;
    },

    stopStreetBully: function (actor, target) {
      if (!actor || !target || !actor.alive || !target.alive) return false;
      var isCangued = !!(target.cangue || (target.cangueDays || 0) > 0);
      var isWeakHurt = LS.State.totalWounds(target).sum >= 24 && LS.State.getTotalWen(target) < 200;
      if (!isCangued && !isWeakHurt) return false;

      var paid = 0;
      if (LS.State.getWen(actor) >= 220 && LS.State.payWen(actor, 35, false)) {
        paid = 35;
        if (!isCangued) LS.State.addWen(target, 35);
      }
      actor.fame = (actor.fame || 0) + 3;
      LS.State.adjustRel(target, actor, { grace: 14, favor: 12, hatred: -10 }, null, { note: "落难受辱蒙其挺身解围", heavyNote: true });
      if (actor.isPlayer) {
        LS.State.addLog("social", "【喝止欺凌】你见【" + target.name + "】" + (isCangued ? "戴枷街口遭顽徒唾骂欺辱" : "带伤困顿遭泼皮围堵") + "，当即沉声喝退宵小" + (paid ? "并买来茶水伤药安抚" : "") + "（声望+3）。");
      } else if (target.isPlayer) {
        LS.State.addLog("important", "【仗义解围】正当宵小趁你困顿围拢奚落之际，【" + actor.name + "】按剑上前沉声喝退众人替你解围！");
      }
      return true;
    },

    oneMealGrace: function (actor, target) {
      if (!actor || !target || !actor.alive || !target.alive) return false;
      var myCash = LS.State.getWen(actor);
      if (myCash < 240) return false;
      var isHungry = (target.starveDays || 0) >= 1 || LS.State.getTotalWen(target) < 48;
      if (!isHungry) return false;

      var mealWen = Math.min(60, Math.max(28, Math.round(myCash * 0.06)));
      if (!LS.State.payWen(actor, mealWen, false)) return false;
      LS.State.addWen(target, mealWen);
      target.starveDays = Math.max(0, (target.starveDays || 0) - 2);
      actor.fame = (actor.fame || 0) + 1;
      LS.State.adjustRel(target, actor, { grace: 16, favor: 14, hatred: -8 }, null, { note: "饥寒交迫蒙赐一饭之恩", heavyNote: true });
      if (actor.isPlayer) {
        LS.State.addLog("social", "【一饭之恩】你见" + (LS.State.isChild(target) ? "孤童" : "落魄客") + "【" + target.name + "】饥肠辘辘，掏出 " + LS.State.fmtWen(mealWen) + " 买了热腾腾的炊饼汤面相赠。");
      } else if (target.isPlayer) {
        LS.State.addLog("important", "【一饭之恩】饥肠辘辘之际，【" + actor.name + "】买来热炊饼并塞给你 " + LS.State.fmtWen(mealWen) + " 应急度荒！");
      }
      return true;
    },

    blackmailByLeverage: function (actor, target) {
      var s = LS.State.current;
      if (!s || !actor || !target || !actor.alive || !target.alive) return false;
      var myRel = LS.State.getRel(actor, target.id, target.name);
      var lev = myRel.leverage || 0;
      if (lev < 16) return false;
      var secretStr = myRel.leverageNote || "昔日街巷阴私";
      var hushFee = LS.State.clamp(Math.round(240 + lev * 12 + LS.State.getTotalWen(target) * 0.12), 220, 6200);

      if (target.isPlayer) {
        LS.Events.pushUrgent({
          type: "leverage_blackmail",
          npcId: actor.id,
          fee: hushFee,
          secretStr: secretStr,
          title: "【把柄要挟】【" + actor.name + "】拿捏「" + secretStr + "」索要封口银！",
          desc: "【" + actor.name + "】（" + actor.rank + "，战力 " + LS.Combat.calcPower(actor) + "）压低声音似笑非笑提及你此前「" + secretStr + "」的把柄，开价 " + LS.State.fmtWen(hushFee) + " 买断封口，否则便要向你掌事/山门或官府抖落！",
          options: ["破财 " + LS.State.fmtWen(hushFee) + " 买断封口", "翻脸拔刃威慑/灭口", "硬顶拒付（任其张扬）"]
        });
        return true;
      }

      // 玩家主动敲打 NPC，或 NPC 之间互相捏把柄敲竹杠
      var tProf = (LS.Events && LS.Events.getPersonalityProfile) ? LS.Events.getPersonalityProfile(target) : { calmBias: 1, evilBias: 0.5, orderBias: 1 };
      var powR = LS.Combat.calcPower(target) / Math.max(15, LS.Combat.calcPower(actor));
      var canPay = LS.State.getTotalWen(target) >= hushFee;
      var dPool = [
        { act: "pay", w: canPay ? (22 * (tProf.calmBias || 1) * (tProf.orderBias || 1)) : 0 },
        { act: "fight", w: 14 * Math.pow(LS.State.clamp(powR, 0.3, 2.2), 1.8) * (0.5 + 0.6 * (tProf.evilBias || 0.5)) },
        { act: "refuse", w: 10 }
      ];
      var pickD = (LS.Events && LS.Events.weightedPick) ? LS.Events.weightedPick(dPool) : dPool[0];
      if (pickD && pickD.act === "pay" && LS.State.payWen(target, hushFee, true)) {
        LS.State.addWen(actor, hushFee);
        LS.State.adjustRel(actor, target, { leverage: -100 }, null, { leverageNote: "", noTouch: true });
        LS.State.adjustRel(target, actor, { hatred: 20, fear: 12, favor: -22 }, null, { note: "拿捏把柄敲诈封口银" });
        if (actor.isPlayer) {
          LS.State.addLog("important", "【把柄变现】你拿「" + secretStr + "」轻描淡写敲打【" + target.name + "】，对方脸色青白交出封口费 " + LS.State.fmtWen(hushFee) + " 买断阴私！");
        }
        return true;
      }
      if (pickD && pickD.act === "fight") {
        LS.State.adjustRel(actor, target, { leverage: -100, hatred: 30 }, null, { leverageNote: "" });
        LS.State.adjustRel(target, actor, { hatred: 38, favor: -35 });
        if (actor.isPlayer) {
          LS.State.addLog("combat", "【要挟翻脸】【" + target.name + "】恼羞成怒拒绝受制，当场拔刃欲杀人灭口！");
        }
        LS.Combat.resolveDuel(target, actor, true, !actor.isPlayer && !target.isPlayer);
        return true;
      }
      // 拒不给钱 -> 告密揭发损耗把柄
      LS.State.adjustRel(actor, target, { leverage: -100 }, null, { leverageNote: "", noTouch: true });
      LS.State.adjustRel(target, actor, { hatred: 32, favor: -30 }, null, { note: "四处抖落阴私坏我名声" });
      target.infamy = (target.infamy || 0) + 8;
      if (target.jobSlotId && LS.Industry && LS.Industry.getIndustryById) {
        var tInd = LS.Industry.getIndustryById(target.jobSlotId);
        var boss = tInd && LS.Industry.getShopExaminer ? LS.Industry.getShopExaminer(tInd) : null;
        if (boss && boss.alive) {
          LS.State.adjustRel(boss, target, { suspicion: 30, favor: -18, hatred: 14 }, null, { note: "闻人举发其暗藏劣迹" });
        }
      }
      if (actor.isPlayer) {
        LS.State.addLog("social", "【抖落阴私】【" + target.name + "】硬顶拒付封口钱，你索性将其「" + secretStr + "」抖落出去，令其声名狼藉（恶名+8）！");
      }
      return true;
    },

    scornBullyExtort: function (actor, target) {
      if (!actor || !target || !actor.alive || !target.alive) return false;
      var myRel = LS.State.getRel(actor, target.id, target.name);
      var sc = myRel.scorn || 0;
      if (sc < 18) return false;
      var fee = LS.State.clamp(Math.round(35 + sc * 1.6), 35, 280);

      if (target.isPlayer) {
        LS.Events.pushUrgent({
          type: "scorn_bully",
          npcId: actor.id,
          fee: fee,
          title: "【欺生刁难】【" + actor.name + "】斜睨轻慢，拦路索讨茶水孝敬钱！",
          desc: "【" + actor.name + "】（" + actor.rank + "，战力 " + LS.Combat.calcPower(actor) + "）见你面生势单，抱臂斜睨拦住去路索要 " + LS.State.fmtWen(fee) + "「街面茶水孝敬」（若正面打服对方，轻慢将尽数化为敬畏）！",
          options: ["硬气拔拳反击立威", "暂忍一时塞 " + LS.State.fmtWen(fee) + " 碎银"]
        });
        return true;
      }

      if (actor.jobSlotId && actor.jobSlotId === target.jobSlotId) {
        target.jobPerf = Math.max(-30, (target.jobPerf || 0) - 5);
        LS.State.adjustRel(target, actor, { hatred: 10, favor: -12 }, null, { note: "同铺欺生推诿脏活" });
        if (actor.isPlayer) {
          LS.State.addLog("social", "【铺内欺生】你把苦活脏活推给新来的【" + target.name + "】顶缸，压了对方一头。");
        }
        return true;
      }
      if (LS.State.getWen(target) >= fee && LS.Combat.calcPower(actor) >= LS.Combat.calcPower(target) * 1.15) {
        LS.State.payWen(target, fee, false);
        LS.State.addWen(actor, fee);
        LS.State.adjustRel(target, actor, { hatred: 14, fear: 8, favor: -16 }, null, { note: "恃强欺生敲诈碎银" });
        if (actor.isPlayer) {
          LS.State.addLog("social", "【欺生索钱】你斜睨拦住势弱的【" + target.name + "】，逼其乖乖孝敬了 " + LS.State.fmtWen(fee) + " 茶水钱。");
        }
        return true;
      }
      var res = LS.Combat.resolveDuel(actor, target, false, !actor.isPlayer && !target.isPlayer);
      if (!res.win && target.alive && LS.State.flipScornToRespect) {
        LS.State.flipScornToRespect(actor, target, 20);
      }
      return true;
    },

    npcSwornBond: function (actor, target) {
      var s = LS.State.current;
      if (!s || !actor || !target || !actor.alive || !target.alive || LS.State.isChild(actor) || LS.State.isChild(target)) return false;
      var rAT = LS.State.getRel(actor, target.id, target.name);
      var rTA = LS.State.getRel(target, actor.id, actor.name);
      if (rAT.title || rTA.title) return false;
      var swBeforeA = LS.State.countLivingSworn ? LS.State.countLivingSworn(actor) : 0;
      var swBeforeB = LS.State.countLivingSworn ? LS.State.countLivingSworn(target) : 0;
      LS.State.adjustRel(actor, target, { favor: 22, grace: 15 }, "义亲", { note: "撮土为香生死结义", heavyNote: true });
      LS.State.adjustRel(target, actor, { favor: 22, grace: 15 }, "义亲", { note: "撮土为香生死结义", heavyNote: true });
      LS.State.recordLife(actor, "与【" + target.name + "】意气相投，撮土为香结为生死义亲", swBeforeA === 0 ? { kindness: 1, social: 2 } : null, true);
      LS.State.recordLife(target, "与【" + actor.name + "】意气相投，撮土为香结为生死义亲", swBeforeB === 0 ? { kindness: 1, social: 2 } : null, true);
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

      LS.State.adjustRel(actor, target, { favor: 26, grace: 12 }, "伴侣", { note: "倾心相许白首伴侣", heavyNote: true });
      LS.State.adjustRel(target, actor, { favor: 26, grace: 12 }, "伴侣", { note: "倾心相许白首伴侣", heavyNote: true });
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
        if (!LS.World.joinFaction(target, fac.id, { invitedByElder: actor.rankLv >= 3 })) {
          return false;
        }
        var pCapR = (LS.World && LS.World.calcFactionPowerCap) ? LS.World.calcFactionPowerCap(fac) : 600;
        if (fac.power < pCapR) fac.power = Math.min(pCapR, fac.power + 4);
        actor.merit += 15;
        LS.State.adjustRel(target, actor, { favor: 12, grace: 8 }, "引荐同门", { note: "蒙其引荐拜入山门", heavyNote: true });
        LS.State.addLog("important", "【招揽贤才】【" + target.name + "】感佩你的诚意，欣然投效【" + fac.name + "】（你获引荐功劳 +15）！", chk.tag);
        return true;
      } else {
        LS.State.addLog("normal", "【" + target.name + "】拱手婉拒：「在下闲云野鹤惯了，暂不愿受门规拘束。」", chk.tag);
        return false;
      }
    },

    // v2.1.4 买凶三渠道校验（1. 洛州暗渠鬼市直雇；2. 同格有界青/血吼/凶徒愿接私活；3. 五大商埠茶肆暗桩转递）
    findLocalWillingHitman: function (actor, target) {
      var s = LS.State.current;
      if (!s || !actor || !target) return null;
      var cands = (s.npcs || []).filter(function (n) {
        if (!n || !n.alive || n.prison || n.cangue || (n.cangueDays || 0) > 0 || LS.State.isChild(n)) return false;
        if (n.id === actor.id || n.id === target.id) return false;
        if (n.partyLeaderId === actor.id || actor.partyLeaderId === n.id || n.partyLeaderId === target.id || target.partyLeaderId === n.id) return false;
        if (n.x !== actor.x || n.y !== actor.y || n.z !== actor.z) return false;
        var isUnderworldMember = (n.factionId === "sect_jieqing" || n.factionId === "sect_xuehou");
        var isRuthlessMerc = (n.hidden && (n.hidden.kindness || 50) <= 28 && (n.hidden.karma || 0) >= 28 && LS.Combat.calcPower(n) >= 75);
        if (!isUnderworldMember && !isRuthlessMerc) return false;
        var rToT = LS.State.getRel(n, target.id, target.name);
        if ((rToT.favor || 0) >= 45 || /义亲|结义|伴侣|师徒|亲子|义子|义父|同门/.test(rToT.title || "")) return false;
        if (target.factionId && n.factionId === target.factionId) return false;
        return true;
      });
      if (!cands.length) return null;
      cands.sort(function (a, b) { return LS.Combat.calcPower(b) - LS.Combat.calcPower(a); });
      return cands[0];
    },

    getAssassinChannel: function (actor, target) {
      if (!actor || !target || !target.alive) {
        return { ok: false, mode: "", cost: 15000, hitman: null, label: "", reason: "目标已不在人世。" };
      }
      if (actor.x === 0 && actor.y === 0 && actor.z === -1) {
        return { ok: true, mode: "canal", cost: 15000, hitman: null, label: "暗渠鬼市直雇界青死士 (15两)", reason: "" };
      }
      var localMerc = this.findLocalWillingHitman(actor, target);
      if (localMerc) {
        return {
          ok: true,
          mode: "local_hitman",
          cost: 15000,
          hitman: localMerc,
          label: "密雇在场狠人【" + localMerc.name + "】接私活 (15两)",
          reason: ""
        };
      }
      var t = LS.World && LS.World.getTerrainAt ? LS.World.getTerrainAt(actor.x, actor.y, actor.z) : null;
      if (t && t.hasMarket && actor.z === 0) {
        return { ok: true, mode: "teahouse_broker", cost: 15000, hitman: null, label: "商埠茶肆暗桩转递血酬 (15两)", reason: "" };
      }
      return {
        ok: false,
        mode: "",
        cost: 15000,
        hitman: null,
        label: "",
        reason: "此处荒僻无买凶门路（须赴 (0,0,-1) 洛州暗渠鬼市、五大商埠茶肆暗桩，或同格有界青/血吼凶徒在场接活）！"
      };
    },

    hireAssassin: function (actor, target) {
      var s = LS.State.current;
      if (!actor || !target || !target.alive) return false;
      if (!actor.isPlayer) {
        var rCheck = LS.State.getRel(actor, target.id, target.name);
        var sameSectSlot = false;
        if (actor.factionId && actor.factionId === target.factionId && actor.rankLv >= 1 && target.rankLv === actor.rankLv + 1) {
          var af = LS.State.getFaction(actor.factionId);
          if (af && LS.World && LS.World.getRankSlotInfo) {
            sameSectSlot = LS.World.getRankSlotInfo(af, target.rankLv).holders.length >= LS.World.getRankSlotInfo(af, target.rankLv).cap;
          }
        }
        if ((rCheck.hatred || 0) < 35 && !sameSectSlot) {
          if (s && s.auditStats) s.auditStats.unmotivatedAssassins = (s.auditStats.unmotivatedAssassins || 0) + 1;
          return false;
        }
      }
      var ch = this.getAssassinChannel(actor, target);
      if (!ch.ok) {
        if (actor.isPlayer) LS.State.addLog("normal", "【买凶无门】" + ch.reason);
        return false;
      }
      var cost = ch.cost || 15000;
      if (!LS.State.payWen(actor, cost, true)) {
        if (actor.isPlayer) LS.State.addLog("normal", "暗市血酬不足（买凶需 " + LS.State.fmtWen(cost) + "）。");
        return false;
      }
      var hiredNpc = ch.hitman;
      var killerPower;
      if (hiredNpc && hiredNpc.alive) {
        LS.State.addWen(hiredNpc, cost);
        hiredNpc.hidden.karma = LS.State.clamp((hiredNpc.hidden.karma || 0) + 10, 0, 200);
        killerPower = LS.Combat.calcPower(hiredNpc) + LS.State.randInt(10, 34);
      } else {
        var jqAss = LS.State.getFaction("sect_jieqing");
        if (jqAss) {
          var cutAss = Math.round(cost * (ch.mode === "canal" ? 0.42 : 0.32));
          jqAss.monthlyFlowWen = (jqAss.monthlyFlowWen || 0) + cutAss;
          LS.State.addFactionWen(jqAss, cutAss);
        }
        var baseAssPow = Math.max(118, Math.round(LS.Combat.calcPower(target) * (ch.mode === "canal" ? 0.96 : 0.88)));
        killerPower = baseAssPow + LS.State.randInt(-12, 46);
      }
      actor.hidden.karma = LS.State.clamp((actor.hidden.karma || 0) + 14, 0, 200);
      var targetPower = LS.Combat.calcPower(target) + LS.State.randInt(1, 35);

      if (killerPower >= targetPower + 22) {
        // v2.1.4 秘密买凶解耦当街手刃 killer 误传，消除双倍生平、四重业力与无目击自挂海捕
        LS.State.killActor(target, "夜行遭神秘黑衣刺客一剑封喉", null, { countKillStat: true });
        LS.State.recordLife(
          actor,
          hiredNpc ? ("暗掷15两血酬密雇【" + hiredNpc.name + "】刺杀【" + target.name + "】得手") : ("斥重金买凶刺杀【" + target.name + "】得手"),
          { kindness: -10, karma: 12 },
          true
        );
        if (hiredNpc && hiredNpc.alive) {
          LS.State.recordLife(hiredNpc, "收受15两暗市血酬夜袭刺杀【" + target.name + "】得手", { kindness: -6, karma: 10 }, true);
        }
        if (actor.isPlayer || target.isPlayer) {
          LS.State.addLog("important", "【买凶得手】" + (hiredNpc ? ("受雇凶徒【" + hiredNpc.name + "】蒙面") : "黑市死士") + "夜袭得手，【" + target.name + "】已横死暗巷！");
        } else if (target.rankLv >= 3 || (target.estates && target.estates.length > 0)) {
          LS.State.pushRumor(target.x + "," + target.y, "【" + target.name + "】昨夜遭蒙面刺客暗杀于巷口，幕后买主成谜！", "assassin");
        }
      } else if (killerPower >= targetPower - 10) {
        LS.Combat.inflictWound(target, LS.Data.BODY_PARTS[1], 28, 22, null);
        target.poisons.blood = LS.State.clamp((target.poisons.blood || 0) + 20, 0, 100);
        if (actor.isPlayer || target.isPlayer) {
          LS.State.addLog("combat", "【刺杀重创】蒙面刺客夜袭【" + target.name + "】，虽未取其性命，亦将其重创染毒后遁入夜色！");
        }
      } else {
        actor.infamy += 12;
        LS.State.adjustRel(target, actor, { hatred: 75, favor: -70 }, "死仇", { note: "买凶行刺败露结下死仇", heavyNote: true });
        if (hiredNpc && hiredNpc.alive) {
          hiredNpc.infamy = (hiredNpc.infamy || 0) + 10;
          LS.State.adjustRel(target, hiredNpc, { hatred: 68, favor: -65 }, "死仇", { note: "受雇夜袭行刺败露", heavyNote: true });
        }
        if (actor.isPlayer || target.isPlayer) {
          LS.State.addLog("combat", "【买凶败露】" + (hiredNpc ? ("受雇行刺的【" + hiredNpc.name + "】失手败露并走漏了") : "刺客失手被擒并供出了") + "幕后主使【" + actor.name + "】，【" + target.name + "】立下不死血仇！");
        }
      }
      return true;
    }
  });
})(window.LS = window.LS || {});
