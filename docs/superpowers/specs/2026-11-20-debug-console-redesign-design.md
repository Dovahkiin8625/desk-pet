# 调试控制台重做：设计文档

日期：2026-11-20

## 1. 意图与为什么

现在的 `plugins/debug-console` 只有三个页签（事件/LLM、工具调试、插件技能），
其中两个实际上是坏的：

- 「工具调试」页调用 `registry.describe()`，但工具注册表
  （`src/main/assistant/agent/tools/registry.js`）只有
  `list()/listAll()/get()/has()/names()`，**没有 `describe`**。
  于是 `tools` 恒为空数组，下拉框永远显示「当前无可用工具」。
- 「插件技能」页调用 `ctx.host.readPluginSkill(id)`，但 `ctx.host`
  （`src/main/plugins/host.js:453-490`）**没有这个方法**——
  `readPluginSkill` 只挂在宿主导出的 `plugins` 对象上（`host.js:1195`）。
  于是技能页永远返回「没有这个技能」。

第三个页签「事件/LLM」能用，但只是把每条事件整个 JSON 铺开：
没有类型过滤、没有搜索、没有时间线、没有导出，事件一多就没法看。
而且事件缓冲上限 500 条、对象深度截到 6 层、字符串截到 20000 字符
（`src/main/debug/recorder.js`）——**LLM 调试恰恰要看全量 request/response，
偏偏它被截得最狠**。

目标：把它做成一个**能真正用来调优 Miya**的控制台，覆盖四个域——
**LLM、语音（TTS）、Agent、插件**——形象层（Live2D/Spine/模型/动作）本次不做。

## 2. 目标 / 非目标 / 反目标

### 目标

1. LLM：能看到**真实对话**每一次调用的完整 request / response / 耗时 / 错误；
   能用**任意参数**（model、baseUrl、temperature、maxTokens、system prompt）
   试跑一次，不落盘、不进聊天记录、不弹气泡。
2. 语音：能在**面板内直接试听**任意音色 / 语速 / 音高 / 音量，
   不必改 Miya 设置、不冒气泡；能并排对比多组参数。
3. Agent：能看到任务看板、审批队列、聊天历史、已注册工具与技能；
   能提交一个调试任务、给运行中的任务追加要求、答复审批。
4. 插件：能看到全部插件及其工具/技能声明、开关状态、配置值；
   能开/关插件、能开关某个插件是否接给 agent、能读插件技能正文。
5. 事件：一条可过滤、可搜索、可导出、按时间线呈现的全局信号流。
6. 调优出来的值**默认不污染用户配置**（临时生效 + 一键还原），
   真要落盘时必须是一个明确的、标注了影响面的单独动作。

### 非目标

- 形象层调试（模型切换、动作组、表情参数、命中区、帧率）——本次不做。
- 不做「生产级日志系统」：事件缓冲仍是内存+落盘的环形结构，不引入外部依赖。
- 不改插件开发指南描述的插件模型；调试台仍然是「仅调试模式可见」的只读性质插件，
  唯一例外是它自己那份「配置写入」能力（见 §5）。

### 反目标

- **不把调试台做成第二个设置窗口。** 参数改动默认临时，只有明确的
  「保存到设置」动作才写盘，且写盘前必须显示改了什么。
- **不在界面上解释代码逻辑。** 按项目规矩，UI 里不出现「这段代码做了什么」
  的说明性文字；参数名与数值本身就是解释。
- **不新增运行时依赖。** 只用项目已有的 fetch / DOM / electron。

## 3. 约束

- 插件跑在主进程，页面跑在渲染层（独立窗口或面板 iframe）。
  插件页面**拿不到** `window.pet` 那套 preload 桥——它只属于 Miya 窗口。
  因此所有渲染层状态（形象层）本次一律不碰。
- 插件配置项按项目规矩归插件自己的页面管；调试台对**别的**插件的配置
  只读不写（见 §5 的取舍）。
- API Key 永不下发到渲染层：设置窗口只能读到掩码。
  调试台沿用同一条规矩。
- 按项目规矩「改插件时不要动宿主代码」，本次经用户明确同意，
  允许在宿主补**少量**接口（§5 逐条列出，每条都标注为什么非补不可）。

## 4. 做法（Approaches）

### 4.1 页面结构

考虑过三种：

- **A. 左导航 + 右侧主区**（采纳）。左侧竖排导航固定六个域
  （总览/LLM/语音/Agent/插件/事件），右侧主区按域切换。
  顶部一条全局状态条（调试模式、Key 掩码、当前模型、当前音色）。
  好处：导航位置不换，心智模型稳定；每个域有完整横向空间放参数与详情；
  独立窗口（宽）与面板（窄）都能用，窄时导航降级为顶部横向 chip 条。
- **B. DevTools 式：上方常驻时间线 + 下方检查器**。事件流一直看得见是优点，
  但上下分区会把每个域的检查器压到半屏，四域内容放不下。
- **C. 顶部标签页（延续现状）**。改动最小，但六个标签挤在顶排，
  且没有全局状态位；随内容增长会迅速失控。

选 A。理由：四个域的参数量差异很大（LLM 有五个参数 + 请求/响应双栏，
语音有四个参数 + 播放器，Agent 有四类列表，插件是表格），
A 的「每域独立整块空间」最省心。

**窗口形态：只做独立宽窗口。** 调试台以独立窗口（宽）使用，
面板形态不做窄版布局——省掉响应式那一整套工作。
面板里若打开了这个插件，页面显示一句「请在独立窗口中打开」并给一个按钮
（走 `ctx.host.openWindow(id, 'window')` 把自己开成独立窗口），
而不是把窄版布局也做出来。

### 4.2 语音试听通路

考虑过三种：

- **A. 面板内直接播**（采纳）。主进程合成音频 → 字节回传页面 →
  页面用 `<audio>` 播放。不动 `state.tts`、不冒气泡、可并排对比。
- **B. 走 Miya 现有通路**（改 `state.tts` → `say()`）。
  最真实，但必然污染持久化设置、必然弹气泡，且试听多组参数要来回改+还原。
- **C. 两条都要**。功能最全，但页面复杂度翻倍；本次先做 A，
  后续若真需要「听 Miya 自己念」再加一个「让 Miya 念一次」按钮（走 B）。

选 A。

### 4.3 调优值的落点

考虑过三种：

- **A. 临时生效 + 可一键还原**（采纳）。调试台自己持有「草稿参数」，
  只作用于调试台的试跑/试听；页面有「还原」按钮把草稿丢回当前生效值。
  真要落盘是另一个明确动作。
- **B. 直接改正式设置**。所见即所得，但误改直接写进用户配置。
- **C. 临时优先，保存需二次确认**。比 A 多一道确认，防手滑。

选 A。要点：**「临时」的实现在插件侧**——草稿参数只随调试请求一起发出去，
宿主状态一动不动，因此不需要新的「改宿主状态但不落盘」接口。
落盘走一条单独的、必须显式点按且带影响面说明的动作。

### 4.4 宿主改动范围

考虑过三种：

- **A. 补少量接口**（采纳）。见 §5，逐条说明必要性。
- **B. 严格只动插件**。那么「插件」域只能看不能改（跨插件开关拿不到）、
  读不到别的插件技能正文、工具列表拿不到描述符、LLM 只能试跑不能调参。
  四个域的目标基本落空。
- **C. 先只动插件，把缺口列清单**。等于 B，多一轮往返。

选 A。

## 5. 宿主要补的接口（逐条）

只补这些，且每一处都保持现有约定（Key 不明文、事件仍走同一个 recorder）。

### 5.1 `src/main/plugins/host.js` — `ctx.host` 补三个方法

| 方法 | 为什么非补不可 |
|---|---|
| `readPluginSkill(id)` | 插件技能正文现在只在宿主导出的 `plugins` 对象上（`host.js:1195`），`ctx.host` 上没有。技能域要显示正文，没有它就只能显示一句描述。已有实现直接转发，不新写逻辑。 |
| `setAgentEnabled(id, enabled)` | 「这个插件接不接给 agent」是宿主级开关，宿主里已有 `setAgentEnabled`（`host.js:625`），但没暴露给 `ctx.host`。插件域要能拨它，否则调试时无法验证「关掉 agent 接入后模型看不见它的工具」。 |
| `getPluginConfig(id)` | 读**别的**插件的配置值。已有 `getConfig(id)`（`host.js:174`），只是没暴露给 `ctx.host`。**只读**——调试台不改别的插件的配置（§6 取舍）。 |

**不补 `setPluginConfig`**：插件配置按项目规矩归插件自己的页面管，
调试台对别家插件的配置只读。要改就去那个插件自己的页面改。

### 5.2 `src/main/assistant/index.js` — `assistant.debug` 补两个方法

| 方法 | 为什么非补不可 |
|---|---|
| `chat({ prompt, system, model, baseUrl, temperature, maxTokens })` | 现有 `assistant.complete()` 只能用 `state.llm` 里当前的 model/baseUrl/maxTokens，且不接受 system prompt，**没法调参试跑**。它返回 `{ok, text}`，没有耗时、没有原始响应体、没有 request 全文——LLM 调试要的就是这些。新方法走同一个 backend、同一个 key 加载逻辑，只是参数由调用方给，且把 request/response/耗时一并回传。**不进聊天记录、不弹气泡、不出声**，与 `complete()` 一致。 |
| `previewTts({ text, voiceId, speed, vol, pitch, model })` | 面板内试听需要「用这组参数合成一段音频，但不改 `state.tts`」。宿主里现成的 `synthesizeCached` 需要 `apiKey`（插件拿不到，也绝不能拿到）与 cacheDir；新方法在宿主内读 key、调合成、把**音频字节**回传给页面。插件只拿到音频与 mime/duration，看不到 key。 |

### 5.3 `src/main/debug/recorder.js` — 提高记录上限

- `MAX_EVENTS`：500 → 2000。
- `cloneJson` 的深度上限 6 → 12、数组截断 50 → 500、对象键截断 80 → 200、
  字符串截断 20000 → 200000。

理由：LLM 调试的核心诉求是「看到这一轮调用的完整 request 与 response」。
现状的截断恰好把这件事做不成——`llm.call` 事件的 request 里装着完整 messages 数组。

代价：单个事件文件变大。缓解：上限仍是环形（2000 条封顶），
且「事件」域提供一键清空与导出。

### 5.4 不动的部分

- `ctx.assistant.agentTools` **不动**：注册表已有 `listAll()`，
  返回 `{name, label, description, parameters, returns, risk, owner, enabled}`，
  正是工具域要的东西。现有插件错调 `describe()` 是**插件的 bug**，改插件即可。
- `ctx.agent` **不动**：`tasks/approvals/answerApproval/history/onEvent/run/steer/archive/cancel`
  已经齐全。
- `ctx.assistant.getState()` **不动**：已有，读 `llm`/`tts`/`agent` 配置足够。
- `assistant.update()` **不动**：落盘走它，语义已对。

## 6. 页面设计

### 6.1 骨架

```
┌──────────────────────────────────────────────────────────────┐
│ 调试控制台   ● 调试模式   LLM Key:****8f2a   TTS Key:****3c1d  │
│              模型 MiniMax-Text-01   音色 少女音色            │
├────────┬─────────────────────────────────────────────────────┤
│ 总览   │                                                     │
│ LLM    │                  主区（按域切换）                     │
│ 语音   │                                                     │
│ Agent  │                                                     │
│ 插件   │                                                     │
│ 事件   │                                                     │
└────────┴─────────────────────────────────────────────────────┘
```

宽度 < 720px（面板形态）时不做窄版布局——页面显示「请在独立窗口中打开」
并给一个「在独立窗口打开」按钮（走 `ctx.host.openWindow(id, 'window')`）。
独立窗口宽度上限 1200（`PLUGIN_WINDOW_LIMITS`），按 1200 设计。

### 6.2 总览

- 调试模式开/关状态、事件缓冲条数、插件总数、已注册工具数。
- LLM 与 TTS 的 Key 配置状态（**只有掩码**）、当前模型 / baseUrl / temperature /
  maxTokens、当前音色 / 语速 / 音高、agent 的 dispatch 模式与审批档位。
- 系统状态一行：CPU / 内存 / GPU / 网络（复用 `assistant.statusView`，
  它已经在主进程里把数据备好了）。
- 「清空事件缓冲」按钮（带确认）。

### 6.3 LLM 域

左栏「参数」，右栏「详情」。

参数（草稿，临时）：
- 模型：文本框 + 一个「当前生效模型」的快捷填充。
- baseUrl：文本框。
- temperature：数字输入（0–2，步进 0.05）。
- maxTokens：数字输入。
- system prompt：多行文本。
- 试跑输入：多行文本。

动作：
- 「试一次」→ `debug.chat`，把草稿参数带上去。
- 「还原」→ 草稿回到当前生效值。
- 「保存到设置」→ 写盘（`assistant.update`），**落盘前先列出将写入的字段与新值**，
  按钮文案明确写「保存到 Miya 设置」。

右栏「详情」分两块：
- 本次试跑：耗时、模型、输入/输出 token（若响应里有）、完整 request JSON、
  完整 response JSON。失败时给错误码、错误消息、响应体原文。
- 真实对话记录：取事件流里 `type` 前缀为 `llm.call` 的条目，按时间倒序列出
  （时间、耗时、模型、ok 与否、输出首行）。点一条 → 右栏切到那一次的完整
  request/response。这条链路依赖 §5.3 的上限提高。

### 6.4 语音域

左栏「参数」：
- 试听文本：多行。
- 音色：下拉（`SUGGESTED_VOICES` 的 id + 中文标签），
  外加一个自由输入框（音色 id 可以手填，列表外的也能试）。
- 语速 / 音量 / 音高：数字输入。
- 模型：默认 `speech-02-hd`（Miya 写死的那个），只读展示。

动作：
- 「试听」→ `debug.previewTts` → 页面 `<audio>` 播放。
- 「A/B 对比」：把当前草稿与最近一次试听参数并排列出，各自一个播放按钮。
- 「让 Miya 念一次」→ `assistant.say(text, { speak: true })`，
  走生产链路（会冒气泡、动当前生效的音色）——**放在对比区下面，明确标注**。
- 「还原」/「保存到 Miya 设置」同 LLM 域。

右栏：播放器、时长、traceId、合成耗时、错误详情。

### 6.5 Agent 域

四个列表，竖排，每个可折叠：

1. **任务看板**：`ctx.agent.tasks()`。显示标题、状态、步骤时间线、结果。
   动作：追加要求（`steer`）、归档（`archive`）、取消（`cancel`）。
2. **审批队列**：`ctx.agent.approvals()`。显示待批内容与风险等级，
   四个答复按钮：允许 / 拒绝 / 永久允许 / 取消。
3. **聊天历史**：`ctx.agent.history()`，按 kind 分色显示。
4. **工具与技能**：`ctx.assistant.agentTools.listAll()` 与
   `ctx.assistant.agentSkills.list()`。工具行可展开看完整 parameters schema；
   「直接调用」按钮走 `assistant.debug.runTool`（**明确标注会产生副作用**），
   参数编辑区按 schema 生成表单（number/string/boolean/enum），
   schema 里没有的字段退化成 JSON 文本框。

顶部有「提交一个调试任务」：多行输入 → `ctx.agent.run`。
`ctx.agent.onEvent` 订阅后实时刷新四个列表。

### 6.6 插件 域

表格：插件名 / id / 启用 / 接给 agent / 工具数 / 技能 / 来源。

行内动作：
- 启用开关 → `ctx.host.setEnabled`。
- 「接给 agent」开关 → `ctx.host.setAgentEnabled`（§5.1）。
- 「看配置」→ 展开该插件的 `settings[]` 当前值（`ctx.host.getPluginConfig`，
  **只读**；调试台不改别家插件的配置）。
- 「看技能」→ 读技能正文（`ctx.host.readPluginSkill`），在侧栏展开。

### 6.7 事件 域

- 时间线列表：时间、type、耗时、摘要一行。倒序。
- 过滤器：按 type 前缀（`llm.call` / `chat.*` / `debug.tool` / `user.input` …）多选。
- 搜索：对序列化后的事件文本做子串匹配。
- 详情：点一条 → 展开完整 JSON（折叠的树，可复制）。
- 「导出」：把当前过滤结果导出为 JSON 文件下载。
- 「清空」：调 `debug.clearEvents`。
- 实时：新事件通过 `debug.onEvent` 推过来，追加到顶部（不自动滚动到底，
  免得打断正在看的内容）。

### 6.8 通用规则

- 所有会落盘的动作，文案明确写出「保存到 Miya 设置」并在执行前列出差异。
- 所有「还原」按钮把草稿重置为当前生效值（不是出厂值）。
- 不在界面上写解释性说明文字。

## 7. 文件与改动清单

### 宿主（经用户同意）

| 文件 | 改动 |
|---|---|
| `src/main/plugins/host.js` | `ctx.host` 补 `readPluginSkill` / `setAgentEnabled` / `getPluginConfig`（转发已有实现） |
| `src/main/assistant/index.js` | `assistant.debug` 补 `chat` / `previewTts` |
| `src/main/debug/recorder.js` | 提高事件条数与截断上限 |

### 插件

| 文件 | 改动 |
|---|---|
| `plugins/debug-console/main.js` | 主进程侧：action 路由、快照聚合、跨域动作的实现 |
| `plugins/debug-console/pages/console.html` | 新骨架：状态条 + 左导航 + 主区容器 |
| `plugins/debug-console/pages/console.js` | 页面逻辑：路由、渲染、各域交互 |
| `plugins/debug-console/pages/console.css` | 样式（从 console.html 内联样式拆出来） |
| `plugins/debug-console/lib/*.js` | 纯函数：参数草稿的合并/还原、事件过滤与搜索、schema → 表单描述。**放 lib 是为了能单测。** |
| `plugins/debug-console/plugin.json` | 窗口尺寸略调（导航列吃宽度） |

## 8. 验证方式

### 单元测试（新增）

- `test/unit/debug-console-plugin.test.js`：action 路由的每个分支
  （含宿主接口缺失时的降级路径——任何一个接口没接上，页面要显示「未就绪」
  而不是白屏）。
- `test/unit/debug-console-lib.test.js`：草稿合并/还原、事件过滤与搜索、
  schema → 表单描述。
- `test/unit/debug-recorder.test.js`（若已有则扩）：上限提高后
  深对象与大字符串不被截断。

### 端到端测试

- `test/e2e/debug-console.spec.js`：开调试模式 → 打开调试台 →
  六个导航项都能切换 → 「工具」列表非空（回归现有 bug）→
  「技能」能读出正文（回归现有 bug）→ 事件域能过滤 →
  试跑一次 LLM 并看到耗时与响应（无 Key 时显示明确的错误态）。

按项目规矩：**只改了插件代码就跑插件自己的测试**；
本次动了宿主，所以相关的宿主单测（`plugin-host.test.js`）也一起跑。

### 人工验收

- 独立窗口（宽，1200）下页面不溢出、不重叠。
- 面板形态下显示「请在独立窗口中打开」并能一键开窗。
- 深浅色主题下文字与边框都可见（插件页面自己标 `data-theme`，
  不指望 `prefers-color-scheme`）。

## 9. 留给实现者的注意事项

1. `ctx.assistant.agentTools` 是**注册表对象**，用 `listAll()`，不是 `describe()`。
2. 调试台**自己**的配置（若有）按项目规矩放在调试台自己的页面里管，
   不进 Miya 的【设置】。
3. 插件页面在面板形态下通过 `parent.panel.surface` 通信，
   独立窗口下通过 `parent.plugin`；用 `bindSurface()` 统一，不要自己判断。
   `bindSurface().inPanel` 用来判断当前是不是在面板里（面板里只显示提示）。
4. 插件页面自己标 `data-theme`，不要依赖 `prefers-color-scheme`
   （Playwright/宿主都会让这个传导失效）。
5. 音频在页面里播：主进程回传的是字节，页面转成 Blob URL 再喂给 `<audio>`，
   不要塞 data URL（长文本的 data URL 在 Chromium 上会被截）。
6. 所有对宿主的调用都要有「未就绪」降级分支——宿主接口可能因版本不匹配而缺失。
