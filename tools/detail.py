"""Pack hm08 expression offsets and estimate soft cavity occlusion on the base cage."""
from pathlib import Path
import gzip, json, sys
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
from PIL import Image

root=Path(sys.argv[1])/'targets/expression/units'
out=Path('public')
db=json.load(gzip.open(out/'mesh.gz'))
expressions={
    'blinkLeft':'eye-left-closure','blinkRight':'eye-right-closure',
    'smile':'mouth-corner-puller','frown':'mouth-depression-retraction',
    'pucker':'mouth-pursing','jawOpen':'mouth-open',
    'browsUp':'eyebrows-*-up','browsDown':'eyebrows-*-down',
    'squint':'eye-*-slit','wide':'eye-*-opened-up',
    'sneer':'nose-*-elevation','lipPress':'mouth-compression',
}
faces={}
for variant in ['caucasian','asian','african']:
    faces[variant]={}
    for key,name in expressions.items():
        rows=[]
        for side in ['left','right'] if '*' in name else ['']:
            rows.extend(np.loadtxt(root/variant/(name.replace('*',side)+'.target')).tolist())
        faces[variant][key]=rows

skin=db['parts']['skin']
v=np.frombuffer(gzip.open(out/'shapes.gz').read(),'<f4').reshape(-1,db['count'],3)[0]
src=np.array(skin['src'])
tri=src[np.array(skin['idx']).reshape(-1,3)]
a,b,c=v[tri].transpose(1,0,2)
area=np.cross(b-a,c-a)
n=np.zeros_like(v)
for col in tri.T: np.add.at(n,col,area)
n/=np.maximum(1e-8,np.linalg.norm(n,axis=1,keepdims=True))
ids=np.unique(src)
x=v[ids]
d,ix=cKDTree(x).query(x,64)
offset=x[ix[:,1:]]-x[:,None]
projection=(offset*n[ids,None]).sum(2)/np.maximum(d[:,1:],1.e-6)
cavity=np.maximum(0,projection-.045)*np.exp(-d[:,1:]*6)
ao=np.ones(len(v))
ao[ids]=np.clip(1-2.8*cavity.mean(1),.38,1)
with gzip.open(out/'face.gz','wt') as f:json.dump(dict(faces=faces,ao=ao[src].round(3).tolist()),f,separators=(',',':'))
# Repeatable band-limited microrelief for the existing skin UV layout.
rng=np.random.default_rng(42)
z=rng.standard_normal((1024,1024))
z=gaussian_filter(z,.55,mode='wrap')+gaussian_filter(z,2,mode='wrap')*1.6
dy,dx=np.gradient(z)
normal=np.stack((-dx,dy,np.ones_like(z)),axis=2)
normal/=np.linalg.norm(normal,axis=2,keepdims=True)
Image.fromarray(((normal+1)*127.5).astype('uint8')).save(out/'skin_normal.jpg',quality=94,subsampling=0)
