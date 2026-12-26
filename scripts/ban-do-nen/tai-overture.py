"""Tải đường, sông, tên xã, cây xanh và nhà cửa quanh Ninh Bình từ Overture Maps (dữ liệu OpenStreetMap, giấy phép ODbL).

Chạy: python tai-overture.py THU_MUC_TAM
Chỉ đọc phần tệp Parquet có dữ liệu trong vùng, không tải cả thế giới.
"""
import io
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq

BUCKET = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
RELEASE = '2026-12-16.0'
WEST, SOUTH, EAST, NORTH = 105.69, 20.06, 106.1716, 20.59
TABLES = [
    ('transportation', 'segment', ['subtype', 'class', 'names', 'connectors', 'access_restrictions']),
    ('base', 'water', ['subtype', 'class', 'names']),
    ('divisions', 'division', ['subtype', 'names']),
    ('base', 'land_use', ['subtype', 'class', 'names']),
    ('base', 'land', ['subtype', 'class', 'names']),
    ('buildings', 'building', ['sources']),
]


class RemoteFile(io.RawIOBase):
    """Tệp trên mạng, mỗi lần đọc chỉ tải đúng đoạn cần."""

    def __init__(self, key, size):
        self.url, self.size, self.position = BUCKET + key.replace('=', '%3D'), size, 0

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.position

    def seek(self, offset, whence=0):
        self.position = offset + (0, self.position, self.size)[whence]
        return self.position

    def read(self, count=-1):
        if count < 0:
            count = self.size - self.position
        if count <= 0:
            return b''
        headers = {'Range': f'bytes={self.position}-{self.position + count - 1}'}
        for attempt in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(self.url, headers=headers), timeout=30) as response:
                    data = response.read()
                break
            except OSError:
                if attempt == 2:
                    raise
        self.position += len(data)
        return data


def matching_groups(entry):
    key, size = entry
    metadata = pq.ParquetFile(RemoteFile(key, int(size))).metadata
    index = {metadata.row_group(0).column(i).path_in_schema: i for i in range(metadata.num_columns)}

    def inside(group):
        stats = {name: metadata.row_group(group).column(index[f'bbox.{name}']).statistics
                 for name in ('xmin', 'xmax', 'ymin', 'ymax')}
        return (stats['xmin'].min <= EAST and stats['xmax'].max >= WEST
                and stats['ymin'].min <= NORTH and stats['ymax'].max >= SOUTH)

    return [(entry, group) for group in range(metadata.num_row_groups) if inside(group)]


def read_group(job, columns):
    (key, size), group = job
    table = pq.ParquetFile(RemoteFile(key, int(size))).read_row_group(group, columns=[*columns, 'bbox', 'geometry'])
    box = table['bbox'].combine_chunks()
    across = pc.and_(pc.less_equal(box.field('xmin'), EAST), pc.greater_equal(box.field('xmax'), WEST))
    along = pc.and_(pc.less_equal(box.field('ymin'), NORTH), pc.greater_equal(box.field('ymax'), SOUTH))
    return table.filter(pc.and_(across, along))


def main(folder):
    folder.mkdir(parents=True, exist_ok=True)
    for theme, kind, columns in TABLES:
        url = f'{BUCKET}?list-type=2&prefix=release/{RELEASE}/theme={theme}/type={kind}/'
        with urllib.request.urlopen(url, timeout=30) as response:
            listing = response.read().decode()
        entries = re.findall(r'<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>', listing)
        with ThreadPoolExecutor(24) as pool:
            jobs = [job for found in pool.map(matching_groups, entries) for job in found]
        with ThreadPoolExecutor(8) as pool:
            table = pa.concat_tables(pool.map(lambda job: read_group(job, columns), jobs))
        pq.write_table(table, folder / f'{kind}.parquet')
        print(kind, table.num_rows, flush=True)


main(Path(sys.argv[1]))
