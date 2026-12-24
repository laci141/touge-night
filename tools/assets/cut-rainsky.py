"""Rain clouds at sunset, from the stormy sky of Dark Frontier. Usage: cut-rainsky.py <source> <out.webp>
The beam of light in the middle is cut away: the parts right and left of it change places, so the old outer edges meet
in the middle, and the ends are blended so that the picture repeats. Then colour: warm low light, violet-blue heights."""
import sys, cv2, numpy as np
im = cv2.bilateralFilter(cv2.imread(sys.argv[1]), 5, 14, 3).astype(np.float32)
def join(a, b, lap):
    """a runs into b over `lap` columns; coarse shapes blend widely, fine ones quickly, so no ghost images appear."""
    la, lb = a[:, -lap:], b[:, :lap]; h = a.shape[0]; mix = np.zeros_like(la)
    side = np.tile((np.arange(lap) >= lap / 2).astype(np.float32), (h, 1)); edge = np.minimum(1, np.minimum(np.arange(lap), lap - 1 - np.arange(lap)) / 24)
    for s in (5, 15, 40, 0):
        ba, bb = (cv2.GaussianBlur(la, (0, 0), s), cv2.GaussianBlur(lb, (0, 0), s)) if s else (0, 0)
        m = cv2.GaussianBlur(side, (0, 0), s or 40); m = np.where(side > .5, 1 - (1 - m) * edge, m * edge)[..., None]
        mix += (la - ba) * (1 - m) + (lb - bb) * m; la, lb = ba, bb
    return np.hstack([a[:, :-lap], mix, b[:, lap:]])
LAP = 150
whole = join(im[:, 850:], im[:, :668], LAP)
ring = join(whole, whole, LAP); w = whole.shape[1] - LAP
out = ring[:, LAP:LAP + w]
out = cv2.resize(out, (2048, 1024), interpolation=cv2.INTER_CUBIC)
out += (out - cv2.GaussianBlur(out, (0, 0), 2.2)) * .55
light = np.clip(out, 1, 255) / 255; grey = light.mean(2, keepdims=True)
low = np.linspace(0, 1, 1024, dtype=np.float32)[:, None, None]  # 0 at the top, 1 at the horizon
glow = np.clip((grey - .3) / .42, 0, 1) * (.18 + .82 * np.clip((low - .3) / .6, 0, 1))
shade = grey * np.float32([1.27, .96, .88]); warm = grey * np.float32([.70, .97, 1.42])
tone = shade * (1 - glow) + warm * glow
tone = np.clip(tone * .82 + light * .18, 0, 1); tone = tone * (1 + .35 * (tone - .42))
cv2.imwrite(sys.argv[2], np.clip(tone * 255, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86])
lin = lambda a: [round(float(v), 3) for v in ((a.mean((0, 1)) ** 2.2)[::-1])]
print(sys.argv[2], tone.shape, 'horizon', lin(tone[-90:]), 'top', lin(tone[:250]))
