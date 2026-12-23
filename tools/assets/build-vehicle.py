"""Builds assets/<name>.json and .webp from a four-view sheet. The body is what the outlines from the side, the
top and the front have in common; load bed or decks are then hollowed out, and the photos are projected back.
The method comes from Dark Frontier's tools/build_models.py. Model space: +Z forward, +Y up, metres.
Needs numpy, scipy, scikit-image, fast-simplification, opencv. Usage: build-vehicle.py <keitruck|boat|trawler> <sheet> <out dir>"""
import base64, json, sys
import cv2, numpy as np, fast_simplification
from scipy import ndimage as nd
from skimage.measure import marching_cubes

# Boxes are x0, y0, x1, y1 on the sheet. `nose` is -1 when it points left. A hollow runs between two columns of
# the side view, from the top down to a row; `wall` is what stays standing beside it. `cut` removes outline bits.
VEHICLES = {
    'keitruck': dict(side=(183, 44, 839, 343), top=(183, 382, 842, 644), front=(156, 700, 419, 998), rear=(603, 700, 872, 998), nose=-1,
                     hollows=[(459, 829, 196)], wall=9, length=3.6, triangles=5200, cut=dict(side=[(443, 0, 456, 122)], front=[(0, 0, 157, 1024), (419, 0, 1024, 1024)])),
    'trawler': dict(side=(91, 152, 916, 353), top=(91, 401, 908, 636), front=(200, 780, 446, 1001), rear=(576, 780, 822, 1001), nose=-1,
                    hollows=[(215, 312, 236), (556, 900, 250)], wall=17, length=11.5, triangles=6200, cut=dict(side=[(0, 0, 382, 206), (566, 0, 1024, 222), (380, 0, 566, 156)], front=[(0, 0, 262, 846), (380, 0, 1024, 846), (262, 0, 380, 784)])),
    'boat': dict(side=(127, 114, 903, 334), top=(150, 399, 880, 625), front=(162, 766, 404, 996), rear=(603, 766, 857, 996), nose=1,
                 hollows=[(160, 390, 240), (652, 752, 230)], wall=17, length=9.6, triangles=5600, cut=dict(side=[(0, 0, 360, 190), (640, 0, 1024, 184)], front=[(0, 0, 212, 848), (356, 0, 1024, 848)])),
}
V = VEHICLES[sys.argv[1]]
SIDE, TOP, FRONT, REAR, nose = V['side'], V['top'], V['front'], V['rear'], V['nose']

im = cv2.imread(sys.argv[2])[..., ::-1].astype(np.float32)
key = np.minimum(im[..., 0], im[..., 2]) - im[..., 1]
back = nd.binary_closing(key > 60, iterations=1)
lab, count = nd.label(back); sizes = nd.sum(back, lab, range(1, count + 1))
outside = np.isin(lab, [k + 1 for k in range(count) if sizes[k] > 20000 or k + 1 == lab[2, 2]])
mask = ~outside
# The backdrop shines through the windows: that becomes dark glass.
glass = back & mask
im = np.where(cv2.GaussianBlur((key > 14).astype(np.float32) * mask, (0, 0), 1)[..., None] > .25, im.mean(2, keepdims=True) * np.array([.24, .28, .31]), im)
solid = nd.binary_erosion(mask & ~nd.binary_dilation(outside, iterations=2))
near = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True)
sheet = np.where(solid[..., None], im, im[near[0], near[1]])

def field(b, cuts=()):
    m = np.zeros(mask.shape, bool); m[b[1] - 4:b[3] + 5, b[0] - 4:b[2] + 5] = True; m &= mask
    for x0, y0, x1, y1 in cuts: m[y0:y1, x0:x1] = False
    m = nd.binary_fill_holes(nd.binary_opening(m, iterations=2))
    return nd.gaussian_filter((nd.distance_transform_edt(m) - nd.distance_transform_edt(~m)).astype(np.float32), 1)
S_, T_, F_ = field(SIDE, V['cut'].get('side', ())), field(TOP), field(FRONT, V['cut'].get('front', ()))
cz, cy = (SIDE[0] + SIDE[2]) / 2, (SIDE[1] + SIDE[3]) / 2
kt = (TOP[2] - TOP[0]) / (SIDE[2] - SIDE[0])          # the views need not have exactly the same scale
half = (TOP[3] - TOP[1]) / 2 / kt
ty, fx, rx = (TOP[1] + TOP[3]) / 2, (FRONT[0] + FRONT[2]) / 2, (REAR[0] + REAR[2]) / 2
fy = lambda y: FRONT[1] + (cy - y - SIDE[1]) * (FRONT[3] - FRONT[1]) / (SIDE[3] - SIDE[1])
kx = (FRONT[2] - FRONT[0]) / 2 / half
tz = (TOP[0] + TOP[2]) / 2
views = {'side': lambda p: (cz + nose * p[..., 2], cy - p[..., 1]), 'top': lambda p: (tz + nose * p[..., 2] * kt, ty - p[..., 0] * kt),
         'front': lambda p: (fx + p[..., 0] * kx, fy(p[..., 1])), 'rear': lambda p: (rx - p[..., 0] * kx, fy(p[..., 1]))}
at = lambda f, xy: nd.map_coordinates(f, [xy[1], xy[0]], order=1, mode='nearest')
step = 2.2
axes = [np.arange(-h - 6, h + 6, step) for h in (half, (SIDE[3] - SIDE[1]) / 2, (SIDE[2] - SIDE[0]) / 2)]
p = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
d = np.minimum(np.minimum(at(S_, views['side'](p)), at(T_, views['top'](p))), at(F_, views['front'](p)))
x, y, z = p[..., 0], cy - p[..., 1], cz + nose * p[..., 2]
for z0, z1, floor in V['hollows']:
    # The walls follow the outline seen from above.
    room = np.minimum(at(T_, views['top'](p)) - V['wall'], half - np.abs(x))
    d = np.minimum(d, -np.minimum(np.minimum(z - z0, z1 - z), np.minimum(room, floor - y)))
lab, n = nd.label(d > 0); size = np.bincount(lab.ravel()); size[0] = 0
d = np.pad(np.where((lab > 0) & (lab != size.argmax()), -.5, d), 1, constant_values=-step)
v, t, _, _ = marching_cubes(d, 0); v = (v - 1) * step + [a[0] for a in axes]
a, b, c = (v[t[:, k]] for k in range(3))
if np.einsum('ij,ij->i', a, np.cross(b, c)).sum() < 0: t = t[:, ::-1]
v, t = fast_simplification.simplify(v.astype(np.float32), t.astype(np.int32), target_count=V['triangles'], agg=8)
a, b, c = (v[t[:, k]] for k in range(3)); n = np.cross(b - a, c - a); area = np.linalg.norm(n, axis=1); keep = area > 1e-4
t, n, area = t[keep], n[keep], area[keep]; unit = n / area[:, None]
mid = v[t].mean(1); column, row = cz + nose * mid[:, 2], cy - mid[:, 1]
score = np.stack([np.abs(unit[:, 0]) * 1.1, unit[:, 1], unit[:, 2], -unit[:, 2], -unit[:, 1] * .5], 1)
name = np.array(['side', 'top', 'front', 'rear', 'side'])[score.argmax(1)]
for z0, z1, floor in V['hollows']:                                                   # inner walls that face along the vehicle
    name[(column > z0 - 6) & (column < z1 + 6) & (row < floor + 4) & (np.abs(unit[:, 2]) > .5)] = 'rear'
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
pos = np.array(pos) * V['length'] / (SIDE[2] - SIDE[0]); reach = np.abs(pos).max() * 1.0001
b64 = lambda q: base64.b64encode(q.tobytes()).decode()
json.dump({'scale': float(reach / 32767), 'p': b64((pos / reach * 32767).astype('<i2')), 'n': b64((np.array(nor) * 127).astype('i1')),
           'u': b64((np.clip(uv, 0, 1) * 65535).astype('<u2')), 'i': b64(np.array(index).astype('<u2'))}, open(sys.argv[3] + '/' + sys.argv[1] + '.json', 'w'), separators=(',', ':'))
cv2.imwrite(sys.argv[3] + '/' + sys.argv[1] + '.webp', np.clip(sheet[..., ::-1], 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 82])
print('vertices', len(pos), 'triangles', len(index) // 3, 'size', np.ptp(pos, axis=0).round(2))
