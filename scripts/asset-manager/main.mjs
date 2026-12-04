// 素材管理工具的 Electron 主进程。
//
// 一个窗口管两件事：浏览 .assets 里的原始素材，把处理后的产物同步到 assets。
import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { nativeImage } from 'electron';
import { CATEGORIES, CATEGORY_MAP, mediaKind } from './lib/catalog.mjs';
import {
  RAW_DIR,
  OUT_DIR,
  applyItems,
  audit,
  createModel,
  deleteModel,
  houseRooms,
  listCards,
  listCategory,
  modelCards,
  removeItems,
  renameItem,
  replaceItem,
  revertItems,
  manifestConfig,
  entryDraft,
  saveManifestConfig,
  updateModel,
  upload,
  usage,
} from './lib/library.mjs';

let mainWindow = null;
let server = null;
let port = 0;

// 工具自己的数据目录，别跟 Miya 本体抢 userData。
app.setPath('userData', join(app.getPath('appData'), 'miya-asset-manager'));

/* --------------------------------- 静态服务 --------------------------------- */

function startServer() {
  server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const parts = url.pathname.split('/').filter(Boolean);
    const [scope, categoryId, ...rest] = parts;
    if (!CATEGORY_MAP.has(categoryId) || !rest.length) {
      res.writeHead(404).end('not found');
      return;
    }
    const rel = rest.join('/');
    if (rel.includes('..')) {
      res.writeHead(400).end('bad path');
      return;
    }
    const base = scope === 'out' ? join(OUT_DIR, categoryId) : join(RAW_DIR, categoryId);
    let file = join(base, rel);
    if (scope === 'thumb') {
      try {
        file = await thumbnail(categoryId, rel);
      } catch {
        res.writeHead(404).end('no thumb');
        return;
      }
    }
    try {
      await sendFile(req, res, file);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      port = server.address().port;
      resolve(port);
    });
  });
}

/** 带 Range 的文件响应，视频才能拖进度。 */
async function sendFile(req, res, file) {
  const info = await stat(file);
  const type = contentType(file);
  const range = req.headers.range;
  const headers = {
    'Content-Type': type,
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-cache',
  };
  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Number(match[2]) : info.size - 1;
    res.writeHead(206, {
      ...headers,
      'Content-Range': `bytes ${start}-${end}/${info.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
    });
    res.end(await readChunk(file, start, end));
    return;
  }
  res.writeHead(200, {
    ...headers,
    'Accept-Ranges': 'bytes',
    'Content-Length': info.size,
  });
  res.end(await readFile(file));
}

async function readChunk(file, start, end) {
  const buf = await readFile(file);
  return buf.subarray(start, end + 1);
}

function contentType(file) {
  const ext = extname(file).toLowerCase();
  return (
    {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.json': 'application/json',
      '.css': 'text/css',
      '.txt': 'text/plain',
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
    }[ext] || 'application/octet-stream'
  );
}

/** 缩略图：优先用素材自带的小图，否则现生成并缓存。 */
async function thumbnail(categoryId, rel) {
  const category = CATEGORY_MAP.get(categoryId);
  const source = join(RAW_DIR, categoryId, rel);
  const info = await stat(source);
  const key = createHash('sha1').update(`${categoryId}/${rel}/${info.mtimeMs}`).digest('hex');
  const cacheDir = join(app.getPath('userData'), 'thumbs');
  await mkdir(cacheDir, { recursive: true });
  const cached = join(cacheDir, `${key}.jpg`);
  try {
    await stat(cached);
    return cached;
  } catch {
    /* 生成 */
  }

  let input = source;
  if (category?.rule?.thumb && !rel.startsWith('thumbs/')) {
    const small = join(RAW_DIR, categoryId, 'thumbs', rel.split('/').pop());
    try {
      await stat(small);
      input = small;
    } catch {
      /* 没有小图就用原图 */
    }
  }

  const img = nativeImage.createFromPath(input);
  if (img.isEmpty()) throw new Error('无法解码');
  const { width, height } = img.getSize();
  const scale = Math.min(1, 360 / Math.max(width, height));
  const sized = scale < 1
    ? img.resize({
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
        quality: 'good',
      })
    : img;
  await writeFile(cached, sized.toJPEG(82));
  return cached;
}

/* ---------------------------------- 窗口 ---------------------------------- */

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 640,
    frame: false,
    backgroundColor: '#0d0f14',
    show: false,
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.loadFile(join(import.meta.dirname, 'renderer', 'index.html'));
  mainWindow.once('ready-to-show', () => mainWindow.show());
}

app.whenReady().then(async () => {
  await startServer();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  app.quit();
});

/* ----------------------------------- IPC ----------------------------------- */

const wrap = (fn) => async (_event, ...args) => fn(...args);

ipcMain.handle('am:catalog', wrap(async () => ({
  categories: CATEGORIES,
  dirs: { raw: RAW_DIR, out: OUT_DIR },
  port,
})));

ipcMain.handle('am:list', wrap((categoryId, scope) => listCategory(categoryId, scope)));
ipcMain.handle('am:cards', wrap((categoryId, scope) => listCards(categoryId, scope)));
ipcMain.handle('am:usage', wrap(() => usage()));
ipcMain.handle('am:audit', wrap(() => audit()));
ipcMain.handle('am:apply', wrap((categoryId, rels) => applyItems(categoryId, rels)));
ipcMain.handle('am:revert', wrap((categoryId, rels) => revertItems(categoryId, rels)));
ipcMain.handle('am:upload', wrap((categoryId, files, scope) => upload(categoryId, files, scope)));
ipcMain.handle('am:houseRooms', wrap(() => houseRooms()));
ipcMain.handle('am:modelCards', wrap(() => modelCards()));
ipcMain.handle('am:createModel', wrap((payload) => createModel(payload)));
ipcMain.handle('am:updateModel', wrap((id, patch) => updateModel(id, patch)));
ipcMain.handle('am:deleteModel', wrap((id) => deleteModel(id)));
ipcMain.handle('am:rename', wrap((categoryId, rel, name) => renameItem(categoryId, rel, name)));
ipcMain.handle('am:replace', wrap((categoryId, rel, data) => replaceItem(categoryId, rel, data)));
ipcMain.handle('am:remove', wrap((categoryId, rels, withOutput) => removeItems(categoryId, rels, withOutput)));
ipcMain.handle('am:manifestConfig', wrap((categoryId) => manifestConfig(categoryId)));
ipcMain.handle('am:entryDraft', wrap((categoryId, rel) => entryDraft(categoryId, rel)));
ipcMain.handle('am:saveManifestConfig', wrap((categoryId, data) => saveManifestConfig(categoryId, data)));
ipcMain.handle('am:openPath', wrap(async (path) => shell.openPath(path)));
ipcMain.handle('am:reveal', wrap(async (path) => shell.showItemInFolder(path)));
ipcMain.handle('am:pickFiles', wrap(async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
  });
  if (result.canceled) return [];
  const files = [];
  for (const path of result.filePaths) {
    const buf = await readFile(path);
    files.push({ name: path.split(sep).pop(), data: new Uint8Array(buf) });
  }
  return files;
}));
ipcMain.handle('am:window', wrap((action) => {
  if (!mainWindow) return;
  if (action === 'minimize') mainWindow.minimize();
  if (action === 'maximize') {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  }
  if (action === 'close') mainWindow.close();
}));
