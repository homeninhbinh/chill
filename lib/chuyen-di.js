// Xếp chuyến đi: điểm nào đi ngày nào, theo thứ tự nào, và phòng nào tiện nhất cho cả chuyến.
import { BOATS, TIMES } from './diem-choi.js';
import { distanceKm, guessRide } from './geo.js';

export const MAX_DAYS = 3;
// Số phép tính tăng gấp ba theo mỗi điểm thêm vào, nên máy chủ không nhận nhiều hơn.
export const MAX_STOPS = 8;
// Giờ đến và giờ về khách chọn được.
export const FIRST_HOUR = 6;
export const LAST_HOUR = 22;
export const DEFAULT_TRIP = ['hang-mua', 'trang-an', 'hoa-lu'];

const START = 7 * 60 + 30;
const LUNCH_FROM = 11 * 60;
const LUNCH_LATE = 13 * 60;
const NOON = 12 * 60;
const LUNCH = 60;
const FULL_DAY = 10 * 60;
const EVENING = 17 * 60;
const LATE_ARRIVAL = 15 * 60;
const NIGHT = 21 * 60 + 30;
// Giờ nhận phòng thường gặp, mỗi nhà một khác.
export const CHECK_IN = 14 * 60;

export const rideWith = (roads) => (from, to) => roads?.measure(from, to) ?? guessRide(from, to);

// Một ngày: `start` là giờ khách tới Home, `end` là giờ khách phải lên đường về. Trống thì web tự chọn giờ đi.
const FREE_DAY = { start: null, end: null };
const settle = (start) => (start < CHECK_IN - 60 ? 15 : 30);

// Khách tới một điểm: chạy xe, ăn trưa nếu tới giờ, đợi nếu chưa mở cửa, rồi chơi.
// `cost` tính bằng phút: chạy xe, đợi, đi sai giờ đẹp và tới lúc đã đóng cửa.
function visit(state, sight, leg, steps) {
  const { open = 0, close = Infinity, last = Infinity, best } = TIMES[sight.id];
  let { clock, lunch, rest, cost, boat } = state;
  clock += leg?.minutes ?? 0;
  cost += leg?.minutes ?? 0;
  // Chơi lâu qua giờ trưa thì ăn sớm một chút rồi mới vào.
  const early = clock >= LUNCH_FROM - 30 && clock + sight.minutes > LUNCH_LATE + 60;
  if (!lunch && (clock >= LUNCH_FROM || early || open > Math.max(clock, LUNCH_FROM))) {
    if (!early) clock = Math.max(clock, LUNCH_FROM);
    steps?.push({ type: 'lunch', at: clock });
    cost += Math.max(0, clock - LUNCH_LATE) * 0.3;
    clock += LUNCH;
    lunch = true;
  }
  if (open > clock) {
    steps?.push({ type: 'rest', at: clock, evening: open >= EVENING });
    rest += open - clock;
    cost += (open - clock) * 0.2;
    clock = open;
  }
  const over = Math.max(0, clock - last, clock + sight.minutes - close);
  if (over) cost += 120 + over * 2;
  if (best) cost += Math.min(40, 0.25 * Math.min(...best.map(([from, to]) => Math.max(0, from - clock, clock - to))));
  // Hai tuyến thuyền thì chia ra hai ngày nếu được.
  if (BOATS.has(sight.id)) {
    if (boat) cost += 45;
    boat = true;
  }
  steps?.push({ type: 'sight', sight, at: clock, ride: leg, late: over > 0 });
  return { clock: clock + sight.minutes, lunch, rest, cost, boat };
}

function setOut({ start }, first, leg) {
  const leave = start ?? Math.max(START, (TIMES[first.id].open ?? 0) - (leg?.minutes ?? 0));
  return { start: leave, state: { clock: start === null ? leave : leave + settle(start), lunch: leave > NOON, rest: 0, boat: false, cost: (leg?.minutes ?? 0) * 0.02 } };
}

function comeBack({ start, state, end, leg }) {
  const back = state.clock + (leg?.minutes ?? 0);
  const used = back - start - state.rest;
  const cost = state.cost + (leg?.minutes ?? 0) + Math.max(0, used - FULL_DAY) * 3 + (used / 60) ** 2
    + (end === null ? Math.max(0, back - NIGHT) * 3 : Math.max(0, back - end) * 8);
  return { back, cost, tooLong: used > FULL_DAY + 30, overEnd: end !== null && back > end };
}

const evening = (sight) => (TIMES[sight.id].open ?? 0) >= EVENING;

// Thứ tự tốt nhất cho mọi nhóm con của `sights` trong một ngày kiểu `kind`.
// Không có phòng thì chuyến bắt đầu ở điểm đầu tiên và kết thúc ở điểm cuối.
function bestOrders({ kind, sights, between, out }) {
  const count = sights.length;
  const states = Array.from({ length: 1 << count }, () => new Array(count).fill(null));
  for (let i = 0; i < count; i++) {
    const { start, state } = setOut(kind, sights[i], out[i]);
    states[1 << i][i] = { start, state: visit(state, sights[i], out[i]), before: -1 };
  }
  for (let group = 1; group < states.length; group++) {
    for (let last = 0; last < count; last++) {
      const here = states[group][last];
      if (!here) continue;
      for (let next = 0; next < count; next++) {
        // Điểm buổi tối nằm cuối ngày, không đi điểm ban ngày sau nó.
        if (group & (1 << next) || (evening(sights[last]) && !evening(sights[next]))) continue;
        const state = visit(here.state, sights[next], between[last][next]);
        const bigger = group | (1 << next);
        if (!states[bigger][next] || state.cost < states[bigger][next].state.cost) states[bigger][next] = { start: here.start, state, before: last };
      }
    }
  }
  return states.map((row, group) => {
    // Ngày trống: chỉ hợp khi khách tới muộn hoặc về sớm.
    if (!group) return { order: [], cost: (kind.start ?? 0) >= LATE_ARRIVAL || (kind.end ?? Infinity) <= NOON ? 0 : 30 };
    let cost = Infinity;
    let last = 0;
    row.forEach((item, i) => {
      if (!item) return;
      const total = comeBack({ ...item, end: kind.end, leg: out[i] }).cost;
      if (total < cost) [cost, last] = [total, i];
    });
    const order = [];
    for (let left = group, at = last; at >= 0;) {
      order.unshift(sights[at]);
      const { before } = states[left][at];
      left &= ~(1 << at);
      at = before;
    }
    return { order, cost };
  });
}

// Chia các điểm vào từng ngày sao cho tổng `cost` nhỏ nhất. `empty`: cho phép có ngày trống.
function split(tables, empty) {
  const all = tables[0].length - 1;
  let plans = tables.at(-1).map(({ cost }, group) => ({ cost, groups: [group] }));
  for (const table of tables.slice(0, -1).reverse()) {
    plans = plans.map((_, group) => {
      let best = { cost: Infinity, groups: [] };
      for (let part = group; part >= 0; part = part ? (part - 1) & group : -1) {
        if (!empty && (!part || part === group)) continue;
        const rest = plans[group ^ part];
        if (table[part].cost + rest.cost < best.cost) best = { cost: table[part].cost + rest.cost, groups: [part, ...rest.groups] };
      }
      return best;
    });
  }
  return plans[all].groups.map((group, i) => tables[i][group].order);
}

function schedule({ home, order, kind, ride }) {
  const leg = (from, to) => (from && to ? ride(from, to) : null);
  if (!order.length) {
    const start = kind.start ?? START;
    return { steps: [], start, back: start, km: 0, minutes: 0, tooLong: false, overEnd: false };
  }
  const steps = [];
  const legs = [leg(home, order[0])];
  let { start, state } = setOut(kind, order[0], legs[0]);
  order.forEach((sight, i) => {
    if (i) legs.push(leg(order[i - 1], sight));
    state = visit(state, sight, legs[i], steps);
  });
  // Lưới đường dò từ mọi nơi tới điểm du lịch, nên lấy đường đi làm đường về cho nhanh.
  legs.push(leg(home, order.at(-1)));
  const { back, tooLong, overEnd } = comeBack({ start, state, end: kind.end, leg: legs.at(-1) });
  const sum = (key) => legs.reduce((total, one) => total + (one?.[key] ?? 0), 0);
  return { steps, start, back, km: sum('km'), minutes: sum('minutes'), tooLong, overEnd };
}

// arrive, leave: giờ khách tới vào ngày đầu và về vào ngày cuối, tính bằng phút. orders: thứ tự khách tự xếp.
export function planTrip({ home = null, sights, days, ride, arrive = null, leave = null, orders = null }) {
  const fixed = arrive !== null || leave !== null;
  const count = fixed || orders ? days : Math.min(days, sights.length);
  const kinds = Array.from({ length: count }, (_, i) => (fixed
    ? { start: i === 0 ? arrive : null, end: i === count - 1 ? leave : null } : FREE_DAY));
  if (!orders) {
    const between = sights.map((from) => sights.map((to) => (from === to ? null : ride(from, to))));
    const out = sights.map((sight) => (home ? ride(home, sight) : null));
    const made = new Map();
    const tables = kinds.map((kind) => {
      const key = `${kind.start} ${kind.end}`;
      if (!made.has(key)) made.set(key, bestOrders({ kind, sights, between, out }));
      return made.get(key);
    });
    orders = split(tables, fixed);
    const play = (order) => order.reduce((sum, sight) => sum + sight.minutes, 0);
    if (!fixed) orders.sort((a, b) => play(b) - play(a));
  }
  const parts = kinds.map((kind, i) => schedule({ home, order: orders[i] ?? [], kind, ride }));
  const sum = (key) => parts.reduce((total, day) => total + day[key], 0);
  return { days: parts, km: sum('km'), minutes: sum('minutes') };
}

// Phòng phải chạy xe ít nhất cho cả chuyến đứng đầu.
export function rankRooms({ rooms, ...trip }) {
  return rooms.map((room) => ({ room, plan: planTrip({ home: room.place, ...trip }) }))
    .sort((a, b) => a.plan.minutes - b.plan.minutes || a.plan.km - b.plan.km);
}

// Các chỗ ở nằm giữa những điểm đã chọn nhất, tính theo đường thẳng. Bỏ chỗ chưa chắc vị trí.
export function staysNear({ stays, sights, limit = 6 }) {
  const far = (stay) => sights.reduce((sum, sight) => sum + distanceKm(stay, sight), 0);
  return stays.filter(({ radius }) => !radius).map((stay) => ({ stay, km: far(stay) }))
    .sort((a, b) => a.km - b.km).slice(0, limit).map(({ stay }) => stay);
}

// Đường vẽ trên bản đồ cho từng ngày, dạng [kinh độ, vĩ độ].
export function tripPaths({ home = null, plan, roads }) {
  if (!roads) return [];
  return plan.days.map(({ steps }) => {
    const stops = steps.filter((step) => step.type === 'sight').map((step) => step.sight);
    if (!stops.length) return [];
    const line = [];
    let from = home;
    for (const sight of stops) {
      if (from) line.push(...(roads.path(from, sight) ?? [[from.lng, from.lat], [sight.lng, sight.lat]]));
      from = sight;
    }
    // Lưới đường dò từ mọi nơi tới điểm du lịch, nên đường về phòng là đường đi vẽ ngược lại.
    if (home) line.push(...(roads.path(home, from) ?? [[home.lng, home.lat], [from.lng, from.lat]]).toReversed());
    return line;
  });
}
