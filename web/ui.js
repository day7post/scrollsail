import { t, zh, errorText } from './lang.js'
import { nextPaint } from './media.js'
import { stopped } from '../src/sampling.js'
export const el=id=>document.getElementById(id)
export const text=(id,value)=>{el(id).textContent=value}
export const show=(id,on)=>{el(id).hidden=!on}
export function node(tag,cls,...children){
  const x=document.createElement(tag)
  x.className=cls
  x.append(...children.filter(c=>c!=null))
  return x
}
export function icon(name){
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg')
  svg.setAttribute('class','ico');svg.setAttribute('aria-hidden','true')
  const use=document.createElementNS(ns,'use')
  use.setAttribute('href','#i-'+name)
  svg.append(use)
  return svg
}
export function label(x,name){
  x.setAttribute('aria-label',name);x.title=name
  return x
}
export function localize(){
  document.documentElement.lang=zh?'zh-CN':'en'
  document.querySelectorAll('[data-t]').forEach(x=>{x.textContent=t(x.dataset.t)})
  document.querySelectorAll('[data-tip]').forEach(x=>label(x,t(x.dataset.tip)))
  for(const id of ['join','mask','crop','capture','open','export','vertical','horizontal','region','shade']){
    label(el(id), t(({open:'add',region:'reframe',shade:'close'})[id]||id))
  }
  el('rename').title=t('name')
  text('lang',zh?'EN':'中')
  label(el('lang'),el('lang').textContent+' · '+t('language'))
}
export function toggle(x,yes){
  x.classList.toggle('on',yes)
  x.setAttribute('aria-pressed',String(yes))
}
let timer
export function toast(message){
  clearTimeout(timer)
  text('toast',message)
  show('toast',true)
  timer=setTimeout(()=>{show('toast',false);text('toast','')},4000)
}

export const safe=fn=>async e=>{
  try {await fn(e)} catch(err){
    if(err?.name==='AbortError') return
    const msg=errorText(err)
    if(modal.open) toast(msg)
    else await ask('info', [node('p','',msg)],['ok'])
  }
}
export function on(id,fn){el(id).onclick=safe(fn)}
export function button(cls,name,fn,symbol){
  const b=node('button',cls,symbol?icon(symbol):null,name)
  if(fn) b.onclick=safe(fn)
  return b
}
export function tool(symbol,name,fn,cls='square'){
  return label(button(cls,'',fn,symbol),name)
}
export function box(tag,key,value,cls=''){
  const input=node('input',cls)
  input.type=tag;input.value=value
  label(input,t(key))
  return input
}

export const modal=el('modal')
modal.oncancel=e=>{e.preventDefault();el('dismiss').click()}
export function close(){
  modal.close()
  el('body').replaceChildren()
  el('foot').replaceChildren()
  text('modalTitle','')
  el('dismiss').onclick=null
}
export function dialog(title,content,actions,cancel,wide=false){
  modal.classList.toggle('wide',wide)
  text('modalTitle',title)
  el('body').replaceChildren(...content)
  el('foot').replaceChildren(...actions)
  el('dismiss').hidden=!cancel
  el('dismiss').onclick=cancel||null
  if(!modal.open) modal.showModal()
  modal.setAttribute('aria-labelledby','modalTitle')
  el('body').scrollTop=0
}
export function ask(key,content,keys,wide=false,configure=null){
  return new Promise(resolve=>{
    function finish(value){
      close()
      resolve(value)
    }
    const buttons=keys.map((k,i)=>button(i===keys.length-1?'solid':k==='cancel'?'plain':'border',t(k),()=>finish(k)))
    dialog(key==='info'?'ScrollSail':t(key),content,buttons,()=>finish('cancel'),wide)
    configure?.(buttons,finish)
  })
}

export async function working(key,job){
  const ctl=new AbortController(),p=node('progress',''),status=node('p','dim')
  const stop=()=>ctl.abort()
  const update=(value,description='')=>{
    p.max=1;p.value=value
    status.textContent=description
  }
  dialog(t(key),[p,status],[button('plain',t('cancel'),stop)],stop)
  try{
    await nextPaint()
    const value=await job(ctl.signal,update)
    stopped(ctl.signal)
    return value
  } finally { close() }
}

export function download(blob,name){
  const a=node('a','')
  a.href=URL.createObjectURL(blob)
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

export function guide(){
  const blocks=[['guide1','guidePhotos'],['guide2','guideCapture'],['guide3','guidePrivacy']]
  const items=blocks.map(([h,p])=>node('div','',node('h3','',t(h)),node('p','',t(p))))
  return ask('help',[...items,node('div','inset',icon('info'),t('shortcuts'))],['ok'])
}
