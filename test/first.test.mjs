import test from 'node:test'
import assert from 'node:assert/strict'
import { align } from '../src/match.js'
import { layout,pixels } from '../src/layout.js'
import { picture,rng,windowOf } from './data.js'

test('overlapping cuts reconstruct every original pixel in order', () => {
  const r=rng(25)
  for(let k=0;k<64;k++){
    const w=48+r(51), h=70+r(55), step=20+r(h-40)
    const doc=picture(w,h+step*2,()=>r(1<<24))
    const frames=[0,step,step*2].map(y=>windowOf(doc,y,h))
    const joins=[align(frames[0],frames[1]),align(frames[1],frames[2])]
    assert.deepEqual(joins.map(j=>h-j.a+j.b),[h-step,h-step])
    assert.deepEqual(pixels(layout(frames,joins)),doc)
  }
})

test('an inverted or empty span cannot become part of the output',()=>{
  const a=picture(90,128,()=>0)
  for(const n of [-3,-1,0,129,130,NaN,0.5]) assert.throws(()=>layout([a,a],[{a:n,b:0}]))
  for(let i=1;i<100;i++) assert.throws(()=>layout([a,a,a],[{a:12,b:i},{a:i,b:12}]))
})
