# Miya 信息页分栏 + 徽章改用 z-image 生成

日期：2026-11-22
状态：已实现
关联：`docs/superpowers/specs/2026-11-22-growth-system-design.md`（成长系统总设计）

---

## 1. 意图

成长系统已经有了，但信息页还停在「一屏拉到底」的样子：24 枚徽章墙灰扑扑地
堆在最后，看不出 Miya 走到了哪儿；解锁过的东西（动作、主题）也无处可查。

这一版做两件事：

1. **信息页分成三个 tab**（概览 / 徽章 / 收藏），每个 tab 管一件事，
   不用一路往下滚。
2. **已解锁的徽章提到顶上**，紧挨着「18 岁 · Lv.N · 陪伴 X」那行——
   打开窗口第一眼就能看见「她已经拿了这些」。

同时把徽章的美术**从手绘 SVG 换成 ComfyUI 的 z-image 生成**：
徽章是本作自己的美术，24 枚手写 SVG 只是能看，不是好看；生成一次的成本
（几分钟 GPU 时间）远低于反复调 24 个 SVG 的时间。

## 2. 目标 / 非目标

**目标**

- 三个 tab：概览、徽章、收藏。
- 头图区常驻（头像、名字、年龄等级陪伴、**已解锁徽章条**），在 tab 栏之上，
  三个 tab 都能看到。
- 徽章 tab：24 枚按五组（陪伴 / 签到 / 答题 / 等级 / 收集）分区，
  每枚能看到名称、解锁条件与当前进度。
- 收藏 tab：已解锁的动作清单（点了就播）+ 主题清单（已解锁可切、未解锁标等级）。
- 徽章素材改用 z-image 生成：圆形金章风格（金属外圈 + 象牙白章心 + 金色浮雕符号），
  256×256 透明底 PNG。

**非目标**

- 不改成长系统的玩法、经验曲线、成就条件（`src/shared/growth.js` 一行不动）。
- 不做签到日历——数据里只存了 `lastDate` 一个日期，没有历史，做不出来。
- 不做徽章的动效、不做徽章商店、不做徽章的稀有度。
- 徽章**不跟主题换色**：金色金章就是金色金章，暗色主题下也是。

**反目标**

- 不为了「三个 tab」把内容拆碎：概览页必须自己站得住，打开就看到有用的东西。
- 不让徽章生成脚本成为构建的必经步骤——素材生成是**离线的**，
  `assets/badges/*.png` 进仓库，运行时只读文件，不连 ComfyUI。

## 3. 约束

- **ComfyUI 只能离线用**：素材生成时跑一次，产物进仓库。应用运行时
  不依赖 ComfyUI 在不在。
- **徽章美术是固定色**：PNG 存的是金章原色，跟主题无关。未解锁靠
  `grayscale + opacity` 表达（现在对 SVG 就是这么做的，对 PNG 一样生效）。
- **不引第三方图像库**：抠绿幕与 PNG 编解码复用 `scripts/png.js` 与
  `scripts/gen-avatar.mjs` 里已有的代码。
- **颜色仍然全走 `--dp-*`**：金章图是图片不是界面元素，不算破例；
  界面上的框线、文字、选中态仍用主题变量。
- **宿主自带功能**：仍在 `src/` 下，不做成插件。

## 4. 方案：徽章素材怎么来

| 方案 | 做法 | 取舍 |
|---|---|---|
| A 手绘 SVG（现状） | 24 枚 SVG，`currentColor` 跟主题 | 已经在跑；缺点是「能看但不好看」，且每枚要手调形状 |
| B z-image 逐张生成 | ComfyUI 本地跑 z-image turbo，24 枚各生成一张，抠绿幕得透明 PNG | 美术质量高、可整体重做；缺点是风格一致性靠提示词与 seed，不像 SVG 那样逐像素可控 |
| C 混合 | 背景与外框用 SVG，章心符号用生成图 | 风格可控；但两套素材叠在一起，接缝比纯图更难看 |
| D 拼图一次出 24 枚再切 | 一张 4×6 拼图，切成 24 张 | 风格绝对统一；但 z-image 不保证网格对齐，切出来大概率错位 |

**选定 B。** 理由：徽章小（网格里 44px、顶上那条 18px），材质感的收益远大于
轮廓的精确度；z-image turbo 在本机 8 步一张约几秒，24 枚总共几分钟，
比手写 24 个 SVG 的成本低得多。风格一致性用**统一风格前缀 + 固定 seed**
来保；真要重做某几枚，脚本可以单独重跑那几枚。

## 5. 徽章生成流程

### 5.1 工作流

用官方 `image_z_image_turbo` 模板的 API 形式（本机已装的模型正好齐）：
`z_image_turbo_bf16.safetensors` + `qwen_3_4b.safetensors` + `ae.safetensors`。

```
UNETLoader(z_image_turbo_bf16) → ModelSamplingAuraFlow(shift=3)
CLIPLoader(qwen_3_4b, type=lumina2) → CLIPTextEncode(prompt)
CLIPTextEncode → (positive) KSampler ; → ConditioningZeroOut → (negative)
EmptySD3LatentImage(1024,1024) → KSampler
KSampler(seed=固定, steps=8, cfg=1, res_multistep, simple)
  → VAEDecode(ae) → SaveImage
```

走 ComfyUI 的 HTTP API：`POST /prompt` 提交 → 轮询 `GET /history/<id>` →
`GET /view` 取回 PNG。

### 5.2 提示词

统一风格前缀 + 每枚不同的主体词，**固定 seed**：

```
A round achievement medal badge, {SUBJECT},
polished gold metal outer rim with a thin engraved inner ring,
ivory-white enamel center, subtle raised gold emblem of {SUBJECT},
flat vector illustration, clean minimal design, centered, front view,
solid pure green (#00FF00) chroma key background,
no text, no letters, no numbers, no watermark
```

`{SUBJECT}` 逐枚对应 `src/shared/growth.js` 里 24 枚成就的语义：

| 组 | id → 主体 |
|---|---|
| 陪伴 | meet 初次相遇（两只手轻触）· hour1 时钟 · day1 太阳 · day7 一弯月牙 · day30 日历 · night 月亮与星 |
| 签到 | streak3 三根升柱 · streak7 上升折线 · streak30 环形进度 · check10 一枚对勾印章 · check50 五颗排星 |
| 答题 | quiz1 气泡与省略号 · quiz10 气泡里的对勾 · quiz50 靶心 · quiz100 四行小方块 · rate80 环形进度与对勾 |
| 等级 | lv5 一颗星 · lv10 两颗星 · lv20 三颗星 · lv30 四颗星 |
| 收集 | act10 十个方块 · act30 三个叠起的弧 · themes7 三色圆点 · all24 奖杯 |

### 5.3 出图后处理

1. 抠绿幕：复用 `scripts/gen-avatar.mjs` 的 `keyOutGreen`（按「绿比红蓝高出多少」
   给过渡，半绿像素把绿减掉而不是直接扔）。
2. 缩到 256×256 透明底 PNG（`scripts/gen-icon.mjs` 的 `downsample`）。
3. 落到 `assets/badges/<id>.png`。

### 5.4 脚本

`scripts/gen-badges.mjs`：

```
node scripts/gen-badges.mjs                 # 生成缺的（已存在则跳过）
node scripts/gen-badges.mjs --force         # 全部重生成
node scripts/gen-badges.mjs --only meet,day7  # 只生成这几枚
node scripts/gen-badges.mjs --host 127.0.0.1:8188 --seed 42
```

**脚本不写死 24 枚**：它读 `src/shared/growth.js` 的 `ACHIEVEMENTS`，
按 id 取提示词表里的主体词；表里没有 id 就报错退出（不静默跳过）。

## 6. 页面结构

```
┌──────────────────────────────┐
│  ┌────┐   Miya               │
│  │头像│   18岁 · Lv.12 · 陪伴 23 天 6 小时
│  └────┘   ★ ★ ★ ★ ★  ← 已解锁徽章条（18px，横向可滚）
│ ────────────────────────────│
│ 概览 │ 徽章 │ 收藏            │  ← tab 栏
├──────────────────────────────┤
│  （tab 内容，滚动区）           │
└──────────────────────────────┘
```

**头图区常驻在 tab 栏之上**——年龄等级陪伴那行与已解锁徽章条在三个 tab 里
都在，切换 tab 不该让它们消失。

### 6.1 概览

- 经验条 + 「再 N 点经验升到 Lv.X」
- 签到卡片（连续 / 累计 + 按钮）
- 下一档奖励（动作 / 主题，各一行）
- 底部一行答题战绩

### 6.2 徽章

- 五组分区（陪伴 / 签到 / 答题 / 等级 / 收集），组标题 + 该组已解锁数。
- 格子：6 列。未解锁 = 灰度 + 变淡（沿用现有 `.badge.locked` 规则）。
- 点一枚：标题显示名称 + 解锁条件 + 进度（如「累计陪伴 7 天 · 3 天 6 小时」）。

### 6.3 收藏

- **已解锁的动作**：按分类分组列出（分类名来自形象上报的 clip category），
  点一项就播那个动作。
- **主题**：7 个主题逐个列出，已解锁的标「已解锁」并**可点着切过去**，
  未解锁的标「Lv.N 解锁」（点不动）。

### 6.4 已解锁徽章条

- 只显示**已解锁**的，没解锁的不占位。
- 18px 圆图，横向排一行，超出可横向滚动。
- 点一枚 → 切到「徽章」tab 并滚动到那一枚、短暂高亮。
- 一枚都没解锁时整条不出现（不占空位）。

## 7. 数据流

成长窗口拿到的还是 `growthPayload()`（`src/main/index.js`），加两个字段：

```js
{
  ...growth.view(),
  personaName, age: 18, avatar,
  motions: [...],   // 已解锁动作：{group, index, label, category}
  themes:  [...],   // 主题：{id, label, unlockLevel, unlocked}
}
```

- `motions`：从渲染层上报的 `petMotions` 里过滤出**已解锁**的
  （过滤口径与右键菜单一致：`isActionUnlocked(group)`），带上
  `group` / `index` / `label` / `category`，点击即可播。
- `themes`：从 `readThemes(rootDir)` 拿 `id` / `label` / `unlockLevel`，
  再用 `growth.isThemeUnlocked(id)` 标出是否已解锁。

**两条新通道**（渲染层不是可信边界，门禁都在主进程侧）：

- `pet:growthPlayMotion` — 收藏页点动作：先查这个 group/index 在当前形象
  上报的清单里，再过解锁门禁，两道都过才推给宠物渲染层播放。
- `pet:growthSetTheme` — 收藏页点主题：等级没到的主题一律不接。

`src/shared/growth.js` 的成就目录与判定逻辑**不动**。

## 8. 文件与实现位置

**新增**

- `scripts/gen-badges.mjs` — 徽章生成脚本（ComfyUI API + 抠绿幕 + 缩放）。
- `scripts/badge-prompts.mjs` — 24 枚 id → 主体词 / 提示词的表。
- `assets/badges/*.png` — 24 枚 256×256 透明底徽章（进仓库）。

**改动**

- `src/renderer/growth/badges.js` — 从「导出 SVG 字符串」改成
  「导出 id → 图片路径」（`/assets/badges/<id>.png`）。
- `src/renderer/growth/index.html` — 三 tab 结构、头图常驻、已解锁徽章条。
- `src/renderer/growth/main.js` — tab 切换、各 tab 渲染、徽章条、收藏页。
- `src/main/index.js` — `growthPayload()` 加 `motions` 与 `themes`。
- `src/preload/index.cjs` — 若收藏页要播动作，加一个 `growthPlayMotion` 通道。

## 9. 验收标准

1. 打开信息页：头图区常驻，下方是「概览 / 徽章 / 收藏」三个 tab。
2. 年龄等级陪伴那行正下方显示已解锁的徽章（只显示已解锁的），点一枚切到徽章 tab。
3. 徽章 tab 里 24 枚按五组分区，未解锁的是灰章，点一枚能看到条件与进度。
4. 收藏 tab 列出已解锁的动作与全部主题；点一个动作，Miya 播那个动作。
5. `node scripts/gen-badges.mjs` 能生成 24 枚 PNG，重复跑不会重复生成。
6. 未解锁徽章在暗色主题下也看得清（灰度 + 变淡），不糊成一团黑。
7. 单元测试覆盖：徽章路径映射（24 个 id 都有图）、收藏页的动作过滤口径。
8. 现有的成长页 e2e 仍过。

## 10. 留给实现者的

- 徽章主体词的具体措辞（`scripts/badge-prompts.mjs` 里那张表）。
- z-image 的提示词是否需要更细的负面描述（模板里 negative 是 zero-out，
  等于没有负面提示词，只能靠正向描述控制）。
- 徽章条一行放不下时的横滚交互细节。
- 收藏页要不要再分「动作 / 主题」两个子 tab（先按一列到底做）。
