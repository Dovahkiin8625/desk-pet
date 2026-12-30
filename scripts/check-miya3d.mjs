import {openIslandActivity} from '../test/e2e/helpers/island.js'
import { _electron as electron,expect } from '@playwright/test'
import { mkdtemp,rm,writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { seedGrowth } from '../test/e2e/helpers/growth.js'
const data=await mkdtemp(join(tmpdir(),'miya3d-'))
let app
const errors=[]
function watch(p){
 p.on('pageerror',e=>{if(!e.message.includes('Could not find Cubism 4 runtime'))errors.push(e.message);console.log('ERROR',e.message.slice(0,360))})
 p.on('console',m=>{if(m.type()==='error'){console.log('console',m.text().slice(-390));if(/miya desktop|miya island|Shader Error/.test(m.text()))errors.push(m.text().slice(-200))}})
 p.on('response',r=>{if(r.status()>=400&&r.url().includes('miya3d'))console.log('resource',r.url(),r.status())})
}
try{
 await seedGrowth(data,{exp:process.argv.includes('--locked')?0:50000000})
 await writeFile(join(data,'assistant.json'),JSON.stringify({greeting:{enabled:false},tts:{enabled:false},llm:{enabled:false}}))
 app=await electron.launch({args:[process.cwd()],env:{...process.env,DESK_PET_USER_DATA:data,DESK_PET_E2E:'1'}})
 const desktop=await app.firstWindow()
 watch(desktop)
 await desktop.waitForFunction(()=>window.__pet?.modelLoaded)
 console.log('desktop ready')
 expect(await desktop.evaluate(()=>__pet.model.__kind)).toBe('video')
 if(!process.argv.includes('--locked')){
  expect((await desktop.evaluate(()=>window.pet.switchOutfit('bathrobe_kimono'))).ok).toBeTruthy()
 }
 await desktop.evaluate(()=>window.pet.openPanel())
 const find=part=>app.windows().find(w=>w.url().includes('/renderer/'+part+'/index.html'))
 await expect.poll(()=>!!find('panel'),{timeout:15000}).toBe(true)
 await find('panel').click('#pet-avatar')
 await expect.poll(()=>!!find('growth'),{timeout:15000}).toBe(true)
 const page=find('growth')
 watch(page)
 await page.waitForFunction(()=>!!document.getElementById('island')?.contentWindow?.island,null,{timeout:60000})
 const frame=page.frames().find(f=>f.url().includes('/island/index.html'))
 console.log('island ready')
 const items=await page.evaluate(()=>window.pet.islandWardrobe())
 const start=await frame.evaluate(()=>island.outfit)
 const check=async id=>frame.waitForFunction(id=>island.character3d.visible&&island.character3d.outfit===id,id,{timeout:45000})
 console.log('wardrobe',items.map(o=>[o.id,o.unlocked,o.ready]))
 expect(await page.locator('#characterButton').count()).toBe(0)
 await check(start)
 await frame.evaluate(()=>{if(!island.status.following)island.followMode('camera')})
 await frame.evaluate(()=>{
  window.videoFrames=0
  function checkFrame(){
   if(island.character3d.billboard)window.videoFrames++
   requestAnimationFrame(checkFrame)
  }
  checkFrame()
 })
 const clips=items.find(o=>o.id===start).clips
 const clip=clips.find(c=>c.id==='idle-tilt')||clips.find(c=>!c.id.startsWith('move-')&&c.id!=='idle-1')
 expect(clip).toBeTruthy()
 if(clip){
  expect(await frame.evaluate(id=>island.perform(id),clip.id)).toBeTruthy()
  await frame.waitForFunction(()=>island.status.show&&island.character3d.visible&&!island.character3d.billboard)
  await page.waitForTimeout(1450)
  await page.screenshot({path:'tmp/3d-gesture.png'})
  await frame.waitForFunction(()=>!island.status.show&&island.character3d.visible)
  console.log('3D gesture OK')
 }
 await frame.evaluate(()=>island.walkTo(2))
 await frame.waitForFunction(()=>['walk','run'].includes(island.character3d.action))
 await frame.evaluate(()=>document.exitPointerLock())
 await frame.waitForFunction(()=>!document.pointerLockElement&&!document.body.classList.contains('clean'))
 await frame.evaluate(()=>island.followMode('leave'))
 await openIslandActivity(page,'wardrobe')
 const select=async id=>{
  const card=page.locator('#closet-rail [data-id="'+id+'"]')
  await card.scrollIntoViewIfNeeded()
  await card.click()
 }
 const locked=items.find(o=>!o.unlocked)
 if(locked){
  await select(locked.id)
  expect(await page.isDisabled('#wear')).toBeTruthy()
  expect((await desktop.evaluate(id=>window.pet.switchOutfit(id),locked.id)).ok).toBeFalsy()
  await check(start)
  const saved=await desktop.evaluate(id=>window.pet.saveSettings({outfitId:id}),locked.id)
  expect(saved.outfitId).not.toBe(locked.id)
  console.log('locked OK')
 }
 for(const item of items.filter(o=>o.unlocked&&o.runtime3d)){
  await select(item.id)
  await check(item.id)
  await page.waitForSelector('#fit-angle')
  await page.waitForTimeout(160)
  if(['ivory_sweater','winter_knit','bunny_hoodie','bathrobe_kimono','resort_summer','gothic_lolita','lace_stockings_set'].includes(item.id))await page.screenshot({path:'tmp/fit-'+item.id+'.png'})
  expect(await frame.evaluate(()=>island.outfit)).toBe(start)
  console.log('preview OK',item.id)
 }
 await page.locator('#fit-angle').fill('123')
 await page.click('#fit-walk')
 await frame.waitForFunction(()=>island.character3d.action==='walk'&&island.character3d.angle===123)
 await page.click('#closet-close')
 await check(start)
 expect(await desktop.evaluate(()=>__pet.manifest.outfit)).toBe(start)
 const other=items.find(o=>o.id!==start&&o.unlocked&&o.runtime3d)
 await openIslandActivity(page,'wardrobe')
 await select(other.id)
 await check(other.id)
 expect(await frame.evaluate(o=>island.wear(o,async()=>false),other)).toBeFalsy()
 await check(start)
 expect(await frame.evaluate(()=>island.outfit)).toBe(start)
 console.log('declined outfit restored')
 await select(start)
 await select(other.id)
 await check(other.id)
 await page.click('#wear')
 await page.waitForSelector('#closet[hidden]',{state:'attached'})
 await check(other.id)
 expect(await frame.evaluate(()=>island.outfit)).toBe(other.id)
 expect(await desktop.evaluate(()=>__pet.manifest.outfit)).toBe(other.id)
 expect(await desktop.evaluate(async()=>(await window.pet.getSettings()).outfitId)).toBe(other.id)
 console.log('equipped',other.id)
 const reverse=await desktop.evaluate(id=>window.pet.switchOutfit(id),start)
 expect(reverse.ok).toBeTruthy()
 await check(start)
 await desktop.evaluate(id=>window.pet.switchOutfit(id),other.id)
 await check(other.id)
 expect(await frame.evaluate(()=>window.videoFrames)).toBe(0)
 console.log('external outfit sync OK, no video frames')
 await page.click('#win-close')
 await desktop.evaluate(()=>window.pet.openSettings())
 const settings=()=>app.windows().find(w=>w.url().includes('/src/settings/index.html'))
 await expect.poll(()=>!!settings(),{timeout:10000}).toBe(true)
 const prefs=settings()
 watch(prefs)
 await prefs.check('#desktop3d')
 await desktop.waitForFunction(()=>__pet.model.__kind==='miya3d')
 const values=await desktop.evaluate(()=>__pet.model.actor.exportAppearance().values)
 expect(values).toMatchObject(other.runtime3d.values)
 const reuse=await desktop.evaluate(async id=>{
  const actor=__pet.model.actor
  const reply=await window.pet.switchOutfit(id)
  return [reply.ok,actor===__pet.model.actor,__pet.manifest.outfit]
 },start)
 expect(reuse).toEqual([true,true,start])
 expect((await desktop.evaluate(id=>window.pet.switchOutfit(id),other.id)).ok).toBeTruthy()
 console.log('3D outfit reuse OK')
 await desktop.waitForTimeout(600)
 await desktop.screenshot({path:'tmp/3d-desktop.png'})
 await desktop.evaluate(()=>__pet.model.motion('jump'))
 await desktop.waitForFunction(()=>__pet.model.actor.action==='idle')
 await desktop.reload()
 await desktop.waitForFunction(()=>window.__pet?.modelLoaded&&__pet.model.__kind==='miya3d')
 await prefs.uncheck('#desktop3d')
 await desktop.waitForFunction(()=>__pet.model.__kind==='video')
 expect(await desktop.evaluate(()=>__pet.manifest.outfit)).toBe(other.id)
 console.log('restored',await desktop.evaluate(()=>[__pet.lastReleasedTextures,document.querySelectorAll('#stage canvas').length]))
 expect(errors).toEqual([])
}finally{
 await app?.close()
 await rm(data,{recursive:true,force:true,maxRetries:3})
}
