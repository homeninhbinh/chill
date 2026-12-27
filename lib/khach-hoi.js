// Khách hỏi phòng, lượt quan tâm từng chỗ ở và hoa hồng. Chỉ trang quản trị đọc được dữ liệu ở đây.
import { randomBytes } from 'node:crypto';
import { newPushKey } from './bao-tin.js';

export const LEADS = `
  CREATE TABLE leads (
    id TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    closed_at INTEGER,
    code INTEGER,
    name TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    arrive TEXT NOT NULL DEFAULT '',
    leave TEXT NOT NULL DEFAULT '',
    guests INTEGER,
    hour INTEGER,
    type TEXT NOT NULL DEFAULT '',
    extras TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'moi',
    total INTEGER,
    commission INTEGER,
    note TEXT NOT NULL DEFAULT '',
    erased INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX leads_created ON leads(created_at);
  CREATE TABLE interest (day TEXT NOT NULL, kind TEXT NOT NULL, code INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, kind, code));
  CREATE TABLE deals (code INTEGER PRIMARY KEY, rate REAL NOT NULL);
  CREATE TABLE push_devices (endpoint TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
  CREATE TABLE push_key (id INTEGER PRIMARY KEY CHECK (id = 1), jwk TEXT NOT NULL);
`;

export const STATUSES = ['moi', 'dang-hoi', 'da-chot', 'khong-chot'];
export const EXTRAS = ['Thuê xe máy', 'Xe đưa đón', 'Tour trong ngày'];
// Từ số khách này trở lên thì tính là đoàn.
export const MIN_GROUP = 8;
export const MAX_GUESTS = 500;
export const GROUP_EXTRAS = [...EXTRAS, 'Ăn tại chỗ', 'Tiệc nướng', 'Hội trường', 'Hoá đơn công ty'];
export const BUDGETS = ['Dưới 500.000đ', '500.000đ đến 1 triệu', 'Trên 1 triệu'];
export const PARTIES = ['Gia đình', 'Bạn bè', 'Công ty', 'Lớp học', 'Đoàn đi lễ'];
// Các cột có thêm từ khi web nhận yêu cầu của đoàn.
export const GROUP_COLUMNS = `
  ALTER TABLE leads ADD COLUMN rooms INTEGER;
  ALTER TABLE leads ADD COLUMN budget TEXT NOT NULL DEFAULT '';
  ALTER TABLE leads ADD COLUMN party TEXT NOT NULL DEFAULT '';
`;
const DAY = 24 * 60 * 60 * 1000;
// Sau số ngày này kể từ lần sửa cuối, tên, số điện thoại và tin nhắn của khách bị xoá. Số tiền vẫn giữ để xem doanh thu.
export const KEEP_DAYS = 180;
const REPORT_DAYS = 30;
const MAX_PER_DAY = 300;
const REPEAT_MS = 30 * 60 * 1000;
const MAX_DEVICES = 10;

// Ngày theo giờ Việt Nam.
export const vnDay = (time) => new Date(time + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

export function readPhone(value) {
  const phone = String(value ?? '').replace(/[\s.()-]/g, '').replace(/^(\+?84|0084)(?=\d{9}$)/, '0');
  return /^(0\d{9}|\+[1-9]\d{7,14})$/.test(phone) ? phone : null;
}

const isDay = (value) => /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

// Khách ở toàn đêm Chủ nhật đến thứ Năm. Chỉ có ngày đến thì xét một đêm đó.
export function isMidweek(arrive, leave) {
  if (!arrive) return false;
  const first = Date.parse(arrive);
  const nights = leave ? Math.round((Date.parse(leave) - first) / DAY) : 1;
  return nights < 7 && Array.from({ length: nights }, (_, i) => new Date(first + i * DAY).getUTCDay()).every((day) => day < 5);
}

// tools: { InputError, text, wholeNumber } của store.js. placeOf(code) → tên, đường dẫn và liên hệ của chỗ ở.
export function openLeads(db, { InputError, text, wholeNumber, placeOf }) {
  const knownCode = (value) => {
    const code = Number(value) || null;
    return code && db.prepare('SELECT 1 FROM codes WHERE code = ?').get(code) ? code : null;
  };
  const rates = () => new Map(db.prepare('SELECT code, rate FROM deals').all().map(({ code, rate }) => [code, rate]));

  // Phần khách tự điền, dùng chung cho khung trên web và khi chủ web nhập tay.
  function readRequest(input, now) {
    const phone = readPhone(input.phone);
    if (!phone) throw new InputError('Số Zalo chưa đúng. Số Việt Nam có 10 chữ số, số nước ngoài bắt đầu bằng dấu +.');
    const day = (value, label) => {
      const result = String(value ?? '');
      if (result && !isDay(result)) throw new InputError(`${label} không hợp lệ.`);
      return result;
    };
    const arrive = day(input.arrive, 'Ngày đến');
    const leave = day(input.leave, 'Ngày về');
    if (arrive && leave && leave <= arrive) throw new InputError('Ngày về cần sau ngày đến.');
    if (arrive > vnDay(now + 730 * DAY)) throw new InputError('Ngày đến xa quá, hãy kiểm tra lại.');
    return {
      code: knownCode(input.code), phone, arrive, leave,
      name: text(input.name, 'Tên', 80),
      guests: wholeNumber(input.guests, 'Số khách', MAX_GUESTS),
      rooms: wholeNumber(input.rooms, 'Số phòng', 200),
      budget: BUDGETS.find((item) => item === input.budget) ?? '',
      party: PARTIES.find((item) => item === input.party) ?? '',
      hour: wholeNumber(input.hour, 'Giờ đến', 23),
      type: text(input.type, 'Loại phòng', 100),
      extras: GROUP_EXTRAS.filter((item) => Array.isArray(input.extras) && input.extras.includes(item)).join(', '),
      message: text(input.message, 'Tin nhắn', 3000),
    };
  }
  function insert(row) {
    const keys = Object.keys(row);
    db.prepare(`INSERT INTO leads (${keys}) VALUES (${keys.map((key) => `:${key}`)})`).run(row);
  }
  const newId = () => randomBytes(8).toString('hex');

  const eraseOld = (now = Date.now()) => db.prepare(`UPDATE leads SET name = '', phone = '', message = '', note = '', erased = 1
    WHERE erased = 0 AND updated_at < ?`).run(now - KEEP_DAYS * DAY).changes;

  return {
    // Khách gửi lại trong nửa giờ thì sửa yêu cầu cũ. Trả về true nếu là yêu cầu mới.
    addLead(input, now = Date.now()) {
      const row = readRequest(input, now);
      const old = db.prepare("SELECT id FROM leads WHERE phone = ? AND code IS ? AND status = 'moi' AND created_at > ?").get(row.phone, row.code, now - REPEAT_MS);
      if (old) {
        const set = Object.keys(row).map((key) => `${key} = :${key}`);
        db.prepare(`UPDATE leads SET ${set}, updated_at = :now WHERE id = :id`).run({ ...row, now, id: old.id });
        return false;
      }
      if (db.prepare('SELECT COUNT(*) AS count FROM leads WHERE created_at > ?').get(now - DAY).count >= MAX_PER_DAY) {
        throw new InputError('Web đang nhận quá nhiều yêu cầu. Bạn nhắn Zalo giúp mình nhé.');
      }
      insert({ id: newId(), created_at: now, updated_at: now, ...row });
      return true;
    },
    // Khách nhắn thẳng Zalo thì chủ web tự ghi lại, để tính đủ doanh thu.
    addOwnLead(input, now = Date.now()) {
      const id = newId();
      insert({ id, created_at: now, updated_at: now, ...readRequest(input, now), status: 'dang-hoi' });
      return id;
    },
    updateLead(id, input, now = Date.now()) {
      const old = db.prepare('SELECT status, closed_at FROM leads WHERE id = ?').get(id);
      if (!old) return false;
      if (!STATUSES.includes(input.status)) throw new InputError('Trạng thái không hợp lệ.');
      const total = wholeNumber(input.total, 'Tổng tiền phòng', 1_000_000_000);
      const commission = wholeNumber(input.commission, 'Hoa hồng', 1_000_000_000);
      const closed = input.status === 'da-chot' ? old.closed_at ?? now : null;
      db.prepare('UPDATE leads SET status = ?, total = ?, commission = ?, note = ?, closed_at = ?, updated_at = ? WHERE id = ?')
        .run(input.status, total, commission, text(input.note, 'Ghi chú', 2000), closed, now, id);
      return true;
    },
    deleteLead: (id) => db.prepare('DELETE FROM leads WHERE id = ?').run(id).changes > 0,
    eraseOld,
    newLeads: () => db.prepare("SELECT COUNT(*) AS count FROM leads WHERE status = 'moi'").get().count,

    adminLeads() {
      const deals = rates();
      return db.prepare('SELECT * FROM leads ORDER BY created_at DESC, rowid DESC LIMIT 500').all()
        .map((row) => ({ ...row, erased: row.erased === 1, group: row.guests >= MIN_GROUP, midweek: isMidweek(row.arrive, row.leave), place: row.code ? placeOf(row.code) : null, rate: deals.get(row.code) ?? null }));
    },
    // Đếm lượt mở một chỗ ('xem') và lượt bấm Zalo ('zalo'). Không lưu gì về khách. Mã 0 là không rõ chỗ nào.
    countInterest(kind, code, now = Date.now()) {
      if (!['xem', 'zalo'].includes(kind)) throw new InputError('Dữ liệu gửi lên không hợp lệ.');
      db.prepare('INSERT INTO interest VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET count = count + 1').run(vnDay(now), kind, knownCode(code) ?? 0);
    },
    // Trong 30 ngày: chỗ nào được quan tâm nhất. Trong tháng này: bao nhiêu khách hỏi, bao nhiêu khách chốt, hoa hồng bao nhiêu.
    report(now = Date.now()) {
      const since = now - REPORT_DAYS * DAY;
      const places = new Map();
      const add = (code, key, count) => {
        if (!places.has(code)) places.set(code, { code, views: 0, zalo: 0, leads: 0 });
        places.get(code)[key] += count;
      };
      for (const { kind, code, count } of db.prepare('SELECT kind, code, SUM(count) AS count FROM interest WHERE day > ? GROUP BY kind, code').all(vnDay(since))) {
        add(code, kind === 'xem' ? 'views' : 'zalo', count);
      }
      for (const { code, count } of db.prepare('SELECT code, COUNT(*) AS count FROM leads WHERE created_at > ? GROUP BY code').all(since)) add(code ?? 0, 'leads', count);
      const all = [...places.values()];
      const sum = (key) => all.reduce((total, place) => total + place[key], 0);
      const deals = rates();
      // Để lại số là quan tâm thật nhất, rồi tới bấm Zalo, rồi mới tới xem.
      const score = (place) => place.leads * 20 + place.zalo * 5 + place.views;
      const month = Date.parse(`${vnDay(now).slice(0, 7)}-01T00:00:00+07:00`);
      const closed = db.prepare('SELECT COUNT(*) AS count, COALESCE(SUM(commission), 0) AS commission, COALESCE(SUM(commission IS NULL), 0) AS missing FROM leads WHERE closed_at >= ?').get(month);
      return {
        views: sum('views'), zalo: sum('zalo'), leads: sum('leads'),
        month: { leads: db.prepare('SELECT COUNT(*) AS count FROM leads WHERE created_at >= ?').get(month).count, closed: closed.count, commission: closed.commission, missing: closed.missing },
        top: all.filter(({ code }) => code).sort((a, b) => score(b) - score(a)).slice(0, 15)
          .map((place) => ({ ...place, ...placeOf(place.code), rate: deals.get(place.code) ?? null })),
        partners: deals.size,
      };
    },

    rates,
    // Mức hoa hồng chủ nhà đã đồng ý, tính theo phần trăm. Để trống là chưa thoả thuận.
    saveDeal(value, rateText) {
      const code = knownCode(value);
      if (!code) return false;
      if (rateText === '' || rateText === null || rateText === undefined) {
        db.prepare('DELETE FROM deals WHERE code = ?').run(code);
        return true;
      }
      const rate = Number(String(rateText).replace(',', '.'));
      if (!(rate > 0 && rate <= 50)) throw new InputError('Hoa hồng cần từ trên 0 đến 50 phần trăm.');
      db.prepare('INSERT OR REPLACE INTO deals VALUES (?, ?)').run(code, rate);
      return true;
    },

    pushKey() {
      const saved = db.prepare('SELECT jwk FROM push_key').get();
      if (saved) return JSON.parse(saved.jwk);
      const jwk = newPushKey();
      db.prepare('INSERT INTO push_key VALUES (1, ?)').run(JSON.stringify(jwk));
      return jwk;
    },
    pushDevices: () => db.prepare('SELECT endpoint FROM push_devices').all().map(({ endpoint }) => endpoint),
    addPushDevice(endpoint, now = Date.now()) {
      db.prepare('INSERT OR REPLACE INTO push_devices VALUES (?, ?)').run(endpoint, now);
      db.prepare('DELETE FROM push_devices WHERE endpoint NOT IN (SELECT endpoint FROM push_devices ORDER BY created_at DESC, rowid DESC LIMIT ?)').run(MAX_DEVICES);
    },
    dropPushDevice: (endpoint) => db.prepare('DELETE FROM push_devices WHERE endpoint = ?').run(endpoint),
  };
}
