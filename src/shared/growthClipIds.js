/**
 * 内置 Miya 的片段 id 清单。
 *
 * 门禁只管这些片段：用户导入的形象我们不知道它的语义，锁了就等于把它弄坏。
 *
 * 清单就是模型级那一份（assets/models/miya/avatar.json）：
 * 素材工具那边改完动作部署过来，这儿就跟着变，不用再抄一遍。
 */
import { MIYA_CLIPS } from './growthConfig.js';

export const BUILTIN_MIYA_CLIP_ID_LIST = Object.freeze(MIYA_CLIPS.map((c) => c.id));
