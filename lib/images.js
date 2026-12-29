// Kiểm tra ảnh tải lên và xoá thông tin ẩn (GPS, máy ảnh, ngày chụp) mà không cần thư viện.

export class ImageError extends Error {}

const bad = () => { throw new ImageError('Tệp ảnh bị hỏng hoặc không đọc được.'); };

function exifOrientation(segment) {
  // segment: phần dữ liệu APP1, bắt đầu bằng "Exif\0\0".
  const tiff = segment.subarray(6);
  if (tiff.length < 14) return 1;
  const little = tiff.toString('latin1', 0, 2) === 'II';
  const u16 = (o) => (little ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
  const u32 = (o) => (little ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
  const ifd = u32(4);
  if (ifd + 2 > tiff.length) return 1;
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > tiff.length) return 1;
    if (u16(entry) === 0x0112) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}

function orientationSegment(orientation) {
  // Đoạn EXIF tối thiểu, chỉ giữ hướng xoay để ảnh không bị nằm ngang.
  const body = Buffer.alloc(32);
  body.write('Exif\0\0MM', 0, 'latin1');
  body.writeUInt16BE(42, 8);
  body.writeUInt32BE(8, 10);
  body.writeUInt16BE(1, 14);
  body.writeUInt16BE(0x0112, 16);
  body.writeUInt16BE(3, 18);
  body.writeUInt32BE(1, 20);
  body.writeUInt16BE(orientation, 24);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}

function cleanJpeg(buf) {
  const out = [];
  let pos = 2;
  let width = 0;
  let height = 0;
  let orientation = 1;
  let scanned = false;
  while (pos < buf.length) {
    if (buf[pos] !== 0xff) bad();
    while (buf[pos + 1] === 0xff) pos++;
    const marker = buf[pos + 1];
    if (marker === 0xd9) break; // Bỏ mọi dữ liệu nằm sau điểm kết thúc ảnh.
    if (pos + 4 > buf.length) bad();
    const length = buf.readUInt16BE(pos + 2);
    const end = pos + 2 + length;
    if (length < 2 || end > buf.length) bad();
    const data = buf.subarray(pos + 4, end);
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      if (data.length < 5) bad();
      height = data.readUInt16BE(1);
      width = data.readUInt16BE(3);
    }
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const isColorProfile = marker === 0xe2 && data.toString('latin1', 0, 11) === 'ICC_PROFILE';
    const isAdobe = marker === 0xee && data.toString('latin1', 0, 5) === 'Adobe';
    if (marker === 0xe1 && data.toString('latin1', 0, 4) === 'Exif') orientation = exifOrientation(data);
    if ((!isApp && marker !== 0xfe) || isColorProfile || isAdobe) out.push(buf.subarray(pos, end));
    pos = end;
    if (marker === 0xda) {
      const start = pos;
      while (pos < buf.length && !(buf[pos] === 0xff && buf[pos + 1] !== 0 && !(buf[pos + 1] >= 0xd0 && buf[pos + 1] <= 0xd7))) pos++;
      out.push(buf.subarray(start, pos));
      scanned = true;
    }
  }
  if (!scanned || !width || !height) bad();
  const head = [Buffer.from([0xff, 0xd8])];
  if (orientation > 1) head.push(orientationSegment(orientation));
  if (orientation >= 5) [width, height] = [height, width];
  return { data: Buffer.concat([...head, ...out, Buffer.from([0xff, 0xd9])]), width, height };
}

const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'pHYs']);

function cleanPng(buf) {
  const out = [buf.subarray(0, 8)];
  let pos = 8;
  let ended = false;
  while (!ended) {
    if (pos + 12 > buf.length) bad();
    const end = pos + 12 + buf.readUInt32BE(pos);
    if (end > buf.length) bad();
    const type = buf.toString('latin1', pos + 4, pos + 8);
    if (PNG_KEEP.has(type)) out.push(buf.subarray(pos, end));
    ended = type === 'IEND';
    pos = end;
  }
  if (buf.toString('latin1', 12, 16) !== 'IHDR') bad();
  return { data: Buffer.concat(out), width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const WEBP_KEEP = new Set(['VP8X', 'VP8 ', 'VP8L', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);

function cleanWebp(buf) {
  const out = [];
  let width = 0;
  let height = 0;
  const limit = Math.min(buf.length, buf.readUInt32LE(4) + 8);
  let pos = 12;
  while (pos + 8 <= limit) {
    const type = buf.toString('latin1', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const end = pos + 8 + size + (size % 2);
    if (pos + 8 + size > buf.length) bad();
    const data = buf.subarray(pos + 8, pos + 8 + size);
    if (WEBP_KEEP.has(type)) {
      const chunk = Buffer.alloc(end - pos);
      buf.copy(chunk, 0, pos, pos + 8 + size);
      if (type === 'VP8X') {
        if (size < 10) bad();
        chunk[8] &= ~0x0c; // Tắt cờ báo có EXIF và XMP.
        width = data.readUIntLE(4, 3) + 1;
        height = data.readUIntLE(7, 3) + 1;
      } else if (type === 'VP8 ' && !width) {
        if (size < 10) bad();
        width = data.readUInt16LE(6) & 0x3fff;
        height = data.readUInt16LE(8) & 0x3fff;
      } else if (type === 'VP8L' && !width) {
        if (size < 5) bad();
        const bits = data.readUInt32LE(1);
        width = (bits & 0x3fff) + 1;
        height = ((bits >>> 14) & 0x3fff) + 1;
      }
      out.push(chunk);
    }
    pos = end;
  }
  if (!width || !height) bad();
  const body = Buffer.concat(out);
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(body.length + 4, 4);
  head.write('WEBP', 8, 'latin1');
  return { data: Buffer.concat([head, body]), width, height };
}

export function cleanImage(buf) {
  if (buf.length < 32) bad();
  if (buf[0] === 0xff && buf[1] === 0xd8) return { ext: 'jpg', ...cleanJpeg(buf) };
  if (buf.toString('latin1', 1, 4) === 'PNG') return { ext: 'png', ...cleanPng(buf) };
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return { ext: 'webp', ...cleanWebp(buf) };
  throw new ImageError('Chỉ nhận ảnh JPG, PNG hoặc WebP.');
}
