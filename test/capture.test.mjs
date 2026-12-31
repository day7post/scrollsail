import test from 'node:test'
import assert from 'node:assert/strict'
import { cropBox,nextPosition,pngBytes } from '../src/capture.js'
import { rng } from './data.js'
import { limits } from '../src/layout.js'

test('bounded panel crops and DPR rounding keep both corners inside the actual screenshot',()=>{
  const r=rng(17)
  for(let i=0;i<20000;i++){
    const vw=300+r(1400),vh=300+r(800)
    const x=r(vw-16)+.25, y=r(vh-30)+.5
    const w=8+r(Math.floor(vw-x-7)),h=18+r(Math.floor(vh-y-17))
    const ratio=[.8,1,1.1,1.25,1.5,2,2.75][i%7]
    const width=Math.round(vw*ratio),height=Math.round(vh*ratio)
    const b=cropBox({vw,vh,x,y,w,h},width,height)
    assert.equal(b.ratio,height/vh)
    const across=cropBox({vw,vh,x,y,w,h},width,height,1)
    assert.deepEqual(across,{...b,ratio:width/vw})
    assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=width&&b.y+b.h<=height)
    assert.ok(Math.abs(b.x-x*width/vw)<=.51 && Math.abs(b.y-y*height/vh)<=.51)
    assert.ok(Math.abs(b.w-w*width/vw)<=1 && Math.abs(b.h-h*height/vh)<=1)
    for(const invalid of [{x:-1},{vw:NaN},{w:vw+1},{h:-4},{y:Infinity}])
      assert.throws(()=>cropBox({vw,vh,x,y,w,h,...invalid},width,height),/region/)
  }
})

test('rounded bitmap extents never accumulate into long-scroll displacement errors at fractional scales',()=>{
  const r=rng(20721)
  for(let i=0;i<5000;i++){
    const dpr=[.8,1,1.1,1.25,1.5,1.75,2.5][i%7],vw=421+r(1301),vh=381+r(743)
    const box={vw,vh,x:78+3/dpr,y:51+3/dpr,w:302,h:256,dpr}
    const width=Math.round(vw*dpr),height=Math.round(vh*dpr)
    const axis=i%2
    const p=cropBox(box,width,height,axis)
    assert.equal(p.x,Math.round(78*dpr)+3)
    assert.equal(p.y,Math.round(51*dpr)+3)
    const points=Array.from({length:48},(_,k)=>Math.round(k*113.4*dpr))
    let total=0
    for(const [k,j] of points.entries()) if(k)
      total+=Math.round(j/dpr*p.ratio)-Math.round(points[k-1]/dpr*p.ratio)
    assert.equal(total,points.at(-1))
    assert.equal(cropBox({...box,dpr:4},width,height,axis).ratio,axis?width/vw:height/vh)
  }
})

test('capture either covers every row monotonically with overlap or explicitly reports truncation',()=>{
  const r=rng(117)
  for(let i=0;i<4500;i++){
    const box={h:40+r(950)},limit=r(box.h*70),width=40+r(1920)
    let pos=0,last
    for(let count=1;;count++){
      assert.ok(count<=limits.frames)
      const used=width*box.h*count
      const {next,partial}=nextPosition({box,pos,end:limit,limit},last,count,used)
      const horizontal=nextPosition({box:{w:box.h},axis:1,pos,end:limit,limit},last,count,used)
      assert.deepEqual(horizontal,next==null?{partial}:{next})
      if(next==null){
        if(partial)assert.ok(count===limits.frames||used>=limits.pixels)
        else assert.equal(pos,limit)
        break
      }
      assert.ok(next>pos&&next-pos<=box.h*.5&&next<=limit)
      last=pos;pos=next
    }
    for(const end of [limit+1,limit+99,limit+5000]) {
      assert.equal(nextPosition({pos:limit,box,end,limit},limit-1,3,0).partial,true)
    }
    for(const value of [-1,0,NaN,Infinity,box.h]) {
      assert.throws(()=>nextPosition({pos:value,box,end:limit,limit},0,2,0),/changed/)
    }
  }
})

test('binary payloads survive the one-frame Chrome message boundary, wrong MIME types fail closed',()=>{
  const r=rng(942)
  for(let len=1;len<2000;len+=17){
    const v=Uint8Array.from({length:len},()=>r(256))
    const b=Buffer.from(v).toString('base64')
    assert.deepEqual(pngBytes('data:image/png;base64,'+b),v)
    for(const mime of ['svg+xml','gif','jpeg','bmp'])assert.throws(()=>pngBytes('data:image/'+mime+';base64,'+b),/missing/)
  }
})
