import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import os from 'node:os';

/**
 * 这台机器的运行环境。
 *
 * ## 为什么 agent 需要知道这些
 *
 * agent 是在**别人的机器**上干活的，但它看不见屏幕：它不知道自己是
 * 在 Windows 还是 Linux，不知道命令走的是 cmd.exe 还是 sh，
 * 也不知道机器上有没有 python。
 *
 * 不知道这些，模型只能靠**试**：探一下盘符、试一下 `head -20`、
 * 写个脚本跑 `python`——每一次试探都花掉一步，而步数是有限的。
 * 十几步试探下去，步数用完了，正事一件没干。
 *
 * **所以这里一次把事实说清楚**：操作系统、命令怎么执行、路径怎么写、
 * 哪些命令有、哪些没有。模型读一次就够。
 *
 * ## 事实从哪来
 *
 * 全部**探测**出来的，不是写死的：写死的说法到了别的机器上就是假的，
 * 而模型按假事实行动比不知道更糟。
 *
 * - 操作系统、用户目录、路径分隔符：问系统。
 * - 命令行：Windows 上 `shell:true` 走的是 cmd.exe，别的平台走 /bin/sh。
 * - 有哪些命令：扫 PATH 里的目录，看文件在不在（不执行任何命令）。
 *
 * 探测结果**缓存**：PATH 不会在一次运行里变。
 */

/** 有哪些命令值得问一句。 */
const COMMON_COMMANDS = ['node', 'npm', 'python', 'python3', 'git', 'curl', 'bash', 'pwsh'];

/** 类 Unix 的工具：在 Windows 上它们多半来自 Git Bash。 */
const UNIX_COMMANDS = ['ls', 'head', 'cat', 'grep', 'sed'];

/** Windows 上命令的可执行文件后缀。 */
const WIN_EXTENSIONS = ['.exe', '.cmd', '.bat', '.com'];

/** 探测结果（第一次问的时候算好，之后一直用）。 */
let cached = null;

/**
 * PATH 里有没有这个命令。
 *
 * **只看文件在不在**：执行一遍才知道能不能用，
 * 而执行外来命令有副作用，不该在宿主进程里随手做。
 *
 * @param {string} name 命令名
 * @returns {boolean}
 */
function hasCommand(name) {
  const dirs = String(process.env.PATH || '').split(delimiter).filter(Boolean);
  const names =
    process.platform === 'win32'
      ? WIN_EXTENSIONS.map((ext) => `${name}${ext}`)
      : [name];
  for (const dir of dirs) {
    for (const file of names) {
      try {
        if (existsSync(join(dir, file))) return true;
      } catch {
        // 目录读不了就当没有。
      }
    }
  }
  return false;
}

/**
 * 这台机器的运行环境说明。
 *
 * @returns {string} 几行文字；空字符串表示探不出来
 */
export function environmentFacts() {
  if (cached) return cached;

  const win = process.platform === 'win32';
  const lines = [];

  if (win) {
    lines.push(
      '这台机器是 Windows，命令在 cmd.exe 里执行（一条命令一行）。',
      // **最费步数的一条**：按 sh 的习惯写命令，每条都会莫名其妙地失败。
      'cmd.exe 与 sh 不同，别按 sh 的习惯写：`;` 不是命令分隔符' +
        '（`a; b` 是把 `;` 当参数交给 a，不是跑两条）——分开多条命令用 `&` 或 `&&`；' +
        '`|` 是管道；`~` 不展开成用户目录（用 %USERPROFILE%、%TEMP%）；' +
        '`/tmp`、`/e/` 这种斜杠开头的写法不是真实路径（`/tmp` 指当前盘根目录下的 tmp，' +
        '多数机器上没有）；命令里出现 `&`（URL 里常有）会把命令拆成两条，要写 `^&`。',
      '每条命令都是新开的一个 cmd.exe：`cd` 只在那一条命令里有效，下一条又回到工作目录。',
      '路径写反斜杠或盘符（如 E:\\dir\\file.txt），相对路径由工具按工作目录解析。'
    );
  } else {
    lines.push(
      `这台机器是 ${os.type() === 'Linux' ? 'Linux' : os.type()}，命令在 /bin/sh 里执行。`,
      'sh 的写法：`;` 与 `&&` 都能分开多条命令，`|` 是管道，`~` 会展开成用户目录。',
      '每条命令都是新开的一个 sh：`cd` 只在那一条命令里有效，下一条又回到工作目录。',
      '路径写正斜杠（如 ~/dir/file.txt）。'
    );
  }

  const present = COMMON_COMMANDS.filter((name) => hasCommand(name));
  const absent = COMMON_COMMANDS.filter((name) => !present.includes(name));
  if (present.length) lines.push(`机器上有的命令：${present.join('、')}。`);
  if (absent.length) lines.push(`机器上没有的命令：${absent.join('、')}——要用它们得先装或换条路。`);

  const unixish = UNIX_COMMANDS.filter((name) => hasCommand(name));
  if (unixish.length) {
    lines.push(
      `PATH 里有类 Unix 的工具（${unixish.join('、')}），它们按 GNU 写法用：` +
        '`head -n 20`（不是 `head -20`），管道与重定向照常写；' +
        '它们认 `/e/dir` 这种斜杠路径（Git 的虚拟根），cmd 自带的 `dir`/`type` 只认盘符路径。'
    );
  }

  cached = lines.join('\n');
  return cached;
}
