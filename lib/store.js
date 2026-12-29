// Dữ liệu SQLite, tệp ảnh, và phần chuyển phòng thành bản khách được xem.
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomInt } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { STAYS, homeName, plain, publicStays, slugify, stayPath } from './cho-o.js';
import { SIGHTS, distanceKm, exactPlace, parsePlace, sightsByDistance } from './geo.js';
import { cleanImage } from './images.js';
import { LEADS, openLeads } from './khach-hoi.js';
import { sourceName, tr } from './tieng.js';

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

// Khoảng giá một phòng một đêm của các chỗ trong cho-o.json, do chủ web nhập. Chỗ nào chưa có thì khách thấy "Hỏi giá".
// `source` có chữ nghĩa là giá tham khảo xem ở nơi khác, như "Google Maps, 26/12/2026", chưa hỏi chủ nhà.
const STAY_PRICES = 'CREATE TABLE stay_prices (stay INTEGER PRIMARY KEY, price INTEGER NOT NULL, price_max INTEGER, source TEXT NOT NULL);';

// Ảnh của các chỗ trong cho-o.json, nạp bằng scripts/nap-anh.js. Tệp nằm trong DATA_DIR/anh-cho-o.
const STAY_PHOTOS = `CREATE TABLE stay_photos (stay INTEGER NOT NULL, sort INTEGER NOT NULL, file TEXT NOT NULL, small TEXT NOT NULL,
  width INTEGER NOT NULL, height INTEGER NOT NULL, small_width INTEGER NOT NULL, PRIMARY KEY (stay, sort));`;
const MAX_STAY_PHOTOS = 50;

// Các chỗ trong cho-o.json mà khách thấy. Lúc đầu là danh sách trong nha-chon.json, sau đó chủ web thêm bớt trong /quan-tri.
// Danh sách xếp từ nổi bật nhất. Chỗ đứng đầu được cộng START_SCORE điểm, để bản đồ có thứ tự khi web còn ít lượt xem.
const FIRST_PICKS = JSON.parse(readFileSync(new URL('./nha-chon.json', import.meta.url)));
const START_SCORE = 40;
const STAY_PICKS = `CREATE TABLE stay_picks (stay INTEGER PRIMARY KEY); INSERT INTO stay_picks VALUES ${FIRST_PICKS.map((ma) => `(${Number(ma)})`)};`;
// Các chỗ sang và nổi tiếng thêm vào sau.
const MORE_PICKS = `INSERT OR IGNORE INTO stay_picks VALUES ${[695, 701, 63, 65, 562, 335, 320, 744].map((ma) => `(${ma})`)};`;

const SETTINGS = { siteName: 'Phòng Ninh Bình', zalo: '0929142004', whatsapp: '', googleCode: '', bingCode: '', ownerName: '', ownerIntro: '', ownerIntroEn: '', ownerPhoto: '' };
const newId = () => randomBytes(5).toString('hex');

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

// `price` là giá thấp nhất, `price_max` chỉ có khi cao hơn giá thấp nhất.
function readPrices(input) {
  const max = wholeNumber(input.price_max, 'Giá cao nhất', 1_000_000_000);
  const price = wholeNumber(input.price, 'Giá thấp nhất', 1_000_000_000) ?? max;
  if (max !== null && max < price) throw new InputError('Giá cao nhất đang nhỏ hơn giá thấp nhất.');
  return { price, price_max: max === price ? null : max };
}

// Tệp chủ web mở có tên và toạ độ từng chỗ. Chỗ không khớp thì bỏ qua.
const stayLike = ({ name, lat, lng }) => STAYS.find((stay) => stay.ten === name && distanceKm(stay, { lat: Number(lat), lng: Number(lng) }) < 0.05);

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
  const stayPhotoDir = join(dataDir, 'anh-cho-o');
  mkdirSync(photoDir, { recursive: true });
  mkdirSync(stayPhotoDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'phong.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  const { user_version: schemaVersion } = db.prepare('PRAGMA user_version').get();
  if (schemaVersion < 1) db.exec(`BEGIN; ${SCHEMA} PRAGMA user_version = 1; COMMIT;`);
  if (schemaVersion < 2) db.exec(`BEGIN; ${USAGE} PRAGMA user_version = 2; COMMIT;`);
  if (schemaVersion < 3) db.exec(`BEGIN; ${CODES} PRAGMA user_version = 3; COMMIT;`);
  if (schemaVersion < 4) db.exec(`BEGIN; ${PRICE_RANGE} PRAGMA user_version = 4; COMMIT;`);
  if (schemaVersion < 5) db.exec('BEGIN; ALTER TABLE codes ADD COLUMN seed INTEGER; PRAGMA user_version = 5; COMMIT;');
  if (schemaVersion < 6) db.exec(`BEGIN; ${CONTACTS} PRAGMA user_version = 6; COMMIT;`);
  if (schemaVersion < 7) db.exec(`BEGIN; ${STAY_PRICES} PRAGMA user_version = 7; COMMIT;`);
  if (schemaVersion < 8) db.exec(`BEGIN; ${STAY_PHOTOS} PRAGMA user_version = 8; COMMIT;`);
  if (schemaVersion < 9) db.exec(`BEGIN; ${STAY_PICKS} PRAGMA user_version = 9; COMMIT;`);
  if (schemaVersion < 10) db.exec(`BEGIN; ${LEADS} PRAGMA user_version = 10; COMMIT;`);
  if (schemaVersion < 11) db.exec(`BEGIN; ${MORE_PICKS} PRAGMA user_version = 11; COMMIT;`);
  if (schemaVersion < 12) db.exec("BEGIN; ALTER TABLE leads ADD COLUMN lang TEXT NOT NULL DEFAULT 'vi'; PRAGMA user_version = 12; COMMIT;");

  const saveFile = (image, folder = photoDir) => {
    const file = `${randomBytes(12).toString('hex')}.${image.ext}`;
    writeFileSync(join(folder, file), image.data);
    return file;
  };
  const dropFile = (file) => file && rmSync(join(photoDir, file), { force: true });

  // Ảnh theo mã khách thấy, ảnh bìa đứng đầu.
  const stayPhotos = (code) => db.prepare(`SELECT file, small, width, height, small_width AS smallWidth
    FROM stay_photos JOIN codes USING (stay) WHERE code = ? ORDER BY sort`).all(Number(code) || 0);
  // Chỗ khách thấy: được chọn và có ảnh. Mã khách thấy → ảnh bìa.
  const pickedCovers = () => new Map(db.prepare(`SELECT code, small FROM stay_photos JOIN codes USING (stay) JOIN stay_picks USING (stay)
    WHERE sort = 0`).all().map((row) => [row.code, row.small]));
  const photosOf = (roomId) => db.prepare('SELECT * FROM photos WHERE room_id = ? ORDER BY sort').all(roomId);
  const contactOf = (ma) => db.prepare('SELECT phone, address, link FROM contacts WHERE stay = ?').get(ma ?? 0);
  const rawRoom = (id) => db.prepare('SELECT * FROM rooms WHERE id = ?').get(id);

  // Số ngẫu nhiên cho vị trí gần đúng, xem roughPlace trong geo.js.
  const newSeed = () => randomInt(2 ** 40);
  const newCode = (stay = null) => Number(db.prepare('INSERT INTO codes (stay, seed) VALUES (?, ?)').run(stay, newSeed()).lastInsertRowid);
  // Phòng trùng tên và vị trí với một chỗ trong danh sách thì dùng luôn mã của chỗ đó.
  function codeForRoom({ name, lat, lng }) {
    const stay = lat !== null && stayLike({ name, lat, lng });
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

  // Ghi nhiều dòng một lượt: lỗi giữa chừng thì không dòng nào được ghi.
  function saveRows(sql, rows) {
    if (!rows.length) throw new InputError('Tệp này không có chỗ nào khớp với các chỗ ở trên web.');
    const save = db.prepare(sql);
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const row of rows) save.run(...row);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return rows.length;
  }
  const stayPrices = () => new Map(db.prepare('SELECT codes.code, price, price_max, source FROM stay_prices JOIN codes USING (stay)').all().map((row) => [row.code, row]));

  const leads = openLeads(db, {
    InputError, text, wholeNumber,
    // Tên, đường dẫn và liên hệ của một mã, cho trang quản trị.
    placeOf(code) {
      const room = db.prepare('SELECT id, name, area FROM rooms WHERE code = ?').get(code);
      const ma = db.prepare('SELECT stay FROM codes WHERE code = ?').get(code)?.stay;
      const stay = STAYS.find((item) => item.ma === ma);
      const name = room?.name ?? stay?.ten ?? 'Chỗ đã xoá';
      return {
        name, home: homeName(code), area: room?.area || stay?.khu || '', hostPhone: contactOf(ma)?.phone ?? '',
        url: room ? `/phong/${room.id}/${slugify(name)}` : stay ? stayPath({ ma: code, ten: name }) : null,
      };
    },
  });

  // Hạng của từng chỗ trên bản đồ, 1 là được khách quan tâm nhất. Khách chỉ nhận thứ hạng, không nhận số lượt.
  function stayRanks(list) {
    const scores = leads.interestScores();
    const first = new Map(db.prepare('SELECT code, stay FROM codes').all().map(({ code, stay }) => [code, FIRST_PICKS.indexOf(stay)]));
    const score = ({ ma }) => (scores.get(ma) ?? 0) + (first.get(ma) >= 0 ? START_SCORE * (1 - first.get(ma) / FIRST_PICKS.length) : 0);
    return new Map(list.map((stay) => [stay.ma, score(stay)]).sort((a, b) => b[1] - a[1]).map(([ma], i) => [ma, i + 1]));
  }

  function sights() {
    const saved = new Map(db.prepare('SELECT * FROM sights').all().map((row) => [row.id, row]));
    return SIGHTS.map((sight) => {
      const row = saved.get(sight.id);
      const moved = row?.lat != null;
      return {
        ...sight,
        name: tr(sight.name),
        blurb: tr(sight.blurb),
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

  // Ranh giới giữ kín địa chỉ và ghi chú: phần khách xem chỉ nhận đối tượng này, không nhận dòng gốc
  // trong cơ sở dữ liệu. Chỉ liệt kê trường được phép, nên trường mới không tự lộ ra.
  function toPublic(row, allSights) {
    const place = exactPlace(row);
    const { byRoad, list } = sightsByDistance(place, allSights, roads);
    const own = photosOf(row.id).map(({ file, small, width, height, small_width }) => ({ file, small, width, height, smallWidth: small_width }));
    return {
      id: row.id,
      url: `/phong/${row.id}/${slugify(row.name)}`,
      code: row.code,
      home: homeName(row.code),
      name: row.name,
      price: row.price,
      priceMax: row.price_max,
      types: lines(row.types),
      guests: row.guests,
      beds: row.beds,
      area: tr(row.area),
      description: row.description,
      amenities: lines(row.amenities),
      sample: row.sample === 1,
      // Phòng chưa có ảnh riêng thì dùng ảnh của chỗ ở cùng mã.
      photos: own.length ? own : stayPhotos(row.code),
      place,
      sights: list,
      byRoad,
    };
  }

  function readRoomInput(input) {
    const room = {
      name: text(input.name, 'Tên', 80),
      ...readPrices(input),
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
    if (!room.name) throw new InputError('Hãy nhập tên của chỗ ở.');
    if (String(input.place ?? '').trim()) Object.assign(room, parsePlace(input.place));
    if (room.published && room.lat === null) throw new InputError('Hãy nhập vị trí trước khi hiện phòng cho khách.');
    const shown = squash([room.types, room.beds, room.area, room.description, room.amenities].join(' \n '));
    const hidden = squash(room.address);
    if (hidden.length >= 6 && shown.includes(hidden)) {
      throw new InputError('Địa chỉ đang nằm trong phần khách đọc được. Hãy xoá khỏi loại phòng, giường, khu vực, mô tả hoặc tiện nghi.');
    }
    return room;
  }

  return {
    ...leads,
    db,
    photoDir,
    stayPhotoDir,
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
      const readNumber = (text) => String(text ?? '').replace(/[\s.()-]/g, '').replace(/^\+?84/, '0');
      const zalo = readNumber(input.zalo);
      const whatsapp = readNumber(input.whatsapp);
      if (!siteName) throw new InputError('Hãy nhập tên web.');
      if (zalo && !/^0\d{9}$/.test(zalo)) throw new InputError('Số Zalo cần có 10 chữ số, bắt đầu bằng 0.');
      if (whatsapp && !/^0\d{9}$/.test(whatsapp)) throw new InputError('Số WhatsApp cần có 10 chữ số, bắt đầu bằng 0.');
      const save = db.prepare('INSERT INTO settings VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value');
      const codes = [['googleCode', 'Mã xác minh Google'], ['bingCode', 'Mã xác minh Bing']]
        .filter(([key]) => input[key] !== undefined)
        .map(([key, label]) => [key, siteCode(input[key], label)]);
      // Trang giới thiệu chủ web. Kho mã công khai nên tên và lời giới thiệu chỉ nằm trong cơ sở dữ liệu.
      const owner = [['ownerName', 'Tên của bạn', 60], ['ownerIntro', 'Lời giới thiệu', 1000], ['ownerIntroEn', 'Lời giới thiệu tiếng Anh', 1000]]
        .filter(([key]) => input[key] !== undefined)
        .map(([key, label, max]) => [key, text(input[key], label, max)]);
      save.run('siteName', siteName);
      save.run('zalo', zalo);
      save.run('whatsapp', whatsapp);
      for (const [key, value] of [...codes, ...owner]) save.run(key, value);
    },
    // Ảnh của chủ web ở trang giới thiệu. Không có buffer là xoá ảnh.
    setOwnerPhoto(buffer) {
      const image = buffer && cleanImage(buffer);
      const old = db.prepare("SELECT value FROM settings WHERE key = 'ownerPhoto'").get()?.value;
      db.prepare("INSERT INTO settings VALUES ('ownerPhoto', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(image ? saveFile(image) : '');
      dropFile(old);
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

    // Chỉ phòng đã có ảnh. Phòng chưa có ảnh vẫn mở được bằng đường dẫn riêng, để chủ web xem trước.
    publicRooms() {
      const all = sights();
      return db.prepare('SELECT * FROM rooms WHERE published = 1 AND lat IS NOT NULL ORDER BY created_at DESC, rowid DESC')
        .all().map((row) => toPublic(row, all)).filter(({ photos }) => photos.length);
    },
    publicRoom(id) {
      const row = db.prepare('SELECT * FROM rooms WHERE id = ? AND published = 1 AND lat IS NOT NULL').get(id);
      return row ? toPublic(row, sights()) : null;
    },

    // Chỉ chỗ được chọn và đã có ảnh. Chỗ đã đăng thành phòng thì không hiện thêm lần nữa.
    publicStays() {
      const posted = new Set(db.prepare('SELECT code FROM rooms WHERE published = 1').all().map((row) => row.code));
      const prices = stayPrices();
      const covers = pickedCovers();
      const rates = leads.rates();
      const shownStays = allStays.filter((stay) => covers.has(stay.ma) && !posted.has(stay.ma));
      const ranks = stayRanks(shownStays);
      return shownStays.map((stay) => {
        const { price = null, price_max: priceMax = null, source = '' } = prices.get(stay.ma) ?? {};
        // Giá tham khảo làm tròn tới 10.000đ, để khách không hiểu là giá chính xác.
        const shown = (value) => (source && value ? Math.max(1, Math.round(value / 10_000)) * 10_000 : value);
        return {
          ...stay, khu: tr(stay.khu), ...(stay.soPhong && { soPhong: sourceName(stay.soPhong), nguonPhong: sourceName(stay.nguonPhong) }),
          gia: shown(price), giaDen: shown(priceMax), nguonGia: sourceName(source), bia: covers.get(stay.ma), hang: ranks.get(stay.ma), ...(rates.has(stay.ma) && { doiTac: true }),
        };
      });
    },
    // Một chỗ trong danh sách, cùng dạng với publicRoom() để dùng chung trang phòng. `direct`: chủ nhà đã đồng ý hợp tác.
    publicStayRoom(code) {
      const stay = this.publicStays().find(({ ma }) => String(ma) === code);
      if (!stay) return null;
      const place = { lat: stay.lat, lng: stay.lng, radius: stay.radius };
      const { byRoad, list } = sightsByDistance(place, sights(), roads);
      return {
        id: String(stay.ma), stay: true, direct: stay.doiTac === true, url: stayPath(stay), code: stay.ma, home: homeName(stay.ma),
        name: stay.ten, kind: stay.loai, price: stay.gia, priceMax: stay.giaDen, priceSource: stay.nguonGia, types: [], guests: null, beds: '', area: stay.khu,
        placeId: stay.placeId, rooms: stay.soPhong, roomsSource: stay.nguonPhong,
        description: '', amenities: [], sample: false, photos: stayPhotos(stay.ma), place, sights: list, byRoad,
      };
    },
    // Chỗ đã đồng ý hợp tác: chỉ các chỗ này mới có trang riêng trên Google.
    partnerRooms() {
      return this.publicStays().filter(({ doiTac }) => doiTac)
        .map((stay) => ({ url: stayPath(stay), name: stay.ten, photos: stayPhotos(stay.ma) }));
    },
    // Đường dẫn của phòng đã đăng mang mã này, để đường dẫn cũ của chỗ ở vẫn mở được.
    roomPathOf(code) {
      const row = db.prepare('SELECT id, name FROM rooms WHERE code = ? AND published = 1 AND lat IS NOT NULL').get(Number(code) || 0);
      return row ? `/phong/${row.id}/${slugify(row.name)}` : null;
    },
    stayPhotos,
    publicStay: (code) => allStays.find((stay) => String(stay.ma) === code && pickedCovers().has(stay.ma)),
    // Mọi chỗ, kể cả chỗ khách chưa thấy, để tra và chọn trong trang quản trị.
    adminStays() {
      const covers = new Map(db.prepare('SELECT code, small FROM stay_photos JOIN codes USING (stay) WHERE sort = 0').all().map((row) => [row.code, row.small]));
      const picked = new Set(db.prepare('SELECT code FROM codes JOIN stay_picks USING (stay)').all().map((row) => row.code));
      return allStays.map(({ ma, ten, loai, khu }) => ({ ma, ten, loai, khu, bia: covers.get(ma) ?? null, chon: picked.has(ma) }));
    },
    // Cho khách thấy hoặc ẩn một chỗ. Ẩn thì ảnh, giá và mã vẫn giữ.
    pickStay(code, picked) {
      const stay = db.prepare('SELECT stay FROM codes WHERE code = ? AND stay IS NOT NULL').get(Number(code) || 0)?.stay;
      if (!stay) return false;
      db.prepare(picked ? 'INSERT OR IGNORE INTO stay_picks VALUES (?)' : 'DELETE FROM stay_picks WHERE stay = ?').run(stay);
      return true;
    },
    adminStay(code) {
      const row = db.prepare('SELECT * FROM codes WHERE code = ?').get(Number(code) || 0);
      const stay = row && STAYS.find((item) => item.ma === row.stay);
      return stay && { ...stay, ...contactOf(stay.ma), ...stayPrices().get(row.code), photos: stayPhotos(row.code).length, picked: Boolean(db.prepare('SELECT 1 FROM stay_picks WHERE stay = ?').get(stay.ma)), ma: row.code, home: homeName(row.code) };
    },
    contactCount: () => db.prepare('SELECT COUNT(*) AS count FROM contacts').get().count,
    // list: danh sách chỗ ở đầy đủ. Khớp theo tên và vị trí, chỗ không khớp thì bỏ qua.
    saveContacts(list) {
      if (!Array.isArray(list) || list.length > 5000) throw new InputError('Tệp này không phải danh sách chỗ ở.');
      const rows = list.flatMap((item) => {
        const stay = item && stayLike(item);
        return stay ? [[stay.ma, text(item.phone, 'Điện thoại', 200), text(item.address, 'Địa chỉ', 500), text(item.link, 'Trang riêng', 500)]] : [];
      });
      return saveRows('INSERT OR REPLACE INTO contacts VALUES (?, ?, ?, ?)', rows);
    },
    // Giá của một chỗ trong danh sách. Để trống cả hai ô thì bỏ giá.
    saveStayPrice(code, input) {
      const stay = db.prepare('SELECT stay FROM codes WHERE code = ? AND stay IS NOT NULL').get(Number(code) || 0)?.stay;
      if (!stay) return false;
      const { price, price_max: priceMax } = readPrices(input);
      if (price === null) db.prepare('DELETE FROM stay_prices WHERE stay = ?').run(stay);
      else db.prepare("INSERT OR REPLACE INTO stay_prices VALUES (?, ?, ?, '')").run(stay, price, priceMax);
      return true;
    },
    // Nhiều giá một lượt: [{ name, lat, lng, price, priceMax, source }]. Giá chủ web tự nhập thì giữ, không bị tệp ghi đè.
    saveStayPrices(list) {
      if (!Array.isArray(list) || list.length > 5000) throw new InputError('Tệp này không phải danh sách giá.');
      const rows = list.flatMap((item) => {
        const stay = item && stayLike(item);
        const { price, price_max: priceMax } = stay ? readPrices({ price: item.price, price_max: item.priceMax }) : { price: null };
        return price === null ? [] : [[stay.ma, price, priceMax, text(item.source, 'Nguồn giá', 60)]];
      });
      return saveRows(`INSERT INTO stay_prices VALUES (?, ?, ?, ?) ON CONFLICT (stay) DO UPDATE
        SET price = excluded.price, price_max = excluded.price_max, source = excluded.source WHERE stay_prices.source <> ''`, rows);
    },
    // Thay ảnh của một chỗ. photos: [{ file, small }] là nội dung tệp, ảnh bìa đứng đầu. Trả về số ảnh đã lưu, 0 nếu không khớp chỗ nào.
    // `more`: giữ ảnh cũ và thêm ảnh mới vào sau, ảnh đã có thì bỏ qua.
    saveStayPhotos(item, photos, { more = false } = {}) {
      const stay = stayLike(item);
      if (!stay || !photos.length) return 0;
      const before = db.prepare('SELECT file, small FROM stay_photos WHERE stay = ? ORDER BY sort').all(stay.ma);
      const old = more ? [] : before;
      const kept = more ? before.map(({ file }) => readFileSync(join(stayPhotoDir, file))) : [];
      const images = photos.map(({ file, small }) => ({ large: cleanImage(file), small: cleanImage(small) }))
        .filter(({ large }) => !kept.some((data) => data.equals(large.data))).slice(0, MAX_STAY_PHOTOS - kept.length);
      const rows = images.map(({ large, small }, i) =>
        [stay.ma, kept.length + i, saveFile(large, stayPhotoDir), saveFile(small, stayPhotoDir), large.width, large.height, small.width]);
      db.exec('BEGIN IMMEDIATE');
      if (!more) db.prepare('DELETE FROM stay_photos WHERE stay = ?').run(stay.ma);
      const save = db.prepare('INSERT INTO stay_photos VALUES (?, ?, ?, ?, ?, ?, ?)');
      for (const row of rows) save.run(...row);
      db.exec('COMMIT');
      for (const name of old.flatMap(({ file, small }) => [file, small])) rmSync(join(stayPhotoDir, name), { force: true });
      return rows.length;
    },
    // Bảng mọi chỗ ở kèm vị trí thật và liên hệ, chỉ dành cho trang quản trị.
    homeTable() {
      const rooms = new Map(db.prepare('SELECT * FROM rooms').all().map((room) => [room.code, room]));
      const prices = stayPrices();
      return db.prepare('SELECT * FROM codes ORDER BY code').all().flatMap(({ code, stay: ma }) => {
        const room = rooms.get(code);
        const stay = STAYS.find((item) => item.ma === ma);
        if (!room && !stay) return [];
        const contact = contactOf(ma);
        const { lat, lng } = room?.lat != null ? room : stay ?? {};
        return [{
          home: homeName(code), name: room?.name ?? stay.ten, type: stay?.loai ?? '', area: room?.area || stay?.khu || '',
          price: (room ?? prices.get(code))?.price ?? null, priceMax: (room ?? prices.get(code))?.price_max ?? null,
          priceSource: room ? '' : prices.get(code)?.source ?? '',
          phone: contact?.phone ?? '', address: room?.address || contact?.address || '', lat, lng, link: contact?.link ?? '',
          note: room?.note ?? '', posted: room ? (!room.published ? 'Phòng nháp' : photosOf(room.id).length || stayPhotos(code).length ? 'Đang hiện cho khách' : 'Chưa có ảnh nên khách chưa thấy') : '',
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
        url: `/phong/${row.id}/${slugify(row.name)}`,
        photos: photosOf(row.id),
        shown: row.published === 1 && row.lat !== null && (photosOf(row.id).length || stayPhotos(row.code).length) > 0,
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
