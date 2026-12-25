// Phần dùng chung của bản đồ địa hình 3D miễn phí. Mọi tệp đều nằm trên chính máy chủ này.

const VERSION = new URL(import.meta.url).search;
const { ring } = await import(`/ghim.js${VERSION}`);

export const GOLD = '#f2b705';
export const small = innerWidth < 736;
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Vùng có dữ liệu trong public/ban-do-nen: [tây, nam, đông, bắc].
// Hai khung nằm lọt trong các ô đã cắt một chút, để không gọi nhầm ô kế bên.
const AREA = [105.4689, 19.9735, 106.1717, 20.6326];
const DETAIL = [105.79840, 20.13850, 106.03990, 20.36520];

export const collection = (features) => ({ type: 'FeatureCollection', features });
export const feature = (type, coordinates, properties = {}) => ({ type: 'Feature', properties, geometry: { type, coordinates } });
export const lngLat = ({ lat, lng }) => [lng, lat];
export const names = (id, source, filter, layout, paint) => ({
  id, source, type: 'symbol', ...(filter !== true && { filter }),
  layout: { 'text-field': ['get', 'ten'], 'text-font': ['Be Vietnam Pro'], ...layout },
  paint: { 'text-halo-width': 1.4, ...paint },
});

// `lines` nằm dưới tên đường, `dots` nằm trên.
function mapStyle({ rooms, sights, sources, lines = [], dots = [] }) {
  const file = (path) => `${location.origin}/ban-do-nen/${path}${VERSION}`;
  const byRank = (...widths) => ['match', ['get', 'c'], 3, widths[0], 2, widths[1], 1, widths[2], widths[3]];
  // Màn hình nhỏ dùng ô độ cao thưa hơn một bậc: tải ít hơn nhiều, núi vẫn rõ khi bay gần.
  const heights = { type: 'raster-dem', encoding: 'terrarium', tiles: [file('dia-hinh/{z}/{x}/{y}.webp')], tileSize: small ? 512 : 256, minzoom: 8, maxzoom: 12, bounds: AREA };
  const alongLine = { 'symbol-placement': 'line', 'text-pitch-alignment': 'viewport' };
  return {
    version: 8,
    sources: {
      xa: { type: 'raster', tiles: [file('anh/{z}/{x}/{y}.webp')], tileSize: 256, minzoom: 8, maxzoom: 11, bounds: AREA },
      gan: { type: 'raster', tiles: [file('anh/{z}/{x}/{y}.webp')], tileSize: 256, minzoom: 12, maxzoom: 14, bounds: DETAIL },
      cao: heights,
      bong: heights,
      duong: { type: 'geojson', data: file('duong.json') },
      song: { type: 'geojson', data: file('song.json') },
      noi: { type: 'geojson', data: file('noi.json') },
      vung: { type: 'geojson', data: collection(rooms.filter((room) => !room.place.exact)
        .map((room) => feature('Polygon', [ring(room.place).map(lngLat)], { id: room.id }))) },
      ...sources,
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
      ...lines,
      names('ten-song', 'song', ['==', ['geometry-type'], 'LineString'], { ...alongLine, 'text-size': 12, 'symbol-spacing': 400 }, { 'text-color': '#d5f1f5', 'text-halo-color': '#17484f' }),
      { ...names('ten-duong', 'duong', ['>=', ['get', 'c'], 2], { ...alongLine, 'text-size': 11, 'symbol-spacing': 450 }, { 'text-color': '#ffffff', 'text-halo-color': '#33443f' }), minzoom: 12.5 },
      ...dots,
      // Tên xã nằm ngay dưới ghim điểm du lịch thì bỏ, để hai dòng chữ không đè nhau.
      names('ten-noi', 'noi', ['>', ['distance', { type: 'MultiPoint', coordinates: sights.map(lngLat) }], 2000], { 'text-size': 12.5 }, { 'text-color': '#ffffff', 'text-halo-color': '#22332f' }),
    ],
  };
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

export async function openMap({ box, bounds, cooperative, ...content }) {
  if (!document.querySelector('link[href^="/maplibre/"]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/maplibre/maplibre-gl.css?v=6.23.1';
    document.head.append(css);
  }
  const library = await import('/maplibre/maplibre-gl.mjs?v=6.23.1');
  library.setWorkerUrl(`${location.origin}/maplibre/maplibre-gl-worker.mjs?v=6.23.1`);
  // Chữ trên bản đồ vẽ bằng phông của web, nên phải tải phông trước.
  await document.fonts.load('400 16px "Be Vietnam Pro"', 'aăĐườngSông').catch(() => {});

  const holder = document.createElement('div');
  box.prepend(holder);
  const map = new library.Map({
    container: holder, style: mapStyle(content), bounds, pitch: 55, bearing: -15,
    minZoom: 10, maxZoom: 15.5, maxPitch: 75, maxBounds: AREA, renderWorldCopies: false,
    pixelRatio: Math.min(devicePixelRatio, 2),
    cooperativeGestures: cooperative, attributionControl: false,
    locale: {
      'Map.Title': 'Bản đồ địa hình Ninh Bình', 'Marker.Title': 'Điểm trên bản đồ',
      'NavigationControl.ZoomIn': 'Phóng to', 'NavigationControl.ZoomOut': 'Thu nhỏ', 'NavigationControl.ResetBearing': 'Quay về hướng bắc',
      'AttributionControl.ToggleAttribution': 'Nguồn dữ liệu bản đồ',
      'CooperativeGesturesHandler.WindowsHelpText': 'Giữ Ctrl và cuộn chuột để phóng to bản đồ',
      'CooperativeGesturesHandler.MacHelpText': 'Giữ ⌘ và cuộn để phóng to bản đồ',
      'CooperativeGesturesHandler.MobileHelpText': 'Dùng hai ngón tay để di chuyển bản đồ',
    },
  });
  map.addControl(new library.NavigationControl({ visualizePitch: true, showCompass: !small }), 'top-right');
  map.addControl(new library.AttributionControl({
    compact: small,
    customAttribution: 'Đường, sông © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a> | Ảnh: Copernicus Sentinel 2024 đã chỉnh sửa | Độ cao: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Tilezen Joerd</a>',
  }));
  // Kiểu bản đồ xong là vẽ được đường và ghim. Ảnh vệ tinh hiện dần sau đó, khách không phải chờ hết.
  await new Promise((resolve) => { map.once('style.load', resolve); });
  easeSlowPhone(map);
  // Màn hình nhỏ: dòng ghi nguồn hiện đủ lúc đầu rồi thu về nút chữ i để không che bản đồ.
  if (small) setTimeout(() => {
    const credit = box.querySelector('.maplibregl-ctrl-attrib');
    credit.classList.remove('maplibregl-compact-show');
    credit.removeAttribute('open');
  }, 6000);
  return { map, library };
}

export const settled = (map) => new Promise((resolve) => {
  map.once('idle', resolve);
  setTimeout(resolve, 4000);
});

// Đưa máy quay tới khung chứa đủ các điểm, nhìn nghiêng để thấy núi.
export function look(map, bounds, { instant = false, maxZoom = 14 } = {}) {
  const tall = map.getContainer().clientHeight > 420;
  const padding = tall && !small ? { top: 110, bottom: 60, left: 90, right: 90 } : { top: 60, bottom: 62, left: 45, right: 45 };
  const camera = map.cameraForBounds(bounds, { padding, bearing: -15, maxZoom });
  const view = { center: camera.center, zoom: camera.zoom, bearing: -15, pitch: 55 };
  if (instant || reducedMotion) map.jumpTo(view);
  else map.flyTo({ ...view, duration: 1600 });
}

// Mỗi nhãn thử lần lượt dưới, phải, trái, trên hình tròn. Không chỗ nào trống thì chỉ còn hình tròn.
const SIDES = ['duoi', 'phai', 'trai', 'tren'];
export function tidy(box, pins) {
  const edge = box.getBoundingClientRect();
  const items = [...pins].sort((a, b) => b.rank - a.rank).map(({ node }) => {
    node.classList.remove('ghim-gon');
    const { width, height } = node.querySelector('.ghim-chu').getBoundingClientRect();
    return { node, width, height, circle: node.querySelector('.ghim-tron').getBoundingClientRect() };
  });
  const taken = [...box.querySelectorAll('.maplibregl-ctrl, button[data-bay-thu]')].map((node) => node.getBoundingClientRect());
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

// Phòng giấu vị trí trong cùng ô lưới có tâm trùng nhau, nên xếp nhãn chồng lên trên.
export function stackLevels(rooms) {
  const used = new Map();
  return rooms.map((room) => {
    const key = lngLat(room.place).join();
    const level = used.get(key) ?? 0;
    used.set(key, level + 1);
    return level;
  });
}
