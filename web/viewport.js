import { el,label,toggle,tool,show,text,icon,node } from './ui.js'
import { clamp,rect } from '../src/layout.js'
import { uncertain } from '../src/model.js'
import { paint } from './media.js'
import { t } from './lang.js'

const stage=el('stage'), paper=el('paper'), preview=el('preview'), rubber=el('rubber')
const px=(n)=>n+'px'
export function place(x,r){
  x.style.left=px(r.x);x.style.top=px(r.y);x.style.width=px(r.w);x.style.height=px(r.h)
}

export function dragBox(target,onDraw,finish,enabled=()=>true,scroll=null) {
  let start,active,last,raf
  const point=e=>{
    const r=target.getBoundingClientRect()
    return [clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1)]
  }
  function draw(){
    const [a,b]=start,[u,v]=point(last)
    const region=rect(Math.min(a,u),Math.min(b,v),Math.abs(u-a),Math.abs(v-b))
    onDraw(region)
    return region
  }
  function flow(){
    if(!last || !scroll) return
    const r=scroll.getBoundingClientRect()
    const step=(v,min,max)=>v<min+18?-12:v>max-18?12:0
    const x=step(last.clientX,r.left,r.right),y=step(last.clientY,r.top,r.bottom)
    if(x||y){scroll.scrollBy(x,y);draw()}
    raf=requestAnimationFrame(flow)
  }
  target.onpointerdown=e=>{
    if(!enabled()||active!=null||e.button!==0||!e.isPrimary)return
    e.preventDefault()
    active=e.pointerId
    target.setPointerCapture(active)
    start=point(e);last=e;draw()
    if(scroll) raf=requestAnimationFrame(flow)
  }
  target.onpointermove=e=>{
    if(e.pointerId===active){last=e;draw()}
  }
  function end(e){
    if(e.pointerId!==active) return
    cancelAnimationFrame(raf)
    last=e
    const area=draw(),r=target.getBoundingClientRect()
    last=start=null;active=null
    if(e.type==='pointerup' && area.w*r.width>=2 && area.h*r.height>=2) finish(area)
    else finish(null)
  }
  target.onpointerup=target.onpointercancel=target.onlostpointercapture=end
}

export function unscale(r,w,h){
  const x=clamp(Math.floor(r.x*w),0,w-1),y=clamp(Math.floor(r.y*h),0,h-1)
  return rect(x,y,clamp(Math.ceil((r.x+r.w)*w),x+1,w)-x,clamp(Math.ceil((r.y+r.h)*h),y+1,h)-y)
}

export function viewport(select,drawn){
  let current,plan,mode,index,scale=1,raf,markers=true,fit='desk',previousBox,outlined
  const point=()=>{
    const a=paper.getBoundingClientRect(),s=stage.getBoundingClientRect()
    return [clamp((s.left+s.width/2-a.left)/a.width,0,1),clamp((s.top+s.height/2-a.top)/a.height,0,1)]
  }
  const center=([u,v])=>{
    const r=paper.getBoundingClientRect(),s=stage.getBoundingClientRect()
    stage.scrollBy(r.left-s.left+r.width*u-s.width/2,r.top-s.top+r.height*v-s.height/2)
  }
  function draw(){
    raf=0
    if(!plan) return
    const r=paper.getBoundingClientRect(), s=stage.getBoundingClientRect()
    const sx=plan.width/r.width,sy=plan.height/r.height
    const x=clamp(Math.floor((s.left-r.left-65)*sx),0,plan.width-1)
    const y=clamp(Math.floor((s.top-r.top-104)*sy),0,plan.height-1)
    const w=clamp(Math.ceil((s.right-r.left+65)*sx),x+1,plan.width)-x
    const h=clamp(Math.ceil((s.bottom-r.top+104)*sy),y+1,plan.height)-y
    if (previousBox && previousBox.x<=x+10*sx && previousBox.y<=y+30*sy &&
        previousBox.x+previousBox.w>=x+w-10*sx && previousBox.y+previousBox.h>=y+h-30*sy) return
    previousBox=rect(x,y,w,h)
    const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(9e6*sx*sy/(w*h)))
    place(preview,rect(x/sx,y/sy,w/sx,h/sy))
    paint(preview,plan,previousBox,Math.min(w,w*ratio/sx),Math.min(h,h*ratio/sy))
  }
  const schedule=()=>{ if(!raf) raf=requestAnimationFrame(draw) }
  stage.addEventListener('scroll',schedule,{passive:true})
  function marks(){
    const root=el('guides')
    root.replaceChildren()
    el('eye').replaceChildren(icon(markers?'eye':'hide'))
    label(el('eye'),t(markers?'hide':'guides'))
    toggle(el('eye'),!markers)
    el('eye').disabled=!plan || mode!=='join' || !current.joins.length
    if(!plan||mode!=='join'||!markers) return
    const axis=plan.axis
    current.joins.forEach((j,i)=>{
      const part=plan.parts[i+1]
      const pos=axis ? (part.x-plan.area.x)/plan.width : (part.y-plan.area.y)/plan.height
      if(pos<=0 || pos>=1) return
      const cls='seam'+(i===index?' active':uncertain(j)?' flag':'')+(axis?' sideways':'')
      const b=tool('join',t('seam',i+1),()=>select(i,false),cls)
      b.replaceChildren(node('span','',node('b','',String(i+1))),node('span',''))
      b.style[axis?'left':'top']=pos*100+'%'
      root.append(b)
    })
  }
  function resize(newScale,reset=false) {
    if(!plan) return
    const pad=stage.clientWidth<550?84:124
    const wide=Math.max(120,stage.clientWidth-pad),tall=Math.max(120,stage.clientHeight-88)
    const anchor=reset?null:point()
    if(fit==='all') scale=Math.min(wide/plan.width,tall/plan.height,1)
    else if(fit==='desk') scale=plan.axis ? Math.min(1,tall/plan.height) : Math.min(1,wide/plan.width,Math.max(438,tall*.72)/plan.width)
    else scale=clamp(newScale,.025,4)
    const w=Math.max(1,Math.round(plan.width*scale)),h=Math.max(1,Math.round(plan.height*scale))
    paper.style.width=px(w);paper.style.height=px(h)
    text('scale',(scale<.1?(scale*100).toFixed(1):Math.round(scale*100))+'%')
    label(el('scale'),el('scale').textContent+' · '+t('original'))
    el('minus').disabled=scale<=.025
    el('plus').disabled=scale>=4
    label(el('fit'),t(fit==='all'?'fit':'fitAll'))
    previousBox=null
    if(anchor) center(anchor)
    else stage.scrollTo(0,0)
    outline(outlined)
    draw()
  }
  new ResizeObserver(()=>{if(plan)resize(scale)}).observe(stage)
  el('minus').onclick=()=>{fit='';resize(scale/1.25)}
  el('plus').onclick=()=>{fit='';resize(scale*1.25)}
  el('scale').onclick=()=>{fit='';resize(1)}
  el('fit').onclick=()=>{fit=fit==='all'?'desk':'all';resize(1,true)}
  el('eye').onclick=()=>{markers=!markers;marks()}
  function outline(area){
    outlined=area
    if(!area||!plan){rubber.hidden=true;return}
    const r=paper.getBoundingClientRect()
    rubber.hidden=false
    rubber.classList.toggle('cover',mode==='mask')
    place(rubber,rect((area.x-plan.area.x)*r.width/plan.width,(area.y-plan.area.y)*r.height/plan.height,
      area.w*r.width/plan.width,area.h*r.height/plan.height))
  }
  const unproject=r=>{
    const b=unscale(r,plan.width,plan.height)
    b.x+=plan.area.x;b.y+=plan.area.y
    return b
  }
  dragBox(el('brush'),r=>outline(unproject(r)),r=>{
    outline(null)
    drawn(r?unproject(r):null)
  },()=>plan&&mode!=='join',stage)
  return {
    render(state,p,tool,i,reset=false) {
      current=state;plan=p;mode=tool;index=i
      show('board',!!p);show('empty',!p)
      paper.classList.toggle('editing',tool!=='join')
      outline(null)
      if(!plan){
        preview.width=preview.height=0
        text('dims','');text('scale','—');label(el('scale'),t('original'))
        marks()
        return
      }
      if(reset){fit='desk';markers=true}
      text('dims',p.width+' × '+p.height+' px')
      marks()
      resize(scale,reset)
    },
    outline,
    jump(i){
      if(!plan) return
      const p=plan.parts[i+1]
      if(p)center(plan.axis?[(p.x-plan.area.x)/plan.width,.5]:[.5,(p.y-plan.area.y)/plan.height])
      schedule()
    },
    focus(i){
      const p=plan?.parts[i]
      if(p) center([(p.x+p.w/2-plan.area.x)/plan.width,(p.y+p.h/2-plan.area.y)/plan.height])
    },
    frame(r){if(plan) center([(r.x+r.w/2-plan.area.x)/plan.width,(r.y+r.h/2-plan.area.y)/plan.height])}
  }
}
