// 构建小窝里的 3D 客厅：把 three 与场景源码内联进一个 html 文件。
// 用法：npm run build:room3d
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const src = path.join(root, 'src', 'renderer', 'nest', 'room3d');
const ORDER = [
  '00-utils.js',
  '10-textures.js',
  '20-materials.js',
  '30-room.js',
  '40-furniture.js',
  '45-furniture2.js',
  '47-props.js',
  '48-miya.js',
  '50-outdoor.js',
  '60-sky.js',
  '70-weather.js',
  '80-env.js',
  '85-interact.js',
  '90-ui.js',
  '99-main.js',
];
const NL = String.fromCharCode(10);
const SLASH = String.fromCharCode(92) + '/script';

const res = await build({
  entryPoints: [path.join(src, 'three-entry.js')],
  bundle: true,
  format: 'iife',
  globalName: 'THREE',
  minify: true,
  write: false,
  target: 'es2020',
  legalComments: 'none',
});
const three = res.outputFiles[0].text;
const app = ORDER.map(
  (f) => '// ===== ' + f + ' =====' + NL + fs.readFileSync(path.join(src, 'js', f), 'utf8'),
).join(NL);
const css = fs.readFileSync(path.join(src, 'style.css'), 'utf8');
// 内联脚本里不能出现字面的结束标签
const safe = (s) => s.split('</script').join('<' + SLASH);

let html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
html = html
  .replace('/*__CSS__*/', () => css)
  .replace('/*__THREE__*/', () => safe(three))
  .replace('/*__APP__*/', () => safe('(function () {' + NL + "'use strict';" + NL + app + NL + '})();'));

const out = path.join(root, 'src', 'renderer', 'nest', 'room3d.html');
fs.writeFileSync(out, html);
console.log(
  'built ' + path.relative(root, out) + '  ' + (html.length / 1024).toFixed(0) + ' KB',
);
