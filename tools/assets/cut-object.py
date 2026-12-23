"""Cuts one object off magenta, crops it and scales it. Usage: cut-object.py <source> <out.webp> <width> [x0 y0 x1 y1]"""
import sys, cv2, numpy as np
im = cv2.imread(sys.argv[1]).astype(np.float32)
if len(sys.argv) > 4: x0, y0, x1, y1 = map(int, sys.argv[4:8]); im = im[y0:y1, x0:x1]
key = np.minimum(im[..., 0], im[..., 2]) - im[..., 1]
alpha = 1 - np.clip((key - 26) / 130, 0, 1)
im = np.clip((im - (1 - alpha)[..., None] * np.array([255, 0, 255])) / np.maximum(alpha, .2)[..., None], 0, 255)
spill = np.clip(np.minimum(im[..., 0], im[..., 2]) - im[..., 1] * 1.02, 0, None); im[..., 0] -= spill; im[..., 2] -= spill
ys, xs = np.nonzero(alpha > .5); box = slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1); im, alpha = im[box], alpha[box]
solid = alpha > .7
_, idx = cv2.distanceTransformWithLabels((~solid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
yy, xx = np.nonzero(solid); lut = np.zeros((idx.max() + 1, 2), int); lut[idx[yy, xx]] = np.stack([yy, xx], 1)
im = np.where(solid[..., None], im, im[lut[idx][..., 0], lut[idx][..., 1]])
w = int(sys.argv[3]); h = round(im.shape[0] * w / im.shape[1])
out = cv2.resize(np.dstack([im, np.maximum(alpha * 255, 1)]), (w, h), interpolation=cv2.INTER_AREA)
cv2.imwrite(sys.argv[2], np.clip(out, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 82]); print(sys.argv[2], w, h)
