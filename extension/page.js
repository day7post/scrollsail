// Chrome serializes this function into the tab's isolated world. Keep it
// self-contained. No content script runs until the extension action is used.
export function begin(mode,zh,axis) {
  globalThis.__scrollSail?.stop()
  const doc=document.scrollingElement
  let target,initial,box,limit,origin=0,overlay,help,timer,error
  const axisLength=axis?'scrollWidth':'scrollHeight',visible=axis?'clientWidth':'clientHeight'
  const cross=axis?'scrollTop':'scrollLeft',along=axis?'scrollLeft':'scrollTop'
  const main=axis?'left':'top'
  const events=new AbortController(),picker=new AbortController()
  const bind=(obj,type,fn,signal=events.signal)=>obj.addEventListener(type,fn,{capture:true,signal})
  function remove(){
    picker.abort()
    overlay?.remove()
    help?.remove()
  }
  function stop(reason='cancel'){
    if(error)return
    error=reason
    remove()
    clearTimeout(timer)
    events.abort()
    if(initial&&target.isConnected)target.scrollTo({...initial,behavior:'instant'})
  }
  function keep(){
    clearTimeout(timer)
    if(!error)timer=setTimeout(stop,target?15000:45000)
  }
  function measure(node){
    const full=node===doc
    const r=node.getBoundingClientRect()
    const root=document.documentElement
    const w=full?root.clientWidth:node.clientWidth, h=full?root.clientHeight:node.clientHeight
    // clientLeft/Top are integer CSS pixels, even for fractional borders.
    // Retain a leading scrollbar when present (e.g. RTL scrolling panels).
    const style=getComputedStyle(node)
    const edge=(value,border)=>Math.abs(value-parseFloat(border))<.51?parseFloat(border):value
    const x=full?root.clientLeft:r.left+edge(node.clientLeft,style.borderLeftWidth)
    const y=full?root.clientTop:r.top+edge(node.clientTop,style.borderTopWidth)
    return {x,y,w,h,vw:innerWidth,vh:innerHeight,dpr:devicePixelRatio}
  }
  function choose(node){
    remove()
    if(!node||!node.isConnected)return stop('region')
    target=node
    box=measure(node)
    const {x,y,w,h,vw,vh}=box
    const r=node.getBoundingClientRect()
    if(x<-.1||y<-.1||x+w>vw+.1||y+h>vh+.1||w<8||h<24||
      (node!==doc&&(Math.abs(r.width-node.offsetWidth)>1||Math.abs(r.height-node.offsetHeight)>1)))
      return stop('region')
    initial={left:node.scrollLeft,top:node.scrollTop}
    limit=Math.max(0,node[axisLength]-(axis?w:h))
    if(axis&&getComputedStyle(node).direction==='rtl')origin=-limit
    keep()
  }
  function step(pos){
    if(error)return {error}
    keep()
    if(!target)return {picking:true}
    if(document.hidden||!target.isConnected)return {error:'changed'}
    if(pos!=null)target.scrollTo({...initial,[main]:pos+origin,behavior:'instant'})
    const now=measure(target)
    if(Object.keys(box).some(k=>box[k]!==now[k])||target[cross]!==initial[axis?'top':'left'])return {error:'changed'}
    return {box,axis,pos:target[along]-origin,limit,end:target[axisLength]-(axis?box.w:box.h)}
  }
  globalThis.__scrollSail={step,stop}
  bind(window,'keydown',e=>{
    if(e.key==='Escape'){
      e.stopImmediatePropagation()
      e.preventDefault()
      stop()
    }
  })
  bind(document,'visibilitychange',()=>{if(document.hidden)stop('changed')})
  bind(window,'pagehide',()=>stop('changed'))
  keep()
  if(mode==='page'){
    choose(doc)
    return step()
  }
  function layer(style){
    const div=document.createElement('div')
    div.style.cssText='all:initial;position:fixed;pointer-events:none;z-index:2147483647;box-sizing:border-box;'+style
    document.documentElement.append(div)
    return div
  }
  overlay=layer('display:none;outline:3px solid #008279;background:#0d99802a;border-radius:4px')
  help=layer('top:14px;left:50%;transform:translateX(-50%);padding:10px 16px;border-radius:8px;background:#143d40;color:white;font:600 14px/1.5 system-ui')
  help.textContent=zh?'点击一个滚动区域 · Esc 取消':'Click a scrolling panel · Esc to cancel'
  const candidate=e=>e.composedPath().find(n=>n instanceof HTMLElement&&n!==doc&&
    n[axisLength]>n[visible]+1 && /^(auto|scroll|overlay)$/.test(getComputedStyle(n)[axis?'overflowX':'overflowY']))
  bind(window,'pointermove',e=>{
    const n=candidate(e)
    overlay.style.display=n?'block':'none'
    if(n){
      const {x,y,w,h}=measure(n)
      Object.assign(overlay.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
    }
  },picker.signal)
  const suppress=e=>{e.preventDefault();e.stopImmediatePropagation()}
  for(const type of ['pointerdown','pointerup','mousedown','mouseup','click']) {
    bind(window,type,e=>{
      suppress(e)
      if(type==='click'&&e.isTrusted) choose(candidate(e))
    },picker.signal)
  }
  return step()
}

export function step(pos){return globalThis.__scrollSail?.step(pos)??{error:'changed'}}
export function restore(){globalThis.__scrollSail?.stop();delete globalThis.__scrollSail}
