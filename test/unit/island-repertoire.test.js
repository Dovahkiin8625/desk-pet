import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {repertoire} from '../../src/renderer/miya3d/repertoire.js'

function setup(t){
 const actor={variants:[{key:'idle41'},{key:'idle42'}],action:'idle',
  clips:{idle:{duration:4,tracks:{}}},time:0,duration:4,
  controller:new AbortController(),base:'https://example.invalid/'}
 const requests=[]
 t.mock.method(globalThis,'fetch',url=>{
  requests.push(url.pathname)
  return Promise.resolve(new Response(gzipSync(JSON.stringify({duration:3}))))
 })
 const library=repertoire(actor)
 function advance(seconds,hold=false){
  for(let i=0;i<seconds*16;i++){
   if(!library.tick(1/16,hold))actor.time=(actor.time+1/16)%actor.duration
  }
 }
 async function loaded(){
  for(let i=0;i<100&&library.base;i++){
   await new Promise(resolve=>setTimeout(resolve,2))
   library.tick(0)
  }
  assert.equal(library.key,'idle42')
 }
 return {actor,library,requests,advance,loaded}
}

test('idle 41 separates automatic takes, with two seconds on the last pose',async t=>{
 const {actor,library,requests,advance,loaded}=setup(t)
 advance(14)
 assert.equal(requests.length,0)
 advance(1)
 await loaded()
 advance(3)
 assert.equal(library.tick(.5),true)
 advance(1)
 assert.equal(library.key,'idle42')
 advance(.5)
 assert.equal(library.key,'idle41')
 assert.equal(actor.duration,4)
 advance(14)
 assert.equal(requests.length,1)
 advance(1)
 assert.equal(requests.length,2)
})

test('movement cancels pending loads and preserves the movement clock, fitting holds 41',async t=>{
 const {actor,library,advance,requests,loaded}=setup(t)
 advance(15)
 actor.action='walk'
 library.tick(.1)
 actor.action='idle'
 advance(30,true)
 assert.equal(requests.length,1)
 assert.equal(library.key,'idle41')
 advance(15)
 await loaded()
 actor.action='run';actor.duration=.73;actor.time=.4
 library.tick(.01)
 assert.equal(actor.duration,.73)
 assert.equal(actor.time,.4)
 assert.equal(actor.clips.idle.duration,4)
 actor.action='idle'
 advance(14)
 assert.equal(library.key,'idle41')
 assert.equal(requests.length,2)
})

test('manual clip selection stays pinned until fitting or moving',async t=>{
 const {library,advance,requests,loaded}=setup(t)
 library.select('idle42')
 await loaded()
 advance(30)
 assert.equal(library.key,'idle42')
 assert.equal(requests.length,1)
 advance(1,true)
 assert.equal(library.selection,'')
 assert.equal(library.key,'idle41')
})
