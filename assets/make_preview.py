"""Generates assets/preview.png - an illustrated (not real) screenshot for the README."""
import sys, os
from PIL import Image, ImageDraw, ImageFilter, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__))
K = 2; W, H = 1600*K, 900*K

def font(size, weight=700):
    try:
        f = ImageFont.truetype('/usr/share/fonts/truetype/ubuntu/UbuntuSans[wdth,wght].ttf', size*K)
        f.set_variation_by_axes([100, weight]); return f
    except Exception:
        return ImageFont.truetype('DejaVuSans-Bold.ttf' if weight > 500 else 'DejaVuSans.ttf', size*K)

def S(*v): return [x*K for x in v]
def lerp(a,b,t): return tuple(int(a[i]+(b[i]-a[i])*t) for i in range(len(a)))
def shade(c, a): return tuple(max(0,min(255,int(x+a*255))) for x in c[:3]) + (255,)

# background gradient
strip = Image.new('RGBA', (W,1))
for i in range(W): strip.putpixel((i,0), lerp((40,36,92,255),(18,18,32,255), i/(W-1)))
img = strip.resize((W,H))
glow = Image.new('RGBA',(W,H),(0,0,0,0)); ImageDraw.Draw(glow).ellipse(S(-200,-300,900,700), fill=(124,131,253,90))
img = Image.alpha_composite(img, glow.filter(ImageFilter.GaussianBlur(160*K)))

bg_snapshot = img.copy()
# window
wx, wy, ww, wh = 520, 110, 1010, 690
sh = Image.new('RGBA',(W,H),(0,0,0,0)); ImageDraw.Draw(sh).rounded_rectangle(S(wx,wy+20,wx+ww,wy+wh+20), radius=22*K, fill=(0,0,0,170))
img = Image.alpha_composite(img, sh.filter(ImageFilter.GaussianBlur(30*K)))
d = ImageDraw.Draw(img)
d.rounded_rectangle(S(wx,wy,wx+ww,wy+wh), radius=16*K, fill=(246,246,250,255))
# titlebar
d.rounded_rectangle(S(wx,wy,wx+ww,wy+40), radius=16*K, fill=(30,30,38,255)); d.rectangle(S(wx,wy+24,wx+ww,wy+40), fill=(30,30,38,255))
for i,c in enumerate([(255,95,87),(254,188,46),(40,200,64)]):
    d.ellipse(S(wx+ww-90+i*26,wy+14,wx+ww-78+i*26,wy+26), fill=c)
d.text(S(wx+ww/2, wy+20), 'Teams Multi', font=font(15,600), fill=(200,200,215), anchor='mm')
# rail
rx = wx; ry = wy+40
d.rectangle(S(rx,ry,rx+76,wy+wh), fill=(21,21,28,255))
icon = Image.open(os.path.join(HERE,'icon-128.png')).resize((38*K,38*K), Image.LANCZOS)
img.alpha_composite(icon, (int((rx+19)*K), int((ry+14)*K))); d = ImageDraw.Draw(img)
d.rounded_rectangle(S(rx+24,ry+64,rx+52,ry+66), radius=1*K, fill=(50,50,62))
accs = [('Wo',(99,102,241),True,0),('CA',(236,72,153),False,3),('Pe',(16,185,129),False,0)]
for i,(t,c,active,badge) in enumerate(accs):
    cy = ry+104+i*62; x0 = rx+15
    rad = 15 if active else 23
    lay = Image.new('RGBA',(W,H),(0,0,0,0)); ld = ImageDraw.Draw(lay)
    if active:
        g = Image.new('RGBA',(W,H),(0,0,0,0)); ImageDraw.Draw(g).rounded_rectangle(S(x0,cy-18,x0+46,cy+30), radius=15*K, fill=c+(150,))
        img = Image.alpha_composite(img, g.filter(ImageFilter.GaussianBlur(10*K)))
    ld.rounded_rectangle(S(x0,cy-23,x0+46,cy+23), radius=rad*K, fill=shade(c, 0 if active else -.08))
    img = Image.alpha_composite(img, lay); d = ImageDraw.Draw(img)
    d.text(S(x0+23,cy), t, font=font(16,700), fill='white', anchor='mm')
    if active: d.rounded_rectangle(S(rx-2,cy-16,rx+4,cy+16), radius=3*K, fill='white')
    if badge:
        d.rounded_rectangle(S(x0+30,cy-31,x0+54,cy-9), radius=11*K, fill=(239,68,68), outline=(21,21,28), width=3*K)
        d.text(S(x0+42,cy-20), str(badge), font=font(12,700), fill='white', anchor='mm')
d.rounded_rectangle(S(rx+15,wy+wh-74,rx+61,wy+wh-28), radius=23*K, fill=(40,40,52))
d.text(S(rx+38,wy+wh-52), '+', font=font(26,400), fill=(160,160,180), anchor='mm')

# generic chat content (illustrative, no real data)
cx0 = rx+76
d.rectangle(S(cx0,ry,cx0+250,wy+wh-1), fill=(236,236,242))
for i in range(6):
    yy = ry+24+i*66
    if i == 0: d.rounded_rectangle(S(cx0+10,yy-8,cx0+240,yy+50), radius=8*K, fill=(255,255,255))
    d.ellipse(S(cx0+22,yy,cx0+58,yy+36), fill=[(165,180,252),(249,168,212),(134,239,172),(253,224,71),(125,211,252),(196,181,253)][i])
    d.rounded_rectangle(S(cx0+70,yy+4,cx0+70+[120,90,140,100,80,130][i],yy+14), radius=5*K, fill=(70,70,90) if i==0 else (150,150,170))
    d.rounded_rectangle(S(cx0+70,yy+22,cx0+70+[150,130,110,150,120,90][i],yy+30), radius=4*K, fill=(190,190,205))
mx = cx0+250; my = ry
d.rectangle(S(mx,my,wx+ww-1,my+56), fill=(255,255,255)); d.line(S(mx,my+56,wx+ww,my+56), fill=(228,228,236), width=K)
d.ellipse(S(mx+20,my+12,mx+52,my+44), fill=(165,180,252)); d.rounded_rectangle(S(mx+64,my+22,mx+190,my+34), radius=6*K, fill=(70,70,90))
bubbles = [(False,260,2),(True,200,1),(False,320,3),(True,240,2),(False,180,1)]
yy = my+80
for mine,bw,lines in bubbles:
    bh = 18+lines*18
    x1 = wx+ww-30-bw if mine else mx+60
    if not mine: d.ellipse(S(mx+20,yy,mx+48,yy+28), fill=(196,181,253))
    d.rounded_rectangle(S(x1,yy,x1+bw,yy+bh), radius=12*K, fill=(224,226,255) if mine else (255,255,255))
    for l in range(lines):
        d.rounded_rectangle(S(x1+14,yy+14+l*18,x1+bw-14-(40 if l==lines-1 else 0),yy+22+l*18), radius=4*K, fill=(150,150,175))
    yy += bh+18
d.rounded_rectangle(S(mx+20,wy+wh-66,wx+ww-24,wy+wh-20), radius=10*K, fill=(255,255,255), outline=(222,222,232), width=K)
d.rounded_rectangle(S(mx+38,wy+wh-48,mx+200,wy+wh-38), radius=5*K, fill=(200,200,214))

# round the window corners again (content was drawn square)
cm = Image.new('L',(W,H),0); ImageDraw.Draw(cm).rounded_rectangle(S(wx,wy,wx+ww,wy+wh), radius=16*K, fill=255)
box = Image.new('L',(W,H),0); ImageDraw.Draw(box).rectangle(S(wx-2,wy-2,wx+ww+2,wy+wh+2), fill=255)
outside = Image.composite(Image.new('L',(W,H),255), Image.new('L',(W,H),0), box)
outside = Image.composite(Image.new('L',(W,H),0), outside, cm)
img = Image.composite(bg_snapshot, img, outside)
d = ImageDraw.Draw(img)
# tooltip on account 2
tx, ty = rx+86, ry+166-22
lay = Image.new('RGBA',(W,H),(0,0,0,0)); ImageDraw.Draw(lay).rounded_rectangle(S(tx,ty+6,tx+190,ty+56), radius=10*K, fill=(0,0,0,120))
img = Image.alpha_composite(img, lay.filter(ImageFilter.GaussianBlur(10*K))); d = ImageDraw.Draw(img)
d.rounded_rectangle(S(tx,ty,tx+190,ty+52), radius=10*K, fill=(34,34,44))
d.polygon(S(tx,ty+20,tx-7,ty+26,tx,ty+32), fill=(34,34,44))
d.text(S(tx+14,ty+9), 'Client A', font=font(14,700), fill=(242,242,247))
d.text(S(tx+14,ty+30), 'Ctrl Alt 2  ·  3 unread', font=font(11,500), fill=(156,156,176))

# left copy
lx = 80
img.alpha_composite(Image.open(os.path.join(HERE,'icon-256.png')).resize((96*K,96*K), Image.LANCZOS), (lx*K, 200*K)); d = ImageDraw.Draw(img)
d.text(S(lx,330), 'Teams Multi', font=font(60,800), fill='white')
d.text(S(lx,410), 'All your Teams accounts.', font=font(26,500), fill=(205,205,230))
d.text(S(lx,446), 'One window. Zero sign-outs.', font=font(26,500), fill=(205,205,230))
for i,t in enumerate(['Isolated session per account','Unread badges & notifications','Calls, camera & screen share']):
    y = 520+i*40
    d.ellipse(S(lx,y+6,lx+14,y+20), fill=[(236,72,153),(16,185,129),(251,176,59)][i])
    d.text(S(lx+28,y), t, font=font(19,500), fill=(220,220,240))
d.text(S(lx,800), 'Illustration - not a real screenshot', font=font(13,400), fill=(120,120,150))

img.resize((1600,900), Image.LANCZOS).convert('RGB').save(os.path.join(HERE,'preview.png'), optimize=True)
