/**
 * 把一张图片设为 Windows 桌面壁纸。
 *
 * 调用 Win32 的 `SystemParametersInfo(SPI_SETDESKWALLPAPER)`：
 * 只在 Windows 下有效，其它平台一律报错。
 *
 * 图片传的是 `app://` 路径（如 `/assets/wallpapers/sakura-window.png`），
 * 这里再解析成磁盘上的真实路径，再交给 PowerShell 去调原生接口。
 *
 * 路径透过环境变量传给 PowerShell（避免带空格或中文的路径在命令行里
 * 被转义搞错）；脚本本身走 -EncodedCommand，不碰系统代码页。
 */

import { spawn } from 'node:child_process';
import { resolveStaticFile } from './staticFiles.js';

/** Win32: 把桌面壁纸换成给定路径，并立刻通知系统刷新。 */
const PS_SCRIPT = `
$path = $env:DESKPET_WP
Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
public class WallpaperSetter {
    [DllImport("user32.dll", CharSet = CharSet.Auto)]
    public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
    public static void Set(string path) {
        SystemParametersInfo(0x0014, 0, path, 0x03);
    }
}
"@
try {
    [WallpaperSetter]::Set($path)
    $true
} catch {
    Write-Error $_
    $false
}
`;

/**
 * @param {object} [options]
 * @param {string} [options.rootDir] 项目根目录（用于把 app:// 路径解为磁盘路径）
 * @param {object} [options.virtualRoots] URL 前缀 → 真实目录（用户上传的图在 userData 里）
 * @param {Function} [options.spawn] 起子进程（测试注入假的）
 * @param {string} [options.command] PowerShell 可执行文件
 * @returns {object} { set(imageUrlPath) }
 */
export function createDesktopWallpaper({
  rootDir,
  virtualRoots = null,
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

  async function set(imageUrlPath) {
    const filePath = toFilePath(imageUrlPath);
    if (!filePath) throw new Error(`找不到壁纸图片：${imageUrlPath || ''}`);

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
        const ok = code === 0 && stdout.trim() !== 'False';
        if (ok) {
          resolve({ ok: true, filePath });
        } else {
          reject(new Error(`设置桌面壁纸失败（退出码 ${code}）：${stderr.trim() || stdout.trim() || '未知错误'}`));
        }
      });
    });
  }

  return { set };
}
