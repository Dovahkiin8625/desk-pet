# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

## 5. Other Rules

- 将本工程视为全新项目：任何改动都按最优方案设计，忽略沉没成本，不考虑历史债务与数据迁移。
- 改动不留痕：不保留废弃代码、废弃注释与兼容分支；该删的彻底删掉，变动要一次做干净，不写"为什么这么改"的注释。
- 注释保持简洁，不添加任何因本次改动而新增的说明性注释。
- UI 界面中不得出现对代码逻辑的解释性说明。
- 注释应简洁明了，不啰嗦，不记录历史变动。
- 插件开发指南在 **`docs/开发说明/插件开发指南.md`**
- 插件自己的配置放在**插件自身的页面**里管，不放在 Miya 的【设置】下。清单的 `settings[]` 声明的控件由宿主追加到该插件自己的页面末尾。
- 开发和修改插件时，不要动宿主代码，仅动自己插件的代码，如果涉及到需要宿主框架代码变动的，请问我并在我同意下才可以。
- 开发和修改插件时，如果只改动了自己插件的代码，则不论单元测试还是e2e，仅跑自己插件的测试。
- 素材由**素材工具工程**（`E:/project/miya-assets`）生产，本工程只放成品（`assets/`）。出图出片的脚本、提示词与清单都在那边。
- 素材一律**压过再入库**：原始产物留在素材工具工程的 `.assets/`（只留本机），压好的放进本工程的 `assets/`（运行时读这一份）。以后新增素材都按这个来：图片压成 JPEG/WebP，音乐压成低码率 mp3，视频压成 720p H.264。
- 做动作片段时机位与重出的规矩都在素材工具工程那边（它的 `CLAUDE.md` 里写着）。
