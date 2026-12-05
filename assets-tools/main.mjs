// Miya 模型管理工具的 Electron 主进程。
//
// 一件事：把候选图、动作原片、提示词与清单的生成/编辑/应用收在一个窗口里。
// 原始产物落 .assets/，应用之后才进 assets/。
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, relative, resolve, sep } from 'node:path';
import { applyCandidate, applyClipRaw, applyOutfitImage, removeOutfitAssets } from './lib/apply.mjs';
import { outfitAssets } from './lib/assets.mjs';
import { listCategories } from './lib/categories.mjs';
import { clipPrompt, generateCandidate, generateClipRaw } from './lib/generate.mjs';
import { createJobs } from './lib/jobs.mjs';
import {
  addCategory,
  addClip,
  findClip,
  findOutfit,
  readModel,
  removeCategory,
  removeClip,
  removeOutfit,
  setClipCategory,
  updateClip,
  upsertOutfit,
  writeModel,
} from './lib/model.mjs';
import {
  addCandidate,
  deleteCandidateVersion,
  listCandidateRecords,
  listCandidateVersions,
  readCandidateVersion,
  readCandidates,
  removeCandidate,
  saveCandidateVersion,
  updateCandidate,
  writeCandidates,
} from './lib/candidates.mjs';
import {
  deletePromptVersion,
  getAction,
  listPromptVersions,
  missingActions,
  readPromptVersion,
  readPrompts,
  setAction,
  writePrompts,
} from './lib/prompts.mjs';
import { CANDIDATE_DIR, CLIP_RAW_DIR, ROOT, VERSIONS_DIR } from './lib/paths.mjs';
import { candidatePrompt } from '../scripts/assets/models/lib/pipeline.mjs';
import { bilingual } from '../scripts/assets/models/lib/lang.mjs';
import { listRecords, removeRecord } from '../scripts/assets/models/lib/records.mjs';

let win = null;
let server = null;
let port = 0;

// 工具自己的数据目录，别跟 Miya 本体抢 userData。
app.setPath('userData', join(app.getPath('appData'), 'miya-model-tools'));

/* --------------------------------- 静态服务 --------------------------------- */

/** 起一个本地静态服务：预览图与视频从这里取。 */
function startServer() {
  server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const rel = decodeURIComponent(url.pathname.replace(/^\/preview\//, ''));
    const file = resolve(ROOT, normalize(rel));
    const inside = relative(ROOT, file);
    if (inside.startsWith('..') || inside.split(/[\\/]/).includes('..')) {
      res.writeHead(400).end('bad path');
      return;
    }
    try {
      await sendFile(req, res, file);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((resolvePromise) => {
    server.listen(0, '127.0.0.1', () => {
      port = server.address().port;
      resolvePromise(port);
    });
  });
}

/** 带 Range 的文件响应，视频才能拖进度。 */
async function sendFile(req, res, file) {
  const info = await stat(file);
  const headers = {
    'Content-Type': contentType(file),
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
    'Accept-Ranges': 'bytes',
  };
  const range = req.headers.range;
  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Number(match[2]) : info.size - 1;
    res.writeHead(206, {
      ...headers,
      'Content-Range': `bytes ${start}-${end}/${info.size}`,
      'Content-Length': end - start + 1,
    });
    res.end((await readFile(file)).subarray(start, end + 1));
    return;
  }
  res.writeHead(200, { ...headers, 'Content-Length': info.size });
  res.end(await readFile(file));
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
      '.js': 'text/javascript',
      '.txt': 'text/plain',
    }[ext] || 'application/octet-stream'
  );
}

/** 预览用的 URL：把工程内的相对路径变成服务上的地址。 */
function previewUrl(relativePath) {
  return `http://127.0.0.1:${port}/preview/${relativePath.split(sep).join('/')}`;
}

/** 工程内的相对路径，统一用正斜杠。 */
function relPath(file) {
  return relative(ROOT, file).split(sep).join('/');
}

/* --------------------------------- 任务 --------------------------------- */

const jobs = createJobs((event) => {
  if (win && !win.isDestroyed()) win.webContents.send('job:update', event);
});

/* --------------------------------- IPC --------------------------------- */

/** 页面上要用的全部数据。 */
async function state() {
  const model = await readModel();
  const prompts = await readPrompts();
  const candidates = await readCandidates();
  return {
    model,
    prompts,
    candidates,
    categories: listCategories(model.clips, model.categories),
    missingActions: missingActions(prompts, model.clips),
    assets: await outfitAssets(model),
    previewBase: `http://127.0.0.1:${port}/preview/`,
  };
}

/** 候选的中英文提示词：版本快照里两份都存。 */
async function candidateVersions(candidate) {
  const prompts = await readPrompts();
  return {
    zh: candidatePrompt(prompts, candidate, 'zh'),
    en: candidatePrompt(prompts, candidate, 'en'),
  };
}

function registerIpc() {
  ipcMain.handle('tool:state', () => state());

  // —— 清单 ——
  ipcMain.handle('tool:saveModel', async (_e, model) => {
    await writeModel(model);
    return state();
  });
  ipcMain.handle('tool:upsertOutfit', async (_e, outfit) => {
    const model = await readModel();
    upsertOutfit(model, outfit);
    await writeModel(model);
    return state();
  });
  ipcMain.handle('tool:removeOutfit', async (_e, id) => {
    const model = await readModel();
    removeOutfit(model, id);
    await writeModel(model);
    await removeOutfitAssets(id);
    return state();
  });
  // —— 新建服装：清单里加一条，形象来自候选图或上传的图片 ——
  ipcMain.handle('tool:createOutfit', async (_e, options) => {
    const id = String(options.id || '').trim();
    if (!/^[a-z0-9_]+$/.test(id)) throw new Error('服装 id 只能用小写字母、数字、下划线');
    const model = await readModel();
    if (findOutfit(model, id)) throw new Error('已经有这套服装了');

    const source = options.source || {};
    let imageFile = null;
    if (source.type === 'candidate') {
      const spec = await readCandidates();
      if (!spec.candidates.some((c) => c.id === source.candidateId)) throw new Error('没有这个候选');
      imageFile = resolve(ROOT, normalize(source.rel));
      if (relative(ROOT, imageFile).startsWith('..')) throw new Error('这个候选图不在工程里');
    } else if (source.type === 'file') {
      const picked = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
      });
      if (picked.canceled || !picked.filePaths[0]) return { canceled: true };
      imageFile = picked.filePaths[0];
    } else {
      throw new Error('没有选形象来源');
    }

    await applyOutfitImage(imageFile, {
      id,
      name: options.name || id,
      style: options.style || '',
      clothes: bilingual(options.clothes),
      unlockLevel: Number(options.unlockLevel) || 1,
    });
    return { state: await state() };
  });

  // —— 动作模板 ——
  ipcMain.handle('tool:updateClip', async (_e, { id, patch }) => {
    const model = await readModel();
    updateClip(model, id, patch || {});
    await writeModel(model);
    return state();
  });
  ipcMain.handle('tool:addClip', async (_e, clip) => {
    const model = await readModel();
    addClip(model, clip);
    await writeModel(model);
    return state();
  });
  ipcMain.handle('tool:removeClip', async (_e, id) => {
    const model = await readModel();
    removeClip(model, id);
    await writeModel(model);
    return state();
  });
  ipcMain.handle('tool:setClipCategory', async (_e, { id, category }) => {
    const model = await readModel();
    await setClipCategory(model, id, category);
    await writeModel(model);
    return state();
  });
  ipcMain.handle('tool:addCategory', async (_e, name) => {
    const model = await readModel();
    addCategory(model, name);
    await writeModel(model);
    return state();
  });
  ipcMain.handle('tool:removeCategory', async (_e, name) => {
    const model = await readModel();
    const removed = removeCategory(model, name);
    await writeModel(model);
    log(`已删除类目 ${name}（连带 ${removed.length} 个动作）`, 'ok');
    return state();
  });

  // —— 提示词 ——
  ipcMain.handle('tool:saveAction', async (_e, { id, action, sound }) => {
    const prompts = await readPrompts();
    setAction(prompts, id, action, sound);
    await writePrompts(prompts);
    return state();
  });
  ipcMain.handle('tool:savePrompts', async (_e, prompts) => {
    await writePrompts(prompts);
    return state();
  });
  ipcMain.handle('tool:promptVersions', () => listPromptVersions());
  ipcMain.handle('tool:viewPromptVersion', async (_e, id) => {
    const data = await readPromptVersion(id);
    if (!data) throw new Error('这一版读不出来');
    return data;
  });
  ipcMain.handle('tool:restorePromptVersion', async (_e, id) => {
    const data = await readPromptVersion(id);
    if (!data) throw new Error('这一版读不出来');
    await writePrompts(data);
    return state();
  });
  ipcMain.handle('tool:deletePromptVersion', async (_e, id) => {
    await deletePromptVersion(id);
    return state();
  });
  // —— 通用提示词：带占位符的模板，候选图与动作片各一条 ——
  ipcMain.handle('tool:saveTemplate', async (_e, { kind, template }) => {
    const prompts = await readPrompts();
    const text = bilingual(template);
    if (!text.zh.trim() && !text.en.trim()) throw new Error('模板不能为空');
    if (kind === 'candidate') {
      prompts.candidate = prompts.candidate || {};
      prompts.candidate.template = text;
    } else if (kind === 'action') {
      prompts.action = prompts.action || {};
      prompts.action.template = text;
    } else {
      throw new Error('不知道是哪一类模板');
    }
    await writePrompts(prompts);
    return state();
  });

  // —— 候选图 ——
  ipcMain.handle('tool:addCandidate', async (_e, candidate) => {
    const spec = await readCandidates();
    const row = addCandidate(spec, candidate);
    await writeCandidates(spec);
    await saveCandidateVersion(row, candidateVersions(row));
    return state();
  });
  ipcMain.handle('tool:updateCandidate', async (_e, { id, patch }) => {
    const spec = await readCandidates();
    const row = updateCandidate(spec, id, patch || {});
    await writeCandidates(spec);
    if (row) await saveCandidateVersion(row, candidateVersions(row));
    return state();
  });
  ipcMain.handle('tool:removeCandidate', async (_e, id) => {
    const spec = await readCandidates();
    removeCandidate(spec, id);
    await writeCandidates(spec);
    return state();
  });
  ipcMain.handle('tool:candidatePrompt', async (_e, { candidate, lang }) =>
    candidatePrompt(await readPrompts(), candidate, lang),
  );
  ipcMain.handle('tool:updateNegatives', async (_e, { source, text }) => {
    const spec = await readCandidates();
    spec.negatives[source] = bilingual(text);
    await writeCandidates(spec);
    return state();
  });
  ipcMain.handle('tool:candidateRecords', async (_e, id) => {
    const spec = await readCandidates();
    const ids = id ? [id] : spec.candidates.map((c) => c.id);
    const out = {};
    for (const cid of ids) {
      out[cid] = (await listCandidateRecords(cid)).map((v) => ({
        name: v.name,
        rel: relPath(v.file),
        meta: v.meta,
      }));
    }
    return id ? out[id] : out;
  });
  ipcMain.handle('tool:deleteCandidateRecord', async (_e, { id, name }) => {
    await removeRecord(`${CANDIDATE_DIR}/${id}`, name);
    return state();
  });
  ipcMain.handle('tool:candidateVersions', (_e, id) => listCandidateVersions(id));
  ipcMain.handle('tool:viewCandidateVersion', async (_e, { id, versionId }) => {
    const data = await readCandidateVersion(id, versionId);
    if (!data) throw new Error('这一版读不出来');
    return data;
  });
  ipcMain.handle('tool:restoreCandidateVersion', async (_e, { id, versionId }) => {
    const data = await readCandidateVersion(id, versionId);
    if (!data) throw new Error('这一版读不出来');
    const spec = await readCandidates();
    updateCandidate(spec, id, data.candidate || {});
    await writeCandidates(spec);
    return state();
  });
  ipcMain.handle('tool:deleteCandidateVersion', async (_e, { id, versionId }) => {
    await deleteCandidateVersion(id, versionId);
    return state();
  });

  // —— 生成 ——
  ipcMain.handle('tool:generateCandidates', async (_e, { ids, lang }) => {
    const spec = await readCandidates();
    const prompts = await readPrompts();
    const picked = spec.candidates.filter((c) => ids.includes(c.id));
    return jobs.add(
      picked.map((candidate) => ({
        label: `候选图 ${candidate.name}`,
        fn: async () => {
          const file = await generateCandidate(prompts, candidate, spec.negatives, lang);
          return { file: previewUrl(relPath(file)) };
        },
      })),
    );
  });
  // —— 应用 ——
  ipcMain.handle('tool:applyCandidate', async (_e, { candidateId, rel, options }) => {
    const spec = await readCandidates();
    const candidate = spec.candidates.find((c) => c.id === candidateId);
    if (!candidate) throw new Error('没有这个候选');
    const result = await applyCandidate(candidate, join(ROOT, rel), options || {});
    return { ...result, state: await state() };
  });
  // —— 生成记录 ——
  ipcMain.handle('tool:clipRecords', async (_e, { clipId, outfitId }) => {
    const model = await readModel();
    const ids = outfitId ? [outfitId] : model.outfits.map((o) => o.id);
    const out = [];
    for (const oid of ids) {
      const list = await listRecords(`${CLIP_RAW_DIR}/${oid}/${clipId}`, '.mp4');
      for (const v of list) {
        out.push({ outfitId: oid, clipId, name: v.name, rel: relPath(v.file), meta: v.meta });
      }
    }
    return out;
  });
  ipcMain.handle('tool:deleteClipRecord', async (_e, { outfitId, clipId, name }) => {
    await removeRecord(`${CLIP_RAW_DIR}/${outfitId}/${clipId}`, name);
    return state();
  });

  // —— 单个动作：只改这一套服装的这一次生成 ——
  ipcMain.handle('tool:clipPrompt', async (_e, { outfitId, clipId, lang }) => {
    const prompts = await readPrompts();
    const model = await readModel();
    const outfit = findOutfit(model, outfitId);
    const clip = findClip(model, clipId);
    if (!outfit || !clip) throw new Error('没有这套服装或这个动作');
    const base = getAction(prompts, clipId) || { action: { zh: '', en: '' }, sound: { zh: '', en: '' } };
    return clipPrompt(prompts, outfit, clip, base, lang);
  });
  ipcMain.handle('tool:generateClipOne', async (_e, { outfitId, clipId, action, sound, prompt, lang }) => {
    const prompts = await readPrompts();
    const model = await readModel();
    const outfit = findOutfit(model, outfitId);
    const clip = findClip(model, clipId);
    if (!outfit || !clip) throw new Error('没有这套服装或这个动作');
    const base = getAction(prompts, clipId) || { action: { zh: '', en: '' }, sound: { zh: '', en: '' } };
    const use = { action: action ?? base.action, sound: sound ?? base.sound };
    const index = model.clips.indexOf(clip);
    return jobs.add([
      {
        label: `${outfit.name} · ${clip.label}`,
        fn: async () => {
          const file = await generateClipRaw(prompts, outfit, clip, use, index, 0, prompt || '', lang);
          return { file: previewUrl(relPath(file)) };
        },
      },
    ]);
  });
  ipcMain.handle('tool:applyClipOne', async (_e, { outfitId, clipId }) => {
    const prompts = await readPrompts();
    const model = await readModel();
    const outfit = findOutfit(model, outfitId);
    const clip = findClip(model, clipId);
    if (!outfit || !clip) throw new Error('没有这套服装或这个动作');
    const versions = await listRecords(`${CLIP_RAW_DIR}/${outfitId}/${clipId}`, '.mp4');
    if (!versions.length) throw new Error('还没有原片');
    const applied = await applyClipRaw(prompts, outfit, clip, versions[0].file);
    return { applied, state: await state() };
  });

  ipcMain.handle('tool:previewUrl', (_e, file) => previewUrl(relPath(file)));
}

/* --------------------------------- 窗口 --------------------------------- */

async function createWindow() {
  port = await startServer();
  registerIpc();

  win = new BrowserWindow({
    width: 1440,
    height: 940,
    title: 'Miya 模型管理',
    backgroundColor: '#14161c',
    webPreferences: {
      preload: join(ROOT, 'assets-tools', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadFile(join(ROOT, 'assets-tools', 'renderer', 'index.html'));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  server?.close();
  app.quit();
});
