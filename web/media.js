import { validSize, limits, rect, pixels } from '../src/layout.js'
import { breadth } from '../src/match.js'
import { stopped,videoRegion } from '../src/sampling.js'

export const nextPaint=()=>new Promise(r=>setTimeout(r,0))
export const canvas=(w,h)=>{
  const c=document.createElement('canvas')
  c.width=w; c.height=h
  return c
}
export function put(ctx,img,x=0,y=0) {
  ctx.putImageData(new ImageData(img.data,img.width,img.height),x,y)
}
function scaled(ctx,img,x,y,w,h) {
  const c=canvas(img.width,img.height)
  try{
    put(c.getContext('2d'),img)
    ctx.drawImage(c,x,y,w,h)
  } finally { c.width=c.height=0 }
}

export function thumb(frame,width=110,height=150) {
  const ratio=Math.min(width/frame.width,height/frame.height,1)
  const w=Math.max(1,Math.round(frame.width*ratio)),h=Math.max(1,Math.round(frame.height*ratio))
  const c=canvas(w,h)
  scaled(c.getContext('2d'),frame,0,0,w,h)
  return c
}

// Viewport rendering uses the same opaque pixels as the exported image.
// Sampling in tiles avoids the single-canvas height and area limits.
export function paint(dest,plan,box,displayWidth,displayHeight) {
  const w=Math.max(1,Math.round(displayWidth)),h=Math.max(1,Math.round(displayHeight))
  dest.width=w;dest.height=h
  const ctx=dest.getContext('2d',{alpha:false})
  const {x,y}=plan.area
  for(let i=0;i<box.h;){
    const rows=Math.min(4096,box.h-i)
    for(let j=0;j<box.w;){
      const cols=Math.min(4096,box.w-j), area=rect(x+box.x+j,y+box.y+i,cols,rows)
      const data=pixels({...plan,width:cols,height:rows,area})
      const u=Math.round(j*w/box.w), v=Math.round(i*h/box.h)
      const dw=Math.round((j+cols)*w/box.w)-u,dh=Math.round((i+rows)*h/box.h)-v
      if(dw&&dh){
        if(dw===cols && dh===rows) put(ctx,data,u,v)
        else scaled(ctx,data,u,v,dw,dh)
      }
      j+=cols
    }
    i+=rows
  }
}

function readEvent(target,event,run,signal,timeout=18000) {
  return new Promise((resolve,reject)=>{
    function finish(err){
      clearTimeout(timer)
      target.removeEventListener(event,ok)
      target.removeEventListener('error',fail)
      signal?.removeEventListener('abort',abort)
      if(err) reject(err)
      else resolve()
    }
    const ok=()=>finish(),fail=()=>finish(Error('decode'))
    const abort=()=>finish(new DOMException('Cancelled','AbortError'))
    const timer=setTimeout(fail,timeout)
    target.addEventListener(event,ok)
    target.addEventListener('error',fail)
    signal?.addEventListener('abort',abort)
    try{stopped(signal);run()} catch(e){finish(e)}
  })
}

function readImage(source,box,name,budget=limits.pixels,region=box) {
  const {w,h}=box
  validSize(w,h)
  if(w*h>budget) throw Error('budget')
  const c=canvas(w,h)
  try {
    const ctx=c.getContext('2d',{alpha:false,willReadFrequently:true})
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,w,h)
    ctx.drawImage(source,region.x,region.y,region.w,region.h,0,0,w,h)
    return {width:w,height:h,data:ctx.getImageData(0,0,w,h).data,name}
  } finally { c.width=c.height=0 }
}

export async function photo(file,signal,budget=limits.pixels,region) {
  if(file.size>80*1024**2) throw Error('size')
  const bytes=new Uint8Array(await file.slice(0,16).arrayBuffer())
  const head=String.fromCharCode(...bytes)
  if(!(head.startsWith('\x89PNG\r\n\x1a\n') || head.startsWith('\xff\xd8\xff') ||
    head.startsWith('BM') || head.slice(8,12)==='WEBP' || head.slice(4,8)==='ftyp')) throw Error('unsupported')
  const image=new Image(),url=URL.createObjectURL(file)
  try{
    await readEvent(image,'load',()=>{image.src=url},signal)
    const w=image.naturalWidth,h=image.naturalHeight
    if(w*h>limits.single*2) throw Error('size')
    const box=region?region(w,h):rect(0,0,w,h)
    return readImage(image,box,file.name,budget)
  } finally { image.removeAttribute('src'); URL.revokeObjectURL(url) }
}

export function normalize(frames,axis){
  const wide=Math.min(...frames.map(f=>breadth(f,axis)))
  return frames.map(f=>{
    const ratio=wide/breadth(f,axis)
    if(ratio===1) return f
    const w=axis?Math.max(1,Math.round(f.width*ratio)):wide
    const h=axis?wide:Math.max(1,Math.round(f.height*ratio))
    const c=canvas(w,h)
    try {
      const ctx=c.getContext('2d',{alpha:false,willReadFrequently:true})
      ctx.imageSmoothingQuality='high'
      scaled(ctx,f,0,0,w,h)
      return {width:w,height:h,data:ctx.getImageData(0,0,w,h).data,name:f.name}
    } finally { c.width=c.height=0 }
  })
}

export async function loadVideo(file,signal,durationHint) {
  if(file.size>768*1024**2) throw Error('size')
  const video=document.createElement('video')
  video.muted=video.playsInline=true
  video.preload='auto'
  const url=URL.createObjectURL(file)
  let closed=false
  function close(){
    if(closed) return
    closed=true
    video.pause()
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
  try{
    await readEvent(video,'loadeddata',()=>{video.src=url},signal)
    const full=rect(0,0,video.videoWidth,video.videoHeight)
    validSize(full.w,full.h)
    if(!Number.isFinite(video.duration)){
      await readEvent(video,'seeked',()=>{video.currentTime=1e7},signal)
    }
    const duration=Number.isFinite(video.duration)?video.duration:durationHint
    if(!duration || duration<=0) throw Error('duration')
    async function read(t,area=full,cancel){
      stopped(cancel)
      if(closed) throw Error('decode')
      // On sparse MediaRecorder WebM the final presentation timestamp can
      // equal duration exactly. An epsilon would select the previous screen.
      const time=Math.max(0,Math.min(t,duration))
      if(video.seeking || Math.abs(video.currentTime-time)>.0001 || video.readyState<2) {
        await readEvent(video,'seeked',()=>{video.currentTime=time},cancel)
      }
      const region=videoRegion(full,area,video.videoWidth,video.videoHeight)
      return readImage(video,area,time.toFixed(2)+' s',limits.pixels,region)
    }
    const poster=await read(0,full,signal)
    return {duration,full,poster,read,close}
  } catch(e){ close();throw e }
}

export const canRecord=()=>!!(navigator.mediaDevices?.getDisplayMedia && window.MediaRecorder)

// The user chooses a window using the browser's own picker. Capture audio is
// disabled. All exit paths stop the original tracks, including encoder errors.
export async function startRecording(){
  if(!canRecord()) throw Error('display')
  const stream=await navigator.mediaDevices.getDisplayMedia({
    video:{frameRate:{ideal:12,max:20}},audio:false,selfBrowserSurface:'exclude'
  })
  const tracks=stream.getTracks(), release=()=>tracks.forEach(t=>t.stop())
  try {
    for(const t of tracks)if(t.kind==='video'&&'contentHint' in t)t.contentHint='detail'
    const mimeType=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))
    const recorder=new MediaRecorder(stream,{videoBitsPerSecond:9_000_000,...(mimeType?{mimeType}:{})})
    let cancel=false, bytes=0, timer, failed, finished=false
    const start=performance.now(),chunks=[]
    function stop(discard=false){
      if(finished) return
      finished=true
      cancel=discard
      clearTimeout(timer)
      try{ if(recorder.state!=='inactive') recorder.stop() }finally{ release() }
    }
    const done=new Promise((resolve,reject)=>{
      recorder.ondataavailable=e=>{
        if(e.data.size && !cancel) chunks.push(e.data)
        bytes+=e.data.size
        if(bytes>128*1024**2){failed=Error('size');stop(true)}
      }
      recorder.onerror=()=>{failed=Error('record');stop(true);reject(failed)}
      recorder.onstop=()=>{
        const duration=(performance.now()-start)/1000
        stop(cancel)
        if(failed) return reject(failed)
        if(cancel) return resolve(null)
        if(!bytes) return reject(Error('record'))
        resolve({file:new Blob(chunks,{type:recorder.mimeType}),duration})
      }
      for(const track of tracks) track.addEventListener('ended',()=>stop(),{once:true})
    })
    recorder.start(1000)
    timer=setTimeout(()=>stop(),90_000)
    return {stop,done,start}
  } catch(e){release();throw e}
}
