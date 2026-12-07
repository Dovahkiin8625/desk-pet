/**
 * 服装包：把没随程序一起装的那些衣服打成可以手动安装的包。
 *
 * 打包时程序只带默认那一套（见 package.json 的 build.files），
 * 其余的服装打成一个文件夹：<输出>/outfits/<形象 id>/<服装 id>/
 * 用户把它复制到安装目录的 resources/outfits/ 下就能用上。
 *
 *   mods/outfits/miya/bunny_hoodie/     ← 复制这个
 *   mods/outfits/miya/bunny_hoodie/outfit.json
 *   mods/outfits/miya/bunny_hoodie/webm/…
 *
 * 服装包里的动作文件路径与模型级清单里的 clips[] 一一对应，
 * 所以这套衣服装上后能播的动作就是清单里那些。
 */
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MODEL_ID = 'miya';
const MODEL_DIR = join(ROOT, 'assets', 'models', MODEL_ID);
const OUT_DIR = join(ROOT, 'mods', 'outfits', MODEL_ID);

/** 随程序一起装的衣服。其余的做成服装包。 */
const BUNDLED_OUTFITS = ['default'];

/** 服装包里要带的素材目录。 */
const ASSET_DIRS = ['webm', 'preview'];

/** 服装包里要带的图。 */
const ASSET_FILES = ['avatar.png', 'avatar-full.png', 'avatar-head.png', 'outfit-thumb.png'];

async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

/**
 * 服装表与打包排除项要对得上：打包排除的正好是没随程序装的那几套。
 * 对不上就直接报错——否则装出来的程序会缺衣服，而用户根本不知道为什么。
 */
async function checkPackageJson(manifest) {
  const pkg = await readJson(join(ROOT, 'package.json'));
  const files = pkg?.build?.files || [];
  const notBundled = manifest.outfits
    .map((o) => o.id)
    .filter((id) => !BUNDLED_OUTFITS.includes(id));
  const excluded = new Set();
  for (const pattern of files) {
    if (typeof pattern !== 'string' || !pattern.startsWith('!')) continue;
    const m = pattern.match(/^!assets\/models\/([a-z0-9_-]+)\/([a-z0-9_-]+)\/\*\*$/);
    if (m) excluded.add(m[2]);
  }
  const missing = notBundled.filter((id) => !excluded.has(id));
  const extra = [...excluded].filter((id) => !notBundled.includes(id));
  if (missing.length || extra.length) {
    throw new Error(
      [
        'package.json 的 build.files 与服装清单对不上：',
        missing.length ? `没有排除：${missing.join('、')}` : '',
        extra.length ? `多排除：${extra.join('、')}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }
}

/** 一套服装打成包。 */
async function packOutfit(outfit) {
  const src = join(MODEL_DIR, outfit.dir);
  const dest = join(OUT_DIR, outfit.id);
  await rm(dest, { recursive: true, force: true });
  await mkdir(dest, { recursive: true });
  for (const dir of ASSET_DIRS) {
    await cp(join(src, dir), join(dest, dir), { recursive: true });
  }
  for (const file of ASSET_FILES) {
    await cp(join(src, file), join(dest, file));
  }
  const meta = {
    id: outfit.id,
    name: outfit.name,
    unlockLevel: outfit.unlockLevel,
    avatar: 'avatar-head.png',
    portrait: 'avatar-full.png',
    thumb: 'outfit-thumb.png',
  };
  await writeFile(join(dest, 'outfit.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  return meta;
}

const manifest = await readJson(join(MODEL_DIR, 'avatar.json'));
await checkPackageJson(manifest);

await mkdir(OUT_DIR, { recursive: true });
const packed = [];
for (const outfit of manifest.outfits) {
  if (BUNDLED_OUTFITS.includes(outfit.id)) continue;
  packed.push(await packOutfit(outfit));
}

await writeFile(
  join(ROOT, 'mods', 'README.md'),
  [
    '# 服装包',
    '',
    '把 `outfits/` 整个目录复制到 Miya 安装目录下的 `resources/outfits/`：',
    '',
    '```',
    'C:\\Program Files\\Miya\\resources\\outfits\\',
    '```',
    '',
    '复制完重启 Miya，这套衣服就出现在换装列表里，按它的等级解锁。',
    '',
    `内置的那一套（${BUNDLED_OUTFITS.join('、')}）不用装。`,
    '',
    ...packed.map((p) => `- ${p.name}（${p.id}）：${p.unlockLevel} 级解锁`),
    '',
  ].join('\n'),
  'utf8',
);

console.log(`[mod] 打了 ${packed.length} 个服装包：${packed.map((p) => p.id).join('、')}`);
console.log(`[mod] 复制 ${join(ROOT, 'mods', 'outfits')} 到安装目录的 resources/outfits/`);
