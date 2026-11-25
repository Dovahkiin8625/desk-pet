const { contextBridge, ipcRenderer } = require('electron');

/**
 * 调试控制台**专用**的 preload。
 *
 * 它只给调试台要用的那几样：人设名、主题、一份快照、执行动作。
 *
 * 不复用 src/preload/index.cjs：那份挂着 moveWindowBy / saveSettings
 * 这些能力——那是 Miya 自己的，调试台用不着，也不该拿到。
 */

/** 推来的数据的订阅者。 */
const subscribers = new Set();

ipcRenderer.on('debug:push', (_e, payload) => {
  for (const cb of subscribers) {
    try {
      cb(payload);
    } catch {
      /* 一个订阅者出错不该影响别人 */
    }
  }
});

contextBridge.exposeInMainWorld('debug', {
  // 人设名：界面凡是指代「它」的地方都用它。
  personaName: () => ipcRenderer.invoke('pet:personaName'),
  onPersonaName: (cb) => {
    const handler = (_e, payload) => cb(String(payload?.name ?? payload ?? ''));
    ipcRenderer.on('pet:personaName', handler);
    return () => ipcRenderer.removeListener('pet:personaName', handler);
  },
  // 当前的主题：刚打开的窗口靠它知道自己该是浅色还是深色。
  theme: () => ipcRenderer.invoke('pet:theme'),
  onTheme: (cb) => {
    const handler = (_e, theme) => cb(theme);
    ipcRenderer.on('pet:theme', handler);
    return () => ipcRenderer.removeListener('pet:theme', handler);
  },
  /** 打开时的第一份快照。 */
  snapshot: () => ipcRenderer.invoke('debug:snapshot'),
  /** 执行一个动作。 */
  act: (actionId, payload) => ipcRenderer.invoke('debug:act', { actionId, payload }),
  /** 主进程推来的东西（事件、快照）。 */
  onData: (cb) => {
    subscribers.add(cb);
    return () => subscribers.delete(cb);
  },
  // 页面注册好监听器了：主进程在这之前发来的消息会被丢弃，
  // 所以要先报到，再让主进程把排队等着的东西补发过来。
  reportReady: () => ipcRenderer.send('debug:ready'),
});
