"""Exercise the unmodified MV3 package with Chrome for Testing's real action."""
import argparse
import json
import re
import tempfile
import time
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright,expect
from browser import export,equal,finished,mae
from fixture import screenshots
from source import loopback


def until(pg,fn,seconds=8):
    end=time.monotonic()+seconds
    while time.monotonic()<end:
        value=fn()
        if value:return value
        pg.wait_for_timeout(65)
    raise AssertionError('condition timed out')


def action(pg,cdp,sw,button,wide=False):
    # Trigger the actual toolbar action. Calling openPopup alone does not
    # grant activeTab, and adding permanent test hosts would hide that error.
    ext=sw.url.split('/')[2]
    tabs=cdp.send('Target.getTargets',{'filter':[{'type':'tab'}]})['targetInfos']
    tab=next(t['targetId'] for t in tabs if t['url']==pg.url)
    cdp.send('Extensions.triggerAction',{'id':ext,'targetId':tab})
    popup='chrome-extension://'+ext+'/popup.html'
    def find():
        entries=cdp.send('Target.getTargets')['targetInfos']
        return next((t['targetId'] for t in entries if t['url']==popup),None)
    session=cdp.send('Target.attachToTarget',{'targetId':until(pg,find),'flatten':False})['sessionId']
    script="""function press(){
      const el=document.getElementById('%s')
      if(el?.onclick && document.readyState==='complete'){
        if(%s)document.getElementById('horizontal').click()
        el.click()
      }
      else setTimeout(press,10)
    }
    press()
    """%(button,json.dumps(wide))
    cdp.send('Target.sendMessageToTarget',{'sessionId':session,'message':json.dumps({
        'id':1,'method':'Runtime.evaluate','params':{'expression':script,'userGesture':True}})})
    until(pg,lambda:not find())


def suite(p,folder,ext,url,want,smoke,channel,dpr):
    ctx=p.chromium.launch_persistent_context(folder/'profile',channel=channel,headless=True,
        viewport={'width':448,'height':640},locale='en-US',device_scale_factor=dpr,
        args=['--disable-extensions-except='+ext,'--load-extension='+ext,
              '--force-device-scale-factor='+str(dpr)])
    ctx.set_default_timeout(10000)
    errors=[]
    ctx.on('weberror',lambda e:errors.append(str(e.error)[:220]))
    ctx.on('console',lambda m:errors.append(m.text[:190]) if m.type=='error' else None)
    ctx.on('request',lambda r:errors.append(r.url[:100]) if r.url.startswith(('https:','http:')) and not r.url.startswith(url) else None)
    try:
        sw=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
        pg=ctx.pages[0]
        cdp=ctx.browser.new_browser_cdp_session()
        grants=sw.evaluate('chrome.permissions.getAll()')
        assert not grants['origins'] and set(grants['permissions'])=={'activeTab','scripting'},grants
        def badge():
            return sw.evaluate('chrome.action.getBadgeText({})')
        def launch(mode):
            panel=mode in ('panel','across','rtl')
            action(pg,cdp,sw,'panel' if panel else 'page',mode in ('wide','across','rtl'))
            if panel:
                pg.get_by_text(re.compile('Click a scrolling panel|点击一个滚动区域')).wait_for()
                pg.mouse.move(160,270)
                pg.mouse.click(160,270)
        def setup(mode):
            panel=mode in ('panel','across','rtl')
            wide=mode in ('wide','across','rtl')
            pg.bring_to_front()
            size={'width':640,'height':448} if wide else {'width':448,'height':640}
            pg.set_viewport_size({'width':790,'height':760} if panel else size)
            pg.goto(url+('' if mode=='page' else mode))
            pg.evaluate('async()=>Promise.all([...document.images].map(i=>i.decode()))')
            elem='document.getElementById("panel")' if panel else 'document.scrollingElement'
            prop=elem+('.scrollLeft' if wide else '.scrollTop')
            pg.evaluate(prop+('=-237' if mode=='rtl' else '=237'))
            original=pg.evaluate(prop)
            # Fractional device scales round the requested CSS offset to a
            # device pixel. Verify exact restoration of the measured value.
            assert abs(abs(original)-237)<=.5/dpr+.001
            return lambda:pg.evaluate(prop)==original
        def get_editor():
            def check():
                assert badge()!='!',('capture failed',errors)
                return next((x for x in ctx.pages if '/studio.html' in x.url),None)
            editor=until(pg,check,14)
            editor.locator('#dims:not(:empty)').wait_for()
            return editor
        for mode in ['page','panel','wide','across','rtl']:
            pos=setup(mode)
            launch(mode)
            editor=get_editor()
            finished(editor)
            expected=want if mode in ('page','panel') else want.transpose(Image.Transpose.TRANSPOSE)
            width,height=round(expected.width*dpr),round(expected.height*dpr)
            expect(editor.locator('#dims')).to_have_text(f'{width} × {height} px')
            assert pos(),mode
            assert editor.url.endswith('/studio.html'),editor.url
            assert editor.locator('.source').count()==6
            saved=export(editor,folder)
            if dpr==1:
                equal(saved,expected)
            else:
                assert saved.size==(width,height)
                diff=mae(saved.resize(expected.size,Image.Resampling.LANCZOS),expected)
                assert diff<6,(mode,diff)
            assert editor.evaluate('[localStorage.length,sessionStorage.length]')==[0,0]
            editor.close()
            print('PASS',mode,'6 screens,', 'exact pixels' if dpr==1 else f'DPR {dpr} MAE {diff:.3f}',
                  'sticky edges, original offset, clean URL',flush=True)
        if not smoke:
            for interrupt in ['esc','switch','resize','navigate','escape-picker']:
                pos=setup('page')
                other=None
                if interrupt=='escape-picker':
                    action(pg,cdp,sw,'panel')
                    pg.get_by_text(re.compile('Click a scrolling panel|点击一个滚动区域')).wait_for()
                    pg.keyboard.press('Escape')
                    pg.wait_for_timeout(450)
                else:
                    launch('page')
                    until(pg,lambda:badge()=='2')
                    if interrupt=='switch':
                        other=ctx.new_page()
                    elif interrupt=='resize':
                        pg.set_viewport_size({'width':462,'height':625})
                    elif interrupt=='navigate':
                        pg.goto(url+'panel')
                    else:
                        pg.keyboard.press('Escape')
                    until(pg,lambda:badge() in ('','!'))
                if interrupt!='navigate':assert pos(),interrupt
                if other:other.close()
                assert pg in ctx.pages
                assert not any(q.url.startswith(sw.url.rsplit('/',1)[0]+'/studio.html') for q in ctx.pages),interrupt
                print('PASS discard on',interrupt,flush=True)
            pos=setup('page')
            launch('page')
            until(pg,lambda:badge()=='2')
            pg.evaluate("document.body.style.paddingBottom='500px'")
            editor=get_editor()
            expect(editor.locator('#body')).to_contain_text(re.compile('page length changed|页面长度发生变化'))
            editor.locator('#dismiss').click()
            assert pos()
            editor.goto(editor.url+'#capture=expired')
            editor.reload()
            expect(editor.locator('#body')).to_contain_text(re.compile('capture session ended|截图会话已结束'))
            expect(editor.locator('.source')).to_have_count(0)
            print('PASS visible partial warning and expired handoff',flush=True)
        assert not errors,errors
        print('PASS',channel,ctx.browser.version,'activeTab + scripting only, no remote requests',flush=True)
    finally:
        if errors:print('Page errors',errors[:4])
        ctx.close()


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--ext',type=Path,default=Path('dist/extension'))
    ap.add_argument('--channel',default='chromium')
    ap.add_argument('--dpr',type=float,default=1)
    ap.add_argument('--smoke',action='store_true')
    args=ap.parse_args()
    with tempfile.TemporaryDirectory() as tmp,sync_playwright() as p:
        folder=Path(tmp)
        _,want=screenshots(folder)
        with loopback(want) as url:
            suite(p,folder,str(args.ext.resolve()),url,want,args.smoke,args.channel,args.dpr)
