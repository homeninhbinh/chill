// Bản đồ địa hình 3D miễn phí: ảnh vệ tinh, độ cao, đường và sông đều nằm trên chính máy chủ này.
// Dữ liệu trong trang chỉ có vị trí công khai: phòng giấu vị trí đã được làm tròn từ máy chủ.

const VERSION = new URL(import.meta.url).search;
const { pin } = await import(`/ghim.js${VERSION}`);
const {
  GOLD, boundsOf, collection, feature, lngLat, look, names, openMap, reducedMotion, settled, small, stackLevels, tidy,
} = await import(`/nen-ban-do.js${VERSION}`);
const { sendToZalo } = await import(`/zalo.js${VERSION}`);

const data = JSON.parse(document.getElementById('du-lieu').textContent);
const box = document.getElementById('ban-do');
const status = document.getElementById('bd-bao');
const list = document.querySelector('[data-danh-sach]');
const articles = [...document.querySelectorAll('[data-phong]')];
const placeCard = document.querySelector('[data-cho-o]');
const search = document.querySelector('[data-tim]');
let map = null;
let selected = data.selected;
let places = [];
const sightPins = new Map();
const roomPins = new Map();

const lines = [{ id: 'noi_diem', source: 'noi_diem', type: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': GOLD, 'line-width': ['case', ['get', 'gan'], 5, 2.5], 'line-opacity': ['case', ['get', 'gan'], 1, 0.75] } }];
const dots = [
  { id: 'cho-o', source: 'cho_o', type: 'circle', paint: {
    'circle-color': '#ffffff', 'circle-stroke-color': '#1d4a45',
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2, 12, 3.5, 15, 7],
    'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 10, 0.75, 14, 2],
  } },
  { id: 'cho-o-chon', source: 'cho_o_chon', type: 'circle', paint: { 'circle-color': GOLD, 'circle-radius': 10, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 } },
  { ...names('ten-cho-o', 'cho_o', true, { 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.8], 'text-max-width': 9 }, { 'text-color': '#ffffff', 'text-halo-color': '#22332f' }), minzoom: 13.5 },
];
const empty = () => ({ type: 'geojson', data: collection([]) });
const START = boundsOf([...data.sights, ...data.rooms.map((room) => room.place)].map(lngLat));
const arrange = () => tidy(box, [...roomPins.values(), ...sightPins.values()]);

// Đường xe máy thật từ phòng tới từng điểm. Chưa có thì tạm nối thẳng.
const roads = new Map();
async function drawRoads(room) {
  const draw = (paths) => map.getSource('noi_diem').setData(collection(data.sights.map((sight) =>
    feature('LineString', paths?.[sight.id] ?? [lngLat(room.place), lngLat(sight)], { gan: sight.id === room.sights[0].id }))));
  if (!roads.has(room.id)) {
    const response = await fetch(`/api/duong-di?phong=${room.id}`).catch(() => null);
    roads.set(room.id, response?.ok ? await response.json() : null);
  }
  if (selected === room.id) draw(roads.get(room.id));
}

function select(id, { focus = true, move = true } = {}) {
  selected = id;
  placeCard.hidden = true;
  const room = data.rooms.find((item) => item.id === id);
  list.hidden = Boolean(room);
  for (const article of articles) article.hidden = article.dataset.phong !== id;
  if (focus) {
    const heading = (room ? articles.find((article) => !article.hidden) : list).querySelector('h1');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  document.querySelector('.bd-bang').scrollTop = 0;
  if (map) show(room, { move });
}

// Các chỗ ở khác chỉ hiện khi khách chưa chọn phòng, để trang phòng tập trung vào phòng đó.
function showPlaces(visible, chosen) {
  for (const layer of ['cho-o', 'ten-cho-o']) map.setLayoutProperty(layer, 'visibility', visible ? 'visible' : 'none');
  map.getSource('cho_o_chon').setData(collection(chosen ? [chosen] : []));
}

function selectPlace(place) {
  select(null, { focus: false, move: false });
  list.hidden = true;
  placeCard.hidden = false;
  const heading = placeCard.querySelector('h1');
  heading.textContent = place.properties.ten;
  const ask = placeCard.querySelector('[data-tin]');
  if (ask) ask.dataset.tin = `Chào bạn, mình muốn hỏi ${place.properties.ten}, ${place.properties.khu}. Còn phòng trống không ạ?`;
  placeCard.querySelector('[data-cho-o-loai]').textContent = [place.properties.loai, place.properties.khu].filter(Boolean).join(', ');
  heading.focus({ preventScroll: true });
  if (!map) return;
  showPlaces(true, place);
  map[reducedMotion ? 'jumpTo' : 'flyTo']({ center: place.geometry.coordinates, zoom: Math.max(map.getZoom(), 14) });
}

const searchable = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();

function findPlaces() {
  const words = searchable(search.value).split(/\s+/).filter(Boolean);
  const found = words.length ? places.filter(({ properties }) => {
    const name = searchable(`${properties.ten} ${properties.khu}`);
    return words.every((word) => name.includes(word));
  }) : [];
  document.querySelector('[data-tim-bao]').textContent = !words.length ? ''
    : found.length > 8 ? `Có ${found.length} chỗ, đang hiện 8 chỗ đầu. Gõ thêm để thu hẹp.` : `Có ${found.length} chỗ.`;
  document.querySelector('[data-tim-ra]').replaceChildren(...found.slice(0, 8).map((place) => {
    const row = document.createElement('li');
    const button = document.createElement('button');
    const text = document.createElement('span');
    button.type = 'button';
    text.textContent = `${place.properties.ten}, ${place.properties.khu}`;
    button.append(text);
    button.addEventListener('click', () => selectPlace(place));
    row.append(button);
    return row;
  }));
}

async function loadPlaces() {
  const response = await fetch(`/ban-do-nen/cho-o.json${VERSION}`);
  if (!response.ok) throw new Error(`cho-o.json: ${response.status}`);
  places = (await response.json()).features;
  findPlaces();
}

function show(room, options) {
  showPlaces(!room);
  for (const [sightId, item] of sightPins) {
    const index = room ? room.sights.findIndex((sight) => sight.id === sightId) : -1;
    item.setDistance(room?.sights[index].label, index === 0);
    item.rank = index < 0 ? 1 : 10 - index;
    item.marker.getElement().style.zIndex = item.rank;
  }
  // Chưa chọn thì nhãn là giá; đã chọn thì phòng đó hiện tên, các phòng khác thu nhỏ.
  for (const [roomId, item] of roomPins) {
    const chosen = roomId === room?.id;
    item.setName(chosen ? room.name : item.price);
    item.setDistance(chosen && !room.place.exact ? 'quanh khu vực này' : null);
    item.node.classList.toggle('ghim-an', Boolean(room) && !chosen);
    item.rank = chosen ? 20 : room ? 0 : 15;
    item.marker.getElement().style.zIndex = item.rank;
  }
  if (room) drawRoads(room);
  else map.getSource('noi_diem').setData(collection([]));
  if (options?.move === false) return;
  if (!room) return look(map, START, options);
  const near = room.sights.slice(0, small ? 2 : 4).map(({ id }) => data.sights.find((sight) => sight.id === id));
  return look(map, boundsOf([room.place, ...near].map(lngLat)), options);
}

document.addEventListener('click', (event) => {
  sendToZalo(event);
  const chosen = event.target.closest('[data-chon]');
  if (chosen) select(chosen.dataset.chon);
  if (event.target.closest('[data-ve]')) select(null);
  const flight = event.target.closest('[data-bay]');
  const sight = flight && data.sights.find((item) => item.id === flight.dataset.bay);
  if (sight && map) map[reducedMotion ? 'jumpTo' : 'flyTo']({ center: lngLat(sight), zoom: 14, pitch: 62 });
});

async function open() {
  // Thiếu danh sách chỗ ở thì phòng và điểm du lịch vẫn hiện bình thường.
  search?.addEventListener('input', findPlaces);
  const placesReady = loadPlaces().catch(console.error);
  if (selected) select(selected, { focus: false });
  const opened = await openMap({
    box, bounds: START, cooperative: window !== top, rooms: data.rooms, sights: data.sights,
    sources: { noi_diem: empty(), cho_o: empty(), cho_o_chon: empty() }, lines, dots,
  });
  map = opened.map;
  const { Marker } = opened.library;
  placesReady.then(() => map.getSource('cho_o').setData(collection(places)));

  for (const sight of data.sights) {
    const item = pin(sight);
    item.marker = new Marker({ element: item.node, anchor: 'bottom', opacityWhenCovered: '1' }).setLngLat(lngLat(sight)).addTo(map);
    sightPins.set(sight.id, item);
  }
  const levels = stackLevels(data.rooms);
  for (const [i, room] of data.rooms.entries()) {
    const item = pin({ name: room.price, photo: room.photo, className: 'ghim-phong', icon: data.roomIcon });
    item.price = room.price;
    item.node.addEventListener('click', () => select(room.id));
    item.marker = new Marker({ element: item.node, anchor: room.place.exact ? 'bottom' : 'center', offset: [0, -levels[i] * (small ? 80 : 100)], opacityWhenCovered: '1' })
      .setLngLat(lngLat(room.place)).addTo(map);
    roomPins.set(room.id, item);
  }
  map.on('click', 'vung', (event) => select(event.features[0].properties.id));
  // Vùng chạm rộng hơn chấm, để dễ bấm trên điện thoại.
  map.on('click', ({ point }) => {
    const reach = 12;
    const near = map.queryRenderedFeatures([[point.x - reach, point.y - reach], [point.x + reach, point.y + reach]], { layers: ['cho-o'] });
    if (!near.length || map.queryRenderedFeatures(point, { layers: ['vung'] }).length) return;
    const away = ({ geometry }) => {
      const spot = map.project(geometry.coordinates);
      return Math.hypot(spot.x - point.x, spot.y - point.y);
    };
    const { properties, geometry } = near.sort((a, b) => away(a) - away(b))[0];
    selectPlace(feature('Point', geometry.coordinates, { ...properties }));
  });
  map.on('moveend', arrange);
  show(data.rooms.find((room) => room.id === selected), { instant: true });
  await settled(map);
  arrange();
  status.textContent = '';
}

open().catch((error) => {
  console.error(error);
  status.textContent = 'Chưa mở được bản đồ lúc này. Bạn vẫn xem được thông tin phòng và khoảng cách.';
});
