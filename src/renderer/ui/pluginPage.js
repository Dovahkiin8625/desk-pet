/**
 * 插件页面的助手。
 *
 * 插件自带的页面**同一份**要能在好几个地方跑：
 *
 * - 独立窗口里（壳的 iframe）：能力在壳上 → `parent.plugin`；
 * - 面板工作台里（面板的 iframe）：能力在面板上 → `parent.panel.surface`；
 * - 小部件里（页面被原样加载）：preload 就在自己身上 → `window.plugin`；
 * - 插件自己开的附加窗口里（页面也是原样加载）：还是 `window.plugin`。
 *
 * 插件页面分不出自己身处哪种情况，也**不该**分——所以这里统一认一次，
 * 插件只管 `import { bindSurface } from '/src/renderer/ui/pluginPage.js'`。
 *
 * 同源假设：iframe 与父页面都是 `app://bundle`，所以能直接读父页面的全局对象。
 */

/** 从查询参数里读插件自己的 id。 */
function readPluginId() {
  try {
    return new URLSearchParams(location.search).get('plugin') || '';
  } catch {
    return '';
  }
}

/**
 * 找到「能用的那条通道」。
 *
 * 顺序有讲究：先看自己身上（顶层被直接加载的情况），
 * 再看父页面上的插件壳，最后看面板。
 */
function findApi() {
  if (typeof window.plugin?.data === 'function') return window.plugin;
  const parent = window.parent;
  if (parent && parent !== window && typeof parent.plugin?.data === 'function') {
    return parent.plugin;
  }
  if (parent && parent !== window && typeof parent.panel?.surface?.data === 'function') {
    return parent.panel.surface;
  }
  return null;
}

/** 把消息发给父页面（状态、内容高度）。 */
function postToParent(type, payload) {
  const parent = window.parent;
  if (!parent || parent === window) return;
  parent.postMessage({ type, pluginId: readPluginId(), ...payload }, '*');
}

/**
 * 绑上界面。
 *
 * 返回的这套接口**与插件 preload 上那套同名同形**，
 * 所以 `bindTheme(surface)` 这样的通用接法直接能用。
 *
 * @returns {object} 一套统一的界面 API；通道找不到时各项都是空操作。
 */
export function bindSurface() {
  const api = findApi();
  const id = readPluginId();

  /**
   * 页面在**面板**的 iframe 里，还是在独立窗口的壳里？
   *
   * 两边的通道同名不同形：面板的通道挂在 `parent.panel.surface` 上，
   * 窗口的挂在 `parent.plugin` 上。
   *
   * 页面常常要为这个分两套布局：面板窄、窗口宽，
   * 而且两处的高度策略**不一样**：
   *
   * - 面板的窗口是**定高**的：页面报一个常数（自己清单里的 window.height），
   *   面板就按那个高度开窗。页面于是按 iframe 视口铺满（height: 100%），
   *   内容比视口高时在**内部滚动**——页面报 100vh 也不会与面板互相卡住，
   *   因为面板不看内容多高。
   * - 独立窗口的高度是用户拖出来的：页面按视口高度铺满才对。
   *
   * 所以这个判断放在这里（共用的一份），插件页面直接问。
   */
  const parent = window.parent;
  const inPanel = Boolean(parent && parent !== window && parent.panel?.surface);

  /** 推来的数据是不是发给自己的（面板可能在两个插件之间来回切）。 */
  function isMine(payload) {
    if (!payload || typeof payload !== 'object') return true;
    if (!payload.pluginId || !id) return true;
    return payload.pluginId === id;
  }

  /**
   * 拆包：宿主推来的东西统一是 `{ pluginId, data }`。
   *
   * 拆出 `data` 给回调，顺带按 pluginId 过滤——
   * 面板可能在两个插件之间来回切，推迟了的数据不能串到别的插件那里。
   */
  function unwrap(payload) {
    const mine = isMine(payload);
    // **只认真正的信封**：pluginId 与 data 两个键都在才算。
    // 只看 'data' in payload 的话，插件自己的裸数据里带一个叫 data 的字段
    // 就会被拆坏（Task 7 之前独立窗口推的还是裸数据）。
    const isEnvelope =
      payload && typeof payload === 'object' && 'pluginId' in payload && 'data' in payload;
    if (isEnvelope) return { mine, data: payload.data };
    return { mine, data: payload };
  }

  return {
    id,
    mode: api?.mode || 'window',
    /** 在面板的 iframe 里吗（面板窄、窗口宽，高度策略也相反）。 */
    inPanel,

    /** 人设名：界面凡是指代「它」的地方都用它。 */
    personaName: () => (api?.personaName ? api.personaName() : Promise.resolve('')),

    /** 换名广播（设置里改了人设名之后推过来）。 */
    onPersonaName(cb) {
      return api?.onPersonaName?.(cb) || (() => {});
    },

    /** 当前主题：刚打开的窗口靠它知道自己该是浅色还是深色。 */
    theme: () => (api?.theme ? api.theme() : Promise.resolve(null)),

    /** 主题变了（用户在设置里换了配色）。 */
    onTheme(cb) {
      return api?.onTheme?.(cb) || (() => {});
    },

    /** 打开时的第一份数据。 */
    data: () => (api ? api.data() : Promise.resolve(null)),

    /** 首份数据到了（宿主推过来的）。 */
    onData(cb) {
      return (
        api?.onData?.((payload) => {
          const item = unwrap(payload);
          if (!item.mine) return;
          cb(item.data);
        }) || (() => {})
      );
    },

    /** 周期数据到了。 */
    onTick(cb) {
      return (
        api?.onTick?.((payload) => {
          const item = unwrap(payload);
          if (!item.mine) return;
          cb(item.data);
        }) || (() => {})
      );
    },

    /** 自带页面里的一个动作。 */
    act: (actionId, payload) => (api ? api.act(actionId, payload) : Promise.resolve(null)),

    /** 声明式页面里的一个动作（老插件的积木页走这条）。 */
    // **一定是 Promise**：面板那边的通道将来用 invoke，
    // 但万一某个通道是 send（没有回执），页面那边 .then() 会炸。
    action: (actionId, value) =>
      api ? Promise.resolve(api.action(actionId, value)) : Promise.resolve(null),

    /**
     * 窗口控制：置顶、切形态、恢复尺寸、关闭。
     *
     * 面板里没有这一层（页面不在窗口里），各项都是空操作。
     */
    window: {
      state: () => (api?.window?.state ? api.window.state() : Promise.resolve(null)),
      setAlwaysOnTop: (enabled) =>
        api?.window?.setAlwaysOnTop ? api.window.setAlwaysOnTop(enabled) : Promise.resolve(false),
      setMode: (mode) => (api?.window?.setMode ? api.window.setMode(mode) : Promise.resolve(null)),
      resetSize: () => (api?.window?.resetSize ? api.window.resetSize() : Promise.resolve(false)),
      close: () => (api?.window?.close ? api.window.close() : Promise.resolve(false)),
    },

    /** 底部那行字。 */
    setStatus(text) {
      postToParent('desk-pet:surface:status', { text: String(text ?? '') });
    },

    /**
     * 报告面板里的高度。
     *
     * **只对面板有意义**：独立窗口的高度是用户拖出来的，插件说了也没用。
     * 面板里应该报一个**常数**（自己清单里的 window.height），
     * 内容多少都不改它——面板窗口才不会跟着数据变长。
     */
    setHeight(px) {
      postToParent('desk-pet:surface:height', { height: Number(px) || 0 });
    },
  };
}
