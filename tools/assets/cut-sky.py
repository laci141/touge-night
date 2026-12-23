"""Turns a wide photo of clouds into a sky that repeats sideways. Usage: cut-sky.py <source> <out.webp> [cyan] [from=<row>]
`cyan` removes the blue-green beam from the storm picture; the game draws its own lightning."""
import sys, cv2, numpy as np
im = cv2.imread(sys.argv[1]).astype(np.float32)
im = im[next((int(a[5:]) for a in sys.argv if a.startswith('from=')), 0):]
if 'cyan' in sys.argv:
    g = np.minimum(im[..., 0], im[..., 1]) - im[..., 2]
    line = np.zeros(im.shape[:2], np.uint8); line[506:, 872:918] = 1
    im = cv2.inpaint(im.astype(np.uint8), line, 9, cv2.INPAINT_TELEA).astype(np.float32)
    # What is left is a tint: bring red back up to the blue-grey of the clouds around it.
    grey = im.mean(2, keepdims=True) * np.array([1.13, .98, .88], np.float32)
    k = cv2.GaussianBlur(np.clip((np.minimum(im[..., 0], im[..., 1]) - im[..., 2] - 14) / 16, 0, 1), (0, 0), 7)[..., None]
    im = im * (1 - k) + grey * .92 * k
h, w = im.shape[:2]; lap = w // 6
a, b = im[:, w - lap:], im[:, :lap]
out = im[:, :w - lap].copy(); mix, la, lb = np.zeros_like(a), a, b
side = np.tile((np.arange(lap) >= lap / 2).astype(np.float32), (h, 1))
edge = np.minimum(1, np.minimum(np.arange(lap), lap - 1 - np.arange(lap)) / 30)
for s in (6, 18, 50, 0):
    ba, bb = (cv2.GaussianBlur(la, (0, 0), s), cv2.GaussianBlur(lb, (0, 0), s)) if s else (0, 0)
    m = cv2.GaussianBlur(side, (0, 0), s or 50); m = np.where(side > .5, 1 - (1 - m) * edge, m * edge)[..., None]
    mix += (la - ba) * (1 - m) + (lb - bb) * m; la, lb = ba, bb
out[:, :lap] = mix
out = cv2.resize(np.clip(out, 0, 255), (1536, round(1536 * h / (w - lap))), interpolation=cv2.INTER_AREA)
cv2.imwrite(sys.argv[2], out.astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84]); print(sys.argv[2], out.shape, 'bottom row', out[-4:].mean((0, 1))[::-1].round(), 'top row', out[:4].mean((0, 1))[::-1].round())
