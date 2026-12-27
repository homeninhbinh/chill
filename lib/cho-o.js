// Hơn 770 chỗ ở khác lấy từ dữ liệu mở. Khách nhận mã, tên, loại, khu và vị trí.
// Điện thoại và địa chỉ chỉ có trong trang quản trị. `gan: true` là chỗ có toạ độ chưa đáng tin: lệch hơn 100 m
// so với nguồn khác, trùng toạ độ với nhiều chỗ, hoặc rơi xuống nước. Các chỗ này chỉ hiện gần đúng. Mã khách thấy nằm trong
// cơ sở dữ liệu (store.js), không phải `ma` trong tệp này.
import { readFileSync } from 'node:fs';
import { exactPlace, roughPlace } from './geo.js';

export const STAYS = JSON.parse(readFileSync(new URL('./cho-o.json', import.meta.url)));

const PLAIN = /[\u0300-\u036f]/g;
export const plain = (text) => String(text).normalize('NFD').replace(PLAIN, '')
  .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export const slugify = (text) => plain(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'phong';
// Trang riêng của một chỗ ở: ảnh, giá, khoảng cách và khung hỏi phòng.
export const stayPath = ({ ma, ten }) => `/cho-o/${ma}/${slugify(ten)}`;

export const homeName = (code) => `Home ${String(code).padStart(3, '0')}`;

// codes: `ma` trong tệp → { code, seed }, mã khách thấy và số ngẫu nhiên cho vị trí gần đúng.
export const publicStays = (stays, codes) => stays.map((stay) => {
  const { code, seed } = codes.get(stay.ma);
  const { lat, lng, radius } = stay.gan ? roughPlace(stay, seed) : exactPlace(stay);
  return { ma: code, ten: stay.ten, loai: stay.loai, khu: stay.khu, lat, lng, radius };
}).sort((a, b) => a.ma - b.ma);
