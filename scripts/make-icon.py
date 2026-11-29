"""生成应用图标：白底 + 黑色「白」字。

不靠字体自报的边界（TTC 字体经常报错，导致字被裁），
而是把字渲染出来、按真实墨迹裁剪、再等比放到画布中央。
"""

from PIL import Image, ImageDraw, ImageFont
import sys

S = 512
text = "白"

candidates = [
    "C:/Windows/Fonts/simkai.ttf",
    "C:/Windows/Fonts/STKAITI.TTF",
    "C:/Windows/Fonts/STXINGKA.TTF",
    "C:/Windows/Fonts/msyhbd.ttc",
]
font = None
for c in candidates:
    try:
        # 先在大画布上渲染，尺寸给足，后面再缩
        font = ImageFont.truetype(c, S * 2)
        print("font:", c)
        break
    except Exception:
        continue

if font is None:
    raise SystemExit("no usable font")

# 大画布渲染，取真实墨迹范围
W = S * 4
canvas = Image.new("L", (W, W), 0)
d = ImageDraw.Draw(canvas)
d.text((W // 2, W // 2), text, font=font, fill=255, anchor="mm")

ink = canvas.getbbox()
if not ink:
    raise SystemExit("nothing rendered")
glyph = canvas.crop(ink)

# 等比缩放到画布 66%，四周留边
target = int(S * 0.66)
gw, gh = glyph.size
scale = min(target / gw, target / gh)
nw, nh = max(1, int(gw * scale)), max(1, int(gh * scale))
glyph = glyph.resize((nw, nh), Image.LANCZOS)

# 按墨迹质心居中（楷体字形左右不对称，用包围盒会偏）
px = glyph.load()
sum_w = 0
sum_x = 0.0
sum_y = 0.0
for y in range(nh):
    for x in range(nw):
        v = px[x, y]
        if v:
            sum_w += v
            sum_x += v * x
            sum_y += v * y
if sum_w == 0:
    raise SystemExit("glyph is blank")
cx = sum_x / sum_w
cy = sum_y / sum_w

img = Image.new("RGB", (S, S), (255, 255, 255))
black = Image.new("RGB", (nw, nh), (16, 14, 13))
img.paste(black, (int(round(S / 2 - cx)), int(round(S / 2 - cy))), glyph)

out = sys.argv[1] if len(sys.argv) > 1 else "icon.ico"
img.save(
    out,
    format="ICO",
    sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
)
print("written:", out)
