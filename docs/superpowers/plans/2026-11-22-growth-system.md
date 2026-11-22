# Miya 成长系统 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 给桌宠加一套养成系统：挂机/签到/答题三条经验来源、等级解锁人物动作与主题、24 枚成就徽章，以及一个可从面板头像与右键菜单进入的「Miya 的信息」窗口。

**Architecture:** 成长系统是**宿主自带功能**，不是插件（见 spec §4）。分三层：
`src/shared/growth.js` 是纯函数（经验曲线、解锁表、成就判定、答题元数据解析），
不引 electron，可单测；`src/main/growth.js` 是运行时（读�� `userData/growth.json`、
结算、升级事件）；界面分两处——`src/renderer/growth/` 画成长窗口，
`src/renderer/panel/` 的搜索框左侧挂头像。动作门禁卡三处（右键菜单、喂给模型的
动作表、渲染层播放），主题门禁在设置页的下拉里。

**Tech Stack:** Electron 45 / Node 20+ / 原生 ESM / `node:test`（单元）/ Playwright（e2e）
**Spec:** `docs/superpowers/specs/2026-11-22-growth-system-design.md`

## Global Constraints

- **不新增依赖**：`package.json` 的 dependencies 一个都不加。
- **中文注释**：解释「为什么」，不解释「是什么」；不写本次改动之外的历史说明。
- **界面文案**：凡指代 Miya 的地方写 `{name}` 占位符（`src/shared/personaName.js` 的机制）；
  内部标识（`DESK_PET_*`、`growth*`）不改成 `{name}`。
- **颜色**：一律 `var(--dp-*)`（`src/renderer/ui/theme.css`）；**不新增颜色变量**，
  不写死颜色值；**不用 emoji**（徽章自绘 SVG）。
- **图标**：复用 `src/shared/icons.js` 的名字；新增徽章是自绘 SVG，不进图标集。
- **落盘**：成长数据走 `src/main/store.js` 的 `writeJson`（原子写：先 .tmp 再 rename）。
- **纯数据文件**：不引 electron 的模块才能进 `src/shared/`。
- **单测命令**：`npm run test:unit`（`node --test "test/unit/**/*.test.js"`）。
- **e2e 命令**：`npx playwright test test/e2e/growth.spec.js`。
- **提交信息**：`feat: …` / `fix: …`，中文正文。
- **动宿主前先看 spec**：本计划全部落在宿主（`src/`），不新增插件目录。

## Review Focus

以下五类输入 spec 提到了但没写死行为，每一条都有测试钉在对应任务里：

1. **成长数据文件损坏/被截断** → 当新档（Lv.1）继续，不抛错、不静默清空用户别的设置。→ Task 2
2. **模型出的题格式不对**（选项不足 2 个、`answer` 不在 `options` 里）→ 当作没出题：不弹卡、不扣分、不留痕。→ Task 1、Task 5
3. **用户导入的形象没有头像 png** → 面板与成长页退回应用图标 `assets/icons/icon.png`，**不许出现裂图**。→ Task 8
4. **离线超过 8 小时后回来** → 只补 8 小时的经验，不能一路补到满级。→ Task 1、Task 2
5. **用户把系统时钟往回调** → 同一个日期只能签到一次，连续天数不能靠改时间刷。→ Task 1

---

### Task 1: 成长核心纯函数

**Files:**
- Create: `src/shared/growth.js`
- Test: `test/unit/growth.test.js`

**Interfaces:**
- Consumes: `orderClipCategories(categories)` from `src/shared/video.js`（分类排序）。
- Produces（后续任务都依赖这些名字与形状）：

```js
export const IDLE_EXP_PER_MINUTE = 2;      // 每分钟挂机经验
export const MAX_OFFLINE_MINUTES = 480;     // 离线最多补 8 小时
export const CHECKIN_EXP = 30;              // 签到基础经验
export const CHECKIN_STREAK_BONUS = 5;      // 连续每多一天 +5
export const MAX_STREAK_BONUS = 50;         // 连续加成上限
export const QUIZ_CORRECT_EXP = 20;         // 答对
export const QUIZ_WRONG_EXP = 5;            // 答错

export function levelThreshold(level)          // (number) → number，升级到 level+1 所需经验
export function levelFromExp(exp)               // (number) → {level, into, need, ratio}
export function dateKey(ts)                     // (number) → 'YYYY-MM-DD'（本地时区）
export function defaultGrowthState(now)         // (number) → state
export function sanitizeGrowthState(raw, now)   // (any, number) → state
export function settleIdle(state, now)          // (state, number) → {state, gained, levels}
export function grantExp(state, amount, now)    // (state, number, number) → {state, gained, levels}
export function doCheckin(state, ts, now)       // (state, number, number) → {state, ok, reason, gained}
export function grantQuiz(state, correct, now)  // (state, boolean, number) → {state, gained}
export const ACHIEVEMENTS                        // [{id, name, group, hint, metric, goal}]
export function achievementProgress(state, now) // (state, number) → {id: number}[]
export function evaluateAchievements(state, now)// (state, number) → {state, unlocked: string[]}
export function buildActionUnlockPlan(clips)    // (clip[]) → {free: string[], levels: {id: level}}
export function unlockedActionIds(state, clips) // (state, clip[]) → string[]
export const THEME_UNLOCKS                      // {warm:1, cool:5, ink:10, salt:15, sakura:20, moss:25, night:30}
export function isThemeUnlocked(state, themeId) // (state, string) → boolean
export function parseQuizMeta(meta)             // (any) → {question, options, answer} | null
```

- state 形状（`defaultGrowthState` 与 `sanitizeGrowthState` 都产出它）：

```js
{
  version: 1,
  exp: 0, level: 1,
  createdAt: 0,        // 首次启用时间戳
  lastSettleAt: 0,     // 上次结算时间戳
  runtimeMs: 0,        // 累计陪伴时长（毫秒）
  checkin: { lastDate: '', streak: 0, bestStreak: 0, total: 0 },
  quiz: { asked: 0, answered: 0, correct: 0 },
  achievements: {},    // { 徽章 id: 解锁时间戳 }
  unlockedActions: {}, // { 动作 id: 解锁时的等级 }
}
```

- [ ] **Step 1: 写失败的测试**

`test/unit/growth.test.js`（`node:test` + `node:assert/strict`，与 `test/unit/themes.test.js` 同风格）：

```js
test('等级门槛：L1→2 要 100 点，之后逐级递增', () => {
  assert.equal(levelThreshold(1), 100);
  assert.equal(levelThreshold(2), 160);
  assert.ok(levelThreshold(10) > levelThreshold(9));
});

test('经验换等级：跨过门槛升一级，一次涨很多会连升', () => {
  assert.equal(levelFromExp(0).level, 1);
  assert.equal(levelFromExp(99).level, 1);
  assert.equal(levelFromExp(100).level, 2);
  assert.equal(levelFromExp(100 + levelThreshold(2) + levelThreshold(3)).level, 4);
  const v = levelFromExp(100);
  assert.equal(v.into, 100);
  assert.equal(v.need, levelThreshold(1));
});

test('挂机经验：按分钟算', () => {
  const s = defaultGrowthState(0);
  const r = settleIdle({ ...s, lastSettleAt: 0 }, 10 * 60 * 1000);
  assert.equal(r.gained, 20);
});

test('挂机经验：离线最多补 8 小时', () => {
  const s = defaultGrowthState(0);
  const r = settleIdle({ ...s, lastSettleAt: 0 }, 100 * 60 * 60 * 1000);
  assert.equal(r.gained, IDLE_EXP_PER_MINUTE * MAX_OFFLINE_MINUTES);
});

test('签到：第一次 +30，第二次同一天无效', () => {
  const s = defaultGrowthState(0);
  const a = doCheckin(s, 1000, 1000);
  assert.equal(a.ok, true);
  assert.equal(a.gained, CHECKIN_EXP);
  assert.equal(a.state.checkin.streak, 1);
  const b = doCheckin(a.state, 1000, 1000);
  assert.equal(b.ok, false);
  assert.equal(b.reason, 'already');
});

test('签到：连续第二天多拿 5，漏一天后连续归零、累计不减', () => {
  const s = defaultGrowthState(0);
  const day1 = new Date(2026, 10, 22, 10, 0, 0).getTime();
  const day2 = new Date(2026, 10, 23, 10, 0, 0).getTime();
  const day4 = new Date(2026, 10, 25, 10, 0, 0).getTime();
  const a = doCheckin(defaultGrowthState(0), day1, day1);
  const b = doCheckin(a.state, day2, day2);
  assert.equal(b.gained, CHECKIN_EXP + CHECKIN_STREAK_BONUS);
  const c = doCheckin(b.state, day4, day4);
  assert.equal(c.state.checkin.streak, 1);
  assert.equal(c.state.checkin.total, 3);
});

test('答题：答对 +20，答错 +5', () => {
  assert.equal(grantQuiz(defaultGrowthState(0), true, 0).gained, 20);
  assert.equal(grantQuiz(defaultGrowthState(0), false, 0).gained, 5);
});

test('成就：24 枚，每枚有名字与指标；达成才解锁', () => {
  assert.equal(ACHIEVEMENTS.length, 24);
  for (const a of ACHIEVEMENTS) {
    assert.ok(a.id && a.name && a.hint && a.metric && a.goal > 0);
  }
  const s = { ...defaultGrowthState(0), checkin: { lastDate: '', streak: 7, bestStreak: 7, total: 7 } };
  const r = evaluateAchievements(s, 0);
  assert.ok(r.unlocked.includes('streak7'));
});

test('动作解锁表：Lv.1 只有 3 个待机，其余按级排开', () => {
  const clips = [
    { id: 'i1', category: '待机与呼吸', semantic: 'idle' },
    { id: 'i2', category: '待机与呼吸', semantic: 'idle' },
    { id: 'i3', category: '待机与呼吸', semantic: 'idle' },
    { id: 'i4', category: '待机与呼吸', semantic: 'idle' },
    { id: 'h1', category: '开心与喜悦', semantic: '' },
  ];
  const plan = buildActionUnlockPlan(clips);
  assert.deepEqual(plan.free, ['i1', 'i2', 'i3']);
  assert.equal(plan.levels.i4, 2);
  assert.equal(plan.levels.h1, 3);
});

test('动作解锁表：不是内置 Miya 的模型全部可用', () => {
  const ids = unlockedActionIds(defaultGrowthState(0), [{ id: 'x', category: 'c', semantic: '' }]);
  assert.deepEqual(ids, ['x']);
});

test('主题解锁：warm 默认，cool 要 Lv.5', () => {
  const s = defaultGrowthState(0);
  assert.equal(isThemeUnlocked(s, 'warm'), true);
  assert.equal(isThemeUnlocked(s, 'cool'), false);
  assert.equal(isThemeUnlocked({ ...s, level: 5 }, 'cool'), true);
});

test('答题元数据：格式对了才认，缺项一律不认', () => {
  assert.equal(parseQuizMeta(null), null);
  assert.equal(parseQuizMeta({ question: 'q', options: ['a'], answer: 'a' }), null);
  assert.equal(parseQuizMeta({ question: 'q', options: ['a', 'b'], answer: 'c' }), null);
  const ok = parseQuizMeta({ question: 'q', options: ['a', 'b'], answer: 'b' });
  assert.deepEqual(ok, { question: 'q', options: ['a', 'b'], answer: 'b' });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --test test/unit/growth.test.js`
Expected: FAIL —— `Cannot find module '.../src/shared/growth.js'`

- [ ] **Step 3: 实现 `src/shared/growth.js`**

要点（其余按函数名直译）：

- `levelThreshold(level) = 100 + 50*(level-1) + 10*(level-1)**2`；
  `levelFromExp` 用「累计阈值」求等级：`cum(L) = Σ_{i=1}^{L-1} levelThreshold(i)`，
  `level` = 最大的满足 `cum(L) <= exp` 的 L；`into = exp - cum(L)`，`need = levelThreshold(L)`，
  `ratio = need ? into/need : 0`。
- `dateKey(ts)` 用**本地时区**（`getFullYear/getMonth/getDate`）拼 `YYYY-MM-DD`。
- `doCheckin`：`lastDate === dateKey(now)` → `{ok:false, reason:'already'}`；
  否则 `streak = (lastDate === 前一天的 dateKey) ? streak + 1 : 1`，
  `bestStreak = max(bestStreak, streak)`，`total += 1`，
  `gained = CHECKIN_EXP + min(streak, 10) * CHECKIN_STREAK_BONUS`（上限 `MAX_STREAK_BONUS`）。
- `settleIdle(state, now)`：`minutes = min(MAX_OFFLINE_MINUTES, floor((now - lastSettleAt)/60000))`，
  `gained = minutes * IDLE_EXP_PER_MINUTE`；同时 `runtimeMs += (now - lastSettleAt)`（**不封顶**，
  陪伴时长是累计的）；`lastSettleAt = now`。
- `buildActionUnlockPlan(clips)`：先按 `orderClipCategories` 把分类排好，同分类内保持原顺序；
  取前 3 个 `semantic === 'idle'` 的为 `free`（不足 3 个则取前 3 个 clip）；其余按下表定级：
  第 0–17 个（18 个）→ Lv.2–10，每级 2 个（`level = 2 + floor(i/2)`）；
  第 18 个起 → `level = 11 + floor((i-18)/3)`。
- `unlockedActionIds(state, clips)`：**只有 `clips` 全部来自内置 Miya 时**才套解锁表
  （判定：`clips` 的 id 集合 ⊆ 内置 Miya 的 clip id 集合，见 Task 3 的常量
  `BUILTIN_MIYA_CLIP_IDS`）；否则全部返回。已解锁的记在 `state.unlockedActions` 里，
  一旦解锁过就永远算解锁（等级表往后挪也不收回）。
- `ACHIEVEMENTS`：24 项，每项 `{id, name, group, hint, metric, goal}`；
  `metric` 取值限定为
  `'enabled' | 'runtimeMs' | 'streak' | 'checkinTotal' | 'quizAnswered' | 'quizCorrect' | 'quizRate' | 'level' | 'unlockedActions' | 'themes'`。
  清单（id / 名字 / 组 / 指标 / 门槛）：
  陪伴：`meet`(初次相遇/enabled/1)、`hour`(陪伴一小时/runtimeMs/3600000)、
  `day1`(陪伴一天/runtimeMs/86400000)、`day7`(陪伴七天/runtimeMs/604800000)、
  `day30`(陪伴三十天/runtimeMs/2592000000)、`night`(深夜陪伴/runtimeMs/1)；
  签到：`streak3`、`streak7`、`streak30`(streak)、`check10`、`check50`(checkinTotal)；
  答题：`quiz1`(首次答题/quizAnswered/1)、`quiz10`、`quiz50`、`quiz100`(quizAnswered)、
  `rate80`(正确率八成/quizRate/80)；
  等级：`lv5`、`lv10`、`lv20`、`lv30`(level)；
  收集：`act10`、`act30`、`act60`(unlockedActions)、`themes7`(themes/7)、`all24`(all/24)。
- `evaluateAchievements(state, now)`：逐项算进度，达到门槛且没解锁过 → 写进
  `state.achievements[id] = now`，返回新解锁的 id 列表。
  `quizRate` = `correct/answered*100`（answered 为 0 时进度 0）；`all24` 的进度 = 已解锁徽章数；
  `night` 的判定：调用方在深夜（本地 0–5 点）触发结算时传 `now` 即可，
  进度取 `runtimeMs > 0 ? 1 : 0`（深夜那一次的结算就算达成）。
- `parseQuizMeta(quiz)`：参数**就是题目对象本身**（`meta.quiz` 的值），它的
  `question` 是非空字符串、
  `options` 是 2–4 个非空字符串、`answer` 命中其中一个选项 —— 三者都成立才返回
  `{question, options, answer}`，否则返回 `null`。

- [ ] **Step 4: 跑测试确认通过**

Run: `node --test test/unit/growth.test.js`
Expected: PASS（12 个测试全过）

- [ ] **Step 5: 提交**

```bash
git add src/shared/growth.js test/unit/growth.test.js
git commit -m "feat(growth): 成长核心纯函数（经验曲线、解锁表、成就判定、答题解析）"
```

---

### Task 2: 成长运行时与存盘

**Files:**
- Create: `src/main/growth.js`
- Modify: `src/main/settings.js`（加 `growthEnabled` 字段与规整）
- Test: `test/unit/growth-runtime.test.js`

**Interfaces:**
- Consumes: Task 1 的全部导出。
- Produces:

```js
// src/main/growth.js
export function createGrowth({
  userDataDir,
  isEnabled,        // () => boolean，读 settings.growthEnabled
  onChange,         // (state) => void，状态变了（解锁/升级/签到）
  onLevelUp,        // ({ level, unlockedActions, unlockedThemes }) => void
  onQuiz,           // ({ question, options, answer }) => void，宿主去弹卡片
  now,              // () => number，可注入（测试用）
}) => {
  state,            // () => 当前 state
  view,             // () => 给成长窗口的快照（见下）
  settle,           // () => 结算一次挂机经验
  checkin,          // () => {ok, reason, gained, view}
  recordQuiz,       // (correct: boolean) => {gained, view}
  unlockedActionIds,// () => string[]
  isThemeUnlocked,  // (themeId: string) => boolean
  setEnabled,       // (on: boolean) => void
  start,            // () => void，起 60 秒心跳
  stop,             // () => void
  dispose,          // () => void
}
```

`view()` 的形状（成长窗口与设置页都看它）：

```js
{
  enabled: true,
  level: 1, exp: 0, into: 0, need: 100, ratio: 0,
  runtimeMs: 0, createdAt: 0,
  checkin: { lastDate: '', streak: 0, bestStreak: 0, total: 0, canCheckin: true },
  quiz: { asked: 0, answered: 0, correct: 0 },
  achievements: [{ id, name, group, hint, progress, goal, unlocked, unlockedAt }],
  unlockedActionCount: 0,
  nextRewards: [{ kind: 'action'|'theme', label, level }],
}
```

- [ ] **Step 1: 写失败的测试**

`test/unit/growth-runtime.test.js`（用 `mkdtemp` 造临时 `userDataDir`，参考
`test/unit/assistant-prompts.test.js` 的 `tempDir()` 写法）：

```js
test('成长数据：写盘后读回来一样', async () => { /* createGrowth → grantExp → 新建一个 createGrowth 读同一目录，exp 相同 */ });

test('成长数据：文件坏了当新档，不抛错', async () => {
  // 往 userDataDir 写一段乱码的 growth.json，再 createGrowth：state().level === 1，不抛错
});

test('结算：启动时把离线时长折算进经验，且不超过 8 小时', async () => { /* lastSettleAt 改老，settle() 后 exp === 960 */ });

test('升级：跨过门槛会回调一次，并把等级写进数据', async () => { /* 回调收到 level 2；再读盘 level === 2 */ });

test('签到：写进连续天数，第二次同一天返回"今天已经签过"', async () => { /* checkin() 两次 */ });

test('关掉成长系统：经验不再涨，已解锁的动作仍然可用', async () => {
  // isEnabled 返回 false → settle() 不加经验；unlockedActionIds 仍返回全部
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --test test/unit/growth-runtime.test.js`
Expected: FAIL —— `Cannot find module '.../src/main/growth.js'`

- [ ] **Step 3: 实现 `src/main/growth.js`**

要点：

- 存盘：`userData/growth.json`，用 `readJson` / `writeJson`（`src/main/store.js`）。
  **模块不引 electron**（这样才能单测）。
- `createGrowth` 立刻读一次盘（异步，读到后再 `onChange`）。
- `settle()`：`isEnabled()` 为假 → 直接返回，不加经验（但仍不推进 `lastSettleAt`）。
  否则调 Task 1 的 `settleIdle`，经验进 `state.exp`，`level` 用 `levelFromExp` 重算；
  等级变了 → 调 `onLevelUp({level, unlockedActions, unlockedThemes})`；
  每 60 秒（心跳）结算一次，`start()` 起、`stop()` 停、`dispose()` 清掉定时器。
- **解锁记录**：升级时把新解锁的动作 id 写进 `state.unlockedActions`（值 = 解锁时的等级），
  主题解锁由 `isThemeUnlocked` 现算（等级够了就是解锁了，不另记）。
- `view()`：把 `state` 翻译成上面的形状；`achievements` 里每项带 `progress`
  （用 Task 1 的 `achievementProgress`）与 `unlocked`。
- `nextRewards`：从 `buildActionUnlockPlan` 的 `levels` 里找出**还没解锁**的、
  等级最小的那条 → `{kind:'action', label: 该动作的 label, level}`；
  再加上下一个未解锁主题 → `{kind:'theme', label: 主题名, level}`。
  主题名从 `src/main/themes.js` 的 `listThemes()` 拿（传入 `listThemes` 回调，
  默认 `() => []`）。
- `setEnabled(on)`：`on` 为假时 → 停心跳、清掉未读走的经验结算、**保留**已有解锁记录；
  `on` 为真 → 起心跳、把 `lastSettleAt` 补到当前时间（不让关闭期间的时间一次性补上）。
- `checkin()`：调 Task 1 的 `doCheckin`；成功则加经验并重算等级。
- `recordQuiz(correct)`：`state.quiz.answered += 1`、`correct` 时 `+= 1`；
  经验走 `grantQuiz`；再判一次成就。

- [ ] **Step 4: 在 `src/main/settings.js` 里加开关字段**

`DEFAULT_SETTINGS` 加 `growthEnabled: true`；
`sanitizeSettings` 里加一行 `if (typeof raw.growthEnabled === 'boolean') out.growthEnabled = raw.growthEnabled;`。
（放在 `debugMode` 那行旁边。）

- [ ] **Step 5: 跑测试确认通过**

Run: `node --test test/unit/growth-runtime.test.js`
Expected: PASS（6 个测试全过）

- [ ] **Step 6: 提交**

```bash
git add src/main/growth.js src/main/settings.js test/unit/growth-runtime.test.js
git commit -m "feat(growth): 成长运行时与存盘，新增 growthEnabled 开关"
```

---

### Task 3: 动作解锁门禁（三处）

**Files:**
- Modify: `src/main/menuTemplate.js`（菜单里过滤未解锁的动作）
- Modify: `src/main/assistant/index.js`（`petActionClips` 与喂给模型的 clip 列表过滤）
- Modify: `src/renderer/video/model.js`（待机池过滤 + 拒播未解锁的动作）
- Modify: `src/renderer/main.js`（接收主进程广播的解锁集合，转给模型）
- Create: `src/shared/growthClipIds.js`（内置 Miya 的 clip id 清单）
- Test: `test/unit/growth-actions.test.js`

**Interfaces:**
- Consumes: Task 1 的 `buildActionUnlockPlan` / `unlockedActionIds`。
- Produces:

```js
// src/shared/growthClipIds.js
export const BUILTIN_MIYA_CLIP_IDS;   // string[]，内置 Miya 全部 clip 的 id（按 avatar.json 顺序）
```

主进程 → 宠物渲染层的新通道（`src/preload/index.cjs`）：
`window.pet.onGrowthActions(cb)`，回调收到 `string[]`（已解锁的动作 id）。

- [ ] **Step 1: 写失败的测试**

`test/unit/growth-actions.test.js`：

```js
test('动作解锁表：Lv.1 只放 3 个待机进菜单，其余不出现', () => {
  // menuTemplate({ listMotions: () => [ {group:'idle-1',...}, {group:'dance-1',...} ],
  //                 isGrowthEnabled: () => true, listUnlockedActions: () => ['idle-1'] })
  // → 「动作」子菜单里只有 idle-1
});

test('动作解锁表：成长系统关掉时全部动作都可用', () => {
  // isGrowthEnabled: () => false → 两个都在
});

test('内置 Miya 的 clip 清单：与 avatar.json 一致', async () => {
  // 读 assets/models/miya/avatar.json，断言 BUILTIN_MIYA_CLIP_IDS 的集合相同、顺序相同
});

test('模型看到的动作表：未解锁的片段不进提示词', () => {
  // 过滤函数（见 Step 3）对 clip 列表过滤后，剩下的都在未解锁集合里
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --test test/unit/growth-actions.test.js`
Expected: FAIL —— 菜单里仍出现未解锁的动作（`Cannot find module` 或断言失败）

- [ ] **Step 3: 实现门禁**

1. **`src/shared/growthClipIds.js`**：把 `assets/models/miya/avatar.json` 里 95 个 clip 的
   id 按原顺序写成一个数组常量（写死，不在运行时读磁盘——渲染层也要用它）。
2. **`src/main/menuTemplate.js`**：菜单动作项多接两个宿主回调：
   - `actions.isGrowthEnabled?.()` → 布尔，关掉时**不过滤**（全部可用）；
   - `actions.listUnlockedActions?.()` → `string[]`。
   在 `buildMotionItem` 里，给每个动作组算一个 `unlocked`：
   `isGrowthEnabled()` 为假 → 全真；否则该组 id 在解锁集合里才算真。
   被过滤掉的组**整组不出现**（不是画成灰的）。
   同时在菜单里加一项「Miya 的信息」：位置在「动作」之后、「设置…」之前，
   `click: () => actions.openGrowth?.()`；`isGrowthEnabled()` 为假时**不出现**。
3. **`src/main/assistant/index.js`**：`petActionClips(trigger)` 与普通对话分支里的
   `clips: getClips?.() || []` 都要过滤——过滤函数是
   `clips.filter(c => unlockedIds.has(c.id))`，`unlockedIds` 取自成长运行时
   （成长关掉时不过滤）。**两处都要改**：漏一处 Miya 自己就会去做没解锁的动作。
4. **`src/renderer/video/model.js`**：
   - 待机池 `idlePool` 只留**已解锁**的 idle 片段；池空时退回「第一个已解锁的 loop 片段」，
     再退回第一条（不要因为池空就黑屏）。
   - `motion()` 播放前检查：目标 clip id 不在解锁集合里 → **不播**（直接返回）。
   - 解锁集合由 `src/renderer/main.js` 传入（主进程广播过来，见 Step 4）。
5. **`src/preload/index.cjs`**：加 `onGrowthActions: (cb) => ipcRenderer.on('pet:growthActions', ...)`。
6. **`src/main/index.js`**：渲染层上报 clips 时算出解锁集合，
   `win.webContents.send('pet:growthActions', ids)`；升级后重发一次。

- [ ] **Step 4: 跑测试确认通过**

Run: `node --test test/unit/growth-actions.test.js`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/shared/growthClipIds.js src/main/menuTemplate.js src/main/assistant/index.js \
  src/renderer/video/model.js src/renderer/main.js src/preload/index.cjs src/main/index.js \
  test/unit/growth-actions.test.js
git commit -m "feat(growth): 动作按等级解锁，菜单、提示词与播放层三处同时把门"
```

---

### Task 4: 主题解锁（四个新主题 + 设置页锁定）

**Files:**
- Create: `src/renderer/ui/themes/salt.css`
- Create: `src/renderer/ui/themes/sakura.css`
- Create: `src/renderer/ui/themes/moss.css`
- Create: `src/renderer/ui/themes/night.css`
- Modify: `src/main/themes.js`（主题清单带解锁等级）
- Modify: `src/settings/main.js` + `src/settings/index.html`（下拉锁定 + 成长开关）
- Test: `test/unit/themes.test.js`（追加）、`test/unit/growth-themes.test.js`（新建）

**Interfaces:**
- Consumes: Task 1 的 `THEME_UNLOCKS` / `isThemeUnlocked`。
- Produces:

```js
// src/main/themes.js
export async function listThemes(rootDir, opts = {})  // opts.unlocked?: (themeId) => boolean
  // → [{id, label, css?, unlocked: boolean, unlockLevel: number}]
export function themeUnlockLevel(themeId)               // → number（取自 THEME_UNLOCKS）
```

`src/preload/index.cjs` 新增：`window.pet.growthThemeLevels()` → `{themeId: level}`。

- [ ] **Step 1: 写失败的测试**

`test/unit/growth-themes.test.js`（新建）：

```js
test('主题：七个主题都有解锁等级', async () => {
  const list = await listThemes(ROOT);
  assert.equal(list.length, 7);
  assert.equal(list.find(t => t.id === 'warm').unlockLevel, 1);
  assert.equal(list.find(t => t.id === 'cool').unlockLevel, 5);
  assert.equal(list.find(t => t.id === 'night').unlockLevel, 30);
});

test('主题：四个新主题各自带名字与完整的变量集', async () => {
  // 新主题的文件头写「主题：名字」；每个都定义了 warm.css 里有的全部 --dp-* 变量
  const warm = await readFile(join(ROOT, 'src/renderer/ui/themes/warm.css'), 'utf8');
  const vars = [...warm.matchAll(/(--dp-[a-z0-9-]+)\s*:/g)].map(m => m[1]);
  for (const id of ['salt', 'sakura', 'moss', 'night']) {
    const css = await readFile(join(ROOT, `src/renderer/ui/themes/${id}.css`), 'utf8');
    for (const v of new Set(vars)) assert.ok(css.includes(v), `${id} 少了 ${v}`);
  }
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --test test/unit/growth-themes.test.js`
Expected: FAIL —— `salt.css` 不存在（ENOENT）

- [ ] **Step 3: 写四个新主题**

照 `src/renderer/ui/themes/warm.css` 抄结构：文件头写「主题：名字」，
`:root[data-theme='<id>']` 里把**全部** `--dp-*` 变量按 `light-dark(浅, 深)` 写齐。
配色（低饱和、有纸感，与现有三套同一气质）：

| id | 名字 | 浅色底 | 强调色 |
|---|---|---|---|
| salt | 海盐 | `#f7f9fb` | `#6f93a8` |
| sakura | 暮樱 | `#fdf6f8` | `#b98a9c` |
| moss | 苔痕 | `#f4f7f2` | `#7d9a72` |
| night | 夜航 | `#eef0f5` | `#5a6b8c`（深色一侧偏深蓝） |

- [ ] **Step 4: `src/main/themes.js` 带解锁等级**

`listThemes` / `readThemes` 的每一项加 `unlockLevel`（取自 `THEME_UNLOCKS`，
表里没有的给 1）与 `unlocked`（由 `opts.unlocked?.(id)` 决定，默认 true）。

- [ ] **Step 5: 设置页——主题下拉锁定 + 成长开关**

`src/settings/index.html` 的「外观」分区里：

1. 「界面配色」那组的 `themeSelect` 保持 `<select>`，但选项由脚本填：
   未解锁的项 `option.disabled = true`，文案后面加 `（Lv.N 解锁）`。
2. 新增一组「成长」：

```html
<div class="group">
  <h2 class="group-title">成长</h2>
  <div class="toggle solo">
    <input type="checkbox" id="growthEnabled">
    <label for="growthEnabled"><span class="t-label">启用成长系统</span></label>
  </div>
  <p class="hint">开启后 {name} 会因为被陪伴而长大：挂机攒经验、每日签到、答题。
    关掉只是暂停，已有的等级与解锁不会收回。</p>
</div>
```

`src/settings/main.js`：`growthEnabled` 勾上/取消 → `window.pet.saveSettings({ growthEnabled })`
（与 `greeting`、`sound` 等开关同一个写法，见 `src/settings/main.js` 里
`greeting` 的处理）。主题下拉在 `fillThemeSelect()` 里按解锁状态填。

- [ ] **Step 6: 跑测试确认通过**

Run: `node --test test/unit/growth-themes.test.js test/unit/themes.test.js`
Expected: PASS

- [ ] **Step 7: 提交**

```bash
git add src/renderer/ui/themes/ src/main/themes.js src/settings/ test/unit/growth-themes.test.js test/unit/themes.test.js
git commit -m "feat(growth): 新增四个主题，按等级解锁，设置页下拉锁住未解锁项"
```

---

### Task 5: 气泡答题

**Files:**
- Modify: `src/main/assistant/chat/prompt.js`（`readMeta` 多认一个 `quiz` 字段）
- Modify: `src/main/assistant/prompts.js`（搭话/自发反应提示词加出题指令）
- Modify: `src/main/assistant/index.js`（识别出题 → 弹选择卡 → 判分给经验）
- Test: `test/unit/growth-quiz.test.js`（新建）、`test/unit/assistant-prompts.test.js`（追加一条）

**Interfaces:**
- Consumes: Task 1 的 `parseQuizMeta` / `grantQuiz`；Task 2 的 `recordQuiz`。
- Produces: `src/main/assistant/chat/prompt.js` 的 `parseReply` 返回值多一个 `quiz` 字段
  （`{question, options, answer}` 或 `null`）。

- [ ] **Step 1: 写失败的测试**

`test/unit/growth-quiz.test.js`：

```js
test('答题元数据：parseReply 认得出 quiz', () => {
  const r = parseReply('好的～\n<<META>>{"emotion":"happy","quiz":{"question":"q","options":["a","b"],"answer":"b"}}');
  assert.deepEqual(r.quiz, { question: 'q', options: ['a', 'b'], answer: 'b' });
  assert.equal(r.text, '好的～');
});

test('答题元数据：格式不对时 quiz 为 null，正文不受影响', () => {
  const r = parseReply('正文\n<<META>>{"quiz":{"question":"q","options":["a"],"answer":"a"}}');
  assert.equal(r.quiz, null);
  assert.equal(r.text, '正文');
});

test('搭话提示词：告诉模型可以出题，格式写清楚', () => {
  const tpl = listPrompts().find(p => p.key === 'chat.proactive.system').text;
  assert.ok(tpl.includes('quiz'));
  assert.ok(tpl.includes('options'));
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --test test/unit/growth-quiz.test.js`
Expected: FAIL —— `parseReply` 返回值里没有 `quiz`

- [ ] **Step 3: 实现**

1. **`src/main/assistant/chat/prompt.js`**：`readMeta` 里加
   `const quiz = parseQuizMeta(meta?.quiz);` 并在返回值里带上 `quiz`；
   `parseReply` 的两条降级路径（整体是 JSON / 其它）也带上 `quiz: null`。
   `parseQuizMeta` 从 `src/shared/growth.js` 引（这个模块不引 electron，safe）。
2. **`src/main/assistant/prompts.js`**：`CHAT_PROACTIVE_SYSTEM` 与
   `CHAT_AMBIENT_SYSTEM` 末尾各加一句（**短**，这两个提示词一天跑几十上百次）：

   ```
   想考用户一题时，在 <<META>> 里多写一个 quiz 字段：{"question":"题目","options":["选项一","选项二"],"answer":"选项一"}。不想出题就别写。
   ```

   其余模板不动。
3. **`src/main/assistant/index.js`**：`runChatTurn` 拿到 `result` 之后
   （`result.quiz` 存在的那段），若成长系统开着、且距上次出题超过 30 分钟：
   - 把正文里的出题意图去掉（`result.quiz` 已经在元数据里，正文不受影响）；
   - `bubble.showChoice({ id, title: '{name} 想问你', question, options })`，
     等用户的答复（`showChoice` 返回 Promise，拿到选中的选项字符串）；
   - 拿到答复后比对 `answer === chosen` → `growth.recordQuiz(correct)`；
   - 用 `say('答对啦' / '不对哦，正确答案是 X')` 给一句反馈；
   - 出题后把「上次出题时间」记到 30 分钟节流里。
   `result.quiz` 为空、或成长系统关着、或节流没到 → 什么都不做（**不弹卡**）。

- [ ] **Step 4: 跑测试确认通过**

Run: `node --test test/unit/growth-quiz.test.js test/unit/assistant-prompts.test.js`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/main/assistant/chat/prompt.js src/main/assistant/prompts.js src/main/assistant/index.js \
  test/unit/growth-quiz.test.js test/unit/assistant-prompts.test.js
git commit -m "feat(growth): 搭话里出题，气泡里点选项作答"
```

---

### Task 6: 成长窗口（主进程窗口 + 页面 + 徽章墙）

**Files:**
- Create: `src/renderer/growth/index.html`
- Create: `src/renderer/growth/main.js`
- Create: `src/renderer/growth/badges.js`（24 枚徽章的 SVG）
- Create: `src/main/growthWindow.js`（窗口的创建与摆放）
- Modify: `src/main/index.js`（接线：开窗、推数据）
- Modify: `src/preload/index.cjs`（`growthView` / `growthCheckin` / `onGrowthData`）
- Test: `test/unit/growth-badges.test.js`（新建）

**Interfaces:**
- Consumes: Task 2 的 `growth.view()` / `growth.checkin()`。
- Produces:

```js
// src/preload/index.cjs
window.pet.growthView()      // → Promise<view>
window.pet.growthCheckin()   // → Promise<{ok, reason, gained, view}>
window.pet.onGrowthData(cb)  // → 取消订阅函数；cb(view)
```

`src/renderer/growth/badges.js` 导出：`export const BADGE_SVG = { <徽章 id>: '<svg…>' }`
（24 枚，每枚一个 `<svg viewBox="0 0 24 24">`；未解锁的用 CSS 滤镜变灰，不另画一份）。

- [ ] **Step 1: 写失败的测试**

`test/unit/growth-badges.test.js`：

```js
test('徽章：24 枚都有 SVG', async () => {
  const { BADGE_SVG } = await import('../../src/renderer/growth/badges.js');
  assert.equal(Object.keys(BADGE_SVG).length, 24);
  for (const [id, svg] of Object.entries(BADGE_SVG)) {
    assert.ok(svg.includes('<svg'), `${id} 不是 svg`);
    assert.ok(svg.includes('viewBox'), `${id} 没有 viewBox`);
  }
});

test('徽章：与成就目录一一对应', async () => {
  const { ACHIEVEMENTS } = await import('../../src/shared/growth.js');
  const { BADGE_SVG } = await import('../../src/renderer/growth/badges.js');
  assert.deepEqual(Object.keys(BADGE_SVG).sort(), ACHIEVEMENTS.map(a => a.id).sort());
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --test test/unit/growth-badges.test.js`
Expected: FAIL —— `Cannot find module '.../src/renderer/growth/badges.js'`

- [ ] **Step 3: 画 24 枚徽章**

`src/renderer/growth/badges.js`：每枚徽章 = 一个圆形章（`<circle>` 描边 + 底色）
+ 章内一个符号（用 `src/shared/icons.js` 里的路径，或自己画的简单几何形）。
**不许用 emoji、不许用文字**。风格统一：24×24、圆章直径 22、章内符号 10–12。
`BADGE_SVG` 的 key 必须与 Task 1 的 `ACHIEVEMENTS` 的 id 完全一致。

- [ ] **Step 4: 主进程窗口 `src/main/growthWindow.js`**

- `openGrowthWindow({ win, growth, personaName, placeNear })`：
  - 单例：已开着就 `show()` + `focus()`，不新建；
  - `new BrowserWindow({ width: 480, height: 640, minWidth: 420, minHeight: 480,
    title: '${人设名} 的信息', autoHideMenuBar: true, show: false })`，
    `webPreferences.preload` 指向 `src/preload/index.cjs`（与设置窗口同一份）；
  - 加载 `src/renderer/growth/index.html`；
  - `ready-to-show` 时 `show()`，并摆到 Miya 旁边（`placeNear` 传 Miya 可见矩形的定位函数，
    与 `src/main/panel.js` 里摆面板的位置逻辑一致）；
  - 成长数据变了 → `win.webContents.send('pet:growthData', view)`。
- 成长系统被关掉 → 关掉这个窗口。

- [ ] **Step 5: 渲染层页面**

`src/renderer/growth/index.html`：

- 链 `/src/renderer/ui/theme.css`（**只这一份**；颜色全走 `--dp-*`）；
- 顶栏：圆形头像（`<img>`，24–32px 直径，`border-radius: 50%`，`object-fit: cover`）、
  人设名（用 `initPersonaName()` 的 `{name}` 机制）、年龄「18 岁 · Lv.N」、陪伴时长；
- 经验条：一个进度条（`--dp-accent-strong` 填充）+ 「再 N 点经验升到 Lv.N+1」；
- 徽章墙：24 个格子（已解锁的是彩色 SVG，未解锁的是灰章 + `title` 写条件）；
- 签到行：连续天数 + 「签到」按钮（今天已签 → 按钮禁用，文案「今天已签到 ✓」）；
- 奖励预告：下一档解锁物（`nextRewards`）；
- 底部小字：答题战绩（答了 N 题，正确率 X%）；
- 人设名用 `import { initPersonaName } from '/src/renderer/ui/persona.js'`；
  主题用 `import { bindTheme } from '/src/renderer/ui/theme.js'`（与插件页面同一套接法）。

`src/renderer/growth/main.js`：`window.pet.growthView()` 取首份数据、
`window.pet.onGrowthData(...)` 收后续更新、签到按钮调 `window.pet.growthCheckin()`。
**重画要局部更新**：只改变化的文本与进度条的宽度，别整块 innerHTML 重画
（会把 hover 态与滚动位置弄丢）。

- [ ] **Step 6: 跑测试确认通过**

Run: `node --test test/unit/growth-badges.test.js`
Expected: PASS

- [ ] **Step 7: 提交**

```bash
git add src/renderer/growth/ src/main/growthWindow.js src/main/index.js src/preload/index.cjs \
  test/unit/growth-badges.test.js
git commit -m "feat(growth): Miya 的信息窗口（等级、徽章墙、签到、奖励预告）"
```

---

### Task 7: 面板头像与右键菜单入口

**Files:**
- Modify: `src/renderer/panel/index.html`（搜索框左侧换成头像）
- Modify: `src/renderer/panel/main.js`（画头像、点它开成长窗口）
- Modify: `src/main/panel.js`（把当前形象的头像 URL 推给面板）
- Modify: `src/preload/panel.cjs`（`onAvatar` / `openGrowth`）
- Test: `test/e2e/growth.spec.js`（新建）

**Interfaces:**
- Consumes: Task 6 的开窗函数；Task 8 的头像解析（**本任务先用内置 Miya 的头像路径**，
  Task 8 补上导入形象的规则）。
- Produces:

```js
// src/preload/panel.cjs
window.panel.onAvatar(cb)   // cb({url: string})
window.panel.openGrowth()   // → Promise（开成长窗口）
```

- [ ] **Step 1: 写失败的 e2e**

`test/e2e/growth.spec.js`（照 `test/e2e/theme.spec.js` 的起应用写法：
`electron.launch({args:[ROOT], env:{...process.env, DESK_PET_USER_DATA: USER_DATA, DESK_PET_E2E:'1'}})`）：

```js
test('面板：搜索框左侧是 Miya 的头像，点它打开成长窗口', async () => {
  const { app, pet } = await launch();
  // 双击 Miya 打开面板（见 test/e2e/panel.spec.js 里的做法）
  // 断言 #pet-avatar 存在且 src 里有 avatar
  // 点它 → app.windows() 里出现一个 url 含 'growth' 的窗口
  // 该窗口里有 'Lv.' 字样
});
```

- [ ] **Step 2: 跑 e2e 确认失败**

Run: `npx playwright test test/e2e/growth.spec.js`
Expected: FAIL —— 面板里没有 `#pet-avatar`

- [ ] **Step 3: 实现**

1. **`src/renderer/panel/index.html`**：把搜索框里那颗 `sparkles` 图标换成一个
   `<img id="pet-avatar" alt="{name}">`（22px，`border-radius: 50%`，
   `object-fit: cover`，`cursor: pointer`）。**没有头像时**退回
   `/assets/icons/icon.png`（HTML 里给 `src` 一个默认��）。
   `#searchbar` 的 `flex` 不变（头像占原来图标的位）。
2. **`src/renderer/panel/main.js`**：`window.panel.onAvatar(({url}) => …)` 收到就换 `src`；
   点击头像 → `window.panel.openGrowth()`（不碰输入框的焦点逻辑）。
3. **`src/main/panel.js`**：面板建好时把当前形象的头像 URL 发过去
   （`send('panel:avatar', { url })`）；**切形象时重发**。
   URL 规则（Task 8 会补全）：当前注册表条目有 `avatar` → 那个文件的 app:// URL；
   否则 `/assets/icons/icon.png`。
4. **`src/preload/panel.cjs`**：加 `onAvatar` 与 `openGrowth`
   （`ipcRenderer.invoke('pet:openGrowth')`）。
5. **`src/main/index.js`**：`menuActions()` 里补 `openGrowth` 与
   `isGrowthEnabled` / `listUnlockedActions`（Task 3 用到），
   右键菜单的「Miya 的信息」由此生效。

- [ ] **Step 4: 跑 e2e 确认通过**

Run: `npx playwright test test/e2e/growth.spec.js`
Expected: PASS

> 本机 e2e 有几个已知不稳项（见 memory：剪贴板、多显示器、几何类）。
> 本任务只跑 `growth.spec.js` 一个文件；失败时先 `git stash` 对比 master 再判定是回归。

- [ ] **Step 5: 提交**

```bash
git add src/renderer/panel/ src/main/panel.js src/preload/panel.cjs src/main/index.js test/e2e/growth.spec.js
git commit -m "feat(growth): 面板输入框左侧挂头像，右键菜单加「Miya 的信息」"
```

---

### Task 8: 头像素材（生成、注册表、导入流程）

**Files:**
- Create: `scripts/gen-avatar.mjs`
- Create: `assets/models/miya/avatar-head.png`（脚本产物，**入库**）
- Modify: `assets/models/index.json`（注册表加 `avatar`）
- Modify: `src/main/live2dModels.js`（导入时认 `avatar.png`）
- Modify: `docs/形象制作/添加自己的形象.md`（说明要附头像 png）
- Test: `test/unit/growth-avatar.test.js`（新建）

**Interfaces:**
- Consumes: `scripts/png.js` 的 `decodePng` / `encodePng`。
- Produces:

```js
// src/main/live2dModels.js —— 注册表条目多一个字段
{ id, name, type, manifest, avatar?: 'miya/avatar-head.png' }  // avatar 是相对形象根目录的 png 路径
```

- [ ] **Step 1: 写失败的测试**

`test/unit/growth-avatar.test.js`：

```js
test('头像：内置 Miya 的注册表条目带着头像 png', async () => {
  const reg = JSON.parse(await readFile(join(ROOT, 'assets/models/index.json'), 'utf8'));
  const miya = reg.models.find(m => m.id === 'miya');
  assert.equal(miya.avatar, 'miya/avatar-head.png');
  assert.ok(existsSync(join(ROOT, 'assets/models/miya/avatar-head.png')));
});

test('头像：生成的头像是正方形 png', async () => {
  const { width, height } = decodePng(await readFile(join(ROOT, 'assets/models/miya/avatar-head.png')));
  assert.equal(width, height);
  assert.ok(width >= 128);
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --test test/unit/growth-avatar.test.js`
Expected: FAIL —— `avatar-head.png` 不存在（ENOENT）

- [ ] **Step 3: 写 `scripts/gen-avatar.mjs`**

- 读 `assets/models/miya/avatar.png`（1088×1920 的全身渲染图，绿幕底）；
- **裁头部**：源图里头部约在 `x ∈ [420, 700]`、`y ∈ [55, 335]`
  —— 以头的中心裁一个正方形（约 280×280），放大到 256×256；
- **抠绿幕**：按像素判绿（`g > r + 30 && g > b + 30 && g > 90`）→ alpha 设为 0；
  边缘做一次「半绿」的中间值处理（去绿边），别留一圈绿毛刺；
- 用 `encodePng` 写出 `assets/models/miya/avatar-head.png`（256×256，透明底）。

  比例用「按源图尺寸的比例」写（`x0 = round(width * 0.386)` 这类），
  不要写死像素——换一张源图时要改比例，不是改像素。

- [ ] **Step 4: 注册表与导入流程**

1. `assets/models/index.json` 里 miya 那条加 `"avatar": "miya/avatar-head.png"`。
2. `src/main/live2dModels.js`：导入模型目录时，若目录里有 `avatar.png`
   （大小写不敏感），注册表条目加 `avatar: 'avatar.png'`；没有就不加这个字段。
   导入的视频形象（`importVideoModelDir`）同样适用。
3. `docs/形象制作/添加自己的形象.md`：加一段「**形象头像**」——
   在形象目录里放一张 `avatar.png`（正方形、主体居中），
   Miya 会用它当面板与成长页的小头像；不放则用应用默认图标。

- [ ] **Step 5: 跑测试确认通过**

Run: `node --test test/unit/growth-avatar.test.js`
Expected: PASS

- [ ] **Step 6: 跑一遍脚本确认产物正确**

Run: `node scripts/gen-avatar.mjs`
Expected: 打印输出路径与尺寸；`assets/models/miya/avatar-head.png` 是 256×256 的透明底图。
**用 Read 工具看一眼这张 png**，确认头在中间、没有绿边。

- [ ] **Step 7: 提交**

```bash
git add scripts/gen-avatar.mjs assets/models/miya/avatar-head.png assets/models/index.json \
  src/main/live2dModels.js docs/形象制作/添加自己的形象.md test/unit/growth-avatar.test.js
git commit -m "feat(growth): 形象头像素材（生成脚本 + 注册表 + 导入流程）"
```

---

## 收尾（全部任务完成后）

- [ ] 跑完整单测：`npm run test:unit` → 全绿。
- [ ] 跑成长相关的 e2e：`npx playwright test test/e2e/growth.spec.js` → 全绿。
- [ ] 起一次真应用手动过一遍 spec §17 的 10 条验收标准（重点看：
  升级后菜单里多出新动作、关掉成长系统后已解锁的动作仍然能用、
  面板头像点它开成长窗口）。
- [ ] 更新 `docs/系统架构/README.md`（如果有列功能清单的地方），
  把「成长系统」加进去。
