import sys
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]
S = 2048  # supersample
def lerp(a,b,t): return tuple(int(a[i]+(b[i]-a[i])*t) for i in range(len(a)))

# --- background squircle with diagonal gradient
grad = Image.new('RGBA', (S,S))
gp = grad.load()
c1, c2 = (124,131,253,255), (76,58,196,255)
for y in range(S):
    for x in range(0, S):
        pass
# fast gradient: build 1px diagonal strip
strip = Image.new('RGBA', (2*S,1))
for i in range(2*S): strip.putpixel((i,0), lerp(c1,c2,i/(2*S-1)))
strip = strip.resize((2*S, 2*S))
grad = strip.rotate(-45, resample=Image.BICUBIC, center=(S,S)).crop((S//2,S//2,S//2+S,S//2+S))

pad = 64
mask = Image.new('L', (S,S), 0)
ImageDraw.Draw(mask).rounded_rectangle([pad,pad,S-pad,S-pad], radius=460, fill=255)
img = Image.new('RGBA', (S,S), (0,0,0,0))
img.paste(grad, (0,0), mask)

# soft top highlight
hl = Image.new('L', (S,S), 0)
ImageDraw.Draw(hl).ellipse([-S*0.3, -S*0.9, S*1.3, S*0.45], fill=46)
hl = hl.filter(ImageFilter.GaussianBlur(80))
hl = Image.composite(hl, Image.new('L',(S,S),0), mask)
img = Image.alpha_composite(img, Image.merge('RGBA', [Image.new('L',(S,S),255)]*3 + [hl]))

def bubble(box, r, tail, fill):
    lay = Image.new('RGBA', (S,S), (0,0,0,0)); d = ImageDraw.Draw(lay)
    d.rounded_rectangle(box, radius=r, fill=fill)
    d.polygon(tail, fill=fill)
    return lay

# back bubble (translucent) up-right
back = bubble([820,470,1640,1130], 210, [(1400,1080),(1560,1080),(1600,1300)], (255,255,255,95))
img = Image.alpha_composite(img, back)

# front bubble with shadow
fbox = [400,760,1360,1530]
ftail = [(520,1470),(720,1470),(430,1720)]
shadow = bubble(fbox, 230, ftail, (20,10,80,150)).filter(ImageFilter.GaussianBlur(40))
sh = Image.new('RGBA',(S,S),(0,0,0,0)); sh.paste(shadow,(0,36),shadow)
img = Image.alpha_composite(img, sh)
img = Image.alpha_composite(img, bubble(fbox, 230, ftail, (255,255,255,255)))

# three account dots inside front bubble
d = ImageDraw.Draw(img)
cols = [(236,72,153,255),(34,197,94,255),(251,176,59,255)]
cy = (fbox[1]+fbox[3])//2; rr = 92; gap = 270; cx0 = (fbox[0]+fbox[2])//2 - gap
for i,c in enumerate(cols):
    cx = cx0 + i*gap
    d.ellipse([cx-rr,cy-rr,cx+rr,cy+rr], fill=c)

img.resize((1024,1024), Image.LANCZOS).save(out + '/icon-1024.png')
for s in (16,22,24,32,48,64,128,256,512):
    img.resize((s,s), Image.LANCZOS).save(f'{out}/icon-{s}.png')
img.resize((512,512), Image.LANCZOS).save(out + '/icon.png')

# tray icon: simplified, high-contrast for small sizes
T = 512
t = Image.new('RGBA',(T,T),(0,0,0,0)); td = ImageDraw.Draw(t)
td.rounded_rectangle([24,24,T-24,T-24], radius=120, fill=(104,104,236,255))
td.rounded_rectangle([96,130,416,350], radius=90, fill=(255,255,255,255))
td.polygon([(140,330),(220,330),(110,430)], fill=(255,255,255,255))
for i,c in enumerate(cols):
    cx = 176 + i*80; td.ellipse([cx-30,240-30,cx+30,240+30], fill=c)
t.resize((64,64), Image.LANCZOS).save(out + '/tray.png')
t.resize((128,128), Image.LANCZOS).save(out + '/tray@2x.png')
