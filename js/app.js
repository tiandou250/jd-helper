/* ============================================================
   app · boot, ambient, flow, settings
   ============================================================ */
(function () {
  var M = window.Motion;
  var S = window.Store;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var MODELS = {
    deepseek: 'deepseek-chat',
    siliconflow: 'Qwen/Qwen2.5-72B-Instruct',
    dashscope: 'qwen-plus',
    moonshot: 'moonshot-v1-32k',
    openrouter: 'anthropic/claude-3.5-sonnet'
  };

  var state = { busy: false, resume: '', provider: 'deepseek', lastJd: '' };
  var params = new URLSearchParams(location.search);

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

    // setInterval 而不是 rAF：后台标签页和低端设备上 rAF 会被节流甚至暂停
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

  function initUpload() {
    var btn = $('#btnResume');
    var file = $('#fileResume');
    var host = $('#resumeTag');

    if (btn && file) btn.addEventListener('click', function () { file.click(); });

    if (file) {
      file.addEventListener('change', function () {
        var f = file.files && file.files[0];
        if (!f) return;
        var name = f.name;
        var ext = (name.split('.').pop() || '').toLowerCase();

        host.hidden = false;
        host.innerHTML = '<span class="file-chip"><svg width="13" height="13"><use href="#i-doc"/></svg>' +
          '<b>' + name + '</b><span style="opacity:.6">' + Math.round(f.size / 1024) + ' KB</span></span>';

        if (ext === 'txt' || ext === 'md') {
          var reader = new FileReader();
          reader.onload = function () {
            state.resume = String(reader.result || '');
            S.saveResume(state.resume);
            M.toast('简历已读入 ' + state.resume.length + ' 字');
          };
          reader.readAsText(f);
        } else {
          state.resume = '[文件] ' + name;
          M.toast('预览版只记录文件，正文解析在接入 API 版本');
        }
      });
    }
  }

  /* ---------------- flow ---------------- */
  function startReading() {
    if (state.busy) return;
    var input = $('#jdInput');
    var text = input ? input.value.trim() : '';

    if (!text) {
      if (input) {
        input.value = '岗位职责：\n1. 负责小红书、抖音等平台的内容策划与运营，独立完成选题、脚本、发布与复盘；\n2. 通过数据分析优化内容策略，对账号增长指标负责；\n3. 协同设计、开发完成活动落地。\n\n任职要求：\n1. 3 年以上内容运营经验，本科及以上学历；\n2. 具备闭环思维，抗压能力强，能适应快节奏；\n3. 对数据敏感，能通过数据驱动优化；\n4. 优秀的跨部门沟通能力。';
        var h = $('#composeHint');
        if (h) h.textContent = input.value.replace(/\s/g, '').length + ' 字';
      }
      M.toast('先用示例试一下');
    }

    state.busy = true;
    state.lastJd = text;

    var compose = $('#compose');
    var reading = $('#reading');

    compose.classList.add('is-leaving');
    setTimeout(function () {
      compose.hidden = true;
      compose.classList.remove('is-leaving');
      reading.hidden = false;

      var streamEl = $('#streamOut');
      var statusEl = $('#readingStatus');
      var pctEl = $('#readingPct');
      var rule = $('#readingRule');

      window.Mock.stream(
        function (chunk) {
          var safe = chunk.replace(/&/g, '&amp;').replace(/</g, '&lt;');
          streamEl.innerHTML = safe.replace(/\n/g, '<br>') + '<i class="stream-caret"></i>';
        },
        function (stageText, pct) {
          if (statusEl) statusEl.textContent = stageText;
          if (pctEl) pctEl.textContent = pct;
          if (rule) rule.style.width = pct + '%';
        },
        function () {
          if (streamEl) streamEl.innerHTML = streamEl.innerHTML.replace(/<i class="stream-caret"><\/i>/, '');
          setTimeout(showResult, 520);
        }
      );
    }, 340);
  }

  function showResult() {
    var screen = $('#screenInput');
    var doc = $('#screenResult');
    screen.classList.add('is-leaving');

    setTimeout(function () {
      screen.hidden = true;
      screen.classList.remove('is-leaving');
      doc.hidden = false;
      saveHistory();
      window.scrollTo({ top: 0, behavior: 'auto' });
      requestAnimationFrame(function () {
        window.Render.playResult();
      });
      state.busy = false;
    }, 400);
  }

  function resetAll() {
    var screen = $('#screenInput');
    var doc = $('#screenResult');
    doc.hidden = true;
    screen.hidden = false;

    $('#compose').hidden = false;
    $('#reading').hidden = true;
    $('#streamOut').innerHTML = '';
    $('#readingPct').textContent = '0';
    $('#readingStatus').textContent = '正在读';
    $('#readingRule').style.width = '0%';

    window.Render.reset();
    state.busy = false;

    window.scrollTo({ top: 0, behavior: M.reduce ? 'auto' : 'smooth' });
    setTimeout(function () { $('#jdInput').focus(); }, 420);
  }

  /* ---------------- settings ---------------- */
  function openSheet() {
    var cfg = S.getConfig();
    state.provider = cfg.provider || 'deepseek';
    $('#inpKey').value = cfg.apiKey || '';
    $('#inpKey').type = 'password';
    $('#btnEye').textContent = '显示';
    syncProvider();
    syncStatus(cfg.apiKey || '');
    updateModelHint();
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

  function syncStatus(key) {
    var strip = $('#statusStrip');
    var title = $('#statusTitle');
    var sub = $('#statusSub');
    if (!strip) return;
    var ready = !!(key && key.length > 8);
    strip.classList.toggle('is-ready', ready);
    if (title) title.textContent = ready ? '已接入 ' + (MODELS[state.provider] || '') : '未接入模型';
    if (sub) sub.textContent = ready ? '可以开始解读了' : '填一个 API Key 就能开始';
  }

  function updateModelHint() {
    var hint = $('#modelHint');
    if (hint) hint.textContent = MODELS[state.provider] || '—';
  }

  function initSettings() {
    $('#btnSettings').addEventListener('click', openSheet);
    $('#btnCloseSheet').addEventListener('click', closeSheet);
    $('#btnCancelCfg').addEventListener('click', closeSheet);
    $('#sheetScrim').addEventListener('click', closeSheet);

    $('#providerSeg').addEventListener('click', function (e) {
      var btn = e.target.closest('.seg__btn');
      if (!btn) return;
      state.provider = btn.dataset.v;
      syncProvider();
      updateModelHint();
      syncStatus($('#inpKey').value.trim());
    });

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
      syncStatus(this.value.trim());
    });

    $('#btnTest').addEventListener('click', function () {
      var key = $('#inpKey').value.trim();
      if (!key) { M.toast('先填 Key'); return; }
      var btn = this;
      btn.textContent = '测试中';
      setTimeout(function () {
        btn.textContent = '测试连接';
        M.toast('预览版不发真实请求');
      }, 800);
    });

    $('#btnSaveCfg').addEventListener('click', function () {
      var cfg = S.getConfig();
      cfg.provider = state.provider;
      cfg.apiKey = $('#inpKey').value.trim();
      S.saveConfig(cfg);
      closeSheet();
      M.toast('已保存到本机');
    });

    $('#btnWipe').addEventListener('click', function () {
      ['config', 'history', 'resume'].forEach(function (k) {
        try { localStorage.removeItem('jdlens.' + k); } catch (e) {}
      });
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
    var titleEl = $('#docTitle');
    var metaEl = $('.doc__meta');
    S.pushHistory({
      id: 'h' + Date.now(),
      ts: Date.now(),
      title: titleEl ? titleEl.textContent : '岗位',
      company: metaEl ? metaEl.textContent : '',
      match: 87,
      jd: (state.lastJd || '').replace(/\s+/g, ' ').slice(0, 240)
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
      return '<li class="hist__item" data-id="' + it.id + '" data-ts="' + it.ts + '">' +
        '<span class="hist__time">' + fmtTime(it.ts) + '</span>' +
        '<span class="hist__main"><b>' + esc(it.title) + '</b><span>' + esc(it.company) + '</span></span>' +
        '<span class="hist__score">' + (it.match || 0) + '</span>' +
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

  function removeHistoryItem(id) {
    S.removeHistory(id);
    renderHistory();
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
        setTimeout(function () { removeHistoryItem(id); }, 220);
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
    window.scrollTo({ top: 0, behavior: 'auto' });
    window.Render.reset();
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
    var out = [];
    out.push('# ' + ($('.doc__title') || {}).textContent);
    out.push('');
    $$('.sec').forEach(function (sec) {
      var name = $('.sec__name', sec);
      out.push('## ' + (name ? name.textContent : ''));
      var lede = $('.sec__lede', sec);
      if (lede) out.push(lede.textContent);
      $$('.row__t', sec).forEach(function (t, i) {
        var flag = $$('.row__flag', sec)[i];
        out.push('- [' + (flag ? flag.textContent : '') + '] ' + t.textContent);
      });
      $$('.jargon__row', sec).forEach(function (r) {
        out.push('- **' + $('.jargon__raw', r).textContent + '** → ' + $('.jargon__plain', r).textContent);
      });
      $$('.qa__q', sec).forEach(function (q, i) {
        out.push((i + 1) + '. ' + q.textContent);
      });
      out.push('');
    });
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
      navigator.clipboard.writeText(buildMarkdown())
        .then(function () { M.toast('全文已复制'); })
        .catch(function () { M.toast('复制失败'); });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        window.Share.close();
        closeSheet();
        closeHistory();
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
    initUpload();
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
        $('#screenInput').hidden = true;
        $('#screenResult').hidden = false;
        window.scrollTo({ top: 0 });
        window.Render.playResult();
      }, 700);
    }
    if (demo === 'share') {
      setTimeout(function () { window.Share.open(); }, 900);
    }
    if (demo === 'settings') {
      setTimeout(openSheet, 600);
    }
    if (demo === 'brand') {
      setTimeout(function () { $('#brandPop').classList.add('is-open'); }, 600);
    }
    if (demo === 'history') {
      setTimeout(function () {
        if (!S.getHistory().length) {
          S.pushHistory({ id: 'demo1', ts: Date.now() - 86400000, title: '内容运营', company: '某 MCN 机构 · 杭州 · 12–18K', match: 74, jd: '' });
          S.pushHistory({ id: 'demo2', ts: Date.now() - 7200000, title: '产品运营', company: '某内容科技公司 · 上海 · 15–20K', match: 87, jd: '' });
          S.pushHistory({ id: 'demo3', ts: Date.now() - 600000, title: '用户增长', company: '某 SaaS 公司 · 南京 · 18–25K', match: 62, jd: '' });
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