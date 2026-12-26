import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { creditLine, SIGHT_PHOTOS, sightImage } from '../lib/anh-diem.js';
import { SIGHTS } from '../lib/geo.js';

const file = (path) => join(import.meta.dirname, '../public', path);

test('ảnh điểm chơi có đủ tệp, tác giả, giấy phép và nhẹ', () => {
  for (const [id, credit] of Object.entries(SIGHT_PHOTOS)) {
    assert.ok(SIGHTS.some((sight) => sight.id === id), `${id} không phải mã điểm chơi`);
    for (const key of ['alt', 'author', 'license']) assert.ok(credit[key]?.trim(), `${id} thiếu ${key}`);
    for (const key of ['licenseUrl', 'source']) assert.match(credit[key], /^https:\/\//, `${id} thiếu ${key}`);
    assert.doesNotMatch(credit.license, /\b(NC|ND)\b/, `${id}: giấy phép cấm dùng kinh doanh hoặc cấm sửa`);
    assert.ok(statSync(file(`anh-diem/${id}.webp`)).size < 260_000, `${id} ảnh lớn quá nặng`);
    assert.ok(statSync(file(`anh-diem/${id}-nho.webp`)).size < 60_000, `${id} ảnh nhỏ quá nặng`);
    assert.ok(creditLine({ id }).toString().includes(credit.licenseUrl));
  }
});

test('điểm chưa có ảnh thì dùng tranh, ảnh chủ web tải lên được ưu tiên', () => {
  for (const { id } of SIGHTS) assert.ok(existsSync(file(sightImage({ id }).src)), id);
  const own = sightImage({ id: 'trang-an', name: 'Tràng An', photo: 'a.jpg' });
  assert.equal(own.src, '/anh/a.jpg');
  assert.equal(own.credit, undefined);
});
