import { el,node,tool,button,icon,label,text,box,safe } from './ui.js'
import { thumb,paint } from './media.js'
import { t } from './lang.js'
import { bounds,rect,clamp } from '../src/layout.js'
import { inspect,uncertain,adjust } from '../src/model.js'

const thumbs=new WeakMap()
export function tray(state,selected,actions){
  const list=el('tray')
  list.replaceChildren()
  const frames=state?.frames||[]
  text('n',frames.length)
  let drag
  frames.forEach((f,i)=>{
    const grip=node('span','grip',icon('drag'));grip.title=t('order')
    const row=node('div','source'+(i===selected?' active':''),grip)
    row.setAttribute('role','listitem')
    row.draggable=true
    row.ondragstart=e=>{
      drag=i
      e.dataTransfer.effectAllowed='move'
      e.dataTransfer.setData('application/x-scrollsail-item',String(i))
      row.classList.add('dragging')
    }
    row.ondragend=()=>{drag=null;row.classList.remove('dragging');list.querySelectorAll('.target').forEach(x=>x.classList.remove('target'))}
    row.ondragover=e=>{if(drag!=null && drag!==i){e.preventDefault();row.classList.add('target')}}
    row.ondragleave=e=>{if(!row.contains(e.relatedTarget))row.classList.remove('target')}
    row.ondrop=safe(e=>{if(drag!=null){e.preventDefault();e.stopPropagation();row.classList.remove('target');return actions.move(drag,i)}})
    if(!thumbs.has(f)) thumbs.set(f,thumb(f,134,144))
    const preview=node('span','thumb',thumbs.get(f),node('b','',String(i+1)))
    const name=node('span','names',node('span','',f.name),node('small','',f.width+' × '+f.height))
    const pick=button('framePick','',()=>actions.focus(i))
    pick.title=f.name
    pick.append(preview,name)
    pick.onkeydown=safe(e=>{
      if(!e.altKey||!['ArrowDown','ArrowUp'].includes(e.key))return
      e.preventDefault()
      return actions.move(i,clamp(i+(e.key==='ArrowDown'?1:-1),0,frames.length-1))
    })
    const before=tool('up',t('up'),()=>actions.move(i,i-1))
    const after=tool('down',t('down'),()=>actions.move(i,i+1))
    before.disabled=i===0;after.disabled=i===frames.length-1
    const mini=node('span','miniTools',before,after,tool('trash',t('remove'),()=>actions.remove(i)))
    if(i===selected)name.lastChild.hidden=true
    row.append(pick)
    if(i===selected) {
      row.classList.add('tools')
      row.append(mini)
    }
    list.append(row)
  })
}

function spinner(key,value,max,change) {
  const input=box('number',key,value)
  input.min=0;input.max=max;input.step=1
  input.onchange=safe(()=>{
    if(!Number.isFinite(input.valueAsNumber)){input.value=value;return}
    return change(clamp(Math.round(input.valueAsNumber),0,max))
  })
  input.onkeydown=e=>{if(e.key==='Enter') input.blur()}
  const dec=tool('minus',t(key)+' −1',()=>change(value-1))
  const inc=tool('plus',t(key)+' +1',()=>change(value+1))
  dec.disabled=value<=0;inc.disabled=value>=max
  return node('div','field',node('span','',t(key)),node('span','spin',dec,input,inc))
}

export function status(plan,i,dest){
  const p=plan.parts[i+1],axis=plan.axis
  const w=plan.width,h=plan.height
  const dimension=axis?w:h
  const loc=axis?p.x:p.y
  const long=Math.min(loc,dimension-loc,Math.max(4,Math.round((axis ? h*.85 : w*.32))))
  const short=Math.min(axis?h:w, Math.max(8,Math.round(long*(axis?1.2:3.1))))
  const r=axis?rect(loc-long,Math.floor((h-short)/2),2*long,short):rect(Math.floor((w-short)/2),loc-long,short,2*long)
  if(r.w>0 && r.h>0) paint(dest,plan,r,Math.min(r.w,600),Math.min(r.h,Math.round(600*r.h/r.w)))
}

export function panel(state,index,mode,cb){
  const pane=el('inspector'), nav=el('steps')
  pane.replaceChildren()
  nav.replaceChildren()
  text('sideTitle',t(({join:'joins',mask:'maskTitle',crop:'cropTitle'})[mode]))
  text('panelLabel',t(mode==='join'?'joins':mode))
  label(el('showSide'),el('panelLabel').textContent+' · '+t('settings'))
  if(!state || (mode==='join'&&!state.joins.length)){
    pane.append(node('h3','',t('noPairs')),node('p','guide',t('single')),button('border',t('addMore'),cb.add,'plus'))
    return
  }
  const plan=inspect(state), {frames,joins,axis,crop,masks}=state
  if(mode==='mask'){
    pane.append(node('p','guide',t('maskTip')),button('solid',t('done'),cb.done,'check'))
    if(!masks.length) pane.append(node('p','dim',t('noMasks')))
    masks.forEach((r,i)=>{
      const row=node('div','row',button('plain',t('covers',i+1),()=>cb.locate(r),'mask'),
        node('span','push dim',r.w+' × '+r.h),tool('trash',t('removeCover'),()=>cb.removeMask(i)))
      pane.append(row)
    })
    return
  }
  if(mode==='crop'){
    const area=plan.area
    const r=cb.draft||area
    const fields=node('div','fieldGroup')
    for(const [key,value,max] of [
      ['top',r.y-area.y,r.y+r.h-area.y-1],
      ['bottom',area.y+area.h-r.y-r.h,area.y+area.h-r.y-1],
      ['left',r.x-area.x,r.x+r.w-area.x-1],
      ['right',area.x+area.w-r.x-r.w,area.x+area.w-r.x-1]
    ])fields.append(spinner(key,value,max,n=>{
      const next={...r},d=n-value
      if(key==='left')next.x+=d
      if(key==='top')next.y+=d
      if(key==='left'||key==='right')next.w-=d
      else next.h-=d
      cb.crop(next)
    }))
    const apply=button('solid',t('apply'),()=>cb.applyCrop(r),'crop')
    apply.id='applyCrop';apply.disabled=r.w===area.w&&r.h===area.h
    pane.append(node('p','guide',t('cropHint')),fields,node('div','inset',icon('crop'),r.w+' × '+r.h+' px'),
      apply,button('plain',t('reset'),()=>cb.crop(null)))
    if(crop)pane.append(button('border',t('restore'),()=>cb.applyCrop(null),'reset'))
    return
  }
  const j=joins[index], num=joins.length, warning=uncertain(j)
  const prev=tool('back',t('back'),()=>cb.select(index-1,true))
  const next=tool('next',t('next'),()=>cb.select(index+1,true))
  prev.disabled=index===0;next.disabled=index===num-1
  nav.append(prev,node('span','',index+1+' / '+num),next)
  if(crop||masks.length){
    pane.append(node('p','alert',t('lockedHint')))
    if(crop)pane.append(button('border',t('restore'),()=>cb.applyCrop(null),'reset'))
    if(masks.length)pane.append(button('border',t('maskTitle'),()=>cb.mode('mask'),'mask'))
    return
  }
  const range=bounds(frames,joins,index,axis)
  const {minA,maxA,maxB}=range
  const overlap=maxA-j.a+j.b
  const info=node('div','row joinStatus',
    node('span','state'+(warning?' warn':''),icon(warning?'warning':'done'),t(j.kind)),
    node('span','dim',t('overlay',overlap)))
  const small=node('canvas','')
  const cut=node('div','split'+(axis?' rotated':''))
  const peek=node('div','',small,cut,node('span','partnum',String(index+1)),node('span','partnum end',String(index+2)))
  peek.id='sampleBox'
  status(plan,index,small)
  pane.append(info,peek)
  const slide=box('range','seamPos',0)
  slide.min=Math.max(minA-j.a,-j.b)
  slide.max=Math.min(maxA-j.a,maxB-j.b)
  slide.value=0;slide.id='moveSeam'
  slide.disabled=slide.min===slide.max
  const slideInfo=node('span','dim',j.b+' px')
  const tools=node('div','',node('div','sliderTitle',t('seamPos'),slideInfo),slide)
  tools.title=t('shiftTip')
  const fields=node('div','fieldGroup',
    spinner(axis?'endX':'endY',maxA-j.a,maxA-minA,v=>cb.commit(adjust(state,index,'a',maxA-v))),
    spinner(axis?'startX':'startY',j.b,maxB,v=>cb.commit(adjust(state,index,'b',v))))
  slide.oninput=safe(()=>{
    const edited=adjust(state,index,'move',+slide.value)
    const patch=edited.joins[index]
    const inputs=fields.querySelectorAll('input')
    inputs[0].value=maxA-patch.a;inputs[1].value=patch.b
    slideInfo.textContent=patch.b+' px'
    status(inspect(edited),index,small)
    cb.preview(edited)
  })
  slide.onchange=safe(()=>cb.commit(adjust(state,index,'move',+slide.value)))
  const auto=button('border',t('match'),()=>cb.commit(adjust(state,index,'auto')),'reset')
  const plain=button('border',t('separate'),()=>cb.commit(adjust(state,index,'separate')),'join')
  auto.id='rematch';plain.id='stack'
  pane.append(tools,fields,node('div','pairActions',auto,plain))
  if(warning){
    const approve=button('solid',t('accept'),()=>cb.commit(adjust(state,index,'accept')),'check')
    approve.id='approve'
    pane.append(node('p','alert',t(j.kind==='apart'?'gap':'ambiguous')),approve)
  }
  const group=node('div','all',node('h3','',t('allJoins')))
  joins.forEach((m,i)=>{
    const len=axis?frames[i].width:frames[i].height
    const item=button('joinRow'+(index===i?' on':''),'',()=>cb.select(i,true))
    item.append(node('span','',String(i+1)),node('span','',t('seam',i+1)),
      node('span','push',len-m.a+m.b+' px'),node('span','row state'+(uncertain(m)?' warn':''),icon(uncertain(m)?'warning':'done')))
    group.append(item)
  })
  pane.append(group)
}
