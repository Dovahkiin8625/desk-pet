import {openIslandActivity,focusGrowthWindow} from '../test/e2e/helpers/island.js'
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
  expect((await desktop.evaluate(()=>window.pet.switchOutfit('winter_knit'))).ok).toBeTruthy()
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
 await openIslandActivity(page,'bed')
 await frame.waitForFunction(()=>island.station==='bed')
 for(let i=0;i<8;i++){
  await page.waitForTimeout(260)
  await page.screenshot({path:'tmp/sleep-'+i+'.png'})
 }
 await frame.waitForFunction(()=>island.settled)
 await page.waitForTimeout(900)
 await page.screenshot({path:'tmp/sleep-final.png'})
 await frame.click('[data-rest="exit"]')
 await frame.waitForFunction(()=>!island.station)
 expect(errors).toEqual([])
}finally{
 await app?.close()
 await rm(data,{recursive:true,force:true,maxRetries:3})
}
