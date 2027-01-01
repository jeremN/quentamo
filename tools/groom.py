"""Trace texture-aligned guides and bind each point to the moving hair surface."""
import gzip
import json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

out = Path('public')
db = json.load(gzip.open(out/'mesh.gz'))
rng = np.random.default_rng(413)
for name in ['short04','short02','afro01','bob01','ponytail01','braid01']:
    part = db['parts'][name]
    im = np.asarray(Image.open(out/part['tex']).convert('RGBA'),float)
    h,w,_ = im.shape
    uv = np.array(part['uv']).reshape(-1,2)*[w-1,1-h]+[0,h-1]
    triangles = np.array(part['idx']).reshape(-1,3)
    basis = uv[triangles]
    # The minor eigenvector of the local image structure tensor follows the lock.
    gray = im[:,:,:3].mean(2)
    dy,dx = np.gradient(gaussian_filter(gray,.75))
    angle = .5*np.arctan2(gaussian_filter(2*dx*dy,4), gaussian_filter(dx*dx-dy*dy,4)) + np.pi/2
    directions = np.stack([np.cos(angle),np.sin(angle)],2)
    ids = np.full((h,w),-1)
    mat = np.stack([basis[:,1]-basis[:,0],basis[:,2]-basis[:,0]],2)
    valid = abs(np.linalg.det(mat))>.001
    inv = np.zeros_like(mat)
    inv[valid]=np.linalg.inv(mat[valid])
    for i in np.flatnonzero(valid):
        x0,y0=np.maximum(0,np.floor(basis[i].min(0)).astype(int))
        x1,y1=np.minimum([w,h],np.ceil(basis[i].max(0)).astype(int)+1)
        if x1<=x0 or y1<=y0:continue
        y,x=np.mgrid[y0:y1,x0:x1]
        a,b=((np.stack([x,y],2)-basis[i,0])@inv[i].T).transpose(2,0,1)
        ids[y0:y1,x0:x1][(a>=0)&(b>=0)&(a+b<=1)]=i
    seeds=np.argwhere((ids>=0)&(im[:,:,3]>165))
    root=seeds[rng.integers(len(seeds),size=21000)][:,::-1].astype(float)
    step=rng.uniform(3,10,len(root))[:,None]
    mask=np.ones(len(root),bool)
    def trace(sign):
        xy=root.copy()
        prev=directions[xy[:,1].astype(int),xy[:,0].astype(int)]*sign
        result=[]
        for _ in range(5):
            x,y=xy.round().astype(int).T
            x=x.clip(0,w-1);y=y.clip(0,h-1)
            t=ids[y,x]
            mask[:]&=(t>=0)&(im[y,x,3]>76)
            ab=np.einsum('ijk,ik->ij',inv[t],np.column_stack([x,y])-basis[t,0])
            result.append(np.column_stack([t,(ab*255).round()]))
            d=directions[y,x]
            d[(prev*d).sum(1)<0]*=-1
            prev=prev*.55+d*.45
            xy+=step*prev
        return result
    paths=np.stack(trace(-1)[:0:-1]+trace(1),axis=1)
    paths=paths[mask][:4500].astype('<u2')
    assert len(paths)>1200
    (out/(name+'.guides.gz')).write_bytes(gzip.compress(paths.tobytes(),mtime=0))
    print(name,len(paths),flush=True)
