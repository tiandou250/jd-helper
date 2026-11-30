/* ============================================================
   parts · 边流边猜：在 JSON 还没闭合时就已能读出结构
   纯函数，不碰 DOM，可单独测试
   ============================================================ */
window.Parts = (function () {

  /* 读一个字符串字段的当前值（可能尚未闭合） */
  function str(buf, key) {
    var k = '"' + key + '"';
    var i = buf.indexOf(k);
    if (i < 0) return null;
    var c = buf.indexOf(':', i + k.length);
    if (c < 0) return { text: '', done: false };

    var q = -1;
    for (var p = c + 1; p < buf.length; p++) {
      var ch0 = buf[p];
      if (ch0 === ' ' || ch0 === '\n' || ch0 === '\t' || ch0 === '\r') continue;
      if (ch0 === '"') { q = p; break; }
      return { text: '', done: false }; // 不是字符串
    }
    if (q < 0) return { text: '', done: false };

    var out = '';
    for (var p2 = q + 1; p2 < buf.length; p2++) {
      var ch = buf[p2];
      if (ch === '\\') {
        var nx = buf[p2 + 1];
        if (nx === undefined) return { text: out, done: false };
        if (nx === 'u') {
          var hex = buf.substr(p2 + 2, 4);
          if (hex.length < 4) return { text: out, done: false };
          out += String.fromCharCode(parseInt(hex, 16) || 0);
          p2 += 5;
          continue;
        }
        var map = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '"': '"', '\\': '\\', '/': '/' };
        out += (map[nx] !== undefined ? map[nx] : nx);
        p2 += 1;
        continue;
      }
      if (ch === '"') return { text: out, done: true };
      out += ch;
    }
    return { text: out, done: false };
  }

  /* 数字字段 */
  function num(buf, key) {
    var k = '"' + key + '"';
    var i = buf.indexOf(k);
    if (i < 0) return null;
    var c = buf.indexOf(':', i + k.length);
    if (c < 0) return null;
    var m = buf.slice(c + 1, c + 8).match(/-?\d{1,3}/);
    return m ? parseInt(m[0], 10) : null;
  }

  /* 顶层数组里已经写了几个对象 / 闭合了几个 */
  function list(buf, key) {
    var k = '"' + key + '"';
    var i = buf.indexOf(k);
    if (i < 0) return { started: 0, done: 0, closed: false };
    var open = buf.indexOf('[', i);
    if (open < 0) return { started: 0, done: 0, closed: false };

    var depth = 0, start = 0, fin = 0;
    var inStr = false, esc = false, closed = false;

    for (var p = open; p < buf.length; p++) {
      var ch = buf[p];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '[') { depth++; continue; }
      if (ch === '{') { depth++; if (depth === 2) start++; continue; }
      if (ch === '}') { if (depth === 2) fin++; depth--; continue; }
      if (ch === ']') { depth--; if (depth === 0) { closed = true; break; } }
    }
    return { started: start, done: fin, closed: closed };
  }

  function has(buf, key) {
    return buf.indexOf('"' + key + '"') >= 0;
  }

  /* ---------- 容错解析 ---------- */
  function repair(s) {
    var inStr = false, esc = false, stack = [];
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === '{') stack.push('}');
      else if (ch === '[') stack.push(']');
      else if (ch === '}' || ch === ']') stack.pop();
    }
    var out = s;
    if (inStr) out += '"';
    // 依次剥掉「悬空的部分」：尾逗号 → 只有键没值 → 只有半个键
    out = out.replace(/,\s*$/, '');
    out = out.replace(/,\s*"[^"]*"\s*:\s*$/, '');
    out = out.replace(/,\s*"[^"]*"\s*$/, '');
    out = out.replace(/\{\s*"[^"]*"\s*:\s*$/, '{');
    out = out.replace(/\{\s*"[^"]*"\s*$/, '{');
    out = out.replace(/"([^"]*)"\s*:\s*$/, '"$1":null');
    // 半截字面量：true / false / null 被切断
    out = out.replace(/("(?:[^"]*)")\s*:\s*[A-Za-z]+$/, '$1:null');
    out = out.replace(/("(?:[^"]*)")\s*:\s*-?$/, '$1:null');
    while (stack.length) out += stack.pop();
    return out;
  }

  function parse(text) {
    var t = String(text || '').trim();
    if (!t) throw new Error('empty');
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();

    try { return JSON.parse(t); } catch (e) {}

    var a = t.indexOf('{');
    var b = t.lastIndexOf('}');
    if (a >= 0 && b > a) {
      try { return JSON.parse(t.slice(a, b + 1)); } catch (e2) {}
    }
    try { return JSON.parse(repair(t)); } catch (e3) {}
    if (a >= 0) {
      try { return JSON.parse(repair(t.slice(a))); } catch (e4) {}
    }
    throw new Error('bad-json');
  }

  /* ---------- 归一化：把模型的输出变成 UI 能直接用的形状 ---------- */
  function txt(v, max) {
    return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 600);
  }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function obj(v) { return v && typeof v === 'object' ? v : null; }

  function normalize(raw) {
    var d = obj(raw) || {};

    var truth = txt(d.truth, 240);
    var hi = txt(d.highlight, 40);
    if (!hi || truth.indexOf(hi) === -1) {
      // 高亮不是子串就退化成「不说话」，绝不画出错位的标记
      hi = '';
      if (truth.length > 24) {
        var cut = truth.slice(8, 8 + 10);
        if (cut && truth.indexOf(cut) > -1) hi = cut;
      }
    }

    var tags = arr(d.tags).map(function (t) {
      if (typeof t === 'string') return { t: txt(t, 8), w: false };
      return { t: txt(t && t.t, 8), w: !!(t && t.w) };
    }).filter(function (t) { return t.t; }).slice(0, 5);

    var gates = arr(d.gates).map(function (g) {
      g = g || {};
      var flag = String(g.flag || '').toLowerCase() === 'block' ? 'block' : 'ok';
      return { t: txt(g.t, 40), n: txt(g.n, 120), flag: flag };
    }).filter(function (g) { return g.t; });

    var blocks = 0;
    gates.forEach(function (g) {
      if (g.flag === 'block') {
        blocks++;
        if (blocks > 3) g.flag = 'ok';
      }
    });
    gates = gates.slice(0, 6);

    var jargon = arr(d.jargon).map(function (j) {
      j = j || {};
      var plain = txt(j.plain, 200);
      var em = txt(j.em, 20);
      if (!em || plain.indexOf(em) === -1) em = '';
      return { raw: txt(j.raw, 40), plain: plain, em: em };
    }).filter(function (j) { return j.raw && j.plain; }).slice(0, 6);

    var interview = arr(d.interview).map(function (q, i) {
      q = q || {};
      return { q: txt(q.q, 60), a: txt(q.a, 300), hot: i === 0 ? true : !!q.hot };
    }).filter(function (q) { return q.q; }).slice(0, 5);
    if (interview.length) interview[0].hot = true;

    var out = {
      role: txt(d.role, 20) || '岗位',
      company: txt(d.company, 60),
      truth: truth,
      highlight: hi,
      tags: tags,
      gates: gates,
      jargon: jargon,
      interview: interview,
      match: null
    };

    var m = obj(d.match);
    if (m) {
      var score = parseInt(m.score, 10);
      if (isNaN(score)) score = null;
      if (score !== null) score = Math.max(0, Math.min(100, score));
      var gaps = arr(m.gaps).map(function (g) {
        g = g || {};
        return { t: txt(g.t, 40), tag: txt(g.tag, 8) || '可包装', ok: !!g.ok };
      }).filter(function (g) { return g.t; }).slice(0, 6);

      var note = txt(m.note, 200);
      var verdict = txt(m.verdict, 20);
      if (score !== null) {
        out.match = {
          score: score,
          verdict: verdict || (score >= 75 ? '值得投' : score >= 55 ? '差一口气' : '门槛没过'),
          note: note,
          gaps: gaps
        };
      }
    }

    return out;
  }

  return {
    str: str,
    num: num,
    list: list,
    has: has,
    parse: parse,
    repair: repair,
    normalize: normalize
  };
})();