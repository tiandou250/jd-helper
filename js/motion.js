/* ============================================================
   motion · 编辑排版式动效编排
   ============================================================ */
window.Motion = (function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- split text ---------- */
  function splitWords(el, opts) {
    if (!el || el.dataset.splitDone === '1') return [];
    opts = opts || {};
    var byChar = opts.byChar !== false;
    var nodes = Array.prototype.slice.call(el.childNodes);
    var frag = document.createDocumentFragment();
    var idx = 0;

    nodes.forEach(function (node) {
      if (node.nodeType === 3) {
        var text = node.textContent;
        if (!text.trim()) {
          frag.appendChild(document.createTextNode(text));
          return;
        }
        var parts = byChar ? text.split('') : text.split(/(\s+)/);
        parts.forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            frag.appendChild(document.createTextNode(part));
            return;
          }
          var span = document.createElement('span');
          span.className = 'word';
          span.style.setProperty('--i', idx++);
          span.textContent = part;
          frag.appendChild(span);
        });
      } else if (node.nodeType === 1 && node.dataset && node.dataset.splitInto) {
        // 带标记的片段：拆成逐字，每个字继承这个标记名（荧光笔用）
        var extra = node.dataset.splitInto;
        var inner = node.textContent;
        for (var c = 0; c < inner.length; c++) {
          var ch = inner.charAt(c);
          if (!ch) continue;
          var mspan = document.createElement('span');
          mspan.className = 'word ' + extra;
          mspan.style.setProperty('--i', idx++);
          mspan.textContent = ch;
          frag.appendChild(mspan);
        }
      } else if (node.nodeName === 'BR') {
        frag.appendChild(document.createElement('br'));
      } else {
        frag.appendChild(node.cloneNode(true));
      }
    });

    el.innerHTML = '';
    el.appendChild(frag);
    el.dataset.splitDone = '1';
    return el.querySelectorAll('.word');
  }

  function playWords(words, stagger) {
    if (!words || !words.length) return;
    if (reduce) {
      words.forEach(function (w) { w.classList.add('is-in'); });
      return;
    }
    words.forEach(function (w, i) {
      setTimeout(function () { w.classList.add('is-in'); }, i * (stagger || 38));
    });
  }

  /* ---------- 通用出现 ---------- */
  var io = null;

  function ensureObserver() {
    if (io) return io;
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        el.classList.add('is-in');

        // 区块被点亮时，把内部的级联组一起点亮
        if (el.classList.contains('sec')) {
          $$('.rows, .jargon, .tagline, .gaps, .qa', el).forEach(function (g) {
            g.classList.add('is-in');
          });
        }
        io.unobserve(el);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.05 });
    return io;
  }

  function observe(root) {
    root = root || document;
    var sel = '[data-reveal], [data-sec]';
    var items = $$(sel, root).filter(function (el) {
      return !el.classList.contains('is-in') && !el.dataset.observed;
    });
    items.forEach(function (el, i) {
      el.dataset.observed = '1';
      if (reduce) {
        el.classList.add('is-in');
        $$('.rows, .jargon, .tagline, .gaps, .qa', el).forEach(function (g) {
          g.classList.add('is-in');
        });
        return;
      }
      var rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.92 && rect.bottom > 0) {
        requestAnimationFrame(function () {
          el.classList.add('is-in');
          $$('.rows, .jargon, .tagline, .gaps, .qa', el).forEach(function (g) {
            g.classList.add('is-in');
          });
        });
        return;
      }
      ensureObserver().observe(el);
    });
  }

  /* 给级联项写入 --i */
  function indexCascades(root) {
    root = root || document;
    ['.rows', '.jargon', '.tagline', '.gaps', '.qa'].forEach(function (sel) {
      var host = $(sel, root);
      if (!host) return;
      var kids = host.children;
      for (var i = 0; i < kids.length; i++) {
        kids[i].style.setProperty('--i', i);
      }
    });
  }

  /* ---------- count up ---------- */
  function countUp(el, target, duration) {
    if (!el) return;
    duration = duration || 1400;
    if (reduce) {
      el.textContent = target;
      return;
    }
    var start = performance.now();
    function frame(now) {
      var p = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - p, 4);
      el.textContent = Math.round(target * eased);
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- magnetic ---------- */
  function initMagnetic() {
    if (reduce) return;
    $$('.magnetic').forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var dx = (e.clientX - r.left - r.width / 2) * 0.14;
        var dy = (e.clientY - r.top - r.height / 2) * 0.22;
        el.classList.add('is-pulling');
        el.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0)';
      });
      el.addEventListener('pointerleave', function () {
        el.classList.remove('is-pulling');
        el.style.transform = '';
      });
    });
  }

  /* ---------- scroll chrome ---------- */
  function initScrollChrome() {
    var bar = $('#topbar');
    var prog = $('#docProgress');
    var fill = prog ? prog.querySelector('span') : null;
    var ticking = false;

    function onScroll() {
      var y = window.scrollY;
      if (bar) bar.classList.toggle('is-scrolled', y > 8);

      if (prog && fill) {
        var doc = $('#screenResult');
        var visible = doc && !doc.hidden;
        prog.classList.toggle('is-on', visible);

        if (visible) {
          var rect = doc.getBoundingClientRect();
          var total = rect.height - window.innerHeight;
          var passed = Math.min(Math.max(-rect.top, 0), Math.max(total, 1));
          var p = total > 0 ? passed / total : 0;
          fill.style.height = (p * 100).toFixed(1) + '%';
        }
      }
      ticking = false;
    }

    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(onScroll);
      }
    }, { passive: true });

    onScroll();
    window.__scrollChrome = onScroll;
    return onScroll;
  }

  /* ---------- ripple ---------- */
  function initRipple() {
    document.addEventListener('pointerdown', function (e) {
      var host = e.target.closest('.pill-btn, .icon-btn, .txt-btn');
      if (!host || reduce) return;
      var r = host.getBoundingClientRect();
      var size = Math.max(r.width, r.height);
      var span = document.createElement('span');
      span.className = 'ripple';
      span.style.width = span.style.height = size + 'px';
      span.style.left = (e.clientX - r.left - size / 2) + 'px';
      span.style.top = (e.clientY - r.top - size / 2) + 'px';
      host.appendChild(span);
      setTimeout(function () { span.remove(); }, 660);
    });
  }

  /* ---------- toast ---------- */
  function toast(msg, ms) {
    var host = $('#toastHost');
    if (!host) return;
    var el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = '<svg width="15" height="15" style="flex-shrink:0"><use href="#i-check"/></svg><span>' + msg + '</span>';
    host.appendChild(el);
    setTimeout(function () {
      el.classList.add('is-out');
      setTimeout(function () { el.remove(); }, 320);
    }, ms || 2100);
  }

  return {
    reduce: reduce,
    splitWords: splitWords,
    playWords: playWords,
    observe: observe,
    indexCascades: indexCascades,
    countUp: countUp,
    initMagnetic: initMagnetic,
    initScrollChrome: initScrollChrome,
    initRipple: initRipple,
    toast: toast
  };
})();
