"""Tạo lưới đường xe máy cho lib/duong-di.js từ dữ liệu của tai-overture.py.

Chạy: python ve-luoi-duong.py THU_MUC_TAM ../../lib/luoi-duong.json.gz
"""
import gzip
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

import pyarrow.parquet as pq
import shapely
from shapely.ops import substring

# Tốc độ xe máy ước tính, km/giờ, đã tính cả lúc chậm lại ở ngã rẽ và khu dân cư.
SPEED = {'trunk': 45, 'primary': 40, 'secondary': 36, 'tertiary': 32, 'unclassified': 26, 'residential': 20,
         'living_street': 15, 'service': 15, 'unknown': 15, 'track': 12, 'path': 10}
MOTORBIKE = {'motorcycle', 'motor_vehicle', 'vehicle'}
LAT = 20.25
METRES_LAT = 110574 + 1.2 * math.sin(math.radians(LAT)) ** 2 * 1000
METRES_LNG = 111320 * math.cos(math.radians(LAT))


def directions(row):
    """Xe máy có đi được xuôi và ngược chiều vẽ của đoạn này không."""
    allowed = {'forward': True, 'backward': True}
    for rule in row['access_restrictions'] or []:
        when = rule.get('when') or {}
        if when.get('mode') and not MOTORBIKE & set(when['mode']):
            continue
        if any(when.get(key) for key in ('during', 'using', 'recognized', 'vehicle')):
            continue
        for heading in [when['heading']] if when.get('heading') else ['forward', 'backward']:
            allowed[heading] = rule['access_type'] != 'denied'
    return allowed['forward'], allowed['backward']


def pieces(row):
    """Cắt đoạn đường tại các điểm nối, trả về (nút đầu, nút cuối, hình dạng)."""
    line = shapely.transform(shapely.from_wkb(row['geometry']), lambda c: c * [METRES_LNG, METRES_LAT])
    stops = sorted((stop['at'], stop['connector_id']) for stop in row['connectors'])
    for (start, first), (end, last) in zip(stops, stops[1:]):
        part = substring(line, start, end, normalized=True)
        if part.geom_type == 'LineString' and part.length > 0:
            yield first, last, part.simplify(4)


edges = []
for row in pq.read_table(Path(sys.argv[1]) / 'segment.parquet').to_pylist():
    if row['subtype'] != 'road' or row['class'] not in SPEED:
        continue
    forward, backward = directions(row)
    if forward or backward:
        edges += [(first, last, part, SPEED[row['class']], forward, backward) for first, last, part in pieces(row)]

# Chỉ giữ mạng đường lớn nhất, bỏ các mẩu đường rời không nối với đâu.
parent = {}


def root(node):
    parent.setdefault(node, node)
    while parent[node] != node:
        parent[node] = parent[parent[node]]
        node = parent[node]
    return node


for first, last, *_ in edges:
    parent[root(first)] = root(last)
sizes = defaultdict(int)
for first, *_ in edges:
    sizes[root(first)] += 1
main = max(sizes, key=sizes.get)
edges = [edge for edge in edges if root(edge[0]) == main]

numbers = {}
packed = []
for first, last, part, speed, forward, backward in edges:
    points = [(round(x / METRES_LNG * 1e5), round(y / METRES_LAT * 1e5)) for x, y in part.coords]
    deltas = [points[0][0], points[0][1]]
    for before, after in zip(points, points[1:]):
        deltas += [after[0] - before[0], after[1] - before[1]]
    packed.append([numbers.setdefault(first, len(numbers)), numbers.setdefault(last, len(numbers)), speed,
                   int(forward) + 2 * int(backward), round(part.length), *deltas])

text = json.dumps({'nodes': len(numbers), 'edges': packed}, separators=(',', ':'))
Path(sys.argv[2]).write_bytes(gzip.compress(text.encode(), 9, mtime=0))
print(len(numbers), 'nút,', len(packed), 'đoạn,', Path(sys.argv[2]).stat().st_size // 1024, 'KB')
