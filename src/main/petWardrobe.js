import {app,BrowserWindow,ipcMain} from 'electron'
import {join} from 'node:path'
import {appUrl} from './protocol.js'
import {readJson,writeJson} from './store.js'

const file='miya-island-look.json'
const slots=['top','bottom','full']
const same=(a,b)=>slots.every(k=>(a[k]||'')===(b[k]||''))
const allowed=o=>o.unlocked||o.equipped
function valid(look){
 return look?.avatar==='miya'&&look.version===1&&look.values&&typeof look.values==='object'&&!Array.isArray(look.values)&&
  Object.entries(look.values).length<1024&&Object.entries(look.values).every(([key,v])=>
   /^[a-zA-Z0-9_-]{1,64}$/.test(key)&&!['__proto__','constructor','prototype'].includes(key)&&
   (typeof v==='boolean'||Number.isFinite(v)||typeof v==='string'&&v.length<96))
}

export function createPetWardrobe({rootDir,inventory,wear,island,enabled}){
 const dir=app.getPath('userData')
 let window=null,chain=Promise.resolve()
 const owns=(e,w)=>w&&!w.isDestroyed()&&e.sender===w.webContents&&e.senderFrame===w.webContents.mainFrame
 function serial(job){
  const run=chain.then(job)
  chain=run.catch(()=>{})
  return run.catch(error=>({ok:false,error:error.message}))
 }
 function unlocked(look,list){
  return valid(look)&&slots.every(k=>{
   if(!look.values[k])return true
   const items=list.filter(o=>o.runtime3d?.values[k]===look.values[k])
   return !items.length||items.some(allowed)
  })
 }
 async function read(list,legacy){
  const saved=await readJson(dir,file,null)
  if(unlocked(saved,list))return saved
  const initial=list.find(o=>o.equipped&&o.ready)||list.find(o=>o.ready&&allowed(o))
  const look=unlocked(legacy,list)?legacy:initial?.runtime3d||{avatar:'miya',version:1,values:{full:'starDress'}}
  await writeJson(dir,file,look)
  return look
 }
 async function save(list,look,id,previous){
  if(!unlocked(look,list))throw Error('形象数据无效或包含未解锁的服装')
  const item=id&&list.find(o=>o.id===id)
  if(id&&(!item?.runtime3d||!allowed(item)||!same(look.values,item.runtime3d.values)))throw Error('没有可同步的同款服装')
  await writeJson(dir,file,look)
  try{
   if(item&&!item.equipped){
    const reply=await wear(id)
    if(!reply?.ok||reply.outfitId!==id)throw Error(reply?.error||'桌宠换装失败')
   }
  }catch(e){await writeJson(dir,file,previous);throw e}
  return {ok:true}
 }
 ipcMain.handle('miya:look',(e,legacy)=>owns(e,island())?serial(async()=>read(await inventory(),legacy)):null)
 ipcMain.handle('miya:save-look',(e,look,id)=>owns(e,island())?serial(async()=>{
  const list=await inventory()
  return save(list,look,id,await read(list))
 }):null)
 ipcMain.handle('wardrobe:list',e=>owns(e,window)&&enabled()?inventory():[])
 ipcMain.handle('wardrobe:wear',(e,id,sync)=>owns(e,window)&&enabled()?serial(async()=>{
  const list=await inventory(),item=list.find(o=>o.id===id)
  if(!item||!allowed(item))throw Error('服装未解锁')
  const previous=await read(list)
  if(!sync)return item.equipped?{ok:true}:wear(id)
  if(!item.ready)throw Error('这套服装没有小岛同款')
  const look={...previous,values:{...previous.values,top:'',bottom:'',full:'',...item.runtime3d.values}}
  const result=await save(list,look,id,previous)
  const host=island()
  if(host&&!host.isDestroyed())host.webContents.send('miya:look-updated',look)
  return result
 }):null)
 return function open(){
  if(!enabled())return
  if(window&&!window.isDestroyed()){
   if(window.isMinimized())window.restore()
   window.show();window.focus();return
  }
  const w=window=new BrowserWindow({width:428,height:582,minWidth:360,minHeight:440,show:false,
   autoHideMenuBar:true,title:'Miya 的桌宠衣柜',backgroundColor:'#faf8f5',maximizable:false,
   webPreferences:{preload:join(rootDir,'src/preload/wardrobe.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
  w.setMenu(null)
  w.once('ready-to-show',()=>{if(!w.isDestroyed())w.show()})
  w.once('closed',()=>{if(window===w)window=null})
  void w.loadURL(appUrl('/src/renderer/wardrobe/index.html'))
 }
}
