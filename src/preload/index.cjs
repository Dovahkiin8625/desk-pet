const { contextBridge, ipcRenderer, webUtils } = require('electron');

// 白名单 API：只暴露渲染层真正需要的能力，其余一律不开放。
contextBridge.exposeInMainWorld('pet', {
  // 人设名：界面凡是指代「它」的地方都用它。
  personaName: () => ipcRenderer.invoke('pet:personaName'),
  onPersonaName: (cb) => {
    ipcRenderer.on('pet:personaName', (_e, payload) => cb(String(payload?.name ?? payload ?? '')));
  },
  // 主题变了：渲染层据此给 <html> 标 data-theme 与 data-scheme。
  // 当前的主题：刚打开的窗口靠它知道自己该用哪一套配色。
  theme: () => ipcRenderer.invoke('pet:theme'),
  onTheme: (cb) => {
    ipcRenderer.on('pet:theme', (_e, theme) => cb(theme));
  },
  // 有哪些主题可选（设置页的下拉框按这个填）。
  themes: () => ipcRenderer.invoke('pet:themes'),
  getSettings: () => ipcRenderer.invoke('pet:getSettings'),
  saveSettings: (patch) => ipcRenderer.invoke('pet:saveSettings', patch),
  listModels: () => ipcRenderer.invoke('pet:listModels'),
  switchModel: (id) => ipcRenderer.invoke('pet:switchModel', id),
  // 当前形象有哪些服装（背包页「服装」页签列它们）。
  listOutfits: () => ipcRenderer.invoke('pet:listOutfits'),
  // 某套服装实际有的动作：动作是模型级的一份模板，主进程按服装目录里的文件过滤。
  outfitClips: (outfitId, modelId) => ipcRenderer.invoke('pet:outfitClips', outfitId, modelId),
  // 这套服装的素材在哪儿：服装包（mod）有自己的 URL 前缀。
  outfitInfo: (outfitId, modelId) => ipcRenderer.invoke('pet:outfitInfo', outfitId, modelId),
  outfitInfos: (modelId) => ipcRenderer.invoke('pet:outfitInfos', modelId),
  // 换装：穿上之后桌面上的 Miya 立刻换成那套衣服。
  switchOutfit: (id) => ipcRenderer.invoke('pet:switchOutfit', id),
  // 导入用户自己的 Live2D 模型：主进程弹原生文件夹选择器，
  // 复制到用户数据目录、校验、注册，并切到新模型。
  importModel: () => ipcRenderer.invoke('pet:importModel'),
  // 删除导入的模型（内置模型删不得）。主进程会弹原生确认框。
  deleteModel: (id) => ipcRenderer.invoke('pet:deleteModel', id),
  // 切到「只聊天」前问一句：正在做的事会被停掉。
  confirmDispatchOff: () => ipcRenderer.invoke('pet:confirmDispatchOff'),
  // 形象列表变了（导入或删除之后）：设置窗口据此刷新下拉框。
  // 载荷是刷新后应当选中的形象 id——刷新是异步的，
  // 而设置广播可能先到也可能后到，把该选哪个一并告诉它才不会打架。
  onModelsChanged: (cb) => {
    ipcRenderer.on('pet:modelsChanged', (_e, modelId) => cb(modelId));
  },
  // 导入进度：复制模型文件是 IO 密集的，没有进度条界面会像卡死了。
  onImportProgress: (cb) => {
    ipcRenderer.on('pet:importProgress', (_e, payload) => cb(payload));
  },
  showContextMenu: () => ipcRenderer.invoke('pet:showContextMenu'),
  openSettings: () => ipcRenderer.invoke('pet:openSettings'),
  // 弹出插件面板：**双击**Miya 时走这条路。
  openPanel: () => ipcRenderer.invoke('pet:openPanel'),
  // 收起插件面板。
  closePanel: () => ipcRenderer.invoke('pet:closePanel'),
  onIslandInputOpen: callback => ipcRenderer.on('island:inputOpen', () => callback()),
  onIslandInputClosed: callback => ipcRenderer.on('island:inputClosed', () => callback()),
  onIslandSubmit: callback => ipcRenderer.on('island:submit', (_, id, stop) => callback(id, stop)),
  islandChat: (id, context) => ipcRenderer.invoke('island:chat', id, context),
  islandEnvironment: () => ipcRenderer.invoke('island:environment'),
  reportMood: value => ipcRenderer.send('island:mood', value),
  onIslandMood: cb => ipcRenderer.on('island:mood', (_, value) => cb(value)),
  islandLook: legacy => ipcRenderer.invoke('miya:look',legacy),
  saveIslandLook: (look,id) => ipcRenderer.invoke('miya:save-look',look,id),
  onIslandLook: cb => ipcRenderer.on('miya:look-updated',(_,look)=>cb(look)),
  islandWardrobe: () => ipcRenderer.invoke('island:wardrobe'),
  islandDecor: () => ipcRenderer.invoke('island:decor'),
  islandWindow: (action) => ipcRenderer.invoke('island:window', action),
  // 场景里的东西点了要开一个插件（唱片机 → 音乐播放器）。
  openPluginWindow: (pluginId) => ipcRenderer.invoke('pet:openPluginWindow', String(pluginId || '')),
  // 打开调试控制台：右键菜单里那一项走的也是这条路。
  // 调试模式没开时主进程会拒开。
  openDebugConsole: () => ipcRenderer.invoke('pet:openDebugConsole'),
  // 报告「Miya 被点了」：主进程据此决定要不要念一句台词。
  //
  // 单向通道（send）：点 Miya 是最高频的交互，不能等回执。
  reportTap: () => ipcRenderer.send('pet:tap'),
  // 增量移动窗口：传的是「相对上一次的位移」，不是绝对坐标。
  // 绝对坐标在混合 DPI / 多显示器下会漂移，累加增量才不会。
  moveWindowBy: (dx, dy) => ipcRenderer.invoke('pet:moveWindowBy', { dx, dy }),
  // 新一次拖拽开始：主进程据此把期望位置重新对齐到当前窗口位置。
  dragStart: () => ipcRenderer.invoke('pet:dragStart'),
  // 拖拽结束：主进程清掉累加器，不依赖 dragStart 一定送达。
  dragEnd: () => ipcRenderer.invoke('pet:dragEnd'),
  // 报告形象的**可见矩形**（窗口内坐标）：Miya 窗口里真正画着角色的那一块。
  //
  // 主进程拿它夹紧位置、贴边停靠、给气泡找位置。
  // 按整块窗口算的话，Live2D 贴图四周的透明留白会占着地方——
  // 小模型就永远差一截才贴得到屏幕边，往上拖也拖不到顶。
  reportVisibleRect: (rect) => ipcRenderer.send('pet:visibleRect', rect),
  // 「透明处不吃鼠标」：光标落在形象的透明留白上时，
  // 让窗口别把桌面的点击吃掉（光标移回形象上时恢复）。
  setClickThrough: (enabled) => ipcRenderer.invoke('pet:setClickThrough', { enabled }),
  onModelSwitchRequest: (cb) => {
    ipcRenderer.on('pet:modelSwitchRequest', (_e, payload) => {
      // 载荷是 { requestId, modelId, outfitId }：requestId 用来把渲染层的回执
      // 匹配回主进程那一次具体的请求（并发切换时不能串台）。
      cb(payload?.modelId, payload?.requestId, payload?.outfitId);
    });
  },
  // 渲染层就绪信号：主进程在这之前发出的推送频道会被丢弃
  // （webContents.send 对尚未注册监听器的页面是丢弃，不是排队）。
  reportRendererReady: () => ipcRenderer.send('pet:rendererReady'),
  // 切换结果回执：主进程据此决定「落盘哪个 id」以及「要不要提示失败」。
  reportModelSwitchResult: (result) => ipcRenderer.send('pet:modelSwitchResult', result),
  // 模型加载失败（启动阶段）：必须让主进程知道，否则用户在终端里看不到任何线索。
  reportModelError: (info) => ipcRenderer.send('pet:modelError', info),
  // 报告当前形象有哪些动作：主进程据此填右键菜单的「动作」子菜单。
  // 形状见 src/shared/motions.js（group + motions[{index,label}]）。
  reportMotions: (motions) => ipcRenderer.send('pet:motions', motions),
  // 报告形象有哪些 clip：主进程据此把可用动作列进提示词，
  // 模型想做哪个动作就点名 id（视频/Spine/Live2D 都按自己的 group 回报）。
  reportClips: (clips) => ipcRenderer.send('pet:clips', clips),
  // 成长系统解锁了新的动作：主进程推过来，渲染层按它守播放门禁。
  onGrowthActions: (cb) => {
    ipcRenderer.on('pet:growthActions', (_e, ids) => cb(Array.isArray(ids) ? ids : null));
  },
  // 成长数据变了：设置页要刷新主题下拉，成长页要重画。
  onGrowthData: (cb) => {
    ipcRenderer.on('pet:growthData', (_e, view) => cb(view));
  },
  // 成长数据的第一份：成长页刚打开时靠它填内容。
  growthView: () => ipcRenderer.invoke('pet:growthView'),
  // 送到礼物了：让 Miya 播送礼的片段。
  onPlayClip: (cb) => {
    ipcRenderer.on('pet:playClip', (_e, payload) => cb(payload?.id));
  },
  // 每日签到：签完把最新的数据一起带回来。
  growthCheckin: () => ipcRenderer.invoke('pet:growthCheckin'),
  // 成长页打开了「家」页：好感度加一点。
  growthVisitHouse: () => ipcRenderer.invoke('pet:growthVisitHouse'),
  // 成长页「收藏」点了某个已解锁的动作：主进程校验后推给渲染层播放。
  growthPlayMotion: (group, index) =>
    ipcRenderer.invoke('pet:growthPlayMotion', { group, index }),
  // 成长页「形象」换了头像 / 头像框：主进程校验解锁等级后切换。
  growthSetAppearance: (kind, id) =>
    ipcRenderer.invoke('pet:growthSetAppearance', { kind, id }),
  // 成长页「藏品 → 壁纸」里点了一下：换小窝的壁纸。
  growthSetWallpaper: (id) => ipcRenderer.invoke('pet:growthSetWallpaper', id),
  // 成长页「徽章」里点选的展示名单：给的是完整名单，顺序即点的先后。
  growthSetBadgePicks: (ids) => ipcRenderer.invoke('pet:growthSetBadgePicks', ids),
  growthSetBackpackOrder: (keys) => ipcRenderer.invoke('pet:growthSetBackpackOrder', keys),
  // 成长页「背包」里的垃圾桶：丢进去、拿回来、彻底丢弃。
  growthTrashItem: (key) => ipcRenderer.invoke('pet:growthTrashItem', key),
  growthRestoreItem: (key) => ipcRenderer.invoke('pet:growthRestoreItem', key),
  growthPurgeItem: (key) => ipcRenderer.invoke('pet:growthPurgeItem', key),
  // 食材与食物：采到一样、下锅、端给 Miya 或分给小猫、丢掉。
  growthFoodGather: (id, opts) => ipcRenderer.invoke('pet:growthFoodGather', id, opts),
  growthFoodCook: (parts) => ipcRenderer.invoke('pet:growthFoodCook', parts),
  growthFoodServe: (uid, who) => ipcRenderer.invoke('pet:growthFoodServe', uid, who),
  growthFoodDiscard: (key) => ipcRenderer.invoke('pet:growthFoodDiscard', key),
  // 背包里的唱片加进音乐播放器的歌单。
  growthAddRecordToPlaylist: (key) => ipcRenderer.invoke('pet:growthAddRecordToPlaylist', key),
  // 成长页「旅游」里选定省份出发：去那个省待两个小时，随机解锁一个地点。
  travelStartProvince: (province) =>
    ipcRenderer.invoke('pet:travelStartProvince', province),
  // 成长页「旅游」里点了盲盒出行：随机选一个省份去。
  travelStartBlindBox: () => ipcRenderer.invoke('pet:travelStartBlindBox'),
  // 成长页「旅游」里中途结束这趟旅行：提前回家。
  travelCancel: () => ipcRenderer.invoke('pet:travelCancel'),
  // 设置页「系统 → 位置」里设置家：自动定位，或者手动写个地名。
  travelSetHome: (payload) => ipcRenderer.invoke('pet:travelSetHome', payload),
  // 设置页「系统 → 位置」里读当前记着的家。
  travelGetHome: () => ipcRenderer.invoke('pet:travelGetHome'),
  // 把一张图片（app:// 路径名，如 /assets/...）设为系统桌面壁纸。
  setDesktopWallpaper: (imageUrlPath) =>
    ipcRenderer.invoke('pet:setDesktopWallpaper', imageUrlPath),
  // 成长页「形象」里那个加号：挑一张本地图片当头像。
  growthPickAvatar: () => ipcRenderer.invoke('pet:growthPickAvatar'),
  // 成长页里删掉一张上传的头像。
  growthDeleteAvatar: (id) => ipcRenderer.invoke('pet:growthDeleteAvatar', id),
  // 成长页「形象 → 壁纸」里那个加号：挑一张本地图片当壁纸。
  growthPickWallpaper: () => ipcRenderer.invoke('pet:growthPickWallpaper'),
  // 成长页里删掉一张上传的壁纸。
  growthDeleteWallpaper: (id) => ipcRenderer.invoke('pet:growthDeleteWallpaper', id),
  // 关掉自己这一扇窗：无边框窗口没有系统的 ✕，标题栏上那个按钮走这里。
  closeWindow: () => ipcRenderer.invoke('pet:closeWindow'),
  // 右键菜单点了「动作」里的某一项：主进程推过来，渲染层播放。
  onPlayMotion: (cb) => {
    ipcRenderer.on('pet:playMotion', (_e, payload) => cb(payload?.group, payload?.index));
  },
  // 设置变化广播：主进程在设置落盘前就把新设置推给渲染层，
  // 宠物窗口据此立刻重新适配缩放，设置窗口据此同步控件。
  onSettingsChanged: (cb) => {
    ipcRenderer.on('pet:settingsChanged', (_e, s) => cb(s));
  },
  // 光标位置（窗口内坐标）：主进程轮询系统光标发过来，
  // 让 Miya 在鼠标不在它身上时也看着鼠标。
  onCursorPoint: (cb) => {
    ipcRenderer.on('pet:cursorPoint', (_e, p) => cb(p));
  },
  // —— 桌面助理 ——
  // 情绪事件：主进程那边发生了「提醒到了」「任务完成」之类的事，
  // 渲染层据此换表情。第二个参数是心情值的增量（没有就是 0），
  // 第三个参数是模型点名的 clip id（没有就是空串）。
  onEmotion: (cb) => {
    ipcRenderer.on('pet:emotion', (_e, payload) =>
      cb(
        payload?.emotion,
        typeof payload?.mood === 'number' ? payload.mood : 0,
        typeof payload?.action === 'string' ? payload.action : ''
      )
    );
  },
  // Miya 的忙闲状态：agent 干活的时候，渲染层演一个「在想」或「在动手」的样子。
  onState: (cb) => {
    ipcRenderer.on('pet:state', (_e, payload) => cb(String(payload?.state || 'idle')));
  },
  // Miya 天气特效：主进程偶尔推过来（或用户在天气插件里点了「预览效果」）。
  onWeatherEffect: (cb) => {
    ipcRenderer.on('pet:weatherEffect', (_e, payload) => cb(payload?.effect));
  },
  // 合成好的语音：主进程合成完发过来，渲染层播放并驱动口型。
  // 第三个参数是语音的 id：播完要用它回报主进程。
  onSpeak: (cb) => {
    ipcRenderer.on('pet:speak', (_e, payload) =>
      cb(payload?.audio, payload?.mime, payload?.id)
    );
  },
  // 「这段语音播完了」。
  reportSpeechEnded: (id) => ipcRenderer.send('pet:speechEnded', id),
  // 提示音：待办完成、提醒响起之类的界面反馈。
  onSound: (cb) => {
    ipcRenderer.on('pet:sound', (_e, payload) => cb(payload?.name));
  },
  // 音效总开关（设置窗口改的）。
  onSoundEnabled: (cb) => {
    ipcRenderer.on('pet:soundEnabled', (_e, payload) => cb(payload?.enabled !== false));
  },
  // 「点 Miya 时的声音」池子的成分：能不能念台词、模型自带的声音在不在池里。
  onTapVoice: (cb) => {
    ipcRenderer.on('pet:tapVoice', (_e, payload) => cb(payload));
  },
  // —— 系统级开关（第六部分）——
  getSystemState: () => ipcRenderer.invoke('pet:getSystemState'),
  // slot 指明是**哪一个**快捷键（'hotkey' / 'panelHotkey'）。
  recordHotkey: (slot) => ipcRenderer.invoke('pet:recordHotkey', slot),
  cancelHotkeyRecording: () => ipcRenderer.invoke('pet:cancelHotkeyRecording'),
  // 清除一个快捷键（= 不设它）。
  clearHotkey: (slot) => ipcRenderer.invoke('pet:clearHotkey', slot),
  onHotkeyStatus: (cb) => {
    ipcRenderer.on('pet:hotkeyStatus', (_e, payload) => cb(payload));
  },
  // 总音量：提示音与 Miya 说话共用一个值。
  onVolume: (cb) => {
    ipcRenderer.on('pet:volume', (_e, payload) => cb(payload?.volume));
  },
  // 音乐插件此刻在不在放歌：切 clip 时靠它决定 sound:true 的原声要不要折半。
  onMusicPlaying: (cb) => {
    ipcRenderer.on('pet:musicPlaying', (_e, payload) => cb(payload?.playing === true));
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
  // 报告「有文件被拖到 Miya 身上」。
  reportDroppedFile: (filePath) => ipcRenderer.send('pet:droppedFile', filePath),
  // —— 设置窗口用的助理接口 ——
  // 助理状态：设置窗口用它显示与修改偏好（待办/提醒在插件面板里管）。
  getAssistantState: () => ipcRenderer.invoke('pet:getAssistantState'),
  saveAssistantPrefs: (patch) => ipcRenderer.invoke('pet:saveAssistantPrefs', patch),
  // 工具清单：设置窗口列「可以永久放行」的工具。
  listAgentTools: () => ipcRenderer.invoke('pet:listAgentTools'),
  // 语音状态：只回掩码，**绝不回明文 key**。
  getTtsStatus: () => ipcRenderer.invoke('pet:getTtsStatus'),
  setTtsApiKey: (key) => ipcRenderer.invoke('pet:setTtsApiKey', key),
  // 对话（LLM）的 key：留空表示沿用 MiniMax 的那个。
  getLlmStatus: () => ipcRenderer.invoke('pet:getLlmStatus'),
  setLlmApiKey: (key) => ipcRenderer.invoke('pet:setLlmApiKey', key),
  // —— 插件 ——
  // 设置窗口的「插件」分区：列出全部插件、开关它们。
  listPlugins: () => ipcRenderer.invoke('pet:listPlugins'),
  readPluginSkill: (id) => ipcRenderer.invoke('pet:readPluginSkill', id),
  setPluginEnabled: (id, enabled) => ipcRenderer.invoke('pet:setPluginEnabled', id, enabled),
  // 这个插件接不接给 agent（它的工具与技能挂不挂进 agent 的表）。
  setPluginAgentEnabled: (id, enabled) =>
    ipcRenderer.invoke('pet:setPluginAgentEnabled', id, enabled),
});
