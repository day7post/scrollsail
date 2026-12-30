import { limits,clamp,validSize } from './layout.js'

// Keep the capture geometry in CSS pixels until the actual screenshot size
// is known. Round the origin and scale the extent independently at any DPR.
export function cropBox(box,width,height){
  const {x,y,w,h,vw,vh}=box
  if(![x,y,w,h,vw,vh,width,height].every(Number.isFinite) || vw<=0 || vh<=0 ||
    w<1||h<1||x<-.1||y<-.1||x+w>vw+.1||y+h>vh+.1) throw Error('region')
  const left=clamp(Math.round(x*width/vw),0,width)
  const top=clamp(Math.round(y*height/vh),0,height)
  const cols=Math.min(width-left,Math.round(w*width/vw))
  const rows=Math.min(height-top,Math.round(h*height/vh))
  validSize(cols,rows)
  return {x:left,y:top,w:cols,h:rows,ratio:height/vh}
}

export function nextPosition({pos,box,limit,end},last,count,used) {
  if(![pos,box.h,limit,end].every(Number.isFinite)||pos<0||box.h<1||
     (last==null?pos>.6:pos<=last||pos-last>=box.h)) throw Error('changed')
  const goal=Math.min(limit,end)
  if(goal-pos<=.55)return {partial:Math.abs(end-limit)>.55}
  if(count>=limits.frames||used>=limits.pixels)return {partial:true}
  return {next:Math.min(goal,pos+Math.max(1,Math.floor(box.h*.48)))}
}

export function pngBytes(url){
  if(!url?.startsWith('data:image/png;base64,'))throw Error('missing')
  const encoded=url.slice(22)
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded)
  const raw=atob(encoded), data=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i)
  return data
}
