"""Rút gọn dữ liệu của tai-overture.py thành duong.json, song.json và noi.json.

Chạy: python ve-duong-song.py THU_MUC_TAM ../../public/ban-do-nen
"""
import json
import sys
from collections import defaultdict
from pathlib import Path

import pyarrow.parquet as pq
import shapely
from shapely.ops import linemerge

AREA = shapely.box(105.76, 20.10, 106.08, 20.40)
ROAD_RANK = {'motorway': 3, 'trunk': 3, 'primary': 2, 'secondary': 2, 'tertiary': 1, 'unclassified': 0}

source, target = Path(sys.argv[1]), Path(sys.argv[2])


def rows(kind):
    for row in pq.read_table(source / f'{kind}.parquet').to_pylist():
        yield row, shapely.from_wkb(row['geometry']), (row['names'] or {}).get('primary')


def feature(shape, **properties):
    geometry = json.loads(shapely.to_geojson(shapely.set_precision(shape, 0.00001)))
    return {'type': 'Feature', 'properties': properties, 'geometry': geometry}


def merged(shapes, tolerance):
    lines = [part for shape in shapes for part in getattr(shape, 'geoms', [shape])
             if part.geom_type == 'LineString' and not part.is_empty]
    return shapely.simplify(linemerge(lines) if len(lines) > 1 else lines[0], tolerance) if lines else None


def save(name, features):
    text = json.dumps({'type': 'FeatureCollection', 'features': features}, ensure_ascii=False, separators=(',', ':'))
    (target / name).write_text(text, encoding='utf-8')
    print(name, len(features), len(text) // 1024, 'KB')


roads = defaultdict(list)
for row, shape, name in rows('segment'):
    if row['subtype'] == 'road' and row['class'] in ROAD_RANK:
        clipped = shape.intersection(AREA)
        if clipped.length:
            roads[ROAD_RANK[row['class']], name].append(clipped)
save('duong.json', [feature(line, c=rank, **({'ten': name} if name else {}))
                    for (rank, name), shapes in roads.items() if (line := merged(shapes, 0.00004))])

water, rivers = [], defaultdict(list)
for row, shape, name in rows('water'):
    if row['subtype'] in ('physical', 'human_made', 'spring'):
        continue
    clipped = shape.intersection(AREA)
    if 'Polygon' in clipped.geom_type and clipped.area > 2e-7:
        water.append(feature(shapely.simplify(clipped, 0.00005)))
    elif 'Line' in clipped.geom_type and name and name.startswith('Sông'):
        rivers[name].append(clipped)
save('song.json', water + [feature(line, ten=name)
                           for name, shapes in rivers.items() if (line := merged(shapes, 0.0001))])

save('noi.json', [feature(shape.centroid, ten=name) for row, shape, name in rows('division')
                  if row['subtype'] == 'macrohood' and AREA.contains(shape.centroid)])
