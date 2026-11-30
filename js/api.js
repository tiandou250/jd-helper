/* ============================================================
   api · OpenAI 兼容协议的浏览器直连（SSE 流式）
   实测支持直连：DeepSeek / 硅基流动 / 通义 / Kimi / OpenRouter
   也可以完全自定义 base + model
   ============================================================ */
window.API = (function () {

  // base 一律写到 /v1 为止，请求时再拼 /chat/completions
  var PROVIDERS = {
    deepseek: {
      label: 'DeepSeek',
      base: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat'
    },
    siliconflow: {
      label: '硅基流动',
      base: 'https://api.siliconflow.cn/v1',
      model: 'deepseek-ai/DeepSeek-V3'
    },
    dashscope: {
      label: '通义',
      base: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      model: 'qwen-plus'
    },
    moonshot: {
      label: 'Kimi',
      base: 'https://api.moonshot.cn/v1',
      model: 'moonshot-v1-32k'
    },
    openrouter: {
      label: 'OpenRouter',
      base: 'https://openrouter.ai/api/v1',
      model: 'deepseek/deepseek-chat'
    },
    custom: {
      label: '自定义',
      base: '',
      model: ''
    }
  };

  // 调试用：?api=http://127.0.0.1:8899 可把请求指向本地模拟服务
  var override = new URLSearchParams(location.search).get('api');

  function preset(provider) {
    return PROVIDERS[provider] || PROVIDERS.deepseek;
  }

  function baseOf(provider, cfg) {
    if (override) return override.replace(/\/+$/, '');
    if (cfg && cfg.baseUrl) return String(cfg.baseUrl).trim().replace(/\/+$/, '');
    return preset(provider).base;
  }

  function modelOf(provider, cfg) {
    if (cfg && cfg.model) return String(cfg.model).trim();
    return preset(provider).model;
  }

  function labelOf(provider) {
    return preset(provider).label;
  }

  /* 用户可能填到 /v1，也可能把整条 /chat/completions 贴进来 */
  function endpoint(provider, cfg) {
    var b = baseOf(provider, cfg);
    if (!b) throw ApiError('nourl', '先填接口地址');
    if (/\/chat\/completions$/.test(b)) return b;
    return b + '/chat/completions';
  }

  /* 密钥优先级：设置里存的 > 本地文件注入的 */
  function resolveKey(cfg) {
    var k = (cfg && cfg.apiKey) || window.__JD_KEY__ || '';
    return String(k).trim();
  }

  function ApiError(kind, message, status) {
    var e = new Error(message);
    e.kind = kind;
    e.status = status || 0;
    return e;
  }

  function friendly(status, body) {
    var b = String(body || '');
    if (status === 401 || status === 403) return ApiError('auth', 'Key 无效或已过期，换一个再试');
    if (status === 402) return ApiError('balance', '这个 Key 余额不足');
    if (status === 429) return ApiError('rate', '请求太频繁，等十几秒再试');
    if (status === 404) return ApiError('model', '地址或模型名不对，检查这两项');
    if (/insufficient|balance|quota/i.test(b)) return ApiError('balance', '这个 Key 余额不足');
    if (/context length|too long|maximum context/i.test(b)) return ApiError('long', '粘的内容太长了，删掉无关部分再试');
    if (/model.*not.*exist|invalid model|Unknown model/i.test(b)) return ApiError('model', '模型名不对，检查模型名称');
    if (status >= 500) return ApiError('server', '厂商服务端出错（' + status + '），等会儿再试');
    return ApiError('http', '请求失败（' + status + '）' + (b ? '：' + b.slice(0, 80) : ''));
  }

  /* ---------- SSE 读取 ---------- */
  async function readStream(res, onDelta) {
    var reader = res.body.getReader();
    var dec = new TextDecoder('utf-8');
    var buf = '';
    var full = '';
    var done = false;

    while (!done) {
      var chunk = await reader.read();
      if (chunk.done) break;
      buf += dec.decode(chunk.value, { stream: true });

      var cut = buf.lastIndexOf('\n');
      if (cut === -1) continue;
      var block = buf.slice(0, cut);
      buf = buf.slice(cut + 1);

      var lines = block.split('\n');
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (!line || line.charAt(0) === ':') continue;
        if (line.indexOf('data:') !== 0) continue;
        var data = line.slice(5).trim();
        if (data === '[DONE]') { done = true; break; }
        var json;
        try { json = JSON.parse(data); } catch (e) { continue; }
        if (json.error) throw ApiError('server', json.error.message || '模型返回错误');
        var ch = json.choices && json.choices[0];
        var d = ch && ch.delta;
        var txt = (d && (d.content || '')) || '';
        if (txt) {
          full += txt;
          if (onDelta) onDelta(txt, full);
        }
      }
    }
    return full;
  }

  /**
   * 流式对话
   * @param {object} o { provider, key, baseUrl, model, messages, onDelta, signal, jsonMode }
   */
  async function stream(o) {
    var provider = o.provider || 'deepseek';
    var key = o.key || resolveKey({});
    if (!key) throw ApiError('nokey', '还没填 API Key');

    var url = endpoint(provider, { baseUrl: o.baseUrl });

    var payload = {
      model: o.model || modelOf(provider),
      messages: o.messages,
      stream: true,
      temperature: 0.35,
      max_tokens: 2400
    };
    if (o.jsonMode !== false) payload.response_format = { type: 'json_object' };

    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 120000);
    if (o.signal) {
      if (o.signal.aborted) ctrl.abort();
      else o.signal.addEventListener('abort', function () { ctrl.abort(); });
    }

    async function fire(useJson) {
      var body = Object.assign({}, payload);
      if (!useJson) delete body.response_format;
      var res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + key
        },
        body: JSON.stringify(body),
        signal: ctrl.signal
      });

      if (!res.ok) {
        var txt = '';
        try { txt = await res.text(); } catch (e) {}
        // 有些厂商/模型不支持 json_object，去掉再试一次
        if (res.status === 400 && useJson && /response_format|json_object|not support/i.test(txt)) {
          return fire(false);
        }
        throw friendly(res.status, txt);
      }

      if (!res.body || !res.body.getReader) {
        var j = await res.json();
        var t = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || '';
        if (o.onDelta) o.onDelta(t, t);
        return t;
      }

      return readStream(res, o.onDelta);
    }

    try {
      return await fire(o.jsonMode !== false);
    } catch (e) {
      if (e && e.name === 'AbortError') throw ApiError('timeout', '等了太久没响应，重试一次');
      if (e && e.kind) throw e;
      throw ApiError('net', '连不上模型服务，检查网络或接口地址');
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------- 测试连接 ---------- */
  async function test(o) {
    var provider = o.provider || 'deepseek';
    if (!o.key) throw ApiError('nokey', '先填 Key');

    var url = endpoint(provider, { baseUrl: o.baseUrl });
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 25000);

    try {
      var res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + o.key
        },
        body: JSON.stringify({
          model: o.model || modelOf(provider),
          messages: [{ role: 'user', content: '回一个字：好' }],
          max_tokens: 4,
          stream: false
        }),
        signal: ctrl.signal
      });
      if (!res.ok) {
        var t = '';
        try { t = await res.text(); } catch (e) {}
        throw friendly(res.status, t);
      }
      var j = await res.json();
      return { ok: true, model: (j && j.model) || o.model || modelOf(provider) };
    } catch (e) {
      if (e && e.name === 'AbortError') throw ApiError('timeout', '超时了，地址可能不通');
      if (e && e.kind) throw e;
      throw ApiError('net', '连不上，检查网络或接口地址');
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    PROVIDERS: PROVIDERS,
    baseOf: baseOf,
    endpoint: endpoint,
    modelOf: modelOf,
    labelOf: labelOf,
    resolveKey: resolveKey,
    stream: stream,
    test: test,
    errors: { friendly: friendly }
  };
})();