#!/usr/bin/env node
/**
 * 新建一个插件的脚手架。
 *
 *   node scripts/project/new-plugin.mjs <插件 id> [显示名]
 *
 * 生成的东西放进 `plugins/<id>/`：
 *
 * - `plugin.json`：清单（id、名字、关键词、设置项）
 * - `main.js`：入口（声明式界面 + 一个动作 + 存盘的用法）
 * - `skill.md`：给 agent 的说明书
 * - `test/unit/<id>-plugin.test.js`：一条冒烟测试
 *
 * 生成的是**能跑起来**的最小插件：装上就能在面板里搜到、点开。
 * 想让它有自己的页面，把清单里的 `window.page` 指向一个 html，
 * 再照着 `docs/插件开发说明/插件开发指南.md` 的第 6 节写。
 */

import { mkdir, writeFile, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** 插件 id 的形状：与 src/shared/plugin.js 的 PLUGIN_ID_RE 一致。 */
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** 插件目录里已经有的东西（避免覆盖）。 */
async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function manifest(id, name) {
  return {
    id,
    name,
    icon: 'sparkles',
    description: `${name}插件`,
    keywords: [id],
    entry: 'main.js',
    window: {
      title: name,
      width: 640,
      height: 480,
      refreshMs: 0,
    },
    settings: [
      {
        key: 'greeting',
        label: '打招呼时说什么',
        type: 'text',
        default: '你好',
        hint: '在插件自己的页面里改',
      },
    ],
  };
}

function entry(id, name) {
  return `/**
 * ${name}。
 *
 * 插件长什么样：\`page()\` 算出个页面描述，宿主拿去画；
 * \`action()\` 处理用户在界面上做的动作。
 *
 * 插件拿到的 \`ctx\` 里有什么，看 docs/插件开发说明/插件开发指南.md。
 */
export default function create${id.replace(/(^|-)([a-z])/g, (_, __, c) => c.toUpperCase())}Plugin() {
  /** 算一次页面。 */
  const page = async (ctx) => {
    const count = Number((await ctx.store.get('count', 0)) || 0);
    return ctx.ui.makePage({
      pluginId: '${id}',
      title: '${name}',
      subtitle: \`点了 \${count} 次\`,
      blocks: [
        ctx.ui.textBlock(\`${name}：你好\`),
        ctx.ui.buttonsBlock([
          { id: 'bump', label: '点一下', primary: true },
          { id: 'reset', label: '归零' },
        ]),
      ],
    });
  };

  return {
    page,

    /** 处理一个动作：用户点了按钮。 */
    async action(ctx, actionId) {
      if (actionId === 'bump') {
        const count = Number((await ctx.store.get('count', 0)) || 0) + 1;
        await ctx.store.set('count', count);
        return { ...page(ctx), status: \`第 \${count} 次\` };
      }
      if (actionId === 'reset') {
        await ctx.store.set('count', 0);
        return { ...page(ctx), status: '归零了' };
      }
      return page(ctx);
    },
  };
}
`;
}

function skill(id, name) {
  return `# ${name}

这个技能怎么用，写给 agent 看。

- 什么时候该用它：用户问到「${name}」相关的事时。
- 怎么用：调用插件提供的工具，或者让用户打开「${name}」的界面。
`;
}

function test(id, name) {
  return `// test/unit/${id}-plugin.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateManifest } from '../../src/shared/plugin.js';
import createPlugin from '../../plugins/${id}/main.js';

const manifest = ${JSON.stringify(manifest(id, name), null, 2).replace(/\n/g, '\n')};

test('清单是合法的', () => {
  const result = validateManifest(manifest);
  assert.equal(result.ok, true, result.errors?.join('；'));
});

test('页面能算出来', async () => {
  const plugin = createPlugin();
  const ctx = {
    ui: {
      makePage: (page) => page,
      textBlock: (text) => ({ kind: 'text', text }),
      buttonsBlock: (buttons) => ({ kind: 'buttons', buttons }),
    },
    store: { get: async (_k, fallback) => fallback, set: async () => {} },
  };
  const page = await plugin.page(ctx);
  assert.equal(page.pluginId, '${id}');
  assert.ok(Array.isArray(page.blocks));
});
`;
}

async function main() {
  const [id, nameArg] = process.argv.slice(2);
  if (!id) {
    console.error('用法：node scripts/project/new-plugin.mjs <插件 id> [显示名]');
    process.exit(1);
  }
  if (!ID_RE.test(id)) {
    console.error(`插件 id「${id}」不合法：只能用小写字母、数字与连字符`);
    process.exit(1);
  }
  const name = String(nameArg || '').trim() || id;
  const dir = join(ROOT, 'plugins', id);
  if (await exists(dir)) {
    console.error(`插件目录已经存在了：plugins/${id}`);
    process.exit(1);
  }
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, 'plugin.json'),
    `${JSON.stringify(manifest(id, name), null, 2)}\n`,
    'utf8'
  );
  await writeFile(join(dir, 'main.js'), entry(id, name), 'utf8');
  await writeFile(join(dir, 'skill.md'), skill(id, name), 'utf8');
  const testFile = join(ROOT, 'test', 'unit', `${id}-plugin.test.js`);
  if (!(await exists(testFile))) {
    await writeFile(testFile, test(id, name), 'utf8');
  }
  console.log(`建好了：plugins/${id}/`);
  console.log(`  plugin.json   清单`);
  console.log(`  main.js       入口`);
  console.log(`  skill.md      给 agent 的说明书`);
  console.log(`  test/unit/${id}-plugin.test.js  冒烟测试`);
  console.log('');
  console.log('下一步：');
  console.log(`  1. 改 plugins/${id}/plugin.json 的 name / description / keywords`);
  console.log(`  2. 在 plugins/${id}/main.js 里写自己的逻辑`);
  console.log(`  3. npm start，然后在面板里搜「${name}」`);
}

main().catch((err) => {
  console.error('建插件失败：', err?.message || err);
  process.exit(1);
});
