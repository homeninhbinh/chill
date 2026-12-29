// Điểm du lịch, khoảng cách và phần giấu vị trí phòng.

import { spotsAround } from './cho-dat.js';

// `confirmed: false`: toạ độ gần đúng, cần chủ web kiểm tra lại trong trang quản trị.
// `minutes`: thời gian tham quan gợi ý, dùng để xếp lịch trình.
// `group`: nhóm trong GROUPS. Bản đồ mở ra vừa đủ hai nhóm đầu, nhóm `xa` nằm ngoài khung.
// `from`: phút trong ngày mà điểm này mới đáng đi, lịch xếp nó vào cuối ngày.
export const SIGHTS = [
  { id: 'hang-mua', name: 'Hang Múa', lat: 20.22988, lng: 105.93421, confirmed: true, icon: 'nui', minutes: 90, group: 'gan', blurb: 'Leo bậc đá lên đỉnh núi, nhìn xuống sông và đồng lúa.' },
  { id: 'tam-coc', name: 'Tam Cốc', lat: 20.2163, lng: 105.93748, confirmed: true, icon: 'thuyen', minutes: 120, group: 'gan', blurb: 'Ngồi thuyền nan qua ba hang nước giữa cánh đồng.' },
  { id: 'trang-an', name: 'Tràng An', lat: 20.25255, lng: 105.91742, confirmed: true, icon: 'thuyen', minutes: 180, group: 'gan', blurb: 'Đi thuyền xuyên hang, giữa núi đá vôi và đền cổ.' },
  { id: 'bich-dong', name: 'Bích Động', lat: 20.2176, lng: 105.9159, confirmed: true, icon: 'den', minutes: 60, group: 'gan', blurb: 'Ngôi chùa cổ dựng theo ba tầng núi.' },
  { id: 'hoa-lu', name: 'Cố đô Hoa Lư', lat: 20.28611, lng: 105.90667, confirmed: true, icon: 'den', minutes: 60, group: 'gan', blurb: 'Đền vua Đinh, vua Lê trên nền kinh đô xưa.' },
  { id: 'tuyet-tinh-coc', name: 'Tuyệt Tình Cốc', lat: 20.2807, lng: 105.9108, confirmed: false, icon: 'nui', minutes: 60, group: 'gan', blurb: 'Hồ nước xanh nằm giữa vách núi, có động Am Tiên.' },
  { id: 'bai-dinh', name: 'Chùa Bái Đính', lat: 20.2759, lng: 105.8658, confirmed: true, icon: 'den', minutes: 150, group: 'gan', blurb: 'Quần thể chùa lớn với hành lang tượng La Hán.' },
  { id: 'thung-ui', name: 'Thung Ui', lat: 20.2581, lng: 105.8784, confirmed: false, icon: 'nui', minutes: 180, group: 'gan', blurb: 'Thung lũng và hồ nước giữa núi, gần Bái Đính, mới mở Tết 2026.' },
  { id: 'thung-nham', name: 'Vườn chim Thung Nham', lat: 20.2185, lng: 105.8925, confirmed: true, icon: 'cay', minutes: 180, group: 'gan', blurb: 'Đi thuyền vào vườn chim, xem chim về tổ lúc chiều.' },
  { id: 'thien-ha', name: 'Động Thiên Hà', lat: 20.213, lng: 105.884, confirmed: false, icon: 'nui', minutes: 120, group: 'gan', blurb: 'Hang khô và hang nước với nhiều nhũ đá.' },
  { id: 'pho-co-hoa-lu', name: 'Phố cổ Hoa Lư', lat: 20.2642, lng: 105.9678, confirmed: true, icon: 'cho', minutes: 120, group: 'pho', blurb: 'Phố đi bộ ven hồ Kỳ Lân, đẹp nhất khi lên đèn.' },
  { id: 'quang-truong', name: 'Quảng trường Đinh Tiên Hoàng', lat: 20.27154, lng: 105.97182, confirmed: true, icon: 'co', minutes: 45, group: 'pho', blurb: 'Quảng trường rộng với tượng đài vua Đinh.' },
  { id: 'go-ninh-binh', name: 'GO! Ninh Bình (Big C)', lat: 20.2425, lng: 106.0041, confirmed: false, icon: 'cho', minutes: 90, group: 'pho', blurb: 'Siêu thị lớn để mua đồ, ăn uống và cho trẻ em chơi.' },
  { id: 'van-long', name: 'Vân Long', lat: 20.3634, lng: 105.8829, confirmed: true, icon: 'thuyen', minutes: 120, group: 'xa', blurb: 'Ngồi thuyền trên đầm nước yên tĩnh, nơi có voọc mông trắng.' },
  { id: 'cuc-phuong', name: 'Vườn quốc gia Cúc Phương', lat: 20.25013, lng: 105.71523, confirmed: true, icon: 'cay', minutes: 240, group: 'xa', blurb: 'Rừng già, cây cổ thụ và mùa bướm đầu hè.' },
  { id: 'bao-ton-gau', name: 'Cơ sở bảo tồn Gấu', lat: 20.2078, lng: 105.7635, confirmed: true, icon: 'cay', minutes: 90, group: 'xa', blurb: 'Nơi chăm sóc gấu được cứu hộ, hợp với trẻ em.' },
  { id: 'phat-diem', name: 'Nhà thờ đá Phát Diệm', lat: 20.093, lng: 106.0793, confirmed: true, icon: 'den', minutes: 90, group: 'xa', blurb: 'Nhà thờ bằng đá và gỗ, mái cong như đình làng.' },
  { id: 'tam-chuc', name: 'Chùa Tam Chúc', lat: 20.553, lng: 105.7935, confirmed: true, icon: 'den', minutes: 240, group: 'xa', blurb: 'Chùa lớn bên hồ nước và núi đá.' },
  { id: 'den-tran', name: 'Đền Trần Nam Định', lat: 20.45594, lng: 106.16794, confirmed: true, icon: 'den', minutes: 90, group: 'xa', blurb: 'Nơi thờ các vua Trần, có lễ khai ấn đầu năm.' },
];

export const GROUPS = [
  ['gan', 'Quanh Tràng An, Tam Cốc và Bái Đính'],
  ['pho', 'Trong thành phố'],
  ['xa', 'Xa hơn, nên dành nửa ngày trở lên'],
];
export const byGroup = (sights) => GROUPS.map(([id, name]) => ({ id, name, sights: sights.filter(({ group }) => group === id) }))
  .filter((group) => group.sights.length);

// Điểm dùng để giới thiệu phòng: điểm tham quan gần nhất quanh Tràng An, không phải siêu thị.
export const headlineSight = (room) => room.sights.find(({ group }) => group === 'gan');

const CENTER = { lat: 20.2528, lng: 105.9178 };
const MAX_KM = 80;

// Chỗ chưa chắc vị trí thì khách thấy một chấm lệch 50 đến 100 m, trong vòng tròn bán kính 100 m.
const NEAR_M = 50;
const ROUGH_RADIUS_M = 100;

export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// Vị trí gần đúng, dùng cho chỗ ở có `gan` trong cho-o.json. `seed` là số ngẫu nhiên lưu trong cơ sở dữ liệu,
// mỗi mã Home một số, nên độ lệch không đổi dù xem bao nhiêu lần.
// Ưu tiên chỗ gần nhà cửa, rồi tới đất trống. Chỗ ở có toạ độ nằm giữa hồ thì tìm rộng dần tới khi gặp đất.
export function roughPlace(place, seed) {
  for (const far of [ROUGH_RADIUS_M, 200, 400, 800]) {
    const [water, land, houses] = spotsAround(place, NEAR_M, far);
    const spots = [houses, land, far === 800 ? water : []].find((list) => list.length);
    if (spots) return { ...spots[seed % spots.length], radius: far };
  }
}

// `radius` bằng 0 nghĩa là đúng vị trí, bản đồ không vẽ vòng tròn.
export const exactPlace = ({ lat, lng }) => ({ lat, lng, radius: 0 });

// Ngoài vùng có dữ liệu đường: lấy đường chim bay nhân 1,4, chạy 25 km/giờ.
export function guessRide(from, to) {
  const km = distanceKm(from, to) * 1.4;
  return { km, minutes: Math.max(1, Math.round(km / 25 * 60)) };
}

// Khoảng cách từ phòng tới từng điểm: theo đường xe máy khi có dữ liệu đường, không thì theo đường chim bay.
export function sightsByDistance(place, sights, roads) {
  const legs = sights.map((sight) => roads?.measure(place, sight));
  const byRoad = legs.some(Boolean);
  const list = sights
    .map((sight, i) => {
      if (!byRoad) return { ...sight, km: distanceKm(place, sight), ride: null };
      const leg = legs[i] ?? guessRide(place, sight);
      return { ...sight, km: leg.km, ride: leg.minutes };
    })
    .sort((a, b) => a.km - b.km);
  return { byRoad, list };
}

export class PlaceError extends Error {}

// Nhận "20.2298, 105.9342" hoặc đường dẫn Google Maps đầy đủ.
export function parsePlace(text) {
  const input = String(text ?? '').trim();
  if (/^https?:\/\/(maps\.app\.)?goo\.gl\//i.test(input)) {
    throw new PlaceError('Đường dẫn rút gọn không chứa toạ độ. Hãy mở nó trong trình duyệt rồi chép đường dẫn dài, hoặc chép toạ độ.');
  }
  const number = '(-?\\d{1,3}\\.\\d+)';
  const match = input.match(new RegExp(`!3d${number}!4d${number}`))
    || input.match(new RegExp(`@${number},${number}`))
    || input.match(new RegExp(`[?&](?:q|query|ll|destination)=${number}(?:,|%2C)\\s*${number}`, 'i'))
    || input.match(new RegExp(`^\\(?${number}\\s*[,;\\s]\\s*${number}\\)?$`));
  if (!match) throw new PlaceError('Không đọc được vị trí. Hãy dán toạ độ dạng 20.2298, 105.9342.');
  const place = { lat: Number(match[1]), lng: Number(match[2]) };
  if (distanceKm(place, CENTER) > MAX_KM) {
    throw new PlaceError('Vị trí này nằm ngoài khu vực Ninh Bình. Hãy kiểm tra lại, có thể vĩ độ và kinh độ bị đảo.');
  }
  return place;
}
