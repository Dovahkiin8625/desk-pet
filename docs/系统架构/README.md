# 开发说明

Miya 的内部开发文档。写代码前先看这里，别去猜。

## 这里有什么

| 文档 | 给谁看 | 什么时候看 |
|---|---|---|
| [插件开发指南](./插件开发指南.md) | **插件作者** | 你要写一个新插件，或者改一个已有插件 |
| [插件系统架构](./插件系统架构.md) | **改宿主的人** | 你要动 `src/main/plugins/` 或 `src/shared/` 里的东西 |
| [Agent 能力架构](./Agent能力架构.md) | **改宿主的人** | 你要加 agent（调工具、操作本机、后台任务） |
| [旅游系统](./旅游系统.md) | **改宿主的人** | 你要动旅游的清单、行程或素材 |
| [添加自己的形象](./添加自己的形象.md) | **换模型的人** | 你要把 Live2D 模型放进项目里，或写 `pet.json` 清单 |
| [视频形象制作说明](../../miya-assets/docs/形象制作/视频形象制作说明.md) | **换模型的人** | 你要用一组视频（绿幕→透明 WebM）做形象，或给 miya 补视频 |

## 一页速查：写个插件

```
plugins/my-plugin/
  plugin.json
  main.js
```

**plugin.json**

```json
{
  "id": "my-plugin",
  "name": "我的插件",
  "icon": "🎯",
  "description": "一句话说明",
  "keywords": ["mine", "wode", "我的"],
  "window": { "page": "page.html", "title": "我的插件" }
}
```

- `id` 只能是小写字母、数字、连字符，**且必须等于目录名**——不等会被静默跳过。
- `window.page` 指的是插件自己的 HTML；不写就用声明式积木界面。
- 完整字段表见[指南第 2 节](./插件开发指南.md#2-清单-pluginjson)。

**main.js**

```js
export default function createMyPlugin(ctx) {
  const page = (ctx) =>
    ctx.ui.makePage({
      pluginId: 'my-plugin',
      title: '我的插件',
      blocks: [ctx.ui.textBlock('你好')],
    });

  return {
    page,                                          // 面板要显示你的时候
    action(ctx, actionId, value) {                // 用户在界面上动了
      return { ...page(ctx), status: actionId };
    },
    meta: (ctx) => ({ title: '我的插件' }),        // 只有带自己页面时才被调
    data: (ctx) => ({ ok: true }),                 // 自带页面的首份数据
    tick: (ctx) => ({ n: Date.now() }),            // 周期数据
    act: (ctx, actionId, payload) => ({ ok: true }),// 自带页面里的动作
  };
}
```

**实例 API 全表**

| 方法 | 时机 | 返回 |
|---|---|---|
| `page(ctx)` | 面板要显示插件 | `Page` / `Promise<Page>`，`null` = 关掉面板 |
| `action(ctx, actionId, value)` | 用户点了积木 | 新的 `Page` |
| `meta(ctx)` | 插件**有自己的页面**时 | `{title?, subtitle?, status?}` |
| `data(ctx)` | 自带页面打开时 | 任意数据 |
| `tick(ctx)` | 每 `refreshMs` 一次 | 任意数据 |
| `act(ctx, actionId, payload)` | 自带页面里的动作 | 任意数据 |

**ctx 里有什么**

```
ctx.plugin   {id, manifest, dir, source}
ctx.ui       makePage / textBlock / listBlock / inputBlock / buttonsBlock
             / toggleBlock / emptyBlock / messagesBlock
ctx.assistant 待办、提醒、番茄钟、天气、剪贴板、对话
ctx.host     listAll / setEnabled / isEnabled / openWindow / closeWindow
             / onSurfaceChange
ctx.update   (page) => void，异步动作完成后再刷一次面板
ctx.openSettings()
```

**积木的动作值**

| 积木 | `actionId` | `value` |
|---|---|---|
| 列表点条目 | `item.actionId \|\| item.id` | 条目 `id` |
| 列表点 ✕ | `item.removeId` | 条目 `id` |
| 输入框提交 | `block.id` | 字符串 |
| 按钮 | `item.id` | `''` |
| 开关 | `block.id` | **`'true'` / `'false'`（字符串）** |

## 一页速查：宿主在哪

```
src/shared/plugin.js       插件清单与窗口规格的【唯一契约】——改字段先改这里
src/shared/panel.js        界面积木的形状
src/main/plugins/paths.js  插件根目录（内置 + 用户）
src/main/plugins/loader.js 发现与加载
src/main/plugins/host.js   注册、ctx、生命周期
src/main/plugins/tools.js  「打开插件界面」那个工具
src/main/plugins/window.js BrowserWindow、壳与 iframe
src/main/plugins/surface.js 界面路由与广播
src/renderer/ui/           theme.css 设计系统 / blocks.js 积木 / pluginPage.js bindSurface
```

细节见[插件系统架构](./插件系统架构.md)。

## 一页速查：加一个主题

```
assets/themes/<id>.css         一套配色（加主题 = 放一个文件进去，清单里加一行）
assets/themes/manifest.json    主题的名字与解锁节奏
src/shared/theme.js              明暗模式（浅色 / 深色 / 跟随系统）
src/main/themes.js               读那份清单，拼成一张样式表
src/renderer/ui/theme.css        结构（圆角、间距、按钮）+ 把主题带进来
```

主题文件里写 `:root[data-theme='<id>'] { --dp-bg: …; }`，
浅色与深色并排写在 `light-dark()` 里，名字写在 `assets/themes/manifest.json` 里。
主进程启动时读那份清单，设置页的下拉框按它填。

## 一页速查：成长系统

```
assets/avatars/manifest.json    头像清单与解锁节奏
assets/frames/manifest.json     头像框清单与解锁节奏
assets/wallpapers/manifest.json 总览页的壁纸清单（原图 + 缩略图）
assets/themes/manifest.json     主题清单与解锁节奏
assets/badges/manifest.json     徽章档位、分组与成就目录
assets/models/miya/avatar.json     模型级清单（动作模板，所有服装共用）
assets/models/miya/<服装id>/outfit.json  一套服装自己的配置（服装表不在清单里）
assets/models/miya/unlock.json     动作片段的解锁规则
src/shared/growthConfig.js   读那些清单，规整成冻结的表
src/shared/growth.js       经验曲线、解锁表、成就判定、打卡与答题（纯函数，无 electron）
src/shared/wallpaper.js     壁纸清单与按 id 取一张（纯函数，无 electron）
src/shared/cardImage.js     打卡卡片的在线配图地址（纯函数，无 electron）
src/main/growth.js         运行时：读盘、结算、升级事件（userData/growth.json）
src/main/growthWindow.js   「{人设名} 的信息」窗口
src/renderer/growth/       成长页：等级、徽章墙、打卡日历、藏品
src/renderer/growth/badges.js 徽章图片路径与分组顺序（取自清单）
```

外观、主题与徽章的清单都在 assets 下各自的目录里，改内容不用动代码。
清单里**不写解锁等级**：藏品一律由升级随机解锁——每升一级开出一两件，
六类轮着来，抽中哪一件由存档里的种子决定。

挂机长经验、每日打卡、搭话里出题答题；升级解锁藏品（头像、头像框、壁纸、
主题、动作片段与家的场景）；
背包装备分六类（唱片、照片、小玩意、笔记、服装、木屋装饰）：唱片、照片靠每升一级随机开出，
小玩意靠好感度翻出来，「服装」这一类换的是当前形象身上那套动作——按等级解锁，穿上后重挂模型；
「木屋装饰」的三套室内风格各自带着 `unlockLevel`（海岛木屋 Lv.1、海盐奶油 Lv.5、落日波普 Lv.10），
和服装一样按当前等级实时判定，等级不够的留在清单里但不显示在背包架上，
小岛室内风格菜单也会把未解锁风格禁用并标出所需等级，旧存档里保存的锁定风格会自动回退。
背包页另有一只垃圾桶：丢进去的东西从背包里收起来，还能拿回来；
只有旅行拍的照片与写的笔记能彻底丢掉（连文件一起删），内置的东西删不得。
成就即徽章。成长页是独立窗口（640×640），
从面板输入框左侧的头像或 Miya 的右键菜单进入。
设置页里可以关掉成长系统——关掉只是冻结，不惩罚。

形象自己的小头像放在形象目录的 `avatar.png`（或注册表条目的 `avatar` 字段），
内置 Miya 的那张由 `node ../miya-assets/scripts/models/gen-avatar.mjs` 生成。

用户上传的头像与壁纸放在 userData 下（`avatars/` 与 `wallpapers/`），
app:// 给它们各一个虚拟根（`/__avatars__` 与 `/__wallpapers__`）——
它们没有解锁门槛，谁都能换。

## 规矩

- **注释与文档用中文。**
- 每个文件开头一段块注释，说明「这是什么」和**「为什么这么写」**。
- 提交信息用中文 + 约定式前缀：`feat(录屏): …` / `fix(插件): …` / `docs(插件): …` / `test(插件): …`
- 能被测到的改动，先写测试。
