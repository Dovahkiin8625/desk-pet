import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import * as T from 'three'

const source = file => readFileSync(new URL('../../scripts/island/'+file+'.js',import.meta.url),'utf8')
const V = (...args) => new T.Vector3(...args)
const clamp = (x,a,b) => Math.max(a,Math.min(b,x))
function scene(z,indoors=false){
 const bones={}
 function joint(id,x,y,z,parent){
  const node=bones[id]=new T.Bone()
  node.position.set(x,y,z)
  if(parent)bones[parent].add(node)
 }
 joint('hips',0,1,0)
 joint('spine',0,.2,0,'hips')
 joint('chest',0,.12,0,'spine')
 joint('head',0,.24,0,'chest')
 joint('leftUpperLeg',.1,0,0,'hips')
 joint('rightUpperLeg',-.1,0,0,'hips')
 joint('rightUpperArm',-.16,.06,0,'chest')
 joint('rightLowerArm',0,-.28,0,'rightUpperArm')
 joint('rightHand',0,-.25,0,'rightLowerArm')
 const rotor={kick:0}
 const targets=[{name:'wheel',observe:true,rotor,p:V(-.25,1.24,z)}]
 const idleMotion=runInNewContext(source('rest')+'\n'+source('gestures')+'\nidleMotion',{
  T,V,targets,miya:{},U:{indoors:{value:+indoors}},clamp,
  smooth:(a,b,x)=>{const v=clamp((x-a)/(b-a),0,1);return v*v*(3-2*v)},
  ...Object.fromEntries(['max','min','abs','sin','hypot'].map(k=>[k,Math[k]]))
 })
 const motion=idleMotion(id=>bones[id])
 for(let i=0;i<190;i++){
  for(const node of Object.values(bones))node.quaternion.identity()
  motion.sample(1/24,true,1)
  motion.hands()
 }
 return {motion,rotor}
}
test('Miya only spins a pinwheel within reach and yields to movement',()=>{
 const {motion,rotor}=scene(.39)
 assert.equal(motion.subject,'wheel')
 assert.equal(rotor.kick,9)
 motion.sample(0,false,1)
 assert.equal(motion.name,'')
 assert.equal(motion.subject,'')
 const far=scene(2)
 assert.equal(far.motion.subject,'wheel')
 assert.equal(far.rotor.kick,0)
})
test('Miya ignores props behind her and outdoors when inside',()=>{
 assert.equal(scene(-.4).motion.subject,'')
 assert.equal(scene(.4,true).motion.subject,'')
})
