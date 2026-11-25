const { contextBridge, ipcRenderer, webUtils } = require('electron');

/**
 * 插件窗口**专用**的 preload。
 *
 * 为什么不给它复用 src/preload/index.cjs：那份挂着 moveWindowBy /
 * switchModel / saveSettings 这些能力——那是 Miya 自己的，不该给插件。
 * 插件只需要「显示什么」「用户按了什么」和「控制我这个窗口」。
 */

/**
 * 插件的 id 与形态从 URL 的查询参数里来。
 *
 * 不用 `additionalArguments` 传：沙箱里的 `process` 没有 `argv`，
 * 而查询参数是两边都拿得到的东西（宿主拼 URL 时写进去的）。
 */
function readParams() {
  try {
    const search = new URL(location.href).search;
    const params = new URLSearchParams(search);
    return {
      pluginId: params.get('plugin') || '',
      mode: params.get('mode') || 'window',
    };
  } catch {
    return { pluginId: '', mode: 'window' };
  }
}

const { pluginId, mode } = readParams();

/**
 * 拖进来的文件：转发给插件 iframe。
 *
 * 从资源管理器拖文件进来，Chromium 要壳（这一层）收下（dragover 里
 * preventDefault）——插件页面自己在 iframe 里，接不住；它也没有
 * webUtils 可用。所以壳把落在 <iframe> 上的文件换成路径，
 * 再 postMessage 进 iframe，插件自己处理。
 */
function forwardDropsToPluginFrame() {
  const frame = () => document.querySelector('#plugin-frame');
  /** 鼠标点在插件 iframe 里吗（插件没挂着的时候 iframe 宽度是 0）。 */
  const overFrame = (e) => {
    const el = frame();
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const { clientX: x, clientY: y } = e;
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  let depth = 0;
  window.addEventListener('dragenter', (e) => {
    if (!overFrame(e)) return;
    e.preventDefault();
    depth += 1;
    frame()?.contentWindow?.postMessage({ type: 'desk-pet:file-dragenter' }, '*');
  });
  window.addEventListener('dragover', (e) => {
    if (!overFrame(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('dragleave', () => {
    if (depth > 0) {
      depth -= 1;
      if (depth === 0) frame()?.contentWindow?.postMessage({ type: 'desk-pet:file-dragleave' }, '*');
    }
  });
  window.addEventListener('drop', (e) => {
    if (!overFrame(e)) return;
    depth = 0;
    const files = [...(e.dataTransfer?.files ?? [])];
    if (files.length === 0) return;
    const paths = files.map((f) => {
      try {
        return webUtils.getPathForFile(f);
      } catch {
        return '';
      }
    }).filter(Boolean);
    if (paths.length === 0) return;
    e.preventDefault();
    frame()?.contentWindow?.postMessage({ type: 'desk-pet:file-drop', paths }, '*');
  });
}
forwardDropsToPluginFrame();

/**
 * 订阅「推来的数据」的回调。
 *
 * 推送的监听器只装一次：插件页面会在 iframe 里加载，
 * 订阅的时机比宿主推送的时刻晚——监听器装在订阅的时候，
 * 早推来的那份就永远丢了。
 */
const dataSubscribers = new Set();
const tickSubscribers = new Set();

/**
 * 最近一次推来的数据。
 *
 * 宿主在窗口刚建好就把数据推过来了（那时页面还没加载完，
 * 订阅都还没注册）。推送是不排队的，不留一份在这儿，
 * 那份数据就永远丢了——所以订阅的时候补给它。
 */
let pendingData = null;

/** 推来的数据：转给所有订阅者。 */
function deliverData(payload) {
  pendingData = payload;
  for (const cb of dataSubscribers) {
    try {
      cb(payload);
    } catch (err) {
      // 页面已经换掉了：它的回调已经没用了，扔掉就是。
      dataSubscribers.delete(cb);
    }
  }
}

/** 推来的周期数据：转给所有订阅者。 */
function deliverTick(payload) {
  for (const cb of tickSubscribers) {
    try {
      cb(payload);
    } catch (err) {
      tickSubscribers.delete(cb);
    }
  }
}

/**
 * 订阅表：一个回调进表，返回退订函数。
 *
 * 所有 onX 都是这个形状：订阅一次、退订一次。
 * 监听器挂在 ipcRenderer 上，但**只装一次**——每次调用 onX 都新挂一个
 * ipcRenderer.on 的话，页面重新绑一次就多一个监听器，回调会被叫好几遍。
 */
function subscribe(set, cb) {
  set.add(cb);
  return () => set.delete(cb);
}

/** 人设名、主题、页面描述的订阅者。 */
const personaNameSubscribers = new Set();
const themeSubscribers = new Set();
const pageSubscribers = new Set();

ipcRenderer.on('pet:personaName', (_e, payload) => {
  const name = String(payload?.name ?? payload ?? '');
  for (const cb of personaNameSubscribers) {
    try {
      cb(name);
    } catch {
      /* 一个订阅者出错不该影响别人 */
    }
  }
});

ipcRenderer.on('pet:theme', (_e, theme) => {
  for (const cb of themeSubscribers) {
    try {
      cb(theme);
    } catch {
      /* 同上 */
    }
  }
});

ipcRenderer.on('plugin:page', (_e, page) => {
  for (const cb of pageSubscribers) {
    try {
      cb(page);
    } catch {
      /* 同上 */
    }
  }
});

ipcRenderer.on('plugin:data', (_e, payload) => deliverData(payload));
ipcRenderer.on('plugin:tick', (_e, payload) => deliverTick(payload));

contextBridge.exposeInMainWorld('plugin', {
  // 人设名：界面凡是指代「它」的地方都用它。
  personaName: () => ipcRenderer.invoke('pet:personaName'),
  onPersonaName: (cb) => subscribe(personaNameSubscribers, cb),
  // 主题变了：渲染层据此给 <html> 标 data-theme 与 data-scheme。
  // 当前的主题：刚打开的窗口靠它知道自己该是浅色还是深色。
  theme: () => ipcRenderer.invoke('pet:theme'),
  onTheme: (cb) => subscribe(themeSubscribers, cb),
  /** 插件的 id（哪个插件的窗口）。 */
  id: pluginId,
  /** 窗口形态：`window` 或 `widget`。 */
  mode,

  // —— 通用声明式界面 ——
  // 宿主把插件的页面推过来，页面照着画。
  onPage: (cb) => subscribe(pageSubscribers, cb),
  // 插件页里的一个动作（回车、点按钮……）。
  action: (actionId, value) => ipcRenderer.invoke('plugin:action', { actionId, value }),

  // —— 插件自己的页面 ——
  // 数据由宿主喂：打开时给一次，之后按 refreshMs 周期推。
  data: () => ipcRenderer.invoke('plugin:data'),
  onData: (cb) => {
    const off = subscribe(dataSubscribers, cb);
    // 订阅之前推来的那份数据：补给它（宿主早就推过来了）。
    if (pendingData) cb(pendingData);
    return off;
  },
  onTick: (cb) => subscribe(tickSubscribers, cb),
  act: (actionId, payload) => ipcRenderer.invoke('plugin:act', { actionId, payload }),

  // —— 窗口控制 ——
  window: {
    state: () => ipcRenderer.invoke('plugin:window:state'),
    // 置顶开关：小部件永远置顶，独立窗口由用户决定。
    setAlwaysOnTop: (enabled) => ipcRenderer.invoke('plugin:window:alwaysOnTop', Boolean(enabled)),
    // 在「独立窗口」与「桌面小部件」之间切换。
    setMode: (m) => ipcRenderer.invoke('plugin:window:mode', String(m || '')),
    // 恢复默认尺寸（清单里写的那个大小）。
    resetSize: () => ipcRenderer.invoke('plugin:window:resetSize'),
    close: () => ipcRenderer.invoke('plugin:window:close'),
  },

  // 文件拖放：Electron 32 起 File.path 已被移除，
  // 真实的路径要用 webUtils.getPathForFile 从 File 对象里取
  // （它只能在 preload 里调，所以由 preload 代劳）。
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },

  // 页面注册好监听器了：主进程在这之前发来的消息会被丢弃，
  // 所以要先报到，再让主进程把排队等着的东西补发过来。
  reportReady: () => ipcRenderer.send('plugin:ready'),
});
