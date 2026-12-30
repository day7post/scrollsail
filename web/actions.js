import { t } from './lang.js'
import { box,el,node,icon,button,label,ask,dialog,close,working,download,toggle,toast } from './ui.js'
import { thumb,photo,loadVideo,startRecording } from './media.js'
import { dragBox,unscale } from './viewport.js'
import { pixels,limits,rect } from '../src/layout.js'
import { inspect,uncertain,fileName } from '../src/model.js'
import { sample,stopped } from '../src/sampling.js'
import { save,canCanvas } from '../src/export.js'

export async function photos(files,used,region){
  if(files.length>limits.frames) throw Error('length')
  return working('reading',async(signal,update)=>{
    const frames=[]
    for(const f of files) {
      stopped(signal)
      const item=await photo(f,signal,limits.pixels-used,region)
      used+=item.width*item.height
      frames.push(item)
      update(frames.length/files.length,frames.length+' / '+files.length)
    }
    return frames
  })
}

export async function windowRegion(frame,duration=0){
  const {width:w,height:h}=frame
  let selected
  const sample=thumb(frame,610,340)
  const overlay=node('span','roi')
  const target=node('div','roiBox',sample,overlay)
  const dims=node('span','dim')
  const restore=button('plain push',t('full'),()=>update(null),'zoom')
  function update(region) {
    const a=region||rect(0,0,1,1)
    selected=unscale(a,w,h)
    dims.textContent=selected.w+' × '+selected.h+' px'
    for(const [prop,n] of [['top',a.y],['left',a.x],['width',a.w],['height',a.h]]) overlay.style[prop]=n*100+'%'
  }
  update(null)
  dragBox(target,update,update)
  const elements=[node('p','',t(duration?'videoHint':'regionHelp')),node('div','roiWrap',target),node('div','row',dims,restore)]
  const dir=node('select','')
  const first=box('number','first',0),last=box('number','last',Math.min(120,Math.ceil(duration*100)/100))
  if(duration) {
    for(const key of ['forward','backward','rightward','leftward']) dir.append(new Option(t(key),key))
    label(dir,t('order'))
    for(const input of [first,last]) { input.step=.01;input.min=0;input.max=Math.ceil(duration*100)/100 }
    elements.push(node('div','clipSettings',dir,node('label','',t('first'),first),node('label','',t('last'),last)))
  }
  const check=()=>{
    const begin=+first.value, end=Math.min(duration,+last.value)
    return first.value!==''&&last.value!==''&&begin>=0&&end>begin&&end-begin<=120
  }
  const key=duration?'extract':'apply'
  const response=await ask(duration?'video':'reframe',elements,['cancel',key],true,buttons=>{
    if(duration){
      const test=()=>{buttons[1].disabled=!check()}
      first.oninput=last.oninput=test
      test()
    }
  })
  if(response!==key) return null
  return {area:selected,axis:dir.selectedIndex>=2?1:0,reverse:dir.selectedIndex%2===1,
    start:+first.value,end:Math.min(duration,+last.value)}
}

export function frameArea(frame,area) {
  const part={w:frame.width,h:frame.height,frame,x:0,y:0,sx:0,sy:0}
  const copy=pixels({width:area.w,height:area.h,parts:[part],masks:[],area})
  return {...copy,name:frame.name}
}

export async function movie(file,hint){
  const video=await working('reading',signal=>loadVideo(file,signal,hint))
  try{
    const options=await windowRegion(video.poster,video.duration)
    if(!options) return
    const {area,axis,reverse,start,end}=options
    const frames=await working('scanning',(signal,update)=>sample(
      t=>video.read(reverse?end-t:start+t,area,signal),end-start,
      {axis,signal,progress:(p,k)=>update(p,t('count',k))}
    ))
    return {frames,axis}
  }finally{video.close()}
}

export async function capture(){
  const before=await ask('liveTitle',[node('p','',t('liveGuide')),node('div','inset',icon('lock'),t('livePrivacy'))],['cancel','start'])
  if(before!=='start')return
  let gone=false, session
  const cancel=()=>{gone=true;session?.stop(true)}
  const timer=node('div','videoTime','00:00')
  const stop=button('primary',t('stop'),()=>session?.stop(),'stop')
  stop.id='finish'
  stop.disabled=true
  dialog(t('recording'),[timer,node('p','',t('stopHint'))],[button('plain',t('cancel'),cancel),stop],cancel)
  const leave=()=>cancel()
  window.addEventListener('pagehide',leave)
  let interval
  try{
    session=await startRecording()
    if(gone) session.stop(true)
    stop.disabled=false
    interval=setInterval(()=>{
      const now=Math.floor((performance.now()-session.start)/1000)
      timer.textContent=String(Math.floor(now/60)).padStart(2,'0')+':'+String(now%60).padStart(2,'0')
    },250)
    return await session.done
  } finally {
    window.removeEventListener('pagehide',leave)
    clearInterval(interval)
    if(session) session.stop(true)
    close()
  }
}

export async function rename(previous) {
  const field=box('text','name',previous)
  field.maxLength=60
  const choice=await ask('name',[field],['cancel','done'],false,(_,end)=>{
    field.select()
    field.onkeydown=e=>{if(e.key==='Enter' && !e.isComposing)end('done')}
  })
  return choice==='done'?fileName(field.value):previous
}

export async function output(state,initial,review,rename) {
  const plan=inspect(state),warnings=state.joins.filter(uncertain).length
  const input=box('text','name',initial), ext=node('span','','.png')
  input.id='outputName';input.maxLength=60
  const formats=node('div','')
  formats.id='formats'
  const q=box('range','quality',94), amount=node('span','dim','94%')
  q.min=40;q.max=100
  const jpeg=node('div','',node('div','sliderTitle',t('quality'),amount),q)
  jpeg.hidden=true
  q.oninput=()=>{amount.textContent=q.value+'%'}
  const controls=[node('div','nameRow row',input,ext),formats,jpeg,node('div','inset',icon('image'),
    node('strong','',plan.width+' × '+plan.height+' px'),node('span','push',t('total',state.frames.length)))]
  const can=canCanvas(plan), canCopy=can&&window.ClipboardItem&&navigator.clipboard?.write
  let format='png',copyButton
  for(const fmt of ['png','jpeg','pdf']){
    const b=button('','',()=>{
      format=fmt
      for(const x of formats.children) toggle(x,x===b)
      ext.textContent=fmt==='jpeg'?'.jpg':'.'+fmt
      jpeg.hidden=fmt!=='jpeg'
      if(copyButton)copyButton.hidden=fmt!=='png'
    },fmt==='pdf'?'doc':'image')
    b.append(fmt.toUpperCase(),node('small','',t(fmt)))
    b.id='as-'+fmt
    if(!can && fmt==='jpeg'){ b.disabled=true;b.title=t('longCopy') }
    toggle(b,fmt==='png')
    formats.append(b)
  }
  if(!can) controls.push(node('p','alert',t('exportWarn')))
  const ack=box('checkbox','confirmExport','yes')
  if(warnings){
    controls.push(node('div','row alert',t('problems',warnings),button('link push',t('review'),()=>el('return-review').click())))
    controls.push(node('label','ack',ack,t('confirmExport')))
  }
  controls.push(node('p','dim',t('exportNote')))
  const choices=[...(warnings?['review']:[]),...(canCopy?['copy']:[]),'download']
  const choice=await ask('exportTitle',controls,choices,false,buttons=>{
    const saveButton=buttons.at(-1)
    saveButton.id='download'
    if(canCopy){copyButton=buttons[choices.indexOf('copy')];copyButton.id='copy'}
    if(warnings){
      buttons[0].id='return-review';buttons[0].hidden=true
      ack.onchange=()=>{saveButton.disabled=!ack.checked;if(copyButton)copyButton.disabled=!ack.checked}
      ack.onchange()
    }
  })
  if(choice==='review') return review()
  if(choice==='cancel')return
  if(warnings&&!ack.checked)return
  const name=fileName(input.value)
  rename(name)
  if(choice==='copy'){
    const operation=save(plan,'png')
    try{
      await navigator.clipboard.write([new ClipboardItem({'image/png':operation})])
      toast(t('copied'))
    } catch { await operation.catch(()=>{}); throw Error('copyError') }
    return
  }
  const blob=await working('packing',(signal,update)=>save(plan,format,{signal,update,quality:+q.value/100}))
  download(blob,name+ext.textContent)
  toast(t('saved'))
}
