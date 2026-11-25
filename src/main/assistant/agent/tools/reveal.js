/**
 * 插件工具的按需披露。
 *
 * ## 为什么
 *
 * 插件一多，请求里的工具定义就多：17 个插件全开时是 47 个工具、
 * 近 1.2 万字符，**每一步都要重发一遍**。
 * 而绝大多数时候，Miya 这会儿根本用不到它们。
 *
 * ## 怎么做
 *
 * 插件的**技能**就是它的说明书（skill.md 里写着动作名与参数）。
 * 所以按需披露的钥匙在技能上：
 *
 * - **读过某个技能的说明书** → 那个插件的动作这轮就能调；
 * - **插件没有说明书** → 它的动作没有别的入口，一直带着。
 *
 * 这跟提示词里那条「没读过就不许调这个插件的工具」是同一件事：
 * 以前那只是**口头规矩**（模型可以不听），
 * 现在工具压根不在请求里，模型想调也调不着——
 * 规矩变成了事实，顺带省下每一步几千字。
 *
 * ## 没读过就调不到，会不会出事
 *
 * 不会：模型要是硬调了一个没披露的动作，
 * 循环会从工具表里找到它并照常执行（见 loop.js 的 resolveTool），
 * 只是它得先猜对参数。多数服务端还会拦下来——
 * 那时请求会带着 400 回来，后端会把工具全带上再试一次
 * （见 chat/agent.js 的 callModel）。
 */
export function createToolReveal({ listTools = () => [], listSkills = () => [] } = {}) {
  /** 读过说明书的插件。 */
  const revealed = new Set();
  /** 读过说明书的**技能名**（交接时要带走的正是它）。 */
  const revealedSkills = new Set();

  /** 某个技能属于哪个插件。 */
  function ownerOfSkill(name) {
    const key = String(name || '').trim();
    if (!key) return '';
    for (const skill of listSkills()) {
      if (String(skill?.name || '') === key) return String(skill?.owner || '');
    }
    return '';
  }

  /** 读过了某个技能的说明书 → 那个插件的动作这轮就能调了。 */
  function revealSkill(skillName) {
    const key = String(skillName || '').trim();
    if (!key) return false;
    const owner = ownerOfSkill(key);
    if (!owner) return false;
    revealed.add(owner);
    revealedSkills.add(key);
    return true;
  }

  return {
    /**
     * 读过了某个技能的说明书 → 那个插件的动作这轮就能调了。
     *
     * @param {string} skillName 技能名
     * @returns {boolean} 有没有对上某个插件
     */
    reveal: revealSkill,

    /**
     * 读过说明书的是哪些技能（交接时带走）。
     *
     * @returns {string[]}
     */
    revealedSkills: () => [...revealedSkills],

    /**
     * 从**对话**里把披露状态找回来。
     *
     * **为什么需要**：披露状态原本只活在这一轮的局部变量里，
     * 活不过一次请求。前台把这轮对话交给后台时，后台从头开始——
     * 读过的说明书不算读过，于是那个插件的动作**不在请求里**，
     * 后台拿着查到的结果却调不着对应的工具。
     *
     * 办法：**披露状态是对话的函数**。对话里有过 `skill.read`，
     * 那个技能的说明书就读过了——后台扫一遍对话就知道。
     *
     * @param {Array} convo 这一轮（或交接过来的）对话
     * @returns {string[]} 这次新披露出来的技能名
     */
    revealFromConvo(convo) {
      const list = Array.isArray(convo) ? convo : [];
      const added = [];
      for (const message of list) {
        if (message?.role !== 'assistant' || !Array.isArray(message?.tool_calls)) continue;
        for (const call of message.tool_calls) {
          if (String(call?.function?.name || '') !== 'skill.read') continue;
          let name = '';
          try {
            const args = JSON.parse(String(call?.function?.arguments || '{}'));
            name = String(args?.skill || '').trim();
          } catch {
            continue;
          }
          if (!name || revealedSkills.has(name)) continue;
          if (revealSkill(name)) added.push(name);
        }
      }
      return added;
    },

    /**
     * 这一轮要带进请求的工具。
     *
     * 宿主工具一直带着；插件工具看它有没有被披露。
     */
    tools() {
      const listed = listTools();
      const all = Array.isArray(listed) ? listed : [];
      const skills = Array.isArray(listSkills()) ? listSkills() : [];
      // 有说明书的插件：动作要先读说明书才给。
      const ownersWithSkill = new Set(
        skills.map((s) => String(s?.owner || '')).filter(Boolean)
      );
      const out = [];
      for (const tool of all) {
        const owner = String(tool?.owner || '');
        // 宿主工具（没有 owner）：一直带着。
        if (!owner) {
          out.push(tool);
          continue;
        }
        // 读过说明书的插件：动作带着。
        if (revealed.has(owner)) {
          out.push(tool);
          continue;
        }
        // 没有说明书的插件：动作没有别的入口，一直带着。
        if (!ownersWithSkill.has(owner)) {
          out.push(tool);
          continue;
        }
        // 其余的先收起来：模型看不见，就不会乱调。
      }
      return out;
    },
  };
}
