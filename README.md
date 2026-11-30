# 岗位透镜

把岗位描述粘进来，翻译成人话，看差距，猜面试。单页纯静态，零后端。

**线上**：<https://tiandou250.github.io/jd-helper/>
**仓库**：<https://github.com/tiandou250/jd-helper>

> 发布分支是 `gh-pages`。改完代码要 `git push origin main` **和** `git push origin main:gh-pages`，线上才会更新。

---

## 现在是真的了

之前是假数据，这一版接上了真实模型。

**架构**：纯静态页面直接 `fetch` 厂商接口，SSE 流式接收。没有后端、没有转发、密钥不出浏览器。
实测可在浏览器直连的厂商：DeepSeek / 硅基流动 / 通义百炼 / Kimi / OpenRouter。智谱不支持跨域，所以没放进来。

**三个可填项**：API Key、接口地址、模型名称。选预设服务商时地址和模型自动带出，改任意一项就自动切到「自定义」，
所以接中转站、私有部署、本地 Ollama（`http://127.0.0.1:11434/v1`）都能用。

**密钥怎么给**

| 场景 | 方式 |
|---|---|
| 部署在 GitHub Pages 上 | 右上角设置 → 选服务商或填三项 → 测试连接 → 保存（存 localStorage） |
| 本地开发 | 放在 `js/local-key.js`（已被 `.gitignore` 排除，永不上传）。只有用 `file://` 或 `localhost` 打开时才会被加载 |

**关于「打开网页就能看到自己的 Key」**

之前设置面板会把保存的 Key 回填进输入框，点一下「显示」就是明文——这是设计缺陷，已改掉：
现在输入框永远是空的，只在占位符里显示 `sk-••••••Jm1e` 这样的尾号，下方一行写清「已保存在本机 / 来自本地密钥文件」，旁边有「清除」。

但要说明白风险边界：**浏览器要发请求，就必须能读到明文 Key**。纯静态 + BYOK 的结构下，任何能操作这台电脑的人、
或有页面读取权限的浏览器扩展，都能拿到它。真正的防护只有三条：别提交到仓库（已用 .gitignore + 404 验证）、
给 Key 设消费上限、别在别人电脑上填。

`js/local-key.js` 里只有一行：

```js
window.__JD_KEY__ = 'sk-...';
```

换 Key 就改这一行，或者直接在设置面板里粘。

---

## 三个关键文件

```
js/prompt.js   提示词。产品好不好用，八成看这里
js/api.js      OpenAI 兼容协议的流式调用 + 错误翻译
js/parts.js    边流边猜：JSON 还没闭合就能读出结构
```

### `prompt.js`

给模型四条铁律：**禁止复述 JD、禁止空话、判断必须能被反驳、宁可少不可凑**。
后面跟一个完整的高质量示例——这是定调的关键，示例写得好，输出就稳定。

固定 JSON 结构：

```
role / company / truth / highlight / tags
gates[]      { t, n, flag: block|ok }
jargon[]     { raw, plain, em }
interview[]  { q, a, hot }
match        { score, verdict, note, gaps[] }   ← 只有给了简历才输出
```

`highlight` 必须是 `truth` 的子串，`em` 必须是 `plain` 的子串——这是硬约束，写在提示词里，前端还会再校验一次，不合规就丢弃，绝不画出错位的荧光笔。

### `parts.js`

流式输出的是半截 JSON，不能等全部到齐再渲染。这个模块能在不完整的字符串上读出：
哪些字段已经写完、每个数组已经产出了几条。所以解读过程中那条日志是**真的**在报进度，不是假动画。

另有截断修复：`max_tokens` 用完导致 JSON 断在半路时，能补全括号并保住已生成的部分。**155 个截断点全部可解析**（逐个测过的）。

---

## 目录

```
index.html
css/   tokens  base  layout  components  motion
js/    store  parts  prompt  api  mock  motion  render  share  app
       local-key.js  ← gitignore，不入库
assets/favicon.svg
```

---

## 调试参数

| 参数 | 作用 |
|---|---|
| `?skipboot=1` | 跳过开场加载器 |
| `?demo=result` | 直接看结果页（内置示例数据） |
| `?demo=share` | 直接打开分享卡 |
| `?demo=settings` | 直接打开设置 |
| `?demo=resume` | 直接打开简历弹层 |
| `?demo=reading` | 只看解读过程的排版 |
| `?demo=history` | 直接打开历史面板 |
| `?demo=live` | 填示例 JD 并真跑一次（冒烟测试） |
| `?static=1` | 关掉所有动效，截图验收用 |
| `?theme=dark` | 强制深色 |
| `?api=http://127.0.0.1:8899` | 把请求指向本地模拟服务 |
| `?nokey=1` | 不加载本地密钥文件 |

---

## 设计系统

Material 3，种子色深青 `#1E6A6D`，赭石 `#8A4A34` 只做警示。

- 层级靠 surface 明度，不靠阴影
- 圆角 24 / 20 / 12，按钮全圆角
- 中文走系统字，数字英文用等宽
- 深浅两套 + 跟随系统，切换用 View Transition 圆形擦除

**动效**：开场计数 → 逐字浮现 → 光斑视差 → 输入框底线的游走光 → 解读日志逐条落位 → 卡片分隔线生长 → 荧光笔逐字扫过 → 刻度条点亮 → 数字缓动 → 卡片悬停微抬。

---

## 已知边界

- **扫描版 PDF 抽不出文字**。简历弹层只解析 .txt/.md，PDF/Word 会提示直接粘文字。不做 OCR。
- **免费额度不存在**，纯自带密钥。
- 历史记录存 localStorage，最多 40 条，存的是完整解读数据，点回去不用重新请求。
- **没接真 Key 之前，解读质量没有被验证过**。提示词是按标准写的，但真实 JD 的反复调试还没做。