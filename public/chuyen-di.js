// Trang chủ và trang phòng: khách đổi điểm chơi hoặc số ngày thì lịch, đường đi trên bản đồ,
// phòng gợi ý và tin nhắn đổi theo. Không có tệp này thì biểu mẫu vẫn gửi lên máy chủ bình thường.

const VERSION = new URL(import.meta.url).search;
const [{ pin }, { local, t }, {
  askFirst, boundsOf, collection, feature, lngLat, look, openMap, reducedMotion, relief, reliefButton, sayFailed, setRelief, settled, showArea, small, stackLevels, tidy,
}] = await Promise.all([import(`/ghim.js${VERSION}`), import(`/tieng.js${VERSION}`), import(`/nen-ban-do.js${VERSION}`)]);

const data = JSON.parse(document.getElementById('du-lieu').textContent);
const section = document.querySelector('[data-chuyen]');
const form = section.querySelector('[data-chon]');
const box = document.getElementById('ban-do');
const status = document.getElementById('bd-bao');
const flyButton = section.querySelector('[data-bay-thu]');
const frame = box.parentElement;
const caption = section.querySelector('[data-dang-bay]');
const only = section.dataset.phong;
const fullButton = section.querySelector('[data-kin]');
const COLORS = ['#0b63e5', '#cf4a12', '#7a3fc0'];

const central = data.sights.filter(({ far }) => !far).map(lngLat);

let trip = data.trip;
let map = null;
let picked = null;
let turn = 0;
const sightPins = new Map();
const roomPins = new Map();
const arrange = () => tidy(frame, [...roomPins.values(), ...sightPins.values()]);
const dayLines = (share = 1) => collection(trip.days.map(({ line }, i) =>
  feature('LineString', line.slice(0, Math.max(2, Math.ceil(line.length * share))), { mau: COLORS[i] }))
  .filter(({ geometry }) => geometry.coordinates.length > 1));

function drawTrip({ instant = false } = {}) {
  const stops = new Map(trip.days.flatMap((day, i) => day.stops.map((stop, order) => [stop.id, { ...stop, day: i, order }])));
  for (const [id, item] of sightPins) {
    const stop = stops.get(id);
    item.setDistance(stop ? `${trip.days.length > 1 ? t`Ngày ${stop.day + 1}, ` : ''}${stop.at}` : null);
    item.node.classList.toggle('ghim-mo', !stop);
    for (let day = 0; day < COLORS.length; day++) item.node.classList.toggle(`ghim-ngay-${day + 1}`, stop?.day === day);
    item.rank = stop ? 12 - stop.day * 3 - stop.order : 1;
    item.marker.getElement().style.zIndex = item.rank;
  }
  for (const [id, item] of roomPins) {
    const chosen = id === (trip.room ?? only);
    item.node.classList.toggle('ghim-an', !chosen);
    item.node.classList.toggle('ghim-chon', chosen);
    item.rank = chosen ? 20 : 0;
    item.marker.getElement().style.zIndex = item.rank;
  }
  showArea(map, data.rooms.find(({ id }) => id === (trip.room ?? only))?.place);
  const lines = trip.days.flatMap(({ line }) => line);
  const chosen = data.sights.filter((sight) => stops.has(sight.id)).map(lngLat);
  const points = [...lines, ...chosen];
  look(map, boundsOf(points.length ? points : central), { instant, padding: { bottom: 36 } });
  flyButton.hidden = lines.length < 2 || Boolean(map.flat);

  const source = map.getSource('chuyen');
  const mine = ++turn;
  if (instant || reducedMotion) return source.setData(dayLines());
  // Đường đi hiện dần từ phòng ra, để khách thấy chuyến bắt đầu ở đâu.
  const begin = performance.now();
  const step = (now) => {
    if (mine !== turn) return;
    const share = Math.min(1, (now - begin) / 1400);
    source.setData(dayLines(share));
    if (share < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Bay dọc chuyến đi, nhìn về phía trước, qua từng điểm theo đúng thứ tự.
const meters = ([lng, lat], [lng2, lat2]) => Math.hypot((lng2 - lng) * 104400, (lat2 - lat) * 110720);
let flight = null;
let rider = null;
let back = 0;
let full = false;
let wasFlat = true;
let writeRelief = () => {};

// Bản đồ kín màn hình thì một ngón tay kéo được bản đồ. Lúc nằm trong trang, một ngón tay vẫn cuộn trang.
function setFull(on) {
  if (on === full) return;
  full = on;
  if (on) back = scrollY;
  frame.classList.toggle('bay-kin', on);
  document.documentElement.classList.toggle('khoa-cuon', on);
  if (!on) scrollTo({ top: back, behavior: 'instant' });
  map.cooperativeGestures[on ? 'disable' : 'enable']();
  fullButton.textContent = on ? t`Thu nhỏ` : t`Phóng to`;
  map.resize();
}

function stopFlight({ rest = true } = {}) {
  if (!flight) return;
  cancelAnimationFrame(flight.frame);
  flight = null;
  flyButton.textContent = t`Bay thử chuyến`;
  fullButton.hidden = false;
  caption.hidden = true;
  box.classList.remove('bd-dang-bay');
  rider.remove();
  setFull(false);
  if (wasFlat) setRelief(map, false, { move: false });
  writeRelief();
  if (rest) drawTrip({ instant: true });
}

function fly() {
  const path = [];
  trip.days.forEach(({ line, stops }, day) => {
    const marks = stops.map((stop) => {
      const spot = lngLat(data.sights.find((sight) => sight.id === stop.id));
      return { ...stop, index: line.reduce((best, point, i) => (meters(point, spot) < meters(line[best], spot) ? i : best), 0) };
    });
    line.forEach((point, i) => {
      const stop = marks.find(({ index }) => index === i);
      const before = path.at(-1);
      path.push({ point, day, stop, at: before ? before.at + meters(before.point, point) : 0 });
    });
  });
  const total = path.at(-1).at;
  const duration = Math.min(75, Math.max(20, total / 700)) * 1000;
  let last = 0;
  const where = (distance) => {
    const goal = Math.min(total, Math.max(0, distance));
    while (last > 0 && path[last].at > goal) last--;
    while (last < path.length - 2 && path[last + 1].at < goal) last++;
    const from = path[last];
    const to = path[last + 1];
    const share = to.at > from.at ? (goal - from.at) / (to.at - from.at) : 0;
    return { ...from, point: from.point.map((value, axis) => value + (to.point[axis] - value) * share) };
  };
  const heading = (distance) => {
    const from = where(distance).point;
    const to = where(distance + 900).point;
    if (meters(from, to) < 30) return null;
    return Math.atan2((to[0] - from[0]) * 104400, (to[1] - from[1]) * 110720) * 180 / Math.PI;
  };
  let bearing = heading(0) ?? 0;
  const seen = new Set();
  let begin = null;
  let before = null;
  let tidied = 0;
  let day = -1;
  flyButton.textContent = t`Dừng bay`;
  caption.hidden = false;
  caption.textContent = '';
  box.classList.add('bd-dang-bay');
  // Phóng bản đồ ra kín màn hình trong lúc bay, xong thì trả khách về đúng chỗ đang xem.
  setFull(true);
  fullButton.hidden = true;
  wasFlat = !relief(map);
  setRelief(map, true, { move: false });
  turn++;
  map.getSource('chuyen').setData(dayLines());
  map.stop();
  rider.setLngLat(path[0].point).addTo(map);
  const step = (now) => {
    begin ??= now;
    const passedTime = now - (before ?? now);
    before = now;
    const done = (now - begin) / duration;
    if (done >= 1) return stopFlight();
    const distance = done * total;
    const spot = where(distance);
    const target = heading(distance);
    if (target !== null) bearing += (((target - bearing) % 360 + 540) % 360 - 180) * (1 - Math.exp(-passedTime / 700));
    map.jumpTo({ center: spot.point, zoom: 13.9, pitch: 64, bearing });
    rider.setLngLat(spot.point);
    if (spot.day !== day) {
      day = spot.day;
      rider.getElement().style.setProperty('--mau', COLORS[day]);
    }
    if (now - tidied > 500) {
      tidied = now;
      arrange();
    }
    const passed = path.findLast((item) => item.stop && item.at <= distance);
    if (passed && !seen.has(passed)) {
      seen.add(passed);
      const name = data.sights.find((sight) => sight.id === passed.stop.id).name;
      caption.textContent = `${trip.days.length > 1 ? t`Ngày ${passed.day + 1}, ` : ''}${passed.stop.at} ${name}`;
    }
    flight.frame = requestAnimationFrame(step);
  };
  flight = { frame: requestAnimationFrame(step) };
}

flyButton.addEventListener('click', () => (flight ? stopFlight() : fly()));
fullButton.addEventListener('click', () => {
  setFull(!full);
  drawTrip({ instant: true });
});
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (flight) stopFlight();
  else if (full) fullButton.click();
});

// Nảy nhẹ chỗ vừa đổi để khách thấy web đã nhận lựa chọn.
function flash(node) {
  if (!reducedMotion) node.animate({ transform: ['scale(1)', 'scale(1.22)', 'scale(1)'] }, { duration: 320, easing: 'ease-out' });
}

// Đổi lựa chọn: hỏi máy chủ, rồi thay các phần liên quan trong trang.
let request = null;
// Thứ tự khách tự đổi, dạng "hang-mua,trang-an.tam-coc". Trống thì web tự xếp.
let order = new URLSearchParams(location.search).get('xep') ?? '';
async function update() {
  request?.abort();
  request = new AbortController();
  const query = new URLSearchParams([...new FormData(form)].filter(([, value]) => value));
  if (order) query.set('xep', order);
  const address = query.toString();
  if (only) {
    query.set('trang', 'phong');
    query.set('phong', only);
  } else if (picked) query.set('phong', picked);
  section.classList.add('dang-xep');
  try {
    const response = await fetch(local(`/api/chuyen-di?${query}`), { signal: request.signal });
    if (!response.ok) throw new Error(String(response.status));
    const next = await response.json();
    // HTML do chính máy chủ này tạo và đã thoát ký tự.
    section.querySelector('[data-lich]').innerHTML = next.days;
    const rooms = document.querySelector('[data-o-dau]');
    if (rooms) rooms.innerHTML = next.rooms;
    for (const summary of document.querySelectorAll('[data-tom-tat]')) summary.textContent = next.summary;
    for (const note of document.querySelectorAll('[data-buoc-tin]')) {
      const text = next.steps[note.dataset.buocTin];
      if (note.textContent === text) continue;
      note.textContent = text;
      flash(note);
    }
    document.dispatchEvent(new CustomEvent('chuyen-doi', { detail: { message: next.message, arrive: form.elements.den.value } }));
    history.replaceState(null, '', `?${address}`);
    trip = next.map;
    if (map) {
      stopFlight({ rest: false });
      drawTrip();
    }
  } catch (error) {
    if (error.name === 'AbortError') return;
    form.submit();
  } finally {
    section.classList.remove('dang-xep');
  }
}

// Máy chủ chỉ xếp được chừng này điểm một chuyến, nên khoá các ô còn lại khi đã đủ.
function limitPicks() {
  const boxes = [...form.querySelectorAll('[name=diem]')];
  const enough = boxes.filter(({ checked }) => checked).length >= Number(form.dataset.nhieuNhat);
  for (const input of boxes) input.disabled = enough && !input.checked;
  form.querySelector('[data-du]').hidden = !enough;
}

// Chuyến mẫu và nút bỏ chọn: đổi các ô rồi xếp lại, không tải lại trang.
const sampleLinks = [...form.querySelectorAll('[data-mau]')];
const clearButton = form.querySelector('[data-bo-het]');
const picks = () => new FormData(form).getAll('diem');
function markSample() {
  const now = picks();
  const day = new FormData(form).get('ngay');
  for (const link of sampleLinks) {
    const { searchParams } = new URL(link.href);
    const ids = searchParams.getAll('diem');
    const same = searchParams.get('ngay') === day && ids.length === now.length && ids.every((id) => now.includes(id));
    if (same) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  clearButton.hidden = now.length === 0;
}
function choose(ids, day) {
  for (const input of form.querySelectorAll('[name=diem]')) input.checked = ids.includes(input.value);
  if (day) form.querySelector(`[name=ngay][value="${day}"]`).checked = true;
  picked = null;
  form.dispatchEvent(new Event('change'));
}
for (const link of sampleLinks) link.addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  if (flight) stopFlight();
  const { searchParams } = new URL(link.href);
  choose(searchParams.getAll('diem'), searchParams.get('ngay'));
});
clearButton.addEventListener('click', () => {
  choose([]);
  sampleLinks[0].focus();
});

// Đổi thứ tự điểm. Điểm đầu ngày đưa lên trước thì sang cuối ngày hôm trước, và ngược lại.
let touched = !only || /[?&](diem|xep)=/.test(location.search);
const plan = section.querySelector('[data-lich]');
section.classList.add('doi-duoc');
plan.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (flight) stopFlight();
  touched = true;
  if (button.matches('[data-xep-lai]')) {
    order = '';
    return update();
  }
  const { id } = button.dataset;
  const step = Number(button.dataset.doi);
  const days = trip.order.split('.').map((day) => day.split(',').filter(Boolean));
  while (days.length < Number(new FormData(form).get('ngay'))) days.push([]);
  const day = days.findIndex((ids) => ids.includes(id));
  const from = days[day].indexOf(id);
  const to = from + step;
  days[day].splice(from, 1);
  if (to < 0) days[day - 1].push(id);
  else if (to > days[day].length) days[day + 1].unshift(id);
  else days[day].splice(to, 0, id);
  order = days.map((ids) => ids.join(',')).join('.');
  await update();
  const moved = [...plan.querySelectorAll(`[data-id="${id}"]`)];
  const next = moved.find((one) => Number(one.dataset.doi) === step && !one.disabled) ?? moved.find((one) => !one.disabled);
  next?.focus({ preventScroll: true });
  const row = next?.closest('li');
  row?.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'instant' : 'smooth' });
  if (row) flash(row.querySelector('time'));
});

// Khách chọn giờ đến ngay trong khung hỏi phòng thì lịch ở trên cũng đổi, và khung vẫn đứng yên trên màn hình.
document.addEventListener('gio-den', async ({ detail }) => {
  form.elements.den.value = detail.hour;
  if (!touched || !picks().length) return;
  const place = () => document.querySelector('[data-hoi]').getBoundingClientRect().top;
  const before = place();
  await update();
  const field = document.querySelector('[data-hoi] [name=gio]');
  if (document.activeElement === document.body) field.focus({ preventScroll: true });
  requestAnimationFrame(() => requestAnimationFrame(() => scrollBy({ top: place() - before, behavior: 'instant' })));
});

// Thanh 3 bước: tô đậm phần khách đang xem.
const stepLinks = [...document.querySelectorAll('[data-buoc] a')];
if (stepLinks.length) {
  const parts = [form, section.querySelector('[data-lich]'), document.querySelector('[data-o-dau]')];
  const watch = new IntersectionObserver((entries) => {
    const seen = entries.find(({ isIntersecting }) => isIntersecting);
    if (!seen) return;
    const now = parts.indexOf(seen.target);
    stepLinks.forEach((link, i) => {
      if (i % parts.length === now) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    });
  }, { rootMargin: '-60% 0px -39%' });
  for (const part of parts) watch.observe(part);
}

form.classList.add('tu-xep');
limitPicks();
markSample();
form.addEventListener('change', markSample);
form.addEventListener('change', limitPicks);
form.addEventListener('change', (event) => {
  // Đổi điểm hoặc số ngày thì thứ tự cũ không còn đúng. Đổi giờ thì giữ.
  if (!event.target.matches?.('select')) order = '';
  touched = true;
  update();
});
form.addEventListener('submit', (event) => { event.preventDefault(); update(); });

async function open() {
  const opened = await openMap({
    box, bounds: boundsOf(central), cooperative: true, sights: data.sights,
    tiles: data.tiles, sources: { chuyen: { type: 'geojson', data: collection([]) } },
    lines: [
      { id: 'chuyen-vien', source: 'chuyen', type: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 9 } },
      { id: 'chuyen', source: 'chuyen', type: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'mau'], 'line-width': 5.5 } },
    ],
  });
  map = opened.map;
  const { Marker } = opened.library;
  const dot = document.createElement('div');
  dot.className = 'xe-chay';
  rider = new Marker({ element: dot, opacityWhenCovered: '1' });
  for (const sight of data.sights) {
    const item = pin(sight);
    // Bấm điểm trên bản đồ là thêm hoặc bớt điểm đó khỏi chuyến.
    item.node.addEventListener('click', (event) => {
      event.stopPropagation();
      if (flight) return;
      form.querySelector(`[value="${sight.id}"]`).click();
    });
    item.marker = new Marker({ element: item.node, anchor: 'center', opacityWhenCovered: '1' }).setLngLat(lngLat(sight)).addTo(map);
    sightPins.set(sight.id, item);
  }
  const levels = stackLevels(data.rooms);
  for (const [i, room] of data.rooms.entries()) {
    const item = pin({ name: small ? room.price : room.name, photo: room.photo, icon: data.roomIcon, label: small ? null : room.price, className: 'ghim-phong' });
    item.node.addEventListener('click', () => {
      if (only || flight || room.id === trip.room) return;
      picked = room.id;
      update();
    });
    item.marker = new Marker({ element: item.node, anchor: 'center', offset: [0, -levels[i] * 42], opacityWhenCovered: '1' })
      .setLngLat(lngLat(room.place)).addTo(map);
    roomPins.set(room.id, item);
  }
  map.on('moveend', () => { if (!flight) arrange(); });
  // Điện thoại: chạm vào chỗ trống trên bản đồ nhỏ là mở kín màn hình để kéo xem.
  map.on('click', () => { if (small && !full && !flight) fullButton.click(); });
  fullButton.hidden = false;
  writeRelief = reliefButton(map, section.querySelector('[data-lop]'));
  drawTrip({ instant: true });
  status.textContent = '';
  arrange();
  // Độ cao tải xong thì ghim dịch theo núi, nên xếp nhãn lại.
  await settled(map);
  arrange();
}

const start = () => open().catch((error) => {
  console.error(error);
  flyButton.hidden = true;
  sayFailed(status, t`Chưa mở được bản đồ lúc này. Lịch và phòng gợi ý vẫn dùng được.`, error);
});

if (askFirst) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'nut';
  button.textContent = t`Mở bản đồ, khoảng 0,5 MB`;
  button.addEventListener('click', () => { status.textContent = t`Đang mở bản đồ`; start(); });
  status.replaceChildren(button);
} else {
  // Chỉ tải khi khung bản đồ sắp vào màn hình.
  new IntersectionObserver((entries, observer) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    start();
  }, { rootMargin: '300px' }).observe(box);
}
