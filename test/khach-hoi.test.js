import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { isPushEndpoint } from '../lib/bao-tin.js';
import { KEEP_DAYS, isMidweek, readPhone } from '../lib/khach-hoi.js';
import { createApp } from '../server.js';

const PASSWORD = 'mat-khau-thu-nghiem';
const DEVICE = 'https://fcm.googleapis.com/fcm/send/may-thu';
const DAY = 24 * 60 * 60 * 1000;
const pushed = [];
let pushStatus = 201;
let dir;
let app;
let base;
let cookie;
let ma;

const get = (path) => fetch(base + path, { redirect: 'manual' });
const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const admin = async (method, path, body) => {
  const response = await fetch(`${base}/api/quan-tri/${path}`, { method, headers: { 'X-Quan-Tri': '1', Cookie: cookie ?? '' }, body: body && JSON.stringify(body) });
  return { status: response.status, headers: response.headers, ...(await response.json()) };
};

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'khach-'));
  app = createApp({
    dataDir: dir, adminPassword: PASSWORD, publicUrl: 'https://vi-du.vn', trustProxy: true,
    fetchImpl: async (url, options) => { pushed.push({ url, ...options }); return new Response(null, { status: pushStatus }); },
  });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${app.server.address().port}`;
  cookie = (await admin('POST', 'dang-nhap', { password: PASSWORD })).headers.get('set-cookie').split(';')[0];
  app.store.db.exec("INSERT INTO stay_photos SELECT stay, 0, 'a.webp', 'b.webp', 4, 3, 4 FROM codes WHERE stay IS NOT NULL");
  ma = app.store.publicStays().find(({ radius }) => !radius).ma;
});
after(() => { app.server.close(); app.server.closeAllConnections(); rmSync(dir, { recursive: true, force: true }); });

const guest = (change) => ({ code: ma, phone: '+84 912.345.678', name: 'Lan', arrive: '2027-01-02', leave: '2027-01-04', guests: '2', hour: '14', extras: ['Thuê xe máy', 'lạ'], message: 'Chào', agree: true, ...change });

test('số điện thoại', () => {
  assert.equal(readPhone('+84 912.345.678'), '0912345678');
  assert.equal(readPhone('0912 345 678'), '0912345678');
  assert.equal(readPhone('+33612345678'), '+33612345678');
  for (const bad of ['', '12345', '0912345', 'abc', undefined]) assert.equal(readPhone(bad), null);
});

test('khách để lại số thì chủ web thấy và được báo, người khác không đọc được', async () => {
  assert.equal((await admin('POST', 'bao-tin', { endpoint: 'https://127.0.0.1/x' })).status, 400);
  assert.equal((await admin('POST', 'bao-tin', { endpoint: DEVICE })).status, 200);
  assert.equal((await post('/api/hoi-phong', guest())).status, 200);
  assert.equal((await post('/api/hoi-phong', guest({ guests: '3' }))).status, 200);
  assert.equal(pushed.length, 1, 'gửi lại ngay thì sửa yêu cầu cũ, không báo lần nữa');

  const { leads, newLeads } = await admin('GET', 'khach-hoi');
  assert.equal(newLeads, 1);
  assert.equal(leads.length, 1);
  assert.deepEqual([leads[0].phone, leads[0].guests, leads[0].extras, leads[0].status], ['0912345678', 3, 'Thuê xe máy', 'moi']);
  assert.ok(leads[0].place.url.startsWith(`/cho-o/${ma}/`));

  assert.equal((await fetch(`${base}/api/quan-tri/khach-hoi`)).status, 401);
  for (const path of ['/', '/cho-o', `/cho-o/${ma}`, '/api/cho-o', '/chuyen-di', '/llms.txt']) assert.doesNotMatch(await (await fetch(base + path)).text(), /0912345678/);
});

test('thông báo ký đúng khoá và không mang thông tin của khách', async () => {
  const [{ url, headers, body }] = pushed;
  assert.equal(url, DEVICE);
  assert.equal(body, undefined);
  const [, token, key] = /^vapid t=(\S+), k=(\S+)$/.exec(headers.Authorization);
  assert.equal(key, (await admin('GET', 'bao-tin')).pushKey);
  const [head, claims, signature] = token.split('.');
  const point = Buffer.from(key, 'base64url');
  const publicKey = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') } });
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
  const { aud, sub, exp } = JSON.parse(Buffer.from(claims, 'base64url'));
  assert.deepEqual([aud, sub], ['https://fcm.googleapis.com', 'https://vi-du.vn']);
  assert.ok(exp * 1000 - Date.now() < DAY);

  const state = await admin('GET', 'du-lieu');
  assert.ok(!JSON.stringify(state).includes('"d"'), 'khoá riêng không ra khỏi máy chủ');
  pushStatus = 410;
  assert.equal((await admin('POST', 'bao-tin/thu')).sent, 0);
  assert.equal((await admin('GET', 'bao-tin')).pushDevices, 0, 'máy đã tắt thông báo thì bỏ');
  pushStatus = 201;
});

test('chỉ gửi thông báo tới máy chủ của trình duyệt', () => {
  assert.ok(isPushEndpoint('https://web.push.apple.com/abc'));
  for (const bad of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.xau.vn/x', 'https://xau-push.apple.com.vn/', 'https://fcm.googleapis.com:8443/x', 'x']) assert.ok(!isPushEndpoint(bad), bad);
});

test('yêu cầu sai bị từ chối', async () => {
  const from = (n) => ({ 'X-Forwarded-For': `10.0.0.${n}` });
  assert.equal((await post('/api/hoi-phong', guest({ phone: '123' }), from(1))).status, 400);
  assert.equal((await post('/api/hoi-phong', guest({ agree: false }), from(1))).status, 400);
  assert.equal((await post('/api/hoi-phong', guest({ leave: '2027-01-01' }), from(1))).status, 400);
  assert.equal((await post('/api/hoi-phong', guest({ arrive: '2027-02-31' }), from(1))).status, 400);
  assert.equal((await post('/api/hoi-phong', guest(), { ...from(1), 'Content-Type': 'text/plain' })).status, 415);
  const before = app.store.adminLeads().length;
  assert.equal((await post('/api/hoi-phong', guest({ phone: '0999999999', web: 'x' }), from(2))).status, 200);
  assert.equal(app.store.adminLeads().length, before, 'máy tự điền ô ẩn thì bỏ');
  for (let i = 0; i < 7; i++) await post('/api/hoi-phong', guest({ phone: 'sai' }), from(3));
  assert.equal((await post('/api/hoi-phong', guest(), from(3))).status, 429);
});

test('đếm lượt quan tâm, chốt khách và tính hoa hồng trong tháng', async () => {
  await post('/api/dem', { kind: 'xem', code: ma });
  await post('/api/dem', { kind: 'zalo', code: ma });
  await post('/api/dem', { kind: 'zalo', code: 999999 });
  await post('/api/dem', { kind: 'xem', code: ma }, { Cookie: cookie });
  assert.equal((await post('/api/dem', { kind: 'khac', code: ma })).status, 400);

  const [lead] = app.store.adminLeads();
  assert.equal((await admin('PUT', `khach-hoi/${lead.id}`, { status: 'la' })).status, 400);
  const saved = await admin('PUT', `khach-hoi/${lead.id}`, { status: 'da-chot', total: '1200000', commission: '180000', note: 'Đã cọc' });
  assert.deepEqual(saved.report.month, { leads: 1, closed: 1, commission: 180000, missing: 0 });
  assert.deepEqual([saved.report.views, saved.report.zalo, saved.report.leads], [1, 2, 1], 'không đếm chủ web');
  assert.equal(saved.report.top.length, 1);
  assert.equal(saved.report.top[0].code, ma);

  const reopened = await admin('PUT', `khach-hoi/${lead.id}`, { status: 'dang-hoi' });
  assert.equal(reopened.report.month.closed, 0);
  assert.equal((await admin('PUT', 'khach-hoi/khong-co', { status: 'moi' })).status, 404);
});

test('trang riêng của chỗ ở: chỉ lên Google khi chủ nhà đã hợp tác', async () => {
  const { headers } = await get(`/cho-o/${ma}?diem=tam-coc`);
  const path = headers.get('location');
  assert.match(path, new RegExp(`^/cho-o/${ma}/[a-z0-9-]+\\?diem=tam-coc$`));
  const page = async () => (await get(path)).text();
  const before = await page();
  assert.match(before, /content="noindex"/);
  assert.match(before, /không phải trang của chỗ ở/);
  assert.doesNotMatch(before, /ld\+json/);
  assert.doesNotMatch(before, /NaN|undefined|\[object/);
  assert.match(before, new RegExp(`data-ma="${ma}"`));
  assert.doesNotMatch(await (await get('/sitemap.xml')).text(), /cho-o\/\d/);

  assert.equal((await admin('PUT', `hop-tac/${ma}`, { rate: '99' })).status, 400);
  assert.equal((await admin('PUT', `hop-tac/${ma}`, { rate: '12,5' })).status, 200);
  const partner = await page();
  assert.doesNotMatch(partner, /content="noindex"/);
  assert.match(partner, /trực tiếp với chủ nhà/);
  assert.match(await (await get('/sitemap.xml')).text(), new RegExp(`/cho-o/${ma}/`));
  assert.ok(app.store.publicStays().find((stay) => stay.ma === ma).doiTac);
  assert.ok(!(await (await get('/api/cho-o')).text()).includes('12.5'), 'khách không thấy mức hoa hồng');
  await admin('PUT', `hop-tac/${ma}`, { rate: '' });
  assert.match(await page(), /content="noindex"/);

  assert.equal((await get('/cho-o/999999')).status, 404);
  const trip = await (await get(`/api/chuyen-di?diem=tam-coc&ngay=1&trang=phong&phong=${ma}`)).json();
  assert.ok(trip.message.includes(`Home ${String(ma).padStart(3, '0')}`));
  assert.match(await (await get('/di-choi/tam-coc')).text(), /href="\/cho-o\/\d+\/[^"]+\?diem=tam-coc/, 'trang điểm chơi có chỗ ở gần đó');
});

test('thông tin khách tự xoá sau hạn, số tiền vẫn giữ', () => {
  const id = app.store.addOwnLead({ phone: '0988888888', name: 'Cũ' }, Date.now() - (KEEP_DAYS + 2) * DAY);
  app.store.updateLead(id, { status: 'da-chot', commission: 50000 }, Date.now() - (KEEP_DAYS + 1) * DAY);
  assert.equal(app.store.eraseOld(), 1);
  const old = app.store.adminLeads().find((lead) => lead.id === id);
  assert.deepEqual([old.phone, old.name, old.erased, old.commission], ['', '', true, 50000]);
});

test('đoàn gửi một yêu cầu, chủ web thấy là đoàn và có danh sách để gợi ý', async () => {
  const page = await (await get('/doan')).text();
  assert.match(page, /name="phong"/);
  assert.match(page, /Đi giữa tuần/);
  assert.match(await (await get('/sitemap.xml')).text(), /\/doan</);
  const from = { 'X-Forwarded-For': '10.0.1.1' };
  // Thứ Hai 4/1/2027 đến thứ Tư 6/1/2027.
  const group = guest({ code: 0, phone: '0987654321', arrive: '2027-01-04', leave: '2027-01-06', guests: '25', rooms: '8', budget: 'Trên 1 triệu', party: 'Công ty', extras: ['Tiệc nướng', 'lạ'] });
  assert.equal((await post('/api/hoi-phong', group, from)).status, 200);
  assert.equal((await post('/api/hoi-phong', { ...group, phone: '0987654322', guests: '7', budget: 'lạ', party: 'lạ', rooms: '' }, from)).status, 200);
  assert.equal((await post('/api/hoi-phong', { ...group, rooms: '-1' }, from)).status, 400);
  const { leads, choices } = await admin('GET', 'khach-hoi');
  const big = leads.find(({ phone }) => phone === '0987654321');
  assert.deepEqual([big.group, big.midweek, big.rooms, big.budget, big.party, big.extras, big.place], [true, true, 8, 'Trên 1 triệu', 'Công ty', 'Tiệc nướng', null]);
  const small = leads.find(({ phone }) => phone === '0987654322');
  assert.deepEqual([small.group, small.budget, small.party, small.rooms], [false, '', '', null]);
  assert.ok(choices.some(({ url }) => url.startsWith(`/cho-o/${ma}/`)));
});

test('giữa tuần là không ở đêm thứ Sáu, thứ Bảy', () => {
  assert.equal(isMidweek('2027-01-03', '2027-01-08'), true, 'Chủ nhật tới thứ Sáu trả phòng');
  assert.equal(isMidweek('2027-01-07', '2027-01-09'), false);
  assert.equal(isMidweek('2027-01-08', ''), false);
  assert.equal(isMidweek('2027-01-04', '2027-01-20'), false);
  assert.equal(isMidweek('', ''), false);
});
