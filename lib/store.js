// Dữ liệu SQLite, tệp ảnh, và phần chuyển phòng thành bản khách được xem.
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SIGHTS, parsePlace, publicPlace, sightsByDistance } from './geo.js';
import { cleanImage } from './images.js';

export class InputError extends Error {}

const SCHEMA = `
  CREATE TABLE rooms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    price INTEGER,
    guests INTEGER,
    beds TEXT NOT NULL DEFAULT '',
    area TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    amenities TEXT NOT NULL DEFAULT '',
    lat REAL,
    lng REAL,
    exact INTEGER NOT NULL DEFAULT 0,
    address TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    published INTEGER NOT NULL DEFAULT 0,
    sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE photos (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    file TEXT NOT NULL,
    small TEXT,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    small_width INTEGER,
    sort INTEGER NOT NULL
  );
  CREATE INDEX photos_room ON photos(room_id, sort);
  CREATE TABLE sights (id TEXT PRIMARY KEY, lat REAL, lng REAL, photo TEXT);
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;
const USAGE = 'CREATE TABLE usage (day TEXT NOT NULL, kind TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, kind));';

const SETTINGS = { siteName: 'Phòng Ninh Bình', zalo: '0929142004', googleCode: '', bingCode: '' };
const newId = () => randomBytes(5).toString('hex');

export const plain = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export const slugify = (text) => plain(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'phong';
const squash = (text) => plain(text).replace(/[^a-z0-9]+/g, ' ').trim();

function text(value, label, max) {
  const result = String(value ?? '').trim();
  if (result.length > max) throw new InputError(`${label} dài quá ${max} ký tự.`);
  return result;
}

function wholeNumber(value, label, max) {
  if (value === '' || value === null || value === undefined) return null;
  const result = Number(value);
  if (!Number.isInteger(result) || result < 1 || result > max) throw new InputError(`${label} không hợp lệ.`);
  return result;
}

// Nhận cả thẻ <meta ... content="..."> mà Google và Bing đưa, hoặc chỉ riêng mã.
function siteCode(value, label) {
  const input = String(value ?? '').trim();
  const code = /content=["']([^"']+)["']/.exec(input)?.[1] ?? input;
  if (code && !/^[\w-]{10,100}$/.test(code)) throw new InputError(`${label} không hợp lệ. Hãy dán nguyên thẻ meta được cấp.`);
  return code;
}

// roads: lưới đường từ duong-di.js. Bỏ trống thì khoảng cách tính theo đường chim bay.
export function openStore(dataDir, roads = null) {
  const photoDir = join(dataDir, 'anh');
  mkdirSync(photoDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'phong.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  const { user_version: schemaVersion } = db.prepare('PRAGMA user_version').get();
  if (schemaVersion < 1) db.exec(`BEGIN; ${SCHEMA} PRAGMA user_version = 1; COMMIT;`);
  if (schemaVersion < 2) db.exec(`BEGIN; ${USAGE} PRAGMA user_version = 2; COMMIT;`);

  const saveFile = (image) => {
    const file = `${randomBytes(12).toString('hex')}.${image.ext}`;
    writeFileSync(join(photoDir, file), image.data);
    return file;
  };
  const dropFile = (file) => file && rmSync(join(photoDir, file), { force: true });

  const photosOf = (roomId) => db.prepare('SELECT * FROM photos WHERE room_id = ? ORDER BY sort').all(roomId);
  const rawRoom = (id) => db.prepare('SELECT * FROM rooms WHERE id = ?').get(id);

  function sights() {
    const saved = new Map(db.prepare('SELECT * FROM sights').all().map((row) => [row.id, row]));
    return SIGHTS.map((sight) => {
      const row = saved.get(sight.id);
      const moved = row?.lat != null;
      return {
        ...sight,
        lat: moved ? row.lat : sight.lat,
        lng: moved ? row.lng : sight.lng,
        confirmed: moved || sight.confirmed,
        photo: row?.photo ?? null,
      };
    });
  }

  function requireSight(id) {
    if (!SIGHTS.some((sight) => sight.id === id)) throw new InputError('Không có điểm du lịch này.');
    db.prepare('INSERT OR IGNORE INTO sights (id) VALUES (?)').run(id);
  }

  // Ranh giới giấu vị trí: phần khách xem chỉ nhận đối tượng này, không nhận dòng gốc
  // trong cơ sở dữ liệu. Chỉ liệt kê trường được phép, nên trường mới không tự lộ ra.
  function toPublic(row, allSights) {
    const place = publicPlace({ lat: row.lat, lng: row.lng, exact: row.exact === 1 });
    const { byRoad, list } = sightsByDistance(place, allSights, roads);
    return {
      id: row.id,
      url: `/phong/${row.id}/${slugify(row.name)}`,
      name: row.name,
      price: row.price,
      guests: row.guests,
      beds: row.beds,
      area: row.area,
      description: row.description,
      amenities: row.amenities.split('\n').map((line) => line.trim()).filter(Boolean),
      sample: row.sample === 1,
      photos: photosOf(row.id).map(({ file, small, width, height, small_width }) =>
        ({ file, small, width, height, smallWidth: small_width })),
      place,
      sights: list,
      byRoad,
      address: place.exact ? row.address : null,
    };
  }

  function readRoomInput(input) {
    const room = {
      name: text(input.name, 'Tên phòng', 80),
      price: wholeNumber(input.price, 'Giá', 1_000_000_000),
      guests: wholeNumber(input.guests, 'Số khách', 100),
      beds: text(input.beds, 'Giường', 80),
      area: text(input.area, 'Khu vực', 80),
      description: text(input.description, 'Mô tả', 5000),
      amenities: text(input.amenities, 'Tiện nghi', 2000),
      address: text(input.address, 'Địa chỉ', 300),
      note: text(input.note, 'Ghi chú riêng', 5000),
      exact: input.exact === true ? 1 : 0,
      published: input.published === true ? 1 : 0,
      lat: null,
      lng: null,
    };
    if (!room.name) throw new InputError('Hãy nhập tên phòng.');
    if (String(input.place ?? '').trim()) Object.assign(room, parsePlace(input.place));
    if (room.published && room.lat === null) throw new InputError('Hãy nhập vị trí trước khi hiện phòng cho khách.');
    if (!room.exact) {
      const shown = squash([room.name, room.beds, room.area, room.description, room.amenities].join(' \n '));
      const address = squash(room.address);
      if (address.length >= 6 && shown.includes(address)) {
        throw new InputError('Phòng đang giấu vị trí nhưng địa chỉ lại nằm trong tên, khu vực hoặc mô tả. Hãy xoá địa chỉ khỏi phần khách đọc được.');
      }
    }
    return room;
  }

  return {
    db,
    photoDir,
    close: () => db.close(),

    // Trừ một lượt gọi Google trong ngày. Chỉ đếm số lượt, không lưu nội dung Google trả về.
    takeQuota(kind, limit, day) {
      db.prepare('DELETE FROM usage WHERE day <> ?').run(day);
      db.prepare('INSERT OR IGNORE INTO usage VALUES (?, ?, 0)').run(day, kind);
      return db.prepare('UPDATE usage SET count = count + 1 WHERE day = ? AND kind = ? AND count < ?')
        .run(day, kind, limit).changes > 0;
    },

    settings() {
      const saved = Object.fromEntries(db.prepare('SELECT * FROM settings').all().map((row) => [row.key, row.value]));
      return { ...SETTINGS, ...saved };
    },
    saveSettings(input) {
      const siteName = text(input.siteName, 'Tên web', 60);
      const zalo = String(input.zalo ?? '').replace(/[\s.()-]/g, '').replace(/^\+?84/, '0');
      if (!siteName) throw new InputError('Hãy nhập tên web.');
      if (zalo && !/^0\d{9}$/.test(zalo)) throw new InputError('Số Zalo cần có 10 chữ số, bắt đầu bằng 0.');
      const save = db.prepare('INSERT INTO settings VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value');
      const codes = [['googleCode', 'Mã xác minh Google'], ['bingCode', 'Mã xác minh Bing']]
        .filter(([key]) => input[key] !== undefined)
        .map(([key, label]) => [key, siteCode(input[key], label)]);
      save.run('siteName', siteName);
      save.run('zalo', zalo);
      for (const [key, code] of codes) save.run(key, code);
    },

    sights,
    moveSight(id, placeText) {
      const place = parsePlace(placeText);
      requireSight(id);
      db.prepare('UPDATE sights SET lat = ?, lng = ? WHERE id = ?').run(place.lat, place.lng, id);
    },
    setSightPhoto(id, buffer) {
      const image = buffer && cleanImage(buffer);
      requireSight(id);
      const old = db.prepare('SELECT photo FROM sights WHERE id = ?').get(id).photo;
      db.prepare('UPDATE sights SET photo = ? WHERE id = ?').run(image ? saveFile(image) : null, id);
      dropFile(old);
    },

    publicRooms() {
      const all = sights();
      return db.prepare('SELECT * FROM rooms WHERE published = 1 AND lat IS NOT NULL ORDER BY created_at DESC, rowid DESC')
        .all().map((row) => toPublic(row, all));
    },
    publicRoom(id) {
      const row = db.prepare('SELECT * FROM rooms WHERE id = ? AND published = 1 AND lat IS NOT NULL').get(id);
      return row ? toPublic(row, sights()) : null;
    },

    adminRooms() {
      return db.prepare('SELECT * FROM rooms ORDER BY created_at DESC, rowid DESC').all().map((row) => ({
        ...row,
        exact: row.exact === 1,
        published: row.published === 1,
        sample: row.sample === 1,
        place: row.lat === null ? '' : `${row.lat}, ${row.lng}`,
        url: `/phong/${row.id}/${slugify(row.name)}`,
        photos: photosOf(row.id),
      }));
    },
    createRoom(input, { sample = false } = {}) {
      const room = { id: newId(), sample: sample ? 1 : 0, ...readRoomInput(input) };
      const keys = Object.keys(room);
      db.prepare(`INSERT INTO rooms (${keys}) VALUES (${keys.map((key) => `:${key}`)})`).run(room);
      return room.id;
    },
    updateRoom(id, input) {
      const room = readRoomInput(input);
      const set = Object.keys(room).map((key) => `${key} = :${key}`);
      return db.prepare(`UPDATE rooms SET ${set} WHERE id = :id`).run({ id, ...room }).changes > 0;
    },
    deleteRoom(id) {
      const photos = photosOf(id);
      const { changes } = db.prepare('DELETE FROM rooms WHERE id = ?').run(id);
      for (const photo of photos) [photo.file, photo.small].forEach(dropFile);
      return changes > 0;
    },

    addPhoto(roomId, buffer) {
      if (!rawRoom(roomId)) return null;
      const photos = photosOf(roomId);
      if (photos.length >= 30) throw new InputError('Mỗi phòng có tối đa 30 ảnh.');
      const image = cleanImage(buffer);
      const id = newId();
      db.prepare('INSERT INTO photos (id, room_id, file, width, height, sort) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, roomId, saveFile(image), image.width, image.height, (photos.at(-1)?.sort ?? 0) + 1);
      return id;
    },
    setSmallPhoto(id, buffer) {
      const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(id);
      if (!photo) return false;
      const image = cleanImage(buffer);
      db.prepare('UPDATE photos SET small = ?, small_width = ? WHERE id = ?').run(saveFile(image), image.width, id);
      dropFile(photo.small);
      return true;
    },
    makeCover(id) {
      return db.prepare(`UPDATE photos SET sort = (SELECT MIN(p.sort) - 1 FROM photos p WHERE p.room_id = photos.room_id)
        WHERE id = ?`).run(id).changes > 0;
    },
    deletePhoto(id) {
      const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(id);
      if (!photo) return false;
      db.prepare('DELETE FROM photos WHERE id = ?').run(id);
      [photo.file, photo.small].forEach(dropFile);
      return true;
    },
  };
}
