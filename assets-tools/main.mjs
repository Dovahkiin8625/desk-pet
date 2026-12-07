// Miya 模型管理工具的 Electron 主进程。
//
// 一件事：把候选图、动作原片、提示词与清单的生成/编辑/应用收在一个窗口里。
// 原始产物落 .assets/，应用之后才进 assets/。
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, relative, resolve, sep } from 'node:path';
import { applyCandidate, applyClipRaw, applyOutfitImage, removeOutfitAssets } from './lib/apply.mjs';
import { outfitAssets } from './lib/assets.mjs';
import { listCategories } from './lib/categories.mjs';
import { clipPrompt, generateCandidate, generateClipRaw } from './lib/generate.mjs';
import { createJobs } from './lib/jobs.mjs';
import { candidateSeed, clipSeed, resolveCandidateSeed, resolveClipSeed } from './lib/seeds.mjs';
import {
  addCategory,
  addClip,
  checkNewOutfitId,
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
  bumpAllActions,
  deleteActionVersion,
  getAction,
  listActionVersions,
  missingActions,
  readActionVersion,
  readPrompts,
  saveActionVersion,
  setAction,
  writePrompts,
} from './lib/prompts.mjs';
import { CANDIDATE_DIR, CLIP_RAW_DIR, ROOT, VERSIONS_DIR } from './lib/paths.mjs';
import { buildThemesStylesheet, listThemes } from './lib/themes.mjs';
import { candidatePrompt } from '../scripts/assets/models/lib/pipeline.mjs';
import { bilingual } from '../scripts/assets/models/lib/lang.mjs';
import { listRecords, removeRecord } from '../scripts/assets/models/lib/records.mjs';

let win = null;
let server = null;
let port = 0;

// 工具自己的数据目录，别跟 Miya 本体抢 userData。
if (process.env.MIYA_TOOLS_USER_DATA) {
  // setPath 要求目录已经存在。
  mkdirSync(process.env.MIYA_TOOLS_USER_DATA, { recursive: true });
  app.setPath('userData', process.env.MIYA_TOOLS_USER_DATA);
} else {
  app.setPath('userData', join(app.getPath('appData'), 'miya-model-tools'));
}

/* --------------------------------- 静态服务 --------------------------------- */

/** 起一个本地静态服务：预览图与视频从这里取。 */
function startServer() {
  server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    // 主题样式表：themes 目录里的每个主题拼成一张。
    if (url.pathname === '/__dp-themes.css') {
      res.writeHead(200, {
        'Content-Type': 'text/css',
        'Cache-Control': 'no-store',
      });
      res.end(await buildThemesStylesheet());
      return;
    }
    // 前导斜杠去掉：绝对路径按盘根解析会跑出工程目录。
    const rel = decodeURIComponent(url.pathname).replace(/^\/preview\//, '').replace(/^\/+/, '');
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
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'text/javascript',
      '.mjs': 'text/javascript',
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

const COMFY_HOST = process.env.COMFY_HOST || '127.0.0.1';
const COMFY_PORT = Number(process.env.COMFY_PORT || 8188);

/** 让 ComfyUI 那边停掉这个 prompt：光杀本地子进程，GPU 那边还在算。 */
async function cancelComfyPrompt(promptId) {
  if (!promptId) return;
  try {
    await fetch(`http://${COMFY_HOST}:${COMFY_PORT}/api/jobs/${promptId}/cancel`, { method: 'POST' });
  } catch {
    // 取消是尽力而为：ComfyUI 没起来就算了。
  }
}

const jobs = createJobs(
  (event) => {
    if (win && !win.isDestroyed()) win.webContents.send('job:update', event);
  },
  { cancelPrompt: cancelComfyPrompt, persist: persistJobs },
);

/** 任务历史存在工具自己的数据目录：关掉工具再打开，还看得到之前的任务。 */
const JOBS_FILE = join(app.getPath('userData'), 'jobs.json');

/** 存多少条：多到这份文件就只是历史了。 */
const JOBS_KEEP = 200;

async function readJobs() {
  try {
    const rows = JSON.parse(await readFile(JOBS_FILE, 'utf8'));
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function writeJobs(rows) {
  const keep = rows.slice(-JOBS_KEEP);
  try {
    writeFileSync(JOBS_FILE, JSON.stringify(keep), 'utf8');
  } catch (err) {
    console.warn('[miya-tools] 任务写盘失败：', err.message);
  }
}

/** 任务状态一变就落盘：进度那类高频的除外。 */
function persistJobs(rows) {
  writeJobs(rows);
}

/** 主进程这边的一句话，送到渲染层的日志页签。 */
function log(text, kind = '') {
  if (win && !win.isDestroyed()) win.webContents.send('tool:log', { text, kind });
}

/* --------------------------------- IPC --------------------------------- */

/** 页面上要用的全部数据。 */
async function state() {
  const model = await readModel();
  const prompts = await readPrompts();
  const spec = await readCandidates();
  const candidates = {
    ...spec,
    candidates: await Promise.all(
      spec.candidates.map(async (c) => ({
        ...c,
        lang: c.lang || 'en',
        seedMode: c.seedMode || 'manual',
        seed: await resolveCandidateSeed(c),
      })),
    ),
  };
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

/** 候选当时选的那种语言的完整提示词。 */
async function candidateSnapshotPrompt(candidate) {
  const prompts = await readPrompts();
  return candidatePrompt(prompts, candidate, candidate.lang || 'en');
}

/** 种子：留空就是 null，走默认种子。 */
function parseSeed(value) {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.floor(n) : null;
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
    const model = await readModel();
    checkNewOutfitId(model, id);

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
  ipcMain.handle('tool:saveAction', async (_e, { id, action, sound, snapshot }) => {
    const prompts = await readPrompts();
    const row = setAction(prompts, id, action, sound);
    await writePrompts(prompts);
    // 快照只在点保存时留：生成不自动存。
    if (snapshot) await saveActionVersion(id, row);
    return state();
  });
  ipcMain.handle('tool:savePrompts', async (_e, prompts) => {
    await writePrompts(prompts);
    return state();
  });
  ipcMain.handle('tool:actionPrompt', async (_e, { action, sound, lang }) =>
    clipPrompt(await readPrompts(), { action, sound }, lang).prompt,
  );
  ipcMain.handle('tool:actionVersions', (_e, id) => listActionVersions(id));
  ipcMain.handle('tool:viewActionVersion', async (_e, { id, versionId }) => {
    const data = await readActionVersion(id, versionId);
    if (!data) throw new Error('这一版读不出来');
    return data;
  });
  ipcMain.handle('tool:restoreActionVersion', async (_e, { id, versionId }) => {
    const data = await readActionVersion(id, versionId);
    if (!data) throw new Error('这一版读不出来');
    const prompts = await readPrompts();
    prompts.actions[id] = data.action;
    await writePrompts(prompts);
    return state();
  });
  ipcMain.handle('tool:deleteActionVersion', async (_e, { id, versionId }) => {
    await deleteActionVersion(id, versionId);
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
      bumpAllActions(prompts);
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
    await saveCandidateVersion(row, await candidateSnapshotPrompt(row));
    return state();
  });
  ipcMain.handle('tool:updateCandidate', async (_e, { id, patch }) => {
    const spec = await readCandidates();
    const row = updateCandidate(spec, id, patch || {});
    await writeCandidates(spec);
    // 快照只在点保存时留：生成不自动存。
    if (row && patch && patch.snapshot) {
      await saveCandidateVersion(row, await candidateSnapshotPrompt(row));
    }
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
  // 每条候选用它自己的语言与种子：批量生成也是各出各的。
  ipcMain.handle('tool:generateCandidates', async (_e, { ids }) => {
    const spec = await readCandidates();
    const prompts = await readPrompts();
    const picked = spec.candidates.filter((c) => ids.includes(c.id));
    return jobs.add(
      picked.map((candidate) => ({
        label: `候选图 ${candidate.name}`,
        kind: 'candidate',
        target: { view: 'candidates', id: candidate.id },
        fn: async (ctx) => {
          const file = await generateCandidate(
            prompts,
            candidate,
            candidate.lang || 'en',
            await candidateSeed(candidate),
            ctx,
          );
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
  ipcMain.handle('tool:clipPrompt', async (_e, { outfitId, clipId, lang, action, sound }) => {
    const prompts = await readPrompts();
    const model = await readModel();
    const outfit = findOutfit(model, outfitId);
    const clip = findClip(model, clipId);
    if (!outfit || !clip) throw new Error('没有这套服装或这个动作');
    const base = getAction(prompts, clipId) || { action: { zh: '', en: '' }, sound: { zh: '', en: '' } };
    return clipPrompt(prompts, {
      ...base,
      action: action && typeof action === 'object' ? action : base.action,
      sound: sound && typeof sound === 'object' ? sound : base.sound,
    }, lang);
  });
  ipcMain.handle('tool:generateClipOne', async (_e, { outfitId, clipId, action, sound, prompt, lang, seed }) => {
    const prompts = await readPrompts();
    const model = await readModel();
    const outfit = findOutfit(model, outfitId);
    const clip = findClip(model, clipId);
    if (!outfit || !clip) throw new Error('没有这套服装或这个动作');
    const base = getAction(prompts, clipId) || { action: { zh: '', en: '' }, sound: { zh: '', en: '' } };
    const use = { version: base.version, action: action ?? base.action, sound: sound ?? base.sound };
    return jobs.add([
      {
        label: `${outfit.name} · ${clip.label}`,
        kind: 'clip',
        target: { view: 'outfits', outfitId, clipId },
        fn: async (ctx) => {
          const file = await generateClipRaw(
            prompts,
            outfit,
            clip,
            use,
            prompt || '',
            lang,
            await clipSeed(outfitId, clip, parseSeed(seed)),
            ctx,
          );
          return { file: previewUrl(relPath(file)) };
        },
      },
    ]);
  });
  ipcMain.handle('tool:generateClips', async (_e, { outfitId, clipIds, lang }) => {
    const prompts = await readPrompts();
    const model = await readModel();
    const outfit = findOutfit(model, outfitId);
    if (!outfit) throw new Error('没有这套服装');
    const clips = model.clips.filter((c) => (clipIds || []).includes(c.id));
    if (!clips.length) throw new Error('没有要生成的动作');
    return jobs.add(
      clips.map((clip) => {
        const use = getAction(prompts, clip.id) || { action: { zh: '', en: '' }, sound: { zh: '', en: '' } };
        return {
          label: `${outfit.name} · ${clip.label}`,
          kind: 'clip',
          target: { view: 'outfits', outfitId, clipId: clip.id },
          fn: async (ctx) => {
            const file = await generateClipRaw(
              prompts,
              outfit,
              clip,
              use,
              '',
              lang,
              await clipSeed(outfitId, clip),
              ctx,
            );
            return { file: previewUrl(relPath(file)) };
          },
        };
      }),
    );
  });
  // —— 一个动作在所有服装下各出一条原片 ——
  ipcMain.handle('tool:generateClipAllOutfits', async (_e, { clipId, lang }) => {
    const prompts = await readPrompts();
    const model = await readModel();
    const clip = findClip(model, clipId);
    if (!clip) throw new Error('没有这个动作');
    const use = getAction(prompts, clip.id) || { action: { zh: '', en: '' }, sound: { zh: '', en: '' } };
    return jobs.add(
      model.outfits.map((outfit) => ({
        label: `${outfit.name} · ${clip.label}`,
        kind: 'clip',
        target: { view: 'outfits', outfitId: outfit.id, clipId: clip.id },
        fn: async (ctx) => {
          const file = await generateClipRaw(
            prompts,
            outfit,
            clip,
            use,
            '',
            lang,
            await clipSeed(outfit.id, clip),
            ctx,
          );
          return { file: previewUrl(relPath(file)) };
        },
      })),
    );
  });
  // —— 动作的种子：这个动作在这个服装下上次用的种子 ——
  ipcMain.handle('tool:clipSeed', async (_e, { outfitId, clipId }) => {
    const model = await readModel();
    const clip = findClip(model, clipId);
    if (!clip) throw new Error('没有这个动作');
    return resolveClipSeed(outfitId, clip);
  });
  ipcMain.handle('tool:applyClips', async (_e, { outfitId, clipIds }) => {
    const prompts = await readPrompts();
    const model = await readModel();
    const outfit = findOutfit(model, outfitId);
    if (!outfit) throw new Error('没有这套服装');
    const clips = model.clips.filter((c) => (clipIds || []).includes(c.id));
    const skipped = [];
    const items = [];
    for (const clip of clips) {
      const versions = await listRecords(`${CLIP_RAW_DIR}/${outfitId}/${clip.id}`, '.mp4');
      if (!versions.length) {
        skipped.push(clip.label);
        continue;
      }
      items.push({
        label: `应用 ${outfit.name} · ${clip.label}`,
        kind: 'apply',
        target: { view: 'outfits', outfitId, clipId: clip.id },
        fn: async () => {
          await applyClipRaw(prompts, outfit, clip, versions[0].file);
        },
      });
    }
    if (items.length) jobs.add(items);
    return { queued: items.length, skipped };
  });
  ipcMain.handle('tool:applyClipRecord', async (_e, { outfitId, clipId, name }) => {
    const prompts = await readPrompts();
    const model = await readModel();
    const outfit = findOutfit(model, outfitId);
    const clip = findClip(model, clipId);
    if (!outfit || !clip) throw new Error('没有这套服装或这个动作');
    const applied = await applyClipRaw(prompts, outfit, clip, join(CLIP_RAW_DIR, outfitId, clipId, name));
    return { applied, state: await state() };
  });
  ipcMain.handle('tool:outfitRawIndex', async (_e, { outfitId }) => {
    const model = await readModel();
    const out = [];
    for (const clip of model.clips) {
      const versions = await listRecords(`${CLIP_RAW_DIR}/${outfitId}/${clip.id}`, '.mp4');
      if (versions.length) out.push({ clipId: clip.id, name: versions[0].name, rel: relPath(versions[0].file) });
    }
    return out.sort((a, b) => (a.name < b.name ? 1 : -1));
  });

  ipcMain.handle('tool:previewUrl', (_e, file) => previewUrl(relPath(file)));

  // —— 任务管理 ——
  ipcMain.handle('tool:jobs', () => jobs.list());
  ipcMain.handle('tool:cancelJob', (_e, id) => jobs.cancel(id));
  ipcMain.handle('tool:cancelAllJobs', () => jobs.cancelAll());
  ipcMain.handle('tool:clearJobs', () => jobs.clear());

  // —— 主题：跟 Miya 本体共用一套 ——
  ipcMain.handle('tool:themes', async () =>
    (await listThemes()).map((t) => ({ id: t.id, label: t.label })),
  );
}

/* --------------------------------- 窗口 --------------------------------- */

async function createWindow() {
  port = await startServer();
  registerIpc();
  // 上次没跑完的任务：算作已取消，恢复成一份历史。
  jobs.restore(await readJobs());

  win = new BrowserWindow({
    width: 1440,
    height: 940,
    title: 'Miya 模型管理',
    backgroundColor: '#1c1b18',
    webPreferences: {
      preload: join(ROOT, 'assets-tools', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // 关窗之前问渲染层：还有没保存的就别关。
  let allowClose = false;
  win.on('close', (ev) => {
    if (allowClose) return;
    ev.preventDefault();
    win.webContents.send('tool:beforeClose');
  });
  ipcMain.handle('tool:allowClose', () => {
    allowClose = true;
    win.close();
  });

  // 页面从本地服务上取：共享设计系统与主题样式表都在同一个源下，
  // 绝对路径才认得出来。
  win.loadURL(`http://127.0.0.1:${port}/assets-tools/renderer/index.html`);
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  server?.close();
  app.quit();
});
