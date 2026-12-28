(function (LS) {
  "use strict";

  // ===========================================================================
  // EA v2.1.6_3 原生 IndexedDB 大容量存储引擎（突破 localStorage 5MB 限制）
  // - 主存储：IndexedDB (luanshi_sandbox_db / world_saves)，容量上限达数百 MB ~ GB 级
  // - 无缝迁移：首次启动自动对比 IndexedDB 与旧版 localStorage (gen, tick) 进度并择新迁入
  // - 防爆释放：当存档 > 1.5MB 且 IndexedDB 正常落盘后，自动释放 localStorage 大体积旧键
  // - 倍速合并：9x 极速挂机采用单飞合并写入队列（Single-Flight Coalescing），不堆事务不卡主线程
  // - 优雅降级：无 IndexedDB 环境（Node 无头测试 / 严苛隐私模式）自动无缝回退至同步 localStorage
  // ===========================================================================
  LS.Storage = LS.Storage || {};

  var DB_NAME = "luanshi_sandbox_db";
  var DB_VERSION = 1;
  var STORE_NAME = "world_saves";
  var LOCAL_MIRROR_MAX_CHARS = 1500000;

  function getIDBFactory() {
    try {
      if (typeof window !== "undefined") {
        return window.indexedDB || window.mozIndexedDB || window.webkitIndexedDB || window.msIndexedDB || null;
      }
      if (typeof indexedDB !== "undefined") return indexedDB;
    } catch (e) {}
    return null;
  }

  function extractSaveMeta(rawStr) {
    if (!rawStr || typeof rawStr !== "string") return null;
    var genM = rawStr.match(/"gen"\s*:\s*(\d+)/);
    var tickM = rawStr.match(/"tick"\s*:\s*(\d+)/);
    if (genM && tickM) {
      return { gen: Number(genM[1]) || 1, tick: Number(tickM[1]) || 1 };
    }
    try {
      var obj = JSON.parse(rawStr);
      if (obj && obj.player) {
        return { gen: Number(obj.gen) || 1, tick: Number(obj.tick) || 1 };
      }
    } catch (e) {}
    return null;
  }

  function isMetaNewer(a, b) {
    if (!a) return false;
    if (!b) return true;
    if ((a.gen || 1) !== (b.gen || 1)) return (a.gen || 1) > (b.gen || 1);
    return (a.tick || 1) > (b.tick || 1);
  }

  LS.extend(LS.Storage, {
    mode: "localstorage",
    lastBytes: 0,
    _db: null,
    _openingCbs: null,
    _idbBroken: false,
    _writing: false,
    _pending: null,
    _mirrorCounter: 0,
    _hooksBound: false,

    hasIndexedDB: function () {
      return !this._idbBroken && !!getIDBFactory();
    },

    getEngineLabel: function () {
      return (this.mode === "indexeddb" && !this._idbBroken)
        ? "IndexedDB 大容量存储（已解除 5MB 限制）"
        : "localStorage 兼容存储";
    },

    openDB: function (cb) {
      var self = this;
      if (this._db) {
        cb(this._db);
        return;
      }
      var idb = getIDBFactory();
      if (!idb || this._idbBroken) {
        this.mode = "localstorage";
        cb(null);
        return;
      }
      if (this._openingCbs) {
        this._openingCbs.push(cb);
        return;
      }
      this._openingCbs = [cb];
      var settled = false;
      var finish = function (dbConn) {
        if (settled) return;
        settled = true;
        var list = self._openingCbs || [];
        self._openingCbs = null;
        for (var i = 0; i < list.length; i++) {
          try { list[i](dbConn); } catch (err) {}
        }
      };

      var timer = setTimeout(function () {
        if (!settled) {
          self._idbBroken = true;
          self.mode = "localstorage";
          finish(null);
        }
      }, 1500);

      try {
        var req = idb.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (ev) {
          var db = ev.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = function (ev) {
          clearTimeout(timer);
          var db = ev.target.result;
          db.onversionchange = function () {
            try { db.close(); } catch (e) {}
            self._db = null;
          };
          self._db = db;
          self.mode = "indexeddb";
          self._bindLifecycleHooks();
          finish(db);
        };
        req.onerror = function () {
          clearTimeout(timer);
          self._idbBroken = true;
          self.mode = "localstorage";
          finish(null);
        };
        req.onblocked = function () {
          clearTimeout(timer);
          self._idbBroken = true;
          self.mode = "localstorage";
          finish(null);
        };
      } catch (e) {
        clearTimeout(timer);
        this._idbBroken = true;
        this.mode = "localstorage";
        finish(null);
      }
    },

    readLocalRaw: function (saveKey, legacyKeys) {
      try {
        if (typeof localStorage === "undefined") return null;
        var raw = localStorage.getItem(saveKey);
        if (raw) return { raw: raw, key: saveKey };
        if (Array.isArray(legacyKeys)) {
          for (var i = 0; i < legacyKeys.length; i++) {
            raw = localStorage.getItem(legacyKeys[i]);
            if (raw) return { raw: raw, key: legacyKeys[i] };
          }
        }
      } catch (e) {}
      return null;
    },

    loadBestRaw: function (saveKey, legacyKeys, cb) {
      var self = this;
      var lsFound = this.readLocalRaw(saveKey, legacyKeys);
      var lsRaw = lsFound ? lsFound.raw : null;

      if (!this.hasIndexedDB()) {
        this.mode = "localstorage";
        if (lsRaw) this.lastBytes = lsRaw.length;
        cb({ raw: lsRaw, source: lsRaw ? "localstorage" : "none" });
        return;
      }

      this.openDB(function (db) {
        if (!db) {
          if (lsRaw) self.lastBytes = lsRaw.length;
          cb({ raw: lsRaw, source: lsRaw ? "localstorage" : "none" });
          return;
        }
        try {
          var tx = db.transaction([STORE_NAME], "readonly");
          var store = tx.objectStore(STORE_NAME);
          var keysToTry = [saveKey].concat(Array.isArray(legacyKeys) ? legacyKeys : []);
          var idx = 0;

          var tryNext = function () {
            if (idx >= keysToTry.length) {
              if (lsRaw) self.lastBytes = lsRaw.length;
              cb({ raw: lsRaw, source: lsRaw ? "localstorage_migrated" : "none" });
              return;
            }
            var curKey = keysToTry[idx++];
            var getReq = store.get(curKey);
            getReq.onsuccess = function () {
              var rec = getReq.result;
              var idbRaw = (rec && typeof rec === "object" && typeof rec.json === "string")
                ? rec.json
                : (typeof rec === "string" ? rec : null);
              if (!idbRaw) {
                tryNext();
                return;
              }
              var chosenRaw = idbRaw;
              var chosenSrc = "indexeddb";
              if (lsRaw) {
                var idbMeta = (rec && rec.tick) ? { gen: rec.gen || 1, tick: rec.tick } : extractSaveMeta(idbRaw);
                var lsMeta = extractSaveMeta(lsRaw);
                if (isMetaNewer(lsMeta, idbMeta)) {
                  chosenRaw = lsRaw;
                  chosenSrc = "localstorage_newer";
                }
              }
              self.lastBytes = chosenRaw.length;
              cb({ raw: chosenRaw, source: chosenSrc });
            };
            getReq.onerror = function () {
              tryNext();
            };
          };
          tryNext();
        } catch (e) {
          if (lsRaw) self.lastBytes = lsRaw.length;
          cb({ raw: lsRaw, source: lsRaw ? "localstorage" : "none" });
        }
      });
    },

    _removeLargeLocalBlobs: function (saveKey, legacyKeys) {
      try {
        if (typeof localStorage === "undefined") return;
        localStorage.removeItem(saveKey);
        if (Array.isArray(legacyKeys)) {
          for (var i = 0; i < legacyKeys.length; i++) {
            localStorage.removeItem(legacyKeys[i]);
          }
        }
      } catch (e) {}
    },

    _flushIdbQueue: function () {
      var self = this;
      if (this._writing || !this._pending) return;
      var task = this._pending;
      this._pending = null;
      this._writing = true;

      this.openDB(function (db) {
        if (!db) {
          self._writing = false;
          try {
            localStorage.setItem(task.saveKey, task.record.json);
          } catch (err) {
            if (task.onQuotaError) task.onQuotaError(err);
          }
          return;
        }
        try {
          var tx = db.transaction([STORE_NAME], "readwrite");
          var store = tx.objectStore(STORE_NAME);
          store.put(task.record, task.saveKey);
          tx.oncomplete = function () {
            self._writing = false;
            self.mode = "indexeddb";
            if (task.record.bytes > LOCAL_MIRROR_MAX_CHARS) {
              self._removeLargeLocalBlobs(task.saveKey, task.legacyKeys);
            }
            if (self._pending) self._flushIdbQueue();
          };
          tx.onerror = function (ev) {
            self._writing = false;
            if (task.onQuotaError) task.onQuotaError(ev);
            if (self._pending) self._flushIdbQueue();
          };
          tx.onabort = function (ev) {
            self._writing = false;
            if (task.onQuotaError) task.onQuotaError(ev);
          };
        } catch (e) {
          self._writing = false;
          if (task.onQuotaError) task.onQuotaError(e);
        }
      });
    },

    saveRaw: function (saveKey, jsonStr, meta, opts) {
      var o = opts || {};
      this.lastBytes = jsonStr.length;

      if (this.hasIndexedDB()) {
        this.mode = "indexeddb";
        this._pending = {
          saveKey: saveKey,
          legacyKeys: o.legacyKeys || [],
          onQuotaError: o.onQuotaError || null,
          record: {
            json: jsonStr,
            bytes: jsonStr.length,
            gen: (meta && meta.gen) || 1,
            tick: (meta && meta.tick) || 1,
            savedAt: Date.now()
          }
        };
        this._flushIdbQueue();

        // 小体积期低频顺带同步一份应急镜像；超过 1.5MB 后完全交给 IndexedDB 并释放 localStorage
        this._mirrorCounter = (this._mirrorCounter + 1) % 15;
        if (jsonStr.length <= LOCAL_MIRROR_MAX_CHARS && (o.forceMirror || this._mirrorCounter === 1)) {
          try {
            localStorage.setItem(saveKey, jsonStr);
          } catch (e) {
            this._removeLargeLocalBlobs(saveKey, o.legacyKeys);
          }
        } else if (jsonStr.length > LOCAL_MIRROR_MAX_CHARS) {
          this._removeLargeLocalBlobs(saveKey, o.legacyKeys);
        }
        return true;
      }

      this.mode = "localstorage";
      try {
        localStorage.setItem(saveKey, jsonStr);
        return true;
      } catch (e) {
        if (o.onQuotaError) o.onQuotaError(e);
        return false;
      }
    },

    clearAll: function (saveKey, legacyKeys, cb) {
      this._pending = null;
      this._removeLargeLocalBlobs(saveKey, legacyKeys);
      if (!this.hasIndexedDB()) {
        if (cb) cb();
        return;
      }
      this.openDB(function (db) {
        if (!db) {
          if (cb) cb();
          return;
        }
        try {
          var tx = db.transaction([STORE_NAME], "readwrite");
          var st = tx.objectStore(STORE_NAME);
          st.delete(saveKey);
          if (Array.isArray(legacyKeys)) {
            for (var i = 0; i < legacyKeys.length; i++) st.delete(legacyKeys[i]);
          }
          tx.oncomplete = function () { if (cb) cb(); };
          tx.onerror = function () { if (cb) cb(); };
        } catch (e) {
          if (cb) cb();
        }
      });
    },

    _bindLifecycleHooks: function () {
      if (this._hooksBound || typeof window === "undefined") return;
      this._hooksBound = true;
      var self = this;
      var flushOnHide = function () {
        if (self._pending) self._flushIdbQueue();
        if (LS.State && LS.State.current && LS.World && LS.State.current.speed > 0) {
          LS.State.save({ forceMirror: true });
        }
      };
      window.addEventListener("pagehide", flushOnHide);
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", function () {
          if (document.visibilityState === "hidden") flushOnHide();
        });
      }
    }
  });
})(window.LS = window.LS || {});
