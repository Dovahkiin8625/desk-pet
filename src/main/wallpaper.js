/**
 * 把一张图片设为 Windows 桌面壁纸。
 *
 * 调用 Win32 的 `SystemParametersInfo(SPI_SETDESKWALLPAPER)`：
 * 只在 Windows 下有效，其它平台一律报错。
 *
 * 图片传的是 `app://` 路径（如 `/assets/wallpapers/sakura-window.png`），
 * 这里再解析成磁盘上的真实路径，再交给 PowerShell 去调原生接口。
 *
 * 打包后内置资源在 `app.asar` 里，Windows 读不了压缩包里的文件——
 * 那样调接口会失败，桌面直接变黑。所以 asar 里的图要先拷到 userData
 * 下的缓存目录，再把拷贝交给系统。
 *
 * 路径透过环境变量传给 PowerShell（避免带空格或中文的路径在命令行里
 * 被转义搞错）；脚本本身走 -EncodedCommand，不碰系统代码页。
 */

import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { resolveStaticFile } from './staticFiles.js';

/** Win32: 把桌面壁纸换成给定路径，并立刻通知系统刷新。 */
const PS_SCRIPT = `
$path = $env:DESKPET_WP
if (-not [System.IO.File]::Exists($path)) {
    Write-Output "MISSING"
    exit 1
}
Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
public class WallpaperSetter {
    [DllImport("user32.dll", CharSet = CharSet.Auto)]
    public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
    public static int Set(string path) {
        return SystemParametersInfo(0x0014, 0, path, 0x03);
    }
}
"@
try {
    $r = [WallpaperSetter]::Set($path)
    if ($r -eq 0) {
        Write-Output "REJECTED"
        exit 2
    }
    Write-Output "OK"
    exit 0
} catch {
    Write-Error $_
    exit 3
}
`;

/** 这个路径是不是在 asar 压缩包里（Windows 读不了）。 */
function isInAsar(filePath) {
  return filePath.split(/[\\/]/).some((seg) => seg.toLowerCase().endsWith('.asar'));
}

/**
 * @param {object} [options]
 * @param {string} [options.rootDir] 项目根目录（用于把 app:// 路径解为磁盘路径）
 * @param {object} [options.virtualRoots] URL 前缀 → 真实目录（用户上传的图在 userData 里）
 * @param {string} [options.cacheDir] asar 里的图拷出来放哪（一般是 userData 下的目录）
 * @param {Function} [options.spawn] 起子进程（测试注入假的）
 * @param {string} [options.command] PowerShell 可执行文件
 * @returns {object} { set(imageUrlPath) }
 */
export function createDesktopWallpaper({
  rootDir,
  virtualRoots = null,
  cacheDir = null,
  spawn: run = spawn,
  command = 'powershell.exe',
} = {}) {
  if (!rootDir) throw new Error('桌面壁纸需要项目根目录');

  /**
   * 把 `app://bundle/...` 的路径名解析成磁盘上的绝对路径。
   * 传进来的 `image` 字段本身就是 `/assets/...` 这种路径名。
   */
  function toFilePath(imageUrlPath) {
    if (!imageUrlPath || typeof imageUrlPath !== 'string') return null;
    const resolved = resolveStaticFile(rootDir, imageUrlPath, virtualRoots);
    return resolved ? resolved.filePath : null;
  }

  /**
   * asar 里的图拷到缓存目录，Windows 才认。
   * 其它情况原样返回。
   */
  async function materialize(filePath) {
    if (!isInAsar(filePath)) return filePath;
    if (!cacheDir) throw new Error('打包版本缺少壁纸缓存目录');
    await mkdir(cacheDir, { recursive: true });
    const target = join(cacheDir, basename(filePath));
    await writeFile(target, await readFile(filePath));
    return target;
  }

  async function set(imageUrlPath) {
    const resolved = toFilePath(imageUrlPath);
    if (!resolved) throw new Error(`找不到壁纸图片：${imageUrlPath || ''}`);

    const filePath = await materialize(resolved);

    const encoded = Buffer.from(PS_SCRIPT, 'utf16le').toString('base64');
    const env = { ...process.env, DESKPET_WP: filePath };

    return new Promise((resolve, reject) => {
      const proc = run(
        command,
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
        { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
      );
      let stdout = '';
      let stderr = '';
      proc.stdout.setEncoding('utf8');
      proc.stderr.setEncoding('utf8');
      proc.stdout.on('data', (chunk) => {
        stdout += chunk;
      });
      proc.stderr.on('data', (chunk) => {
        stderr += chunk;
      });
      proc.on('error', (err) => {
        reject(new Error(`启动 PowerShell 失败：${err?.message || err}`));
      });
      proc.on('exit', (code) => {
        if (code === 0 && stdout.includes('OK')) {
          resolve({ ok: true, filePath });
        } else {
          const why =
            stdout.includes('MISSING') ? '系统找不到这个图片文件'
            : stdout.includes('REJECTED') ? '系统拒绝了这张图片'
            : stderr.trim() || stdout.trim() || '未知错误';
          reject(new Error(`设置桌面壁纸失败（退出码 ${code}）：${why}`));
        }
      });
    });
  }

  return { set };
}
