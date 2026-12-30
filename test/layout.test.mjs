import test from 'node:test'
import assert from 'node:assert/strict'
import { picture,rng,windowOf } from './data.js'
import { flip } from './pages.js'
import { layout,pixels,connect,sameImage,rect,bounds,limits } from '../src/layout.js'
import { pageTiles,save } from '../src/export.js'

test('arbitrary crops, masks, horizontal and vertical joins match a per-pixel reference',()=>{
  const r=rng(9476)
  for(let trial=0;trial<320;trial++){
    const w=1+r(75),h=1+r(68),n=1+r(8),step=1+r(h)
    const doc=picture(w,h+(n-1)*step,()=>r(1<<24)), axis=trial%2
    const expected=axis?flip(doc):doc
    const frames=Array.from({length:n},(_,i)=>windowOf(doc,i*step,h)).map(f=>axis?flip(f):f)
    const cut=r(h-step+1)
    const joins=frames.slice(1).map(()=>({a:step+cut,b:cut}))
    function region(){
      const x=r(expected.width),y=r(expected.height)
      return rect(x,y,1+r(expected.width-x),1+r(expected.height-y))
    }
    const crop=region(),masks=Array.from({length:r(12)},region)
    const plan=layout(frames,joins,axis,crop,masks)
    const want=picture(crop.w,crop.h,(i,j)=>{
      const x=i+crop.x,y=j+crop.y
      if(masks.some(m=>x>=m.x && y>=m.y && x<m.x+m.w && y<m.y+m.h)) return 0x191919
      const p=(y*expected.width+x)*4, d=expected.data
      return d[p]*65536+d[p+1]*256+d[p+2]
    })
    assert.deepEqual(pixels(plan),want)
    let p=0
    while(p<plan.height){
      const k=Math.min(plan.height-p,1+r(17))
      assert.deepEqual(pixels(plan,p,k),windowOf(want,p,k))
      p+=k
    }
    for(let i=0;i<joins.length;i++){
      const {minA,maxA,minB,maxB}=bounds(frames,joins,i,axis)
      assert.ok(joins[i].a>=minA&&joins[i].a<=maxA&&joins[i].b>=minB&&joins[i].b<=maxB)
    }
  }
})

test('all PDF pages tile the visible rectangle exactly once with no dimension overshoot',()=>{
  const r=rng(4800)
  for(let i=0;i<200;i++){
    const a=4+r(170),b=a+r(a*9)
    const img=picture(i%2 ? a : b, i%2 ? b : a, ()=>r(1<<24))
    const plan=layout([img],[])
    const {pw,ph,pages,scale}=pageTiles(plan)
    let start=0
    for(const page of pages){
      assert.ok(page.width*scale<=pw+1e-7 && page.height*scale<=ph+1e-7)
      assert.equal(i%2 ? page.area.y : page.area.x,start)
      start+=i%2 ? page.height : page.width
    }
    assert.equal(start,b)
  }
})

test('no invalid rectangle, dimension, count or byte size can reach an encoder',async()=>{
  const frame=picture(40,120,()=>0xffffff)
  for (const r of [rect(-1,0,1,1),rect(0,0,41,120),rect(0,0,0,1),rect(2,2,.1,3),rect(NaN,0,1,1)]){
    assert.throws(()=>layout([frame],[],0,r))
    assert.throws(()=>layout([frame],[],0,null,[r]))
  }
  for(const n of [-1,0,NaN,Infinity,3.5,limits.side+1]) assert.throws(()=>layout([{...frame,width:n}],[]))
  assert.throws(()=>layout([{...frame,data:new Uint8Array(12)}],[]))
  assert.throws(()=>layout(Array(limits.frames+1).fill(frame),Array(limits.frames).fill({a:120,b:0})))
  assert.throws(()=>layout([frame],[],0,null,Array(limits.masks+1).fill(rect(0,0,1,1))))
  const signal=AbortSignal.abort()
  for(const type of ['png','pdf','jpeg']) await assert.rejects(save(layout([frame],[]),type,{signal}),{name:'AbortError'})
})

test('every byte participates in duplicate detection and plain joins retain every scanline',()=>{
  const r=rng(404)
  for(let n=0;n<200;n++){
    const a=picture(32,37,()=>r(1<<24)),b=windowOf(a,0,37)
    assert.ok(sameImage(a,b))
    b.data[r(b.data.length)]^=1
    assert.equal(sameImage(a,b),false)
    const frames=[a,b,a],joins=connect(frames,0,true)
    assert.equal(layout(frames,joins).height,111)
    assert.doesNotThrow(()=>layout(frames,connect(frames)))
  }
})
