"""Cuts a large four-view car sheet on magenta into one atlas and one mask (R paint, G glass, B lamps), and prints the
outlines for src/render/carSheets.js. Usage: cut-carsheet.py <sheet> <name> <out dir>   (needs opencv, numpy)

The sheet: side view (nose left) over top view (nose left), front view over rear view, blue paint. Everything below is in
sheet pixels. The older, smaller sheets on grey use cut-car.py. The paint is stored as grey: 1 = plain paint, darker in
gaps and creases; the game puts the chosen colour on it."""
import sys, cv2, numpy as np

CARS = {
    'coupe': {
        # Must match `box` in carSheets.js: [x0, x1, y0, y1]
        'box': {'side': (160, 3675, 330, 1415), 'top': (160, 3675, 1557, 2925), 'front': (3796, 5276, 390, 1391), 'rear': (3796, 5276, 1790, 2780)},
        'middle': 4536, 'centre': 2222,
        # Parts that are modelled apart, or hide the body: boxes or outlines that are painted over.
        'cut': {'side': [(1490, 605, 1690, 712), [(3268, 1231), (3460, 1192), (3582, 1156), (3600, 1090), (3680, 1090), (3680, 1420), (3268, 1420)]], 'front': [(3700, 560, 3965, 700), (5107, 560, 5400, 700), (3700, 880, 3860, 1400), (5212, 880, 5400, 1400)],
                'rear': [(3700, 1960, 3952, 2075), (5120, 1960, 5400, 2075), (3700, 2330, 3864, 2800), (5208, 2330, 5400, 2800)],
                'top': [(1470, 1500, 1700, 1612), (1470, 2872, 1700, 2960), (580, 2838, 1185, 2960), (2610, 2838, 3100, 2960)]},
        'frame': {'side': [[(1430, 706), (1592, 580), (1700, 515), (1700, 700)]]},  # window frame behind the mirror
        'glass': {
            'side': [[(1445, 696), (1600, 577), (1750, 476), (1850, 437), (1960, 416), (2150, 405), (2348, 418), (2326, 662), (2000, 676), (1670, 690)],
                     [(2372, 425), (2450, 435), (2560, 475), (2680, 530), (2740, 575), (2738, 605), (2690, 640), (2560, 648), (2350, 656)],
                     [(1318, 655), (1368, 690), (1792, 407), (1768, 396)], [(2632, 395), (2650, 414), (3110, 624), (3178, 611), (3050, 557)]],
            'top': [[(1365, 1712), (1775, 1828), (1793, 1870), (1772, 2100), (1765, 2240), (1772, 2400), (1790, 2530), (1770, 2570), (1370, 2712), (1290, 2560), (1262, 2400), (1250, 2240), (1258, 2060), (1290, 1880)],
                    [(2618, 1860), (2640, 1838), (2960, 1762), (3020, 1775), (3090, 1850), (3150, 2000), (3172, 2230), (3155, 2420), (3110, 2560), (3040, 2670), (2975, 2688), (2650, 2580), (2620, 2545), (2640, 2300), (2640, 2080)]],
        },
        'lamp': {
            'front': [[(3905, 878), (3935, 840), (3990, 838), (4060, 868), (4230, 887), (4284, 945), (4270, 950), (3945, 945), (3915, 915)]],
            'rear': [[(3910, 2238), (3920, 2162), (3950, 2137), (4200, 2137), (4262, 2152), (4312, 2222), (4310, 2238)]],
            'side': [[(268, 942), (280, 897), (330, 866), (440, 853), (500, 870), (515, 886), (470, 925), (420, 943), (280, 947)], [(3437, 716), (3460, 701), (3550, 706), (3570, 730), (3576, 830), (3480, 832), (3447, 780)]],
        },
        # Columns of the side view where wipers stand above the body or wheels below it, and columns of the top view with wheels or mirrors.
        'skip': {'top': [(1202, 1345), (3040, 3180)], 'low': [(600, 1200), (2598, 3200)], 'wide': [(590, 1190), (1470, 1700), (2610, 3100)]},
        'tail': [(3200, 1238), (3480, 1206), (3590, 1184), (3611, 1110), (3628, 985)],  # lower edge behind the wheel, without the exhaust
    },
}
SCALE = 2
SIZE = {'side': (1280, 395), 'top': (1280, 498), 'front': (640, 433), 'rear': (640, 428)}
PLACE = {'side': (0, 0), 'top': (0, 400), 'front': (0, 904), 'rear': (640, 904)}
TONE = .2  # brightness of plain paint in the atlas, linear; `tone` in carSheets.js

car = CARS[sys.argv[2]]
im = cv2.imread(sys.argv[1]).astype(np.float32)
B, G, R = im[..., 0], im[..., 1], im[..., 2]
magenta = np.minimum(B, R) - G
solid = (magenta < 110).astype(np.uint8)

def filled(box):
    """Outline of the view in the box, without holes."""
    x0, x1, y0, y1 = box
    n, lab, st, _ = cv2.connectedComponentsWithStats(solid[y0:y1, x0:x1])
    one = (lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
    cs, _ = cv2.findContours(one, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    out = np.zeros(im.shape[:2], np.uint8); cv2.drawContours(out[y0:y1, x0:x1], cs, -1, 1, -1)
    return out

def shapes(polygons, name):
    m = np.zeros(im.shape[:2], np.uint8)
    for p in polygons:
        p = np.int32(p)
        cv2.fillPoly(m, [p], 1, cv2.LINE_8)
        if name in ('front', 'rear'): cv2.fillPoly(m, [np.int32([(2 * car['middle'] - x, y) for x, y in p])], 1)
    return m

color = np.zeros((1344 * SCALE, 1280 * SCALE, 3), np.float32)
mask = np.zeros_like(color)
outline = {}
for name, box in car['box'].items():
    x0, x1, y0, y1 = box
    body = outline[name] = filled((x0 - 30, x1 + 30, y0 - 60, y1 + 30))
    keep = body.copy()
    for part in car['cut'].get(name, []):
        if isinstance(part, list): cv2.fillPoly(keep, [np.int32(part)], 0)
        else: keep[part[1]:part[3], part[0]:part[2]] = 0
    keep = cv2.erode(keep, np.ones((3, 3), np.uint8), iterations=5)
    part_ = np.s_[y0:y1, x0:x1]
    v, k = im[part_].copy(), keep[part_]
    glass, lamp = shapes(car['glass'].get(name, []), name)[part_], shapes(car['lamp'].get(name, []), name)[part_]
    # Magenta light on the edges.
    spill = np.clip(np.minimum(v[..., 0], v[..., 2]) - v[..., 1] * 1.05, 0, None) * (glass == 0) * (v[..., 0] < v[..., 2] * 1.35)
    v[..., 0] -= spill; v[..., 2] -= spill
    top = v.max(2)
    # Paint is whatever leans blue; bright reflections on it are paler but still count.
    need = np.interp(top, [70, 170], [.2, .05]).astype(np.float32)
    paint = np.clip(((v[..., 0] - v[..., 2]) / np.maximum(top, 26) - need) / .14, 0, 1) * np.clip((top - 22) / 16, 0, 1)
    paint *= 1 - .999 * (glass * (paint < .9))
    glass, lamp = glass * (paint < .5), lamp * (paint < .5)
    paint = cv2.morphologyEx(paint.astype(np.float32), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    # Outside the car, and where something was cut away, repeat the nearest pixel of the body.
    _, idx = cv2.distanceTransformWithLabels(1 - k, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(k); lut = np.zeros((idx.max() + 1, 2), np.int32); lut[idx[ys, xs]] = np.stack([ys, xs], 1)
    ny, nx = lut[idx][..., 0], lut[idx][..., 1]
    v, paint, lamp = v[ny, nx], paint[ny, nx] * (lamp == 0), lamp * k
    glassy = np.where(k > 0, glass, glass[ny, nx])
    # What the mirror hid: the window frame, and the glass in it.
    behind = shapes(car['frame'].get(name, []), 'plain')[part_] * (1 - k)
    v[behind > 0], paint[behind > 0] = 12, 0
    glassy = np.maximum(glassy, behind * shapes(car['glass'].get(name, []), name)[part_])
    # Paint: keep gaps, creases and a little of the soft light, drop the rest of the studio.
    light = ((v / 255) ** 2.2) @ np.array([.2, .5, .3], np.float32)
    w = paint * (light > .03) + 1e-4
    wide = cv2.GaussianBlur(light * w, (0, 0), 70) / cv2.GaussianBlur(w, (0, 0), 70)
    level = np.median(light[paint > .9])
    rel = np.clip(light / wide, 0, 1.45) * np.clip(wide / level, .4, 2) ** .4
    grey = np.clip(rel * TONE, 0, 1) ** (1 / 2.2) * 255
    v = v * (1 - paint[..., None]) + grey[..., None] * paint[..., None]
    (w_, h_), (px, py) = SIZE[name], PLACE[name]
    size = (w_ * SCALE, h_ * SCALE)
    small = cv2.resize(v, size, interpolation=cv2.INTER_AREA)
    small = cv2.addWeighted(small, 1.3, cv2.GaussianBlur(small, (0, 0), 1.2), -.3, 0)
    m = cv2.resize(np.dstack([lamp, glassy, paint]).astype(np.float32), size, interpolation=cv2.INTER_AREA) * 255
    at = np.s_[py * SCALE:py * SCALE + size[1], px * SCALE:px * SCALE + size[0]]
    color[at], mask[at] = small, m

out = f'{sys.argv[3]}/car-{sys.argv[2]}'
cv2.imwrite(out + '.webp', np.clip(color, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86])
half = cv2.resize(mask, (1280, 1344), interpolation=cv2.INTER_AREA)
# The mask must stay exact: lossy chroma would leak lamp light into the paint. Above 100 is lossless.
cv2.imwrite(out + '-mask.webp', (np.clip(half, 0, 255).astype(np.uint8) // 17) * 17, [cv2.IMWRITE_WEBP_QUALITY, 101])

# Outlines, thinned to the points that matter.
def thin(points, slack):
    points = [p for i, p in enumerate(points) if i == 0 or p[0] > points[i - 1][0]]
    return [[int(round(a)), int(round(b))] for a, b in cv2.approxPolyDP(np.float32(points)[:, None], slack, False)[:, 0]]
free = lambda x, ranges: not any(a <= x <= b for a, b in ranges)
side, plan, skip = outline['side'], outline['top'], car['skip']
xs = np.nonzero(side.any(0))[0]
first = lambda c: np.nonzero(c)[0][0]
last = lambda c: np.nonzero(c)[0][-1]
print('top:', thin([(x, first(side[:, x])) for x in xs if free(x, skip['top'])], 2.2))
print('low:', thin([(x, last(side[:, x])) for x in xs if free(x, skip['low']) and x < car['tail'][0][0]] + car['tail'], 2.5))
px = np.nonzero(plan.any(0))[0]
print('wide:', thin([(x, (last(plan[:, x]) - first(plan[:, x])) / 2) for x in px if free(x, skip['wide'])], 2.2))
print('length', xs[0], xs[-1], 'plan', px[0], px[-1])
