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
    'gt': {
        'enlarge': 2,  # the sheet is 2720 wide; measured at twice its size
        'box': {'side': (240, 3160, 1868, 2769), 'top': (240, 3160, 290, 1524), 'front': (3500, 5068, 340, 1400), 'rear': (3500, 5068, 1720, 2769)},
        'middle': 4284, 'centre': 907,
        'cut': {'side': [(1225, 2060, 1365, 2212)], 'top': [(1290, 230, 1440, 323), (1290, 1496, 1440, 1570)],
                'front': [(3400, 570, 3700, 712), (4868, 570, 5150, 712), (3400, 930, 3561, 1420), (5007, 930, 5150, 1420), (3400, 1318, 3770, 1420), (4798, 1318, 5150, 1420)],
                'rear': [(3400, 1950, 3758, 2052), (4810, 1950, 5150, 2052), (3400, 2370, 3558, 2800), (5010, 2370, 5150, 2800)]},
        'frame': {'side': [[(1180, 2152), (1290, 2062), (1370, 2005), (1370, 2148)]]},
        'glass': {
            'side': [[(1210, 2148), (1290, 2075), (1400, 1995), (1500, 1955), (1620, 1938), (1800, 1938), (1970, 1955), (1950, 2122), (1360, 2140)],
                     [(1992, 1962), (2108, 1992), (2080, 2120), (1962, 2125)], [(1000, 2135), (1110, 2152), (1430, 1935), (1400, 1915)]],
            'top': [[(1178, 434), (1487, 526), (1500, 557), (1451, 757), (1442, 957), (1469, 1139), (1496, 1221), (1187, 1354), (1078, 1266), (1005, 1103), (978, 866), (1024, 648)],
                    [(2196, 566), (2624, 566), (2733, 648), (2793, 830), (2793, 957), (2742, 1121), (2660, 1203), (2196, 1212)]],
        },
        'lamp': {
            'front': [[(3616, 885), (3649, 879), (3873, 942), (3906, 1002), (3767, 981), (3696, 989), (3620, 975)]],
            'rear': [[(3620, 2156), (3802, 2129), (4285, 2124), (4285, 2173), (3961, 2176), (3861, 2217), (3623, 2217)]],
            'side': [[(339, 2366), (370, 2324), (539, 2301), (512, 2377), (428, 2379)], [(2958, 2208), (3031, 2179), (3066, 2248), (2995, 2268)]],
        },
        'skip': {'top': [(900, 1015)], 'low': [(598, 1130), (2398, 2950)], 'wide': [(1280, 1450)]},
        'tail': [(2952, 2638), (2989, 2624), (3060, 2580), (3084, 2549), (3108, 2503), (3118, 2420)],
    },
    'hatch': {'enlarge': 2,
     'box': {'side': (260, 3530, 250, 1450), 'top': (260, 3530, 1610, 2890), 'front': (3740, 5172, 400, 1370), 'rear': (3740, 5172, 1760, 2730)},
     'middle': 4456,
     'centre': 2250,
     'cut': {'side': [(1447, 576, 1544, 690), [(3180, 1217), (3372, 1187), (3388, 1150), (3560, 1150), (3560, 1320), (3180, 1320)]],
             'front': [(5012, 560, 5200, 690), (3700, 1292, 5200, 1460)],
             'rear': [(3700, 1975, 3864, 2076), (5044, 1975, 5200, 2076), (3700, 2648, 5200, 2900)],
             'top': [(1430, 2845, 1575, 2960)]},
     'frame': {'side': [[(1415, 687), (1533, 545), (1669, 409), (1669, 684)]]},
     'glass': {'side': [[(1515, 676), (1533, 545), (1760, 360), (1787, 349), (2260, 349), (2269, 364), (2236, 669)],
                        [(2375, 355), (2796, 355), (2833, 367), (3024, 627), (2996, 651), (2387, 655)],
                        [(1251, 651), (1333, 655), (1705, 336), (1678, 327)]],
               'top': [[(1335, 1770), (1689, 1875), (1689, 2112), (1679, 2323), (1696, 2572), (1309, 2724), (1246, 2534), (1221, 2249), (1246, 1943)],
                       [(2946, 1890), (3299, 1827), (3326, 2006), (3347, 2239), (3337, 2492), (3299, 2665), (2946, 2545), (2931, 2217)],
                       [(1841, 1947), (2171, 1947), (2171, 2513), (1841, 2513)]]},
     'lamp': {'front': [[(3807, 1049), (4045, 1049), (4045, 1098), (3813, 1098)]],
              'rear': [[(3824, 2213), (4176, 2213), (4176, 2345), (3809, 2345)]],
              'side': [[(305, 1036), (356, 1036), (356, 1078), (309, 1078)], [(3360, 775), (3418, 771), (3425, 898), (3360, 898)]]},
     'skip': {'top': [(1190, 1300)], 'low': [(530, 1210), (2620, 3179)], 'wide': [(1435, 1570)]},
     'tail': [(3180, 1215), (3372, 1184), (3387, 1145), (3484, 1082), (3490, 990)]},
    'hyper': {'enlarge': 2,
     'box': {'side': (170, 3390, 430, 1310), 'top': (170, 3390, 1500, 2914), 'front': (3590, 5270, 430, 1350), 'rear': (3590, 5270, 1800, 2660)},
     'middle': 4430,
     'centre': 2207,
     'cut': {'side': [],
             'front': [(3500, 1262, 3900, 1330), (4960, 1262, 5300, 1330)],
             'rear': [(3500, 2300, 3668, 2760), (5194, 2300, 5300, 2760), (3500, 2618, 3950, 2760), (4912, 2618, 5300, 2760)],
             'top': []},
     'frame': {},
     'glass': {'rear': [[(4209, 1893), (4431, 1893), (4431, 2075), (4302, 2075)]], 'side': [[(1369, 718), (1433, 676), (1560, 536), (1760, 513), (2078, 538), (2060, 651), (1942, 676), (1542, 715)],
                        [(2087, 545), (2160, 560), (2205, 611), (2060, 655)],
                        [(1000, 727), (1182, 729), (1551, 500), (1502, 476)]],
               'top': [[(1183, 1763), (1478, 1848), (1419, 2027), (1404, 2217), (1425, 2429), (1489, 2555), (1172, 2650), (1014, 2534), (898, 2323), (887, 2112), (993, 1901)],
                       [(2291, 1996), (2703, 2038), (2724, 2217), (2682, 2344), (2334, 2403), (2270, 2217)]]},
     'lamp': {'front': [[(3720, 784), (3749, 784), (3782, 856), (3818, 893), (4027, 962), (4022, 969), (3927, 965), (3755, 918), (3727, 880)]],
              'rear': [[(3749, 2153), (4431, 2153), (4431, 2178), (3749, 2178)]],
              'side': [[(302, 935), (396, 882), (575, 800), (451, 904), (333, 938)], [(3278, 755), (3327, 735), (3338, 745), (3284, 782)]]},
     'skip': {'top': [], 'low': [(590, 1160), (2560, 3109)], 'wide': []},
     'tail': [(3110, 1188), (3160, 1174), (3265, 1150), (3290, 1112), (3315, 1043), (3345, 960)]},
    'rally': {'enlarge': 2,
     'shadow': True,
     'box': {'side': (200, 3535, 300, 1460), 'top': (200, 3535, 1590, 2928), 'front': (3740, 5234, 440, 1430), 'rear': (3740, 5234, 1850, 2760)},
     'middle': 4487,
     'centre': 2259,
     'cut': {'side': [(1285, 607, 1428, 735), [(3170, 1242), (3330, 1222), (3430, 1182), (3452, 1145), (3570, 1145), (3570, 1400), (3170, 1400)]],
             'front': [(3700, 585, 3925, 700), (5049, 585, 5300, 700), (3700, 1060, 3792, 1470), (5182, 1060, 5300, 1470), (3700, 1308, 5300, 1470)],
             'rear': [(3700, 2012, 3935, 2095), (5037, 2012, 5300, 2095), (3700, 2440, 3797, 2900), (5175, 2440, 5300, 2900), (3700, 2690, 5300, 2900)],
             'top': [(1300, 1560, 1462, 1664), (1300, 2860, 1462, 2960)]},
     'frame': {'side': [[(1242, 731), (1415, 609), (1542, 500), (1542, 715)]]},
     'glass': {'side': [[(1396, 695), (1460, 609), (1615, 455), (1724, 404), (2078, 389), (2033, 687)],
                        [(2124, 385), (2527, 400), (2533, 665), (2091, 682)],
                        [(2553, 404), (2615, 455), (2678, 655), (2556, 665)],
                        [(1133, 704), (1200, 704), (1678, 391), (1651, 378)],
                        [(2678, 382), (2696, 378), (3069, 636), (3024, 642)]],
               'top': [[(1193, 1770), (1658, 1875), (1616, 2027), (1599, 2239), (1616, 2407), (1664, 2581), (1204, 2714), (1130, 2534), (1098, 2239), (1130, 1943)],
                       [(2650, 1901), (2967, 1820), (3041, 2006), (3077, 2239), (3052, 2471), (2973, 2686), (2650, 2560), (2686, 2386), (2699, 2217), (2686, 2048)]]},
     'lamp': {'front': [[(3900, 853), (4176, 853), (4187, 998), (3893, 998)]],
              'rear': [[(3882, 2167), (3967, 2167), (3998, 2404), (3853, 2404)]],
              'side': [[(295, 864), (316, 855), (316, 1000), (302, 1000)], [(3415, 749), (3444, 745), (3455, 953), (3411, 953)]]},
     'skip': {'top': [(735, 1040), (1066, 1150), (1730, 1930)], 'low': [(540, 1190), (2490, 3174)], 'wide': [(1160, 1255), (1285, 1465), (3035, 3115)]},
     'tail': [(3175, 1238), (3332, 1218), (3432, 1173), (3454, 1136), (3498, 1073), (3502, 982)]},
}
SCALE = 2
SIZE = {'side': (1280, 395), 'top': (1280, 498), 'front': (640, 433), 'rear': (640, 428)}
PLACE = {'side': (0, 0), 'top': (0, 400), 'front': (0, 904), 'rear': (640, 904)}
TONE = .2  # brightness of plain paint in the atlas, linear; `tone` in carSheets.js

car = CARS[sys.argv[2]]
im = cv2.imread(sys.argv[1])
if 'enlarge' in car: im = cv2.resize(im, None, fx=car['enlarge'], fy=car['enlarge'], interpolation=cv2.INTER_CUBIC)
im = im.astype(np.float32)
B, G, R = im[..., 0], im[..., 1], im[..., 2]
magenta = np.minimum(B, R) - G
solid = magenta < 110
if 'shadow' in car:  # shadow on the ground is dark magenta
    solid &= ~((magenta / np.maximum(im.max(2), 1) > .55) & (im.max(2) > 45))
solid = cv2.morphologyEx(solid.astype(np.uint8), cv2.MORPH_OPEN, np.ones((9, 9), np.uint8)) if 'shadow' in car else solid.astype(np.uint8)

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
reach = lambda x: xs[0] + (x - px[0]) * (xs[-1] - xs[0]) / (px[-1] - px[0])  # both views end at the same place
print('wide:', thin([(reach(x), (last(plan[:, x]) - first(plan[:, x])) / 2) for x in px if free(x, skip['wide'])], 2.2))
print('length', xs[0], xs[-1], 'plan', px[0], px[-1])
