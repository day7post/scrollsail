import { t,switchLanguage } from './lang.js'
import { el,on,text,node,show,safe,icon,toggle,localize,toast,ask,modal,guide,working } from './ui.js'
import { design,History,moveFrame,inspect,uncertain,unlocked,distinct,fileName,byName } from '../src/model.js'
import { limits,clamp } from '../src/layout.js'
import { breadth } from '../src/match.js'
import { normalize } from './media.js'
import { example } from './example.js'
import { viewport } from './viewport.js'
import { panel,tray } from './panel.js'
import { capture,movie,photos,windowRegion,frameArea,output,rename } from './actions.js'
import { receive } from './receive.js'

const history=new History()
const small=matchMedia('(max-width:970px)')
const current=()=>history.state
let mode='join',index=0,selected=0,draft=null,name='',demo=false
function side(on){
  document.body.classList.toggle('sideOpen',on&&small.matches)
}
function sidebar(){
  panel(current(),index,mode,{
    add:pick, select,commit,done:()=>{side(false);setMode('join')},
    mode:setMode, draft,locate:r=>{side(false);view.frame(r)},
    preview:s=>view.render(s,inspect(s),mode,index),
    crop:previewCrop,
    applyCrop:r=>{mode='join';side(false);commit({...current(),crop:r},true)},
    removeMask:i=>commit({...current(),masks:current().masks.filter((_,k)=>k!==i)})
  })
}
function previewCrop(r){
  const {area}=inspect(current())
  draft=r&&(r.w!==area.w||r.h!==area.h)?r:null
  el('export').disabled=!!draft
  view.outline(draft)
  sidebar()
}
const view=viewport(select,safe(r=>{
  if(!r){view.outline(draft);return}
  if(mode==='mask') commit({...current(),masks:[...current().masks,r]})
  if(mode==='crop'){previewCrop(r);side(true)}
}))
function title(value){name=value;text('title',name);document.title=name?name+' · ScrollSail':'ScrollSail'}

function refresh(reset=false){
  const s=current(),has=!!s
  index=clamp(index,0,Math.max(0,(s?.joins.length||0)-1))
  selected=clamp(selected,0,Math.max(0,(s?.frames.length||0)-1))
  el('undo').disabled=!history.past.length
  el('redo').disabled=!history.future.length
  el('sort').disabled=el('order').disabled=!has||s.frames.length<2
  for(const id of ['clear','join','crop','mask','fit','scale','plus','minus','region','vertical','horizontal'])el(id).disabled=!has
  el('export').disabled=!has||!!draft
  show('project',has);show('demo',demo)
  toggle(el('vertical'),!s?.axis);toggle(el('horizontal'),s?.axis===1)
  for(const id of ['join','crop','mask'])toggle(el(id),has&&mode===id)
  show('review',has&&s.joins.length>0)
  const issues=s?.joins.filter(uncertain).length||0
  el('review').replaceChildren(icon(issues?'warning':'done'),issues?t('problems',issues):t('ready'))
  el('review').classList.toggle('flag',issues>0)
  view.render(s,has?inspect(s):null,mode,index,reset)
  view.outline(draft)
  sidebar()
  tray(s,selected,{focus,move,remove})
  if(reset)el('side').scrollTop=0
}
function load(frames,axis,label,isDemo=false){
  const clean=distinct(frames)
  const s=design(clean,axis)
  history.reset(s)
  index=selected=0;mode='join';draft=null;demo=isDemo
  title(label)
  side(false)
  refresh(true)
  el('tray').scrollTo(0,0)
  if(clean.length<frames.length)toast(t('skipped',frames.length-clean.length))
}
function sample(){load(example(),0,t('sampleTitle'),true)}
function commit(next,reset=false){
  history.commit(next)
  draft=null
  refresh(reset)
}
function undo(back) {
  if(back?!history.past.length:!history.future.length) return
  const prev=current()
  history.travel(back)
  draft=null
  const next=current()
  if(mode==='join' && current()?.masks.length) mode='mask'
  refresh(prev?.axis!==next?.axis||prev?.crop!==next?.crop)
}
function setMode(value){
  mode=value;draft=null
  side(false)
  refresh()
  el('side').scrollTop=0
}
function select(i,jump){
  index=i;selected=Math.min(i,current().frames.length-1)
  mode='join';draft=null
  refresh()
  if(jump)view.jump(i)
  el('side').scrollTop=0
  side(true)
}
function focus(i){
  selected=i;index=Math.min(i,current().joins.length-1)
  setMode('join')
  view.focus(i)
}
function review(){
  if(!current()?.joins.length)return
  const first=current().joins.findIndex(uncertain)
  select(first<0?index:first,true)
}
function refit(frames,axis) {
  const s=current()
  unlocked(s)
  const next=design(frames,axis)
  if(s.axis===axis){
    // Keep manual edits for pairs whose frame identities and order survived.
    for(let i=0;i<next.joins.length;i++){
      const k=s.frames.indexOf(frames[i])
      if(k<0||s.frames[k+1]!==frames[i+1])continue
      const old=s.joins[k]
      if(old.a>(next.joins[i-1]?.b??0) && old.b<(next.joins[i+1]?.a??Infinity)) next.joins[i]=old
    }
  }
  return next
}
async function compatible(frames,axis) {
  if(frames.length>limits.frames) throw Error('length')
  if(frames.every(f=>breadth(f,axis)===breadth(frames[0],axis)))return frames
  const want=await ask('alignSize',[node('p','',t('fitHint',t(axis?'heightName':'widthName')))],['cancel','scale'])
  if(want==='scale')return normalize(frames,axis)
}
async function axis(value){
  const s=current()
  if(!s||value===s.axis)return
  unlocked(s)
  const frames=await compatible(s.frames,value)
  if(!frames)return
  const next=refit(frames,value)
  mode='join';selected=index=0
  commit(next,true)
}
function move(i,to){
  if(i===to)return
  const s=current(),next=refit(moveFrame(s.frames,i,to),s.axis)
  selected=to;index=to;mode='join';commit(next);view.focus(to)
  el('tray').querySelector('.active')?.scrollIntoView({block:'nearest',inline:'nearest'})
}
function remove(i){
  const s=current()
  if(s.frames.length===1)return clearProject()
  const next=refit(s.frames.filter((_,k)=>k!==i),s.axis)
  selected=index=Math.max(0,i-1);mode='join'
  commit(next)
  view.focus(selected)
}
async function clearProject(){
  if(!current() || await ask('clearTitle',[node('p','',t('clearText'))],['cancel','clear'])!=='clear')return
  history.reset()
  demo=false;mode='join';draft=null;index=selected=0;title('')
  el('files').value=''
  show('toast',false)
  side(false);refresh()
}
function pick(){
  el('files').value=''
  el('files').click()
}

async function openFiles(files,recorded){
  const s=current()
  if(!files.length||modal.open)return
  const video=!!recorded || files.some(f=>/^video\//i.test(f.type)||/\.(mov|mp4|m4v|webm)$/i.test(f.name))
  if(video&&files.length!==1)throw Error('unsupported')
  const replacing=!s || demo
  const canAdd=!video && !s?.crop && !s?.masks.length
  const action=replacing?'replace':await ask('openTitle',[node('p','',t(canAdd?'openHint':'replaceHint'))],canAdd?['cancel','append','replace']:['cancel','replace'])
  if(action==='cancel')return
  const name=fileName((files[0].name||t('untitled')).replace(/\.[^.]+$/,'').replace(/[-_ ]?\d+$/,'')||t('untitled'))
  if(video){
    const result=await movie(files[0],recorded?.duration)
    if(result)load(result.frames,result.axis,name)
    return
  }
  const append=action==='append'
  const prior=append?s.frames:[]
  const fresh=await photos(files,prior.reduce((sum,f)=>sum+f.width*f.height,0))
  const all=[...prior,...fresh]
  const dir=append?s.axis:all.every(f=>f.height===all[0].height)&&all.some(f=>f.width!==all[0].width)?1:0
  const ready=await compatible(all,dir)
  if(!ready)return
  if(append){
    const arranged=distinct(ready)
    if(arranged.length===prior.length){toast(t('skipped',fresh.length));return}
    const next=refit(arranged,dir)
    mode='join'
    selected=prior.length;index=selected-1
    commit(next)
    view.jump(index)
    if(ready.length!==arranged.length) toast(t('skipped',ready.length-arranged.length))
  }else load(ready,dir,name)
}
on('open',pick);on('addEmpty',pick)
el('files').onchange=safe(e=>{
  const files=[...e.target.files]
  e.target.value=''
  if(files.length)return openFiles(files)
})
window.addEventListener('paste',safe(e=>{
  if(modal.open)return
  const files=[...e.clipboardData.files].filter(f=>f.type.startsWith('image/'))
  if(files.length){e.preventDefault();return openFiles(files)}
}))
let dragging=0
window.addEventListener('dragenter',e=>{
  if(e.dataTransfer.types.includes('Files')){e.preventDefault();dragging++;show('drop',!modal.open)}
})
window.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')) e.preventDefault()})
window.addEventListener('dragleave',e=>{
  if(e.dataTransfer.types.includes('Files')&&--dragging<=0){show('drop',false);dragging=0}
})
window.addEventListener('drop',safe(e=>{
  e.preventDefault();show('drop',false);dragging=0
  return openFiles([...e.dataTransfer.files])
}))
on('capture',async()=>{
  const recording=await capture()
  if(recording)await openFiles([recording.file],recording)
})
on('vertical',()=>axis(0));on('horizontal',()=>axis(1))
for(const id of ['sort','order'])on(id,()=>{
  const s=current(),frames=id==='sort'?byName(s.frames):[...s.frames].reverse()
  if(frames.every((f,i)=>f===s.frames[i]))return toast(t('sorted'))
  const next=refit(frames,s.axis)
  mode='join';index=selected=0;commit(next,true)
  if(id==='sort')toast(t('sorted'))
})
on('clear',clearProject)
on('rename',async()=>title(await rename(name)))
on('guide',guide);on('try',sample)
on('lang',()=>{
  switchLanguage();localize()
  if(demo&&!history.past.length&&!history.future.length && mode==='join')sample()
  else refresh()
})
on('undo',()=>undo(true));on('redo',()=>undo(false))
on('review',review);on('showSide',()=>side(true))
on('closeSide',()=>side(false));on('shade',()=>side(false))
small.addEventListener('change',()=>side(false))
for(const id of ['join','crop','mask'])on(id,()=>{
  if(mode===id)side(true)
  else setMode(id)
})
on('region',async()=>{
  const state=current(),{frames,axis}=state
  unlocked(state)
  const first=frames[0]
  if(frames.some(f=>f.width!==first.width||f.height!==first.height)) throw Error('identical')
  const selectedArea=await windowRegion(first)
  if(!selectedArea)return
  const {area}=selectedArea
  if(area.w===first.width && area.h===first.height)return
  const next=design(frames.map(f=>frameArea(f,area)),axis)
  mode='join';selected=index=0;commit(next,true)
})
on('export',()=>output(current(),name,review,title))
window.addEventListener('keydown',e=>{
  if(modal.open||e.target.matches('input,textarea,select'))return
  const key=e.key.toLowerCase()
  if(key==='escape'){side(false);if(mode!=='join')setMode('join')}
  if(e.ctrlKey||e.metaKey){
    if(key==='s'){e.preventDefault();el('export').click()}
    if(key==='z'||key==='y'){e.preventDefault();undo(key==='z'&&!e.shiftKey)}
  }
})

localize()
if(globalThis.chrome?.runtime?.id && location.hash.startsWith('#capture=')){
  refresh()
  safe(async()=>{
    const data=await working('receiving',receive)
    load(data.frames,data.axis,t('untitled'))
    if(data.partial)await ask('info',[node('p','',t('partial'))],['ok'])
  })()
}else sample()
