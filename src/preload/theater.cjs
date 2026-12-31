const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('stage',{
 list:()=>ipcRenderer.invoke('theater:list'),
 control:cmd=>ipcRenderer.invoke('theater:window',cmd)
})
