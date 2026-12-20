// Miya and the cat share the elevation/doorway graph. Miya uses human clearances,
// weighted walking paths, and swept tests for direct steering.
const miyaPillars=[
 [-10.41,-8.18,.47],[7.69,-11.64,.53],[-1.04,5.18,.57],[4.15,4.73,.6],[-5.96,1.99,.53],[6.69,-.09,.54],
 
 [-5.37,-10.89,.47],[1.8,-11.72,.48],[5.07,-12.43,.45],[-4.86,-20.1,.51],[-9.95,-10.68,.47],
 [10.15,-6.31,.64],[10.09,-1.24,.65],[14.91,1.73,.59],[18.14,.71,.55],
 [13.19,-10.81,.55],[20.39,-9.38,.56],[10.93,-10.36,.54],[7.03,-10.29,.52]
]
function residentObstacle(x,y,z){
 if(y<.19||z>22.38||z>15.04&&abs(x-jetX)<.93&&abs(x-jetX)>.52)return true
 if(z< -14.63&&deckEdge(x,z)>-.28&&stairEdge(x,z)>-.267){
  // Join the upper flight and the deck across their common edge.
  if(abs(x-deckX)>.34||abs(z-bendZ)>.59)return true
 }
 if(x< -2.56&&z< -21.28)return true
 if(z< -9.85&&z> -14.63&&x< -10.26)return true
 if(z< -11.2&&z> -14.63&&x> -5.78&&x<2.72&&pondRadius(x,z)<1.19)return true
 if(z> .73&&z<3.56&&min(abs(x+5.54),abs(x+2.51))<.26)return true
 if(z< -7.2&&z> -9.62&&abs(x+2.05)>.71&&abs(x+2.05)<1.29)return true
 if(z> .76&&z<1.28&&x> -2.63&&x<5.6||z>.66&&z<1.23&&x< -5.39&&x> -7.23)return true
 if(abs(x-4.32)<1.03&&abs(z-14.63)<.39||abs(x-swingX)<.94&&abs(z-swingZ)<1.56)return true
 if(abs(x-gx)<1.14&&abs(z-gz+2.07)<.53)return true
 for(let [u,v,dx,dz,len] of gardenRails){
  let a=x-u,b=z-v,p=clamp(dx*a+dz*b,0,len)
  if((a-p*dx)**2+(b-p*dz)**2<.128)return true
 }
 for(let [u,v,r] of miyaPillars)if((x-u)**2+(z-v)**2<r*r)return true
 return false
}
let miyaMap
const fixedPillars=miyaPillars.length
function walkingMap(){
 if(!miyaMap){
  miyaPillars.length=fixedPillars
  for(let t of targets)if(t.move&&t.name.startsWith('花盆')&&t.p.y-t.h*.5<walkFloor(t.p.x,t.p.z)+.22){
   miyaPillars.push([t.p.x,t.p.z,t.r.x*.83+.208])
  }
  miyaMap=makeGroundGraph(true)
 }
 return miyaMap
}
function afterRelocation(o){
 if(!o.name.startsWith('花盆'))return
 miyaMap=null
 const next=miya.points.at(-1)
 if(next&&!requestWalk(next.x,next.z,miya.goal,miya.mode))endTrip(miya.mode==='auto'?'auto':'stay')
}
function residentPaths({n,step,size,X,Z,heights,edges,directions,nearest}){
 const cost=new Float32Array(size),parent=new Int32Array(size),heap=new Int32Array(size),rank=new Int32Array(size),f=new Float32Array(size),g=new Float32Array(size)
 const index=(x,z)=>Math.round((x-X(0))/step)+n*Math.round((z-Z(0))/step)
 for(let i=0;i<size;i++){
  if(!edges[i])continue
  let x=X(i),z=Z(i)
  let road=inside(x,z)||heights[i]===F||z>10||z< -14||abs(x+4.02)<1.26&&z<6||pathDist(x,z)<.02
  const edgeBias=stairEdge(x,z)<0?.68*clamp(1+stairEdge(x,z)/stairR):0
  cost[i]=edgeBias+(road?1:1+smooth(0,1.22,pathDist(x,z))*.87)+(edges[i]===255?0:.53)
 }
 // A diagonal leg is allowed only when both adjoining steps are clear.
 function clear(x,z,u,v){
  if(x< -15.8||x>24||z< -25||z>23)return false
  let i=index(x,z)
  if(!edges[i])return false
  let count=Math.ceil(hypot(u-x,v-z)/.061)
  for(let j=1;j<=count;j++){
   let k=index(mix(x,u,j/count),mix(z,v,j/count))
   if(k===i)continue
   let d=directions.indexOf(k-i)
   if(d<0||!(edges[i]&(1<<d)))return false
   i=k
  }
  return true
 }
 let count=0
 function liftNode(i){
  let j=rank[i]||++count
  while(j>1&&f[i]<f[heap[j>>1]]){
   heap[j]=heap[j>>1];rank[heap[j]]=j;j>>=1
  }
  heap[j]=i;rank[i]=j
 }
 function take(){
  let result=heap[1],i=heap[count--],j=1
  while(2*j<=count){
   let k=j*2
   if(k<count&&f[heap[k+1]]<f[heap[k]])k++
   if(f[i]<=f[heap[k]])break
   heap[j]=heap[k];rank[heap[j]]=j;j=k
  }
  if(count){heap[j]=i;rank[i]=j}
  rank[result]=-1
  return result
 }
 function routeTo(p,x,z,reach=1.21){
  const start=nearest(p.x,p.z),end=nearest(x,z)
  if(start<0||end<0||hypot(X(end)-x,Z(end)-z)>reach)return []
  g.fill(Infinity);rank.fill(0);count=0;g[start]=0;f[start]=0;liftNode(start)
  let best=start,miss=Infinity
  while(count){
   let i=take(),r=(X(i)-x)**2+(Z(i)-z)**2
   if(r<miss){best=i;miss=r}
   if(i===end)break
   for(let j=0;j<8;j++){
    if(!(edges[i]&(1<<j)))continue
    let k=i+directions[j]
    if(rank[k]<0)continue
    let value=g[i]+(j<4?1:Math.SQRT2)*cost[k]+abs(heights[k]-heights[i])*.9
    if(value>=g[k])continue
    g[k]=value;f[k]=value+hypot(X(k)-X(end),Z(k)-Z(end))/step;parent[k]=i;liftNode(k)
   }
  }
  if(miss>reach*reach)return []
  let raw=[]
  for(let k=best;k!==start;k=parent[k])raw.push(k)
  raw.reverse()
  let points=[],a=p.x,b=p.z
  for(let j=0;j<raw.length;){
   let h=min(j+9,raw.length-1)
   while(h>j&&!clear(a,b,X(raw[h]),Z(raw[h])))h--
   let k=raw[h];a=X(k);b=Z(k)
   points.push(V(a,heights[k],b));j=h+1
  }
  return points
 }
 return {routeTo,clear,valid:(x,z)=>!!edges[index(x,z)]}
}
function miyaClickPoint(x,y){
 const ray=cast(x,y)
 if(ray.direction.y>=-.009)return null
 const p=V()
 let distance=max(0,(ray.origin.y-10.2)/-ray.direction.y)
 const step=.085
 for(;distance<128;distance+=step){
  ray.at(distance,p)
  if(p.y<.14)return null
  if(p.x< -16||p.x>24||p.z< -26||p.z>23)continue
  const floor=walkFloor(p.x,p.z)
  if(p.y>floor+.033)continue
  if(floor<.19||pondRadius(p.x,p.z)<1)return null
  return p
 }
 return null
}
