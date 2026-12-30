#!/usr/bin/env python3
"""Draws the parking lot's metatiles, lotTiles.json beside this file. Every pixel is this project's; the colours are the engine's own.

    python3 engine/restorationTasks/drawParkingLot.py ENGINE
"""
import json, os, random, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE)); import cutTileset as C
D = os.path.join(sys.argv[1], 'data', 'tilesets', '')
SRC=['primary/general','secondary/mauville','secondary/slateport','secondary/rustboro','secondary/facility']
pals=[C.readPalettes(D+s) for s in SRC]
def near(rgb):
    best=min(((sum((a-b)**2*w for a,b,w in zip(c,rgb,(3,4,2))),s,p,i) for s,P in enumerate(pals) for p in (range(0,6) if s==0 else range(6,13)) for i,c in enumerate(P[p]) if i))
    return f'{best[1]}:{best[2]}:{best[3]}',pals[best[1]][best[2]][best[3]]
# one palette for all of it, since a town's tileset has a single one free (12); upper case: the soil's browns
WANT=[dict(d=(88,90,104),m=(112,114,126),a=(128,130,142),l=(148,150,160),h=(176,178,186),w=(224,226,232),g=(112,192,120),G=(72,152,96),c=(196,196,200),D=(96,64,48),M=(128,88,64),L=(160,116,80),H=(188,146,104),K=(40,28,32),W=(232,204,152))]
K=[];refs=[];cols=[]
for w in WANT:
    ref,col={},{}
    for n,rgb in w.items(): ref[n],col[n]=near(rgb)
    K.append({n:i+1 for i,n in enumerate(w)}); refs.append(list(ref.values())); cols.append([(255,0,255)]+list(col.values()))
def canvas(w,h,c): return [[c]*w for _ in range(h)]
def asphalt(w,h,seed=1):
    r=random.Random(seed); g=canvas(w,h,'a')
    for _ in range(w*h//14): g[r.randrange(h)][r.randrange(w)]=r.choice('mmll')
    return g
def line(g,pts,c):
    for (x0,y0),(x1,y1) in zip(pts,pts[1:]):
        n=max(abs(x1-x0),abs(y1-y0),1)
        for i in range(n+1):
            x,y=round(x0+(x1-x0)*i/n),round(y0+(y1-y0)*i/n)
            if 0<=y<len(g) and 0<=x<len(g[0]): g[y][x]=c
def slab():          # broken but flat, so it looks like something to walk on
    g=asphalt(32,32,3)
    for p in ([(6,1),(10,8),(8,14),(14,18),(13,24),(17,30)],[(14,18),(21,15),(24,9),(30,6)],[(13,24),(6,27),(1,26)],[(21,15),(26,20),(30,22)],[(8,14),(1,13)]):
        line(g,[(x+1,y+1) for x,y in p],'l'); line(g,p,'d')
    for x,y in ((9,7),(20,14),(14,23),(25,19)):                     # weeds in the cracks
        g[y][x]='G'; g[y-1][x]='g'; g[y-1][x+1]='G'; g[y-2][x-1]='g'
    return g
def soil():          # three by three tiles: the corners, sides and middle of a bed of any size
    r=random.Random(11); g=canvas(48,48,'M')
    for _ in range(40):                                             # the same crumbs in every tile: Slateport has room for 82 tiles
        x,y,c=r.randrange(16),r.randrange(16),r.choice('DDLHM')
        for k in range(9): g[y+k//3*16][x+k%3*16]=c
    for y in range(7,46,8):
        for x in range(48): g[y+(x//4%2)][x]='D'; g[y-1+(x//4%2)][x]='L'
    for i in range(48):                                              # broken pavement round the hole
        for t in range(2):
            j=t if (i*5)%7 else t+1
            for y,x in ((t,i),(47-t,i),(i,t),(i,47-t)): g[y][x]='a' if t==0 else 'd'
    return g
def grassEdge(n,e,s,w):   # asphalt with a curb towards grass on the named sides (see-through outside it)
    g=asphalt(16,16,5)
    def out(d,x,y): return d
    for y in range(16):
        for x in range(16):
            d=min([y if n else 99,15-y if s else 99,x if w else 99,15-x if e else 99])
            corner=((n and w and x+y<5) or (n and e and 15-x+y<5) or (s and w and x+15-y<5) or (s and e and 30-x-y<5))
            if d<2 or corner: g[y][x]=None
            elif d==2: g[y][x]='c'
            elif d==3: g[y][x]='h' if (n and y==3) or (w and x==3) else 'd'
            elif d==4: g[y][x]='m'
            if g[y][x] and not corner and ((n and w and x+y in(5,6)) or (n and e and 15-x+y in(5,6)) or (s and w and x+15-y in(5,6)) or (s and e and 30-x-y in(5,6))): g[y][x]='c'
    return g
def grassCorner(south,east):   # asphalt that meets grass only at one corner
    g=asphalt(16,16,5)
    for y in range(5):
        for x in range(5): g[15-y if south else y][15-x if east else x]=(None,None,'c','d','m')[max(x,y)]
    return g
def bay(top):       # white line between two parking bays, down the west side of a tile
    g=asphalt(16,16,6)
    for y in range(16):
        if top and y<2: continue
        for x in (0,1):
            if (y*3+x)%11: g[y][x]='w'
    return g
def crack():
    g=asphalt(16,16,8); line(g,[(2,3),(6,6),(5,10),(10,13)],'d'); line(g,[(6,6),(12,5)],'d'); g[10][6]='G';g[9][6]='g'; return g
tiles=[];index={}
def tile(px,pal):
    rows=tuple(''.join('0' if c is None else format(K[pal][c],'x') for c in r) for r in px)
    for fl,(h,v) in {0:(0,0),1024:(1,0),2048:(0,1),3072:(1,1)}.items():
        t=rows[::-1] if v else rows; t=tuple(r[::-1] for r in t) if h else t
        if (t,pal) in index: return index[t,pal]|fl|12<<12
    index[rows,pal]=512+len(tiles); tiles.append(list(rows)); return index[rows,pal]|12<<12
metas=[]
def meta(name,g,pal,solid=0,grass=False):
    q=[tile([r[x:x+8] for r in g[y:y+8]],pal) for y in (0,8) for x in (0,8)]
    metas.append(dict(id=0x3C0+len(metas),name=name,like=1,entries=([8194,8195,8195,8194]+q) if grass else (q+[0]*4),attributes=4096,collision=solid,elevation=0 if solid else 3))
def cut(name,g,pal,parts):
    n=len(g)//16
    for i,part in enumerate(parts.split()): meta(f'{name}, {part}',[r[i%n*16:i%n*16+16] for r in g[i//n*16:i//n*16+16]],pal)
# src/restoration_tasks.c counts on this order: pavement up to the soil, the edges as its sEdges has them, the soil's nine
meta('asphalt',asphalt(16,16,2),0); meta('cracked asphalt',crack(),0); meta('bay line, end',bay(1),0); meta('bay line',bay(0),0)
cut('broken asphalt',slab(),0,'NW NE SW SE')
for n,a in dict(N=(1,0,0,0),E=(0,1,0,0),S=(0,0,1,0),W=(0,0,0,1),NW=(1,0,0,1),NE=(1,1,0,0),SE=(0,1,1,0),SW=(0,0,1,1)).items(): meta(f'asphalt edge {n}',grassEdge(*a),0,0,True)
for n,a in dict(NW=(0,0),NE=(0,1),SE=(1,1),SW=(1,0)).items(): meta(f'asphalt, grass at {n}',grassCorner(*a),0,0,True)
cut('soil',soil(),0,'NW N NE W middle E SW S SE')
# the fallen logs of the forest task (T2), only where forests are drawn. The front of a hollow one goes over whoever sits in it
LOGS=['petalburg','rustboro']; lotTiles,lotMetas=len(tiles),len(metas)
def log(hollow):
    r=random.Random(4); W,H=48,16; g=[[None]*W for _ in range(H)]
    def body(x):                       # top and bottom of the trunk at a column
        if x<6: d=int(((6-x)/6)**2*8); return d,15-d
        if x>42: d=[0,1,1,2,4][min(x-43,4)]; return d,15-d
        return 0,15
    shade='DHHLLLLMMMMMMDDD'
    for x in range(W):
        t,b=body(x)
        for y in range(t,b+1): g[y][x]='D' if y in(t,b) else shade[y]
    for _ in range(26):                # bark
        x,y,n=r.randrange(9,40),r.randrange(2,14),r.randrange(3,8)
        for i in range(n):
            if x+i<44: g[y][x+i]='D' if shade[y] in 'LM' and i%4 else 'M'
    # the sawn end, left: rings
    for y in range(1,15):
        for x in range(0,10):
            d=((x-4.6)/4.6)**2+((y-7.5)/7)**2
            if d<=1: g[y][x]='D' if d>.82 else 'W' if d>.5 else 'H' if d>.34 else 'W' if d>.1 else 'L'
            elif x<5: g[y][x]=None
    for x,y,n in((31,0,6),(12,0,5),(38,1,5)):   # moss
        for i in range(n):
            for k in range(1+(i%3>0)+(0<i<n-2)): g[y+k][x+i]='G' if k or i in(0,n-1) else 'g'
    rim=[[None]*W for _ in range(H)]
    if hollow:
        for y in range(H):
            for x in range(16,32):
                d=((x-23.5)/7.6)**2+((y-6.5)/6.6)**2
                if d<=1: g[y][x]='K' if d<.68 else 'W' if y>5 else 'H'
        for y in range(10,16):
            for x in range(16,32): g[y][x]=rim[y][x]=('W' if abs(x-23.5)<6 else 'H') if y==10 and abs(x-23.5)<7 else ('D' if y==15 or (x*3+y*5)%11==0 else shade[y])
    return g,rim

def logMeta(name,at,hollow=0):
    g,rim=([r[at*16:at*16+16] for r in G] for G in log(hollow)); q=lambda G:[tile([r[x:x+8] for r in G[y:y+8]],0) for y in (0,8) for x in (0,8)]
    metas.append(dict(id=0x3C0+len(metas),name=name,like=1,entries=q(g)+q(rim) if hollow else [8194,8195,8195,8194]+q(g),attributes=8192 if hollow else 4096,collision=1,elevation=0))
logMeta('log, left end',0); logMeta('log, middle',1); logMeta('log, right end',2); logMeta('log, middle, hollow',1,1)
doc=dict(format='poke-region-map-added-metatiles/1',status='drawn by Claude 2026-12-30; the owner approved the look on 2026-12-29, then in two palettes',
 note='The abandoned parking lot of the urban restoration task: asphalt with a curb towards the grass, and the soil under it (src/restoration_tasks.c steps from one to the next). The build puts them in every tileset a town is drawn in, under the same numbers. An entry\'s 8x8 tile from 512 on counts in "tiles" here; each tileset gives them numbers it has free, but for those its animations write to. Every pixel is this project\'s own drawing; the colours come from the engine\'s palettes.',
 folders={f'data/tilesets/secondary/{k}':v for k,v in dict(petalburg=[],rustboro=[[128,160],[448,452]],lilycove=[],slateport=[[224,228]]).items()},palette=12,logs=dict(folders=[f'data/tilesets/secondary/{k}' for k in LOGS],tiles=lotTiles,metatiles=lotMetas),sources=SRC,colours=refs[0],drawnTiles=tiles,metatiles=metas)
def dump(d,f):
    out=[]
    for k,v in d.items():
        if isinstance(v,list) and v and isinstance(v[0],(dict,list)): out.append(f' {json.dumps(k)}: [\n'+',\n'.join('  '+json.dumps(x) for x in v)+'\n ]')
        else: out.append(f' {json.dumps(k)}: {json.dumps(v)}')
    open(f,'w').write('{\n'+',\n'.join(out)+'\n}\n')
dump(doc, os.path.join(HERE, 'lotTiles.json'))
print(len(tiles), 'tiles', len(metas), 'metatiles')
