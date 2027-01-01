"""Draws the pale line-art behind the tree: src/art/house.svg, oak.svg and flourish.svg. Needs only Python. Run: python tools/make-art.py"""
import math, random
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'src' / 'art'
INK = '#e4d9c4'
R = random.Random(7)


def svg(name, w, h, body):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" fill="none" stroke="{INK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">{"".join(body)}</svg>\n', newline='\n')


n = lambda v: f'{v:.0f}' if abs(v - round(v)) < .05 else f'{v:.1f}'
pt = lambda x, y: f'{n(x)} {n(y)}'
path = lambda d, extra='': f'<path d="{d}"{extra}/>'
poly = lambda *p, fill='#fff': path('M' + 'L'.join(pt(*q) for q in p) + 'Z', f' fill="{fill}"')
line = lambda *p: path('M' + 'L'.join(pt(*q) for q in p))


def leaves(cx, cy, rx, ry, size=13, shade=True):
    """A clump of leaves: a scalloped edge, with curls inside that get denser towards the lower right."""
    count = max(7, int(math.pi * (rx + ry) / size))
    edge = []
    for i in range(count):
        a = 2 * math.pi * i / count + R.uniform(-.12, .12)
        k = R.uniform(.9, 1.08)
        edge.append((cx + rx * k * math.cos(a), cy + ry * k * math.sin(a)))
    d = 'M' + pt(*edge[0])
    for i in range(count):
        (x1, y1), (x2, y2) = edge[i], edge[(i + 1) % count]
        r = math.hypot(x2 - x1, y2 - y1) * R.uniform(.52, .62)
        d += f'A{n(r)} {n(r)} 0 0 1 {pt(x2, y2)}'
    out = [path(d + 'Z', ' fill="#fff"')]
    curls = ''
    for _ in range(int(rx * ry / (size * 3.2)) if shade else 0):
        a, k = R.uniform(0, 2 * math.pi), math.sqrt(R.random()) * .88
        x, y = cx + rx * k * math.cos(a), cy + ry * k * math.sin(a)
        if R.random() > .5 + .5 * ((x - cx) / rx + (y - cy) / ry) / 1.4:
            continue
        s, bumps = R.uniform(4, 6.5), R.choice((1, 2, 2, 3))
        turn = R.uniform(-.9, .9)
        curls += f'M{pt(x, y)}' + ''.join(f'a{n(s * .55)} {n(s * .55)} 0 0 1 {pt(s * math.cos(turn + i * .5), s * math.sin(turn + i * .5))}' for i in range(bumps))
    return out + ([path(curls)] if curls else [])


def grass(x1, x2, y):
    d = ''
    x = x1
    while x < x2:
        h = R.uniform(5, 14)
        d += f'M{pt(x, y + R.uniform(-2, 3))}q{pt(R.uniform(-3, 3), -h * .6)} {pt(R.uniform(-5, 5), -h)}'
        x += R.uniform(5, 13)
    return [path(d)]


def hatch(x1, y1, x2, y2, step, slope=0):
    """Broken horizontal boards between two edges."""
    d, y = '', y1
    while y < y2:
        x = x1
        while x < x2 - 4:
            e = min(x2, x + R.uniform(18, 70))
            d += f'M{pt(x, y)}L{pt(e, y + slope)}'
            x = e + R.uniform(3, 26)
        y += step
    return [path(d, ' stroke-width="1"')]


def window(x, y, w, h, arch=False):
    top = f'M{pt(x, y + h)}V{n(y)}' + (f'Q{pt(x + w / 2, y - w * .55)} {pt(x + w, y)}' if arch else f'H{n(x + w)}') + f'V{n(y + h)}Z'
    m = 4
    return [path(top, ' fill="#fff"'), path(f'M{pt(x + m, y + h - m)}V{n(y + m)}H{n(x + w - m)}V{n(y + h - m)}ZM{pt(x + w / 2, y + m)}V{n(y + h - m)}M{pt(x + m, y + h / 2)}H{n(x + w - m)}'),
            path(f'M{pt(x - 4, y + h)}H{n(x + w + 4)}v5H{n(x - 4)}Z', ' fill="#fff"')]


def roof(pts, ridge, eave, step=15):
    """Shingles: rows of short strokes between the ridge (x1, x2, y) and the eave (x1, x2, y)."""
    out, d = [poly(*pts)], ''
    (a1, a2, ya), (b1, b2, yb) = ridge, eave
    rows = int((yb - ya) / step)
    for i in range(1, rows):
        t = i / rows
        x1, x2, y = a1 + (b1 - a1) * t + 3, a2 + (b2 - a2) * t - 3, ya + (yb - ya) * t
        d += f'M{pt(x1, y)}H{n(x2)}'
        x = x1 + R.uniform(4, 16)
        while x < x2:
            if R.random() < .6:
                d += f'M{pt(x, y)}v{n(step * .7)}'
            x += R.uniform(9, 20)
    return out + [path(d, ' stroke-width="1"')]


def house():
    b = []
    for c in [(40, 560, 75, 66), (660, 585, 84, 72), (120, 500, 60, 50), (722, 645, 66, 54)]:
        b += leaves(*c)
    # Main block, its roof and chimney
    b += [poly((452, 205), (452, 118), (478, 118), (478, 205)), line((446, 118), (484, 118)), line((446, 110), (484, 110), (484, 118)), line((446, 110), (446, 118))]
    b += [poly((215, 330), (620, 330), (620, 690), (215, 690))]
    b += hatch(222, 345, 614, 684, 9)
    b += roof([(300, 178), (540, 178), (650, 334), (190, 334)], (300, 540, 178), (190, 650, 334))
    # Front gable
    b += [poly((430, 690), (430, 318), (520, 196), (610, 318), (610, 690))] + hatch(436, 330, 604, 684, 9)
    b += [path('M412 340L520 190L628 340L616 346L520 212L424 346Z', ' fill="#fff"'), path('M470 296h100M482 280h76M496 262h48M520 212v84')]
    b += window(462, 352, 42, 74) + window(536, 352, 42, 74) + window(500, 226, 0.1, 0.1)[:0]
    # Turret with a tall pointed roof
    b += [poly((150, 690), (150, 300), (290, 300), (290, 690))] + hatch(155, 312, 285, 684, 9)
    b += [line((185, 300), (185, 690)), line((255, 300), (255, 690))]
    b += [path('M220 62C212 150 180 240 128 304H312C260 240 228 150 220 62Z', ' fill="#fff"')]
    d = ''
    for i in range(1, 15):
        t = i / 15
        y = 62 + 242 * t
        half = 92 * t ** 1.55
        d += f'M{pt(220 - half, y)}Q{pt(220, y + 9 * t)} {pt(220 + half, y)}'
    for k in (-.62, -.3, 0, .3, .62):
        d += f'M220 66Q{pt(220 + k * 30, 190)} {pt(220 + k * 92, 304)}'
    b += [path(d, ' stroke-width="1"'), path('M220 62V34M214 46h12'), '<circle cx="220" cy="30" r="5" fill="#fff"/>', path('M122 304H318v10H122Z', ' fill="#fff"')]
    d = ''.join(f'M{n(x)} 314v9' for x in range(132, 312, 10))
    b += [path(d)]
    b += window(197, 346, 46, 82, True) + window(158, 352, 20, 74) + window(262, 352, 20, 74)
    # Porch: roof, balcony rail, posts, door and steps
    b += roof([(150, 470), (600, 470), (636, 516), (118, 516)], (150, 600, 470), (118, 636, 516), 12)
    b += [path('M118 516H636v9H118Z', ' fill="#fff"'), poly((130, 525), (624, 525), (624, 690), (130, 690))]
    b += window(168, 556, 44, 92) + window(250, 556, 44, 92) + window(506, 556, 44, 92)
    b += [path('M372 690V566Q405 536 438 566V690Z', ' fill="#fff"'), path('M381 690V572Q405 550 429 572V690M405 560V690M388 590h10v34h-10zM412 590h10v34h-10zM388 640h10v38h-10zM412 640h10v38h-10z'), '<circle cx="425" cy="632" r="2.4"/>']
    for x in (136, 228, 330, 466, 572, 610):
        b += [path(f'M{x} 525h12V690h-12ZM{x - 4} 533h20M{x - 4} 680h20', ' fill="#fff"'), path(f'M{x + 12} 548q20-2 26-22M{x} 548q-20-2-26-22')]
    d = 'M148 642H330M148 682H330M478 642H610M478 682H610'
    for x in [*range(156, 330, 11), *range(486, 610, 11)]:
        d += f'M{x} 642v40'
    b += [path(d)]
    for i in range(4):
        b += [path(f'M{352 - i * 9} {690 + i * 9}H{458 + i * 9}v9H{352 - i * 9}Z', ' fill="#fff"')]
    # Bushes in front
    for c in [(30, 665, 62, 50), (118, 690, 58, 40), (205, 706, 52, 32), (282, 712, 44, 28), (540, 704, 62, 36), (632, 682, 66, 52), (716, 704, 62, 42)]:
        b += leaves(*c, size=12)
    b += grass(0, 800, 744)
    # A moth, top left
    b += [f'<g transform="translate(112 176) rotate(-18)">{path("M0 0C-14-26-44-34-52-22C-54-6-30 8 0 6C30 8 54-6 52-22C44-34 14-26 0 0Z" , "")}{path("M0 6C-20 8-32 20-24 30C-14 34-4 20 0 10C4 20 14 34 24 30C32 20 20 8 0 6M0-6V18M0-6q-6-14-14-16M0-6q6-14 14-16M-44-20q18 4 40 20M44-20q-18 4-40 20M-38-8q16 4 34 10M38-8q-16 4-34 10")}</g>']
    svg('house.svg', 800, 750, b)


def oak():
    b = []
    for c in [(94, 620, 74, 58), (690, 600, 90, 78)]:
        b += leaves(*c)
    clumps = [(360, 130, 120, 74), (250, 180, 100, 72), (480, 170, 112, 76), (150, 270, 94, 70), (590, 260, 104, 78), (330, 240, 120, 78), (460, 280, 110, 74),
              (90, 370, 82, 58), (660, 370, 92, 66), (220, 350, 100, 62), (560, 380, 96, 60), (150, 440, 74, 42), (630, 455, 78, 44)]
    for c in clumps[:3]:
        b += leaves(*c)
    # Trunk and limbs, over the back leaves and under the front ones
    b += [path('M300 700C338 650 346 590 340 520C332 470 280 430 214 400L232 384C290 408 336 430 356 466C356 410 340 350 310 300L332 292C362 340 378 390 384 440C396 390 420 340 462 300L480 312C446 356 428 404 424 458C456 420 510 400 572 392L580 410C512 424 452 462 438 524C434 590 446 650 496 700C450 686 430 690 400 708C370 690 340 690 300 700Z', ' fill="#fff"')]
    d = ''
    for i in range(52):
        t = R.random()
        x = 346 + 84 * t + R.uniform(-3, 3)
        y = R.uniform(470, 640)
        d += f'M{pt(x, y)}q{pt(R.uniform(-5, 5), 18)} {pt((t - .5) * 10, R.uniform(28, 62))}'
    d += 'M384 560q-12 14 0 30q12-16 0-30M378 552q-22 24 4 48'
    b += [path(d)]
    for c in clumps[3:]:
        b += leaves(*c)
    for c in [(250, 690, 60, 36), (540, 690, 72, 42), (640, 690, 74, 50), (745, 694, 60, 48), (150, 694, 66, 40), (74, 702, 58, 36)]:
        b += leaves(*c, size=12)
    b += grass(0, 800, 744)
    # A rose by the trunk and a butterfly above
    b += [path('M206 628c-16-4-20-20-8-28c2-14 20-18 28-8c14-2 22 14 12 24c2 14-20 22-32 12Z', ' fill="#fff"'), path('M210 620c-8-6-4-18 6-18c10-2 16 8 10 16c-6 6-14 2-12-5c2-5 8-4 8 0M216 632q6 26-4 56M218 654q16-16 30-8q-12 14-30 8M214 668q-16-12-28-4q12 14 28 4')]
    b += [f'<g transform="translate(96 150) rotate(-20)">{path("M0 0C-4-34-30-44-40-34C-46-18-26 2 0 8C-22 6-34 18-28 30C-16 38-2 22 0 8M0 0C10-30 24-40 32-32C36-16 20 2 0 8C18 10 24 22 18 30C8 34 0 20 0 8M0-4V20M0-4q-3-12-9-15M0-4q4-10 9-13M-32-28q14 8 30 32M26-26q-12 8-24 30")}</g>']
    svg('oak.svg', 800, 750, b)


def flourish():
    """An acanthus scroll for a corner."""
    leaf = 'M0 0C-10-16-6-34 8-46C8-38 14-34 20-36C18-28 22-24 28-24C22-18 22-12 26-8C16-10 6-8 0 0ZM0 0C4-16 8-28 12-38M5-16q8-6 15-8M3-8q8-4 15-3'
    at = lambda x, y, a, s=1.0, flip=1: f'<g transform="translate({x} {y}) rotate({a}) scale({n(s * flip)} {n(s)})">{path(leaf, chr(32) + chr(102) + "ill=" + chr(34) + "#f4eee2" + chr(34))}</g>'
    b = [path('M92 196C40 176 22 128 48 96C66 74 102 78 106 104C108 124 84 132 76 118C72 108 82 100 90 106M92 196C132 186 152 158 142 130C136 112 112 112 110 130C110 142 124 144 128 134M48 96C26 78 24 40 54 26C78 16 98 36 88 54C80 66 64 60 66 48M106 104C112 76 132 58 158 62', ' stroke-width="4"')]
    b += [at(44, 100, -50, .9, -1), at(40, 138, -70, .9, -1), at(62, 176, -110, .85, -1), at(142, 136, 60, .85), at(122, 178, 100, .8), at(104, 92, 20, 1.0), at(34, 48, -40, .8, -1), at(156, 62, 70, .7), at(84, 30, 30, .8)]
    svg('flourish.svg', 200, 220, b)


house(); oak(); flourish()
