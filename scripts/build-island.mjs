import { readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
const dir = new URL('./island/', import.meta.url);
const files = ["prefs","base","craft","weather","land","house","garden","rooms","pier","plants","details","coast","lagoon","light","day","life","audio","mirror","tidepool","recorder","studio","yard","cape","suites","explore","voyage","companion","supper","island-games","parlor","echo","miya-path","miya-look","miya-motion","miya-rig","wheel","miya","map","furnish","system","app","bridge"];
const sources = await Promise.all(files.map(n=>readFile(new URL(n+'.js',dir),'utf8')));
const result = await build({stdin:{contents:sources.join('\n')},format:'esm',target:'es2022',minify:true,write:false});
await writeFile(new URL('../src/renderer/island/scene.js',import.meta.url),result.outputFiles[0].contents);

