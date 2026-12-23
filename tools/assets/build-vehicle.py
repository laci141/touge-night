"""Builds assets/keitruck.json and .webp from its four-view sheet. The body is what the outlines from the side,
the top and the front have in common; the load bed is then hollowed out, and the photos are projected back.
The method comes from Dark Frontier's tools/build_models.py. Model space: +Z forward, +Y up, metres.
Needs numpy, scipy, scikit-image, fast-simplification, opencv. Usage: build-vehicle.py raw/keitruck.jpg assets"""
import base64, json, sys
import cv2, numpy as np, fast_simplification
from scipy import ndimage as nd
from skimage.measure import marching_cubes

SIDE, TOP, FRONT, REAR = (183, 44, 839, 343), (183, 382, 842, 644), (156, 700, 419, 998), (603, 700, 872, 998)
BED = dict(cab=459, tail=829, floor=196, wall=9)     # side-view columns and floor row, board thickness, in pixels
LENGTH, TRIANGLES = 3.6, 5200

im = cv2.imread(sys.argv[1])[..., ::-1].astype(np.float32)
key = np.minimum(im[..., 0], im[..., 2]) - im[..., 1]
back = nd.binary_closing(key > 60, iterations=1)
lab, _ = nd.label(back); outside = lab == lab[2, 2]
mask = ~outside
# The backdrop shines through the windows: that becomes dark glass.
glass = back & mask
im = np.where(cv2.GaussianBlur((key > 14).astype(np.float32) * mask, (0, 0), 1)[..., None] > .25, im.mean(2, keepdims=True) * np.array([.24, .28, .31]), im)
solid = nd.binary_erosion(mask & ~nd.binary_dilation(outside, iterations=2))
near = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True)
sheet = np.where(solid[..., None], im, im[near[0], near[1]])

def field(b, cut=None):
    m = np.zeros(mask.shape, bool); m[b[1] - 4:b[3] + 5, b[0] - 4:b[2] + 5] = True; m &= mask
    if cut: cut(m)
    m = nd.binary_fill_holes(nd.binary_opening(m, iterations=2))
    return nd.gaussian_filter((nd.distance_transform_edt(m) - nd.distance_transform_edt(~m)).astype(np.float32), 1)
def slim(m): m[:, :157] = False; m[:, 419:] = False                 # no mirrors
def rack(m): m[:122, 443:456] = False; m[250:343, 415:636] &= np.arange(250, 343)[:, None] < 296
S_, T_, F_ = field(SIDE, rack), field(TOP), field(FRONT, slim)
cz, cy = (SIDE[0] + SIDE[2]) / 2, (SIDE[1] + SIDE[3]) / 2
half = (TOP[3] - TOP[1]) / 2
ty, fx, rx = (TOP[1] + TOP[3]) / 2, (FRONT[0] + FRONT[2]) / 2, (REAR[0] + REAR[2]) / 2
fy = lambda y: FRONT[1] + (cy - y - SIDE[1]) * (FRONT[3] - FRONT[1]) / (SIDE[3] - SIDE[1])
kx = (FRONT[2] - FRONT[0]) / 2 / half
views = {'side': lambda p: (cz - p[..., 2], cy - p[..., 1]), 'top': lambda p: (cz - p[..., 2], ty - p[..., 0]),
         'front': lambda p: (fx + p[..., 0] * kx, fy(p[..., 1])), 'rear': lambda p: (rx - p[..., 0] * kx, fy(p[..., 1]))}
at = lambda f, xy: nd.map_coordinates(f, [xy[1], xy[0]], order=1, mode='nearest')
step = 2.2
axes = [np.arange(-h - 6, h + 6, step) for h in (half, (SIDE[3] - SIDE[1]) / 2, (SIDE[2] - SIDE[0]) / 2)]
p = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
d = np.minimum(np.minimum(at(S_, views['side'](p)), at(T_, views['top'](p))), at(F_, views['front'](p)))
x, y, z = p[..., 0], cy - p[..., 1], cz - p[..., 2]
hollow = np.minimum(np.minimum(z - BED['cab'], BED['tail'] - z), np.minimum(half - BED['wall'] - np.abs(x), BED['floor'] - y))
d = np.minimum(d, -hollow)
lab, n = nd.label(d > 0); size = np.bincount(lab.ravel()); size[0] = 0
d = np.pad(np.where((lab > 0) & (lab != size.argmax()), -.5, d), 1, constant_values=-step)
v, t, _, _ = marching_cubes(d, 0); v = (v - 1) * step + [a[0] for a in axes]
a, b, c = (v[t[:, k]] for k in range(3))
if np.einsum('ij,ij->i', a, np.cross(b, c)).sum() < 0: t = t[:, ::-1]
v, t = fast_simplification.simplify(v.astype(np.float32), t.astype(np.int32), target_count=TRIANGLES, agg=8)
a, b, c = (v[t[:, k]] for k in range(3)); n = np.cross(b - a, c - a); area = np.linalg.norm(n, axis=1); keep = area > 1e-4
t, n, area = t[keep], n[keep], area[keep]; unit = n / area[:, None]
mid = v[t].mean(1); inbed = (cz - mid[:, 2] > BED['cab'] - 6) & (cz - mid[:, 2] < BED['tail'] + 4) & (cy - mid[:, 1] < BED['floor'] + 4)
score = np.stack([np.abs(unit[:, 0]) * 1.1, unit[:, 1], unit[:, 2], -unit[:, 2], -unit[:, 1] * .5], 1)
name = np.array(['side', 'top', 'front', 'rear', 'side'])[score.argmax(1)]
name[inbed & (unit[:, 2] < -.5) & (cz - mid[:, 2] < BED['cab'] + 8)] = 'rear'      # back of the cab
name[inbed & (unit[:, 2] > .5)] = 'rear'                                            # inside of the tailgate
ring = [[] for _ in v]
for f, tri in enumerate(t):
    for i in tri: ring[i].append(f)
pos, nor, uv, index, seen = [], [], [], [], {}
for f, tri in enumerate(t):
    for i in tri:
        g = [q for q in ring[i] if unit[q] @ unit[f] > .8]; m = (unit[g] * area[g][:, None]).sum(0); m /= np.linalg.norm(m) + 1e-9
        k = (int(i), name[f], *np.round(m * 12).astype(int))
        if k not in seen:
            seen[k] = len(pos); pos.append(v[i]); nor.append(m)
            q = views[name[f]](v[i]); uv.append((q[0] / 1024, 1 - q[1] / 1024))
        index.append(seen[k])
pos = np.array(pos) * LENGTH / (SIDE[2] - SIDE[0]); reach = np.abs(pos).max() * 1.0001
b64 = lambda q: base64.b64encode(q.tobytes()).decode()
json.dump({'scale': float(reach / 32767), 'p': b64((pos / reach * 32767).astype('<i2')), 'n': b64((np.array(nor) * 127).astype('i1')),
           'u': b64((np.clip(uv, 0, 1) * 65535).astype('<u2')), 'i': b64(np.array(index).astype('<u2'))}, open(sys.argv[2] + '/keitruck.json', 'w'), separators=(',', ':'))
cv2.imwrite(sys.argv[2] + '/keitruck.webp', np.clip(sheet[..., ::-1], 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 82])
print('vertices', len(pos), 'triangles', len(index) // 3, 'size', np.ptp(pos, axis=0).round(2))
