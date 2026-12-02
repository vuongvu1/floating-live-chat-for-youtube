"""Draws src/icons/icon-{16,32,48,128}.png: a dark "screen" with a frosted chat panel floating on it.
Pure stdlib (no Pillow): shapes are rasterized with 4x4 supersampling. Run: python3 scripts/make-icons.py"""
import struct
import zlib
from pathlib import Path

# Shapes in a 128-unit canvas, painted in order: (kind, rect, radius, rgba)
SHAPES = [
    ('rrect', (4, 4, 124, 124), 26, (24, 28, 38, 255)),        # screen
    ('rrect', (4, 4, 124, 64), 26, (40, 52, 78, 255)),         # sky glow (top half)
    ('rect', (4, 40, 124, 64), 0, (40, 52, 78, 255)),
    ('rrect', (4, 56, 124, 124), 26, (24, 28, 38, 255)),
    ('rrect', (58, 20, 114, 108), 14, (255, 255, 255, 225)),   # floating chat panel
    ('circle', (68, 36, 76, 44), 0, (234, 67, 53, 255)),       # avatars + message lines
    ('rrect', (80, 37, 106, 43), 3, (60, 64, 72, 255)),
    ('circle', (68, 56, 76, 64), 0, (52, 168, 83, 255)),
    ('rrect', (80, 57, 100, 63), 3, (60, 64, 72, 255)),
    ('circle', (68, 76, 76, 84), 0, (66, 133, 244, 255)),
    ('rrect', (80, 77, 104, 83), 3, (60, 64, 72, 255)),
    ('rrect', (66, 94, 106, 100), 3, (60, 64, 72, 110)),       # input bar
]


def inside(kind, rect, r, x, y):
    x0, y0, x1, y1 = rect
    if not (x0 <= x < x1 and y0 <= y < y1):
        return False
    if kind == 'rect':
        return True
    if kind == 'circle':
        cx, cy, rad = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2
        return (x - cx) ** 2 + (y - cy) ** 2 <= rad ** 2
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r ** 2


def render(n, ss=4):
    rows = []
    for py in range(n):
        row = bytearray([0])
        for px in range(n):
            acc = [0.0, 0.0, 0.0, 0.0]
            for sy in range(ss):
                for sx in range(ss):
                    x = (px + (sx + 0.5) / ss) * 128 / n
                    y = (py + (sy + 0.5) / ss) * 128 / n
                    c = [0.0, 0.0, 0.0, 0.0]  # premultiplied
                    for kind, rect, r, (R, Gc, B, A) in SHAPES:
                        if inside(kind, rect, r, x, y):
                            a = A / 255
                            c = [R * a + c[0] * (1 - a), Gc * a + c[1] * (1 - a), B * a + c[2] * (1 - a), a + c[3] * (1 - a)]
                    acc = [acc[i] + c[i] for i in range(4)]
            a = acc[3] / ss / ss
            rgb = [round(acc[i] / ss / ss / a) if a else 0 for i in range(3)]
            row += bytes(rgb + [round(a * 255)])
        rows.append(bytes(row))
    return b''.join(rows)


def png(n, raw):
    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xFFFFFFFF)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


out = Path(__file__).resolve().parent.parent / 'src' / 'icons'
for n in (16, 32, 48, 128):
    (out / f'icon-{n}.png').write_bytes(png(n, render(n)))
    print(f'icon-{n}.png')
