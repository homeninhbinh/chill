// 774 chỗ ở khác lấy từ dữ liệu mở. Khách chỉ nhận mã, loại, khu và vị trí gần đúng.
// Tên và toạ độ thật chỉ có trong trang quản trị, để tra khi khách nhắn mã. Mã khách thấy nằm trong
// cơ sở dữ liệu (store.js), không phải `ma` trong tệp này, vì tệp này công khai trên GitHub.
import { readFileSync } from 'node:fs';
import { HIDDEN_RADIUS_M, publicPlace } from './geo.js';

export const STAYS = JSON.parse(readFileSync(new URL('./cho-o.json', import.meta.url)));

export const homeName = (code) => `Home ${String(code).padStart(3, '0')}`;

// Các chỗ trong cùng ô lưới được rải đều quanh tâm ô, theo thứ tự mã. Chỗ của chấm không phụ thuộc
// vị trí thật trong ô, nên từ chấm không suy ra được chỗ thật.
const SPREAD_M = 280;
// Vòng tròn quanh chấm, đủ rộng để chắc chắn chứa chỗ thật.
export const STAY_RADIUS_M = SPREAD_M + HIDDEN_RADIUS_M;
const TURN = Math.PI * (3 - Math.sqrt(5));

// codes: `ma` trong tệp → mã khách thấy.
export function publicStays(stays, codes) {
  const cells = new Map();
  const coded = stays.map((stay) => ({ ...stay, ma: codes.get(stay.ma) })).sort((a, b) => a.ma - b.ma);
  for (const stay of coded) {
    const place = publicPlace(stay);
    const key = `${place.lat},${place.lng}`;
    if (!cells.has(key)) cells.set(key, { place, members: [] });
    cells.get(key).members.push(stay);
  }
  return [...cells.values()].flatMap(({ place, members }) => members.map(({ ma, loai, khu }, i) => {
    const away = members.length > 1 ? SPREAD_M * Math.sqrt((i + 0.5) / members.length) : 0;
    const angle = i * TURN;
    return {
      ma, loai, khu,
      lat: Number((place.lat + away * Math.sin(angle) / 110720).toFixed(4)),
      lng: Number((place.lng + away * Math.cos(angle) / 104400).toFixed(4)),
    };
  })).sort((a, b) => a.ma - b.ma);
}
