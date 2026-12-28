import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { creditLine, SIGHT_PHOTOS, sightImage } from '../lib/anh-diem.js';
import { SIGHTS } from '../lib/geo.js';
import { creditsPage } from '../lib/trang.js';

const file = (path) => join(import.meta.dirname, '../public', path);

test('ảnh điểm chơi có đủ tệp, tác giả, giấy phép và nhẹ', () => {
  for (const [id, credit] of Object.entries(SIGHT_PHOTOS)) {
    assert.ok(SIGHTS.some((sight) => sight.id === id), `${id} không phải mã điểm chơi`);
    for (const key of ['alt', 'author', 'license']) assert.ok(credit[key]?.trim(), `${id} thiếu ${key}`);
    for (const key of ['licenseUrl', 'source']) assert.match(credit[key], /^https:\/\//, `${id} thiếu ${key}`);
    assert.doesNotMatch(credit.license, /\b(NC|ND)\b/, `${id}: giấy phép cấm dùng kinh doanh hoặc cấm sửa`);
    assert.ok(statSync(file(`anh-diem/${id}.webp`)).size < 260_000, `${id} ảnh lớn quá nặng`);
    assert.ok(statSync(file(`anh-diem/${id}-nho.webp`)).size < 60_000, `${id} ảnh nhỏ quá nặng`);
    const line = creditLine({ id }).toString();
    assert.ok(line.includes(`/nguon-anh#${id}`) && line.includes(credit.author), `${id} thiếu dòng nguồn dưới ảnh`);
  }
});

test('điểm chưa có ảnh thì dùng tranh, ảnh chủ web tải lên được ưu tiên', () => {
  for (const { id } of SIGHTS) assert.ok(existsSync(file(sightImage({ id }).src)), id);
  const own = sightImage({ id: 'trang-an', name: 'Tràng An', photo: 'a.jpg' });
  assert.equal(own.src, '/anh/a.jpg');
  assert.equal(own.credit, undefined);
});

test('trang Nguồn ảnh ghi đủ phần giấy phép đòi, vì dưới ảnh chỉ có tên tác giả', () => {
  const page = creditsPage({ sights: SIGHTS, settings: {}, publicUrl: 'https://nb.ap.vn', version: '1', maps: {}, shareImage: () => null }).toString();
  assert.ok(page.includes('đã cắt và thu nhỏ ảnh'));
  for (const [id, credit] of Object.entries(SIGHT_PHOTOS)) {
    for (const part of [`<li id="${id}">`, credit.author, credit.licenseUrl, credit.license]) assert.ok(page.includes(part), `${id} thiếu ${part}`);
  }
});
