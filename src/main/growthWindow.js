import { BrowserWindow, screen, ipcMain } from 'electron';
import { join } from 'node:path';
import { appUrl } from './protocol.js';
import { appIconPath } from './appIcon.js';

// 岛上直接渲染服装素材。首帧就绪后才隐藏桌宠，退出或最小化还原原有可见性。
export function createGrowthWindowController({
  rootDir, getPetWindow, getPersonaName, getBackgroundColor, wardrobe, chat, shareMeal, environment, onReady,
}) {
  let win, ready=false, hiddenPet;
  const isOpen = () => !!win && !win.isDestroyed();
  function enter(){
    if(!ready || !isOpen() || win.isMinimized())return;
    const pet=getPetWindow();
    if(pet && !pet.isDestroyed() && pet.isVisible()){
      hiddenPet=pet;
      pet.hide();
    }
  }
  function leave(){
    if(hiddenPet && !hiddenPet.isDestroyed())hiddenPet.showInactive();
    hiddenPet=null;
  }
  ipcMain.handle('island:meal', event => isOpen() && event.sender === win.webContents ? shareMeal() : 0);
  ipcMain.handle('island:chat', async (event, text, context) => {
    if (!isOpen() || event.sender !== win.webContents || typeof text !== 'string' || !text.trim()) return;
    const scene = String(context || '').replace(/[^一-龥、 ·]/g, '').slice(0, 80);
    const reply = await chat(text.trim(), '你和用户正在栖风岛上。当前场景：' + scene);
    return { ok: !!reply?.ok, message: reply?.message || '暂时没收到回复，请稍后重试' };
  });
  ipcMain.handle('island:environment', event =>
    isOpen() && event.sender === win.webContents ? environment() : null);
  ipcMain.handle('island:wardrobe', event=>isOpen() && event.sender===win.webContents ? wardrobe() : []);
  ipcMain.handle('island:window',(event,action)=>{
    if(!isOpen() || event.sender!==win.webContents)return;
    if(action==='ready'){ ready=true; onReady?.(); enter(); }
    if(action==='minimize')win.minimize();
    if(action==='maximize')win.isMaximized()?win.unmaximize():win.maximize();
  });
  function open(){
    if(isOpen()){
      if(win.isMinimized())win.restore();
      win.show();win.focus();return;
    }
    const pet=getPetWindow();
    const {workArea:a}=pet && !pet.isDestroyed()?screen.getDisplayMatching(pet.getBounds()):screen.getPrimaryDisplay();
    const width=Math.min(1360,Math.round(a.width*.91)),height=Math.min(850,Math.round(a.height*.91));
    win=new BrowserWindow({
      width,height,minWidth:720,minHeight:510,
      x:Math.round(a.x+(a.width-width)/2),y:Math.round(a.y+(a.height-height)/2),
      title:(getPersonaName?.()||'Miya')+' 的小岛',
      frame:false,autoHideMenuBar:true,show:false,icon:appIconPath(rootDir),
      backgroundColor:getBackgroundColor?.()||'#e9f5ef',
      webPreferences:{preload:join(rootDir,'src','preload','index.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true},
    });
    win.once('ready-to-show',()=>{if(isOpen())win.show();});
    win.on('minimize',leave);
    win.on('restore',enter);
    win.webContents.on('render-process-gone',()=>{ready=false;leave();});
    win.webContents.on('did-start-navigation',(_event,_url,inPlace,mainFrame)=>{
      if(mainFrame&&!inPlace){ready=false;leave();}
    });
    win.on('closed',()=>{ready=false;leave();win=null;});
    void win.loadURL(appUrl('/src/renderer/growth/index.html'));
  }
  return {
    open,isOpen,close(){if(isOpen())win.close();},
    isInside:()=>ready && isOpen() && !win.isMinimized(),
    send(view){if(isOpen()&&view)win.webContents.send('pet:growthData',view);},
    refreshBackground(){if(isOpen())win.setBackgroundColor(getBackgroundColor?.()||'#fff');},
    get window(){return win;},
  };
}
