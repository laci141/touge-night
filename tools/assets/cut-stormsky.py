"""Rain clouds for day and night, from the two stormy skies of Dark Frontier. Usage: cut-stormsky.py <storm.jpg> <sky.jpg> <out.webp>
The beam of light is cut out of both pictures. What is left is joined into one ring that goes round the sky once, so no
cloud is seen twice. The result is nearly grey: day and night bring their own colour (`storm` in environment.js)."""
import sys, cv2, numpy as np
storm, sky = (cv2.bilateralFilter(cv2.imread(p), 5, 7, 2).astype(np.float32) for p in sys.argv[1:3])
HEIGHT = 1024; LAP = 170; WIDE = 420; WIDTH = 3072
storm, sky = (cv2.resize(p, None, fx=HEIGHT / p.shape[0], fy=HEIGHT / p.shape[0], interpolation=cv2.INTER_CUBIC) for p in (storm, sky))
def join(a, b, lap):
    """a runs into b over `lap` columns; coarse shapes blend widely, fine ones quickly, so no ghost images appear."""
    la, lb = a[:, -lap:], b[:, :lap]; h = a.shape[0]; mix = np.zeros_like(la)
    side = np.tile((np.arange(lap) >= lap / 2).astype(np.float32), (h, 1)); edge = np.minimum(1, np.minimum(np.arange(lap), lap - 1 - np.arange(lap)) / 24)
    for s in (5, 15, 40, 90, 0):
        ba, bb = (cv2.GaussianBlur(la, (0, 0), s), cv2.GaussianBlur(lb, (0, 0), s)) if s else (0, 0)
        m = cv2.GaussianBlur(side, (0, 0), s or 90); m = np.where(side > .5, 1 - (1 - m) * edge, m * edge)[..., None]
        mix += (la - ba) * (1 - m) + (lb - bb) * m; la, lb = ba, bb
    return np.hstack([a[:, :-lap], mix, b[:, lap:]])
def without_beam(p, left, right):
    """The parts right and left of the beam change places, so the old outer edges meet in the middle."""
    w = p.shape[1]; return join(p[:, int(right * w):], p[:, :int(left * w)], LAP)
def level(p):
    """Grey, with the same brightness at every height and the same contrast, so that the two pictures belong together."""
    g = p.mean(2); mean = cv2.GaussianBlur(np.tile(g.mean(1, keepdims=True), (1, 8)), (0, 0), 60)[:, :1]
    target = np.interp(np.linspace(0, 1, HEIGHT), [0, .55, .85, 1], [88, 84, 100, 104])[:, None]
    return ((g - mean) * (30 / g.std()) + target)[..., None].repeat(3, 2)
a = level(without_beam(storm, .585, .80)); b = level(without_beam(sky, .47, .665))
whole = join(a, b, WIDE); ring = join(whole, whole, WIDE); w = whole.shape[1] - WIDE
out = cv2.resize(ring[:, WIDE:WIDE + w], (WIDTH, HEIGHT), interpolation=cv2.INTER_CUBIC)
g = out[..., 0]
g = g + (g - cv2.GaussianBlur(g, (0, 0), 2)) * .4 + (g - cv2.GaussianBlur(g, (0, 0), 14)) * .3  # edges, then body
g = np.clip(g, 14, 215)
# Colour follows brightness and height alone, so the joints cannot show: blue-grey clouds, a little warmth in low gaps.
low = np.linspace(0, 1, HEIGHT)[:, None]; warm = np.clip((g - 110) / 90, 0, 1) * np.clip((low - .5) / .4, 0, 1)
colour = np.float32([1.09, 1.0, .91]) * (1 - warm[..., None]) + np.float32([.94, 1.0, 1.06]) * warm[..., None]
res = np.clip(g[..., None] * colour, 0, 255)
cv2.imwrite(sys.argv[3], res.astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84])
lin = lambda p: [round(float(v), 3) for v in ((p / 255) ** 2.2).mean((0, 1))[::-1]]
print(sys.argv[3], res.shape, 'cut width', w, 'horizon', lin(res[-90:]), 'top', lin(res[:250]))
