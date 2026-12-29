// Bảng thông tin kéo được bằng tay trên điện thoại, có ba nấc: thấp, giữa, cao.
// Màn hình rộng thì bảng là một cột đứng yên và các hàm ở đây không đổi gì.

const { t } = await import(`/tieng.js${new URL(import.meta.url).search}`);

const PEEK = 118;
const narrow = matchMedia('(max-width: 45.99rem)');

export function dragSheet({ sheet, body, handle, onMove }) {
  let stop = 'thap';
  let top = 0;
  let drag = null;
  const height = () => sheet.offsetHeight;
  const tops = () => ({ cao: 0, giua: Math.max(0, height() - Math.round(innerHeight * 0.46)), thap: height() - PEEK });

  function place(value) {
    top = value;
    sheet.style.transform = `translateY(${value}px)`;
  }

  function go(next, { smooth = true } = {}) {
    stop = next;
    if (!narrow.matches) {
      sheet.style.transform = '';
      return onMove?.(0);
    }
    sheet.classList.toggle('bd-tha', smooth);
    sheet.dataset.nac = next;
    body.style.overflowY = next === 'cao' ? 'auto' : 'hidden';
    if (next !== 'cao') body.scrollTop = 0;
    handle.setAttribute('aria-expanded', String(next !== 'thap'));
    handle.setAttribute('aria-label', next === 'cao' ? t`Thu bảng thông tin xuống` : t`Kéo bảng thông tin lên`);
    place(tops()[next]);
    onMove?.(visible());
  }
  const visible = () => (narrow.matches ? height() - tops()[stop] : 0);

  function begin(x, y) {
    drag = { x, y, top, at: performance.now(), lastY: y, speed: 0, kind: null };
  }
  // Trả về true khi ngón tay đang kéo bảng, để trình duyệt không cuộn nội dung bên trong.
  function move(x, y) {
    if (!drag) return false;
    const dy = y - drag.y;
    if (!drag.kind) {
      if (Math.hypot(x - drag.x, dy) < 6) return false;
      const sideways = Math.abs(x - drag.x) > Math.abs(dy);
      const scrolling = stop === 'cao' && (dy < 0 || body.scrollTop > 0) && !drag.handle;
      drag.kind = sideways || scrolling ? 'khac' : 'keo';
      sheet.classList.remove('bd-tha');
    }
    if (drag.kind !== 'keo') return false;
    const now = performance.now();
    drag.speed = 0.6 * ((y - drag.lastY) / Math.max(1, now - drag.at)) + 0.4 * drag.speed;
    drag.lastY = y;
    drag.at = now;
    place(Math.min(tops().thap + 24, Math.max(0, drag.top + dy)));
    return true;
  }
  function end() {
    const done = drag;
    drag = null;
    if (done?.kind !== 'keo') return;
    const at = tops();
    const order = ['cao', 'giua', 'thap'];
    const speed = performance.now() - done.at > 80 ? 0 : done.speed;
    // Vuốt nhanh thì sang nấc kế theo hướng vuốt, thả chậm thì về nấc gần nhất.
    const next = Math.abs(speed) > 0.45
      ? (speed < 0 ? order.findLast((name) => at[name] < top) ?? 'cao' : order.find((name) => at[name] > top) ?? 'thap')
      : order.reduce((best, name) => (Math.abs(at[name] - top) < Math.abs(at[best] - top) ? name : best));
    go(next);
  }

  sheet.addEventListener('touchstart', (event) => {
    if (!narrow.matches || event.touches.length > 1) return;
    begin(event.touches[0].clientX, event.touches[0].clientY);
    drag.handle = handle.contains(event.target);
  }, { passive: true });
  sheet.addEventListener('touchmove', (event) => {
    if (move(event.touches[0].clientX, event.touches[0].clientY) && event.cancelable) event.preventDefault();
  }, { passive: false });
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
  handle.addEventListener('click', () => go({ thap: 'giua', giua: 'cao', cao: 'thap' }[stop]));
  // Dùng bàn phím tới một nút nằm khuất thì kéo bảng lên hết.
  body.addEventListener('focusin', ({ target }) => {
    if (stop !== 'cao' && target.matches(':focus-visible') && target.tagName !== 'H1') go('cao');
  });
  addEventListener('resize', () => go(stop, { smooth: false }));
  go('thap', { smooth: false });
  return { go, visible, stop: () => stop };
}
