// Tìm đường xe máy trên chính máy chủ này, từ lưới đường OpenStreetMap trong luoi-duong.json.gz.
// Thời gian là ước tính theo loại đường, không biết tắc đường hay đường đang sửa.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { distanceKm } from './geo.js';

const FORWARD = 1;
const BACKWARD = 2;
const MAX_SNAP = 700; // mét, xa hơn thế thì coi như ngoài vùng có dữ liệu.
const WALK = 10 / 3.6; // đi từ đường lớn vào tận nơi, mét mỗi giây.
const CACHE = 5000;

// Đường đi vòng thêm 1 km phải nhanh hơn ít nhất 1 phút thì mới được chọn. Chỉ tìm đường nhanh nhất
// thì web chọn đường vòng dài hơn 3 km chỉ để tới sớm 2 phút.
const DETOUR = 60 / 1000; // giây cho mỗi mét.
// Lối mòn (10 km/giờ trong ve-luoi-duong.py) chỉ dùng khi không còn đường nào khác hợp lý.
// Đường đất rộng (12 km/giờ) thì vẫn đi được: Google Maps cũng dẫn ô tô qua.
const TRAIL_SPEED = 10;
const TRAIL = 3;

const M_LAT = 110720;
const M_LNG = 111320 * Math.cos(20.25 * Math.PI / 180);

function load() {
  const { nodes, edges } = JSON.parse(gunzipSync(readFileSync(new URL('./luoi-duong.json.gz', import.meta.url))));
  const list = edges.map(([from, to, speed, ways, meters, lng, lat, ...steps]) => {
    const line = [[lng / 1e5, lat / 1e5]];
    for (let i = 0; i < steps.length; i += 2) line.push([(lng += steps[i]) / 1e5, (lat += steps[i + 1]) / 1e5]);
    const seconds = meters / (speed / 3.6);
    // `cost` để chọn đường, `seconds` để báo số phút cho khách.
    const cost = seconds * (speed <= TRAIL_SPEED ? TRAIL : 1) + meters * DETOUR;
    return { from, to, ways, meters, seconds, cost, line };
  });
  // into[n]: các đoạn đi tới nút n, vì đường được dò ngược từ điểm đến.
  const into = Array.from({ length: nodes }, () => []);
  for (const edge of list) {
    if (edge.ways & FORWARD) into[edge.to].push({ edge, at: edge.from, forward: true });
    if (edge.ways & BACKWARD) into[edge.from].push({ edge, at: edge.to, forward: false });
  }
  return { nodes, list, into };
}

class Heap {
  items = [];
  push(cost, node) {
    const { items } = this;
    let i = items.push([cost, node]) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (items[up][0] <= items[i][0]) break;
      [items[up], items[i]] = [items[i], items[up]];
      i = up;
    }
  }
  pop() {
    const { items } = this;
    const top = items[0];
    const last = items.pop();
    if (items.length) {
      items[0] = last;
      for (let i = 0; ;) {
        let least = i;
        for (const child of [2 * i + 1, 2 * i + 2]) if (child < items.length && items[child][0] < items[least][0]) least = child;
        if (least === i) break;
        [items[least], items[i]] = [items[i], items[least]];
        i = least;
      }
    }
    return top;
  }
}

// Phần của đoạn đường từ `start` tới `end`, tính theo tỉ lệ 0 đến 1. start > end thì đi ngược.
function slice({ line }, start, end) {
  if (start > end) return slice({ line }, end, start).reverse();
  const lengths = line.slice(1).map((point, i) => Math.hypot((point[0] - line[i][0]) * M_LNG, (point[1] - line[i][1]) * M_LAT));
  const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
  const at = (share) => {
    let left = share * total;
    for (let i = 0; i < lengths.length; i++) {
      if (left <= lengths[i] || i === lengths.length - 1) {
        const t = lengths[i] ? Math.min(1, left / lengths[i]) : 0;
        return line[i].map((value, axis) => value + (line[i + 1][axis] - value) * t);
      }
      left -= lengths[i];
    }
    return line[0];
  };
  let done = 0;
  const middle = line.slice(1, -1).filter((_, i) => {
    done += lengths[i];
    return done > start * total && done < end * total;
  });
  return [at(start), ...middle, at(end)];
}

export function createRoads() {
  const { nodes, list, into } = load();
  const trees = new Map();
  const snaps = new Map();
  const measured = new Map();
  const keep = (cache, key, make) => {
    if (!cache.has(key)) {
      if (cache.size >= CACHE) cache.clear();
      cache.set(key, make());
    }
    return cache.get(key);
  };
  const keyOf = ({ lat, lng }) => `${lat},${lng}`;

  // Chỗ gần nhất trên đường: đoạn nào, cách đầu đoạn bao nhiêu (0 đến 1), cách điểm hỏi bao nhiêu mét.
  const snap = (place) => keep(snaps, keyOf(place), () => {
    let best = { away: MAX_SNAP };
    for (const edge of list) {
      let done = 0;
      let found = null;
      for (let i = 1; i < edge.line.length; i++) {
        const ax = (edge.line[i - 1][0] - place.lng) * M_LNG;
        const ay = (edge.line[i - 1][1] - place.lat) * M_LAT;
        const dx = (edge.line[i][0] - edge.line[i - 1][0]) * M_LNG;
        const dy = (edge.line[i][1] - edge.line[i - 1][1]) * M_LAT;
        const length = Math.hypot(dx, dy);
        const t = length ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (length * length))) : 0;
        const away = Math.hypot(ax + t * dx, ay + t * dy);
        if (away < best.away) best = found = { edge, away, along: done + t * length };
        done += length;
      }
      if (found) found.share = done ? found.along / done : 0;
    }
    return best.edge ? best : null;
  });

  // Đường hợp lý nhất (xem DETOUR) từ mọi nút tới một điểm đến.
  const treeTo = (target) => keep(trees, keyOf(target), () => {
    const end = snap(target);
    if (!end) return null;
    const costs = new Float64Array(nodes).fill(Infinity);
    const next = new Array(nodes);
    const heap = new Heap();
    const reach = (node, cost, step) => {
      if (cost >= costs[node]) return;
      costs[node] = cost;
      next[node] = step;
      heap.push(cost, node);
    };
    const { edge, share } = end;
    if (edge.ways & FORWARD) reach(edge.from, share * edge.cost, { edge, start: 0, end: share, to: null });
    if (edge.ways & BACKWARD) reach(edge.to, (1 - share) * edge.cost, { edge, start: 1, end: share, to: null });
    while (heap.items.length) {
      const [cost, node] = heap.pop();
      if (cost > costs[node]) continue;
      for (const { edge: road, at, forward } of into[node]) {
        reach(at, cost + road.cost, { edge: road, start: forward ? 0 : 1, end: forward ? 1 : 0, to: node });
      }
    }
    return { end, costs, next };
  });

  function steps(from, target) {
    const start = snap(from);
    const tree = treeTo(target);
    if (!start || !tree) return null;
    const { edge, share } = start;
    const options = [];
    if (edge.ways & FORWARD) options.push([(1 - share) * edge.cost + tree.costs[edge.to], { edge, start: share, end: 1, to: edge.to }]);
    if (edge.ways & BACKWARD) options.push([share * edge.cost + tree.costs[edge.from], { edge, start: share, end: 0, to: edge.from }]);
    if (edge === tree.end.edge && edge.ways & (share <= tree.end.share ? FORWARD : BACKWARD)) {
      options.push([Math.abs(share - tree.end.share) * edge.cost, { edge, start: share, end: tree.end.share, to: null }]);
    }
    options.sort((a, b) => a[0] - b[0]);
    if (!options.length || options[0][0] === Infinity) return null;
    const [, first] = options[0];
    const taken = [first];
    while (taken.at(-1).to !== null) taken.push(tree.next[taken.at(-1).to]);
    const seconds = taken.reduce((sum, step) => sum + Math.abs(step.end - step.start) * step.edge.seconds, 0);
    return { taken, seconds, away: start.away + tree.end.away };
  }

  return {
    // Số km và số phút từ một chỗ tới một điểm, hoặc null khi ngoài vùng có dữ liệu.
    measure: (from, target) => keep(measured, `${keyOf(from)}|${keyOf(target)}`, () => {
      const found = steps(from, target);
      if (!found) return null;
      const meters = found.taken.reduce((sum, { edge, start, end }) => sum + Math.abs(end - start) * edge.meters, found.away);
      // Chỗ quá gần đường thì lấy ít nhất bằng đường chim bay.
      return {
        km: Math.max(meters / 1000, distanceKm(from, target)),
        minutes: Math.max(1, Math.round((found.seconds + found.away / WALK) / 60)),
      };
    }),
    // Đường vẽ trên bản đồ, dạng [kinh độ, vĩ độ].
    path(from, target) {
      const found = steps(from, target);
      if (!found) return null;
      const line = found.taken.flatMap(({ edge, start, end }) => slice(edge, start, end));
      return line.map((point) => point.map((value) => Number(value.toFixed(5))))
        .filter((point, i, all) => !i || point[0] !== all[i - 1][0] || point[1] !== all[i - 1][1]);
    },
  };
}
