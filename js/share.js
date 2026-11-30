/* ============================================================
   share · canvas-rendered share card (1080 x 1440)
   ============================================================ */
window.Share = (function () {
  var W = 1080;
  var H = 1440;
  var PAD = 84;

  var C = {
    bg1: '#0F3B3D',
    bg2: '#134A4C',
    ink: '#F2FBFA',
    soft: '#CFEAEA',
    dim: '#8FC0C0',
    faint: '#9BC6C6',
    raw: '#A9D2D2',
    accent: '#9DE9EC',
    line: 'rgba(255,255,255,0.13)'
  };

  var FONT = '"PingFang SC","Hiragino Sans GB","Noto Sans SC","Microsoft YaHei",sans-serif';
  var MONO = '"Roboto Mono",ui-monospace,"SF Mono",Consolas,monospace';

  // punctuation that must never start a line
  var NO_START = '，。、；：？！）》」』%"';

  function wrap(ctx, text, maxWidth) {
    var lines = [];
    var line = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      var test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line) {
        // pull the previous char down if the next one is punctuation
        if (NO_START.indexOf(ch) > -1 && line.length > 1) {
          lines.push(line + ch);
          line = '';
        } else {
          lines.push(line);
          line = ch;
        }
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function draw(data) {
    var canvas = document.getElementById('shareCanvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');

    // background
    var g = ctx.createLinearGradient(0, 0, W * 0.9, H);
    g.addColorStop(0, C.bg1);
    g.addColorStop(1, C.bg2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // concentric arcs, top right
    ctx.save();
    ctx.strokeStyle = 'rgba(157,233,236,0.10)';
    ctx.lineWidth = 1.5;
    for (var r = 0; r < 5; r++) {
      ctx.beginPath();
      ctx.arc(W - 30, -40, 240 + r * 86, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // dot texture
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (var yy = 0; yy < H; yy += 36) {
      for (var xx = 0; xx < W; xx += 36) {
        ctx.fillRect(xx, yy, 1.6, 1.6);
      }
    }

    ctx.textBaseline = 'alphabetic';

    /* ---------- brand ---------- */
    var ty = 100;
    ctx.fillStyle = C.accent;
    roundRect(ctx, PAD, ty, 58, 58, 15);
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = C.bg1;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(PAD + 25, ty + 24, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(PAD + 33, ty + 32);
    ctx.lineTo(PAD + 42, ty + 41);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = C.ink;
    ctx.font = '500 30px ' + FONT;
    ctx.fillText('岗位透镜', PAD + 74, ty + 26);

    ctx.fillStyle = C.faint;
    ctx.font = '400 15px ' + MONO;
    ctx.fillText('J D   L E N S', PAD + 74, ty + 50);

    ctx.textAlign = 'right';
    ctx.fillStyle = C.faint;
    ctx.font = '400 19px ' + MONO;
    ctx.fillText(data.date || '', W - PAD, ty + 36);
    ctx.textAlign = 'left';

    line(ctx, 200);

    /* ---------- role ---------- */
    ctx.fillStyle = C.ink;
    ctx.font = '500 38px ' + FONT;
    ctx.fillText(data.role || '', PAD, 258);

    ctx.fillStyle = C.faint;
    ctx.font = '400 23px ' + FONT;
    ctx.fillText(data.company || '', PAD, 298);

    line(ctx, 356);

    /* ---------- headline truth ---------- */
    var y = 382;
    ctx.fillStyle = C.accent;
    ctx.font = '500 19px ' + MONO;
    ctx.fillText('\u4e00 \u53e5 \u8bdd \u771f \u76f8', PAD, y);

    y = 466;
    ctx.fillStyle = C.ink;
    ctx.font = '500 50px ' + FONT;
    var truthLines = wrap(ctx, data.truth || '', W - PAD * 2).slice(0, 4);
    truthLines.forEach(function (ln) {
      ctx.fillText(ln, PAD, y);
      y += 70;
    });

    line(ctx, 724);

    /* ---------- jargon ---------- */
    y = 762;
    ctx.fillStyle = C.accent;
    ctx.font = '500 19px ' + MONO;
    ctx.fillText('\u9ed1 \u8bdd \u7ffb \u8bd1', PAD, y);

    y = 824;
    (data.jargon || []).slice(0, 3).forEach(function (item) {
      ctx.fillStyle = C.raw;
      ctx.font = '400 28px ' + FONT;
      ctx.fillText(item.raw, PAD, y);
      var rw = ctx.measureText(item.raw).width;
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.fillRect(PAD, y - 9, rw, 1.6);

      y += 44;
      ctx.fillStyle = C.soft;
      ctx.font = '400 35px ' + FONT;
      var plainLines = wrap(ctx, item.plain, W - PAD * 2).slice(0, 2);
      plainLines.forEach(function (ln) {
        ctx.fillText(ln, PAD, y);
        y += 48;
      });
      y += 30;
    });

    line(ctx, 1200);

    /* ---------- match ---------- */
    var my = 1254;
    ctx.fillStyle = C.ink;
    ctx.font = '500 38px ' + FONT;
    ctx.fillText(data.verdict || '', PAD, my);

    ctx.fillStyle = C.soft;
    ctx.font = '400 26px ' + FONT;
    var noteLines = wrap(ctx, data.note || '', W - PAD * 2 - 190).slice(0, 2);
    var ny = my + 46;
    noteLines.forEach(function (ln) {
      ctx.fillText(ln, PAD, ny);
      ny += 36;
    });

    var ringCx = W - PAD - 56;
    var ringCy = my + 16;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, 52, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = C.accent;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, 52, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * (data.match || 0)) / 100);
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = C.ink;
    ctx.font = '500 38px ' + FONT;
    ctx.fillText(String(data.match || 0), ringCx, ringCy + 8);
    ctx.fillStyle = C.faint;
    ctx.font = '400 12px ' + MONO;
    ctx.fillText('MATCH', ringCx, ringCy + 28);
    ctx.textAlign = 'left';

    /* ---------- footer ---------- */
    ctx.fillStyle = 'rgba(255,255,255,0.26)';
    ctx.font = '400 19px ' + MONO;
    ctx.fillText('J D   L E N S   ·  不 是 求 职 建 议 ， 是 求 职 判 断', PAD, H - 70);
  }

  function line(ctx, y) {
    ctx.fillStyle = C.line;
    ctx.fillRect(PAD, y, W - PAD * 2, 1);
  }

  function roundRect(ctx, x, y, w, h, r) {
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function getData() {
    return {
      date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
      role: '产品运营',
      company: '某内容科技公司 · 上海 · 15–20K',
      truth: '这家公司要的不是执行型运营，是能从选题一路做到复盘、自己看数据自己调策略的人。',
      jargon: [
        { raw: '具备闭环思维', plain: '从策划到复盘你自己一个人跑完，别等人推。' },
        { raw: '对数据敏感', plain: '每天自己拉数据看，发现异常能说出为什么。' },
        { raw: '抗压能力强', plain: '大概率要加班，而且没人给你标准答案。' }
      ],
      match: 87,
      verdict: '差一口气，值得投',
      note: '硬门槛都过了，差的是独立背指标这一条。'
    };
  }

  function open() {
    draw(getData());
    var layer = document.getElementById('shareLayer');
    if (layer) layer.classList.add('is-open');
    document.body.classList.add('is-locked');
  }

  function close() {
    var layer = document.getElementById('shareLayer');
    if (layer) layer.classList.remove('is-open');
    document.body.classList.remove('is-locked');
  }

  function toBlob() {
    return new Promise(function (resolve) {
      var canvas = document.getElementById('shareCanvas');
      if (!canvas) return resolve(null);
      canvas.toBlob(function (b) { resolve(b); }, 'image/png', 1);
    });
  }

  function download() {
    return toBlob().then(function (blob) {
      if (!blob) return;
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'jd-lens-' + Date.now() + '.png';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    });
  }

  function copy() {
    return toBlob().then(function (blob) {
      if (!blob) throw new Error('no blob');
      if (!navigator.clipboard || !window.ClipboardItem) {
        throw new Error('unsupported');
      }
      return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    });
  }

  return { draw: draw, open: open, close: close, download: download, copy: copy };
})();
