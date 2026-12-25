"""Cắt ảnh vệ tinh Sentinel-2 và độ cao thành ô bản đồ.

Chạy: python cat-anh-dia-hinh.py ../../public/ban-do-nen
"""
import io
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import mercantile
import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.vrt import WarpedVRT

# Đổi hai vùng này thì đổi cả AREA và DETAIL trong public/nen-ban-do.js.
WIDE = (105.48, 19.98, 106.16, 20.62)
DETAIL = (105.80, 20.14, 106.03, 20.35)
ZOOMS = [(z, WIDE) for z in range(8, 12)] + [(z, DETAIL) for z in range(12, 15)]
# Ngày 27/4/2024: trời quang, lúa còn xanh.
SCENES = [f'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/48/Q/{square}/2024/4/S2A_48Q{square}_20240427_0_L2A/TCI.tif'
          for square in ('WH', 'XH')]
HEIGHTS = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png'
EMPTY = (84, 104, 84)
SIZE = 256

target = Path(sys.argv[1])


def tile_path(folder, z, x, y, ending):
    path = target / folder / str(z) / str(x) / f'{y}.{ending}'
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def satellite(scenes, z, box):
    tiles = list(mercantile.tiles(*box, [z]))
    left, right = min(t.x for t in tiles), max(t.x for t in tiles)
    top, bottom = min(t.y for t in tiles), max(t.y for t in tiles)
    first, last = mercantile.xy_bounds(left, top, z), mercantile.xy_bounds(right, bottom, z)
    width, height = (right - left + 1) * SIZE, (bottom - top + 1) * SIZE
    image, filled = np.zeros((3, height, width), 'uint8'), np.zeros((height, width), bool)
    for scene in scenes:
        with WarpedVRT(scene, crs='EPSG:3857', width=width, height=height,
                       transform=from_bounds(first.left, last.bottom, last.right, first.top, width, height),
                       resampling=Resampling.average if z < 13 else Resampling.cubic) as warped:
            data = warped.read()
        usable = (data.min(0) > 0) & ~filled
        image[:, usable] = data[:, usable]
        filled |= usable
    # Ảnh gốc tối, nên làm sáng vùng tối và tăng nhẹ độ đậm màu.
    light = (image.astype('float32') / 255) ** 0.72
    grey = light.mean(0, keepdims=True)
    image = np.clip((grey + (light - grey) * 1.12) * 260, 0, 255).astype('uint8')
    image[:, ~filled] = np.array(EMPTY, 'uint8')[:, None]
    image = np.moveaxis(image, 0, 2)
    for t in tiles:
        row, column = (t.y - top) * SIZE, (t.x - left) * SIZE
        Image.fromarray(image[row:row + SIZE, column:column + SIZE]).save(
            tile_path('anh', z, t.x, t.y, 'webp'), quality=74, method=5)


def height(t):
    with urllib.request.urlopen(HEIGHTS.format(t.z, t.x, t.y), timeout=30) as response:
        pixels = np.array(Image.open(io.BytesIO(response.read())).convert('RGB')).astype('int32')
    # Làm tròn tới 1 m để tệp nhỏ đi. 32768 là mực nước biển trong kiểu mã hoá terrarium.
    metres = np.maximum(np.round(pixels[..., 0] * 256 + pixels[..., 1] + pixels[..., 2] / 256), 32768).astype('int32')
    packed = np.stack([metres // 256, metres % 256, np.zeros_like(metres)], -1).astype('uint8')
    Image.fromarray(packed).save(tile_path('dia-hinh', t.z, t.x, t.y, 'webp'), lossless=True, quality=75, exact=True)


opened = [rasterio.open(url) for url in SCENES]
for zoom, box in ZOOMS:
    satellite(opened, zoom, box)
    print('ảnh', zoom, flush=True)
with ThreadPoolExecutor(16) as pool:
    print('độ cao', len(list(pool.map(height, mercantile.tiles(*WIDE, range(8, 13))))), 'ô')
