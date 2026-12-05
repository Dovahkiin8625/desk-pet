// 用本机 ComfyUI 的**官方工作流模板**跑图（提交 / 等它跑完 / 取回 PNG）。
//
// 模板是 ComfyUI 自带的那几个（qwen image 2.1 的改图与抠背景、moss image 的文生图），
// 它们带子图，接口格式装不下——所以这里借 comfy-cli 把它转成接口格式再提交。
//
// 模板与 cli 的位置可以用环境变量改：
//   COMFY_CLI            comfy-cli-slim.exe 的路径
//   COMFY_TEMPLATES_DIR  模板目录（里面是 *.json）
//
// 生成是离线的一次性动作：脚本跑完，产物进仓库，运行时只读图片。
import { spawn } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** 本机 comfy-cli 的位置。 */
export function comfyCli() {
  const custom = process.env.COMFY_CLI;
  if (custom) return custom;
  const base =
    process.env.COMFY_INSTALL ||
    'D:/Comfy-Desktop/ComfyUI-Installs/ComfyUI/ComfyUI/.venv';
  return join(base, 'Scripts', 'comfy-cli-slim.exe');
}

/** 官方模板目录。 */
export function templatesDir() {
  const custom = process.env.COMFY_TEMPLATES_DIR;
  if (custom) return custom;
  const base =
    process.env.COMFY_INSTALL ||
    'D:/Comfy-Desktop/ComfyUI-Installs/ComfyUI/ComfyUI/.venv';
  return join(
    base,
    'Lib',
    'site-packages',
    'comfyui_workflow_templates_json',
    'templates',
  );
}

/** 跑一条 comfy-cli 命令，返回它的 JSON 信封。 */
function cli(args, host, port) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(comfyCli(), [...args, '--host', host, '--port', String(port)], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => {
      out += String(d);
    });
    child.stderr.on('data', (d) => {
      err += String(d);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      const text = out.trim();
      if (!text) {
        reject(new Error(`comfy-cli 没有输出：${err || code}`));
        return;
      }
      let envelope;
      try {
        envelope = JSON.parse(text);
      } catch {
        reject(new Error(`comfy-cli 的输出不是 JSON：${text.slice(0, 300)}`));
        return;
      }
      if (envelope?.ok === false) {
        reject(new Error(envelope?.error?.message || 'comfy-cli 报错'));
        return;
      }
      resolvePromise(envelope);
    });
  });
}

/**
 * 把一张图传进 ComfyUI 的输入目录，返回它在那边叫什么。
 *
 * `asName` 是传到对面的文件名：各房间的底图都叫 base.png，
 * 不改名字就会互相覆盖，A 房间的首帧会用上 B 房间的底图。
 */
export async function uploadImage(file, host, port, asName = '') {
  let src = file;
  if (asName) {
    const workDir = join(ROOT, 'tmp', 'comfy');
    await mkdir(workDir, { recursive: true });
    src = join(workDir, asName);
    await copyFile(file, src);
  }
  const env = await cli(['upload', src, '--overwrite'], host, port);
  const first = env?.data?.uploads?.[0];
  if (!first?.cloud_name) throw new Error('上传失败');
  return first.cloud_name;
}

/** 从 ComfyUI 拿一段二进制（图或视频）。 */
export async function fetchBinary(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`取产物返回 ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** 从 ComfyUI 拿一张图。 */
export async function fetchImage(url) {
  return fetchBinary(url);
}

/**
 * 跑一个模板工作流。
 *
 * `slots` 是槽位地址 → 值（如 `18.value` 是提示词、`470.image` 是输入图名）。
 * 模板每跑一次都要一份干净的副本：跑过之后槽位就被改过了。
 *
 * `opts.mutate` 拿到解析后的工作流对象，改完再写回去：模板里有接不上的线时用。
 */
export async function runTemplateEnvelope(name, slots, opts = {}) {
  const host = opts.host || '127.0.0.1';
  const port = opts.port || 8188;
  const workDir = join(ROOT, 'tmp', 'comfy');
  await mkdir(workDir, { recursive: true });
  const file = join(workDir, `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
  const template = join(templatesDir(), `${name}.json`);

  if (opts.mutate) {
    const wf = JSON.parse(await readFile(template, 'utf8'));
    opts.mutate(wf);
    await writeFile(file, JSON.stringify(wf));
  } else {
    await copyFile(template, file);
  }

  if (slots && Object.keys(slots).length) {
    const args = ['workflow', 'set-slot', file];
    for (const [key, value] of Object.entries(slots)) {
      args.push(`${key}=${value}`);
    }
    await cli(args, host, port);
  }

  return cli(
    ['run', '--workflow', file, '--wait', '--timeout', String(opts.timeout || 900)],
    host,
    port,
  );
}

export async function runTemplate(name, slots, opts = {}) {
  const env = await runTemplateEnvelope(name, slots, opts);
  const outputs = env?.data?.outputs || [];
  if (!outputs.length) throw new Error('跑完了但没有出图');
  return fetchImage(outputs[0]);
}
