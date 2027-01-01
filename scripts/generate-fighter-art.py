#!/usr/bin/env python3
"""Stream C fighter art generator (stdlib only, no PIL required).

Regenerates every roster fighter's sprite sheet + portrait from the bespoke
data in src/fighters/appearanceProfiles.js and the roster accent colours.

Sheet layout v2 (136x136 cells, single row, 12 frames):
  0 idle | 1-4 walk cycle | 5 punch | 6 kick | 7 special | 8 block
  9 hit  | 10 victory     | 11 crouch
Portraits are individual 64x64 PNGs (head + shoulders), one per fighter id.

Art is drawn on a 68x68 pixel grid and upscaled 2x (nearest) to 136x136 so
every sheet is crisp 16-bit pixel art with a 1px dark outline pass.
Run:  python3 scripts/generate-fighter-art.py
"""
import hashlib, json, math, os, re, struct, zlib

ROOT = os.path.join(os.path.dirname(__file__), "..")
OUT = os.path.join(ROOT, "public", "assets", "fighters")
CELL, GRID, SCALE = 136, 68, 2
FRAMES = ["idle","walk0","walk1","walk2","walk3","punch","kick","special","block","hit","victory","crouch"]
OUTLINE = (24, 16, 28)

SKIN = {
 "pale":((255,228,207),(241,194,155),(197,143,105)), "fair":((248,210,180),(226,169,126),(176,120,80)),
 "warmTan":((234,184,143),(206,143,96),(154,96,56)), "olive":((227,181,140),(196,141,94),(142,93,56)),
 "bronze":((208,148,100),(173,110,66),(120,70,36)), "brown":((169,110,70),(130,77,43),(84,45,22)),
 "deepBrown":((133,80,50),(95,52,29),(58,29,13)), "orangeTan":((255,189,130),(231,149,82),(176,100,44)),
}
BUILDS = {  # h, shoulder, waist, arm, leg, head
 "titan":(1.07,1.24,1.12,1.28,1.18,1.02), "stocky":(0.96,1.18,1.18,1.14,1.14,1.04),
 "tall":(1.10,1.04,0.92,0.96,0.98,0.96), "lanky":(1.09,0.92,0.84,0.84,0.88,0.95),
 "athletic":(1.0,1.06,0.94,1.04,1.04,1.0), "slimFemale":(0.95,0.86,0.78,0.82,0.92,0.98),
 "compact":(0.93,0.98,0.96,0.94,0.96,1.02),
}
DIGITS = {"0":["111","101","101","101","111"],"1":["010","110","010","010","111"],"2":["111","001","111","100","111"],
 "3":["111","001","111","001","111"],"4":["101","101","111","001","001"],"5":["111","100","111","001","111"],
 "6":["111","100","111","101","111"],"7":["111","001","010","010","010"],"8":["111","101","111","101","111"],
 "9":["111","101","111","001","111"]}

def hx(s, default=(136,136,136)):
    if not s: return default
    s = s.lstrip("#")
    if len(s) == 3: s = "".join(c*2 for c in s)
    try: return tuple(int(s[i:i+2],16) for i in (0,2,4))
    except Exception: return default
def shade(c,f): return tuple(max(0,min(255,round(v*f))) for v in c)
def mix(a,b,t): return tuple(round(a[i]+(b[i]-a[i])*t) for i in range(3))

# ---------------------------------------------------------------- parse data
def parse_roster():
    ids, accent = [], {}
    for fn in ("roster.js","globalRoster.js"):
        txt = open(os.path.join(ROOT,"src","fighters",fn)).read()
        for m in re.finditer(r"id:\s*'([^']+)'.*?accent:\s*'(#[0-9a-fA-F]+)'", txt, re.S):
            if m.group(1) not in accent:
                ids.append(m.group(1)); accent[m.group(1)] = hx(m.group(2))
    return ids, accent

def parse_profiles():
    txt = open(os.path.join(ROOT,"src","fighters","appearanceProfiles.js")).read()
    txt = txt[txt.index("APPEARANCE_PROFILES = {"):]
    profs = {}
    for m in re.finditer(r"\n\s{2}(\w+):\s*\{([^{}]*)\}", txt):
        body, d = m.group(2), {}
        for k,v in re.findall(r"(\w+):\s*'([^']*)'", body): d[k]=v
        for k in re.findall(r"(\w+):\s*null", body): d[k]=None
        num = re.search(r"jerseyNum:\s*'([^']*)'", body)
        if num: d["jerseyNum"]=num.group(1)
        if re.search(r"tieLong:\s*true", body): d["tieLong"]=True
        profs[m.group(1)] = d
    return profs

# ---------------------------------------------------------------- canvas
class Grid:
    def __init__(self,w,h): self.w,self.h=w,h; self.px={}
    def set(self,x,y,c):
        x,y=round(x),round(y)
        if 0<=x<self.w and 0<=y<self.h and c: self.px[(x,y)]=c
    def rect(self,x,y,w,h,c):
        for yy in range(round(y),round(y+h)):
            for xx in range(round(x),round(x+w)): self.set(xx,yy,c)
    def disc(self,cx,cy,r,c):
        for yy in range(int(cy-r-1),int(cy+r+2)):
            for xx in range(int(cx-r-1),int(cx+r+2)):
                if (xx-cx)**2+(yy-cy)**2 <= r*r: self.set(xx,yy,c)
    def limb(self,x0,y0,x1,y1,r,c_hi,c_mid,c_sh):
        steps=max(1,int(max(abs(x1-x0),abs(y1-y0))*2))
        for s in range(steps+1):
            t=s/steps; cx,cy=x0+(x1-x0)*t, y0+(y1-y0)*t; rr=r
            for yy in range(int(cy-rr-1),int(cy+rr+2)):
                for xx in range(int(cx-rr-1),int(cx+rr+2)):
                    d2=(xx-cx)**2+(yy-cy)**2
                    if d2<=rr*rr:
                        v=(yy-cy)  # top lit
                        self.set(xx,yy, c_hi if v<-rr*0.35 else c_mid if v<rr*0.3 else c_sh)
    def line(self,x0,y0,x1,y1,c,r=0.6):
        self.limb(x0,y0,x1,y1,r,c,c,c)
    def outline(self):
        filled=set(self.px); add={}
        for (x,y) in filled:
            for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
                if (x+dx,y+dy) not in filled: add[(x+dx,y+dy)]=OUTLINE
        self.px.update(add)

def write_png(path, w, h, pixel):
    raw=bytearray()
    for y in range(h):
        raw.append(0)
        for x in range(w): raw += bytes(pixel(x,y))
    def chunk(t,data):
        return struct.pack(">I",len(data))+t+data+struct.pack(">I",zlib.crc32(t+data)&0xffffffff)
    png=b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",w,h,8,6,0,0,0))+chunk(b"IDAT",zlib.compress(bytes(raw),9))+chunk(b"IEND",b"")
    open(path,"wb").write(png)

# ---------------------------------------------------------------- poses
# joints: hip, chest, head, bArm(sh,el,hand), fArm, bLeg(hip,knee,foot), fLeg
def pose(name, cx=34, ground=65):
    P={"hip":(cx,44),"chest":(cx,30),"head":(cx,20),
       "bA":((cx-7,31),(cx-11,39),(cx-4,42)), "fA":((cx+7,31),(cx+11,38),(cx+15,35)),
       "bL":((cx-4,44),(cx-8,55),(cx-10,64)), "fL":((cx+4,44),(cx+8,54),(cx+11,64))}
    if name.startswith("walk"):
        # Classic 4-frame cycle: contact / passing / opposite contact / passing.
        i=int(name[-1]); bob=(0,1.6,0,1.6)[i]
        P["hip"]=(cx,44-bob); P["chest"]=(cx,30-bob); P["head"]=(cx,20-bob)
        if i==0:
            P["fL"]=((cx+4,44),(cx+10,54),(cx+14,64)); P["bL"]=((cx-4,44),(cx-9,55),(cx-12,64))
            P["fA"]=((cx+7,31),(cx+11,38),(cx+9,42)); P["bA"]=((cx-7,31),(cx-11,39),(cx-3,36))
        elif i==1:
            P["fL"]=((cx+4,42.4),(cx+7,53),(cx+6,63)); P["bL"]=((cx-4,42.4),(cx-7,56),(cx-6,64))
            P["fA"]=((cx+7,29.4),(cx+11,37),(cx+12,38)); P["bA"]=((cx-7,29.4),(cx-11,38),(cx-6,39))
        elif i==2:
            P["fL"]=((cx+4,44),(cx-2,55),(cx-8,64)); P["bL"]=((cx-4,44),(cx+3,54),(cx+9,64))
            P["fA"]=((cx+7,31),(cx+13,36),(cx+16,39)); P["bA"]=((cx-7,31),(cx-10,39),(cx-12,42))
        else:
            P["fL"]=((cx+4,42.4),(cx+1,56),(cx-2,64)); P["bL"]=((cx-4,42.4),(cx-2,53),(cx+2,63))
            P["fA"]=((cx+7,29.4),(cx+10,37),(cx+13,36)); P["bA"]=((cx-7,29.4),(cx-12,37),(cx-9,40))
    elif name=="punch":
        P["chest"]=(cx+3,31); P["head"]=(cx+3,21)
        P["fA"]=((cx+9,31),(cx+16,31),(cx+23,30)); P["bA"]=((cx-5,31),(cx-10,38),(cx-3,40))
        P["fL"]=((cx+4,44),(cx+9,54),(cx+13,64)); P["bL"]=((cx-4,44),(cx-8,55),(cx-11,64))
    elif name=="kick":
        P["chest"]=(cx-2,30); P["head"]=(cx-3,20); P["hip"]=(cx-1,43)
        P["fL"]=((cx+3,43),(cx+13,40),(cx+22,36)); P["bL"]=((cx-3,43),(cx-6,54),(cx-7,64))
        P["fA"]=((cx+5,30),(cx+2,38),(cx-4,40)); P["bA"]=((cx-8,30),(cx-13,36),(cx-10,43))
    elif name=="special":
        P["fA"]=((cx+7,30),(cx+13,22),(cx+15,13)); P["bA"]=((cx-7,30),(cx-12,24),(cx-9,16)); P["head"]=(cx,19)
    elif name=="block":
        P["fA"]=((cx+7,31),(cx+13,34),(cx+12,25)); P["bA"]=((cx-5,31),(cx+9,37),(cx+10,28))
        P["bL"]=((cx-4,44),(cx-9,55),(cx-12,64)); P["fL"]=((cx+4,44),(cx+7,54),(cx+9,64)); P["chest"]=(cx-1,31)
    elif name=="hit":
        P["chest"]=(cx-4,29); P["head"]=(cx-6,18); P["hip"]=(cx-2,43)
        P["fA"]=((cx+3,29),(cx+10,24),(cx+15,27)); P["bA"]=((cx-10,29),(cx-15,34),(cx-12,41))
        P["bL"]=((cx-5,43),(cx-10,54),(cx-13,64)); P["fL"]=((cx+3,43),(cx+8,55),(cx+10,64))
    elif name=="victory":
        P["fA"]=((cx+7,30),(cx+12,20),(cx+13,10)); P["bA"]=((cx-7,30),(cx-11,37),(cx-6,43)); P["head"]=(cx,19)
    elif name=="crouch":
        P={"hip":(cx,52),"chest":(cx+2,40),"head":(cx+3,31),
           "bA":((cx-5,41),(cx-10,48),(cx-3,49)), "fA":((cx+9,41),(cx+13,47),(cx+17,43)),
           "bL":((cx-4,52),(cx-11,58),(cx-13,64)), "fL":((cx+4,52),(cx+11,57),(cx+14,64))}
    return P

def draw_head(g,cx,cy,r,app,skin,scale=1.0):
    hi,mid,sh=skin; hair=hx(app.get("hairColor"),(40,30,25)); hc=app.get("hair"); hw=app.get("headwear")
    g.disc(cx,cy,r,mid); g.disc(cx-r*0.25,cy-r*0.3,r*0.75,hi)
    # ears + jaw shading
    g.set(cx-r,cy,sh); g.set(cx+r,cy,sh)
    # eyes / brows (facing right)
    brow = (30,20,18)
    g.rect(cx+1,cy-1,3,1,brow); g.rect(cx-4,cy-1,3,1,brow)
    g.set(cx+3,cy+1,(20,16,20)); g.set(cx-2,cy+1,(20,16,20))
    if app.get("browStyle")=="rockEyebrow": g.rect(cx+1,cy-2,4,1,brow)
    if app.get("lipstick"): g.rect(cx+1,cy+r*0.55,3,1,hx(app["lipstick"]))
    else: g.rect(cx+1,cy+r*0.55,2,1,shade(mid,0.75))
    fh=app.get("facialHair")
    if fh=="santaBeard" or app.get("hair")=="santa":
        for yy in range(int(cy+r*0.25),int(cy+r*1.55)): g.rect(cx-r*0.75,yy,r*1.5,1,(248,250,252) if yy%2 else (226,232,240))
    elif fh in ("fullBeard","goatee"):
        g.disc(cx+1,cy+r*0.62,r*0.62,hair); g.disc(cx+1,cy+r*0.35,r*0.5,mid)
        if fh=="goatee": g.disc(cx-2,cy+r*0.5,r*0.4,mid)
    elif fh=="mustache": g.rect(cx,cy+r*0.38,4,1,hair)
    elif fh=="stubble":
        for dx in (-2,0,2,3): g.set(cx+dx,cy+r*0.6,shade(hair,1.2))
    # hair / headwear
    if hw=="magaCap" or hw=="baseballCap" or hw=="generalCap":
        cap=(220,38,38) if hw=="magaCap" else hx(app.get("topColor"),(30,40,80))
        g.rect(cx-r,cy-r*0.95,r*2, r*0.55, cap); g.rect(cx+1,cy-r*0.5,r+2,1,shade(cap,0.8))
        if hw=="magaCap": g.rect(cx-2,cy-r*0.8,4,1,(255,255,255))
    elif hw=="santaHat":
        g.rect(cx-r,cy-r*0.95,r*2,2,(248,250,252)); g.line(cx-r,cy-r*0.9,cx+r*0.2,cy-r*1.7,(220,38,38),1.6); g.disc(cx+r*0.2,cy-r*1.75,1.6,(255,255,255))
    elif hw=="mathCap": g.rect(cx-r,cy-r*0.95,r*2,r*0.5,(30,58,138)); g.rect(cx-2,cy-r*0.8,5,1,(250,204,21))
    elif hw=="backwardsCap": g.rect(cx-r,cy-r*0.9,r*2,r*0.5,(17,24,39)); g.rect(cx-r-2,cy-r*0.5,r,1,(17,24,39))
    elif hw=="headband": g.rect(cx-r,cy-r*0.55,r*2,2,hx(app.get("topAccent"),(126,34,206)))
    elif hw=="ghutra":
        g.rect(cx-r-1,cy-r*1.05,r*2+2,r*1.1,(248,250,252)); g.rect(cx-r-1,cy-r*1.05,r*2+2,1,(17,17,17)); g.disc(cx,cy,r*0.82,mid)
        g.set(cx+3,cy+1,(20,16,20)); g.set(cx-2,cy+1,(20,16,20)); g.rect(cx+1,cy-1,3,1,brow)
    elif hc and hc!="bald":
        top=(cx-r,cy-r*1.02)
        if "long" in hc or hc in ("wavyBlonde",): g.rect(cx-r-1,cy-r,2,int(r*1.9),hair); g.rect(cx+r-0.5,cy-r,2,int(r*1.5),hair)
        if hc=="ponytail": g.disc(cx-r-1,cy-r*0.4,1.8,hair)
        if hc=="braids":
            for side in (-1,1): g.rect(cx+side*r-0.5,cy-r*0.2,1.6,int(r*1.4),hair)
        if hc=="blondeBun": g.disc(cx-1,cy-r*1.15,1.8,hair)
        if "spiky" in hc or hc=="wildWhite" or hc=="wildMane":
            for i,dx in enumerate(range(int(-r),int(r),2)): g.line(cx+dx,cy-r*0.7,cx+dx+(i%2),cy-r*1.35,hair,0.9)
        g.rect(top[0],top[1],r*2,r*0.62,hair)
        if hc in ("blondeBangs","bobDark","shortBlonde","kpopPart"): g.rect(cx-r,cy-r*0.45,r*2,1.4,shade(hair,1.05))
        if hc=="trumpHair": g.rect(cx-r,cy-r*1.05,r*2+1,r*0.7,(250,204,21)); g.rect(cx+1,cy-r*0.35,r,1,(250,204,21))
        if hc=="flatTop": g.rect(cx-r,cy-r*1.1,r*2,r*0.45,hair)
        if hc=="receding": g.rect(cx-r,cy-r*0.9,r*0.6,r*0.4,hair); g.rect(cx+r*0.4,cy-r*0.9,r*0.6,r*0.4,hair)
    else:
        g.set(cx-2,cy-r*0.55,(255,255,255))  # bald shine
    if app.get("eyewear")=="glasses":
        for ex in (-3,2): g.rect(cx+ex,cy,3,2,(30,30,40)); 
        g.rect(cx,cy+0.5,2,1,(30,30,40))
    elif app.get("eyewear")=="shades":
        g.rect(cx-4,cy,9,2,(10,10,14)); g.set(cx+3,cy,(120,200,255))

def draw_fighter(app, accent, fid, frame_name):
    g=Grid(GRID,GRID); build=BUILDS.get(app.get("build"),BUILDS["athletic"]); skin=SKIN.get(app.get("skin"),SKIN["fair"])
    top=hx(app.get("topColor"),(30,41,59)); pants=hx(app.get("pantsColor"),(17,24,39)); shoes=hx(app.get("shoesColor"),(9,9,11))
    acc=hx(app.get("topAccent")) if app.get("topAccent") else accent
    bare = app.get("outfit") in ("sleevelessMuscle","basketballKit","trackKit","stageGlam")
    shorts = app.get("outfit") in ("basketballKit","soccerKit","tennisKit","trackKit")
    seed=int(hashlib.md5(fid.encode()).hexdigest()[:4],16)
    # scale joints by build height around ground
    raw=pose(frame_name); cx=34
    def T(pt): return (pt[0], 65-(65-pt[1])*build[0])
    P={k:(tuple(T(p) for p in v) if isinstance(v,tuple) and isinstance(v[0],tuple) else T(v)) for k,v in raw.items()}
    hip,chest,head=P["hip"],P["chest"],P["head"]
    sw=build[1]
    # back limbs (darker)
    for key, col, pants_col in (("bA",skin,pants),("bL",skin,pants)):
        a,b,c=P[key]
        rc = 1.5*build[3] if key=="bA" else 1.8*build[4]
        limb_c = (shade(skin[2],0.9),shade(skin[1],0.85),shade(skin[2],0.8)) if (key=="bA" and bare) or (key=="bL" and shorts) else (shade(top,0.75),shade(top,0.6),shade(top,0.45)) if key=="bA" else (shade(pants,0.75),shade(pants,0.6),shade(pants,0.45))
        g.limb(a[0],a[1],b[0],b[1],rc,*limb_c); g.limb(b[0],b[1],c[0],c[1],rc*0.85,*limb_c)
        if key=="bL": g.rect(c[0]-1,c[1]-1,5,2,shade(shoes,0.8))
        else: g.disc(c[0],c[1],1.7,skin[2])
    # torso: tapered polygon via rows
    long_top = app.get("outfit") in ("judgeRobe","thobe","kurta","santaSuit")
    top_y, bot_y = chest[1]-2, (hip[1]+7 if long_top else hip[1]+2)
    for y in range(int(top_y),int(bot_y)):
        t=(y-top_y)/max(1,(bot_y-top_y)); half=(5.2*sw)*(1-t)+4.2*build[2]*t; cxr=chest[0]+(hip[0]-chest[0])*t
        col = shade(top,1.18) if y<top_y+3 else top if t<0.7 else shade(top,0.72)
        g.rect(cxr-half,y,half*2,1,col)
    # outfit details
    tx,ty=chest[0],top_y
    if app.get("outfit") in ("suitTie","blazerFemale"):
        g.rect(tx-1,ty,3,6,(248,250,252))
        if app.get("tieColor"): 
            ln=13 if app.get("tieLong") else 9; g.rect(tx,ty+1,2,ln,hx(app["tieColor"]))
        g.rect(tx-4,ty+4,2,1,(255,255,255))
    elif app.get("outfit")=="santaSuit":
        g.rect(tx,ty,2,int(bot_y-ty),(255,255,255)); g.rect(tx-6,ty,12,2,(255,255,255)); g.rect(tx-5,hip[1]-1,10,2,(17,17,17)); g.rect(tx-1,hip[1]-1,3,2,(250,204,21))
    elif app.get("outfit")=="judoGi":
        g.rect(tx-1,ty,4,4,skin[1]); g.rect(tx-5,hip[1]-1,10,2,(17,17,17))
    elif app.get("outfit")=="chefCoat":
        g.rect(tx-2,ty,5,3,(220,38,38))
        for yy in (ty+5,ty+8): g.set(tx-2,yy,(17,24,39)); g.set(tx+3,yy,(17,24,39))
    elif app.get("outfit") in ("judgeRobe",): g.rect(tx-1,ty,3,5,(248,250,252))
    elif app.get("outfit") in ("basketballKit","soccerKit","baseballKit","tennisKit","trackKit","paisleyJersey"):
        g.rect(tx-5,ty+1,10,1,acc); g.rect(tx-5,ty+4,1,int(bot_y-ty-5),acc); g.rect(tx+4,ty+4,1,int(bot_y-ty-5),acc)
        if app.get("jerseyNum"):
            num=str(app["jerseyNum"]); ox=tx-(len(num)*4-1)//2
            for ch in num:
                bits=DIGITS.get(ch,[])
                for yy,row in enumerate(bits):
                    for xx,v in enumerate(row):
                        if v=="1": g.set(ox+xx,ty+6+yy,(255,255,255))
                ox+=4
    elif app.get("outfit") in ("leatherJacket","bomberTech","hoodieTech"):
        for z in range(0,int(bot_y-ty-2),2): g.set(tx+ (z//3 if app.get("outfit")=="leatherJacket" else 0), ty+1+z,(226,232,240))
        g.rect(tx-5,hip[1]-1,10,1,acc)
    else: g.rect(tx-1,ty,2,int(bot_y-ty),acc)
    # per-fighter accent trim (seeded, stable) so no two sheets are palette swaps
    g.rect(tx-5+(seed%3), bot_y-2, 4,1, accent)
    if app.get("accessory") in ("goldChain","goldMedallion") or fid=="therock":
        for dx,dy in ((-2,1),(-1,2),(0,3),(1,2),(2,1)): g.set(tx+dx,ty+dy,(250,204,21))
    if app.get("tattoo") or fid=="therock":
        g.set(tx+3,ty+3,(24,24,27)); g.set(tx+4,ty+4,(24,24,27)); g.set(tx+3,ty+5,(24,24,27))
    # head
    draw_head(g,head[0],head[1],6.2*build[5],app,skin)
    # front limbs
    for key in ("fL","fA"):
        a,b,c=P[key]; is_arm=key=="fA"; rc=(1.6*build[3] if is_arm else 1.9*build[4])
        bare_limb = (is_arm and bare) or ((not is_arm) and shorts)
        cols=(skin[0],skin[1],skin[2]) if bare_limb else ((shade(top,1.25),top,shade(top,0.6)) if is_arm else (shade(pants,1.2),pants,shade(pants,0.55)))
        g.limb(a[0],a[1],b[0],b[1],rc,*cols); g.limb(b[0],b[1],c[0],c[1],rc*0.85,*cols)
        if is_arm:
            if app.get("outfit") in ("suitTie","santaSuit","blazerFemale"): g.disc((b[0]+c[0])/2,(b[1]+c[1])/2,1.5,(255,255,255))
            g.disc(c[0],c[1],1.9,skin[1]); g.set(c[0]+1,c[1]-1,skin[0])
        else: g.rect(c[0]-1,c[1]-1,6,2,shoes); g.rect(c[0]-1,c[1]+0.5,6,1,(241,245,249) if app.get("outfit") not in ("suitTie","judgeRobe","maoSuit") else shade(shoes,0.7))
    # signature props for headliners (kept in-hand, all frames read instantly)
    if fid=="taylor": g.disc(P["fA"][2][0],P["fA"][2][1]-2,1.2,(30,30,36))  # mic
    if fid=="elon": g.rect(tx-5,ty+7,10,1,(249,115,22))
    if fid=="messi" or fid=="ronaldo": g.set(tx,ty+2,(255,255,255))
    g.outline()
    return g

def render_sheet(app,accent,fid):
    grids=[draw_fighter(app,accent,fid,f) for f in FRAMES]
    def pixel(x,y):
        cell=x//CELL; lx=(x%CELL)//SCALE; ly=y//SCALE; c=grids[cell].px.get((lx,ly))
        return (*c,255) if c else (0,0,0,0)
    write_png(os.path.join(OUT,f"{fid}.png"), CELL*len(FRAMES), CELL, pixel)
    return [hashlib.md5("".join(sorted(str(v) for v in gr.px.items())).encode()).hexdigest() for gr in grids]

def render_portrait(app,accent,fid):
    g=Grid(64,64); skin=SKIN.get(app.get("skin"),SKIN["fair"]); top=hx(app.get("topColor"),(30,41,59)); acc=hx(app.get("topAccent")) if app.get("topAccent") else accent
    bg=mix((13,18,36),accent,0.32)
    for y in range(64):
        for x in range(64): g.set(x,y, shade(bg, 0.85+0.3*((x-y)/64)))
    for y in range(64):  # diagonal stripe
        for dx in range(5): g.set(58-y//2+dx,y,mix(bg,(255,255,255),0.18))
    # shoulders / torso
    for y in range(46,64):
        half=14+(y-46)*0.7; col=top if y>48 else shade(top,1.15); g.rect(32-half,y,half*2,1,col)
    if app.get("outfit") in ("suitTie","blazerFemale"):
        g.rect(29,47,7,10,(248,250,252))
        if app.get("tieColor"): g.rect(31,48,3,12,hx(app["tieColor"]))
    elif app.get("outfit")=="santaSuit": g.rect(18,46,28,3,(255,255,255)); g.rect(31,46,3,14,(255,255,255))
    elif app.get("outfit")=="judoGi": g.rect(29,47,6,5,skin[1])
    elif app.get("outfit")=="chefCoat": g.rect(28,47,8,4,(220,38,38))
    elif app.get("jerseyNum"):
        g.rect(24,48,16,2,acc); num=str(app["jerseyNum"]); ox=32-(len(num)*4-1)//2
        for ch in num:
            for yy,row in enumerate(DIGITS.get(ch,[])):
                for xx,v in enumerate(row):
                    if v=="1": g.set(ox+xx,52+yy,(255,255,255))
            ox+=4
    else: g.rect(24,48,16,2,acc)
    if app.get("accessory") in ("goldChain","goldMedallion") or fid=="therock":
        for dx in range(-4,5): g.set(32+dx,48+abs(dx)//2,(250,204,21))
    g.rect(28,38,8,9,skin[1])  # neck
    # reuse head at portrait scale by drawing into temp grid then copying scaled region
    tmp=Grid(40,40); draw_head(tmp,20,18,11,app,skin)
    for (x,y),c in tmp.px.items(): g.set(12+x,4+y,c)
    g.outline()
    write_png(os.path.join(OUT,f"{fid}_portrait.png"),64,64,lambda x,y:(*g.px[(x,y)],255) if (x,y) in g.px else (*bg,255))

def main():
    ids,accent=parse_roster(); profs=parse_profiles()
    missing=[i for i in ids if i not in profs]
    print(f"roster={len(ids)} profiles={len(profs)} missing_profiles={missing}")
    hashes={}
    for fid in ids:
        app=profs.get(fid) or {"build":"athletic","skin":"fair","outfit":"suitTie","topColor":"#1e293b","topAccent":"#facc15","tieColor":"#dc2626","pantsColor":"#111827","shoesColor":"#09090b","hair":"shortPart","hairColor":"#3f2a1d"}
        fh=render_sheet(app,accent.get(fid,(250,204,21)),fid); render_portrait(app,accent.get(fid,(250,204,21)),fid)
        assert len(set(fh))>=10, f"{fid}: walk/pose frames not distinct {fh}"
        assert len(set(fh[1:5]))==4, f"{fid}: walk cycle frames not all distinct {fh[1:5]}"
        hashes[fid]=hashlib.md5(open(os.path.join(OUT,f"{fid}.png"),"rb").read()).hexdigest()
    assert len(set(hashes.values()))==len(ids), "duplicate sheets!"
    json.dump({"frameWidth":136,"frameHeight":136,"layout":"v2","frames":FRAMES,
               "walkFrames":["walk0","walk1","walk2","walk3"]},
              open(os.path.join(OUT,"manifest.json"),"w"),indent=2)
    print(f"wrote {len(ids)} sheets ({CELL*len(FRAMES)}x{CELL}) + {len(ids)} portraits, all unique")

if __name__=="__main__": main()
