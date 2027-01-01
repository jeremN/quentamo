"""Generate individual pore fields and specular response in hm08 UV space."""
import argparse
import gzip
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter as blur

out = Path('public')
db = json.load(gzip.open(out/'mesh.gz'))
skin = db['parts']['skin']
v = np.frombuffer(gzip.open(out/'shapes.gz').read(),'<f4').reshape(-1,db['count'],3)[0]
parser=argparse.ArgumentParser()
parser.add_argument('--portrait',action='store_true')
portrait=parser.parse_args().portrait
size=4096 if portrait else 2048
suffix='_4k' if portrait else ''
tri = np.array(skin['idx']).reshape(-1,3)
uv = np.array(skin['uv']).reshape(-1,2) * [size,-size]+[0,size]
x,y,z = v[skin['src']][tri].mean(1).T
x = abs(x)
def zone(cx,cy,dx,dy):
    return np.exp(-((x-cx)/dx)**2-((y-cy)/dy)**2)*np.clip((z-1.0)*5,0,1)
forehead = zone(0,7.77,.58,.35)
nose = zone(0,7.12,.15,.39)
brow = zone(.28,7.47,.31,.12)
lip = zone(0,6.69,.23,.09)
cheeks = zone(.38,7.07,.23,.26)
lids = zone(.34,7.3,.19,.075)
oily = np.clip(.46*forehead+.78*nose+.33*brow+.88*lip+.32*lids,0,1)
grain = np.clip(.45+.42*cheeks+.35*nose+.25*forehead-.38*lip-.32*lids,.06,1)
def raster(values,default):
    atlas=Image.new('L',(size,size),int(default*255))
    draw=ImageDraw.Draw(atlas)
    for indices,val in zip(tri,values):
        draw.polygon(uv[indices].ravel().tolist(),fill=int(255*val))
    return blur(np.array(atlas,'f')/255,2.4)
mask=raster(grain,.45)
spec=raster(oily,0)
rng=np.random.default_rng(625)
def noise(sigma):
    n=blur(rng.standard_normal(mask.shape,dtype='f'),sigma,mode='wrap')
    return n/n.std()
# Small depressions with slightly raised rims and directional creases.
seeds=rng.random(mask.shape,dtype='f')
pits=(seeds>.94).astype('f')*(.35+.65*rng.random(mask.shape,dtype='f'))
pores=blur(pits,1.3)*2.1-blur(pits,.53)*3.3
creases=np.maximum(0,noise((1.1,3))-.88)
height=(pores+.074*noise(.57)-.14*creases+.075*noise(2.4))*mask
if portrait:
    # Preserve the larger creases under the high frequency pore field.
    fine=np.maximum(0,noise((1.2,6))-.85)
    grooves=blur(fine,1.8)-fine
    height=(.72*height+mask*(.19*grooves+.085*noise(4.2)))
dy,dx=np.gradient(height)
normal=np.stack((-dx,dy,np.ones_like(dy)),axis=2)
normal/=np.linalg.norm(normal,axis=2,keepdims=True)
Image.fromarray(((normal+1)*127.5).astype('uint8')).save(out/f'skin_normal{suffix}.jpg',quality=95,subsampling=0)
rough=np.clip(.92-.39*spec+.045*noise(3)+.032*noise(12)-.10*pores,0,1)
Image.fromarray((rough*255).astype('uint8')).save(out/f'skin_rough{suffix}.jpg',quality=91)
