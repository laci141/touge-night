"""Turns one photo of a sea of clouds at sunrise into a full circle: the photo in front, and behind the viewer
its mirror image without the sun. Usage: cut-cloudsea.py <source> <out.webp>. Prints where sun and horizon are."""
import sys, cv2, numpy as np
im = cv2.imread(sys.argv[1]).astype(np.float32)
h, w = im.shape[:2]
SUN, HORIZON = round(1115 / 1916 * w), round(515 / 821 * h)
x = np.arange(w)
# Without the sun: every row of the sky takes its colours from further left, blended in around the pillar.
near = np.exp(-((x - SUN) / (w * .075)) ** 2)
away = np.clip(near * 1.6, 0, 1)[None, :, None]
calm = np.roll(im, round(w * .3), 1)
smooth = cv2.GaussianBlur(im, (0, 0), 24)
target = np.median(im[:, :round(w * .42)], 1, keepdims=True)
calm += (target - cv2.GaussianBlur(calm, (0, 0), 40)) * .5
dark = im * (1 - away) + calm * away
# The glow reaches far: bring the whole rear side down to the level of the photo's left edge.
edge = cv2.GaussianBlur(im[:, :round(w * .2)].mean(1, keepdims=True), (1, 0), 0, sigmaY=6)
gain = np.clip(edge.mean(2) / np.maximum(cv2.GaussianBlur(dark, (0, 0), 60).mean(2), 1), .55, 1.1)[..., None]
dark = dark * gain
ring = np.hstack([im, dark[:, ::-1]])
# Both joints meet mirror images; the light still differs a little, so ease it over a wide band.
for joint in (w, 0):
    band = round(w * .16)
    r = np.roll(ring, band - joint, 1)
    left, right = r[:, band - 3:band].mean(1), r[:, band:band + 3].mean(1)
    step = cv2.GaussianBlur((right - left)[:, None], (1, 0), 0, sigmaY=5)
    ease = (.5 * (1 - np.cos(np.linspace(0, np.pi, band))) / 2)[None, :, None]
    r[:, :band] += step * ease; r[:, band:2 * band] -= step * ease[:, ::-1]
    ring = np.roll(r, joint - band, 1)
out = cv2.resize(np.clip(ring, 0, 255), (4096, round(h * 2048 / w)), interpolation=cv2.INTER_AREA)
cv2.imwrite(sys.argv[2], out.astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86])
print(out.shape, 'sun at', round(SUN / (2 * w), 4), 'of the circle, horizon at', round(HORIZON / h, 4), 'from the top')
