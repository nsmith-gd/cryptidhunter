import math
from PIL import Image, ImageDraw, ImageFont
import os; M=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','.ballast','media','t303')+'/'
R=M+'t303-'

F='/usr/share/fonts/truetype/dejavu/'
def f(s,b=False): return ImageFont.truetype(F+('DejaVuSans-Bold.ttf' if b else 'DejaVuSans.ttf'),s)
W,H=2400,2160
BG=(14,12,30); FG=(232,224,240); DIM=(150,140,170); ACC=(240,176,64)
im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im)
d.text((40,28),'#303  Apartment look reference board: the Toronto spare room',font=f(44,True),fill=FG)
d.text((40,86),'Warm, lived-in practicals (desk lamp 2700 K + sodium streetlight through the window) against the cold violet the tunnels own.  Look bible v1 · LOOK palette · 540 pixel rows · exposure 3.2',font=f(22),fill=DIM)
def paste(path,box,label=None):
    x,y,w,h=box; p=Image.open(path).convert('RGB'); p=p.resize((w,h),Image.LANCZOS) if p.width>w else p.resize((w,h),Image.NEAREST)
    im.paste(p,(x,y)); d.rectangle([x-1,y-1,x+w,y+h],outline=(60,54,90))
    if label: d.text((x,y+h+8),label,font=f(20),fill=DIM)
# renders
paste(M+'t303-render-room.png',(40,140,1280,720),'Look-dev render, cam "room": lookdev.html?subject=apartment&cam=room  (eye 1.6 m, FOV 70° vertical)')
paste(M+'t303-render-close.png',(1360,140,1000,562),'Close: desk pool vs window cold; lamp is the brightest value, sky glass second')
# light rig text
y=740; X=1360
d.text((X,y),'LIGHT RIG  (src/apartment/apartmentLook.js  APARTMENT)',font=f(22,True),fill=FG); y+=36
rig=[('#f0b040','Desk lamp spot','7 · 2.6 m · 40° · pen 0.35 · banded cone'),
     ('#c89a20','Sodium street spot','16 · 10 m · 7° · pole 5 m up, 2.6 m out'),
     ('#c89a20','Shade spill (point)','0.7 · 2.0 m · warm on board + wall'),
     ('#5a5ab0','Sky fill (point)','0.8 · 2.6 m · cold on window wall'),
     ('#1f3590','Window glass','emitter, night sky; no shadows'),
     ('#141a40','Fog','exp2 0.02 · half the tunnel haze')]
for hx,n,v in rig:
    c=tuple(int(hx[i:i+2],16) for i in (1,3,5)); d.rectangle([X,y,X+28,y+28],fill=c,outline=(80,70,110))
    d.text((X+40,y),f'{n}  {hx}',font=f(19,True),fill=FG); d.text((X+40,y+24),v,font=f(17),fill=DIM); y+=56
# palette strip
y=900; d.text((40,y),'PALETTE  (subset of LOOK.palette used in the room)',font=f(22,True),fill=FG); y+=36
pal=[('#fff2c0','bulb hot'),('#f0b040','lamp core'),('#c89a20','sodium mid'),('#8a6010','warm edge'),('#7a2018','lamp red'),('#c8a888','drywall lit'),
     ('#5a5ab0','sky fill'),('#1f3590','night glass'),('#2a1a6a','violet shade'),('#141a40','ultramarine'),('#0c0b1e','black floor')]
sw=112
for i,(hx,n) in enumerate(pal):
    x=40+i*(sw+4); c=tuple(int(hx[k:k+2],16) for k in (1,3,5))
    d.rectangle([x,y,x+sw,y+70],fill=c); d.text((x,y+76),hx,font=f(16,True),fill=FG); d.text((x,y+96),n,font=f(15),fill=DIM)
# materials
y=1140; d.text((40,y),'MATERIALS  (32×32 painted tiles, nearest-filtered; shown ×6)',font=f(22,True),fill=FG); y+=40
mats=[('drywall','Painted drywall','32 px/m','eggshell latex, tape seams, nail pop'),('laminate','Laminate desk','32 px/m','printed oak, dark edge band, mug ring'),
      ('cork','Corkboard','32 px/m','3-value granules, pin holes'),('cardboard','Cardboard box','64 px/m','kraft flutes, tape strip, scrawl'),('metal','Metal shelf','64 px/m','grey enamel, slot holes, rust at feet')]
for i,(k,n,den,note) in enumerate(mats):
    x=40+i*256; t=Image.open(M+f't303-tile-{k}.png').convert('RGB').resize((192,192),Image.NEAREST); im.paste(t,(x,y))
    d.text((x,y+200),n,font=f(18,True),fill=FG); d.text((x,y+224),den+'  · rough',font=f(16),fill=ACC)
    words=note.split(); line='';yy=y+246
    for w_ in words:
        if len(line+w_)>24: d.text((x,yy),line,font=f(15),fill=DIM); yy+=19; line=''
        line+=w_+' '
    d.text((x,yy),line,font=f(15),fill=DIM)
# scale plan
X0,Y0=1360,1140; d.text((X0,Y0),'SCALE  room 3.0 × 4.0 m · ceiling 2.45 m · eye 1.6 m · FOV 70° v (≈102° h at 16:9)',font=f(20,True),fill=FG)
s=110; px,py=X0+20,Y0+60  # plan: x 3m wide, z 4m deep
d.rectangle([px,py,px+3*s,py+4*s],outline=FG,width=3)
d.line([px+0.45*s,py,px+1.35*s,py],fill=(90,90,200),width=8)  # window on back wall
st=[('1 case board',2.2,0.08),('2 desk + PC',2.2,0.45),('3 shelf / packing',2.85,1.4),('4 gear bench',0.15,2.3),('5 door (out)',1.5,3.95)]
for n,x,z in st:
    cx,cy=px+x*s,py+z*s; d.ellipse([cx-9,cy-9,cx+9,cy+9],fill=ACC)
    tx = cx+14 if x<2 else cx-14-d.textlength(n,font=f(15))
    d.text((tx,cy-9),n,font=f(15),fill=FG)
ex,ey=px+1.5*s,py+3.0*s; hf=math.radians(102/2)
for sgn in (-1,1):
    a=-math.pi/2+sgn*hf; d.line([ex,ey,ex+math.cos(a)*1.9*s,ey+math.sin(a)*1.9*s],fill=(200,190,230),width=2)
d.ellipse([ex-7,ey-7,ex+7,ey+7],fill=(255,255,255)); d.text((ex+10,ey+6),'cam',font=f(15),fill=FG)
d.text((px,py+4*s+10),'plan (1 m = 110 px), window on back wall',font=f(15),fill=DIM)
for i in range(4): d.text((px-18,py+i*s+s/2-8),str(i+1) if False else '',font=f(14),fill=DIM)
# side view
sx,sy=px+3*s+130,py; d.rectangle([sx,sy+4*s-2.45*s,sx+4*s*0.6,sy+4*s],outline=FG,width=3)
fl=sy+4*s; ey2=fl-1.6*s; cx2=sx+2.6*s*0.6
d.line([sx,ey2,sx+4*s*0.6,ey2],fill=ACC,width=1)
d.ellipse([cx2-7,ey2-7,cx2+7,ey2+7],fill=(255,255,255))
for sgn in (-1,1):
    a=math.pi+sgn*math.radians(35); d.line([cx2,ey2,cx2+math.cos(a)*1.4*s,ey2+math.sin(a)*1.4*s],fill=(200,190,230),width=2)
d.line([sx+0.25*s,fl,sx+0.25*s,fl-0.75*s],fill=DIM,width=3); d.line([sx+0.1*s,fl-0.75*s,sx+0.75*s,fl-0.75*s],fill=(200,150,90),width=5)
d.text((sx+4*s*0.6+8,ey2-9),'eye 1.6',font=f(15),fill=ACC); d.text((sx+4*s*0.6+8,fl-2.45*s-9),'2.45',font=f(15),fill=FG)
d.text((sx+0.1*s,fl-0.75*s-22),'desk .75',font=f(14),fill=DIM)
d.text((sx,fl+10),'side, 70° vertical FOV',font=f(15),fill=DIM)
# photo refs
y=1700; d.text((40,y),'PHOTO REFERENCES',font=f(22,True),fill=FG); y+=36
refs=[(R+'ref1.jpg','R1  Night room lit from outside: sodium streetlight through bare windows paints warm',
       'trapezoids on the floor; dusk sky is the one cold band. Take: street pool on the floor + sky as cold rim.',
       '"Brooklyn Home Office, Minimized, At Night", Mackenzie Kosut, CC BY-SA 2.0, Wikimedia Commons'),
      (R+'ref2.jpg','R2  How dark it can go: the room is black and only small practicals (LEDs, screens)',
       'read. Take: monitor + charger LEDs as tiny emitters; leave the corners truly black.',
       '"Psychlist1972\'s Home Office in the dark, August 2012", Pete Brown, CC BY 2.0, Wikimedia Commons')]
for i,(p,a,b,c) in enumerate(refs):
    x=40+i*1180; r=Image.open(p).convert('RGB'); r.thumbnail((520,300)); im.paste(r,(x,y)); d.rectangle([x-1,y-1,x+r.width,y+r.height],outline=(60,54,90))
    tx=x+r.width+20
    yy=y
    for j,t in enumerate([a+' '+b]):
        ww=t.split(); line=''
        for w_ in ww:
            if d.textlength(line+w_,font=f(17))>600: d.text((tx,yy),line,font=f(17),fill=FG); yy+=23; line=''
            line+=w_+' '
        d.text((tx,yy),line,font=f(17),fill=FG)
    ww=c.split(); line=''; yy=y+250
    for w_ in ww:
        if d.textlength(line+w_,font=f(14))>600: d.text((tx,yy),line,font=f(14),fill=DIM); yy+=18; line=''
        line+=w_+' '
    d.text((tx,yy),line,font=f(14),fill=DIM)
d.text((40,H-40),'Cryptid Hunter · art: Apartment L0 · board built from the look-dev scene (src/lookdev) with the shared look kit',font=f(16),fill=DIM)
im.save(M+'t303-apartment-reference-board.png',optimize=True); print(im.size)
