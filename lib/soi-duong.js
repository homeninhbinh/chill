// Soi đường đi của một chỗ ở, để chủ web biết tuyến nào đáng ngờ trước khi khách thấy.
import { distanceKm } from './geo.js';

const NEAR = 0.04; // km, coi như đã quay lại chỗ cũ.
const LOOP = 0.25; // km đi rồi quay lại chỗ cũ.
// Trong thành phố không có núi chắn, nên đường đi không dài hơn đường chim bay nhiều.
// Các điểm khác nằm giữa núi, đường vòng hết chân núi là bình thường.
const CITY_RATIO = 1.5;
const CITY_EXTRA = 1; // km.
const CITY_FAR = 8; // km chim bay, xa hơn thì đường phải qua vùng núi.

const number = (km) => km.toFixed(1).replace('.', ',');

// Số km đã đi tính tới lần cuối đường quay lại sát điểm đầu. Đường bình thường thì gần bằng 0.
function loop(line) {
  const scale = Math.cos(line[0][1] * Math.PI / 180);
  const points = line.map(([lng, lat]) => [(lng - line[0][0]) * scale * 111.32, (lat - line[0][1]) * 110.72]);
  let done = 0;
  let back = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1];
    const [dx, dy] = [points[i][0] - x, points[i][1] - y];
    const length = Math.hypot(dx, dy);
    const share = length ? Math.max(0, Math.min(1, -(x * dx + y * dy) / length ** 2)) : 0;
    if (Math.hypot(x + share * dx, y + share * dy) < NEAR) back = done + share * length;
    done += length;
  }
  return back;
}

// Các điểm chơi có đường đi đáng ngờ, kèm lý do.
export function routeDoubts(place, sights, roads) {
  return sights.flatMap((sight) => {
    const line = roads.path(place, sight);
    if (!line) return [{ sight: sight.name, why: 'không tìm thấy đường' }];
    if (Math.max(loop(line), loop(line.toReversed())) > LOOP) return [{ sight: sight.name, why: 'đường chạy đi rồi vòng lại chỗ cũ' }];
    const straight = distanceKm(place, sight);
    const { km } = roads.measure(place, sight);
    if (sight.group === 'pho' && straight < CITY_FAR && km > straight * CITY_RATIO + CITY_EXTRA) {
      return [{ sight: sight.name, why: `đường dài ${number(km)} km, chim bay chỉ ${number(straight)} km` }];
    }
    return [];
  });
}
