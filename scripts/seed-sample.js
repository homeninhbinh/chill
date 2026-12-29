// Thêm vài phòng mẫu để xem thử giao diện. Vị trí và nội dung đều là giả.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openStore } from '../lib/store.js';

const ROOMS = [
  {
    name: 'Phòng mẫu Ruộng Lúa', price: 850000, guests: 2, beds: '1 giường đôi lớn', area: 'Phía bắc Tam Cốc',
    description: 'Phòng rộng, cửa kính nhìn ra đồng lúa và dãy núi đá.\nBuổi sáng yên tĩnh, hợp cho hai người muốn dậy sớm đi chơi.',
    amenities: 'Điều hoà\nNước nóng\nWi-Fi\nBể bơi chung\nĂn sáng\nXe đạp miễn phí',
    place: '20.2262, 105.9331', address: 'Địa chỉ mẫu, Ninh Bình', note: '', published: true,
    photos: ['room-deluxe', 'gallery-pool', 'gallery-common', 'gallery-garden', 'gallery-mountain'],
  },
  {
    name: 'Phòng mẫu Mái Lá', price: 600000, price_max: 1200000, types: 'Phòng đôi\nPhòng gia đình', guests: 4, beds: '2 giường đôi', area: 'Gần Tràng An',
    description: 'Phòng gia đình lợp gỗ, có chỗ ngồi chung và ban công nhìn ra núi.',
    amenities: 'Điều hoà\nNước nóng\nWi-Fi\nBan công\nChỗ đỗ xe',
    place: '20.2461, 105.9242', address: 'Địa chỉ mẫu cần giấu, Ninh Bình', note: 'Ghi chú mẫu, khách không thấy.', published: true,
    photos: ['room-family', 'about-retreat', 'gallery-campus'],
  },
  {
    name: 'Phòng mẫu Sân Vườn', price: 550000, guests: 2, beds: '1 giường đôi', area: 'Gần cố đô Hoa Lư',
    description: 'Phòng nhỏ gọn, cửa sổ mở ra vườn cây.',
    amenities: 'Điều hoà\nNước nóng\nWi-Fi',
    place: '20.2805, 105.9155', address: '', note: '', published: true,
    photos: ['room-standard', 'gallery-garden'],
  },
];

const store = openStore(process.env.DATA_DIR ?? './data');
if (store.adminRooms().length > 0) {
  console.log('Đã có phòng trong dữ liệu nên không thêm phòng mẫu.');
} else {
  const read = (name) => readFileSync(join(import.meta.dirname, 'mau', `${name}.webp`));
  for (const { photos, ...room } of ROOMS.toReversed()) {
    const id = store.createRoom(room, { sample: true });
    for (const name of photos) store.setSmallPhoto(store.addPhoto(id, read(name)), read(`${name}-nho`));
  }
  console.log(`Đã thêm ${ROOMS.length} phòng mẫu.`);
}
store.close();
