import { createRequire } from 'node:module';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { extname } from 'node:path';
import { Readable } from 'node:stream';
import { resolveStaticFile, isDeniedResource } from './staticFiles.js';
import { THEMES_STYLESHEET_PATH, buildThemesStylesheet } from './themes.js';

const SCHEME = 'app';
const HOST = 'bundle';

/**
 * electron 的 protocol 模块。
 *
 * 这里用 require 而不是 `import { protocol } from 'electron'`：
 * 具名导入**只在 Electron 里成立**（普通 Node 里 electron 只是个启动器路径），
 * 而本模块还要被插件宿主（src/main/plugins/host.js）import——
 * 宿主的单元测试跑在普通 Node 里。
 */
const requireElectron = createRequire(import.meta.url);
function electronProtocol() {
  return requireElectron('electron').protocol;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.vrm': 'model/gltf-binary',
  '.gz': 'application/gzip',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.moc3': 'application/octet-stream',
  '.ico': 'image/x-icon',
};

/** 必须在 app ready 之前调用。 */
export function registerSchemePrivileges() {
  electronProtocol().registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
      },
    },
  ]);
}

/**
 * 必须在 app ready 之后调用。
 *
 * virtualRoots：「URL 前缀 → 真实目录」的映射。用户导入的 Live2D 模型
 * 存在 userData（安装目录可能没有写权限），于是给它一个虚拟根，
 * 渲染层就能用和内置模型一样的 URL 形状去取它们。
 *
 * getThemeState：返回当前主题（{ theme, scheme }）或 null。
 * 页面里会把它标到 <html> 上——页面第一帧就是对的，
 * 不用等渲染层拿到主题再改一次。
 */
export function registerAppProtocol(rootDir, virtualRoots = null, getThemeState = null) {
  electronProtocol().handle(SCHEME, async (request) => {
    const url = new URL(request.url);
    // 主题样式表：themes 目录里的每个主题拼成一张。
    if (url.pathname === THEMES_STYLESHEET_PATH) {
      const css = await buildThemesStylesheet(rootDir);
      return new Response(css, {
        status: 200,
        headers: { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    // 拒绝以点开头的路径段（.git / .env / .superpowers 等）。
    // app:// 的根是整个项目目录，渲染层不需要这些内容，
    // 一旦漏出去就能读到版本库配置与本地密钥文件。
    // 每个路径段都要**先解码再判断**：WHATWG URL 不会规范化 %2e，
    // 而 resolveStaticFile 会解码——不先解码的话 %2egit 能绕过这个检查，
    // 实测 app://bundle/%2egit/config 曾返回 200。
    const segments = url.pathname
      .split('/')
      .filter(Boolean)
      .flatMap((seg) => {
        let decoded = seg;
        try {
          decoded = decodeURIComponent(seg);
        } catch {
          decoded = seg;
        }
        // 反斜杠同样是分隔符：%5c 解码后是 "\"，不当作分隔符的话
        // "\.git" 不以 "." 开头，能绕过这个检查；而 resolveStaticFile 会把
        // "\" 归一化成 "/"，最终仍指向 <root>/.git/config。
        return decoded.replace(/\\/g, '/').split('/');
      })
      .filter(Boolean);
    if (segments.some((seg) => seg.startsWith('.') && seg !== '.' && seg !== '..')) {
      return new Response('Forbidden', { status: 403 });
    }
    const resolved = resolveStaticFile(rootDir, url.pathname, virtualRoots);
    if (!resolved) return new Response('Not Found', { status: 404 });
    // 密钥类文件一律不提供：app:// 的根是整个项目目录，
    // 而根目录里可能躺着用户的 API Key（minimax-api-key）。
    // 渲染层不是可信边界——它只要 fetch 一次就把密钥读走了。
    if (isDeniedResource(resolved.filePath)) {
      console.warn('[miya] 拒绝提供受保护的资源：', url.pathname);
      return new Response('Forbidden', { status: 403 });
    }
    try {
      const type = MIME[extname(resolved.filePath).toLowerCase()] || 'application/octet-stream';
      if (type.startsWith('text/html')) {
        const html = stampTheme((await readFile(resolved.filePath)).toString('utf8'), getThemeState?.());
        return new Response(html, { status: 200, headers: { 'content-type': type } });
      }
      const range = request.headers.get('range');
      if (range) {
        const partial = await serveRange(resolved.filePath, range, type);
        if (partial) return partial;
      }
      const data = await readFile(resolved.filePath);
      return new Response(data, {
        status: 200,
        headers: { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': String(data.length) },
      });
    } catch (err) {
      // 权限错误、EISDIR 等与「文件不存在」必须区分，否则无法排查。
      if (err?.code !== 'ENOENT') {
        console.warn('[miya] 资源读取失败：', resolved.filePath, err?.message);
      }
      return new Response('Not Found', { status: 404 });
    }
  });
}

export function appUrl(pathname) {
  return `${SCHEME}://${HOST}${pathname.startsWith('/') ? '' : '/'}${pathname}`;
}

/**
 * 区间请求（206）。
 *
 * Chromium 的媒体元素只有拿到 206 + Accept-Ranges 才会把进度条变成可拖的，
 * 否则整段媒体被当成「不可 seek」，拖动进度条毫无反应。
 */
async function serveRange(filePath, rangeHeader, type) {
  const info = await stat(filePath);
  if (!info.isFile()) return null;
  const size = info.size;
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) return null;
  let start;
  let end;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Number(match[2]);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  if (start > end || start >= size) {
    return new Response(null, {
      status: 416,
      headers: { 'content-range': `bytes */${size}` },
    });
  }
  end = Math.min(end, size - 1);
  const stream = createReadStream(filePath, { start, end });
  return new Response(Readable.toWeb(stream), {
    status: 206,
    headers: {
      'content-type': type,
      'content-length': String(end - start + 1),
      'content-range': `bytes ${start}-${end}/${size}`,
      'accept-ranges': 'bytes',
    },
  });
}

/**
 * 把当前主题标到页面的 <html> 上。
 *
 * 不这么做的话，页面要等渲染层拿到主题才换色——
 * 中间那一帧是**没上色的**（白底黑字），窗口一开就能看见。
 */
function stampTheme(html, state) {
  if (!state?.theme) return html;
  return html.replace(/<html(\s[^>]*)?>/i, (_m, attrs = '') => {
    const kept = attrs.replace(/\s+data-(theme|scheme)="[^"]*"/gi, '');
    return `<html${kept} data-theme="${state.theme}" data-scheme="${state.scheme}">`;
  });
}
