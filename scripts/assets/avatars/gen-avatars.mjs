// 生成成长系统的 40 张头像。
//
// 头像不是 Miya 的脸，是 40 个各不相同的小角色／小精灵：
// 每个等级解锁一个新朋友，从治愈的小猫一路到世界树之灵，
// 画风也跟着变（二次元、三维、浮世绘、敦煌、水墨、赛博……）。
//
// 出图走本机 ComfyUI 的官方 moss 文生图模板，方图 1:1。
// 产物是 assets/avatars/<id>.png（512×512），进仓库；
// 运行时只读这些图片，不连 ComfyUI——生成是离线的一次性动作。
//
//   node scripts/avatar/gen-avatars.mjs              # 生成缺的
//   node scripts/avatar/gen-avatars.mjs --force
//   node scripts/avatar/gen-avatars.mjs --only fox-in-rain,world-tree
import { access, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodePng, encodePng } from '../lib/png.js';
import { downsample } from '../icons/gen-icon.mjs';
import { runTemplate } from '../lib/comfy-runner.mjs';

/** 落盘的边长。 */
const OUT_SIZE = 512;

/**
 * 40 个角色：id / 名字 / 解锁等级 / seed / 提示词。
 *
 * 提示词都是从头写的：一级两件，越往后越稀有、越奇幻。
 * 构图一律近景（头肩），56px 的小圆格里才看得出是什么。
 */
export const AVATARS = Object.freeze([
  ['cat-nap', '打盹的猫猫', 1, 7101,
    'a cozy hand-painted anime illustration of an orange tabby cat napping while hugging a warm mug of cocoa, soft pastel colors, delicate linework, gentle rain on the window behind, close-up portrait, head and shoulders, centered'],
  ['bunny-baker', '兔耳面包师', 1, 7102,
    'a cheerful anime portrait of a rabbit-eared girl baker with flour dusted on her cheek, warm bakery glow behind her, soft shading and bright eyes, close-up portrait, head and shoulders, centered'],
  ['fox-in-rain', '雨里的小狐', 2, 7103,
    'a watercolor anime illustration of a young fox boy holding a paper umbrella in the rain, soft bleeding washes, teal and amber palette, close-up portrait, head and shoulders, centered'],
  ['lantern-moth', '提灯飞蛾', 2, 7104,
    'a whimsical storybook illustration of a giant moth carrying a tiny glowing lantern, bioluminescent wings, twilight forest bokeh, close-up portrait, centered'],
  ['deep-fish', '深海灯鱼', 3, 7105,
    'a cinematic 3D render of a round deep-sea anglerfish with a glowing lure, dark blue water and floating particles, subsurface lighting, close-up portrait, centered'],
  ['cloud-sheep', '云朵羊', 3, 7106,
    'a 3D animated film character of a fluffy sheep made of living clouds, soft global illumination, dreamy sunrise sky, close-up portrait, head and shoulders, centered'],
  ['sticker-bear', '贴纸小熊', 4, 7107,
    'a kawaii sticker illustration of a chubby bear cub waving, thick white die-cut border, bold flat colors, simple rounded shapes, close-up portrait, centered'],
  ['cyber-cat', '霓虹猫', 4, 7108,
    'a cyberpunk 3D render of a street cat wearing mirrored sunglasses, magenta and cyan neon rim light, rain-slick alley bokeh, close-up portrait, centered'],
  ['ukiyo-fox', '浮世绘狐娘', 5, 7109,
    'a ukiyo-e woodblock print portrait of a fox woman, flat color areas, bold outlines, stylized waves and blossoms, close-up portrait, centered'],
  ['clay-panda', '黏土熊猫', 5, 7110,
    'a claymation style portrait of a round baby panda, modelling clay with visible fingerprints, soft studio light, pastel backdrop, close-up portrait, centered'],
  ['gongbi-lotus', '工笔莲花仙', 6, 7111,
    'a traditional Chinese gongbi painting portrait of a lotus fairy, fine brush lines, mineral pigments on silk, delicate water lilies, close-up portrait, centered'],
  ['enamel-fox', '搪瓷小狐', 6, 7112,
    'a vintage enamel pin style illustration of a smiling fox, chipped glossy enamel texture, cream background with halftone dots, close-up portrait, centered'],
  ['ink-swordsman', '水墨剑客', 7, 7113,
    'a Chinese ink wash painting portrait of a young swordsman with a topknot, bold black brush strokes, misty mountains, rice paper texture, close-up portrait, centered'],
  ['paper-fox', '剪纸狐', 7, 7114,
    'a layered paper cutout illustration of a sitting fox, crisp cut edges and soft drop shadows, red and cream paper, close-up portrait, centered'],
  ['dollhouse-girl', '玩偶屋少女', 8, 7115,
    'a delicate storybook illustration of a girl in a dollhouse attic, miniature furniture and warm fairy lights, painted gouache texture, close-up portrait, centered'],
  ['clockwork-hare', '发条野兔', 8, 7116,
    'a steampunk 3D render of a brass mechanical rabbit with exposed gears, copper pipes and steam, warm workshop light, close-up portrait, centered'],
  ['dunhuang-apsara', '敦煌飞天', 9, 7117,
    'a Dunhuang mural style portrait of a flying apsara, weathered mineral pigments, gold leaf halo, ancient cracked wall, close-up portrait, centered'],
  ['pointillism-bird', '点彩飞鸟', 9, 7118,
    'a pointillist painting portrait of a small songbird, dense tiny dots of pure color blending into the feathers, pale ground, close-up portrait, centered'],
  ['prism-moth', '棱镜飞蛾', 10, 7119,
    'a glass sculpture style 3D render of a moth with translucent faceted wings splitting rainbow light, dark backdrop, close-up portrait, centered'],
  ['jelly-kid', '水母宝宝', 10, 7120,
    'a dreamy 3D render of a baby jellyfish with a translucent bell and glowing tentacles, floating in deep blue water, close-up portrait, centered'],
  ['bronze-mask', '青铜面具少年', 11, 7121,
    'a Chinese bronze artifact style portrait of a masked youth with long curved horns, raised cast relief and green patina, dark museum backdrop, close-up portrait, centered'],
  ['coral-mermaid', '珊瑚人鱼', 11, 7122,
    'a luminous 3D render of a mermaid with coral growth on her shoulder, turquoise underwater light, sunlit surface above, close-up portrait, centered'],
  ['mosaic-cat', '马赛克猫', 12, 7123,
    'a mosaic art portrait of a cat, small tessera tiles with thick gold grout, warm and cool tiles, close-up portrait, centered'],
  ['blackboard-owl', '黑板上的猫头鹰', 12, 7124,
    'a chalk drawing of an owl on a green blackboard, dusty white strokes and eraser smudges, chalkboard texture, close-up portrait, centered'],
  ['pop-girl', '波普少女', 13, 7125,
    'a pop art portrait of a young woman, bold flat comic colors, Ben-Day halftone dots, hard black outlines, close-up portrait, centered'],
  ['manga-hero', '漫画主角', 13, 7126,
    'a black and white manga portrait of a young hero with wind-blown hair, screentone shading, ink linework and speed lines, close-up portrait, centered'],
  ['felt-fox', '羊毛毡狐', 14, 7127,
    'a needle-felted wool portrait of a fox cub, fuzzy fibre texture and tiny stitched eyes, soft neutral background, close-up portrait, centered'],
  ['crochet-dragon', '钩针小龙', 14, 7128,
    'a crocheted yarn portrait of a tiny dragon, visible stitches and soft wool colors, small felt horns, close-up portrait, centered'],
  ['cross-stitch-girl', '十字绣少女', 15, 7129,
    'a cross-stitch embroidery portrait of a girl in a garden, visible X stitches on linen grid, bright floss colors, close-up portrait, centered'],
  ['plush-bunny', '毛绒兔', 15, 7130,
    'a plush toy style portrait of a floppy-eared bunny, velvety fabric and stitched seams, soft studio light, close-up portrait, centered'],
  ['cyber-samurai', '赛博浪人', 16, 7131,
    'a cyberpunk 3D render of a ronin with a holographic visor and a glowing blade, neon alley rain, cinematic, close-up portrait, centered'],
  ['ice-fox', '冰晶狐', 16, 7132,
    'a crystal 3D render of a fox made of clear ice, internal fractures and a cold blue core, frosty fog, close-up portrait, centered'],
  ['crystal-spirit', '水晶灵', 17, 7133,
    'a luminous 3D render of a spirit made of cut crystal, refracted light inside, floating shards, deep violet void, close-up portrait, centered'],
  ['flame-phoenix', '火焰凤凰', 17, 7134,
    'a cinematic 3D render of a phoenix made of living flame, ember sparks and glowing feathers, black smoky sky, close-up portrait, centered'],
  ['ink-wolf', '水墨孤狼', 18, 7135,
    'a Chinese ink wash portrait of a lone wolf, sweeping black brush strokes and splashed ink, bamboo and empty space, close-up portrait, centered'],
  ['nebula-whale', '星海鲸', 18, 7136,
    'a cosmic 3D render of a whale swimming through a nebula, violet and teal stardust, tiny glowing plankton, close-up portrait, centered'],
  ['aurora-deer', '极光鹿', 19, 7137,
    'a dreamy 3D render of a deer with antlers of green and teal aurora light, snowy plain, starry sky, close-up portrait, centered'],
  ['galaxy-cat', '银河猫', 19, 7138,
    'a cosmic 3D render of a cat curled among stars, swirling galaxy dust in its fur, deep space glow, close-up portrait, centered'],
  ['vaporwave-girl', '蒸汽波少女', 20, 7139,
    'a vaporwave portrait of a girl with chrome hair and pink highlights, retro grid horizon, gradient sunset, chrome and lens flare, close-up portrait, centered'],
  ['world-tree', '世界树之灵', 20, 7140,
    'an epic 3D render of a spirit girl formed of golden light and jade leaves at the foot of a glowing world tree, fireflies, monumental scale, close-up portrait, centered'],
]);

function argValue(name, fallback) {
  const i = process.argv.indexOf(name);
  if (i === -1) return fallback;
  return process.argv[i + 1] || fallback;
}

/** 出图：moss 文生图模板，方图 1:1。 */
async function generate(prompt, seed, host, port) {
  return runTemplate(
    'image_moss_image_t2i',
    {
      '18.value': prompt,
      '18.seed': seed,
      '19.aspect_ratio': '1:1 (Square)',
      '19.megapixels': 1,
    },
    { host, port },
  );
}

export async function main() {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const OUT_DIR = argValue('--out', '') || join(ROOT, 'assets', 'avatars');
  const host = argValue('--host', '127.0.0.1');
  const port = Number(argValue('--port', '8188'));
  const force = process.argv.includes('--force');
  const only = argValue('--only', '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  await mkdir(OUT_DIR, { recursive: true });

  let done = 0;
  let skipped = 0;
  for (const [id, , , seed, prompt] of AVATARS) {
    if (only.length && !only.includes(id)) continue;
    const file = join(OUT_DIR, `${id}.png`);
    if (!force) {
      try {
        await access(file);
        console.log(`跳过 ${id}（已存在）`);
        skipped += 1;
        continue;
      } catch {
        /* 没有就生成 */
      }
    }
    try {
      const raw = await generate(prompt, seed, host, port);
      const png = encodePng(OUT_SIZE, OUT_SIZE, downsample(decodePng(raw), OUT_SIZE));
      await writeFile(file, png);
      console.log(`生成 ${id}（${png.length} 字节）`);
      done += 1;
    } catch (err) {
      console.error(`第 ${id} 张生成失败：${err?.message || err}`);
      process.exitCode = 1;
    }
  }
  console.log(`生成 ${done} 张，跳过 ${skipped} 张 → ${OUT_DIR}`);
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entry === import.meta.url) {
  await main();
}
