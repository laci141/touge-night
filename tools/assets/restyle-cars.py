"""Gives three car sheets a design of their own: slim LED lamps, other noses and tails, more air intakes.
Usage: restyle-cars.py <falke|fiamma|colosse> <sheet> <out.jpg>. Applied once, to the sheets of commit 13d50a3;
running it on its own result changes nothing useful. Coordinates are those of cut-carsheet.py (sheet enlarged twice)."""
import sys, cv2, numpy as np
name = sys.argv[1]
im = cv2.resize(cv2.imread(sys.argv[2]), None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC).astype(np.float32)
MIDDLE = {'falke': 4498, 'fiamma': 4404, 'colosse': 4429}[name]
CENTRE = {'falke': 2236, 'fiamma': 2218, 'colosse': 2212}[name]
side = lambda *p: np.float32([(160 + a / .55, 300 + b / .55) for a, b in p])
end = lambda *p: np.float32([(3580 + a * 2, 330 + b * 2) for a, b in p])
top = lambda *p: np.float32(p) * 5440 / 2576
def twins(p):
    """The same shape on both sides of the car, for end views and top views; side views have one."""
    if p[:, 0].min() > 3500: return [p, np.float32([2 * MIDDLE, 0]) + p * [-1, 1]]
    if p[:, 1].min() > 1480: return [p, np.float32([0, 2 * CENTRE]) + p * [1, -1]]
    return [p]
def cover(p, soft=1.2):
    m = np.zeros(im.shape[:2], np.uint8); cv2.fillPoly(m, [np.int32(np.round(p * 16))], 255, cv2.LINE_AA, 4)
    return cv2.GaussianBlur(m, (0, 0), soft).astype(np.float32)[..., None] / 255
def paint(p, colour):
    global im
    for q in twins(p): m = cover(q); im = im * (1 - m) + np.float32(colour) * m
def heal(p, grow=9):
    """Closes a hole in the bodywork: the paint around it runs smoothly across."""
    for q in twins(p):
        x0, y0 = np.int32(q.min(0)) - 60; x1, y1 = np.int32(q.max(0)) + 60
        m = np.zeros(im.shape[:2], np.uint8); cv2.fillPoly(m, [np.int32(q)], 1); m = cv2.dilate(m, np.ones((2 * grow + 1,) * 2, np.uint8))[y0:y1, x0:x1]
        part = im[y0:y1, x0:x1]
        blue = (part[..., 0] > part[..., 2] * 1.25) & (part[..., 1] > part[..., 2]) & (part[..., 0] > 70)  # only paint may flow in, not background or black
        w = ((m == 0) & blue).astype(np.float32)[..., None]
        out, weight, s = part * w, w.copy(), 2.
        while s < 200:
            a, b = cv2.GaussianBlur(part * w, (0, 0), s), cv2.GaussianBlur(w[..., 0], (0, 0), s)[..., None]
            k = (1 - np.minimum(1, weight)) * np.minimum(1, b * 12); out += k * a / np.maximum(b, 1e-5); weight += k; s *= 1.5
        out = cv2.GaussianBlur(out, (0, 0), 5) + np.random.default_rng(1).normal(0, 1.2, part.shape)
        k = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 2)[..., None]; im[y0:y1, x0:x1] = part * (1 - k) + out * k
def lamp(shape, *lines, colour=(255, 252, 246), glow=(210, 190, 170), wide=9):
    """Smoked glass with one or more lines of light in it."""
    global im
    paint(shape, (24, 21, 20))
    for line in lines:
        for q in twins(line):
            for w, c, s in ((wide * 3, glow, 9), (wide, colour, 1)):
                m = np.zeros(im.shape[:2], np.uint8); cv2.polylines(m, [np.int32(q)], False, 255, w, cv2.LINE_AA)
                k = cv2.GaussianBlur(m, (0, 0), s).astype(np.float32)[..., None] / 255 * (.45 if s > 1 else 1)
                k *= sum(cover(p, 1) for p in twins(shape)).clip(0, 1)
                im = im * (1 - k) + np.float32(c) * k
RED = dict(colour=(70, 80, 255), glow=(20, 20, 190))
def intake(p, slats=4, level=True):
    """A black opening with fins and a fine bright edge below."""
    global im
    paint(p, (17, 15, 14))
    for q in twins(p):
        inside = cover(q, .8); a, b = q.min(0), q.max(0)
        m = np.zeros(im.shape[:2], np.uint8)
        for i in range(1, slats + 1):
            k = i / (slats + 1)
            u, v = ((a[0], a[1] + (b[1] - a[1]) * k), (b[0], a[1] + (b[1] - a[1]) * k)) if level else ((a[0] + (b[0] - a[0]) * k, a[1]), (a[0] + (b[0] - a[0]) * k, b[1]))
            cv2.line(m, tuple(int(t) for t in u), tuple(int(t) for t in v), 255, 6, cv2.LINE_AA)
        k = m.astype(np.float32)[..., None] / 255 * inside * .8; im = im * (1 - k) + np.float32((62, 58, 56)) * k

if name == 'falke':
    heal(end(*[(181 + 52 * np.cos(t), 254 + 52 * np.sin(t)) for t in np.linspace(0, 6.28, 24)]))
    heal(side((130, 338), (150, 296), (215, 246), (263, 236), (244, 274), (172, 338)))
    heal(top(*[(250 + 54 * np.cos(t), 832 + 50 * np.sin(t)) for t in np.linspace(0, 6.28, 24)]))
    heal(top(*[(248 + 54 * np.cos(t), 1274 + 50 * np.sin(t)) for t in np.linspace(0, 6.28, 24)]))
    lamp(end((124, 224), (150, 232), (238, 268), (232, 288), (160, 272), (128, 252)), end((130, 231), (150, 239), (230, 273)), end((140, 257), (165, 266), (224, 281)))
    lamp(side((148, 322), (246, 262), (258, 266), (246, 282), (168, 330)), side((156, 321), (248, 268)))
    lamp(top((196, 872), (214, 836), (292, 796), (300, 806), (236, 850), (212, 882)), top((205, 868), (222, 842), (292, 803)))
    intake(end((112, 322), (134, 316), (158, 392), (310, 404), (330, 450), (168, 448), (126, 412)), 3)
    intake(top((372, 984), (478, 972), (486, 1022), (384, 1022)), 4, False)
    for hole in (end((130, 930), (270, 944), (268, 966), (136, 966)), side((1644, 268), (1812, 250), (1818, 292), (1700, 303))): heal(hole)
    lamp(end((114, 896), (132, 900), (152, 925), (460, 924), (460, 944), (146, 944), (122, 926)), end((122, 903), (150, 934), (460, 934)), **RED)
    lamp(side((1690, 262), (1804, 248), (1810, 262), (1700, 276)), side((1700, 267), (1803, 255)), **RED)
    intake(side((1168, 330), (1228, 318), (1212, 392), (1180, 420)), 4)
if name == 'fiamma':
    heal(end((88, 226), (114, 226), (140, 284), (188, 318), (184, 350), (114, 336), (98, 300)))
    heal(side((118, 380), (160, 332), (238, 296), (322, 274), (232, 336)))
    heal(top((190, 892), (205, 850), (262, 808), (362, 796), (345, 820), (262, 850), (212, 892)))
    lamp(end((90, 262), (112, 264), (212, 312), (206, 328), (122, 306), (94, 286)), end((96, 270), (114, 274), (204, 317)), end((112, 296), (128, 302), (196, 321)))
    lamp(side((132, 366), (222, 312), (240, 312), (226, 326), (150, 376)), side((140, 367), (230, 317)))
    lamp(top((202, 884), (232, 842), (304, 812), (310, 822), (246, 860), (214, 892)), top((210, 880), (238, 849), (304, 819)))
    intake(top((330, 950), (430, 925), (446, 965), (345, 985)), 4, False)
    paint(end((72, 890), (118, 884), (222, 893), (222, 962), (96, 962), (74, 940)), (20, 18, 17))
    lamp(end((74, 892), (118, 888), (216, 896), (216, 912), (118, 906), (104, 925), (118, 942), (216, 940), (216, 956), (104, 958), (78, 930)), end((214, 904), (116, 898), (90, 925), (110, 950), (214, 948)), **RED)
    heal(side((1664, 224), (1724, 232), (1724, 290), (1688, 254)))
    lamp(side((1668, 226), (1722, 232), (1722, 254), (1690, 246)), side((1676, 232), (1721, 243)), **RED)
if name == 'colosse':
    # Bright metal becomes dark: the big arc, the line over the roof and the edges of the openings.
    x0, x1 = 170, 3440; v = im[:, x0:x1]; grey = v.max(2) - v.min(2) < 34; light = v.max(2) > 95
    zone = np.zeros(v.shape[:2], np.uint8)
    cv2.polylines(zone, [np.int32(side((570, 242), (640, 185), (760, 143), (900, 129), (1040, 133), (1150, 165), (1215, 215), (1228, 270), (1200, 340), (1120, 410), (960, 460), (760, 478), (515, 484)) - [x0, 0])], False, 1, 62)
    cv2.line(zone, (30, 1180), (330, 1196), 1, 40)
    for y in (0, 1):
        arc = top((560, 818), (640, 838), (760, 850), (900, 852), (1040, 838), (1120, 812), (1135, 790), (1110, 768), (1000, 764)); arc = arc if not y else np.float32([0, 2 * CENTRE]) + arc * [1, -1]
        cv2.polylines(zone, [np.int32(arc - [x0, 0])], False, 1, 66)
    cv2.line(zone, (60, 2199), (3180, 2204), 1, 40)
    k = cv2.GaussianBlur(cv2.dilate((grey & light & (zone > 0)).astype(np.uint8), np.ones((9, 9), np.uint8)).astype(np.float32), (0, 0), 2)[..., None]
    im[:, x0:x1] = v * (1 - k) + np.float32((26, 24, 23)) * k
    paint(side((1112, 252), (1236, 250), (1236, 330), (1130, 420), (980, 474), (862, 482), (1000, 380)), (22, 20, 19))  # a straight slash instead of the arc
    intake(side((1120, 268), (1200, 268), (1110, 400), (985, 448), (930, 450), (1040, 372)), 5)
    heal(end((408, 212), (440, 212), (440, 340), (408, 340)), 3)
    heal(end((262, 440), (266, 372), (310, 334), (425, 326), (540, 334), (584, 372), (590, 440)), 6)
    intake(end((236, 398), (425, 416), (614, 398), (572, 474), (278, 474)), 3)
    paint(end((300, 418), (312, 418), (334, 472), (322, 472)), (120, 72, 40)); paint(end((62, 432), (240, 458), (240, 468), (62, 445)), (24, 22, 21))
    paint(end((60, 276), (215, 286), (268, 304), (215, 328), (110, 316), (66, 300)), (22, 20, 19))
    lamp(end((66, 278), (214, 290), (262, 304), (212, 324), (112, 312), (72, 298)), end((74, 284), (205, 296), (252, 304)), end((100, 304), (150, 312), (205, 316)))
    lamp(side((104, 330), (164, 322), (158, 352), (108, 362)), side((108, 338), (160, 331)), side((116, 354), (156, 346)))
    lamp(end((80, 922), (240, 922), (240, 934), (425, 934), (425, 950), (240, 950), (240, 964), (80, 964)), end((425, 942), (92, 942)), end((225, 927), (150, 927), (96, 938)), end((225, 959), (150, 959), (96, 946)), wide=8, **RED)
cv2.imwrite(sys.argv[3], cv2.resize(np.clip(im, 0, 255).astype(np.uint8), None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 94])
