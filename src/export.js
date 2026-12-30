import { pixels, rect, limits } from './layout.js'

const u32 = n=>Uint8Array.of(n>>>24,n>>>16,n>>>8,n)
const table = Uint32Array.from({length:256},(_,x)=>{
  for(let i=0;i<8;i++) x=x>>>1 ^ (x&1 ? 0xedb88320 : 0)
  return x
})
const text = new TextEncoder()
function chunk(name,data) {
  const tag=text.encode(name)
  let crc=-1
  for (const bytes of [tag,data]) for (let i=0;i<bytes.length;i++) crc=crc>>>8 ^ table[(crc^bytes[i])&255]
  return [u32(data.length),tag,data,u32(~crc)]
}

function stop(signal) {
  if(signal?.aborted) throw new DOMException('Cancelled','AbortError')
}

// PNG scanlines are valid FlateDecode input for a PDF using predictor 15.
// Encode small tiles, so a very long image never needs a full-size canvas.
async function deflate(plan,signal,update) {
  const {width:w,height:h}=plan, row=3*w+1
  const codec=new CompressionStream('deflate')
  const reader=new Response(codec.readable).arrayBuffer()
  const writer=codec.writable.getWriter()
  let prev=new Uint8ClampedArray(4*w)
  try {
    for(let y=0;y<h;){
      stop(signal)
      const count=Math.min(h-y, Math.max(1,Math.floor(524288/w)))
      const {data}=pixels(plan,y,count)
      const out=new Uint8Array(row*count)
      let p=0
      for(let line=0;line<count;line++){
        const src=data.subarray(line*4*w,(line+1)*4*w)
        let horizontal=0,vertical=0
        for(let n=4;n<src.length;n+=44){
          horizontal+=Math.abs(src[n]-src[n-4])
          vertical+=Math.abs(src[n]-prev[n])
        }
        const up=vertical<horizontal
        out[p++]=up ? 2 : 1
        for(let n=0;n<src.length;n+=4){
          const ref=up ? prev : src, k=up ? n : n-4
          out[p++]=src[n]-(ref[k]||0)
          out[p++]=src[n+1]-(ref[k+1]||0)
          out[p++]=src[n+2]-(ref[k+2]||0)
        }
        prev=src
      }
      await writer.write(out)
      y+=count
      update(y/h)
    }
    await writer.close()
    return new Uint8Array(await reader)
  } catch (e) {
    await writer.abort().catch(()=>{})
    await reader.catch(()=>{})
    throw e
  }
}

async function png(plan,signal,update) {
  const header=Uint8Array.of(...u32(plan.width),...u32(plan.height),8,2,0,0,0)
  const data=await deflate(plan,signal,update)
  return new Blob([Uint8Array.of(137,80,78,71,13,10,26,10),...chunk('IHDR',header),
    ...chunk('IDAT',data),...chunk('IEND',new Uint8Array())],{type:'image/png'})
}

function tile(plan,x,y,w,h){
  return {...plan,area:rect(x+plan.area.x,y+plan.area.y,w,h),width:w,height:h}
}

// Minimize contrast along a prospective page break, within the final 8%.
// Never duplicate or remove rows between consecutive pages.
function breakAt(plan,start,end) {
  if(end===plan.height || end-start<40) return end
  const n=Math.min(160,Math.ceil((end-start)*.08))
  const {width:w,data}=pixels(plan,end-n,n)
  let best=end, low=Infinity
  for (let j=n-1;j>0;j--) {
    let cost=0
    for(let i=0;i<w;i+=Math.max(1,w>>10)){
      const k=4*(j*w+i), p=k-4*w
      cost+=Math.abs(data[k+1]-data[p+1])
      if(i) cost+=Math.abs(data[k+1]-data[k-3])
    }
    if(cost<low){low=cost; best=end-n+j}
    if(!low) break
  }
  return best
}

export function pageTiles(plan) {
  const {width:w,height:h}=plan, sideways=w>h
  const pw=sideways ? 842 : 595, ph=sideways ? 595 : 842
  const scale=sideways ? ph/h : pw/w
  const step=Math.max(1,Math.floor((sideways ? pw : ph)/scale))
  const length=sideways ? w : h, pages=[]
  for(let p=0;p<length;){
    if(pages.length>=400) throw Error('pages')
    const end=Math.min(length,p+step)
    const q=sideways ? end : breakAt(plan,p,end)
    pages.push(sideways ? tile(plan,p,0,q-p,h) : tile(plan,0,p,w,q-p))
    p=q
  }
  return {pw,ph,scale,pages}
}

// Minimal PDF 1.4. Each page has one opaque RGB image and one draw operation.
// There are no hidden source images, editable masks, filenames or links.
async function pdf(plan,signal,update) {
  const {pw,ph,scale,pages}=pageTiles(plan)
  const pieces=[],offsets=[0]
  let length=0
  function emit(s){
    const part=typeof s==='string' ? text.encode(s) : s
    pieces.push(part)
    length+=part.length
  }
  function obj(id,props,data){
    offsets[id]=length
    emit(id+' 0 obj\n<< '+props)
    if(data){
      emit(' /Length '+data.length+' >>\nstream\n')
      emit(data)
      emit('\nendstream')
    }else emit(' >>')
    emit('\nendobj\n')
  }
  emit('%PDF-1.4\n%âãÏÓ\n')
  obj(1,'/Type /Catalog /Pages 2 0 R')
  obj(2,'/Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>3+3*i+' 0 R').join(' ')+']')
  for(let i=0;i<pages.length;i++){
    const pg=pages[i], id=i*3+3
    const data=await deflate(pg,signal,k=>update((i+k)/pages.length))
    obj(id,'/Type /Page /Parent 2 0 R /MediaBox [0 0 '+pw+' '+ph+'] /Resources << /XObject << /Im '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R')
    obj(id+1,'/Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /Width '+pg.width+' /Height '+pg.height+
      ' /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /Columns '+pg.width+' /BitsPerComponent 8 >>',data)
    const h=pg.height*scale
    obj(id+2,'',text.encode('q\n'+(pg.width*scale).toFixed(5)+' 0 0 '+h.toFixed(5)+' 0 '+(ph-h).toFixed(5)+' cm\n/Im Do\nQ'))
  }
  const index=length
  emit('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
  for(const n of offsets.slice(1)) emit(String(n).padStart(10,'0')+' 00000 n \n')
  emit('trailer\n<< /Root 1 0 R /Size '+offsets.length+' >>\nstartxref\n'+index+'\n%%EOF\n')
  return new Blob(pieces,{type:'application/pdf'})
}

export function canCanvas({width:w,height:h}) {
  return w<=limits.side && h<=limits.side && w*h<=16_000_000
}

export async function save(plan,type,{signal,update=()=>{},quality=.94}={}) {
  stop(signal)
  if(type==='png') return png(plan,signal,update)
  if(type==='pdf') return pdf(plan,signal,update)
  if(type!=='jpeg'||!canCanvas(plan)) throw Error('size')
  const canvas=document.createElement('canvas')
  canvas.width=plan.width; canvas.height=plan.height
  const ctx=canvas.getContext('2d',{alpha:false})
  const {width,height,data}=pixels(plan)
  ctx.putImageData(new ImageData(data,width,height),0,0)
  try {
    return await new Promise((res,rej)=>canvas.toBlob(b=>b?.type==='image/jpeg' ? res(b) : rej(Error('codec')),'image/jpeg',quality))
  } finally { canvas.width=canvas.height=0 }
}
