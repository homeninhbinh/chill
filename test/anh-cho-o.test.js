import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { STAYS } from '../lib/cho-o.js';
import { createApp } from '../server.js';

const path = (name) => fileURLToPath(new URL(name, import.meta.url));

test('nạp ảnh cho chỗ ở khi web đang chạy, nạp lại thì thay ảnh cũ', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'anh-'));
  const [folder, dataDir] = [join(dir, 'dot-1'), join(dir, 'data')];
  mkdirSync(join(folder, 'a'), { recursive: true });
  copyFileSync(path('../scripts/mau/room-deluxe-nho.webp'), join(folder, 'a/1.webp'));
  copyFileSync(path('../scripts/mau/room-deluxe.webp'), join(folder, 'a/2.webp'));
  const app = createApp({ dataDir, google: {} });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  t.after(() => { app.server.close(); app.server.closeAllConnections(); rmSync(dir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const load = (list, ...flags) => {
    writeFileSync(join(folder, 'anh.json'), JSON.stringify(list));
    return execFileSync(process.execPath, [path('../scripts/nap-anh.js'), ...flags, folder], { env: { ...process.env, DATA_DIR: dataDir }, encoding: 'utf8' });
  };
  const stay = STAYS[2];
  const item = (count, change) => ({ name: stay.ten, lat: stay.lat, lng: stay.lng, photos: Array(count).fill({ file: 'a/1.webp', small: 'a/1.webp' }), ...change });

  const said = load([item(52), item(1, { name: 'Không có chỗ này' }), item(1, { photos: [{ file: '../x', small: 'a/1.webp' }] })]);
  assert.match(said, /Đã nạp 50 ảnh cho 1 chỗ ở/);
  assert.match(said, /Không có chỗ này: không khớp/);
  assert.match(said, /nằm ngoài thư mục/);

  assert.deepEqual(app.store.publicStays(), [], 'có ảnh nhưng chưa được chọn thì khách chưa thấy');
  app.store.pickStay(app.store.adminStays().find(({ bia }) => bia).ma, true);
  const seen = app.store.publicStays();
  assert.deepEqual(seen.map(({ ten }) => ten), [stay.ten]);
  const [{ ma, bia }] = seen;
  const photos = await (await fetch(`${base}/api/cho-o/${ma}/anh`)).json();
  assert.equal(photos.length, 50);
  assert.equal(photos[0].small, bia);
  for (const name of [photos[4].file, bia]) assert.equal((await fetch(`${base}/anh/${name}`)).headers.get('content-type'), 'image/webp');
  assert.ok((await (await fetch(`${base}/cho-o`)).text()).includes(`/anh/${bia}`));

  const trip = await (await fetch(`${base}/chuyen-di?diem=tam-coc&ngay=1`)).text();
  assert.ok(trip.includes(`href="/cho-o/${ma}/`), 'chưa có phòng riêng thì gợi ý chỗ ở gần chuyến đi');

  const id = app.store.createRoom({ name: stay.ten, place: `${stay.lat}, ${stay.lng}`, published: true });
  assert.equal(app.store.publicRoom(id).photos.length, 50, 'phòng chưa có ảnh riêng thì dùng ảnh của chỗ ở cùng mã');

  load([item(2)]);
  assert.equal(app.store.stayPhotos(ma).length, 2);
  assert.equal(readdirSync(app.store.stayPhotoDir).length, 4, 'tệp ảnh cũ đã xoá');
  assert.equal((await fetch(`${base}/anh/${bia}`)).status, 404);
  const added = { photos: [{ file: 'a/2.webp', small: 'a/1.webp' }, { file: 'a/1.webp', small: 'a/1.webp' }] };
  const kept = app.store.stayPhotos(ma);
  for (let i = 0; i < 2; i += 1) load([item(0, added)], '--them');
  assert.equal(app.store.stayPhotos(ma).length, 3, 'nạp thêm thì giữ ảnh cũ, ảnh đã có không thêm lần nữa');
  assert.deepEqual(app.store.stayPhotos(ma).slice(0, 2), kept);
  assert.deepEqual(await (await fetch(`${base}/api/cho-o/999999/anh`)).json(), []);
});
