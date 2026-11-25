# QQ 式等级档位图标 + 成就扩充 + 徽章分档

日期：2026-11-22
状态：等级图标部分已被取代（见
`docs/superpowers/specs/2026-11-23-growth-page-layout-redesign.md`：等级改回文字，
换算函数已删除；本版的成就扩充与徽章分档仍然有效）
关联：`docs/superpowers/specs/2026-11-22-level-tier-icons-design.md`（上一版生长线档位图标，被本版取代）

---

## 1. 意图

上一版的等级档位是七个线条 SVG（种子 → 芽 → 双叶 → 花苞 → 开花 → 结果 → 满枝）。
实际看下来太素，而且档位跨度是硬凑的（每 5 级一档，到 Lv.31 之后形状就不再变）。

这一版换成 QQ 那种**金属档位**的观感：

- 黑铁 / 白银 / 黄金 / 钻石 / 王者，五档；
- 每档用自己的材质配色与**魔法阵**图案（黑铁单环素阵 → 白银双环三符文 →
  黄金三环六符文 → 钻石环内嵌菱形宝石 + 符文光 → 王者多层环 + 外扩光翼 + 中心冠）；
- 档位内的级数用**同款图标摆几个**来表示（QQ 摆皇冠/太阳的方式）；
- 图标由 ComfyUI 的 z-image 生成，512×512 透明底 PNG。

同时把成就系统做厚：加里程碑、加三个新统计口径，徽章按稀有度分档，
每一档用对应档位的金属重画外圈。

## 2. 目标 / 非目标 / 反目标

**目标**

- 五档等级图标，各一张 512×512 PNG（`assets/levels/*.png`）。
- 档位换算按用户给的数字：黑铁 1 级 1 个、白银 5 级 1 个、黄金 25 级 1 个、
  钻石 125 级 1 个、王者 625 级 1 个；每档最多摆 4 个。
- 成长页头图：等级图标行在徽章行**上面**，两行都在头像下方通栏、左对齐头像左缘；
  徽章图标从 18px 放大到 24px。
- 成就从 24 枚扩到 54 枚，新增三个统计口径：深夜陪伴次数、连续答对、同主题使用天数。
- 徽章按稀有度人工分五档，徽章美术按档位重画（外圈金属色随档位变）。

**非目标**

- 经验曲线不动：钻石（Lv.125）与王者（Lv.625）是荣誉档，实际到不了。
- 不做签到日历、不做徽章动效、不做徽章商店。
- 等级图标不跟主题换色——金属自己的颜色就是它的身份。

**反目标**

- 不保留旧的七个线条 SVG：这一版整体换掉，不留两套等级图标。
- 不做「图标代替数字」：等级数字继续留着（主题解锁卡在具体级数上）。

## 3. 档位换算

| 档 | 等级区间 | 每枚图标代表 | 图案 |
|---|---|---|---|
| 黑铁 | Lv.1–4 | 1 级 | 单环素阵（黑铁色，环上一圈符文） |
| 白银 | Lv.5–24 | 5 级 | 双环 + 三枚发光符文 |
| 黄金 | Lv.25–124 | 25 级 | 三环 + 六枚发光符文 |
| 钻石 | Lv.125–624 | 125 级 | 环内嵌菱形宝石 + 符文光 |
| 王者 | Lv.625+ | 625 级 | 多层环 + 外扩光翼 + 中心冠 |

档内图标个数：`ceil((等级 - 档位起点 + 1) / 每枚代表级数)`，上限 4。

低档的图标不消失，整行是各档累加，**高档在前**。

例：Lv.3 → 黑铁 3 个；Lv.9 → 白银 1 个 + 黑铁 4 个；Lv.12 → 白银 `ceil(8/5)` = 2 个 + 黑铁 4 个；Lv.60 → 黄金 `ceil(36/25)` = 2 个 + 白银 4 + 黑铁 4。

## 4. 素材生成

复用 `scripts/gen-badges.mjs` 的 z-image 工作流（`z_image_turbo_bf16` +
`qwen_3_4b` + `ae`，1024 出图 → 抠绿幕 → 512 落盘）。

- `scripts/gen-level-icons.mjs`（新）：五张等级图标 → `assets/levels/<key>.png`。
- `scripts/gen-badges.mjs`：改成 512 落盘，提示词按徽章档位拼金属外圈。

提示词风格前缀保持一致（`a highly detailed game rank emblem badge, an arcane magic
circle seen from directly above, intricate engraved metal rings, abstract geometric
arcane glyphs, symmetrical, ornate, centered, isolated on solid pure green (#00FF00)
chroma key background, no text, no letters, no words, no numbers, no watermark`），
主体词逐枚不同。每档的 seed 记在脚本的 `SEEDS` 里。

档位材质描述：

| 档 | 主体词 |
|---|---|
| 黑铁 | dark blackened iron magic circle, one thick outer ring with a thin inner ring, small dim ember glowing ticks |
| 白银 | polished chrome silver magic circle of two concentric engraved rings, three small bright cyan white glowing orbs |
| 黄金 | rich yellow gold magic circle of three concentric engraved rings, six small glowing amber gems |
| 钻石 | pale blue and white arcane magic circle ring, luminous geometric glyphs, a faceted diamond gem in the very center |
| 王者 | deep violet arcane magic circle with many concentric gold engraved rings, a royal gold crown in the center, glowing golden light wings |

## 5. 头图布局

```
┌────────────────────────────────┐
│ ⬤  Miya                        │
│    18 岁 · Lv.12 · 陪伴 23 天 │
│                                │
│ ◆ ◆                            │  ← 等级图标行（20px）
│ ⬤⬤⬤⬤⬤⬤⬤⬤                    │  ← 徽章行（24px）
└────────────────────────────────┘
```

两行都从 `#who` 里挪出来，放在 `#top` 下面，通栏、左对齐头像左缘。
等级图标行在徽章行上方。

出现等级图标的地方（成长页的头图行、奖励预告、藏品页主题行）摆的是
**各档累加、高档在前的那一行图标**（Lv.10 是两白银加四黑铁、Lv.15 是三白银加四黑铁），数字照旧留着。
升级气泡与设置页主题下拉只摆**一枚**当前档位图标。

## 6. 成就系统扩充

### 6.1 新增统计口径

| 口径 | 记什么 | 怎么记 | 存档字段 |
|---|---|---|---|
| `nightCount` | 深夜陪伴次数 | 每个自然日在 0–5 点有心跳结算，记 1 次 | `night: { count, lastDate }` |
| `quizStreak` | 连续答对 | 答对 +1，答错清零；另记最好成绩 | `quiz.streak / quiz.bestStreak` |
| `themeDays` | 同主题使用天数 | 切主题归 1，每天 +1（只加一天） | `theme: { id, sinceDate, days }` |

`themeDays` 需要主进程知道当前主题：给 `createGrowth` 注入 `getThemeId`。

老存档：这三组字段在 `sanitizeGrowthState` 里补默认值，不做迁移。

### 6.2 成就目录（54 枚）

分组：陪伴 13 / 签到 9 / 答题 13 / 等级 7 / 收集 12。

每枚带 `tier` 字段（iron/silver/gold/diamond/king），人工按稀有度定档。

「全徽章收集」的目标数随目录变化，`achievementProgress` 里特判为
`目录总数 - 1`（不能算自己）。

### 6.3 里程碑（沿用现有口径）

陪伴：3 小时 / 10 小时 / 2 天 / 百天 / 一年
签到：连续半月 / 连续百日 / 累计百天 / 累计两百天
答题：答对五题 / 两百题 / 五百题 / 九成正确率 / 满分
等级：Lv.20 / Lv.25 / Lv.50 / Lv.125 / Lv.625
收集：解锁 5 个动作 / 20 个 / 50 个 / 三种主题 / 五种主题 / 同主题 3 天 / 7 天 / 30 天

## 7. 文件

**新增**

- `scripts/zimage.mjs` — z-image 工作流（提交 / 轮询 / 取图）+ 抠绿幕 + 裁到内容居中。
- `scripts/gen-level-icons.mjs` — 五张等级图标。
- `scripts/gen-badges.mjs`（改） — 512 落盘、按档位拼材质。
- `scripts/badge-prompts.mjs`（改） — 54 枚主体词 + 五档材质描述。
- `scripts/trim-assets.mjs` — 给已经生成好的素材补「裁到内容」这一步（不用重跑 GPU）。
- `scripts/badge-sheet.mjs` — 把 54 枚拼成一张联络表，方便一眼审图。
- `assets/levels/{iron,silver,gold,diamond,king}.png`（512×512）
- `assets/badges/<id>.png` × 54（512×512）

**改动**

- `src/shared/growth.js` — 档位表换成五档；成就目录扩到 54 枚（带 tier）；
  新增 `noteNight` / `noteThemeUsage`；状态多三组字段；`grantQuiz` 记连对。
- `src/shared/icons.js` — 删掉七个旧档位 SVG。
- `src/main/growth.js` — 心跳里记深夜与主题使用天数；`view()` 带出档位与指标。
- `src/main/index.js` — 注入 `getThemeId`。
- `src/renderer/growth/index.html` + `main.js` — 头图两行重排；等级图标换成 `<img>`；
  徽章格子按档位加配色外圈；徽章详情带档位标签。
- `src/renderer/bubble/main.js` — 等级图标换成 `<img>`。
- `src/settings/main.js` — 主题下拉的等级图标换成 `<img>`。
- `src/renderer/growth/badges.js` — 徽章清单从 `ACHIEVEMENTS` 派生，不再手抄 id。
- `test/unit/growth-level-tier.test.js` / `growth-badges.test.js` / `growth.test.js` /
  `growth-metrics.test.js` / `badge-prompts.test.js` — 按新目录改。
- `test/e2e/growth.spec.js` / `test/e2e/helpers/growth.js` — 徽章数 24 → 54、
  等级图标改成 `<img>`、新增「等级行在徽章行上方」的断言。

## 7.1 生成时的两处调整

- **出图后要裁到内容再居中**：z-image 的留白不固定，留白多留的等于把图案缩小。
  `scripts/zimage.mjs` 的 `trimToSquare()` 干这件事；已经生成好的素材用
  `scripts/trim-assets.mjs` 补。
- **第一次出图有主体跑偏的**：check200 / act30 / act50 / themes3 换了主体词与 seed，
  换过的 seed 记在 `scripts/gen-badges.mjs` 的 `SEED_OVERRIDES`；等级图标里铁砧
  用 seed 71（背景没走绿幕，抠不掉）。审图用 `scripts/badge-sheet.mjs`。

## 8. 验收标准

1. Lv.3 显示 3 个黑铁图标；Lv.12 显示 2 个白银图标；Lv.60 显示 2 个黄金图标。
2. 等级图标行在徽章行上方，两行左对齐头像左缘；徽章 24px。
3. 徽章目录 54 枚，每枚都有 512×512 素材，缺素材显示占位圆而不是裂图。
4. 徽章外圈颜色随档位变化：黑铁深灰、白银亮银、黄金金、钻石冰蓝、王者紫金。
5. 深夜次数每天最多 +1；连续答对答错清零；切主题后主题天数归 1。
6. 老存档（无 night/quiz.streak/theme 字段）读得进来，不崩。
7. 单元测试覆盖档位边界、新指标、成就目录与徽章素材一一对应。

## 9. 界面调整（第二轮）

- **档位图标改成魔法阵**：五张 `assets/levels/*.png` 重画，提示词与 seed 记在
  `scripts/gen-level-icons.mjs`；风格前缀统一成「魔法阵徽章」那一套。
- **徽章格子变小**：徽章墙改成定宽 48px 的格子（原来六列各占满宽度，约 67px）。
- **悬浮提示是等级**：等级图标上的 title 从「黑铁档」改成「Lv.N」。
- **各档累加摆图标**：藏品页主题行与奖励预告里，等级前的图标按各档累加摆
  （Lv.10 两个白银，Lv.15 三个）。
- **tab 改名**：`概览` → `总览`，`收藏` → `藏品`。
- **总览里展示角色形象**：`avatar.png` 是绿幕源图，用 `scripts/gen-portrait.mjs`
  抠成透明底的 `assets/models/miya/avatar-full.png`；注册表条目加 `portrait` 字段，
  主进程把 `portrait` URL 一起带给渲染层，形象没有这张图时整张卡不出现。
- **总览是左右两栏**：左边是形象（定宽 124px 的卡片），右边依次是经验条、
  签到、奖励预告。
- **图标再小一档**：等级图标行 20px → 16px，行内等级图标 1.05em → 1em，
  已解锁徽章条 24px → 20px，徽章墙格子 48px → 40px。
- **藏品里的动作按类别折叠**：每个类别是一个 `<details>`，默认展开，
  点类别标题折起／展开。
