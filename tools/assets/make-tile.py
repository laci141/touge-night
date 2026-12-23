"""Cuts the middle out of a surface photo and closes it into a tile. The overlap is cut along the path of least
difference in both directions. Usage: make-tile.py <source> <out.webp> <border> <overlap> <average 0-255> [<red> <green> <blue> gains]"""
import sys, cv2, numpy as np
im = cv2.imread(sys.argv[1]).astype(np.float32); border, lap, average = map(int, sys.argv[3:6])
im = im[border:-border, border:-border]
broad = cv2.GaussianBlur(im, (0, 0), 90); im = np.clip(im - (broad - broad.mean((0, 1))) * .8, 0, 255)

def close(im):
    h, w = im.shape[:2]; a, b = im[:, w - lap:], im[:, :lap]
    cost = cv2.GaussianBlur(np.abs(a - b).sum(2), (0, 0), 1.5) + 1; cost[:, :8] = cost[:, -8:] = 1e6
    for y in range(1, h):
        p = np.pad(cost[y - 1], 1, constant_values=1e9); cost[y] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
    cut = np.zeros(h, int); cut[-1] = cost[-1].argmin()
    for y in range(h - 2, -1, -1): lo = max(cut[y + 1] - 1, 0); cut[y] = lo + cost[y, lo:cut[y + 1] + 2].argmin()
    side = cv2.GaussianBlur((np.arange(lap)[None] >= cut[:, None]).astype(np.float32), (0, 0), 1.6)[..., None]
    out = im[:, :w - lap].copy(); out[:, :lap] = a * (1 - side) + b * side
    return out
im = close(close(im).transpose(1, 0, 2)).transpose(1, 0, 2)
if len(sys.argv) > 8: im = im * np.array([float(v) for v in sys.argv[8:5:-1]])
im = np.clip(im * average / im.mean(), 0, 255); out = cv2.resize(im, (1024, 1024), interpolation=cv2.INTER_CUBIC)
cv2.imwrite(sys.argv[2], np.clip(out, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80]); print(sys.argv[2], im.shape, im.mean((0, 1))[::-1].round())
