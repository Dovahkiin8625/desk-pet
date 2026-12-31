import {BrowserWindow,ipcMain,screen} from 'electron'
import {join} from 'node:path'
import {appUrl} from './protocol.js'

export function createTheater(root,library,island){
 let win,normal,mini=false
 const notify=()=>island()?.webContents.send('theater:active',!!win&&win.isVisible()&&!win.isMinimized())
 const owns=e=>win&&e.sender===win.webContents&&e.senderFrame===win.webContents.mainFrame
 function open(){
  if(win){if(win.isMinimized())win.restore();win.show();win.focus();return}
  win=new BrowserWindow({width:1040,height:690,minWidth:270,minHeight:360,frame:false,transparent:true,show:false,
   webPreferences:{preload:join(root,'src/preload/theater.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.once('ready-to-show',()=>win?.show())
  for(const event of ['show','hide','minimize','restore'])win.on(event,notify)
  win.on('closed',()=>{win=null;mini=false;normal=null;notify()})
  win.loadURL(appUrl('/src/renderer/theater/index.html'))
 }
 ipcMain.handle('theater:open',e=>{if(e.sender===island()?.webContents&&e.senderFrame===e.sender.mainFrame)open()})
 ipcMain.handle('theater:back',e=>{
  if(win&&e.sender===island()?.webContents){
   if(win.isMinimized())return
   win.minimize()
  }
 })
 ipcMain.handle('theater:list',e=>owns(e)?library():[])
 ipcMain.handle('theater:window',(e,cmd)=>{
  if(!owns(e))return
  if(cmd==='close')return win.close()
  if(cmd==='minimize')return win.minimize()
  if(cmd==='mini'&&!win.isFullScreen()){
   mini=!mini
   if(mini){
    normal=win.getBounds()
    const a=screen.getDisplayMatching(normal).workArea
    win.setBounds({x:a.x+a.width-344,y:a.y+a.height-490,width:320,height:466})
   }else win.setBounds(normal)
   win.setAlwaysOnTop(mini)
  }
  return mini
 })
 return {open,notify}
}
