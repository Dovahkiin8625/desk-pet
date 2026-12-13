import { BrowserWindow, ipcMain } from 'electron';

// 只注册渲染层实际用得到的通道；托盘/右键菜单的行为由主进程直接执行，不走 IPC。
export function registerIpc({
  getSettings,
  getTheme,
  listThemes,
  saveSettings,
  listModels,
  switchModel,
  listOutfits,
  outfitClips,
  outfitInfo,
  outfitInfos,
  switchOutfit,
  importModel,
  deleteModel,
  confirmDispatchOff,
  onOpenSettings,
  onShowContextMenu,
  onOpenPanel,
  onClosePanel,
  onNestPetToggle,
  onNestPetState,
  onNestSceneMode,
  onNestClips,
  onOpenPluginWindow,
  onOpenGrowth,
  onOpenDebugConsole,
  onTap,
  onMoveBy,
  onDragStart,
  onDragEnd,
  onVisibleRect,
  onSetClickThrough,
  onRendererReady,
  onSpeechEnded,
  onModelSwitchResult,
  onModelError,
  onMotionsReported,
  onClipsReported,
  getAssistantState,
  saveAssistantPrefs,
  listAgentTools,
  getTtsStatus,
  setTtsApiKey,
  getLlmStatus,
  setLlmApiKey,
  onDroppedFile,
  getSystemState,
  recordHotkey,
  cancelHotkeyRecording,
  clearHotkey,
  listPlugins,
  readPluginSkill,
  setPluginEnabled,
  setPluginAgentEnabled,
  getPersonaName,
  getGrowthView,
  checkinGrowth,
  visitHouseGrowth,
  playGrowthMotion,
  setGrowthTheme,
  setGrowthAppearance,
  setGrowthWallpaper,
  setGrowthBadgePicks,
  setGrowthBackpackOrder,
  setGrowthTrashItem,
  setGrowthRestoreItem,
  setGrowthPurgeItem,
  addRecordToPlaylist,
  startTravelProvince,
  startTravelBlindBox,
  startTravelCancel,
  setTravelHome,
  getTravelHome,
  pickGrowthAvatar,
  deleteGrowthAvatar,
  pickGrowthWallpaper,
  deleteGrowthWallpaper,
  setDesktopWallpaper,
}) {
  ipcMain.handle('pet:getSettings', () => getSettings());
  // 当前的主题：刚打开的窗口靠它知道自己该用哪一套配色。
  ipcMain.handle('pet:theme', () => getTheme());
  // 有哪些主题可选：设置页的下拉框按这个填。
  ipcMain.handle('pet:themes', () => listThemes());
  ipcMain.handle('pet:saveSettings', (_e, patch) => saveSettings(patch));
  ipcMain.handle('pet:listModels', () => listModels());
  ipcMain.handle('pet:switchModel', (_e, modelId) => switchModel(modelId));
  // 当前形象有哪些服装、换上其中一套。
  ipcMain.handle('pet:listOutfits', () => listOutfits());
  // 某套服装实际有的动作：动作是模型级的一份模板，这里按服装目录里的文件过滤。
  ipcMain.handle('pet:outfitClips', (_e, outfitId) => outfitClips(outfitId));
  // 这套服装的素材在哪儿：服装包（mod）不在程序自己的资源目录里。
  ipcMain.handle('pet:outfitInfo', (_e, outfitId) => outfitInfo(outfitId));
  // 当前形象所有服装的素材位置。
  ipcMain.handle('pet:outfitInfos', () => outfitInfos());
  ipcMain.handle('pet:switchOutfit', (_e, outfitId) => switchOutfit(outfitId));
  // 导入 / 删除用户自己的 Live2D 模型。
  //
  // event 要透传给主进程：这两个动作会弹**原生**对话框，
  // 主进程据此校验发起方是不是设置窗口（渲染层不是可信边界）。
  ipcMain.handle('pet:importModel', (e) => importModel(e));
  ipcMain.handle('pet:deleteModel', (e, modelId) => deleteModel(e, modelId));
  // 切到「只聊天」前问一句：正在做的事会被停掉（原生确认框）。
  ipcMain.handle('pet:confirmDispatchOff', (e) => confirmDispatchOff(e));
  ipcMain.handle('pet:showContextMenu', () => onShowContextMenu());
  ipcMain.handle('pet:openSettings', () => onOpenSettings());
  // 双击 Miya → 弹出插件面板。
  ipcMain.handle('pet:openPanel', () => onOpenPanel());
  // 收起插件面板（小窝里点空白处就用它）。
  ipcMain.handle('pet:closePanel', () => onClosePanel?.());
  // Miya 进小窝 / 回桌面。
  ipcMain.handle('pet:nestPetToggle', () => onNestPetToggle?.());
  // 她现在在不在屋里。
  ipcMain.handle('pet:nestPetState', () => onNestPetState?.());
  // 小窝的场景换成了哪一种（视频场景里 Miya 不出现）。
  ipcMain.handle('pet:nestSceneMode', (_e, mode) => onNestSceneMode?.(mode));
  // 屋里那只 Miya 要用的动作片。
  ipcMain.handle('pet:nestClips', () => onNestClips?.());
  // 场景里的东西点了要开一个插件（唱片机 → 音乐播放器）。
  ipcMain.handle('pet:openPluginWindow', (_e, pluginId) => onOpenPluginWindow?.(String(pluginId || '')));
  // 打开「{人设名} 的小窝」窗口（成长页）。
  ipcMain.handle('pet:openGrowth', () => onOpenGrowth?.());
  // 打开调试控制台（调试模式开着时才有这个窗口）。
  ipcMain.handle('pet:openDebugConsole', () => onOpenDebugConsole?.());
  // Miya 被点了 → 主进程据此念一句台词。
  //
  // 单向通道：点 Miya 是最高频的交互，等回执只会拖慢反应。
  ipcMain.on('pet:tap', () => onTap?.());
  // 以下三个是**单向**通道（send 而非 invoke）：
  // 渲染层只是回报结果，主进程不需要回执；单向通道也不会产生
  // 「invoke 找不到处理器」的拒绝。
  ipcMain.on('pet:rendererReady', () => onRendererReady());
  // 语音播完了：主进程在等这个信号（「先应一声」要等应答念完）。
  ipcMain.on('pet:speechEnded', (_e, id) => onSpeechEnded?.(id));
  ipcMain.on('pet:modelSwitchResult', (_e, result) => onModelSwitchResult(result));
  ipcMain.on('pet:modelError', (_e, info) => onModelError(info));
  // 渲染层上报当前形象有哪些动作：主进程用它建右键菜单的「动作」子菜单。
  // 载荷会在主进程侧再校验一遍（sanitizeMotions）——渲染层不是可信边界。
  ipcMain.on('pet:motions', (_e, list) => onMotionsReported?.(list));
  ipcMain.on('pet:clips', (_e, list) => onClipsReported?.(list));
  // 增量位移：主进程负责累加、夹紧到可见区域并持久化位置。
  // 渲染层只负责把「这一段拖了多远」递过来，绝不传绝对坐标。
  ipcMain.handle('pet:moveWindowBy', (_e, delta) => {
    if (!delta) return;
    onMoveBy(Number(delta.dx) || 0, Number(delta.dy) || 0);
  });
  // 新一次拖拽开始：主进程清掉期望位置，让下一次增量从窗口的真实位置重新起算。
  ipcMain.handle('pet:dragStart', () => {
    onDragStart();
  });
  // 拖拽结束同样清掉累加器：即使 dragStart 信号在某次丢失，
  // 下一次拖拽也不会累加到上一次拖拽的未夹紧位置上。
  ipcMain.handle('pet:dragEnd', () => {
    onDragEnd();
  });
  // 渲染层量出的可见矩形（Miya 本体在窗口里的哪一块）。
  // 单向通道：主进程收下就行，不需要回执。
  ipcMain.on('pet:visibleRect', (_e, rect) => {
    onVisibleRect?.(rect);
  });
  // 「透明处不吃鼠标」：渲染层按光标位置告诉主进程要不要让开点击。
  ipcMain.handle('pet:setClickThrough', (_e, payload) => {
    onSetClickThrough?.(Boolean(payload?.enabled));
  });

  // —— 桌面助理 ——
  // 助理状态：设置窗口用它显示与修改偏好（待办/提醒在插件面板里管）。
  ipcMain.handle('pet:getAssistantState', () => getAssistantState());
  ipcMain.handle('pet:saveAssistantPrefs', (_e, patch) => saveAssistantPrefs(patch));
  // 工具清单：设置窗口用它列出「可以永久放行」的工具。
  ipcMain.handle('pet:listAgentTools', () => listAgentTools());
  // 语音状态：只回掩码，**绝不回明文 key**。
  ipcMain.handle('pet:getTtsStatus', () => getTtsStatus());
  ipcMain.handle('pet:setTtsApiKey', (_e, key) => setTtsApiKey(key));
  // 对话（LLM）的 key 状态：同样只回掩码。
  ipcMain.handle('pet:getLlmStatus', () => getLlmStatus());
  ipcMain.handle('pet:setLlmApiKey', (_e, key) => setLlmApiKey(key));
  // 渲染层报告拖放上来的文件路径（路径本身由渲染层用 webUtils 取）。
  ipcMain.on('pet:droppedFile', (_e, filePath) => onDroppedFile(filePath));

  // —— 系统级开关（第六部分）——
  // 设置窗口要读当前状态（勾选框、快捷键、停靠边）。
  ipcMain.handle('pet:getSystemState', () => getSystemState());
  // 开始/取消录制快捷键。真正的按键捕获在主进程（before-input-event）。
  // slot 指明是**哪一个**快捷键（见 shared/hotkeys.js 的槽位清单）。
  ipcMain.handle('pet:recordHotkey', (_e, slot) => recordHotkey(slot));
  ipcMain.handle('pet:cancelHotkeyRecording', () => cancelHotkeyRecording());
  // 清除一个快捷键（= 不设它）：注销要由主进程做，
  // 渲染层只负责把用户的意思递过来。
  ipcMain.handle('pet:clearHotkey', (_e, slot) => clearHotkey(slot));

  // 人设名：所有窗口用来显示「它」的名字。
  // 换名之后主进程会另行广播 pet:personaName（见 index.js 的 broadcastPersonaName）。
  ipcMain.handle('pet:personaName', () => getPersonaName());
  // —— 成长 ——
  // 成长页的第一份数据与签到。
  ipcMain.handle('pet:growthView', () => getGrowthView?.());
  ipcMain.handle('pet:growthCheckin', () => checkinGrowth?.());
  // 成长页打开了「家」页：好感度加一点。
  ipcMain.handle('pet:growthVisitHouse', () => visitHouseGrowth?.());
  // 成长页的「收藏」点了某个已解锁的动作：让它播出来。
  ipcMain.handle('pet:growthPlayMotion', (_e, payload) => playGrowthMotion?.(payload));
  // 成长页的「收藏」点了某个已解锁的主题：切过去。
  ipcMain.handle('pet:growthSetTheme', (_e, id) => setGrowthTheme?.(id));
  // 成长页的「形象」：换头像 / 头像框。等级不够主进程不接。
  ipcMain.handle('pet:growthSetAppearance', (_e, payload) =>
    setGrowthAppearance?.(payload?.kind, payload?.id),
  );
  // 成长页「藏品 → 壁纸」：换小窝的壁纸。
  ipcMain.handle('pet:growthSetWallpaper', (_e, id) => setGrowthWallpaper?.(id));
  // 成长页「徽章」里点选的展示名单：给的是完整名单，顺序即点的先后。
  ipcMain.handle('pet:growthSetBadgePicks', (_e, ids) => setGrowthBadgePicks?.(ids));

  // 成长页「背包」里玩家自己排的顺序。
  ipcMain.handle('pet:growthSetBackpackOrder', (_e, keys) => setGrowthBackpackOrder?.(keys));
  // 成长页「背包」里的垃圾桶：丢进去、拿回来、彻底丢弃。
  ipcMain.handle('pet:growthTrashItem', (_e, key) => setGrowthTrashItem?.(key));
  ipcMain.handle('pet:growthRestoreItem', (_e, key) => setGrowthRestoreItem?.(key));
  ipcMain.handle('pet:growthPurgeItem', (_e, key) => setGrowthPurgeItem?.(key));
  // 背包里的唱片加进音乐播放器的歌单。
  ipcMain.handle('pet:growthAddRecordToPlaylist', (_e, key) => addRecordToPlaylist?.(key));
  // 成长页「旅游」里点了省份：随机解锁那个省的一个地方，待多久看离家多远。
  ipcMain.handle('pet:travelStartProvince', (_e, province) => startTravelProvince?.(province));
  // 成长页「旅游」里点了盲盒：随机一个省，随机解锁那里的一个地方。
  ipcMain.handle('pet:travelStartBlindBox', () => startTravelBlindBox?.());
  // 成长页「旅游」里中途结束：提前回家，路上拍的照与说过的话仍留着。
  ipcMain.handle('pet:travelCancel', () => startTravelCancel?.());
  // 成长页「旅游」里设置家：自动定位，或者手动写个地名。
  ipcMain.handle('pet:travelSetHome', (_e, payload) => setTravelHome?.(payload));
  // 设置页「系统 → 位置」里读当前记着的家。
  ipcMain.handle('pet:travelGetHome', () => getTravelHome?.());
  // 把当前壁纸 / 家的场景设为系统桌面壁纸。传的是 app:// 路径名（如 /assets/...）。
  ipcMain.handle(
    'pet:setDesktopWallpaper',
    (_e, imageUrlPath) => setDesktopWallpaper?.(imageUrlPath) ?? Promise.reject(new Error('桌面壁纸不可用')),
  );
  // 成长页「形象」里那个加号：挑一张本地图片当头像。
  ipcMain.handle('pet:growthPickAvatar', () => pickGrowthAvatar?.());
  // 成长页里删掉一张上传的头像。
  ipcMain.handle('pet:growthDeleteAvatar', (_e, id) => deleteGrowthAvatar?.(id));
  // 成长页「形象 → 壁纸」里那个加号：挑一张本地图片当壁纸。
  ipcMain.handle('pet:growthPickWallpaper', () => pickGrowthWallpaper?.());
  // 成长页里删掉一张上传的壁纸。
  ipcMain.handle('pet:growthDeleteWallpaper', (_e, id) => deleteGrowthWallpaper?.(id));
  // 关掉自己这一扇窗：无边框窗口没有系统的 ✕。
  ipcMain.handle('pet:closeWindow', (event) => {
    const target = BrowserWindow.fromWebContents(event.sender);
    if (!target) return false;
    target.close();
    return true;
  });
  // —— 插件 ——
  // 设置窗口的「插件」分区用它列出插件、开关插件。
  // 插件的启用状态存在 userData/plugins.json，宿主负责落盘。
  ipcMain.handle('pet:listPlugins', () => listPlugins());
  ipcMain.handle('pet:readPluginSkill', (_e, id) => readPluginSkill?.(id));
  ipcMain.handle('pet:setPluginEnabled', (_e, id, enabled) => setPluginEnabled(id, enabled));
  // 这个插件接不接给 agent（它的工具与技能挂不挂进 agent 的表）。
  ipcMain.handle('pet:setPluginAgentEnabled', (_e, id, enabled) => setPluginAgentEnabled(id, enabled));
}
