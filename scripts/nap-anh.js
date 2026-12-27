// Nạp ảnh cho các chỗ ở trong lib/cho-o.json: node scripts/nap-anh.js <thư mục>...
// Mỗi thư mục có anh.json dạng [{ name, lat, lng, photos: [{ file, small }] }] và các tệp ảnh.
// Chạy được khi web đang mở. Chạy lại thì ảnh của chỗ có trong danh sách được thay. Thêm --them thì giữ ảnh cũ, ảnh mới xếp sau.
import { readFileSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { openStore } from '../lib/store.js';

const more = process.argv.includes('--them');
const folders = process.argv.slice(2).filter((name) => name !== '--them');
if (!folders.length) {
  console.error('Hãy ghi thư mục chứa ảnh.');
  process.exit(1);
}
const read = (folder, name) => {
  if (normalize(name).startsWith('..')) throw new Error('đường dẫn ảnh nằm ngoài thư mục');
  return readFileSync(join(folder, name));
};
const store = openStore(process.env.DATA_DIR ?? './data');
let stays = 0;
let photos = 0;
for (const folder of folders) {
  for (const item of JSON.parse(readFileSync(join(folder, 'anh.json'), 'utf8'))) {
    try {
      const saved = store.saveStayPhotos(item, item.photos.map(({ file, small }) => ({ file: read(folder, file), small: read(folder, small) })), { more });
      if (saved) stays++;
      else console.log(`Bỏ qua ${item.name}: không khớp chỗ nào trên web, hoặc ảnh đã có đủ.`);
      photos += saved;
    } catch (error) {
      console.log(`Bỏ qua ${item.name}: ${error.message}`);
    }
  }
}
store.close();
console.log(`Đã nạp ${photos} ảnh cho ${stays} chỗ ở.`);
