// Ngôn ngữ của trang đang trả về. Đường dẫn bắt đầu bằng /en là tiếng Anh, còn lại là tiếng Việt.
// Thêm chữ mới: viết tiếng Việt trong html`` hoặc t``, rồi thêm câu đó vào tieng-anh.js. test/tieng-anh.test.js báo câu còn thiếu.
import { AsyncLocalStorage } from 'node:async_hooks';
import { translator } from '../public/cau.js';
import { ENGLISH } from './tieng-anh.js';

const running = new AsyncLocalStorage();
export const inEnglish = (work) => running.run('en', work);
export const lang = () => running.getStore() ?? 'vi';
export const isEnglish = () => lang() === 'en';

// Câu chưa có bản dịch thì khách thấy tiếng Việt, và câu đó nằm ở đây để bài kiểm tra báo.
export const missing = new Set();
const vietnamese = translator(null);
const english = translator(ENGLISH, (key) => missing.add(key));
const now = () => (isEnglish() ? english : vietnamese);

// t`Ngày ${i}`: câu có chỗ chèn. tr(chuỗi): dịch một giá trị có sẵn, như tên điểm chơi.
export const t = (...args) => now().t(...args);
export const tr = (value) => now().tr(value);
export const translate = english.find;

export const locale = () => (isEnglish() ? 'en-US' : 'vi-VN');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// "28/12/2026" thì người Anh, người Mỹ đọc khác nhau, nên bản tiếng Anh ghi tên tháng.
export const dates = (text) => (isEnglish() ? text.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (_, day, month, year) => `${day} ${MONTHS[month - 1]} ${year}`) : text);
// Nguồn của giá và số phòng, như "Trip.com và Expedia, 27/12/2026".
const SOURCE_WORDS = [['giá mỗi đêm từ', 'nightly prices from'], ['web của khách sạn', 'the hotel website'], ['trang đặt phòng', 'a booking site'], [' đến ', ' to '], [' và ', ' and ']];
export const sourceName = (text) => (isEnglish() && text ? SOURCE_WORDS.reduce((out, [from, to]) => out.replaceAll(from, to), dates(text)) : text);

// Thêm /en vào đường dẫn trong trang. Ảnh và các tệp khác dùng chung một địa chỉ. Nút đổi ngôn ngữ có data-ngon-ngu thì giữ nguyên.
export const localLinks = (page) => (isEnglish() ? page.replace(/<(?:a|form)\b[^>]*>/g, (tag) => (tag.includes(' data-ngon-ngu')
  ? tag : tag.replace(/ (href|action)="\/(?!anh\/)/, ' $1="/en/'))) : page);
