import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cleanImage } from '../lib/images.js';

const segment = (marker, data) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([head, data]);
};

// EXIF có hướng xoay 6 và một đoạn chữ đóng vai toạ độ GPS.
function exif() {
  const tiff = Buffer.alloc(26);
  tiff.write('MM', 0, 'latin1');
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(1, 8);
  tiff.writeUInt16BE(0x0112, 10);
  tiff.writeUInt16BE(3, 12);
  tiff.writeUInt32BE(1, 14);
  tiff.writeUInt16BE(6, 18);
  return Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff, Buffer.from('GPS-BI-MAT')]);
}

test('JPEG: xoá GPS, chú thích và dữ liệu gắn sau ảnh, giữ hướng xoay', () => {
  const frame = Buffer.from([8, 0, 40, 0, 60, 1, 1, 0x11, 0]); // cao 40, rộng 60
  const dirty = Buffer.concat([
    Buffer.from([0xff, 0xd8]), segment(0xe1, exif()), segment(0xfe, Buffer.from('CHU-THICH-BI-MAT')),
    segment(0xc0, frame), segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from([1, 2, 0xff, 0, 3]),
    Buffer.from([0xff, 0xd9]), Buffer.from('DUOI-BI-MAT'),
  ]);
  const image = cleanImage(dirty);
  assert.ok(!image.data.includes('BI-MAT'));
  assert.deepEqual([image.width, image.height], [40, 60]);
  const again = cleanImage(image.data);
  assert.deepEqual(again.data, image.data);
});

test('WebP: xoá EXIF và XMP, đọc đúng kích thước', () => {
  const original = readFileSync(new URL('../scripts/mau/room-deluxe-nho.webp', import.meta.url));
  const chunk = (type, text) => {
    const head = Buffer.alloc(8);
    head.write(type, 0, 'latin1');
    head.writeUInt32LE(text.length, 4);
    return Buffer.concat([head, Buffer.from(text), Buffer.alloc(text.length % 2)]);
  };
  const dirty = Buffer.concat([original, chunk('EXIF', 'GPS-BI-MAT'), chunk('XMP ', 'XMP-BI-MAT!')]);
  dirty.writeUInt32LE(dirty.length - 8, 4);
  const image = cleanImage(dirty);
  assert.ok(!image.data.includes('BI-MAT'));
  assert.deepEqual([image.width, image.height], [640, 640]);
});

test('từ chối tệp không phải ảnh', () => {
  assert.throws(() => cleanImage(Buffer.from('<svg onload="alert(1)"></svg>'.padEnd(64))), /Chỉ nhận ảnh/);
  assert.throws(() => cleanImage(Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(64)])), /hỏng/);
});
