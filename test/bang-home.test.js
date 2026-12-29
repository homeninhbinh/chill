import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { STAYS } from '../lib/cho-o.js';
import { createApp } from '../server.js';

// Đọc một tệp trong .xlsx theo đúng thứ tự các bản ghi mà excel.js viết ra.
function unzip(data, wanted) {
  for (let at = 0; data.readUInt32LE(at) === 0x04034b50;) {
    const size = data.readUInt32LE(at + 18);
    const start = at + 30 + data.readUInt16LE(at + 26);
    if (data.toString('utf8', at + 30, start) === wanted) return inflateRawSync(data.subarray(start, start + size)).toString();
    at = start + size;
  }
}

test('bảng Home chỉ tải được khi đã đăng nhập, có toạ độ thật, liên hệ và giá đã nhập', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'bang-home-'));
  const app = createApp({ dataDir, adminPassword: 'mat-khau-thu-nghiem' });
  await new Promise((resolve) => { app.server.listen(0, '127.0.0.1', resolve); });
  t.after(() => {
    app.server.close();
    app.server.closeAllConnections();
    rmSync(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const call = (method, path, body, cookie = '') => fetch(`${base}/api/quan-tri/${path}`, {
    method, headers: { 'X-Quan-Tri': '1', Cookie: cookie }, body: body && JSON.stringify(body),
  });
  const [stay] = STAYS;
  const contact = { name: stay.ten, lat: stay.lat, lng: stay.lng, phone: '0900000001', address: '=1+1 & <ngõ>', link: '' };
  assert.equal((await call('GET', 'bang-home.xlsx')).status, 401);
  assert.equal((await call('PUT', 'lien-he', [contact])).status, 401);

  const login = await call('POST', 'dang-nhap', { password: 'mat-khau-thu-nghiem' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await login.json()).contacts, 0);
  assert.equal((await call('PUT', 'lien-he', [{ ...contact, name: 'Không có' }], cookie)).status, 400);
  const saved = await (await call('PUT', 'lien-he', [contact, { ...contact, name: 'Không có' }], cookie)).json();
  assert.equal(saved.saved, 1);
  assert.equal(saved.contacts, 1);

  assert.equal((await call('PUT', 'gia', [])).status, 401);
  const price = (one, body) => call('PUT', 'gia', [{ name: one.ten, lat: one.lat, lng: one.lng, ...body }], cookie);
  assert.equal((await price(stay, { price: 900000, priceMax: 400000 })).status, 400);
  assert.equal((await price(stay, {})).status, 400, 'không dòng nào có giá');
  assert.equal((await (await price(stay, { price: 400000, priceMax: 900000 })).json()).saved, 1);
  assert.equal((await fetch(`${base}/api/quan-tri/gia`, { method: 'PUT', body: '[]' })).status, 403);

  const file = await call('GET', 'bang-home.xlsx', undefined, cookie);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('cache-control'), 'no-store');
  const sheet = unzip(Buffer.from(await file.arrayBuffer()), 'xl/worksheets/sheet1.xml');
  assert.equal(sheet.match(/<row /g).length, STAYS.length + 1);
  const row = sheet.match(/<row .*?<\/row>/g).find((one) => one.includes('0900000001'));
  assert.match(row, /Home \d{3}</);
  for (const part of [stay.ten, `${stay.lat}, ${stay.lng}`, '=1+1 &amp; &lt;ngõ&gt;', '400.000đ', '900.000đ']) assert.ok(row.includes(part), part);
  assert.doesNotMatch(sheet, /<f>/, 'không ô nào là công thức');

  const { ma } = app.store.adminStay(/Home (\d+)/.exec(row)[1]);
  const { stays } = await (await call('GET', 'cho-o', undefined, cookie)).json();
  assert.equal(stays.length, STAYS.length, 'trang quản trị tra được cả chỗ chưa có ảnh');
  assert.equal((await call('GET', 'cho-o')).status, 401);
  // Coi như mọi chỗ đều đã có ảnh. Lúc đầu khách chỉ thấy các chỗ trong nha-chon.json.
  app.store.db.exec("INSERT INTO stay_photos SELECT stay, 0, 'a.webp', 'b.webp', 4, 3, 4 FROM codes WHERE stay IS NOT NULL");
  const { length: firstPicks } = JSON.parse(readFileSync(new URL('../lib/nha-chon.json', import.meta.url)));
  assert.equal(app.store.publicStays().length, firstPicks);
  const hidden = stays.find(({ chon }) => !chon).ma;
  const seenPhotos = async () => (await (await fetch(`${base}/api/cho-o/${hidden}/anh`)).json()).length;
  assert.equal(await seenPhotos(), 0, 'chỗ không được chọn thì khách không lấy được ảnh');
  assert.equal((await fetch(`${base}/api/duong-di?cho=${hidden}`)).status, 404);
  assert.equal((await call('PUT', `cho-o/${hidden}/chon`, { chon: true })).status, 401);
  assert.equal((await call('PUT', 'cho-o/999999/chon', { chon: true }, cookie)).status, 404);
  const picked = await call('PUT', `cho-o/${hidden}/chon`, { chon: true }, cookie);
  assert.equal(picked.status, 200);
  assert.ok(Array.isArray((await picked.json()).doubts), 'chủ web được nhắc khi đường đi đáng ngờ');
  assert.deepEqual([app.store.publicStays().length, await seenPhotos()], [firstPicks + 1, 1]);
  await call('PUT', `cho-o/${hidden}/chon`, { chon: false }, cookie);
  assert.deepEqual([app.store.publicStays().length, app.store.adminStay(hidden).photos], [firstPicks, 1], 'bỏ chọn chỉ ẩn, không xoá ảnh');
  app.store.db.exec('INSERT OR IGNORE INTO stay_picks SELECT stay FROM codes WHERE stay IS NOT NULL');
  assert.equal(app.store.adminStay(ma).phone, '0900000001');
  const guest = await (await fetch(`${base}/api/cho-o`)).text();
  assert.doesNotMatch(guest, /0900000001|ngõ/);
  assert.ok(!guest.includes(String(stay.lat)) || !guest.includes(String(stay.lng)));
  const seen = () => app.store.publicStays().find((one) => one.ma === ma);
  assert.deepEqual([seen().ten, seen().gia, seen().giaDen], [stay.ten, 400000, 900000]);
  const list = await (await fetch(`${base}/cho-o`)).text();
  assert.match(list, /<b>từ 400\.000đ đến 900\.000đ<\/b>/);
  assert.equal(list.match(/<b>Hỏi giá<\/b>/g).length, STAYS.length - 1);
  assert.doesNotMatch(list, /0900000001/);

  const other = STAYS[5];
  await price(other, { price: 490457, source: 'Google Maps, 26/12/2026' });
  await price(stay, { price: 100000, source: 'Google Maps, 26/12/2026' });
  const shown = app.store.publicStays().find((one) => one.ten === other.ten);
  assert.deepEqual([shown.gia, shown.nguonGia], [490000, 'Google Maps, 26/12/2026'], 'giá tham khảo được làm tròn');
  assert.match(await (await fetch(`${base}/cho-o`)).text(), /<b>khoảng 490\.000đ<\/b>[^]*giá tham khảo một đêm, xem trên Google Maps, 26\/12\/2026/);
  assert.equal(seen().gia, 400000, 'giá chủ web tự nhập không bị tệp ghi đè');

  assert.equal((await call('PUT', `cho-o/${ma}/gia`, { price: '', price_max: '' }, cookie)).status, 200);
  assert.equal(seen().gia, null);
  assert.equal((await call('PUT', 'cho-o/999999/gia', { price: 1 }, cookie)).status, 404);
});
