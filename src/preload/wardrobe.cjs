const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('wardrobe',{
 list:()=>ipcRenderer.invoke('wardrobe:list'),
 wear:(id,sync)=>ipcRenderer.invoke('wardrobe:wear',id,sync)
})
