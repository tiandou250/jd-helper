/* ============================================================
   app · boot, ambient, flow, settings
   ============================================================ */
(function () {
  var M = window.Motion;
  var S = window.Store;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var PROVIDERS = window.API.PROVIDERS;

  var state = {
    busy: false,
    resume: '',
    provider: 'deepseek',
    vendor: 'deepseek',
    lastJd: '',
    lastData: null,
    abort: null
  };
  var params = new URLSearchParams(location.search);

  /* 本地开发时自动加载被 gitignore 的密钥文件；线上不会请求它 */
  (function loadLocalKey() {
    var h = location.hostname;
    var dev = location.protocol === 'file:' || h === '127.0.0.1' || h === 'localhost' || h === '';
    if (!dev || params.has('nokey')) return;
    if (S.getConfig().apiKey) return; // 已有保存的 key 就不加载
    var s = document.createElement('script');
    s.src = 'js/local-key.js';
    s.onerror = function () {};
    document.head.appendChild(s);
  })();

  /* ---------------- boot ---------------- */
  function boot() {
    var countEl = $('#bootCount');
    var barEl = $('#bootBar');
    var loader = $('#loader');
    var DUR = 1600;
    var done = false;

    var composeEl = $('.screen--compose');
    function startCompose() {
      if (composeEl) composeEl.classList.add('is-ready');
    }

    function finish() {
      if (done) return;
      done = true;
      if (loader) loader.classList.add('is-done');
      setTimeout(function () {
        if (loader) loader.style.display = 'none';
      }, 720);
      setTimeout(startCompose, 260);
    }

    // 无论发生什么，4 秒后一定放行，绝不让加载层卡死
    setTimeout(finish, 4000);

    if (params.has('skipboot')) {
      if (countEl) countEl.textContent = '100';
      if (barEl) barEl.style.width = '100%';
      finish();
      return;
    }

    var step = 100 / (DUR / 16);
    var v = 0;
    var timer = setInterval(function () {
      v = Math.min(100, v + step);
      var eased = 1 - Math.pow(1 - v / 100, 2.2);
      var shown = Math.round(eased * 100);
      if (countEl) countEl.textContent = shown;
      if (barEl) barEl.style.width = shown + '%';
      if (v >= 100) {
        clearInterval(timer);
        finish();
      }
    }, 16);
  }

  /* ---------------- ambient ---------------- */
  function initAmbient() {
    if (M.reduce) return;
    var glow = $('#cursorGlow');
    var root = document.documentElement;
    var tx = 0, ty = 0, gx = 0, gy = 0, raf = null;

    function loop() {
      gx += (tx - gx) * 0.11;
      gy += (ty - gy) * 0.11;
      if (glow) glow.style.transform = 'translate3d(' + gx + 'px,' + gy + 'px,0)';
      raf = requestAnimationFrame(loop);
    }

    window.addEventListener('pointermove', function (e) {
      tx = e.clientX;
      ty = e.clientY;
      if (glow) glow.classList.add('is-on');
      root.style.setProperty('--mx', ((e.clientX / window.innerWidth) * 2 - 1).toFixed(3));
      root.style.setProperty('--my', ((e.clientY / window.innerHeight) * 2 - 1).toFixed(3));
      if (!raf) loop();
    }, { passive: true });

    document.addEventListener('pointerleave', function () {
      if (glow) glow.classList.remove('is-on');
    });
  }

  /* ---------------- theme ---------------- */
  function resolveTheme(pref) {
    if (pref === 'auto') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return pref === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(pref) {
    var actual = resolveTheme(pref);
    document.documentElement.dataset.theme = actual;
    var icon = $('#themeIcon');
    if (icon) icon.setAttribute('href', actual === 'dark' ? '#i-sun' : '#i-moon');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', actual === 'dark' ? '#0E1515' : '#F5FAFA');
    $$('#themeSeg .seg__btn').forEach(function (b) {
      b.classList.toggle('is-on', b.dataset.themeSet === pref);
    });
  }

  function setTheme(pref) {
    var cur = resolveTheme(document.documentElement.dataset.theme);
    var next = resolveTheme(pref);
    var run = function () { applyTheme(pref); };
    if (cur !== next && document.startViewTransition && !M.reduce) {
      document.startViewTransition(run);
    } else {
      run();
    }
    var cfg = S.getConfig();
    cfg.theme = pref;
    S.saveConfig(cfg);
  }

  function injectViewTransitionCSS() {
    var css = [
      '::view-transition-old(root){animation:none}',
      '::view-transition-new(root){animation:vtx-wipe 520ms cubic-bezier(0.05,0.7,0.1,1) both}',
      '@keyframes vtx-wipe{from{clip-path:circle(0% at 90% 5%)}to{clip-path:circle(150% at 90% 5%)}}'
    ].join('');
    var tag = document.createElement('style');
    tag.textContent = css;
    document.head.appendChild(tag);
  }

  /* ---------------- compose ---------------- */
  function initInput() {
    var input = $('#jdInput');
    var compose = $('#compose');
    var hint = $('#composeHint');

    if (input) {
      input.addEventListener('focus', function () { compose.classList.add('is-focus'); });
      input.addEventListener('blur', function () { compose.classList.remove('is-focus'); });
      input.addEventListener('input', function () {
        var n = input.value.replace(/\s/g, '').length;
        if (!hint) return;
        hint.textContent = n ? n.toLocaleString() + ' 字' : '';
        hint.classList.remove('pop');
        void hint.offsetWidth;
        if (n) hint.classList.add('pop');
      });
    }
  }

  /* ---------------- resume dialog ---------------- */
  function openResume() {
    var ta = $('#resumeText');
    if (ta) ta.value = state.resume || '';
    syncResumeCount();
    $('#resumeScrim').classList.add('is-open');
    $('#resumeDlg').classList.add('is-open');
    setTimeout(function () { if (ta) ta.focus(); }, 260);
  }

  function closeResume() {
    $('#resumeScrim').classList.remove('is-open');
    $('#resumeDlg').classList.remove('is-open');
  }

  function syncResumeCount() {
    var ta = $('#resumeText');
    var c = $('#resumeCount');
    if (!ta || !c) return;
    var n = ta.value.replace(/\s/g, '').length;
    c.textContent = n ? n.toLocaleString() + ' 字' : '';
  }

  function initResume() {
    $('#btnResume').addEventListener('click', openResume);
    $('#btnCloseResume').addEventListener('click', closeResume);
    $('#resumeScrim').addEventListener('click', closeResume);

    $('#resumeText').addEventListener('input', syncResumeCount);

    $('#btnSaveResume').addEventListener('click', function () {
      var v = $('#resumeText').value.trim();
      state.resume = v;
      S.saveResume(v);
      closeResume();
      var hint = $('#composeHint');
      M.toast(v ? '简历已存好，会一起算匹配度' : '简历已清空');
      if (hint && !$('#jdInput').value.trim()) hint.textContent = '';
    });

    $('#btnPickFile').addEventListener('click', function () { $('#fileResume').click(); });

    $('#fileResume').addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      var ext = (f.name.split('.').pop() || '').toLowerCase();
      if (ext === 'txt' || ext === 'md') {
        var reader = new FileReader();
        reader.onload = function () {
          $('#resumeText').value = String(reader.result || '').slice(0, 8000);
          syncResumeCount();
          M.toast('已读入 ' + f.name);
        };
        reader.readAsText(f);
      } else {
        M.toast('PDF / Word 抽不出文字，直接把简历内容粘进来更准');
      }
      this.value = '';
    });
  }

  /* ---------------- reading screen ---------------- */
  function setStatus(text, pct) {
    var s = $('#readingStatus');
    var p = $('#readingPct');
    var r = $('#readingRule');
    if (s) s.textContent = text;
    if (p !== undefined) p.textContent = p;
    if (r && pct !== undefined) r.style.width = pct + '%';
  }

  function pushStep(html) {
    var host = $('#streamOut');
    if (!host) return null;
    var d = document.createElement('div');
    d.className = 'logline';
    d.innerHTML = '<span class="logline__mark"></span><span class="logline__t">' + html + '</span>';
    host.appendChild(d);
    return d;
  }

  function clearStream() {
    var host = $('#streamOut');
    if (host) host.innerHTML = '';
  }

  /* ---------------- flow ---------------- */
  var SAMPLE_JD = [
    '岗位职责：',
    '1. 负责小红书、抖音等平台账号的内容策划与运营，独立完成选题、脚本、发布与复盘；',
    '2. 通过数据分析优化内容策略，对账号增长指标负责；',
    '3. 协同设计、开发完成活动落地。',
    '',
    '任职要求：',
    '1. 3 年以上内容运营经验，本科及以上学历；',
    '2. 具备闭环思维，抗压能力强，能适应快节奏；',
    '3. 对数据敏感，能通过数据驱动优化；',
    '4. 优秀的跨部门沟通能力；',
    '5. 有从 0 到 1 孵化账号经验者优先。'
  ].join('\n');

  function startReading() {
    if (state.busy) return;

    var input = $('#jdInput');
    var text = input ? input.value.trim() : '';

    if (!text) {
      if (input) {
        input.value = SAMPLE_JD;
        var h = $('#composeHint');
        if (h) h.textContent = input.value.replace(/\s/g, '').length + ' 字';
      }
      text = SAMPLE_JD;
      M.toast('输入框是空的，先用示例试');
    }

    var cfg = S.getConfig();
    var key = window.API.resolveKey(cfg);
    if (!key) {
      M.toast('先填一个 API Key');
      openSheet();
      return;
    }

    state.busy = true;
    state.lastJd = text;
    state.provider = cfg.provider || 'deepseek';

    var compose = $('#compose');
    compose.classList.add('is-leaving');
    setTimeout(function () {
      compose.hidden = true;
      compose.classList.remove('is-leaving');
      runAnalysis(key);
    }, 320);
  }

  function runAnalysis(key) {
    var reading = $('#reading');
    reading.hidden = false;
    clearStream();
    setStatus('正在读这份 JD', 3);

    var built = window.Prompt.build(state.lastJd, state.resume);
    var seen = { gates: 0, jargon: 0, qa: 0, match: false };
    var chars = 0;

    var head = pushStep('已读到 <b id="liveChars">0</b> 字');

    function progress(full) {
      chars = full.length;
      var live = $('#liveChars');
      if (live) live.textContent = chars.toLocaleString();
      var pct = Math.min(92, Math.round(chars / 24));
      setStatus('正在读这份 JD', pct);
    }

    function milestones(full) {
      var g = window.Parts.list(full, 'gates');
      if (g.done > seen.gates) {
        seen.gates = g.done;
        var blocks = (full.match(/"flag"\s*:\s*"block"/g) || []).length;
        pushStep('找到 ' + g.done + ' 条硬门槛' + (blocks ? '，' + blocks + ' 条卡死' : ''));
        setStatus('正在找真正卡人的条件', Math.min(92, Math.round(chars / 24)));
      }
      var j = window.Parts.list(full, 'jargon');
      if (j.done > seen.jargon) {
        seen.jargon = j.done;
        pushStep('翻译了 ' + j.done + ' 条黑话');
        setStatus('正在翻译黑话', Math.min(92, Math.round(chars / 24)));
      }
      var q = window.Parts.list(full, 'interview');
      if (q.done > seen.qa) {
        seen.qa = q.done;
        pushStep('预测了 ' + q.done + ' 道面试题');
        setStatus('正在推测面试会怎么问', Math.min(92, Math.round(chars / 24)));
      }
      if (!seen.match && window.Parts.has(full, 'match') && built.hasResume) {
        seen.match = true;
        pushStep('正在对照你的简历');
        setStatus('正在对照你的简历', Math.min(92, Math.round(chars / 24)));
      }
    }

    state.abort = new AbortController();

    var runCfg = S.getConfig();
    window.API.stream({
      provider: runCfg.provider || 'deepseek',
      key: key,
      baseUrl: runCfg.baseUrl,
      model: runCfg.model,
      messages: built.messages,
      signal: state.abort.signal,
      onDelta: function (chunk, full) {
        progress(full);
        milestones(full);
      }
    }).then(function (fullText) {
      var parsed;
      try {
        parsed = window.Parts.parse(fullText);
      } catch (e) {
        fail('模型这次没输出可用的 JSON，点重试再走一次');
        return;
      }
      var d = window.Parts.normalize(parsed);
      if (!d.truth || !d.gates.length) {
        fail('这次解读不完整，重试一次通常就好');
        return;
      }

      if (head) head.style.opacity = '1';
      setStatus('读完了', 100);
      state.lastData = d;
      window.Render.fill(d);
      setTimeout(showResult, 460);
    }).catch(function (e) {
      if (e && e.name === 'AbortError') return;
      fail((e && e.message) || '出错了');
    });
  }

  function fail(msg) {
    state.busy = false;
    setStatus('没读成', 0);
    var host = $('#streamOut');
    if (host) {
      host.innerHTML =
        '<div class="logline logline--err"><span class="logline__mark"></span>' +
        '<span class="logline__t">' + window.Render.esc(msg) + '</span></div>' +
        '<div class="logline__actions">' +
        '<button class="txt-btn" data-act="retry">重试</button>' +
        '<button class="txt-btn" data-act="back">返回修改</button>' +
        '</div>';
    }
    var r = $('#readingRule');
    if (r) r.style.width = '0%';
  }

  function backToCompose() {
    if (state.abort) { try { state.abort.abort(); } catch (e) {} }
    state.busy = false;
    $('#reading').hidden = true;
    $('#compose').hidden = false;
    clearStream();
    setStatus('正在读', 0);
    setTimeout(function () { $('#jdInput').focus(); }, 200);
  }

  function retry() {
    var cfg = S.getConfig();
    var key = window.API.resolveKey(cfg);
    if (!key) { openSheet(); return; }
    state.busy = true;
    clearStream();
    runAnalysis(key);
  }

  function showResult() {
    var screen = $('#screenInput');
    var doc = $('#screenResult');
    screen.classList.add('is-leaving');

    setTimeout(function () {
      screen.hidden = true;
      screen.classList.remove('is-leaving');
      $('#reading').hidden = true;
      doc.hidden = false;
      saveHistory();
      window.scrollTo({ top: 0, behavior: 'auto' });
      requestAnimationFrame(function () {
        window.Render.playResult();
      });
      state.busy = false;
    }, 380);
  }

  function resetAll() {
    var screen = $('#screenInput');
    var doc = $('#screenResult');
    doc.hidden = true;
    screen.hidden = false;

    $('#compose').hidden = false;
    $('#reading').hidden = true;
    clearStream();
    setStatus('正在读', 0);

    window.Render.reset();
    state.busy = false;
    state.lastData = null;

    window.scrollTo({ top: 0, behavior: M.reduce ? 'auto' : 'smooth' });
    setTimeout(function () { $('#jdInput').focus(); }, 420);
  }

  /* ---------------- settings ---------------- */
  function maskKey(k) {
    k = String(k || '');
    if (!k) return '';
    if (k.length <= 8) return '••••';
    return k.slice(0, 3) + '••••••' + k.slice(-4);
  }

  function savedKey() {
    return S.getConfig().apiKey || window.__JD_KEY__ || '';
  }

  function keyFromFile() {
    return !S.getConfig().apiKey && !!window.__JD_KEY__;
  }

  function renderKeyMeta(k) {
    var meta = $('#keyMeta');
    var txt = $('#keyMetaText');
    if (!meta || !txt) return;
    if (!k) { meta.hidden = true; return; }
    meta.hidden = false;
    txt.textContent = (keyFromFile() ? '来自本地密钥文件 · 尾号 ' : '已保存在本机 · 尾号 ') + k.slice(-4);
  }

  function openSheet() {
    var cfg = S.getConfig();
    state.vendor = cfg.provider && cfg.provider !== 'custom' ? cfg.provider : 'deepseek';
    state.provider = cfg.provider || 'deepseek';

    // 绝不把明文 Key 回填进输入框，只在占位符里显示尾号
    var inp = $('#inpKey');
    inp.value = '';
    inp.type = 'password';
    $('#btnEye').textContent = '显示';

    var k = savedKey();
    inp.placeholder = k ? maskKey(k) : 'sk-…';
    renderKeyMeta(k);

    var preset = window.API.PROVIDERS[state.vendor] || {};
    $('#inpUrl').value = cfg.baseUrl || preset.base || '';
    $('#inpModel').value = cfg.model || preset.model || '';

    syncProvider();
    syncStatus();
    $('#sheet').classList.add('is-open');
    $('#sheetScrim').classList.add('is-open');
  }

  function closeSheet() {
    $('#sheet').classList.remove('is-open');
    $('#sheetScrim').classList.remove('is-open');
  }

  function syncProvider() {
    $$('#providerSeg .seg__btn').forEach(function (b) {
      b.classList.toggle('is-on', b.dataset.v === state.provider);
    });
  }

  function syncStatus(typed) {
    var strip = $('#statusStrip');
    var title = $('#statusTitle');
    var sub = $('#statusSub');
    if (!strip) return;
    var k = typed || savedKey();
    var ready = !!(k && k.length > 8);
    strip.classList.toggle('is-ready', ready);
    if (title) title.textContent = ready ? '已接入 ' + window.API.labelOf(state.provider) : '未接入模型';
    if (sub) {
      if (ready) {
        sub.textContent = keyFromFile() ? '用的是本地密钥文件' : '点「测试连接」确认可用';
      } else {
        sub.textContent = '填一个 API Key 就能开始';
      }
    }
  }

  // 地址或模型被改动 → 自动切到「自定义」
  function markCustom() {
    var bu = $('#inpUrl').value.trim().replace(/\/+$/, '');
    var mo = $('#inpModel').value.trim();
    var preset = window.API.PROVIDERS[state.vendor] || {};
    var same = bu === String(preset.base || '').replace(/\/+$/, '') && mo === String(preset.model || '');
    state.provider = same ? state.vendor : 'custom';
    syncProvider();
    syncStatus();
  }

  function initSettings() {
    $('#btnSettings').addEventListener('click', openSheet);
    $('#btnCloseSheet').addEventListener('click', closeSheet);
    $('#btnCancelCfg').addEventListener('click', closeSheet);
    $('#sheetScrim').addEventListener('click', closeSheet);

    $('#providerSeg').addEventListener('click', function (e) {
      var btn = e.target.closest('.seg__btn');
      if (!btn) return;
      var v = btn.dataset.v;

      if (v === 'custom') {
        state.provider = 'custom';
        syncProvider();
        syncStatus();
        $('#inpUrl').focus();
        return;
      }

      state.vendor = v;
      state.provider = v;
      var preset = window.API.PROVIDERS[v] || {};
      $('#inpUrl').value = preset.base || '';
      $('#inpModel').value = preset.model || '';
      syncProvider();
      syncStatus();
    });

    $('#inpUrl').addEventListener('input', markCustom);
    $('#inpModel').addEventListener('input', markCustom);

    $('#themeSeg').addEventListener('click', function (e) {
      var btn = e.target.closest('.seg__btn');
      if (!btn) return;
      setTheme(btn.dataset.themeSet);
    });

    $('#btnEye').addEventListener('click', function () {
      var inp = $('#inpKey');
      var show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      this.textContent = show ? '隐藏' : '显示';
    });

    $('#inpKey').addEventListener('input', function () {
      renderKeyMeta(this.value.trim() || savedKey());
      syncStatus(this.value.trim());
    });

    $('#btnClearKey').addEventListener('click', function () {
      var cfg = S.getConfig();
      cfg.apiKey = '';
      S.saveConfig(cfg);
      $('#inpKey').value = '';
      $('#inpKey').placeholder = 'sk-…';
      renderKeyMeta('');
      syncStatus('');
      M.toast(keyFromFile() ? '本机记录已清，但 js/local-key.js 里还有一个' : '已清除');
    });

    $('#btnTest').addEventListener('click', function () {
      var typed = $('#inpKey').value.trim();
      var key = typed || savedKey();
      if (!key) { M.toast('先填 Key'); return; }
      var btn = this;
      btn.textContent = '测试中';
      btn.disabled = true;

      window.API.test({
        provider: state.provider,
        key: key,
        baseUrl: $('#inpUrl').value.trim(),
        model: $('#inpModel').value.trim()
      }).then(function (r) {
        btn.textContent = '测试连接';
        btn.disabled = false;
        M.toast('连上了 · ' + (r.model || ''));
        var strip = $('#statusStrip');
        if (strip) strip.classList.add('is-ready');
      }).catch(function (e) {
        btn.textContent = '测试连接';
        btn.disabled = false;
        M.toast((e && e.message) || '连不上');
      });
    });

    $('#btnSaveCfg').addEventListener('click', function () {
      var cfg = S.getConfig();
      var typed = $('#inpKey').value.trim();
      cfg.provider = state.provider;
      cfg.baseUrl = $('#inpUrl').value.trim();
      cfg.model = $('#inpModel').value.trim();
      // 输入框空着就保留原来的 Key，不动
      if (typed) cfg.apiKey = typed;
      S.saveConfig(cfg);
      closeSheet();
      M.toast(typed ? '已保存在这台设备上' : '已保存');
    });

    $('#btnWipe').addEventListener('click', function () {
      ['config', 'history', 'resume'].forEach(function (k) {
        try { localStorage.removeItem('jdlens.' + k); } catch (e) {}
      });
      state.resume = '';
      $('#inpKey').value = '';
      $('#inpKey').placeholder = 'sk-…';
      renderKeyMeta('');
      syncStatus('');
      M.toast('本机数据已清除');
    });
  }

  /* ---------------- history ---------------- */
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtTime(ts) {
    var d = new Date(ts);
    return pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' ' +
      pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function saveHistory() {
    var d = state.lastData;
    if (!d) return;
    S.pushHistory({
      id: 'h' + Date.now(),
      ts: Date.now(),
      title: d.role || '岗位',
      company: d.company || '',
      match: d.match ? d.match.score : null,
      jd: (state.lastJd || '').replace(/\s+/g, ' ').slice(0, 240),
      data: d
    });
  }

  function renderHistory() {
    var list = S.getHistory();
    var ul = $('#histList');
    var empty = $('#histEmpty');
    var count = $('#histCount');
    if (!ul) return;

    if (count) count.textContent = list.length ? list.length + ' 条' : '';

    if (!list.length) {
      ul.innerHTML = '';
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;

    ul.innerHTML = list.map(function (it) {
      return '<li class="hist__item" data-id="' + it.id + '">' +
        '<span class="hist__time">' + fmtTime(it.ts) + '</span>' +
        '<span class="hist__main"><b>' + esc(it.title) + '</b><span>' + esc(it.company || '') + '</span></span>' +
        '<span class="hist__score">' + (it.match == null ? '—' : it.match) + '</span>' +
        '<button class="hist__del" data-del="' + it.id + '" aria-label="删除">×</button>' +
        '</li>';
    }).join('');
  }

  function openHistory() {
    renderHistory();
    $('#histSheet').classList.add('is-open');
    $('#histScrim').classList.add('is-open');
  }

  function closeHistory() {
    $('#histSheet').classList.remove('is-open');
    $('#histScrim').classList.remove('is-open');
  }

  function initHistory() {
    $('#btnHistory').addEventListener('click', openHistory);
    $('#btnCloseHist').addEventListener('click', closeHistory);
    $('#histScrim').addEventListener('click', closeHistory);

    $('#histList').addEventListener('click', function (e) {
      var del = e.target.closest('[data-del]');
      if (del) {
        e.stopPropagation();
        var li = del.closest('.hist__item');
        if (li) li.classList.add('is-gone');
        var id = del.dataset.del;
        setTimeout(function () {
          S.removeHistory(id);
          renderHistory();
        }, 220);
        M.toast('已删除');
        return;
      }
      var item = e.target.closest('.hist__item');
      if (!item) return;
      openFromHistory(item.dataset.id);
    });

    $('#btnClearHist').addEventListener('click', function () {
      if (!S.getHistory().length) { M.toast('没有记录'); return; }
      S.clearHistory();
      renderHistory();
      M.toast('已清空');
    });
  }

  function openFromHistory(id) {
    var item = S.getHistory().filter(function (it) { return it.id === id; })[0];
    if (!item) return;
    closeHistory();

    var screen = $('#screenInput');
    var doc = $('#screenResult');
    screen.hidden = true;
    doc.hidden = false;
    window.Render.reset();

    if (item.data) {
      state.lastData = item.data;
      state.lastJd = item.jd || '';
      window.Render.fill(item.data);
    } else {
      M.toast('这条记录太旧，没有内容');
      doc.hidden = true;
      screen.hidden = false;
      return;
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
    requestAnimationFrame(function () { window.Render.playResult(); });
  }

  /* ---------------- brand popover ---------------- */
  function initBrand() {
    var brand = $('.brand');
    var pop = $('#brandPop');
    if (!brand || !pop) return;

    brand.addEventListener('click', function (e) {
      e.stopPropagation();
      pop.classList.toggle('is-open');
    });

    document.addEventListener('click', function (e) {
      if (!pop.classList.contains('is-open')) return;
      if (pop.contains(e.target)) return;
      pop.classList.remove('is-open');
    });
  }

  /* ---------------- share ---------------- */
  function initShare() {
    $('#btnShare').addEventListener('click', function () { window.Share.open(); });
    $('#btnCloseShare').addEventListener('click', function () { window.Share.close(); });
    $('#shareLayer').addEventListener('click', function (e) {
      if (e.target === this) window.Share.close();
    });
    $('#btnDownload').addEventListener('click', function () {
      window.Share.download().then(function () { M.toast('已下载'); });
    });
    $('#btnCopyImg').addEventListener('click', function () {
      window.Share.copy()
        .then(function () { M.toast('已复制，去微信粘贴'); })
        .catch(function () { M.toast('这个浏览器不支持，用下载'); });
    });
  }

  /* ---------------- misc ---------------- */
  function buildMarkdown() {
    var d = state.lastData;
    if (!d) return '';
    var out = ['# ' + d.role];
    if (d.company) out.push(d.company);
    out.push('', '## 一句话真相', d.truth);

    if (d.gates.length) {
      out.push('', '## 硬门槛');
      d.gates.forEach(function (g) {
        out.push('- [' + (g.flag === 'block' ? '卡死' : '可谈') + '] ' + g.t + (g.n ? ' —— ' + g.n : ''));
      });
    }
    if (d.jargon.length) {
      out.push('', '## 黑话翻译');
      d.jargon.forEach(function (j) { out.push('- **' + j.raw + '** → ' + j.plain); });
    }
    if (d.match) {
      out.push('', '## 匹配度 ' + d.match.score + '/100 · ' + d.match.verdict);
      if (d.match.note) out.push(d.match.note);
      d.match.gaps.forEach(function (g) {
        out.push('- [' + g.tag + '] ' + g.t);
      });
    }
    if (d.interview.length) {
      out.push('', '## 面试预测');
      d.interview.forEach(function (q, i) {
        out.push((i + 1) + '. ' + q.q);
        if (q.a) out.push('   > ' + q.a);
      });
    }
    out.push('', '—— 由 岗位透镜 生成');
    return out.join('\n');
  }

  function initMisc() {
    $('#btnRead').addEventListener('click', startReading);
    $('#btnAgainTop').addEventListener('click', resetAll);
    $('#btnTheme').addEventListener('click', function () {
      var cur = document.documentElement.dataset.theme;
      setTheme(cur === 'dark' ? 'light' : 'dark');
    });

    $('#btnCopyMd').addEventListener('click', function () {
      var md = buildMarkdown();
      if (!md) return;
      navigator.clipboard.writeText(md)
        .then(function () { M.toast('全文已复制'); })
        .catch(function () { M.toast('复制失败'); });
    });

    // 读取出错后的「重试 / 返回」
    $('#streamOut').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      if (btn.dataset.act === 'retry') retry();
      else backToCompose();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        window.Share.close();
        closeSheet();
        closeHistory();
        closeResume();
        var pop = $('#brandPop');
        if (pop) pop.classList.remove('is-open');
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        var compose = $('#compose');
        if (compose && !compose.hidden && !state.busy) startReading();
      }
    });
  }

  /* ---------------- go ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    injectViewTransitionCSS();

    if (params.has('static')) document.documentElement.classList.add('is-static');

    var cfg = S.getConfig();
    var tp = params.get('theme');
    if (tp === 'dark' || tp === 'light') cfg.theme = tp;
    if (!cfg.theme) cfg.theme = 'light';
    applyTheme(cfg.theme);
    state.resume = S.getResume();

    initInput();
    initResume();
    initSettings();
    initHistory();
    initBrand();
    initShare();
    initMisc();

    initAmbient();
    M.initMagnetic();
    M.initScrollChrome();
    M.initRipple();

    boot();

    var demo = params.get('demo');
    if (demo === 'result') {
      setTimeout(function () {
        var d = window.Mock.DATA;
        $('#screenInput').hidden = true;
        $('#screenResult').hidden = false;
        window.Render.fill(d);
        window.scrollTo({ top: 0 });
        window.Render.playResult();
      }, 700);
    }
    if (demo === 'share') {
      setTimeout(function () {
        window.Render.fill(window.Mock.DATA);
        window.Share.open();
      }, 900);
    }
    if (demo === 'settings') {
      setTimeout(function () {
        openSheet();
        if (params.has('probe')) {
          document.title = JSON.stringify({
            keyLen: $('#inpKey').value.length,
            ph: $('#inpKey').placeholder,
            url: $('#inpUrl').value,
            model: $('#inpModel').value,
            meta: $('#keyMeta').hidden ? '' : $('#keyMetaText').textContent,
            provider: state.provider,
            rects: ['#inpKey', '#inpUrl', '#inpModel'].map(function (sel) {
              var r = $(sel).getBoundingClientRect();
              return Math.round(r.width) + 'x' + Math.round(r.height);
            })
          });
        }
      }, 600);
    }
    if (demo === 'brand') {
      setTimeout(function () { $('#brandPop').classList.add('is-open'); }, 600);
    }
    if (demo === 'resume') {
      setTimeout(openResume, 600);
    }
    // ?demo=reading → 只看解读过程的排版
    if (demo === 'reading') {
      setTimeout(function () {
        $('#compose').hidden = true;
        $('#reading').hidden = false;
        clearStream();
        setStatus('正在翻译黑话', 46);
        pushStep('已读到 <b>1,184</b> 字');
        setTimeout(function () { pushStep('找到 3 条硬门槛，2 条卡死'); }, 260);
        setTimeout(function () { pushStep('翻译了 5 条黑话'); }, 520);
        setTimeout(function () { pushStep('预测了 4 道面试题'); }, 780);
      }, 700);
    }
    if (demo === 'live') {
      setTimeout(function () {
        var inp = $('#jdInput');
        if (inp && !inp.value.trim()) {
          inp.value = SAMPLE_JD;
          var h = $('#composeHint');
          if (h) h.textContent = inp.value.replace(/\s/g, '').length + ' 字';
        }
        startReading();
      }, 900);
    }
    if (demo === 'history') {
      setTimeout(function () {
        if (!S.getHistory().length) {
          var D = window.Mock.DATA;
          S.pushHistory({ id: 'd1', ts: Date.now() - 86400000, title: '内容运营', company: '某 MCN 机构 · 杭州 · 12–18K', match: 74, data: D });
          S.pushHistory({ id: 'd2', ts: Date.now() - 7200000, title: D.role, company: D.company, match: D.match.score, data: D });
          S.pushHistory({ id: 'd3', ts: Date.now() - 600000, title: '用户增长', company: '某 SaaS 公司 · 南京 · 18–25K', match: 62, data: D });
        }
        openHistory();
      }, 700);
    }

    var sc = params.get('scroll');
    if (sc) {
      setTimeout(function () { window.scrollTo(0, parseInt(sc, 10) || 0); }, 800);
    }
  });
})();