#!/usr/bin/env python3
"""Recolour the pixel-art button (img/ui/button.png, three colours) into the darker variants the app uses.
   Run after changing the art or a palette: python3 tools/make_buttons.py"""
import os
from PIL import Image
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'img', 'ui')
src = Image.open(os.path.join(H, 'button.png')).convert('RGBA')
LIGHT, FACE, SHADE = (230, 176, 117), (202, 82, 18), (115, 5, 5)          # the art's own three colours
VARIANTS = {                                                                 # name: (light, face, shade)
    'btn_dark': ((178, 104, 128), (98, 30, 58), (38, 6, 18)),               # the everyday button, in the app's wine reds
    'btn_deep': ((132, 66, 92), (62, 16, 36), (24, 3, 10)),                 # quieter still: small bar buttons, keyboard keys
    'btn_green': ((206, 247, 160), (58, 158, 82), (10, 62, 30)),            # "an update is ready"
}
for name, (l, f, s) in VARIANTS.items():
    m = {LIGHT: l, FACE: f, SHADE: s}; im = src.copy(); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a: px[x, y] = m[(r, g, b)] + (255,)
    im.save(os.path.join(H, name + '.png'), optimize=True)
src.save(os.path.join(H, 'btn.png'), optimize=True)
print('wrote', ', '.join(['btn'] + list(VARIANTS)))
