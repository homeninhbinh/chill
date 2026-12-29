import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_STOPS, planTrip, rankRooms, rideWith, tripPaths } from '../lib/chuyen-di.js';
import { GUIDE, TIMES, ticketTotal } from '../lib/diem-choi.js';
import { createRoads } from '../lib/duong-di.js';
import { GROUPS, SIGHTS, distanceKm } from '../lib/geo.js';

const roads = createRoads();
const ride = rideWith(roads);
const pick = (...ids) => ids.map((id) => SIGHTS.find((sight) => sight.id === id));
const MAIN = SIGHTS.slice(0, 7);
const TAM_COC = { lat: 20.215, lng: 105.93 };
const stops = (day) => day.steps.filter((step) => step.type === 'sight').map((step) => step.sight.id);

test('đường xe máy nối được mọi điểm, dài hơn đường chim bay nhưng không quá xa', () => {
  for (const from of SIGHTS) {
    for (const to of SIGHTS.filter((sight) => sight !== from)) {
      const leg = roads.measure(from, to);
      const straight = distanceKm(from, to);
      // Hai phía của dãy núi: đường phải vòng hết chân núi, nên dài hơn hẳn đường chim bay.
      const behind = [from, to].some(({ id }) => ['thien-ha', 'thung-ui', 'thung-nham'].includes(id));
      assert.ok(leg.km >= straight && leg.km < straight * 3 + (behind ? 25 : 3), `${from.id} tới ${to.id}: ${leg.km}`);
      const speed = leg.km / leg.minutes * 60;
      assert.ok(speed > 5 && speed < 46, `${from.id} tới ${to.id}: ${speed} km/giờ`);
    }
  }
});

test('không đi vòng xa chỉ để nhanh hơn một hai phút', () => {
  // Số km dài nhất chấp nhận được. Trước đây ba tuyến này là 10, 12,8 và 57 km.
  const home = { lat: 20.21677, lng: 105.9384 };
  const [trangAn, bichDong, tamChuc] = pick('trang-an', 'bich-dong', 'tam-chuc');
  assert.ok(roads.measure(home, trangAn).km < 8);
  assert.ok(roads.measure(trangAn, bichDong).km < 11);
  assert.ok(roads.measure(home, tamChuc).km < 51);
});

test('nhà cạnh đường có dải phân cách không phải chạy ngược hướng rồi mới vòng lại', () => {
  // Pullman trên đường Trịnh Tú. Google Maps ghi 2,0 km và 1,6 km, trước đây web ghi 2,7 và 3,3 km.
  const pullman = { lat: 20.27204, lng: 105.95731 };
  const [oldTown, square] = pick('pho-co-hoa-lu', 'quang-truong');
  assert.ok(roads.measure(pullman, oldTown).km < 2.3);
  assert.ok(roads.measure(pullman, square).km < 2.2);
});

test('vẫn đi đường đất mà ô tô chạy được, không vòng xa để tránh', () => {
  // Google Maps chỉ đường ô tô 2,3 km cho tuyến này.
  const [trangAn] = pick('trang-an');
  assert.ok(roads.measure({ lat: 20.26855, lng: 105.9143 }, trangAn).km < 2.7);
});

test('không dẫn khách qua lối mòn giữa đồng khi có đường khác', () => {
  const [hangMua] = pick('hang-mua');
  const line = roads.path({ lat: 20.21677, lng: 105.9384 }, hangMua);
  // Hai đầu của lối mòn nằm liền nhau trong đường vẽ nghĩa là đường đi qua nó.
  const near = ([lng, lat], end) => distanceKm({ lat, lng }, end) < 0.01;
  const ends = [{ lat: 20.2247, lng: 105.94614 }, { lat: 20.2225, lng: 105.94449 }];
  assert.ok(!line.some((point, i) => i && ends.some((end, k) => near(line[i - 1], end) && near(point, ends[1 - k]))));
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
  const all = planTrip({ home: TAM_COC, sights: MAIN, days: 3, ride });
  assert.deepEqual(all.days.flatMap(stops).sort(), MAIN.map(({ id }) => id).sort());
  assert.ok(all.days.every((day) => !day.tooLong));
});

test('chọn ít điểm hơn số ngày thì không có ngày trống', () => {
  assert.equal(planTrip({ sights: pick('trang-an'), days: 3, ride }).days.length, 1);
});

test('nhiều điểm trong một ngày thì nhắc là quá dày', () => {
  assert.ok(planTrip({ home: TAM_COC, sights: MAIN, days: 1, ride }).days[0].tooLong);
});

test('phố cổ luôn đi cuối ngày và không sớm hơn 17:00', () => {
  const { days: [day] } = planTrip({ home: { lat: 20.265, lng: 105.97 }, sights: pick('pho-co-hoa-lu', 'quang-truong', 'trang-an'), days: 1, ride });
  assert.equal(stops(day).at(-1), 'pho-co-hoa-lu');
  assert.equal(day.steps.at(-1).at, 17 * 60);
  assert.equal(day.steps.filter(({ type }) => type === 'lunch').length, 1);
  assert.ok(!day.tooLong, 'thời gian nghỉ chờ tối không tính là quá dày');
  const { days: [evening] } = planTrip({ home: TAM_COC, sights: pick('pho-co-hoa-lu'), days: 1, ride });
  assert.ok(evening.start > 16 * 60 && evening.steps.length === 1);
});

test('lịch bắt đầu từ giờ khách đến và về kịp giờ khách về', () => {
  const sights = pick('hang-mua', 'tam-coc', 'bich-dong', 'trang-an', 'hoa-lu');
  const { days } = planTrip({ home: TAM_COC, sights, days: 2, ride, arrive: 14 * 60, leave: 16 * 60 });
  assert.equal(days.length, 2);
  assert.equal(days[0].start, 14 * 60);
  assert.ok(days[0].steps[0].at >= 14 * 60 + 30, 'có thời gian nhận phòng');
  assert.ok(days[1].back <= 16 * 60 && !days[1].overEnd);
  assert.deepEqual(days.flatMap(stops).sort(), sights.map(({ id }) => id).sort());
  assert.ok(days.flatMap(({ steps }) => steps).every((step) => !step.late));
});

test('đến tối muộn và về sớm thì để trống hai ngày đó', () => {
  const { days } = planTrip({ home: TAM_COC, sights: pick('hang-mua', 'trang-an'), days: 3, ride, arrive: 20 * 60, leave: 10 * 60 });
  assert.deepEqual(days.map((day) => stops(day).length), [0, 2, 0]);
  assert.deepEqual(tripPaths({ home: TAM_COC, plan: { days }, roads }).map((line) => line.length > 0), [false, true, false]);
});

test('điểm chưa mở cửa thì đợi, tới lúc đã muộn thì báo', () => {
  const plan = (order) => planTrip({ home: TAM_COC, sights: order, days: 1, ride, orders: [order] }).days[0];
  const bears = plan(pick('bao-ton-gau'));
  assert.ok(bears.steps[0].at >= TIMES['bao-ton-gau'].open);
  const late = plan(pick('bai-dinh', 'thung-ui', 'trang-an', 'tam-coc'));
  assert.deepEqual(stops(late), ['bai-dinh', 'thung-ui', 'trang-an', 'tam-coc'], 'giữ đúng thứ tự khách tự xếp');
  assert.equal(late.steps.at(-1).late, true);
});

test('Hang Múa không rơi vào giữa trưa khi còn cách khác', () => {
  const { days: [day] } = planTrip({ home: TAM_COC, sights: pick('trang-an', 'hang-mua', 'hoa-lu'), days: 1, ride });
  const { at } = day.steps.find(({ sight }) => sight?.id === 'hang-mua');
  assert.ok(at <= 9 * 60 || at >= 15 * 60, String(at));
});

test('chuyến dài nhất được phép vẫn xếp nhanh', () => {
  const begin = performance.now();
  const plan = planTrip({ home: TAM_COC, sights: SIGHTS.slice(-MAX_STOPS), days: 3, ride });
  assert.equal(plan.days.flatMap(stops).length, MAX_STOPS);
  assert.ok(performance.now() - begin < 5000);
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

test('điểm miễn phí và điểm chưa rõ giá không làm sai tổng vé', () => {
  assert.equal(ticketTotal(pick('quang-truong', 'den-tran')), 0);
  assert.equal(ticketTotal(pick('quang-truong', 'trang-an')), ticketTotal(pick('trang-an')));
});

test('mỗi điểm có đủ thông tin giới thiệu và thuộc một nhóm', () => {
  for (const { id, group } of SIGHTS) {
    assert.ok(GROUPS.some(([name]) => name === group), id);
    const guide = GUIDE[id];
    assert.ok(guide.open && guide.about && guide.stay && TIMES[id], id);
    assert.ok(guide.adult !== 0 || guide.free, id);
  }
});
