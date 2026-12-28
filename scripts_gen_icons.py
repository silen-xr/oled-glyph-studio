# -*- coding: utf-8 -*-
import struct, zlib, os, io

ROOT = os.path.dirname(os.path.abspath(__file__))
ICON_DIR = os.path.join(ROOT, 'apps', 'desktop', 'src-tauri', 'icons')
os.makedirs(ICON_DIR, exist_ok=True)

PAT = [
    "01111110",
    "11000011",
    "10100101",
    "10011001",
    "10011001",
    "10100101",
    "11000011",
    "01111110",
]
BG = (37, 99, 235, 255)   # accent blue
FG = (255, 255, 255, 255)

def make_png(size):
    px = bytearray()
    cell = size / 8.0
    for y in range(size):
        px.append(0)  # filter type 0
        gy = int(y / cell)
        for x in range(size):
            gx = int(x / cell)
            on = PAT[gy][gx] == '1'
            c = FG if on else BG
            px += bytes(c)
    def chunk(typ, data):
        return struct.pack('>I', len(data)) + typ + data + struct.pack('>I', zlib.crc32(typ + data) & 0xffffffff)
    ihdr = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    raw = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', zlib.compress(bytes(px), 9)) + chunk(b'IEND', b'')
    return raw

sizes = [16, 32, 48, 128, 256]
pngs = {s: make_png(s) for s in sizes}
for s in sizes:
    name = 'icon.png' if s == 256 else f'{s}x{s}.png'
    with open(os.path.join(ICON_DIR, name), 'wb') as f:
        f.write(pngs[s])

# ICO（内嵌 PNG）
entries = b''
offset = 6 + 16 * len(sizes)
imgs = b''
for s in sizes:
    data = pngs[s]
    w = 0 if s >= 256 else s
    entries += struct.pack('<BBBBHHII', w, w, 0, 0, 1, 32, len(data), offset)
    imgs += data
    offset += len(data)
ico = struct.pack('<HHH', 0, 1, len(sizes)) + entries + imgs
with open(os.path.join(ICON_DIR, 'icon.ico'), 'wb') as f:
    f.write(ico)
print('icons:', sorted(os.listdir(ICON_DIR)))