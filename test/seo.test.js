import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { indexNowKey } from '../lib/seo.js';
import { createApp } from '../server.js';

const WEB = 'https://vi-du.vn';
const HIDDEN = {
  name: 'Nhà Của Bà Tư', price: 500000, guests: 2, place: '20.24613, 105.92427', amenities: 'Wi-Fi',
  address: 'Số 7 ngõ Bí Mật', note: 'Chủ nhà tên Riêng Tư', description: 'Phòng </script>yên tĩnh.', published: true,
};
const SECRETS = ['Bí Mật', 'Riêng Tư'];

let dir;
let app;
let base;
const urls = {};
const text = async (path) => (await fetch(base + path)).text();
const graph = (page) => JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(page)[1])['@graph'];

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'seo-'));
  app = createApp({ dataDir: dir, publicUrl: WEB });
  // Chỗ ở trong danh sách, có ảnh bìa và giá, để các trang theo nhu cầu có dữ liệu.
  app.store.db.exec(`INSERT INTO stay_photos SELECT stay, 0, 'a.webp', 'b.webp', 4, 3, 4 FROM codes WHERE stay IS NOT NULL;
    INSERT OR REPLACE INTO stay_prices (stay, price, source) SELECT stay, 300000 + stay * 1000, 'Nơi Xem Giá' FROM stay_picks`);
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${app.server.address().port}`;
  const photo = readFileSync(new URL('../scripts/mau/room-deluxe-nho.webp', import.meta.url));
  const add = (input, options) => {
    const id = app.store.createRoom({ ...HIDDEN, ...input }, options);
    app.store.addPhoto(id, photo);
    return app.store.publicRoom(id).url;
  };
  urls.hidden = add({});
  urls.shown = add({ name: 'Nhà Trọ Ông Sáu', place: '20.22621, 105.93313' });
  urls.sample = add({ name: 'Nhà Thử' }, { sample: true });
  app.store.createRoom({ ...HIDDEN, name: 'Nhà Nháp', published: false });
});
after(() => {
  app.server.close();
  app.server.closeAllConnections();
  rmSync(dir, { recursive: true, force: true });
});

const sitemapPaths = async () => [...(await text('/sitemap.xml')).matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url.replace(WEB, ''));

test('mọi trang trong sitemap mở được, có tiêu đề, mô tả riêng và canonical đúng', async () => {
  const paths = await sitemapPaths();
  assert.equal(paths.length, 66, '33 trang tiếng Việt và 33 trang tiếng Anh');
  const titles = new Set();
  for (const path of paths) {
    const response = await fetch(base + path, { redirect: 'manual' });
    assert.equal(response.status, 200, path);
    const page = await response.text();
    titles.add(/<title>(.*?)<\/title>/.exec(page)[1] + /name="description" content="(.*?)"/.exec(page)[1]);
    assert.ok(page.includes(`<link rel="canonical" href="${WEB}${path}">`), path);
    assert.ok(!page.includes('content="noindex"'), path);
    assert.equal(page.match(/<h1/g).length, 1, path);
    assert.ok(graph(page).length > 0, path);
  }
  assert.equal(titles.size, paths.length);
});

test('phòng không lộ gì trong sitemap, llms.txt, dữ liệu có cấu trúc và trang nội dung', async () => {
  for (const path of ['/sitemap.xml', '/llms.txt', '/robots.txt', ...await sitemapPaths()]) {
    const seen = await text(path);
    for (const secret of SECRETS) assert.ok(!seen.includes(secret), `${path} lộ "${secret}"`);
  }
  const offer = graph(await text(urls.hidden)).find((item) => item['@type'] === 'Offer');
  assert.equal(offer.price, 500000);
  assert.equal(offer.itemOffered.name, app.store.publicRooms().find((room) => room.url === urls.hidden).name);
  assert.equal(offer.itemOffered.geo, undefined);
  assert.equal(offer.itemOffered.address.streetAddress, undefined);
  assert.match(offer.itemOffered.description, /khoảng/);
});

test('phòng mẫu, phòng nháp và trang lỗi không vào kết quả tìm kiếm', async () => {
  for (const path of ['/sitemap.xml', '/llms.txt']) assert.doesNotMatch(await text(path), /phong-thu|phong-nhap/);
  assert.match(await text(urls.sample), /name="robots" content="noindex"/);
  assert.match(await text('/di-choi/khong-co'), /name="robots" content="noindex"/);
  assert.equal((await fetch(`${base}/di-choi/khong-co`)).status, 404);
  assert.ok(!JSON.stringify(graph(await text('/'))).includes('Nhà Thử'));
});

test('robots.txt cho đọc trang khách và chặn trang quản trị', async () => {
  const robots = await text('/robots.txt');
  assert.match(robots, /^User-agent: \*\nDisallow: \/quan-tri\nDisallow: \/api\/\nSitemap: https:\/\/vi-du\.vn\/sitemap\.xml$/m);
});

test('mã xác minh nhận cả thẻ meta, và không mất khi chỉ sửa tên web', async () => {
  const { store } = app;
  const { siteName, zalo } = store.settings();
  store.saveSettings({ siteName, zalo, googleCode: '<meta name="google-site-verification" content="abc_DEF-123456" />' });
  store.saveSettings({ siteName, zalo });
  assert.match(await text('/'), /<meta name="google-site-verification" content="abc_DEF-123456">/);
  assert.throws(() => store.saveSettings({ siteName, zalo, bingCode: '"><script>' }), /không hợp lệ/);
});

test('trang chỗ ở theo nhu cầu: đúng số chỗ, xếp từ gần tới xa, không vượt 5 km', async () => {
  const page = await text('/homestay/gan-tam-coc');
  const list = graph(page).find((item) => item['@type'] === 'ItemList');
  assert.match(page, new RegExp(`Web có ${list.numberOfItems} chỗ ở cách Tam Cốc`));
  const away = [...page.matchAll(/cách Tam Cốc ([\d,]+) km, \d+ phút/g)].map(([, km]) => Number(km.replace(',', '.')));
  assert.equal(away.length, list.numberOfItems);
  assert.deepEqual(away, away.toSorted((a, b) => a - b));
  assert.ok(away.at(-1) <= 5);
  const cheap = graph(await text('/homestay/duoi-500k')).find((item) => item['@type'] === 'ItemList');
  const names = app.store.publicStays().filter(({ gia }) => gia <= 500000).map(({ ten }) => ten);
  assert.ok(cheap.itemListElement.every(({ name }) => names.includes(name)));
  assert.equal((await fetch(`${base}/homestay/khong-co`)).status, 404);
});

test('trang riêng của chỗ chưa hợp tác vẫn không lên Google', async () => {
  const [stay] = app.store.publicStays();
  assert.match(await text(app.store.publicStayRoom(String(stay.ma)).url), /name="robots" content="noindex"/);
  assert.doesNotMatch(await text('/sitemap.xml'), /\/cho-o\/\d/);
});

test('khoá IndexNow mở được, llms.txt có giá vé, ảnh chia sẻ của điểm chơi tồn tại', async () => {
  const key = indexNowKey(WEB);
  assert.equal(await text(`/${key}.txt`), key);
  assert.match(await text('/llms.txt'), /Tràng An: người lớn 300\.000đ, trẻ em 150\.000đ/);
  const image = /property="og:image" content="(.*?)"/.exec(await text('/di-choi/trang-an'))[1];
  const response = await fetch(image.replace(WEB, base));
  assert.equal(response.headers.get('content-type'), 'image/jpeg');
});
