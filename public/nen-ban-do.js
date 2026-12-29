// Phần dùng chung của bản đồ miễn phí. Mọi tệp đều nằm trên chính máy chủ này.
// Có hai kiểu nhìn: bản đồ đường phố phẳng, và ảnh vệ tinh trên địa hình 3D.

const VERSION = new URL(import.meta.url).search;
const [{ ring }, { t }] = await Promise.all([import(`/ghim.js${VERSION}`), import(`/tieng.js${VERSION}`)]);

export const BLUE = '#0b63e5';
export const small = innerWidth < 736;
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Vùng có dữ liệu trong public/ban-do-nen: [tây, nam, đông, bắc].
// Hai khung nằm lọt trong các ô đã cắt một chút, để không gọi nhầm ô kế bên.
const AREA = [105.4689, 19.9735, 106.1717, 20.6326];
const DETAIL = [105.79840, 20.13850, 106.03990, 20.36520];
const STREETS = [105.6901, 20.0601, 106.1715, 20.5899];

export const collection = (features) => ({ type: 'FeatureCollection', features });
export const feature = (type, coordinates, properties = {}) => ({ type: 'Feature', properties, geometry: { type, coordinates } });
export const lngLat = ({ lat, lng }) => [lng, lat];
export const names = (id, source, filter, layout, paint) => ({
  id, source, type: 'symbol', ...(filter !== true && { filter }),
  layout: { 'text-field': ['get', 'ten'], 'text-font': ['Be Vietnam Pro'], ...layout },
  paint: { 'text-halo-width': 1.4, ...paint },
});

const GROUND = ['match', ['get', 'k'], 'dan', '#ebeae2', 'xuong', '#e7e5e8', 'ruong', '#e7efd6', 'dam', '#d5e9dd', 'rung', '#c6e2be', 'vuon', '#cfe9c6', 'cong', '#e6e8f0', 'mo', '#dfe5d5', '#f3f2ec'];
// Bề rộng đường theo hạng, ở các mức phóng 10, 14 và 17.
const byRank = (...widths) => ['match', ['get', 'c'], 4, widths[0], 3, widths[1], 2, widths[2], 1, widths[3], 0, widths[4], widths[5]];
const roadWidth = (extra) => ['interpolate', ['exponential', 1.5], ['zoom'],
  10, byRank(2 + extra, 1.2 + extra / 2, 0.6, 0.4, 0.2, 0.2),
  14, byRank(7 + extra, 5.5 + extra, 4 + extra, 2.8 + extra, 2 + extra, 0.8),
  17, byRank(22 + extra, 19 + extra, 16 + extra, 12 + extra, 10 + extra, 2.5)];
const ROUND = { 'line-cap': 'round', 'line-join': 'round' };

// `kieu` trong metadata: lớp chỉ thuộc bản đồ phẳng (phang) hoặc chỉ thuộc ảnh vệ tinh (ve-tinh).
const flat = (layer) => ({ ...layer, metadata: { kieu: 'phang' } });
const photo = (layer) => ({ ...layer, layout: { ...layer.layout, visibility: 'none' }, metadata: { kieu: 've-tinh' } });
// Màu chữ của từng lớp tên: [chữ, viền] trên bản đồ phẳng, rồi trên ảnh vệ tinh.
const INK = {
  'ten-song': ['#2b7a94', '#e3f3f7', '#d5f1f5', '#17484f'],
  'ten-duong': ['#56635f', '#ffffff', '#ffffff', '#33443f'],
  'ten-thon': ['#6b7874', '#ffffff', '#ffffff', '#22332f'],
  'ten-xa': ['#33443f', '#ffffff', '#ffffff', '#22332f'],
};

const CREDIT = `© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noopener">Overture Maps</a>, Microsoft, Google Open Buildings | ${t`Ảnh: Copernicus Sentinel 2024 đã chỉnh sửa`} | ${t`Độ cao`}: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Tilezen Joerd</a>`;

// `lines` nằm dưới tên đường, `dots` nằm trên.
function mapStyle({ sights, sources, tiles, lines = [], dots = [] }) {
  const file = (path) => `${location.origin}/ban-do-nen/${path}?v=${tiles}`;
  // Màn hình nhỏ dùng ô độ cao thưa hơn một bậc: tải ít hơn nhiều, núi vẫn rõ khi bay gần.
  const heights = { type: 'raster-dem', encoding: 'terrarium', tiles: [file('dia-hinh/{z}/{x}/{y}.webp')], tileSize: small ? 512 : 256, minzoom: 8, maxzoom: 12, bounds: AREA };
  const alongLine = { 'symbol-placement': 'line', 'text-pitch-alignment': 'viewport' };
  const street = (layer) => ({ source: 'pho', type: 'line', layout: ROUND, ...layer });
  // Tên nằm ngay dưới ghim điểm du lịch thì bỏ, để hai dòng chữ không đè nhau.
  const clear = ['>', ['distance', { type: 'MultiPoint', coordinates: sights.map(lngLat) }], 1500];
  const place = (id, rank, size) => names(id, 'noi', ['all', ['==', ['get', 'r'], rank], clear], { 'text-size': size, 'text-max-width': 7, 'text-padding': 8 });
  return {
    version: 8,
    transition: { duration: 150, delay: 0 },
    sources: {
      pho: { type: 'vector', tiles: [file('o/{z}/{x}/{y}.pbf')], minzoom: 10, maxzoom: 14, bounds: STREETS },
      xa: { type: 'raster', tiles: [file('anh/{z}/{x}/{y}.webp')], tileSize: 256, minzoom: 8, maxzoom: 11, bounds: AREA },
      gan: { type: 'raster', tiles: [file('anh/{z}/{x}/{y}.webp')], tileSize: 256, minzoom: 12, maxzoom: 14, bounds: DETAIL },
      cao: heights,
      bong: heights,
      noi: { type: 'geojson', data: file('noi.json') },
      vung: { type: 'geojson', data: collection([]) },
      ...sources,
    },
    layers: [
      { id: 'nen', type: 'background', paint: { 'background-color': '#f3f2ec' } },
      photo({ id: 'xa', source: 'xa', type: 'raster' }),
      photo({ id: 'gan', source: 'gan', type: 'raster', minzoom: 11.5 }),
      photo({ id: 'bong', source: 'bong', type: 'hillshade', paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#10261f', 'hillshade-highlight-color': '#f4f1d8', 'hillshade-accent-color': '#1d3a2f' } }),
      photo({ id: 'nuoc-ve-tinh', source: 'pho', 'source-layer': 'nuoc', type: 'fill', paint: { 'fill-color': '#5fa3ad', 'fill-opacity': 0.45 } }),
      flat({ id: 'dat', source: 'pho', 'source-layer': 'dat', type: 'fill', paint: { 'fill-color': GROUND } }),
      // Núi tô xanh theo độ cao và đổ bóng nhẹ, để nhìn bản đồ phẳng vẫn biết đâu là núi.
      flat({ id: 'nui', source: 'bong', type: 'color-relief', paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'],
        14, 'rgba(198, 226, 190, 0)', 32, 'rgba(198, 226, 190, 0.85)', 120, 'rgba(172, 210, 163, 0.95)', 400, '#93c08c'] } }),
      flat({ id: 'bong-nhe', source: 'bong', type: 'hillshade', paint: { 'hillshade-exaggeration': 0.32, 'hillshade-shadow-color': '#5d8a68', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#86ab88' } }),
      flat({ id: 'nuoc', source: 'pho', 'source-layer': 'nuoc', type: 'fill', paint: { 'fill-color': '#9ad6e8' } }),
      flat(street({ id: 'kenh', 'source-layer': 'song', paint: { 'line-color': '#9ad6e8', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.6, 14, ['case', ['==', ['get', 's'], 1], 2.5, 1.2]] } })),
      flat({ id: 'nha', source: 'pho', 'source-layer': 'nha', type: 'fill', minzoom: 14, paint: { 'fill-color': '#dfddd3', 'fill-outline-color': '#cdcabd', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.6, 1] } }),
      flat(street({ id: 'duong-vien', 'source-layer': 'duong', filter: ['>=', ['get', 'c'], 0], paint: { 'line-color': ['match', ['get', 'c'], 4, '#dcae45', '#cfd3cb'], 'line-width': roadWidth(1.6) } })),
      flat(street({ id: 'duong', 'source-layer': 'duong', layout: { ...ROUND, 'line-sort-key': ['get', 'c'] }, paint: { 'line-color': ['match', ['get', 'c'], 4, '#fbdc86', -1, '#d8d6c8', '#ffffff'], 'line-width': roadWidth(0) } })),
      photo(street({ id: 'duong-ve-tinh', 'source-layer': 'duong', filter: ['>=', ['get', 'c'], 0], paint: {
        'line-color': byRank('#ffe9a8', '#fff6dc', '#ffffff', '#ffffff', '#ffffff', '#ffffff'),
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, byRank(0.75, 0.6, 0.25, 0, 0, 0), 14, byRank(0.85, 0.8, 0.65, 0.45, 0.25, 0)],
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, byRank(1.4, 0.9, 0.4, 0.2, 0, 0), 15, byRank(6, 4.5, 3, 2, 1.2, 0)],
      } })),
      { id: 'vung', source: 'vung', type: 'fill', paint: { 'fill-color': BLUE, 'fill-opacity': 0.14 } },
      { id: 'vung-vien', source: 'vung', type: 'line', paint: { 'line-color': BLUE, 'line-width': 2 } },
      ...lines,
      { ...names('ten-song', 'pho', ['has', 'ten'], { ...alongLine, 'text-size': 12, 'symbol-spacing': 350 }), 'source-layer': 'song' },
      { ...names('ten-duong', 'pho', ['all', ['has', 'ten'], ['>=', ['get', 'c'], ['step', ['zoom'], 3, 14, 1, 15, 0]]], { ...alongLine, 'text-size': 11, 'symbol-spacing': 350 }), 'source-layer': 'duong', minzoom: 12.5 },
      { ...place('ten-thon', 2, 11.5), minzoom: 12.8 },
      { ...place('ten-xa', 1, ['interpolate', ['linear'], ['zoom'], 10, 12, 14, 15]), maxzoom: 15 },
      ...dots,
    ],
  };
}

// Đổi giữa bản đồ phẳng và vệ tinh 3D. Lớp đang ẩn thì trình duyệt không tải ô của nó.
export const relief = (map) => (map.flat ? map.satellite : Boolean(map.getTerrain()));
export function setRelief(map, on, { move = true } = {}) {
  if (map.flat) return map.showPhoto(on);
  for (const { id, metadata } of map.getStyle().layers) {
    if (metadata?.kieu) map.setLayoutProperty(id, 'visibility', (metadata.kieu === 've-tinh') === on ? 'visible' : 'none');
  }
  for (const [id, colors] of Object.entries(INK)) {
    if (!map.getLayer(id)) continue;
    map.setPaintProperty(id, 'text-color', colors[on ? 2 : 0]);
    map.setPaintProperty(id, 'text-halo-color', colors[on ? 3 : 1]);
  }
  map.setPaintProperty('nen', 'background-color', on ? '#546854' : '#f3f2ec');
  map.setTerrain(on ? { source: 'cao', exaggeration: 2 } : null);
  map.setSky(on ? {
    'sky-color': '#8fb9c9', 'horizon-color': '#dfe9e4', 'fog-color': '#cfddd7',
    'fog-ground-blend': 0.75, 'horizon-fog-blend': 0.6, 'sky-horizon-blend': 0.7,
  } : undefined);
  map.setMaxZoom(on ? 15.5 : 17.5);
  // Bản đồ phẳng luôn quay về hướng bắc, để hai ngón tay chỉ phóng to thu nhỏ, không làm xoay lệch.
  for (const turn of [map.touchPitch, map.dragRotate]) turn[on ? 'enable' : 'disable']();
  map.touchZoomRotate[on ? 'enableRotation' : 'disableRotation']();
  map.getContainer().parentElement.classList.toggle('bd-ve-tinh', on);
  if (move) map[reducedMotion ? 'jumpTo' : 'easeTo']({ pitch: on ? 55 : 0, bearing: on ? -15 : 0, duration: 700 });
}

// Khu vực quanh một chỗ ở. Tâm đã được xê dịch từ máy chủ.
export function showArea(map, place) {
  map.getSource('vung').setData(collection(place?.radius ? [feature('Polygon', [ring(place).map(lngLat)])] : []));
}

// Khung chứa đủ các điểm, dạng [[tây, nam], [đông, bắc]]. Bỏ qua điểm nằm ngoài vùng có ảnh.
export function boundsOf(points) {
  const inside = points.filter(([lng, lat]) => lng > AREA[0] && lng < AREA[2] && lat > AREA[1] && lat < AREA[3]);
  const lngs = inside.map(([lng]) => lng);
  const lats = inside.map(([, lat]) => lat);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

// Máy yếu vẽ giật khi bản đồ chuyển động thì giảm độ nét, để kéo và bay mượt hơn.
function easeSlowPhone(map) {
  let frames = 0;
  let slow = 0;
  let last = 0;
  const watch = () => {
    const now = performance.now();
    const gap = now - last;
    last = now;
    if (gap > 500) return;
    frames += 1;
    if (gap > 45) slow += 1;
    if (frames < 40) return;
    if (slow > 20) {
      map.setPixelRatio(1);
      map.off('render', watch);
    }
    frames = 0;
    slow = 0;
  };
  if (map.getPixelRatio() > 1) map.on('render', watch);
}

// Khách bật tiết kiệm dữ liệu hoặc đang dùng mạng rất chậm thì không tự tải bản đồ.
const network = navigator.connection;
export const askFirst = Boolean(network?.saveData || /2g/.test(network?.effectiveType ?? ''));

// Mạng chập chờn hoặc máy chủ đang khởi động lại thì thử tải thêm vài lần. Mỗi lần một đường dẫn khác,
// vì trình duyệt nhớ lần tải hỏng của cùng một đường dẫn.
async function load(path) {
  for (const [i, pause] of [2, 5, 10, 0].entries()) {
    try {
      return await import(i ? `${path}&lan=${i}` : path);
    } catch (error) {
      if (!pause) throw error;
      await new Promise((resolve) => { setTimeout(resolve, pause * 1000); });
    }
  }
}

// MapLibre cần WebGL 2. Máy tắt tăng tốc đồ hoạ thì không có, khi đó dùng bản đồ vẽ bằng canvas thường.
function canDraw3D() {
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

async function openSimple(options) {
  const { openFlat } = await load(`/ban-do-2d.js${VERSION}`);
  return openFlat({ ...options, area: AREA, detail: DETAIL, credit: CREDIT });
}

export async function openMap(options) {
  if (!canDraw3D()) return openSimple(options);
  const { box, bounds, cooperative, ...content } = options;
  if (!document.querySelector('link[href^="/maplibre/"]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/maplibre/maplibre-gl.css?v=6.23.1';
    document.head.append(css);
  }
  const library = await load('/maplibre/maplibre-gl.mjs?v=6.23.1');
  library.setWorkerUrl(`${location.origin}/maplibre/maplibre-gl-worker.mjs?v=6.23.1`);
  // Chữ trên bản đồ vẽ bằng phông của web, nên phải tải phông trước.
  await document.fonts.load('400 16px "Be Vietnam Pro"', 'aăĐườngSông').catch(() => {});

  const compact = innerWidth < 960;
  const holder = document.createElement('div');
  box.prepend(holder);
  let map;
  try {
    map = new library.Map({
      container: holder, style: mapStyle(content), bounds, fadeDuration: 120, refreshExpiredTiles: false,
      minZoom: 9.8, maxPitch: 75, maxBounds: AREA, renderWorldCopies: false,
      pixelRatio: Math.min(devicePixelRatio, 2),
      cooperativeGestures: cooperative, attributionControl: false,
      locale: {
        'Map.Title': t`Bản đồ Ninh Bình`, 'Marker.Title': t`Điểm trên bản đồ`,
        'NavigationControl.ZoomIn': t`Phóng to`, 'NavigationControl.ZoomOut': t`Thu nhỏ`, 'NavigationControl.ResetBearing': t`Quay về hướng bắc`,
        'AttributionControl.ToggleAttribution': t`Nguồn dữ liệu bản đồ`,
        'CooperativeGesturesHandler.WindowsHelpText': t`Giữ Ctrl và cuộn chuột để phóng to bản đồ`,
        'CooperativeGesturesHandler.MacHelpText': t`Giữ ⌘ và cuộn để phóng to bản đồ`,
        'CooperativeGesturesHandler.MobileHelpText': t`Dùng hai ngón tay để di chuyển bản đồ`,
        'GeolocateControl.FindMyLocation': t`Vị trí của tôi`, 'GeolocateControl.LocationNotAvailable': t`Không lấy được vị trí của bạn`,
      },
    });
  } catch (error) {
    // Có WebGL nhưng không khởi động được, thường do trình điều khiển màn hình.
    console.warn(error);
    holder.remove();
    return openSimple(options);
  }
  // Vuốt rồi thả tay thì bản đồ trôi thêm một đoạn rồi dừng êm.
  map.dragPan.enable({ linearity: 0.25, deceleration: 1700, maxSpeed: 2200 });
  map.addControl(new library.AttributionControl({
    compact,
    customAttribution: CREDIT,
  }));
  // Điện thoại phóng to bằng hai ngón hoặc chạm đúp, không cần nút.
  if (!small) map.addControl(new library.NavigationControl({ visualizePitch: true }), 'bottom-right');
  // Kiểu bản đồ xong là vẽ được đường và ghim. Nền hiện dần sau đó, khách không phải chờ hết.
  await new Promise((resolve) => { map.once('style.load', resolve); });
  setRelief(map, false, { move: false });
  easeSlowPhone(map);
  // Màn hình nhỏ: dòng ghi nguồn hiện đủ lúc đầu rồi thu về nút chữ i để không che bản đồ.
  if (compact) setTimeout(() => {
    const credit = box.querySelector('.maplibregl-ctrl-attrib');
    credit.classList.remove('maplibregl-compact-show');
    credit.removeAttribute('open');
  }, 6000);
  return { map, library };
}

// Không mở được bản đồ, thường do mạng: báo cho khách và cho bấm thử lại.
export function sayFailed(status, text, error) {
  const why = document.createElement('small');
  why.textContent = t`Lỗi: ${String(error?.message ?? error).slice(0, 140)}`;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'nut';
  button.textContent = t`Tải lại trang`;
  button.addEventListener('click', () => location.reload());
  const line = document.createElement('span');
  line.textContent = text;
  status.replaceChildren(line, button, why);
}

export const settled = (map) => new Promise((resolve) => {
  map.once('idle', resolve);
  setTimeout(resolve, 4000);
});

// Đưa máy quay tới khung chứa đủ các điểm. `padding` là phần bản đồ bị bảng thông tin che.
export function look(map, bounds, { instant = false, maxZoom = 14, padding = {} } = {}) {
  const on = relief(map);
  const roomy = map.getContainer().clientHeight > 420 && !small;
  const edge = roomy ? { top: on ? 110 : 70, bottom: 60, left: 90, right: 90 } : { top: on ? 60 : 38, bottom: 50, left: 45, right: 45 };
  for (const [side, value] of Object.entries(padding)) edge[side] += value;
  const camera = map.cameraForBounds(bounds, { padding: edge, bearing: on ? -15 : 0, maxZoom });
  if (!camera) return;
  const view = { center: camera.center, zoom: camera.zoom, bearing: on ? -15 : 0, pitch: on ? 55 : 0 };
  if (instant || reducedMotion) map.jumpTo(view);
  else map.flyTo({ ...view, duration: 900 });
}

// Nút đổi giữa bản đồ và vệ tinh 3D.
export function reliefButton(map, button) {
  const write = () => {
    const on = relief(map);
    button.querySelector('span').textContent = on ? t`Bản đồ` : map.flat ? t`Vệ tinh` : t`Vệ tinh 3D`;
    button.classList.toggle('bd-lop-phang', on);
  };
  button.hidden = false;
  button.addEventListener('click', () => { setRelief(map, !relief(map)); write(); });
  write();
  return write;
}

// Mỗi nhãn thử lần lượt phải, dưới, trái, trên hình tròn. Không chỗ nào trống thì chỉ còn hình tròn.
const SIDES = ['phai', 'duoi', 'trai', 'tren'];
export function tidy(box, pins) {
  const edge = (box.querySelector('#ban-do') ?? box).getBoundingClientRect();
  const shown = [...pins].filter(({ node }) => node.offsetParent).sort((a, b) => b.rank - a.rank);
  const items = shown.map(({ node }) => {
    node.classList.remove('ghim-gon');
    const label = node.classList.contains('ghim-phong') ? { width: 0, height: 0 } : node.querySelector('.ghim-chu').getBoundingClientRect();
    return { node, width: label.width, height: label.height, circle: (label.width ? node.querySelector('.ghim-tron') : node).getBoundingClientRect() };
  });
  const taken = [...box.querySelectorAll('.maplibregl-ctrl, [data-tren-ban-do]')].map((node) => node.getBoundingClientRect());
  const hits = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  for (const { node, width, height, circle } of items) {
    if (!width) continue;
    const middle = { left: (circle.left + circle.right - width) / 2, top: (circle.top + circle.bottom - height) / 2 };
    const spots = {
      duoi: { ...middle, top: circle.bottom + 3 }, phai: { ...middle, left: circle.right + 3 },
      trai: { ...middle, left: circle.left - width - 3 }, tren: { ...middle, top: circle.top - height - 3 },
    };
    const side = SIDES.find((name) => {
      const spot = { ...spots[name], right: spots[name].left + width, bottom: spots[name].top + height };
      const free = spot.left >= edge.left && spot.right <= edge.right && spot.top >= edge.top && spot.bottom <= edge.bottom
        && !taken.some((other) => hits(spot, other)) && !items.some((other) => other.node !== node && hits(spot, other.circle));
      if (free) taken.push(spot);
      return free;
    });
    node.classList.toggle('ghim-gon', !side);
    for (const name of SIDES) node.classList.toggle(`ghim-${name}`, name === side);
  }
}

// Phòng trong cùng ô lưới có tâm trùng nhau, nên xếp nhãn chồng lên trên.
export function stackLevels(rooms) {
  const used = new Map();
  return rooms.map((room) => {
    const key = lngLat(room.place).join();
    const level = used.get(key) ?? 0;
    used.set(key, level + 1);
    return level;
  });
}
