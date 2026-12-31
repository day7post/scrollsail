import { limits,clamp,validSize } from './layout.js'

// Keep the capture geometry in CSS pixels until the actual screenshot size
// is known. Round the origin and scale the extent independently at any DPR.
export function cropBox(box,width,height,axis=0){
  const {x,y,w,h,vw,vh}=box
  if(![x,y,w,h,vw,vh,width,height].every(Number.isFinite) || vw<=0 || vh<=0 ||
    w<1||h<1||x<-.1||y<-.1||x+w>vw+.1||y+h>vh+.1) throw Error('region')
  // A 790 CSS pixel viewport at 125% has a 988 pixel bitmap. Using
  // 988/790 for a long scroll would add a pixel every 1,580 CSS pixels.
  const native=box.dpr>0 && Math.abs(width-vw*box.dpr)<=1 && Math.abs(height-vh*box.dpr)<=1
  const scaleX=native?box.dpr:width/vw, scaleY=native?box.dpr:height/vh
  const left=clamp(Math.round(x*scaleX),0,width)
  const top=clamp(Math.round(y*scaleY),0,height)
  const cols=Math.min(width-left,Math.round(w*scaleX))
  const rows=Math.min(height-top,Math.round(h*scaleY))
  validSize(cols,rows)
  return {x:left,y:top,w:cols,h:rows,ratio:axis?scaleX:scaleY}
}

export function nextPosition({pos,box,limit,end,axis=0},last,count,used) {
  const span=axis?box.w:box.h
  if(![pos,span,limit,end].every(Number.isFinite)||pos<0||span<1||
     (last==null?pos>.6:pos<=last||pos-last>=span)) throw Error('changed')
  const goal=Math.min(limit,end)
  if(goal-pos<=.55)return {partial:Math.abs(end-limit)>.55}
  if(count>=limits.frames||used>=limits.pixels)return {partial:true}
  return {next:Math.min(goal,pos+Math.max(1,Math.floor(span*.48)))}
}

export function pngBytes(url){
  if(!url?.startsWith('data:image/png;base64,'))throw Error('missing')
  const encoded=url.slice(22)
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded)
  const raw=atob(encoded), data=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i)
  return data
}
