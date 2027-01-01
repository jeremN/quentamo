"""Generate signed crease heights in the hm08 facial UV island (u runs down)."""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

size = 1024
# Island centreline v=.48317, lateral canthus u=.836 v=.525.
u = .746 + .2 * (np.arange(size) + .5) / size
v = .38317 + .2 * (size - np.arange(size) - .5) / size
x = (v[:, None] - .48317) * 1000
y = (.836 - u[None, :]) * 1000
rng = np.random.default_rng(132)
grain = gaussian_filter(rng.standard_normal((size, size)), 1.8)
def line(distance, width):
    d = distance / width
    return .22 * np.exp(-.22*d*d) - np.exp(-d*d)

brow = np.zeros_like(grain)
for i, (h, length, strength) in enumerate([(25,32,.57),(31,46,.86),(38,43,.76),(44,29,.46)]):
    path = h - .004*x*x + 1.4*np.sin(x*.15+i*.51) + .29*np.cos(.42*x+i)
    mask = np.exp(-(x/length)**6) * (.8+.2*np.sin(.29*x+2*i))
    brow += strength * mask * line(y-path+grain*.56, .57+.12*np.cos(x*.17+i))

fan = np.zeros_like(grain)
r = np.abs(x)-41
for i, slope in enumerate([-.91,-.51,-.14,.28]):
    path = slope*r - 1 + .26*np.sin(.69*r+i+np.sign(x)) + .005*r*r
    mask = np.exp(-((r-10-i*.65)/8)**4) * np.clip(r/6,0,1)
    fan += mask * line(y-path+grain*.48, .46+.009*r) * (.84 if i in (1,2) else .58)

# A broader bank of cheek tissue follows the groove from nostril to commissure.
t = (-y-44)/34
d = abs(x) - (15+17*t-5*t*t+.48*np.sin(6*t+np.sign(x)))
mask = np.exp(-((t-.53)/.54)**4)
smile = mask * (line(d+.32*grain,1.14) + .19*np.exp(-((d-2)/2.1)**2))
atlas = np.stack((brow,fan,smile),axis=-1)
atlas *= np.clip(1+.36*grain[:,:,None],.65,1.2)
pixels = np.clip(np.round(128+136*atlas),0,255).astype('uint8')
assert (pixels[[0,-1]]==128).all() and (pixels[:,[0,-1]]==128).all()
Image.fromarray(pixels).save(Path('public')/'expression-height.png', optimize=True)
