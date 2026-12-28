# -*- coding: utf-8 -*-
"""BDF -> 紧凑 JSON（供 glyph-core loadBitmapFontJson）。
用法: python scripts_bdf2json.py <src.bdf> <dst.json> <字体名> [pixelSize]
不带参数时沿用方舟像素 12px 的默认路径（向后兼容）。
"""
import io, json, base64, math, os, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
DEFAULT_SRC = os.path.join(ROOT, 'assets', 'fonts', 'ark12-bdf', 'ark-pixel-12px-monospaced-zh_hans.bdf')
DEFAULT_DST = os.path.join(ROOT, 'apps', 'web', 'src', 'assets', 'ark-pixel-12px.json')

src = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SRC
dst = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_DST
name = sys.argv[3] if len(sys.argv) > 3 else '方舟像素 12px'
fallback_size = int(sys.argv[4]) if len(sys.argv) > 4 else 12

ascent = descent = size = 0
glyphs = {}
with io.open(src, 'r', encoding='utf-8') as f:
    lines = f.read().splitlines()
i = 0
while i < len(lines):
    l = lines[i]; i += 1
    if l.startswith('FONT_ASCENT'): ascent = int(l.split()[1])
    elif l.startswith('FONT_DESCENT'): descent = int(l.split()[1])
    elif l.startswith('SIZE'): size = int(l.split()[1])
    elif l.startswith('STARTCHAR'):
        enc = -1; adv = 0; w = h = x = y = 0; rows = []; inb = False
        while i < len(lines):
            t = lines[i]; i += 1
            if t.startswith('ENDCHAR'): break
            if inb:
                tt = t.strip()
                if tt and all(c in '0123456789ABCDEFabcdef' for c in tt): rows.append(tt)
                continue
            if t.startswith('ENCODING'): enc = int(t.split()[1])
            elif t.startswith('DWIDTH'): adv = int(t.split()[1])
            elif t.startswith('BBX'):
                p = t.split(); w, h, x, y = int(p[1]), int(p[2]), int(p[3]), int(p[4])
            elif t.startswith('BITMAP'): inb = True
        if enc < 0 or w <= 0 or h <= 0: continue
        rb = math.ceil(w / 8)
        raw = bytearray()
        for ry in range(h):
            hx = rows[ry] if ry < len(rows) else '0'
            hx = hx.ljust(rb * 2, '0')[:rb * 2]
            raw += bytes.fromhex(hx)
        ch = chr(enc)
        glyphs[ch] = [w, h, x, y, adv, base64.b64encode(bytes(raw)).decode('ascii')]
out = {'name': name, 'pixelSize': size or fallback_size, 'ascent': ascent, 'descent': descent, 'glyphs': glyphs}
with io.open(dst, 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
print('glyphs', len(glyphs), 'ascent', ascent, 'descent', descent, 'json KB', round(os.path.getsize(dst) / 1024, 1))