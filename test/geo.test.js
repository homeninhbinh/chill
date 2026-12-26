import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groundAt } from '../lib/cho-dat.js';
import { SIGHTS, distanceKm, parsePlace, publicPlace } from '../lib/geo.js';

test('chấm khách thấy cách chỗ thật 50 đến 100 m, không ở dưới nước, và không đổi', () => {
  for (let lat = 20.15; lat < 20.4; lat += 0.0071) {
    for (let lng = 105.8; lng < 106; lng += 0.0037) {
      for (const seed of [0, 7, 2 ** 39 + 1]) {
        const shown = publicPlace({ lat, lng }, seed);
        const away = distanceKm({ lat, lng }, shown) * 1000;
        assert.ok(away > 49 && away < shown.radius + 1, `${lat}, ${lng}: ${away} m`);
        assert.notEqual(groundAt(shown), 0);
        assert.deepEqual(publicPlace({ lat, lng }, seed), shown);
      }
    }
  }
});

test('biết chấm và mã nguồn vẫn không biết hướng lệch', () => {
  const place = { lat: 20.24613, lng: 105.92427 };
  const spots = new Set(Array.from({ length: 200 }, (_, seed) => JSON.stringify(publicPlace(place, seed))));
  assert.ok(spots.size > 10);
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
