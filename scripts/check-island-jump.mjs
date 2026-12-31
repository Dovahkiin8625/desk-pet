import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
function source(file,start,end){
 const s=readFileSync(new URL('./island/'+file+'.js',import.meta.url),'utf8')
 const a=start?s.indexOf(start):0,b=end?s.indexOf(end,a):s.length
 assert.ok(a>=0&&b>a,file)
 return s.slice(a,b)
}
// Run the production height field and movement integrator without WebGL.
const sim=runInNewContext([
 source('base','const {sin','const renderer'),
 source('land',null,'const N='),
 source('house','function inside','function wing'),
 source('app','function walkFloor','function canStand'),
 source('companion','function makeGroundGraph','function callCat'),
 source('miya-path'),
 source('miya','function residentY','function endTrip'),
 source('miya','function slideWalk','function residentPace'),
 `const targets=[],miya={},resident={set(x,y,z){Object.assign(this,{x,y,z})}}
 const gx=16.56,gz=-6.53,jetX=6.21,jetY=.604,F=H+1.31,swingX=19.84,swingZ=-1.65
 const barriers=[{x:0,z:7,w:5,d:.18,top:7.5},{x:8,z:9,w:4,d:.12,top:ground(8,9)+.48}]
 const gardenRails=[[3.58,8.21,cos(-.52),sin(-.52),4.88]]
 const map=walkingMap()
 ;({resident,miya,advanceJump,slideWalk,residentY,map,cancelJump})`
].join('\n'))
const {resident:p,miya:m,advanceJump,slideWalk,residentY,map,cancelJump}=sim
function start(x,z){
 cancelJump()
 p.set(x,residentY(x,z),z)
 assert.ok(map.valid(x,z),'invalid start '+[x,z])
 m.jump=.001
}
function jump(x,z,vx,vz,fps=60){
 start(x,z)
 let airborne=false
 for(let i=0;i<fps*3&&m.jump;i++){
  advanceJump(1/fps,vx,vz)
  if(m.flight)airborne=true
  else if(airborne)break
 }
 assert.ok(airborne&&!m.flight)
 assert.ok(map.valid(p.x,p.z))
 assert.ok(Math.abs(p.y-residentY(p.x,p.z))<.001)
}
start(12.5,2.27)
for(let i=0;i<100;i++)slideWalk(0,.03)
assert.ok(p.z<3,'fixture must reach the steep walking edge')
for(const fps of [15,30,60,144]){
 jump(12.5,2.27,0,1.28,fps)
 assert.ok(p.z>3.4&&p.y<2,'walk jump down the orchard slope')
 jump(12.5,2.27,0,3.35,fps)
 assert.ok(p.z>5,'running jump reaches the beach slope')
 jump(8,7.12,0,3.35,fps)
 assert.ok(p.z>9.5,'low obstacle')
 jump(0,5.7,0,3.35,fps)
 assert.ok(p.z<7,'wall')
}
jump(12,3.6,0,-3.35)
assert.ok(p.z<2.3,'uphill')
jump(12,2.4,0,0)
assert.equal(p.z,2.4)
jump(12,2.4,-1.6,2.93)
assert.ok(p.z>4&&p.x<11,'diagonal descent')
jump(5,5.1,1.67,2.9)
assert.ok(p.z>7.5,'garden fence')
jump(3,17,0,3.35)
assert.ok(p.z<20,'water boundary')
jump(3.5,.45,0,3.35)
assert.ok(p.z>2&&p.y<4,'porch drop')
start(3.5,.45)
for(let i=0;i<120&&!m.flight?.carry;i++)advanceJump(1/120,0,3.35)
assert.ok(m.flight?.carry)
while(m.flight)advanceJump(1/60,0,0)
assert.ok(map.valid(p.x,p.z)&&p.z>1.35,'released above rail')
start(12.5,2.27)
advanceJump(.63,0,3.35)
assert.ok(m.flight)
cancelJump()
assert.ok(!m.jump&&!m.flight&&map.valid(p.x,p.z)&&p.y===residentY(p.x,p.z))
console.log('Island jump collisions passed at 15/30/60/144 FPS')
