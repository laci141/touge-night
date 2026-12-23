"""Straightens the roadside building into one sheet of strips (roof, upper wall, awning, front, step) and
writes a second picture with only its lit windows and vending machines, which glow at night.
Usage: cut-facade.py <source> <out dir>; the strips are listed in src/render/driveIn.js"""
import sys, cv2, numpy as np
im = cv2.imread(sys.argv[1]).astype(np.float32)
spill = np.clip(np.minimum(im[..., 0], im[..., 2]) - im[..., 1] * 1.06, 0, None)
im[..., 0] -= spill; im[..., 2] -= spill
lit = np.zeros(im.shape[:2], np.float32)
for x0, y0, x1, y1 in [(188, 430, 328, 530), (350, 430, 490, 530), (512, 422, 662, 628), (684, 430, 830, 464), (936, 430, 1078, 530), (688, 472, 770, 548), (792, 472, 876, 548)]:
    lit[y0:y1, x0:x1] = 1
light = im.mean(2) / 255
warm = np.clip((im[..., 2] - im[..., 0]) / 60, 0, 1)
glow = im * (cv2.GaussianBlur(lit, (0, 0), 1.5) * np.clip((light - .16) / .4, 0, 1) * (.45 + .55 * warm))[..., None]
GUTTER = 8
strips = [  # corners top-left, top-right, bottom-right, bottom-left, then height in the sheet
    ([(189, 212), (1158, 212), (1246, 297), (96, 297)], 128),
    ([(164, 300), (1182, 300), (1182, 341), (164, 341)], 48),
    ([(150, 343), (1192, 343), (1276, 386), (70, 386)], 64),
    ([(164, 398), (1182, 398), (1182, 636), (164, 636)], 240),
    ([(92, 638), (1250, 638), (1250, 674), (92, 674)], 40),
]
sheets = {'drivein': [], 'drivein-glow': []}
at = 0
for corners, height in strips:
    m = cv2.getPerspectiveTransform(np.float32(corners), np.float32([(0, 0), (1024, 0), (1024, height), (0, height)]))
    for name, picture in (('drivein', im), ('drivein-glow', glow)):
        flat = cv2.warpPerspective(picture, m, (1024, height), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        sheets[name].append(cv2.copyMakeBorder(flat, GUTTER, GUTTER, 0, 0, cv2.BORDER_REPLICATE))
    print('strip', at + GUTTER, height); at += height + 2 * GUTTER
for name, parts in sheets.items():
    cv2.imwrite(f'{sys.argv[2]}/{name}.webp', np.clip(np.vstack(parts), 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])
print('sheet height', at)
