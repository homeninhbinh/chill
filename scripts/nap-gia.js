// Nạp giá cho các chỗ ở trong lib/cho-o.json: node scripts/nap-gia.js < gia.json
// Tệp dạng [{ name, lat, lng, price, priceMax, source }]. Có source thì web ghi "khoảng" và ghi nguồn.
// Chạy được khi web đang mở. Giá chủ web tự nhập trong /quan-tri không bị thay.
import { readFileSync } from 'node:fs';
import { openStore } from '../lib/store.js';

const list = JSON.parse(readFileSync(0, 'utf8'));
const store = openStore(process.env.DATA_DIR ?? './data');
console.log(`Đã lưu giá của ${store.saveStayPrices(list)} trong ${list.length} chỗ gửi lên.`);
store.close?.();
