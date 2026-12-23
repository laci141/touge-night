"""Turns a wide landscape on magenta into a picture that repeats sideways without a visible joint.
The two ends are brought to the same height, overlapped, cut along the path where they differ least and
blended there: broad tones over a wide band, leaves and edges over a narrow one.
Usage: cut-panorama.py <source> <out.webp> [overlap px]"""
import sys, cv2, numpy as np
src, out, lap = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 260
im = cv2.imread(src).astype(np.float32)
B, G, R = im[..., 0], im[..., 1], im[..., 2]
alpha = 1 - np.clip((np.minimum(R, B) - G - 24) / 170, 0, 1)
im = (im - (1 - alpha)[..., None] * np.array([255, 0, 255])) / np.maximum(alpha, .15)[..., None]
spill = np.clip(np.minimum(im[..., 0], im[..., 2]) - im[..., 1] * .97, 0, None)
im[..., 0] -= spill; im[..., 2] -= spill
im = np.clip(im, 0, 255)
# Fine twigs in front of the backdrop come out too green: hold them to the green of ordinary leaves.
im[..., 1] = np.minimum(im[..., 1], np.maximum(im[..., 0], im[..., 2]) * 1.12 + 6)
h, w = alpha.shape
# Below the skyline everything is land; above it the land's colour goes on, so edges stay clean when shrunk.
top = (alpha > .5).argmax(0)
for x in range(w):
    alpha[top[x] + 6:, x] = 1
    im[:top[x] + 2, x] = im[top[x] + 2:top[x] + 6, x].mean(0)

def shift(a, dy):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    return cv2.remap(a, xx, yy + dy[None].astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
# Slide the ends up or down until their skylines meet.
gap = np.median(top[w - lap:].astype(float) - top[:lap])
ramp = np.zeros(w); k = w // 3
ramp[:k] = -np.cos(np.linspace(0, np.pi, k)) * gap / 4 - gap / 4
ramp[w - k:] = -np.cos(np.linspace(0, np.pi, k)) * gap / 4 + gap / 4
im, alpha = shift(im, ramp), shift(alpha, ramp)
a, b = np.dstack([im, alpha * 255])[:, w - lap:], np.dstack([im, alpha * 255])[:, :lap]
cost = cv2.GaussianBlur(np.abs(a - b).sum(2), (0, 0), 2) + 1
total = cost.copy(); total[:, :20] = total[:, -20:] = 1e6
for y in range(1, h):
    p = np.pad(total[y - 1], 1, constant_values=1e9)
    total[y] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
cut = np.zeros(h, int); cut[-1] = total[-1].argmin()
for y in range(h - 2, -1, -1):
    lo = max(cut[y + 1] - 1, 0); cut[y] = lo + total[y, lo:cut[y + 1] + 2].argmin()
side = (np.arange(lap)[None] >= cut[:, None]).astype(np.float32)
mix, la, lb = np.zeros_like(a), a, b
edge = np.minimum(1, np.minimum(np.arange(lap), lap - 1 - np.arange(lap)) / 24)
for sigma in (3, 9, 27, 0):                                       # Laplacian bands
    ba, bb = (cv2.GaussianBlur(la, (0, 0), sigma), cv2.GaussianBlur(lb, (0, 0), sigma)) if sigma else (0, 0)
    m = cv2.GaussianBlur(side, (0, 0), max(sigma, 27 if not sigma else 0) * .6)
    m = np.where(side > .5, 1 - (1 - m) * edge, m * edge)[..., None]
    mix += (la - ba) * (1 - m) + (lb - bb) * m
    la, lb = ba, bb
full = np.dstack([im, alpha * 255])[:, :w - lap].copy()
full[:, :lap] = mix
y0 = max(int((full[..., 3] > 8).argmax(0).min()) - 6, 0)
full = np.clip(full[y0:], 0, 255)
full[..., 3] = np.maximum(full[..., 3], 1)                        # WebP drops the colour of fully clear pixels
cv2.imwrite(out, full.astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])
print(out, full.shape[1], 'x', full.shape[0], 'rows removed at the top:', y0, 'height gap closed:', gap)
