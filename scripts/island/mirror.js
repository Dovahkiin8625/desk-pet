// Reflect the actual island in the tide plane, clipping the camera above
// the waterline. The water itself, the skydome and the room detail are omitted.
const reflectionTarget=new T.WebGLRenderTarget(448,280,{minFilter:T.LinearFilter,depthBuffer:true})
const reflectCam=new T.PerspectiveCamera()
const seaPlane=new T.Plane(),plane4=new T.Vector4(),mirrorQ=new T.Vector4(),forward=V(),upMirror=V()
let nextReflection=0,reflectedAt=-1
Object.assign(U,{mirrorTex:{value:reflectionTarget.texture},mirrorVP:{value:new T.Matrix4()},liveMirror:{value:0}})
function waterMirror(){
 const above=camera.position.y-U.tide.value
 if(!level||submerged||above<.185||walking&&place>1&&place<6||above>47){
   U.liveMirror.value=0;return
 }
 const tick=performance.now()
 if(tick<nextReflection&&U.liveMirror.value>0&&reflectedAt===place)return
 const hi=level===2
 nextReflection=tick+(hi?40:84)
 reflectedAt=place
 let h=hi?432:264,w=Math.round(h*camera.aspect)
 if(w>900){w=900;h=Math.round(w/camera.aspect)}
 if(reflectionTarget.width!==w||reflectionTarget.height!==h)reflectionTarget.setSize(w,h)
 reflectCam.copy(camera,false)
 reflectCam.position.y-=2*above
 camera.getWorldDirection(forward);forward.y*=-1
 upMirror.set(0,1,0).applyQuaternion(camera.quaternion)
 upMirror.y*=-1;reflectCam.up.copy(upMirror)
 reflectCam.lookAt(forward.add(reflectCam.position));reflectCam.updateMatrixWorld()
 seaPlane.set(V(0,1,0),.081-U.tide.value).applyMatrix4(reflectCam.matrixWorldInverse)
 plane4.set(...seaPlane.normal.toArray(),seaPlane.constant)
 let proj=reflectCam.projectionMatrix,m=proj.elements
 mirrorQ.set((Math.sign(plane4.x)+m[8])/m[0],(Math.sign(plane4.y)+m[9])/m[5],-1,(1.+m[10])/m[14])
 plane4.multiplyScalar(2./plane4.dot(mirrorQ))
 m[2]=plane4.x;m[6]=plane4.y;m[10]=plane4.z+1.;m[14]=plane4.w
 reflectCam.projectionMatrixInverse.copy(proj).invert()
 U.mirrorVP.value.multiplyMatrices(proj,reflectCam.matrixWorldInverse)
 const hidden=[ocean,sky,room,detailGroup,closeGrass,rain,storm,drift,petalsFalling,seasonal,splash,whitewater,smoke,lightsOnGrass,pollen]
 const active=hidden.filter(item=>item.visible)
 for(let o of active)o.visible=false
 let alpha=renderer.getClearAlpha(),need=renderer.shadowMap.needsUpdate,see=U.see.value
 renderer.shadowMap.needsUpdate=false
 U.see.value=0
 renderer.setClearAlpha(0);renderer.setRenderTarget(reflectionTarget)
 renderer.render(scene,reflectCam)
 renderer.setRenderTarget(null);renderer.setClearAlpha(alpha);U.see.value=see
 for(let o of active)o.visible=true
 renderer.shadowMap.needsUpdate=need
 U.liveMirror.value=hi?1:.85
}

