"""
Prepares the Jet d'Eau scene plate from the supplied reference photograph
(public/JetDeauView.jpeg, the user's own AI-generated reference image).

The baked-in fountain and its reflection streak are removed so that the water and its
illumination can be rendered separately and recoloured at runtime.
Method: row-wise interpolation across the removed region + texture borrowed from the
neighbouring sky / water, then a 2x Lanczos upscale with light sharpening.
Run with a Python that has pillow, numpy, opencv-python-headless.
"""
import numpy as np
from PIL import Image, ImageFilter

SRC = 'public/JetDeauView.jpeg'
OUT = 'public/images/jet-deau-plate.jpg'

im = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32)
H, W, _ = im.shape
out = im.copy()

def edge(y, x0, x1):
    return im[y, x0:x1].mean(axis=0)

def fill_rows(y0, y1, xl_fn, xr_fn, tex_dx, feather=6):
    for y in range(y0, y1):
        xl, xr = int(xl_fn(y)), int(xr_fn(y))
        n = xr - xl
        if n <= 2:
            continue
        a = edge(y, max(0, xl - 7), xl - 1)          # clean pixels left of the gap
        b = edge(y, xr + 1, min(W, xr + 8))          # clean pixels right of the gap
        t = np.linspace(0, 1, n)[:, None]
        base = a * (1 - t) + b * t
        # texture: take the neighbouring strip (mirrored) and keep only its detail
        src = im[y, tex_dx:tex_dx + n][::-1] if tex_dx >= 0 else im[y, xl + tex_dx:xl + tex_dx + n][::-1]
        if len(src) == n:
            detail = src - src.mean(axis=0)
            base = base + detail * 0.7
        # feathered blend at both ends
        w = np.ones(n)
        k = min(feather, n // 2)
        w[:k] = np.linspace(0.0, 1.0, k)
        w[-k:] = np.linspace(1.0, 0.0, k)
        out[y, xl:xr] = out[y, xl:xr] * (1 - w[:, None]) + base * w[:, None]

# 1) the plume itself: trapezoid, narrow at the top, widening to the base
left = lambda y: 186
right = lambda y: 250 + (y - 40) * (326 - 250) / (472 - 40)
fill_rows(30, 474, left, right, tex_dx=-120)          # texture from the left of the gap

# 2) mist and base glow over the water and jetty, then the long bright reflection streak
fill_rows(430, 490, lambda y: 184, lambda y: 330, tex_dx=-140)
fill_rows(486, 680, lambda y: 186, lambda y: 228, tex_dx=-40)

img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
# quiet any residual seams
img = img.filter(ImageFilter.GaussianBlur(0.0))
img = img.resize((W * 2, H * 2), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.6, percent=60, threshold=2))
img.save(OUT, quality=90, optimize=True)
print('saved', OUT, img.size)
