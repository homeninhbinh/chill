import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { STAYS } from '../lib/cho-o.js';
import { createRoads } from '../lib/duong-di.js';
import { SIGHTS } from '../lib/geo.js';
import { routeDoubts } from '../lib/soi-duong.js';

const roads = createRoads();
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));

// Số km do chính web tính và đã được duyệt, ghi bằng scripts/duyet-duong.js.
// Không lưu số km của Google Maps ở đây: điều khoản của Google không cho.
test('không tuyến nào dài hơn số km đã duyệt quá 15% và 300 m', () => {
  const longer = read('./duong-da-duyet.json').flatMap(([ma, approved]) => {
    const stay = STAYS.find((item) => item.ma === ma);
    return Object.entries(approved).flatMap(([id, km]) => {
      const now = roads.measure(stay, SIGHTS.find((sight) => sight.id === id)).km;
      return now > km * 1.15 + 0.3 ? [`${stay.ten} tới ${id}: ${now.toFixed(1)} km, đã duyệt ${km} km`] : [];
    });
  });
  assert.deepEqual(longer, []);
});

test('các nhà khách thấy lúc đầu không có tuyến nào đáng ngờ', () => {
  const picks = new Set(read('../lib/nha-chon.json'));
  const doubts = STAYS.filter(({ ma }) => picks.has(ma)).flatMap((stay) => routeDoubts(stay, SIGHTS, roads)
    .map(({ sight, why }) => `${stay.ten} tới ${sight}: ${why}`));
  assert.deepEqual(doubts, []);
});

test('soi ra đường chạy đi rồi vòng lại, và đường trong thành phố dài bất thường', () => {
  const home = { lat: 20.27, lng: 105.96 };
  const [square] = SIGHTS.filter(({ id }) => id === 'quang-truong');
  const fake = (km, line) => ({ measure: () => ({ km }), path: () => line });
  const straight = [[105.96, 20.27], [105.965, 20.27], [105.9718, 20.2715]];
  assert.equal(routeDoubts(home, [square], fake(1.3, straight)).length, 0);
  assert.match(routeDoubts(home, [square], fake(3.3, straight))[0].why, /3,3|3\.3/);
  assert.match(routeDoubts(home, [square], fake(2, [[105.96, 20.27], [105.957, 20.27], ...straight]))[0].why, /vòng lại/);
  assert.match(routeDoubts(home, [square], fake(0, null))[0].why, /không tìm thấy/);
});
