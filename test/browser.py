"""Black-box checks of the single-file workbench. Only generated inputs, offline."""
import argparse
import base64
import re
import tempfile
from pathlib import Path

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright, expect
import pymupdf
from fixture import screenshots, recording


def equal(got, want):
    assert got.size == want.size, (got.size, want.size)
    box = ImageChops.difference(got.convert('RGB'), want.convert('RGB')).getbbox()
    assert box is None, (box, got.getpixel(box[:2]), want.getpixel(box[:2]))


def mae(got, want):
    assert got.size == want.size, (got.size, want.size)
    return sum(ImageStat.Stat(ImageChops.difference(got.convert('RGB'), want.convert('RGB'))).mean) / 3


def finished(pg):
    pg.locator('#modal').wait_for(state='hidden',timeout=25000)


def export(pg, folder, fmt='png'):
    q = pg.locator
    q('#export').click()
    q('#as-'+fmt).click()
    q('#outputName').fill('AUX ...')
    if q('.ack').count():
        expect(q('#download')).to_be_disabled()
        q('.ack input').check()
    with pg.expect_download(timeout=20000) as info:
        q('#download').click()
    download = info.value
    extension = 'jpg' if fmt == 'jpeg' else fmt
    assert download.suggested_filename == '_AUX.'+extension, download.suggested_filename
    path = folder/('out.'+extension)
    download.save_as(path)
    finished(pg)
    if fmt == 'pdf':
        with pymupdf.open(path) as doc:
            img = []
            for page in doc:
                (obj,) = page.get_images(full=True)
                pix = pymupdf.Pixmap(doc, obj[0])
                img.append(Image.frombytes('RGB', (pix.width, pix.height), pix.samples))
            full = Image.new('RGB', (img[0].width, sum(im.height for im in img)))
            top = 0
            for im in img:
                full.paste(im, (0, top))
                top += im.height
            return full
    with Image.open(path) as src:
        return src.convert('RGB')


def drag(pg, where, a, b):
    box = pg.locator(where).bounding_box()
    def point(p):
        return (round(box['x']+box['width']*p[0]), round(box['y']+box['height']*p[1]))
    pg.mouse.move(*point(a))
    pg.mouse.down()
    pg.mouse.move(*point(b), steps=4)
    pg.mouse.up()


def inject(pg, file, method):
    value = base64.b64encode(file.read_bytes()).decode('ascii')
    pg.evaluate("""([base,method,name])=>{
      const dt=new DataTransfer()
      const bytes=Uint8Array.from(atob(base), c=>c.charCodeAt(0))
      dt.items.add(new File([bytes],name,{type:'image/png'}))
      const evt=method==='paste' ? new ClipboardEvent('paste',{clipboardData:dt}) :
        new DragEvent('drop',{dataTransfer:dt})
      // Firefox strips files from untrusted ClipboardEvent constructors.
      if(method==='paste' && !evt.clipboardData?.files.length)
        Object.defineProperty(evt,'clipboardData',{value:dt})
      window.dispatchEvent(evt)
    }""", [value, method, file.name])


def photo_tests(pg, folder, uri):
    files, want = screenshots(folder)
    q = pg.locator
    def dims(w,h):
        expect(q('#dims')).to_have_text(f'{w} × {h} px', timeout=15000)

    pg.goto(uri+'#zh')
    dims(720,2140)
    expect(q('#demo')).to_be_visible()
    q('#lang').click()
    expect(q('#demo')).to_have_text('Sample')
    q('#guide').click()
    pg.keyboard.press('Escape')
    finished(pg)
    q('#files').set_input_files(files[:4])
    dims(448,1486)
    expect(q('.source')).to_have_count(4)
    inject(pg,files[4],'drop')
    q('#foot .border').click()
    expect(q('.source')).to_have_count(5)
    inject(pg,files[5],'paste')
    q('#foot .border').click()
    dims(*want.size)
    expect(q('.source')).to_have_count(6)
    equal(export(pg, folder), want)
    for i in (0,3,4):
        q('.joinRow').nth(i).click()
        q('#moveSeam').press('ArrowRight')
        dims(*want.size)
        q('#stack').click()
        assert q('#dims').inner_text() != f'{want.width} × {want.height} px'
        q('#undo').click()
        dims(*want.size)
        q('#redo').click()
        q('#rematch').click()
        dims(*want.size)
    equal(export(pg,folder), want)
    q('#order').click()
    q('#sort').click()
    assert q('.framePick').evaluate_all('buttons=>buttons.map(b=>b.title)')==[f.name for f in files]
    dims(*want.size)
    equal(export(pg,folder),want)
    for button in ['#order','.miniTools button:last-child','.miniTools button:nth-child(2)']:
        q('.framePick').first.click()
        q(button).click()
        q('#undo').click()
        dims(*want.size)
    # A pending crop may never be silently bypassed by a keyboard shortcut.
    q('#crop').click()
    for n in (3,11,47,100,0,7):
        field = q('.spin input').first
        field.fill(str(n))
        field.press('Enter')
        assert q('#export').is_disabled() == (n != 0)
        if n:
            pg.keyboard.press('Control+s')
            expect(q('#modal')).not_to_be_visible()
            for control in ['#plus','#fit','#minus','#scale']:
                q(control).click()
                actual=q('#rubber').bounding_box()
                paper=q('#paper').bounding_box()
                assert abs((actual['y']-paper['y'])/paper['height']-n/want.height)<.0001
                assert abs(actual['height']/paper['height']-(1-n/want.height))<.0001
                expect(q('#export')).to_be_disabled()
    q('#applyCrop').click()
    dims(want.width,want.height-7)
    cropped = want.crop((0,7,want.width,want.height))
    equal(export(pg,folder),cropped)
    q('#mask').click()
    q('#fit').click()
    drag(pg,'#brush',(.19,.25),(.80,.34))
    masked = export(pg,folder)
    changed = ImageChops.difference(masked,cropped).getbbox()
    assert changed and changed[0]<.22*want.width and changed[2]>.78*want.width, changed
    patch = cropped.copy()
    patch.paste((25,25,25),changed)
    equal(masked,patch)
    equal(export(pg,folder,'pdf'),patch)
    jpg = export(pg,folder,'jpeg')
    assert mae(jpg,patch)<5
    assert max(jpg.getpixel(((changed[0]+changed[2])//2,(changed[1]+changed[3])//2)))<30
    q('#order').click()
    expect(q('#modal')).to_be_visible()
    q('#dismiss').click()
    q('#undo').click()
    equal(export(pg,folder),cropped)
    q('#redo').click()
    equal(export(pg,folder),masked)
    q('#clear').click()
    q('#foot .solid').click()
    expect(q('#undo')).to_be_disabled()
    expect(q('#empty')).to_be_visible()
    expect(q('#export')).to_be_disabled()
    expect(q('#preview')).to_have_attribute('width','0')
    pg.keyboard.press('Control+z')
    expect(q('.source')).to_have_count(0)
    # Even equal-sized inputs can be a horizontal scroll.
    transposed = []
    for f in files:
        path = folder/('across-'+f.name)
        with Image.open(f) as img:
            img.transpose(Image.Transpose.TRANSPOSE).save(path)
        transposed.append(path)
    q('#files').set_input_files(transposed)
    expect(q('.source')).to_have_count(6)
    q('#horizontal').click()
    wide = want.transpose(Image.Transpose.TRANSPOSE)
    dims(*wide.size)
    equal(export(pg,folder),wide)
    q('#region').click()
    drag(pg,'.roiBox',(.05,.10),(.90,.83))
    q('#foot .solid').click()
    assert q('#dims').inner_text() != f'{wide.width} × {wide.height} px'
    q('#undo').click()
    dims(*wide.size)
    # Invalid images and cancelled changes must preserve the old project.
    for bad in [b'not a file',b'\x89PNG\r\n\x1a\n\x00bad',b'<svg></svg>']:
        q('#files').set_input_files({'name':'bad.png','mimeType':'image/png','buffer':bad})
        q('#foot .solid').click()
        expect(q('#modalTitle')).to_have_text('ScrollSail')
        q('#dismiss').click()
        dims(*wide.size)
    # A second project with unrelated screens requires a review or acknowledgement.
    blank = folder/'white.png'
    Image.new('RGB',(448,640),'white').save(blank)
    q('#files').set_input_files([files[0],blank,blank])
    q('#foot .solid').click()
    dims(448,1280)
    expect(q('.source')).to_have_count(2)
    q('#export').click()
    expect(q('#download')).to_be_disabled()
    q('#body .alert button').click()
    q('#approve').click()
    q('#export').click()
    expect(q('#download')).to_be_enabled()
    q('#dismiss').click()
    q('#clear').click()
    q('#foot .solid').click()
    q('#try').click()
    dims(720,2140)
    print('  exact PNG and PDF, JPEG, covers, editing, paste/drop, warnings and reset',flush=True)


def layout_tests(pg,folder):
    q = pg.locator
    for w,h in [(1920,1080),(1160,720),(1024,710),(970,680),(768,900),(640,650),(430,932),(390,844),(360,740),(320,640)]:
        pg.set_viewport_size({'width':w,'height':h})
        for _ in range(2):
            q('#lang').click()
            overflowing=pg.evaluate("""()=>[...document.querySelectorAll(
               'main,header,nav,.inputActions,.seg,#sources,#modes,#tools,#status,.zoom,#workspace'
            )].filter(x=>x.clientWidth>0&&x.scrollWidth>x.clientWidth+3)
               .map(x=>[x.id||x.className,x.clientWidth,x.scrollWidth])""")
            assert not overflowing,(w,h,overflowing)
            for button in ['#scale','#lang','#showSide']:
                current=q(button)
                assert current.text_content().strip() in current.get_attribute('aria-label')
            for pick in q('.framePick').all():
                expect(pick).to_have_accessible_name(re.compile(re.escape(pick.get_attribute('title'))))
            expect(q('#export')).to_be_in_viewport(ratio=.9)
        if w in (768,390,320):
            q('#showSide').click()
            q('#stack').click()
            q('#closeSide').click()
            q('#undo').click()
            q('#crop').click()
            q('#fit').click()
            drag(pg,'#brush',(.14,.10),(.93,.72))
            expect(q('#export')).to_be_disabled()
            q('#applyCrop').click()
            result = export(pg,folder)
            assert 490<result.width<650 and 1200<result.height<1500, result.size
            q('#undo').click()
            expect(q('#dims')).to_have_text('720 × 2140 px')
    pg.set_viewport_size({'width':1380,'height':870})
    print('  responsive controls at 10 widths in both languages, small-screen crop and save',flush=True)


def video_tests(pg,folder,uri):
    _,want = screenshots(folder)
    for name in ['down.webm','down.mp4','up.mp4']:
        pg.goto(uri+'#en')
        pg.reload()
        path=folder/name
        if not path.exists():
            recording(path,name.startswith('up'))
        q=pg.locator
        q('#files').set_input_files(path)
        q('.clipSettings select').wait_for(timeout=22000)
        if name.startswith('up'):
            q('.clipSettings select').select_option('backward')
        q('.clipSettings input').first.fill('9')
        expect(q('#foot .solid')).to_be_disabled()
        q('.clipSettings input').first.fill('0')
        q('#foot .solid').click()
        finished(pg)
        stitched = export(pg,folder)
        error=mae(stitched,want)
        assert error<3,(error,name)
        print(f'  {name} {stitched.size}, mean absolute channel error {error:.3f}',flush=True)


def run(p, channel, args, folder):
    b = p.chromium.launch(channel=channel) if channel in ('chromium','msedge') else getattr(p,channel).launch()
    pg = b.new_page(locale='zh-CN',viewport={'width':1380,'height':870},offline=True)
    print(channel,b.version,flush=True)
    pg.set_default_timeout(6500)
    errors = []
    pg.on('pageerror',lambda e: errors.append(e.message[:250]))
    pg.on('console',lambda m: errors.append(m.text[:220]) if m.type=='error' else None)
    pg.on('request',lambda r: errors.append(r.url[:125]) if r.url.startswith(('https:','http:')) else None)
    uri=args.html.resolve().as_uri()
    try:
        if not args.video_only:
            photo_tests(pg,folder,uri)
            layout_tests(pg,folder)
        if channel!='webkit' and not args.images_only:
            video_tests(pg,folder,uri)
    except Exception:
        print(pg.locator('#modal').text_content()[:380],pg.locator('#dims').text_content(),errors[:5],flush=True)
        raise
    finally:
        b.close()
    assert not errors,errors[:5]
    print('PASS',channel,'zero remote requests or console errors',flush=True)


if __name__ == '__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('browsers',nargs='*',default=['chromium','firefox','webkit'])
    ap.add_argument('--images-only',action='store_true')
    ap.add_argument('--video-only',action='store_true')
    ap.add_argument('--html',type=Path,default=Path('dist/ScrollSail.html'))
    args=ap.parse_args()
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        for channel in args.browsers:
            run(p,channel,args,Path(tmp))
