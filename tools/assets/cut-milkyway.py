"""Takes the glowing band out of a photo of the Milky Way: the brightness of the sky itself goes, most of every star
goes (the game draws its own, sharp ones) and the picture fades to black at all sides, so it can be added to the sky.
Usage: cut-milkyway.py <source> <out.webp>
A new photo needs its own MIDDLE and SLOPE here, and the same angle in MILKY (src/render/environment.js)."""
import sys, cv2, numpy as np
MIDDLE, SLOPE = 850, .545  # row of the band in the middle of the picture, and how fast it falls to the right
im = cv2.imread(sys.argv[1]).astype(np.float32)
h, w = im.shape[:2]
odd = lambda size: round((size * w / 2000 - 1) / 2) * 2 + 1  # brush sizes grow with the picture
light = (im / 255) ** 2.2
# Clouds of light without stars: an opening removes every small bright point, dark dust stays.
soft = np.dstack([cv2.morphologyEx(cv2.medianBlur(im[..., k].astype(np.uint8), odd(5)), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (odd(9), odd(9)))) for k in range(3)]).astype(np.float32)
soft = (cv2.GaussianBlur(soft, (0, 0), w / 2000) / 255) ** 2.2
# The sky beside the band, as a smooth surface fitted to what lies far from it.
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); x, y = xx / w * 2 - 1, yy / h * 2 - 1
off = np.abs((yy - MIDDLE - (xx - w / 2) * SLOPE) / np.hypot(1, SLOPE)) / w
far = (off > .2)[::7, ::7]
terms = np.dstack([np.ones_like(x), x, y, x * y, y * y])
fit = [np.linalg.lstsq(terms[::7, ::7][far], soft[::7, ::7, k][far], rcond=None)[0] for k in range(3)]
sky = np.dstack([terms @ f for f in fit])
rest = soft - sky * .72
glow = (rest + np.sqrt(rest ** 2 + .006 ** 2)) / 2  # goes to black softly, so dust keeps its shape
glow = glow / (1 + glow.mean(2, keepdims=True) / .16)  # the bright middle must not look like a lit cloud
points = np.clip(light - soft, 0, None)
glow += points * (.15 + np.clip(points.max(2, keepdims=True) / .75, 0, 1) ** 1.3 * .42)  # star dust stays faint, bright stars stay sharp
edge = np.clip((1 - np.maximum(np.abs(x) ** 1.0, np.abs(y))) / .34, 0, 1); edge = edge * edge * (3 - 2 * edge)
across = np.exp(-(off / .2) ** 4)
glow *= (edge * across)[..., None]
out = np.clip(glow * 4.6, 0, 1) ** (1 / 2.2) * 255
out[:2] = out[-2:] = 0; out[:, :2] = out[:, -2:] = 0
cv2.imwrite(sys.argv[2], out.round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86]); print(sys.argv[2], out.shape, 'brightest', np.percentile(out, 99.5).round())
