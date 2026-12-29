// Báo cho Bing (và các nơi dùng chung IndexNow) biết các trang trong sitemap vừa đổi. Chạy sau mỗi lần đưa bản mới lên:
//   node scripts/bao-bing.js https://nb.ap.vn
// Chỉ gửi địa chỉ các trang công khai. Google không dùng IndexNow, Google đọc sitemap trong Search Console.
import { indexNowKey } from '../lib/seo.js';

const web = process.argv[2]?.replace(/\/+$/, '');
if (!web?.startsWith('https://')) {
  console.error('Hãy ghi địa chỉ web, ví dụ: node scripts/bao-bing.js https://nb.ap.vn');
  process.exit(1);
}
const response = await fetch(`${web}/sitemap.xml`);
if (!response.ok) throw new Error(`Không đọc được sitemap.xml, mã ${response.status}.`);
const urlList = [...(await response.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url);
const answer = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(web).host, key: indexNowKey(web), urlList }),
});
// 200 là đã nhận, 202 là đã nhận và đang kiểm tra khoá.
console.log(`Đã gửi ${urlList.length} trang, Bing trả về mã ${answer.status}.`);
if (!answer.ok) process.exit(1);
