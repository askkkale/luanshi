(function (LS) {
  "use strict";

  // ===========================================================================
  // EA v2.2.1 关系账本与五维单向暗恶意引擎（自 actor.js 无损拆出并升级）
  // 五维单向暗恶意：covet(觊觎) / envy(嫉恨) / suspicion(猜忌) / scorn(轻慢) / leverage(把柄)
  // 与有因血怨 hatred(仇恨) 严格分轨，半透明黑盒仅外显神态词条与【风雨欲来】警兆
  // ===========================================================================
  LS.State = LS.State || {};

  var MALICE_KEYS = ["covet", "envy", "suspicion", "scorn", "leverage"];

  LS.extend(LS.State, {
    MALICE_KEYS: MALICE_KEYS,

    hasAnyRelValue: function (r) {
      if (!r) return false;
      if ((r.favor || 0) !== 0 || (r.hatred || 0) !== 0 || (r.fear || 0) !== 0 || (r.grace || 0) !== 0 || !!r.title) {
        return true;
      }
      for (var i = 0; i < MALICE_KEYS.length; i++) {
        if ((r[MALICE_KEYS[i]] || 0) > 0) return true;
      }
      return false;
    },

    pruneRelLedger: function (actor) {
      if (!actor || !actor.relLedger) return;
      var s = this.current;
      var keys = Object.keys(actor.relLedger);
      for (var i = 0; i < keys.length; i++) {
        var rid = keys[i];
        var r = actor.relLedger[rid];
        if (!r || !this.hasAnyRelValue(r)) {
          delete actor.relLedger[rid];
          continue;
        }
        if (s) {
          var ref = this.findActor(rid);
          var isDead = !ref || ref.alive === false;
          var keepTitle = r.title && /亲|结义|伴侣|师|徒|仇|孽缘|子|父|母|恩/.test(r.title);
          if (isDead && !keepTitle && (r.hatred || 0) < 50 && (r.favor || 0) < 60 && (r.grace || 0) < 15) {
            delete actor.relLedger[rid];
          }
        }
      }
    },

    getRel: function (actor, targetId, targetName) {
      if (actor && actor.relLedger && actor.relLedger[targetId]) {
        if (targetName) actor.relLedger[targetId].name = targetName;
        return actor.relLedger[targetId];
      }
      return {
        id: targetId,
        name: targetName || "无名氏",
        favor: 0,
        hatred: 0,
        fear: 0,
        grace: 0,
        covet: 0,
        envy: 0,
        suspicion: 0,
        scorn: 0,
        leverage: 0,
        leverageNote: "",
        title: "",
        lastTick: 0,
        met: 0,
        note: "",
        loc: null
      };
    },

    ensureRel: function (actor, targetId, targetName) {
      if (!actor.relLedger) actor.relLedger = {};
      var curTick = (this.current && this.current.tick) ? this.current.tick : 1;
      if (!actor.relLedger[targetId]) {
        actor.relLedger[targetId] = {
          id: targetId,
          name: targetName || "无名氏",
          favor: 0,
          hatred: 0,
          fear: 0,
          grace: 0,
          covet: 0,
          envy: 0,
          suspicion: 0,
          scorn: 0,
          leverage: 0,
          leverageNote: "",
          title: "",
          lastTick: curTick,
          met: 0,
          note: "",
          loc: null
        };
      } else if (targetName) {
        actor.relLedger[targetId].name = targetName;
      }
      var obj = actor.relLedger[targetId];
      for (var i = 0; i < MALICE_KEYS.length; i++) {
        if (obj[MALICE_KEYS[i]] === undefined) obj[MALICE_KEYS[i]] = 0;
      }
      if (obj.leverageNote === undefined) obj.leverageNote = "";
      return obj;
    },

    updateRelNote: function (r, noteStr, forceHigh) {
      if (!r || !noteStr) return;
      var clean = String(noteStr).slice(0, 18);
      var staleFeudNote = ((r.hatred || 0) === 0 && (r.favor || 0) > 0 && /交恶|深隙|结怨|芥蒂/.test(r.note || ""));
      if (!r.note || forceHigh || staleFeudNote) {
        r.note = clean;
        return;
      }
      var heavyRe = /救命|代赎|劫狱|血仇|杀父|死仇|叛徒|结义|白首|拜师|授徒|师徒|伴侣|同门|赐兵|赐甲|传功|赠药|接济|因果|敬畏|阴私/;
      if (!heavyRe.test(r.note) || heavyRe.test(clean)) {
        r.note = clean;
      }
    },

    adjustRel: function (actor, target, delta, newTitle, opts) {
      if (!actor || !target || actor.id === target.id) return;
      var clamp = this.clamp;
      var s = this.current;
      var curTick = (s && s.tick) ? s.tick : 1;
      var r = this.ensureRel(actor, target.id, target.name);
      var emo = (s && s.tick > 1 && actor.hidden)
        ? (0.65 + 0.70 * (clamp(actor.hidden.sensitivity !== undefined ? actor.hidden.sensitivity : 45, 0, 100) / 100))
        : 1.0;

      if (!(opts && opts.noTouch)) {
        r.lastTick = curTick;
        r.met = clamp((r.met || 0) + 1, 1, 20);
        if (actor.isPlayer && actor.x === target.x && actor.y === target.y && actor.z === target.z && !target.prison) {
          r.loc = [target.x, target.y, target.z];
        }
      }

      if (delta && delta.favor) {
        var rawFav = delta.favor;
        if (opts && opts.casual && rawFav > 0) {
          var curF = r.favor || 0;
          if (curF >= 28) {
            rawFav = 0;
          } else if (curF >= 20) {
            rawFav = Math.max(1, Math.round(rawFav * 0.45));
          }
        }
        if (rawFav !== 0) {
          var fAdj = Math.round(rawFav * emo);
          if (fAdj === 0) fAdj = rawFav > 0 ? 1 : -1;
          if (opts && opts.casual && rawFav > 0 && (r.favor || 0) < 28) {
            r.favor = clamp(Math.min(29, (r.favor || 0) + fAdj), -100, 100);
          } else {
            r.favor = clamp((r.favor || 0) + fAdj, -100, 100);
          }
        }
      }
      if (delta && delta.hatred) {
        var hAdj = Math.round(delta.hatred * (delta.hatred > 0 ? emo : (1 / Math.max(0.7, emo))));
        if (hAdj === 0) hAdj = delta.hatred > 0 ? 1 : -1;
        r.hatred = clamp((r.hatred || 0) + hAdj, 0, 150);
      }
      if (delta && delta.fear) r.fear = clamp((r.fear || 0) + delta.fear, 0, 100);
      if (delta && delta.grace) {
        r.grace = clamp((r.grace || 0) + delta.grace, 0, 100);
        if (delta.grace >= 8) {
          r.scorn = Math.max(0, (r.scorn || 0) - delta.grace * 2);
          r.envy = Math.max(0, (r.envy || 0) - Math.round(delta.grace * 1.4));
          r.suspicion = Math.max(0, (r.suspicion || 0) - Math.round(delta.grace * 1.2));
        }
      }
      for (var mi = 0; mi < MALICE_KEYS.length; mi++) {
        var mk = MALICE_KEYS[mi];
        if (delta && delta[mk]) {
          r[mk] = clamp((r[mk] || 0) + Math.round(delta[mk]), 0, 100);
        }
      }
      if (opts && opts.leverageNote !== undefined) {
        r.leverageNote = String(opts.leverageNote || "").slice(0, 18);
      }
      if ((r.leverage || 0) <= 0) r.leverageNote = "";

      if (newTitle) r.title = newTitle;
      if (!r.title && r.hatred >= 65) r.title = "死仇";
      else if (r.title === "死仇" && r.hatred < 30) r.title = "";

      if (opts && opts.note) {
        this.updateRelNote(r, opts.note, !!(opts.heavyNote || newTitle || (delta && (delta.grace >= 8 || delta.hatred >= 25))));
      } else if (newTitle) {
        this.updateRelNote(r, "结下「" + newTitle + "」因果", true);
      } else if (delta && curTick > 1) {
        if (delta.grace >= 10) this.updateRelNote(r, "曾蒙仗义施援之恩", true);
        else if (delta.hatred >= 30) this.updateRelNote(r, "江湖交恶结下深隙", true);
        else if (!r.note && delta.favor >= 8) this.updateRelNote(r, "市井论交渐生好感", false);
        else if (!r.note && delta.favor > 0) this.updateRelNote(r, "萍水照面点头之交", false);
      }

      if (!this.hasAnyRelValue(r)) {
        delete actor.relLedger[target.id];
      }
    },

    // 半透明黑盒：从对方对 viewer 的单向暗恶意中提炼可感知的神态征兆（严禁暴露具体暗数值）
    getDemeanorCueFromNpc: function (npc, viewer) {
      if (!npc || !viewer || !npc.relLedger) return null;
      var tr = npc.relLedger[viewer.id];
      if (!tr) return null;
      var entries = [
        { k: "leverage", v: tr.leverage || 0, short: "暗握把柄", cue: "似笑非笑·暗握阴私" + (tr.leverageNote ? ("（" + tr.leverageNote + "）") : ""), cls: "tag-purple" },
        { k: "covet", v: tr.covet || 0, short: "目光觊觎", cue: "目光贪婪·暗觑行囊重宝", cls: "tag-purple" },
        { k: "envy", v: tr.envy || 0, short: "心怀嫉恨", cue: "神色阴鸷·言语微带酸意", cls: "tag-purple" },
        { k: "suspicion", v: tr.suspicion || 0, short: "暗起猜忌", cue: "暗中审视·眼神颇多戒备", cls: "tag-gold" },
        { k: "scorn", v: tr.scorn || 0, short: "面带轻慢", cue: "斜睨轻蔑·视你软弱可欺", cls: "tag-muted" }
      ];
      entries.sort(function (a, b) { return b.v - a.v; });
      if (entries[0].v < 18) return null;
      return entries[0];
    },

    // 正面击败或地位跃升时，「轻慢」瞬间崩解并翻转为「畏惧」（前倨后恭）
    flipScornToRespect: function (observer, subject, fearAdd) {
      if (!observer || !subject || !observer.relLedger) return false;
      var r = observer.relLedger[subject.id];
      if (!r || (r.scorn || 0) <= 0) return false;
      var oldScorn = r.scorn || 0;
      r.scorn = 0;
      r.covet = Math.max(0, (r.covet || 0) - 18);
      r.fear = this.clamp((r.fear || 0) + Math.max(12, fearAdd || Math.round(oldScorn * 0.55)), 0, 100);
      r.favor = this.clamp((r.favor || 0) + 5, -100, 100);
      this.updateRelNote(r, "见识锋芒前倨后恭", true);
      if (subject.isPlayer && oldScorn >= 20) {
        this.addLog("social", "【前倨后恭】往日轻慢于你的【" + observer.name + "】见你实力今非昔比，神色凛然收起轻蔑，拱手间颇显敬畏！");
      }
      return true;
    },

    // 同格照面时按处境自然滋生单向暗恶意（零硬开关，严格受大五底色与交情约束）
    nurtureCoPresentMalice: function (observer, target, ctx) {
      if (!observer || !target || !observer.alive || !target.alive || this.isChild(observer) || this.isChild(target)) return;
      var c = ctx || {};
      var r = observer.relLedger ? observer.relLedger[target.id] : null;
      var fav = r ? (r.favor || 0) : 0;
      var grc = r ? (r.grace || 0) : 0;
      var fear = r ? (r.fear || 0) : 0;
      if (fav >= 38 || grc >= 14) return;

      var h = observer.hidden || {};
      var kind = h.kindness !== undefined ? h.kindness : 50;
      var sens = h.sensitivity !== undefined ? h.sensitivity : 45;

      // 1. 怀璧/露富滋生「觊觎 covet」
      var hasValuableBook = !!(c.hasBook && c.bestStealGrade <= 6);
      var hasDivineGear = (target.weaponBonus || 0) >= 18;
      var cashRich = this.getWen(target) >= 4800 && this.getTotalWen(observer) < 1800;
      if ((hasValuableBook || hasDivineGear || cashRich) && kind <= 44 && fear < 30 && Math.random() < 0.22) {
        var addCv = Math.round((50 - kind) * 0.28 + (hasValuableBook ? 8 : 4));
        this.adjustRel(observer, target, { covet: addCv }, null, { noTouch: true });
      }

      // 2. 同铺/同门争席或同行抢客滋生「嫉恨 envy」
      if ((c.sameShopRival || c.sectRival || c.peerColleague) && (kind < 55 || sens >= 56) && Math.random() < 0.20) {
        var addEv = Math.round(4 + (c.sameShopRival || c.sectRival ? 7 : 3) + Math.max(0, sens - 45) * 0.16);
        this.adjustRel(observer, target, { envy: addEv }, null, { noTouch: true });
      }

      // 3. 恃强欺弱滋生「轻慢 scorn」
      var myP = c.myPow || 50;
      var oppP = c.oppPow || 50;
      if (kind <= 46 && myP >= oppP * 1.42 && !target.factionId && !(target.estates && target.estates.length) && Math.random() < 0.16) {
        this.adjustRel(observer, target, { scorn: Math.round(6 + (50 - kind) * 0.22) }, null, { noTouch: true });
      } else if (r && (r.scorn || 0) > 0 && (oppP >= myP * 1.05 || (target.estates && target.estates.length > 0) || (target.rankLv || -1) >= 2)) {
        this.flipScornToRespect(observer, target, 14);
      }

      // 4. 东家对露富/亏空账房、官差对恶名泼皮滋生「猜忌 suspicion」
      if (observer.factionId === "gov_luozhou" && target.factionId !== "gov_luozhou" && ((target.infamy || 0) >= 14 || (target.bounty || 0) > 0) && Math.random() < 0.26) {
        this.adjustRel(observer, target, { suspicion: Math.round(6 + Math.min(16, (target.infamy || 0) * 0.35)) }, null, { noTouch: true });
      }
      if (target.jobSlotId && LS.Industry && LS.Industry.getIndustryById) {
        var tInd = LS.Industry.getIndustryById(target.jobSlotId);
        if (tInd && (tInd.ownerId === observer.id || tInd.managerId === observer.id) && tInd.accountantId === target.id) {
          if (((tInd.embezzledPoolWen || 0) >= 50 || target.lodging === "deluxe") && Math.random() < 0.35) {
            this.adjustRel(observer, target, { suspicion: Math.round(8 + Math.min(18, (tInd.embezzledPoolWen || 0) / 25)) }, null, { noTouch: true });
          }
        }
      }
    },

    decayActorMaliceMonthly: function (actor, actorMap) {
      if (!actor || !actor.relLedger) return;
      var self = this;
      var keys = Object.keys(actor.relLedger);
      for (var i = 0; i < keys.length; i++) {
        var rid = keys[i];
        var r = actor.relLedger[rid];
        if (!r) continue;
        var peer = actorMap ? actorMap[rid] : this.findActor(rid);
        var fear = r.fear || 0;
        if ((r.covet || 0) > 0) {
          var dropCv = fear >= 24 ? 10 : 3;
          if (peer && (peer.weaponBonus || 0) < 16 && Object.keys(peer.bookProgress || {}).length <= 1 && self.getWen(peer) < 1200) {
            dropCv += 5;
          }
          r.covet = Math.max(0, r.covet - dropCv);
        }
        if ((r.envy || 0) > 0) {
          var sameContext = peer && ((actor.jobSlotId && actor.jobSlotId === peer.jobSlotId) || (actor.factionId && actor.factionId === peer.factionId));
          r.envy = Math.max(0, r.envy - (sameContext ? 2 : 6) - (fear >= 30 ? 5 : 0));
        }
        if ((r.suspicion || 0) > 0) {
          r.suspicion = Math.max(0, r.suspicion - 3);
        }
        if ((r.scorn || 0) > 0) {
          if (peer && ((peer.estates && peer.estates.length > 0) || (peer.rankLv || -1) >= 2)) {
            this.flipScornToRespect(actor, peer, 14);
          } else {
            r.scorn = Math.max(0, r.scorn - 3);
          }
        }
        if ((r.leverage || 0) > 0) {
          r.leverage = Math.max(0, r.leverage - 2);
          if (r.leverage <= 0) r.leverageNote = "";
        }
        if (!this.hasAnyRelValue(r)) {
          delete actor.relLedger[rid];
        }
      }
    }
  });
})(window.LS = window.LS || {});
