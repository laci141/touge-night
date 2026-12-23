"""Cuts the lighthouse out and prints its outline for src/render/lighthouse.js: [picture row, half width].
Usage: cut-lighthouse.py <source> <out.webp>"""
import sys, cv2, numpy as np
im = cv2.imread(sys.argv[1]).astype(np.float32)
key = np.minimum(im[..., 0], im[..., 2]) - im[..., 1]
alpha = 1 - np.clip((key - 30) / 120, 0, 1)
x0, x1, y0, y1 = 298, 566, 64, 1092
im, alpha = im[y0:y1, x0:x1], alpha[y0:y1, x0:x1]
spill = np.clip(np.minimum(im[..., 0], im[..., 2]) - im[..., 1] * 1.03, 0, None); im[..., 0] -= spill; im[..., 2] -= spill
solid = alpha > .6
_, idx = cv2.distanceTransformWithLabels((~cv2.erode(solid.astype(np.uint8), np.ones((5, 5))).astype(bool)).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
core = cv2.erode(solid.astype(np.uint8), np.ones((5, 5))).astype(bool)
yy, xx = np.nonzero(core); lut = np.zeros((idx.max() + 1, 2), int); lut[idx[yy, xx]] = np.stack([yy, xx], 1)
full = im[lut[idx][..., 0], lut[idx][..., 1]]; im = np.where(core[..., None], im, full)
out = np.dstack([im, np.maximum(alpha * 255, 1)]); out = cv2.resize(out, (512, 1024), interpolation=cv2.INTER_AREA)
cv2.imwrite(sys.argv[2], np.clip(out, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86])
rows = [(r, np.ptp(np.nonzero(solid[r])[0]) / 2, np.nonzero(solid[r])[0].mean()) for r in range(0, y1 - y0, 12) if solid[r].any()]
print('size', x1 - x0, y1 - y0); print(' '.join(f'{r}:{w:.0f}@{c:.0f}' for r, w, c in rows))
