import { BrowserWindow, screen, ipcMain } from 'electron';
import { join } from 'node:path';
import { appUrl } from './protocol.js';
import { appIconPath } from './appIcon.js';

// 岛上直接渲染服装素材。首帧就绪后才隐藏桌宠，退出或最小化还原原有可见性。
export function createGrowthWindowController({
  rootDir, getPetWindow, getPersonaName, getBackgroundColor, wardrobe, decor, chat, speakIsland, environment, onReady,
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
  // 只接受面板实际提交过的原文。岛内页面负责补充场景或直接处理导航。
  const submissions = new Map();
  let nextSubmission = 0;
  ipcMain.handle('island:chat', async (event, id, context) => {
    if (!isOpen() || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) return;
    const submission = submissions.get(id);
    submissions.delete(id);
    if (!submission) return;
    const { text, destination } = submission;
    const scene = String(context || '').replace(/[^一-龥、 ·]/g, '').slice(0, 80);
    const reply = context === null && destination
      ? { ok: true, message: '走吧，我们一起去' + destination + '！' }
      : await chat(text.trim(), '你和用户正在栖风岛上。当前场景：' + scene);
    if (reply?.ok && reply.message && id === nextSubmission && isOpen() && event.sender === win.webContents) {
      speakIsland?.(reply.message);
    }
    return { ok: !!reply?.ok, message: reply?.message || '暂时没收到回复，请稍后重试' };
  });
  let mood=0;
  ipcMain.on('island:mood',(event,value)=>{
    if(event.sender!==getPetWindow()?.webContents||!Number.isFinite(value))return;
    mood=Math.max(-100,Math.min(100,value));
    if(isOpen()&&ready)win.webContents.send('island:mood',mood);
  });
  ipcMain.handle('island:environment', event =>
    isOpen() && event.sender === win.webContents ? environment() : null);
  ipcMain.handle('island:wardrobe', event=>isOpen() && event.sender===win.webContents ? wardrobe() : []);
  ipcMain.handle('island:decor', event=>isOpen() && event.sender===win.webContents ? decor() : []);
  ipcMain.handle('island:window',(event,action)=>{
    if(!isOpen() || event.sender!==win.webContents)return;
    if(action==='ready'){ ready=true; win.webContents.send('island:mood',mood); onReady?.(); enter(); }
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
    win.on('closed',()=>{submissions.clear();ready=false;leave();win=null;});
    void win.loadURL(appUrl('/src/renderer/growth/index.html'));
  }
  return {
    open,isOpen,close(){if(isOpen())win.close();},
    submitChat(text) {
      if (!ready || !isOpen() || win.isMinimized()) return;
      const id = ++nextSubmission;
      if (submissions.size >= 32) submissions.delete(submissions.keys().next().value);
      const destinations=['庭院','客厅','樱花树','沙滩','码头','厨房','书房','卧室','池塘','菜园','山顶','花房','秋千'];
      const trip=text.match(/^(?:我们|咱们|一起|带我|走|Miya|，|\s)*(?:去|到)(庭院|客厅|樱花树|沙滩|码头|厨房|书房|卧室|池塘|菜园|山顶|花房|秋千)(?:看日落|看海|吧|走走|玩|散步|[。！!])*$/i);
      const destination = trip?.[1];
      submissions.set(id, { text, destination });
      win.webContents.send('island:submit', id, destinations.indexOf(destination));
    },
    isInside:()=>ready && isOpen() && !win.isMinimized(),
    send(view){if(isOpen()&&view)win.webContents.send('pet:growthData',view);},
    refreshBackground(){if(isOpen())win.setBackgroundColor(getBackgroundColor?.()||'#fff');},
    get window(){return win;},
  };
}
