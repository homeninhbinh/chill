// Nạp ảnh cho các chỗ ở trong lib/cho-o.json: node scripts/nap-anh.js <thư mục>
// Thư mục có danh-sach.json dạng [{ name, lat, lng, photos: [{ file, small }] }] và các tệp ảnh.
// Chạy được khi web đang mở. Chạy lại thì ảnh của chỗ có trong danh sách được thay.
import { readFileSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { openStore } from '../lib/store.js';

const [folder] = process.argv.slice(2);
if (!folder) {
  console.error('Hãy ghi thư mục chứa ảnh.');
  process.exit(1);
}
const read = (name) => {
  if (normalize(name).startsWith('..')) throw new Error('đường dẫn ảnh nằm ngoài thư mục');
  return readFileSync(join(folder, name));
};
const store = openStore(process.env.DATA_DIR ?? './data');
let stays = 0;
let photos = 0;
for (const item of JSON.parse(readFileSync(join(folder, 'danh-sach.json'), 'utf8'))) {
  try {
    const saved = store.saveStayPhotos(item, item.photos.map(({ file, small }) => ({ file: read(file), small: read(small) })));
    if (saved) stays++;
    else console.log(`Bỏ qua ${item.name}: không khớp chỗ nào trên web.`);
    photos += saved;
  } catch (error) {
    console.log(`Bỏ qua ${item.name}: ${error.message}`);
  }
}
store.close();
console.log(`Đã nạp ${photos} ảnh cho ${stays} chỗ ở.`);
