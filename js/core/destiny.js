(function (LS) {
  "use strict";

  // ===========================================================================
  // EA v2.2.0 同权开局系统：零污染水墨命帖三选一、八大双刃剑出身与当世活人席位/恩怨嵌合
  // ===========================================================================
  LS.Destiny = LS.Destiny || {};

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }
  function pick(arr) {
    return arr[randInt(0, arr.length - 1)];
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = randInt(0, i);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  var ARCHETYPES = [
    {
      id: "upright",
      seal: "松柏守正",
      hiddenRange: { kindness: [62, 82], discipline: [60, 82], social: [44, 72], explore: [28, 56], sensitivity: [22, 48], luck: [36, 78] },
      omen: "灵台澄明，守正笃行；入名门字号易获信重，唯临黑道诡计须防暗箭。"
    },
    {
      id: "benevolent",
      seal: "春风仁心",
      hiddenRange: { kindness: [64, 86], discipline: [42, 66], social: [56, 84], explore: [35, 65], sensitivity: [34, 60], luck: [42, 84] },
      omen: "性情温厚，广结善缘；茶肆求教与雪中送炭每获厚报，惜乎心软难下死手。"
    },
    {
      id: "pragmatic",
      seal: "渊渟通变",
      hiddenRange: { kindness: [42, 60], discipline: [44, 64], social: [42, 70], explore: [44, 74], sensitivity: [26, 52], luck: [38, 82] },
      omen: "不拘迂腐，审时度势；百业货殖与江湖进退皆留余地，进可争锋退可置产。"
    },
    {
      id: "unruly",
      seal: "惊鸿狂客",
      hiddenRange: { kindness: [40, 56], discipline: [25, 43], social: [44, 74], explore: [62, 88], sensitivity: [44, 68], luck: [30, 86] },
      omen: "傲骨疏狂，喜探绝险；奇遇破障与鬼市变现得心应手，然难耐门规考勤羁束。"
    },
    {
      id: "ruthless",
      seal: "孤狼枭雄",
      hiddenRange: { kindness: [16, 36], discipline: [26, 56], social: [24, 56], explore: [54, 84], sensitivity: [52, 78], luck: [24, 78] },
      omen: "睚眦必报，百无禁忌；夺席劫掠、暗渠黑活快意凌厉，唯煞气易积须防走火与海捕。"
    }
  ];

  var ORIGIN_ATTR_WEIGHTS = {
    "流民孤儿": { str: 1.0, con: 1.1, agi: 1.25, bon: 1.05, int: 0.88, wil: 1.05 },
    "铁匠学徒": { str: 1.32, con: 1.22, agi: 0.86, bon: 1.10, int: 0.90, wil: 0.96 },
    "药铺杂役": { str: 0.84, con: 0.96, agi: 1.02, bon: 1.05, int: 1.26, wil: 1.15 },
    "破落书生": { str: 0.74, con: 0.78, agi: 0.96, bon: 0.94, int: 1.42, wil: 1.22 },
    "边军遗孤": { str: 1.24, con: 1.18, agi: 1.04, bon: 1.14, int: 0.86, wil: 1.08 },
    "市井泼皮": { str: 0.94, con: 0.95, agi: 1.32, bon: 0.96, int: 1.12, wil: 0.88 },
    "道观火工": { str: 0.92, con: 1.04, agi: 0.98, bon: 1.18, int: 1.14, wil: 1.24 },
    "矿洞苦力": { str: 1.36, con: 1.34, agi: 0.84, bon: 1.12, int: 0.76, wil: 0.98 }
  };

  LS.extend(LS.Destiny, {
    generateSecularName: function (gender) {
      var D = LS.Data;
      var g = gender === "女" ? "女" : "男";
      if (g === "女") {
        return pick(D.SURNAMES) + (Math.random() < 0.25 ? pick(D.COMMON_FEMALE) : (pick(D.GIVEN_FEMALE_A) + pick(D.GIVEN_FEMALE_B)));
      }
      return pick(D.SURNAMES) + (Math.random() < 0.25 ? pick(D.COMMON_MALE) : (pick(D.GIVEN_MALE_A) + pick(D.GIVEN_MALE_B)));
    },

    capturePreDestinyBase: function (s) {
      if (!s || s._preDestinyBase) return;
      s._preDestinyBase = JSON.stringify({
        npcSeq: s.npcSeq,
        npcs: s.npcs,
        factions: s.factions,
        nodes: s.nodes,
        industries: s.industries,
        rumors: s.rumors,
        seizedMarketPool: s.seizedMarketPool,
        graves: s.graves,
        logs: s.logs
      });
    },

    restorePreDestinyBase: function (s) {
      if (!s || !s._preDestinyBase) return;
      var snap = JSON.parse(s._preDestinyBase);
      s.npcSeq = snap.npcSeq;
      s.npcs = snap.npcs;
      s.factions = snap.factions;
      s.nodes = snap.nodes;
      s.industries = snap.industries;
      s.rumors = snap.rumors;
      s.seizedMarketPool = snap.seizedMarketPool;
      s.graves = snap.graves;
      s.logs = snap.logs;
      LS.State.rebuildActorIndex(s);
      if (LS.Industry && LS.Industry._rebuildIndustryFastIndex) {
        LS.Industry._rebuildIndustryFastIndex(s);
      }
    },

    _rollBalancedAttrs: function (originTitle) {
      var wMap = ORIGIN_ATTR_WEIGHTS[originTitle] || ORIGIN_ATTR_WEIGHTS["流民孤儿"];
      var keys = ["str", "con", "agi", "bon", "int", "wil"];
      var budget = randInt(290, 312);
      var raw = {};
      var sum = 0;
      keys.forEach(function (k) {
        var v = randInt(34, 68) * (wMap[k] || 1.0);
        raw[k] = v;
        sum += v;
      });
      var out = {};
      var curSum = 0;
      keys.forEach(function (k) {
        out[k] = clamp(Math.round((raw[k] / sum) * budget), 24, 78);
        curSum += out[k];
      });
      var diff = budget - curSum;
      if (diff !== 0) {
        out.bon = clamp(out.bon + diff, 24, 78);
      }
      out.cha = randInt(30, 80);
      return out;
    },

    _buildAptitudeRemarks: function (attrs, curve, luck, skFocusNames) {
      var bestK = "bon", bestV = -1, lowK = "str", lowV = 999;
      var names = { str: "膂力沉雄", con: "体魄强健", agi: "身手矫捷", bon: "根骨清奇", int: "心窍玲珑", wil: "神定气闲" };
      var weakNames = { str: "气力稍逊", con: "底气偏薄", agi: "步履略沉", bon: "筋骨平平", int: "文思稍钝", wil: "心绪易摇" };
      ["str", "con", "agi", "bon", "int", "wil"].forEach(function (k) {
        if (attrs[k] > bestV) { bestV = attrs[k]; bestK = k; }
        if (attrs[k] < lowV) { lowV = attrs[k]; lowK = k; }
      });
      var curveLabel = curve === "early" ? "少年早慧" : (curve === "late" ? "大器晚成" : "根基稳健");
      var luckPhrase = luck >= 68 ? "气数颇隆" : (luck <= 34 ? "命途多舛" : "气数平正");
      return {
        curveLabel: curveLabel,
        luckPhrase: luckPhrase,
        line1: names[bestK] + " · 偏擅「" + skFocusNames.join(" / ") + "」（" + weakNames[lowK] + "）",
        line2: curveLabel + " · " + luckPhrase
      };
    },

    // 只读扫描当前世界，生成 3 张零副作用的水墨命帖草稿
    generateDraftCards: function (world, opts) {
      var s = world || LS.State.current;
      if (!s) return [];
      // 若之前曾预套用过未确认命帖，先在草稿扫描前基于干净基线抽取
      if (!s.destinyConfirmed && s._preDestinyBase) {
        this.restorePreDestinyBase(s);
      }

      var o = opts || {};
      var originFilter = o.originTitle || "random";
      var genderFilter = (o.gender === "男" || o.gender === "女") ? o.gender : "random";
      var customName = String(o.customName || "").trim().slice(0, 8);

      var allOrigins = (LS.Data.ORIGINS || []).map(function (x) { return x.title; });
      var chosenOrigins = [];
      if (originFilter !== "random" && allOrigins.indexOf(originFilter) !== -1) {
        chosenOrigins = [originFilter, originFilter, originFilter];
      } else {
        chosenOrigins = shuffle(allOrigins).slice(0, 3);
      }

      var archShuffled = shuffle(ARCHETYPES);
      var cards = [];
      for (var i = 0; i < 3; i++) {
        var g = genderFilter === "random" ? (Math.random() < 0.5 ? "男" : "女") : genderFilter;
        var orig = chosenOrigins[i % chosenOrigins.length];
        var arch = archShuffled[i % archShuffled.length];
        if (orig === "道观火工" && (arch.id === "ruthless")) {
          arch = ARCHETYPES[0];
        }
        cards.push(this._buildSingleCardDraft(s, i, orig, g, customName, arch));
      }
      return cards;
    },

    _pickAliveNpc: function (s, pred, excludeIds) {
      var ex = excludeIds || {};
      var list = (s.npcs || []).filter(function (n) {
        return n && n.alive && !LS.State.isChild(n) && !n.prison && !ex[n.id] && pred(n);
      });
      if (!list.length) {
        list = (s.npcs || []).filter(function (n) {
          return n && n.alive && !LS.State.isChild(n) && !ex[n.id];
        });
      }
      return list.length ? pick(list) : null;
    },

    _buildSingleCardDraft: function (s, idx, originTitle, gender, customName, arch) {
      var D = LS.Data;
      var attrs = this._rollBalancedAttrs(originTitle);
      var hr = arch.hiddenRange;
      var hidden = {
        kindness: randInt(hr.kindness[0], hr.kindness[1]),
        discipline: randInt(hr.discipline[0], hr.discipline[1]),
        social: randInt(hr.social[0], hr.social[1]),
        explore: randInt(hr.explore[0], hr.explore[1]),
        sensitivity: randInt(hr.sensitivity[0], hr.sensitivity[1]),
        luck: randInt(hr.luck[0], hr.luck[1]),
        maxAge: clamp(54 + Math.round((attrs.bon + attrs.con) * 0.25) + randInt(-6, 14), 50, 98),
        chronicProg: 0,
        curve: pick(["early", "steady", "late"]),
        affinity: randInt(1, 100),
        karma: 0,
        lecherCount: 0
      };
      var stance = LS.State.deriveStanceFromHidden(hidden, null);
      var baseName = customName || this.generateSecularName(gender);
      if (baseName.charAt(0) === "释") baseName = "陈" + baseName.slice(1);

      var card = {
        id: "dest_" + Date.now() + "_" + idx + "_" + randInt(10, 99),
        name: baseName,
        secularName: "",
        gender: gender,
        age: 16,
        origin: originTitle,
        seal: arch.seal,
        omen: arch.omen,
        stance: stance,
        attrs: attrs,
        hidden: hidden,
        x: 0, y: 0, z: 0,
        locLabel: "洛州孤城",
        wen: randInt(280, 620),
        litPct: randInt(4, 14),
        infamy: 0,
        weaponId: "w_dagger",
        weaponName: "",
        weaponBonus: 0,
        weaponDur: 100,
        weaponLegacyTag: "",
        armorId: "a_cloth",
        armorDur: 100,
        bag: { hook: 1, torch: 1, salve: 1, wine: 1 },
        cargo: null,
        skillsBoost: {},
        highAptSkills: [],
        manualId: null,
        manualPct: 0,
        shopId: null,
        shopName: "",
        shopPost: "",
        factionId: null,
        factionName: "",
        isShaolinMonk: false,
        mapNotes: [],
        unlockNode: null,
        ally: null,
        rival: null,
        boonDesc: "",
        baneDesc: ""
      };

      var usedIds = {};
      var hubs = [{ x: 0, y: 0, n: "洛州孤城" }, { x: 4, y: 3, n: "万金商镇" }, { x: 3, y: -3, n: "南津盐渡" }, { x: -4, y: 4, n: "朔风边集" }, { x: 2, y: 0, n: "赤砂漕渡" }];

      if (originTitle === "流民孤儿") {
        var h0 = pick(hubs);
        card.x = h0.x; card.y = h0.y; card.locLabel = h0.n;
        card.wen = randInt(240, 420);
        card.litPct = randInt(0, 9);
        var useBow = Math.random() < 0.5;
        card.weaponId = useBow ? "w_wood_bow" : "w_wraps";
        card.skillsBoost = useBow
          ? { cailie: randInt(14, 19), qinggong: randInt(12, 16), gongnu: randInt(14, 18), nongshi: randInt(10, 14) }
          : { cailie: randInt(14, 19), qinggong: randInt(12, 16), quanzhang: randInt(14, 18), nongshi: randInt(10, 14) };
        card.highAptSkills = [useBow ? "gongnu" : "quanzhang", "qinggong", "cailie"];
        var ally0 = this._pickAliveNpc(s, function (n) { return !n.factionId && n.hidden && n.hidden.kindness >= 52 && n.x === h0.x && n.y === h0.y; }, usedIds) ||
          this._pickAliveNpc(s, function (n) { return n.hidden && n.hidden.kindness >= 52; }, usedIds);
        if (ally0) {
          card.ally = { id: ally0.id, name: ally0.name, role: ally0.roleTag || ally0.rank, label: "一饭恩人", favor: 38, grace: 16, note: "饥寒流落时曾施粥搭救" };
        }
        card.boonDesc = "落脚【" + h0.n + "】自由无羁，习得采猎轻功与" + (useBow ? "猎弓" : "拳掌") + "底子，携求生行囊";
        card.baneDesc = "无恒产无挂职饭碗、识字浅薄，须自谋生路白手破局";

      } else if (originTitle === "铁匠学徒") {
        var smithies = (s.industries || []).filter(function (ind) { return ind.type === "smithy"; });
        var smShop = smithies.length ? pick(smithies) : null;
        if (smShop) {
          card.x = smShop.x; card.y = smShop.y; card.locLabel = smShop.cityName;
          card.shopId = smShop.id; card.shopName = smShop.name; card.shopPost = "apprentice";
        }
        card.wen = randInt(480, 920);
        card.litPct = randInt(13, 23);
        var useBlade = Math.random() < 0.45;
        card.weaponId = useBlade ? "w_coarse_blade" : "w_iron_mace";
        card.bag = { anvil_kit: 1, torch: 1, salve: 1, wine: 1 };
        card.skillsBoost = { duanzao: randInt(16, 21), qiaogong: randInt(10, 15) };
        card.skillsBoost[useBlade ? "daofa" : "zhongbing"] = randInt(13, 18);
        card.highAptSkills = ["duanzao", useBlade ? "daofa" : "zhongbing", "qiaogong"];
        card.unlockNode = { x: -4, y: 3, z: 0, resId: "iron_vein", resName: "北岭浅层铁矿脉", item: "ore", skill: "kance", stock: 4 };
        card.mapNotes.push({ x: -4, y: 3, z: 0, label: "师父口传·北岭浅层铁矿脉", kind: "resource" });

        var smMentor = (smShop && smShop.ownerId ? LS.State.findActor(smShop.ownerId) : null) ||
          (smShop && smShop.staffIds && smShop.staffIds[0] ? LS.State.findActor(smShop.staffIds[0]) : null) ||
          this._pickAliveNpc(s, function (n) { return n.roleTag === "铸兵名匠" || (n.skills.duanzao && n.skills.duanzao.lv >= 35); }, usedIds);
        if (smMentor && smMentor.alive) {
          usedIds[smMentor.id] = true;
          card.ally = { id: smMentor.id, name: smMentor.name, role: smShop ? (smShop.name + "前辈") : "铸兵匠师", label: "引路师长", favor: 42, grace: 18, note: "领入铁坊传授炉火锤法" };
        }
        var smRival = (smShop && smShop.apprenticeIds && smShop.apprenticeIds[0] ? LS.State.findActor(smShop.apprenticeIds[0]) : null) ||
          (smShop && smShop.staffIds && smShop.staffIds[0] ? LS.State.findActor(smShop.staffIds[0]) : null) ||
          this._pickAliveNpc(s, function (n) { return !n.factionId && n.x === card.x && n.y === card.y; }, usedIds);
        if (smRival && smRival.alive && !usedIds[smRival.id]) {
          card.rival = { id: smRival.id, name: smRival.name, role: smShop ? "同铺师兄" : "同行铁工", label: "暗嫉师兄", unidirectional: true, envy: 44, scorn: 22, favor: -14, note: "忌惮你分薄掌炉出师机缘暗生嫉恨" };
        }
        card.boonDesc = "实占【" + (card.shopName || "铁坊") + "】司炉铁徒席全天随师学艺，携【行军风箱铁砧】与铁矿手札";
        card.baneDesc = "全天浸淫炉火实务；同铺师兄暗怀嫉恨，须防其在掌事面前进谗排挤";

      } else if (originTitle === "药铺杂役") {
        var clinics = (s.industries || []).filter(function (ind) { return ind.type === "clinic"; });
        var clShop = clinics.length ? pick(clinics) : null;
        if (clShop) {
          card.x = clShop.x; card.y = clShop.y; card.locLabel = clShop.cityName;
          card.shopId = clShop.id; card.shopName = clShop.name; card.shopPost = "apprentice";
        }
        card.wen = randInt(520, 980);
        card.litPct = randInt(16, 27);
        var useDarts = Math.random() < 0.45;
        card.weaponId = useDarts ? "w_caltrops" : "w_wraps";
        card.bag = { salve: 2, antipill: 1, herb: 1, torch: 1 };
        card.skillsBoost = { yishu: randInt(16, 21), dushu: randInt(10, 15), paochu: randInt(8, 13) };
        card.skillsBoost[useDarts ? "anqi" : "zhizhua"] = randInt(12, 17);
        card.highAptSkills = ["yishu", "dushu", useDarts ? "anqi" : "zhizhua"];
        card.unlockNode = { x: 3, y: -2, z: 1, resId: "herb_valley", resName: "药谷云崖灵药圃", item: "herb", skill: "cailie", stock: 4 };
        card.mapNotes.push({ x: 3, y: -2, z: 1, label: "药庐秘记·云崖灵药圃(Z=1)", kind: "resource" });

        var clMentor = (clShop && clShop.ownerId ? LS.State.findActor(clShop.ownerId) : null) ||
          (clShop && clShop.staffIds && clShop.staffIds[0] ? LS.State.findActor(clShop.staffIds[0]) : null) ||
          this._pickAliveNpc(s, function (n) { return n.roleTag === "坐堂名医"; }, usedIds);
        if (clMentor && clMentor.alive) {
          usedIds[clMentor.id] = true;
          card.ally = { id: clMentor.id, name: clMentor.name, role: clShop ? (clShop.name + "良医") : "坐堂名医", label: "杏林师长", favor: 42, grace: 18, note: "收录药庐指点汤头脉理" };
        }
        var clRival = this._pickAliveNpc(s, function (n) { return n.roleTag === "江湖术医" || (clShop && n.jobSlotId === clShop.id); }, usedIds);
        if (clRival) {
          card.rival = { id: clRival.id, name: clRival.name, role: clRival.roleTag || "同业药工", label: "暗嫉同行", unidirectional: true, envy: 42, covet: 24, favor: -14, note: "眼红你受药庐师长看重且身怀灵药" };
        }
        card.boonDesc = "实占【" + (card.shopName || "药庐") + "】悬壶医徒席（医毒同源禀赋），携灵药丹散与云崖药圃手札";
        card.baneDesc = "全天专修药庐实务；怀揣灵药且遭同行暗中眼红，出城采药须防暗算";

      } else if (originTitle === "破落书生") {
        var shHub = Math.random() < 0.55 ? { x: 0, y: 0, n: "洛州孤城" } : { x: 4, y: 3, n: "万金商镇" };
        card.x = shHub.x; card.y = shHub.y; card.locLabel = shHub.n;
        card.wen = randInt(680, 1220);
        card.litPct = randInt(38, 54);
        card.weaponId = "w_coarse_sword";
        card.bag = { primer: 1, wine: 2, salve: 1 };
        card.skillsBoost = {
          suanchou: randInt(18, 24),
          jianshang: randInt(16, 22),
          zaxue: randInt(18, 24),
          koucai: randInt(16, 22),
          jianfa: randInt(12, 16)
        };
        card.highAptSkills = ["jianfa", "suanchou", "jianshang", "neigong"];
        var safeBooks = D.MANUALS.filter(function (m) {
          return (m.grade === 5 || m.grade === 6) && !m.evil && (!LS.State.isProtectedLocalSectManual || !LS.State.isProtectedLocalSectManual(m));
        });
        var famBook = safeBooks.length ? pick(safeBooks) : D.MANUALS[0];
        card.manualId = famBook.id;
        card.manualPct = randInt(36, 46);

        var shAlly = this._pickAliveNpc(s, function (n) { return (n.estates && n.estates.length > 0) || n.roleTag === "四方行商"; }, usedIds);
        if (shAlly) {
          usedIds[shAlly.id] = true;
          card.ally = { id: shAlly.id, name: shAlly.name, role: shAlly.roleTag || "商界东家", label: "先父故交", favor: 36, grace: 14, note: "昔年曾受你书香先父恩惠" };
        }
        var shFoe = this._pickAliveNpc(s, function (n) {
          return n.factionId === "sect_jieqing" || n.factionId === "sect_xuehou" || (!n.factionId && n.hidden && n.hidden.kindness <= 32 && n.hidden.discipline <= 44);
        }, usedIds);
        if (shFoe) {
          card.rival = { id: shFoe.id, name: shFoe.name, role: shFoe.rank || "江湖恶徒", label: "暗处觊觎", unidirectional: true, covet: 52, scorn: 24, favor: -12, note: "风闻你家藏旧谱《" + famBook.name + "》暗起觊觎" };
        }
        card.boonDesc = "高识字通算筹鉴宝，怀家传" + D.getGradeRule(famBook.grade).name + "《" + famBook.name + "》(参悟" + card.manualPct + "%，再读数日即满50%可手抄寄拍变现)";
        card.baneDesc = "肩不能挑体魄赢弱；匹夫无罪怀璧其罪，随身孤本极易引来同格恶徒盗书劫掠";

      } else if (originTitle === "边军遗孤") {
        var milHub = Math.random() < 0.65 ? { x: -4, y: 4, n: "朔风边集" } : { x: 0, y: 0, n: "洛州孤城" };
        card.x = milHub.x; card.y = milHub.y; card.locLabel = milHub.n;
        card.wen = randInt(420, 840);
        card.litPct = randInt(10, 20);
        var useSpear = Math.random() < 0.65;
        var wMetaM = D.getWeaponMeta(useSpear ? "w_spear" : "w_steel_blade");
        card.weaponId = wMetaM.id;
        card.weaponName = "残锋·" + wMetaM.name;
        card.weaponBonus = randInt(14, 16);
        card.weaponDur = randInt(32, 44);
        card.weaponLegacyTag = "先父戍边遗兵";
        card.armorId = "a_leather";
        card.armorDur = 55;
        card.bag = { salve: 2, wine: 1, torch: 1 };
        card.skillsBoost = {
          tongyu: randInt(14, 19),
          neigong: randInt(10, 15)
        };
        card.skillsBoost[useSpear ? "changbing" : "daofa"] = randInt(15, 20);
        card.highAptSkills = [useSpear ? "changbing" : "daofa", "tongyu", "huti"];

        var milAlly = this._pickAliveNpc(s, function (n) { return n.factionId === "gov_luozhou" && n.rankLv >= 1 && n.rankLv <= 3; }, usedIds);
        if (milAlly) {
          usedIds[milAlly.id] = true;
          card.ally = { id: milAlly.id, name: milAlly.name, role: "洛州镇守府·" + milAlly.rank, label: "先父同袍", favor: 45, grace: 22, note: "曾与你先父同守边关生死相托" };
        }
        var milFoe = this._pickAliveNpc(s, function (n) { return n.factionId === "sect_xuehou" || (!n.factionId && n.hidden && n.hidden.kindness <= 26); }, usedIds);
        if (milFoe) {
          card.rival = { id: milFoe.id, name: milFoe.name, role: milFoe.factionId ? ("血吼教·" + milFoe.rank) : "塞外悍匪", label: "害父仇寇", hatred: randInt(48, 58), favor: -46, note: "昔年边塞劫营害死你先父之宿敌" };
        }
        card.boonDesc = "披旧皮甲、佩【" + card.weaponName + "(+" + card.weaponBonus + "·先父戍边遗兵)】，获镇守府旧部叔伯照拂，够格直投镖局";
        card.baneDesc = "佩兵残损待修；背负血吼悍匪不共戴天之仇，仇寇游荡随时触发【风雨欲来】追索";

      } else if (originTitle === "市井泼皮") {
        var rgHub = Math.random() < 0.65 ? { x: 0, y: 0, n: "洛州孤城" } : { x: 3, y: -3, n: "南津盐渡" };
        card.x = rgHub.x; card.y = rgHub.y; card.locLabel = rgHub.n;
        card.wen = randInt(320, 700);
        card.litPct = randInt(4, 15);
        card.infamy = randInt(12, 18);
        card.weaponId = Math.random() < 0.6 ? "w_caltrops" : "w_coarse_blade";
        card.bag = { hook: 1, torch: 2, shovel: 1, salve: 1 };
        card.skillsBoost = {
          anqi: randInt(14, 19),
          qiaogong: randInt(14, 19),
          shangjia: randInt(12, 16),
          qinggong: randInt(11, 16),
          jianshang: randInt(10, 15)
        };
        card.highAptSkills = ["anqi", "qinggong", "qiaogong"];
        var tx = randInt(-4, 4) || 2, ty = randInt(-4, 4) || -2;
        if (LS.Data.LANDMARKS[tx + "," + ty]) { tx = 1; ty = -2; }
        card.unlockNode = { x: tx, y: ty, z: -1, resId: "ancient_tomb", resName: "荒郊前朝秘藏古墓", item: "manual_or_silver", skill: "jiguan", stock: 2 };
        card.mapNotes.push({ x: 0, y: 0, z: -1, label: "洛州城底暗渠·鬼市黑摊", kind: "secret_spot" });
        card.mapNotes.push({ x: tx, y: ty, z: -1, label: "酒后窃听·前朝古墓秘道(Z=-1)", kind: "resource" });

        var rgAlly = this._pickAliveNpc(s, function (n) { return n.factionId === "sect_jieqing" || (n.z === -1); }, usedIds);
        if (rgAlly) {
          usedIds[rgAlly.id] = true;
          card.ally = { id: rgAlly.id, name: rgAlly.name, role: rgAlly.factionId ? "界青门人" : "鬼市暗桩", label: "暗渠熟人", favor: 36, grace: 12, note: "城底暗渠鬼市常相通气的熟面孔" };
        }
        var rgFoe = this._pickAliveNpc(s, function (n) { return n.factionId === "gov_luozhou" && n.rankLv <= 2; }, usedIds);
        if (rgFoe) {
          card.rival = { id: rgFoe.id, name: rgFoe.name, role: "洛州镇守府·" + rgFoe.rank, label: "盯梢捕快", unidirectional: true, suspicion: 46, scorn: 18, favor: -14, note: "早年街巷滋事留有案底遭其公事盯梢" };
        }
        card.boonDesc = "熟门熟路直通洛州暗渠鬼市，备齐飞爪火折摸金铁锹，手握 1 处地底前朝古墓坐标";
        card.baneDesc = "初带坊间恶名(" + card.infamy + ")且被州衙捕快盯梢，街头犯事极易从重拿问，名门正派轻易不收";

      } else if (originTitle === "道观火工") {
        var sectChoices = ["sect_wudang", "sect_baihua", "sect_zhujian"];
        if (gender === "男") sectChoices.push("sect_shaolin");
        var pickedFid = pick(sectChoices);
        var fac = null;
        for (var fi = 0; fi < (s.factions || []).length; fi++) {
          if (s.factions[fi].id === pickedFid) { fac = s.factions[fi]; break; }
        }
        if (fac) {
          card.factionId = fac.id;
          card.factionName = fac.name;
          card.x = fac.x; card.y = fac.y; card.z = fac.z;
          card.locLabel = fac.name.split("·")[0];
        }
        card.wen = randInt(280, 560);
        card.litPct = randInt(16, 28);
        if (pickedFid === "sect_shaolin") {
          card.isShaolinMonk = true;
          card.secularName = card.name;
          card.name = "释" + pick(D.MONK_NAMES);
          card.origin = "古刹火工";
          card.weaponId = "w_wax_staff";
          card.skillsBoost = { neigong: randInt(13, 18), changbing: randInt(14, 19), quanzhang: randInt(12, 16), huti: randInt(10, 15) };
          card.highAptSkills = ["changbing", "quanzhang", "neigong", "huti"];
          card.manualId = "m_shaohuogun_9";
        } else if (pickedFid === "sect_baihua") {
          card.origin = "药庐火工";
          card.weaponId = "w_wraps";
          card.skillsBoost = { neigong: randInt(12, 17), yishu: randInt(15, 20), zhizhua: randInt(14, 18), xuanshu: randInt(10, 14) };
          card.highAptSkills = ["yishu", "zhizhua", "neigong"];
          card.manualId = "m_baihua_zz8";
        } else if (pickedFid === "sect_zhujian") {
          card.origin = "剑炉火工";
          card.weaponId = "w_coarse_sword";
          card.skillsBoost = { neigong: randInt(12, 16), duanzao: randInt(15, 20), jianfa: randInt(14, 18) };
          card.highAptSkills = ["jianfa", "duanzao", "neigong"];
          card.manualId = "m_zhujian_df8";
        } else {
          card.origin = "道观火工";
          card.weaponId = "w_coarse_sword";
          card.skillsBoost = { neigong: randInt(14, 19), xuanshu: randInt(14, 18), jianfa: randInt(13, 18), paochu: randInt(8, 12) };
          card.highAptSkills = ["jianfa", "neigong", "xuanshu"];
          card.manualId = "m_wudang_ng8";
        }
        card.manualPct = randInt(24, 34);
        hidden.kindness = Math.max(hidden.kindness, 46);
        hidden.discipline = Math.max(hidden.discipline, 44);
        card.stance = LS.State.deriveStanceFromHidden(hidden, null);

        var scAlly = this._pickAliveNpc(s, function (n) { return n.factionId === pickedFid && n.rankLv >= 2 && n.rankLv <= 3; }, usedIds);
        if (scAlly) {
          usedIds[scAlly.id] = true;
          card.ally = { id: scAlly.id, name: scAlly.name, role: card.locLabel + "·" + scAlly.rank, label: "照拂师叔", favor: 40, grace: 16, note: "怜你勤勉引你记入山门名册" };
        }
        var scRival = this._pickAliveNpc(s, function (n) { return n.factionId === pickedFid && n.rankLv <= 1; }, usedIds);
        if (scRival) {
          card.rival = { id: scRival.id, name: scRival.name, role: card.locLabel + "·" + scRival.rank, label: "欺生师兄", unidirectional: true, envy: 38, scorn: 28, favor: -14, note: "忌惮你分薄外门晋升名额暗怀嫉慢" };
        }
        var bkMeta = D.getManualMeta(card.manualId);
        card.boonDesc = "直占【" + (card.factionName || "名门") + "】外门实席享山门公厨管饱，授《" + (bkMeta ? bkMeta.name : "入门谱") + "》";
        card.baneDesc = "受门规清律" + (card.isShaolinMonk ? "(佛门禁利刃魔功)" : "") + "约束，每月须回山当差 6 日，直面仲夏/腊月双考期夺席";

      } else {
        // 矿洞苦力
        card.x = -4; card.y = 4; card.z = 0; card.locLabel = "朔风边集";
        card.wen = randInt(260, 560);
        card.litPct = randInt(0, 5);
        card.weaponId = "w_iron_mace";
        card.bag = { shovel: 1, torch: 2, salve: 1 };
        card.cargo = { g_iron: { qty: 2, avgCost: 0 } };
        card.skillsBoost = {
          kance: randInt(16, 22),
          yingzao: randInt(12, 17),
          zhongbing: randInt(13, 18),
          duanzao: randInt(8, 13)
        };
        card.highAptSkills = ["zhongbing", "kance", "duanzao", "huti"];
        card.unlockNode = { x: -4, y: 4, z: -1, resId: "iron_vein", resName: "边集地底玄铁富矿脉", item: "ore", skill: "kance", stock: 5 };
        card.mapNotes.push({ x: -4, y: 4, z: -1, label: "逃矿暗记·地底玄铁富矿(Z=-1)", kind: "resource" });

        var mnAlly = this._pickAliveNpc(s, function (n) { return n.x === -4 && n.y === 4 && !n.factionId; }, usedIds) ||
          this._pickAliveNpc(s, function (n) { return n.skills.duanzao && n.skills.duanzao.lv >= 25; }, usedIds);
        if (mnAlly) {
          usedIds[mnAlly.id] = true;
          card.ally = { id: mnAlly.id, name: mnAlly.name, role: mnAlly.roleTag || "边集工友", label: "患难工友", favor: 40, grace: 18, note: "矿洞塌方时曾合力背你脱险" };
        }
        var mnFoe = this._pickAliveNpc(s, function (n) { return !n.factionId && n.hidden && n.hidden.kindness <= 32; }, usedIds);
        if (mnFoe) {
          card.rival = { id: mnFoe.id, name: mnFoe.name, role: "恶霸把头", label: "黑矿恶头", unidirectional: true, scorn: 44, covet: 34, favor: -20, note: "视你为逃矿苦力欲敲诈你背出之矿" };
        }
        card.boonDesc = "筋骨强横落脚【朔风边集】，随身背 2 担生铁矿炭可当场变现，独握地底【玄铁富矿脉】秘道";
        card.baneDesc = "目不识丁(识字≤5%)，百工冲破30级玄关与参悟高品武谱前须先攒钱赴私塾启蒙扫盲";
      }

      var focusNames = card.highAptSkills.slice(0, 3).map(function (sid) { return D.getSkillName(sid); });
      card.remarks = this._buildAptitudeRemarks(card.attrs, card.hidden.curve, card.hidden.luck, focusNames);
      return card;
    },

    // 将选定的水墨命帖原子嵌合进真实世界（自动回滚此前的临时预套用，确保100%零脏数据）
    applyDestinyCard: function (world, card, opts) {
      var s = world || LS.State.current;
      if (!s || !card) return false;
      var o = opts || {};

      if (s._preDestinyBase) {
        this.restorePreDestinyBase(s);
      } else {
        this.capturePreDestinyBase(s);
      }

      var oldId = (s.player && s.player.id) ? s.player.id : "player_1";
      var p = LS.State.createActor(oldId, card.age || 16, true, null, card.gender);
      p.gender = card.gender;
      p.name = card.name;
      p.secularName = card.secularName || "";
      p.origin = card.origin;
      p.x = card.x;
      p.y = card.y;
      p.z = card.z;
      p.wen = card.wen;
      p.bankWen = 0;
      LS.State.syncMoney(p);
      p.infamy = card.infamy || 0;
      p.bounty = 0;
      p.literacyExp = LS.State.literacyPctToExp(card.litPct || 0);

      // 覆盖六维与隐藏大五
      Object.keys(card.attrs).forEach(function (ak) { p.attrs[ak] = card.attrs[ak]; });
      Object.keys(card.hidden).forEach(function (hk) { p.hidden[hk] = card.hidden[hk]; });
      p.stance = LS.State.deriveStanceFromHidden(p.hidden, null);

      // 清空初始随机技能浮动后按出身与高资质方向精确托底（严防 skillOverCapCnt）
      Object.keys(p.skills).forEach(function (sid) {
        p.skills[sid].lv = Math.min(p.skills[sid].lv, randInt(0, 6));
      });
      (card.highAptSkills || []).forEach(function (sid) {
        if (p.skills[sid]) p.skills[sid].apt = Math.max(p.skills[sid].apt, randInt(66, 88));
      });
      Object.keys(card.skillsBoost || {}).forEach(function (sid) {
        if (p.skills[sid]) {
          LS.State.ensureSkillLvWithAptFloor(p, sid, card.skillsBoost[sid]);
        }
      });
      if (p.skills.yishu && p.skills.dushu) {
        var pMedApt = Math.max(p.skills.yishu.apt, p.skills.dushu.apt);
        p.skills.yishu.apt = pMedApt;
        p.skills.dushu.apt = pMedApt;
      }

      // 装备与行囊货担
      var wm = LS.Data.getWeaponMeta(card.weaponId || "w_dagger");
      LS.State.equipWeapon(
        p,
        wm,
        card.weaponName || wm.name,
        card.weaponBonus || wm.power,
        card.weaponLegacyTag || ""
      );
      p.weaponDur = card.weaponDur || 100;
      LS.State.equipArmor(p, card.armorId || "a_cloth");
      p.armorDur = card.armorDur || 100;
      p.bag = {};
      Object.keys(card.bag || {}).forEach(function (ik) {
        if (card.bag[ik] > 0) p.bag[ik] = card.bag[ik];
      });
      p.cargo = {};
      if (card.cargo) {
        Object.keys(card.cargo).forEach(function (gk) {
          LS.State.addCargo(p, gk, card.cargo[gk].qty, card.cargo[gk].avgCost || 0);
        });
      }

      // 秘籍授予
      if (card.manualId) {
        var mm = LS.Data.getManualMeta(card.manualId);
        if (mm) {
          var gRule = LS.Data.getGradeRule(mm.grade);
          if (p.skills[mm.skill]) {
            p.skills[mm.skill].apt = Math.max(p.skills[mm.skill].apt, gRule.aptReq + 4);
          }
          LS.State.acquireManual(p, mm, { initPct: card.manualPct || 25 });
        }
      }

      s.player = p;
      LS.State.rebuildActorIndex(s);

      // 嵌入宗门编制（道观/古刹火工，严守 RANK_CAPS 与少林法号戒律）
      if (card.factionId) {
        var fac = LS.State.getFaction(card.factionId);
        if (fac) {
          if (LS.World && LS.World.getRankSlotInfo) {
            var sl0 = LS.World.getRankSlotInfo(fac, 0);
            if (sl0.holders.length >= sl0.cap) {
              var bump = sl0.holders.filter(function (h) {
                return !h.isPlayer && (!card.ally || h.id !== card.ally.id) && (!card.rival || h.id !== card.rival.id) && !h.partyLeaderId;
              })[0];
              if (bump) {
                var wasSl = fac.id === "sect_shaolin";
                bump.factionId = null;
                bump.rankLv = -1;
                bump.rank = "散人";
                if (wasSl && LS.State.returnMonkToSecular) LS.State.returnMonkToSecular(bump, true);
                if (LS.State.deriveOccupationId) bump.occupationId = LS.State.deriveOccupationId(bump);
              }
            }
          }
          p.factionId = fac.id;
          p.rankLv = 0;
          p.rank = LS.Data.getRankTitle(fac, 0);
          p.contrib = 20;
          p.merit = 10;
          p.intent = "martial";
          if (fac.id === "sect_shaolin") {
            if (!p.secularName || p.secularName.charAt(0) === "释") {
              p.secularName = this.generateSecularName("男");
            }
            if (p.name.charAt(0) !== "释") {
              LS.State.ordainShaolinMonk(p, null, true);
            }
            if (LS.State.isShaolinWeaponForbidden && LS.State.isShaolinWeaponForbidden(p, p.weaponId)) {
              LS.State.equipWeapon(p, "w_wax_staff");
            }
          }
        }
      }

      // 嵌入铺面学徒席（铁匠学徒 / 药铺杂役，严禁与 factionId 并存）
      if (!p.factionId && card.shopId && LS.Industry) {
        var ind = LS.Industry.getIndustryById(card.shopId);
        if (ind) {
          if ((ind.apprenticeIds || []).length >= (ind.maxApprentices || 3)) {
            var dropId = ind.apprenticeIds.filter(function (aid) {
              return (!card.ally || aid !== card.ally.id) && (!card.rival || aid !== card.rival.id);
            })[0];
            if (dropId) {
              var dropNpc = LS.State.findActor(dropId);
              if (dropNpc) LS.Industry.resignStaff(dropNpc, true);
            }
          }
          if ((ind.apprenticeIds || []).length < (ind.maxApprentices || 3)) {
            ind.apprenticeIds.push(p.id);
            p.jobSlotId = ind.id;
            p.jobRoleType = "apprentice";
            p.jobSubIdx = 0;
            p.jobTenureDays = 15;
          }
        }
      }

      // 解锁隐藏资源节点与舆图路引手札
      if (card.unlockNode && LS.World && LS.World.getSparseNode) {
        var un = card.unlockNode;
        var nd = LS.World.getSparseNode(un.x, un.y, un.z, true);
        if (un.z < 0) nd.unlockedZ = true;
        if (!nd.resource) {
          nd.resource = { id: un.resId, name: un.resName, item: un.item, skill: un.skill, stock: un.stock || 3 };
        }
      }
      if (card.z !== 0 && LS.World && LS.World.getSparseNode) {
        var zNd = LS.World.getSparseNode(card.x, card.y, card.z, true);
        if (card.z < 0) zNd.unlockedZ = true;
      }
      (card.mapNotes || []).forEach(function (mn) {
        if (mn.z < 0 && LS.World && LS.World.getSparseNode) {
          LS.World.getSparseNode(mn.x, mn.y, mn.z, true).unlockedZ = true;
        }
        if (LS.State.recordMapNote) {
          LS.State.recordMapNote(p, mn.x, mn.y, mn.z, mn.label, mn.kind || "secret_spot", { stock: 3, depleted: false });
        }
      });

      // 写入双向具名活人恩怨因果
      var tieNotes = [];
      if (card.ally) {
        var allyNpc = LS.State.findActor(card.ally.id);
        if (allyNpc && allyNpc.alive) {
          LS.State.adjustRel(allyNpc, p, { favor: card.ally.favor, grace: card.ally.grace }, null, { note: card.ally.note, heavyNote: true });
          LS.State.adjustRel(p, allyNpc, { favor: card.ally.favor, grace: card.ally.grace }, card.ally.label, { note: card.ally.note, heavyNote: true });
          if (LS.State.recordIntelLoc) LS.State.recordIntelLoc(p, allyNpc, "故旧渊源");
          tieNotes.push(card.ally.label + "【" + allyNpc.name + "】");
        }
      }
      if (card.rival) {
        var rivNpc = LS.State.findActor(card.rival.id);
        if (rivNpc && rivNpc.alive) {
          if (card.rival.unidirectional) {
            LS.State.adjustRel(
              rivNpc,
              p,
              {
                favor: card.rival.favor || -12,
                covet: card.rival.covet || 0,
                envy: card.rival.envy || 0,
                suspicion: card.rival.suspicion || 0,
                scorn: card.rival.scorn || 0,
                leverage: card.rival.leverage || 0
              },
              null,
              { note: card.rival.note, heavyNote: true, noTouch: true }
            );
            tieNotes.push("暗流窥伺：" + card.rival.label);
          } else {
            LS.State.adjustRel(rivNpc, p, { hatred: card.rival.hatred, favor: card.rival.favor }, card.rival.hatred >= 45 ? "死仇" : null, { note: card.rival.note, heavyNote: true });
            LS.State.adjustRel(p, rivNpc, { hatred: Math.round(card.rival.hatred * 0.9), favor: card.rival.favor }, card.rival.label, { note: card.rival.note, heavyNote: true });
            tieNotes.push(card.rival.label + "【" + rivNpc.name + "】");
          }
        }
      }

      if (LS.Industry && LS.Industry.reconcileIndustryLinks) {
        LS.Industry.reconcileIndustryLinks(s);
      }
      if (LS.Schedule && LS.Schedule.initDefaultSchedule) {
        LS.Schedule.initDefaultSchedule(p);
      }
      if (LS.Events && LS.Events.refreshResultTraits) {
        LS.Events.refreshResultTraits(p);
      }

      var confirmed = !o.keepUnconfirmedForUI;
      s.destinyConfirmed = confirmed;
      if (confirmed && s._preDestinyBase) {
        delete s._preDestinyBase;
      }

      s.monthStartSnap = LS.State.captureMonthStartSnap(s);
      var tieStr = tieNotes.length ? ("（随身因果：" + tieNotes.join("、") + "）") : "";
      LS.State.recordLife(p, "十六岁以【" + p.origin + "】之身于" + card.locLabel + "踏入乱世" + tieStr, null, true);
      LS.State.addLog(
        "important",
        "【命盘落定 · 第" + (s.gen || 1) + "世】16岁的" + p.origin + "【" + p.name + "】（" + p.gender + " · 立场:" + p.stance +
        " · " + card.seal + "）于 (" + p.x + "," + p.y + "," + p.z + ") " + card.locLabel + "入世！底牌：" + card.boonDesc + "。" + tieStr
      );
      LS.State.save();
      return true;
    },

    applyAutoDefaultDestiny: function (world, opts) {
      var s = world || LS.State.current;
      if (!s) return false;
      this.capturePreDestinyBase(s);
      var cards = this.generateDraftCards(s, { originTitle: "random", gender: "random" });
      if (!cards.length) return false;
      return this.applyDestinyCard(s, cards[0], opts || {});
    }
  });
})(window.LS = window.LS || {});
