// Bộ ảnh của một chỗ ở: lưới ảnh nhỏ, bấm vào thì xem từng ảnh lớn và vuốt qua lại.
// Ảnh nhỏ chỉ tải khi cuộn tới, ảnh lớn chỉ tải ảnh đang xem và hai ảnh bên cạnh.
const { t } = await import(`/tieng.js${new URL(import.meta.url).search}`);

const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const button = (className, label, onclick, text = '') => {
  const node = make('button', { type: 'button', className, textContent: text });
  if (!text) node.setAttribute('aria-label', label);
  node.addEventListener('click', onclick);
  return node;
};

let dialog = null;
// Mở bộ ảnh thì thêm một bước vào lịch sử, để nút quay lại của điện thoại đóng bộ ảnh trước, rồi mới tới thẻ.
let inHistory = false;
// Gọi khi khách quay lại một bước. Trả về true nếu bước đó là của bộ ảnh.
export function leftGallery() {
  if (!inHistory) return false;
  inHistory = false;
  dialog?.close();
  return true;
}

// photos: [{ file, small, width, height }]. start: ảnh mở đầu tiên, bỏ trống thì mở lưới.
export function openGallery({ title, photos, start = null }) {
  const count = make('p', { className: 'ba-dem' });
  const grid = make('ul', { className: 'ba-luoi' });
  const strip = make('ul', { className: 'ba-lon', tabIndex: 0 });
  strip.setAttribute('aria-label', t`Ảnh lớn của ${title}`);
  const pictures = photos.map(({ small }, i) => make('img', { alt: t`${title}, ảnh ${i + 1} trên ${photos.length}`, loading: 'lazy', decoding: 'async', src: `/anh/${small}` }));
  strip.append(...pictures.map((picture) => make('li', {}, picture)));
  let at = 0;

  const sharpen = (i) => {
    const picture = pictures[i];
    if (!picture || picture.dataset.net) return;
    picture.dataset.net = '1';
    const large = Object.assign(new Image(), { src: `/anh/${photos[i].file}` });
    large.decode().then(() => { picture.src = large.src; }, () => {});
  };
  const show = (i) => {
    at = i;
    count.textContent = `${i + 1} / ${photos.length}`;
    for (const near of [i, i + 1, i - 1]) sharpen(near);
  };
  const move = (i, behavior = 'instant') => strip.scrollTo({ left: Math.max(0, Math.min(photos.length - 1, i)) * strip.clientWidth, behavior });
  const all = button('ba-chu', t`Tất cả ảnh`, () => showGrid(), t`Tất cả ảnh`);
  const [previous, next] = [['ba-lui', t`Ảnh trước`, -1], ['ba-toi', t`Ảnh sau`, 1]].map(([className, label, step]) => button(`ba-nut ${className}`, label, () => move(at + step)));
  const showGrid = () => {
    for (const node of [strip, all, previous, next]) node.hidden = true;
    grid.hidden = false;
    count.textContent = t`${photos.length} ảnh`;
    grid.children[at].firstChild.focus();
  };
  const showLarge = (i) => {
    for (const node of [strip, all, previous, next]) node.hidden = false;
    grid.hidden = true;
    move(i);
    show(i);
    strip.focus();
  };
  strip.addEventListener('scroll', () => {
    const i = Math.round(strip.scrollLeft / (strip.clientWidth || 1));
    if (!strip.hidden && i !== at) show(i);
  }, { passive: true });
  grid.append(...photos.map(({ small }, i) => {
    const open = button('', t`Xem ảnh ${i + 1}`, () => showLarge(i));
    open.append(make('img', { src: `/anh/${small}`, alt: '', loading: 'lazy', decoding: 'async', width: 320, height: 240 }));
    return make('li', {}, open);
  }));

  const box = make('dialog', { className: 'ba' },
    make('div', { className: 'ba-dau' }, make('div', {}, make('h2', { textContent: title }), count), all, button('ba-dong', t`Đóng ảnh`, () => box.close())),
    grid, strip, previous, next);
  box.setAttribute('aria-label', t`Ảnh ${title}`);
  box.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step || strip.hidden) return;
    event.preventDefault();
    move(at + step);
  });
  box.addEventListener('close', () => {
    box.remove();
    dialog = null;
    if (inHistory) history.back();
  });
  dialog = box;
  document.body.append(box);
  history.pushState(history.state, '');
  inHistory = true;
  box.showModal();
  if (start === null) showGrid();
  else showLarge(start);
}
