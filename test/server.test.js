import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../server.js';

const PASSWORD = 'mat-khau-thu-nghiem';
const HIDDEN = {
  name: 'Nhà Của Bà Tư', description: 'Có <b>ban công</b>.', price: 500000, guests: 2, place: '20.24613, 105.92427',
  address: 'Số 7 ngõ Bí Mật', note: 'Chủ nhà tên Riêng Tư', published: true,
};
const SHOWN = { ...HIDDEN, name: 'Nhà Trọ Ông Sáu', place: '20.22621, 105.93313', note: 'Ghi chú kín' };
const SECRETS = ['Bí Mật', 'Riêng Tư'];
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

test('phòng không lộ địa chỉ hay ghi chú ở bất kỳ trang nào', async () => {
  const url = roomUrl(ids.hidden);
  const paths = ['/', '/?gan=tam-coc', url, `${url}?diem=tam-coc&diem=trang-an`,
    `/?diem=tam-coc&diem=hoa-lu&ngay=2`, `/ban-do?phong=${ids.hidden}`,
    `/api/chuyen-di?diem=tam-coc&ngay=1`, `/api/chuyen-di?diem=tam-coc&trang=phong&phong=${ids.hidden}`, `/api/duong-di?phong=${ids.hidden}`, `/phong/${ids.hidden}`, `/phong/${ids.hidden}/khong-dung`];
  for (const path of paths) {
    const response = await get(path);
    const seen = JSON.stringify([...response.headers]) + await response.text();
    for (const secret of SECRETS) assert.ok(!seen.includes(secret), `${path} lộ "${secret}"`);
  }
  assert.ok(!JSON.stringify(app.store.publicRoom(ids.hidden)).match(/Bí Mật|Riêng Tư/));
});

test('sửa phòng mà giữ vị trí thì chấm khách thấy không nhảy chỗ', () => {
  const before = app.store.publicRoom(ids.hidden).place;
  app.store.updateRoom(ids.hidden, { ...HIDDEN, price: 700000 });
  assert.deepEqual(app.store.publicRoom(ids.hidden).place, before);
  app.store.updateRoom(ids.hidden, HIDDEN);
});

test('phòng hiện đúng vị trí, còn địa chỉ và ghi chú thì không', async () => {
  const id = app.store.createRoom(SHOWN);
  for (const room of [ids.hidden, ids.shown, id]) {
    const page = await (await get(roomUrl(room))).text();
    assert.ok(!page.includes('google.com/maps'));
    assert.ok(page.includes('Nhắn Zalo để hỏi phòng và đường vào'));
    assert.doesNotMatch(page, /Bí Mật|Ghi chú kín/);
  }
  assert.deepEqual(app.store.publicRoom(id).place, { lat: 20.22621, lng: 105.93313, radius: 0 });
  app.store.deleteRoom(id);
});

test('phòng hiện tên thật kèm mã Home riêng, mã không đổi và không cấp lại', async () => {
  const [hidden, shown] = [ids.hidden, ids.shown].map((id) => app.store.publicRoom(id));
  assert.equal(hidden.name, 'Nhà Của Bà Tư');
  assert.match(hidden.home, /^Home \d{3,}$/);
  assert.notEqual(hidden.home, shown.home);
  assert.equal(hidden.url, `/phong/${ids.hidden}/nha-cua-ba-tu`);
  const page = await (await get(hidden.url)).text();
  assert.match(page, /<h1>Nhà Của Bà Tư<\/h1>/);
  assert.ok(page.includes(`Mình muốn hỏi Nhà Của Bà Tư (${hidden.home})`));
  assert.equal((await get(`/phong/${ids.hidden}/home-001`)).headers.get('location'), hidden.url, 'đường dẫn cũ vẫn mở được');
  app.store.updateRoom(ids.hidden, { ...HIDDEN, name: 'Tên Mới Hẳn' });
  assert.equal(app.store.publicRoom(ids.hidden).home, hidden.home);
  app.store.updateRoom(ids.hidden, HIDDEN);

  const first = app.store.createRoom(HIDDEN);
  const { code } = app.store.publicRoom(first);
  app.store.deleteRoom(first);
  const second = app.store.createRoom(HIDDEN);
  assert.ok(app.store.publicRoom(second).code > code);
  app.store.deleteRoom(second);
});

test('Home nhiều loại phòng hiện khoảng giá và tên loại, tin soạn sẵn hỏi giá chính xác', async () => {
  const response = await admin('POST', 'phong', { ...HIDDEN, price: 500000, price_max: 1200000, types: 'Phòng đôi\nBungalow <b>\n' });
  const { id } = await response.json();
  const room = app.store.publicRoom(id);
  assert.deepEqual([room.price, room.priceMax, room.types], [500000, 1200000, ['Phòng đôi', 'Bungalow <b>']]);
  const page = await (await get(room.url)).text();
  assert.match(page, /Từ <b>500\.000đ<\/b> đến <b>1\.200\.000đ<\/b> một đêm/);
  assert.match(page, /<option>Bungalow &lt;b&gt;<\/option>/);
  assert.match(page, /giá chính xác là bao nhiêu/);
  assert.match(page, /"@type":"AggregateOffer".*"lowPrice":500000,"highPrice":1200000/);
  assert.match(page, /content="noindex"/, 'chưa có ảnh thì chưa đưa lên Google');
  assert.doesNotMatch(await (await get('/ban-do')).text(), new RegExp(id), 'chưa có ảnh thì khách chưa thấy');
  await admin('POST', `phong/${id}/anh`, photo);
  assert.match(await (await get('/ban-do')).text(), /"price":"từ 500\.000đ"/);
  app.store.deleteRoom(id);

  assert.equal((await admin('POST', 'phong', { ...HIDDEN, price: 500000, price_max: 400000 })).status, 400);
});

test('không cho đăng phòng khi mô tả có địa chỉ', async () => {
  const response = await admin('POST', 'phong', { ...HIDDEN, description: 'Nằm ở SỐ 7, ngõ bí mật.' });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /Địa chỉ/);
});

test('nội dung do người dùng nhập được thoát ký tự', async () => {
  const page = await (await get(roomUrl(ids.hidden))).text();
  assert.ok(page.includes('Có &lt;b&gt;ban công&lt;/b&gt;.'));
  assert.ok(!page.includes('<b>ban công'));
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

test('trang chủ xếp chuyến theo điểm khách chọn, bỏ qua mã sai', async () => {
  const page = await (await get('/?diem=hoa-lu&diem=khong-co&diem=bai-dinh&ngay=2')).text();
  assert.match(page, /<h1>Bạn muốn chơi gì ở Ninh Bình\?<\/h1>/);
  assert.match(page, /value="hoa-lu" checked/);
  assert.doesNotMatch(page, /value="tam-coc" checked/);
  assert.match(page, /Ngày 2/);
  assert.match(page, />2 chỗ<[^]*>2 ngày, /);
  const every = app.store.sights().map((sight) => `diem=${sight.id}`).join('&');
  const longest = await (await get(`/?${every}&ngay=3`)).text();
  assert.match(longest, />8 chỗ<[^]*>3 ngày, /, 'máy chủ không xếp quá 8 điểm');
  assert.match(longest, /nhiều nhất 8 điểm/);
  assert.match(await (await get('/?gan=bich-dong')).text(), /value="bich-dong" checked/);
  assert.match(await (await get('/chuyen-di')).text(), /value="trang-an" checked/, 'khách mới thấy ngay một chuyến gợi ý');
  const { id } = await (await admin('POST', `phong/${ids.shown}/anh`, photo)).json();
  const none = await (await get('/?ngay=1')).text();
  assert.match(none, /chọn ít nhất một chỗ/);
  assert.ok(none.includes(roomUrl(ids.shown)), 'chưa chọn điểm vẫn thấy phòng');
  assert.match(none, /data-hoi/, 'chưa chọn điểm vẫn hỏi được qua Zalo');
  await admin('DELETE', `anh/${id}`);
  assert.match(await (await get('/?diem=tam-coc&ngay=3')).text(), /Ninh Bình 3 ngày[^]*Bạn còn 2 ngày|Bạn còn 2 ngày[^]*Ninh Bình 3 ngày/);
});

test('tin nhắn Zalo có lịch và tên phòng, trang phòng chỉ thêm lịch khi khách đã chọn', async () => {
  const trip = await (await get(`/api/chuyen-di?diem=tam-coc&diem=trang-an&ngay=2&trang=phong&phong=${ids.shown}`)).json();
  assert.match(trip.message, /đi chơi Ninh Bình 2 ngày/);
  assert.match(trip.message, /Ngày 1: .+\nNgày 2: /);
  assert.ok(trip.message.includes(`https://vi-du.vn${roomUrl(ids.shown)}`));
  assert.equal(trip.map.room, ids.shown);
  assert.ok(trip.map.days[0].line.length > 5);
  assert.match(await (await get(roomUrl(ids.shown))).text(), /mình sắp đi chơi Ninh Bình/);
  assert.match(await (await get(`${roomUrl(ids.shown)}?diem=tam-coc&ngay=1`)).text(), /đi chơi Ninh Bình 1 ngày/);
  assert.equal((await get('/api/chuyen-di?trang=phong&phong=0000000000')).status, 404);
});

test('đường đi chỉ nhận mã, không nhận toạ độ', async () => {
  const roads = await (await get(`/api/duong-di?phong=${ids.shown}`)).json();
  assert.equal(roads.length, 19);
  assert.ok(roads.find(({ id }) => id === 'tam-coc').line.length > 5);
  assert.equal((await get('/api/duong-di?lat=20.2&lng=105.9')).status, 400);
});

test('thiếu mọi biến trong .env thì web vẫn chạy, trang quản trị tự tắt', async () => {
  const bare = await start({ dataDir: join(dir, 'b') });
  try {
    assert.equal(bare.adminEnabled, false);
    assert.equal((await fetch(bare.base)).status, 200);
    const home = await fetch(`${bare.base}/chuyen-di`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /Mình tìm phòng cho bạn/);
    const login = await fetch(`${bare.base}/api/quan-tri/dang-nhap`, {
      method: 'POST', headers: { 'X-Quan-Tri': '1' }, body: '{"password":""}',
    });
    assert.equal(login.status, 503);
  } finally {
    bare.server.close();
    bare.server.closeAllConnections();
  }
});

test('khung hỏi phòng có ô giờ đến không bắt buộc', async () => {
  for (const path of ['/chuyen-di', roomUrl(ids.shown)]) {
    const page = await (await get(path)).text();
    assert.match(page, /<select name="gio"><option value="">Chưa rõ<\/option>/);
    assert.match(page, /nhận phòng từ khoảng 14:00, mỗi nhà một khác/);
  }
});

test('lịch theo giờ đến, giờ về và thứ tự khách tự xếp', async () => {
  const query = 'xep=tam-coc,hang-mua.trang-an&ngay=2&den=14&ve=16';
  const page = await (await get(`${roomUrl(ids.shown)}?${query}`)).text();
  assert.match(page, /Tới Nhà Trọ Ông Sáu, nhận phòng/);
  assert.match(page, /lên đường lúc 16:00/);
  assert.match(page, /Để web xếp lại/);
  assert.match(page, /Ngày 1: 14:00 tới nơi, \d+:\d\d Tam Cốc, \d+:\d\d Hang Múa\./);
  assert.ok(page.includes(`?${query.replaceAll('&', '&amp;')}`), 'tin Zalo có đường dẫn mở lại đúng lịch');
  assert.match(page, /<option value="14" selected>14:00/);

  const plan = async (search) => (await get(`/api/chuyen-di?${search}`)).json();
  assert.equal((await plan(query)).map.order, 'tam-coc,hang-mua.trang-an');
  for (const bad of ['xep=tam-coc,tam-coc&diem=tam-coc&ngay=1', 'diem=tam-coc&ngay=1&xep=khong-co', 'xep=a.b.c.tam-coc&diem=tam-coc&ngay=1&den=99&ve=x']) {
    const { map, days } = await plan(bad);
    assert.equal(map.order, 'tam-coc', bad);
    assert.doesNotMatch(days, /Để web xếp lại|lên đường lúc/);
  }
});

test('thẻ phòng cho vuốt tối đa 5 ảnh, che biển hiệu thì ảnh cũ mất hẳn', async () => {
  const id = (await (await admin('POST', 'phong', { ...SHOWN, name: 'Nhà Nhiều Ảnh', price_max: 900000, guests: 30 })).json()).id;
  const added = [];
  for (let i = 0; i < 6; i++) added.push((await (await admin('POST', `phong/${id}/anh`, photo)).json()).id);
  await admin('PUT', `anh/${added[0]}/nho`, photo);
  const page = await (await get('/?diem=tam-coc&ngay=1')).text();
  const card = page.split('<li class="phong').slice(1).find((one) => one.includes(roomUrl(id))).split('</li>')[0];
  assert.equal(card.match(/<img /g).length, 5);
  assert.match(card, /một phòng một đêm/);
  assert.match(card, /Cả Home ở được tối đa 30 khách/);

  const [before] = app.store.publicRoom(id).photos;
  assert.equal((await get(`/api/quan-tri/anh/${added[0]}`, { method: 'PUT', headers: { 'X-Quan-Tri': '1' }, body: photo })).status, 401);
  assert.equal((await admin('PUT', `anh/${added[0]}`, photo)).status, 200);
  const [now] = app.store.publicRoom(id).photos;
  assert.notEqual(now.file, before.file);
  assert.equal(now.small, null);
  for (const file of [before.file, before.small]) assert.equal((await get(`/anh/${file}`)).status, 404);
  await admin('DELETE', `phong/${id}`);
});

test('nhắc khi một ngày có hai tuyến thuyền', async () => {
  const lich = async (query) => (await (await get(`/api/chuyen-di?${query}`)).json()).days;
  assert.match(await lich('diem=trang-an&diem=tam-coc&ngay=1'), /đều đi thuyền, cộng lại khoảng 5 giờ/);
  assert.doesNotMatch(await lich('diem=trang-an&diem=tam-coc&ngay=2'), /đều đi thuyền/);
  assert.doesNotMatch(await (await get('/')).text(), /đều đi thuyền/, 'chuyến gợi ý sẵn chỉ có một tuyến thuyền');
});

test('trang giới thiệu chủ web chỉ có khi đã nhập tên', async () => {
  const settings = { siteName: 'Phòng Ninh Bình', zalo: '0929142004' };
  assert.equal((await get('/gioi-thieu')).status, 404);
  assert.doesNotMatch(await (await get('/sitemap.xml')).text(), /gioi-thieu/);
  assert.doesNotMatch(await (await get('/cho-o')).text(), /gioi-thieu/);

  assert.equal((await admin('PUT', 'cai-dat', { ...settings, ownerName: 'Tên <b>Thử</b>', ownerIntro: 'Dòng một\nDòng hai' })).status, 200);
  assert.equal((await get('/api/quan-tri/chu-web/anh', { method: 'PUT', headers: { 'X-Quan-Tri': '1' }, body: photo })).status, 401);
  assert.equal((await admin('PUT', 'chu-web/anh', photo)).status, 200);
  const page = await (await get('/gioi-thieu')).text();
  assert.match(page, /Mình là Tên &lt;b&gt;Thử/);
  assert.match(page, /<p>Dòng một<\/p>\s*<p>Dòng hai<\/p>/);
  const file = app.store.settings().ownerPhoto;
  assert.ok(page.includes(`/anh/${file}`));
  assert.equal((await get(`/anh/${file}`)).status, 200);
  assert.match(await (await get('/sitemap.xml')).text(), /\/gioi-thieu</);
  assert.match(await (await get(roomUrl(ids.shown))).text(), /Người nhắn lại bạn là <a href="\/gioi-thieu"/);

  // Bản cài đặt cũ không gửi các ô này thì giữ nguyên.
  assert.equal((await admin('PUT', 'cai-dat', settings)).status, 200);
  assert.equal(app.store.settings().ownerIntro, 'Dòng một\nDòng hai');
  assert.equal((await admin('DELETE', 'chu-web/anh')).status, 200);
  assert.equal((await get(`/anh/${file}`)).status, 404);
  await admin('PUT', 'cai-dat', { ...settings, ownerName: '', ownerIntro: '' });
  assert.equal((await get('/gioi-thieu')).status, 404);
});
