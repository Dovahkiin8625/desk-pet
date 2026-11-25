# 调试控制台重做 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `plugins/debug-console` 重做成一个能真正用来调优 Miya 的调试控制台，覆盖 LLM、语音（TTS）、Agent、插件四个域，外加一条可过滤可搜索可导出的全局事件流。

**Architecture:** 插件跑在主进程、页面跑在渲染层，形态与现有插件一致。主进程侧只做「取数 + 执行动作」，页面侧只做「渲染 + 草稿参数」。调优参数是**草稿**：只随调试请求一起发出去，宿主状态一动不动；落盘是一个单独的、必须显式点按的动作。宿主要补 6 个接口（见「Global Constraints」），其余全部在插件内解决。

**Tech Stack:** Electron（主进程 + preload + 渲染层）、原生 ESM（无打包器）、`node:test`（单测）、`@playwright/test`（e2e）、共享设计系统 `src/renderer/ui/theme.css`。

**Spec:** `docs/superpowers/specs/2026-11-20-debug-console-redesign-design.md`（计划与设计文档一起读；本计划只定实现细节，不重复设计论证）

## Global Constraints

这些约束来自设计文档与项目规矩，**每个任务都隐含包含**：

- **宿主改动只限本计划列出的 6 处**，逐条对应设计文档 §5：① `ctx.host` 补 `readPluginSkill` / `setAgentEnabled` / `getPluginConfig`；② `assistant.debug` 补 `chat` / `previewTts`；③ 调试事件记录上限提高。
  - 第 6 处（本计划新增，设计文档 §5 未列但 §6.2 要求）：`assistant.debug.keyStatus()`——总览要显示 LLM/TTS 的 Key 状态，而插件拿不到 `src/main/credentials.js` 的掩码。它是设计文档 §5.2 的补充，不是新功能。
  - **不补 `setPluginConfig`**：调试台对**别的**插件的配置只读。
- **API Key 永不下发到渲染层**：只回掩码（`maskKey` 的 `****abcd` 形式）。
- **不在 UI 里写解释代码逻辑的说明文字**；参数名与数值本身就是解释。
- **注释保持简洁**，不添加因本次改动而新增的说明性注释；不记录历史变动。
- **不新增运行时依赖**：只用项目已有的 `fetch` / DOM / electron。
- **插件配置归插件自己的页面管**，不进 Miya 的【设置】。
- **主题由宿主盖章**：宿主在 HTML 上写 `data-theme` / `data-scheme`（`src/main/protocol.js` 的 `stampTheme`）。页面只要链 `/src/renderer/ui/theme.css` 并给 `<body>` 加 `dp-page`，**不要**依赖 `prefers-color-scheme`，也不要自己设主题。
- **窗口形态只做独立宽窗口**：面板形态不做窄版布局，页面显示「请在独立窗口中打开」并给一个开窗按钮。
- **不碰形象层**：Live2D / Spine / 模型 / 动作本次一律不动。
- **语音试听走 `assistant.debug.previewTts`**：不改 `state.tts`、不冒气泡、不进聊天记录。
- **落盘动作**：文案必须写明「保存到 Miya 设置」，执行前列出将要写入的字段与新旧值。

## Review Focus

下面五类输入/状况规格暗示了、但没有任何任务的测试覆盖到，也是最可能咬到人的地方。每条都指定了把测试放进哪个任务。

1. **没有 API Key 时试跑 LLM / 试听语音** —— 页面必须显示一句明确的错误（不能是空白、不能是 `undefined`、不能抛异常白屏）。→ 测试放进 Task 5（`debug.chat` 无 key 返回 `ok:false` + 文案）与 Task 9（页面显示该文案）。
2. **宿主接口缺失（版本不匹配）** —— `ctx.host.readPluginSkill` / `assistant.debug.previewTts` 等任一不存在时，页面要显示「未就绪」，其余部分照常工作。→ 测试放进 Task 5（能力探测 `capabilities`）与 Task 9。
3. **面板形态（窄）** —— 在面板里打开这个插件时，页面显示「请在独立窗口中打开」，点按钮能开出独立窗口。→ 测试放进 Task 6 与 Task 9。
4. **草稿参数污染正式设置** —— 试跑 / 试听之后 `state.llm` 与 `state.tts` 一个字段都不能变；「还原」把草稿重置为**当前生效值**（不是出厂值、不是初始草稿）。→ 测试放进 Task 4（`diffDraft` / `resetDraft` 纯函数）与 Task 5（试跑后宿主状态不变）。
5. **事件量大 / 单条事件大** —— 2000 条事件、单条字符串 20 万字符时，页面搜索与过滤仍然可用，导出的 JSON 能被重新解析。→ 测试放进 Task 1（深对象与大字符串不被截断）与 Task 4（`filterEvents` 在 2000 条上正确过滤）。

---

### Task 1: 调试事件记录上限（宿主）

**Files:**
- Modify: `src/main/debug/recorder.js`（`MAX_EVENTS`、`cloneJson`、`list` 的 limit 上限）
- Create: `test/unit/debug-recorder.test.js`

**Interfaces:**
- Consumes: 无（这是第一个任务）
- Produces: `createDebugRecorder({userDataDir, isEnabled})` 的既有 API 不变，只是上限提高：
  - `MAX_EVENTS` 500 → **2000**
  - `cloneJson(value, depth = 0)`：深度上限 6 → **12**；数组截断 50 → **500**；对象键截断 80 → **200**；字符串截断 20000 → **200000**
  - `list({limit})` 的上限 `Math.min(500, ...)` → `Math.min(2000, ...)`，默认 `limit` 保持 200

- [ ] **Step 1: 写失败的测试**

在 `test/unit/debug-recorder.test.js` 里建三个用例（用 `mkdtemp` 造临时 `userDataDir`）：
- `record` 存一条含 8 层嵌套对象的事件 → `list()` 拿到的对象**没有** `'[MaxDepth]'` 标记，深度 ≥ 7 的那一层仍带自己的键。
- `record` 存一条含 300 个元素的数组 → `list()` 拿到的数组长度为 300（不是 50）。
- `record` 存一条 50000 字符的字符串 → `list()` 拿到的字符串长度为 50000（不是 20000）。
- 追加一条：`record` 连存 2100 条 → `list()` 返回的 `items` 长度 ≤ 2000。

```js
test('深对象不被截断', async () => { /* 断言没有 '[MaxDepth]' */ });
test('大数组不被截断', async () => { /* 断言长度为 300 */ });
test('大字符串不被截断', async () => { /* 断言长度为 50000 */ });
test('事件条数封顶 2000', async () => { /* 断言 <= 2000 */ });
```

- [ ] **Step 2: 跑测试，确认失败**

Run: `node --test "test/unit/debug-recorder.test.js"`
Expected: FAIL（深对象出现 `[MaxDepth]`、数组被截到 50、字符串被截到 20000、条数封顶 500）

- [ ] **Step 3: 改 `src/main/debug/recorder.js`**

把 `MAX_EVENTS` 改成 `2000`；把 `cloneJson` 里的四个常量改成 Step 1 里的值；把 `list()` 里的 `Math.min(500, ...)` 改成 `Math.min(2000, ...)`。**不要改别的**（脱敏规则、原子写盘、重试逻辑都不动）。

- [ ] **Step 4: 跑测试，确认通过**

Run: `node --test "test/unit/debug-recorder.test.js"`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/main/debug/recorder.js test/unit/debug-recorder.test.js
git commit -m "feat(debug): 提高调试事件条数与截断上限"
```

---

### Task 2: `ctx.host` 补三个接口（宿主）

**Files:**
- Modify: `src/main/plugins/host.js`（`makeContext` 里的 `ctx.host`，以及把 `readPluginSkill` 从导出的对象方法提成具名函数）
- Modify: `test/unit/plugin-host.test.js`

**Interfaces:**
- Consumes: 宿主已有的 `getConfig(id)`（`host.js:174`）、`setAgentEnabled(id, enabled)`（`host.js:625`）、`readSkillFile(record, skill, path)`（`host.js:1022`）
- Produces（`ctx.host` 上新增三个方法，插件侧按这三个名字调用）：
  - `readPluginSkill(id: string): Promise<{ok: boolean, name: string, description: string, file: string, content: string} | null>`
    —— 与导出的 `plugins.readPluginSkill(id)` **同一份实现**（把 `host.js:1195` 那段方法体提成具名函数 `readPluginSkill(id)`，导出的对象改为引用它）。
  - `setAgentEnabled(id: string, enabled: boolean): Promise<{ok: boolean, agentEnabled?: boolean, message?: string}>`
  - `getPluginConfig(id: string): object`（同步返回该插件的 `settings[]` 当前值，形状同 `getConfig(id)`）

- [ ] **Step 1: 写失败的测试**

在 `test/unit/plugin-host.test.js` 里加用例（沿用文件里既有的建宿主方式，参见该文件现有的 `fakeCtx` / 建插件的写法）：
- `ctx.host.getPluginConfig('某个插件')` 返回该插件清单里 `settings[]` 声明的键与当前值；**别的插件没声明的键不出现**。
- `ctx.host.setAgentEnabled('id', false)` 之后，`ctx.host.listAll()` 里该插件的 `agentEnabled` 变为 `false`，再次调用 `setAgentEnabled('id', true)` 变回 `true`。
- `ctx.host.readPluginSkill('id')`：该插件有 `skill` 时返回 `{ok:true, content:'<skill.md 正文>'}`；没有 skill 时返回 `null`。
- `ctx.host` 上**没有** `setPluginConfig`（防止以后有人加回来）：`assert.equal(ctx.host.setPluginConfig, undefined)`。

- [ ] **Step 2: 跑测试，确认失败**

Run: `node --test "test/unit/plugin-host.test.js"`
Expected: FAIL（`getPluginConfig` / `setAgentEnabled` / `readPluginSkill` 是 `undefined`）

- [ ] **Step 3: 改 `src/main/plugins/host.js`**

1. 把 `host.js:1195` 的 `async readPluginSkill(id) { ... }` 方法体提成 `createPluginHost` 作用域内的具名函数 `async function readPluginSkill(id) { ... }`，导出对象上的 `readPluginSkill,` 改为引用这个函数（行为不变）。
2. 在 `makeContext` 的 `ctx.host` 对象里加三项：
   - `readPluginSkill: (id) => readPluginSkill(id)`
   - `setAgentEnabled: (id, enabled) => setAgentEnabled(id, enabled)`
   - `getPluginConfig: (id) => getConfig(id)`
3. **不要**加 `setPluginConfig`。

- [ ] **Step 4: 跑测试，确认通过**

Run: `node --test "test/unit/plugin-host.test.js"`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/main/plugins/host.js test/unit/plugin-host.test.js
git commit -m "feat(plugins): 给 ctx.host 补技能正文/agent 开关/读配置三个接口"
```

---

### Task 3: `assistant.debug` 补 chat / previewTts / keyStatus（宿主）

**Files:**
- Create: `src/main/assistant/debug/llm.js`
- Create: `src/main/assistant/debug/tts.js`
- Modify: `src/main/assistant/index.js`（`assistant.debug` 对象，新增三个方法）
- Create: `test/unit/assistant-debug-llm.test.js`
- Create: `test/unit/assistant-debug-tts.test.js`

**Interfaces:**
- Consumes:
  - `src/main/assistant/llm/openai.js` 的 `chatCompletionWithProbe(params, {fetchImpl, baseUrls})` —— 返回 `{text, raw, toolCalls, baseUrl}`；抛出的 `LlmError` 带 `{code, status, body}`。
  - `src/main/assistant/tts/minimax.js` 的 `synthesizeCached(params, {cacheDir, fetchImpl, hosts})` —— 返回 `{audio: Buffer, mime, durationMs, traceId, host}`。
  - `src/main/credentials.js` 的 `loadLlmApiKey` / `loadApiKey` / `llmKeyStatus` / `apiKeyStatus`。
- Produces（`assistant.debug` 上新增三个方法）:
  - `chat({prompt, system, model, baseUrl, temperature, maxTokens})` → `Promise<ChatResult>`
    ```ts
    type ChatResult = {
      ok: boolean;
      text?: string;
      durationMs: number;
      baseUrl?: string;
      request?: object;      // 实际发出的请求（model/messages/temperature/maxTokens/baseUrl）
      response?: object;     // 接口返回的原始 JSON
      error?: { message: string; code: string; status: number; body: string };
    };
    ```
    - 空 prompt → `{ok:false, durationMs:0, error:{message:'没内容'}}`；
    - 没有 LLM key → `{ok:false, durationMs:0, error:{message:'还没配 API Key（去设置里填）'}}`；
    - `baseUrl` 给了就只用它；没给就用 `llmBaseUrls()`（沿用宿主现有的地址合并逻辑）。
    - **不进聊天记录、不弹气泡、不出声**（与 `assistant.complete()` 一致）。
  - `previewTts({text, voiceId, speed, vol, pitch, model})` → `Promise<TtsResult>`
    ```ts
    type TtsResult = {
      ok: boolean;
      audioBase64?: string;   // 音频字节的 base64（页面转成 Blob 播放）
      mime?: string;          // 默认 'audio/mpeg'
      durationMs?: number;    // 音频时长
      traceId?: string;
      elapsedMs?: number;     // 合成耗时
      host?: string;          // 实际用上的域名
      error?: { message: string; code?: string; body?: string };
    };
    ```
    - 空 text → `{ok:false, error:{message:'没内容'}}`；
    - 没有 TTS key → `{ok:false, error:{message:'还没配 API Key（去设置里填）'}}`；
    - **不改 `state.tts`**（含 `state.tts.host`）；不冒气泡。
  - `keyStatus()` → `Promise<{llm:{configured:boolean, mask:string}, tts:{configured:boolean, mask:string}}>`

**注意**：这两个方法要放在**不引 electron** 的文件里（`src/main/assistant/index.js` 引了 `electron`，普通 node 里测不了——这是项目已有的规矩，见 `src/main/assistant/agent/facade.js` 的注释）。所以逻辑写进 `debug/llm.js` 与 `debug/tts.js`，`index.js` 只做接线。

- [ ] **Step 1: 写失败的测试**

`test/unit/assistant-debug-llm.test.js`（用 `fetchImpl` 打桩）：
- 空 prompt → `ok === false`，`error.message === '没内容'`。
- 没有 apiKey → `ok === false`，`error.message` 含 `API Key`。
- 桩接口返回 `{"choices":[{"message":{"content":"你好"}}]}` → `ok === true`，`text === '你好'`，`response.choices[0].message.content === '你好'`，`request.model` 等于传入的 model，`durationMs >= 0`。
- 桩接口返回 HTTP 400 → `ok === false`，`error.status === 400`，`error.body` 里有桩返回的原文。
- 传入 `system` → `request.messages[0]` 是 `{role:'system', content: system}`；不传 system 时 `request.messages[0]` 是 `{role:'user', content: prompt}`。

`test/unit/assistant-debug-tts.test.js`（用 `fetchImpl` 打桩）：
- 空 text → `ok === false`。
- 没有 apiKey → `ok === false`，`error.message` 含 `API Key`。
- 桩接口返回一段假 mp3 字节 → `ok === true`，`audioBase64` 是非空字符串（`Buffer.from(audioBase64,'base64')` 的长度等于桩返回的字节数），`mime` 非空，`traceId` 非空。

- [ ] **Step 2: 跑测试，确认失败**

Run: `node --test "test/unit/assistant-debug-llm.test.js" "test/unit/assistant-debug-tts.test.js"`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 写 `src/main/assistant/debug/llm.js`**

导出 `export async function debugChat({ prompt, system, model, baseUrl, baseUrls = [], temperature = 0.7, maxTokens = 800, maxTokensField = 'max_tokens', apiKey = '', fetchImpl = fetch } = {})`。
- `messages`：`system` 非空时 `[{role:'system',content:system}, {role:'user',content:prompt}]`，否则 `[{role:'user',content:prompt}]`。
- `request` 对象：`{model, messages, temperature, maxTokens, baseUrl}`（`baseUrl` 用成功后实际命中的那个）。
- 调用 `chatCompletionWithProbe({apiKey, model, messages, temperature, maxTokens, maxTokensField}, {fetchImpl, baseUrls: baseUrl ? [baseUrl] : baseUrls})`。
- 成功返回 `ok:true`，失败把 `err.message` / `err.code` / `err.status` / `err.body` 装进 `error` 返回（**不抛**）。

- [ ] **Step 4: 写 `src/main/assistant/debug/tts.js`**

导出 `export async function debugTts({ text, voiceId = '', model = 'speech-02-hd', speed = 1, vol = 1, pitch = 0, apiKey = '', fetchImpl = fetch, hosts = [], cacheDir = '' } = {})`。
- 调 `synthesizeCached({text, apiKey, voiceId, model, speed, vol, pitch}, {cacheDir, fetchImpl, hosts})`。
- 返回 `{ok:true, audioBase64: result.audio.toString('base64'), mime: result.mime || 'audio/mpeg', durationMs: result.durationMs, traceId: result.traceId, elapsedMs, host: result.host}`。
- 失败返回 `{ok:false, error:{message, code, body}}`（**不抛**）。

- [ ] **Step 5: 跑测试，确认通过**

Run: `node --test "test/unit/assistant-debug-llm.test.js" "test/unit/assistant-debug-tts.test.js"`
Expected: PASS

- [ ] **Step 6: 在 `src/main/assistant/index.js` 接线**

1. 顶部 import：`import { debugChat } from './debug/llm.js';`、`import { debugTts } from './debug/tts.js';`、`import { apiKeyStatus, llmKeyStatus } from '../credentials.js';`（`loadApiKey` / `loadLlmApiKey` 已经 import 过，别重复 import）。
2. 在 `assistant.debug` 对象里加：
   - `chat: async (params = {}) => debugChat({ ...params, baseUrls: llmBaseUrls(), apiKey: await loadLlmApiKey(userDataDir, rootDir), fetchImpl })`
     —— `model` / `baseUrl` / `temperature` / `maxTokens` 为空时回落到 `state.llm` 的对应值；`maxTokensField` 用 `state.llm.maxTokensField`。
   - `previewTts: async (params = {}) => debugTts({ ...params, apiKey: await loadApiKey(userDataDir, rootDir), fetchImpl, hosts: resolveHosts(state.tts), cacheDir: join(userDataDir, 'tts-cache') })`
     —— `voiceId` / `model` / `speed` / `vol` / `pitch` 为空时回落到 `state.tts` 的对应值。**不要**回写 `state.tts.host`。
   - `keyStatus: async () => ({ llm: await llmKeyStatus(userDataDir, rootDir), tts: await apiKeyStatus(userDataDir, rootDir) })`
     —— `llmKeyStatus` 返回 `{configured, mask}`，`apiKeyStatus` 同形。

- [ ] **Step 7: 跑测试，确认通过**

Run: `node --test "test/unit/assistant-debug-llm.test.js" "test/unit/assistant-debug-tts.test.js"`
Expected: PASS（`index.js` 本身没有单测，靠 e2e 覆盖接线）

- [ ] **Step 8: 提交**

```bash
git add src/main/assistant/debug src/main/assistant/index.js test/unit/assistant-debug-llm.test.js test/unit/assistant-debug-tts.test.js
git commit -m "feat(assistant): 调试台补 LLM 试跑、语音试听与 Key 状态"
```

---

### Task 4: 插件的纯函数层（草稿 / 事件 / schema）

**Files:**
- Create: `plugins/debug-console/lib/drafts.js`
- Create: `plugins/debug-console/lib/events.js`
- Create: `plugins/debug-console/lib/schema.js`
- Create: `test/unit/debug-console-lib.test.js`

**Interfaces:**
- Consumes: 无（纯函数，不依赖宿主）
- Produces（页面与主进程侧都 import 这三个模块）：
  - `drafts.js`
    - `makeDraft(base)` → 深拷贝一份草稿（`base` 是当前生效值构成的草稿底稿）。
    - `mergeDraft(draft, patch)` → 返回**新**草稿（不改动入参），只认白名单里的键。
    - `resetDraft(base)` → 返回 `makeDraft(base)`（还原 = 回到当前生效值）。
    - `diffDraft(base, draft)` → `[{key, label, from, to}]`，只列**有差异**的字段；`from`/`to` 用 `String(value)` 展示，数字与布尔保留原值。
    - LLM 草稿键：`model` / `baseUrl` / `temperature` / `maxTokens` / `system` / `prompt`。
    - 语音草稿键：`text` / `voiceId` / `speed` / `vol` / `pitch` / `model`。
  - `events.js`
    - `filterEvents(items, {types = [], search = ''})` → 过滤后的数组。`types` 里每一项按 **type 前缀**匹配（空数组 = 不按类型过滤）；`search` 对 `JSON.stringify(item)` 做**子串**匹配（大小写不敏感）。
    - `sortEventsDesc(items)` → 按 `ts` 倒序（新的在前）。
    - `collectTypes(items)` → 去重后的 type 列表，升序。
    - `toExportJson(items)` → `JSON.stringify({exportedAt, count, items}, null, 2)` 字符串。
  - `schema.js`
    - `fieldsFromSchema(parameters)` → `[{key, type, required, enumValues, default}]`。
      - `type` 取值：`'number' | 'string' | 'boolean' | 'enum' | 'json'`。
      - JSON Schema 有 `enum` → `'enum'`（`enumValues` 是候选值）；`type:'number'|'integer'` → `'number'`；`type:'boolean'` → `'boolean'`；`type:'string'` → `'string'`；没有 `properties` 或字段类型不认识 → `'json'`（页面退化成 JSON 文本框）。
      - 顶层参数是**非对象**（`null` / 数组 / 字符串）时返回 `[]`。

- [ ] **Step 1: 写失败的测试**

`test/unit/debug-console-lib.test.js`，覆盖：
- `mergeDraft` 不改入参（`assert.deepEqual(draft, before)`）。
- `mergeDraft` 忽略白名单外的键（塞进去的 `evil` 不出现在结果里）。
- `resetDraft(base)` 的结果等于 `base`，且 `base` 被改过之后 `resetDraft` 仍回到最新的 `base`（还原的是**当前生效值**，不是初始值）。
- `diffDraft` 只列有差异的字段；`from`/`to` 是原值（数字仍是数字）。
- `filterEvents` 的 type 前缀匹配：`type:'llm.call.start'` 被 `types:['llm.call']` 命中；`types:['llm']` 也命中。
- `filterEvents` 的搜索：对 JSON 文本做子串匹配，命中 `'hello'`（大小写不敏感），不命中 `'nope'`。
- `filterEvents` 在 2000 条事件上仍返回正确条数（Review Focus 第 5 条）。
- `fieldsFromSchema` 对 `{type:'object',properties:{a:{type:'number'},b:{type:'boolean'},c:{enum:['x','y']}},required:['a']}` 返回三个字段，type 分别为 `'number' | 'boolean' | 'enum'`，`c.enumValues` 是 `['x','y']`，`a.required === true`。
- `fieldsFromSchema(null)` 返回 `[]`。

- [ ] **Step 2: 跑测试，确认失败**

Run: `node --test "test/unit/debug-console-lib.test.js"`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 写 `plugins/debug-console/lib/drafts.js`**

- `LLM_KEYS = ['model','baseUrl','temperature','maxTokens','system','prompt']`、`TTS_KEYS = ['text','voiceId','speed','vol','pitch','model']`（导出，供页面共用）。
- `makeDraft(base)` 用 `structuredClone` 风格的深拷贝（`JSON.parse(JSON.stringify(base))` 即可，值都是 JSON 安全的）。
- `mergeDraft(draft, patch)`：逐个键取值，只有 `String(key)` 在白名单里才写入，返回新对象。
- `diffDraft(base, draft)`：按白名单顺序遍历，比较 `String(base[k]) !== String(draft[k])` 才产出。

- [ ] **Step 4: 写 `plugins/debug-console/lib/events.js`**

- `filterEvents` 先按 `types` 过滤（`types.some(t => String(item.type||'').startsWith(t))`），再按 `search` 过滤（`JSON.stringify(item).toLowerCase().includes(search.toLowerCase())`）。
- `sortEventsDesc` 用 `[...items].sort((a,b) => Number(b?.ts||0) - Number(a?.ts||0))`（**不改入参**）。
- `collectTypes` 用 `new Set(items.map(i => String(i?.type||'')))` 去掉空串后升序排。
- `toExportJson` 如上。

- [ ] **Step 5: 写 `plugins/debug-console/lib/schema.js`**

- 只认 `parameters.properties` 是普通对象的情况；逐个 `properties` 的键产出字段。
- `required` 从 `parameters.required` 数组里读。
- `default` 取 `properties[key].default`（没有就是 `undefined`）。

- [ ] **Step 6: 跑测试，确认通过**

Run: `node --test "test/unit/debug-console-lib.test.js"`
Expected: PASS

- [ ] **Step 7: 提交**

```bash
git add plugins/debug-console/lib test/unit/debug-console-lib.test.js
git commit -m "feat(debug-console): 抽出草稿、事件过滤与 schema 表单三个纯函数模块"
```

---

### Task 5: 插件主进程侧——快照与动作路由

**Files:**
- Modify: `plugins/debug-console/main.js`（整份重写）
- Create: `test/unit/debug-console-plugin.test.js`

**Interfaces:**
- Consumes:
  - Task 2 的 `ctx.host.readPluginSkill / setAgentEnabled / getPluginConfig`
  - Task 3 的 `ctx.assistant.debug.chat / previewTts / keyStatus`
  - 宿主已有的 `ctx.assistant.agentTools.listAll()`、`ctx.assistant.agentSkills.list()`、`ctx.assistant.getState()`、`ctx.assistant.statusView()`、`ctx.assistant.update(patch)`、`ctx.assistant.say(text, opts)`、`ctx.assistant.debug.listEvents / clearEvents / onEvent / runTool`
  - `ctx.agent.run / tasks / steer / archive / cancel / approvals / answerApproval / history / onEvent`
  - `src/main/assistant/tts/voices.js` 的 `SUGGESTED_VOICES` 与 `voiceLabel(voiceId)`
- Produces（页面通过 `surface.act(actionId, payload)` 调用这些动作；每个动作都返回 `{ok, ...}`，失败返回 `{ok:false, error:'一句中文原因'}`）：

  | actionId | payload | 返回 |
  |---|---|---|
  | `llm:chat` | `{prompt, system, model, baseUrl, temperature, maxTokens}` | `assistant.debug.chat` 的结果 |
  | `llm:save` | `{model, baseUrl, temperature, maxTokens}` | `{ok:true, diff:[{key,label,from,to}], state:{...新生效值}}` |
  | `tts:preview` | `{text, voiceId, speed, vol, pitch, model}` | `assistant.debug.previewTts` 的结果 |
  | `tts:save` | `{voiceId, speed, vol, pitch}` | `{ok:true, diff:[...], state:{...}}` |
  | `tts:say` | `{text}` | `{ok:true}`（走 `assistant.say(text,{speak:true})`） |
  | `agent:run` | `{prompt}` | `ctx.agent.run` 的结果 |
  | `agent:steer` | `{taskId, note}` | `ctx.agent.steer` 的结果 |
  | `agent:archive` | `{taskId}` | `ctx.agent.archive` 的结果 |
  | `agent:cancel` | `{taskId}` | `ctx.agent.cancel` 的结果 |
  | `agent:approval` | `{id, decision}` | `ctx.agent.answerApproval` 的结果（`decision` ∈ `allow/deny/always/cancel`） |
  | `tool:run` | `{name, args}` | `assistant.debug.runTool` 的结果 |
  | `plugin:setEnabled` | `{id, enabled}` | `ctx.host.setEnabled` 的结果 |
  | `plugin:setAgentEnabled` | `{id, enabled}` | `ctx.host.setAgentEnabled` 的结果 |
  | `plugin:config` | `{id}` | `{ok:true, config:{...}}` |
  | `plugin:skill` | `{id}` | `{ok:true, skill:{...}}` 或 `{ok:false, error:'没有这个技能'}` |
  | `events:list` | `{limit, type}` | `{ok:true, events:{items,total}}` |
  | `events:clear` | `{}` | `{ok:true}` |

  `data()` 返回**一份快照**（页面首屏与刷新都用它）：
  ```ts
  type Snapshot = {
    ok: boolean;
    at: number;
    debugMode: boolean;
    keys: { llm: {configured, mask}, tts: {configured, mask} };
    llm: { model, baseUrl, temperature, maxTokens, maxTokensField };
    tts: { model, voiceId, speed, vol, pitch, enabled };
    agent: { dispatch, approvalPolicy };
    voices: { id: string, label: string }[];
    tools: { name, label, description, parameters, returns, risk, owner, enabled }[];
    skills: { name, description }[];
    plugins: { id, name, enabled, agentEnabled, hasAgent, tools: string[], skill, source }[];
    events: { items: object[], total: number };
    agentTasks: object[];               // ctx.agent.tasks()
    agentApprovals: object[];           // ctx.agent.approvals()
    agentHistory: object[];             // ctx.agent.history()
    status: object;                     // assistant.statusView() 的结果
    capabilities: { chat, previewTts, keyStatus, readPluginSkill, setAgentEnabled, getPluginConfig, runTool, agent };
  };
  ```
  - `capabilities` 里每一项是**那个宿主接口存不存在**（`typeof ctx.assistant?.debug?.chat === 'function'` 这样判断）。页面据此显示「未就绪」，而不是白屏。

- [ ] **Step 1: 写失败的测试**

`test/unit/debug-console-plugin.test.js`，用 `fakeCtx(overrides)` 造一个假上下文（照抄 `test/unit/scheduler-plugin.test.js` 里的写法），覆盖：
- `data()` 的快照形状：`tools` 非空（假 `agentTools.listAll()` 返回两个工具）、`plugins` 非空、`voices` 非空、`capabilities` 里缺失的接口对应 `false`。
- `tools` 里**不含 `run` 函数**：`assert.equal(typeof tools[0].run, 'undefined')`（注册表的 `listAll()` 带 `run`，跨进程前必须剥掉）。
- `data()` 在 `ctx.assistant` 整个缺失时不抛异常，返回 `{ok:false, error:'调试接口未就绪'}`。
- `act('llm:chat', {...})` 把 payload 原样交给 `ctx.assistant.debug.chat`（假实现断言收到 `{prompt, system, model, baseUrl, temperature, maxTokens}`）。
- `act('llm:chat')` 在 `debug.chat` 缺失时返回 `{ok:false, error:'未就绪'}`（**不抛**）。
- `act('llm:save', {...})` 调用 `ctx.assistant.update({llm:{model, baseUrl, temperature, maxTokens}})`，并返回 `diff`（`[{key:'model', label:'模型', from:'旧', to:'新'}]`）。
- `act('tts:preview', {...})` 调 `ctx.assistant.debug.previewTts`。
- `act('tts:save', {...})` 调 `ctx.assistant.update({tts:{voiceId, speed, vol, pitch}})`，**只带这四个键**。
- `act('tts:say', {text})` 调 `ctx.assistant.say(text, {speak:true})`。
- `act('agent:run' / 'agent:steer' / 'agent:archive' / 'agent:cancel' / 'agent:approval')` 各自转发到 `ctx.agent` 的同名方法。
- `act('tool:run', {name, args})` 调 `ctx.assistant.debug.runTool`。
- `act('plugin:setEnabled' / 'plugin:setAgentEnabled' / 'plugin:config' / 'plugin:skill')` 转发到 `ctx.host` 的对应方法；`plugin:skill` 在 `readPluginSkill` 缺失时返回 `{ok:false, error:'未就绪'}`。
- `act('events:list')` 调 `ctx.assistant.debug.listEvents`；`act('events:clear')` 调 `debug.clearEvents`。
- 未知 actionId → `{ok:false, error:'未知动作：xxx'}`。
- **Review Focus 第 2 条**：把 `ctx.assistant` 整个删掉，`act` 任意已知 actionId 都返回 `{ok:false, error:'未就绪'}`，**不抛异常**。
- **Review Focus 第 4 条**：`act('llm:chat')` 之后，假 `ctx.assistant.getState()` 返回的 `llm` 字段与调用前**完全一样**（试跑不改生效值）。

- [ ] **Step 2: 跑测试，确认失败**

Run: `node --test "test/unit/debug-console-plugin.test.js"`
Expected: FAIL（动作路由还是旧的三个）

- [ ] **Step 3: 重写 `plugins/debug-console/main.js`**

1. 保留 `export default function createDebugConsolePlugin(ctx)` 的形状与 `meta()` / `data()` / `act()` 三个成员。
2. 写一个内部 `capabilities()`，逐项判断宿主接口在不在。
3. 写 `snapshot(ctx)`：
   - `const state = ctx?.assistant?.getState?.() || {}`，取 `state.llm` / `state.tts` / `state.agent`（都要容错：字段可能是 `undefined`）。
   - `tools`：`ctx.assistant.agentTools.listAll()` → 逐个只取 `{name,label,description,parameters,returns,risk,owner,enabled}`（**不要**把 `run` 带出去）。
   - `skills`：`ctx.assistant.agentSkills.list()`。
   - `plugins`：`ctx.host.listAll()` → 取 `{id,name,enabled,agentEnabled,hasAgent,tools:(t=>t.name 数组),skill,source}`。
   - `voices`：`SUGGESTED_VOICES.map(v => ({id: v.id, label: v.label || voiceLabel(v.id)}))`（`SUGGESTED_VOICES` 的元素形状以 `src/main/assistant/tts/voices.js` 为准，实现时按那里的实际字段取值）。
   - `events`：`ctx.assistant.debug.listEvents({limit: 200})`。
   - `agentTasks` / `agentApprovals` / `agentHistory`：`ctx.agent.tasks()` / `ctx.agent.approvals()` / `ctx.agent.history()`（接口不在就空数组）。
   - `status`：`ctx.assistant.statusView()`。
   - `keys`：`ctx.assistant.debug.keyStatus()`（接口不在就返回 `{llm:{configured:false,mask:''},tts:{configured:false,mask:''}}`）。
4. 写 `act(ctx, actionId, payload)` 的路由表（一个 `switch` 即可），每个分支：
   - 先检查对应接口在不在，不在就 `return {ok:false, error:'未就绪'}`；
   - 调用失败（抛异常）就 `return {ok:false, error:String(err?.message||err)}`，**不把异常抛给页面**。
5. `llm:save` 的 `diff` 用 Task 4 的 `diffDraft`（白名单 `LLM_KEYS` 里只取那四个可落盘的），`label` 用中文：`模型` / `接口地址` / `温度` / `最大长度`；`tts:save` 的 `label`：`音色` / `语速` / `音量` / `音高`。
6. 保留原有的事件推送：创建插件时订阅 `ctx.assistant.debug.onEvent`，`ctx.push({kind:'event', event})`；另外订阅 `ctx.agent.onEvent` → `ctx.push({kind:'agent', event})`（供 Agent 域实时刷新）。订阅要在 `try/catch` 里包住（接口可能不存在）。

- [ ] **Step 4: 跑测试，确认通过**

Run: `node --test "test/unit/debug-console-plugin.test.js"`
Expected: PASS

- [ ] **Step 5: 跑一遍插件相关单测**

Run: `node --test "test/unit/debug-console-plugin.test.js" "test/unit/debug-console-lib.test.js" "test/unit/plugin-host.test.js" "test/unit/debug-recorder.test.js" "test/unit/assistant-debug-llm.test.js" "test/unit/assistant-debug-tts.test.js"`
Expected: PASS

- [ ] **Step 6: 提交**

```bash
git add plugins/debug-console/main.js test/unit/debug-console-plugin.test.js
git commit -m "feat(debug-console): 重写主进程侧快照与动作路由"
```

---

### Task 6: 页面骨架、导航与总览

**Files:**
- Modify: `plugins/debug-console/pages/console.html`（整份重写）
- Create: `plugins/debug-console/pages/console.css`
- Modify: `plugins/debug-console/pages/console.js`（整份重写，先只做骨架 + 总览）
- Modify: `plugins/debug-console/plugin.json`（窗口尺寸）

**Interfaces:**
- Consumes: Task 5 的 `data()` 快照与 `capabilities`；`bindSurface()`（`/src/renderer/ui/pluginPage.js`）；Task 4 的 `lib/*.js`
- Produces（后续任务与 e2e 依赖的 DOM 约定）：
  - `<body class="dp-page">`，`<link rel="stylesheet" href="/src/renderer/ui/theme.css">` + `<link rel="stylesheet" href="./console.css">`
  - 顶部状态条 `#statusbar`，内含 `#status-debug` / `#status-llm-key` / `#status-tts-key` / `#status-model` / `#status-voice`
  - 左侧导航 `#nav`，六个按钮：`[data-nav="overview|llm|voice|agent|plugins|events"]`，当前项带 `class="active"`
  - 右侧主区 `#main`，六个分区容器：`#sec-overview` / `#sec-llm` / `#sec-voice` / `#sec-agent` / `#sec-plugins` / `#sec-events`（同一时刻只有一个可见）
  - 面板形态提示块 `#panel-hint`，内含按钮 `#open-window`
  - 六个分区各有一个 `<h2 class="dp-section-title">` 标题，文字分别是：总览 / LLM / 语音 / Agent / 插件 / 事件
  - `console.js` 导出给 e2e 用的钩子：`window.__debugConsole = { nav(sectionId), snapshot }`（`nav` 把某个分区切到可见）
  - `plugin.json` 的 `window` 段：`{page:'pages/console.html', title:'调试控制台', width:1200, height:820, refreshMs:0}`（上限 1200×900，见 `PLUGIN_WINDOW_LIMITS`）

- [ ] **Step 1: 写失败的手工检查清单**（本任务没有 e2e，验证靠 Step 4 的单测 + 人工）

在 `test/unit/debug-console-plugin.test.js` 里补一个断言：`plugin.json` 的 `window.width >= 1100` 且 `window.height >= 780`（导航列要吃掉宽度）。

- [ ] **Step 2: 跑测试，确认失败**

Run: `node --test "test/unit/debug-console-plugin.test.js"`
Expected: FAIL（`window.width` 还是 1040）

- [ ] **Step 3: 改 `plugins/debug-console/plugin.json`**

把 `window` 段改成 Step 1 里的值（宽度 1200、高度 820、其余不变）。

- [ ] **Step 4: 跑测试，确认通过**

Run: `node --test "test/unit/debug-console-plugin.test.js"`
Expected: PASS

- [ ] **Step 5: 重写 `pages/console.html`**

结构（内联样式全部搬走，页面里只留语义标签）：

```
<body class="dp-page">
  <div id="panel-hint" hidden>  <p>请在独立窗口中打开</p>  <button id="open-window" class="dp-button primary">在独立窗口打开</button>  </div>
  <div id="shell" hidden>
    <header id="statusbar"> …五个状态位… </header>
    <div id="body">
      <nav id="nav"> 六个 <button class="dp-button" data-nav="..."> </nav>
      <main id="main">
        <section id="sec-overview"> <h2 class="dp-section-title">总览</h2> … </section>
        <section id="sec-llm" hidden> … </section>
        <section id="sec-voice" hidden> … </section>
        <section id="sec-agent" hidden> … </section>
        <section id="sec-plugins" hidden> … </section>
        <section id="sec-events" hidden> … </section>
      </main>
    </div>
  </div>
  <script type="module" src="./console.js"></script>
</body>
```

导航图标用 `src/shared/icons.js` 的 `ICONS`（`hydrateIcons()` / `iconSvg()`，见 `src/renderer/ui/icons.js`）：总览 `monitor`、LLM `chat`、语音 `volume`、Agent `sparkles`、插件 `plugin`、事件 `activity`。**不要用 emoji**。

- [ ] **Step 6: 写 `pages/console.css`**

只用 `theme.css` 里的变量（`--dp-bg` / `--dp-surface` / `--dp-border-soft` / `--dp-text-soft` / `--dp-accent-strong` / `--dp-radius` / `--dp-radius-lg` / `--dp-gap` 等）。布局：`#body` 是 `display:grid; grid-template-columns: 168px 1fr;`，`#nav` 竖排按钮，`#main` 内部滚动。分区用 `hidden` 属性控制显示。

- [ ] **Step 7: 重写 `pages/console.js` 的骨架部分**

1. `import { bindSurface } from '/src/renderer/ui/pluginPage.js';` + `import { hydrateIcons } from '/src/renderer/ui/icons.js';`
2. `const surface = bindSurface();`
3. **面板形态**：`if (surface.inPanel)` → 显示 `#panel-hint`、隐藏 `#shell`；`#open-window` 的点击 → `await surface.act('plugin:openWindow', { id: 'debug-console', mode: 'window' })`。**主进程侧要新增这个动作**（见 Step 8）。
4. **独立窗口**：显示 `#shell`，导航按钮切分区（`nav(sectionId)`：给对应按钮加 `active`、对应分区去掉 `hidden`、其余分区加 `hidden`）。当前分区默认 `overview`。
5. `surface.data()` 拿到快照 → 渲染状态条与总览：
   - 状态条：`#status-debug` 显示「调试模式 开/关」，`#status-llm-key` 显示 `LLM Key: {mask}`（没有就显示「未配置」），`#status-tts-key` 同理，`#status-model` 显示当前模型，`#status-voice` 显示当前音色标签。
   - 总览：调试模式、事件缓冲条数（`events.total`）、插件总数、已注册工具数；LLM/TTS 的当前生效参数；Key 状态（只显示掩码）；系统状态一行（`status.text` 等）；「清空事件缓冲」按钮（点了要二次确认，调用 `events:clear`）。
   - **未就绪**：`capabilities` 里为 `false` 的项，在总览对应位置显示「未就绪」。
6. `surface.onData(payload)`：收到 `{kind:'event'}` 时更新总览的事件条数；收到整份快照时重新渲染。
7. `window.__debugConsole = { nav, snapshot }`（供 e2e 用）。

- [ ] **Step 8: 在 `plugins/debug-console/main.js` 补 `plugin:openWindow` 动作**

返回 `{ok:true}`：调用 `ctx.host.openWindow('debug-console', 'window')`。若 `ctx.host.openWindow` 不存在 → `{ok:false, error:'未就绪'}`。在 `test/unit/debug-console-plugin.test.js` 里补一条断言。

- [ ] **Step 9: 跑测试**

Run: `node --test "test/unit/debug-console-plugin.test.js"`
Expected: PASS

- [ ] **Step 10: 人工看一眼**

用 Electron 起一次（`npm start`），开调试模式，打开调试控制台的独立窗口：左导航六项在、状态条有值、总览有内容、点导航能切换。面板形态下只显示「请在独立窗口中打开」。

- [ ] **Step 11: 提交**

```bash
git add plugins/debug-console/pages plugins/debug-console/plugin.json test/unit/debug-console-plugin.test.js
git commit -m "feat(debug-console): 新页面骨架、左导航与总览"
```

---

### Task 7: LLM 域与语音域

**Files:**
- Modify: `plugins/debug-console/pages/console.html`
- Modify: `plugins/debug-console/pages/console.css`
- Modify: `plugins/debug-console/pages/console.js`

**Interfaces:**
- Consumes: Task 5 的动作 `llm:chat` / `llm:save` / `tts:preview` / `tts:save` / `tts:say`；Task 4 的 `drafts.js`（`makeDraft` / `mergeDraft` / `resetDraft` / `diffDraft` / `LLM_KEYS` / `TTS_KEYS`）
- Produces（DOM 约定，e2e 会用）：
  - LLM 域 `#sec-llm`：
    - 参数：`#llm-model`（input）、`#llm-baseurl`（input）、`#llm-temperature`（input number，min 0 max 2 step 0.05）、`#llm-maxtokens`（input number）、`#llm-system`（textarea）、`#llm-prompt`（textarea）
    - 按钮：`#llm-run`（试一次）、`#llm-reset`（还原）、`#llm-save`（保存到 Miya 设置）
    - 详情：`#llm-result`（本次试跑的耗时 / 模型 / 错误 / request / response，JSON 用 `<pre>`）
    - 真实对话记录：`#llm-history`（`llm.call` 事件倒序，每行一个按钮，点它把该次的 request/response 显示到 `#llm-result`）
    - 「当前生效模型」快捷填充：`#llm-use-current`
  - 语音域 `#sec-voice`：
    - 参数：`#tts-text`（textarea）、`#tts-voice`（select，来自快照 `voices`）、`#tts-voice-custom`（input，自由音色 id）、`#tts-speed`（number）、`#tts-vol`（number）、`#tts-pitch`（number）
    - 模型只读展示：`#tts-model`（文本，来自快照 `tts.model`）
    - 按钮：`#tts-preview`（试听）、`#tts-reset`（还原）、`#tts-save`（保存到 Miya 设置）、`#tts-say`（让 Miya 念一次）
    - 播放：`#tts-audio`（`<audio controls>`），播放信息 `#tts-meta`（时长 / traceId / 合成耗时 / 错误）
    - A/B 对比区：`#tts-compare`（当前草稿与上一次试听参数并排，各带一个播放按钮）
  - **落盘前先列差异**：`#llm-save` / `#tts-save` 点击后先在 `#llm-diff` / `#tts-diff` 里列出将要写入的字段与新旧值（由 `diffDraft` 算），再点确认按钮 `#llm-save-confirm` / `#tts-save-confirm` 才真的调用保存动作。

- [ ] **Step 1: 写失败的单测**

在 `test/unit/debug-console-lib.test.js` 里补两条（页面侧逻辑的纯函数部分）：
- `diffDraft` 对 LLM 草稿：只有 `temperature` 变了时，`diff` 长度为 1，`key === 'temperature'`。
- `diffDraft` 对语音草稿：`voiceId` 与 `speed` 都变了时，`diff` 长度为 2。

在 `test/unit/debug-console-plugin.test.js` 里补两条：
- `act('llm:save', {...})` 调用 `ctx.assistant.update` 时，`llm` 补丁里**只有** `model/baseUrl/temperature/maxTokens` 四个键。
- `act('tts:save', {...})` 调用 `ctx.assistant.update` 时，`tts` 补丁里**只有** `voiceId/speed/vol/pitch` 四个键。

- [ ] **Step 2: 跑测试，确认失败**

Run: `node --test "test/unit/debug-console-lib.test.js" "test/unit/debug-console-plugin.test.js"`
Expected: FAIL（新断言不满足——当前的保存动作还没限制键）

- [ ] **Step 3: 修 `plugins/debug-console/main.js` 的两个保存动作**

`llm:save` 只挑这四个键、`tts:save` 只挑那四个键构造补丁传给 `ctx.assistant.update`。

- [ ] **Step 4: 跑测试，确认通过**

Run: `node --test "test/unit/debug-console-lib.test.js" "test/unit/debug-console-plugin.test.js"`
Expected: PASS

- [ ] **Step 5: 写 `#sec-llm` 的 HTML 与逻辑**

- 参数控件的值来自**草稿**（页面内存里的一份），初值 = 快照里的当前生效值（`makeDraft(base)`）。
- 「试一次」→ `surface.act('llm:chat', {...草稿})` → 结果写进 `#llm-result`：成功显示耗时、模型、request JSON、response JSON；失败显示 `error.message` / `error.code` / `error.status` / `error.body`。
- 「还原」→ 草稿 = `resetDraft(base)`（base 取**当前快照**的生效值），并把控件刷新。
- 「保存到 Miya 设置」→ 先算 `diffDraft(base, draft)` 显示在 `#llm-diff`，点 `#llm-save-confirm` 才 `surface.act('llm:save', {...})`，成功后用返回的 `state` 更新快照与草稿底稿。
- 「当前生效模型」→ 把 `base.model` 填进 `#llm-model`。
- 「真实对话记录」→ 从快照 `events.items` 里筛 `type` 以 `llm.call` 开头的条目，`sortEventsDesc` 后渲染成按钮行；点一条 → 把它的 `request` / `response` / `durationMs` 显示到 `#llm-result`。
- 快照刷新后：若草稿还是初始的（用户没改过），跟着新快照走；若用户改过，**保留草稿**。

- [ ] **Step 6: 写 `#sec-voice` 的 HTML 与逻辑**

- 「试听」→ `surface.act('tts:preview', {...草稿})` → 拿到 `audioBase64` 后：`const bytes = Uint8Array.from(atob(audioBase64), c => c.charCodeAt(0));` → `new Blob([bytes], {type: mime})` → `URL.createObjectURL(blob)` → 赋给 `#tts-audio.src`。**不要用 data URL**（长文本在 Chromium 上会被截）。
- 「还原」/「保存到 Miya 设置」同 LLM 域（差异区 `#tts-diff` + 确认按钮 `#tts-save-confirm`）。
- 「让 Miya 念一次」→ `surface.act('tts:say', {text: 草稿.text})`（走生产链路）。
- A/B 对比区：保留「上一次试听」的参数与音频（`URL.createObjectURL` 的 URL 与参数一起存），与当前草稿并排显示，各带一个播放按钮。
- 试听失败（没 key）→ `#tts-meta` 显示错误文案。

- [ ] **Step 7: 人工看一眼**

起 Electron，开调试模式：LLM 域不填 Key 直接「试一次」→ `#llm-result` 显示含 `API Key` 的错误文案（Review Focus 第 1 条）；语音域同样显示错误文案；点「还原」草稿回到当前生效值。

- [ ] **Step 8: 提交**

```bash
git add plugins/debug-console/pages plugins/debug-console/main.js test/unit/debug-console-lib.test.js test/unit/debug-console-plugin.test.js
git commit -m "feat(debug-console): LLM 试跑与语音试听两个域"
```

---

### Task 8: Agent 域、插件域、事件域

**Files:**
- Modify: `plugins/debug-console/pages/console.html`
- Modify: `plugins/debug-console/pages/console.css`
- Modify: `plugins/debug-console/pages/console.js`

**Interfaces:**
- Consumes: Task 5 的动作 `agent:*` / `tool:run` / `plugin:*` / `events:*`；Task 4 的 `events.js`（`filterEvents` / `sortEventsDesc` / `collectTypes` / `toExportJson`）与 `schema.js`（`fieldsFromSchema`）
- Produces（DOM 约定，e2e 会用）：
  - Agent 域 `#sec-agent`：
    - 顶部提交调试任务：`#agent-prompt`（textarea）+ `#agent-run`（按钮）
    - 任务看板 `#agent-tasks`：每个任务一行，显示标题、状态、步骤时间线、结果；行内按钮 `#agent-steer`（带 `data-taskid`）、`#agent-archive`（带 `data-taskid`）、`#agent-cancel`（带 `data-taskid`）
    - 审批队列 `#agent-approvals`：每条显示内容与风险等级，四个答复按钮 `#agent-approve`（`data-id` + `data-decision="allow|deny|always|cancel"`）
    - 聊天历史 `#agent-history`
    - 工具与技能 `#agent-tools`：每个工具一行，可展开看 `parameters` schema；「直接调用」按钮 `#tool-run`（`data-tool`），参数编辑区 `#tool-args`（由 schema 生成表单；schema 认识不了的字段退化成 JSON 文本框）
    - 技能列表 `#agent-skills`
  - 插件域 `#sec-plugins`：表格 `#plugins-table`，列为 插件名 / id / 启用 / 接给 agent / 工具数 / 技能 / 来源；行内开关 `#plugin-enabled`（`data-id`）、`#plugin-agent`（`data-id`）、按钮 `#plugin-config`（`data-id`）、`#plugin-skill`（`data-id`）；配置/技能正文展开在 `#plugin-detail`
  - 事件域 `#sec-events`：
    - 过滤器 `#event-types`（多选，`collectTypes` 的结果渲染成 checkbox 组）
    - 搜索 `#event-search`（input）
    - 时间线 `#event-list`：每行 `#event-row`（`data-ts`），显示时间 / type / 耗时 / 摘要；点开 `#event-detail` 显示完整 JSON
    - 按钮 `#event-export`（导出当前过滤结果为 JSON 下载）、`#event-clear`（清空）
    - 实时新事件追加到**顶部**，不自动滚动到底

- [ ] **Step 1: 写失败的单测**

在 `test/unit/debug-console-plugin.test.js` 里补三条：
- `act('plugin:config', {id})` 返回 `{ok:true, config:{...}}`，且**不**调用任何写配置的接口（假 ctx 里没有写接口也要能过）。
- `act('agent:approval', {id, decision})` 把 `decision` 原样传给 `ctx.agent.answerApproval`。
- `act('events:list', {limit, type})` 把 `limit` 与 `type` 原样传给 `ctx.assistant.debug.listEvents`。

在 `test/unit/debug-console-lib.test.js` 里补一条：`filterEvents` 的 `types` 为空数组时**不过滤类型**（全部保留）。

在 `test/unit/debug-console-plugin.test.js` 里再补一条：`data()` 的快照里有 `agentTasks` / `agentApprovals` / `agentHistory` 三个键（假 `ctx.agent` 提供这三个方法）。

- [ ] **Step 2: 跑测试，确认失败**

Run: `node --test "test/unit/debug-console-lib.test.js" "test/unit/debug-console-plugin.test.js"`
Expected: FAIL（新断言不满足）

- [ ] **Step 3: 补齐 `plugins/debug-console/main.js` 的动作**

确保 `agent:run` / `agent:steer` / `agent:archive` / `agent:cancel` / `agent:approval` / `tool:run` / `plugin:setEnabled` / `plugin:setAgentEnabled` / `plugin:config` / `plugin:skill` / `events:list` / `events:clear` 都按 Task 5 的表转发，且接口缺失时返回 `{ok:false,error:'未就绪'}`。

- [ ] **Step 4: 跑测试，确认通过**

Run: `node --test "test/unit/debug-console-lib.test.js" "test/unit/debug-console-plugin.test.js"`
Expected: PASS

- [ ] **Step 5: 写 `#sec-agent`**

- 任务看板：数据来自快照的 `agentTasks`（Task 5 已放进去：`ctx.agent.tasks()`）。页面进入这个域时用当前快照渲染，不额外发请求。
- `ctx.agent.onEvent` 的推送（`{kind:'agent'}` 事件）到达时重新取一次快照并刷新这四个列表。
- 「直接调用工具」的参数表单：用 `fieldsFromSchema(tool.parameters)` 生成 number / string / boolean / enum 控件，其余字段用一个 JSON 文本框；收集成 args 对象后 `surface.act('tool:run', {name, args})`。按钮旁**明确标注**会产生副作用。
- 审批的四个按钮映射到 `allow` / `deny` / `always` / `cancel`。

- [ ] **Step 6: 写 `#sec-plugins`**

- 表格从快照 `plugins` 渲染。
- 「启用」开关 → `plugin:setEnabled`；「接给 agent」开关 → `plugin:setAgentEnabled`；成功后刷新快照。
- 「看配置」→ `plugin:config`，结果渲染在 `#plugin-detail`（**只读**，没有编辑控件）。
- 「看技能」→ `plugin:skill`，正文渲染在 `#plugin-detail`（`<pre>`）。

- [ ] **Step 7: 写 `#sec-events`**

- 事件列表来自快照 `events.items`，用 `filterEvents(items, {types, search})` 过滤、`sortEventsDesc` 排序。
- 类型过滤器：`collectTypes(items)` 渲染成一组 checkbox（多选）。选中项变化就重新过滤。
- 搜索框输入变化就重新过滤（`input` 事件，不用等回车）。
- 详情：点一行 → `#event-detail` 显示 `JSON.stringify(item, null, 2)`。
- 导出：`toExportJson(过滤结果)` → `Blob` → `URL.createObjectURL` → 造一个 `<a download="debug-events.json">` 点一下。
- 清空：`events:clear` → 清空后刷新快照。
- 实时：`surface.onData` 收到 `{kind:'event'}` 时，把事件**插到列表顶部**（不自动滚动）。

- [ ] **Step 8: 人工看一眼**

起 Electron：Agent 域能提交任务、看到工具列表（**回归旧 bug：工具列表不能为空**）；插件域点「看技能」能读出正文（**回归旧 bug**）；事件域能按 type 过滤、能搜索、能导出。

- [ ] **Step 9: 提交**

```bash
git add plugins/debug-console/pages plugins/debug-console/main.js test/unit/debug-console-lib.test.js test/unit/debug-console-plugin.test.js
git commit -m "feat(debug-console): Agent、插件、事件三个域"
```

---

### Task 9: 端到端验证

**Files:**
- Create: `test/e2e/debug-console.spec.js`

**Interfaces:**
- Consumes: Task 6/7/8 的 DOM 约定（`[data-nav="..."]`、`#sec-*`、`#panel-hint`、`#open-window`、`#llm-result`、`#agent-tools`、`#plugin-skill`）
- Produces: 一个 e2e 规格文件（不产出运行时代码）

**e2e 前提**：调试台是「仅调试模式可见」的插件（`src/main/plugins/host.js` 的 `DEBUG_ONLY_PLUGIN_IDS`）。测试要在 `USER_DATA` 里写一份 `settings.json`（`{version:1, debugMode:true}`），让插件可见。启动方式照抄 `test/e2e/plugin-detach.spec.js`：`electron.launch({args:[ROOT], env:{...process.env, DESK_PET_USER_DATA: USER_DATA, DESK_PET_E2E:'1'}})`。

- [ ] **Step 1: 写 e2e**

`test/e2e/debug-console.spec.js`，三个用例：
1. **面板形态提示**：开面板 → 搜「调试」→ 点「调试控制台」→ 面板 iframe 里出现 `#panel-hint`，`#shell` 不可见；点 `#open-window` → 出现 `/renderer/plugin-window/index.html` 的窗口（Review Focus 第 3 条）。
2. **六个导航与两个回归**：独立窗口里 `frameLocator` 找到页面 → 六个 `[data-nav]` 都可见 → 逐个点，分区可见性跟着换 → 进「Agent」域，`#agent-tools` 里**至少一个工具**（回归 `registry.describe()` 那个 bug）→ 进「插件」域，对有技能的插件点 `#plugin-skill`，`#plugin-detail` 里有非空正文（回归 `ctx.host.readPluginSkill` 那个 bug）。
3. **无 Key 的试跑**：进「LLM」域，点 `#llm-run` → `#llm-result` 里出现含 `API Key` 的错误文案（Review Focus 第 1 条）；点「事件」域，`#event-list` 存在。

- [ ] **Step 2: 跑 e2e，确认通过**

Run: `npx playwright test test/e2e/debug-console.spec.js`
Expected: PASS（若因为本机环境（剪贴板/多显示器）失败，先单跑一次确认与本改动无关——已知本机有多条 e2e 因环境必挂）

- [ ] **Step 3: 跑全部单测**

Run: `node --test "test/unit/**/*.test.js"`
Expected: PASS

- [ ] **Step 4: 提交**

```bash
git add test/e2e/debug-console.spec.js
git commit -m "test(debug-console): 调试台端到端验证"
```

---

## 收尾

- [ ] 全量单测 + 插件相关 e2e 通过
- [ ] 独立窗口（1200×820）下六个域都不溢出、不重叠；深浅色主题下文字与边框都可见
- [ ] 面板形态只显示「请在独立窗口中打开」
- [ ] 确认 `git status` 里没有顺手改到的无关文件
