// Phần thêm cho trang phòng. Không có JavaScript thì ảnh, khoảng cách và lịch trình vẫn dùng được.

const gallery = document.querySelector('[data-anh]');
const viewer = document.querySelector('.phong-to');
if (gallery && viewer?.showModal) {
  const links = [...gallery.querySelectorAll('a')];
  const image = viewer.querySelector('img');
  let current = 0;
  const show = (index) => {
    current = (index + links.length) % links.length;
    image.src = links[current].href;
    image.alt = links[current].querySelector('img').alt;
    viewer.querySelector('[data-dem]').textContent = `${current + 1} trên ${links.length}`;
  };
  gallery.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    show(links.indexOf(link));
    viewer.showModal();
  });
  document.querySelector('[data-xem-het]')?.addEventListener('click', (event) => {
    event.preventDefault();
    show(4);
    viewer.showModal();
  });
  viewer.querySelector('[data-lui]').addEventListener('click', () => show(current - 1));
  viewer.querySelector('[data-toi]').addEventListener('click', () => show(current + 1));
  viewer.querySelector('[data-dong]').addEventListener('click', () => viewer.close());
  // Vuốt ngang để đổi ảnh. Đang phóng to bằng hai ngón thì để trình duyệt lo.
  let startX = null;
  viewer.addEventListener('touchstart', ({ touches }) => { startX = touches.length === 1 ? touches[0].clientX : null; }, { passive: true });
  viewer.addEventListener('touchend', ({ changedTouches }) => {
    if (startX === null || visualViewport.scale > 1) return;
    const moved = changedTouches[0].clientX - startX;
    if (Math.abs(moved) > 50) show(current + (moved < 0 ? 1 : -1));
    startX = null;
  }, { passive: true });
  viewer.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(current - 1);
    if (event.key === 'ArrowRight') show(current + 1);
  });
  viewer.addEventListener('close', () => links[current].focus());
}

// Ảnh ở thẻ phòng: điện thoại thì vuốt, máy tính thì bấm mũi tên. Thẻ có thể được thay mới nên nghe ở cả trang.
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-luot-toi]');
  if (!button) return;
  const strip = button.closest('.phong').querySelector('[data-luot]');
  const count = strip.children.length;
  const next = (Math.round(strip.scrollLeft / strip.clientWidth) + Number(button.dataset.luotToi) + count) % count;
  strip.scrollTo({ left: next * strip.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
});
document.addEventListener('scroll', ({ target }) => {
  if (!target.matches?.('[data-luot]')) return;
  target.parentElement.querySelector('[data-dem-anh]').textContent = `${Math.round(target.scrollLeft / target.clientWidth) + 1} trên ${target.children.length}`;
}, { capture: true, passive: true });

// Hỏi phòng: khách điền ngày và số khách, web ghép vào tin nhắn soạn sẵn, bấm nút là chép tin rồi mở Zalo.
const zalo = import(`/zalo.js${new URL(document.currentScript.src).search}`);
const askForm = () => document.querySelector('[data-hoi]');
const extrasOf = (ask) => [...ask.querySelectorAll('[name="them"]:checked')].map(({ value }) => value);
const DAY = 24 * 60 * 60 * 1000;
const shortDate = (value) => { const [, month, day] = value.split('-'); return `${Number(day)}/${Number(month)}`; };
let base = askForm()?.querySelector('[data-tin]').value ?? '';
let edited = false;
// Câu báo đã gửi. Có câu này thì khung để lại số ẩn đi, kể cả khi khung được thay mới.
let sent = '';

// Số đêm thứ Sáu, thứ Bảy trong chuyến. Chỉ có ngày đến thì xét một đêm đó.
const weekendNights = (from, nights) => Array.from({ length: Math.min(nights, 7) }, (_, i) => new Date(new Date(from).getTime() + i * DAY).getUTCDay()).filter((day) => day > 4).length;
function dayHint(from, nights) {
  if (!from) return '';
  return weekendNights(from, nights || 1)
    ? 'Đêm thứ Sáu, thứ Bảy thường kín phòng. Nếu đổi được, bạn đi từ Chủ nhật đến thứ Năm sẽ dễ có phòng hơn.'
    : 'Bạn đi giữa tuần, thường dễ có phòng hơn cuối tuần, trừ dịp lễ Tết.';
}

function compose() {
  const ask = askForm();
  if (!ask) return;
  const { loai, den, ve, khach, gio, phong, nganSach, nhom } = ask.elements;
  if (den.value) {
    const next = new Date(new Date(den.value).getTime() + DAY).toISOString().slice(0, 10);
    ve.min = next;
    if (ve.value && ve.value < next) ve.value = next;
  }
  const nights = den.value && ve.value ? Math.round((new Date(ve.value) - new Date(den.value)) / DAY) : 0;
  const facts = [
    den.value && `Ngày đến ${shortDate(den.value)}`,
    ve.value && `${den.value ? 'về' : 'Ngày về'} ${shortDate(ve.value)}`,
    khach.value && `${khach.value} khách`,
    phong?.value && `${phong.value} phòng`,
  ].filter(Boolean).join(', ');
  const [low, high] = [ask.dataset.gia, ask.dataset.giaDen].map((one) => one && (nights * one).toLocaleString('vi-VN'));
  const estimate = ask.querySelector('[data-tam-tinh]');
  if (estimate) estimate.textContent = nights && low
    ? `Tạm tính một phòng ${nights} đêm: ${high ? `từ ${low}đ đến ${high}đ` : `${low}đ`}` : '';
  ask.querySelector('[data-giua-tuan]').textContent = dayHint(den.value, nights);
  const toGroup = ask.querySelector('[data-di-doan]');
  if (toGroup) {
    const link = toGroup.querySelector('a');
    toGroup.hidden = !(khach.value >= Number(link.dataset.tu));
    link.search = new URLSearchParams({ den: den.value, ve: ve.value, khach: khach.value });
  }
  const extras = extrasOf(ask);
  // Khách đã tự sửa tin thì giữ nguyên chữ của khách.
  if (edited) return;
  const [first, ...rest] = base.split('\n');
  ask.querySelector('[data-tin]').value = [first, loai?.value && `Loại phòng: ${loai.value}.`, facts && `${facts.charAt(0).toUpperCase()}${facts.slice(1)}.`,
    gio.value && !base.includes(' tới nơi') && `Mình dự kiến tới lúc ${gio.value}:00.`,
    nhom?.value && `Đoàn: ${nhom.value.toLowerCase()}.`, nganSach?.value && `Giá mong muốn mỗi phòng một đêm: ${nganSach.value}.`,
    extras.length && `Cần thêm: ${extras.join(', ').toLowerCase()}.`, ...rest].filter(Boolean).join('\n');
}

function prepare(saved) {
  const ask = askForm();
  if (!ask) return;
  const now = new Date();
  ask.elements.den.min = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  for (const [name, value] of Object.entries(saved ?? {})) if (ask.elements[name]) ask.elements[name].value = value;
  // Chuyến mới có thể gợi ý Home khác, không có loại phòng đã chọn.
  if (ask.elements.loai?.selectedIndex === -1) ask.elements.loai.value = '';
  // Khung để lại số cần JavaScript mới gửi được, nên chỉ hiện khi tới đây.
  const leave = ask.querySelector('[data-de-so]');
  leave.hidden = sent;
  ask.querySelector('[data-de-so-xong]').hidden = !sent;
  if (sent) ask.querySelector('[data-de-so-xong]').textContent = sent;
  compose();
}

let saved = {};
document.addEventListener('input', (event) => {
  const ask = event.target.closest('[data-hoi]');
  if (!ask) return;
  if (event.target.matches('[data-tin]')) edited = true;
  else {
    const { loai, den, ve, khach, gio } = ask.elements;
    compose();
    // Giờ đến cũng là một phần của lịch, chuyen-di.js sẽ xếp lại lịch theo giờ này.
    if (event.target === gio && !edited) document.dispatchEvent(new CustomEvent('gio-den', { detail: { hour: gio.value } }));
    saved = { ...saved, so: ask.elements.so.value, ten: ask.elements.ten.value, loai: loai?.value ?? '', den: den.value, ve: ve.value, khach: khach.value, gio: gio.value };
  }
});
document.addEventListener('submit', async (event) => {
  const ask = event.target.closest('[data-hoi]');
  if (!ask) return;
  event.preventDefault();
  const { loai, den, ve, khach, gio, so, ten, web, dongY, phong, nganSach, nhom } = ask.elements;
  const button = ask.querySelector('[data-de-so] button');
  const problem = ask.querySelector('[data-de-so-loi]');
  problem.textContent = '';
  button.disabled = true;
  try {
    const response = await fetch('/api/hoi-phong', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: Number(ask.dataset.ma), phone: so.value, name: ten.value, arrive: den.value, leave: ve.value, guests: khach.value, hour: gio.value,
        type: loai?.value ?? '', extras: extrasOf(ask), rooms: phong?.value ?? '', budget: nganSach?.value ?? '', party: nhom?.value ?? '',
        message: ask.querySelector('[data-tin]').value, agree: dongY.checked, web: web.value,
      }),
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error);
    sent = `Đã nhận. Mình hỏi phòng rồi nhắn Zalo số ${so.value.trim()} cho bạn. Cần gấp thì bấm nút Zalo bên dưới.`;
    prepare(saved);
    ask.querySelector('[data-de-so-xong]').focus();
  } catch (error) {
    // Lỗi mạng thì trình duyệt báo bằng tiếng Anh, nên thay bằng câu dễ hiểu.
    problem.textContent = error instanceof TypeError || !error.message ? 'Chưa gửi được. Bạn thử lại hoặc bấm nút Zalo bên dưới nhé.' : error.message;
  } finally {
    button.disabled = false;
  }
});
document.addEventListener('click', async (event) => {
  if (event.target.closest('a[href^="https://zalo.me/"]')) {
    const { countInterest, sendToZalo } = await zalo;
    if (!event.target.closest('[data-gui]')) sendToZalo(event);
    countInterest('zalo', askForm()?.dataset.ma);
  }
  if (!event.target.closest('[data-gui]')) return;
  const ask = askForm();
  const { copy } = await zalo;
  const done = await copy(ask.querySelector('[data-tin]').value);
  ask.querySelector('[data-gui-xong]').textContent = done
    ? (matchMedia('(pointer: coarse)').matches
      ? 'Đã chép tin. Vào ô chat Zalo, giữ ngón tay rồi chọn Dán.' : 'Đã chép tin. Vào ô chat Zalo rồi dán vào.') : 'Chưa chép được. Hãy giữ vào tin nhắn ở trên để chép.';
});
// chuyen-di.js báo khi khách đổi chuyến: khung hỏi phòng có thể vừa được thay mới.
document.addEventListener('chuyen-doi', ({ detail }) => {
  const ask = askForm();
  edited = false;
  base = detail.message ?? ask?.querySelector('[data-tin]').value ?? '';
  saved = { ...saved, gio: detail.arrive };
  prepare(saved);
});
// Trang cho đoàn nhận ngày và số khách đã điền ở khung hỏi phòng thường.
if (askForm()?.matches('[data-doan]')) saved = Object.fromEntries(['den', 've', 'khach'].map((name) => [name, new URLSearchParams(location.search).get(name)]).filter(([, value]) => value));
prepare(saved);
if (document.querySelector('.chi-tiet') && askForm()) zalo.then(({ countInterest }) => countInterest('xem', askForm().dataset.ma));

for (const frame of document.querySelectorAll('[data-khung]')) {
  const link = frame.querySelector('[data-mo]');
  link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const map = document.createElement('iframe');
    map.src = link.href;
    map.title = link.dataset.mo;
    map.allow = 'fullscreen';
    const full = document.createElement('a');
    full.className = 'toan-man';
    full.href = link.href;
    full.target = '_blank';
    full.textContent = 'Mở bản đồ toàn màn hình';
    frame.classList.add('dang-mo');
    frame.replaceChildren(map);
    frame.after(full);
    map.focus();
  });
}

// Trang danh sách chỗ ở: gõ tên thì chỉ còn các chỗ khớp, khu nào có thì tự mở ra.
const stayList = document.querySelector('[data-cho-ds]');
if (stayList) {
  const plain = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  const input = stayList.querySelector('[data-cho-tim]');
  const areas = [...stayList.querySelectorAll('details')].map((box) => ({
    box, rows: [...box.querySelectorAll('li')].map((row) => ({ row, text: plain(row.textContent) })),
  }));
  const filter = () => {
    const words = plain(input.value).split(/\s+/).filter(Boolean);
    let count = 0;
    for (const { box, rows } of areas) {
      let found = 0;
      for (const { row, text } of rows) {
        row.hidden = !words.every((word) => text.includes(word));
        if (!row.hidden) found += 1;
      }
      box.hidden = !found;
      box.querySelector('summary span').textContent = `${found} chỗ`;
      box.open = words.length > 0;
      count += found;
    }
    stayList.querySelector('[data-cho-dem]').textContent = !words.length ? '' : count ? `Có ${count} chỗ.` : 'Không thấy chỗ nào tên như vậy. Thử gõ ngắn hơn.';
  };
  input.closest('label').hidden = false;
  input.addEventListener('input', filter);
  if (input.value) filter();
}
