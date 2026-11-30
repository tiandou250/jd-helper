/* ============================================================
   mock · demo data + fake streaming (preview build)
   ============================================================ */
window.Mock = (function () {
  var SAMPLE_JDS = [
    '例如：3 年内容运营经验，具备闭环思维，对数据敏感……',
    '例如：独立负责小红书账号从 0 到 3 万粉，能自己看数据……',
    '例如：抗压能力强，能适应快节奏，接受弹性工作……'
  ];

  var STAGES = [
    { at: 0.0, text: '正在读这份 JD' },
    { at: 0.18, text: '正在找出真正卡人的条件' },
    { at: 0.38, text: '正在翻译黑话' },
    { at: 0.58, text: '正在推测面试会怎么问' },
    { at: 0.78, text: '正在对照你的简历' },
    { at: 0.94, text: '正在收尾' }
  ];

  var STREAM_LINES = [
    '这份 JD 写了 9 条要求，但真正卡人的只有两条：3 年经验和本科学历。',
    '剩下 7 条里有 4 条是黑话，说了等于没说——比如"闭环思维"，实际意思是"没人带你，自己跑完"。',
    '值得注意的是它反复提"独立"和"自己"，说明这个岗位没人给你排期，团队可能很薄。'
  ];

  function stream(onChunk, onStage, onDone) {
    var full = STREAM_LINES.join('\n');
    var i = 0;
    var stageIdx = -1;
    var total = full.length;

    var timer = setInterval(function () {
      var step = 1 + Math.floor(Math.random() * 3);
      i = Math.min(total, i + step);
      var ratio = i / total;

      if (onStage) {
        var next = -1;
        for (var s = 0; s < STAGES.length; s++) {
          if (ratio >= STAGES[s].at) next = s;
        }
        if (next !== stageIdx) {
          stageIdx = next;
          onStage(STAGES[next].text, Math.round(ratio * 100));
        }
      }

      if (onChunk) onChunk(full.slice(0, i));

      if (i >= total) {
        clearInterval(timer);
        setTimeout(function () {
          if (onDone) onDone(full);
        }, 480);
      }
    }, 26);

    return function cancel() {
      clearInterval(timer);
    };
  }

  return {
    SAMPLE_JDS: SAMPLE_JDS,
    STAGES: STAGES,
    stream: stream
  };
})();
