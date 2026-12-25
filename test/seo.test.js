import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../server.js';

const WEB = 'https://vi-du.vn';
const HIDDEN = {
  name: 'Phòng </script>Giấu', price: 500000, guests: 2, place: '20.24613, 105.92427', exact: false, amenities: 'Wi-Fi',
  address: 'Số 7 ngõ Bí Mật', note: 'Chủ nhà tên Riêng Tư', description: 'Phòng yên tĩnh.', published: true,
};
const SECRETS = ['20.24613', '105.92427', 'Bí Mật', 'Riêng Tư'];

let dir;
let app;
let base;
const urls = {};
const text = async (path) => (await fetch(base + path)).text();
const graph = (page) => JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(page)[1])['@graph'];

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'seo-'));
  app = createApp({ dataDir: dir, publicUrl: WEB });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${app.server.address().port}`;
  const add = (input, options) => app.store.publicRoom(app.store.createRoom({ ...HIDDEN, ...input }, options)).url;
  urls.hidden = add({});
  urls.shown = add({ name: 'Phòng Hiện', place: '20.22621, 105.93313', exact: true });
  urls.sample = add({ name: 'Phòng Thử' }, { sample: true });
  app.store.createRoom({ ...HIDDEN, name: 'Phòng Nháp', published: false });
});
after(() => {
  app.server.close();
  app.server.closeAllConnections();
  rmSync(dir, { recursive: true, force: true });
});

const sitemapPaths = async () => [...(await text('/sitemap.xml')).matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url.replace(WEB, ''));

test('mọi trang trong sitemap mở được, có tiêu đề, mô tả riêng và canonical đúng', async () => {
  const paths = await sitemapPaths();
  assert.equal(paths.length, 12);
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

test('phòng giấu vị trí không lộ gì trong sitemap, llms.txt, dữ liệu có cấu trúc và trang nội dung', async () => {
  for (const path of ['/sitemap.xml', '/llms.txt', '/robots.txt', ...(await sitemapPaths()).filter((path) => path !== urls.shown)]) {
    const seen = await text(path);
    for (const secret of SECRETS) assert.ok(!seen.includes(secret), `${path} lộ "${secret}"`);
  }
  const offer = graph(await text(urls.hidden)).find((item) => item['@type'] === 'Offer');
  assert.equal(offer.price, 500000);
  assert.equal(offer.itemOffered.name, HIDDEN.name);
  assert.equal(offer.itemOffered.geo, undefined);
  assert.equal(offer.itemOffered.address.streetAddress, undefined);
  assert.match(offer.itemOffered.description, /khoảng/);
  const shown = graph(await text(urls.shown)).find((item) => item['@type'] === 'Offer').itemOffered;
  assert.equal(shown.geo.latitude, 20.22621);
  assert.equal(shown.address.streetAddress, HIDDEN.address);
});

test('phòng mẫu, phòng nháp và trang lỗi không vào kết quả tìm kiếm', async () => {
  for (const path of ['/sitemap.xml', '/llms.txt']) assert.doesNotMatch(await text(path), /phong-thu|phong-nhap/);
  assert.match(await text(urls.sample), /name="robots" content="noindex"/);
  assert.match(await text('/di-choi/khong-co'), /name="robots" content="noindex"/);
  assert.equal((await fetch(`${base}/di-choi/khong-co`)).status, 404);
  assert.ok(!JSON.stringify(graph(await text('/'))).includes('Phòng Thử'));
  assert.equal((await fetch(`${base}${urls.hidden}/lich-trinh?diem=tam-coc&diem=trang-an`)).headers.get('x-robots-tag'), 'noindex');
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
