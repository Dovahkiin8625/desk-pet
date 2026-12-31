// The navigation grid is built on demand from world geometry, independent of the cat rig.
let groundGraph=null
const catTrip={follow:false,returning:false,steps:[],next:0,timer:0,paused:false,arrival:null}
function makeGroundGraph(resident=false){
 const n=186,step=.218,size=n*236
 const X=i=>(i%n)*step-16,Z=i=>floor(i/n)*step-26
 const heights=new Float32Array(size),edges=new Uint8Array(size),visited=new Int32Array(size),queue=new Int32Array(size)
 const airTop=resident?new Float32Array(size).fill(Infinity):null
 const directions=[-1,1,-n,n,-n-1,-n+1,n-1,n+1]
 for(let i=0;i<size;i++){
  let x=X(i),z=Z(i),y=walkFloor(x,z)
  if(i%n===0||i%n===n-1||i<n||i>=size-n||y<.156||z< -10&&pondRadius(x,z)<1.112||z< -15.1&&z> -18.93&&abs(x+2.33)<1.62)continue
  if(nearTrailRail(x,z,resident?.28:.23))continue
  let clearance=resident?.244:.196
  if(resident&&residentObstacle(x,y,z))continue
  const porch=z>1.045&&z<1.35&&x> -2.38&&x<5.31||abs(x-5.25)<.214&&z>-5.59&&z<1.2
  const frontRail=resident&&(z>.76&&z<1.28&&x> -2.63&&x<5.6||z>.66&&z<1.23&&x< -5.39&&x> -7.23)
  if(abs(x-8.79)<1.18&&abs(z+3.64)<.853||hypot(x-6.48,z+5.13)<.712||hypot(x+8.21,z-4.53)<.443)continue
  if(abs(x-1.056)<1.388&&abs(z-1.58)<.47||abs(x-6.84)<1.18&&abs(z-1.05)<.428)continue
  if(z< -11.27&&z> -15.22&&[-9.54,-8.09,-6.64].some(v=>abs(x-v)<.619))continue
  if(z>14.7&&abs(x-jetX)<1.02&&abs(x-jetX)>.679)continue
  let top=porch||frontRail?F+.86:-Infinity
  for(const b of barriers){
   if(abs(x-b.x)<b.w*.5+clearance&&abs(z-b.z)<b.d*.5+clearance)
    top=max(top,b.top>=7?Infinity:b.top)
  }
  if(resident&&gardenRailAt(x,z))top=max(top,ground(x,z)+1.08)
  if(top!==-Infinity){
   if(resident)airTop[i]=top
   continue
  }
  heights[i]=y
 }
 for(let i=n;i<size-n;i++)if(heights[i]){
  for(let j=0;j<8;j++){
   let a=i+directions[j]
   if(!heights[a]||abs(heights[i]-heights[a])>.394)continue
   if(j>=4&&(!(edges[i]&(1<<(j%2)))||!(edges[i]&(j<6?4:8))))continue
   edges[i]|=1<<j
  }
 }
 function nearest(x,z){
  let c=clamp(Math.round((x+16)/step),1,n-2)+n*clamp(Math.round((z+26)/step),1,234)
  if(edges[c])return c
  let score=Infinity,best=-1
  for(let j=-22;j<=22;j++)for(let k=-22;k<=22;k++){
   let i=c+n*j+k
   if(!edges[i])continue
   let d=(X(i)-x)**2+(Z(i)-z)**2
   if(d<score){best=i;score=d}
  }
  return best
 }
 if(resident)return residentPaths({n,step,size,X,Z,heights,edges,directions,nearest,airTop})
 return function path(start,x,z){
  let from=nearest(start.x,start.z),to=nearest(x,z)
  if(from<0||to<0)return []
  let head=0,end=1,best=from,dBest=Infinity
  visited.fill(-1);visited[from]=from;queue[0]=from
  while(head<end){
   let i=queue[head++],d=(X(i)-x)**2+(Z(i)-z)**2
   if(d<dBest){dBest=d;best=i}
   if(i===to)break
   for(let j=0;j<8;j++){
    let k=i+directions[j]
    if(!(edges[i]&(1<<j))||visited[k]>=0)continue
    visited[k]=i;queue[end++]=k
   }
  }
  let path=[]
  for(let i=best;i!==from;i=visited[i])path.push(V(X(i),heights[i],Z(i)))
  return path.reverse()
 }
}
function callCat(){
 closeMenu()
 if(!walking&&!catTrip.follow){switchPlace(2);startLook()}
 let follow=catTrip.follow=!catTrip.follow
 if(follow)memory('和小猫散步')
 catTrip.returning=!follow;catTrip.steps=[];catTrip.timer=0;catTrip.paused=false
 // Meet just ahead on a clear level patch, so the first greeting stays in view.
 catTrip.arrival=null
 if(follow&&walking&&standing>.2&&!submerged){
  for(let offset of [.17,-.23,0,.49,-.49]){
   let dx=-sin(yaw+offset),dz=-cos(yaw+offset)
   if([.55,1.2,1.8,2.34].every(d=>canStand(eyes.x+d*dx,eyes.z+d*dz)&&abs(walkFloor(eyes.x+d*dx,eyes.z+d*dz)-standing)<.41)){
    catTrip.arrival=[eyes.x,eyes.z,eyes.x+2.34*dx,eyes.z+2.34*dz];break
   }
  }
 }
 kitten.delay=.26;kitten.wake=4;kitten.dwell=0;kitten.toPorch=false
 toast(follow?'小猫会跟着你，出海时在码头等候':'小猫回客厅休息了')
 if(audioOn){chime(659,.28);chime(784,.57)}
}
function walkCat(k,dt){
 const t=catTrip,p=k.root.position
 const sea=voyage.active||castState||place===7||walking&&standing<.15
 const home=t.returning
 let x=home?-5.108:sea?6.22:eyes.x,z=home?-3.128:sea?18.51:eyes.z
 if(!walking&&!home){x=p.x;z=p.z}
 if(t.arrival&&(!walking||home||sea||hypot(eyes.x-t.arrival[0],eyes.z-t.arrival[1])>.69))t.arrival=null
 if(t.arrival){x=t.arrival[2];z=t.arrival[3]}
 const range=hypot(x-p.x,z-p.z)
 if(home&&range<.254){
  t.returning=false;t.steps=[];t.next=0;k.travel=0;k.delay=0;k.dwell=0;k.toPorch=false;k.heading=0
  return
 }
 t.timer-=dt
 if(t.timer<=0&&(t.lastX!==x||t.lastZ!==z||t.next<t.steps.length||t.timer<=-2)){
  groundGraph??=makeGroundGraph()
  t.lastX=x;t.lastZ=z;t.steps=groundGraph(p,x,z);t.next=0;t.timer=.45
 }
 let run=range>(home?.098:sea?.49:t.arrival?.25:t.paused?1.82:1.15)&&k.delay===0&&t.next<t.steps.length
 t.paused=!run
 let point=t.steps[t.next]||V(x,0,z)
 let desired=run?Math.atan2(point.z-p.z,p.x-point.x):Math.atan2((sea?x:eyes.x)-p.x,(sea?z:eyes.z)-p.z)+.11
 let diff=desired-PI/2-k.heading
 k.heading+=Math.atan2(sin(diff),cos(diff))*(1-exp(-12*dt))
 k.stand=mix(k.stand,run?1:0,1-exp(-6*dt))
 let amount=run&&k.stand>.58?dt*clamp(.95+.69*range,1.59,5.81):0
 while(amount>.0001&&t.next<t.steps.length){
  point=t.steps[t.next]
  let distance=hypot(point.x-p.x,point.z-p.z),d=min(distance,amount)
  if(distance>.00001){p.x+=d*(point.x-p.x)/distance;p.z+=d*(point.z-p.z)/distance}
  amount-=d;k.stride+=d*6.17
  if(distance<=d+.0001)t.next++
 }
 const stepSurface=walkFloor(p.x,p.z)
 p.y=mix(p.y,stepSurface+.035+.017*k.stand*sin(k.stride*2),1-exp(-29.2*dt))
 if(range<3.2)k.wake=max(k.wake,1.2)
}

