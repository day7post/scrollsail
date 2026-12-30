"""Generate original, deterministic local screenshots and silent scroll clips."""
import random
import shutil
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

WIDTH, HEIGHT, TOP, FOOT, TRAVEL = 448, 640, 52, 36, 1400
VIEW = HEIGHT-TOP-FOOT
FONT = ImageFont.load_default(size=16)
LARGE = ImageFont.load_default(size=21)


def surface():
    doc=Image.new("RGB",(WIDTH,VIEW+TRAVEL),"#f4f6f8")
    draw=ImageDraw.Draw(doc)
    rnd=random.Random(555)
    y=3
    names=["Maya", "Ravi", "Jun", "Iris", "Noah", "Aiko"]
    phrases=["Bring a map", "Trail opens at noon", "Outside the station",
             "Did you pack the lens?", "Walking over now", "See you on the pier"]
    for i in range(40):
        gap=rnd.choice([70,89,96,83])
        offset=10 if i%3 else 124
        draw.rounded_rectangle((offset,y,offset+301,y+gap-7),9,("#d2efec" if offset>100 else "#ffffff"))
        draw.ellipse((offset+12,y+10,offset+45,y+43),rnd.choice(["#06365c","#337ed0","#930c43","#28786e"]))
        draw.text((offset+57,y+8),names[rnd.randrange(6)]+"   /   note "+str(i+1),font=FONT,fill="#316668")
        draw.text((offset+57,y+30),rnd.choice(phrases),font=FONT,fill="#102634")
        if gap>80:
            draw.rectangle((offset+57,y+54,offset+rnd.randrange(75,240),y+60),fill="#316b82")
        y+=gap
    return doc


def shot(doc, at):
    img=Image.new("RGB",(WIDTH,HEIGHT),"white")
    img.paste(doc,(0,TOP-at))
    draw=ImageDraw.Draw(img)
    draw.rectangle((0,0,WIDTH,TOP-1),fill="#162d3c")
    draw.text((20,10),"Coast walk",fill="#ffefde",font=LARGE)
    draw.rectangle((0,HEIGHT-FOOT,WIDTH,HEIGHT),fill="#faf4e3")
    draw.text((15,HEIGHT-FOOT+6),"Send a message",fill="#365664",font=FONT)
    return img


def screenshots(folder:Path):
    folder.mkdir(exist_ok=True,parents=True)
    doc=surface()
    files=[]
    for i,pos in enumerate([0,269,565,846,1126,TRAVEL]):
        path=folder/f"shot-{i+1:02d}.png"
        shot(doc,pos).save(path)
        files.append(path)
    expected=Image.new("RGB",(WIDTH,HEIGHT+TRAVEL))
    expected.paste(shot(doc,0))
    expected.paste(shot(doc,TRAVEL),(0,TRAVEL))
    expected.paste(doc,(0,TOP))
    return files,expected


def recording(path:Path, reverse=False):
    codec=["-c:v","libx264","-crf","16","-preset","veryfast"] if path.suffix==".mp4" else [
        "-c:v","libvpx-vp9","-b:v","0","-crf","21","-deadline","realtime","-cpu-used","5"]
    encoder=shutil.which("ffmpeg")
    assert encoder and not path.exists()
    command=[encoder,"-v","error","-f","rawvideo","-pixel_format","rgb24","-video_size",f"{WIDTH}x{HEIGHT}",
             "-framerate","24","-i","pipe:0","-an","-pix_fmt","yuv420p","-g","20",*codec,"-n",str(path)]
    doc=surface()
    with subprocess.Popen(command,stdin=subprocess.PIPE) as proc:
        for frame in range(160):
            pos=min(TRAVEL,max(0,frame*10-100))
            proc.stdin.write(shot(doc,TRAVEL-pos if reverse else pos).tobytes())
        proc.stdin.close()
        assert proc.wait(timeout=60)==0
