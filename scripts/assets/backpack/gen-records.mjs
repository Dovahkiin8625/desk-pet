// 生成背包里的二十张唱片：曲子是 MiniMax Music 3 出的，封面是 z-image 出的。
//
//   node scripts/assets/backpack/gen-records.mjs
//   node scripts/assets/backpack/gen-records.mjs --id r01
//   node scripts/assets/backpack/gen-records.mjs --force
//
// 曲子 2~3 分钟（每首自己定），封面是 1024×1024 的 PNG 原始图，
// 唱片实物图由 gen-record-cases.mjs 把封面贴到 CD 盒上。
import { access, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runTemplate } from '../lib/comfy-runner.mjs';
import { generateOne } from '../lib/zimage.mjs';
import { RECORD_COVERS, RECORD_PROMPTS } from './prompts.mjs';
import { ADDR, HOST, OUT, PORT, RAW, ensureDir, parseArgs, seedFor, toMp3 } from './lib.mjs';

const DIR = 'records';

/** 一首歌有多长：两分到三分之间，按 id 定死。 */
function durationOf(id) {
  return 120 + (seedFor(id, 7) % 61);
}

/** 封面提示词。 */
function coverPrompt(item) {
  return (
    `${item.prompt}, album cover art, painterly digital illustration, warm muted palette, ` +
    'centered square composition, soft grain, no text, no letters, no logo'
  );
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const args = parseArgs();
  const outDir = await ensureDir(join(OUT, DIR));
  const rawDir = await ensureDir(join(RAW, DIR));
  const list = RECORD_PROMPTS.filter((p) => !args.ids.length || args.ids.includes(p.id));

  for (const item of list) {
    const cover = RECORD_COVERS.find((c) => c.id === item.id);
    const mp3Out = join(outDir, `${item.id}.mp3`);
    const rawPng = join(rawDir, `${item.id}.cover.png`);
    if (!args.force && (await exists(mp3Out)) && (await exists(rawPng))) {
      console.log(`${item.id} 已有，跳过`);
      continue;
    }

    const duration = durationOf(item.id);
    if (!args.force && !(await exists(mp3Out))) {
      console.log(`${item.id} 作曲（${duration}s）…`);
      const mp3 = await runTemplate(
        'audio_minimax_music_3',
        {
          '37.caption': item.caption,
          '37.lyrics': item.lyrics,
          '37.max_duration': String(duration),
          '37.seed': String(seedFor(item.id, 1)),
        },
        { host: HOST, port: PORT, timeout: 3600 },
      );
      const rawMp3 = join(rawDir, `${item.id}.mp3`);
      await writeFile(rawMp3, mp3);
      await toMp3(rawMp3, mp3Out, '96k');
      console.log(`  → ${mp3Out}`);
    }

    if (!args.force && !(await exists(rawPng))) {
      console.log(`${item.id} 封面…`);
      const png = await generateOne(
        ADDR,
        coverPrompt(cover),
        seedFor(item.id, 2),
        1024,
        1024,
      );
      await writeFile(rawPng, png);
      console.log(`  → ${rawPng}`);
    }
  }

  console.log('唱片完成');
}

await main();
