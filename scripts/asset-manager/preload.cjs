const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('am', {
  catalog: () => ipcRenderer.invoke('am:catalog'),
  list: (categoryId) => ipcRenderer.invoke('am:list', categoryId),
  usage: () => ipcRenderer.invoke('am:usage'),
  audit: () => ipcRenderer.invoke('am:audit'),
  apply: (categoryId, rels) => ipcRenderer.invoke('am:apply', categoryId, rels),
  revert: (categoryId, rels) => ipcRenderer.invoke('am:revert', categoryId, rels),
  upload: (categoryId, files) => ipcRenderer.invoke('am:upload', categoryId, files),
  rename: (categoryId, rel, name) => ipcRenderer.invoke('am:rename', categoryId, rel, name),
  replace: (categoryId, rel, data) => ipcRenderer.invoke('am:replace', categoryId, rel, data),
  remove: (categoryId, rels, withOutput) => ipcRenderer.invoke('am:remove', categoryId, rels, withOutput),
  manifestConfig: (categoryId) => ipcRenderer.invoke('am:manifestConfig', categoryId),
  entryDraft: (categoryId, rel) => ipcRenderer.invoke('am:entryDraft', categoryId, rel),
  saveManifestConfig: (categoryId, data) => ipcRenderer.invoke('am:saveManifestConfig', categoryId, data),
  openPath: (path) => ipcRenderer.invoke('am:openPath', path),
  reveal: (path) => ipcRenderer.invoke('am:reveal', path),
  pickFiles: () => ipcRenderer.invoke('am:pickFiles'),
  window: (action) => ipcRenderer.invoke('am:window', action),
});
