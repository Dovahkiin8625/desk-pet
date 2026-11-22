# 等级档位图标（生长线）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 给成长系统的等级加一套七档生长线图标，让等级在成长页、升级气泡、设置页里都用图标表示档位。

**Architecture:** 七个 24×24 线条 SVG 进 `src/shared/icons.js`（图标只有一份）；档位映射（等级 → 图标名）作为纯函数进 `src/shared/growth.js`；渲染层用现成的 `iconSvg()` 画；气泡正文是纯文本，所以给气泡加一个可选的 `level` 字段；设置页主题那格是原生 `<select>`，装不了 SVG，换成自绘下拉。

**Tech Stack:** Electron + 原生 ES 模块 + `node --test`（无测试框架）。

**Spec:** `docs/superpowers/specs/2026-11-22-level-tier-icons-design.md`

## Global Constraints

- 档位与阈值（写死，任何任务都不得改动）：Lv.1–5 种子 `level-seed` / Lv.6–10 芽 `level-sprout` / Lv.11–15 双叶 `level-leaves` / Lv.16–20 花苞 `level-bud` / Lv.21–25 开花 `level-bloom` / Lv.26–30 结果 `level-fruit` / Lv.31+ 满枝 `level-tree`。
- 图标一律 24×24、`fill="none"`、`stroke="currentColor"`、圆头圆角，描边宽度沿用 `src/renderer/ui/icons.js` 的 1.8。
- 不新增颜色变量：图标颜色走 `currentColor`，档位靠形状区分。
- 不用 emoji、不用 z-image 生成图。
- 显示形式统一是「图标 + `Lv.N`」，数字不省。
- 注释保持简洁，不写解释性注释；界面里不出现解释代码逻辑的文字。
- 不改等级门槛、经验曲线、成就条件。

## Review Focus

- 等级为 0 / 负数 / NaN（数据被写坏）→ `levelTier()` 不崩，返回第 1 档。
- 等级恰好落在档位边界（5、6、30、31）→ 档位切换正确，不差一档。
- 气泡消息没有 `level` 字段（绝大多数普通说话）→ 正文前后都不多出图标，DOM 结构不变。
- 设置页主题下拉：锁定主题点不动、键盘能选中已解锁项、选中后主题真的切了。
- 暗色主题下图标仍清晰（`currentColor` 走主题文字色）。

---

### Task 1: 七个档位图标 + 档位映射

**Files:**
- Modify: `src/shared/icons.js`（`ICONS` 里加七项）
- Modify: `src/shared/growth.js`（加 `LEVEL_TIERS`、`levelTier()`）
- Test: `test/unit/growth-level-tier.test.js`（新建）

**Interfaces:**
- Produces:
  - `src/shared/icons.js` → `ICONS['level-seed' | 'level-sprout' | 'level-leaves' | 'level-bud' | 'level-bloom' | 'level-fruit' | 'level-tree']`，值是 SVG 内部标记字符串（不含 `<svg>` 外壳）。
  - `src/shared/growth.js` → `export const LEVEL_TIERS: ReadonlyArray<{min:number; icon:string; label:string}>`（按 `min` 升序，7 条）；`export function levelTier(level: unknown): {min:number; icon:string; label:string}`——返回所在档的条目；等级非法（0 / 负数 / NaN / 非数）时返回第 1 档（`min:1`）。
  - `src/shared/growth.js` → `export function levelIconName(level: unknown): string`——`levelTier(level).icon` 的薄封装，渲染层用它拿图标名。

- [ ] **Step 1: 写失败的测试**

在 `test/unit/growth-level-tier.test.js` 新建，用 `node:test` + `node:assert/strict`，风格照 `test/unit/` 里其它文件（先读一个相邻测试文件对齐 import 写法与断言风格）。

断言：

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVEL_TIERS, levelTier, levelIconName } from '../../src/shared/growth.js';
import { ICONS } from '../../src/shared/icons.js';

test('档位表是七档且按门槛升序', () => {
  assert.equal(LEVEL_TIERS.length, 7);
  assert.deepEqual(LEVEL_TIERS.map((t) => t.min), [1, 6, 11, 16, 21, 26, 31]);
});

test('等级落在哪一档', () => {
  assert.equal(levelTier(1).icon, 'level-seed');
  assert.equal(levelTier(5).icon, 'level-seed');
  assert.equal(levelTier(6).icon, 'level-sprout');
  assert.equal(levelTier(10).icon, 'level-sprout');
  assert.equal(levelTier(11).icon, 'level-leaves');
  assert.equal(levelTier(15).icon, 'level-leaves');
  assert.equal(levelTier(16).icon, 'level-bud');
  assert.equal(levelTier(20).icon, 'level-bud');
  assert.equal(levelTier(21).icon, 'level-bloom');
  assert.equal(levelTier(25).icon, 'level-bloom');
  assert.equal(levelTier(26).icon, 'level-fruit');
  assert.equal(levelTier(30).icon, 'level-fruit');
  assert.equal(levelTier(31).icon, 'level-tree');
  assert.equal(levelTier(99).icon, 'level-tree');
});

test('非法等级退回第一档，不崩', () => {
  for (const bad of [0, -5, NaN, undefined, null, 'abc', {}]) {
    assert.equal(levelTier(bad).icon, 'level-seed');
  }
});

test('七个档位图标都在图标集里，且是线条 SVG 标记', () => {
  for (const t of LEVEL_TIERS) {
    const markup = ICONS[t.icon];
    assert.ok(markup, `缺少图标 ${t.icon}`);
    assert.ok(markup.length > 0);
    assert.ok(!markup.includes('<svg'), '图标标记里不该带 <svg> 外壳');
  }
});
```

- [ ] **Step 2: 跑测试，确认它失败**

Run: `node --test test/unit/growth-level-tier.test.js`
Expected: FAIL（`levelTier` 未导出 / `LEVEL_TIERS` 未导出）。

- [ ] **Step 3: 实现档位映射**

在 `src/shared/growth.js` 里加（放在 `levelFromExp` 附近）：

```js
/** 等级档位：每 5 级一档，图标名对应 shared/icons.js 里的线条 SVG。 */
export const LEVEL_TIERS = Object.freeze([
  { min: 1, icon: 'level-seed', label: '种子' },
  { min: 6, icon: 'level-sprout', label: '芽' },
  { min: 11, icon: 'level-leaves', label: '双叶' },
  { min: 16, icon: 'level-bud', label: '花苞' },
  { min: 21, icon: 'level-bloom', label: '开花' },
  { min: 26, icon: 'level-fruit', label: '结果' },
  { min: 31, icon: 'level-tree', label: '满枝' },
]);

/** 等级落在哪一档。等级非法时退回第一档。 */
export function levelTier(level) {
  const lv = Math.floor(Number(level));
  if (!Number.isFinite(lv) || lv < 1) return LEVEL_TIERS[0];
  let hit = LEVEL_TIERS[0];
  for (const t of LEVEL_TIERS) if (lv >= t.min) hit = t;
  return hit;
}

/** 该等级的档位图标名。 */
export function levelIconName(level) {
  return levelTier(level).icon;
}
```

注意 `Number(null)` 是 0、`Number(undefined)` 是 `NaN`、`Number({})` 是 `NaN`，上面这份实现对测试里的全部非法输入都返回第 1 档。

- [ ] **Step 4: 画七个图标**

在 `src/shared/icons.js` 的 `ICONS` 里加七项（`// —— 等级档位 ——` 分组下），全部 24×24 线条风格：

- `level-seed`：一粒种子 + 一条根。`<ellipse cx="12" cy="14" rx="3.1" ry="3.9"></ellipse><path d="M12 17.9v2.1"></path>`
- `level-sprout`：地线 + 弯茎 + 一片子叶。`<path d="M4 19.5h16"></path><path d="M12 19.5c0-4.6 1.1-7.6 3.2-9.5"></path><path d="M15.2 10c2.7.3 4.5-1 4.9-3.5-2.7-.2-4.5 1-4.9 3.5z"></path>`
- `level-leaves`：地线 + 直茎 + 两片子叶。`<path d="M4 19.5h16"></path><path d="M12 19.5v-9.4"></path><path d="M12 12.9c-2.7.3-4.6-1-5-3.6 2.7-.2 4.6 1 5 3.6z"></path><path d="M12 11.4c2.7.3 4.6-1 5-3.6-2.7-.2-4.6 1-5 3.6z"></path>`
- `level-bud`：地线 + 茎 + 水滴状花苞 + 萼。`<path d="M4 19.5h16"></path><path d="M12 19.5v-5.1"></path><path d="M12 14.4c-2.3-2.2-3.5-4.4-3.3-6.6 2.6.2 3.8 1 3.3 2.4.5-1.4 1.7-2.2 3.3-2.4.2 2.2-1 4.4-3.3 6.6z"></path>`
- `level-bloom`：五瓣花 + 花心 + 茎 + 一片叶。`<circle cx="12" cy="5.9" r="2.1"></circle><circle cx="15" cy="8.1" r="2.1"></circle><circle cx="13.9" cy="11.6" r="2.1"></circle><circle cx="10.1" cy="11.6" r="2.1"></circle><circle cx="9" cy="8.1" r="2.1"></circle><circle cx="12" cy="9" r="1" fill="currentColor" stroke="none"></circle><path d="M12 12.8V19.5"></path><path d="M4 19.5h16"></path>`
- `level-fruit`：地线 + 茎 + 果实 + 两片叶。`<path d="M4 19.5h16"></path><path d="M12 19.5v-9.3"></path><circle cx="12" cy="7.3" r="3.3"></circle><path d="M12 4V5.9"></path><path d="M12 14.2c-2.7.3-4.6-1-5-3.6 2.7-.2 4.6 1 5 3.6z"></path><path d="M12 12.8c2.7.3 4.6-1 5-3.6-2.7-.2-4.6 1-5 3.6z"></path>`
- `level-tree`：树干 + 树冠 + 两颗果。`<path d="M12 19.5v-5.6"></path><path d="M12 13.9c-3.7 0-6.3-2.4-6.3-5.4 0-3 2.8-5.3 6.3-5.3s6.3 2.3 6.3 5.3c0 3-2.6 5.4-6.3 5.4z"></path><circle cx="9.5" cy="9.2" r="1.1"></circle><circle cx="14.3" cy="10.6" r="1.1"></circle>`

画完自己看一眼：每个形状要在 14px 下还认得出，档位之间一眼能分辨。

- [ ] **Step 5: 跑测试，确认全过**

Run: `node --test test/unit/growth-level-tier.test.js`
Expected: PASS（4 个 test 全过）。

- [ ] **Step 6: 跑一遍全量单测，确认没弄坏别的**

Run: `npm run test:unit`
Expected: 全部通过（若原本就有失败的用例，记录下来并与 `git stash` 后的干净树对比）。

- [ ] **Step 7: 提交**

```bash
git add src/shared/icons.js src/shared/growth.js test/unit/growth-level-tier.test.js
git commit -m "feat(growth): 等级档位图标与映射"
```

---

### Task 2: 成长页三处插图标

**Files:**
- Modify: `src/renderer/growth/main.js`
- Modify: `src/renderer/growth/index.html`（加样式）

**Interfaces:**
- Consumes: Task 1 的 `levelIconName(level)`（`src/shared/growth.js`）、`iconSvg(name, {className, title})`（`src/renderer/ui/icons.js`）。
- Produces: 无新导出。

- [ ] **Step 1: 读现有渲染代码，确认接入点**

读 `src/renderer/growth/main.js` 的 `render()`、`renderRewards()`、`renderCollection()` 与 `index.html` 的 `#meta` / `#rewards` / `.theme-item` 样式。

- [ ] **Step 2: 加样式**

`src/renderer/growth/index.html` 的 `<style>` 里加：

```css
.lv-icon { display: inline-flex; align-items: center; vertical-align: -0.15em; margin-right: 2px; }
.lv-icon svg { width: 1em; height: 1em; }
```

图标尺寸跟字号走（`1em`），跟界面里其它图标一致。

- [ ] **Step 3: 头部那行**

`render()` 里把

```js
metaEl.textContent = `${view.age || 18} 岁 · Lv.${view.level} · 陪伴 ${formatDuration(view.runtimeMs)}`;
```

改成图标 + 文本混排：`#meta` 变成 `<span>` 容器（`index.html` 里 `<div id="meta"></div>` 保持不变即可），用 `replaceChildren()` 依次放入：文本节点 `` `${view.age || 18} 岁 · ` ``、图标 span、`textContent = `Lv.${view.level}` 的 span、文本节点 `` ` · 陪伴 ${formatDuration(view.runtimeMs)}` ``。

图标 span：`const s = document.createElement('span'); s.className = 'lv-icon'; s.append(iconSvg(levelIconName(view.level), { title: `等级 ${levelTier(view.level).label}` }));`

- [ ] **Step 4: 奖励预告那几行**

`renderRewards()` 里，把等级那格 `<span class="lv">Lv.N</span>` 改成「图标 + Lv.N」：等级格内先放图标 span，再放文本 `Lv.${r.level}`。

- [ ] **Step 5: 收藏 tab 的主题行**

`renderCollection()` 里 `state.textContent = t.unlocked ? '已解锁' : `Lv.${t.unlockLevel} 解锁`;` 这一格：未解锁时前面加一个 `levelIconName(t.unlockLevel)` 的图标 span，解锁时不加（已解锁主题没有解锁等级这一说——若 `t.unlockLevel` 存在且已解锁，也可以显示图标，取一致做法：显示图标）。

- [ ] **Step 6: 手动验证**

启动应用（`npm start`），打开成长页，确认：头部有图标且随等级换形；奖励预告每行左边有图标；收藏 tab 的主题行有图标；切换暗色主题后图标仍清晰。

- [ ] **Step 7: 提交**

```bash
git add src/renderer/growth/main.js src/renderer/growth/index.html
git commit -m "feat(growth): 信息页等级处显示档位图标"
```

---

### Task 3: 升级气泡带图标

**Files:**
- Modify: `src/main/index.js`（`onLevelUp`）
- Modify: `src/renderer/bubble/main.js`（消息渲染）
- Modify: `src/renderer/bubble/index.html`（消息样式）

**Interfaces:**
- Consumes: Task 1 的 `levelIconName(level)`。
- Produces: 主进程 → 气泡窗口的消息多一个可选字段 `level: number`。不带 `level` 的消息渲染结果与现在完全一致（正文前后无图标）。

- [ ] **Step 1: 主进程传 level**

`src/main/index.js` 的 `onLevelUp: ({ level, unlockedActions: ids }) => {` 里，`bubble?.show?.({ text: ..., ttlMs: 8000 })` 的对象加 `level`。

- [ ] **Step 2: 气泡渲染层支持 level**

`src/renderer/bubble/main.js` 里，正文赋值处（`textEl.textContent = message.text || '';`）改成：若 `message.level` 是正数，先在 `textEl` 前插一个图标元素。

实现方式：`textEl` 的父节点是气泡正文容器；用 `replaceChildren()` 清掉后按顺序放入：图标 span（`class="lv-icon"`，内含 `iconSvg(levelIconName(message.level))`）、文本节点 `message.text`。

注意：`textEl.textContent = ...` 这类赋值在流式消息（`openStream` / `endStream`）里也有——**流式路径不插图标**（升级提示不走流式）。只改普通消息路径。

图标里的 `iconSvg` 从 `../ui/icons.js` 导入（气泡渲染层已在 `src/renderer/` 下，路径 `../ui/icons.js`）。

- [ ] **Step 3: 加样式**

`src/renderer/bubble/index.html` 的 `<style>` 里加：

```css
.lv-icon { display: inline-flex; align-items: center; vertical-align: -0.15em; margin-right: 4px; }
.lv-icon svg { width: 1em; height: 1em; }
```

- [ ] **Step 4: 验证**

手动：把等级调到 31 以上（改 `userData/growth.json` 的 `level` 后重启），确认气泡里出现图标；普通说话气泡里没有图标、文本位置不变。

- [ ] **Step 5: 提交**

```bash
git add src/main/index.js src/renderer/bubble/main.js src/renderer/bubble/index.html
git commit -m "feat(growth): 升级气泡带等级档位图标"
```

---

### Task 4: 设置页主题自绘下拉

**Files:**
- Modify: `src/settings/index.html`
- Modify: `src/settings/main.js`

**Interfaces:**
- Consumes: Task 1 的 `levelIconName(level)`；主进程已有的 `window.pet.themes()`（返回 `{id, label, unlocked, unlockLevel}` 数组）。
- Produces: 设置页里一个自绘下拉，取代 `themeSelect`（原生 `<select id="themeSelect">` 移除）。

- [ ] **Step 1: 读设置页现状**

读 `src/settings/index.html` 的「界面配色 → 主题」那一段与 `src/settings/main.js` 的 `fillThemeSelect()` / `setTheme()` / `refreshThemeList()` / `themeSelect` 的 change 监听，确认主题是怎么写回的（`window.pet.setTheme` 之类）。

- [ ] **Step 2: 结构改成自绘下拉**

`index.html`：

```html
<div class="field">
  <label id="themeLabel">主题</label>
  <div class="control">
    <div class="dropdown" id="themeDropdown">
      <button type="button" class="dropdown-btn" id="themeButton" aria-haspopup="listbox" aria-expanded="false"></button>
      <div class="dropdown-menu" id="themeMenu" role="listbox" hidden></div>
    </div>
  </div>
</div>
```

按钮里显示当前主题的「图标 + 名称」；展开后每行一项：左边是该主题解锁等级的档位图标（`unlockLevel` 存在时；主题自己解锁等级为 1 时也显示第一档图标），右边是状态文字（`已选` / `Lv.N 解锁`）。锁定行灰、不可点。

- [ ] **Step 3: 交互**

`main.js`：

- `fillThemeSelect()` 改成 `fillThemeMenu()`：填 `themeMenu` 的行，每行 `data-theme-id`。
- 按钮点击：展开/收起 `themeMenu`，同步 `aria-expanded`。
- 点击菜单外（`document` 的 click）收起；`Escape` 收起。
- 键盘：按钮上 `ArrowDown` 打开菜单并聚焦第一项；菜单里 `ArrowUp`/`ArrowDown` 在可选项之间移动，`Enter`/`Space` 选中，`Tab` 收起。
- 选一项：调原来 `themeSelect` change 里的那段（写回设置 + 广播），然后收起菜单并把按钮文字更新成新选中的主题。
- `setTheme(theme)` 改成更新按钮文字而不是 `themeSelect.value`。
- 锁定项：`disabled`，点击不响应。

- [ ] **Step 4: 样式**

`index.html` 的 `<style>` 里加 `.dropdown` / `.dropdown-btn` / `.dropdown-menu` / `.dropdown-item`（含 `.locked`、`.current` 状态）。颜色全部用 `var(--dp-*)`：底色 `--dp-surface`、边框 `--dp-border`、文字 `--dp-text`、弱文字 `--dp-text-soft`、选中 `--dp-accent-strong`。尺寸跟设置页其它控件一致。

- [ ] **Step 5: 验证**

手动：设置页展开下拉，看到每行左侧图标；锁定主题灰且点了没反应；选一个已解锁主题，主题真的切了；等级到 15 时列表自动刷新（`onGrowthData` 已挂在 `refreshThemeList()` 上，确认它也刷新按钮文字）。

- [ ] **Step 6: 提交**

```bash
git add src/settings/index.html src/settings/main.js
git commit -m "feat(settings): 主题改自绘下拉，锁定项带等级图标"
```

---

### Task 5: 验收

**Files:**
- 无代码改动（除非发现问题）。

- [ ] **Step 1: 全量单测**

Run: `npm run test:unit`
Expected: 全过。

- [ ] **Step 2: 逐条对验收标准**

1. 成长页头部有档位图标，等级跨 5/10/15/20/25/30 时换形。
2. 奖励预告、收藏 tab 主题行、升级气泡、设置页主题下拉都有图标。
3. 图标是线条风格、随主题换色（暗色主题下清晰）。
4. 设置页下拉：锁定项灰且不可点，选主题生效。
5. 气泡其它消息不受影响、没有多余图标。
6. 单测覆盖档位边界与非法等级。

- [ ] **Step 3: 截图存档**

用 Electron 的 `capturePage`（`scripts/` 下若有现成脚本就用；没有就临时写一个）截成长页头部、设置页下拉展开、气泡升级提示三张，放进 `docs/` 下或直接给用户看。

- [ ] **Step 4: 提交（只提交本次动过的文件）**

```bash
git add docs/ <截图放的地方>
git commit -m "docs(growth): 等级档位图标的验收截图"
```
