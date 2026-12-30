import { cpus,platform,arch } from 'node:os'
import { performance } from 'node:perf_hooks'
import assert from 'node:assert/strict'
import { picture,rng,windowOf } from '../test/data.js'
import { align as dense } from '../test/reference.js'
import { align } from '../src/match.js'

const width=480,height=800,steps=[367,542,233],seed=8944,trials=5
const rand=rng(seed)
const original=picture(width,height+Math.max(...steps),(x,y)=>{
  if(y<90 || y%256>203) return rand(1<<24)
  const row=Math.floor(y/24)
  if(x<20 || x>450-row*67%240 || y%24<6 || y%24>19) return 0xfcfcff
  return (Math.floor(x/7)*31+row*11)%7<3 ? 0x1b3952 : 0xfcfcff
})
const pairs=steps.map(step=>[windowOf(original,0,height),windowOf(original,step,height)])
const median=a=>a.sort((a,b)=>a-b)[a.length>>1]
function measure(fn,fresh,batches){
  let check=0
  const start=performance.now()
  for(let trial=0;trial<batches;trial++){
    let i=0
    for(const [a,b] of pairs){
      const cut=fresh ? fn({...a},{...b}) : fn(a,b)
      assert.equal(cut.a-cut.b,steps[i++])
      check+=cut.a-cut.b
    }
  }
  assert.equal(check,batches*steps.reduce((s,n)=>s+n,0))
  return (performance.now()-start)/(batches*pairs.length)
}
const slow=[],first=[],repeat=[]
for(let i=-1;i<trials;i++){
  const t=measure(dense,false,1)
  const u=measure(align,true,20)
  const v=measure(align,false,30)
  if(i>=0){slow.push(t);first.push(u);repeat.push(v)}
}
const base=median(slow)
console.log(JSON.stringify({node:process.version,platform:platform(),arch:arch(),cpu:cpus()[0].model.trim(),
  width,height,steps,seed,trials,medianMsPerPair:{dense:base,uncached:median(first),cached:median(repeat)},
  speedup:{uncached:base/median(first),cached:base/median(repeat)}},null,2))
