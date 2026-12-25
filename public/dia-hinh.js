// Bản đồ địa hình 3D miễn phí: ảnh vệ tinh, độ cao, đường và sông đều nằm trên chính máy chủ này.
// Dữ liệu trong trang chỉ có vị trí công khai: phòng giấu vị trí đã được làm tròn từ máy chủ.

const VERSION = new URL(import.meta.url).search;
const { pin, ring } = await import(`/ghim.js${VERSION}`);

const data = JSON.parse(document.getElementById('du-lieu').textContent);
const box = document.getElementById('ban-do');
const status = document.getElementById('bd-bao');
const list = document.querySelector('[data-danh-sach]');
const articles = [...document.querySelectorAll('[data-phong]')];
const placeCard = document.querySelector('[data-cho-o]');
const search = document.querySelector('[data-tim]');
const GOLD = '#f2b705';
const FONT = ['Be Vietnam Pro'];
const small = innerWidth < 736;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Vùng có dữ liệu trong public/ban-do-nen: [tây, nam, đông, bắc].
const AREA = [105.46875, 19.97334, 106.17188, 20.63279];
const DETAIL = [105.79834, 20.13847, 106.04004, 20.36523];

let map = null;
let library = null;
let selected = data.selected;
let places = [];
const sightPins = new Map();
const roomPins = new Map();

const collection = (features) => ({ type: 'FeatureCollection', features });
const feature = (type, coordinates, properties = {}) => ({ type: 'Feature', properties, geometry: { type, coordinates } });
const lngLat = ({ lat, lng }) => [lng, lat];

function mapStyle() {
  const file = (path) => `${location.origin}/ban-do-nen/${path}${VERSION}`;
  const names = (id, source, filter, layout, paint) => ({
    id, source, type: 'symbol', ...(filter !== true && { filter }),
    layout: { 'text-field': ['get', 'ten'], 'text-font': FONT, ...layout },
    paint: { 'text-halo-width': 1.4, ...paint },
  });
  const byRank = (...widths) => ['match', ['get', 'c'], 3, widths[0], 2, widths[1], 1, widths[2], widths[3]];
  return {
    version: 8,
    sources: {
      xa: { type: 'raster', tiles: [file('anh/{z}/{x}/{y}.webp')], tileSize: 256, minzoom: 8, maxzoom: 11, bounds: AREA },
      gan: { type: 'raster', tiles: [file('anh/{z}/{x}/{y}.webp')], tileSize: 256, minzoom: 12, maxzoom: 14, bounds: DETAIL },
      cao: { type: 'raster-dem', encoding: 'terrarium', tiles: [file('dia-hinh/{z}/{x}/{y}.png')], tileSize: 256, minzoom: 8, maxzoom: 12, bounds: AREA },
      bong: { type: 'raster-dem', encoding: 'terrarium', tiles: [file('dia-hinh/{z}/{x}/{y}.png')], tileSize: 256, minzoom: 8, maxzoom: 12, bounds: AREA },
      duong: { type: 'geojson', data: file('duong.json') },
      song: { type: 'geojson', data: file('song.json') },
      noi: { type: 'geojson', data: file('noi.json') },
      vung: { type: 'geojson', data: collection(data.rooms.filter((room) => !room.place.exact)
        .map((room) => feature('Polygon', [ring(room.place).map(lngLat)], { id: room.id }))) },
      noi_diem: { type: 'geojson', data: collection([]) },
      cho_o: { type: 'geojson', data: collection([]) },
      cho_o_chon: { type: 'geojson', data: collection([]) },
    },
    terrain: { source: 'cao', exaggeration: 2 },
    sky: {
      'sky-color': '#8fb9c9', 'horizon-color': '#dfe9e4', 'fog-color': '#cfddd7',
      'fog-ground-blend': 0.75, 'horizon-fog-blend': 0.6, 'sky-horizon-blend': 0.7,
    },
    layers: [
      { id: 'nen', type: 'background', paint: { 'background-color': '#546854' } },
      { id: 'xa', source: 'xa', type: 'raster' },
      { id: 'gan', source: 'gan', type: 'raster', minzoom: 11.5 },
      { id: 'bong', source: 'bong', type: 'hillshade', paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#10261f', 'hillshade-highlight-color': '#f4f1d8', 'hillshade-accent-color': '#1d3a2f' } },
      { id: 'nuoc', source: 'song', type: 'fill', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#5fa3ad', 'fill-opacity': 0.45 } },
      { id: 'duong', source: 'duong', type: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': byRank('#ffe9a8', '#fff6dc', '#ffffff', '#ffffff'),
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, byRank(0.75, 0.6, 0.25, 0), 14, byRank(0.85, 0.8, 0.65, 0.45)],
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, byRank(1.4, 0.9, 0.4, 0.2), 15, byRank(6, 4.5, 3, 2)],
      } },
      { id: 'vung', source: 'vung', type: 'fill', paint: { 'fill-color': GOLD, 'fill-opacity': 0.3 } },
      { id: 'vung-vien', source: 'vung', type: 'line', paint: { 'line-color': GOLD, 'line-width': 3 } },
      { id: 'noi_diem', source: 'noi_diem', type: 'line', layout: { 'line-cap': 'round' }, paint: { 'line-color': GOLD, 'line-width': ['case', ['get', 'gan'], 5, 2] } },
      names('ten-song', 'song', ['==', ['geometry-type'], 'LineString'], { 'symbol-placement': 'line', 'text-pitch-alignment': 'viewport', 'text-size': 12, 'symbol-spacing': 400 }, { 'text-color': '#d5f1f5', 'text-halo-color': '#17484f' }),
      { ...names('ten-duong', 'duong', ['>=', ['get', 'c'], 2], { 'symbol-placement': 'line', 'text-pitch-alignment': 'viewport', 'text-size': 11, 'symbol-spacing': 450 }, { 'text-color': '#ffffff', 'text-halo-color': '#33443f' }), minzoom: 12.5 },
      { id: 'cho-o', source: 'cho_o', type: 'circle', paint: {
        'circle-color': '#ffffff', 'circle-stroke-color': '#1d4a45',
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2, 12, 3.5, 15, 7],
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 10, 0.75, 14, 2],
      } },
      { id: 'cho-o-chon', source: 'cho_o_chon', type: 'circle', paint: { 'circle-color': GOLD, 'circle-radius': 10, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 } },
      { ...names('ten-cho-o', 'cho_o', true, { 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.8], 'text-max-width': 9 }, { 'text-color': '#ffffff', 'text-halo-color': '#22332f' }), minzoom: 13.5 },
      // Tên xã nằm ngay dưới ghim điểm du lịch thì bỏ, để hai dòng chữ không đè nhau.
      names('ten-noi', 'noi', ['>', ['distance', { type: 'MultiPoint', coordinates: data.sights.map(lngLat) }], 2000], { 'text-size': 12.5 }, { 'text-color': '#ffffff', 'text-halo-color': '#22332f' }),
    ],
  };
}

// Trang chủ đang xếp theo điểm nào thì bản đồ mở ngay tại điểm đó.
const nearSight = data.sights.find((sight) => sight.id === data.near);

const START = (() => {
  const lats = data.sights.map((sight) => sight.lat);
  const lngs = data.sights.map((sight) => sight.lng);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
})();

// Đưa máy quay tới khung chứa đủ các điểm, nhìn nghiêng để thấy núi.
function look(bounds, { instant = false, maxZoom = 14 } = {}) {
  const padding = small ? { top: 70, bottom: 30, left: 45, right: 45 } : { top: 110, bottom: 60, left: 90, right: 90 };
  const camera = map.cameraForBounds(bounds, { padding, bearing: -15, maxZoom });
  const view = { center: camera.center, zoom: camera.zoom, bearing: -15, pitch: 55 };
  if (instant || reducedMotion) map.jumpTo(view);
  else map.flyTo({ ...view, duration: 1600 });
}

// Nhãn nào đè lên nhãn quan trọng hơn, hoặc bị mép bản đồ cắt, thì chỉ còn hình tròn.
function tidy() {
  const edge = box.getBoundingClientRect();
  const taken = [];
  const items = [...roomPins.values(), ...sightPins.values()]
    .sort((a, b) => b.rank - a.rank);
  for (const { node } of items) node.classList.remove('ghim-gon');
  const boxes = items.map(({ node, rank }) => ({ node, rank, circle: node.querySelector('.ghim-tron').getBoundingClientRect(), text: node.querySelector('.ghim-chu').getBoundingClientRect() }));
  const hits = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  for (const { node, rank, text } of boxes) {
    if (!text.width) continue;
    const covered = rank < 15 && boxes.some((other) => other.node !== node && hits(text, other.circle));
    const cut = text.left < edge.left || text.right > edge.right || text.top < edge.top || text.bottom > edge.bottom;
    if (covered || cut || taken.some((other) => hits(text, other))) node.classList.add('ghim-gon');
    else taken.push(text);
  }
}

function select(id, { focus = true, move = true } = {}) {
  if (!list) return;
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
  map.getSource('noi_diem').setData(collection(room ? data.sights.map((sight) =>
    feature('LineString', [lngLat(room.place), lngLat(sight)], { gan: sight.id === room.sights[0].id })) : []));
  if (options?.move === false) return;
  if (!room && nearSight) return look([lngLat(nearSight), lngLat(nearSight)], { ...options, maxZoom: 13.3 });
  if (!room) return look(START, options);
  const bounds = new library.LngLatBounds(lngLat(room.place), lngLat(room.place));
  for (const near of room.sights.slice(0, small ? 2 : 4)) bounds.extend(lngLat(data.sights.find((sight) => sight.id === near.id)));
  return look(bounds, options);
}

document.addEventListener('click', (event) => {
  const chosen = event.target.closest('[data-chon]');
  if (chosen) select(chosen.dataset.chon);
  if (event.target.closest('[data-ve]')) select(null);
  const flight = event.target.closest('[data-bay]');
  const sight = flight && data.sights.find((item) => item.id === flight.dataset.bay);
  if (sight && map) map[reducedMotion ? 'jumpTo' : 'flyTo']({ center: lngLat(sight), zoom: 14, pitch: 62 });
});

async function open() {
  // Bản đồ nhỏ ở trang phòng không có bảng, nên không tải danh sách chỗ ở.
  // Thiếu danh sách này thì phòng và điểm du lịch vẫn hiện bình thường.
  search?.addEventListener('input', findPlaces);
  const placesReady = search ? loadPlaces().catch(console.error) : Promise.resolve();
  if (selected) select(selected, { focus: false });
  library = await import('/maplibre/maplibre-gl.mjs?v=6.23.1');
  library.setWorkerUrl(`${location.origin}/maplibre/maplibre-gl-worker.mjs?v=6.23.1`);
  // Chữ trên bản đồ vẽ bằng phông của web, nên phải tải phông trước.
  await document.fonts.load('400 16px "Be Vietnam Pro"', 'aăĐườngSông').catch(() => {});

  const holder = document.createElement('div');
  box.prepend(holder);
  const created = new library.Map({
    container: holder, style: mapStyle(), bounds: START, pitch: 55, bearing: -15,
    minZoom: 10, maxZoom: 15.5, maxPitch: 75, maxBounds: AREA, renderWorldCopies: false,
    cooperativeGestures: window !== top, attributionControl: false,
    locale: {
      'Map.Title': 'Bản đồ địa hình Ninh Bình', 'Marker.Title': 'Điểm trên bản đồ',
      'NavigationControl.ZoomIn': 'Phóng to', 'NavigationControl.ZoomOut': 'Thu nhỏ', 'NavigationControl.ResetBearing': 'Quay về hướng bắc',
      'AttributionControl.ToggleAttribution': 'Nguồn dữ liệu bản đồ',
      'CooperativeGesturesHandler.WindowsHelpText': 'Giữ Ctrl và cuộn chuột để phóng to bản đồ',
      'CooperativeGesturesHandler.MacHelpText': 'Giữ ⌘ và cuộn để phóng to bản đồ',
      'CooperativeGesturesHandler.MobileHelpText': 'Dùng hai ngón tay để di chuyển bản đồ',
    },
  });
  created.addControl(new library.NavigationControl({ visualizePitch: true }), 'top-right');
  created.addControl(new library.AttributionControl({
    compact: small,
    customAttribution: 'Đường, sông © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a> | Ảnh: Copernicus Sentinel 2024 đã chỉnh sửa | Độ cao: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Tilezen Joerd</a>',
  }));

  await new Promise((resolve, reject) => {
    created.once('load', resolve);
    setTimeout(() => reject(new Error()), 30000);
  });
  map = created;
  placesReady.then(() => map.getSource('cho_o').setData(collection(places)));

  for (const sight of data.sights) {
    const item = pin(sight);
    item.marker = new library.Marker({ element: item.node, anchor: 'bottom', opacityWhenCovered: '1' }).setLngLat(lngLat(sight)).addTo(map);
    sightPins.set(sight.id, item);
  }
  const stacked = new Map();
  for (const room of data.rooms) {
    // Phòng giấu vị trí trong cùng ô lưới có tâm trùng nhau, nên xếp nhãn chồng lên trên.
    const key = lngLat(room.place).join();
    const level = stacked.get(key) ?? 0;
    stacked.set(key, level + 1);
    const item = pin({ name: room.price, photo: room.photo, className: 'ghim-phong' });
    item.price = room.price;
    item.node.addEventListener('click', () => select(room.id));
    item.marker = new library.Marker({ element: item.node, anchor: room.place.exact ? 'bottom' : 'center', offset: [0, -level * (small ? 80 : 100)], opacityWhenCovered: '1' })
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
  map.on('moveend', tidy);
  show(data.rooms.find((room) => room.id === selected), { instant: true });
  await new Promise((resolve) => { map.once('idle', resolve); setTimeout(resolve, 4000); });
  tidy();
  status.textContent = '';
  // Màn hình nhỏ: dòng ghi nguồn hiện đủ lúc đầu rồi thu về nút chữ i để không che bản đồ.
  if (small) setTimeout(() => {
    const credit = box.querySelector('.maplibregl-ctrl-attrib');
    credit.classList.remove('maplibregl-compact-show');
    credit.removeAttribute('open');
  }, 6000);
}

open().catch((error) => {
  console.error(error);
  status.textContent = 'Chưa mở được bản đồ lúc này. Bạn vẫn xem được thông tin phòng và khoảng cách.';
});
