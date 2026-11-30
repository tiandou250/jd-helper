/* ============================================================
   render · 结果页编排
   ============================================================ */
window.Render = (function () {
  var M = window.Motion;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var MATCH = 87;

  function wrapMarker() {
    var el = $('#truthText');
    if (!el || el.dataset.marked === '1') return;
    var key = '自己看数据自己调策略';
    if (el.textContent.indexOf(key) === -1) return;
    el.innerHTML = el.textContent.replace(key, '<span class="marker">' + key + '</span>');
    el.dataset.marked = '1';
  }

  var SEGS = 20;

  function buildBar() {
    var bar = $('#scoreBar');
    if (!bar || bar.children.length) return;
    for (var i = 0; i < SEGS; i++) {
      var seg = document.createElement('i');
      seg.style.setProperty('--i', i);
      bar.appendChild(seg);
    }
  }

  function lightBar() {
    var bar = $('#scoreBar');
    if (!bar) return;
    var lit = Math.round((MATCH / 100) * SEGS);
    var kids = bar.children;
    for (var i = 0; i < kids.length; i++) {
      if (i < lit) {
        (function (el, idx) {
          setTimeout(function () { el.classList.add('on'); }, idx * 42);
        })(kids[i], i);
      }
    }
  }

  function playScore() {
    var block = $('#b-match');
    var num = $('#matchNum');
    if (!block || !num || block.dataset.done === '1') return;
    buildBar();

    var run = function () {
      block.dataset.done = '1';
      M.countUp(num, MATCH, 1450);
      lightBar();
      $$('#gapList [data-gap]').forEach(function (g, i) {
        setTimeout(function () {
          if (g.classList.contains('is-can')) g.classList.add('is-on');
        }, 240 + i * 190);
      });
    };

    if (M.reduce) {
      num.textContent = MATCH;
      var bar = $('#scoreBar');
      if (bar) Array.prototype.forEach.call(bar.children, function (i) { i.classList.add('on'); });
      block.dataset.done = '1';
      return;
    }

    var ob = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        run();
        ob.disconnect();
      });
    }, { threshold: 0.35 });
    ob.observe(block);
  }

  function bindQa() {
    var qa = $('#qaList');
    if (!qa || qa.dataset.bound === '1') return;
    qa.dataset.bound = '1';
    $$('.qa__btn', qa).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var item = btn.closest('.qa__item');
        var open = item.classList.contains('is-open');
        $$('.qa__item', qa).forEach(function (it) { it.classList.remove('is-open'); });
        if (!open) item.classList.add('is-open');
      });
    });
  }

  function playResult() {
    var isStatic = document.documentElement.classList.contains('is-static');

    // 标题逐字
    var title = $('#docTitle');
    if (title) {
      var words = M.splitWords(title, { byChar: true });
      M.playWords(words, 46);
    }

    wrapMarker();
    M.indexCascades(document);

    if (isStatic) {
      $$('[data-reveal], [data-sec]').forEach(function (el) { el.classList.add('is-in'); });
      $$('.rows, .jargon, .tagline, .gaps, .qa').forEach(function (g) { g.classList.add('is-in'); });
      $$('.word').forEach(function (w) { w.classList.add('is-in'); });
      var mk0 = $('.marker');
      if (mk0) mk0.classList.add('is-on');
      var n0 = $('#matchNum');
      if (n0) n0.textContent = MATCH;
      buildBar();
      var b0 = $('#scoreBar');
      if (b0) Array.prototype.forEach.call(b0.children, function (i) { i.classList.add('on'); });
      $$('#gapList [data-gap].is-can').forEach(function (g) { g.classList.add('is-on'); });
      var first = $('#qaList .qa__item');
      if (first) first.classList.add('is-open');
      bindQa();
      if (window.__scrollChrome) window.__scrollChrome();
      return;
    }

    M.observe(document);

    // 一句话真相的高亮在后文落定后再涂
    setTimeout(function () {
      var mk = $('.marker');
      if (mk) mk.classList.add('is-on');
    }, 1250);

    playScore();
    bindQa();

    if (window.__scrollChrome) window.__scrollChrome();
  }

  function reset() {
    $$('.word').forEach(function (w) { w.classList.remove('is-in'); });
    $$('[data-reveal], [data-sec]').forEach(function (el) {
      el.classList.remove('is-in');
      delete el.dataset.observed;
    });
    $$('.rows, .jargon, .tagline, .gaps, .qa').forEach(function (g) { g.classList.remove('is-in'); });
    $$('[data-gap]').forEach(function (g) { g.classList.remove('is-on'); });
    var mk = $('.marker');
    if (mk) mk.classList.remove('is-on');
    var n = $('#matchNum');
    if (n) n.textContent = '0';
    var b = $('#scoreBar');
    if (b) Array.prototype.forEach.call(b.children, function (i) { i.classList.remove('on'); });
    var m = $('#b-match');
    if (m) delete m.dataset.done;
    var qa = $('#qaList');
    if (qa) $$('.qa__item', qa).forEach(function (it) { it.classList.remove('is-open'); });
    var title = $('#docTitle');
    if (title) { delete title.dataset.splitDone; title.textContent = '产品运营'; }
    var truth = $('#truthText');
    if (truth && truth.dataset.marked === '1') {
      truth.textContent = truth.textContent;
      delete truth.dataset.marked;
    }
  }

  return { playResult: playResult, reset: reset };
})();
