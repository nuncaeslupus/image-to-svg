"""Draws the small invented raster pictures the promo video converts.

Run once; the PNGs are committed. Low resolution on purpose, so the pixel steps
show when the picture is zoomed and the traced SVG stays sharp.
"""
from PIL import Image, ImageDraw
import random


def lighthouse():
    im = Image.new("RGB", (128, 96), (252, 214, 150))
    d = ImageDraw.Draw(im)
    for y in range(0, 52, 1):  # banded sky
        c = (250 - y // 3, 206 - y // 2, 150 + y // 2) if y < 50 else (120, 170, 200)
        d.line([(0, y), (127, y)], fill=c)
    d.ellipse([84, 24, 112, 52], fill=(255, 244, 200))  # sun
    d.rectangle([0, 52, 127, 95], fill=(34, 86, 130))  # sea
    for y in range(58, 95, 6):
        d.line([(0, y), (127, y)], fill=(52, 112, 160))
    d.polygon([(0, 70), (30, 62), (66, 72), (90, 95), (0, 95)], fill=(58, 52, 62))  # rocks
    d.polygon([(40, 64), (52, 22), (62, 22), (72, 64)], fill=(246, 244, 238))  # tower
    d.polygon([(46, 50), (66, 50), (68, 58), (44, 58)], fill=(200, 48, 48))
    d.polygon([(51, 30), (63, 30), (64, 38), (49, 38)], fill=(200, 48, 48))
    d.rectangle([50, 14, 64, 22], fill=(255, 226, 90))
    d.polygon([(48, 14), (66, 14), (57, 6)], fill=(70, 62, 78))
    d.rectangle([54, 52, 58, 64], fill=(70, 62, 78))
    return im


def cup():
    im = Image.new("RGB", (112, 112), (250, 244, 232))
    d = ImageDraw.Draw(im)
    d.ellipse([14, 88, 98, 104], fill=(214, 200, 180))
    d.rectangle([24, 40, 80, 90], fill=(222, 84, 62))
    d.ellipse([24, 84, 80, 96], fill=(222, 84, 62))
    d.ellipse([24, 34, 80, 48], fill=(120, 70, 50))
    d.arc([68, 48, 100, 80], -90, 90, fill=(222, 84, 62), width=7)
    for x in (38, 52, 66):
        d.arc([x - 6, 8, x + 6, 28], 90, 270, fill=(170, 170, 180), width=3)
    d.rectangle([24, 58, 80, 66], fill=(250, 244, 232))
    return im


def leaf():
    im = Image.new("RGB", (112, 112), (232, 244, 236))
    d = ImageDraw.Draw(im)
    d.polygon([(20, 92), (30, 40), (60, 14), (96, 20), (92, 56), (64, 88)], fill=(46, 140, 90))
    d.polygon([(20, 92), (30, 40), (60, 14), (60, 50)], fill=(32, 110, 72))
    d.line([(20, 94), (86, 28)], fill=(220, 240, 214), width=3)
    d.line([(44, 70), (60, 74)], fill=(220, 240, 214), width=2)
    d.line([(58, 54), (74, 56)], fill=(220, 240, 214), width=2)
    return im


lighthouse().save("lighthouse.png")
cup().save("cup.png")
leaf().save("leaf.png")
