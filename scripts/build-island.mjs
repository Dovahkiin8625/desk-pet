import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const dir = new URL('./island/', import.meta.url);
const files = ["prefs","base","models","food","craft","weather","land","house","garden","rooms","pier","plants","details","coast","lagoon","light","day","life","audio","mirror","tidepool","recorder","studio","yard","cape","suites","explore","voyage","companion","supper","island-games","parlor","echo","miya-path","miya-look","miya-motion","gestures","presence","resident3d","rest","autonomy","miya-rig","wheel","miya","map","furnish","system","app","bridge"];
const sources = await Promise.all(files.map(n=>readFile(new URL(n+'.js',dir),'utf8')));
// 相对导入按 scripts/island/ 解析并打进这一份；three 留在外面，由页面按相对路径自己加载。
const result = await build({stdin:{contents:sources.join('\n'),resolveDir:fileURLToPath(dir)},bundle:true,format:'esm',target:'es2022',minify:true,write:false,external:['./three.module.min.js']});
await writeFile(new URL('../src/renderer/island/scene.js',import.meta.url),result.outputFiles[0].contents);

