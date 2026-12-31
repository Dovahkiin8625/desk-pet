import {test} from 'node:test'
import assert from 'node:assert/strict'
import {routineChoices} from '../../scripts/island/routine.js'

test('Miya follows island time, prioritizing shelter in bad weather',()=>{
 assert.equal(routineChoices(0,0,0)[0],'stretch')
 assert.equal(routineChoices(2,0,0)[0],'sunset')
 for(const weather of [2,3,5]){
  assert.deepEqual(routineChoices(1,weather,30),['tea','sofa','study'])
  assert.equal(routineChoices(3,weather,30)[0],'bed')
 }
})
test('Daytime behavior reflects the desktop mood',()=>{
 assert.equal(routineChoices(1,0,12)[0],'wave')
 assert.equal(routineChoices(1,0,-12)[0],'sofa')
 assert.equal(routineChoices(1,0,0)[0],'pond')
})
