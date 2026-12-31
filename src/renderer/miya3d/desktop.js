import * as T from '../island/three.module.min.js'
import {Miya} from './runtime.js'
import {repertoire} from './repertoire.js'

const labels={idle:'待机',stand:'站姿',walk:'行走',run:'跑步',jump:'跳跃'}
export async function createDesktop(manifest,app,look){
 const scene=new T.Scene()
 scene.add(new T.HemisphereLight(0xfff7ff,0xffe9f3,1.65))
 const sun=new T.DirectionalLight(0xfff5ee,2.15)
 sun.position.set(2,4,3);scene.add(sun)
 const camera=new T.OrthographicCamera(-1,1,1,-1,.01,20)
 camera.position.set(0,.87,4)
 const actor=await Miya.create({scene,quality:'desktop',look})
 const library=repertoire(actor)
 let reaction=0
 actor.poseModifier=()=>{
  library.blend()
  const face=actor.vrm.expressionManager
  const smile=.12+.35*reaction
  face.setValue('happy_mouth',smile)
  face.setValue('brow_happy',smile*.64)
  face.setValue('happy_eye',smile*.4*(1-face.getValue('blink')))
 }
 const model=new window.PIXI.Sprite(window.PIXI.Texture.EMPTY)
 model.__kind='miya3d'
 model.__naturalSize={w:300,h:560}
 model.actor=actor
 manifest.type='miya3d'
 manifest.fit={scale:1,anchor:[.5,1]}
 manifest.motionGroups=Object.fromEntries(Object.keys(labels).map(k=>[k,1]))
 manifest.motionNames=Object.fromEntries(Object.entries(labels).map(([k,v])=>[k,[v]]))
 manifest.motions={idle:{group:'idle'},tapHead:{group:'jump'},tapBody:{group:'jump'}}
 const snapshot=document.createElement('canvas')
 const context=snapshot.getContext('2d',{willReadFrequently:true})
 let renderer,attached=false,last=0,due=0,changing=false
 // Mount requests are serialized by the host. Keep the previous frame until
 // the new meshes are ready, including when the desktop window is hidden.
 model.changeOutfit=async (next,valid)=>{
  const previous=actor.exportAppearance()
  changing=true
  try{
   await actor.loadAppearance(next)
   if(!valid()){
    await actor.loadAppearance(previous)
    return false
   }
   actor.update(0)
   draw()
   return true
  }catch(error){
   await actor.loadAppearance(previous)
   throw error
  }finally{
   last=due=0
   changing=false
  }
 }
 const bounds=()=>({x:0,y:0,width:app.screen.width,height:app.screen.height})
 model.getBounds=()=>window.__pet.contentRect||bounds()
 model.motion=async name=>{
  if(!Object.hasOwn(labels,name))return
  if(name==='jump')reaction=1
  actor.play(name);due=0
 }
 function draw(){
  const {width:w,height:h}=bounds()
  if(!w||!h)return
  if(renderer.domElement.width!==w||renderer.domElement.height!==h)renderer.setSize(w,h)
  const half=Math.max(.91+actor.editor.extraHeight()*.48,.38*h/w)
  camera.top=half;camera.bottom=-half;camera.right=half*w/h;camera.left=-camera.right
  camera.position.y=half-.035
  camera.updateProjectionMatrix()
  actor.root.rotation.z=-model.rotation
  renderer.render(scene,camera)
 }
 function tick(){
  if(document.hidden||changing){last=due=0;return}
  const now=performance.now()
  if(now+.5<due)return
  const dt=last?Math.min(.1,(now-last)/1000):0
  last=now
  const rate=actor.action==='idle'||actor.action==='stand'?actor.profile.idle:actor.profile.fps
  const interval=1000/rate
  due=(due&&now-due<interval?due:now)+interval
  if(actor.action==='jump'&&actor.time+dt>=actor.duration)actor.play('idle')
  reaction=Math.max(0,reaction-dt*.6)
  library.tick(dt)
  actor.update(dt);draw()
 }
 // Only read back when the host requests an alpha mask, never per frame.
 model.snapshot=()=>{
  if(changing||document.hidden)return {region:bounds(),el:null}
  draw()
  snapshot.width=renderer.domElement.width;snapshot.height=renderer.domElement.height
  context.drawImage(renderer.domElement,0,0)
  return {region:bounds(),el:snapshot}
 }
 model.activate=()=>{
  attached=true
  app.view.style.display='none'
  app.view.parentNode.append(renderer.domElement)
  app.ticker.remove(app.render,app)
  app.ticker.add(tick)
  window.addEventListener('pagehide',model.release,{once:true})
 }
 model.release=()=>{
  if(model.destroyed)return 0
  if(attached){
   window.removeEventListener('pagehide',model.release)
   app.ticker.remove(tick)
   app.ticker.add(app.render,app,window.PIXI.UPDATE_PRIORITY.LOW)
   app.view.style.display='block'
  }
  const count=renderer?.info.memory.textures||0
  actor.dispose();renderer?.dispose();renderer?.forceContextLoss()
  renderer?.domElement.remove()
  model.destroy()
  return count
 }
 try{
  renderer=new T.WebGLRenderer({alpha:true,antialias:true,stencil:true})
  model.canvas=renderer.domElement
  draw()
  return model
 }catch(error){model.release();throw error}
}
