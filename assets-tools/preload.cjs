const { contextBridge, ipcRenderer } = require('electron');

// 工具页面能用的那部分接口：全是主进程里的具体动作，没有文件系统直连。
contextBridge.exposeInMainWorld('tool', {
  state: () => ipcRenderer.invoke('tool:state'),

  saveModel: (model) => ipcRenderer.invoke('tool:saveModel', model),
  upsertOutfit: (outfit) => ipcRenderer.invoke('tool:upsertOutfit', outfit),
  removeOutfit: (id) => ipcRenderer.invoke('tool:removeOutfit', id),
  createOutfit: (options) => ipcRenderer.invoke('tool:createOutfit', options),

  updateClip: (id, patch) => ipcRenderer.invoke('tool:updateClip', { id, patch }),
  addClip: (clip) => ipcRenderer.invoke('tool:addClip', clip),
  removeClip: (id) => ipcRenderer.invoke('tool:removeClip', id),
  setClipCategory: (id, category) => ipcRenderer.invoke('tool:setClipCategory', { id, category }),
  addCategory: (name) => ipcRenderer.invoke('tool:addCategory', name),
  removeCategory: (name) => ipcRenderer.invoke('tool:removeCategory', name),

  saveAction: (id, action, sound, snapshot) =>
    ipcRenderer.invoke('tool:saveAction', { id, action, sound, snapshot }),
  saveTemplate: (kind, template) => ipcRenderer.invoke('tool:saveTemplate', { kind, template }),
  savePrompts: (prompts) => ipcRenderer.invoke('tool:savePrompts', prompts),
  actionPrompt: (payload) => ipcRenderer.invoke('tool:actionPrompt', payload),
  actionVersions: (id) => ipcRenderer.invoke('tool:actionVersions', id),
  viewActionVersion: (payload) => ipcRenderer.invoke('tool:viewActionVersion', payload),
  restoreActionVersion: (payload) => ipcRenderer.invoke('tool:restoreActionVersion', payload),
  deleteActionVersion: (payload) => ipcRenderer.invoke('tool:deleteActionVersion', payload),

  addCandidate: (candidate) => ipcRenderer.invoke('tool:addCandidate', candidate),
  updateCandidate: (id, patch) => ipcRenderer.invoke('tool:updateCandidate', { id, patch }),
  removeCandidate: (id) => ipcRenderer.invoke('tool:removeCandidate', id),
  candidateRecords: (id) => ipcRenderer.invoke('tool:candidateRecords', id),
  deleteCandidateRecord: (payload) => ipcRenderer.invoke('tool:deleteCandidateRecord', payload),
  candidatePrompt: (candidate, lang) => ipcRenderer.invoke('tool:candidatePrompt', { candidate, lang }),
  candidateVersions: (id) => ipcRenderer.invoke('tool:candidateVersions', id),
  viewCandidateVersion: (payload) => ipcRenderer.invoke('tool:viewCandidateVersion', payload),
  restoreCandidateVersion: (payload) => ipcRenderer.invoke('tool:restoreCandidateVersion', payload),
  deleteCandidateVersion: (payload) => ipcRenderer.invoke('tool:deleteCandidateVersion', payload),

  generateCandidates: (ids) => ipcRenderer.invoke('tool:generateCandidates', { ids }),

  applyCandidate: (payload) => ipcRenderer.invoke('tool:applyCandidate', payload),
  clipRecords: (payload) => ipcRenderer.invoke('tool:clipRecords', payload),
  deleteClipRecord: (payload) => ipcRenderer.invoke('tool:deleteClipRecord', payload),
  generateClipOne: (payload) => ipcRenderer.invoke('tool:generateClipOne', payload),
  generateClips: (payload) => ipcRenderer.invoke('tool:generateClips', payload),
  generateClipAllOutfits: (payload) => ipcRenderer.invoke('tool:generateClipAllOutfits', payload),
  clipPrompt: (payload) => ipcRenderer.invoke('tool:clipPrompt', payload),
  clipSeed: (payload) => ipcRenderer.invoke('tool:clipSeed', payload),
  applyClipRecord: (payload) => ipcRenderer.invoke('tool:applyClipRecord', payload),
  outfitRawIndex: (payload) => ipcRenderer.invoke('tool:outfitRawIndex', payload),
  applyClips: (payload) => ipcRenderer.invoke('tool:applyClips', payload),
  previewUrl: (file) => ipcRenderer.invoke('tool:previewUrl', file),

  // 任务进度：出图出片是慢活，界面上要看得见。
  onJob: (cb) => {
    ipcRenderer.on('job:update', (_e, event) => cb(event));
  },

  // 任务管理：列任务、取消一个、清掉完事的。
  jobs: () => ipcRenderer.invoke('tool:jobs'),
  cancelJob: (id) => ipcRenderer.invoke('tool:cancelJob', id),
  cancelAllJobs: () => ipcRenderer.invoke('tool:cancelAllJobs'),
  clearJobs: () => ipcRenderer.invoke('tool:clearJobs'),

  // 主进程那边的一句话，送到日志页签。
  onLog: (cb) => {
    ipcRenderer.on('tool:log', (_e, entry) => cb(entry));
  },

  // 主题：跟 Miya 本体共用一套。
  themes: () => ipcRenderer.invoke('tool:themes'),

  // 关窗：渲染层问过「还有没保存的吗」，点了确定才让关。
  onBeforeClose: (cb) => {
    ipcRenderer.on('tool:beforeClose', () => cb());
  },
  allowClose: () => ipcRenderer.invoke('tool:allowClose'),
});
