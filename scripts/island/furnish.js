// Shared furniture is independent of the four room themes.
const placedItems=new Map(), wallImages=new Map()
const furnishingKey='miya.island.furnishings.v1'
let placing=null
function picturePlane(w,h,x,y,z,angle=0){
 const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide}))
 mesh.position.set(x,F+y,z);mesh.rotation.y=angle
 mesh.visible=false;room.add(mesh)
 return mesh
}
// Coordinates in world space after installRoom mirrors the original study.
const framesOnWall=[
 [2,false,'客厅左',-5.98,1.687,-6.519,.37,.57],
 [2,false,'客厅右',-6.444,1.687,-6.519,.37,.57],
 [4,false,'卧室大画',2.146,1.536,-3.706,.84,1.07],
 [4,false,'卧室小画',1.232,1.392,-3.711,.57,.72],
 [4,false,'卧室侧墙',-1.357,1.374,-1.785,.49,.70,-PI/2],
 [3,false,'书房',3.267,1.613,-5.062,.66,.84,-PI/2],
 [4,true,'卧室正面',2.374,1.478,-3.655,.67,.85],
 [3,true,'书房侧墙',3.265,1.542,-5.048,.64,.82,-PI/2],
 [4,true,'卧室侧墙',-1.255,1.313,-1.899,.46,.70,-PI/2]
].map(([zone,wood,label,x,y,z,w,h,angle],id)=>({zone,wood,label,id,mesh:picturePlane(w,h,x,y,z,angle)}))
function updateWallPhotos(values){
 for(const f of framesOnWall){
   f.active=(values[f.zone-2]===0)===f.wood
   f.mesh.visible=f.active&&wallImages.has(f.id)
 }
}
function clearPicture(mesh){
 mesh.userData.src=''
 mesh.material.map?.dispose();mesh.material.map=null;mesh.visible=false
}
async function setPicture(mesh,src){
 mesh.userData.src=src
 const map=await new T.TextureLoader().loadAsync(src)
 if(mesh.userData.src!==src){map.dispose();return false}
 map.colorSpace=T.SRGBColorSpace
 const {width,height}=mesh.geometry.parameters
 const scale=map.image.width/map.image.height/(width/height)
 map.repeat.set(min(1,1/scale),min(1,scale))
 map.offset.set((1-map.repeat.x)/2,(1-map.repeat.y)/2)
 mesh.material.map?.dispose();mesh.material.map=map
 mesh.material.needsUpdate=true;mesh.visible=true
 return true
}
// A single monitor, stand and keyboard keep the screen aligned in every style.
const studyScreen=picturePlane(1.004,.56,1.35,1.349,-6.299)
{
 const ink=0x273542
 box(1.35,F+.832,-6.341,.336,.043,.201,ink)
 box(1.35,F+1.128,-6.376,.073,.581,.042,ink)
 box(1.35,F+1.341,-6.345,1.064,.632,.066,ink)
 box(1.35,F+1.349,-6.306,1.004,.561,.01,0x72abc1)
 box(1.421,F+.821,-5.913,.51,.023,.151,ink)
 for(let i=0;i<12;i++)for(let j=0;j<4;j++)box(1.201+.04*i,F+.839,-5.965+.037*j,.034,.014,.031,j?0xe9e9df:0xe7bb75)
 finish(room)
}
async function studyWallpaper(src){
 if(await setPicture(studyScreen,src))localStorage.setItem('miya.study.wallpaper',src)
}
function saveFurnishings(){
 const objects=[...placedItems].map(([src,o])=>[src,o.move.position.toArray(),o.move.rotation.y])
 try{localStorage.setItem(furnishingKey,JSON.stringify({objects,walls:[...wallImages]}))}
 catch{toast('存储空间不足，布置仅在本次生效')}
}
function isPlaced(src){
 return placedItems.has(src)||[...wallImages.values()].includes(src)
}
function discardObject(o){
 const index=targets.indexOf(o)
 if(index>=0)targets.splice(index,1)
 o.move.removeFromParent()
 for(const m of o.parts){m.geometry.dispose();m.material.map?.dispose();m.material.dispose()}
 renderer.shadowMap.needsUpdate=true
}
function removePlacement(src){
 const o=placedItems.get(src)
 if(o){discardObject(o);placedItems.delete(src)}
 for(const [id,image] of wallImages)if(image===src){
   clearPicture(framesOnWall[id].mesh);wallImages.delete(id)
 }
 saveFurnishings()
}
// 收起放在岛上的那件收藏：只动它自己，墙上挂着的同一张图不受影响。
function storeObject(o){
 const src=o?.src
 if(!src||!placedItems.has(src))return false
 discardObject(placedItems.get(src))
 placedItems.delete(src)
 saveFurnishings()
 return true
}
function makeObject(src){
 const group=new T.Group(),h=.42
 const foot=new T.Mesh(new T.BoxGeometry(.32,.027,.14),new T.MeshStandardMaterial({color:0xb4874d}))
 foot.position.y=.014;foot.receiveShadow=true;group.add(foot);island.add(group)
 const o={src,name:'收藏 · 拖动移动，点击旋转',collectible:true,move:group,p:V(),r:V(.2,h/2,.16),h,parts:[foot],ready:false}
 o.click=()=>{group.rotation.y+=PI/4;saveFurnishings();renderer.shadowMap.needsUpdate=true}
 function picture(){
  const face=new T.Mesh(new T.PlaneGeometry(.4,.4),new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,alphaTest:.08}))
  face.position.y=.223;group.add(face);o.parts.push(face)
  new T.TextureLoader().load(src,map=>{
    if(!group.parent){map.dispose();return}
    map.colorSpace=T.SRGBColorSpace
    const a=map.image.width/map.image.height
    face.scale.set(min(1,a),min(1,1/a),1)
    face.position.y=.023+.2*face.scale.y
    face.material.map=map;face.material.needsUpdate=true;o.ready=true
  },undefined,()=>toast('收藏图片加载失败'))
 }
 const id=src.match(/^\/assets\/backpack\/trinkets\/([\w-]+)\.png$/)?.[1]
 const model=id&&trinketMesh(id).then(mesh=>{
  if(!group.parent)return
  mesh.scale.setScalar(.36);mesh.position.y=.027;mesh.castShadow=true;group.add(mesh);o.ready=true
  renderer.shadowMap.needsUpdate=true
 })
 if(model)model.catch(picture);else picture()
 return o
}
function installObject(o){
 const old=placedItems.get(o.src)
 if(old)discardObject(old)
 placedItems.set(o.src,o);targets.push(o)
 o.p.copy(o.move.position);o.p.y+=o.h/2
 o.move.visible=true
}
async function hangPicture(id,src,restoring=false){
 const f=framesOnWall[id]
 if(!await setPicture(f.mesh,src))return
 wallImages.set(id,src);f.mesh.visible=f.active
 if(!restoring)saveFurnishings()
}
function restoreFurnishings(){
 try{
   const src=localStorage.getItem('miya.study.wallpaper')||thumbnails[0]
   setPicture(studyScreen,src).catch(()=>toast('书房壁纸加载失败'))
   const old=localStorage.getItem('miya.study.display')
   const data=JSON.parse(localStorage.getItem(furnishingKey)||'null')||{objects:old?[[old,[.93,F+.81,-5.865],0]]:[],walls:[]}
   for(const [image,xyz,angle] of data.objects){
     const o=makeObject(image);o.move.position.fromArray(xyz);o.move.rotation.y=angle;installObject(o)
   }
   for(const [id,image] of data.walls)if(framesOnWall[id])hangPicture(id,image,true).catch(()=>toast('壁画加载失败'))
 }catch{toast('无法恢复上次的布置')}
}
const placeBar=document.createElement('div')
placeBar.id='placeBar';placeBar.hidden=true;document.body.append(placeBar)
function cancelPlacement(){
 if(placing?.object)discardObject(placing.object)
 const restore=placing?.restore
 placing=null;placeBar.hidden=true;canvas.style.cursor='grab'
 if(restore&&!miya.active)watchResident()
}
function beginPlacement(src,wall){
 leaveStation()
 if(!src||busyView()||meal||route||record||miya.fitting)return false
 if(miya.active){endTrip();keys.clear()}
 cancelPlacement();closeMenu();setStudio(false);clearPointer()
 if(lockedLook)aiming(false)
 placing={src,wall,restore:miya.active}
 placeBar.replaceChildren()
 function control(label,action){
   const b=document.createElement('button');b.textContent=label;b.onclick=action;placeBar.append(b)
 }
 if(wall){
   placeBar.append('选择要替换的壁画')
   for(const f of framesOnWall.filter(f=>f.active))control(f.label,()=>{
     switchPlace(f.zone);confirmWall(f)
   })
 }else{
   const o=makeObject(src)
   o.move.visible=false;o.replacing=placedItems.get(src);placing.object=o
   placeBar.append('移动鼠标预览，点击地面或桌面放置')
 }
 control('取消 · Esc',cancelPlacement)
 placeBar.hidden=false
 return true
}
function confirmWall(f){
 const src=placing.src
 cancelPlacement()
 hangPicture(f.id,src).then(()=>toast('已替换 · '+f.label)).catch(()=>toast('照片加载失败'))
}
function previewPlacement(x,y){
 if(placing.wall){canvas.style.cursor='crosshair';return}
 const o=placing.object
 o.move.visible=!!drop(o,x,y)
 if(o.move.visible)o.move.rotation.y=Math.atan2(camera.position.x-o.p.x,camera.position.z-o.p.z)
 canvas.style.cursor=o.move.visible?'copy':'not-allowed'
}
function confirmPlacement(x,y){
 if(placing.wall){
   cast(x,y)
   const f=framesOnWall.find(f=>f.active&&f.zone===place&&caster.intersectObject(f.mesh,false).length)
   if(f)confirmWall(f)
   else toast('请点墙上的画，或从上方选择画框')
   return
 }
 previewPlacement(x,y)
 const o=placing.object
 if(!o.move.visible){toast('这里放不下，换个位置试试');return}
 delete o.replacing
 installObject(o);placing.object=null;cancelPlacement();saveFurnishings();chime(659)
}
