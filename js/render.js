/* ============================================================
   render · 把解读数据填进页面，并编排入场
   ============================================================ */
window.Render = (function () {
  var M = window.Motion;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var SEGS = 20;
  var data = null;
  var MATCH = 0;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* 把 plain 里的 em 包成 <em>，em 必须是子串（已在上游校验） */
  function emphasize(plain, em) {
    var p = String(plain || '');
    if (!em) return esc(p);
    var i = p.indexOf(em);
    if (i < 0) return esc(p);
    return esc(p.slice(0, i)) + '<em>' + esc(em) + '</em>' + esc(p.slice(i + em.length));
  }

  /* 一句话真相：把 highlight 放进一个会被逐字拆开的容器，让荧光笔逐字扫过 */
  function fillTruth(truth, hi) {
    var el = $('#truthText');
    if (!el) return;
    var t = String(truth || '');
    var i = hi ? t.indexOf(hi) : -1;
    if (i < 0) {
      el.textContent = t;
      return;
    }
    el.innerHTML =
      esc(t.slice(0, i)) +
      '<span class="markslot" data-split-into="marker">' + esc(hi) + '</span>' +
      esc(t.slice(i + hi.length));
  }

  function fillTags(tags) {
    var host = $('#truthTags');
    if (!host) return;
    if (!tags || !tags.length) { host.hidden = true; return; }
    host.hidden = false;
    host.innerHTML = tags.map(function (t) {
      return '<span class="tag' + (t.w ? ' tag--warn' : '') + '"><i></i>' + esc(t.t) + '</span>';
    }).join('');
  }

  function fillGates(gates) {
    var ul = $('#gateList');
    if (!ul) return;
    ul.innerHTML = (gates || []).map(function (g) {
      var hard = g.flag === 'block';
      return '<li class="row" data-row>' +
        '<div class="row__main">' +
        '<div class="row__t">' + esc(g.t) + '</div>' +
        (g.n ? '<div class="row__n">' + esc(g.n) + '</div>' : '') +
        '</div>' +
        '<span class="row__flag ' + (hard ? 'row__flag--hard' : 'row__flag--soft') + '">' +
        (hard ? '卡死' : '可谈') + '</span>' +
        '</li>';
    }).join('');
  }

  function fillJargon(list) {
    var host = $('#jargonList');
    if (!host) return;
    host.innerHTML = (list || []).map(function (j) {
      return '<div class="jargon__row" data-jargon>' +
        '<div class="jargon__raw">' + esc(j.raw) + '</div>' +
        '<div class="jargon__plain">' + emphasize(j.plain, j.em) + '</div>' +
        '</div>';
    }).join('');
  }

  function fillGaps(gaps) {
    var ul = $('#gapList');
    if (!ul) return;
    ul.innerHTML = (gaps || []).map(function (g) {
      return '<li class="gap' + (g.ok ? ' is-can' : '') + '" data-gap>' +
        '<span class="gap__mark"><svg><use href="#i-check"/></svg></span>' +
        esc(g.t) +
        '<span class="gap__tag">' + esc(g.tag) + '</span>' +
        '</li>';
    }).join('');
  }

  function fillInterview(list) {
    var ul = $('#qaList');
    if (!ul) return;
    ul.innerHTML = (list || []).map(function (q, i) {
      return '<li class="qa__item">' +
        '<button class="qa__btn">' +
        '<span class="qa__idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>' +
        '<span class="qa__q">' + esc(q.q) + '</span>' +
        '<svg class="qa__chev"><use href="#i-chevron"/></svg>' +
        '</button>' +
        '<div class="qa__panel"><div><p class="qa__a">' + esc(q.a) + '</p></div></div>' +
        '</li>';
    }).join('');
  }

  function renumber() {
    var vis = $$('.sec').filter(function (s) { return !s.hidden; });
    vis.forEach(function (s, i) {
      var n = $('.sec__num', s);
      var idx = i + 1;
      if (n) n.textContent = (idx < 10 ? '0' : '') + idx;
    });
  }

  /* ---------- 填充 ---------- */
  function fill(d) {
    data = d;
    MATCH = d && d.match ? d.match.score : 0;

    var title = $('#docTitle');
    if (title) {
      delete title.dataset.splitDone;
      title.textContent = d.role || '岗位';
    }
    var meta = $('.doc__meta');
    if (meta) {
      meta.textContent = d.company || '';
      meta.hidden = !d.company;
    }

    fillTruth(d.truth, d.highlight);
    fillTags(d.tags);
    fillGates(d.gates);
    fillJargon(d.jargon);
    fillInterview(d.interview);

    var matchSec = $('#b-match');
    if (d.match) {
      if (matchSec) matchSec.hidden = false;
      var num = $('#matchNum');
      if (num) num.textContent = '0';
      var v = $('#b-match .score__verdict');
      if (v) v.textContent = d.match.verdict || '';
      var note = $('#b-match .score__note');
      if (note) note.textContent = d.match.note || '';
      fillGaps(d.match.gaps);
    } else {
      if (matchSec) matchSec.hidden = true;
    }

    renumber();
    buildBar();
  }

  /* ---------- 匹配度刻度条 ---------- */
  function buildBar() {
    var bar = $('#scoreBar');
    if (!bar) return;
    bar.innerHTML = '';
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
    Array.prototype.forEach.call(bar.children, function (el, i) {
      if (i < lit) setTimeout(function () { el.classList.add('on'); }, i * 42);
    });
  }

  function playScore() {
    var block = $('#b-match');
    var num = $('#matchNum');
    if (!block || block.hidden || !num || block.dataset.done === '1') return;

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
      Array.prototype.forEach.call($('#scoreBar').children, function (i) { i.classList.add('on'); });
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
    qa.addEventListener('click', function (e) {
      var btn = e.target.closest('.qa__btn');
      if (!btn) return;
      var item = btn.closest('.qa__item');
      var open = item.classList.contains('is-open');
      $$('.qa__item', qa).forEach(function (it) { it.classList.remove('is-open'); });
      if (!open) item.classList.add('is-open');
    });
  }

  /* 荧光笔逐字扫过 */
  function sweepMarker(instant) {
    var chars = $$('.word.marker');
    if (!chars.length) return;
    if (instant) { chars.forEach(function (c) { c.classList.add('is-on'); }); return; }
    chars.forEach(function (c, i) {
      setTimeout(function () { c.classList.add('is-on'); }, i * 34);
    });
  }

  function playResult() {
    var isStatic = document.documentElement.classList.contains('is-static');

    var title = $('#docTitle');
    if (title) {
      var words = M.splitWords(title, { byChar: true });
      M.playWords(words, 46);
    }

    // 一句话真相逐字浮现（静态模式下也要拆，否则荧光笔无处可落）
    var truth = $('#truthText');
    if (truth) {
      var tw = M.splitWords(truth, { byChar: true });
      if (!isStatic) M.playWords(tw, 16);
    }

    M.indexCascades(document);

    if (isStatic) {
      $$('[data-reveal], [data-sec]').forEach(function (el) { el.classList.add('is-in'); });
      $$('.rows, .jargon, .tagline, .gaps, .qa').forEach(function (g) { g.classList.add('is-in'); });
      $$('.word').forEach(function (w) { w.classList.add('is-in'); });
      sweepMarker(true);
      var n0 = $('#matchNum');
      if (n0) n0.textContent = MATCH;
      Array.prototype.forEach.call($('#scoreBar').children, function (i) { i.classList.add('on'); });
      $$('#gapList [data-gap].is-can').forEach(function (g) { g.classList.add('is-on'); });
      var first = $('#qaList .qa__item');
      if (first) first.classList.add('is-open');
      bindQa();
      if (window.__scrollChrome) window.__scrollChrome();
      return;
    }

    M.observe(document);

    // 文字落定之后再涂荧光笔，这一秒是停留点
    setTimeout(function () { sweepMarker(false); }, 1250);

    playScore();
    bindQa();

    if (window.__scrollChrome) window.__scrollChrome();
  }

  function reset() {
    data = null;
    MATCH = 0;

    $$('.word').forEach(function (w) { w.classList.remove('is-in'); });
    $$('[data-reveal], [data-sec]').forEach(function (el) {
      el.classList.remove('is-in');
      delete el.dataset.observed;
    });
    $$('.rows, .jargon, .tagline, .gaps, .qa').forEach(function (g) { g.classList.remove('is-in'); });
    $$('[data-gap]').forEach(function (g) { g.classList.remove('is-on'); });

    ['#gateList', '#jargonList', '#gapList', '#qaList', '#truthTags'].forEach(function (s) {
      var el = $(s);
      if (el) el.innerHTML = '';
    });

    var title = $('#docTitle');
    if (title) { delete title.dataset.splitDone; title.textContent = ''; }
    var truth = $('#truthText');
    if (truth) { delete truth.dataset.splitDone; truth.textContent = ''; }

    var n = $('#matchNum');
    if (n) n.textContent = '0';
    var bar = $('#scoreBar');
    if (bar) bar.innerHTML = '';
    var m = $('#b-match');
    if (m) { delete m.dataset.done; m.hidden = false; }
    var qa = $('#qaList');
    if (qa) {
      $$('.qa__item', qa).forEach(function (it) { it.classList.remove('is-open'); });
      delete qa.dataset.bound;
    }
    var ver = $('#b-match .score__verdict');
    if (ver) ver.textContent = '';
    var note = $('#b-match .score__note');
    if (note) note.textContent = '';
  }

  function getData() { return data; }

  return { fill: fill, playResult: playResult, reset: reset, getData: getData, esc: esc };
})();