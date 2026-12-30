import { canvas } from './media.js'
import { t,zh } from './lang.js'

// An original four-screen field journal. Repaint the navigation at each
// offset just like a fixed toolbar in the source app. No external assets.
export function example(){
  const W=720,H=2140,h=760,top=68,foot=44
  const sheet=canvas(W,H), c=sheet.getContext('2d',{alpha:false,willReadFrequently:true})
  const ink='#143c40', paper='#fffaf0',red='#da4b2d',white='#fffbed',sea='#167984'
  const serif=zh?'"Songti SC", SimSun, serif':'Georgia, serif'
  const sans='"Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
  const tr=(a,b)=>zh?a:b
  function fill(color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function path(color,value){c.fillStyle=color;c.fill(new Path2D(value))}
  function line(color,n,value){c.strokeStyle=color;c.lineWidth=n;c.stroke(new Path2D(value))}
  function dot(color,x,y,r){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
  function label(value,x,y,size,color=ink,font=sans,weight=500){
    c.fillStyle=color;c.font=weight+' '+size+'px '+font;c.fillText(value,x,y)
  }
  function window(x,y,w,h,job){
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip();job();c.restore()
  }
  let seed=923
  const rand=n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(n*seed/4294967296)}
  function sky(height){
    const gradient=c.createLinearGradient(0,0,0,height)
    gradient.addColorStop(0,'#97d2d8');gradient.addColorStop(1,'#f6eabb')
    fill(gradient,0,0,W,height)
  }
  function water(y,h){
    const gradient=c.createLinearGradient(0,y,0,y+h)
    gradient.addColorStop(0,'#42acac');gradient.addColorStop(.42,'#168795');gradient.addColorStop(1,'#0a555f')
    fill(gradient,0,y,W,h)
    for(let i=0;i<310;i++) {
      const x=rand(W),dy=y+rand(h), dx=rand(52)+2
      path(['#9ddbd293','#053b501f','#abdace79','#0c5866a2'][rand(4)],'M'+x+' '+dy+'l'+dx+' -1 -3 '+(rand(3)+1)+'Z')
    }
  }
  function birds(x,y,scale=1){
    c.save();c.translate(x,y);c.scale(scale,scale)
    for(const [dx,dy,k] of [[0,13,.9],[58,0,1.1],[97,29,.6],[34,47,.56]]){
      c.save();c.translate(dx,dy);c.scale(k,k)
      path(ink,'M-20 0Q-5 -3 0 6Q6 -6 22 -7Q8 -3 1 12H-1Q-7 2 -20 0Z')
      c.restore()
    }
    c.restore()
  }
  function boat(x,y,k){
    c.save();c.translate(x,y);c.scale(k,k)
    path(white,'M-5 -92L-51 -8H-5Z')
    path('#ffc666','M0 -73 35 -9H0Z')
    path(ink,'M-60 -3H43L29 9H-39Z')
    path('#f8edc3','M-66 10H48L-6 14Z')
    for(let j=0;j<9;j++) fill('#b1ded4',rand(48)-34,18+rand(27),rand(24),2)
    c.restore()
  }
  function fir(x,y,k,col){
    c.save();c.translate(x,y);c.scale(k,k)
    path(col,'M-4 2V-15H-31L-12 -45H-25L-10 -66H-19L0 -112 17 -65H9L26 -41H13L30 -14H4V1Z')
    c.restore()
  }
  function house(x,y,w,h,col){
    c.save();c.translate(x,y)
    fill(col,0,-h,w,h)
    path('#c4653b','M-4 '+(-h)+'l7 -15h'+w+'l-3 15Z')
    fill('#d1965d',w*.76,-h,w*.24,h)
    fill(ink,w*.36,-h*.59,w*.19,h*.59)
    fill(sea,w*.09,-h*.78,w*.15,h*.22)
    fill(white,w*.65,-h*.79,w*.15,h*.24)
    c.restore()
  }
  fill(paper,0,0,W,H)
  dot(red,50,33,15);fill(paper,31,35,38,3);fill(paper,31,41,38,3)
  label(tr('沿岸手记','Shore journal'),80,43,25,ink,serif,700)
  label('Vol. 06',526,42,20,ink,serif)
  line(ink,2,'M649 23H667V46L658 40 649 46Z')
  fill('#c7d0bf',34,67,652,1)
  label(tr('旅行笔记   /   夏季','Field notes   /   Summer'),40,118,20,red,sans,650)
  label(tr('去海边等一场日落','The last ferry out'),38,191,zh?56:60,ink,serif,700)
  label(tr('南岸步道     ·     徒步 6.4 公里     ·     晴','South coast trail     ·     6.4 km     ·     Clear sky'),42,239,22,'#526865')
  window(0,276,W,426,()=>{
    sky(229)
    dot('#fe7747',193,139,69)
    path('#fff5cf','M-10 114L32 110Q55 84 88 102Q124 78 151 104L233 112ZM237 79L276 72Q301 58 317 70Q338 61 366 74L405 78Z')
    path('#96b9af','M-1 151L48 142 84 159 157 186 220 177 311 198 386 205 465 192 536 231H-4Z')
    path('#508e90','M-2 151L47 170 81 172 119 187 176 183 233 204 291 211 345 228H-4Z')
    path('#24737c','M-4 187L31 191 78 205 104 205 123 213 201 228H-5Z')
    water(222,204)
    for(let i=0;i<76;i++) fill('#fae3a4',125+rand(126),223+rand(76),rand(33),rand(2)+1)
    birds(290,76,.85);boat(126,340,.89);boat(340,268,.29)
    path('#0a414e','M321 321 381 295 386 259 419 252 436 214 521 186 569 202 642 182 666 152 730 151V440H481L496 374 452 346Z')
    path('#236064','M336 315L396 276 427 278 441 239 481 230 461 291 427 321Z')
    path('#8ea44d','M368 272L433 218 480 200 544 194 608 186 720 136V265L602 235 493 235 454 225Z')
    path('#d7bf69','M485 234Q645 188 711 225L720 238Q637 210 485 234Z')
    path('#123b43','M450 305 506 263 541 288 617 256 727 245V450H402L460 392 490 351Z')
    path('#e4a565','M438 376L506 273 482 336 545 310 498 347Z')
    house(550,209,73,31,'#fff8dd')
    path(white,'M487 220L504 91H537L550 220Z')
    path('#c0d4bd','M524 96H537L550 220H529Z')
    path(red,'M495 158L498 131H541L544 158ZM489 206L491 181H546L549 206Z')
    fill(ink,494,91,52,8);fill(ink,502,64,36,27)
    fill('#ffcf75',507,70,10,17);fill('#ffcf75',521,70,12,17)
    path(red,'M495 66L520 44 545 66Z')
    fill(ink,519,30,2,21);dot(ink,520,32,3)
    line(ink,2,'M491 92V80H549V92M496 81V91M544 81V91')
    fill(ink,511,103,9,17);fill(ink,511,162,9,12);fill(ink,512,204,12,16)
    for(let i=0;i<17;i++) fir(631+rand(112),166+rand(44),.45+rand(45)/80,rand(2)?'#185452':'#0f4444')
    for(let i=0;i<44;i++) fir(515+rand(240),320+rand(202),.6+rand(10)*.15,rand(2)?'#183e42':'#24635d')
    path('#072f3a','M-4 444L73 395 112 401 168 389 204 411 236 416 239 437ZM251 442L310 390 373 404 398 397 421 440Z')
  })
  function section(y,n,title,en,lines,english){
    label('0'+n,42,y,34,red,serif,600)
    label(tr(title,en),111,y,36,ink,serif,700)
    const body=zh?lines:english
    for(let i=0;i<body.length;i++)label(body[i],42,y+57+i*40,24,'#375859')
  }
  section(786,1,'灯塔下的小路','Along the headland',
    ['从码头出发，沿着石阶向上。松针落了满地，踩上去沙沙','作响。转过最后一道弯，灯塔和海面同时出现在眼前。'],
    ['Start at the pier and climb the stone steps. Past the','last bend, the pines give way to open water.'])
  window(40,932,640,338,()=>{
    sky(189);dot('#fff4c6',455,67,36)
    path('#97b5a1','M-5 123L52 86 155 53 280 98 404 105 502 147 680 89V189H-6Z')
    path('#508a77','M-4 96L132 117 172 105 236 133 315 99 388 129 457 156 640 102V199H-5Z')
    for(let i=0;i<49;i++) fir(rand(644),159+rand(34),.18+rand(5)/19,'#285f58')
    for(let k=0;k<3;k++)for(let x=-2;x<665;){
      const width=34+rand(62)
      house(x,145+k*32+rand(12),width,23+rand(42),['#fff2cd','#ffa965','#eee4be','#ffe1a3'][rand(4)])
      x+=width-1
    }
    fill(ink,0,208,640,10);water(216,130)
    boat(342,288,.88);boat(98,264,.4);boat(524,281,.59);birds(294,44,.63)
    path(ink,'M-2 306H172V317H-2Z');fill(ink,141,292,9,46)
  })
  section(1355,2,'港口的午后','The quiet harbour',
    ['白墙、红瓦和几条晒网的小船。岸边的咖啡店只有四张','桌子，最靠窗的那一张，正好能看清对岸的房子。'],
    ['Four tables, one open window, and a view of the','red roofs all the way across the harbour.'])
  window(40,1502,640,318,()=>{
    fill('#b2dadd',0,0,640,318)
    path('#ede6c7','M0 0H640V58L541 82 428 60 370 82 285 113 249 220 192 264 77 245 0 306Z')
    line('#fef8e8',13,'M-2 57L105 118 167 190 226 96 395 35 582 61 641 16M99 -2L105 118 69 202 31 238')
    for(let i=0;i<54;i++) dot('#9bb681',rand(157),rand(87),rand(6)+3)
    c.setLineDash([8,7]);line(red,4,'M67 194L165 189 228 110 362 72 469 43 546 64');c.setLineDash([])
    for(const [x,y] of [[67,194],[228,110],[546,64]]){dot(red,x,y,12);dot(white,x,y,5)}
    label(tr('码头','Pier'),28,168,21);label(tr('灯塔','Light'),190,83,21);label(tr('港口','Harbour'),520,38,21)
    boat(350,230,.51)
    label('N',575,209,24,ink,serif,650)
    path(ink,'M584 215L568 272 584 257Z');path(white,'M584 215L600 272 584 257Z')
  })
  section(1902,3,'回程的渡船','The ferry home',
    ['日落前，最后一班渡船拉响了汽笛。甲板上有人招手，','海岸线慢慢变成了手绘地图上的一条细线。'],
    ['At dusk the last ferry sounds its horn. From the','deck the coastline fades to a line on the map.'])
  fill(ink,0,H-foot,W,foot)
  label('06     /     12',38,H-15,18,white,serif)
  label(tr('沿岸手记','Shore journal'),545,H-15,18,white,sans,600)
  const input=canvas(W,h),out=input.getContext('2d',{alpha:false,willReadFrequently:true})
  const frames=[0,460,920,1380].map((y,i)=>{
    out.drawImage(sheet,0,-y)
    out.drawImage(sheet,0,0,W,top,0,0,W,top)
    out.drawImage(sheet,0,H-foot,W,foot,0,h-foot,W,foot)
    return {width:W,height:h,data:out.getImageData(0,0,W,h).data,name:t('sampleFile')+' 0'+(i+1)+'.png'}
  })
  input.width=sheet.width=0
  return frames
}
