import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { DAILY_LIMITS, googleDay } from '../lib/google.js';
import { STAYS, homeName } from '../lib/cho-o.js';
import { groundAt } from '../lib/cho-dat.js';
import { distanceKm } from '../lib/geo.js';
import { createApp } from '../server.js';

const GOOGLE = { browserKey: 'KHOA-TRINH-DUYET', mapId: 'MA-BAN-DO', routesKey: 'KHOA-MAY-CHU' };
const HIDDEN = {
  name: 'Nhà Của Bà Tư', price: 500000, guests: 2, place: '20.24613, 105.92427',
  address: 'Số 7 ngõ Bí Mật', note: 'Chủ nhà tên Riêng Tư', published: true,
};
const SECRETS = /Bí Mật|Riêng Tư|KHOA-MAY-CHU/;
const ROUTE = {
  distanceMeters: 2345, duration: '601s', warnings: [],
  polyline: { geoJsonLinestring: { coordinates: [[105.925, 20.245], [105.93, 20.25]] } },
};

const PHOTO = readFileSync(new URL('../scripts/mau/room-deluxe-nho.webp', import.meta.url));

let dir;
let count = 0;
let app;
let base;
let calls;
let answer;
const ids = {};

async function start(google) {
  const started = createApp({
    dataDir: join(dir, String(count++)), google,
    fetchImpl: async (url, options) => {
      calls.push({ url, headers: options.headers, body: JSON.parse(options.body) });
      return answer(calls.at(-1).body);
    },
  });
  await new Promise((resolve) => started.server.listen(0, '127.0.0.1', resolve));
  return started;
}
const stop = ({ server }) => { server.close(); server.closeAllConnections(); };
const get = (path, options) => fetch(base + path, options);
const reply = (routes, status = 200) => new Response(JSON.stringify({ routes }), { status });

before(() => { dir = mkdtempSync(join(tmpdir(), 'ban-do-')); });
after(() => rmSync(dir, { recursive: true, force: true }));
beforeEach(async () => {
  calls = [];
  answer = () => reply([ROUTE]);
  app = await start(GOOGLE);
  base = `http://127.0.0.1:${app.server.address().port}`;
  ids.hidden = app.store.createRoom(HIDDEN);
  ids.shown = app.store.createRoom({ ...HIDDEN, name: 'Nhà Trọ Ông Sáu', place: '20.22621, 105.93313', note: '' });
});
afterEach(() => stop(app));

test('trang bản đồ không lộ địa chỉ, ghi chú hay khoá máy chủ', async () => {
  app.store.deleteRoom(ids.shown);
  for (const path of ['/ban-do', `/ban-do?phong=${ids.hidden}`, `/ban-do/${ids.hidden}`, `/api/duong-di?phong=${ids.hidden}&diem=tam-coc`]) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.doesNotMatch(JSON.stringify([...response.headers]) + await response.text(), SECRETS, path);
  }
  const page = await (await get(`/ban-do/${ids.hidden}`)).text();
  assert.doesNotMatch(page, /google\.com\/maps/);
  assert.match(page, /Nhắn Zalo để hỏi phòng và đường vào/);
});

test('gửi cho Google vị trí của phòng', async () => {
  const { place } = app.store.publicRoom(ids.hidden);
  const route = await (await get(`/api/duong-di?phong=${ids.hidden}&diem=tam-coc`)).json();
  assert.deepEqual(calls[0].body.origin.location.latLng, { latitude: place.lat, longitude: place.lng });
  assert.equal(calls[0].body.travelMode, 'TWO_WHEELER');
  assert.equal(calls[0].headers['X-Goog-Api-Key'], 'KHOA-MAY-CHU');
  assert.deepEqual([route.mode, route.meters, route.minutes], ['xe-may', 2345, 10]);
});

test('API đường đi từ chối mã sai và toạ độ tuỳ ý, không gọi Google', async () => {
  const draft = app.store.createRoom({ ...HIDDEN, published: false });
  for (const [query, status] of [
    ['phong=0000000000&diem=tam-coc', 404], [`phong=${ids.shown}&diem=khong-co`, 404], [`phong=${draft}&diem=tam-coc`, 404],
    [`phong=${ids.shown}`, 400], ['', 400], [`phong=${ids.shown}&diem=tam-coc&lat=20.1&lng=105.9`, 400],
    [`phong=${ids.shown}&diem=20.1,105.9`, 404], [`phong=${ids.shown}&diem=tam-coc&diem=trang-an`, 400],
  ]) assert.equal((await get(`/api/duong-di?${query}`)).status, status, query);
  assert.equal(calls.length, 0);
});

test('không có đường xe máy thì dùng ô tô, ghi rõ và trừ hai lượt', async () => {
  answer = (body) => reply(body.travelMode === 'DRIVE' ? [ROUTE] : []);
  const route = await (await get(`/api/duong-di?phong=${ids.shown}&diem=tam-coc`)).json();
  assert.equal(route.mode, 'o-to');
  assert.equal(calls.length, 2);
});

test('hết hạn mức trong ngày thì ngừng gọi Google', async () => {
  for (let i = 0; i < DAILY_LIMITS['duong-di']; i++) assert.ok(app.store.takeQuota('duong-di', DAILY_LIMITS['duong-di'], googleDay()));
  const response = await get(`/api/duong-di?phong=${ids.shown}&diem=tam-coc`);
  assert.equal(response.status, 429);
  assert.match((await response.json()).error, /hết lượt/);
  assert.equal(calls.length, 0);
  assert.ok(app.store.takeQuota('duong-di', 1, '2099-01-01'), 'ngày mới được tính lại từ đầu');
});

test('giới hạn số lần xem đường theo IP', async () => {
  const codes = [];
  for (let i = 0; i < 11; i++) codes.push((await get(`/api/duong-di?phong=${ids.shown}&diem=tam-coc`)).status);
  assert.deepEqual([codes[9], codes[10]], [200, 429]);
});

test('Google lỗi thì báo nhẹ nhàng, không lộ chi tiết', async () => {
  answer = () => reply([], 403);
  const response = await get(`/api/duong-di?phong=${ids.shown}&diem=tam-coc`);
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'Chưa xem được đường đi lúc này.' });
});

test('khoá trình duyệt chỉ trả về khi mở bản đồ từ chính web này', async () => {
  for (const path of ['/', '/ban-do', `/ban-do/${ids.shown}`]) {
    assert.doesNotMatch(await (await get(path)).text(), /KHOA-TRINH-DUYET/);
  }
  const open = (site) => get('/api/mo/ban-do', { method: 'POST', headers: { 'Sec-Fetch-Site': site } });
  assert.deepEqual(await (await open('same-origin')).json(), { key: 'KHOA-TRINH-DUYET', mapId: 'MA-BAN-DO' });
  assert.equal((await open('cross-site')).status, 403);
});

test('chỉ trang bản đồ mở CSP cho Google', async () => {
  const csp = async (path) => (await get(path)).headers.get('content-security-policy');
  const url = app.store.publicRoom(ids.shown).url;
  for (const path of ['/', url, '/quan-tri']) assert.doesNotMatch(await csp(path), /google|unsafe/);
  const policy = await csp('/ban-do');
  assert.match(policy, /googleapis\.com/);
  assert.match(policy, /frame-ancestors 'self'/);
  assert.doesNotMatch(policy, /unsafe-inline/);
});

test('thiếu khoá thì dùng bản đồ miễn phí, không gọi Google', async () => {
  stop(app);
  app = await start({});
  base = `http://127.0.0.1:${app.server.address().port}`;
  const home = await get('/');
  assert.match(home.headers.get('content-security-policy'), /worker-src 'self'/);
  assert.doesNotMatch(home.headers.get('content-security-policy'), /google|unsafe|https:/);
  assert.match(await home.text(), /id="ban-do"/, 'chưa có phòng vẫn có bản đồ chuyến đi');
  assert.match(await (await get('/ban-do')).text(), /data-bay="tam-coc"/);

  const id = app.store.createRoom(HIDDEN);
  assert.doesNotMatch(await (await get('/ban-do')).text(), new RegExp(HIDDEN.name), 'chưa có ảnh thì khách chưa thấy');
  app.store.addPhoto(id, PHOTO);
  const { url } = app.store.publicRoom(id);
  assert.match(await (await get(url)).text(), /id="ban-do"/);

  const response = await get(`/ban-do?phong=${id}`);
  const policy = response.headers.get('content-security-policy');
  assert.doesNotMatch(policy, /google|unsafe|https:/);
  assert.match(policy, /worker-src 'self'/);
  assert.match(policy, /frame-ancestors 'self'/);
  const text = await response.text();
  assert.match(text, /dia-hinh\.js/);
  assert.match(text, new RegExp(app.store.publicRoom(id).name));
  assert.doesNotMatch(text, SECRETS);
  assert.doesNotMatch(text, /nonce|googleapis/);

  assert.equal((await get(`/ban-do/${id}`)).status, 404);
  assert.equal((await get('/api/mo/ban-do', { method: 'POST' })).status, 503);
  assert.equal((await get('/api/mo/ban-do-3d', { method: 'POST' })).status, 503);
  assert.equal((await get(`/api/duong-di?phong=${id}`)).status, 200);
  assert.equal(calls.length, 0);
});

test('chỗ ở khác chỉ ra ngoài với tên, mã, loại, khu, giá, ảnh và vị trí', async () => {
  stop(app);
  app = await start({});
  base = `http://127.0.0.1:${app.server.address().port}`;
  assert.deepEqual(await (await get('/api/cho-o')).json(), [], 'chưa có ảnh thì khách chưa thấy');
  // Coi như mọi chỗ đều đã có ảnh.
  app.store.db.exec("INSERT INTO stay_photos SELECT stay, 0, 'a.webp', 'b.webp', 4, 3, 4 FROM codes WHERE stay IS NOT NULL");
  app.store.db.exec('INSERT OR IGNORE INTO stay_picks SELECT stay FROM codes WHERE stay IS NOT NULL');
  const text = await (await get('/api/cho-o')).text();
  const shown = JSON.parse(text);
  assert.equal(shown.length, STAYS.length);
  assert.equal(new Set(shown.map((stay) => stay.ma)).size, shown.length);
  const codes = new Map();
  const listed = new Map(app.store.db.prepare('SELECT code, stay FROM codes').all().map((row) => [row.code, row.stay]));
  for (const stay of shown) {
    const real = STAYS.find((item) => item.ma === listed.get(stay.ma));
    codes.set(real.ma, stay.ma);
    assert.deepEqual(Object.keys(stay).filter((key) => !['placeId', 'soPhong', 'nguonPhong'].includes(key)), ['ma', 'ten', 'loai', 'khu', 'lat', 'lng', 'radius', 'gia', 'giaDen', 'nguonGia', 'bia', 'hang']);
    assert.equal(stay.ten, real.ten);
    if (real.gan) assert.ok(stay.radius >= 100 && distanceKm(stay, real) * 1000 < stay.radius + 1, 'chưa chắc vị trí thì có vòng tròn');
    else assert.deepEqual([stay.lat, stay.lng, stay.radius], [real.lat, real.lng, 0]);
    assert.ok(!stay.radius || groundAt(stay) !== 0, `Home ${stay.ma} nằm dưới nước`);
  }
  assert.ok(shown.filter((stay) => codes.get(stay.ma) === stay.ma).length < 50, 'mã không theo thứ tự trong tệp công khai');

  // Đăng một chỗ thành phòng thì giữ mã, và chấm của nó nhường cho phòng.
  const [real] = STAYS;
  const id = app.store.createRoom({ name: real.ten, place: `${real.lat}, ${real.lng}`, published: true });
  assert.equal(app.store.publicRoom(id).home, homeName(codes.get(real.ma)));
  assert.equal(app.store.publicStays().length, STAYS.length - 1);
  assert.ok(!app.store.publicStays().some((stay) => stay.ma === codes.get(real.ma)));
  app.store.deleteRoom(id);
  assert.deepEqual(app.store.publicStays(), shown);

  // Mã đổi mỗi lần chạy, nên chọn chỗ theo số trong tệp: vài chỗ ở xa nằm ngoài lưới đường và không có tuyến nào.
  const legs = await (await get(`/api/duong-di?cho=${codes.get(STAYS[1].ma)}`)).json();
  assert.deepEqual(Object.keys(legs[0]), ['id', 'km', 'minutes', 'line']);
  assert.equal(legs.length, 19);
  assert.deepEqual(await (await get(`/api/duong-di?cho=${codes.get(298)}`)).json(), [], 'ngoài lưới đường thì không có tuyến');
  assert.equal((await get('/api/duong-di?cho=99999')).status, 404);
  assert.equal((await get('/api/duong-di?cho=2&lat=20')).status, 400);
  assert.equal((await get('/api/quan-tri/cho-o/1')).status, 401);
});

test('tệp của bản đồ miễn phí nằm trên máy chủ này', async () => {
  for (const [path, type] of [
    ['/dia-hinh.js', 'text/javascript'], ['/maplibre/maplibre-gl.mjs', 'text/javascript'],
    ['/maplibre/maplibre-gl-worker.mjs', 'text/javascript'], ['/ban-do-nen/o/14/13013/7249.pbf', 'application/x-protobuf'],
    ['/ban-do-nen/noi.json', 'application/json'],
    ['/ban-do-nen/anh/10/812/452.webp', 'image/webp'], ['/ban-do-nen/dia-hinh/10/812/452.webp', 'image/webp'],
  ]) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.ok(response.headers.get('content-type').startsWith(type), path);
  }
});
