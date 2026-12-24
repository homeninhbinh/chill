import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HIDDEN_RADIUS_M, SIGHTS, distanceKm, parsePlace, planDay, publicPlace } from '../lib/geo.js';

test('vị trí thật luôn nằm trong vòng tròn của phòng giấu vị trí', () => {
  for (let lat = 20.15; lat < 20.4; lat += 0.00071) {
    for (let lng = 105.8; lng < 106; lng += 0.0037) {
      const shown = publicPlace({ lat, lng, exact: false });
      assert.ok(distanceKm({ lat, lng }, shown) * 1000 < HIDDEN_RADIUS_M);
    }
  }
});

test('hai phòng trong cùng ô lưới có vị trí công khai giống hệt nhau', () => {
  const a = publicPlace({ lat: 20.2461, lng: 105.9242, exact: false });
  const b = publicPlace({ lat: 20.2439, lng: 105.9258, exact: false });
  assert.deepEqual(a, b);
});

test('đọc toạ độ và đường dẫn Google Maps', () => {
  const place = { lat: 20.2298, lng: 105.9342 };
  assert.deepEqual(parsePlace('20.2298, 105.9342'), place);
  assert.deepEqual(parsePlace('https://www.google.com/maps/place/X/@20.1,105.9,17z/data=!3d20.2298!4d105.9342'), place);
  assert.deepEqual(parsePlace('https://www.google.com/maps?q=20.2298,105.9342'), place);
  assert.throws(() => parsePlace('105.9342, 20.2298'), /ngoài khu vực/);
  assert.throws(() => parsePlace('https://maps.app.goo.gl/abc'), /rút gọn/);
  assert.throws(() => parsePlace('Tam Cốc'), /Không đọc được/);
});

test('lịch trình đi qua mỗi điểm đúng một lần theo vòng ngắn nhất', () => {
  const pick = (...ids) => ids.map((id) => SIGHTS.find((sight) => sight.id === id));
  const plan = planDay({ lat: 20.215, lng: 105.93 }, pick('bai-dinh', 'tam-coc', 'hoa-lu'));
  const order = plan.steps.filter((step) => step.type === 'sight').map((step) => step.sight.id);
  assert.deepEqual(order, ['tam-coc', 'hoa-lu', 'bai-dinh']);
  assert.equal(plan.steps.filter((step) => step.type === 'lunch').length, 1);
});
