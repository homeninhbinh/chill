import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { ENGLISH } from '../lib/tieng-anh.js';
import { missing } from '../lib/tieng.js';
import { holes, translator } from '../public/cau.js';
import { ENGLISH as IN_BROWSER } from '../public/tieng-anh.js';
import { createApp } from '../server.js';

const WEB = 'https://vi-du.vn';
const PASSWORD = 'mat-khau-thu-nghiem';
let dir;
let app;
let base;
let ma;

const get = (path) => fetch(base + path, { redirect: 'manual' });
const text = async (path) => (await get(path)).text();
const settings = (change) => app.store.saveSettings({ ...app.store.settings(), ...change });

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'anh-'));
  app = createApp({ dataDir: dir, adminPassword: PASSWORD, publicUrl: WEB, trustProxy: true });
  app.store.db.exec(`INSERT INTO stay_photos SELECT stay, 0, 'a.webp', 'b.webp', 4, 3, 4 FROM codes WHERE stay IS NOT NULL;
    INSERT OR REPLACE INTO stay_prices (stay, price, source) SELECT stay, 300000 + stay * 1000, 'Google Maps, 26/12/2026' FROM stay_picks`);
  app.store.createRoom({
    name: 'Home Test', price: 500000, guests: 2, place: '20.24613, 105.92427', amenities: 'Wi-Fi\nĐiều hoà', types: 'Double',
    address: 'Số 7 ngõ Bí Mật', note: 'Chủ nhà tên Riêng Tư', description: 'A quiet room.', published: true,
  });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${app.server.address().port}`;
  ma = app.store.publicStays()[0].ma;
});
after(() => { app.server.close(); app.server.closeAllConnections(); rmSync(dir, { recursive: true, force: true }); });

const englishPaths = async () => [...(await text('/sitemap.xml')).matchAll(/<loc>(.*?)<\/loc>/g)]
  .map(([, url]) => url.replace(WEB, '')).filter((path) => path.startsWith('/en/'));

test('mỗi câu tiếng Anh dùng đúng các chỗ chèn của câu tiếng Việt', () => {
  const numbers = (sentence) => [...new Set(holes(sentence).filter((part) => part.at !== undefined).map((part) => part.at))].sort();
  for (const [key, english] of [...Object.entries(ENGLISH), ...Object.entries(IN_BROWSER)]) {
    assert.deepEqual(numbers(english), numbers(key), key);
    assert.doesNotMatch(english, /["&<>]/, key);
  }
});

test('số ít, số nhiều, khoảng trắng và câu chưa dịch', () => {
  const lost = [];
  const { t, tr } = translator({ '{0} đêm': '{0} {0|night|nights}', 'Tam Cốc': 'Tam Coc', 'tới {0}': 'to {0}' }, (key) => lost.push(key));
  assert.equal(t`${1} đêm`, '1 night');
  assert.equal(t`${3} đêm`, '3 nights');
  assert.equal(t` tới ${'Tam Cốc'} `, ' to Tam Coc ');
  assert.equal(tr('Homestay Bà Tư'), 'Homestay Bà Tư');
  assert.equal(t`Chưa có`, 'Chưa có');
  assert.deepEqual(lost, ['Chưa có']);
});

test('mọi trang tiếng Anh dịch đủ, liên kết ở lại bản tiếng Anh và không lộ thông tin riêng', async () => {
  settings({ ownerName: 'An', ownerIntro: 'Xin chào', ownerIntroEn: 'Hello from An' });
  missing.clear();
  const paths = [...await englishPaths(), '/en/chuyen-di?diem=trang-an&diem=tam-coc&diem=bai-dinh&ngay=2&den=16&ve=9', '/en/khong-co'];
  assert.ok(paths.includes('/en/') && paths.includes('/en/gioi-thieu') && paths.length > 30);
  for (const path of paths) {
    const page = await text(path);
    assert.match(page, /<html lang="en">/, path);
    assert.doesNotMatch(page, /Bí Mật|Riêng Tư|Xin chào/, path);
    // Dấu tiếng Việt chỉ được còn trong tên chỗ ở, tên tác giả ảnh và nút đổi ngôn ngữ.
    const words = page.replace(/<script[\s\S]*?<\/script>|<a class="doi-ngu"[\s\S]*?<\/a>/g, '').replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(words, /(?<!\p{L})(?:và|của|người|không|được|phòng|đêm|ngày|đường|giá|vé|khoảng|bạn)(?!\p{L})/u, path);
    for (const [link, url] of page.matchAll(/<(?:a|form)\b[^>]*? (?:href|action)="(\/[^"]*)"[^>]*>/g)) {
      if (!link.includes('data-ngon-ngu') && !url.startsWith('/anh/')) assert.match(url, /^\/en\//, `${path}: ${url}`);
    }
  }
  assert.deepEqual([...missing], []);
});

test('hai ngôn ngữ trỏ tới nhau, địa chỉ tiếng Việt giữ nguyên', async () => {
  const [vi, en] = [await text('/cam-nang'), await text('/en/cam-nang')];
  for (const page of [vi, en]) {
    assert.ok(page.includes(`hreflang="vi" href="${WEB}/cam-nang"`));
    assert.ok(page.includes(`hreflang="en" href="${WEB}/en/cam-nang"`));
  }
  assert.ok(vi.includes(`<link rel="canonical" href="${WEB}/cam-nang">`) && en.includes(`<link rel="canonical" href="${WEB}/en/cam-nang">`));
  assert.match(vi, /<html lang="vi">/);
  assert.match(vi, /data-ngon-ngu href="\/en\/cam-nang"/);
  assert.match(en, /data-ngon-ngu href="\/cam-nang"/);
  assert.doesNotMatch(vi.replace(/<a class="doi-ngu"[\s\S]*?<\/a>/g, ''), / href="\/en\//);

  const home = await get('/en');
  assert.equal(home.status, 301);
  assert.equal(home.headers.get('location'), '/en/');
  for (const path of ['/en/quan-tri', '/en/robots.txt', '/en/sitemap.xml', '/en/api/quan-tri/khach-hoi', '/en/style.css', '/en/en/']) assert.equal((await get(path)).status, 404, path);
});

test('lỗi gửi biểu mẫu bằng tiếng Anh, chủ web biết khách dùng tiếng Anh', async () => {
  const ask = (path, body, ip) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip }, body: JSON.stringify({ code: ma, agree: true, ...body }) });
  const wrong = await ask('/en/api/hoi-phong', { phone: '12' }, '1.1.1.1');
  assert.equal(wrong.status, 400);
  assert.match((await wrong.json()).error, /country code/);
  assert.equal((await ask('/en/api/hoi-phong', { phone: '+44 7700 900123' }, '1.1.1.1')).status, 200);
  assert.equal((await ask('/api/hoi-phong', { phone: '0912345678' }, '1.1.1.2')).status, 200);
  const langs = Object.fromEntries(app.store.db.prepare('SELECT phone, lang FROM leads').all().map(({ phone, lang }) => [phone, lang]));
  assert.deepEqual(langs, { '+447700900123': 'en', '0912345678': 'vi' });
});

test('WhatsApp chỉ hiện ở bản tiếng Anh và chỉ khi chủ web đã nhập số', async () => {
  const path = app.store.publicStayRoom(String(ma)).url;
  assert.doesNotMatch(await text(`/en${path}`), /wa\.me/);
  settings({ whatsapp: '+84 929 142 005' });
  const [vi, en] = [await text(path), await text(`/en${path}`)];
  assert.match(en, /href="https:\/\/wa\.me\/84929142005"/);
  assert.match(en, /Your WhatsApp number/);
  assert.doesNotMatch(en, /Zalo|zalo\.me/);
  assert.doesNotMatch(vi, /wa\.me|WhatsApp/);
  assert.throws(() => settings({ whatsapp: '123' }), /WhatsApp/);
  settings({ whatsapp: '' });
});
