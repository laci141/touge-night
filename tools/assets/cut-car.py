"""Cuts a four-view car sheet into one colour atlas and one mask atlas (R paint, G glass, B lamps).
Usage: cut-car.py <sheet> <coupe|gt> <out dir>. Needs numpy and opencv-python-headless.

Coordinates are in sheet pixels times `scale`; `shift` moves a view that was measured on its own crop.
The same boxes appear in src/render/carSheets.js, so change them in both places."""
import sys, cv2, numpy as np

CARS = {
    'coupe': {
        'scale': 1.927, 'shift': {'front': 0, 'rear': 0, 'side': 3.3, 'top': 3.3},
        'box': {'side': (195, 1475, 1150, 1545), 'top': (195, 1475, 1632, 2130), 'front': (505, 1160, 105, 548), 'rear': (505, 1160, 642, 1080)},
        'ground': {'side': (1538, 52), 'front': (540, 30), 'rear': (1072, 30)},
        'light': 138, 'shrink': {'side': 5}, 'blue': (.035, .06),
        'glass': {
            'side': [[(665, 1288), (700, 1255), (760, 1210), (800, 1194), (880, 1190), (978, 1190), (972, 1285), (700, 1292)], [(988, 1192), (1050, 1196), (1100, 1222), (1168, 1280), (1100, 1284), (980, 1284)]],
            'top': [[(585, 1880), (590, 1760), (612, 1690), (650, 1700), (765, 1742), (775, 1880), (765, 2010), (650, 2058), (612, 2066), (590, 2000)],
                    [(1090, 1880), (1088, 1745), (1110, 1730), (1212, 1695), (1262, 1760), (1282, 1880), (1262, 2000), (1212, 2050), (1110, 2025), (1088, 2010)],
                    [(715, 1672), (960, 1676), (1160, 1674), (1090, 1712), (960, 1716), (800, 1716)], [(715, 2088), (960, 2086), (1140, 2088), (1090, 2030), (960, 2024), (800, 2034)]],
        },
        'lamp': {
            'front': [[(553, 330), (640, 333), (722, 350), (722, 372), (640, 370), (556, 362)], [(1112, 330), (1024, 333), (944, 350), (944, 372), (1024, 370), (1110, 362)]],
            'rear': [[(556, 812), (725, 810), (725, 846), (560, 850)], [(942, 810), (1110, 812), (1106, 850), (942, 846)], [(776, 775), (888, 775), (888, 785), (776, 785)]],
            'side': [[(1396, 1318), (1426, 1310), (1434, 1340), (1396, 1342)], [(244, 1360), (262, 1352), (280, 1358), (276, 1382), (244, 1380)]],
        },
        'bare': {
            'front': [[(703, 415), (945, 415), (962, 488), (700, 488)], [(722, 345), (946, 345), (940, 374), (726, 374)]],
            'rear': [[(728, 804), (940, 804), (940, 852), (728, 852)]],
            'top': [[(558, 1730), (592, 1705), (588, 1880), (600, 2036), (572, 2010), (552, 1880)]],
        },
        'plate': {},
    },
    'gt': {
        'scale': 1, 'shift': {},
        'box': {'side': (80, 784, 602, 804), 'top': (80, 784, 846, 1101), 'front': (260, 604, 66, 296), 'rear': (260, 604, 336, 564)},
        'ground': {'side': (801, 22), 'front': (289, 16), 'rear': (557, 30)},
        'light': 160, 'shrink': {'side': 5}, 'blue': (.17, .09),
        'glass': {
            'side': [[(322, 676), (360, 645), (400, 624), (420, 621), (488, 620), (498, 655), (508, 662), (500, 668), (420, 672), (330, 677)], [(527, 622), (560, 630), (600, 644), (625, 654), (605, 658), (560, 657), (545, 652)]],
            'top': [[(262, 973), (266, 920), (278, 882), (305, 869), (392, 905), (386, 973), (392, 1040), (305, 1074), (278, 1064), (266, 1026)],
                    [(512, 973), (514, 900), (530, 877), (600, 884), (630, 912), (640, 973), (630, 1034), (600, 1060), (530, 1068), (514, 1045)],
                    [(345, 869), (495, 871), (488, 894), (400, 900)], [(375, 1077), (510, 1077), (492, 1038), (420, 1042)]],
        },
        'lamp': {
            'front': [[(291, 205), (346, 206), (345, 217), (293, 216)], [(519, 206), (574, 205), (572, 216), (520, 217)]],
            'rear': [[(286, 437), (299, 405), (318, 401), (323, 414), (540, 414), (546, 401), (563, 405), (578, 437)]],
            'side': [[(99, 722), (120, 722), (124, 732), (101, 732)], [(756, 656), (762, 656), (763, 690), (757, 692)]],
        },
        'bare': {'front': [[(362, 224), (502, 224), (502, 256), (362, 256)], [(292, 232), (348, 232), (348, 250), (292, 250)], [(516, 232), (572, 232), (572, 250), (516, 250)], [(272, 258), (592, 258), (592, 272), (272, 272)]],
                 'side': [[(84, 766), (167, 768), (167, 784), (84, 784)]]},
        'plate': {'front': (400, 464, 213, 244), 'rear': (400, 464, 472, 503)},
    },
}
SIZE = {'side': (1280, 395), 'top': (1280, 498), 'front': (640, 433), 'rear': (640, 428)}
PLACE = {'side': (0, 0), 'top': (0, 400), 'front': (0, 904), 'rear': (640, 904)}

car = CARS[sys.argv[2]]
im = cv2.imread(sys.argv[1])
color = np.zeros((1344, 1280, 3), np.uint8)
mask = np.zeros_like(color)

for name, box in car['box'].items():
    w, h = SIZE[name]
    sx, sy = w / (box[1] - box[0]), h / (box[3] - box[2])

    def fill(shapes):
        m = np.zeros((h, w), np.uint8)
        for p in shapes:
            cv2.fillPoly(m, [np.array([[(x - box[0]) * sx, (y - box[2]) * sy] for x, y in p], np.int32)], 255)
        return m
    k, shift = car['scale'], car['shift'].get(name, 0)
    M = np.float32([[1 / sx / k, 0, box[0] / k], [0, 1 / sy / k, box[2] / k + shift / k]])
    v = cv2.warpAffine(im, M, (w, h), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    if name in car['plate']:
        x0, x1, y0, y1 = car['plate'][name]
        a, b = (int((x0 - box[0]) * sx), int((y0 - box[2]) * sy)), (int((x1 - box[0]) * sx), int((y1 - box[2]) * sy))
        cv2.rectangle(v, a, b, (214, 220, 218), -1)
        cv2.putText(v, '47-10', (a[0] + int((b[0] - a[0]) * .1), b[1] - int((b[1] - a[1]) * .2)), cv2.FONT_HERSHEY_DUPLEX, (b[0] - a[0]) / 118, (52, 84, 38), 2, cv2.LINE_AA)
    f = v.astype(np.float32)
    B, G, R = f[..., 0], f[..., 1], f[..., 2]
    lum, sat = f.mean(2), f.max(2) - f.min(2)
    glass, lamp = fill(car['glass'].get(name, [])), fill(car['lamp'].get(name, []))

    # Silhouette without the shadow on the ground.
    body = ((lum < car['light']) | (sat > 26) | (glass > 0) | (lamp > 0)).astype(np.uint8)
    body = cv2.morphologyEx(body, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    _, lab, st, _ = cv2.connectedComponentsWithStats(body)
    body = (lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
    cs, _ = cv2.findContours(body, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    body[:] = 0
    cv2.drawContours(body, cs, -1, 1, -1)
    body = cv2.erode(body, np.ones((3, 3), np.uint8), iterations=car['shrink'].get(name, 3))
    if name in car['ground']:
        level, clear = car['ground'][name]
        body[box[2] + np.arange(h) / sy > level - clear, :] = 0

    # Paint is whatever leans blue; reflections on it are paler but still count.
    low, span = car['blue']         # a stronger blue leaves room to tell black pillars from paint
    paint = np.clip(((B - R) / np.maximum(f.max(2), 30) - low) / span, 0, 1) * np.clip((lum - 16) / 14, 0, 1)
    paint = cv2.morphologyEx(paint.astype(np.float32), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    paint *= 1 - fill(car['bare'].get(name, [])) / 255.
    if name in car['plate']:
        paint[a[1] - 3:b[1] + 4, a[0] - 3:b[0] + 4] = 0
    paint = cv2.GaussianBlur((paint * (glass == 0) * (lamp == 0) * 255).astype(np.uint8), (0, 0), .7)

    # Outside the car, repeat the nearest car pixel, so projection errors never show the studio.
    _, idx = cv2.distanceTransformWithLabels(1 - body, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(body)
    lut = np.zeros((idx.max() + 1, 2), np.int32)
    lut[idx[ys, xs]] = np.stack([ys, xs], 1)
    ny, nx = lut[idx][..., 0], lut[idx][..., 1]
    full = v[ny, nx]
    sharp = cv2.addWeighted(full, 1.45, cv2.GaussianBlur(full, (0, 0), 1.6), -.45, 0)
    px, py = PLACE[name]
    color[py:py + h, px:px + w] = sharp
    mask[py:py + h, px:px + w] = np.stack([lamp * body, glass[ny, nx], paint[ny, nx]], 2)

out = f'{sys.argv[3]}/car-{sys.argv[2]}'
cv2.imwrite(out + '.webp', color, [cv2.IMWRITE_WEBP_QUALITY, 90])
# The mask must stay exact: lossy chroma would leak lamp light into the paint edges. Above 100 is lossless.
cv2.imwrite(out + '-mask.webp', mask // 17 * 17, [cv2.IMWRITE_WEBP_QUALITY, 101])
