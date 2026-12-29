// Ghi số km web đang tính cho các tuyến mẫu, để npm test báo khi có tuyến dài ra bất thường.
// Chỉ chạy lại sau khi đã xem tay các tuyến thay đổi: node scripts/duyet-duong.js
import { readFileSync, writeFileSync } from 'node:fs';
import { STAYS } from '../lib/cho-o.js';
import { createRoads } from '../lib/duong-di.js';
import { SIGHTS } from '../lib/geo.js';

const roads = createRoads();
const picks = new Set(JSON.parse(readFileSync(new URL('../lib/nha-chon.json', import.meta.url))));
const rows = STAYS.filter(({ ma }) => picks.has(ma)).map((stay) => JSON.stringify([stay.ma,
  Object.fromEntries(SIGHTS.map((sight) => [sight.id, Number(roads.measure(stay, sight).km.toFixed(1))]))]));
writeFileSync(new URL('../test/duong-da-duyet.json', import.meta.url), `[\n${rows.join(',\n')}\n]\n`);
console.log(`Đã ghi ${rows.length} nhà, ${SIGHTS.length} điểm mỗi nhà.`);
