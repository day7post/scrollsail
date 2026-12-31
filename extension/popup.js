const el=id=>document.getElementById(id)
let zh=navigator.language.startsWith('zh'),state={},axis=0
const say=(cn,en)=>zh?cn:en
function label(id,cn,en){
  const b=el(id)
  ;(b.querySelector('span')||b).textContent=say(cn,en)
}
function render(){
  document.documentElement.lang=zh?'zh-CN':'en'
  label('lang','EN','中')
  label('vertical','纵向','Vertical')
  label('horizontal','横向','Horizontal')
  el('vertical').setAttribute('aria-pressed',String(!axis))
  el('horizontal').setAttribute('aria-pressed',String(!!axis))
  if(axis)label('page','截取网页全宽','Capture full width')
  else label('page','截取网页全长','Capture full height')
  label('panel','选择可滚动区域','Choose a scrolling panel')
  label('studio','打开离线工作台','Open the offline editor')
  label('stop','停止并放弃截图','Cancel capture')
  label('tip','仅在当前网页滚动并截取可见内容。请保持标签页在前台，按 Esc 取消。图片只在本机处理。',
    'Keep this tab in front while it scrolls. Press Esc to cancel. Visible pixels are processed on this device.')
  el('stop').hidden=!state.busy
  el('page').disabled=el('panel').disabled=!!state.busy
  el('error').hidden=!state.error
  if(state.error){
    const entries={
      unsupported:['请打开普通 HTTP 或 HTTPS 网页。','Open a regular HTTP or HTTPS page.'],
      region:['请让整个滚动区域可见，避开内嵌网页。','Make the entire panel visible. Embedded frames are unsupported.'],
      changed:['页面切换或尺寸发生变化，截图已丢弃。','The page or viewport changed. Captures were discarded.'],
      size:['画面过大，请缩小窗口或选取较小区域。','Reduce the window size or pick a smaller panel.'],
      blocked:['浏览器无法截取此页。可用工作台导入截图。','Capture is blocked here. You can import screenshots in the editor.']
    }
    label('error',...entries[state.error]||entries.blocked)
  }
}
async function send(mode) {
  try {
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
    state=await chrome.runtime.sendMessage({mode,tabId:tab?.id,zh,axis})
    if(state.started||state.cancelled) return window.close()
  } catch {state={error:'blocked'}}
  render()
}
for(const k of ['page','panel','stop'])el(k).onclick=()=>send(k)
el('vertical').onclick=()=>{axis=0;render()}
el('horizontal').onclick=()=>{axis=1;render()}
el('lang').onclick=()=>{zh=!zh;render()}
el('studio').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('studio.html')})
render()
send('status')
