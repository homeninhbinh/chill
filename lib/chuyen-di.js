// Xếp chuyến đi: điểm nào đi ngày nào, theo thứ tự nào, và phòng nào tiện nhất cho cả chuyến.
import { guessRide } from './geo.js';

export const MAX_DAYS = 3;
// Số phép tính tăng gấp ba theo mỗi điểm thêm vào, nên máy chủ không nhận nhiều hơn.
export const MAX_STOPS = 8;
export const DEFAULT_TRIP = ['trang-an', 'hang-mua', 'tam-coc'];

const START = 7 * 60 + 30;
const LUNCH_FROM = 11 * 60;
const LUNCH = 60;
const FULL_DAY = 10 * 60;

export const rideWith = (roads) => (from, to) => roads?.measure(from, to) ?? guessRide(from, to);

// Vòng đi ngắn nhất từ `home` qua từng nhóm điểm rồi về, cho mọi nhóm con của `sights`.
// Không có phòng thì chuyến bắt đầu ở điểm đầu tiên và kết thúc ở điểm cuối.
function bestLoops(home, sights, ride) {
  const count = sights.length;
  const between = sights.map((from) => sights.map((to) => (from === to ? 0 : ride(from, to).minutes)));
  const out = sights.map((sight) => (home ? ride(home, sight).minutes : 0));
  const cost = Array.from({ length: 1 << count }, () => new Array(count).fill(Infinity));
  const before = cost.map(() => new Array(count).fill(-1));
  for (let i = 0; i < count; i++) cost[1 << i][i] = out[i];
  for (let group = 1; group < cost.length; group++) {
    for (let last = 0; last < count; last++) {
      if (cost[group][last] === Infinity) continue;
      for (let next = 0; next < count; next++) {
        // Điểm buổi tối nằm cuối ngày, không đi điểm ban ngày sau nó.
        if (group & (1 << next) || (sights[last].from && !sights[next].from)) continue;
        const total = cost[group][last] + between[last][next];
        const bigger = group | (1 << next);
        if (total < cost[bigger][next]) {
          cost[bigger][next] = total;
          before[bigger][next] = last;
        }
      }
    }
  }
  return cost.map((row, group) => {
    if (!group) return null;
    let minutes = Infinity;
    let last = 0;
    row.forEach((value, i) => {
      if (value + out[i] < minutes) [minutes, last] = [value + out[i], i];
    });
    const order = [];
    for (let left = group, at = last; at >= 0;) {
      order.unshift(sights[at]);
      const previous = before[left][at];
      left &= ~(1 << at);
      at = previous;
    }
    // Đi xuôi hay ngược gần như nhau, nên sáng sớm bắt đầu ở điểm gần phòng hơn.
    if (home && !order.some((sight) => sight.from) && out[sights.indexOf(order.at(-1))] < out[sights.indexOf(order[0])]) order.reverse();
    return { order, minutes, play: order.reduce((sum, sight) => sum + sight.minutes, 0) };
  });
}

// Chia các điểm vào từng ngày sao cho ít phải chạy xe nhất, không ngày nào quá dài và các ngày đều nhau.
function split(loops, days) {
  const all = loops.length - 1;
  const weight = loops.map((loop) => {
    if (!loop) return Infinity;
    const used = loop.minutes + loop.play + LUNCH;
    return loop.minutes + Math.max(0, used - FULL_DAY) * 3 + (used / 60) ** 2;
  });
  let plans = weight.map((value, group) => ({ value, groups: [group] }));
  for (let day = 2; day <= days; day++) {
    plans = loops.map((_, group) => {
      let best = { value: Infinity, groups: [] };
      for (let part = (group - 1) & group; part > 0; part = (part - 1) & group) {
        const value = weight[part] + plans[group ^ part].value;
        if (value < best.value) best = { value, groups: [part, ...plans[group ^ part].groups] };
      }
      return best;
    });
  }
  return plans[all].groups.map((group) => loops[group]).sort((a, b) => b.play - a.play);
}

function schedule(home, order, ride) {
  const rides = [];
  const steps = [];
  const [first] = order;
  // Ngày chỉ có điểm buổi tối thì chiều mới rời phòng.
  const start = first.from ? first.from - (home ? ride(home, first).minutes : 0) : START;
  let clock = start;
  let rest = 0;
  let from = home;
  let lunch = false;
  const go = (to) => {
    if (!from || !to) return null;
    const leg = ride(from, to);
    rides.push(leg);
    clock += leg.minutes;
    return leg;
  };
  for (const sight of order) {
    const leg = go(sight);
    if (!lunch && start < LUNCH_FROM && (clock >= LUNCH_FROM || sight.from > clock)) {
      clock = Math.max(clock, LUNCH_FROM);
      steps.push({ type: 'lunch', at: clock });
      clock += LUNCH;
      lunch = true;
    }
    if (sight.from > clock) {
      steps.push({ type: 'rest', at: clock });
      rest += sight.from - clock;
      clock = sight.from;
    }
    steps.push({ type: 'sight', sight, at: clock, ride: leg });
    clock += sight.minutes;
    from = sight;
  }
  go(home);
  const sum = (key) => rides.reduce((total, leg) => total + leg[key], 0);
  return { steps, start, back: clock, km: sum('km'), minutes: sum('minutes'), tooLong: clock - start - rest > FULL_DAY + 30 };
}

export function planTrip({ home = null, sights, days, ride }) {
  const loops = bestLoops(home, sights, ride);
  const parts = split(loops, Math.min(days, sights.length)).map(({ order }) => schedule(home, order, ride));
  const sum = (key) => parts.reduce((total, day) => total + day[key], 0);
  return { days: parts, km: sum('km'), minutes: sum('minutes') };
}

// Phòng phải chạy xe ít nhất cho cả chuyến đứng đầu.
export function rankRooms({ rooms, sights, days, ride }) {
  return rooms.map((room) => ({ room, plan: planTrip({ home: room.place, sights, days, ride }) }))
    .sort((a, b) => a.plan.minutes - b.plan.minutes || a.plan.km - b.plan.km);
}

// Đường vẽ trên bản đồ cho từng ngày, dạng [kinh độ, vĩ độ].
export function tripPaths({ home = null, plan, roads }) {
  if (!roads) return [];
  return plan.days.map(({ steps }) => {
    const stops = steps.filter((step) => step.type === 'sight').map((step) => step.sight);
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
