"""Generate UV masks for baked facial pigment from the hm08 rest surface."""
import gzip
import json
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter as blur

out=Path('public')
db=json.load(gzip.open(out/'mesh.gz'))
skin=db['parts']['skin']
v=np.frombuffer(gzip.open(out/'shapes.gz').read(),'<f4').reshape(-1,db['count'],3)[0]
N=2048
tri=np.array(skin['idx']).reshape(-1,3)
uv=np.array(skin['uv']).reshape(-1,2)*[N,-N]+[0,N]
x,y,z=v[skin['src']][tri].mean(1).T
x=abs(x)
def gate(v):
    u=np.clip(v,0,1)
    return u*u*(3-2*u)
def area(cx,cy,dx,dy):
    return np.exp(-((x-cx)/dx)**2-((y-cy)/dy)**2)
def paint(value):
    field=Image.new('L',(N,N),0)
    draw=ImageDraw.Draw(field)
    for i in np.flatnonzero(value>.001):
        draw.polygon(uv[tri[i]].ravel().tolist(),fill=int(255*value[i]))
    return blur(np.array(field,'f')/255,2.)
rng=np.random.default_rng(42)
def texture(name,mask,depth,base,color):
    points=np.zeros((N,N),'f')
    active=np.nonzero(mask>.005)
    points[active]=rng.uniform(0,1,len(active[0]))**depth
    coarse=blur(points,1.35)
    blotches=blur(points,.45)
    alpha=mask*(base+1.35*blotches+1.2*coarse)
    im=Image.new('RGBA',(N,N),color)
    im.putalpha(Image.fromarray((np.clip(alpha,0,.92)*255).astype('uint8')))
    im.save(out/name)
# Fade away from the nostrils, eyelids and lip vermilion.
face=gate((z-.8)*3)*gate((y-6.02)*7)
jaw=gate((6.45+.81*x-y)*7)
underlip=area(0,6.42,.105,.07)
moustache=area(.103,6.739,.15,.047)
beard=np.maximum.reduce([jaw,underlip,moustache])*face*(1-gate((y-7.02)*8))
beard*=1-gate((.27-x)*30)*gate((.119-abs(y-6.616))*40)
freckles=(area(.37,7.045,.24,.13)+area(0,7.1,.16,.13))*face
texture('stubble.png',paint(beard),12,.15,(50,42,38))
texture('freckles.png',paint(freckles),49,.012,(114,49,21))
