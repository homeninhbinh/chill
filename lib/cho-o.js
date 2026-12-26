// 774 chỗ ở khác lấy từ dữ liệu mở. Khách chỉ nhận mã, loại, khu và vị trí gần đúng.
// Tên và toạ độ thật chỉ có trong trang quản trị, để tra khi khách nhắn mã. Mã khách thấy nằm trong
// cơ sở dữ liệu (store.js), không phải `ma` trong tệp này, vì tệp này công khai trên GitHub.
import { readFileSync } from 'node:fs';
import { publicPlace } from './geo.js';

export const STAYS = JSON.parse(readFileSync(new URL('./cho-o.json', import.meta.url)));

export const homeName = (code) => `Home ${String(code).padStart(3, '0')}`;

// codes: `ma` trong tệp → { code, seed }, mã khách thấy và số ngẫu nhiên để xê dịch vị trí.
export const publicStays = (stays, codes) => stays.map((stay) => {
  const { code, seed } = codes.get(stay.ma);
  const { lat, lng, radius } = publicPlace(stay, seed);
  return { ma: code, loai: stay.loai, khu: stay.khu, lat, lng, radius };
}).sort((a, b) => a.ma - b.ma);
