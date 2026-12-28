# -*- coding: utf-8 -*-
import io, json, base64, math
src=r'C:\Users\29658\Doubao\chats\2026-12-28\new-chat-2\oled-glyph-studio\assets\fonts\ark12-bdf\ark-pixel-12px-monospaced-zh_hans.bdf'
ascent=descent=size=0
glyphs={}
with io.open(src,'r',encoding='utf-8') as f:
    lines=f.read().splitlines()
i=0
while i<len(lines):
    l=lines[i]; i+=1
    if l.startswith('FONT_ASCENT'): ascent=int(l.split()[1])
    elif l.startswith('FONT_DESCENT'): descent=int(l.split()[1])
    elif l.startswith('SIZE'): size=int(l.split()[1])
    elif l.startswith('STARTCHAR'):
        enc=-1; adv=0; w=h=x=y=0; rows=[]; inb=False
        while i<len(lines):
            t=lines[i]; i+=1
            if t.startswith('ENDCHAR'): break
            if inb:
                tt=t.strip()
                if tt and all(c in '0123456789ABCDEFabcdef' for c in tt): rows.append(tt)
                continue
            if t.startswith('ENCODING'): enc=int(t.split()[1])
            elif t.startswith('DWIDTH'): adv=int(t.split()[1])
            elif t.startswith('BBX'):
                p=t.split(); w,h,x,y=int(p[1]),int(p[2]),int(p[3]),int(p[4])
            elif t.startswith('BITMAP'): inb=True
        if enc<0 or w<=0 or h<=0: continue
        rb=math.ceil(w/8)
        raw=bytearray()
        for ry in range(h):
            hx=rows[ry] if ry<len(rows) else '0'
            hx=hx.ljust(rb*2,'0')[:rb*2]
            raw+=bytes.fromhex(hx)
        ch=chr(enc)
        glyphs[ch]=[w,h,x,y,adv,base64.b64encode(bytes(raw)).decode('ascii')]
out={'name':'方舟像素 12px','pixelSize':size or 12,'ascent':ascent,'descent':descent,'glyphs':glyphs}
dst=r'C:\Users\29658\Doubao\chats\2026-12-28\new-chat-2\oled-glyph-studio\apps\web\src\assets\ark-pixel-12px.json'
with io.open(dst,'w',encoding='utf-8') as f: json.dump(out,f,ensure_ascii=False,separators=(',',':'))
import os
print('glyphs',len(glyphs),'ascent',ascent,'descent',descent,'json KB',round(os.path.getsize(dst)/1024,1))
