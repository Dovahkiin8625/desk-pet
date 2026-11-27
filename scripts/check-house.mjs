// 核对「小窝」素材清单与磁盘上的文件是否一致。
//
// 为什么需要这个脚本：生成脚本写清单时是**按动作配对合并**的
// （改名过的动作会顶掉旧条目），所以跑一遍脚本就可能悄悄把清单里的
// 某几条裁掉，或者留下盘上有、清单里没有的孤儿文件。
// 清单一乱，「小窝」里就会少动作或者播到不存在的片子。
//
// 用法：
//   node scripts/check-house.mjs
import { readFile, readdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOUSE = join(ROOT, 'assets/house');

const manifest = JSON.parse(await readFile(join(HOUSE, 'manifest.json'), 'utf8'));
const listed = new Set();
let bad = 0;

for (const room of manifest.rooms) {
  for (const look of room.looks) {
    for (const clip of look.clips) {
      listed.add(clip.file);
      listed.add(clip.cover);
      for (const f of [clip.file, clip.cover]) {
        try {
          await stat(join(ROOT, 'assets', f));
        } catch {
          console.log('缺文件', room.id, clip.id, f);
          bad++;
        }
      }
    }
  }
}

for (const room of manifest.rooms) {
  for (const f of await readdir(join(HOUSE, room.id))) {
    if (f.startsWith('_')) continue;
    const p = `house/${room.id}/${f}`;
    if (!listed.has(p)) {
      console.log('孤儿', p);
      bad++;
    }
  }
}

console.log(bad ? `有问题 ${bad} 处` : '清单与素材一致');
process.exit(bad ? 1 : 0);
