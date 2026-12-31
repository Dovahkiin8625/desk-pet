// Build from the Studio source. Only the runtime and the assets it loads ship.
import {gzipSync} from 'node:zlib'
import {writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {mkdir,copyFile,readFile,readdir} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
const src=resolve(process.argv[2]||join(root,'../07.demo/3d-html-demo/miya-charakuru'),'app')
const out=join(root,'src/renderer/miya3d')
await mkdir(out,{recursive:true})
// The island mounts the Studio controls against its existing VRM, without a second renderer.
const page=await readFile(join(src,'index.html'),'utf8')
const aside=page.match(/<aside>[\s\S]*?<\/aside>/)?.[0]
if(!aside?.includes('id="sliders"')||!aside.includes('id="clothes"'))throw Error('Studio editor markup missing')
await writeFile(join(out,'editor.html'),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><link rel="stylesheet" href="factory.css"><link rel="stylesheet" href="editor.css"><body><div class="caption" hidden><span></span></div>'+aside+'</body></html>')
await copyFile(join(src,'style.css'),join(out,'factory.css'))
const variants=JSON.parse(await readFile(join(src,'idles.json'),'utf8'))
const idle=variants[0].key
for(const {key} of variants.slice(1)){
 if(!/^idle\d+$/.test(key))throw Error('Unexpected idle key '+key)
 await writeFile(join(out,key+'.json.gz'),gzipSync(await readFile(join(src,key+'.json'))))
}
const files=['studioLights.js',...(await readdir(src)).filter(n=>/^card-.*\.webp$/.test(n)),'avatar.vrm','motions.json','inner.json','idles.json',idle+'.json','fringe.json','bob.json','bun.json',
 ...['braid','buns','hime','lob','pixie','plaits','pony','twins','wolf'].flatMap(n=>[n+'.json',n+'-map.json']),
 ...(await readdir(src)).filter(n=>/^wear-[a-zA-Z]+\.gz$/.test(n))]
await build({entryPoints:[join(src,'runtime.js')],outfile:join(out,'runtime.js'),bundle:true,format:'esm',target:'es2022',minify:true,
 plugins:[{name:'host-three',setup(b){b.onResolve({filter:/^three$/},()=>({path:'../island/three.module.min.js',external:true}))}}]})
for(const file of files)await copyFile(join(src,file),join(out,file))
await copyFile(join(src,'vendor/three-vrm-LICENSE.txt'),join(out,'three-vrm-LICENSE.txt'))
console.log('Miya Runtime:',files.length+variants.length-1,'assets;',variants.length,'idle clips')
