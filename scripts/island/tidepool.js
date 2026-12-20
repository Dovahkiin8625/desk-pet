// The south reef contains a broken fishing boat. Ribs follow its hull and
// carry small colonies of the same organisms as the surrounding coral beds.
let wreck,smallBubbles,dropsByGate,drips,autumnLeaves,fallenPetals,waterfallTimer=0
function sunkenBoat(){
  let x=11.82,z=34.1,y=ground(x,z)
  const boat=new T.Group()
  let hull=(t,s,h)=>[t*2.14,.36*abs(t)**3+.91*h,s*(.164+.73*h**.61)*sqrt(1.-t*t*.978)]
  for(let s of [-1,1]){
    for(let i=-10;i<10;i++){
       for(let j=0;j<6;j++){
         if((s<0&&i<2&&i>-6&&j>2)||rand()<.08)continue
         let a=i*.1,b=(i+1)*.1,u=j/6,v=(j+.96)/6
         B.quad(hull(a,s,u),hull(a,s,v),hull(b,s,v),hull(b,s,u),shade(j===4?0x386a61:0x845532,rand(.67,1.1)),20)
       }
       if(i%3===0)for(let k=0;k<4;k++)rod(hull(i*.1,s,k*.25),hull(i*.1,s,(k+1)*.25),.067,0x56402c,.071,6,20)
    }
  }
  for(let i of [-.66,-.41,.38,.73])rod(hull(i,1,.83),hull(i,-1,.83),.092,0x775d44,.092,7,20)
  rod([-.52,.05,0],[-.76,2.35,.06],.115,0x5a4332,.061,9,20)
  for(let j=0;j<4;j++)ring(-.753,2.104+j*.047,.05,.086,.021,0x998961,20,13)
  strand([[-.76,2.24,.06],[-.426,1.34,.182],[.57,1.,.32],[1.96,1.2,0]],.018,0x4f6c40,20)
  for(let j=0;j<7;j++){
    let a=hull(rand(-.877,.856),j%2?1:-1,rand(.58,.95))
    tubeCoral(a[0],a[1],a[2],.26,j%2?0xef8537:0x874b7b)
  }
  for(let j=0;j<26;j++){
    let [u,v,w]=hull(rand(-.94,.94),j%2?1:-1,rand(.11,.93))
    lump(u,v,w,.236,.112,.161,pick([0x6f853e,0x42553e,0x8a953e]),20,0,.26)
  }
  finish(boat,false);reef.add(boat);wreck=boat
  boat.position.set(x,y-.061,z);boat.rotation.set(.268,.31,.172)
  reefBlocks.push([x,z,y,1.14])
  let bell=hit('沉船 · 轻敲铜铃',x-.7,y+1.74,z,.85,1.82,.84,()=>{
    waterfallTimer=5.0;chime(294,4);chime(586,3.5)
  })
  bell.marine=true
  const bronzeBell=new T.Group()
  spin(0,-.221,0,[[.17,0],[.194,.034],[.122,.163],[.094,.263],[.029,.278]],0xc29242,20,16)
  ring(0,-.21,0,.174,.027,0xeeae5a,20)
  rod([.0,.023,0],[0,.61,0],.023,0x5a6245,.029,6,20)
  finish(bronzeBell,false)
  bronzeBell.position.set(-.75,1.635,.04);boat.add(bronzeBell)
  let bubbleMap=canvasMap(64,64,(g,w,h)=>{
   g.strokeStyle='#a4e9ffb3';g.lineWidth=2.1;g.beginPath();g.arc(32,32,28,0,TAU);g.stroke()
   g.strokeStyle='white';g.lineWidth=6;g.beginPath();g.arc(32,32,23,3.72,4.61);g.stroke()
  })
  smallBubbles=particles(128,.077);smallBubbles.material.map=bubbleMap
  smallBubbles.material.opacity=.83;smallBubbles.material.blending=T.AdditiveBlending
}
function seasonProps(){
 let saved=seed;seed=87211
 sunkenBoat()
 // Tiny eave runnels accelerate into droplets rather than solid water curtains.
 const g=new T.BufferGeometry()
 drips=new T.Float32BufferAttribute(new Float32Array(194*6),3)
 g.setAttribute('position',drips)
 dropsByGate=new T.LineSegments(g,new T.LineBasicMaterial({color:0xcdefff,transparent:true,opacity:.53}))
 dropsByGate.frustumCulled=false;life.add(dropsByGate)
 const stroke=(x,y,z,w,color,angle,type)=>{
  let d=cos(angle)*w,h=sin(angle)*w
  B.quad([x-d,y,z-h],[x-h*.49,y+.004,z+d*.49],[x+d,y+.004,z+h],[x+h*.5,y-.001,z-d*.5],color,type)
 }
 for(let i=0;i<950;i++){
   let u=i%3===0,r=rand(1,5.8),a=rand(0,TAU),x=(u?tx:frontRoot.x)+cos(a)*r,z=(u?tz:frontRoot.z)+sin(a)*r
   if(inside(x,z)||x> -10.54&&x<5.36&&z<1.34||x>=-8.72&&x<=-6.96&&z<3.46)continue
   stroke(x,ground(x,z)+(pathDist(x,z)>.0?.036:.074),z,rand(.047,.117),pick([0xbd5227,0xffbe3d,0xdb8237,0x933d28]),a,25)
 }
 autumnLeaves=finish(seasonal,false)
 for(let i=0;i<181;i++){
   let x=rand(-7.33,-3.46),z=rand(-1.76,1.064)
   if(z< -1.04&&x< -5.49||z<-.75&&abs(x+4.02)>1.4)continue
   stroke(x,F+(z<-.98?.016:.003),z,rand(.02,.043),pick(blossoms),rand(0,TAU),4)
 }
 fallenPetals=finish(seasonal,false)
 seed=saved
}
function tidepoolMotion(dt){
  autumnLeaves.visible=season===2;fallenPetals.visible=season===0
  smallBubbles.visible=submerged
  if(submerged){
   let data=smallBubbles.geometry.attributes.position
   waterfallTimer=max(0,waterfallTimer-dt)
   for(let i=0;i<128;i++){
     let [a,b,c,d]=motes[i+40],u=(a+now*(.107+.036*c))%1
     if(i<65)data.setXYZ(i,11.+sin(3*now+b*18)*.104+u*.52*c,wreck.position.y+1.74+u*5,34.1+.53*b+u*.242)
     else data.setXYZ(i,4.27+.26*sin(6*u+b*4)+.29*c,-5.6+u*5.47,29.18+.097*sin(5*d+now)+d*.216)
   }
   data.needsUpdate=true
   smallBubbles.material.size=.067+waterfallTimer*.012
  }
  dropsByGate.visible=U.wet.value===1&&walking&&place!==6
  if(dropsByGate.visible){
    for(let i=0;i<194;i++){
      let [a,b,c,d]=motes[i]
      let x=-7.69+8.7*floor(a*17)/17+.027*sin(i),z=.312+.059*d
      let f=(now*(1.17+.41*d)+c)%1,y=7.28-2.73*f*f
      let len=(.025+.28*f)*(.47+.53*b)
      if(i%3===1){x=1.353+3.895*floor(a*7)/7;z=.792;y-=.28}
      drips.setXYZ(i*2,x-.21*f,y,z)
      drips.setXYZ(i*2+1,x-.21*f-.006,max(F,y-len),z+.013)
    }
    drips.needsUpdate=true
  }
}
