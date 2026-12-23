"""Cuts the roadside pictures: guardrail, petrol station, vending machines and torii.
Usage: cut-roadside.py <raw dir> <out dir>   (needs opencv, numpy)"""
import sys, cv2, numpy as np
RAW, OUT = sys.argv[1], sys.argv[2]

def load(name):
    """Colour without magenta, and how solid each pixel is."""
    im = cv2.imread(f'{RAW}/{name}.jpg').astype(np.float32)
    alpha = 1 - np.clip((np.minimum(im[..., 0], im[..., 2]) - im[..., 1] - 26) / 120, 0, 1)
    solid = alpha > .92
    _, near = cv2.distanceTransformWithLabels((~solid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    yy, xx = np.nonzero(solid); lut = np.zeros((near.max() + 1, 2), int); lut[near[yy, xx]] = np.stack([yy, xx], 1)
    full = im[lut[near][..., 0], lut[near][..., 1]]
    return np.where(solid[..., None], im, full), alpha

def save(name, im, size=None, quality=82):
    if size: im = cv2.resize(im, size, interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'{OUT}/{name}.webp', np.clip(im, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, quality]); print(name, im.shape)

# Guardrail: three fields between two seams repeat; the ends are blended into each other.
im, _ = load('guardrail')
rail = im[361:499, 455:1338].copy(); n = 26; k = np.linspace(0, 1, n)[None, :, None]
rail[:, -n:] = rail[:, -n:] * (1 - k) + im[361:499, 455 - n:455] * k
save('guardrail', rail, (1024, 160))

# Petrol station: the flat front; the renderer folds it over a building, a roof and two pumps.
im, _ = load('petrol')
x0, y0, x1, y1 = 290, 190, 1780, 640
save('petrol', im[y0:y1, x0:x1], (1490, 450))
glow = np.zeros(im.shape[:2], np.float32)
for a, b, c, d in [(1246, 306, 1488, 360), (1498, 306, 1700, 360), (1246, 374, 1488, 546), (1500, 374, 1596, 590), (1600, 374, 1700, 546)]: glow[b:d, a:c] = 1
for a, b, c, d in [(713, 417, 787, 449), (989, 416, 1062, 449)]: glow[b:d, a:c] = 1
warm = np.array([150, 205, 255], np.float32) / 255
save('petrol-glow', (cv2.GaussianBlur(glow, (0, 0), 1.5)[..., None] * (im * .75 + 60) * warm)[y0:y1, x0:x1], (745, 225))

# Vending machines: the red one on the left half, the white one on the right.
im, _ = load('vending')
boxes = [(93, 60, 790, 1546), (809, 60, 1508, 1546)]
fit = lambda a: np.hstack([cv2.resize(a[y0:y1, x0:x1], (480, 1024), interpolation=cv2.INTER_AREA) for x0, y0, x1, y1 in boxes])
save('vending', fit(im))
glow = np.zeros(im.shape[:2], np.float32)
for dx in (0, 720): glow[272:1172, 128 + dx:650 + dx] = 1; glow[112:194, 134 + dx:746 + dx] = .8; glow[484:600, 696 + dx:760 + dx] = .7
save('vending-glow', fit(im * cv2.GaussianBlur(glow, (0, 0), 2)[..., None]) * 1.05, (480, 512))

# Torii: wood and rope apart, because the rope hangs in front.
im, alpha = load('torii')
x0, y0, x1, y1 = 80, 180, 1520, 1430
wood = (im[..., 2] - im[..., 1] > 62).astype(np.uint8)
rope = (alpha > .5) & (cv2.dilate(wood, np.ones((3, 3), np.uint8)) == 0)
rope[:425] = False; rope[850:] = False; rope[:, :362] = False; rope[:, 1245:] = False
rope = cv2.morphologyEx(rope.astype(np.uint8), cv2.MORPH_OPEN, np.ones((6, 6), np.uint8))
count, lab, stats, _ = cv2.connectedComponentsWithStats(rope.astype(np.uint8), connectivity=8)
rope = np.isin(lab, [i for i in range(1, count) if stats[i, 4] > 900])
rope = cv2.morphologyEx(rope.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
# Where rope covered the beam the paint goes on.
paint = cv2.inpaint(np.clip(im, 0, 255).astype(np.uint8), cv2.dilate(rope, np.ones((9, 9), np.uint8)) * ((np.arange(im.shape[0])[:, None] < 560).astype(np.uint8)), 7, cv2.INPAINT_TELEA)
save('torii', paint[y0:y1, x0:x1].astype(np.float32), (1024, 889))
r = np.dstack([im, cv2.GaussianBlur(rope.astype(np.float32), (0, 0), .8) * 255])[425:850, 362:1245]
save('torii-rope', r, (883, 425), 86)
