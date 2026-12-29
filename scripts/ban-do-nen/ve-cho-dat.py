"""Đánh dấu chỗ nào là nước, đất trống, hay gần nhà cửa, để vị trí gần đúng của chỗ ở không rơi xuống hồ.

Chạy: python ve-cho-dat.py THU_MUC_TAM ../../lib/cho-dat.bin.gz
Mỗi ô vuông 0,0002 độ (khoảng 21 m) là 2 bit: 0 nước hoặc sát mép nước, 1 đất, 2 gần nhà. Hàng đầu ở phía nam.
"""
import gzip
import sys
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import shapely
from PIL import Image, ImageDraw, ImageFilter

WEST, SOUTH, WIDTH, HEIGHT, STEP = 105.69, 20.06, 2408, 2652, 0.0002
FINE = 2
source, target = Path(sys.argv[1]), Path(sys.argv[2])


def read(kind, *columns):
    table = pq.read_table(source / f'{kind}.parquet', columns=['geometry', *columns])
    return table, shapely.from_wkb(table['geometry'].to_numpy(zero_copy_only=False))


def pixels(points):
    return (np.asarray(points) - [WEST, SOUTH]) / STEP * FINE


table, shapes = read('water', 'subtype')
wet = shapes[~np.isin(table['subtype'].to_pylist(), ['physical', 'human_made', 'spring'])]
water = Image.new('L', (WIDTH * FINE, HEIGHT * FINE))
for part in shapely.get_parts(wet):
    if part.geom_type != 'Polygon':
        continue
    # Đảo giữa hồ là đất, nên vẽ từng hồ vào hình riêng rồi mới gộp.
    ring = pixels(shapely.get_coordinates(part.exterior))
    left, bottom = np.floor(ring.min(axis=0)).astype(int) - 1
    right, top = np.ceil(ring.max(axis=0)).astype(int) + 2
    one = Image.new('L', (right - left, top - bottom))
    pen = ImageDraw.Draw(one)
    pen.polygon([tuple(point) for point in ring - [left, bottom]], fill=1, outline=1)
    for hole in part.interiors:
        pen.polygon([tuple(point) for point in pixels(shapely.get_coordinates(hole)) - [left, bottom]], fill=0, outline=1)
    water.paste(1, (left, bottom), one.point(lambda value: value * 255))
# Lùi khỏi mép nước khoảng 20 m, vì chấm trên bản đồ to hơn một điểm.
water = np.asarray(water.filter(ImageFilter.MaxFilter(5))).reshape(HEIGHT, FINE, WIDTH, FINE).max(axis=(1, 3))

_, shapes = read('building')
column, row = np.floor(pixels(shapely.get_coordinates(shapely.centroid(shapes))) / FINE).astype(int).T
inside = (column >= 0) & (column < WIDTH) & (row >= 0) & (row < HEIGHT)
houses = np.zeros((HEIGHT, WIDTH), np.uint8)
houses[row[inside], column[inside]] = 1
houses = np.asarray(Image.fromarray(houses).filter(ImageFilter.MaxFilter(3)))

level = np.where(water, 0, np.where(houses, 2, 1)).astype(np.uint8).reshape(-1, 4)
packed = level[:, 0] | level[:, 1] << 2 | level[:, 2] << 4 | level[:, 3] << 6
target.write_bytes(gzip.compress(packed.astype(np.uint8).tobytes(), 9, mtime=0))
print({name: f'{(level == value).mean():.1%}' for value, name in enumerate(['nước', 'đất', 'gần nhà'])}, target.stat().st_size // 1024, 'KB')
