# -*- coding: utf-8 -*-
l1=[]; l2=[]
for hi in range(0xB0,0xF8):
    for lo in range(0xA1,0xFF):
        try:
            ch=bytes([hi,lo]).decode('gb2312')
        except Exception:
            continue
        if hi<=0xD7: l1.append(ch)
        else: l2.append(ch)
out='// GB2312 汉字表（构建期生成）\n'
out+='export const GB2312_L1 = '+repr(''.join(l1)).replace("'",'"')+';\n'
out+='export const GB2312_L2 = '+repr(''.join(l2)).replace("'",'"')+';\n'
import io
with io.open(r'C:\Users\29658\Doubao\chats\2026-12-28\new-chat-2\oled-glyph-studio\packages\glyph-core\src\gb2312.ts','w',encoding='utf-8') as f: f.write(out)
print('L1',len(l1),'L2',len(l2))
