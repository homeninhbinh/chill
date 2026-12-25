import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planTrip, rankRooms, rideWith, tripPaths } from '../lib/chuyen-di.js';
import { ticketTotal } from '../lib/diem-choi.js';
import { createRoads } from '../lib/duong-di.js';
import { SIGHTS, distanceKm } from '../lib/geo.js';

const roads = createRoads();
const ride = rideWith(roads);
const pick = (...ids) => ids.map((id) => SIGHTS.find((sight) => sight.id === id));
const TAM_COC = { lat: 20.215, lng: 105.93 };
const stops = (day) => day.steps.filter((step) => step.type === 'sight').map((step) => step.sight.id);

test('đường xe máy nối được mọi điểm, dài hơn đường chim bay nhưng không quá xa', () => {
  for (const from of SIGHTS) {
    for (const to of SIGHTS.filter((sight) => sight !== from)) {
      const leg = roads.measure(from, to);
      const straight = distanceKm(from, to);
      assert.ok(leg.km >= straight && leg.km < straight * 3 + 3, `${from.id} tới ${to.id}: ${leg.km}`);
      const speed = leg.km / leg.minutes * 60;
      assert.ok(speed > 5 && speed < 46, `${from.id} tới ${to.id}: ${speed} km/giờ`);
    }
  }
});

test('đường vẽ liền mạch, đúng số km và tới sát điểm đến', () => {
  const [from, to] = pick('tam-coc', 'bai-dinh');
  const line = roads.path(from, to).map(([lng, lat]) => ({ lat, lng }));
  const length = line.slice(1).reduce((sum, point, i) => sum + distanceKm(line[i], point), 0);
  assert.ok(Math.abs(length - roads.measure(from, to).km) < 0.8);
  assert.ok(distanceKm(line[0], from) < 0.3 && distanceKm(line.at(-1), to) < 0.7);
});

test('ngoài vùng có dữ liệu đường thì không đoán đường, chỉ ước tính', () => {
  const far = { lat: 20.6, lng: 105.6 };
  assert.equal(roads.measure(far, SIGHTS[0]), null);
  assert.equal(roads.path(far, SIGHTS[0]), null);
  assert.ok(ride(far, SIGHTS[0]).km > distanceKm(far, SIGHTS[0]));
});

test('chuyến đi qua mỗi điểm đúng một lần, điểm gần nhau đi cùng ngày', () => {
  const sights = pick('tam-coc', 'hoa-lu', 'bich-dong', 'tuyet-tinh-coc');
  const { days } = planTrip({ home: TAM_COC, sights, days: 2, ride });
  assert.equal(days.length, 2);
  assert.deepEqual(days.map((day) => stops(day).sort()).sort(), [['bich-dong', 'tam-coc'], ['hoa-lu', 'tuyet-tinh-coc']]);
  const all = planTrip({ home: TAM_COC, sights: SIGHTS, days: 3, ride });
  assert.deepEqual(all.days.flatMap(stops).sort(), SIGHTS.map(({ id }) => id).sort());
  assert.ok(all.days.every((day) => !day.tooLong));
});

test('chọn ít điểm hơn số ngày thì không có ngày trống', () => {
  assert.equal(planTrip({ sights: pick('trang-an'), days: 3, ride }).days.length, 1);
});

test('nhiều điểm trong một ngày thì nhắc là quá dày', () => {
  assert.ok(planTrip({ home: TAM_COC, sights: SIGHTS, days: 1, ride }).days[0].tooLong);
});

test('phòng chạy xe ít nhất cho cả chuyến đứng đầu', () => {
  const rooms = [{ id: 'xa', place: { lat: 20.28, lng: 105.86 } }, { id: 'gan', place: TAM_COC }];
  const ranked = rankRooms({ rooms, sights: pick('tam-coc', 'bich-dong'), days: 1, ride });
  assert.deepEqual(ranked.map(({ room }) => room.id), ['gan', 'xa']);
  assert.ok(ranked[0].plan.minutes < ranked[1].plan.minutes);
});

test('đường của chuyến bắt đầu và kết thúc ở phòng', () => {
  const plan = planTrip({ home: TAM_COC, sights: pick('hang-mua', 'trang-an'), days: 1, ride });
  const [line] = tripPaths({ home: TAM_COC, plan, roads });
  for (const [lng, lat] of [line[0], line.at(-1)]) assert.ok(distanceKm({ lat, lng }, TAM_COC) < 0.3);
});

test('Tam Cốc và Bích Động chung một vé', () => {
  assert.equal(ticketTotal(pick('tam-coc', 'bich-dong')), ticketTotal(pick('tam-coc')));
  assert.equal(ticketTotal(pick('bich-dong')), 250000);
  assert.equal(ticketTotal(pick('trang-an', 'hoa-lu')), 320000);
});
