import { picture, rng } from './data.js'

export function scene(seed, pattern='text', noise=0) {
  const r=rng(seed), w=96+r(340), h=160+r(470)
  const top=r(Math.floor(h*.19)), tail=r(Math.floor(h*.15))
  const body=h-top-tail, scroll=1+r(Math.floor(body*.8))
  const words=Uint32Array.from({length:2048},()=>r(1<<24))
  function chart(x,y) {
    const line=Math.floor(y/24), i=y%24
    const n=words[line+7]
    if(pattern==='dense') return words[(x+y*17)%2048]^((y*0x59885a1)>>>5)
    if(pattern==='photo') return Math.round((125+95*Math.cos(x*.02+y*.07)))*65536 +
      (Math.floor(125+90*Math.sin(x*.014+y*.035))<<8)+words[(x+y*31)%2048]%55
    if(pattern==='bars') return i<3 ? 0xffffff : n
    if(pattern==='chat') {
      const bubble=Math.floor(y/56), k=y%56, a=words[bubble+2]
      const left = a%2 ? 7 : 24
      if(k<7 || x<left || x>left+w*.48+a%18) return 0xf8f9fd
      if(k>12 && k<45 && k%15<9 && x>left+5 && x<left+32+a%12 &&
         words[(x*7+bubble*31)%2048]&(1<<(k%15))) return 0x293943
      return a%2 ? 0xd9edd9 : 0xf0e7dd
    }
    if (i<5 || i>=19 || x<14 || x>Math.max(48,w*.38)+n%(Math.floor(w*.44)) || x%8===0) return 0xfefefe
    const k=words[(line*19+Math.floor(x/8)*391)%2048]
    return k & (1<<((x%8+i*7)%23)) ? 0x252c31 : 0xfefefe
  }
  function frame(offset) {
    const image=picture(w,h,(x,y)=>y<top ? 0x134469+x%8*10 : y>=h-tail ? 0xf6b662 : chart(x,y+offset-top))
    if(noise) for(let i=0;i<image.data.length;i++) if(i%4!==3) image.data[i]+=r(2*noise+1)-noise
    return image
  }
  return {first:frame(0),next:frame(scroll),w,h,scroll,top,tail}
}

export function flip({width:w,height:h,data}){
  const out = new Uint8ClampedArray(data.length)
  const a=new Uint32Array(data.buffer), b=new Uint32Array(out.buffer)
  for(let i=0;i<w;i++)for(let j=0;j<h;j++)b[i*h+j]=a[j*w+i]
  return {width:h,height:w,data:out}
}
