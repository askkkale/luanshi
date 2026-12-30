(function (LS) {
  "use strict";

  LS.Combat = LS.Combat || {};
  LS.Events = LS.Events || {};
  LS.Events.Economy = LS.Events.Economy || {};

  // 1. 每日生理伤毒与寿元结算（挂载于 LS.Combat）
  LS.extend(LS.Combat, {
    tickDailyPhysiology: function (actor) {
      if (!actor || !actor.alive) return;

      var hStage = this.getHungerStage(actor);
      if (hStage === 3) {
        actor.stamina = Math.min(15, actor.stamina);
      } else if (hStage === 1) {
        actor.stamina = LS.State.clamp(actor.stamina + 2, 0, 100);
      } else if (hStage === 0) {
        actor.stamina = LS.State.clamp(actor.stamina + 4, 0, 100);
      }

      var p = actor.poisons;
      var isWinter = LS.World && LS.World.getSeason && LS.World.getSeason() === "冬";

      var canHealExt = (p.blood || 0) < 12;
      LS.Data.BODY_PARTS.forEach(function (bp) {
        var w = actor.wounds[bp.id];
        if (canHealExt && w.ext > 0 && Math.random() < 0.45) {
          w.ext = Math.max(0, w.ext - 2);
        } else if ((p.blood || 0) >= 28 && w.ext > 0 && Math.random() < 0.35) {
          w.ext = Math.min(120, w.ext + 3);
        }
        if (w.int > 0 && (p.stagnant || 0) < 10 && Math.random() < (0.15 + actor.skills.neigong.lv * 0.002)) {
          w.int = Math.max(0, w.int - 1);
        }
        if ((w.ext >= 55 || w.int >= 52) && Math.random() < 0.04) {
          var cName = w.int >= 52 ? bp.chronicIn : bp.chronicOut;
          if (actor.chronics.indexOf(cName) === -1) {
            actor.chronics.push(cName);
            actor.hidden.chronicProg = LS.State.clamp(actor.hidden.chronicProg + 12, 0, 100);
            if (actor.isPlayer) {
              LS.State.addLog("combat", "【旧伤成疾】你" + bp.name + "重伤久拖未愈，气血郁结演变为终身暗疾【" + cName + "】！");
            }
          }
        }
      });

      if ((p.cold || 0) >= 25 && isWinter && Math.random() < 0.16) {
        actor.wounds.lleg.int += 4;
        actor.wounds.rleg.int += 4;
        if (actor.isPlayer) {
          LS.State.addLog("combat", "【寒毒入髓】朔风凛冽引动体内寒毒，双腿骨节剧痛如裂（内伤+4）！");
        }
      }

      if ((p.erode || 0) > 0) {
        if (Math.random() < (p.erode / 220)) {
          actor.hidden.maxAge = Math.max(actor.age, actor.hidden.maxAge - 1);
          actor.hidden.chronicProg = LS.State.clamp(actor.hidden.chronicProg + 3, 0, 100);
          if (actor.isPlayer && Math.random() < 0.25) {
            LS.State.addLog("combat", "午夜惊醒，只觉心脉隐隐虚浮发冷，似有阴损蚀骨之兆……");
          }
        }
      }

      if ((p.illusion || 0) >= 18 && Math.random() < 0.25) {
        actor.hidden.sensitivity = LS.State.clamp(actor.hidden.sensitivity + 3, 0, 100);
      }

      ["blood", "stagnant", "cold", "illusion"].forEach(function (pid) {
        if (p[pid] > 0 && Math.random() < 0.18) {
          p[pid] = Math.max(0, p[pid] - 1);
        }
      });

      if (actor.chronics.length > 0 && Math.random() < 0.03) {
        actor.hidden.chronicProg = LS.State.clamp(actor.hidden.chronicProg + actor.chronics.length * 2, 0, 100);
      }
      if (actor.hidden.chronicProg >= 100) {
        if (LS.State.current && LS.State.current.auditStats) {
          LS.State.current.auditStats.chronicDeaths = (LS.State.current.auditStats.chronicDeaths || 0) + 1;
        }
        LS.State.killActor(actor, "体内沉疴暗疾全面崩发，五脏枯竭", null);
        return;
      }
      if (actor.age >= actor.hidden.maxAge && Math.random() < 0.035) {
        if (LS.State.current && LS.State.current.auditStats) {
          LS.State.current.auditStats.naturalOldDeaths = (LS.State.current.auditStats.naturalOldDeaths || 0) + 1;
        }
        LS.State.killActor(actor, "寿元耗尽，油尽灯枯而终", null);
        return;
      }
      var wSum = LS.State.totalWounds(actor).sum;
      if (wSum >= 150 + actor.attrs.con * 1.8) {
        LS.State.killActor(actor, "全身内外重伤溃败不治", null);
      }
    },

    // v2.1.1 闭门运功逼毒（支持 stepMult 步长守恒、按致命危害度动态排序、吃内功与医毒造诣加成）
    expelPoisonByQi: function (actor, silent, stepMult) {
      if (!actor || !actor.alive) return false;
      var mult = Math.max(1, Number(stepMult) || 1);
      var neigongLv = (actor.skills && actor.skills.neigong) ? actor.skills.neigong.lv : 0;
      var yishuLv = (actor.skills && actor.skills.yishu) ? actor.skills.yishu.lv : 0;
      var dushuLv = (actor.skills && actor.skills.dushu) ? actor.skills.dushu.lv : 0;
      var medArt = Math.max(yishuLv, dushuLv);
      var dailyPurge = LS.State.clamp(4 + Math.floor(neigongLv / 35) + Math.floor(medArt / 30), 4, 11);
      var remPurge = dailyPurge * mult;
      var p = actor.poisons || {};
      var purgedList = [];

      // 动态危害排序：正在溃烂生暗疾的血毒(>=28)与封锁内伤自愈的郁毒(>=15)最优先
      var activePoisons = ["blood", "stagnant", "erode", "cold", "illusion"].filter(function (pid) {
        return (p[pid] || 0) > 0;
      });
      activePoisons.sort(function (a, b) {
        var va = p[a] || 0;
        var vb = p[b] || 0;
        var ua = (a === "blood" && va >= 28 ? 110 + va : (a === "stagnant" && va >= 15 ? 100 + va : (a === "erode" ? 65 + va : va)));
        var ub = (b === "blood" && vb >= 28 ? 110 + vb : (b === "stagnant" && vb >= 15 ? 100 + vb : (b === "erode" ? 65 + vb : vb)));
        return ub - ua;
      });

      for (var i = 0; i < activePoisons.length && remPurge > 0; i++) {
        var pid = activePoisons[i];
        var cur = p[pid] || 0;
        if (cur <= 0) continue;
        var drop = Math.min(cur, remPurge);
        p[pid] = Math.max(0, cur - drop);
        remPurge -= drop;
        var pMeta = LS.Data.POISONS.filter(function (x) { return x.id === pid; })[0];
        purgedList.push((pMeta ? pMeta.name : pid) + "-" + drop);
      }

      var woundRec = 2 * mult;
      LS.Data.BODY_PARTS.forEach(function (bp) {
        if (actor.wounds[bp.id].int > 0) actor.wounds[bp.id].int = Math.max(0, actor.wounds[bp.id].int - woundRec);
        if (actor.wounds[bp.id].ext > 0) actor.wounds[bp.id].ext = Math.max(0, actor.wounds[bp.id].ext - woundRec);
      });
      if (this.getHungerStage(actor) < 3) {
        actor.stamina = LS.State.clamp((actor.stamina || 0) + 18 * Math.min(2, mult), 0, 100);
      }
      if (actor.isPlayer && !silent) {
        if (purgedList.length > 0) {
          LS.State.addLog(
            "normal",
            "【运功逼毒】你闭门盘膝催动周天内息，自指尖逼出数滴乌血（" + purgedList.join("、") + "），胸腹郁结内伤亦随之稍平。"
          );
        } else {
          LS.State.addLog(
            "normal",
            (actor.prison ? "【牢房调息】" : "【闭目调息】") + "你盘膝调匀呼吸，引气归元温养周身经脉伤处，精力与伤势渐复。"
          );
        }
      }
      return purgedList.length > 0;
    }
  });

  // 2. 把脉问诊与起卦问气数（挂载于 LS.Events.Economy）
  LS.extend(LS.Events.Economy, {
    diagnosePulse: function (player, doctorNpc) {
      var fee = 600;
      if (!doctorNpc || !doctorNpc.alive) return;
      if (!LS.State.payWen(player, fee, true)) {
        LS.State.addLog("normal", "把脉诊金不足（需 " + LS.State.fmtWen(fee) + "）。");
        return;
      }
      LS.State.addWen(doctorNpc, fee);

      var medLv = doctorNpc.skills.yishu.lv;
      var remainYears = player.hidden.maxAge - player.age;
      var cProg = player.hidden.chronicProg;
      var erode = player.poisons.erode || 0;
      var speech = "";

      if (medLv < 35) {
        var lies = [
          "摇头晃脑捻须半晌：「壮士印堂紫气冲天、六脉如洪钟，足可享百岁遐龄！只是肝火略旺，再买我两贴祖传大力丸便妥。」",
          "故作惊恐倒吸凉气：「哎呀！你心脉已断其三，不出百日必七窍流血！幸好撞见本神医，明日备十两银子来取神仙水！」",
          "闭眼摸了摸你手腕：「奇哉，你这脉象忽左忽右，怕是被山精野狐借了阳寿，宜多饮雄黄烈酒冲喜！」"
        ];
        speech = LS.State.pick(lies);
      } else if (medLv < 70) {
        var lifeHint = remainYears <= 10 ? "气血渐衰，寿数恐难长久" : "生机尚算平稳";
        var erodeHint = erode >= 25 ? "脉底隐现阴寒蚀骨之毒" : "未见明显剧毒攻心";
        var chrHint = cProg >= 45 ? "体内旧伤郁积颇深，须防暗疾爆发" : "脏腑大体无碍";
        speech = "凝神诊脉片刻：「依老夫浅见，阁下" + lifeHint + "；" + erodeHint + "，" + chrHint + "。」";
      } else {
        var lifeExact = remainYears <= 5
          ? ("大限将至，真实寿元恐不过 " + Math.max(1, remainYears) + " 载上下")
          : ("骨龄生机尚余约 " + Math.max(3, remainYears - 2) + "~" + (remainYears + 2) + " 年光景");
        var chrExact = "体内暗疾潜伏进度已至【" + cProg + "/100】" + (player.chronics.length ? ("（症结：" + player.chronics.join("、") + "）") : "（暂未成顽疾）");
        var erExact = erode > 0 ? ("心脉潜藏【蚀毒 " + erode + " 分】正在暗耗阳寿，亟需五灵拔毒") : "经络洁净无蚀毒潜伏";
        player.hidden.chronicProg = Math.max(0, player.hidden.chronicProg - 6);
        speech = "三指搭脉良久，目光如炬直指根本：「阁下" + lifeExact + "；" + chrExact + "；" + erExact + "。老夫已顺手施针替你略压了六分沉疴。」";
      }

      LS.State.addLog("important", "【把脉问诊】付诊金 " + LS.State.fmtWen(fee) + " 请【" + doctorNpc.name + "】切脉，对方" + speech);
    },

    divineFortune: function (player, seerNpc) {
      var fee = 650;
      if (!seerNpc || !seerNpc.alive) return;
      if (!LS.State.payWen(player, fee, true)) {
        LS.State.addLog("normal", "卜卦卦金不足（需 " + LS.State.fmtWen(fee) + "）。");
        return;
      }
      LS.State.addWen(seerNpc, fee);

      var xuanLv = seerNpc.skills.xuanshu.lv;
      var h = player.hidden;
      var curveMap = { early: "少年早慧（26岁前精进神速，晚年渐缓）", steady: "中正平和（一生进境均匀稳健）", late: "大器晚成（早年滞涩，34岁后厚积薄发）" };
      var speech = "";

      if (xuanLv < 35) {
        var bluffs = [
          "掷出三枚磨亮的铜钱一拍惊堂木：「大吉大利紫微入命！三年内必捡绝世神功、迎娶豪门贵女，卦金概不赊欠！」",
          "掐指乱算一通：「你命犯天煞孤星兼白虎拦路，往东走破财、往西走挨刀，唯有朝本真人磕三个响头方解！」",
          "眯眼打量你衣着：「卦象云水泽节变火雷噬嗑，似吉非吉、似凶非凶，天机不可泄露也！」"
        ];
        speech = LS.State.pick(bluffs);
      } else if (xuanLv < 70) {
        var luckStr = h.luck >= 62 ? "气运颇旺，逢凶易化吉" : (h.luck <= 35 ? "运道低迷，行路须防暗算横祸" : "气运平平，全赖人事");
        var karmaStr = h.karma >= 55 ? "眉宇煞气郁结，恐招心魔诡祸" : "业障尚浅";
        speech = "排开龟甲铜钱推演一番：「观此卦象，阁下" + luckStr + "；且" + karmaStr + "。」";
      } else {
        var domTrait = h.kindness <= 28 ? "杀伐冷酷" : (h.explore >= 70 ? "志在险远" : (h.discipline >= 70 ? "克己刚毅" : "圆融随世"));
        speech =
          "凝视卦盘良久，轻叹道破天机：「阁下先天命格属【" + curveMap[h.curve] + "】；" +
          "当下内蕴气运【" + h.luck + "/100】，身负业力煞气【" + h.karma + "】" +
          (h.karma >= 60 ? "（血煞过重，极易引动走火入魔与诡灾，宜早做斋醮消解）" : "（神魂尚清）") +
          "；心性底色偏于「" + domTrait + "」，切记顺势而为。」";
      }

      LS.State.addLog("important", "【起卦问数】付卦金 " + LS.State.fmtWen(fee) + " 请【" + seerNpc.name + "】起卦，对方" + speech);
    }
  });
})(window.LS = window.LS || {});
