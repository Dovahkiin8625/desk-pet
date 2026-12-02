# scripts

素材与工程脚本。跟素材有关的都在 `assets/` 里，按它产出的 `assets/` 目录分文件夹。

## assets/ — 做素材

| 目录 | 产出 | 脚本 |
| --- | --- | --- |
| `assets/lib/` | 调用层 | `comfy-runner.mjs`（跑 ComfyUI 模板工作流）、`zimage.mjs`（z-image 出图 + 抠像）、`png.js`（PNG 编解码） |
| `assets/avatars/` | `assets/avatars/` | `gen-avatars.mjs` |
| `assets/badges/` | `assets/badges/` | `gen-badges.mjs`、`badge-prompts.mjs` |
| `assets/frames/` | `assets/frames/` | `gen-frames.mjs` |
| `assets/levels/` | `assets/levels/` | `gen-level-icons.mjs` |
| `assets/icons/` | `assets/icons/` | `gen-icon.mjs`（应用图标、托盘图标） |
| `assets/house/` | `assets/house/` | `gen-house-video.mjs`、`gen-house-near.mjs`、`house-plan.json`、`check-house.mjs` |
| `assets/models/` | `assets/models/` | 视频形象整条流水线：`run-batch.mjs` + `prompts.json`、`make-assets.mjs`、`write-manifest.mjs`、`check-clips.mjs`、`check-model.mjs`、`gen-gift-clip.mjs`、`gen-avatar.mjs`、`gen-portrait.mjs`、`gen-action-previews.mjs`、`setup-assets.mjs` |
| `assets/scenes/` | 场景演示片（临时产物在 `tmp/scene/`） | `gen-scene-video.mjs`、`gen-scene-video-first.mjs`、`gen-scene-demo.mjs`、`gen-scene-moments.mjs` |
| `assets/review/` | 审图拼版（产物在 `test-results/`） | `appearance-sheet.mjs`、`badge-sheet.mjs` |
| `assets/` | 素材瘦身 | `trim-assets.mjs` |

## project/ — 工程杂项

| 目录 | 放什么 |
| --- | --- |
| `project/` | 插件脚手架 `new-plugin.mjs`、音色验证 `verify-voices.mjs` |

## asset-manager/ — 素材管理工具

`npm run assets` 起一个独立窗口，管 `.assets`（原始素材）与 `assets`（项目产物）两棵树。

| 文件 | 放什么 |
| --- | --- |
| `main.mjs` | Electron 主进程：窗口、本地静态服务（预览与缩略图）、IPC |
| `preload.cjs` | 渲染层能用的那部分接口 |
| `lib/catalog.mjs` | 八个分类与各自的「应用到项目」预设 |
| `lib/library.mjs` | 扫描、增删改、应用与清单同步 |
| `renderer/` | 界面：分类导航、素材网格、详情面板、素材信息、体检 |

「应用到项目」按分类预设处理：小窝原样同步且产物名跟项目清单一致，壁纸 PNG 转 JPG 并带缩略图，
徽章裁成正方形再缩到 512，头像与头像框限制在 1024/512，其余原样同步。

脚本之间用相对路径互相引用（如 `assets/lib/zimage.mjs` 引入 `assets/models/gen-avatar.mjs`）；
仓库根下的模块一律按所在层数写 `../../../src/...`。
