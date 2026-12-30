"""Serve only the generated scrolling document on a random loopback port."""
import base64
import contextlib
import io
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from PIL import Image
from fixture import TOP, FOOT, WIDTH, HEIGHT


def png(im):
    buf=io.BytesIO()
    im.save(buf,format='PNG')
    return 'data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()


def html(want:Image.Image,panel=False):
    left,top=(81,54) if panel else (0,0)
    top_image=png(want.crop((0,0,WIDTH,TOP)))
    bottom_image=png(want.crop((0,want.height-FOOT,WIDTH,want.height)))
    extra='position:absolute;overflow:auto;width:448px;height:640px;left:78px;top:51px;border:3px solid #d37' if panel else ''
    return f"""<!doctype html><meta charset="utf-8">
    <title>ScrollSail QA - generated document</title>
    <style>
     html,body{{margin:0;background:#b90042}}*{{scrollbar-width:none}}
     img{{display:block;user-select:none}}
     #panel{{{extra}}}
     .edge{{position:fixed;left:{left}px;top:{top}px;pointer-events:none}}
    </style>
    <div id="panel"><img id="document" src="{png(want)}"></div>
    <img class="edge" src="{top_image}">
    <img class="edge" style="top:{top+HEIGHT-FOOT}px" src="{bottom_image}">
    """.encode()


@contextlib.contextmanager
def loopback(want):
    pages={'/':html(want),'/panel':html(want,True)}
    class Local(BaseHTTPRequestHandler):
        def log_message(self,*args): pass
        def do_GET(self):
            data=pages.get(self.path,b'')
            self.send_response(200 if data else 204)
            self.send_header('Content-Type','text/html')
            self.end_headers()
            self.wfile.write(data)
    with ThreadingHTTPServer(('127.0.0.1',0),Local) as server:
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/'
        finally:
            server.shutdown()
            thread.join()
