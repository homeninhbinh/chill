// Trang bản đồ kín màn hình: phòng của web, điểm du lịch và các chỗ ở khác.
// Chỗ ở có `radius` lớn hơn 0 là chưa chắc vị trí: chấm chỉ gần đúng, chỗ thật nằm trong vòng tròn.

const VERSION = new URL(import.meta.url).search;
const [{ pin, ring }, { sendToZalo }, { dragSheet }, {
  BLUE, boundsOf, collection, feature, lngLat, look, names, openMap, reducedMotion, reliefButton, sayFailed, settled, showArea, small, stackLevels, tidy,
}] = await Promise.all(['/ghim.js', '/zalo.js', '/bang-keo.js', '/nen-ban-do.js'].map((path) => import(path + VERSION)));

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
let filter = null;
const sightPins = new Map();
const roomPins = new Map();
const START = boundsOf([...data.sights.filter(({ far }) => !far), ...data.rooms.map((room) => room.place)].map(lngLat));
const arrange = () => tidy(document.querySelector('.bd-khung'), [...roomPins.values(), ...sightPins.values()]);
const empty = () => ({ type: 'geojson', data: collection([]) });
// Phần bản đồ đang bị ô tìm kiếm và bảng thông tin che.
const covered = () => (small ? { top: header.offsetHeight, bottom: Math.min(sheet.visible(), innerHeight * 0.46) } : {});
const homeName = ({ ma }) => `Home ${String(ma).padStart(3, '0')}`;
const stayKind = ({ loai, khu }) => `${loai || 'Chỗ ở'} khu ${khu}`;
const money = (value) => `${value.toLocaleString('vi-VN')}đ`;
const stayPrice = ({ gia, giaDen, nguonGia }) => {
  if (!gia) return 'Hỏi giá qua Zalo';
  const range = giaDen ? `từ ${money(gia)} đến ${money(giaDen)}` : money(gia);
  return nguonGia ? `Khoảng ${range} một đêm. Giá tham khảo theo ${nguonGia}, nhắn Zalo để hỏi giá đúng ngày bạn đi.` : `${range[0].toUpperCase()}${range.slice(1)} một đêm`;
};
// Tên dài thì cắt bớt trên bản đồ, bấm vào vẫn thấy đủ.
const shortName = (name) => (name.length > 32 ? `${name.slice(0, 31).replace(/\s+\S*$/, '').replace(/[^\p{L}\p{N}]+(\p{L})?$/u, '')}…` : name);
const shortPrice = ({ gia, giaDen, nguonGia }) => `${nguonGia ? 'khoảng ' : giaDen ? 'từ ' : ''}${money(gia)}`;

const ROUND = { 'line-cap': 'round', 'line-join': 'round' };
const lines = [
  { id: 'duong-phu', source: 'duong_di', type: 'line', filter: ['!', ['get', 'chinh']], layout: ROUND, paint: { 'line-color': '#7fa6de', 'line-width': 4, 'line-opacity': 0.75 } },
  { id: 'duong-chinh-vien', source: 'duong_di', type: 'line', filter: ['get', 'chinh'], layout: ROUND, paint: { 'line-color': '#ffffff', 'line-width': 10 } },
  { id: 'duong-chinh', source: 'duong_di', type: 'line', filter: ['get', 'chinh'], layout: ROUND, paint: { 'line-color': BLUE, 'line-width': 6 } },
];
const KEEP = { type: 'symbol', layout: { 'text-field': '●', 'text-font': ['Be Vietnam Pro'], 'text-allow-overlap': true, 'text-padding': 0 }, paint: { 'text-opacity': 0 } };
const dots = [
  { id: 'cho-o', source: 'cho_o', type: 'circle', paint: {
    'circle-color': '#c9552f', 'circle-stroke-color': '#ffffff',
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2.2, 12, 4, 15, 8],
    'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 14, 2],
  } },
  // Phóng gần thì hiện tên. Chỗ chật thì tên nào không vừa sẽ tự ẩn.
  { ...names('cho-o-ten', 'cho_o', true, {
    'text-size': 12, 'text-max-width': 10, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.9, 'text-justify': 'auto', 'text-padding': 6,
  }, { 'text-halo-width': 1.8 }), minzoom: 14 },
  // Hai lớp trong suốt giữ chỗ cho chấm và ghim, để tên không viết đè lên.
  { id: 'cho-o-giu', ...KEEP, source: 'cho_o', minzoom: 14, layout: { ...KEEP.layout, 'text-size': 18 } },
  { id: 'diem-giu', ...KEEP, source: 'giu_cho', layout: { ...KEEP.layout, 'text-size': 44 } },
  { id: 'cho-o-chon', source: 'cho_o_chon', type: 'circle', paint: { 'circle-color': '#c9552f', 'circle-radius': 11, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 } },
];

// Đường xe máy từ chỗ ở tới từng điểm du lịch. `key` là phong=… hoặc cho=….
const roads = new Map();
async function loadRoads(key) {
  if (!roads.has(key)) {
    const response = await fetch(`/api/duong-di?${key}`).catch(() => null);
    if (!response?.ok) return null;
    roads.set(key, await response.json());
  }
  return roads.get(key);
}

function drawRoads(legs, chosen) {
  map?.getSource('duong_di').setData(collection(legs
    .map((leg) => feature('LineString', leg.line, { chinh: leg.id === chosen }))));
  for (const [id, item] of sightPins) {
    const leg = legs.find((one) => one.id === id);
    item.setDistance(leg ? `${leg.minutes} phút` : null);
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
    list.append(Object.assign(document.createElement('li'), { textContent: 'Chưa xem được đường đi lúc này.' }));
    return;
  }
  const choose = (id) => {
    drawRoads(legs, id);
    for (const button of list.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.toi === id));
    if (!map) return;
    if (sheet.stop() === 'cao') sheet.go('giua');
    look(map, boundsOf([...ring(place).map(lngLat), ...legs.find((leg) => leg.id === id).line]), { padding: covered(), maxZoom: 15 });
  };
  list.append(...legs.map((leg) => {
    const button = Object.assign(document.createElement('button'), { type: 'button' });
    button.dataset.toi = leg.id;
    const name = Object.assign(document.createElement('span'), { textContent: data.sights.find(({ id }) => id === leg.id).name });
    const far = Object.assign(document.createElement('b'), { textContent: `${leg.minutes} phút` });
    const km = Object.assign(document.createElement('small'), { textContent: `${leg.km.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km` });
    far.append(km);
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

// Ảnh của chỗ ở chỉ tải khi khách mở thẻ.
async function showPhotos(stay) {
  const list = document.querySelector('[data-cho-anh]');
  const note = document.querySelector('[data-cho-ghi]');
  list.replaceChildren();
  list.hidden = !stay.bia;
  note.textContent = `${stay.radius ? 'Vị trí chưa chắc chắn, chỗ này nằm đâu đó trong vòng tròn. ' : ''}${stay.bia ? 'Ảnh tham khảo. Nhắn Zalo để xin ảnh phòng bạn định ở' : 'Nhắn Zalo để xin ảnh, hỏi phòng trống'} và hỏi đường vào.`;
  if (!stay.bia) return;
  const response = await fetch(`/api/cho-o/${stay.ma}/anh`).catch(() => null);
  const photos = response?.ok ? await response.json() : [];
  if (selected.item !== stay) return;
  list.hidden = !photos.length;
  list.scrollLeft = 0;
  list.append(...photos.map(({ file, small, width, smallWidth }, i) => {
    const picture = Object.assign(document.createElement('img'), {
      sizes: '17rem', srcset: `/anh/${small} ${smallWidth}w, /anh/${file} ${width}w`, src: `/anh/${small}`,
      alt: `${stay.ten}, ảnh ${i + 1} trên ${photos.length}`, width: 320, height: 240,
    });
    const link = Object.assign(document.createElement('a'), { href: `/anh/${file}`, target: '_blank', rel: 'noopener' });
    link.append(picture);
    const row = document.createElement('li');
    row.append(link);
    return row;
  }));
}

function select(next, { focus = true, remember = true, zoom = 0 } = {}) {
  const before = selected;
  selected = next;
  const { kind, item } = next;
  const node = card(kind === 'phong' ? `phong:${item.id}` : kind === 'diem' ? `diem:${item.id}` : kind);
  for (const other of cards) other.hidden = other !== node;
  sheet.go(kind === 'tat-ca' ? 'thap' : 'giua');
  document.querySelector('.bd-trong').scrollTop = 0;
  if (kind === 'cho') {
    node.querySelector('[data-cho-ten]').textContent = item.ten;
    node.querySelector('[data-cho-gia]').textContent = stayPrice(item);
    node.querySelector('[data-cho-khu]').textContent = `${stayKind(item)}. Mã ${homeName(item)}`;
    showPhotos(item);
    const ask = node.querySelector('[data-tin]');
    if (ask) ask.dataset.tin = `Chào bạn, mình muốn hỏi ${item.ten} (${homeName(item)}). Còn phòng trống không${item.gia && !item.nguonGia ? '' : ' và giá bao nhiêu'} ạ?`;
  }
  if (focus) node.querySelector('h1').focus({ preventScroll: true });
  // Nút quay lại của điện thoại sẽ đóng thẻ đang xem thay vì rời trang.
  if (remember && kind !== 'tat-ca') history[before.kind === 'tat-ca' ? 'pushState' : 'replaceState']({ the: true }, '');
  drawSelection();
  if (kind === 'phong') showRides(node, `phong=${item.id}`, item.place);
  if (kind === 'cho') showRides(node, `cho=${item.ma}`, item);
  if (kind === 'diem') bring(lngLat(placeOf(next)), zoom);
}

function close() {
  if (selected.kind === 'tat-ca') return;
  if (history.state?.the) history.back();
  else select({ kind: 'tat-ca' }, { focus: false });
}

function drawSelection() {
  if (!map) return;
  const { kind, item } = selected;
  const home = kind === 'phong' || kind === 'cho';
  drawRoads([], kind === 'diem' ? item.id : null);
  showArea(map, home ? placeOf(selected) : null);
  map.getSource('cho_o_chon').setData(collection(kind === 'cho' ? [feature('Point', lngLat(item))] : []));
  // Đang xem một chỗ ở thì các chỗ khác mờ đi, để thấy rõ đường tới điểm chơi.
  map.setPaintProperty('cho-o', 'circle-opacity', home ? 0.25 : 1);
  map.setPaintProperty('cho-o', 'circle-stroke-opacity', home ? 0.25 : 1);
  map.setPaintProperty('cho-o-ten', 'text-opacity', home ? 0 : 1);
  const kinds = filter && !['phong', 'diem'].includes(filter);
  for (const layer of ['cho-o', 'cho-o-ten']) {
    map.setLayoutProperty(layer, 'visibility', !filter || kinds ? 'visible' : 'none');
    map.setFilter(layer, kinds ? ['==', ['get', 'loai'], filter] : null);
  }
  for (const [id, pinned] of roomPins) {
    const chosen = kind === 'phong' && item.id === id;
    pinned.marker.getElement().hidden = Boolean(filter && filter !== 'phong' && !chosen);
    pinned.node.classList.toggle('ghim-chon', chosen);
    pinned.node.classList.toggle('ghim-an', home && !chosen);
    pinned.rank = chosen ? 20 : home ? 0 : 15;
    pinned.marker.getElement().style.zIndex = pinned.rank;
  }
  arrange();
}

function setFilter(next) {
  filter = filter === next ? null : next;
  for (const button of document.querySelectorAll('[data-loc]')) button.setAttribute('aria-pressed', String(button.dataset.loc === filter));
  if (selected.kind !== 'tat-ca') close();
  drawSelection();
}

// Tìm trong điểm du lịch, phòng của web, và các chỗ ở theo tên, loại, khu hoặc mã như "Home 001".
const searchable = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
function find() {
  const words = searchable(search.value).split(/\s+/).filter(Boolean);
  clearButton.hidden = !search.value;
  results.hidden = !words.length;
  if (!words.length) return;
  const code = /^(?:ma|home)?\s*0*(\d+)$/.exec(searchable(search.value).trim())?.[1];
  const wanted = (item, text) => String(item.ma) === code || has(text);
  const has = (text) => words.every((word) => searchable(text).includes(word));
  const found = [
    ...data.sights.filter(({ name }) => has(name)).map((item) => ({ kind: 'diem', item, name: item.name, note: 'Chỗ chơi' })),
    ...data.rooms.filter((room) => wanted(room, room.name)).map((item) => ({ kind: 'phong', item, name: item.name, note: item.price })),
    ...stays.filter((stay) => wanted(stay, `${stay.ten} ${stayKind(stay)}`)).map((item) => ({ kind: 'cho', item, name: item.ten, note: `${stayKind(item)}${item.gia ? `, ${shortPrice(item)}` : ''}` })),
  ];
  const LIMIT = 20;
  document.querySelector('[data-tim-bao]').textContent = !found.length ? 'Không thấy. Thử tên homestay, điểm chơi như Tam Cốc, hoặc loại chỗ ở như resort.'
    : found.length > LIMIT ? `Có ${found.length} chỗ, đang hiện ${LIMIT} chỗ đầu.` : `Có ${found.length} chỗ.`;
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

search.addEventListener('input', find);
search.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') document.querySelector('[data-tim-ra] button')?.click();
});
clearButton.addEventListener('click', () => { search.value = ''; find(); search.focus(); });
const roomById = (id) => data.rooms.find((room) => room.id === id);
const sightById = (id) => data.sights.find((sight) => sight.id === id);

document.addEventListener('click', (event) => {
  sendToZalo(event);
  const at = (name) => event.target.closest(`[data-${name}]`);
  if (at('chon')) select({ kind: 'phong', item: roomById(at('chon').dataset.chon) }, { zoom: 13 });
  if (at('bay')) select({ kind: 'diem', item: sightById(at('bay').dataset.bay) }, { zoom: 13.5 });
  if (at('ve')) close();
  if (at('loc')) setFilter(at('loc').dataset.loc);
  if (!results.hidden && !event.target.closest('.bd-tren')) { search.value = ''; find(); }
});
addEventListener('keydown', (event) => { if (event.key === 'Escape') close(); });
addEventListener('popstate', () => { if (selected.kind !== 'tat-ca') select({ kind: 'tat-ca' }, { focus: false, remember: false }); });

async function loadStays() {
  const response = await fetch(`/api/cho-o${VERSION}`);
  if (!response.ok) throw new Error(`cho-o: ${response.status}`);
  stays = (await response.json()).filter((stay) => !data.rooms.some((room) => room.ma === stay.ma));
}

async function open() {
  // Thiếu danh sách chỗ ở thì phòng và điểm du lịch vẫn hiện bình thường.
  const staysReady = loadStays().catch(console.error);
  const opened = await openMap({
    box, bounds: START, cooperative: window !== top, sights: data.sights,
    tiles: data.tiles, sources: { duong_di: empty(), cho_o: empty(), cho_o_chon: empty(), giu_cho: { type: 'geojson', data: collection(data.sights.map((sight) => feature('Point', lngLat(sight)))) } }, lines, dots,
  });
  map = opened.map;
  const { Marker, GeolocateControl } = opened.library;
  staysReady.then(() => map.getSource('cho_o').setData(collection(stays.map((stay) => feature('Point', lngLat(stay), { ma: stay.ma, loai: stay.loai, ten: [shortName(stay.ten), stay.gia && shortPrice(stay)].filter(Boolean).join('\n') })))));

  // Vị trí của khách chỉ dùng để vẽ chấm xanh trong trình duyệt này.
  const locate = new GeolocateControl({ trackUserLocation: true, fitBoundsOptions: { maxZoom: 14 }, positionOptions: { enableHighAccuracy: true } });
  map.addControl(locate, 'bottom-right');
  const say = (text) => {
    const note = document.createElement('p');
    note.className = 'bd-nhac';
    note.setAttribute('role', 'status');
    note.textContent = text;
    box.append(note);
    setTimeout(() => note.remove(), 5000);
  };
  locate.on('outofmaxbounds', () => say('Bạn đang ở ngoài khu vực Ninh Bình.'));
  locate.on('error', () => say('Chưa lấy được vị trí. Hãy cho phép trình duyệt dùng vị trí.'));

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
    const reach = 14;
    const near = map.getLayoutProperty('cho-o', 'visibility') === 'none' ? []
      : map.queryRenderedFeatures([[point.x - reach, point.y - reach], [point.x + reach, point.y + reach]], { layers: ['cho-o'] });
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
  map.on('moveend', arrange);
  reliefButton(map, document.querySelector('[data-lop]'));

  look(map, START, { instant: true, padding: covered() });
  const room = selected.kind === 'tat-ca' && roomById(data.selected);
  if (room) {
    select({ kind: 'phong', item: room }, { focus: false, remember: false });
  } else if (selected.kind !== 'tat-ca') {
    // Khách đã chọn một chỗ trong lúc bản đồ còn đang tải.
    select(selected, { focus: false, remember: false });
  } else drawSelection();
  status.textContent = '';
  // Đường dẫn từ trang danh sách chỗ ở, hoặc từ tin nhắn: /ban-do?cho=12.
  if (data.stay && selected.kind === 'tat-ca') {
    await staysReady;
    const stay = stays.find(({ ma }) => ma === data.stay);
    const posted = data.rooms.find(({ ma }) => ma === data.stay);
    if (stay) select({ kind: 'cho', item: stay }, { focus: false, remember: false });
    else if (posted) select({ kind: 'phong', item: posted }, { focus: false, remember: false });
  }
  await settled(map);
  arrange();
}

open().catch((error) => {
  console.error(error);
  sayFailed(status, 'Chưa mở được bản đồ lúc này. Bạn vẫn xem được thông tin phòng và chỗ chơi ở bảng bên cạnh.', error);
});
