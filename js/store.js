/* ============================================================
   store · localStorage wrapper (config + history)
   ============================================================ */
window.Store = (function () {
  var PREFIX = 'jdlens.';

  function safeGet(key) {
    try {
      return window.localStorage.getItem(PREFIX + key);
    } catch (e) {
      return null;
    }
  }

  function safeSet(key, val) {
    try {
      window.localStorage.setItem(PREFIX + key, val);
      return true;
    } catch (e) {
      return false;
    }
  }

  function getJSON(key, fallback) {
    var raw = safeGet(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function setJSON(key, val) {
    return safeSet(key, JSON.stringify(val));
  }

  var DEFAULTS = {
    provider: 'deepseek',
    apiKey: '',
    theme: 'light'
  };

  return {
    getConfig: function () {
      return Object.assign({}, DEFAULTS, getJSON('config', {}));
    },
    saveConfig: function (cfg) {
      return setJSON('config', cfg);
    },
    getHistory: function () {
      return getJSON('history', []);
    },
    pushHistory: function (item) {
      var list = getJSON('history', []);
      list.unshift(item);
      if (list.length > 40) list = list.slice(0, 40);
      return setJSON('history', list);
    },
    removeHistory: function (id) {
      var list = getJSON('history', []).filter(function (it) { return it.id !== id; });
      return setJSON('history', list);
    },
    clearHistory: function () {
      return setJSON('history', []);
    },
    getResume: function () {
      return safeGet('resume') || '';
    },
    saveResume: function (text) {
      return safeSet('resume', text || '');
    }
  };
})();
