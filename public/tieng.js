// Ngôn ngữ của trang phía khách. Trang tiếng Anh nằm dưới /en, và chỉ trang đó mới tải bảng dịch tieng-anh.js.
const VERSION = new URL(import.meta.url).search;
export const english = document.documentElement.lang === 'en';
const [{ translator }, words] = await Promise.all([import(`/cau.js${VERSION}`), english ? import(`/tieng-anh.js${VERSION}`) : null]);

// t`Ngày ${i}` và tr(chuỗi): xem cau.js. Câu chưa có bản dịch thì hiện tiếng Việt và ghi vào console.
export const { t, tr } = translator(words && words.ENGLISH, (key) => console.warn(`Chưa dịch: ${key}`));
export const locale = english ? 'en-US' : 'vi-VN';
export const local = (path) => (english ? `/en${path}` : path);

// Đổi ngôn ngữ mà giữ nguyên trang, chuyến đi và chỗ ở đang xem.
document.addEventListener('click', ({ target }) => {
  const link = target.closest?.('[data-ngon-ngu]');
  if (link) link.href = (english ? location.pathname.slice(3) : `/en${location.pathname}`) + location.search + location.hash;
}, { capture: true });
