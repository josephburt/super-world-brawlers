#!/usr/bin/env python3
"""Paint unique 1536x864 stage backdrops for Stream D (art-stage-identity).

Replaces the hue-rotate Dallas/Lincoln clones for the World Tour stages
Paris, Rome, Times Square, Tokyo, Giza, Dubai and the polar pair
(North Pole, Antarctica) with hand-painted landmark backdrops, one
distinct painting per breakable layer.

Requires Pillow (pip install pillow). Output PNGs are committed, so the
game itself has no Python dependency. Re-run to regenerate:

    python3 scripts/paint-stage-backdrops.py
"""
import math, os, random
from PIL import Image, ImageDraw, ImageFont

W, H = 1536, 864
GROUND = 748  # fighting deck top edge (~GROUND_Y in the 2D draw)
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "assets", "stages")
FONT_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

def font(sz):
    try: return ImageFont.truetype(FONT_B, sz)
    except Exception: return ImageFont.load_default()

def new(seed, top, horizon, bottom):
    img = Image.new("RGB", (W, H), top)
    d = ImageDraw.Draw(img, "RGBA")
    for y in range(H):
        t = y / H
        c1, c2 = (top, horizon) if t < 0.72 else (horizon, bottom)
        k = (t / 0.72) if t < 0.72 else ((t - 0.72) / 0.28)
        col = tuple(int(c1[i] + (c2[i] - c1[i]) * min(1, k)) for i in range(3))
        d.line([(0, y), (W, y)], fill=col)
    return img, d, random.Random(seed)

def stars(d, rng, n=110, ymax=380):
    for _ in range(n):
        x, y = rng.uniform(0, W), rng.uniform(0, ymax)
        r = rng.choice([1, 1, 2])
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 246, 214, rng.randint(90, 230)))

def glow(d, cx, cy, r, col):
    for k in range(r, 0, -18):
        d.ellipse([cx - k, cy - k, cx + k, cy + k], fill=col + (max(4, int(52 * (1 - k / r))),))

def skyline(d, rng, ybase, hmin, hmax, col, win, seedx=0):
    x = -20
    while x < W + 40:
        bw = rng.randint(56, 132); bh = rng.randint(hmin, hmax)
        d.rectangle([x, ybase - bh, x + bw, ybase], fill=col)
        if rng.random() < 0.5: d.rectangle([x + bw * 0.3, ybase - bh - 14, x + bw * 0.7, ybase - bh], fill=col)
        for wy in range(int(ybase - bh) + 12, ybase - 14, 22):
            for wx in range(x + 9, x + bw - 10, 18):
                if rng.random() < 0.42:
                    d.rectangle([wx, wy, wx + 7, wy + 10], fill=win + (rng.randint(120, 235),))
        x += bw + rng.randint(4, 22)

def deck(d, base, edge, plank, label=None):
    d.rectangle([0, GROUND, W, H], fill=base)
    d.rectangle([0, GROUND, W, GROUND + 10], fill=edge)
    for x in range(-40, W, 96):
        d.line([(x, H), (x + 120, GROUND + 12)], fill=plank, width=3)
    d.line([(0, GROUND + 46), (W, GROUND + 46)], fill=plank, width=2)
    if label:
        d.text((28, H - 40), label, font=font(22), fill=(255, 255, 255, 110))

def sign(d, box, text, fg, bg):
    d.rounded_rectangle(box, radius=8, fill=bg, outline=fg, width=3)
    f = font(max(16, (box[3] - box[1]) // 3))
    d.text(((box[0] + box[2]) / 2, (box[1] + box[3]) / 2), text, font=f, fill=fg, anchor="mm")

# ---------------------------------------------------------------- Paris
def eiffel(d, cx, base, top, s, col, lite):
    """Stylised Eiffel Tower: spire, two decks, lattice legs to an arch."""
    mid1, mid2 = top + (base - top) * 0.38, top + (base - top) * 0.66
    wtop, w1, w2, wb = 10 * s, 52 * s, 105 * s, 215 * s
    d.polygon([(cx - wtop, top), (cx + wtop, top), (cx + w1, mid1), (cx - w1, mid1)], outline=col, width=max(3, int(6 * s)))
    d.line([(cx, top - 34 * s), (cx, top)], fill=col, width=max(2, int(4 * s)))
    d.ellipse([cx - 5 * s, top - 42 * s, cx + 5 * s, top - 32 * s], fill=lite)
    for (y, w) in [(mid1, w1), (mid2, w2)]:
        d.rectangle([cx - w - 8 * s, y - 6 * s, cx + w + 8 * s, y + 6 * s], fill=col)
    for sgn in (-1, 1):
        d.line([(cx + sgn * w1, mid1), (cx + sgn * w2, mid2), (cx + sgn * wb, base)], fill=col, width=max(3, int(7 * s)))
        d.line([(cx + sgn * w1, mid1), (cx + sgn * wb * 0.72, base)], fill=col, width=max(2, int(3 * s)))
    d.arc([cx - wb * 0.62, base - 150 * s, cx + wb * 0.62, base + 40 * s], 180, 360, fill=col, width=max(3, int(6 * s)))
    for k in range(5):  # lattice cross-braces
        y = mid2 + (base - mid2) * k / 5
        d.line([(cx - wb * (0.5 + k * 0.1), y), (cx + wb * (0.5 + k * 0.1), y)], fill=col + (150,), width=2)
    glow(d, cx, top - 36 * s, int(60 * s), (255, 214, 120))

def paris(level):
    img, d, rng = new(11 + level, (38, 44, 92), (238, 148, 96), (38, 30, 52))
    glow(d, 1230, 170, 190, (255, 166, 88)); d.ellipse([1198, 138, 1262, 202], fill=(255, 205, 130))
    skyline(d, rng, GROUND, 70, 210, (52, 44, 74), (255, 196, 110))
    # Haussmann rooftops foreground band
    for x in range(-10, W, 150):
        d.polygon([(x, GROUND - 60), (x + 70, GROUND - 108), (x + 150, GROUND - 60)], fill=(66, 56, 88))
    if level == 2:   # summit deck: tower top looms huge, city far below
        eiffel(d, 500, 700, 120, 2.6, (30, 26, 44), (255, 220, 140))
        deck(d, (44, 38, 58), (212, 160, 84), (24, 20, 34), "EIFFEL SUMMIT DECK")
    elif level == 1: # girder span: legs + arch fill the frame
        eiffel(d, 768, 760, 60, 3.4, (34, 29, 48), (255, 220, 140))
        d.rectangle([0, GROUND - 26, W, GROUND], fill=(28, 24, 40))
        deck(d, (52, 44, 62), (200, 150, 80), (28, 24, 38), "EIFFEL GIRDER SPAN")
    else:            # Champ de Mars plaza: full tower, lawns, Seine glint
        eiffel(d, 768, 640, 90, 1.55, (38, 32, 54), (255, 224, 150))
        d.polygon([(120, GROUND), (620, 648), (916, 648), (1416, GROUND)], fill=(58, 96, 62))
        d.rectangle([0, 690, W, 706], fill=(86, 132, 166))
        deck(d, (92, 82, 70), (216, 176, 96), (58, 50, 42), "CHAMP DE MARS PLAZA")
    return img

# ---------------------------------------------------------------- Rome
def colosseum(d, cx, cy, rx, ry, col, dark, lit):
    for tier in range(3):
        y0, y1 = cy - ry + tier * (ry * 0.62), cy - ry + (tier + 1) * (ry * 0.62) + 26
        d.arc([cx - rx, y0, cx + rx, y1 + ry * 0.5], 0, 180, fill=col, width=10)
        d.rectangle([cx - rx, y0 + ry * 0.25, cx + rx, y0 + ry * 0.3], fill=col)
    for i in range(-7, 8):  # arches
        x = cx + i * rx / 7.6
        for tier in range(3):
            y = cy - ry * 0.55 + tier * ry * 0.55
            d.arc([x - 20, y, x + 20, y + 62], 180, 360, fill=lit if (i + tier) % 3 else dark, width=5)
            d.rectangle([x - 20, y + 28, x + 20, y + 62], fill=(20, 16, 14, 120))
    d.ellipse([cx - rx * 0.82, cy + ry * 0.42, cx + rx * 0.82, cy + ry * 0.95], outline=dark, width=8)

def rome(level):
    if level == 0:  # hypogeum: torch-lit underground maze
        img, d, rng = new(31, (26, 18, 14), (74, 48, 30), (16, 12, 10))
        for x in range(0, W, 128):
            d.rectangle([x, 120, x + 96, 640], fill=(56, 40, 30))
            d.arc([x - 6, 60, x + 102, 240], 180, 360, fill=(92, 66, 44), width=10)
        for x in range(-40, W, 190):  # maze walls in perspective
            d.polygon([(x, GROUND), (x + 60, 520), (x + 150, 520), (x + 120, GROUND)], fill=(66, 48, 34))
        for tx in (220, 760, 1310):
            glow(d, tx, 250, 120, (255, 150, 60)); d.polygon([(tx - 8, 250), (tx + 8, 250), (tx, 218)], fill=(255, 178, 84))
        deck(d, (44, 32, 24), (150, 104, 62), (22, 16, 12), "HYPOGEUM VAULT")
        return img
    img, d, rng = new(30, (44, 52, 96), (240, 156, 92), (52, 38, 34))
    glow(d, 300, 150, 170, (255, 170, 90)); d.ellipse([272, 122, 328, 178], fill=(255, 210, 140))
    skyline(d, rng, GROUND - 30, 50, 140, (74, 58, 58), (255, 200, 120))
    for x in range(40, W, 260):  # cypress trees
        d.line([(x, GROUND - 40), (x, GROUND - 140)], fill=(30, 52, 34), width=5)
        d.ellipse([x - 20, GROUND - 210, x + 20, GROUND - 110], fill=(34, 62, 38))
    colosseum(d, 768, 470, 560, 250, (196, 158, 110), (90, 66, 44), (255, 196, 108))
    deck(d, (112, 90, 66), (226, 188, 120), (70, 56, 40), "COLOSSEUM ARENA")
    return img

# ---------------------------------------------------------------- Times Square / Tokyo neon cities
def neon_city(seed, palette, signs_text, level, scramble=False, tower=None):
    img, d, rng = new(seed, (10, 12, 38), (52, 30, 78), (10, 10, 20))
    stars(d, rng, 50, 240)
    skyline(d, rng, GROUND, 260, 560, (16, 18, 36), (140, 220, 255))
    skyline(d, rng, GROUND, 160, 380, (22, 24, 48), (255, 214, 140))
    # billboards
    for i, txt in enumerate(signs_text):
        x = 60 + (i * 367) % (W - 330); y = 90 + (i * 137) % 300
        wdt, hgt = rng.randint(210, 320), rng.randint(84, 140)
        sign(d, [x, y, x + wdt, y + hgt], txt, palette[i % len(palette)], (14, 14, 30, 235))
        glow(d, x + wdt // 2, y + hgt // 2, 90, palette[i % len(palette)][:3])
    if tower == "tokyo_tower":
        for sgn in (-1, 1):
            d.line([(1150 + sgn * 90, 640), (1280, 190), (1410 + sgn * -90, 640)], fill=(232, 84, 60), width=9)
        d.line([(1280, 150), (1280, 640)], fill=(232, 84, 60), width=5)
        d.rectangle([1180, 420, 1380, 436], fill=(255, 120, 90))
    if scramble:  # zebra scramble crossing in perspective
        for i in range(7):
            y = 640 + i * 16
            d.polygon([(200 + i * 30, y), (1336 - i * 30, y), (1400 - i * 26, y + 10), (136 + i * 26, y + 10)], fill=(230, 236, 244, 150))
        for i in range(26):  # crowd silhouettes
            x, y = rng.uniform(180, 1360), rng.uniform(606, 668); h = rng.randint(26, 42)
            d.ellipse([x - 6, y - h, x + 6, y - h + 12], fill=(8, 8, 16))
            d.rectangle([x - 7, y - h + 11, x + 7, y], fill=(8, 8, 16))
    deck(d, (26, 26, 40) if level else (20, 20, 32), palette[0][:3], (12, 12, 22),
         "SHIBUYA SCRAMBLE" if scramble else None)
    return img, d, rng

def times(level):
    img, d, rng = neon_city(41 + level, [(255, 72, 120), (64, 224, 255), (255, 210, 64), (150, 255, 120)],
                            ["BROADWAY", "NYC", "BRAWL!", "LIVE", "TIMES SQ"], level)
    if level == 1:
        d.rectangle([0, 96, W, 116], fill=(18, 18, 34))
        for x in range(60, W, 180): d.line([(x, 96), (x + 60, 20)], fill=(18, 18, 34), width=8)
        deck(d, (30, 28, 44), (255, 72, 120), (14, 14, 24), "BILLBOARD SKYBRIDGE")
    else:
        for i in range(6):  # street-level marquees + taxi streaks
            sign(d, [80 + i * 240, 520, 250 + i * 240, 590], ["EAT", "SHOW", "24H", "NEWS", "TIX", "GO"][i],
                 [(255, 210, 64), (64, 224, 255), (255, 72, 120)][i % 3], (12, 12, 26, 235))
        deck(d, (24, 24, 38), (255, 210, 64), (12, 12, 20), "MIDNIGHT BROADWAY")
    return img

def tokyo(level):
    if level == 0:  # Yamanote subway vault
        img, d, rng = new(54, (12, 16, 24), (24, 34, 48), (8, 10, 16))
        for x in range(-80, W + 80, 260):
            d.arc([x, 40, x + 430, 620], 180, 360, fill=(52, 66, 84), width=26)
        d.rectangle([880, 300, 1500, 560], fill=(38, 120, 150))  # train
        d.rectangle([880, 330, 1500, 380], fill=(120, 220, 235))
        for x in range(910, 1470, 76): d.rectangle([x, 396, x + 52, 470], fill=(190, 240, 250))
        glow(d, 300, 160, 130, (120, 220, 255))
        deck(d, (30, 34, 44), (110, 210, 235), (16, 20, 28), "YAMANOTE SUBWAY VAULT")
        return img
    img, d, rng = neon_city(50 + level, [(255, 64, 150), (64, 220, 255), (255, 90, 80), (170, 255, 110)],
                            ["TOKYO", "SHIBUYA", "カラオケ", "109", "BRAWL"], level,
                            scramble=(level == 1), tower="tokyo_tower")
    if level == 3:
        d.arc([-300, 300, 1100, 900], 300, 420, fill=(200, 220, 245), width=22)  # Shuto expressway swoop
        d.arc([500, 380, 1900, 980], 300, 420, fill=(150, 170, 205), width=16)
        deck(d, (30, 32, 48), (255, 64, 150), (16, 18, 30), "SHUTO EXPRESSWAY SKYWAY")
    elif level == 2:
        d.rectangle([0, 470, W, 500], fill=(20, 22, 42))
        deck(d, (28, 28, 44), (64, 220, 255), (14, 14, 26), "NEON BILLBOARD OVERPASS")
    return img

# ---------------------------------------------------------------- Giza / Dubai
def giza():
    img, d, rng = new(60, (36, 44, 92), (246, 164, 92), (146, 96, 52))
    glow(d, 1240, 190, 210, (255, 176, 92)); d.ellipse([1202, 152, 1278, 228], fill=(255, 216, 150))
    for (cx, base, hgt, wdt) in [(430, 660, 330, 520), (820, 680, 430, 660), (1180, 650, 260, 420)]:
        d.polygon([(cx - wdt / 2, base), (cx, base - hgt), (cx, base)], fill=(196, 148, 88))
        d.polygon([(cx, base - hgt), (cx + wdt / 2, base), (cx, base)], fill=(158, 112, 62))
        for k in range(1, 6):
            y = base - hgt * k / 6
            d.line([(cx - wdt / 2 * (1 - k / 6), y), (cx + wdt / 2 * (1 - k / 6), y)], fill=(120, 84, 46, 130), width=2)
    # Sphinx in profile, facing right: recumbent lion body, front paws, nemes headdress
    d.rectangle([96, 618, 356, 672], fill=(168, 124, 72))
    d.rectangle([330, 640, 452, 668], fill=(160, 118, 68))  # front paws
    d.rectangle([96, 566, 150, 624], fill=(160, 118, 68))   # haunch
    d.polygon([(286, 622), (306, 528), (366, 528), (372, 622)], fill=(176, 132, 78))  # neck/chest
    d.polygon([(296, 536), (382, 536), (402, 486), (330, 470), (282, 492)], fill=(184, 140, 84))  # headdress
    d.ellipse([318, 484, 366, 538], fill=(196, 152, 92))    # face
    d.rectangle([88, 666, 460, 684], fill=(140, 100, 56))
    for k in range(4): d.line([(180 + k * 60, 760 + k * 14), (700 + k * 60, 742 + k * 14)], fill=(196, 150, 92), width=8)
    deck(d, (168, 122, 68), (250, 196, 110), (112, 80, 44), "GIZA PLATEAU ARENA")
    return img

def burj(d, cx, base, top):
    d.polygon([(cx - 46, base), (cx - 10, top + 180), (cx, top), (cx + 10, top + 180), (cx + 46, base)], fill=(38, 52, 78))
    d.line([(cx, top), (cx, top - 64)], fill=(160, 210, 245), width=4)
    for k in range(7):
        y = base - (base - top) * k / 7
        d.line([(cx - 40 + k * 4, y), (cx + 40 - k * 4, y)], fill=(120, 190, 230, 150), width=3)

def dubai(level):
    img, d, rng = new(70 + level, (16, 24, 56), (96, 62, 110), (20, 18, 34))
    stars(d, rng, 90, 300)
    skyline(d, rng, GROUND, 120, 420, (22, 30, 56), (140, 220, 255))
    if level == 3:
        burj(d, 768, 720, 60)
        for k in range(5): d.ellipse([120 + k * 260, 600 + (k % 3) * 36, 430 + k * 260, 660 + (k % 3) * 36], fill=(230, 238, 255, 52))
        deck(d, (30, 36, 58), (140, 210, 250), (16, 20, 34), "BURJ SKY SPIRE")
    elif level == 2:
        burj(d, 980, 700, 170)
        for k in range(6): d.ellipse([60 + k * 240, 560 + (k % 2) * 40, 420 + k * 240, 630], fill=(235, 240, 255, 46))
        deck(d, (34, 38, 60), (170, 220, 250), (18, 22, 36), "CLOUD GLASS LOUNGE")
    elif level == 1:
        burj(d, 1150, 640, 130)
        for k in range(5):  # fountain arcs
            d.arc([180 + k * 120, 560, 420 + k * 120, 740], 200, 330, fill=(140, 225, 255), width=5)
        deck(d, (40, 42, 62), (255, 196, 110), (20, 22, 36), "GOLDEN FOUNTAIN DECK")
    else:
        burj(d, 768, 620, 90)
        d.ellipse([480, 640, 1056, 706], outline=(130, 215, 250), width=6)
        deck(d, (36, 38, 58), (140, 210, 250), (18, 20, 34), "DUBAI MALL ATRIUM")
    return img

# ---------------------------------------------------------------- Polar
def aurora(d, rng, frame_colours):
    for i, col in enumerate(frame_colours):
        pts = [(x, 90 + i * 42 + math.sin(x * 0.006 + i * 1.7) * 42) for x in range(-20, W + 20, 40)]
        d.polygon(pts + [(W, 300 + i * 30), (0, 300 + i * 30)], fill=col)

def north(level):
    if level == 0:  # toy factory hall: warm interior, conveyor + toy silhouettes
        img, d, rng = new(84, (52, 26, 20), (110, 58, 34), (34, 20, 16))
        for x in range(60, W, 300):
            d.rectangle([x, 90, x + 200, 300], outline=(255, 196, 110), width=6)
            d.arc([x, 40, x + 200, 190], 180, 360, fill=(255, 214, 140), width=5)  # snowy windows w/ aurora hint
            d.rectangle([x + 8, 98, x + 192, 190], fill=(36, 70, 84))
        d.rectangle([0, 560, W, 610], fill=(70, 48, 34))
        for x in range(40, W, 170):  # toys on the conveyor
            d.rectangle([x, 512, x + 54, 560], fill=rng.choice([(190, 60, 50), (60, 140, 80), (70, 110, 200)]))
            d.ellipse([x + 12, 486, x + 42, 516], fill=(240, 200, 130))
        for tx in range(120, W, 240): glow(d, tx, 360, 80, (255, 170, 80))
        deck(d, (62, 42, 30), (255, 196, 110), (34, 24, 18), "SANTA'S TOY FACTORY")
        return img
    img, d, rng = new(80, (8, 16, 44), (30, 62, 96), (190, 216, 244))
    stars(d, rng, 150, 340); aurora(d, rng, [(40, 240, 170, 66), (70, 190, 255, 52), (170, 110, 255, 40)])
    d.ellipse([1280, 70, 1352, 142], fill=(238, 246, 255))
    for (x, wdt) in [(90, 300), (1120, 330)]:  # workshop + toy factory
        d.rectangle([x, 520, x + wdt, 680], fill=(122, 52, 44))
        d.polygon([(x - 18, 520), (x + wdt / 2, 436), (x + wdt + 18, 520)], fill=(240, 246, 252))
        for wx in range(x + 24, x + wdt - 20, 52): d.rectangle([wx, 560, wx + 28, 606], fill=(255, 204, 110))
    d.rectangle([700, 470, 760, 680], fill=(150, 60, 50))  # clock tower
    d.ellipse([706, 420, 754, 468], fill=(250, 240, 210)); d.line([(730, 444), (730, 428)], fill=(30, 30, 40), width=4); d.line([(730, 444), (742, 450)], fill=(30, 30, 40), width=4)
    for x in range(60, W, 90):  # runway lights
        glow(d, x, 716, 30, (255, 90, 80)); d.ellipse([x - 5, 711, x + 5, 721], fill=(255, 120, 110))
    deck(d, (226, 238, 252), (255, 110, 100), (178, 198, 226), "SANTA'S AURORA RUNWAY")
    return img

def antarctica(level):
    if level == 0:  # sub-glacial sapphire cavern
        img, d, rng = new(94, (8, 26, 54), (22, 74, 120), (10, 34, 66))
        for x in range(-60, W, 210):
            d.polygon([(x, 0), (x + 70, 300 + (x % 170)), (x + 140, 0)], fill=(52, 130, 190))
            d.polygon([(x + 30, 0), (x + 70, 220 + (x % 120)), (x + 110, 0)], fill=(110, 190, 235))
        glow(d, 768, 330, 260, (90, 190, 255))
        for x in range(120, W, 180): d.polygon([(x, GROUND), (x + 26, GROUND - rng.randint(90, 190)), (x + 52, GROUND)], fill=(130, 205, 245))
        deck(d, (58, 128, 188), (190, 235, 255), (30, 76, 128), "SAPPHIRE ICE CAVERN")
        return img
    img, d, rng = new(90, (10, 20, 52), (44, 84, 128), (196, 224, 246))
    stars(d, rng, 130, 320); aurora(d, rng, [(60, 230, 190, 54), (90, 170, 255, 42)])
    for (x, y, s) in [(120, 620, 1.2), (520, 660, 0.8), (1060, 630, 1.4), (1380, 670, 0.9)]:  # icebergs
        d.polygon([(x, y), (x + 70 * s, y - 120 * s), (x + 150 * s, y - 60 * s), (x + 210 * s, y)], fill=(214, 236, 252))
        d.polygon([(x + 70 * s, y - 120 * s), (x + 150 * s, y - 60 * s), (x + 120 * s, y)], fill=(160, 205, 238))
    for x in range(620, 940, 64):  # McMurdo-style red research station on stilts
        d.rectangle([x, 560, x + 52, 640], fill=(178, 52, 44)); d.rectangle([x + 8, 576, x + 24, 596], fill=(255, 214, 130))
        d.line([(x + 10, 640), (x + 10, 676)], fill=(90, 60, 50), width=5); d.line([(x + 42, 640), (x + 42, 676)], fill=(90, 60, 50), width=5)
    for i in range(7):  # penguins
        x, y = 180 + i * 62, 700 + (i % 3) * 9
        d.ellipse([x, y - 34, x + 20, y], fill=(14, 22, 36)); d.ellipse([x + 5, y - 24, x + 15, y - 4], fill=(246, 250, 255))
        d.polygon([(x + 18, y - 28), (x + 27, y - 24), (x + 18, y - 21)], fill=(245, 158, 11))
    deck(d, (228, 240, 252), (120, 190, 235), (180, 205, 235), "MCMURDO ICE SHELF")
    return img

PAINTINGS = {
    "paris_l2": lambda: paris(2), "paris_l1": lambda: paris(1), "paris_l0": lambda: paris(0),
    "rome_l1": lambda: rome(1), "rome_l0": lambda: rome(0),
    "times_l1": lambda: times(1), "times_l0": lambda: times(0),
    "tokyo_l3": lambda: tokyo(3), "tokyo_l2": lambda: tokyo(2), "tokyo_l1": lambda: tokyo(1), "tokyo_l0": lambda: tokyo(0),
    "giza_l0": giza,
    "dubai_l3": lambda: dubai(3), "dubai_l2": lambda: dubai(2), "dubai_l1": lambda: dubai(1), "dubai_l0": lambda: dubai(0),
    "north_pole_l1": lambda: north(1), "north_pole_l0": lambda: north(0),
    "antarctica_l1": lambda: antarctica(1), "antarctica_l0": lambda: antarctica(0),
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for key, paint in PAINTINGS.items():
        path = os.path.normpath(os.path.join(OUT, key + ".png"))
        paint().save(path, optimize=True)
        print("painted", path)
