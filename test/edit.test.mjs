import test from 'node:test'
import assert from 'node:assert/strict'
import { design, History,inspect,moveFrame,adjust,distinct,fileName,byName } from '../src/model.js'
import { pixels,rect,bounds } from '../src/layout.js'
import { sample,videoRegion } from '../src/sampling.js'
import { rng,picture,windowOf } from './data.js'
import { flip } from './pages.js'

test('portable export names survive truncation, reserved devices and unpaired surrogates',()=>{
  const r=rng(723)
  for(const base of ['aux','Con','LPT9','Nul','COM¹','Prn','lpt³']) {
    for(const ext of ['',' ...','   .jpg','.txt',' .'])assert.ok(fileName(base+ext).startsWith('_'))
  }
  for(let i=0;i<2000;i++){
    const raw=Array.from({length:r(120)},()=>String.fromCodePoint(r(0x110000))).join('')
    const name=fileName('x'.repeat(i%61)+'🌅'+raw+' .')
    assert.ok(name.length>0 && name.length<=60)
    assert.doesNotMatch(name,/[\u0000-\u001f\u007f-\u009f<>:"/\\|?*\u202a-\u202e\u2066-\u2069\ud800-\udfff]|[. ]$/u)
    assert.equal(fileName(name),name)
  }
})

test('measured scroll positions disambiguate repeated full screens',()=>{
  for(let n=1;n<160;n++){
    const blank=picture(56,165,()=>0xffffff)
    const views=Array.from({length:5},(_,i)=>({...blank,run:'fixture',pos:n*i}))
    assert.equal(distinct(views.flatMap(f=>[f,f])).length,5)
    assert.equal(inspect(design(views)).height,165+4*n)
  }
})

test('history keeps only a suffix under two pixel budgets, counting shared sources once',()=>{
  const h=new History()
  const r=rng(876)
  // Shape-only frames stand in for very large typed arrays in layout validation.
  for(let k=0;k<200;k++){
    const height=50+r(4950)
    const f={width:4000,height,data:{length:16000*height}}
    h.commit(design([f]))
    for(let i=0;i<r(5);i++) h.commit({...h.state})
    const retained=new Set([...h.past,h.state].map(s=>s.frames[0]))
    assert.ok(h.past.length<=40 && [...retained].reduce((s,v)=>s+v.width*v.height,0)<=128e6)
  }
})

test('manual cuts stay positive and undo and redo reproduce data across randomly edited seams',()=>{
  const r=rng(340)
  for(const axis of [0,1]){
    const frames=Array.from({length:12},(_,i)=>picture(55,49,()=>i))
    const history=new History(design(frames,axis,true))
    for(let n=0;n<1200;n++){
      const k=r(frames.length-1), key=['a','b','move','separate'][r(4)]
      const state=history.state
      const updated=adjust(state,k,key,r(600)-300)
      if(key==='move') assert.equal(inspect(state).height+inspect(state).width,inspect(updated).height+inspect(updated).width)
      history.commit(updated)
      assert.ok(history.past.length<=40)
      const {minA,maxA,minB,maxB}=bounds(frames,updated.joins,k,axis)
      const {a,b}=updated.joins[k]
      assert.ok(a>=minA && a<=maxA && b>=minB && b<=maxB)
      history.travel(true)
      assert.equal(state,history.state)
      history.travel(false)
      assert.equal(updated,history.state)
    }
    for(const edit of [{masks:[rect(0,0,2,2)]},{crop:rect(0,0,2,2)}]){
      const locked={...history.state,...edit}
      for(const k of ['a','b','move','auto','separate']) assert.throws(()=>adjust(locked,0,k,5),/locked/)
    }
    history.reset()
    history.travel(true)
    assert.equal(history.state,null)
    assert.equal(history.past.length+history.future.length,0)
  }
})

test('filename ordering preserves ties, uses numeric runs and leaves the input untouched',()=>{
  const r=rng(7231)
  for(let i=0;i<150;i++){
    const frames=Array.from({length:1+r(80)},(_,k)=>{
      const n=r(25)
      return {name:'图 '+String(n).padStart(r(4),'0')+'.png',n,k}
    })
    const ordered=byName(frames)
    assert.deepEqual(ordered,frames.slice().sort((a,b)=>a.n-b.n||a.k-b.k))
    assert.deepEqual(byName(ordered),ordered)
    assert.ok(frames.every((f,j)=>f.k===j))
  }
})

test('reordering is a permutation, deduplication removes only identical neighbors',()=>{
  for(let count=1;count<18;count++){
    const frames=Array.from({length:count},(_,n)=>picture(4,8,()=>n+1))
    assert.deepEqual(distinct(frames.flatMap(f=>[f,f,f])),frames)
    if(count>1) assert.equal(distinct([...frames,frames[0]]).length,count+1)
    for(let i=0;i<count;i++)for(let j=0;j<count;j++){
      const next=moveFrame(frames,i,j)
      assert.equal(new Set(next).size,count)
      assert.equal(next[j],frames[i])
      assert.deepEqual(moveFrame(next,j,i),frames)
    }
  }
})

test('adaptive video sizes keep the normalized region while aspect changes fail closed',()=>{
  const r=rng(33873)
  for(let i=0;i<3000;i++){
    const full=rect(0,0,432+r(1380),400+r(1230))
    const x=r(full.w),y=r(full.h),area=rect(x,y,1+r(full.w-x),1+r(full.h-y))
    const scale=.55+r(150)/100
    const w=Math.round(full.w*scale),h=Math.round(full.h*scale)
    const src=videoRegion(full,area,w,h)
    for(const [k,size,ref] of [['x',w,full.w],['y',h,full.h],['w',w,full.w],['h',h,full.h]])
      assert.ok(Math.abs(src[k]/size-area[k]/ref)<1e-12)
    assert.throws(()=>videoRegion(full,area,w,h*2),/rotation/)
    if(Math.abs(full.w/full.h-1)>.03) assert.throws(()=>videoRegion(full,area,h,w),/rotation/)
  }
})

test('adaptive sampling recovers a full strip at different speeds, with still sections and pauses',async()=>{
  const r=rng(1208)
  for(let trial=0;trial<35;trial++){
    const w=48+r(60),h=127+r(68),total=3*h+r(h),axis=trial%2
    const doc=picture(w,total,()=>r(1<<24))
    const duration=.89+r(510)/100
    const progress=[]
    const frames=await sample(t=>{
      const pos=Math.round((total-h)*Math.max(0,Math.min(1,(t/duration-.08)/.8)))
      const f=windowOf(doc,pos,h)
      return axis?flip(f):f
    },duration,{axis,progress:t=>progress.push(t)})
    assert.equal(progress.at(-1),1)
    assert.deepEqual([...progress].sort((x,y)=>x-y),progress)
    const plan=inspect(design(frames,axis))
    assert.equal(plan.height+plan.width,total+w)
    assert.deepEqual(pixels(plan),axis?flip(doc):doc)
  }
})

test('a sparse recording can put its final distinct frame at the exact duration',async()=>{
  const r=rng(72061)
  for(let i=0;i<120;i++) {
    const duration=.5+r(9000)/1000,h=100+r(70),last=10+r(29)
    const doc=picture(64,h+last,()=>r(1<<24))
    const views=await sample(t=>windowOf(doc,t===duration?last:0,h),duration)
    assert.deepEqual(pixels(inspect(design(views))),doc)
  }
})

test('sampling aborts before a new read and rejects still, oversized and invalid recordings',async()=>{
  const r=rng(130), image=picture(80,100,()=>r(1<<24))
  for (const t of [0,-1,Infinity,NaN,121,400]) await assert.rejects(sample(()=>image,t),/duration/)
  for (const t of [.01,.2,1,5]) await assert.rejects(sample(()=>image,t),/still/)
  for (let turn=1;turn<=8;turn++) {
    const ctl=new AbortController()
    let reads=0
    await assert.rejects(sample(()=>{ if(++reads===turn) ctl.abort();return image },5,{signal:ctl.signal}),{name:'AbortError'})
    assert.equal(reads,turn)
  }
  const page=picture(80,400,()=>r(1<<24))
  for(let k=0;k<4;k++) await assert.rejects(sample(t=>windowOf(page,Math.floor(150*t),100),2,{budget:k*8000}),/budget/)
})
