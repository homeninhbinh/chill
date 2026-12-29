import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createApp } from '../server.js';

test('trang chủ có chuyến mẫu và thanh 3 bước, API trả số liệu cho từng bước', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'chuyen-mau-'));
  const app = createApp({ dataDir });
  const server = app.server ?? app;
  await new Promise((resolve) => { server.listen(0, resolve); });
  t.after(async () => {
    await new Promise((resolve) => { server.close(resolve); });
    rmSync(dataDir, { recursive: true, force: true });
  });
  const base = `http://localhost:${server.address().port}`;
  const page = await (await fetch(`${base}/chuyen-di`)).text();
  const links = [...page.matchAll(/href="([^"]+)" data-mau/g)].map(([, link]) => link.replaceAll('&amp;', '&'));
  assert.equal(links.length, 4);
  for (const link of links) {
    const { search, searchParams } = new URL(link, base);
    const { steps } = await (await fetch(`${base}/api/chuyen-di${search}`)).json();
    assert.equal(steps[0], `${searchParams.getAll('diem').length} chỗ`);
    assert.match(await (await fetch(`${base}/chuyen-di${search}`)).text(), /data-mau aria-current="true"/);
  }
  const empty = await (await fetch(`${base}/api/chuyen-di?ngay=1`)).json();
  assert.equal(empty.steps[0], 'chưa chọn');
});
