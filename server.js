import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, readFileSync, readdirSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { createAuth, createLimiter, MIN_PASSWORD } from './lib/auth.js';
import { DEFAULT_TRIP, FIRST_HOUR, LAST_HOUR, MAX_DAYS, MAX_STOPS, planTrip, rankRooms, rideWith, staysNear, tripPaths } from './lib/chuyen-di.js';
import { createRoads } from './lib/duong-di.js';
import { routeDoubts } from './lib/soi-duong.js';
import { PlaceError } from './lib/geo.js';
import { DAILY_LIMITS, RouteError, findRoute, googleDay, mapCsp } from './lib/google.js';
import { ImageError } from './lib/images.js';
import { homeTableFile } from './lib/bang-home.js';
import { isPushEndpoint, publicPushKey, pushAll } from './lib/bao-tin.js';
import { InputError, openStore } from './lib/store.js';
import { inEnglish, isEnglish, t, tr } from './lib/tieng.js';
import { UPDATED } from './lib/diem-choi.js';
import { groupPage, groupPath, stayGroups } from './lib/nhom-cho-o.js';
import { indexNowKey, llmsTxt, robotsTxt, sitemap } from './lib/seo.js';
import { aboutPage, creditsPage, guidePage, guidePages, priceLines, sightPage, staysPage, tripPage } from './lib/trang.js';
import { ABOUT_PATH, STAYS_PATH, TRIP_PATH, adminPage, homePage, messagePage, overviewMapPage, roomMapPage, roomPage, tripDays, tripForMap, tripMessage, tripRooms, tripSteps, tripSummary } from './lib/views.js';

const PUBLIC_DIR = join(import.meta.dirname, 'public');
const MAX_IMAGE = 15 * 1024 * 1024;
const MAX_JSON = 100 * 1024;
const MAX_LIST = 2 * 1024 * 1024;

const TYPES = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.pbf': 'application/x-protobuf',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const SECURITY = {
  'Content-Security-Policy': [
    "default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'",
    "img-src 'self' blob:", "connect-src 'self'", "frame-src 'self'", "form-action 'self'", "base-uri 'none'", "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const allowLocation = (res) => res.setHeader('Permissions-Policy', SECURITY['Permissions-Policy'].replace('geolocation=()', 'geolocation=(self)'));

const PLANNER_CSP = SECURITY['Content-Security-Policy'].replace("img-src 'self' blob:", "img-src 'self' blob: data:").concat("; worker-src 'self'");

// Bản đồ miễn phí chỉ dùng tệp trên chính máy chủ này.
const FREE_MAP_CSP = [
  "default-src 'none'", "script-src 'self'", "worker-src 'self'", "style-src 'self'", "font-src 'self'",
  "img-src 'self' blob: data:", "connect-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'self'",
].join('; ');

// Trang quản trị cài được lên màn hình điện thoại và nhận thông báo khi có khách hỏi.
const ADMIN_CSP = SECURITY['Content-Security-Policy'].concat("; manifest-src 'self'; worker-src 'self'");

// Các tệp đã nén sẵn, nén thêm chỉ tốn công.
const PACKED = new Set(['.woff2', '.png', '.webp', '.jpg']);

const MESSAGES = {
  500: 'Máy chủ gặp lỗi. Hãy thử lại.',
  502: 'Chưa xem được đường đi lúc này.',
};

// Trang quản trị, ảnh và các tệp cho máy đọc chỉ có một địa chỉ, không có bản /en.
const VIETNAMESE_ONLY = /^\/(?:quan-tri|khoe|api\/quan-tri\/.*|anh\/.*|[^/]+\.(?:txt|xml))$/;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'Tệp quá lớn.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req, limit = MAX_JSON) {
  let value;
  try {
    value = JSON.parse((await readBody(req, limit)).toString('utf8'));
  } catch (error) {
    if (error instanceof HttpError) throw error;
  }
  if (value === null || typeof value !== 'object') throw new HttpError(400, 'Dữ liệu gửi lên không hợp lệ.');
  return value;
}

const brotli = (data) => brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } });

function loadStatic() {
  const files = new Map();
  const hash = createHash('sha256');
  // Ô nền bản đồ có số bản riêng, để sửa giao diện thì khách vẫn dùng lại ô đã tải.
  const tiles = createHash('sha256');
  for (const name of readdirSync(PUBLIC_DIR, { recursive: true }).sort()) {
    const type = TYPES[extname(name)];
    if (!type) continue;
    const data = readFileSync(join(PUBLIC_DIR, name));
    (name.startsWith('ban-do-nen') ? tiles : hash).update(data);
    const packed = {};
    // Nén khi có người cần lần đầu rồi giữ lại, vì bản đồ có hàng trăm ô. warmUp() nén sẵn lúc rảnh.
    const pack = (encoding) => (packed[encoding] ??= encoding === 'br' ? brotli(data) : gzipSync(data));
    files.set(`/${name.replaceAll('\\', '/')}`, { type, data, pack: PACKED.has(extname(name)) ? null : pack });
  }
  const short = (value) => value.digest('hex').slice(0, 10);
  return { files, tiles: short(tiles), version: short(hash) };
}

export function createApp({ dataDir, adminPassword, publicUrl = '', trustProxy = false, google = {}, fetchImpl = fetch }) {
  // Điều khoản Google không cho trộn dữ liệu của họ với bản đồ khác, nên có khoá Google thì không dùng lưới đường này.
  const roads = google.browserKey ? null : createRoads();
  const ride = rideWith(roads);
  const store = openStore(dataDir, roads);
  const auth = createAuth(adminPassword, { secure: publicUrl.startsWith('https://') });
  const { files, tiles, version } = loadStatic();
  const loginLimit = createLimiter({ max: 10, windowMs: 15 * 60 * 1000 });

  const mapLimit = createLimiter({ max: 30, windowMs: 10 * 60 * 1000 });
  const tripLimit = createLimiter({ max: 200, windowMs: 10 * 60 * 1000 });
  const routeLimit = createLimiter({ max: 10, windowMs: 10 * 60 * 1000 });
  const askLimit = createLimiter({ max: 6, windowMs: 10 * 60 * 1000 });
  const countLimit = createLimiter({ max: 120, windowMs: 10 * 60 * 1000 });
  const notify = () => {
    const endpoints = store.pushDevices();
    return endpoints.length ? pushAll({ jwk: store.pushKey(), endpoints, contact: publicUrl || 'https://localhost', drop: store.dropPushDevice, fetchImpl }) : 0;
  };
  const maps = {
    // Điều khoản Google không cho đặt bản đồ của họ cạnh bản đồ khác, nên có khoá thì chỉ dùng Google.
    free: !google.browserKey,
    tiles,
    room: Boolean(google.browserKey && google.mapId),
    routes: Boolean(google.routesKey),
  };
  const take = (kind) => store.takeQuota(kind, DAILY_LIMITS[kind], googleDay());

  // Ảnh hiện khi gửi đường dẫn qua Zalo, Facebook. Ảnh của điểm chơi có bản JPEG riêng vì nhiều nơi không đọc WebP.
  const shareImage = (sight) => {
    if (sight.photo) return sight.photo;
    const path = `/anh-diem/${sight.id}-chia-se.jpg`;
    return files.has(path) ? path : null;
  };
  const settingsNow = () => {
    const settings = store.settings();
    return isEnglish() ? { ...settings, siteName: tr(settings.siteName), ownerIntro: settings.ownerIntroEn, zalo: settings.whatsapp || settings.zalo } : settings;
  };
  const page = () => ({ settings: settingsNow(), publicUrl: publicUrl && isEnglish() ? `${publicUrl}/en` : publicUrl, version, maps, ride, shareImage });
  const groupsNow = () => stayGroups({ stays: store.publicStays(), sights: store.sights(), ride });
  // Khoá IndexNow là mã công khai, chỉ để Bing biết đúng chủ web gửi đường dẫn. Xem scripts/bao-bing.js.
  const indexKey = publicUrl && indexNowKey(publicUrl);
  const clientIp = (req) => (trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim())
    || req.socket.remoteAddress;

  function send(req, res, status, body, headers = {}) {
    let data = Buffer.from(body);
    if (data.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
      data = gzipSync(data);
      headers = { ...headers, 'Content-Encoding': 'gzip' };
    }
    res.writeHead(status, { 'Cache-Control': 'no-store', Vary: 'Accept-Encoding', ...headers, 'Content-Length': data.length });
    res.end(req.method === 'HEAD' ? undefined : data);
  }
  const sendHtml = (req, res, status, body) =>
    send(req, res, status, body, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
  const sendJson = (req, res, status, value, headers) =>
    send(req, res, status, JSON.stringify(value), { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  const notFound = (req, res) => sendHtml(req, res, 404, messagePage({
    ...page(), heading: t`Không tìm thấy trang`, text: t`Phòng này có thể đã được gỡ xuống.`,
  }));

  function sendStatic(req, res, file) {
    const accepted = req.headers['accept-encoding'] ?? '';
    const encoding = file.pack && ['br', 'gzip'].find((name) => new RegExp(`\\b${name}\\b`).test(accepted));
    const data = encoding ? file.pack(encoding) : file.data;
    res.writeHead(200, {
      'Content-Type': file.type,
      'Content-Length': data.length,
      'Cache-Control': req.url.includes('?v=') || file.type === 'font/woff2' ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
      Vary: 'Accept-Encoding',
      ...(encoding && { 'Content-Encoding': encoding }),
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  }

  async function sendPhoto(req, res, name) {
    let path;
    let info;
    for (const folder of [store.photoDir, store.stayPhotoDir]) {
      path = join(folder, name);
      info = await stat(path).catch(() => null);
      if (info) break;
    }
    if (!info) return notFound(req, res);
    res.writeHead(200, {
      'Content-Type': TYPES[extname(name)],
      'Content-Length': info.size,
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    if (req.method === 'HEAD') return res.end();
    createReadStream(path).on('error', () => res.destroy()).pipe(res);
  }

  // Chuyến đi khách đang xếp. Chỉ nhận mã điểm, số ngày và mã phòng, không nhận toạ độ.
  function readTrip(query, { rooms, sights }) {
    // `xep`: thứ tự khách tự xếp, dạng "hang-mua,trang-an.tam-coc", dấu chấm ngăn các ngày.
    const wanted = (query.get('xep') ?? '').split('.').map((day) => day.split(',').filter(Boolean));
    const asked = new Set([...query.getAll('diem'), ...query.getAll('gan')]);
    if (!asked.size) for (const id of wanted.flat()) asked.add(id);
    let chosen = sights.filter((sight) => asked.has(sight.id));
    const cut = chosen.length > MAX_STOPS;
    chosen = chosen.slice(0, MAX_STOPS);
    if (!chosen.length && !query.has('ngay')) chosen = sights.filter((sight) => DEFAULT_TRIP.includes(sight.id));
    const days = Math.min(MAX_DAYS, Math.max(1, Number.parseInt(query.get('ngay'), 10) || 1));
    const hour = (name) => {
      const value = Number(query.get(name) || NaN);
      return Number.isInteger(value) && value >= FIRST_HOUR && value <= LAST_HOUR ? value * 60 : null;
    };
    const arrive = hour('den');
    let leave = hour('ve');
    // Đi trong một ngày thì giờ về phải sau giờ đến.
    if (days === 1 && arrive !== null && leave !== null && leave <= arrive) leave = null;
    const order = wanted.flat();
    const custom = order.length === chosen.length && chosen.length > 0 && wanted.length <= days && chosen.every(({ id }) => order.includes(id));
    const orders = custom ? wanted.map((day) => day.map((id) => chosen.find((sight) => sight.id === id))) : null;
    const when = { arrive, leave, custom };
    if (!chosen.length) return { ...when, chosen, days, plan: null, ranked: rooms.map((room) => ({ room, plan: null })), lines: [] };
    const ranked = rankRooms({ rooms, sights: chosen, days, ride, arrive, leave, orders });
    const pick = ranked.find((item) => item.room.id === query.get('phong')) ?? ranked[0];
    const home = pick?.room.place;
    const plan = pick?.plan ?? planTrip({ sights: chosen, days, ride, arrive, leave, orders });
    // Chưa có phòng nào của web thì gợi ý các chỗ ở khác nằm gần chuyến đi.
    const nearby = !maps.free ? [] : staysNear({ stays: store.publicStays(), sights: chosen });
    return { ...when, chosen, cut, days, plan, ranked, nearby, room: pick?.room, lines: tripPaths({ home, plan, roads }) };
  }

  // Mã phòng có 10 ký tự, mã chỗ ở trong danh sách có tối đa 6 chữ số.
  const publicHome = (id) => (/^\d{1,6}$/.test(id ?? '') ? maps.free && store.publicStayRoom(id) : store.publicRoom(id)) || null;

  // Khách để lại số Zalo để được nhắn lại. Tiêu đề JSON bắt trình duyệt hỏi CORS, nên trang khác không gửi hộ được.
  async function takeLead(req, res) {
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new HttpError(415, 'Dữ liệu gửi lên không hợp lệ.');
    if (!askLimit(clientIp(req))) throw new HttpError(429, 'Bạn gửi quá nhiều lần. Hãy đợi vài phút hoặc nhắn Zalo.');
    const input = await readJson(req);
    // Ô ẩn mà người thật không thấy. Máy tự điền thì coi như đã nhận rồi bỏ đi.
    if (input.web) return sendJson(req, res, 200, { ok: true });
    if (input.agree !== true) throw new HttpError(400, 'Bạn đánh dấu đồng ý để mình được liên hệ nhé.');
    if (store.addLead(input)) Promise.resolve(notify()).catch((error) => console.error(error));
    return sendJson(req, res, 200, { ok: true });
  }

  // Đếm lượt quan tâm từng chỗ. Không lưu IP hay gì khác về khách, và không đếm chủ web.
  async function countInterest(req, res) {
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new HttpError(415, 'Dữ liệu gửi lên không hợp lệ.');
    const { kind, code } = await readJson(req, 200);
    if (countLimit(clientIp(req)) && !auth.check(req)) store.countInterest(kind, code);
    res.writeHead(204, { 'Cache-Control': 'no-store' });
    return res.end();
  }

  // Trang gọi khi khách đổi lựa chọn. Có `trang=phong` thì chỉ xếp cho đúng phòng đó.
  function sendTrip(req, res, url) {
    if (!tripLimit(clientIp(req))) throw new HttpError(429, 'Bạn đổi chuyến quá nhiều lần. Hãy đợi vài phút.');
    const query = url.searchParams;
    const only = query.get('trang') === 'phong';
    const rooms = only ? [publicHome(query.get('phong'))] : store.publicRooms();
    if (!rooms.every(Boolean)) throw new HttpError(404, 'Không tìm thấy phòng này.');
    if (!query.has('ngay')) query.set('ngay', '1');
    const trip = readTrip(query, { rooms, sights: store.sights() });
    const view = { ...page(), trip };
    return sendJson(req, res, 200, {
      map: tripForMap(trip),
      days: tripDays(view).toString(),
      summary: tripSummary(trip),
      steps: tripSteps(trip),
      ...(only ? { message: tripMessage({ ...view, room: rooms[0] }) } : { rooms: tripRooms(view).toString() }),
    });
  }

  function showRoom(req, res, url, id) {
    const room = publicHome(id);
    const link = room?.url ?? store.roomPathOf(id);
    if (!link) return notFound(req, res);
    if (url.pathname !== link) {
      res.writeHead(room ? 301 : 302, { Location: `${isEnglish() ? '/en' : ''}${link}${url.search}`, 'Cache-Control': 'no-cache' });
      return res.end();
    }
    const trip = readTrip(url.searchParams, { rooms: [room], sights: store.sights() });
    return sendPlanner(req, res, roomPage({ ...page(), room, trip, asked: ['diem', 'xep'].some((key) => url.searchParams.has(key)) }));
  }

  // Trang có bản đồ miễn phí nằm thẳng trong trang, nên cần thêm quyền cho luồng vẽ của bản đồ.
  function sendPlanner(req, res, body) {
    if (maps.free) res.setHeader('Content-Security-Policy', PLANNER_CSP);
    return sendHtml(req, res, 200, body);
  }

  function sendMap(req, res, render) {
    const nonce = maps.free ? null : randomBytes(16).toString('base64');
    res.setHeader('Content-Security-Policy', nonce ? mapCsp(nonce) : FREE_MAP_CSP);
    return sendHtml(req, res, 200, render({ ...page(), nonce }));
  }

  // Trả khoá trình duyệt khi khách thật sự mở bản đồ và hôm nay còn lượt.
  function openMap(req, res, kind) {
    const enabled = { 'ban-do-3d': !maps.free, 'ban-do': maps.room }[kind];
    if (enabled === undefined) throw new HttpError(404, 'Không có bản đồ này.');
    if (!enabled) throw new HttpError(503, 'Bản đồ chưa được bật.');
    if ((req.headers['sec-fetch-site'] ?? 'same-origin') !== 'same-origin') throw new HttpError(403, 'Yêu cầu bị từ chối.');
    if (!mapLimit(clientIp(req))) throw new HttpError(429, 'Bạn mở bản đồ quá nhiều lần. Hãy đợi vài phút.');
    if (!take(kind)) throw new HttpError(429, 'Hôm nay bản đồ đã hết lượt xem.');
    return sendJson(req, res, 200, { key: google.browserKey, mapId: google.mapId });
  }

  // Chỉ nhận mã phòng và mã điểm du lịch. Điểm đi lấy từ vị trí công khai của phòng.
  async function sendRoute(req, res, url) {
    if (roads) return sendRoads(req, res, url);
    if ([...url.searchParams.keys()].sort().join() !== 'diem,phong') throw new HttpError(400, 'Chỉ nhận mã phòng và mã điểm du lịch.');
    const room = store.publicRoom(url.searchParams.get('phong'));
    const sight = room?.sights.find((item) => item.id === url.searchParams.get('diem'));
    if (!sight) throw new HttpError(404, 'Không tìm thấy phòng hoặc điểm du lịch này.');
    if (!maps.routes) throw new HttpError(503, 'Chỉ đường chưa được bật.');
    if (!routeLimit(clientIp(req))) throw new HttpError(429, 'Bạn xem đường quá nhiều lần. Hãy đợi vài phút.');
    const route = await findRoute({
      key: google.routesKey, from: room.place, to: sight, fetchImpl, take: () => take('duong-di'),
    });
    if (!route) throw new HttpError(404, 'Google không tìm thấy đường tới điểm này.');
    if (route.full) throw new HttpError(429, 'Hôm nay đã hết lượt chỉ đường.');
    return sendJson(req, res, 200, route);
  }

  // Bản đồ miễn phí: đường từ phòng, hoặc từ chỗ ở có mã, tới mọi điểm du lịch.
  function sendRoads(req, res, url) {
    const [[kind, id] = [], ...rest] = url.searchParams;
    if (rest.length || !['phong', 'cho'].includes(kind)) throw new HttpError(400, 'Chỉ nhận mã phòng hoặc mã chỗ ở.');
    const from = kind === 'phong' ? store.publicRoom(id)?.place : store.publicStay(id);
    if (!from) throw new HttpError(404, 'Không tìm thấy chỗ ở này.');
    if (!tripLimit(clientIp(req))) throw new HttpError(429, 'Bạn xem đường quá nhiều lần. Hãy đợi vài phút.');
    return sendJson(req, res, 200, store.sights().map((sight) => ({
      id: sight.id, ...roads.measure(from, sight), line: roads.path(from, sight),
    })).filter(({ line }) => line).sort((a, b) => a.minutes - b.minutes));
  }

  // Tuyến đáng ngờ của một chỗ ở chủ web vừa cho hiện hoặc vừa lưu.
  const doubtsOf = (place) => (roads && place?.lat && place.lng ? routeDoubts(place, store.sights(), roads) : []);

  function adminState() {
    return { rooms: store.adminRooms(), sights: store.sights(), settings: store.settings(), contacts: store.contactCount(), newLeads: store.newLeads() };
  }

  async function adminApi(req, res, path) {
    const { method } = req;
    // Trang web khác không gửi được tiêu đề này nếu không được CORS cho phép.
    if (method !== 'GET' && req.headers['x-quan-tri'] !== '1') throw new HttpError(403, 'Yêu cầu bị từ chối.');

    if (path === '/dang-nhap' && method === 'POST') {
      if (!auth.enabled) throw new HttpError(503, `Chưa đặt ADMIN_PASSWORD (ít nhất ${MIN_PASSWORD} ký tự) trong .env.`);
      if (!loginLimit(clientIp(req))) throw new HttpError(429, 'Bạn thử quá nhiều lần. Hãy đợi 15 phút.');
      const cookie = auth.login((await readJson(req)).password);
      if (!cookie) throw new HttpError(401, 'Mật khẩu chưa đúng.');
      return sendJson(req, res, 200, adminState(), { 'Set-Cookie': cookie });
    }
    if (!auth.check(req)) throw new HttpError(401, 'Hãy đăng nhập.');
    if (path === '/dang-xuat' && method === 'POST') {
      return sendJson(req, res, 200, {}, { 'Set-Cookie': auth.logout(req) });
    }

    if (path === '/bang-home.xlsx' && method === 'GET') {
      return send(req, res, 200, homeTableFile(store.homeTable()), {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="bang-home.xlsx"',
      });
    }

    const [, kind, id, action] = path.split('/');
    const found = (ok) => { if (!ok) throw new HttpError(404, 'Không tìm thấy mục này.'); };
    const extra = {};
    switch (`${method} ${kind}${id ? '/:id' : ''}${action ? `/${action}` : ''}`) {
      case 'GET du-lieu': break;
      case 'GET cho-o': extra.stays = store.adminStays(); break;
      case 'GET cho-o/:id': extra.stay = store.adminStay(id); found(extra.stay); break;
      case 'PUT cho-o/:id/chon': {
        const picked = (await readJson(req)).chon === true;
        found(store.pickStay(id, picked));
        extra.stays = store.adminStays();
        extra.doubts = picked ? doubtsOf(store.adminStay(id)) : [];
        break;
      }
      case 'PUT cho-o/:id/gia': found(store.saveStayPrice(id, await readJson(req))); break;
      case 'PUT gia': extra.saved = store.saveStayPrices(await readJson(req, MAX_LIST)); break;
      case 'PUT lien-he': extra.saved = store.saveContacts(await readJson(req, MAX_LIST)); break;
      case 'GET khach-hoi': break;
      case 'POST khach-hoi': extra.id = store.addOwnLead(await readJson(req)); break;
      case 'PUT khach-hoi/:id': found(store.updateLead(id, await readJson(req))); break;
      case 'DELETE khach-hoi/:id': found(store.deleteLead(id)); break;
      case 'PUT hop-tac/:id': found(store.saveDeal(id, (await readJson(req)).rate)); break;
      case 'GET bao-tin': extra.pushKey = publicPushKey(store.pushKey()); extra.pushDevices = store.pushDevices().length; break;
      case 'POST bao-tin': {
        const { endpoint } = await readJson(req);
        if (typeof endpoint !== 'string' || !isPushEndpoint(endpoint)) throw new HttpError(400, 'Trình duyệt này chưa gửi được thông báo.');
        store.addPushDevice(endpoint);
        break;
      }
      case 'POST bao-tin/:id': extra.sent = await notify(); break;
      case 'PUT cai-dat': store.saveSettings(await readJson(req)); break;
      case 'PUT chu-web/:id': store.setOwnerPhoto(await readBody(req, MAX_IMAGE)); break;
      case 'DELETE chu-web/:id': store.setOwnerPhoto(null); break;
      case 'POST phong':
        extra.id = store.createRoom(await readJson(req));
        extra.doubts = doubtsOf(store.adminRooms().find((room) => room.id === extra.id));
        break;
      case 'PUT phong/:id':
        found(store.updateRoom(id, await readJson(req)));
        extra.doubts = doubtsOf(store.adminRooms().find((room) => room.id === id));
        break;
      case 'DELETE phong/:id': found(store.deleteRoom(id)); break;
      case 'POST phong/:id/anh': extra.id = store.addPhoto(id, await readBody(req, MAX_IMAGE)); found(extra.id); break;
      case 'PUT anh/:id': found(store.replacePhoto(id, await readBody(req, MAX_IMAGE))); break;
      case 'PUT anh/:id/nho': found(store.setSmallPhoto(id, await readBody(req, MAX_IMAGE))); break;
      case 'PUT anh/:id/bia': found(store.makeCover(id)); break;
      case 'DELETE anh/:id': found(store.deletePhoto(id)); break;
      case 'PUT diem/:id/anh': store.setSightPhoto(id, await readBody(req, MAX_IMAGE)); break;
      case 'DELETE diem/:id/anh': store.setSightPhoto(id, null); break;
      case 'PUT diem/:id': store.moveSight(id, (await readJson(req)).place); break;
      default: throw new HttpError(404, 'Không có chức năng này.');
    }
    if (['khach-hoi', 'hop-tac'].includes(kind)) Object.assign(extra, { leads: store.adminLeads(), report: store.report() });
    return sendJson(req, res, 200, { ...adminState(), ...extra });
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    if (isEnglish()) url.pathname = url.pathname.slice(3);
    const path = url.pathname;
    if (isEnglish() && VIETNAMESE_ONLY.test(path)) return notFound(req, res);
    if (path.startsWith('/api/quan-tri/')) return adminApi(req, res, path.slice('/api/quan-tri'.length));
    if (req.method === 'POST' && path.startsWith('/api/mo/')) return openMap(req, res, path.slice('/api/mo/'.length));
    if (req.method === 'POST' && path === '/api/hoi-phong') return takeLead(req, res);
    if (req.method === 'POST' && path === '/api/dem') return countInterest(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Phương thức không được hỗ trợ.');
    // Trang chủ là bản đồ. Đường dẫn cũ có chuyến đi, như /?diem=trang-an&ngay=1, vẫn mở trang xếp chuyến.
    const forTrip = ['ngay', 'diem', 'xep', 'gan'].some((key) => url.searchParams.has(key));
    if (path === TRIP_PATH || (path === '/' && (forTrip || !maps.free))) {
      const rooms = store.publicRooms();
      const sights = store.sights();
      return sendPlanner(req, res, homePage({ ...page(), rooms, sights, asked: ['ngay', 'diem', 'xep'].some((key) => url.searchParams.has(key)), trip: readTrip(url.searchParams, { rooms, sights }) }));
    }
    const room = /^\/phong\/([a-f0-9]{10})(?:\/([a-z0-9-]+))?$/.exec(path);
    if (room) return showRoom(req, res, url, room[1]);
    const stay = /^\/cho-o\/(\d{1,6})(?:\/[a-z0-9-]+)?$/.exec(path);
    if (stay && maps.free) return showRoom(req, res, url, stay[1]);
    if (path === '/api/chuyen-di') return sendTrip(req, res, url);
    if (path === '/api/duong-di') return sendRoute(req, res, url);
    if (path === '/api/cho-o' && maps.free) {
      return sendJson(req, res, 200, store.publicStays(), { 'Cache-Control': 'public, max-age=300' });
    }
    const stayPhotos = /^\/api\/cho-o\/(\d{1,6})\/anh$/.exec(path);
    if (stayPhotos && maps.free) return sendJson(req, res, 200, store.publicStay(stayPhotos[1]) ? store.stayPhotos(stayPhotos[1]) : [], { 'Cache-Control': 'public, max-age=300' });
    if (path === '/ban-do' || path === '/') {
      // Nút "Vị trí của tôi". Vị trí của khách chỉ dùng trong trình duyệt, không gửi về máy chủ.
      if (maps.free) allowLocation(res);
      return sendMap(req, res, (view) => overviewMapPage({
        ...view, rooms: store.publicRooms(), sights: store.sights(), selected: url.searchParams.get('phong'), stay: Number(url.searchParams.get('cho')) || null, near: url.searchParams.get('gan'), home: path === '/',
      }));
    }
    const roomMap = /^\/ban-do\/([a-f0-9]{10})$/.exec(path);
    if (roomMap && maps.room) {
      const shown = store.publicRoom(roomMap[1]);
      if (shown) return sendMap(req, res, (view) => roomMapPage({ ...view, room: shown }));
    }
    const photo = /^\/anh\/([a-f0-9]{24}\.(?:jpg|png|webp))$/.exec(path);
    if (photo) return sendPhoto(req, res, photo[1]);
    if (path === '/quan-tri') {
      // Nút "Lấy vị trí đang đứng" khi thêm phòng.
      allowLocation(res);
      res.setHeader('Content-Security-Policy', ADMIN_CSP);
      return sendHtml(req, res, 200, adminPage({ version }));
    }
    if (path === '/khoe') return send(req, res, 200, 'ok', { 'Content-Type': 'text/plain' });
    if (path === STAYS_PATH) return sendHtml(req, res, 200, staysPage({ ...page(), groups: groupsNow(), sights: store.sights(), rooms: store.publicRooms(), stays: store.publicStays() }));
    if (path === '/cam-nang') return sendHtml(req, res, 200, guidePage({ ...page(), groups: groupsNow(), sights: store.sights() }));
    if (path === ABOUT_PATH && store.settings().ownerName) return sendHtml(req, res, 200, aboutPage({ ...page(), sights: store.sights() }));
    if (path === '/nguon-anh') return sendHtml(req, res, 200, creditsPage({ ...page(), sights: store.sights() }));
    if (path === '/lich-trinh') return sendHtml(req, res, 200, tripPage({ ...page(), sights: store.sights() }));
    if (path.startsWith('/di-choi/')) {
      const sights = store.sights();
      const sight = sights.find((item) => path === `/di-choi/${item.id}`);
      if (sight) return sendHtml(req, res, 200, sightPage({ ...page(), sight, sights, groups: groupsNow(), rooms: store.publicRooms(), stays: maps.free ? store.publicStays() : [] }));
    }
    if (path.startsWith('/homestay/')) {
      const groups = groupsNow();
      const group = groups.find((item) => path === groupPath(item));
      if (group) return sendHtml(req, res, 200, groupPage({ ...page(), group, groups, sights: store.sights(), updated: UPDATED }));
    }
    if (indexKey && path === `/${indexKey}.txt`) return send(req, res, 200, indexKey, { 'Content-Type': 'text/plain; charset=utf-8' });
    if (path === '/robots.txt') return send(req, res, 200, robotsTxt(publicUrl), { 'Content-Type': 'text/plain; charset=utf-8' });
    if (path === '/sitemap.xml' && publicUrl) {
      const paths = ['/', ...(maps.free ? [TRIP_PATH] : []), ...guidePages(store.sights(), groupsNow()).map(([, link]) => link), ...(store.settings().ownerName ? [ABOUT_PATH] : [])];
      return send(req, res, 200, sitemap({ publicUrl, paths, updated: UPDATED, rooms: [...store.publicRooms(), ...(maps.free ? store.partnerRooms() : [])] }), { 'Content-Type': 'application/xml' });
    }
    if (path === '/llms.txt' && publicUrl) {
      const sights = store.sights();
      const pages = guidePages(sights, groupsNow());
      return send(req, res, 200, llmsTxt({ ...page(), pages, prices: priceLines(sights), updated: UPDATED, rooms: store.publicRooms(), stays: store.publicStays() }), { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    if (files.has(path) && !isEnglish()) return sendStatic(req, res, files.get(path));
    return notFound(req, res);
  }

  const server = createServer((req, res) => {
    for (const [name, value] of Object.entries(SECURITY)) res.setHeader(name, value);
    // Trình duyệt nhớ 30 ngày là web này chỉ mở bằng https.
    if (publicUrl.startsWith('https://')) res.setHeader('Strict-Transport-Security', 'max-age=2592000');
    // /en/cam-nang là bản tiếng Anh của /cam-nang: cùng một đường dẫn, chỉ khác ngôn ngữ của chữ.
    if (/^\/en(?:\?|$)/.test(req.url)) {
      res.writeHead(301, { Location: `/en/${req.url.slice(3)}`, 'Cache-Control': 'no-cache' });
      return res.end();
    }
    const answer = () => handle(req, res).catch((error) => {
      const known = error instanceof InputError || error instanceof PlaceError || error instanceof ImageError;
      const status = known ? 400 : error instanceof RouteError ? 502 : error.status ?? 500;
      if (status === 502) console.error(`Routes API: ${error.message}`);
      if (status === 500) console.error(error);
      if (res.headersSent) return res.destroy();
      if (status === 413) res.setHeader('Connection', 'close');
      sendJson(req, res, status, { error: tr(MESSAGES[status] ?? error.message) });
    });
    return req.url.startsWith('/en/') ? inEnglish(answer) : answer();
  });
  // Xoá thông tin khách cũ mỗi ngày.
  store.eraseOld();
  const cleaner = setInterval(() => store.eraseOld(), 24 * 60 * 60 * 1000).unref();
  server.on('close', () => { clearInterval(cleaner); store.close(); });
  // Nén sẵn từng tệp, mỗi lượt một tệp để không chặn khách, thì khách đầu tiên không phải chờ máy chủ nén.
  function warmUp() {
    const waiting = [...files.values()].filter(({ pack }) => pack);
    const next = () => {
      waiting.pop()?.pack('br');
      if (waiting.length) setTimeout(next, 5).unref();
    };
    next();
  }
  return { server, store, warmUp, adminEnabled: auth.enabled };
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const { PORT = '3000', DATA_DIR = './data', ADMIN_PASSWORD, PUBLIC_URL = '', TRUST_PROXY } = process.env;
  const { GOOGLE_MAPS_BROWSER_KEY, GOOGLE_MAP_ID, GOOGLE_ROUTES_SERVER_KEY } = process.env;
  const { server, store, warmUp, adminEnabled } = createApp({
    dataDir: DATA_DIR,
    adminPassword: ADMIN_PASSWORD,
    publicUrl: PUBLIC_URL.replace(/\/+$/, ''),
    trustProxy: TRUST_PROXY === '1',
    google: { browserKey: GOOGLE_MAPS_BROWSER_KEY, mapId: GOOGLE_MAP_ID, routesKey: GOOGLE_ROUTES_SERVER_KEY },
  });
  if (!adminEnabled) console.warn(`Trang quản trị đang tắt: hãy đặt ADMIN_PASSWORD từ ${MIN_PASSWORD} ký tự trở lên trong .env.`);
  server.listen(Number(PORT), () => {
    console.log(`Web chạy ở cổng ${PORT}`);
    // Tính sẵn đường tới mọi điểm, để khách đầu tiên không phải chờ vài giây.
    store.publicRooms();
    warmUp();
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
  }
}
