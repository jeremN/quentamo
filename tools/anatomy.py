"""Pack bilateral and central hm08 morphs into sparse millimetre offsets."""
import gzip
import json
from pathlib import Path
import sys
import numpy as np

root = Path(sys.argv[1]) / 'targets'
sources = {
    'clavicles': 'measure/measure-shoulder-dist',
    'armLength': 'measure/measure-upperarm-length',
    'forearm': 'measure/measure-lowerarm-length',
    'thighLength': 'measure/measure-upperleg-height',
    'shin': 'measure/measure-lowerleg-height',
    'neckLength': 'measure/measure-neck-height',
    'neckWidth': 'measure/measure-neck-circ',
    'hips': 'hip/hip-scale-horiz',
    'hands': 'armslegs/*-hand-scale',
    'feet': 'armslegs/*-foot-scale',
    'earSize': 'ears/*-ear-scale',
    'eyeSpacing': 'eyes/*-eye-trans',
    'canthus': 'eyes/*-eye-corner2',
    'nasalDorsum': 'nose/nose-hump',
    'nostrils': 'nose/nose-nostrils-width',
    'temple': 'forehead/forehead-temple',
    'projection': 'chin/chin-prognathism',
    'lid': 'eyes/*-eye-bag',
}
suffixes = {'eyeSpacing': ('in', 'out'), 'canthus': ('down', 'up')}
data = {}
for key, pattern in sources.items():
    for sign, suffix in zip('NP', suffixes.get(key, ('decr','incr'))):
        rows = []
        for side in ('lr' if '*' in pattern else ['']):
            file = root / (pattern.replace('*',side)+'-'+suffix+'.target')
            a = np.loadtxt(file)
            a[:,1:] *= 1000
            rows.extend(a.round().astype(int).tolist())
        data[key+sign] = rows
with open('public/anatomy.gz','wb') as out:
    out.write(gzip.compress(json.dumps(data,separators=(',',':')).encode(),mtime=0))
