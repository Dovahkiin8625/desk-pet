// 素材的目录布局：脚本与可视化工具共用一份，别分叉。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

/** 工程里真正用的素材（应用之后才动这里）。 */
export const MIYA_DIR = join(ROOT, 'assets', 'models', 'miya');
/** 模型级清单：服装表与动作模板都在这一份里。 */
export const MANIFEST = join(MIYA_DIR, 'avatar.json');
/** 提示词库（进版本库）。 */
export const PROMPTS = join(ROOT, 'scripts', 'assets', 'models', 'prompts.json');
/** 候选服装配置（进版本库）。 */
export const CANDIDATES = join(ROOT, 'scripts', 'assets', 'models', 'outfit-candidates.json');

/** 原始产物：候选图、动作原片、版本快照都在这里，只留本机。 */
export const RAW_DIR = join(ROOT, '.assets', 'models', 'miya');
/** 候选图版本：<候选id>/<时间戳>.png */
export const CANDIDATE_DIR = join(RAW_DIR, 'candidates');
/** 动作原片版本：<服装id>/<动作id>/<时间戳>.mp4 */
export const CLIP_RAW_DIR = join(RAW_DIR, 'raw');
/** 版本快照：prompts / candidates / manifest 各一个目录。 */
export const VERSIONS_DIR = join(RAW_DIR, 'versions');
