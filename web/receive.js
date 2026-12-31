import { photo } from './media.js'
import { limits } from '../src/layout.js'
import { pngBytes } from '../src/capture.js'
import { stopped } from '../src/sampling.js'

export function receive(signal,update){
  const key=location.hash.slice(9)
  window.history.replaceState(null,'',location.pathname)
  return new Promise((resolve,reject)=>{
    const port=chrome.runtime.connect({name:'capture-'+key})
    const frames=[]
    let done=false, used=0
    const abort=()=>finish(new DOMException('Cancelled','AbortError'))
    signal.addEventListener('abort',abort)
    function finish(err,partial){
      if(done)return
      done=true
      signal.removeEventListener('abort',abort)
      port.disconnect()
      if(err) reject(err)
      else resolve({frames,partial,axis:frames[0].axis})
    }
    port.onDisconnect.addListener(()=>{void chrome.runtime.lastError;finish(Error('missing'))})
    port.onMessage.addListener(async msg=>{
      try {
        stopped(signal)
        if(msg.end){
          if(!frames.length)throw Error('missing')
          finish(null,msg.partial);return
        }
        const {pos,png,total,w,h,axis}=msg
        if(frames.length>=limits.frames||!Number.isInteger(pos)||pos<0||![0,1].includes(axis)||
          frames.length&&(axis!==frames[0].axis||pos<=frames.at(-1).pos))throw Error('missing')
        const file=new File([pngBytes(png)],'Page '+String(frames.length+1).padStart(2,'0')+'.png',{type:'image/png'})
        const frame=await photo(file,signal,limits.pixels-used)
        if(w!==frame.width||h!==frame.height)throw Error('missing')
        used+=frame.width*frame.height
        frames.push({...frame,pos,run:key,axis})
        update(frames.length/total)
        port.postMessage('next')
      } catch(e){finish(e)}
    })
    port.postMessage('next')
  })
}
