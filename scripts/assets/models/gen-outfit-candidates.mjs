// 拿 Miya 的绿幕全身像批量换装，出一批候选服装图。
//
//   node scripts/assets/models/gen-outfit-candidates.mjs
//   node scripts/assets/models/gen-outfit-candidates.mjs --only=hanfu,maid
//
// 候选服装写在 scripts/assets/models/outfit-candidates.json 里。
// 每条候选自带 source：成熟线用 miya_new 的底图，清纯线用 default 的底图。
// 产物：.assets/models/miya/candidates/<服装id>/<时间戳>.png（绿幕全身像，只供挑选，不入库）。
// 可续跑：已经存在的图直接跳过。
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBinary, runTemplateEnvelope, uploadImage } from '../lib/comfy-runner.mjs';
import { pick } from './lib/lang.mjs';
import { candidatePrompt } from './lib/pipeline.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const HERE = join(ROOT, 'scripts', 'assets', 'models');

const HOST = process.env.COMFY_HOST || '127.0.0.1';
const PORT = Number(process.env.COMFY_PORT || 8188);
// 采样步数：一张改图在 1088×1920 上要跑几分钟，步数直接决定出图时长。
const STEPS = Number(process.env.STEPS || 25);

const spec = JSON.parse(await readFile(join(HERE, 'outfit-candidates.json'), 'utf8'));
const prompts = JSON.parse(await readFile(join(HERE, 'prompts.json'), 'utf8'));
const outDir = join(ROOT, '.assets', 'models', 'miya', 'candidates');

const only = process.argv.find((a) => a.startsWith('--only='));
const picked = only ? new Set(only.slice('--only='.length).split(',')) : null;
const list = picked ? spec.candidates.filter((c) => picked.has(c.id)) : spec.candidates;

await mkdir(outDir, { recursive: true });

let done = 0;
let failed = 0;
for (const candidate of list) {
  const dir = join(outDir, candidate.id);
  await mkdir(dir, { recursive: true });
  // 这个款式已经出过图就跳过：续跑不重做。
  if ((await readdir(dir)).some((f) => f.endsWith('.png'))) {
    done += 1;
    console.log(`[跳过] ${candidate.id}`);
    continue;
  }
  const dest = join(dir, `${Date.now()}.png`);

  // 成熟线走 miya_new，清纯线走 default：底图决定人物的年龄感。
  const source = join(ROOT, 'assets', 'models', 'miya', candidate.source, 'avatar.png');
  const negative = pick(spec.negatives[candidate.source], 'en');

  const prompt = candidatePrompt(prompts, candidate, 'en');

  try {
    const still = await uploadImage(source, HOST, PORT, `miya_cand_${candidate.id}.png`);
    const env = await runTemplateEnvelope(
      'image_qwen_image_2_1_image_edit',
      {
        '470.image': still,
        '475.image': still,
        '459.prompt': prompt,
        '459.negative_prompt': negative,
        '459.switch_1': 'false',
        '459.steps': String(STEPS),
        '459.seed': String(1000 + spec.candidates.indexOf(candidate) * 1009),
      },
      { host: HOST, port: PORT, timeout: 3600 },
    );
    const outputs = env?.data?.outputs || [];
    if (!outputs.length) throw new Error('改图没有产物');
    const url = typeof outputs[0] === 'string' ? outputs[0] : outputs[0].url;
    await writeFile(dest, await fetchBinary(url));
    done += 1;
    console.log(`[${done}/${list.length}] ${candidate.id} ${candidate.name}`);
  } catch (err) {
    failed += 1;
    console.error(`[失败] ${candidate.id}: ${err?.message || err}`);
  }
}
console.log(`完成 ${done}，失败 ${failed}`);
