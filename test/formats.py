"""Independent decoders check every recovered pixel, tile, page and opaque cover."""
import json
import subprocess
import tempfile
from pathlib import Path
import pymupdf
from PIL import Image

program = r"""
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { layout,rect } from './src/layout.js'
import { save } from './src/export.js'
import { picture } from './test/data.js'
const [dir,dims]=process.argv.slice(1)
for (const [w,h,n,axis] of JSON.parse(dims)) {
  const frames=Array.from({length:n},(_,i)=>picture(w,h,(x,y)=>{
    x+=axis?i*w:0
    y+=axis?0:i*h
    return ((x*31+y*13)&255)<<16 | ((x+3*y)&255)<<8 | ((x^y)&255)
  }))
  const width=axis?w*n:w, height=axis?h:h*n
  const masks=[rect(2,2,width-4,1),rect(width-4,1,2,height-2)]
  const p=layout(frames,frames.slice(1).map(()=>({a:axis?w:h,b:0})),axis,rect(1,1,width-2,height-2),masks)
  for(const type of ['png','pdf']){
    const data=await save(p,type)
    await writeFile(join(dir,w+'-'+h+'.'+type),new Uint8Array(await data.arrayBuffer()),{flag:'wx'})
  }
}
"""
dims = [(29,76,2,0),(311,211,3,0),(215,385,7,0),(134,86,9,1),
        (119,1200,29,0),(1300,102,26,1),(45,45,1,0)]
with tempfile.TemporaryDirectory(prefix="scrollsail-test-") as tmp:
    subprocess.run(["node","--input-type=module","-e",program,tmp,json.dumps(dims)],
                   cwd=Path(__file__).resolve().parents[1],check=True,timeout=120)
    pages = 0
    for w,h,n,axis in dims:
        width,height = (w*n,h) if axis else (w,h*n)
        path = Path(tmp)/f"{w}-{h}"
        with Image.open(path.with_suffix(".png")) as img:
            assert img.mode=="RGB" and img.size==(width-2,height-2)
            png=img.tobytes()
        with pymupdf.open(path.with_suffix(".pdf")) as pdf:
            assert not pdf.is_repaired and not pdf.embfile_count()
            merged=bytearray(len(png))
            offset=0
            for page in pdf:
                assert not page.get_links() and not page.get_text() and not list(page.annots())
                refs=page.get_images()
                assert len(refs)==1 and refs[0][1]==0
                pix=pymupdf.Pixmap(pdf,refs[0][0])
                assert pix.n==3 and not pix.alpha
                part=memoryview(pix.samples)
                if axis:
                    assert pix.height==height-2
                    for y in range(height-2):
                        start=(y*(width-2)+offset)*3
                        merged[start:start+pix.stride]=part[y*pix.stride:(y+1)*pix.stride]
                    offset+=pix.width
                else:
                    assert pix.width==width-2
                    a=offset*(width-2)*3
                    merged[a:a+len(part)]=part
                    offset+=pix.height
                pages+=1
            assert offset==(width-2 if axis else height-2)
            assert merged==png
        for y in range(1,height-1):
            row=bytearray()
            for x in range(1,width-1):
                if (y==2 and 2<=x<width-2) or width-4<=x<width-2:
                    row.extend((25,25,25))
                else:
                    row.extend(((x*31+y*13)&255, (x+3*y)&255, (x^y)&255))
            assert png[(y-1)*(width-2)*3:y*(width-2)*3]==row,(w,h,y)
    print(f"PASS | {len(dims)} lossless PNGs | {pages} PDF pages | crops and covers verified down to pixels")
