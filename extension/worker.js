import { begin,step,restore } from './page.js'
import { cropBox,nextPosition,pngBytes } from '../src/capture.js'
import { limits } from '../src/layout.js'

const {runtime,tabs,scripting,action,windows}=chrome
const studio=runtime.getURL('studio.html'),popup=runtime.getURL('popup.html')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,Math.max(0,ms)))
const badge=text=>action.setBadgeText({text})
const fail=key=>{throw Error(key)}
let busy,ticket,lastCall=0,problem

async function run(job,func,...args) {
  const target={tabId:job.tabId}
  if(job.documentId)target.documentIds=[job.documentId]
  const [reply]=await scripting.executeScript({target,func,args})
  if(!reply?.documentId)fail('changed')
  job.documentId=reply.documentId
  if(reply.result?.error)fail(reply.result.error)
  return reply.result
}
async function foreground(job){
  const tab=await tabs.get(job.tabId)
  if(!tab.active || tab.windowId!==job.windowId || tab.url!==job.url ||
     tab.status==='loading' || !(await windows.get(job.windowId)).focused) fail('changed')
  if(job.error)fail(job.error)
}

function encode(blob){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(Error('size'))
    reader.readAsDataURL(blob)
  })
}
async function trim(url,{box,pos,axis}) {
  const raw=await createImageBitmap(new Blob([pngBytes(url)],{type:'image/png'}))
  try{
    const {x,y,w,h,ratio}=cropBox(box,raw.width,raw.height,axis)
    let png=url
    if(x||y||raw.width!==w||raw.height!==h){
      const canvas=new OffscreenCanvas(w,h)
      canvas.getContext('2d',{alpha:false}).drawImage(raw,x,y,w,h,0,0,w,h)
      png=await encode(await canvas.convertToBlob({type:'image/png'}))
    }
    return {png,pos:Math.round(pos*ratio),w,h,axis}
  }finally{raw.close()}
}
async function collect(job){
  const {tabId,mode,zh}=job
  const tab=await tabs.get(tabId)
  if(!/^https?:\/\//.test(tab.url||''))fail('unsupported')
  Object.assign(job,{windowId:tab.windowId,url:tab.url})
  await foreground(job)
  let state=await run(job,begin,mode,zh,job.axis)
  while(state.picking){
    await wait(180)
    await foreground(job)
    state=await run(job,step)
  }
  const frames=[]
  let next=0,last,pixels=0,chars=0,partial=false
  while(next!=null){
    await foreground(job)
    await badge(String(frames.length+1))
    await run(job,step,next)
    await wait(Math.max(215,lastCall+600-Date.now()))
    const before=await run(job,step)
    if(Math.abs(before.pos-next)>1.25)fail('changed')
    await foreground(job)
    lastCall=Date.now()
    const raw=await tabs.captureVisibleTab(job.windowId,{format:'png'})
    await foreground(job)
    const after=await run(job,step)
    if(before.pos!==after.pos)fail('changed')
    const frame=await trim(raw,before)
    if(frames.length&&(frame.w!==frames[0].w||frame.h!==frames[0].h))fail('changed')
    pixels+=frame.w*frame.h
    chars+=frame.png.length
    if(pixels>limits.pixels||chars>128*1024**2){partial=true;break}
    // Very small final movements can round to the same device pixel.
    if(!frames.length||frame.pos!==frames.at(-1).pos)frames.push(frame)
    else frames[frames.length-1]=frame
    const result=nextPosition(after,last,frames.length,pixels)
    last=after.pos
    next=result.next
    partial=result.partial
  }
  if(!frames.length)fail('size')
  await foreground(job)
  return {frames,partial}
}

// At most one pending in-memory transfer. Only the editor that knows the
// one-time fragment can claim it. Release each PNG after acknowledgement.
runtime.onConnect.addListener(port=>{
  const t=ticket
  if(!t || port.sender.id!==runtime.id || port.sender.url?.split('#')[0]!==studio ||
    port.name!=='capture-'+t.key) {port.disconnect();return}
  ticket=null
  const total=t.frames.length
  let i=0
  port.onDisconnect.addListener(()=>{t.frames.length=0})
  port.onMessage.addListener(msg=>{
    if(msg!=='next'||i>total){port.disconnect();return}
    if(i===total)port.postMessage({end:true,partial:t.partial})
    else{
      port.postMessage({...t.frames[i],total})
      t.frames[i]=null
    }
    i++
  })
})
async function capture(job){
  try {
    let data
    try{data=await collect(job)}
    finally {if(job.documentId)await run(job,restore).catch(()=>{})}
    await foreground(job)
    const key=crypto.randomUUID()
    ticket={key,...data}
    setTimeout(()=>{if(ticket?.key===key)ticket=null},20000)
    await tabs.create({url:studio+'#capture='+key,windowId:job.windowId})
    await badge('')
  }catch(e){
    ticket=null
    const why=job.error||e.message
    problem=why==='cancel'?null:['unsupported','region','size','changed'].includes(why)?why:'blocked'
    await badge(problem?'!':'')
  }finally{busy=null}
}
function interrupt(error='changed'){if(busy&&!busy.error)busy.error=error}
tabs.onActivated.addListener(({tabId,windowId})=>{
  if(windowId===busy?.windowId&&tabId!==busy.tabId)interrupt()
})
tabs.onRemoved.addListener(id=>{if(id===busy?.tabId)interrupt()})
tabs.onUpdated.addListener((id,info)=>{if(id===busy?.tabId&&(info.status==='loading'||info.url))interrupt()})
windows.onFocusChanged.addListener(id=>{if(busy?.windowId!=null&&busy.windowId!==id)interrupt()})
runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.id!==runtime.id||sender.url!==popup)return
  const {tabId,mode,zh}=msg
  if(mode==='stop'&&busy){interrupt('cancel');reply({cancelled:true});return}
  if(busy||ticket){reply({busy:true});return}
  if(['page','panel'].includes(mode)&&Number.isInteger(tabId)){
    problem=null
    busy={tabId,mode,zh,axis:msg.axis===1?1:0}
    reply({started:true})
    capture(busy)
  }else{
    reply({error:problem})
    problem=null
    badge('')
  }
})
