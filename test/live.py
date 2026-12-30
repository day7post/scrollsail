"""End-to-end tab capture of a named, generated page in an isolated browser."""
from pathlib import Path
import argparse
import tempfile
from playwright.sync_api import sync_playwright, expect
from browser import export,mae,finished
from fixture import screenshots
from source import loopback


def check(p,uri,url,folder,want):
    b=p.chromium.launch(channel='chromium',headless=True,args=[
        '--enable-usermedia-screen-capturing',
        '--auto-select-tab-capture-source-by-title=ScrollSail QA - generated document',
        '--disable-background-timer-throttling','--disable-renderer-backgrounding'])
    ctx=b.new_context(viewport={'width':448,'height':640},locale='en-US')
    src=ctx.new_page()
    src.goto(url)
    pg=ctx.new_page()
    errors=[]
    pg.on('pageerror',lambda e:errors.append(str(e)[:200]))
    pg.on('console',lambda m:errors.append(m.text[:200]) if m.type=='error' else None)
    pg.set_default_timeout(14000)
    pg.goto(uri+'#en')
    q=pg.locator
    try:
        expect(q('#dims')).to_be_visible()
        q('#capture').click()
        q('#foot .solid').click()
        expect(q('#finish')).to_be_enabled(timeout=12000)
        src.bring_to_front()
        src.evaluate("""async()=>{
            await new Promise(done=>setTimeout(done,750))
            const t0=performance.now(), max=document.scrollingElement.scrollHeight-innerHeight
            await new Promise(done=>{
                function frame(t){
                    const k=Math.min(1,(t-t0)/6600)
                    scrollTo(0,Math.round(max*k))
                    if(k>=1)done()
                    else requestAnimationFrame(frame)
                }
                requestAnimationFrame(frame)
            })
            await new Promise(done=>setTimeout(done,900))
        }""")
        pg.bring_to_front()
        q('#finish').click()
        q('.clipSettings').wait_for(timeout=24000)
        print('Preview',q('#body').inner_text()[:200],flush=True)
        q('#foot .solid').click()
        finished(pg)
        actual=export(pg,folder)
        difference=mae(actual,want)
        assert difference<4,difference
        assert not errors,errors
        print('PASS',b.version,'getDisplayMedia + MediaRecorder, real tab',actual.size,'MAE',round(difference,3))
    except Exception:
        print('Live status',q('#modal').text_content()[:350],q('#dims').text_content(),errors[:3])
        raise
    finally:
        b.close()


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--html',type=Path,default=Path('dist/ScrollSail.html'))
    args=ap.parse_args()
    with tempfile.TemporaryDirectory() as tmp,sync_playwright() as p:
        folder=Path(tmp)
        _,want=screenshots(folder)
        with loopback(want) as url:
            check(p,args.html.resolve().as_uri(),url,folder,want)
