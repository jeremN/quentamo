from pathlib import Path
import numpy as np, json, gzip,sys
from PIL import Image
mh,assets=map(Path,sys.argv[1:])
out=Path('public')
rig=json.loads((mh/'rigs/default.mhskel').read_text())
names=list(rig['bones'])
bones=[[name,b['parent'],rig['joints'][b['head']],rig['joints'][b['tail']]] for name,b in rig['bones'].items()]
def obj(file,body=False):
    vs,uv,faces=[],[],[]
    active=True
    for line in file.read_text().splitlines():
        p=line.split()
        if not p:continue
        if p[0]=='g' and body:active=p[1]=='body'
        if p[0]=='v':vs.append(list(map(float,p[1:4])))
        if p[0]=='vt':uv.append(list(map(float,p[1:3])))
        if active and p[0]=='f':
            f=[tuple(int(k)-1 for k in x.split('/')[:2]) for x in p[1:]]
            for j in range(2,len(f)):faces.extend([f[0],f[j-1],f[j]])
    return np.array(vs),uv,faces
base,uv,faces=obj(mh/'3dobjs/base.obj',True)
weights=np.zeros((len(base),len(names)),np.float32)
for name,rows in json.loads((mh/'rigs/default_weights.mhw').read_text())['weights'].items():
    for v,w in rows: weights[v,names.index(name)]=w
layers={'base':base}
def delta(key):
    d=np.zeros_like(base)
    rows=np.loadtxt(mh/('targets/'+key+'.target'))
    if len(rows):d[rows[:,0].astype(int)]=rows[:,1:]
    return d
for s in ('female','male'):
    for age in ['young','old']:
        for g in ['african','asian','caucasian']:
            layers[s+age+g]=delta('macrodetails/'+g+'-'+s+'-'+age)
    for k in ['maxmuscle-averageweight','averagemuscle-maxweight','averagemuscle-minweight']:
        layers[s+k]=delta('macrodetails/universal-'+s+'-young-'+k)
for k in ['chin/chin-width','chin/chin-height','nose/nose-scale-horiz','nose/nose-scale-depth','mouth/mouth-scale-horiz','mouth/mouth-scale-vert','eyes/*-eye-scale','cheek/*-cheek-bones','cheek/*-cheek-volume','head/head-scale-horiz','head/head-scale-vert','torso/torso-vshape']:
    for sign in ['incr','decr']:
        layers[k.split('/')[-1].replace('*-','')+sign]=sum(delta(k.replace('*',side)+'-'+sign) for side in ('lr' if '*' in k else ['']))
for k in ['square','diamond','round','invertedtriangular']:layers[k]=delta('head/head-'+k)
for k in ['down','up']:layers[k]=delta('eyebrows/eyebrows-angle-'+k)
with gzip.open(out/'shapes.gz','wb') as f:f.write(np.array(list(layers.values()),'<f4').tobytes())
print(len(base),len(faces),len(names))
import re
parts={}
def tex(name,file,alpha=False,size=1536):
    im=Image.open(file).convert('RGBA' if alpha else 'RGB')
    im.thumbnail((size,size))
    path=name+('.png' if alpha else '.jpg')
    im.save(out/path,quality=94)
    return path
def part(key,folder=None):
    sc=[[0,0,1]]*3
    deleted=[]
    refs=[]
    texture=None
    if folder:
        d=assets/folder/key
        v,uvs,fs=obj(d/(key+'.obj'))
        lines=(d/(key+'.mhclo')).read_text().splitlines()
        for i,line in enumerate(lines):
            if line.startswith('verts '):break
            if line[1:7]=='_scale':sc['xyz'.index(line[0])]=list(map(float,line.split()[1:]))
        for line in lines[i+1:]:
            if len(refs)==len(v): break
            if not line.strip() or not line.strip()[0].isdigit():continue
            row=list(map(float,line.split()))
            if len(row)==1:row=[row[0]]*3+[1,0,0,0,0,0]
            refs.append(row)
        if 'delete_verts' in lines:
            for a,b in re.findall(r'(\d+)(?:\s*-\s*(\d+))?', ' '.join(lines[lines.index('delete_verts')+1:])):
                deleted.extend(range(int(a),int(b or a)+1))
        ref=np.array(refs)
        w=sum(weights[ref[:,j].astype(int)]*ref[:,j+3,None] for j in range(3))
        if folder in ['hair','eyebrows','eyelashes']:texture=tex(key,next(d.glob('*diffuse.png') if folder=='hair' else d.glob('*.png')),True,1024)
        if folder in ['clothes','tongue']:texture=tex(key,next(d.glob('*diffuse.png')))
        if folder=='teeth':texture=tex(key,d/'teeth.png')
    else:
        uvs,fs,w=uv,faces,weights
    links=list(dict.fromkeys(fs))
    ids={a:i for i,a in enumerate(links)}
    src=np.array([i for i,j in links])
    w=w[src].clip(0,1)
    if folder=='eyes':
        w[:]=0
        for sign,side in [(1,'L'),(-1,'R')]:w[v[src,0]*sign>0,names.index('eye.'+side)]=1
    w[w.sum(1)<0.001,names.index('head')]=1
    bi=np.argsort(-w)[:,:4]
    bw=np.take_along_axis(w,bi,1)
    bw/=bw.sum(1,keepdims=True)
    parts[key]=dict(tex=texture,src=src.tolist(),uv=[x for i,j in links for x in uvs[j]],idx=[ids[x] for x in fs],bi=bi.flatten().tolist(),bw=bw.astype(float).round(5).flatten().tolist(),ref=refs,scale=sc,hide=deleted)
    print(key,len(src),len(deleted))
part('skin')
for folder,keys in [('tongue',['tongue01']),('eyes',['high-poly']),('eyelashes',['eyelashes01']),('eyebrows',['eyebrow001','eyebrow005']),('teeth',['teeth_base']),('hair',['short02','short04','bob01','ponytail01','afro01','braid01']),('clothes',['male_casualsuit05','male_elegantsuit01','male_casualsuit01','male_casualsuit06','shoes01'])]:
    for k in keys:part(k,folder)
with gzip.open(out/'mesh.gz','wt') as f:json.dump(dict(parts=parts,bones=bones,layers=list(layers),count=len(base)),f,separators=(',',':'))
for k in ['brown','green','deepblue','grey']:tex(k,assets/('eyes/materials/'+k+'_eye.png'),True,512)
for i,k in enumerate(['young_caucasian_female','young_caucasian_male','young_african_female','young_african_male','young_asian_female','middleage_caucasian_male']):
    tex('skin'+str(i),next((assets/'skins'/k).glob('*.png')),False,2048)
for k in ['male_casualsuit01','male_casualsuit05','male_casualsuit06','shoes01']:
    tex(k+'_normal',assets/'clothes'/k/(k+'_normal.png'),False,1024)
