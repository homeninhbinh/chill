// Bản đồ Google. Dữ liệu trong trang chỉ có vị trí công khai: phòng giấu vị trí đã được làm tròn từ máy chủ.

const data = JSON.parse(document.getElementById('du-lieu').textContent);
const box = document.getElementById('ban-do');
const status = document.getElementById('bd-bao');
const GOLD = '#f2b705';
// Chừa chỗ phía trên cho ghim, vì ghim cao hơn điểm nó chỉ vào.
const margin = innerWidth < 736 ? { top: 64, right: 32, bottom: 24, left: 32 } : 70;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let failed = false;
function fail(text = 'Chưa mở được bản đồ lúc này.') {
  failed = true;
  status.textContent = `${text} Bạn vẫn xem được thông tin phòng và khoảng cách trong bảng bên cạnh.`;
}

function pin({ name, label, photo, icon, className = '' }) {
  const node = document.createElement('div');
  node.className = `ghim ${className}`;
  let circle;
  if (photo) {
    circle = document.createElement('img');
    circle.src = `/anh/${photo}`;
    circle.alt = '';
  } else {
    circle = document.createElement('span');
    if (icon) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.innerHTML = icon; // Biểu tượng cố định trong lib/views.js.
      circle.append(svg);
    }
  }
  circle.className = 'ghim-tron';
  const text = document.createElement('span');
  text.className = 'ghim-chu';
  text.textContent = name;
  const distance = document.createElement('b');
  distance.textContent = label ?? '';
  distance.hidden = !label;
  text.append(distance);
  node.append(circle, text);
  return {
    node,
    setName(value) { text.firstChild.data = value; },
    setDistance(value, nearest) {
      distance.textContent = value ?? '';
      distance.hidden = !value;
      node.classList.toggle('ghim-gan', Boolean(nearest));
    },
  };
}

// Điểm trên vòng tròn quanh vị trí đã làm tròn.
function ring({ lat, lng, radius }) {
  const north = radius / 111320;
  const east = north / Math.cos(lat * Math.PI / 180);
  return Array.from({ length: 49 }, (_, i) => {
    const angle = (i / 48) * 2 * Math.PI;
    return { lat: lat + north * Math.sin(angle), lng: lng + east * Math.cos(angle) };
  });
}

async function loadGoogle() {
  const response = await fetch(`/api/mo/${data.kind}`, { method: 'POST' });
  const access = await response.json();
  if (!response.ok) throw new Error(access.error);
  window.gm_authFailure = () => fail();
  await new Promise((resolve, reject) => {
    window.banDoSanSang = resolve;
    const script = document.createElement('script');
    const query = new URLSearchParams({ key: access.key, v: 'weekly', loading: 'async', language: 'vi', region: 'VN', callback: 'banDoSanSang' });
    script.src = `https://maps.googleapis.com/maps/api/js?${query}`;
    script.nonce = document.querySelector('script[nonce]').nonce;
    script.onerror = () => reject(new Error());
    document.head.append(script);
    setTimeout(() => reject(new Error()), 15000);
  });
  return access;
}

async function overview() {
  let map = null;
  let library = null;
  let lines = [];
  const sightPins = new Map();
  const roomPins = new Map();
  const articles = [...document.querySelectorAll('[data-phong]')];
  const list = document.querySelector('[data-danh-sach]');

  function look(center, range, tilt = 60) {
    const camera = { center: { lat: center.lat, lng: center.lng, altitude: 0 }, range, tilt, heading: 0 };
    if (reducedMotion) Object.assign(map, camera);
    else map.flyCameraTo({ endCamera: camera, durationMillis: 1400 });
  }

  function select(id, { focus = true } = {}) {
    const room = data.rooms.find((item) => item.id === id);
    list.hidden = Boolean(room);
    for (const article of articles) article.hidden = article.dataset.phong !== id;
    if (focus) (room ? articles.find((article) => !article.hidden) : list).querySelector('h1').focus();
    document.querySelector('.bd-bang').scrollTop = 0;
    if (!map) return;
    for (const line of lines) line.remove();
    lines = [];
    for (const [sightId, item] of sightPins) {
      const index = room ? room.sights.findIndex((sight) => sight.id === sightId) : -1;
      item.setDistance(room?.sights[index].label, index === 0);
    }
    // Chưa chọn thì nhãn là giá; đã chọn thì phòng đó hiện tên, các phòng khác thu nhỏ.
    for (const [roomId, item] of roomPins) {
      const chosen = roomId === id;
      item.setName(chosen ? room.name : item.price);
      item.setDistance(chosen && !room.place.exact ? 'quanh khu vực này' : null);
      item.node.classList.toggle('ghim-an', Boolean(room) && !chosen);
      item.marker.style.zIndex = chosen ? 2 : 1;
    }
    if (!room) {
      look(START.center, START.range, START.tilt);
      return;
    }
    lines = data.sights.map((sight) => new library.Polyline3DElement({
      path: [room.place, sight].map(({ lat, lng }) => ({ lat, lng })),
      strokeColor: GOLD, strokeWidth: sight.id === room.sights[0].id ? 7 : 3, drawsOccludedSegments: true,
    }));
    map.append(...lines);
    look(room.place, Math.max(5000, room.sights[3].km * 3200));
  }

  const middle = (key) => (Math.min(...data.sights.map((s) => s[key])) + Math.max(...data.sights.map((s) => s[key]))) / 2;
  const START = { center: { lat: middle('lat'), lng: middle('lng') }, range: 19000, tilt: 55 };

  document.addEventListener('click', (event) => {
    const chosen = event.target.closest('[data-chon]');
    if (chosen) select(chosen.dataset.chon);
    if (event.target.closest('[data-ve]')) select(null);
  });
  if (data.selected) select(data.selected, { focus: false });

  await loadGoogle();
  library = await google.maps.importLibrary('maps3d');
  // SATELLITE không có nhãn, nên không hiện tên khách sạn hay quán xá của Google.
  map = new library.Map3DElement({
    mode: 'SATELLITE', gestureHandling: 'COOPERATIVE',
    center: { ...START.center, altitude: 0 }, range: START.range, tilt: START.tilt, heading: 0,
    description: 'Bản đồ địa hình Ninh Bình với các phòng và điểm du lịch',
  });
  map.addEventListener('gmp-error', () => fail());

  for (const sight of data.sights) {
    const item = pin(sight);
    const marker = new library.MarkerElement({ position: { lat: sight.lat, lng: sight.lng }, title: sight.name });
    marker.append(item.node);
    map.append(marker);
    sightPins.set(sight.id, item);
  }
  const stacked = new Map();
  for (const room of data.rooms) {
    const { lat, lng, exact } = room.place;
    if (!exact) {
      const area = new library.Polygon3DInteractiveElement({
        path: ring(room.place), strokeColor: GOLD, strokeWidth: 4, fillColor: `${GOLD}55`, drawsOccludedSegments: true,
      });
      area.addEventListener('gmp-click', () => select(room.id));
      map.append(area);
    }
    // Phòng giấu vị trí trong cùng ô lưới có tâm trùng nhau, nên xếp nhãn chồng lên trên.
    const key = `${lat},${lng}`;
    const level = stacked.get(key) ?? 0;
    stacked.set(key, level + 1);
    const marker = new library.MarkerInteractiveElement({
      position: { lat, lng }, title: exact ? room.name : `${room.name}, vị trí gần đúng`,
      anchorTop: `${(exact ? -100 : -50) - level * 105}%`,
    });
    const item = pin({ name: room.price, photo: room.photo, className: 'ghim-phong' });
    marker.append(item.node);
    roomPins.set(room.id, { ...item, marker, price: room.price });
    marker.addEventListener('gmp-click', () => select(room.id));
    map.append(marker);
  }
  box.append(map);
  if (!failed) status.textContent = '';
  if (data.selected) select(data.selected, { focus: false });
}

async function roomMap() {
  const { room, sights, routes } = data;
  const result = document.getElementById('duong');
  const buttons = [...document.querySelectorAll('[data-diem]')];
  let map = null;
  let maps = null;
  let line = null;
  let shown = null;

  const write = (...parts) => result.replaceChildren(...parts.map(([tag, text]) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }));

  async function choose(id) {
    if (!routes || id === shown) return;
    shown = id;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.diem === id));
    line?.setMap(null);
    const sight = sights.find((item) => item.id === id);
    write(['p', `Đang tìm đường tới ${sight.name}`]);
    result.scrollIntoView({ block: 'nearest' });
    try {
      const response = await fetch(`/api/duong-di?${new URLSearchParams({ phong: room.id, diem: id })}`);
      const route = await response.json();
      if (shown !== id) return;
      if (!response.ok) throw new Error(route.error);
      const km = (route.meters / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
      const about = route.approximate ? 'Khoảng ' : '';
      const vehicle = route.mode === 'xe-may' ? 'đi xe máy' : 'đi ô tô';
      write(
        ['p', `Tới ${sight.name}`],
        ['b', `${about}${km} km, ${route.minutes} phút ${vehicle}`],
        route.mode === 'xe-may'
          ? ['p', 'Đường xe máy của Google đang thử nghiệm, có thể thiếu lối đi hoặc chưa phải đường tốt nhất.']
          : ['p', 'Google chưa có đường xe máy cho chặng này, nên đây là đường ô tô.'],
        ...(route.approximate ? [['p', 'Tính từ giữa khu vực, không phải từ đúng cửa phòng.']] : []),
        ...route.warnings.map((warning) => ['p', warning]),
      );
      if (!map) return;
      line = new maps.Polyline({ map, path: route.path, strokeColor: '#1b665d', strokeWeight: 6, strokeOpacity: 0.9 });
      const bounds = new google.maps.LatLngBounds();
      for (const point of [...route.path, room.place, sight]) bounds.extend({ lat: point.lat, lng: point.lng });
      map.fitBounds(bounds, margin);
    } catch (error) {
      if (shown !== id) return;
      shown = null;
      write(['p', `${error.message || 'Chưa xem được đường đi lúc này.'} Khoảng cách theo đường chim bay là ${sight.label}.`]);
    }
  }
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-diem]');
    if (button) choose(button.dataset.diem);
  });

  const { mapId } = await loadGoogle();
  maps = await google.maps.importLibrary('maps');
  const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
  const { lat, lng, exact, radius } = room.place;
  const holder = document.createElement('div');
  box.append(holder);
  map = new maps.Map(holder, {
    mapId, center: { lat, lng }, zoom: 13, gestureHandling: 'cooperative',
    clickableIcons: false, streetViewControl: false, mapTypeControl: false, fullscreenControl: false,
  });
  const bounds = new google.maps.LatLngBounds();
  if (exact) {
    const marker = new AdvancedMarkerElement({ map, position: { lat, lng }, title: room.name, zIndex: 100 });
    marker.append(pin({ name: room.name, photo: room.photo, className: 'ghim-phong ghim-lon' }).node);
    bounds.extend({ lat, lng });
  } else {
    new maps.Circle({ map, center: { lat, lng }, radius, strokeColor: GOLD, strokeWeight: 3, fillColor: GOLD, fillOpacity: 0.3, clickable: false });
    for (const point of ring(room.place)) bounds.extend(point);
  }
  sights.forEach((sight, i) => {
    const marker = new AdvancedMarkerElement({
      map, position: { lat: sight.lat, lng: sight.lng }, title: `${sight.name}, ${sight.label}`, zIndex: 50 - i,
      gmpClickable: routes,
      collisionBehavior: i === 0 ? 'REQUIRED' : 'OPTIONAL_AND_HIDES_LOWER_PRIORITY',
    });
    marker.append(pin({ ...sight, className: i === 0 ? 'ghim-gan' : '' }).node);
    marker.addEventListener('gmp-click', () => choose(sight.id));
    if (i < 4) bounds.extend({ lat: sight.lat, lng: sight.lng });
  });
  map.fitBounds(bounds, margin);
  if (!failed) status.textContent = '';
}

(data.kind === 'ban-do-3d' ? overview() : roomMap()).catch((error) => fail(error.message || undefined));
