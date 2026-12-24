import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../server.js';

const PASSWORD = 'mat-khau-thu-nghiem';
const HIDDEN = {
  name: 'Phòng <b>Giấu</b>', price: 500000, guests: 2, place: '20.24613, 105.92427', exact: false,
  address: 'Số 7 ngõ Bí Mật', note: 'Chủ nhà tên Riêng Tư', published: true,
};
const SHOWN = { ...HIDDEN, name: 'Phòng Hiện', place: '20.22621, 105.93313', exact: true, note: 'Ghi chú kín' };
const SECRETS = ['20.24613', '105.92427', 'Bí Mật', 'Riêng Tư'];
const photo = readFileSync(new URL('../scripts/mau/room-deluxe-nho.webp', import.meta.url));

let dir;
let app;
let base;
let cookie;
const ids = {};

const get = (path, options) => fetch(base + path, { redirect: 'manual', ...options });
const admin = (method, path, body, headers = {}) => fetch(`${base}/api/quan-tri/${path}`, {
  method, headers: { 'X-Quan-Tri': '1', Cookie: cookie ?? '', ...headers },
  body: body === undefined || Buffer.isBuffer(body) ? body : JSON.stringify(body),
});
async function start(options) {
  const started = createApp(options);
  await new Promise((resolve) => started.server.listen(0, '127.0.0.1', resolve));
  return { ...started, base: `http://127.0.0.1:${started.server.address().port}` };
}

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'phong-'));
  app = await start({ dataDir: join(dir, 'a'), adminPassword: PASSWORD, publicUrl: 'https://vi-du.vn' });
  base = app.base;
  const login = await admin('POST', 'dang-nhap', { password: PASSWORD });
  cookie = login.headers.get('set-cookie').split(';')[0];
  ids.hidden = (await (await admin('POST', 'phong', HIDDEN)).json()).id;
  ids.shown = (await (await admin('POST', 'phong', SHOWN)).json()).id;
});
after(() => {
  app.server.close();
  app.server.closeAllConnections();
  rmSync(dir, { recursive: true, force: true });
});

const roomUrl = (id) => app.store.publicRoom(id).url;

test('phòng giấu vị trí không lộ toạ độ, địa chỉ hay ghi chú ở bất kỳ trang nào', async () => {
  const url = roomUrl(ids.hidden);
  const paths = ['/', '/?gan=tam-coc', url, `${url}?diem=tam-coc&diem=trang-an`,
    `${url}/lich-trinh?diem=tam-coc&diem=trang-an`, `/phong/${ids.hidden}`, `/phong/${ids.hidden}/khong-dung`];
  for (const path of paths) {
    const response = await get(path);
    const seen = JSON.stringify([...response.headers]) + await response.text();
    for (const secret of SECRETS) assert.ok(!seen.includes(secret), `${path} lộ "${secret}"`);
  }
  assert.ok(!JSON.stringify(app.store.publicRoom(ids.hidden)).match(/20\.24613|105\.92427|Bí Mật|Riêng Tư/));
});

test('khoảng cách của phòng giấu vị trí tính từ vị trí đã làm tròn', () => {
  const before = app.store.publicRoom(ids.hidden).sights.map((sight) => sight.km);
  app.store.updateRoom(ids.hidden, { ...HIDDEN, place: '20.24401, 105.92601' });
  assert.deepEqual(app.store.publicRoom(ids.hidden).sights.map((sight) => sight.km), before);
  app.store.updateRoom(ids.hidden, HIDDEN);
});

test('chỉ phòng hiện vị trí có nút Google Maps', async () => {
  const hidden = await (await get(roomUrl(ids.hidden))).text();
  assert.ok(!hidden.includes('google.com/maps'));
  assert.ok(hidden.includes('Nhắn Zalo để nhận địa chỉ chính xác'));
  const shown = await (await get(roomUrl(ids.shown))).text();
  assert.ok(shown.includes('google.com/maps/dir/?api=1&amp;destination=20.22621,105.93313'));
  assert.ok(shown.includes('Bí Mật'));
  assert.ok(!shown.includes('Ghi chú kín'));
});

test('không cho đăng phòng giấu vị trí khi mô tả có địa chỉ', async () => {
  const response = await admin('POST', 'phong', { ...HIDDEN, description: 'Nằm ở SỐ 7, ngõ bí mật.' });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /địa chỉ/);
});

test('nội dung do người dùng nhập được thoát ký tự', async () => {
  const page = await (await get(roomUrl(ids.hidden))).text();
  assert.ok(page.includes('Phòng &lt;b&gt;Giấu&lt;/b&gt;'));
  assert.ok(!page.includes('<b>Giấu'));
});

test('phòng chưa đăng và mã sai đều trả về 404', async () => {
  const draft = app.store.createRoom({ ...HIDDEN, published: false });
  assert.equal((await get(`/phong/${draft}`)).status, 404);
  assert.equal((await get('/phong/0000000000')).status, 404);
  assert.equal((await get('/anh/..%2f..%2fphong.db')).status, 404);
  assert.equal((await get('/data/phong.db')).status, 404);
});

test('trang quản trị chặn người chưa đăng nhập và yêu cầu từ web khác', async () => {
  assert.equal((await get('/api/quan-tri/du-lieu')).status, 401);
  assert.equal((await admin('DELETE', `phong/${ids.shown}`, undefined, { Cookie: '' })).status, 401);
  assert.equal((await admin('DELETE', `phong/${ids.shown}`, undefined, { 'X-Quan-Tri': '' })).status, 403);
  assert.equal((await admin('POST', 'dang-nhap', { password: 'sai' })).status, 401);
  assert.equal((await admin('POST', 'dang-nhap', null)).status, 400);
});

test('tải, đổi bìa và xoá ảnh', async () => {
  const { photoDir } = app.store;
  const add = async () => (await (await admin('POST', `phong/${ids.shown}/anh`, photo)).json()).id;
  const [first, second] = [await add(), await add()];
  assert.equal((await admin('PUT', `anh/${second}/nho`, photo)).status, 200);
  assert.equal((await admin('PUT', `anh/${second}/bia`)).status, 200);
  const { photos } = app.store.publicRoom(ids.shown);
  assert.ok(photos[0].small);
  const image = await get(`/anh/${photos[0].file}`);
  assert.equal(image.headers.get('content-type'), 'image/webp');
  assert.equal((await admin('POST', `phong/${ids.shown}/anh`, Buffer.from('không phải ảnh'.repeat(9)))).status, 400);
  assert.equal((await admin('PUT', 'diem/tam-coc/anh', photo)).status, 200);
  assert.equal((await admin('PUT', 'diem/khong-co/anh', photo)).status, 400);
  for (const id of [first, second]) await admin('DELETE', `anh/${id}`);
  await admin('DELETE', 'diem/tam-coc/anh');
  assert.deepEqual(readdirSync(photoDir), []);
});

test('lịch trình bỏ qua mã điểm sai và nhắc khi chọn quá ít hoặc quá nhiều', async () => {
  const url = `${roomUrl(ids.hidden)}/lich-trinh`;
  assert.match(await (await get(`${url}?diem=tam-coc&diem=sai`)).text(), /Hãy chọn từ 2 đến 4/);
  assert.match(await (await get(`${url}?diem=tam-coc&diem=trang-an&diem=hoa-lu&diem=hang-mua&diem=bai-dinh`)).text(), /Hãy chọn từ 2 đến 4/);
  const plan = await (await get(`${url}?diem=tam-coc&diem=trang-an`)).text();
  assert.match(plan, /Về tới phòng/);
  assert.match(plan, /https:\/\/vi-du\.vn\/phong\//);
});

test('thiếu mọi biến trong .env thì web vẫn chạy, trang quản trị tự tắt', async () => {
  const bare = await start({ dataDir: join(dir, 'b') });
  try {
    assert.equal(bare.adminEnabled, false);
    const home = await fetch(bare.base);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /Chưa có phòng nào/);
    const login = await fetch(`${bare.base}/api/quan-tri/dang-nhap`, {
      method: 'POST', headers: { 'X-Quan-Tri': '1' }, body: '{"password":""}',
    });
    assert.equal(login.status, 503);
  } finally {
    bare.server.close();
    bare.server.closeAllConnections();
  }
});
