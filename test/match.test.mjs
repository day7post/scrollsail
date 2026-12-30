import test from 'node:test'
import assert from 'node:assert/strict'
import { align } from '../src/match.js'
import { picture,rng } from './data.js'
import { scene,flip } from './pages.js'

test('fixed edges, flat bars, gradients, chats and scanned text align across offsets and noise',()=>{
  let checked=0, flagged=0
  for(const [seed,stride,max] of [[378578,93,100],[310126,213,135]]){
    const cases=process.env.SCROLLSAIL_STRESS ? Array.from({length:max},(_,i)=>i) : [0,3,28,42,76,99]
    for(const pattern of ['dense','text','bars','chat','photo']) for(const noise of [0,6,14]){
      for(const i of cases) {
        const {first,next,h,scroll,top,tail}=scene(seed+i*stride,pattern,noise)
        const r=align(first,next)
        assert.equal(r.a-r.b,scroll,[seed,pattern,i,noise,scroll,r.kind].join('/'))
        assert.ok(r.b>=top && r.a<=h-tail)
        if(i%7===0) assert.deepEqual(align(flip(first),flip(next),1),r)
        if(r.kind!=='matched') flagged++
        checked++
      }
    }
  }
  console.log('Generated capture pairs',checked,'marked for review',flagged)
})

test('codec noise localized to static header and footer text does not create spurious joins',()=>{
  const r=rng(44894)
  for(let i=0;i<100;i++){
    const w=143+r(95),h=225+r(160),top=28+r(12),tail=20+r(13),d=20+r(Math.floor(.45*h))
    const tags=Uint32Array.from({length:h*2},()=>r(1<<24))
    function frame(offset){
      return picture(w,h,(x,y)=>{
        if(y<top||y>=h-tail){
          const row=y<top ? y : h-1-y
          const text=row>=7&&row<=15&&x>12&&x<62&&x%5<3
          const luminance=(text ? 214:35)+(text && offset ? r(13)-6 : 0)
          return luminance*0x010101
        }
        const k=tags[y+offset]
        return (y+offset)%18<7 && x>20 && x<64+k%53 && k&(1<<(x%20))?0x203543:0xf2f9fc
      })
    }
    const a=frame(0),b=frame(d)
    const cut=align(a,b)
    assert.equal(cut.a-cut.b,d,JSON.stringify({i,cut,d}))
    assert.ok(cut.b>=top && cut.a<=h-tail)
  }
})

test('unrelated textures and identical flat areas never gain automatic confidence',()=>{
  const r=rng(9202)
  for(let k=0;k<85;k++){
    const width=60+r(100), height=75+r(255)
    for(const fn of [()=>r(1<<24),()=>0xffffff,()=>0x676767]){
      const a=picture(width,height,fn),b=picture(width,height,fn)
      assert.deepEqual(align(a,b),{a:height,b:0,kind:'apart'})
      const hint=1+r(height-5), j=align(a,b,0,hint)
      assert.equal(j.a-j.b,hint)
    }
  }
})

test('repeated lists require review or a measured browser position',()=>{
  for(let period=6;period<50;period++){
    const draw=offset=>picture(138,period*7,(x,y)=>(y+offset)%period<period/2 && x%7 ? 0x123456 : 0xffffff)
    const a=draw(0),b=draw(3)
    assert.notEqual(align(a,b).kind,'matched')
    const d=2*period+3
    const j=align(a,b,0,d)
    assert.equal(j.a-j.b,d)
  }
})
