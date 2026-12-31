import test from 'node:test';
import assert from 'node:assert/strict';
import {miyaOutfit} from '../../src/shared/miyaOutfits.js';
import {normalizeOutfit} from '../../src/shared/outfits.js';
import {sanitizeSettings} from '../../src/main/settings.js';

test('旧存档保留桌宠 outfitId 并忽略已停用的桌面 3D 设置',()=>{
 const old=sanitizeSettings({outfitId:'winter_knit'});
 assert.equal(old.desktop3d,undefined);
 assert.equal(old.outfitId,'winter_knit');
 assert.equal(sanitizeSettings({...old,desktop3d:true}).desktop3d,undefined);
 assert.equal(sanitizeSettings({...old,desktop3d:'true'}).desktop3d,undefined);
});
test('同一套服装只匹配 Miya 自己的资源',()=>{
 const suits=['ivory_sweater','winter_knit','bunny_hoodie','lace_stockings_set','bathrobe_kimono','gothic_lolita','resort_summer'];
 for(const id of suits){
  const one=miyaOutfit('miya',id);
  assert.equal(one.avatar,'miya');
  one.values.top='changed';
  assert.notEqual(miyaOutfit('miya',id).values.top,'changed');
  assert.equal(miyaOutfit('other',id),null);
 }
 assert.equal(miyaOutfit('miya','unknown'),null);
 assert.equal(miyaOutfit('miya','winter_knit',false),null);
});
test('服装配置只引用已知整套预设，不能更改身体或指定资源路径',()=>{
 const o=normalizeOutfit({runtime3d:{top:'knit',bottom:'shorts',height:1}},{id:'example'});
 assert.deepEqual(miyaOutfit('miya',o.id,o.runtime3d).values,{top:'knit',bottom:'shorts'});
 assert.equal(miyaOutfit('miya','example',{full:'../../evil'}),null);
});

test('桌宠衣柜通过右键命令独立打开',async()=>{
 const {menuTemplate}=await import('../../src/main/menuTemplate.js')
 let count=0
 const menu=menuTemplate({openPetWardrobe:()=>count++,listMotions:()=>[]})
 menu.find(i=>i.id==='pet-wardrobe').click()
 assert.equal(count,1)
 assert.ok(!menuTemplate({listMotions:()=>[]}).some(i=>i.id==='pet-wardrobe'))
})
test('平地行走和跑步在工厂的一个动作周期内各前进一整步幅',async()=>{
 const {readFileSync}=await import('node:fs')
 const {runInNewContext}=await import('node:vm')
 const read=file=>readFileSync(new URL('../../'+file,import.meta.url),'utf8')
 const clips=JSON.parse(read('src/renderer/miya3d/motions.json'))
 const T=await import('three')
 const phases=[]
 const actor={select(){},runDuration:clips.run.duration,pose(dt,moving,run,heading,p){phases.push(p)}}
 const make=runInNewContext(read('scripts/island/miya-rig.js')+'\nbuildResident',{
  T,V:()=>new T.Vector3(),scene:new T.Scene(),resident3D:()=>actor,initialLook:{},miya:{angle:0},
  shadeSpot:()=>({position:{},material:{}}),gaitContacts:()=>({update(){},feet:[new T.Vector3(),new T.Vector3()]}),
  exp:Math.exp,max:Math.max,abs:Math.abs,floor:Math.floor,walkFloor:()=>0,mix:(a,b,t)=>a+(b-a)*t,
  smooth:(a,b,v)=>Math.min(1,Math.max(0,(v-a)/(b-a)))
 })
 for(const [key,speed] of [['run',3.35],['walk',1.28]]){
  const rig=make(),dt=clips[key].duration/60,d=speed*dt
  for(let i=0;i<120;i++)rig.pose(dt,d,0,d)
  let cycle=0
  for(let i=phases.length-60;i<phases.length;i++)cycle+=(phases[i]-phases[i-1]+1)%1
  assert.ok(Math.abs(cycle-1)<1e-5)
 }
})
