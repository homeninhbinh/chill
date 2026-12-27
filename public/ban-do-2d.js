// Bản đồ dự phòng cho máy không dùng được WebGL (tắt tăng tốc đồ hoạ, trình điều khiển cũ, Remote Desktop).
// Vẽ lại chính các ô bản đồ của web lên canvas thường. Đối tượng `map` trả về có đúng những hàm mà
// chuyen-di.js, dia-hinh.js và nen-ban-do.js gọi trên MapLibre, nên hai trang đó không cần biết đang dùng bản đồ nào.
// Mức phóng của Leaflet lớn hơn MapLibre một bậc: L = z + 1.

await import('/leaflet/leaflet.js?v=1.9.4');
const { L } = window;
await new Promise((resolve) => {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = '/leaflet/leaflet.css?v=1.9.4';
  css.onload = resolve;
  css.onerror = resolve;
  document.head.append(css);
});
const latLng = ([lng, lat]) => [lat, lng];
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// Đọc ô vector (Mapbox Vector Tile). Chỉ giữ hình và các thuộc tính, bỏ mã đối tượng.
function readTile(bytes) {
  const utf8 = new TextDecoder();
  const reader = (data) => {
    let at = 0;
    const varint = () => {
      let value = 0;
      let scale = 1;
      for (;;) {
        const byte = data[at++];
        value += (byte & 127) * scale;
        if (byte < 128) return value;
        scale *= 128;
      }
    };
    const block = () => { const size = varint(); at += size; return data.subarray(at - size, at); };
    const skip = (wire) => { if (wire === 0) varint(); else if (wire === 2) block(); else at += wire === 1 ? 8 : 4; };
    // Gọi each(số trường, hàm đọc) cho từng trường. Không đọc thì tự bỏ qua.
    return (each) => {
      while (at < data.length) {
        const key = varint();
        const wire = key & 7;
        let used = false;
        const read = {
          number: () => { used = true; return varint(); },
          block: () => { used = true; return block(); },
          float: () => {
            used = true;
            const size = wire === 1 ? 8 : 4;
            const view = new DataView(data.buffer, data.byteOffset + at, size);
            at += size;
            return size === 8 ? view.getFloat64(0, true) : view.getFloat32(0, true);
          },
        };
        each(key >> 3, read);
        if (!used) skip(wire);
      }
    };
  };
  const packed = (data) => {
    const values = [];
    let at = 0;
    while (at < data.length) {
      let value = 0;
      let shift = 0;
      let byte;
      do { byte = data[at++]; value |= (byte & 127) << shift; shift += 7; } while (byte > 127);
      values.push(value >>> 0);
    }
    return values;
  };
  const zigzag = (value) => (value >>> 1) ^ -(value & 1);

  const layers = {};
  reader(bytes)((field, tile) => {
    if (field !== 3) return;
    const layer = { extent: 4096, features: [] };
    const keys = [];
    const values = [];
    const raw = [];
    let name = '';
    reader(tile.block())((part, read) => {
      if (part === 1) name = utf8.decode(read.block());
      if (part === 2) raw.push(read.block());
      if (part === 3) keys.push(utf8.decode(read.block()));
      if (part === 4) reader(read.block())((kind, value) => {
        values.push(kind === 1 ? utf8.decode(value.block()) : kind < 4 ? value.float() : kind === 6 ? zigzag(value.number()) : value.number());
      });
      if (part === 5) layer.extent = read.number();
    });
    for (const data of raw) {
      const item = { props: {}, lines: [] };
      reader(data)((part, read) => {
        if (part === 2) {
          const tags = packed(read.block());
          for (let i = 0; i < tags.length; i += 2) item.props[keys[tags[i]]] = values[tags[i + 1]];
        }
        if (part === 4) {
          const codes = packed(read.block());
          let x = 0;
          let y = 0;
          for (let i = 0; i < codes.length;) {
            const command = codes[i] & 7;
            const count = codes[i++] >> 3;
            if (command === 7) { item.lines.at(-1).closed = true; continue; }
            for (let n = 0; n < count; n++) {
              x += zigzag(codes[i++]);
              y += zigzag(codes[i++]);
              if (command === 1) item.lines.push([]);
              item.lines.at(-1).push([x, y]);
            }
          }
        }
      });
      layer.features.push(item);
    }
    layers[name] = layer;
  });
  return layers;
}

const GROUND = { dan: '#ebeae2', xuong: '#e7e5e8', ruong: '#e7efd6', dam: '#d5e9dd', rung: '#c6e2be', vuon: '#cfe9c6', cong: '#e6e8f0', mo: '#dfe5d5' };
const PAPER = '#f3f2ec';
const WATER = '#9ad6e8';
// Bề rộng đường theo hạng 4, 3, 2, 1, 0 rồi đường mòn, ở các mức phóng 10, 14 và 17. Giống roadWidth trong nen-ban-do.js.
const WIDTHS = { 10: [2, 1.2, 0.6, 0.4, 0.2, 0.2], 14: [7, 5.5, 4, 2.8, 2, 0.8], 17: [22, 19, 16, 12, 10, 2.5] };
function roadWidth(rank, zoom) {
  const column = rank < 0 ? 5 : 4 - Math.min(4, rank);
  const [from, to] = zoom < 14 ? [10, 14] : [14, 17];
  const share = (1.5 ** (zoom - from) - 1) / (1.5 ** (to - from) - 1);
  return WIDTHS[from][column] + (WIDTHS[to][column] - WIDTHS[from][column]) * Math.max(0, share);
}

const SIDE = 512;
const HILL = 256;

// Núi: tô xanh theo độ cao và đổ bóng từ phía tây bắc, tính từ ô độ cao.
function drawHills(image, cell) {
  const canvas = document.createElement('canvas');
  canvas.width = HILL;
  canvas.height = HILL;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, HILL, HILL);
  const picture = context.getImageData(0, 0, HILL, HILL);
  const { data } = picture;
  const heights = new Float32Array(HILL * HILL);
  for (let i = 0; i < heights.length; i++) heights[i] = data[i * 4] * 256 + data[i * 4 + 1] + data[i * 4 + 2] / 256 - 32768;
  const height = (x, y) => heights[Math.min(HILL - 1, Math.max(0, y)) * HILL + Math.min(HILL - 1, Math.max(0, x))];
  for (let y = 0; y < HILL; y++) {
    for (let x = 0; x < HILL; x++) {
      const here = height(x, y);
      const slope = (height(x + 1, y) - height(x - 1, y) + height(x, y + 1) - height(x, y - 1)) / (2 * cell);
      const light = Math.max(-1, Math.min(1, slope * 1.6));
      const green = Math.max(0, Math.min(1, (here - 14) / 18)) * 0.85;
      const at = (y * HILL + x) * 4;
      const base = here < 120 ? [198, 226, 190] : [172, 210, 163];
      for (let c = 0; c < 3; c++) data[at + c] = light < 0 ? base[c] + (255 - base[c]) * -light * 0.55 : base[c] + ([93, 138, 104][c] - base[c]) * light * 0.8;
      data[at + 3] = 255 * Math.max(green, here > 8 ? Math.abs(light) * 0.4 : 0);
    }
  }
  context.putImageData(picture, 0, 0);
  return canvas;
}

function streetLayer(file) {
  const hills = new Map();
  const hillsAt = (z, x, y) => {
    const key = `${z}/${x}/${y}`;
    if (!hills.has(key)) {
      const image = new Image();
      image.src = file(`dia-hinh/${key}.webp`);
      const cell = 40075017 * Math.cos(20.25 * Math.PI / 180) / 2 ** z / HILL;
      hills.set(key, image.decode().then(() => drawHills(image, cell)).catch(() => null));
    }
    return hills.get(key);
  };
  async function draw(canvas, { x, y, z }) {
    const up = Math.max(0, z - 12);
    const [tile, hill] = await Promise.all([
      fetch(file(`o/${z}/${x}/${y}.pbf`)).then(async (response) => (response.ok ? readTile(new Uint8Array(await response.arrayBuffer())) : {})).catch(() => ({})),
      hillsAt(z - up, x >> up, y >> up),
    ]);
    const context = canvas.getContext('2d');
    context.scale(canvas.width / SIDE, canvas.height / SIDE);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.fillStyle = PAPER;
    context.fillRect(0, 0, SIDE, SIDE);
    const each = (name, paint) => {
      const layer = tile[name];
      if (!layer) return;
      const scale = SIDE / layer.extent;
      for (const { props, lines } of layer.features) {
        context.beginPath();
        for (const line of lines) {
          line.forEach(([px, py], i) => context[i ? 'lineTo' : 'moveTo'](px * scale, py * scale));
          if (line.closed) context.closePath();
        }
        paint(props);
      }
    };
    const fill = (color) => { context.fillStyle = color; context.fill('evenodd'); };
    const stroke = (color, width) => { context.strokeStyle = color; context.lineWidth = width; context.stroke(); };
    each('dat', ({ k }) => fill(GROUND[k] ?? PAPER));
    if (hill) {
      const part = HILL / 2 ** up;
      context.drawImage(hill, (x % 2 ** up) * part, (y % 2 ** up) * part, part, part, 0, 0, SIDE, SIDE);
    }
    each('nuoc', () => fill(WATER));
    each('song', ({ s }) => stroke(WATER, z < 13 ? 0.8 : s === 1 ? 2.5 : 1.2));
    if (z >= 14) each('nha', () => fill('#dfddd3'));
    each('duong', ({ c }) => { if (c >= 0) stroke(c === 4 ? '#dcae45' : '#cfd3cb', roadWidth(c, z) + 1.6); });
    each('duong', ({ c }) => stroke(c === 4 ? '#fbdc86' : c < 0 ? '#d8d6c8' : '#ffffff', roadWidth(c, z)));
  }
  const Streets = L.GridLayer.extend({
    createTile(coords, done) {
      const canvas = document.createElement('canvas');
      const sharp = Math.min(2, devicePixelRatio);
      canvas.width = SIDE * sharp;
      canvas.height = SIDE * sharp;
      // Leaflet đánh số ô 512 px theo mức phóng của nó, tức là hơn mức của ô một bậc.
      draw(canvas, { ...coords, z: coords.z - 1 }).then(() => done(null, canvas), (error) => done(error, canvas));
      return canvas;
    },
  });
  return new Streets({ tileSize: SIDE, minNativeZoom: 11, maxNativeZoom: 15, maxZoom: 19, keepBuffer: 1 });
}

export async function openFlat({ box, bounds, cooperative, sights, tiles, area, detail, credit }) {
  const file = (path) => `/ban-do-nen/${path}?v=${tiles}`;
  const corner = ([west, south, east, north]) => [[south, west], [north, east]];
  const holder = document.createElement('div');
  holder.className = 'bd-2d';
  box.prepend(holder);
  const touch = matchMedia('(pointer: coarse)').matches;
  const view = L.map(holder, {
    minZoom: 10.8, maxZoom: 18.5, zoomSnap: 0.25, zoomDelta: 1, wheelPxPerZoomLevel: 90, zoomAnimation: false, fadeAnimation: false,
    maxBounds: corner(area), maxBoundsViscosity: 1, zoomControl: false, attributionControl: false, preferCanvas: true,
    scrollWheelZoom: !cooperative, dragging: !(cooperative && touch),
  });
  view.fitBounds(bounds.map(latLng), { animate: false });
  // Nguồn dữ liệu: luôn hiện tên OpenStreetMap, bấm vào thì mở đủ.
  const source = L.control({ position: 'bottomright' });
  source.onAdd = () => {
    const node = document.createElement('details');
    node.className = 'nguon-2d';
    node.innerHTML = `<summary>© OpenStreetMap và nguồn khác</summary><div>${credit}</div>`;
    L.DomEvent.disableClickPropagation(node);
    return node;
  };
  source.addTo(view);
  if (!touch) L.control.zoom({ position: 'bottomright', zoomInTitle: 'Phóng to', zoomOutTitle: 'Thu nhỏ' }).addTo(view);
  for (const node of holder.querySelectorAll('.leaflet-control')) node.classList.add('maplibregl-ctrl');

  const streets = streetLayer(file).addTo(view);
  const photo = L.layerGroup([
    L.tileLayer(file('anh/{z}/{x}/{y}.webp'), { bounds: corner(area), minNativeZoom: 8, maxNativeZoom: 11, maxZoom: 19 }),
    L.tileLayer(file('anh/{z}/{x}/{y}.webp'), { bounds: corner(detail), minZoom: 12, maxNativeZoom: 14, maxZoom: 19 }),
  ]);

  // Tên xã, thôn, và tên chỗ ở khi phóng gần. Tên nào chạm tên khác, chấm hay ghim thì không hiện.
  const signs = view.createPane('ten');
  signs.style.zIndex = 450;
  signs.style.pointerEvents = 'none';
  let towns = [];
  fetch(file('noi.json')).then((response) => response.json()).then(({ features }) => {
    towns = features.filter(({ geometry }) => !sights.some((sight) => view.distance(latLng(geometry.coordinates), sight) < 1500));
    drawSigns();
  }).catch(() => {});

  const painter = L.canvas({ padding: 0.3 });
  const data = {};
  const drawn = {};
  const stays = { opacity: 1, visible: true, kind: null, names: true };
  const shownStays = () => (stays.visible ? (data.cho_o?.features ?? []).filter(({ properties }) => !stays.kind || properties.loai === stays.kind) : []);
  const lines = (features, style) => features.map((item) => L.polyline(item.geometry.coordinates.map(latLng), { ...style(item.properties), renderer: painter, interactive: false }));
  const dot = (item, style) => L.circleMarker(latLng(item.geometry.coordinates), { color: '#ffffff', fillColor: '#c9552f', renderer: painter, interactive: false, ...style });
  const dotSize = () => { const zoom = view.getZoom() - 1; return Math.min(9, 4.5 + Math.max(0, zoom - 9) * 0.75); };
  const PAINT = {
    vung: (features) => features.map((item) => L.polygon(item.geometry.coordinates[0].map(latLng), { color: '#0b63e5', weight: 2, fillOpacity: 0.14, renderer: painter, interactive: false })),
    duong_di: (features) => [
      ...lines(features.filter(({ properties }) => !properties.chinh), () => ({ color: '#7fa6de', weight: 4, opacity: 0.75 })),
      ...lines(features.filter(({ properties }) => properties.chinh), () => ({ color: '#ffffff', weight: 10 })),
      ...lines(features.filter(({ properties }) => properties.chinh), () => ({ color: '#0b63e5', weight: 6 })),
    ],
    chuyen: (features) => [...lines(features, () => ({ color: '#ffffff', weight: 9 })), ...lines(features, ({ mau }) => ({ color: mau, weight: 5.5 }))],
    cho_o: () => { const size = dotSize(); return shownStays().map((item) => dot(item, { radius: size, weight: size > 4 ? 2 : 1, opacity: stays.opacity, fillOpacity: stays.opacity })); },
    cho_o_chon: (features) => features.map((item) => dot(item, { radius: 11, weight: 3, fillOpacity: 1 })),
  };
  // Thứ tự vẽ: vùng, đường, chấm, chấm đang chọn.
  const ORDER = ['vung', 'duong_di', 'chuyen', 'cho_o', 'cho_o_chon'];
  let waiting = false;
  function paint() {
    if (waiting) return;
    waiting = true;
    queueMicrotask(() => {
      waiting = false;
      for (const id of ORDER) {
        drawn[id]?.remove();
        drawn[id] = data[id] && L.layerGroup(PAINT[id](data[id].features)).addTo(view);
      }
      drawSigns();
    });
  }

  function drawSigns() {
    const zoom = view.getZoom() - 1;
    const seen = view.getBounds().pad(0.05);
    const nearby = ({ geometry }) => seen.contains(latLng(geometry.coordinates));
    const spot = ({ geometry }) => view.latLngToLayerPoint(latLng(geometry.coordinates));
    const around = ({ x, y }, size) => [x - size, y - size, x + size, y + size];
    const near = zoom >= 14 && stays.names && !satellite ? shownStays().filter(nearby) : [];
    const taken = [
      ...sights.map((sight) => around(view.latLngToLayerPoint(sight), 20)),
      ...near.map((item) => around(spot(item), 9)),
    ];
    const signsNow = [];
    const place = (item, kind, sides) => {
      const text = item.properties.ten.split('\n');
      const width = Math.max(...text.map((line) => line.length)) * (kind === 'xa' ? 7.6 : 6.6);
      const height = text.length * 16;
      const { x, y } = spot(item);
      for (const side of sides) {
        const left = side === 'phai' ? x + 12 : side === 'trai' ? x - 12 - width : x - width / 2;
        const frame = [left, y - height / 2, left + width, y + height / 2];
        if (taken.some((other) => frame[0] < other[2] && other[0] < frame[2] && frame[1] < other[3] && other[1] < frame[3])) continue;
        taken.push(frame);
        const sign = document.createElement('span');
        sign.className = `ten-2d ten-2d-${kind}`;
        sign.textContent = item.properties.ten;
        sign.style.cssText = `left:${left}px;top:${y - height / 2}px;width:${width}px;text-align:${side === 'trai' ? 'right' : side === 'phai' ? 'left' : 'center'}`;
        signsNow.push(sign);
        return;
      }
    };
    for (const item of near) place(item, 'cho', ['phai', 'trai']);
    for (const item of towns.filter(nearby)) {
      if (item.properties.r === 1 ? zoom < 15 : zoom >= 12.8) place(item, item.properties.r === 1 ? 'xa' : 'thon', ['giua']);
    }
    signs.replaceChildren(...signsNow);
  }
  view.on('moveend', drawSigns);
  view.on('zoomend', paint);

  let satellite = false;
  const targets = new Set();
  const events = {
    moveend: (run) => view.on('moveend', run),
    dragstart: (run) => view.on('dragstart', run),
    click: (run) => view.on('click', ({ containerPoint }) => run({ point: containerPoint })),
    idle: (run) => (streets.isLoading() ? streets.once('load', run) : wait(50).then(run)),
  };
  const move = ({ center, zoom = view.getZoom() - 1, offset = [0, 0] }) => {
    const middle = view.project(latLng(center), zoom + 1).subtract(offset);
    view.setView(view.unproject(middle, zoom + 1), zoom + 1, { animate: false });
  };

  const map = {
    flat: true,
    get satellite() { return satellite; },
    showPhoto(on) {
      satellite = on;
      if (on) { streets.remove(); photo.addTo(view); } else { photo.remove(); streets.addTo(view); }
      drawSigns();
    },
    on: (name, run) => { events[name]?.(run); },
    once: (name, run) => { events[name]?.(run); },
    getSource: (id) => ({ setData(value) { data[id] = value; paint(); } }),
    getLayer: () => null,
    getContainer: () => holder,
    getZoom: () => view.getZoom() - 1,
    getCenter: () => view.getCenter(),
    project: (point) => view.latLngToContainerPoint(latLng(Array.isArray(point) ? point : [point.lng, point.lat])),
    setPaintProperty(layer, key, value) {
      if (layer === 'cho-o' && key === 'circle-opacity') stays.opacity = value;
      if (layer === 'cho-o-ten') stays.names = value > 0;
      paint();
    },
    setLayoutProperty(layer, key, value) { if (layer === 'cho-o') stays.visible = value !== 'none'; paint(); },
    getLayoutProperty: () => (stays.visible ? 'visible' : 'none'),
    setFilter(layer, filter) { if (layer === 'cho-o') stays.kind = filter?.[2] ?? null; paint(); },
    queryRenderedFeatures: ([[left, top], [right, bottom]]) => shownStays().filter((item) => {
      const { x, y } = map.project(item.geometry.coordinates);
      return x >= left && x <= right && y >= top && y <= bottom;
    }),
    cameraForBounds(frame, { padding, maxZoom }) {
      const { x, y } = view.getSize();
      const [[west, south], [east, north]] = frame;
      const size = view.project([south, east], 0).subtract(view.project([north, west], 0));
      const room = [Math.max(40, x - padding.left - padding.right), Math.max(40, y - padding.top - padding.bottom)];
      const zoom = Math.min(maxZoom + 1, Math.log2(Math.min(room[0] / Math.max(size.x, 1e-9), room[1] / Math.max(size.y, 1e-9))));
      const shift = L.point((padding.right - padding.left) / 2, (padding.bottom - padding.top) / 2);
      const middle = view.project([south, east], zoom).add(view.project([north, west], zoom)).divideBy(2).add(shift);
      const { lat, lng } = view.unproject(middle, zoom);
      return { center: [lng, lat], zoom: zoom - 1 };
    },
    jumpTo: move,
    easeTo: move,
    flyTo: move,
    stop() {},
    resize: () => view.invalidateSize({ animate: false }),
    addControl() {},
    cooperativeGestures: {
      enable() { view.scrollWheelZoom.disable(); if (touch) view.dragging.disable(); },
      disable() { view.scrollWheelZoom.enable(); view.dragging.enable(); },
    },
  };

  class Marker {
    constructor({ element, offset = [0, 0] }) {
      this.element = element;
      this.offset = offset;
      element.classList.add('maplibregl-marker');
    }

    place() {
      if (!this.at || !targets.has(this)) return;
      const { x, y } = view.latLngToLayerPoint(latLng(this.at));
      this.element.style.transform = `translate(${x + this.offset[0]}px, ${y + this.offset[1]}px) translate(-50%, -50%)`;
    }

    setLngLat(at) { this.at = at; this.place(); return this; }

    addTo() {
      targets.add(this);
      // Bấm ghim thì không tính là bấm bản đồ.
      L.DomEvent.disableClickPropagation(this.element);
      view.getPane('markerPane').append(this.element);
      this.place();
      return this;
    }

    remove() { targets.delete(this); this.element.remove(); return this; }

    getElement() { return this.element; }
  }
  view.on('zoom viewreset', () => { for (const marker of targets) marker.place(); });
  class GeolocateControl { on() {} }
  return { map, library: { Marker, GeolocateControl } };
}
