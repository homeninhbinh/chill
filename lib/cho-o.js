// Hơn 770 chỗ ở khác lấy từ dữ liệu mở. Khách nhận mã, tên, loại, khu và vị trí.
// Điện thoại và địa chỉ chỉ có trong trang quản trị. `gan: true` là chỗ có toạ độ chưa đáng tin: lệch hơn 100 m
// so với nguồn khác, trùng toạ độ với nhiều chỗ, hoặc rơi xuống nước. Các chỗ này chỉ hiện gần đúng. Mã khách thấy nằm trong
// cơ sở dữ liệu (store.js), không phải `ma` trong tệp này.
import { readFileSync } from 'node:fs';
import { exactPlace, roughPlace } from './geo.js';

export const STAYS = JSON.parse(readFileSync(new URL('./cho-o.json', import.meta.url)));

// Các nơi sang: mã địa điểm trên Google Maps và số phòng kèm nguồn. [{ ma, placeId, soPhong, nguonPhong }], ma như trong cho-o.json.
const FINE = new Map(JSON.parse(readFileSync(new URL('./noi-sang.json', import.meta.url))).map((item) => [item.ma, item]));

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
  const { placeId, soPhong, nguonPhong } = FINE.get(stay.ma) ?? {};
  return {
    ma: code, ten: stay.ten, loai: stay.loai, khu: stay.khu, lat, lng, radius,
    ...(placeId && { placeId }), ...(soPhong && { soPhong, nguonPhong }),
  };
}).sort((a, b) => a.ma - b.ma);
