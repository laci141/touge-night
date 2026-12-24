"""Cuts the race track pictures: pit building, grandstand, tyre wall and half-timbered houses.
Usage: cut-circuit.py <raw dir> <out dir>   (needs opencv, numpy)
Pits and houses stay in the pixels of the raw picture, so pits.js and timbered.js can name parts of it directly."""
import sys, cv2, numpy as np
RAW, OUT = sys.argv[1], sys.argv[2]

def load(name):
    """Colour without magenta, and how solid each pixel is. Cut edges are filled with the nearest colour inside."""
    im = cv2.imread(f'{RAW}/{name}.jpg').astype(np.float32)
    alpha = 1 - np.clip((np.minimum(im[..., 0], im[..., 2]) - im[..., 1] - 26) / 120, 0, 1)
    # Magenta light on the edges goes, further inside the colours stay as they are.
    edge = cv2.dilate((alpha < .92).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    spill = np.clip(np.minimum(im[..., 0], im[..., 2]) - im[..., 1] * 1.03, 0, None) * edge
    im[..., 0] -= spill; im[..., 2] -= spill
    solid = cv2.erode((alpha > .92).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    _, near = cv2.distanceTransformWithLabels((~solid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    yy, xx = np.nonzero(solid); lut = np.zeros((near.max() + 1, 2), int); lut[near[yy, xx]] = np.stack([yy, xx], 1)
    return np.where(solid[..., None], im, im[lut[near][..., 0], lut[near][..., 1]]), alpha

def save(name, im, quality=84):
    cv2.imwrite(f'{OUT}/{name}.webp', np.clip(im, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, quality]); print(name, im.shape)

def mask(shape, boxes, soft=1.2):
    m = np.zeros(shape[:2], np.float32)
    for x0, y0, x1, y1 in boxes: m[y0:y1, x0:x1] = 1
    return cv2.GaussianBlur(m, (0, 0), soft)[..., None]
WARM = np.array([.52, .8, 1.], np.float32)  # blue, green, red

# Pit building. The balcony rail is modelled, so the windows behind it are continued down to the floor.
im, _ = load('pits')
im[452:496, 125:1131] = im[438:452, 125:1131].mean(0)[None] * np.linspace(1, .86, 44)[:, None, None]
x0, y0, x1, y1 = 60, 322, 1190, 690
save('pits', im[y0:y1, x0:x1], 86)
doors = [(143, 553, 267, 655), (311, 553, 436, 655), (477, 553, 604, 655), (645, 553, 772, 655), (813, 553, 941, 655), (982, 553, 1106, 655)]
light = im.mean(2, keepdims=True) / 255
panes = mask(im.shape, [(127, 402, 1130, 496)]) * np.clip((light - .22) / .2, 0, 1)
rooms = np.ones((1, im.shape[1], 1), np.float32) * .16  # offices: some are lit, most only glimmer
for a, b, v in [(125, 292, .62), (458, 626, .8), (626, 790, .5), (957, 1131, .7)]: rooms[:, a:b] = v
save('pits-glow', (im * mask(im.shape, doors) * (.35 + 1.1 * light) * np.array([.86, .96, 1.]) + panes * rooms * WARM * 190)[y0:y1, x0:x1])

# Grandstand: the picture is a view in depth. Roof and rows are pulled straight, posts are taken out because they are modelled.
im, alpha = load('grandstand')
rgba = np.dstack([im, alpha * 255])
for posts, rows, half in (((92, 242, 394, 547, 700, 853, 1005, 1155), slice(240, 492), 7), ((137, 277, 413, 555, 693, 832, 970, 1108), slice(343, 392), 8)):
    for x in posts:
        away = 1 if x < 624 else -1
        rgba[rows, x - half:x + half + 1] = rgba[rows, x - half + away * (2 * half + 1):x + half + 1 + away * (2 * half + 1)]
W, ROOF, EDGE, STEP, STEPS, HEADS, WALL = 1600, 160, 16, 24, 11, 40, 48
def straight(rows, half):  # source row and half width there, for each row of the result
    x = 624 + np.linspace(-1, 1, W)[None] * np.asarray(half)[:, None]
    return cv2.remap(rgba, x.astype(np.float32), np.repeat(np.asarray(rows, np.float32)[:, None], W, 1), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
seen = lambda step: 543 - (1.1 + .62 * step - 1.7) * 28.6 / (1 + .85 * step * .0196)  # picture row of a step's edge
steps = np.array([seen(STEPS - (i + .5) / STEP) for i in range(STEP * STEPS)])
rail = np.linspace(seen(STEPS) - 27, seen(STEPS), HEADS)
crowd = lambda y: 572 + (np.asarray(y) - 530) * .563
roof = np.linspace(238, 342, ROOF)
parts = [straight(roof, 567 - (roof - 238) / 104 * 76), straight(np.linspace(227, 236, EDGE), np.full(EDGE, 582)), straight(rail, crowd(rail)), straight(steps, crowd(steps)), straight(np.linspace(557, 591, WALL), np.full(WALL, 583))]
for i in (0, 1, 3, 4): parts[i][..., 3] = 255
at = 0
for name, part in zip(('roof', 'edge', 'heads', 'steps', 'wall'), parts): print(' ', name, at, len(part)); at += len(part)
stand = np.vstack(parts)
stand[..., 3] = np.maximum(stand[..., 3], 1)
save('grandstand', stand, 84)

# Tyre wall: six stacks side by side, and below them a red and a white tyre seen from above.
im, _ = load('tyrewall')
front = cv2.resize(im[278:548, 51:1197], (1152, 256), interpolation=cv2.INTER_AREA)
D = 128
yy, xx = np.mgrid[0:D, 0:D].astype(np.float32); r = np.hypot(xx - 63.5, yy - 63.5) / 63.5; turn = (np.arctan2(yy - 63.5, xx - 63.5) / np.pi + 1) / 2
tops = np.zeros((D, 1152, 3), np.float32)
for i, x in enumerate((60, 252)):
    tread = cv2.remap(im, x + np.abs(turn * 2 - 1) * 74, 350 + np.clip(r, 0, 1) * 58, cv2.INTER_LINEAR)
    shade = np.interp(r, [0, .5, .56, .62, .8, .95, 1], [.05, .06, .3, .8, 1.02, .85, .6])[..., None]
    tops[:, i * D:(i + 1) * D] = tread * shade
save('tyrewall', np.vstack([front, front[-1:].repeat(8, 0), tops]), 84)

# Half-timbered houses.
im, _ = load('timbered')
x0, y0, x1, y1 = 30, 136, 1222, 728
save('timbered', im[y0:y1, x0:x1], 88)
lit = [(112, 586, 151, 641), (184, 586, 224, 641), (285, 584, 334, 604), (477, 590, 512, 640), (538, 590, 575, 640), (677, 464, 713, 518), (742, 464, 779, 518), (811, 464, 848, 518), (706, 362, 734, 397)]
dark = [(959, 347, 993, 399), (1038, 594, 1074, 646), (1109, 466, 1143, 520), (478, 468, 512, 520), (418, 264, 449, 296)]
light = im.mean(2, keepdims=True) / 255
warm = np.clip((im[..., 2:3] - im[..., 0:1] - 18) / 40, 0, 1)
glass = np.clip((.58 - light) / .16, 0, 1)  # the white bars stay dark against the light
save('timbered-glow', ((mask(im.shape, lit, .8) * warm * (.35 + light) * 230 + mask(im.shape, dark, .8) * glass * (.35 + light) * 200) * WARM * np.array([.62, .9, 1.]))[y0:y1, x0:x1])
