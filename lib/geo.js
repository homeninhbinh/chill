// Điểm du lịch, khoảng cách và phần giấu vị trí phòng.

// `confirmed: false`: toạ độ gần đúng, cần chủ web kiểm tra lại trong trang quản trị.
// `minutes`: thời gian tham quan gợi ý, dùng để xếp lịch trình.
export const SIGHTS = [
  { id: 'hang-mua', name: 'Hang Múa', lat: 20.22988, lng: 105.93421, confirmed: true, icon: 'nui', minutes: 90, blurb: 'Leo bậc đá lên đỉnh núi, nhìn xuống sông và đồng lúa.' },
  { id: 'tam-coc', name: 'Tam Cốc', lat: 20.2163, lng: 105.93748, confirmed: true, icon: 'thuyen', minutes: 120, blurb: 'Ngồi thuyền nan qua ba hang nước giữa cánh đồng.' },
  { id: 'trang-an', name: 'Tràng An', lat: 20.25255, lng: 105.91742, confirmed: true, icon: 'thuyen', minutes: 180, blurb: 'Đi thuyền xuyên hang, giữa núi đá vôi và đền cổ.' },
  { id: 'bich-dong', name: 'Bích Động', lat: 20.2176, lng: 105.9159, confirmed: true, icon: 'den', minutes: 60, blurb: 'Ngôi chùa cổ dựng theo ba tầng núi.' },
  { id: 'hoa-lu', name: 'Cố đô Hoa Lư', lat: 20.28611, lng: 105.90667, confirmed: true, icon: 'den', minutes: 60, blurb: 'Đền vua Đinh, vua Lê trên nền kinh đô xưa.' },
  { id: 'tuyet-tinh-coc', name: 'Tuyệt Tình Cốc', lat: 20.2807, lng: 105.9108, confirmed: false, icon: 'nui', minutes: 60, blurb: 'Hồ nước xanh nằm giữa vách núi, có động Am Tiên.' },
  { id: 'bai-dinh', name: 'Chùa Bái Đính', lat: 20.2759, lng: 105.8658, confirmed: true, icon: 'den', minutes: 150, blurb: 'Quần thể chùa lớn với hành lang tượng La Hán.' },
];

const CENTER = { lat: 20.2528, lng: 105.9178 };
const MAX_KM = 80;

// Ô lưới 0,005 độ: ở Ninh Bình, góc xa nhất của ô cách tâm chưa tới 390 m,
// nên vị trí thật luôn nằm trong vòng tròn 400 m.
const GRID = 0.005;
export const HIDDEN_RADIUS_M = 400;

export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const snap = (value) => Number((Math.round(value / GRID) * GRID).toFixed(3));

// Vị trí duy nhất được phép dùng cho phần khách xem. Làm tròn theo lưới cố định
// (không cộng số ngẫu nhiên) để xem nhiều lần cũng không suy ra được chỗ thật.
export function publicPlace(room) {
  if (room.exact) return { lat: room.lat, lng: room.lng, exact: true };
  return { lat: snap(room.lat), lng: snap(room.lng), exact: false, radius: HIDDEN_RADIUS_M };
}

// Khoảng cách từ phòng tới từng điểm: theo đường xe máy khi có dữ liệu đường, không thì theo đường chim bay.
export function sightsByDistance(place, sights, roads) {
  const legs = sights.map((sight) => roads?.measure(place, sight));
  const byRoad = legs.every(Boolean);
  const list = sights
    .map((sight, i) => (byRoad
      ? { ...sight, km: legs[i].km, ride: legs[i].minutes }
      : { ...sight, km: distanceKm(place, sight), ride: null }))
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
