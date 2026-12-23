"""Evens out a tiling surface photo so repeats do not show as spots, and sets its average to a known grey.
Usage: level-tile.py <source> <out.webp> <average 0-255> [strength 0-1]"""
import sys, cv2, numpy as np
im = cv2.imread(sys.argv[1]).astype(np.float32)
target, strength = float(sys.argv[3]), float(sys.argv[4]) if len(sys.argv) > 4 else .8
p = 256
broad = cv2.GaussianBlur(cv2.copyMakeBorder(im, p, p, p, p, cv2.BORDER_WRAP), (0, 0), 70)[p:-p, p:-p]
im = im - (broad - broad.mean((0, 1))) * strength
im = np.clip(im * target / im.mean(), 0, 255)
cv2.imwrite(sys.argv[2], im.astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86])
print(sys.argv[2], 'average', im.mean((0, 1))[::-1].round(1))
