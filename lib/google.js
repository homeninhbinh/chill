// Phần máy chủ nói chuyện với Google: hạn mức mỗi ngày, CSP trang bản đồ, và Routes API.

// Phần miễn phí mỗi tháng chia cho 31 ngày: 10.000 bản đồ thường, 5.000 bản đồ 3D, 1.000 đường xe máy.
export const DAILY_LIMITS = { 'ban-do': 320, 'ban-do-3d': 160, 'duong-di': 32 };

// Google tính hạn mức ngày theo giờ Thái Bình Dương.
export const googleDay = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(now);

// Theo https://developers.google.com/maps/documentation/javascript/content-security-policy
// Chỉ dùng cho trang bản đồ, các trang khác giữ CSP chặt.
export const mapCsp = (nonce) => [
  "default-src 'none'",
  `script-src 'nonce-${nonce}' 'strict-dynamic' https: 'unsafe-eval' blob:`,
  "img-src 'self' https://*.googleapis.com https://*.gstatic.com *.google.com *.googleusercontent.com data:",
  'frame-src *.google.com',
  "connect-src 'self' https://*.googleapis.com *.google.com https://*.gstatic.com data: blob:",
  "font-src 'self' https://fonts.gstatic.com",
  `style-src 'nonce-${nonce}' https://fonts.googleapis.com`,
  'worker-src blob:',
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ');

export class RouteError extends Error {}

const ENDPOINT = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const FIELDS = 'routes.duration,routes.distanceMeters,routes.polyline.geoJsonLinestring,routes.warnings';
const point = ({ lat, lng }) => ({ location: { latLng: { latitude: lat, longitude: lng } } });

async function request({ key, from, to, travelMode, fetchImpl }) {
  let response;
  try {
    response = await fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
      body: JSON.stringify({
        origin: point(from), destination: point(to), travelMode,
        polylineEncoding: 'GEO_JSON_LINESTRING', languageCode: 'vi', units: 'METRIC',
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new RouteError('Không kết nối được tới Google.');
  }
  if (!response.ok) throw new RouteError(`Google trả về mã ${response.status}.`);
  const route = (await response.json()).routes?.[0];
  const line = route?.polyline?.geoJsonLinestring?.coordinates;
  if (!line) return null;
  return {
    meters: route.distanceMeters ?? 0,
    minutes: Math.max(1, Math.round(Number.parseInt(route.duration, 10) / 60)),
    path: line.map(([lng, lat]) => ({ lat, lng })),
    warnings: route.warnings ?? [],
  };
}

// Hỏi đường xe máy trước, không có thì hỏi ô tô. take() trừ một lượt trong hạn mức, trả về false khi hết.
// Kết quả không được lưu lại, vì điều khoản Google không cho lưu quãng đường, thời gian và đường đi.
export async function findRoute({ take, ...options }) {
  for (const [mode, travelMode] of [['xe-may', 'TWO_WHEELER'], ['o-to', 'DRIVE']]) {
    if (!take()) return { full: true };
    const route = await request({ ...options, travelMode });
    if (route) return { mode, ...route };
  }
  return null;
}
