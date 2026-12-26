// Dữ liệu SQLite, tệp ảnh, và phần chuyển phòng thành bản khách được xem.
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomInt } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { STAYS, homeName, publicStays } from './cho-o.js';
import { SIGHTS, distanceKm, parsePlace, publicPlace, sightsByDistance } from './geo.js';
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
// Mỗi chỗ ở có một mã, khách thấy là "Home 001". AUTOINCREMENT giữ cho mã đã cấp không bao giờ cấp lại.
// `stay` là `ma` trong cho-o.json, trống nếu phòng không nằm trong danh sách đó.
const CODES = `
  CREATE TABLE codes (code INTEGER PRIMARY KEY AUTOINCREMENT, stay INTEGER UNIQUE);
  ALTER TABLE rooms ADD COLUMN code INTEGER REFERENCES codes(code);
  CREATE UNIQUE INDEX rooms_code ON rooms(code);
`;
// `price` là giá thấp nhất, `price_max` là giá cao nhất, trống nếu chỉ có một giá. `types`: mỗi dòng một loại phòng.
const PRICE_RANGE = `
  ALTER TABLE rooms ADD COLUMN price_max INTEGER;
  ALTER TABLE rooms ADD COLUMN types TEXT NOT NULL DEFAULT '';
`;
// Điện thoại, địa chỉ và trang riêng của các chỗ trong cho-o.json. Chủ web tự nạp trong /quan-tri, vì kho mã công khai không giữ.
const CONTACTS = 'CREATE TABLE contacts (stay INTEGER PRIMARY KEY, phone TEXT NOT NULL, address TEXT NOT NULL, link TEXT NOT NULL);';

const SETTINGS = { siteName: 'Phòng Ninh Bình', zalo: '0929142004', googleCode: '', bingCode: '' };
const newId = () => randomBytes(5).toString('hex');

export const plain = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export const slugify = (text) => plain(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'phong';
const squash = (text) => plain(text).replace(/[^a-z0-9]+/g, ' ').trim();

const lines = (value) => value.split('\n').map((line) => line.trim()).filter(Boolean);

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
  if (schemaVersion < 3) db.exec(`BEGIN; ${CODES} PRAGMA user_version = 3; COMMIT;`);
  if (schemaVersion < 4) db.exec(`BEGIN; ${PRICE_RANGE} PRAGMA user_version = 4; COMMIT;`);
  if (schemaVersion < 5) db.exec('BEGIN; ALTER TABLE codes ADD COLUMN seed INTEGER; PRAGMA user_version = 5; COMMIT;');
  if (schemaVersion < 6) db.exec(`BEGIN; ${CONTACTS} PRAGMA user_version = 6; COMMIT;`);

  const saveFile = (image) => {
    const file = `${randomBytes(12).toString('hex')}.${image.ext}`;
    writeFileSync(join(photoDir, file), image.data);
    return file;
  };
  const dropFile = (file) => file && rmSync(join(photoDir, file), { force: true });

  const photosOf = (roomId) => db.prepare('SELECT * FROM photos WHERE room_id = ? ORDER BY sort').all(roomId);
  const contactOf = (ma) => db.prepare('SELECT phone, address, link FROM contacts WHERE stay = ?').get(ma ?? 0);
  const rawRoom = (id) => db.prepare('SELECT * FROM rooms WHERE id = ?').get(id);

  // Số ngẫu nhiên để xê dịch vị trí khách thấy, xem publicPlace trong geo.js.
  const newSeed = () => randomInt(2 ** 40);
  const newCode = (stay = null) => Number(db.prepare('INSERT INTO codes (stay, seed) VALUES (?, ?)').run(stay, newSeed()).lastInsertRowid);
  // Phòng trùng tên và vị trí với một chỗ trong danh sách thì dùng luôn mã của chỗ đó.
  function codeForRoom({ name, lat, lng }) {
    const stay = lat !== null && STAYS.find((item) => item.ten === name && distanceKm(item, { lat, lng }) < 0.05);
    if (!stay) return newCode();
    const known = db.prepare('SELECT code FROM codes WHERE stay = ?').get(stay.ma)?.code;
    if (!known) return newCode(stay.ma);
    return db.prepare('SELECT 1 FROM rooms WHERE code = ?').get(known) ? newCode() : known;
  }
  // Phòng cũ nhận mã trước, rồi tới các chỗ trong danh sách theo thứ tự ngẫu nhiên.
  db.exec('BEGIN IMMEDIATE');
  for (const room of db.prepare('SELECT * FROM rooms WHERE code IS NULL ORDER BY created_at, rowid').all()) {
    db.prepare('UPDATE rooms SET code = ? WHERE id = ?').run(codeForRoom(room), room.id);
  }
  const coded = new Set(db.prepare('SELECT stay FROM codes').all().map((row) => row.stay));
  const uncoded = STAYS.filter((stay) => !coded.has(stay.ma)).map((stay) => [randomBytes(8).toString('hex'), stay.ma]).sort();
  for (const [, ma] of uncoded) newCode(ma);
  for (const { code } of db.prepare('SELECT code FROM codes WHERE seed IS NULL').all()) {
    db.prepare('UPDATE codes SET seed = ? WHERE code = ?').run(newSeed(), code);
  }
  db.exec('COMMIT');
  const allStays = publicStays(STAYS, new Map(db.prepare('SELECT * FROM codes').all().map((row) => [row.stay, row])));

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
    const name = homeName(row.code);
    const place = publicPlace(row, db.prepare('SELECT seed FROM codes WHERE code = ?').get(row.code).seed);
    const { byRoad, list } = sightsByDistance(place, allSights, roads);
    return {
      id: row.id,
      url: `/phong/${row.id}/${slugify(name)}`,
      code: row.code,
      name,
      price: row.price,
      priceMax: row.price_max,
      types: lines(row.types),
      guests: row.guests,
      beds: row.beds,
      area: row.area,
      description: row.description,
      amenities: lines(row.amenities),
      sample: row.sample === 1,
      photos: photosOf(row.id).map(({ file, small, width, height, small_width }) =>
        ({ file, small, width, height, smallWidth: small_width })),
      place,
      sights: list,
      byRoad,
    };
  }

  function readRoomInput(input) {
    const room = {
      name: text(input.name, 'Tên thật', 80),
      price: wholeNumber(input.price, 'Giá thấp nhất', 1_000_000_000),
      price_max: wholeNumber(input.price_max, 'Giá cao nhất', 1_000_000_000),
      types: text(input.types, 'Loại phòng', 1000),
      guests: wholeNumber(input.guests, 'Số khách', 100),
      beds: text(input.beds, 'Giường', 80),
      area: text(input.area, 'Khu vực', 80),
      description: text(input.description, 'Mô tả', 5000),
      amenities: text(input.amenities, 'Tiện nghi', 2000),
      address: text(input.address, 'Địa chỉ', 300),
      note: text(input.note, 'Ghi chú riêng', 5000),
      published: input.published === true ? 1 : 0,
      lat: null,
      lng: null,
    };
    room.price ??= room.price_max;
    if (room.price_max < room.price && room.price_max !== null) throw new InputError('Giá cao nhất đang nhỏ hơn giá thấp nhất.');
    if (room.price_max === room.price) room.price_max = null;
    if (!room.name) throw new InputError('Hãy nhập tên thật của chỗ ở.');
    if (String(input.place ?? '').trim()) Object.assign(room, parsePlace(input.place));
    if (room.published && room.lat === null) throw new InputError('Hãy nhập vị trí trước khi hiện phòng cho khách.');
    const shown = squash([room.types, room.beds, room.area, room.description, room.amenities].join(' \n '));
    for (const [label, secret] of [['Địa chỉ', room.address], ['Tên thật', room.name]]) {
      const hidden = squash(secret);
      if (hidden.length >= 6 && shown.includes(hidden)) {
        throw new InputError(`${label} đang nằm trong phần khách đọc được. Hãy xoá khỏi loại phòng, giường, khu vực, mô tả hoặc tiện nghi.`);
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

    // Chỗ nào đã đăng thành phòng thì không hiện thêm lần nữa.
    publicStays() {
      const posted = new Set(db.prepare('SELECT code FROM rooms WHERE published = 1').all().map((row) => row.code));
      return allStays.filter((stay) => !posted.has(stay.ma));
    },
    publicStay: (code) => allStays.find((stay) => String(stay.ma) === code),
    adminStay(code) {
      const row = db.prepare('SELECT * FROM codes WHERE code = ?').get(Number(code) || 0);
      const stay = row && STAYS.find((item) => item.ma === row.stay);
      return stay && { ...stay, ...contactOf(stay.ma), ma: row.code, home: homeName(row.code) };
    },
    contactCount: () => db.prepare('SELECT COUNT(*) AS count FROM contacts').get().count,
    // list: danh sách chỗ ở đầy đủ. Khớp theo tên và vị trí, chỗ không khớp thì bỏ qua.
    saveContacts(list) {
      if (!Array.isArray(list) || list.length > 5000) throw new InputError('Tệp này không phải danh sách chỗ ở.');
      const rows = list.flatMap((item) => {
        const stay = STAYS.find((one) => one.ten === item?.name && distanceKm(one, { lat: Number(item.lat), lng: Number(item.lng) }) < 0.05);
        return stay ? [[stay.ma, text(item.phone, 'Điện thoại', 200), text(item.address, 'Địa chỉ', 500), text(item.link, 'Trang riêng', 500)]] : [];
      });
      if (!rows.length) throw new InputError('Tệp này không có chỗ nào khớp với các Home trên web.');
      const save = db.prepare('INSERT OR REPLACE INTO contacts VALUES (?, ?, ?, ?)');
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const row of rows) save.run(...row);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return rows.length;
    },
    // Bảng ghép mã Home với tên và vị trí thật, chỉ dành cho trang quản trị.
    homeTable() {
      const rooms = new Map(db.prepare('SELECT * FROM rooms').all().map((room) => [room.code, room]));
      return db.prepare('SELECT * FROM codes ORDER BY code').all().flatMap(({ code, stay: ma }) => {
        const room = rooms.get(code);
        const stay = STAYS.find((item) => item.ma === ma);
        if (!room && !stay) return [];
        const contact = contactOf(ma);
        const { lat, lng } = room?.lat != null ? room : stay ?? {};
        return [{
          home: homeName(code), name: room?.name ?? stay.ten, type: stay?.loai ?? '', area: room?.area || stay?.khu || '',
          phone: contact?.phone ?? '', address: room?.address || contact?.address || '', lat, lng, link: contact?.link ?? '',
          note: room?.note ?? '', posted: room ? (room.published ? 'Đang hiện cho khách' : 'Phòng nháp') : '',
        }];
      });
    },

    adminRooms() {
      return db.prepare('SELECT * FROM rooms ORDER BY created_at DESC, rowid DESC').all().map((row) => ({
        ...row,
        published: row.published === 1,
        sample: row.sample === 1,
        place: row.lat === null ? '' : `${row.lat}, ${row.lng}`,
        home: homeName(row.code),
        url: `/phong/${row.id}/${slugify(homeName(row.code))}`,
        photos: photosOf(row.id),
      }));
    },
    createRoom(input, { sample = false } = {}) {
      const room = { id: newId(), sample: sample ? 1 : 0, ...readRoomInput(input) };
      room.code = codeForRoom(room);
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
    // Thay ảnh sau khi che biển hiệu. Xoá cả ảnh nhỏ cũ, vì ảnh nhỏ cũng thấy biển hiệu.
    replacePhoto(id, buffer) {
      const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(id);
      if (!photo) return false;
      const image = cleanImage(buffer);
      db.prepare('UPDATE photos SET file = ?, width = ?, height = ?, small = NULL, small_width = NULL WHERE id = ?')
        .run(saveFile(image), image.width, image.height, id);
      [photo.file, photo.small].forEach(dropFile);
      return true;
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
