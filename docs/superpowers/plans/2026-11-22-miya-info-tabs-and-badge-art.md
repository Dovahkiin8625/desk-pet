# Miya 信息页分栏 + 徽章改用 z-image 生成 · 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 成长信息页分成概览/徽章/收藏三个 tab，头图下常驻「已解锁徽章条」，24 枚徽章的素材改由 ComfyUI 的 z-image 工作流生成。

**Architecture:** 徽章素材是**离线**产物：`scripts/gen-badges.mjs` 通过 ComfyUI HTTP API 跑 z-image turbo，抠绿幕后落 `assets/badges/<id>.png` 进仓库；运行时只读图片。页面侧 `src/renderer/growth/badges.js` 从导出 SVG 字符串改成导出 id → 图片路径，页面改用 `<img>`。三个 tab 在同一个渲染层页面里切换，头图区常驻在 tab 栏之上。

**Tech Stack:** Electron + 原生 JS（渲染层无框架）、Node `node:test`、Playwright（e2e）、ComfyUI HTTP API（仅离线脚本用）。

**Spec:** `docs/superpowers/specs/2026-11-22-miya-info-tabs-and-badge-art-design.md`

## Global Constraints

- 素材生成**离线**：产物进仓库，运行时**不连 ComfyUI**。
- 不引第三方图像库：抠绿幕复用 `scripts/gen-avatar.mjs` 的 `keyOutGreen`，缩放复用 `scripts/gen-icon.mjs` 的 `downsample`，PNG 编解码用 `scripts/png.js`。
- 徽章固定金章色，不跟主题换色；未解锁靠 CSS `grayscale + opacity` 表达。
- 界面颜色全部走 `--dp-*`，不新增颜色变量。
- `src/shared/growth.js` 的成就目录与判定逻辑**一行不动**。
- 宿主自带功能，全在 `src/` 下，不做成插件。
- 注释简洁，不写解释性注释；界面里不出现对代码逻辑的说明文字。

## Review Focus

- 一枚徽章都没解锁时：已解锁徽章条**整条不出现**（不占空位、不显示占位符）。
- ComfyUI 没开 / 生成中途失败：脚本要报出是哪一枚、错在哪，不是静默跳过（已存在则跳过是允许的）。
- 徽章图片文件缺失时：页面不能出现裂图——显示占位圆并记一条 warn。
- 点收藏页里的动作：Miya 要真的播那个动作，且**未解锁的动作不出现**（过滤口径与右键菜单一致）。
- 主题未解锁时：收藏页要标出「Lv.N 解锁」，不能标成已解锁。
- 换台机器、没有 ComfyUI：仓库里已有 PNG，页面照常显示——生成脚本不是构建步骤。

---

### Task 1: 徽章提示词表与生成脚本

**Files:**
- Create: `scripts/badge-prompts.mjs`
- Create: `scripts/gen-badges.mjs`
- Modify: `scripts/gen-avatar.mjs`（导出 `keyOutGreen`）

**Interfaces:**
- Consumes: `src/shared/growth.js` 的 `ACHIEVEMENTS`（id 数组）；`scripts/gen-avatar.mjs` 的 `keyOutGreen`；`scripts/gen-icon.mjs` 的 `downsample`；`scripts/png.js` 的 `decodePng` / `encodePng`。
- Produces:
  - `scripts/badge-prompts.mjs` 导出 `BADGE_PROMPTS: Record<string, string>`——key 是成就 id，value 是提示词里的**主体词短语**（英文，描述章内符号，例如 `'a single five-pointed star'`）。
  - `scripts/gen-badges.mjs` 导出 `buildPrompt(id) => string`（拼完整提示词）、`badgeFilename(id) => string`、主流程 `main()`。

- [ ] **Step 1: 写提示词表**

创建 `scripts/badge-prompts.mjs`：`export const BADGE_PROMPTS = { ... }`，24 个 key 与 `ACHIEVEMENTS` 的 id 完全一致：

meet, hour1, day1, day7, day30, night, streak3, streak7, streak30, check10, check50, quiz1, quiz10, quiz50, quiz100, rate80, lv5, lv10, lv20, lv30, act10, act30, themes7, all24

每个 value 是一句英文主体词短语，语义照设计文档 §5.2 的表（例：`meet: 'two hands gently touching in a greeting'`、`hour1: 'a round clock face with hands showing one hour'`、`lv5: 'a single five-pointed star'`）。

- [ ] **Step 2: 写一个校验脚本跑通（改用 node:test 断言）**

创建 `test/unit/badge-prompts.test.js`：

```js
test('徽章提示词：与成就目录一一对应', async () => {
  const { ACHIEVEMENTS } = await import('../../src/shared/growth.js');
  const { BADGE_PROMPTS } = await import('../../scripts/badge-prompts.mjs');
  assert.deepEqual(Object.keys(BADGE_PROMPTS).sort(), ACHIEVEMENTS.map((a) => a.id).sort());
});
test('徽章提示词：不含 emoji、不含换行', async () => {
  const { BADGE_PROMPTS } = await import('../../scripts/badge-prompts.mjs');
  for (const [id, s] of Object.entries(BADGE_PROMPTS)) {
    assert.ok(s && s.length > 3, `${id} 的主体词太短`);
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(s), `${id} 里有 emoji`);
    assert.ok(!s.includes('\n'), `${id} 里有换行`);
  }
});
```

Run: `node --test test/unit/badge-prompts.test.js`
Expected: PASS（这一步只是锁住表本身）

- [ ] **Step 3: 导出 `keyOutGreen`**

改 `scripts/gen-avatar.mjs`：把 `function keyOutGreen(...)` 改成 `export function keyOutGreen(...)`，其余不动。

- [ ] **Step 4: 写生成脚本**

创建 `scripts/gen-badges.mjs`，要点：

- `const HOST = argValue('--host', '127.0.0.1:8188')`
- `const SEED = Number(argValue('--seed', '42'))`
- `const ONLY = argValue('--only', '').split(',').filter(Boolean)`
- `const FORCE = process.argv.includes('--force')`
- `const OUT_DIR = join(ROOT, 'assets', 'badges')`
- `const OUT_SIZE = 256`
- `const GEN_SIZE = 1024`

`buildPrompt(id)` 拼成：

```
A round achievement medal badge, ${subject},
polished gold metal outer rim with a thin engraved inner ring,
ivory-white enamel center, subtle raised gold emblem of ${subject},
flat vector illustration, clean minimal design, centered, front view,
solid pure green (#00FF00) chroma key background,
no text, no letters, no numbers, no watermark
```

工作流（API 格式，节点 id 用字符串）：

```js
{
  '30': { class_type: 'CLIPLoader', inputs: { clip_name: 'qwen_3_4b.safetensors', type: 'lumina2', device: 'default' } },
  '29': { class_type: 'VAELoader', inputs: { vae_name: 'ae.safetensors' } },
  '28': { class_type: 'UNETLoader', inputs: { unet_name: 'z_image_turbo_bf16.safetensors', weight_dtype: 'default' } },
  '27': { class_type: 'CLIPTextEncode', inputs: { text: prompt, clip: ['30', 0] } },
  '33': { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['27', 0] } },
  '13': { class_type: 'EmptySD3LatentImage', inputs: { width: 1024, height: 1024, batch_size: 1 } },
  '11': { class_type: 'ModelSamplingAuraFlow', inputs: { model: ['28', 0], shift: 3 } },
  '3': { class_type: 'KSampler', inputs: { model: ['11', 0], seed, steps: 8, cfg: 1, sampler_name: 'res_multistep', scheduler: 'simple', positive: ['27', 0], negative: ['33', 0], latent_image: ['13', 0] } },
  '8': { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['29', 0] } },
  '9': { class_type: 'SaveImage', inputs: { filename_prefix: 'badge', images: ['8', 0] } },
}
```

流程：提交 `POST ${host}/prompt`（body `{ prompt: graph, client_id: 'badge-gen' }`）→ 轮询 `GET ${host}/history/${prompt_id}`（每 2 秒，最多 300 秒；出现 `status.completed === true` 或 `outputs` 即算完成）→ 从 `history[prompt_id].outputs['9'].images[0]` 拿 `{ filename, subfolder, type }` → `GET ${host}/view?filename=&subfolder=&type=` 取 PNG buffer → `decodePng` → `keyOutGreen` → `downsample(img, 256)` → `encodePng` → 写 `assets/badges/<id>.png`。

- 已有文件且没 `--force`：跳过并打印「跳过 <id>」。
- ComfyUI 连不上：打印「第 <id> 枚生成失败：<原因>」并 `process.exitCode = 1`，但**继续跑完剩下的**。
- 提示词表里没有的 id：打印错误并 `process.exitCode = 1`。
- 结束时打印总数与落盘目录。

- [ ] **Step 5: 生成 24 枚**

Run: `node scripts/gen-badges.mjs`
Expected: 24 行进度，最后打印 `已生成 24 枚徽章 → assets/badges`；`assets/badges/` 下有 24 个 png。

- [ ] **Step 6: 抽查一枚**

用 Read 工具看 `assets/badges/meet.png`：应是圆形金章、章心象牙白、**四角透明**（不是绿底）。若绿幕没抠干净，调整 `keyOutGreen` 的阈值（`GREEN_EXCESS_MIN` / `GREEN_EXCESS_MAX`）后重跑该枚。

- [ ] **Step 7: 提交**

```bash
git add scripts/badge-prompts.mjs scripts/gen-badges.mjs scripts/gen-avatar.mjs test/unit/badge-prompts.test.js assets/badges
git commit -m "feat(growth): 徽章素材改由 ComfyUI z-image 生成"
```

---

### Task 2: 徽章素材改成图片路径

**Files:**
- Modify: `src/renderer/growth/badges.js`
- Modify: `test/unit/growth-badges.test.js`

**Interfaces:**
- Produces: `src/renderer/growth/badges.js` 导出 `BADGE_IMG: Record<string, string>`（id → `/assets/badges/<id>.png`）与 `BADGE_GROUPS: string[]`（`'陪伴' | '签到' | '答题' | '等级' | '收集'`，按这个顺序）。
- Consumes: `scripts/badge-prompts.mjs` 的 id 集合（仅测试里比对）。

- [ ] **Step 1: 改写单测**

`test/unit/growth-badges.test.js` 改成：

```js
import assert from 'node:assert/strict';
import test from 'node:test';

test('徽章：24 枚都有图片路径', async () => {
  const { BADGE_IMG } = await import('../../src/renderer/growth/badges.js');
  assert.equal(Object.keys(BADGE_IMG).length, 24);
  for (const [id, src] of Object.entries(BADGE_IMG)) {
    assert.equal(src, `/assets/badges/${id}.png`);
  }
});

test('徽章：与成就目录一一对应', async () => {
  const { ACHIEVEMENTS } = await import('../../src/shared/growth.js');
  const { BADGE_IMG } = await import('../../src/renderer/growth/badges.js');
  assert.deepEqual(Object.keys(BADGE_IMG).sort(), ACHIEVEMENTS.map((a) => a.id).sort());
});

test('徽章：分组正好五组，顺序固定', async () => {
  const { BADGE_GROUPS } = await import('../../src/renderer/growth/badges.js');
  assert.deepEqual(BADGE_GROUPS, ['陪伴', '签到', '答题', '等级', '收集']);
});
```

另加一条：素材文件都在仓库里。

```js
test('徽章：素材文件都存在', async () => {
  const { access } = await import('node:fs/promises');
  const { BADGE_IMG } = await import('../../src/renderer/growth/badges.js');
  for (const [id, src] of Object.entries(BADGE_IMG)) {
    const file = new URL(`../../${src.slice(1)}`, import.meta.url);
    await access(file);   // 缺了就抛
  }
});
```

Run: `node --test test/unit/growth-badges.test.js`
Expected: FAIL（`BADGE_IMG` 还不存在）

- [ ] **Step 2: 改 `badges.js`**

删掉整个 SVG 绘制代码（`frame` / `dot` / `star` / `dotRow` / `starRow` / `CHECK` / `BUBBLE` / `BADGE_SVG`），改成：

```js
/**
 * 24 枚徽章的图片路径。
 *
 * 素材由 `scripts/gen-badges.mjs` 用 ComfyUI 的 z-image 生成（离线跑，
 * 产物进仓库）。运行时只读文件，不连 ComfyUI。
 */
export const BADGE_IMG = Object.freeze(
  Object.fromEntries(
    Object.keys(BADGE_PROMPTS).map((id) => [id, `/assets/badges/${id}.png`]),
  ),
);

/** 徽章分组，顺序即页面上的分区顺序。 */
export const BADGE_GROUPS = Object.freeze(['陪伴', '签到', '答题', '等级', '收集']);
```

`BADGE_PROMPTS` 从 `../../../scripts/badge-prompts.mjs` import——**不行**，`src/` 不能 import `scripts/`。改成在 `badges.js` 里直接写死 24 个 id 的数组：

```js
const BADGE_IDS = Object.freeze([
  'meet', 'hour1', 'day1', 'day7', 'day30', 'night',
  'streak3', 'streak7', 'streak30', 'check10', 'check50',
  'quiz1', 'quiz10', 'quiz50', 'quiz100', 'rate80',
  'lv5', 'lv10', 'lv20', 'lv30',
  'act10', 'act30', 'themes7', 'all24',
]);
```

（`src/` 与 `scripts/` 互不 import；id 的一致性由测试锁住。）

- [ ] **Step 3: 跑测试**

Run: `node --test test/unit/growth-badges.test.js`
Expected: PASS

- [ ] **Step 4: 提交**

```bash
git add src/renderer/growth/badges.js test/unit/growth-badges.test.js
git commit -m "feat(growth): 徽章素材改成 z-image 生成的图片"
```

---

### Task 3: 页面骨架——三 tab + 头图常驻 + 已解锁徽章条

**Files:**
- Modify: `src/renderer/growth/index.html`
- Modify: `src/renderer/growth/main.js`

**Interfaces:**
- Consumes: `src/renderer/growth/badges.js` 的 `BADGE_IMG`；`growthView()` 返回的 `view`（含 `achievements: [{id,name,group,hint,progress,goal,unlocked}]`）。
- Produces: DOM 结构 `#top`（含 `#meta` 与 `#unlocked-badges`）、`.tabs` 里的三个按钮 `[data-tab]`、三个面板 `#panel-overview` / `#panel-badges` / `#panel-collection`。

- [ ] **Step 1: 改 HTML 结构**

`index.html` 里 `#page` 改成：

```html
<div id="page">
  <div id="top">
    <img id="avatar" alt="">
    <div id="who">
      <div id="name">{name}</div>
      <div id="meta"></div>
      <div id="unlocked-badges"></div>
    </div>
  </div>

  <div class="tabs" role="tablist">
    <button type="button" class="tab" data-tab="overview" aria-selected="true">概览</button>
    <button type="button" class="tab" data-tab="badges" aria-selected="false">徽章</button>
    <button type="button" class="tab" data-tab="collection" aria-selected="false">收藏</button>
  </div>

  <section id="panel-overview" class="panel"></section>
  <section id="panel-badges" class="panel" hidden></section>
  <section id="panel-collection" class="panel" hidden></section>
</div>
```

把原来「签到」「奖励预告」「徽章」「foot」那几个 `.card` 从 `#page` 里挪进 `#panel-overview`；`#badges` 容器挪进 `#panel-badges`。

样式追加（都用 `--dp-*`）：

```css
.tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--dp-border-soft); }
.tab {
  font: inherit; padding: 6px 12px; cursor: pointer;
  background: none; border: none; border-bottom: 2px solid transparent;
  color: var(--dp-text-soft);
}
.tab[aria-selected='true'] { color: var(--dp-text); border-bottom-color: var(--dp-accent-strong); }
.panel { display: flex; flex-direction: column; gap: 14px; }
#unlocked-badges { display: flex; gap: 4px; overflow-x: auto; padding-top: 4px; }
#unlocked-badges:empty { display: none; }
#unlocked-badges img { width: 18px; height: 18px; flex: none; cursor: pointer; }
```

- [ ] **Step 2: 写 tab 切换与徽章条**

`main.js` 里加：

```js
const tabsEl = document.querySelector('.tabs');
const panels = {
  overview: el('panel-overview'),
  badges: el('panel-badges'),
  collection: el('panel-collection'),
};
let currentTab = 'overview';

function switchTab(name) {
  if (!panels[name]) return;
  currentTab = name;
  for (const btn of tabsEl.querySelectorAll('.tab')) {
    btn.setAttribute('aria-selected', String(btn.dataset.tab === name));
  }
  for (const [key, node] of Object.entries(panels)) node.hidden = key !== name;
}

tabsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.tab');
  if (btn) switchTab(btn.dataset.tab);
});
```

`renderUnlockedBadges(view)`：只画已解锁的，一枚都没有就清空（整条不出现）。

```js
function renderUnlockedBadges(view) {
  const box = el('unlocked-badges');
  box.replaceChildren();
  const list = (view.achievements || []).filter((a) => a.unlocked);
  for (const a of list) {
    const img = document.createElement('img');
    img.src = BADGE_IMG[a.id] || '';
    img.alt = '';
    img.title = a.name;
    img.addEventListener('click', () => { switchTab('badges'); focusBadge(a.id); });
    box.appendChild(img);
  }
}
```

`focusBadge(id)`：切到徽章 tab 后 `document.querySelector([data-badge="<id>"])` 滚进视野并加一个 `.flash` 类（2 秒后去掉）。

- [ ] **Step 3: 渲染时同步调用**

`render(view)` 里在设完 `#meta` 之后调用 `renderUnlockedBadges(view)`。

- [ ] **Step 4: 跑起来看一眼**

Run: `npm start`
Expected: 打开「Miya 的信息」，头图下有一条已解锁徽章（第一次只有「初次相遇」，因为 `createdAt > 0` 一开就达成）；三个 tab 能切。

- [ ] **Step 5: 提交**

```bash
git add src/renderer/growth/index.html src/renderer/growth/main.js
git commit -m "feat(growth): 信息页分三个 tab，头图下常驻已解锁徽章条"
```

---

### Task 4: 徽章 tab——五组分区 + 条件与进度

**Files:**
- Modify: `src/renderer/growth/main.js`
- Modify: `src/renderer/growth/index.html`

**Interfaces:**
- Consumes: `view.achievements`（每项含 `id/name/group/hint/progress/goal/unlocked/unlockedAt`）、`BADGE_IMG`、`BADGE_GROUPS`。
- Produces: `#panel-badges` 内按 `BADGE_GROUPS` 顺序渲染五组，每组 `.badge-group`（含 `.badge-group-title` 与 `.badge-grid`），每枚 `.badge[data-badge="<id>"]`。

- [ ] **Step 1: 渲染五组**

`renderBadges(view)` 改成：按 `BADGE_GROUPS` 分组，每组一个 `<div class="badge-group">`，标题写组名 + `（n / m）`（n = 该组已解锁数，m = 该组总数），下面一个 `.badge-grid` 放该组徽章。格子内容是 `<img src>`，未解锁加 `.locked` 类。格子保留 `data-badge` 属性（给 `focusBadge` 用），`title` 写名称。

未解锁的格子：`<img class="locked">`，CSS 沿用

```css
.badge.locked { opacity: 0.45; filter: grayscale(1); }
```

- [ ] **Step 2: 点一枚看条件与进度**

点格子 → 在 `#panel-badges` 顶部插一张 `.badge-detail` 卡片（已有则替换内容），写：

- 名称（`a.name`）
- 条件（`a.hint`）
- 进度：`formatProgress(a)`——按 `a.metric` 语义给出「已达成 / 目标」，用 `a.progress` 与 `a.goal` 比：已解锁显示「已解锁」，否则显示 `${a.progress} / ${a.goal}`（`goal` 是可读数字，如 7、30、80；`progress` 同单位）。
- 未解锁时补一句「未解锁」。

- [ ] **Step 3: 跑起来看一眼**

Run: `npm start`
Expected: 徽章 tab 五组分区、未解锁的灰章、点一枚出现条件与进度。

- [ ] **Step 4: 提交**

```bash
git add src/renderer/growth/index.html src/renderer/growth/main.js
git commit -m "feat(growth): 徽章按分组展示，点开看条件与进度"
```

---

### Task 5: 收藏 tab——已解锁动作 + 主题

**Files:**
- Modify: `src/main/index.js`（`growthPayload()`）
- Modify: `src/preload/index.cjs`
- Modify: `src/renderer/growth/index.html`
- Modify: `src/renderer/growth/main.js`
- Create: `test/unit/growth-collection.test.js`

**Interfaces:**
- Consumes: 主进程里的 `petMotions`、`isActionUnlocked(group)`、`readThemes(rootDir)`、`growth.isThemeUnlocked(id)`。
- Produces:
  - `growthPayload()` 额外返回 `motions: Array<{group: string, index: number, label: string, category: string}>`（**只含已解锁的**）与 `themes: Array<{id: string, label: string, unlockLevel: number, unlocked: boolean}>`。
  - preload 暴露 `growthPlayMotion(group, index)`。

- [ ] **Step 1: 写纯函数与单测**

把「过滤已解锁动作」与「主题解锁标记」做成可测的纯函数，放 `src/main/growth.js` 末尾：

```js
/**
 * 已解锁的动作清单（收藏页用）。
 *
 * 过滤口径与右键菜单一致：isActionUnlocked(group)。
 */
export function unlockedMotionList(motions, isUnlocked) {
  const list = Array.isArray(motions) ? motions : [];
  const out = [];
  for (const g of list) {
    if (!g || typeof g.group !== 'string' || !g.group) continue;
    if (typeof isUnlocked === 'function' && isUnlocked(g.group) === false) continue;
    for (const m of g.motions || []) {
      if (!m || !Number.isInteger(m.index)) continue;
      out.push({
        group: g.group,
        index: m.index,
        label: typeof m.label === 'string' && m.label ? m.label : g.group,
        category: typeof g.category === 'string' ? g.category : '',
      });
    }
  }
  return out;
}

/** 主题清单（收藏页用）：带上解锁等级与是否已解锁。 */
export function themeList(themes, isUnlocked) {
  const list = Array.isArray(themes) ? themes : [];
  return list.map((t) => ({
    id: t.id,
    label: t.label || t.id,
    unlockLevel: Number(t.unlockLevel) || 1,
    unlocked: typeof isUnlocked === 'function' ? isUnlocked(t.id) !== false : true,
  }));
}
```

`test/unit/growth-collection.test.js`：

```js
test('收藏：只留已解锁的动作', async () => {
  const { unlockedMotionList } = await import('../../src/main/growth.js');
  const motions = [
    { group: 'idle', category: '待机', motions: [{ index: 0, label: '呼吸' }] },
    { group: 'heart', category: '害羞', motions: [{ index: 1, label: '心动' }] },
  ];
  const out = unlockedMotionList(motions, (g) => g === 'idle');
  assert.equal(out.length, 1);
  assert.equal(out[0].group, 'idle');
  assert.equal(out[0].label, '呼吸');
});

test('收藏：动作缺 index 的丢掉', async () => {
  const { unlockedMotionList } = await import('../../src/main/growth.js');
  assert.deepEqual(unlockedMotionList([{ group: 'a', motions: [{ label: 'x' }] }], () => true), []);
});

test('收藏：主题带上解锁等级与状态', async () => {
  const { themeList } = await import('../../src/main/growth.js');
  const out = themeList([{ id: 'warm', label: '暖阳', unlockLevel: 1 }, { id: 'cool', label: '青岚', unlockLevel: 5 }], (id) => id === 'warm');
  assert.equal(out.length, 2);
  assert.equal(out[0].unlocked, true);
  assert.equal(out[1].unlocked, false);
  assert.equal(out[1].unlockLevel, 5);
});
```

Run: `node --test test/unit/growth-collection.test.js`
Expected: FAIL（函数还不存在）

- [ ] **Step 2: 实现并接线**

在 `src/main/growth.js` 里实现上面两个函数（`import` 不变）。

改 `src/main/index.js` 的 `growthPayload()`：

```js
return {
  ...view,
  personaName: currentPersonaName(),
  age: 18,
  avatar: currentAvatarUrl(),
  motions: unlockedMotionList(petMotions, isActionUnlocked),
  themes: themeList(await themesForGrowth(), (id) => growth?.isThemeUnlocked(id) !== false),
};
```

`growthPayload()` 目前是同步函数，主进程里 `readThemes(rootDir)` 是异步的。**做法**：在主进程启动时把主题清单缓存起来（`readThemes` 已经在设置页那侧被调用过，见 `src/main/themes.js` 的 `listThemes`）。改成 `growthPayload()` 返回时用已缓存的 `themeCatalog`；缓存由 `readThemes(rootDir)` 在启动时填充。若没缓存就退化成 `[]`（收藏页显示「暂无主题」）。

（**不要**把 `growthPayload()` 改成 async——它在 `broadcastGrowth()` 等处被同步使用。）

preload 加：

```js
growthPlayMotion: (group, index) => ipcRenderer.invoke('pet:growthPlayMotion', { group, index }),
```

主进程加 handler：

```js
ipcMain.handle('pet:growthPlayMotion', (_e, payload) => {
  const group = String(payload?.group || '');
  const index = Number(payload?.index);
  if (!group || !Number.isInteger(index)) return false;
  if (!isActionUnlocked(group)) return false;
  playMenuMotion(group, index);
  return true;
});
```

- [ ] **Step 3: 渲染收藏 tab**

`main.js` 里 `renderCollection(view)`：

- 动作：按 `category` 分组（空 category 的归「其他」），每组标题 + 动作名列表；每个动作名是一个按钮，点它调 `window.pet?.growthPlayMotion?.(m.group, m.index)`。
- 主题：逐行列 `label`；已解锁的行后面标「已解锁」，未解锁的标「Lv.N 解锁」。
- 没有已解锁动作时写一行「还没有解锁的动作」。

- [ ] **Step 4: 跑测试 + 跑起来看**

Run: `node --test test/unit/growth-collection.test.js` → PASS
Run: `npm start` → 收藏 tab 里能看到主题清单（Lv.1 时只有暖阳已解锁），点一个已解锁动作 Miya 会播。

- [ ] **Step 5: 提交**

```bash
git add src/main/growth.js src/main/index.js src/preload/index.cjs src/renderer/growth/index.html src/renderer/growth/main.js test/unit/growth-collection.test.js
git commit -m "feat(growth): 收藏页展示已解锁动作与主题解锁状态"
```

---

### Task 6: 端到端用例

**Files:**
- Modify: `test/e2e/growth.spec.js`

**Interfaces:**
- Consumes: Task 3–5 的 DOM 结构（`.tabs` / `.tab[data-tab]` / `#unlocked-badges` / `#panel-badges` / `#panel-collection`）。

- [ ] **Step 1: 改现有的成长页 e2e**

原用例断言 `#badges .badge` 有 24 个——现在徽章在徽章 tab 里、且分成五组。改成：切到徽章 tab 后 `growth.locator('#panel-badges .badge')` 仍为 24 个。

- [ ] **Step 2: 加新用例**

```js
test('成长页：三个 tab，头图下有已解锁徽章条', async () => {
  // 打开成长窗口后：
  // 1) 三个 tab 按钮都在
  // 2) #unlocked-badges 里有至少 1 张 img（初次相遇已达成）
  // 3) 切到徽章 tab，24 枚格子都在，五组标题都在
  // 4) 切到收藏 tab，看得到主题清单
});
```

- [ ] **Step 3: 跑**

Run: `npx playwright test test/e2e/growth.spec.js`
Expected: PASS（本机有多显示器相关的已知失败项，只看成长系统这几条）

- [ ] **Step 4: 提交**

```bash
git add test/e2e/growth.spec.js
git commit -m "test(growth): 成长页三 tab 的端到端用例"
```

---

## 收尾

- [x] 跑全量单测：`npm run test:unit` → 全绿（1375）
- [x] 跑成长页 e2e：`npx playwright test test/e2e/growth.spec.js` → 全绿（6）
- [x] 设计文档状态改成「已实现」

---

## 评审与修复（commit 7b9e924）

评审：0 Critical、6 Important、8 Minor。

**已修**

- `pet:growthPlayMotion` 补门禁：group/index 必须在本形象上报的清单里
  （新增纯函数 `canPlayMotion` + 4 条单测）。
- 新增 `pet:growthSetTheme`：收藏页点已解锁的主题就切过去，等级门禁在主进程。
- 各块按「内容签名」决定要不要重建 DOM：心跳推数据不再弄丢焦点、悬停态
  与头图徽章条的横向滚动位置。
- 徽章素材缺失时留占位圆并告警，不再静默留空白；e2e 断言 24 枚图全部加载成功。
- 徽章分组改为从成就数据派生：新增分组会露出来，不再被静默丢掉
  （另加一条单测锁住「成就的分组都在已知分组里」）。
- 收藏页分类为空时退回组名；进度文案补上单位（天/级/题/个）。
- tab 补 `role="tab"` 与 `aria-controls`。

**保留现状（判定）**

- 「Live2D 形象的动作全算已解锁」：门禁按 clip 设计，内置 Miya 之外的形象
  一律不受门禁（见 `src/shared/growth.js` 的 `unlockedActionIds`），
  收藏页与右键菜单用的是同一个口径，一致。
  徽章 `act10` / `act30` 数的是 clip，对 Live2D 永远不解锁——
  这是**既有**的成就指标问题，不是这次改动带来的。

**未做（minor）**

- 播放被门禁拒绝时没有提示。
- tab 的键盘方向键漫游。
- `growthPayload()` 装配 `motions` / `themes` 的主进程级单测。
