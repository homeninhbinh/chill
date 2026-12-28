// Trang bản đồ kín màn hình: phòng của web, điểm du lịch và các chỗ ở khác.
// Chỗ ở có `radius` lớn hơn 0 là chưa chắc vị trí: chấm chỉ gần đúng, chỗ thật nằm trong vòng tròn.

const VERSION = new URL(import.meta.url).search;
const [{ pin, ring }, { CHAT_LINK, copy, countInterest, sendToZalo }, { dragSheet }, { leftGallery, openGallery }, { english, local, locale, t, tr }, {
  BLUE, boundsOf, collection, feature, lngLat, look, openMap, reducedMotion, reliefButton, sayFailed, settled, showArea, small, stackLevels, tidy,
}] = await Promise.all(['/ghim.js', '/zalo.js', '/bang-keo.js', '/bo-anh.js', '/tieng.js', '/nen-ban-do.js'].map((path) => import(path + VERSION)));

const data = JSON.parse(document.getElementById('du-lieu').textContent);
const box = document.getElementById('ban-do');
const status = document.getElementById('bd-bao');
const search = document.querySelector('[data-tim]');
const results = document.querySelector('[data-kq]');
const clearButton = document.querySelector('[data-xoa]');
const header = document.querySelector('.bd-tren');
const cards = [...document.querySelectorAll('[data-the]')];
const card = (key) => cards.find((node) => node.dataset.the === key);
const sheet = dragSheet({
  sheet: document.querySelector('[data-tam]'), body: document.querySelector('.bd-trong'), handle: document.querySelector('[data-tay]'),
  // Nút nổi và dòng ghi nguồn luôn nằm ngay trên mép bảng. Bảng kéo cao thì chúng nằm khuất phía sau.
  onMove: (visible) => document.documentElement.style.setProperty('--bang', `${Math.min(visible, innerHeight * 0.46)}px`),
});

let map = null;
let stays = [];
let selected = { kind: 'tat-ca' };
// Danh sách và khung bản đồ khách đang xem trước khi mở một thẻ, để đóng thẻ thì về đúng chỗ cũ.
let left = null;
let restoring = false;
const scroller = document.querySelector('.bd-trong');
// Đường dẫn mở lại đúng thẻ đang xem.
const addressOf = ({ kind, item }) => location.pathname + (kind === 'cho' ? `?cho=${item.ma}` : kind === 'phong' ? `?phong=${item.id}` : '');
const filter = { gan: '', loai: '', gia: '', luu: false };
const NEAR_KM = 3;
const PAGE = 20;
let shown = PAGE;
let listed = '';
const stayPins = new Map();
const sightPins = new Map();
const roomPins = new Map();
const START = boundsOf([...data.sights.filter(({ far }) => !far), ...data.rooms.map((room) => room.place)].map(lngLat));
function arrange() {
  const pins = [...roomPins.values(), ...stayPins.values(), ...sightPins.values()];
  tidy(document.querySelector('.bd-khung'), pins);
  // Giữ chỗ cho cả hình tròn và nhãn, để tên xã, tên làng không viết đè lên.
  const { left: x, top: y } = map.getContainer().getBoundingClientRect();
  const kept = pins.filter(({ node }) => node.offsetParent).flatMap(({ node }) => {
    const circle = node.querySelector('.ghim-tron').getBoundingClientRect();
    const spots = [[(circle.left + circle.right) / 2, (circle.top + circle.bottom) / 2]];
    const label = !node.classList.contains('ghim-gon') && node.querySelector('.ghim-chu').getBoundingClientRect();
    if (label) for (let i = 1; i < 6; i += 2) spots.push([label.left + (label.width * i) / 6, (label.top + label.bottom) / 2]);
    return spots.map(([left, top]) => feature('Point', lngLat(map.unproject([left - x, top - y]))));
  });
  map.getSource('giu_cho').setData(collection(kept));
}
const empty = () => ({ type: 'geojson', data: collection([]) });
// Phần bản đồ đang bị ô tìm kiếm và bảng thông tin che.
const covered = () => (small ? { top: header.offsetHeight, bottom: Math.min(sheet.visible(), innerHeight * 0.46) } : {});
const bySight = new Map(data.sights.map((sight) => [sight.id, sight]));
// Khoảng cách theo đường thẳng, đủ để xếp thứ tự. Số phút chạy xe thật hiện khi mở từng chỗ.
const kmBetween = (a, b) => Math.hypot((a.lat - b.lat) * 111.32, (a.lng - b.lng) * 111.32 * Math.cos(a.lat * Math.PI / 180));
const shortKm = (value) => (value < 0.1 ? t`dưới 100 m` : value < 1 ? `${Math.round(value * 10) * 100} m` : `${value.toLocaleString(locale, { maximumFractionDigits: 1 })} km`);
const closest = (place) => data.sights.reduce((best, sight) => (kmBetween(place, sight) < kmBetween(place, best) ? sight : best)).name;

// Chỗ đã lưu chỉ nằm trong máy của khách.
const SAVED = 'da-luu';
const saved = new Set((() => { try { return JSON.parse(localStorage.getItem(SAVED)) ?? []; } catch { return []; } })());
const saveOnly = document.querySelector('[data-chi-luu]');
function showSaved() {
  saveOnly.hidden = !saved.size && !filter.luu;
  saveOnly.textContent = saved.size ? t`Đã lưu ${saved.size}` : t`Đã lưu`;
  const on = saved.has(selected.item?.ma);
  for (const button of document.querySelectorAll('[data-luu]')) {
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? t`Bỏ lưu chỗ này` : t`Lưu chỗ này`);
  }
}
function toggleSaved() {
  const { ma } = selected.item;
  if (!saved.delete(ma)) saved.add(ma);
  try { localStorage.setItem(SAVED, JSON.stringify([...saved])); } catch { /* Trình duyệt chặn lưu thì vẫn nhớ tới khi đóng trang. */ }
  showSaved();
  if (filter.luu) applyFilter();
}

const homeName = ({ ma }) => `Home ${String(ma).padStart(3, '0')}`;
const stayKind = ({ loai, khu }) => `${tr(loai) || t`Chỗ ở`} · ${khu}`;
const money = (value) => t`${value.toLocaleString(locale)}đ`;
// Giá của các nơi sang (có placeId) là giá thấp nhất trên Google Maps, nên ghi "từ". Giá tham khảo khác ghi "khoảng".
const priceWord = ({ giaDen, nguonGia, placeId }) => (giaDen || placeId ? t`từ ` : nguonGia ? t`khoảng ` : '');
const stayPrice = (stay) => {
  if (!stay.gia) return t`Hỏi giá qua Zalo`;
  const text = t`${priceWord(stay)}${money(stay.gia)}${stay.giaDen ? t` đến ${money(stay.giaDen)}` : ''} một đêm`;
  return text[0].toUpperCase() + text.slice(1);
};
// Tên dài thì cắt bớt trên bản đồ, bấm vào vẫn thấy đủ.
const shortName = (name) => (name.length > 32 ? `${name.slice(0, 31).replace(/\s+\S*$/, '').replace(/[^\p{L}\p{N}]+(\p{L})?$/u, '')}…` : name);
const shortPrice = (stay) => (stay.giaDen ? `${stay.gia.toLocaleString(locale)} - ${money(stay.giaDen)}` : `${priceWord(stay)}${money(stay.gia)}`);

const ROUND = { 'line-cap': 'round', 'line-join': 'round' };
const lines = [
  { id: 'duong-phu', source: 'duong_di', type: 'line', filter: ['!', ['get', 'chinh']], layout: ROUND, paint: { 'line-color': '#7fa6de', 'line-width': 4, 'line-opacity': 0.75 } },
  { id: 'duong-chinh-vien', source: 'duong_di', type: 'line', filter: ['get', 'chinh'], layout: ROUND, paint: { 'line-color': '#ffffff', 'line-width': 10 } },
  { id: 'duong-chinh', source: 'duong_di', type: 'line', filter: ['get', 'chinh'], layout: ROUND, paint: { 'line-color': BLUE, 'line-width': 6 } },
];
const dots = [
  { id: 'cho-o', source: 'cho_o', type: 'circle', paint: {
    'circle-color': '#b4512f', 'circle-stroke-color': '#ffffff',
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 3.5, 12, 5, 15, 7],
    'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9, 1.5, 13, 2],
  } },
  // Lớp trong suốt giữ chỗ cho ghim, để tên đường và tên làng không viết đè lên.
  { id: 'diem-giu', type: 'symbol', source: 'giu_cho', layout: { 'text-field': '●', 'text-font': ['Be Vietnam Pro'], 'text-allow-overlap': true, 'text-padding': 0, 'text-size': 44 }, paint: { 'text-opacity': 0 } },
];

// Đường xe máy từ chỗ ở tới từng điểm du lịch. `key` là phong=… hoặc cho=….
const roads = new Map();
async function loadRoads(key) {
  if (!roads.has(key)) {
    const response = await fetch(local(`/api/duong-di?${key}`)).catch(() => null);
    if (!response?.ok) return null;
    roads.set(key, await response.json());
  }
  return roads.get(key);
}

const kmText = ({ km }) => `${km.toLocaleString(locale, { maximumFractionDigits: 1 })} km`;
function drawRoads(legs, chosen) {
  map?.getSource('duong_di').setData(collection(legs
    .map((leg) => feature('LineString', leg.line, { chinh: leg.id === chosen }))));
  for (const [id, item] of sightPins) {
    const leg = legs.find((one) => one.id === id);
    item.setDistance(leg ? t`${kmText(leg)} · ${leg.minutes} phút` : null);
    item.node.classList.toggle('ghim-chon', id === chosen);
    item.rank = id === chosen ? 15 : leg ? 10 - leg.minutes / 100 : 1;
    item.marker.getElement().style.zIndex = Math.round(item.rank);
  }
  if (map) arrange();
}

async function showRides(node, key, place) {
  const wanted = selected;
  const list = node.querySelector('[data-km]');
  list.replaceChildren();
  const legs = await loadRoads(key);
  if (selected !== wanted) return;
  if (!legs?.length) {
    bring(lngLat(place), 13);
    list.append(Object.assign(document.createElement('li'), { textContent: t`Chưa xem được đường đi lúc này.` }));
    return;
  }
  const choose = (id) => {
    drawRoads(legs, id);
    for (const button of list.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.toi === id));
    if (!map) return;
    if (sheet.stop() === 'cao') sheet.go('giua');
    // Chừa thêm phía dưới cho nhãn số km của ghim, để bảng thông tin không che mất.
    const { top = 0, bottom = 0 } = covered();
    look(map, boundsOf([...ring(place).map(lngLat), ...legs.find((leg) => leg.id === id).line]), { padding: { top, bottom: bottom + 36 }, maxZoom: 15 });
  };
  list.append(...legs.map((leg) => {
    const button = Object.assign(document.createElement('button'), { type: 'button' });
    button.dataset.toi = leg.id;
    const name = Object.assign(document.createElement('span'), { textContent: data.sights.find(({ id }) => id === leg.id).name });
    const far = Object.assign(document.createElement('b'), { textContent: kmText(leg) });
    far.append(Object.assign(document.createElement('small'), { textContent: t` · ${leg.minutes} phút` }));
    button.append(name, far);
    button.addEventListener('click', () => choose(leg.id));
    const row = document.createElement('li');
    row.append(button);
    return row;
  }));
  // Mở ra là thấy ngay đường tới điểm gần nhất.
  choose(legs[0].id);
}

// Chỉ dời bản đồ khi chỗ vừa chọn đang khuất hoặc sát mép, giống thói quen dùng bản đồ thường ngày.
function bring(point, zoom = 0) {
  if (!map) return;
  const { top = 0, bottom = 0 } = covered();
  const { x, y } = map.project(point);
  const { clientWidth, clientHeight } = map.getContainer();
  const seen = x > 50 && x < clientWidth - 50 && y > top + 60 && y < clientHeight - bottom - 60;
  if (seen && map.getZoom() >= zoom) return;
  map[reducedMotion ? 'jumpTo' : 'easeTo']({
    center: point, zoom: Math.max(map.getZoom(), zoom), offset: [0, (top - bottom) / 2], duration: 500,
  });
}

const placeOf = ({ kind, item }) => (kind === 'phong' ? item.place : item);

// Ảnh của chỗ ở chỉ tải khi khách mở thẻ. Thẻ có vài ảnh đầu, đủ cả bộ thì nằm trong bo-anh.js.
const STRIP = 6;
async function showPhotos(stay) {
  const wanted = selected;
  const list = document.querySelector('[data-cho-anh]');
  const note = document.querySelector('[data-cho-ghi]');
  const more = document.querySelector('[data-xem-anh]');
  more.hidden = true;
  list.replaceChildren();
  note.textContent = t`${stay.nguonGia ? t`Giá tham khảo theo ${stay.nguonGia}, có thể khác theo ngày. ` : ''}${stay.soPhong ? t`Số phòng theo ${stay.nguonPhong}. ` : ''}${stay.radius ? t`Vị trí chưa chắc chắn, chỗ này nằm đâu đó trong vòng tròn. ` : ''}Ảnh tham khảo. Nhắn Zalo để xin ảnh phòng bạn định ở và hỏi đường vào.`;
  const response = await fetch(`/api/cho-o/${stay.ma}/anh`).catch(() => null);
  const photos = response?.ok ? await response.json() : [];
  if (selected !== wanted) return;
  list.hidden = !photos.length;
  list.scrollLeft = 0;
  more.hidden = photos.length <= STRIP;
  more.textContent = t`Xem cả ${photos.length} ảnh`;
  more.onclick = () => openGallery({ title: stay.ten, photos });
  list.append(...photos.slice(0, STRIP).map(({ file, small, width, smallWidth }, i) => {
    const picture = Object.assign(document.createElement('img'), {
      loading: 'lazy', sizes: '17rem', srcset: `/anh/${small} ${smallWidth}w, /anh/${file} ${width}w`, src: `/anh/${small}`,
      alt: t`${stay.ten}, ảnh ${i + 1} trên ${photos.length}`, width: 320, height: 240,
    });
    const link = Object.assign(document.createElement('a'), { href: `/anh/${file}`, target: '_blank', rel: 'noopener' });
    link.addEventListener('click', (event) => {
      event.preventDefault();
      openGallery({ title: stay.ten, photos, start: i });
    });
    link.append(picture);
    const row = document.createElement('li');
    row.append(link);
    return row;
  }));
}

// Nhớ vài nhà vừa xem trong máy của khách, để gợi ý ở ô tìm.
const SEEN = 'da-xem';
const seen = (() => { try { return JSON.parse(localStorage.getItem(SEEN)) ?? []; } catch { return []; } })();
function rememberSeen(ma) {
  seen.splice(0, seen.length, ...[ma, ...seen.filter((other) => other !== ma)].slice(0, 5));
  try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch { /* Trình duyệt chặn lưu thì chỉ nhớ tới khi đóng trang. */ }
}

function goBackTo({ stop, scroll, view }) {
  sheet.go(stop);
  scroller.scrollTop = scroll;
  if (!map || !view) return;
  // Danh sách vẫn còn nguyên, nên khi bản đồ về khung cũ thì không xếp lại.
  restoring = true;
  map.jumpTo(view);
  restoring = false;
}

async function share() {
  const { kind, item } = selected;
  const path = kind === 'cho' ? local(`/cho-o/${item.ma}`) : card(`${kind}:${item.id}`).querySelector(kind === 'phong' ? 'a[href*="/phong/"]' : 'a[href*="/di-choi/"]').getAttribute('href');
  const url = new URL(path, location.origin).href;
  const title = kind === 'cho' ? item.ten : item.name;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    await navigator.share({ title, url }).catch(() => {});
    return;
  }
  say(await copy(url) ? t`Đã chép đường dẫn, bạn dán để gửi đi.` : t`Đường dẫn: ${url}`);
}

function select(next, { focus = true, remember = true, zoom = 0, back = false } = {}) {
  const before = selected;
  if (before.kind === 'tat-ca' && next.kind !== 'tat-ca') {
    left = { stop: sheet.stop(), scroll: scroller.scrollTop, view: map && { center: lngLat(map.getCenter()), zoom: map.getZoom(), bearing: map.getBearing?.() ?? 0, pitch: map.getPitch?.() ?? 0 } };
  }
  selected = next;
  const { kind, item } = next;
  const node = card(kind === 'phong' ? `phong:${item.id}` : kind === 'diem' ? `diem:${item.id}` : kind);
  for (const other of cards) other.hidden = other !== node;
  if (kind !== 'tat-ca' || !back) {
    sheet.go(kind === 'tat-ca' ? 'thap' : 'giua');
    scroller.scrollTop = 0;
  }
  if (kind === 'cho') {
    node.querySelector('[data-cho-ten]').textContent = item.ten;
    node.querySelector('[data-cho-gia]').textContent = stayPrice(item);
    node.querySelector('[data-cho-khu]').textContent = `${stayKind(item)}${item.soPhong ? t` · ${item.soPhong} phòng` : ''} · ${homeName(item)}${item.radius && !item.placeId ? t` · vị trí gần đúng` : ''}`;
    node.querySelector('details').open = false;
    // Biết mã địa điểm thì mở đúng nơi đó trên Google Maps. Chưa chắc vị trí thì tìm theo tên, để khách khỏi đi nhầm.
    const target = item.placeId || item.radius ? t`${item.ten}, Ninh Bình` : `${item.lat},${item.lng}`;
    node.querySelector('[data-chi-duong]').href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(target)}${item.placeId ? `&destination_place_id=${item.placeId}` : ''}`;
    showPhotos(item);
    // Máy chủ tự đổi sang đường dẫn có tên chỗ ở.
    const page = local(`/cho-o/${item.ma}`);
    const form = node.querySelector('[data-hoi-cho]');
    if (form) form.href = `${page}#hoi-phong`;
    node.querySelector('[data-xem-cho]').href = page;
    const ask = node.querySelector('[data-tin]');
    if (ask) ask.dataset.tin = t`Chào bạn, mình muốn hỏi ${item.ten} (${homeName(item)}). ${item.gia && !item.nguonGia ? t`Còn phòng trống không ạ?` : t`Còn phòng trống không và giá bao nhiêu ạ?`}`;
  }
  showSaved();
  if ((kind === 'cho' || kind === 'phong') && before.item !== item) { countInterest('xem', item.ma); rememberSeen(item.ma); }
  if (kind === 'tat-ca' && !back) fillList();
  if (focus) node.querySelector('[tabindex="-1"]').focus({ preventScroll: true });
  // Nút quay lại của điện thoại sẽ đóng thẻ đang xem thay vì rời trang.
  if (remember && kind !== 'tat-ca') history[before.kind === 'tat-ca' ? 'pushState' : 'replaceState']({ the: true }, '', addressOf(next));
  if (kind === 'tat-ca' && location.search) history.replaceState(history.state, '', location.pathname);
  drawSelection();
  if (kind === 'tat-ca' && back && left) goBackTo(left);
  if (kind === 'phong') showRides(node, `phong=${item.id}`, item.place);
  if (kind === 'cho') showRides(node, `cho=${item.ma}`, item);
  if (kind === 'diem') bring(lngLat(placeOf(next)), zoom);
}

// Chạm nhanh hai lần thì chỉ lùi một lần, để khách không bị đưa ra khỏi web.
let closing = false;
function close() {
  if (closing || selected.kind === 'tat-ca') return;
  if (history.state?.the) { closing = true; history.back(); }
  else select({ kind: 'tat-ca' }, { focus: false, back: Boolean(left?.view) });
}

function drawSelection() {
  if (!map) return;
  const { kind, item } = selected;
  const home = kind === 'phong' || kind === 'cho';
  drawStays();
  drawRoads([], kind === 'diem' ? item.id : null);
  showArea(map, home ? placeOf(selected) : null);
  // Đang xem một chỗ ở thì các chỗ khác mờ đi, để thấy rõ đường tới điểm chơi.
  map.setPaintProperty('cho-o', 'circle-opacity', home ? 0.25 : 1);
  map.setPaintProperty('cho-o', 'circle-stroke-opacity', home ? 0.25 : 1);
  for (const [id, pinned] of roomPins) {
    const chosen = kind === 'phong' && item.id === id;
    pinned.marker.getElement().hidden = !chosen && !roomFits(data.rooms.find((room) => room.id === id));
    pinned.node.classList.toggle('ghim-chon', chosen);
    pinned.node.classList.toggle('ghim-an', home && !chosen);
    pinned.rank = chosen ? 20 : home ? 0 : 15;
    pinned.marker.getElement().style.zIndex = pinned.rank;
  }
  arrange();
}

const inBand = (gia) => {
  if (!filter.gia) return true;
  const [low, high] = filter.gia.split('-').map(Number);
  return Boolean(gia) && gia >= low && (!high || gia < high);
};
const isNear = (place) => !filter.gan || kmBetween(place, bySight.get(filter.gan)) <= NEAR_KM;
const stayFits = (stay) => (!filter.loai || stay.loai === filter.loai) && inBand(stay.gia) && (!filter.luu || saved.has(stay.ma)) && isNear(stay);
// Phòng của web đều là homestay.
const roomFits = (room) => (!filter.loai || filter.loai === 'Homestay') && inBand(room.gia) && (!filter.luu || saved.has(room.ma)) && isNear(room.place);
const fitting = () => [
  ...data.rooms.filter(roomFits).map((item) => ({ kind: 'phong', item, place: item.place })),
  ...stays.filter(stayFits).map((item) => ({ kind: 'cho', item, place: item })),
];

// Các chỗ nằm trong phần bản đồ khách đang nhìn thấy, chỗ có giá đứng trước, rồi tới chỗ được quan tâm.
function inView() {
  const all = fitting();
  const center = filter.gan && bySight.get(filter.gan);
  if (center) return all.sort((a, b) => kmBetween(a.place, center) - kmBetween(b.place, center));
  const order = ({ kind, item }) => (kind === 'phong' || item.doiTac ? 0 : item.gia ? 1 : 2);
  const { top = 0, bottom = 0 } = covered();
  const seen = !map || filter.luu ? all : all.filter(({ place }) => {
    const { x, y } = map.project(lngLat(place));
    const { clientWidth, clientHeight } = map.getContainer();
    return x > 0 && x < clientWidth && y > top && y < clientHeight - bottom;
  });
  return seen.sort((a, b) => order(a) - order(b) || rankOf(a.item) - rankOf(b.item));
}

function pointAt({ kind, item }, on) {
  if (!map || selected.kind !== 'tat-ca') return;
  if (kind === 'phong') return roomPins.get(item.id)?.node.classList.toggle('ghim-chon', on);
  pointed = on ? item : null;
  drawStays();
  arrange();
}

function row({ kind, item, place }) {
  const node = document.createElement('li');
  const button = Object.assign(document.createElement('button'), { type: 'button' });
  const photo = kind === 'phong' ? item.photo : item.bia;
  if (photo) button.append(Object.assign(document.createElement('img'), { src: `/anh/${photo}`, alt: '', width: 112, height: 84, loading: 'lazy' }));
  const text = document.createElement('span');
  const center = filter.gan && bySight.get(filter.gan);
  const where = center ? t`cách ${shortKm(kmBetween(place, center))}` : t`gần ${closest(place)}`;
  text.append(
    Object.assign(document.createElement('b'), { textContent: kind === 'phong' ? item.name : item.ten }),
    Object.assign(document.createElement('small'), { textContent: `${kind === 'phong' ? 'Homestay' : tr(item.loai) || t`Chỗ ở`} · ${where}` }),
  );
  const price = kind === 'phong' ? item.price : item.gia && shortPrice(item);
  if (price) text.append(Object.assign(document.createElement('span'), { className: 'bd-gia', textContent: price }));
  button.append(text);
  button.addEventListener('click', () => select({ kind, item }, { zoom: 14 }));
  // Rê chuột hoặc dùng bàn phím tới nhà nào thì nhà đó nổi lên trên bản đồ.
  const point = (on) => () => pointAt({ kind, item }, on);
  button.addEventListener('pointerenter', ({ pointerType }) => { if (pointerType === 'mouse') pointAt({ kind, item }, true); });
  button.addEventListener('pointerleave', point(false));
  button.addEventListener('focus', () => { if (button.matches(':focus-visible')) pointAt({ kind, item }, true); });
  button.addEventListener('blur', point(false));
  node.append(button);
  return node;
}

function fillList({ more = false } = {}) {
  if (!stays.length && !map) return;
  const found = inView();
  const key = `:${found.map(({ kind, item }) => `${kind}${item.ma}`).join()}`;
  if (key === listed && !more) return;
  shown = more ? shown + PAGE : PAGE;
  listed = key;
  const near = filter.gan && bySight.get(filter.gan).name;
  document.querySelector('[data-dem-cho]').textContent = found.length
    ? t`${found.length} chỗ ở${near ? t` gần ${near}` : filter.luu ? t` đã lưu` : t` trong khung này`}` : t`Chưa thấy chỗ ở phù hợp`;
  document.querySelector('[data-dem-ta]').textContent = !found.length ? t`Thử kéo bản đồ sang khu khác hoặc bỏ bớt lọc`
    : near ? t`Trong ${NEAR_KM} km, tính theo đường thẳng` : small ? (document.querySelector('.bd-giup') ? '' : t`Kéo lên để xem danh sách`) : t`Kéo bản đồ để đổi khu`;
  document.querySelector('[data-ds]').replaceChildren(...found.slice(0, shown).map(row));
  document.querySelector('[data-them]').hidden = found.length <= shown;
}

// Trên ghim chật chỗ nên viết gọn: khoảng 570k, 1,1tr - 2,5tr.
const millions = (value) => (value / 1_000_000).toFixed(1).replace('.0', '');
const tight = (value) => (value < 1_000_000 ? `${Math.round(value / 1000)}k` : english ? `${millions(value)}M` : `${millions(value).replace('.', ',')}tr`);
const pinPrice = (stay) => (stay.giaDen ? `${tight(stay.gia)} - ${tight(stay.giaDen)}` : priceWord(stay) + tight(stay.gia));

// Giống Google Maps: nhìn xa thì chỉ chỗ được khách quan tâm nhất có ghim ảnh và tên, chỗ khác là chấm nhỏ hoặc chưa hiện.
// Phóng gần thì rộng chỗ hơn, nên các chỗ còn lại tự hiện dần. `hang` càng nhỏ càng được quan tâm.
const ALL_FROM = 15.5;
const TOP = 18;
const rankOf = ({ hang }) => hang ?? Infinity;
const crowded = (spot, others, x, y) => others.some((other) => Math.abs(other.x - spot.x) < x && Math.abs(other.y - spot.y) < y);
function pickStays(list, zoom) {
  const scale = (512 * 2 ** zoom) / 360;
  const spotOf = ({ lat, lng }) => ({ x: lng * scale, y: (lat * scale) / Math.cos(lat * Math.PI / 180) });
  const fixed = [...data.sights, ...data.rooms.filter(roomFits).map(({ place }) => place)].map(spotOf);
  const close = zoom >= ALL_FROM;
  const pinned = [];
  const small = [];
  const rest = [];
  for (const stay of [...list].sort((a, b) => rankOf(a) - rankOf(b))) {
    const spot = spotOf(stay);
    // Chỗ nổi bật nhất được nằm sát ghim điểm chơi hơn.
    const gap = rankOf(stay) <= TOP ? 24 : 32;
    if (crowded(spot, fixed, gap, gap) || crowded(spot, pinned, close ? 40 : 104, close ? 36 : 46)) rest.push({ stay, ...spot });
    else pinned.push({ stay, ...spot });
  }
  for (const one of rest) {
    if (close || !(crowded(one, fixed, 23, 23) || crowded(one, pinned, 26, 26) || crowded(one, small, 15, 15))) small.push(one);
  }
  return { pinned: pinned.map(({ stay }) => stay), small: small.map(({ stay }) => stay) };
}

let Marker = null;
let drawnLevel = null;
// Nhà mà khách đang rê chuột tới trong danh sách.
let pointed = null;
const levelOf = () => Math.floor(map.getZoom() * 2 + 0.01) / 2;
function drawStays() {
  if (!map || !Marker) return;
  const { kind, item } = selected;
  const list = stays.filter(stayFits);
  drawnLevel = levelOf();
  // Đang xem một chỗ thì chỉ chỗ đó có ghim, các chỗ khác là chấm mờ.
  const { pinned, small } = kind === 'phong' || kind === 'cho'
    ? { pinned: kind === 'cho' ? [item] : [], small: list.filter((stay) => stay !== item) } : pickStays(list, drawnLevel);
  if (kind !== 'tat-ca') pointed = null;
  if (pointed && !pinned.includes(pointed)) pinned.push(pointed);
  map.getSource('cho_o').setData(collection(small.map((stay) => feature('Point', lngLat(stay), { ma: stay.ma }))));
  const wanted = new Set(pinned);
  for (const [stay, { marker }] of stayPins) if (!wanted.has(stay)) { marker.remove(); stayPins.delete(stay); }
  for (const stay of wanted) {
    let one = stayPins.get(stay);
    if (!one) {
      one = pin({ name: shortName(stay.ten), label: stay.gia && pinPrice(stay), photo: stay.bia, className: 'ghim-nha' });
      one.node.addEventListener('click', (event) => { event.stopPropagation(); select({ kind: 'cho', item: stay }); });
      one.marker = new Marker({ element: one.node, anchor: 'center', opacityWhenCovered: '1' }).setLngLat(lngLat(stay)).addTo(map);
      stayPins.set(stay, one);
    }
    const chosen = stay === (kind === 'cho' ? item : pointed);
    one.node.classList.toggle('ghim-chon', chosen);
    one.rank = chosen ? 20 : 1 - Math.min(rankOf(stay), 999) / 1000;
    one.marker.getElement().style.zIndex = chosen ? 20 : 0;
  }
}

function applyFilter() {
  for (const input of document.querySelectorAll('[data-loc]')) {
    input.value = filter[input.dataset.loc];
    input.classList.toggle('bd-dang-loc', Boolean(input.value));
  }
  saveOnly.setAttribute('aria-pressed', String(filter.luu));
  drawStays();
  if (selected.kind !== 'tat-ca') select({ kind: 'tat-ca' }, { focus: false, remember: false });
  else drawSelection();
  fillList();
  showSaved();
}

function showNear(id) {
  filter.gan = id;
  applyFilter();
  if (!id) return;
  sheet.go('giua');
  if (map) look(map, boundsOf(ring({ ...bySight.get(id), radius: NEAR_KM * 700 }).map(lngLat)), { padding: covered(), maxZoom: 14 });
}

// Tìm trong điểm du lịch, phòng của web, và các chỗ ở theo tên, loại, khu hoặc mã như "Home 001".
const searchable = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const suggestions = () => [
  ...seen.map((ma) => {
    const room = data.rooms.find((one) => one.ma === ma);
    const stay = stays.find((one) => one.ma === ma);
    return room ? { kind: 'phong', item: room, name: room.name, note: t`Vừa xem` } : stay && { kind: 'cho', item: stay, name: stay.ten, note: t`Vừa xem` };
  }).filter(Boolean).slice(0, 3),
  ...data.sights.slice(0, 5).map((item) => ({ kind: 'diem', item, name: item.name, note: t`Chỗ chơi` })),
];

function find({ suggest = false } = {}) {
  const words = searchable(search.value).split(/\s+/).filter(Boolean);
  clearButton.hidden = !search.value;
  results.hidden = !words.length && !suggest;
  if (results.hidden) return;
  const code = /^(?:ma|home)?\s*0*(\d+)$/.exec(searchable(search.value).trim())?.[1];
  const wanted = (item, text) => String(item.ma) === code || has(text);
  const has = (text) => words.every((word) => searchable(text).includes(word));
  const found = !words.length ? suggestions() : [
    ...data.sights.filter(({ name }) => has(name)).map((item) => ({ kind: 'diem', item, name: item.name, note: t`Chỗ chơi` })),
    ...data.rooms.filter((room) => wanted(room, room.name)).map((item) => ({ kind: 'phong', item, name: item.name, note: item.price })),
    ...stays.filter((stay) => wanted(stay, `${stay.ten} ${stayKind(stay)}`)).map((item) => ({ kind: 'cho', item, name: item.ten, note: `${stayKind(item)}${item.gia ? `, ${shortPrice(item)}` : ''}` })),
  ];
  const LIMIT = 20;
  document.querySelector('[data-tim-bao]').textContent = !words.length ? t`Gợi ý cho bạn` : !found.length ? t`Không thấy. Thử tên homestay, điểm chơi như Tam Cốc, hoặc loại chỗ ở như resort.`
    : found.length > LIMIT ? t`Có ${found.length} chỗ, đang hiện ${LIMIT} chỗ đầu.` : t`Có ${found.length} chỗ.`;
  document.querySelector('[data-tim-ra]').replaceChildren(...found.slice(0, LIMIT).map(({ kind, item, name, note }) => {
    const button = Object.assign(document.createElement('button'), { type: 'button' });
    button.append(Object.assign(document.createElement('b'), { textContent: name }), Object.assign(document.createElement('small'), { textContent: note }));
    button.addEventListener('click', () => {
      search.value = '';
      find();
      select({ kind, item }, { zoom: 14 });
    });
    const row = document.createElement('li');
    row.append(button);
    return row;
  }));
}

search.addEventListener('input', () => find({ suggest: true }));
search.addEventListener('focus', () => find({ suggest: true }));
search.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && search.value.trim()) document.querySelector('[data-tim-ra] button')?.click();
});
clearButton.addEventListener('click', () => { search.value = ''; find(); search.focus(); });
const roomById = (id) => data.rooms.find((room) => room.id === id);

document.addEventListener('click', (event) => {
  sendToZalo(event);
  if (event.target.closest(CHAT_LINK)) countInterest('zalo', selected.item?.ma);
  const at = (name) => event.target.closest(`[data-${name}]`);
  const plain = event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey;
  if (plain && (at('chon') || at('bay'))) event.preventDefault();
  if (plain && at('chon')) select({ kind: 'phong', item: roomById(at('chon').dataset.chon) }, { zoom: 13 });
  if (plain && at('bay')) select({ kind: 'diem', item: bySight.get(at('bay').dataset.bay) }, { zoom: 13.5 });
  if (at('gan')) showNear(at('gan').dataset.gan);
  if (at('luu')) toggleSaved();
  if (at('chia-se')) share();
  if (at('ve-ban-do')) sheet.go('thap');
  if (at('them')) fillList({ more: true });
  if (at('chi-luu')) { Object.assign(filter, { luu: !filter.luu, gan: '', loai: '', gia: '' }); applyFilter(); if (filter.luu) sheet.go('giua'); }
  if (at('ve')) close();
  if (!results.hidden && !event.target.closest('.bd-tren')) { search.value = ''; find(); }
});
document.addEventListener('change', ({ target }) => {
  if (!target.matches('[data-loc]')) return;
  if (target.dataset.loc === 'gan') return showNear(target.value);
  filter[target.dataset.loc] = target.value;
  applyFilter();
});
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  if (results.hidden) return close();
  search.value = '';
  search.blur();
  find();
});
addEventListener('popstate', () => {
  closing = false;
  if (!leftGallery() && selected.kind !== 'tat-ca') select({ kind: 'tat-ca' }, { focus: false, remember: false, back: Boolean(left?.view) });
});

async function loadStays() {
  const response = await fetch(local(`/api/cho-o${VERSION}`));
  if (!response.ok) throw new Error(`cho-o: ${response.status}`);
  stays = (await response.json()).filter((stay) => !data.rooms.some((room) => room.ma === stay.ma));
}

// Lời nhắc ngắn nổi trên bản đồ.
function say(text) {
  const note = document.createElement('p');
  note.className = 'bd-nhac';
  note.setAttribute('role', 'status');
  note.textContent = text;
  box.append(note);
  setTimeout(() => note.remove(), 5000);
}

// Đường dẫn từ trang danh sách chỗ ở, hoặc từ tin nhắn: /ban-do?cho=12.
let shared = data.stay;
function openShared() {
  if (!shared || selected.kind !== 'tat-ca') return;
  const stay = stays.find(({ ma }) => ma === shared);
  const posted = data.rooms.find(({ ma }) => ma === shared);
  shared = null;
  if (stay) select({ kind: 'cho', item: stay }, { focus: false, remember: false });
  else if (posted) select({ kind: 'phong', item: posted }, { focus: false, remember: false });
}

async function open() {
  // Thiếu danh sách chỗ ở thì phòng và điểm du lịch vẫn hiện bình thường.
  const staysReady = loadStays().catch(console.error);
  // Danh sách và nhà trong đường dẫn hiện ngay, không đợi bản đồ tải xong.
  staysReady.then(() => {
    document.querySelector('[data-loc="gia"]').hidden = ![...stays, ...data.rooms].some(({ gia }) => gia);
    if (!map) openShared();
    if (!map && selected.kind === 'tat-ca') fillList();
  });
  const opened = await openMap({
    box, bounds: START, cooperative: window !== top, sights: data.sights,
    tiles: data.tiles, sources: { duong_di: empty(), cho_o: empty(), giu_cho: empty() }, lines, dots,
  });
  map = opened.map;
  const { GeolocateControl } = opened.library;
  Marker = opened.library.Marker;
  staysReady.then(() => {
    drawStays();
    arrange();
    fillList();
  });

  // Vị trí của khách chỉ dùng để vẽ chấm xanh trong trình duyệt này.
  const locate = new GeolocateControl({ trackUserLocation: true, fitBoundsOptions: { maxZoom: 14 }, positionOptions: { enableHighAccuracy: true } });
  map.addControl(locate, 'bottom-right');
  locate.on('outofmaxbounds', () => say(t`Bạn đang ở ngoài khu vực Ninh Bình.`));
  locate.on('error', () => say(t`Chưa lấy được vị trí. Hãy cho phép trình duyệt dùng vị trí.`));

  for (const sight of data.sights) {
    const item = pin(sight);
    item.node.addEventListener('click', (event) => { event.stopPropagation(); select({ kind: 'diem', item: sight }); });
    item.marker = new Marker({ element: item.node, anchor: 'center', opacityWhenCovered: '1' }).setLngLat(lngLat(sight)).addTo(map);
    sightPins.set(sight.id, item);
  }
  const levels = stackLevels(data.rooms);
  for (const [i, room] of data.rooms.entries()) {
    const item = pin({ name: room.price, photo: room.photo, className: 'ghim-phong', icon: data.roomIcon });
    item.node.addEventListener('click', (event) => { event.stopPropagation(); select({ kind: 'phong', item: room }); });
    item.marker = new Marker({ element: item.node, anchor: 'center', offset: [0, -levels[i] * 42], opacityWhenCovered: '1' })
      .setLngLat(lngLat(room.place)).addTo(map);
    roomPins.set(room.id, item);
  }
  // Vùng chạm rộng hơn chấm, để dễ bấm trên điện thoại. Bấm chỗ trống thì đóng thẻ đang xem.
  map.on('click', ({ point }) => {
    const reach = matchMedia('(pointer: coarse)').matches ? 22 : 14;
    const near = map.queryRenderedFeatures([[point.x - reach, point.y - reach], [point.x + reach, point.y + reach]], { layers: ['cho-o'] });
    if (!near.length) return close();
    const away = ({ geometry }) => {
      const spot = map.project(geometry.coordinates);
      return Math.hypot(spot.x - point.x, spot.y - point.y);
    };
    const { ma } = near.sort((a, b) => away(a) - away(b))[0].properties;
    select({ kind: 'cho', item: stays.find((stay) => stay.ma === ma) });
  });
  // Bắt đầu kéo bản đồ thì hạ bảng thông tin xuống cho rộng chỗ.
  map.on('dragstart', () => { if (sheet.stop() !== 'thap') sheet.go('thap'); });
  // Đang phóng thì hiện dần ngay, không đợi khách nhấc tay.
  map.on('zoom', () => { if (levelOf() !== drawnLevel) { drawStays(); arrange(); } });
  map.on('moveend', () => { drawStays(); arrange(); if (selected.kind === 'tat-ca' && !restoring) fillList(); });
  reliefButton(map, document.querySelector('[data-lop]'));

  look(map, START, { instant: true, padding: covered() });
  const room = selected.kind === 'tat-ca' && roomById(data.selected);
  if (room) {
    select({ kind: 'phong', item: room }, { focus: false, remember: false });
  } else if (selected.kind !== 'tat-ca') {
    // Đã mở một chỗ trong lúc bản đồ còn đang tải, giờ vẽ thêm đường đi.
    select({ ...selected }, { focus: false, remember: false });
  } else drawSelection();
  status.textContent = '';
  if (data.near && selected.kind === 'tat-ca') { await staysReady; showNear(data.near); }
  await staysReady;
  openShared();
  await settled(map);
  arrange();
}

showSaved();
open().catch((error) => {
  console.error(error);
  sayFailed(status, t`Chưa mở được bản đồ lúc này. Bạn vẫn xem được thông tin phòng và chỗ chơi ở bảng bên cạnh.`, error);
});
