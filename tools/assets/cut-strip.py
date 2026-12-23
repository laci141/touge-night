"""Cuts a wide strip of grass off magenta and gives it ragged ends, so short pieces can be scattered.
Usage: cut-strip.py <source> <x0> <x1> <y0> <y1> <out.png>; then run cut-plant.py on the result."""
import sys, cv2, numpy as np
im = cv2.imread(sys.argv[1]).astype(np.float32)
x0, x1, y0, y1 = map(int, sys.argv[2:6])
im = im[y0:y1, x0:x1]
B, G, R = im[..., 0], im[..., 1], im[..., 2]
alpha = 1 - np.clip((np.minimum(R, B) - G - 28) / 150, 0, 1)
im = np.clip((im - (1 - alpha)[..., None] * np.array([255, 0, 255])) / np.maximum(alpha, .15)[..., None], 0, 255)
g = im[..., 1]
im[..., 2] = np.minimum(im[..., 2], g * 1.08)
im[..., 0] = np.minimum(im[..., 0], g * .84)
h, w = alpha.shape
rng = np.random.default_rng(3)
# Blades at the ends keep their outline: whole columns are cut to random heights.
rise = np.clip(np.minimum(np.arange(w), w - 1 - np.arange(w)) / (w * .22), 0, 1) ** .7
rough = cv2.GaussianBlur(rng.normal(0, 1, (1, w)).astype(np.float32), (0, 0), 1.6)[0] * .55
limit = np.clip(rise + rough * (1 - rise) * .9, 0, 1) * h
row = h - np.arange(h)[:, None]
alpha *= np.clip((limit[None] - row) / 5 + (rise[None] >= .999), 0, 1)
cv2.imwrite(sys.argv[6], np.dstack([im, alpha * 255]).astype(np.uint8))
