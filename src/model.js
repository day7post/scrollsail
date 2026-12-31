import { layout,connect,clamp,bounds,autoPair,sameImage,limits } from './layout.js'

export const inspect=state=>layout(state.frames,state.joins,state.axis,state.crop,state.masks)
export const uncertain=j=>j.kind==='apart'||j.kind==='check'

export function fileName(value) {
  const safe=value.trim().normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f<>:"/\\|?*\u202a-\u202e\u2066-\u2069\ud800-\udfff]/gu,'_')
    .replace(/^(con|aux|prn|nul|lpt[0-9¹²³]|com[0-9¹²³]) *(?=\.|$)/i,'_$1')
  return safe.slice(0,60).replace(/[\ud800-\udbff]$/,'').replace(/[. ]+$/u,'')||'ScrollSail'
}

export function design(frames,axis=0,plain=false) {
  if(frames.length>limits.frames) throw Error('length')
  const state={frames,axis,joins:connect(frames,axis,plain),crop:null,masks:[]}
  inspect(state)
  return state
}

export function distinct(frames) {
  return frames.filter((f,i)=>!i || (f.run&&f.run===frames[i-1].run&&f.pos!==frames[i-1].pos) || !sameImage(f,frames[i-1]))
}

export function unlocked(state){
  if(state.masks.length || state.crop) throw Error('locked')
}

export function adjust(state,i,what,n) {
  unlocked(state)
  const {frames,joins,axis}=state
  if(!joins[i]) throw Error('range')
  const {minA,maxA,minB,maxB}=bounds(frames,joins,i,axis)
  let {a,b}=joins[i], kind='manual'
  if(what==='auto'){
    const m=autoPair(frames,i,axis)
    if(m.a<minA || m.b>maxB) throw Error('range')
    ;({a,b,kind}=m)
  } else if(what==='accept') {
    // Preserve exactly the reviewed pair of cuts.
  } else if(what==='separate'){ a=maxA; b=0 }
  else if(!Number.isInteger(n)) throw Error('range')
  else if(what==='a') a=clamp(n,minA,maxA)
  else if(what==='b') b=clamp(n,minB,maxB)
  else if(what==='move'){
    const d=clamp(n,Math.max(minA-a,minB-b),Math.min(maxA-a,maxB-b))
    a+=d; b+=d
  } else throw Error('range')
  return {...state,joins:joins.map((j,k)=>k===i?{a,b,kind}:j)}
}

const names=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'})
export const byName=frames=>frames.slice().sort((a,b)=>names.compare(a.name,b.name))

export function moveFrame(frames,at,to) {
  if(!Number.isInteger(at)||!Number.isInteger(to)||!frames[at]||!frames[to]) throw Error('range')
  const copy=frames.slice()
  copy.splice(to,0,...copy.splice(at,1))
  return copy
}

// No persistence. Each edit shares immutable source bytes. Loading a different
// project drops the whole history. Undo cannot bring a cleared project back.
export class History {
  constructor(initial=null) { this.reset(initial) }
  reset(state=null){
    if(state) inspect(state)
    this.state=state
    this.past=[]
    this.future=[]
  }
  commit(next) {
    inspect(next)
    if(this.state===next) return
    if(this.state) this.past.push(this.state)
    // A history of repeated re-crops can otherwise pin 40 independent
    // projects in RAM. Keep the newest suffix fitting two source budgets.
    const seen=new Set()
    let pixels=0,keep=0
    for(const state of [next,...this.past.slice(-40).reverse()]){
      for(const f of state.frames) if(!seen.has(f.data)){
        seen.add(f.data)
        pixels+=f.width*f.height
      }
      if(pixels>2*limits.pixels) break
      keep++
    }
    this.past.splice(0,this.past.length+1-keep)
    this.state=next
    this.future=[]
  }
  travel(undo) {
    const from=undo?this.past:this.future, to=undo?this.future:this.past
    if(!from.length) return
    to.push(this.state)
    this.state=from.pop()
  }
}
