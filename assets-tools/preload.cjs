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

  saveAction: (id, action, sound) => ipcRenderer.invoke('tool:saveAction', { id, action, sound }),
  saveTemplate: (kind, template) => ipcRenderer.invoke('tool:saveTemplate', { kind, template }),
  savePrompts: (prompts) => ipcRenderer.invoke('tool:savePrompts', prompts),
  promptVersions: () => ipcRenderer.invoke('tool:promptVersions'),
  viewPromptVersion: (id) => ipcRenderer.invoke('tool:viewPromptVersion', id),
  restorePromptVersion: (id) => ipcRenderer.invoke('tool:restorePromptVersion', id),
  deletePromptVersion: (id) => ipcRenderer.invoke('tool:deletePromptVersion', id),

  addCandidate: (candidate) => ipcRenderer.invoke('tool:addCandidate', candidate),
  updateCandidate: (id, patch) => ipcRenderer.invoke('tool:updateCandidate', { id, patch }),
  removeCandidate: (id) => ipcRenderer.invoke('tool:removeCandidate', id),
  candidateRecords: (id) => ipcRenderer.invoke('tool:candidateRecords', id),
  deleteCandidateRecord: (payload) => ipcRenderer.invoke('tool:deleteCandidateRecord', payload),
  candidatePrompt: (candidate, lang) => ipcRenderer.invoke('tool:candidatePrompt', { candidate, lang }),
  updateNegatives: (payload) => ipcRenderer.invoke('tool:updateNegatives', payload),
  candidateVersions: (id) => ipcRenderer.invoke('tool:candidateVersions', id),
  viewCandidateVersion: (payload) => ipcRenderer.invoke('tool:viewCandidateVersion', payload),
  restoreCandidateVersion: (payload) => ipcRenderer.invoke('tool:restoreCandidateVersion', payload),
  deleteCandidateVersion: (payload) => ipcRenderer.invoke('tool:deleteCandidateVersion', payload),

  generateCandidates: (ids, lang) => ipcRenderer.invoke('tool:generateCandidates', { ids, lang }),

  applyCandidate: (payload) => ipcRenderer.invoke('tool:applyCandidate', payload),
  clipRecords: (payload) => ipcRenderer.invoke('tool:clipRecords', payload),
  deleteClipRecord: (payload) => ipcRenderer.invoke('tool:deleteClipRecord', payload),
  generateClipOne: (payload) => ipcRenderer.invoke('tool:generateClipOne', payload),
  clipPrompt: (payload) => ipcRenderer.invoke('tool:clipPrompt', payload),
  applyClipOne: (payload) => ipcRenderer.invoke('tool:applyClipOne', payload),
  previewUrl: (file) => ipcRenderer.invoke('tool:previewUrl', file),

  // 任务进度：出图出片是慢活，界面上要看得见。
  onJob: (cb) => {
    ipcRenderer.on('job:update', (_e, event) => cb(event));
  },
});
