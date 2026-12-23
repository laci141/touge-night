"""Straightens the row of village houses: five columns, one per house, each with roof, upper wall, lower
roof and ground floor. A second picture keeps only the windows, which glow at night.
Usage: cut-houses.py <source> <out dir>; the strips are listed in src/render/village.js"""
import sys, cv2, numpy as np
im = cv2.imread(sys.argv[1]).astype(np.float32)
spill = np.clip(np.minimum(im[..., 0], im[..., 2]) - im[..., 1] * 1.08, 0, None); im[..., 0] -= spill; im[..., 2] -= spill
W, G = 320, 8
HEIGHTS = [88, 160, 56, 184]
houses = [  # wall x0, x1; roof ridge x0, x1, y; eave x0, x1, y; lower roof top x0, x1, y; its edge x0, x1, y; ground y
    (72, 318, (126, 352, 192), (40, 324, 258), (70, 320, 398), (32, 318, 434), 584),
    (353, 598, (386, 610, 206), (334, 610, 266), (352, 604, 402), (322, 604, 436), 584),
    (627, 866, (640, 856, 190), (616, 880, 252), (618, 870, 397), (612, 876, 432), 584),
    (907, 1148, (890, 1112, 188), (890, 1166, 248), (895, 1154, 396), (893, 1172, 430), 584),
    (1184, 1420, (1148, 1368, 194), (1180, 1452, 256), (1172, 1424, 396), (1184, 1458, 430), 584),
]
panes = [(166, 312, 250, 350), (426, 318, 528, 358), (694, 312, 808, 352), (972, 306, 1090, 346), (1248, 312, 1354, 350),
         (358, 470, 412, 548), (424, 505, 530, 580), (532, 470, 584, 548), (196, 466, 298, 528), (638, 466, 748, 528), (1032, 456, 1146, 514), (1194, 456, 1304, 516)]
lit = np.zeros(im.shape[:2], np.float32)
for x0, y0, x1, y1 in panes: lit[y0:y1, x0:x1] = 1
light = cv2.GaussianBlur(im.mean(2) / 255, (0, 0), 1)
glow = np.dstack([light * 95, light * 190, light * 300]) * (cv2.GaussianBlur(lit, (0, 0), 1.5) * np.clip((light - .1) / .25, 0, 1))[..., None]
H = sum(HEIGHTS) + 2 * G * len(HEIGHTS)
sheet = {'houses': np.zeros((H, W * 5, 3), np.float32), 'houses-glow': np.zeros((H, W * 5, 3), np.float32)}
for i, (x0, x1, ridge, eave, top, edge, ground) in enumerate(houses):
    quads = [[(ridge[0], ridge[2]), (ridge[1], ridge[2]), (eave[1], eave[2]), (eave[0], eave[2])], [(x0, eave[2] + 5), (x1, eave[2] + 5), (x1, top[2] - 1), (x0, top[2] - 1)],
             [(top[0], top[2]), (top[1], top[2]), (edge[1], edge[2]), (edge[0], edge[2])], [(x0, edge[2] + 5), (x1, edge[2] + 5), (x1, ground), (x0, ground)]]
    y = 0
    for quad, h in zip(quads, HEIGHTS):
        m = cv2.getPerspectiveTransform(np.float32(quad), np.float32([(0, 0), (W - 2 * G, 0), (W - 2 * G, h), (0, h)]))
        for name, src in (('houses', im), ('houses-glow', glow)):
            flat = cv2.warpPerspective(src, m, (W - 2 * G, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
            sheet[name][y:y + h + 2 * G, i * W:(i + 1) * W] = cv2.copyMakeBorder(flat, G, G, G, G, cv2.BORDER_REPLICATE)
        y += h + 2 * G
for name, a in sheet.items(): cv2.imwrite(f'{sys.argv[2]}/{name}.webp', np.clip(a, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84])
print('houses', W * 5, H)
