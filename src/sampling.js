import { align, profile } from './match.js'
import { limits, clamp, sameImage, validSize, rect } from './layout.js'

export function stopped(signal) {
  if(signal?.aborted) throw new DOMException('Cancelled','AbortError')
}

// A tab encoder may switch resolution under load. Map the same normalized
// selection to each decoded frame. A different aspect needs a new selection.
export function videoRegion(full,area,width,height){
  validSize(width,height)
  if(width===full.w&&height===full.h)return area
  const sx=width/full.w,sy=height/full.h
  if(Math.abs(sx-sy)>.01*Math.max(sx,sy))throw Error('rotation')
  return rect(area.x*sx,area.y*sy,area.w*sx,area.h*sy)
}

function stationary(first,second,axis) {
  const a=profile(first,axis), b=profile(second,axis)
  if(a.w!==b.w || a.h!==b.h) throw Error('size')
  const limit=Math.max(6,Math.floor(a.pixels.length*.0015))
  let changes=0
  for(let i=0;i<a.pixels.length;i++){
    if(Math.abs(a.pixels[i]-b.pixels[i])>18 && ++changes>limit) return false
  }
  return true
}

// Decode by position rather than wall-clock playback. Buffer at most one
// tentative keyframe. If the next seek jumps too far, try shorter steps.
// Unverifiable jumps remain as separate frames for explicit visual review.
export async function sample(read,duration,{axis=0,signal,progress=()=>{},budget=limits.pixels}={}) {
  if(!Number.isFinite(duration)||duration<=0||duration>120) throw Error('duration')
  const frames=[]
  let used=0, count=0, anchor, prior, time=0
  const fetch=async t=>{
    stopped(signal)
    if(++count>800) throw Error('samples')
    const frame=await read(t)
    stopped(signal)
    return frame
  }
  function add(frame){
    if(frames.length>=limits.frames || (used+=frame.width*frame.height)>budget) throw Error('budget')
    frames.push(frame)
    anchor=frame
    prior=null
  }
  add(await fetch(0))
  const span=axis?anchor.width:anchor.height
  const stride=clamp(duration/250,.32,.55)
  while(time<duration){
    let t=Math.min(duration,time+stride)
    for(;;) {
      const frame=await fetch(t)
      if(stationary(anchor,frame,axis)) { prior=null; break }
      let match=align(anchor,frame,axis)
      if((match.kind==='apart' || match.a-match.b>span*.62) && prior) {
        add(prior)
        if(stationary(anchor,frame,axis)) break
        match=align(anchor,frame,axis)
      }
      const delta=match.a-match.b
      if((match.kind==='apart'||delta>span*.66) && t-time>.085){
        t=(t+time)/2
        continue
      }
      if(delta===0 && match.kind!=='apart'){
        if(t===duration && prior && !sameImage(anchor,prior)) add(prior)
        break
      }
      if(delta>=span*.33 || t===duration) add(frame)
      else prior=frame
      break
    }
    time=t
    progress(t/duration,frames.length)
  }
  if(frames.length===1) throw Error('still')
  return frames
}
