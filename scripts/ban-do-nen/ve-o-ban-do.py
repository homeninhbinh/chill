"""Cắt dữ liệu của tai-overture.py thành các ô vector public/ban-do-nen/o/{z}/{x}/{y}.pbf, và tạo noi.json.

Chạy: python ve-o-ban-do.py THU_MUC_TAM ../../public/ban-do-nen
Mỗi ô có các lớp: dat (cây xanh, ruộng, khu dân cư), nuoc, song (tên sông), duong, nha.
"""
import json
import shutil
import sys
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import mapbox_vector_tile as mvt
import mercantile
import numpy as np
import pyarrow.parquet as pq
import shapely
from shapely.ops import linemerge

AREA = shapely.box(105.69, 20.06, 106.1716, 20.59)
# Nhà cửa chỉ vẽ ở khu khách hay đi, để dữ liệu nhẹ.
CENTRE = shapely.box(105.79840, 20.13850, 106.03990, 20.36520)
ZOOMS = range(10, 15)
EXTENT = 4096
# c: hạng đường, càng lớn càng to. -1 là lối đi bộ và đường đất.
ROAD_RANK = {'motorway': 4, 'trunk': 4, 'primary': 3, 'secondary': 3, 'tertiary': 2, 'unclassified': 1,
             'residential': 0, 'living_street': 0, 'service': 0, 'unknown': 0, 'pedestrian': -1,
             'track': -1, 'path': -1, 'footway': -1, 'steps': -1, 'cycleway': -1}
ROAD_ZOOM = {4: 10, 3: 10, 2: 11, 1: 12, 0: 13, -1: 14}
LAND = {'wood': 'rung', 'forest': 'rung', 'scrub': 'rung', 'nature_reserve': 'rung', 'park': 'vuon', 'garden': 'vuon',
        'grass': 'vuon', 'grassland': 'vuon', 'meadow': 'vuon', 'pitch': 'vuon', 'farmland': 'ruong', 'wetland': 'dam',
        'residential': 'dan', 'industrial': 'xuong', 'works': 'xuong', 'school': 'cong', 'hospital': 'cong',
        'university': 'cong', 'college': 'cong', 'cemetery': 'mo', 'grave_yard': 'mo'}
VIETNAMESE = {'National Route 1': 'Quốc lộ 1', 'National Highway 10': 'Quốc lộ 10',
              'Cau Gie - Ninh Binh Expressway': 'Cao tốc Cầu Giẽ – Ninh Bình'}
ENGLISH = ('Path along', 'Lotus lake', 'Buffalo Cave')
LAND_ORDER = ['dan', 'xuong', 'ruong', 'dam', 'rung', 'vuon', 'cong', 'mo']

source, target = Path(sys.argv[1]), Path(sys.argv[2])


def rows(kind):
    for row in pq.read_table(source / f'{kind}.parquet').to_pylist():
        yield row, shapely.from_wkb(row['geometry']), (row['names'] or {}).get('primary')


def parts(shape, kind):
    return [part for part in getattr(shape, 'geoms', [shape]) if part.geom_type == kind and not part.is_empty]


def merged(shapes):
    lines = [part for shape in shapes for part in parts(shape, 'LineString')]
    joined = linemerge(lines) if len(lines) > 1 else lines[0]
    return parts(joined, 'LineString')


def read_layers():
    """Mỗi lớp là danh sách (hình, thuộc tính, mức phóng nhỏ nhất)."""
    land = [(part, {'k': kind}, 11) for table in ('land_use', 'land') for row, shape, _ in rows(table)
            if (kind := LAND.get(row['class'])) for part in parts(shape, 'Polygon')]
    land.sort(key=lambda item: LAND_ORDER.index(item[1]['k']))

    water, rivers = [], defaultdict(list)
    for row, shape, name in rows('water'):
        if row['subtype'] in ('physical', 'human_made', 'spring'):
            continue
        water += [(part, {}, 10) for part in parts(shape, 'Polygon')]
        if 'Line' in shape.geom_type:
            named = name if name and name.startswith(('Sông', 'Kênh', 'Suối', 'Ngòi')) else ''
            rivers[named, row['subtype'] == 'river'].append(shape)
    lines = [(line, {'s': int(big), **({'ten': name} if name else {})}, 11 if big else 13)
             for (name, big), shapes in rivers.items() for line in merged(shapes)]

    roads = defaultdict(list)
    for row, shape, name in rows('segment'):
        if row['subtype'] == 'road' and row['class'] in ROAD_RANK:
            named = VIETNAMESE.get(name, name or '')
            roads[ROAD_RANK[row['class']], '' if named.startswith(ENGLISH) else named].append(shape)
    streets = [(line, {'c': rank, **({'ten': name} if name else {})}, ROAD_ZOOM[rank])
               for (rank, name), shapes in sorted(roads.items()) for line in merged(shapes)]
    return {'dat': land, 'nuoc': water, 'song': lines, 'duong': streets}


def to_metres(shape):
    return shapely.transform(shape, mercator)


def mercator(points):
    radius = 6378137.0
    return np.column_stack([np.radians(points[:, 0]) * radius,
                            np.log(np.tan(np.pi / 4 + np.radians(points[:, 1]) / 2)) * radius])


def draw(tile):
    west, south, east, north = mercantile.xy_bounds(tile)
    pixel = (east - west) / 512
    window = shapely.box(west - 8 * pixel, south - 8 * pixel, east + 8 * pixel, north + 8 * pixel)
    layers = []
    for name, (tree, items) in LAYERS.items():
        features = []
        for index in tree.query(window, predicate='intersects'):
            shape, properties, minzoom = items[index]
            if tile.z < minzoom or (shape.geom_type == 'Polygon' and shape.area < (3 * pixel) ** 2):
                continue
            clipped = shapely.simplify(shape, pixel / 2).intersection(window)
            if not clipped.is_empty:
                features.append((index, clipped, properties))
        features.sort(key=lambda item: item[0])
        layers.append({'name': name, 'features': [{'geometry': shape, 'properties': properties}
                                                  for _, shape, properties in features]})
    if tile.z == max(ZOOMS):
        tree, houses = HOUSES
        # Gộp nhà sát nhau theo đúng lưới toạ độ của ô, để hình luôn hợp lệ và nhẹ.
        grid = 2 * (east - west) / EXTENT
        near = shapely.make_valid(shapely.set_precision([houses[index] for index in tree.query(window)], grid))
        found = shapely.set_precision(shapely.union_all(near), grid)
        layers.append({'name': 'nha', 'features': [] if found.is_empty else [{'geometry': found, 'properties': {}}]})
    data = mvt.encode([layer for layer in layers if layer['features']], default_options={
        'quantize_bounds': (west, south, east, north), 'extents': EXTENT,
        'on_invalid_geometry': mvt.encoder.on_invalid_geometry_make_valid})
    path = target / 'o' / str(tile.z) / str(tile.x) / f'{tile.y}.pbf'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return tile.z, len(data)


def simple_houses(shapes):
    """Nhà nhỏ vẽ bằng hình đơn giản nhất còn nhận ra được."""
    simple = shapely.simplify(shapes, 0.8)
    return [shape for shape in simple if shape.geom_type == 'Polygon' and shape.area > 25]


LAYERS = {}
for layer, items in read_layers().items():
    moved = [(to_metres(shape), properties, zoom) for shape, properties, zoom in items]
    LAYERS[layer] = shapely.STRtree([shape for shape, _, _ in moved]), moved
houses = shapely.from_wkb(pq.read_table(source / 'building.parquet', columns=['geometry'])['geometry'].to_numpy(zero_copy_only=False))
houses = simple_houses(to_metres(houses[shapely.intersects(houses, CENTRE)]))
HOUSES = shapely.STRtree(houses), houses

shutil.rmtree(target / 'o', ignore_errors=True)
total = defaultdict(list)
with ProcessPoolExecutor(4) as pool:  # Linux chép sẵn dữ liệu sang các tiến trình con.
    for zoom, size in pool.map(draw, mercantile.tiles(*AREA.bounds, zooms=ZOOMS), chunksize=8):
        total[zoom].append(size)
for zoom, sizes in total.items():
    print(zoom, len(sizes), 'ô,', sum(sizes) // 1024, 'KB, lớn nhất', max(sizes) // 1024, 'KB')

# r: 1 là xã, phường mới; 2 là thôn và phường cũ, chỉ hiện khi phóng gần.
places, seen = [], set()
for row, shape, name in sorted(rows('division'), key=lambda item: item[0]['subtype'] != 'macrohood'):
    if not name or name in seen or name.lower().startswith(('xã ', 'phường ', 'quảng trường')) or row['subtype'] == 'region':
        continue
    seen.add(name)
    point = shape.centroid
    places.append({'type': 'Feature', 'properties': {'ten': name, 'r': 1 if row['subtype'] == 'macrohood' else 2},
                   'geometry': {'type': 'Point', 'coordinates': [round(point.x, 5), round(point.y, 5)]}})
(target / 'noi.json').write_text(json.dumps({'type': 'FeatureCollection', 'features': places},
                                            ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print('noi.json', len(places))
