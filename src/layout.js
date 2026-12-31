import { align, breadth, lengthOf } from './match.js'

export const limits=Object.freeze({ frames:100, pixels:64_000_000, single:24_000_000, side:16_384, masks:160, long:400_000 })
export const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi))
export function validSize(w,h) {
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>limits.side||h>limits.side||w*h>limits.single) throw Error('size')
}

export function sameImage(a,b) {
  if(!a||!b||a.width!==b.width||a.height!==b.height) return false
  const p=a.data,q=b.data
  for(let i=0;i<p.length;i++) if(p[i]!==q[i]) return false
  return true
}

function hint(a,b) {
  return a.run && a.run===b.run && Number.isInteger(a.pos) && b.pos>a.pos ? b.pos-a.pos : undefined
}

export function autoPair(frames,i,axis) {
  const a=frames[i],b=frames[i+1]
  return align(a,b,axis,(a.axis??0)===axis&&(b.axis??0)===axis ? hint(a,b) : undefined)
}

export function connect(frames,axis=0,plain=false) {
  const joins=frames.slice(1).map((_,i)=>plain ? {a:lengthOf(frames[i],axis),b:0,kind:'manual'} : autoPair(frames,i,axis))
  // Closely spaced cuts or a contained frame can leave a middle frame with
  // no positive span. Slide the cut within the overlap before giving up.
  for(let i=1;i<joins.length;i++) {
    const j=joins[i], gap=joins[i-1].b-j.a+1
    if(gap<=0) continue
    const h=lengthOf(frames[i],axis), k=lengthOf(frames[i+1],axis)
    if(j.a+gap<=h && j.b+gap<k) joins[i]={a:j.a+gap,b:j.b+gap,kind:'check'}
    else joins[i]={a:h,b:0,kind:'apart'}
  }
  return joins
}

export function bounds(frames,joins,i,axis=0) {
  const h=lengthOf(frames[i],axis), k=lengthOf(frames[i+1],axis)
  return { minA:(joins[i-1]?.b??0)+1, maxA:h, minB:0, maxB:(joins[i+1]?.a??k)-1 }
}

export function rect(x,y,w,h) {return {x,y,w,h}}
export function intersect(a,b) {
  const x=Math.max(a.x,b.x), y=Math.max(a.y,b.y)
  const w=Math.min(a.x+a.w,b.x+b.w)-x,h=Math.min(a.y+a.h,b.y+b.h)-y
  if(w>0 && h>0) return rect(x,y,w,h)
}
function valid(r,w,h) {
  return r && [r.x,r.y,r.w,r.h].every(Number.isSafeInteger) && r.x>=0 && r.y>=0 &&
    r.w>0 && r.h>0 && r.x+r.w<=w && r.y+r.h<=h
}

// All rectangles are half open. Crop and masks stay in full output coordinates.
// A join drops a suffix of the earlier frame and a prefix of its successor.
export function layout(frames,joins,axis=0,crop=null,masks=[]) {
  if(!frames.length||frames.length>limits.frames||joins.length!==frames.length-1||![0,1].includes(axis)) throw Error('length')
  const wide=breadth(frames[0],axis)
  let total=0, count=0
  const parts=frames.map((frame,i)=>{
    const {width:w,height:h}=frame
    validSize(w,h)
    if ((count+=w*h)>limits.pixels || frame.data?.length!==4*w*h) throw Error('budget')
    if(breadth(frame,axis)!==wide) throw Error('width')
    const size=lengthOf(frame,axis)
    const from=i ? joins[i-1].b : 0, end=i<joins.length ? joins[i].a : size
    if(!Number.isInteger(from)||!Number.isInteger(end)||from<0||from>=end||end>size) throw Error('range')
    const r=axis ? rect(total,0,end-from,h) : rect(0,total,w,end-from)
    total+=end-from
    return {...r,frame,from,end,sx:axis?from:0,sy:axis?0:from}
  })
  if(total>limits.long) throw Error('long')
  const full=rect(0,0,axis?total:wide,axis?wide:total)
  const area=crop||full
  if(!valid(area,full.w,full.h)||masks.length>limits.masks||masks.some(r=>!valid(r,full.w,full.h))) throw Error('crop')
  return {parts,axis,full,area,masks,width:area.w,height:area.h}
}

// Paint only the requested band. Redactions are opaque RGB substitutions
// before an encoder ever sees bytes. No vector or metadata overlay is used.
export function pixels(plan,top=0,height=plan.height) {
  const {width,area,parts,masks}=plan
  if(!Number.isInteger(top)||!Number.isInteger(height)||top<0||height<1||top+height>plan.height) throw Error('range')
  const tile=rect(area.x,area.y+top,width,height)
  const data=new Uint8ClampedArray(width*height*4)
  for(const part of parts) {
    const hit=intersect(tile,part)
    if(!hit) continue
    const {frame,sx,sy}=part, {data:src,width:stride}=frame
    let a=((hit.y-part.y+sy)*stride+(hit.x-part.x+sx))*4
    let b=((hit.y-tile.y)*width+hit.x-tile.x)*4
    if (stride===width && hit.w===width) data.set(src.subarray(a,a+hit.h*width*4),b)
    else for(let y=0;y<hit.h;y++,a+=stride*4,b+=width*4) data.set(src.subarray(a,a+hit.w*4),b)
  }
  const words=new Uint32Array(data.buffer)
  for(const r of masks){
    const hit=intersect(r,tile)
    if(!hit) continue
    let p=(hit.y-tile.y)*width+hit.x-tile.x
    for(let i=0;i<hit.h;i++,p+=width) words.fill(0xff191919,p,p+hit.w)
  }
  return {width,height,data}
}
