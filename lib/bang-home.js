// Bảng Excel mọi chỗ ở kèm vị trí thật và liên hệ. Chỉ gửi cho người đã đăng nhập quản trị.
import { excel } from './excel.js';
import { money } from './seo.js';

const COLUMNS = [
  ['Mã Home', 11, (row) => row.home],
  ['Tên', 34, (row) => row.name],
  ['Loại', 16, (row) => row.type],
  ['Khu vực', 24, (row) => row.area],
  ['Giá thấp nhất', 15, (row) => (row.price ? money(row.price) : '')],
  ['Giá cao nhất', 15, (row) => (row.priceMax ? money(row.priceMax) : '')],
  ['Giá xem ở đâu', 26, (row) => (row.price ? row.priceSource || 'Bạn tự nhập' : '')],
  ['Điện thoại', 18, (row) => row.phone],
  ['Địa chỉ', 40, (row) => row.address],
  ['Toạ độ thật', 22, (row) => (row.lat == null ? '' : `${row.lat}, ${row.lng}`)],
  ['Google Maps', 58, (row) => (row.lat == null ? '' : `https://www.google.com/maps/search/?api=1&query=${row.lat},${row.lng}`), true],
  ['Trang riêng', 40, (row) => row.link, true],
  ['Phòng trên web', 20, (row) => row.posted],
  ['Ghi chú riêng', 40, (row) => row.note],
];

export const homeTableFile = (rows) => excel('Bảng Home',
  COLUMNS.map(([name, width, , link]) => ({ name, width, link })),
  rows.map((row) => COLUMNS.map(([, , value]) => value(row))));
